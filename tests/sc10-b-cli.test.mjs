import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { admission, TRUSTED_ROOT, activationMessage, rowAuthority, verifyInstallation } from '../scripts/sc10_option_b_authority.mjs';
import { main, exclusive, sanitizedPreflightError } from '../scripts/sc10_option_b_cli.mjs';
import { verifyLineage, verifyAnchor } from '../scripts/sc10_option_b_campaign.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { pacedProvider, transport } from '../scripts/sc10_option_b_provider.mjs';

const spki = pair => pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex');

test('only the source-pinned trust root can admit reviewed commands', async () => {
  assert.equal((await main([])).canSend, false);
  for (const command of TRUSTED_ROOT.commands) assert.equal(admission(command), TRUSTED_ROOT);
  assert.deepEqual(TRUSTED_ROOT.milestones, ['M2_FUNDING', 'M3_CREATION', 'M4_BOOTSTRAP']);
  assert.throws(() => admission('install'), /OPTION_B_NOT_ACTIVATED/);
  assert.throws(() => admission('--trust'), /OPTION_B_NOT_ACTIVATED/);
  assert.equal(admission('prepare').providerOrigin, 'https://eth-sepolia.g.alchemy.com');
  await assert.rejects(main(['rehearse', '--provider-file', 'external']), assert.AssertionError);
});

test('a second local executor is rejected until the first has exited', async () => {
  await exclusive(async () => {
    await assert.rejects(exclusive(() => assert.fail('concurrent execution')), { code: 'EADDRINUSE' });
  });
  assert.equal(await exclusive(() => 'recovered'), 'recovered');
});

test('preflight-f1 is admitted through the installed read-only boundary', async () => {
  assert.doesNotThrow(() => admission('reconcile'));
  await assert.rejects(
    main(['preflight-f1', '--directory', '/nonexistent', '--source-root', '/nonexistent',
      '--inventory-sha256', '0'.repeat(64), '--provider-file', '/nonexistent',
      '--count', '0', '--seal', '0'.repeat(64)]),
    /ENOENT|no such file/i
  );
});

test('F1 anchor preflight can skip unrelated actor RPCs after local prefix validation', async () => {
  const anchor = { number: '0x10', hash: '0x' + 'a'.repeat(64) };
  const calls = [];
  const rpc = async (method, params) => {
    calls.push([method, params]);
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_getBlockByNumber' && params[0] === '0x0') return { hash: SEPOLIA.genesisHash };
    if (method === 'eth_blockNumber') return '0x12';
    if (method === 'eth_getBlockByNumber') return { number: anchor.number, hash: anchor.hash };
    throw new Error(`unexpected ${method}`);
  };
  await verifyAnchor({ binding: { anchor }, context: {} }, rpc, false);
  assert.equal(calls.some(([method]) => ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].includes(method)), false);
});

test('preflight-f1 diagnostics preserve safe stage and category without sensitive data', () => {
  const rpc = sanitizedPreflightError(Object.assign(new Error('https://secret.example/v2/key'), { status: 429 }), 'gas');
  assert.deepEqual(rpc, {
    status: 'HOLD', code: 'PROVIDER_HTTP_429', category: 'GAS_ESTIMATION', stage: 'gas', resend: false,
  });
  const balance = sanitizedPreflightError(new Error('F1_BALANCE_RESERVE'), 'balance');
  assert.equal(balance.code, 'F1_BALANCE_RESERVE');
  assert.equal(balance.category, 'BALANCE_RESERVE');
  assert.equal(balance.stage, 'balance');
  assert.doesNotMatch(JSON.stringify(rpc), /secret\.example|v2\/key/);
});
test('preflight diagnostics retain safe transport and unsupported-method categories', () => {
  const transport = sanitizedPreflightError(Object.assign(new Error('RPC_RESPONSE'), { code: 'PROVIDER_RESPONSE' }), 'reopen-rpc');
  assert.equal(transport.code, 'PROVIDER_RESPONSE');
  assert.equal(transport.category, 'PROVIDER_RPC');
  assert.equal(transport.stage, 'reopen-rpc');
  const unsupported = sanitizedPreflightError(new Error('UNSUPPORTED_METHOD'), 'gas');
  assert.equal(unsupported.code, 'UNSUPPORTED_METHOD');
  const unknown = sanitizedPreflightError(new Error('https://private.invalid/raw'), 'provider-init');
  assert.deepEqual(unknown, {
    status: 'HOLD', code: 'OPERATION_FAILED', category: 'PROVIDER_INITIALIZATION',
    stage: 'provider-init', resend: false,
  });
});


test('separate TV1 signature binds installed inventory, previous seal, row, budget and original window', () => {
  const tv1 = generateKeyPairSync('ed25519'), tv4 = generateKeyPairSync('ed25519');
  const review = { publicKey: spki(tv4), packetSha256: 'a'.repeat(64), quoteMs: 60000, loadMs: 20000,
    signMs: 13000, dispatchMs: 3000, approvedTipWei: 1, enrollmentSha256: 'e'.repeat(64), installationSha256: 'c'.repeat(64) };
  const pins = { inventorySha256: 'b'.repeat(64), lifetimeMs: 480000, providerOrigin: 'https://provider.invalid' };
  const binding = { review, pins, accountsSha256: 'f'.repeat(64), campaignId: 'option-b-case', createdAt: new Date(0).toISOString(), cap: '500000000' };
  const root = { accountsSha256: binding.accountsSha256, caseId: 'case', issuerPublicKey: spki(tv1), providerOrigin: pins.providerOrigin };
  const signature = sign(null, Buffer.from(JSON.stringify(['SC10/OPTION-B/INVENTORY/1', pins.inventorySha256])), tv1.privateKey).toString('hex');
  verifyInstallation(root, binding, signature);
  assert.throws(() => verifyInstallation({ ...root, providerOrigin: 'https://else.invalid' }, binding, signature), /PROVIDER_PIN/);
  assert.throws(() => verifyInstallation({ ...root, issuerPublicKey: spki(tv4) }, binding, signature), /SEPARATE_AUTHORITY/);
  const grant = { createdAt: 1000, expiresAt: 481000 };
  grant.signature = sign(null, activationMessage(binding, 2, 'seal', grant), tv1.privateKey).toString('hex');
  const active = rowAuthority(spki(tv1), binding, 2, 'seal', grant);
  active(2000);
  assert.throws(() => active(481000), /ACTIVATION_EXPIRED/);
  for (const [index, previous] of [[3, 'seal'], [2, 'stale']])
    assert.throws(() => rowAuthority(spki(tv1), binding, index, previous, grant), /ACTIVATION_MISMATCH/);
  const entries = [{ index: 2, previous: 'seal', session: { openedAt: 1500 }, at: 2000, activation: grant }, { at: 3000 }, { at: 478000 }];
  assert.throws(() => verifyLineage(entries, binding, spki(tv1)), /ACTIVATION_EXPIRED/);
  assert.throws(() => rowAuthority(spki(tv1), { ...binding, cap: '1' }, 2, 'seal', grant), /ACTIVATION_MISMATCH/);
});

test('a numbered read receiving HTTP 429 consumes its charge and stops qualification without retry', async () => {
  let time = 0, calls = 0;
  const route = 'https://example.invalid';
  const send = transport(route, route, async (_, options) => {
    assert.equal(options.redirect, 'error');
    calls++;
    return { ok: false, status: 429 };
  });
  const provider = pacedProvider(send, () => time, async ms => { time += ms; });
  await provider.drain();
  await assert.rejects(provider.rpc('eth_getBlockByNumber', ['0x1', false]), { status: 429 });
  await assert.rejects(provider.rpc('eth_chainId'), /ACCOUNT_QUARANTINE/);
  assert.equal(calls, 1);
  assert.deepEqual(provider.budget.totals(), { attempts: 1, cu: 20 });
  await provider.close();
  assert.equal(time, 25000);
  assert.throws(() => transport(route, 'https://other.invalid'), /RPC_ORIGIN/);
  assert.throws(() => provider.rpc('eth_sendRawTransaction', []), /READ_ONLY/);
});

test('critical throttle and uncertain send never retry the write', async () => {
  for (const failure of [{ status: 429 }, { code: 'ETIMEDOUT' }]) {
    let time = 0, sends = 0;
    const provider = pacedProvider(async method => {
      if (method === 'eth_getBlockByNumber') return { timestamp: '0x1' };
      sends++;
      throw Object.assign(new Error('unacknowledged'), failure);
    }, () => time, async ms => { time += ms; });
    await provider.drain();
    await provider.rpc('eth_getBlockByNumber', ['latest', false]);
    await provider.align(() => time);
    await assert.rejects(provider.send('eth_sendRawTransaction', []), /unacknowledged/);
    await assert.rejects(provider.send('eth_sendRawTransaction', []), /DISPATCH_DENIED/);
    assert.equal(sends, 1);
  }
});
