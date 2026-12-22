import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { main, exclusive, sessionClock } from '../scripts/sc10_option_b_cli.mjs';
import { activationMessage, rowAuthority, verifyInstallation } from '../scripts/sc10_option_b_authority.mjs';
import { verifyLineage } from '../scripts/sc10_option_b_campaign.mjs';
import { pacedProvider, transport } from '../scripts/sc10_option_b_provider.mjs';

const spki = pair => pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex');

test('live commands cannot obtain a trust root, even with caller-selected arguments', async () => {
  assert.equal((await main([])).canSend, false);
  for (const command of ['prepare', 'execute', 'export', 'reconcile'])
    await assert.rejects(main([command, '--trust', 'self']), /OPTION_B_NOT_ACTIVATED/);
  await assert.rejects(main(['rehearse', '--provider-file', 'external']), assert.AssertionError);
});

test('a second local executor is rejected until the first has exited', async () => {
  await exclusive(async () => {
    await assert.rejects(exclusive(() => assert.fail('concurrent execution')), { code: 'EADDRINUSE' });
  });
  assert.equal(await exclusive(() => 'recovered'), 'recovered');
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

test('CLOCK rejects wall rollback, suspension and changed synchronization', () => {
  const start = { mono: 1, boot: 1, wall: 100000, bootId: 'id', pid: 2, synced: true };
  for (const change of [{ boot: 5000 }, { wall: 5 }, { synced: false }, { bootId: 'other' }]) {
    let point = start;
    const now = sessionClock(() => point);
    point = { ...start, ...change };
    assert.throws(now, /CLOCK_DISCONTINUITY/);
  }
});

test('pacing retains delayed response debt and charges throttled reads without a free retry', async () => {
  let time = 0, calls = 0;
  const route = 'https://example.invalid';
  const send = transport(route, route, async (_, options) => {
    assert.equal(options.redirect, 'error');
    const { id } = JSON.parse(options.body);
    calls++;
    if (calls === 1) return { ok: false, status: 429 };
    if (calls === 96) time += 11000;
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id, result: { timestamp: '0x1' } }) };
  });
  const provider = pacedProvider(send, () => time, async ms => { time += ms; });
  await provider.drain();
  for (let i = 0; i < 191; i++) await provider.rpc('eth_getBlockByNumber', ['0x1', false]);
  assert.equal(calls, 192);
  assert.ok(time >= 12500 + 100 + 11000 + 10500);
  assert.equal(provider.budget.peak(), 1920);
  assert.throws(() => transport(route, 'https://other.invalid'), /RPC_ORIGIN/);
  assert.throws(() => provider.rpc('eth_sendRawTransaction', []), /READ_ONLY/);
});

test('critical throttle, uncertain send and late provider response never retry the write', async () => {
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
