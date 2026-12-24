import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { encryptKeystoreJson, Wallet } from 'ethers';
import { SOURCE } from '../scripts/sc10_case_profile.mjs';
import { checkClaim, digest, operationalReviewer } from './helpers/sc10-b-ledger.mjs';

function fixture(from) {
  const plan = [{ stage: 'DEMO', role: 'caller', from, to: from, nonce: '0', data: '0x', valueWei: '0', gasLimit: '21000' }];
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const review = { publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('hex'),
    packetSha256: digest(plan), enrollmentSha256: 'a'.repeat(64), installationSha256: 'b'.repeat(64), approvedTipWei: 1,
    quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
  const binding = { mode: 'SEPOLIA', review, pins: { lifetimeMs: 480000 }, cap: '100',
    createdAt: new Date(100000).toISOString(), profileSha256: 'c'.repeat(64), accountsSha256: 'd'.repeat(64) };
  return { binding, plan, signMessage: async bytes => sign(null, bytes, privateKey).toString('hex') };
}

const approve = ({ grant }) => `APPROVE_ONCE ${grant}`;

test('Sepolia approval binds the operator, inventory and previous seal across cold verification', async () => {
  const { binding, plan, signMessage } = fixture(Wallet.createRandom().address);
  const { decide } = operationalReviewer(plan, () => 100000, binding.review, signMessage);
  await assert.rejects(decide({ ...binding, mode: 'ANVIL' }, 0, 'seal', '10', approve), /REVIEW_DOMAIN/);
  const session = await decide(binding, 0, 'seal', '10', approve);
  const claim = await session.quote(price => price);
  assert.equal(claim.approval.operator, 'dung0611');
  assert.match(claim.row.domain, /SEPOLIA/);
  assert.throws(() => checkClaim(binding, plan, 0, 'other', claim), /CLAIM_SCOPE/);
  assert.throws(() => checkClaim({ ...binding, mode: 'ANVIL' }, plan, 0, 'seal', claim), /CLAIM_SCOPE/);
  claim.approval.operator = 'DISPOSABLE_REVIEWER';
  assert.throws(() => checkClaim(binding, plan, 0, 'seal', claim), /dung0611/);
  await assert.rejects(decide(binding, 0, 'seal', '10', approve), /DUPLICATE_CLAIM/);
});

for (const fault of ['wrong session key', 'wrong approval key', 'slow approval']) {
  test(`external decision fails before returning a claim: ${fault}`, async () => {
    const from = Wallet.createRandom().address;
    const { binding, plan, signMessage } = fixture(from);
    const other = fixture(from);
    let time = 100000, calls = 0;
    const { decide } = operationalReviewer(plan, () => time, binding.review, async bytes => {
      if (++calls === 1) return fault === 'wrong session key' ? other.signMessage(bytes) : signMessage(bytes);
      if (fault === 'slow approval') time += 40000;
      return fault === 'wrong approval key' ? other.signMessage(bytes) : signMessage(bytes);
    });
    const open = decide(binding, 0, 'seal', '10', approve);
    if (fault === 'wrong session key') return assert.rejects(open, /SESSION_SIGNATURE/);
    const session = await open;
    await assert.rejects(session.quote(price => price), fault === 'slow approval' ? /EXPIRED/ : /OPERATOR_SIGNATURE_INVALID/);
    await assert.rejects(session.quote(price => price), /QUOTE_ALREADY_USED/);
  });
}

// Run only the signer in a child with an anonymous fd3; all other key paths are absent.
async function signDisposable() {
  const { default: assert } = await import('node:assert/strict');
  const { Transaction } = await import('ethers');
  const { operationalCustody, operationalReviewer, ledger } = await import('./tests/helpers/sc10-b-ledger.mjs');
  const { root, context } = JSON.parse(process.argv[1]);
  const { binding, plan, signMessage } = fixture(context.accounts.caller);
  const disk = await ledger(root, binding, plan);
  const { decide } = operationalReviewer(plan, () => 100000, binding.review, signMessage);
  const session = await decide(binding, 0, disk.pin().seal, '10', approve);
  const prepare = operationalCustody(context, `${root}/config`, binding, plan);
  const sign = await prepare(0);
  await assert.rejects(prepare(0), /DUPLICATE_PREPARATION/);
  const claim = await session.quote(price => price);
  await disk.append('CLAIMED', claim, 100000);
  const { raw, transactionHash } = await sign(disk, 0, () => 100000, session);
  const tx = Transaction.from(raw);
  assert.equal(tx.from, context.accounts.caller);
  assert.equal(tx.hash, transactionHash);
  assert.equal(tx.chainId, 11155111n);
  assert.equal(tx.gasPrice, 10n);
  await assert.rejects(sign(disk, 0, () => 100000, session), /DUPLICATE_SIGNATURE/);
}

test('DEMO caller consumes only the approved keystore through fd3 and signs once', async t => {
  const root = await mkdtemp('/tmp/sc10-b-disposable-');
  t.after(() => rm(root, { recursive: true, force: true }));
  const wallet = Wallet.createRandom(), password = 'DISPOSABLE_ONLY';
  const profileSha256 = 'c'.repeat(64), accountsSha256 = 'd'.repeat(64);
  const profile = { caseId: 'disposable', owner: 'dung0611' };
  const context = { profile, accounts: { caller: wallet.address }, profileSha256, accountsSha256 };
  const signers = Object.fromEntries(['deployer', 'funding', 'A', 'B', 'C', 'D', 'caller'].map(role => [role, { path: `${root}/${role}` }]));
  const store = await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey }, password, { scrypt: { N: 2, r: 8, p: 1 } });
  await writeFile(signers.caller.path, store, { mode: 0o600 });
  await writeFile(`${root}/config`, JSON.stringify({ format: 'dao-budget-sc10-case-signers-v1', ...profile,
    accountsSha256, deploymentSource: SOURCE, signers }), { mode: 0o600 });
  const child = spawn('bash', ['-c', 'exec "$@" 3< <(cat)', 'disposable', process.execPath, '--input-type=module', '-e',
    `import { generateKeyPairSync, sign } from 'node:crypto';
     import { digest } from './tests/helpers/sc10-b-ledger.mjs';
     ${fixture}
     const approve = ${approve};
     await (${signDisposable})()`, JSON.stringify({ root, context })], { cwd: new URL('../', import.meta.url) });
  let err = '';
  child.stderr.on('data', bytes => { err += bytes; });
  child.stdin.end(password + '\n');
  assert.equal(await new Promise(resolve => child.on('close', resolve)), 0, err);
});

for (const phase of ['DISPATCHING', 'SUBMITTED']) {
  test(`cold ${phase} can settle only the sealed transaction and never reopens signing`, async t => {
    const { ledger } = await import('./helpers/sc10-b-ledger.mjs');
    const { history, unsigned } = await import('./helpers/sc10-b-recovery.mjs');
    const root = await mkdtemp('/tmp/sc10-b-settle-');
    t.after(() => rm(root, { recursive: true, force: true }));
    const wallet = Wallet.createRandom();
    const { binding, plan, signMessage } = fixture(wallet.address);
    plan[0].id = 'demo.0';
    binding.review.packetSha256 = digest(plan);
    const disk = await ledger(root, binding, plan);
    const { decide } = operationalReviewer(plan, () => 100000, binding.review, signMessage);
    const session = await decide(binding, 0, disk.pin().seal, '10', approve);
    await disk.append('CLAIMED', await session.quote(price => price), 100000);
    const transactionHash = `0x${'e'.repeat(64)}`;
    for (const step of ['SIGNED', 'DISPATCHING', 'SUBMITTED']) {
      await disk.append(step, { transactionHash }, 100000);
      if (step === phase) break;
    }
    const cold = await ledger(root, binding, plan, disk.pin());
    const record = { operationId: plan[0].id, transactionHash, receipt: { transactionHash, status: '0x1' },
      unsigned: unsigned(plan[0], '10'), status: 'CONFIRMED_K2' };
    const effect = { tipAnchor: { number: '18' } };
    await assert.rejects(disk.settle(record, effect, 200000), /NOT_COLD_TAIL/);
    for (const change of [{ operationId: 'demo.1' }, { status: 'SUBMITTED' }, { receipt: { transactionHash, status: '0x0' } },
      { receipt: { status: '0x1', transactionHash: `0x${'f'.repeat(64)}` } }, { unsigned: unsigned(plan[0], '11') }]) {
      await assert.rejects(cold.settle({ ...record, ...change }, effect, 200000), { code: 'ERR_ASSERTION' });
      assert.deepEqual(cold.pin(), disk.pin());
    }
    await cold.settle(record, effect, 200000);
    assert.deepEqual(history(await cold.read(), plan, binding), [record]);
    await assert.rejects(cold.settle(record, effect, 200000), /AMBIGUOUS_TAIL/);
    await assert.rejects(cold.append('CLAIMED', {}, 200000), /AMBIGUOUS_TAIL/);
    assert.throws(() => cold.consume(), /CLAIM_NOT_LIVE/);
  });
}
