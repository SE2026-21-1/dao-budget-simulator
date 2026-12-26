import assert from 'node:assert/strict';
import test from 'node:test';
import { ZeroHash, id, keccak256, toBeHex, toQuantity } from 'ethers';
import { beaconRoots } from '../scripts/sc10_code_frame.mjs';
import { accounts, artifacts, fixture } from './helpers/sc10-bootstrap-synthetic.mjs';
import { createImpactGate, fundingFrameR2 } from './helpers/sc10-impact.mjs';

// Use the e17 proof and synthetic K2 receipts, not caller-provided identities.
function scenario(prefix) {
  const f = fixture(prefix), read = f.rpc, { profile } = f.context;
  const gate = createImpactGate(f.root, { r2: true, direct: true });
  const calls = [];
  const rpc = async (method, params = []) => {
    const [arg, tag] = params;
    if (method === 'eth_getBlockByNumber' && arg === 'pending') {
      const tip = await read(method, ['latest', false]);
      return { number: toQuantity(BigInt(tip.number) + 1n), parentHash: tip.hash, stateRoot: id('pending'),
        transactions: [], withdrawals: [], gasLimit: '0x3938700', baseFeePerGas: '0x1' };
    }
    if (method === 'eth_getBlockByNumber' && arg === 'latest') return { ...await read(method, params), stateRoot: id('latest') };
    if (method === 'eth_getLogs' && Array.isArray(arg.address)) return f.activeReceipts.flatMap(r => r.logs).filter(log =>
      arg.address.includes(log.address) && BigInt(log.blockNumber) >= BigInt(arg.fromBlock) && BigInt(log.blockNumber) <= BigInt(arg.toBlock));
    if (method === 'eth_call' && !arg.to) calls.push(tag);
    const slot = profile.creates.findIndex(c => c.address === arg);
    if (slot >= 0 && method === 'eth_getTransactionCount') return slot < prefix ? '0x1' : '0x0';
    if (slot >= 0 && method === 'eth_getBalance') return '0x0';
    return read(method, params);
  };
  f.rpc = rpc;
  return { f, profile, calls, gate: () => gate(f),
    funding: previous => fundingFrameR2(f.rpc, profile, { stage: 'FUNDING', gasLimit: '25200' }, previous),
    inject(change) { f.rpc = async (method, params = []) => change(method, params, await rpc(method, params)); } };
}

const replace = (value, index, word) => value.slice(0, 2 + 64 * index) + word.slice(2) + value.slice(66 + 64 * index);

test('funding requires a linked K2 baseline, all 14 empty slots and a positive control', async () => {
  const s = scenario(0);
  const first = await s.funding();
  await s.funding(first);
  assert.deepEqual(s.calls, ['0x6', 'latest', 'pending']);
  for (const [word, code] of [[1, 'INCONSISTENT'], [2, 'NONEMPTY'], [15, 'NONEMPTY']]) {
    s.inject((m, [arg, tag], v) => m === 'eth_call' && tag === 'pending' ? replace(v, word, id('foreign')) : v);
    await assert.rejects(s.funding(), { code: `CHECKPOINT_CODE_FRAME_${code}` });
  }
  s.inject((m, [arg], v) => m === 'eth_getBlockByNumber' && arg === '0x7' ? { ...v, parentHash: id('fork') } : v);
  await assert.rejects(s.funding(), { code: 'CHECKPOINT_ANCESTRY' });
});

for (const prefix of [0, 3, 5]) test(`Direct bootstrap ${prefix}: every warm pass binds the exact deployed prefix`, async () => {
  const s = scenario(prefix);
  const proof = await s.gate();
  const anchor = toQuantity(BigInt(proof.anchor.number));
  assert.equal(proof.status, 'NOT_AUTHORIZED');
  for (const [i, { role }] of s.profile.creates.entries()) {
    assert.equal(proof.identities[role]?.runtimeKeccak256,
      i < prefix ? keccak256(artifacts[role].deployedBytecode.object) : undefined);
  }
  for (const tag of [anchor, 'latest', 'pending']) {
    const index = prefix ? 11 : 15;
    s.inject((m, [arg, at], v) => m === 'eth_call' && !arg.to && at === tag ? replace(v, index, id('wrong runtime')) : v);
    await assert.rejects(s.gate(), { code: `CHECKPOINT_CODE_FRAME_${prefix ? 'INCONSISTENT' : 'NONEMPTY'}` });
  }
  assert.deepEqual(s.calls, Array(4).fill([anchor, 'latest', 'pending']).flat());
});

test('Direct never derives an expected hash from the same untrusted code or frame it is checking', async () => {
  const s = scenario(3);
  const { anchor } = await s.gate();
  const slot = s.profile.creates[0].address;
  for (const tag of [toQuantity(BigInt(anchor.number)), 'latest', 'pending']) {
    s.inject((m, [arg, at], v) => {
      if (at !== tag) return v;
      if (m === 'eth_getCode' && arg === slot) return '0x6001';
      if (m === 'eth_call' && !arg.to) return replace(v, 11, keccak256('0x6001'));
      return v;
    });
    await assert.rejects(s.gate(), /CHECKPOINT_CODE_(DRIFT|FRAME_INCONSISTENT)/);
    s.inject((m, [arg, at], v) => m === 'eth_getCode' && arg === slot && at === tag ? '0x' : v);
    await assert.rejects(s.gate(), { code: 'CHECKPOINT_CODE_DRIFT' });
  }
});

test('Direct rejects stale NUMBER, missing evidence, unexpected actor or uncreated slot code and stale parents', async () => {
  const s = scenario(3);
  const { anchor, tipAnchor } = await s.gate();
  const pinned = toQuantity(BigInt(anchor.number));
  for (const [modify, code] of [
    [v => replace(v, 0, toBeHex(tipAnchor.number, 32)), 'INCONSISTENT'],
    [v => replace(v, 1, ZeroHash), 'INCONSISTENT'],
    [v => replace(v, 2, id('delegated actor')), 'NONEMPTY'],
    [v => replace(v, 14, id('future contract')), 'NONEMPTY'],
    [v => replace(v, 13, ZeroHash), 'INCONSISTENT'],
    [v => v.slice(0, -2), 'MISSING'], [() => null, 'MISSING'],
  ]) {
    s.inject((m, [arg, tag], v) => m === 'eth_call' && !arg.to && tag === 'pending' ? modify(v) : v);
    await assert.rejects(s.gate(), { code: `CHECKPOINT_CODE_FRAME_${code}` });
  }
  for (const [address, tag, value, code] of [
    [beaconRoots, toQuantity(BigInt(tipAnchor.number)), '0x', 'CHECKPOINT_CODE_FRAME_MISSING'],
    [accounts.A, pinned, '0xef0100', 'ACTOR_CODE_DRIFT'],
    [s.profile.creates[4].address, 'latest', '0x6000', 'CHECKPOINT_CODE_DRIFT'],
  ]) {
    s.inject((m, [a, at], v) => m === 'eth_getCode' && a === address && at === tag ? value : v);
    await assert.rejects(s.gate(), { code });
  }
  let pending = 0;
  s.inject((m, [tag], v) => m === 'eth_getBlockByNumber' && tag === 'pending' && ++pending === 2 ? { ...v, parentHash: id('fork') } : v);
  await assert.rejects(s.gate(), { code: 'PENDING_FRAME' });
  s.inject((m, [tag], v) => m === 'eth_getBlockByNumber' && tag === pinned ? { ...v, hash: id('reorg') } : v);
  await assert.rejects(s.gate(), { code: 'CHECKPOINT_ANCESTRY' });
});
