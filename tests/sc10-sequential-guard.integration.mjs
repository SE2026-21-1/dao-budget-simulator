import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { toQuantity, Transaction, ZeroHash } from 'ethers';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { buildSyntheticCase, createOfflineCase } from './helpers/sc10-case-fork.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { anchor, digest, header, reconcile } from './helpers/sc10-academic-proof.mjs';
import { wallets as outside } from './helpers/sc10-bootstrap-synthetic.mjs';
import { sign } from './helpers/sc10-sequential-demo.mjs';
import { prepareGate, remaining } from './helpers/sc10-academic-gates.mjs';
import { guardDispatch, signFloor, syntheticSession } from './helpers/sc10-sequential-guard.mjs';

test('strict pre-sign margin charges slow observation twice, no quote reset', () => {
  assert.throws(() => remaining(47000, 60000, signFloor(400)), /DEADLINE/);
  assert.throws(() => remaining(41000, 60000, signFloor(8000)), /DEADLINE/);
  remaining(40999, 60000, signFloor(8000));
});

async function payment(value, nonce = 0) {
  const tx = Transaction.from(await outside.A.signTransaction({ type: 2, chainId: 11155111, nonce,
    to: outside.B.address, gasLimit: 21000n, value, maxFeePerGas: 10n, maxPriorityFeePerGas: 1n }));
  return { hash: tx.hash, from: tx.from, to: tx.to, type: '0x2', chainId: toQuantity(tx.chainId),
    nonce: toQuantity(nonce), gas: '0x5208', value: toQuantity(value), input: '0x', accessList: [],
    maxFeePerGas: '0xa', maxPriorityFeePerGas: '0x1', r: tx.signature.r, s: tx.signature.s,
    yParity: toQuantity(tx.signature.yParity) };
}

test('owned F1: one synthetic approval and signature, read-only fault probes, no send', async t => {
  const node = await createOfflineCase();
  t.after(() => node.close());
  const { context, wallets, source } = await buildSyntheticCase(node, PROFILE_TTL480);
  const { profile } = context;
  const binding = { chainId: profile.chainId, genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash,
    source: profile.deploymentSource, caseId: profile.caseId, profileSha256: context.profileSha256,
    accountsSha256: context.accountsSha256, config: digest(profile.manifestTemplate), policy: 'OFFLINE_SEQUENTIAL_E_ONLY',
    addresses: profile.creates.map(c => c.address), start: anchor(await header(node.rpc, 'latest')) };
  const authority = syntheticSession(context, binding);
  const dir = join(node.directory, 'guard');
  const ledger = await openLedger(dir, binding, null);
  const reopen = () => openLedger(dir, binding, ledger.seal);
  const env = { context, authority, binding, plan: profile.funding, rpc: node.rpc };
  const gate = prepareGate(env, ledger);
  const { op, scope, offer } = gate;
  assert.throws(() => authority.prepare(scope, 0, op, wallets.A), /SIGNER/);
  assert.throws(() => authority.prepare({ ...scope, source: ZeroHash }, 0, op, wallets.deployer), /DEPLOYMENT/);
  authority.prepare(scope, 0, op, wallets.deployer);
  await gate.observe(node.rpc);
  const q = performance.now(), price = await offer(node.rpc);
  const intent = { scope, op, chain: profile.chainId, session: authority.session, q, deadline: q + 60000,
    price: String(price), tip: 1, create: null, maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price) };
  const approval = authority.issue(scope, 0, intent);
  await ledger.append(approval);
  assert.throws(() => authority.issue(scope, 0, intent), /ALREADY_APPROVED/);
  assert.throws(() => authority.check({ ...approval, signature: '' }, 0, intent), /OPERATOR/);
  assert.throws(() => authority.check(approval, 0, { ...intent, session: { ...intent.session } }), /SESSION/);
  for (const delta of [{ data: '0xab' }, { to: null }, { nonce: '1' }, { valueWei: '0' }, { gasLimit: '1' }]) {
    assert.throws(() => authority.check(approval, 0, { ...intent, op: { ...op, ...delta } }), /INTENT/);
  }
  await node.rpc('anvil_mine', ['0x11']);
  await gate.prime(node.rpc);
  await node.rpc('anvil_mine', ['0x1']);
  const first = await payment(1), replacement = await payment(2), unrelated = await payment(1, 1);
  function pending(...frames) {
    let index = 0;
    return async (method, params) => {
      const value = await node.rpc(method, params);
      return method === 'eth_getBlockByNumber' && params[0] === 'pending' && params[1] === true
        ? { ...value, transactions: frames[index++] } : value;
    };
  }
  const frame = await gate.observe(pending([], [first]), price);
  // Advance monotonic time inside raw decode, then across the actual SIGNED
  // append. Neither the recovery nor the durable write may restart the clock.
  let now = Math.ceil(performance.now());
  const clock = t.mock.method(performance, 'now', () => now);
  const from = Transaction.from;
  const decode = t.mock.method(Transaction, 'from', function (value) {
    if (typeof value === 'string') now += 6000;
    return from.call(this, value);
  });
  const signed = await sign(wallets.deployer, op, price);
  decode.mock.restore();
  const { raw, hash, started } = signed;
  await ledger.append({ index: 0, phase: 'SIGNED', transactionHash: hash });
  now += 4000;
  const inspect = (read, record) => guardDispatch({ ...env, offer, record }, read, intent, frame,
    signed, ledger.seal, started);
  await assert.rejects(inspect(reopen), /GUARD_DEADLINE/);
  // Inject the remaining delay at write-ahead or at the last seal verification.
  for (const elapsed of [9999, 10000, 10001]) {
    for (const atWrite of [true, false]) {
      now = started + 6000;
      let reads = 0;
      const result = inspect(async () => {
        const disk = await reopen();
        if (++reads === 2 && !atWrite) now = started + elapsed;
        return disk;
      }, async () => { if (atWrite) now = started + elapsed; });
      if (elapsed < 10000) await result;
      else await assert.rejects(result, /GUARD_DEADLINE/);
    }
  }
  clock.mock.restore();
  assert.throws(() => prepareGate(env, ledger), /UNRESOLVED_TAIL/);
  await assert.rejects(reconcile(env, ledger), /MISSING_RECEIPT_RECONCILE/);
  const probe = (rpc, seal = ledger.seal, started = performance.now(), bytes = raw) =>
    guardDispatch({ ...env, offer, rpc }, reopen, intent, frame, { raw: bytes, hash }, seal, started);
  await assert.rejects(probe(pending([replacement], [replacement])), { code: 'PENDING_REPLACEMENT' });
  await assert.rejects(probe(pending([], [replacement])), { code: 'PENDING_REPLACEMENT' });
  await assert.rejects(probe(pending([unrelated], [await payment(2, 1)])), { code: 'PENDING_REPLACEMENT' });
  await probe(pending([unrelated], [first]));
  await assert.rejects(probe(node.rpc, '0'.repeat(64)), /SIGNED_SEAL/);
  await assert.rejects(probe(node.rpc, ledger.seal, performance.now() - 10000), /GUARD_DEADLINE/);
  const other = Transaction.from(raw);
  other.signature = null;
  await assert.rejects(probe(node.rpc, ledger.seal, performance.now(), other.unsignedSerialized), /SIGNED_HASH/);
  for (const [method, result, error] of [
    ['eth_chainId', '0x1', /CHAIN/], ['eth_getTransactionCount', '0x1', /NONCE/],
    ['eth_getBalance', '0x0', /BALANCE/], ['eth_gasPrice', '0xffffffff', /FEE_CAP_EXCEEDED/],
    ['eth_estimateGas', '0xffffff', /GAS_HEADROOM_EXCEEDED/],
    ['eth_getTransactionByHash', { hash }, /TAIL_TRANSACTION/],
    ['eth_getTransactionReceipt', { transactionHash: hash }, /TAIL_RECEIPT/],
  ]) {
    await assert.rejects(probe((m, p) => m === method ? result : node.rpc(m, p)), error);
  }
  for (const code of ['HTTP_429', 'RPC_TIMEOUT']) {
    await assert.rejects(probe(async (method, params) => {
      if (method === 'eth_getTransactionReceipt') throw new Error(code);
      return node.rpc(method, params);
    }), new RegExp(code));
  }
  await assert.rejects(probe((method, params) =>
    method === 'eth_getTransactionReceipt' ? undefined : node.rpc(method, params)), /TAIL_RECEIPT/);
  for (const [fields, error] of [
    [{ parentHash: ZeroHash }, /PENDING_FRAME/],
    [{ transactions: [{ hash, from: op.from }] }, /PENDING_DIRECT_SENDER/],
    [{ baseFeePerGas: toQuantity(price) }, /SIGNED_PRICE_BELOW_REVIEWED_TIP/],
  ]) {
    await assert.rejects(probe(async (m, p) => {
      const value = await node.rpc(m, p);
      return m === 'eth_getBlockByNumber' && p[0] === 'pending' ? { ...value, ...fields } : value;
    }), error);
  }
  await node.rpc('anvil_mine', ['0x1']);
  await assert.rejects(probe(node.rpc), { code: 'CHECKPOINT_HEAD_CHANGED' });
  assert.equal(node.report.sends.length, 0);
  assert.equal((await reopen()).entries.at(-1).phase, 'SIGNED');
});
