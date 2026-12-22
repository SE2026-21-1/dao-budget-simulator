import assert from 'node:assert/strict';
import test from 'node:test';
import { id, toBeHex, toQuantity } from 'ethers';
import { createTipDelta } from '../scripts/sc10_checkpoint_delta.mjs';
import { audit, extend } from './helpers/sc10-academic-proof.mjs';
import { meter, summarize } from './helpers/sc10-academic-transport.mjs';
import { operatorScan } from './helpers/sc10-operator-scan.mjs';

// Offline differential, no wallet, signatures, execution or wall-clock sleeps.
const addresses = Array.from({ length: 5 }, (_, i) => toBeHex(100 + i, 20));
const binding = { addresses, caseId: 'test', chainId: 11155111, source: 'fixture', policy: 'test', prefix: 0, ledger: 'empty' };
const point = n => ({ number: toQuantity(n), hash: id(`block:${n}`) });
function fixture({ duplicate = false, width = 16 } = {}) {
  const trace = { waves: [] }, pages = [], batches = [];
  const blocks = new Map(), rows = new Map();
  for (let n = 1; n <= 25; n++) {
    const { number, hash } = point(n);
    const transactions = Array.from({ length: 236 }, (_, i) => toBeHex(n * 236 + i, 32));
    if (duplicate && n === 18) transactions[235] = blocks.get('0x2').transactions[0];
    blocks.set(number, { number, hash, parentHash: point(n - 1).hash, transactions });
    rows.set(number, transactions.map((transactionHash, i) => ({ transactionHash, transactionIndex: toQuantity(i),
      blockNumber: number, blockHash: hash, status: '0x1', logs: [] })));
  }
  const rpc = meter(async (method, [tag]) => {
    if (method === 'eth_getBlockByNumber') return blocks.get(tag);
    if (method === 'eth_getBlockReceipts') { batches.push(Number(tag)); return rows.get(tag); }
    if (method === 'eth_getLogs') {
      assert.deepEqual(tag.address, addresses);
      const start = Number(tag.fromBlock), end = Number(tag.toBlock);
      pages.push([start, end]);
      if (end - start + 1 > width) throw Error('RANGE_LIMIT');
      return [];
    }
    assert.fail(method);
  }, trace);
  const request = n => ({ rpc, from: point(1), to: point(n), binding, addresses, receipts: [] });
  return { rpc, trace, pages, batches, rows, request };
}

// Simulate four-block transport pages, not a capability of #134.
function paged(read) {
  return async (method, params) => {
    if (method !== 'eth_getLogs') return read(method, params);
    const [filter] = params, result = [], end = Number(filter.toBlock);
    for (let start = Number(filter.fromBlock); start <= end; start += 4)
      result.push(...await read(method, [{ ...filter, fromBlock: toQuantity(start), toBlock: toQuantity(Math.min(start + 3, end)) }]));
    return result;
  };
}

test('one-slot scan saves sparse tCU without a receipt RTT cliff at 25 transactions', async () => {
  for (const size of [0, 1, 3, 4, 5, 24, 25, 26, 236, 250]) {
    const { run, waves } = operatorScan(size);
    await run();
    const { methods, cu } = summarize(waves);
    assert.equal(methods.eth_getTransactionReceipt ?? 0, size <= 4 ? size : 0);
    assert.equal(methods.eth_getBlockReceipts ?? 0, size > 4 ? 1 : 0);
    assert.equal(cu, 180 + (size <= 4 ? 20 * size : 500));
    assert.equal(waves.length, size ? 6 : 5, `scan RTTs at ${size} transactions`);
  }
});

test('last slot is mandatory on either side of the receipt switch, with no fallback', async () => {
  for (const size of [4, 5, 25]) {
    const { run, receipts, waves } = operatorScan(size);
    receipts.at(-1).transactionIndex = '0x0';
    await assert.rejects(run(), /DELTA_RECEIPT/);
    const { methods } = summarize(waves);
    assert.equal(methods.eth_getTransactionReceipt ?? 0, size === 4 ? 4 : 0);
    assert.equal(methods.eth_getBlockReceipts ?? 0, size === 4 ? 0 : 1);
  }
  const { run, receipts, waves } = operatorScan(5);
  receipts.pop();
  await assert.rejects(run(), /BLOCK_RECEIPT_COUNT/);
  assert.equal(summarize(waves).methods.eth_getTransactionReceipt, undefined);
});

test('quota-only cost and 211ms wave model at 236 unrelated transactions per slot', async t => {
  for (const span of [1, 7, 16]) for (const pages of [false, true]) {
    const f = fixture();
    await extend(pages ? paged(f.rpc) : f.rpc, binding, point(1), point(1 + span));
    const budget = summarize(f.trace.waves, 0), model = summarize(f.trace.waves, 211);
    assert.equal(budget.cu, span * 520 + 60 + 60 * (pages ? Math.ceil(span / 4) : 1));
    assert.equal(budget.methods.eth_getBlockReceipts, span);
    assert.equal(budget.methods.eth_getTransactionReceipt, undefined);
    t.diagnostic(JSON.stringify({ span, pages: f.pages, rpc: budget.rpc, cu: budget.cu, quotaMs: budget.ms,
      model211Ms: model.ms, slotsFromBoundary: Math.floor(model.ms / 12000), peak10s: model.peak10s }));
  }
});

test('four-block-only endpoint rejects unpaged #134; simulated paging still checks last receipt', async () => {
  const f = fixture({ width: 4 });
  await assert.rejects(extend(f.rpc, binding, point(1), point(17)), /RANGE_LIMIT/);
  assert.deepEqual(f.pages, [[2, 17]]);
  const g = fixture({ width: 4 });
  const { status, logs, ...slot } = g.rows.get('0x10').at(-1);
  logs.push({ ...slot, address: addresses[0], removed: false, logIndex: '0x0', topics: [], data: '0x' });
  await assert.rejects(extend(paged(g.rpc), binding, point(1), point(16)), /UNEXPECTED_DELTA/);
  assert.deepEqual(g.pages, [[2, 5], [6, 9], [10, 13], [14, 16]]);
});

test('partitioned frame, retained scanner and cold scan reject the same cross-boundary duplicate', async () => {
  const f = fixture({ duplicate: true });
  const verify = createTipDelta({ offlineBlockRpc: f.rpc });
  await verify(f.request(17));
  await assert.rejects(verify(f.request(18)), /DUPLICATE_TRANSACTION/);
  await assert.rejects(createTipDelta({ offlineBlockRpc: f.rpc })(f.request(18)), /DUPLICATE_TRANSACTION/);
  const g = fixture({ duplicate: true });
  const history = { end: point(1), seen: new Set() };
  await extend(g.rpc, binding, point(1), point(17), [], history);
  await assert.rejects(extend(g.rpc, binding, point(17), point(18), [], history), /DUPLICATE_TRANSACTION/);
  assert.deepEqual(history.end, point(17));
  assert.equal(history.seen.size, 16 * 236);
});

test('failed frame cannot commit staged transactions or move the suffix boundary', async () => {
  const f = fixture();
  const history = { end: point(1), seen: new Set() };
  await assert.rejects(extend(f.rpc, binding, point(1), point(3), [], history,
    () => { throw Error('CHECKPOINT_HEAD_CHANGED'); }), /CHECKPOINT_HEAD_CHANGED/);
  assert.equal(history.seen.size, 0);
  await assert.rejects(extend(f.rpc, binding, point(3), point(4), [], history), /NONCONTIGUOUS_SUFFIX/);
  await extend(f.rpc, binding, point(1), point(4), [], history);
  assert.equal(history.seen.size, 708);
});

test('canonical end changes after dense suffix; #129 requires full replay after failure', async () => {
  const f = fixture();
  let reorg = false;
  const rpc = async (method, params) => {
    const result = await f.rpc(method, params);
    if (reorg && method === 'eth_getBlockByNumber' && params[0] === '0x12' && f.batches.includes(18))
      return { ...result, hash: id('fork') };
    return result;
  };
  const verify = createTipDelta({ offlineBlockRpc: rpc });
  await verify({ ...f.request(17), rpc });
  reorg = true;
  await assert.rejects(verify({ ...f.request(18), rpc }), /DELTA_REORG/);
  f.batches.length = 0;
  await assert.rejects(extend(rpc, binding, point(17), point(18)), /DELTA_REORG/);
  reorg = false;
  f.batches.length = 0;
  const result = await verify({ ...f.request(18), rpc });
  assert.equal(result.transactions, 17 * 236);
  assert.deepEqual(f.batches, Array.from({ length: 17 }, (_, i) => 2 + i));
});

test('funding cold replay covers a 17-block gap, rejecting a moving close on either side of the boundary', async () => {
  const f = fixture();
  let latest = 17;
  const rpc = async (method, params) => {
    if (method === 'eth_getBlockByNumber' && params[0] === 'latest') return point(latest++);
    if (method === 'eth_getCode') return '0x';
    if (method === 'eth_getTransactionCount' || method === 'eth_getBalance') return '0x0';
    return f.rpc(method, params);
  };
  const context = { accounts: { A: toBeHex(500, 20) }, profile: { funding: [], bootstrap: [], demo: [],
    initialBalancesWei: { A: '0' }, initialNonces: { A: '0' } } };
  const reopen = () => audit({ rpc, binding: { ...binding, start: point(1) }, context }, { entries: [], seal: binding.ledger });
  await assert.rejects(reopen(), /AUDIT_HEAD_DRIFT/);
  latest = 18;
  await assert.rejects(reopen(), /AUDIT_HEAD_DRIFT/);
  assert.equal(f.batches.length, 16 + 17);
});
