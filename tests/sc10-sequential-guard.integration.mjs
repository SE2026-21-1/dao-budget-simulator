import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { toQuantity, Transaction, ZeroHash } from 'ethers';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { buildSyntheticCase, createOfflineCase } from './helpers/sc10-case-fork.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { anchor, digest, header, reconcile, transaction } from './helpers/sc10-academic-proof.mjs';
import { prepareGate, remaining } from './helpers/sc10-academic-gates.mjs';
import { guardDispatch, signFloor, syntheticSession } from './helpers/sc10-sequential-guard.mjs';

test('strict pre-sign margin charges slow observation twice, no quote reset', () => {
  assert.throws(() => remaining(47000, 60000, signFloor(400)), /DEADLINE/);
  assert.throws(() => remaining(41000, 60000, signFloor(8000)), /DEADLINE/);
  remaining(40999, 60000, signFloor(8000));
});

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
  const frame = await gate.observe(node.rpc, price);
  const raw = await wallets.deployer.signTransaction(transaction(op, price));
  const hash = Transaction.from(raw).hash;
  await ledger.append({ index: 0, phase: 'SIGNED', transactionHash: hash });
  assert.throws(() => prepareGate(env, ledger), /UNRESOLVED_TAIL/);
  await assert.rejects(reconcile(env, ledger), /MISSING_RECEIPT_RECONCILE/);
  const probe = (rpc, seal = ledger.seal, started = performance.now(), bytes = raw) =>
    guardDispatch({ ...env, offer, rpc }, reopen, intent, frame, { raw: bytes, hash }, seal, started);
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
