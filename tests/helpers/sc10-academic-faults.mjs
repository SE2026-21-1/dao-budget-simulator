import assert from 'node:assert/strict';
import { ZeroAddress, ZeroHash, id, toBeHex } from 'ethers';
import { approve, prepareGate, remaining } from './sc10-academic-gates.mjs';
import { anchor, confirmed, extend, header } from './sc10-academic-proof.mjs';

// Negative runs use the same public gates against the current Anvil state.
// Alter one reply, never the actual ledger, transaction or transport endpoint.
export async function exerciseFailures(env, ledger, gate, rejected) {
  const { rpc, context } = env;
  const { index, op } = gate;
  const seal = ledger.seal;
  async function reject(name, alter, pattern) {
    const probe = prepareGate(env, ledger);
    await assert.rejects(probe.observe(async (method, params = []) =>
      alter(method, params, await rpc(method, params))), pattern, name);
    assert.equal(ledger.seal, seal);
    rejected.push(name);
  }
  if (index === 0) {
    for (const [name, code] of [['timeout', 'RPC_TIMEOUT'], ['429', 'HTTP_429']])
      await reject(name, (method, _, result) => {
        if (method === 'eth_chainId') throw new Error(code);
        return result;
      }, new RegExp(code));
    await reject('wrong chain', (m, _, r) => m === 'eth_chainId' ? '0x1' : r, /CHAIN/);
    await reject('truncated response', (m, [tag], r) => tag === 'latest' && m === 'eth_getBlockByNumber' ? {} : r, /CHECKPOINT_HEAD/);
    await reject('pending mismatch', (m, [tag, full], r) => tag === 'pending' && full === true ? { ...r, parentHash: ZeroHash } : r, /PENDING_FRAME/);
    await reject('prefix reorg', (m, [tag], r) => tag === env.binding.start.number ? { ...r, hash: ZeroHash } : r, /PREFIX_REORG/);
    for (const [method, pattern] of [['eth_getTransactionCount', /NONCE/], ['eth_getBalance', /BALANCE/], ['eth_getCode', /EOA/]])
      await reject(method, (m, [address, tag], r) => m === method && address === op.from && tag === 'pending' ? '0x1' : r, pattern);
    await reject('fee cap', (m, _, r) => m === 'eth_gasPrice' ? '0x3b9aca00' : r, /FEE_CAP/);
    await reject('gas drift', (m, _, r) => m === 'eth_estimateGas' ? '0x100000' : r, /GAS_HEADROOM/);
    for (const now of [40000, 61000]) assert.throws(() => remaining(now, 60000, 20000), /DEADLINE/);
    rejected.push('deadline equality', 'slow approval');
    assert.throws(() => approve(context, gate.scope, index, { scope: gate.scope, op: { ...op, valueWei: '0' } }), assert.AssertionError);
    rejected.push('wrong transfer');
  }
  if (index === 6) {
    await reject('occupied CREATE', (m, [address], r) => m === 'eth_getTransactionCount' && address === context.profile.creates[0].address ? '0x1' : r, /CREATE nonce/);
    const record = confirmed(ledger).at(-1);
    const previous = confirmed(ledger).at(-2).anchor;
    await assert.rejects(extend(async (m, p) => m === 'eth_getTransactionReceipt' ? null : rpc(m, p),
      gate.scope, previous, record.anchor, [record.receipt]), /DELTA_RECEIPT/);
    rejected.push('missing receipt');
    const tip = anchor(await header(rpc, 'latest'));
    const log = { address: env.binding.addresses[0], topics: [id('unexpected')], data: '0x', removed: false,
      blockNumber: record.receipt.blockNumber, blockHash: record.receipt.blockHash, transactionHash: record.transactionHash,
      transactionIndex: record.receipt.transactionIndex, logIndex: '0x0' };
    await assert.rejects(extend(async (m, p) => {
      if (m === 'eth_getTransactionReceipt') return { ...record.receipt, logs: [log] };
      return rpc(m, p);
    }, gate.scope, previous, tip), /UNEXPECTED_DELTA/);
    rejected.push('unexpected protected event');
  }
  if ([16, 17, 22].includes(index)) {
    const executor = id('EXECUTOR_ROLE').slice(2) + ZeroAddress.slice(2).padStart(64, '0');
    await reject(`open executor B${index - 5}`, (m, [call, tag], r) =>
      m === 'eth_call' && tag === 'pending' && call.data.endsWith(executor) ? toBeHex(1, 32) : r, /Timelock.hasRole/);
  }
  if (index === 21) await reject('votes changed', (m, [call, tag], r) =>
    m === 'eth_call' && tag === 'pending' && call.data.startsWith(id('getVotes(address)').slice(0, 10)) ? toBeHex(1, 32) : r, /GOV.getVotes/);
}
