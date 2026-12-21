import assert from 'node:assert/strict';
import { test } from 'node:test';
import { id, toQuantity, toBeHex } from 'ethers';
import { createIncrementalDelta, createTipDelta, verifyDelta } from '../scripts/sc10_checkpoint_delta.mjs';

function fixture(height = 3, density = 2) {
  const addresses = Array.from({ length: 5 }, (_, i) => toBeHex(i + 1, 20));
  const binding = { caseId: 'synthetic', chainId: 11155111, source: 'e17ef61', policy: 'r2', prefix: 1, ledger: id('ledger') };
  const rows = new Map();
  const blocks = Array.from({ length: height + 1 }, (_, n) => {
    const hash = id(`block ${n}`), number = toQuantity(n);
    const transactions = Array.from({ length: n ? density : 0 }, (_, i) => {
      const transactionHash = toBeHex(n * density + i, 32);
      const slot = { transactionHash, transactionIndex: toQuantity(i), blockNumber: number, blockHash: hash };
      rows.set(transactionHash, { ...slot, status: '0x1', logs: [] });
      return transactionHash;
    });
    return { number, hash, parentHash: id(`block ${n - 1}`), transactions };
  });
  const row = (n, i = 0) => rows.get(blocks[n].transactions[i]);
  function event(n) {
    const { logs, status, ...slot } = row(n);
    logs.push({ ...slot, removed: false, address: addresses[0], logIndex: '0x0', topics: [id('event')], data: '0x' });
  }
  event(1);
  const counts = { calls: 0, waves: 0 };
  let pending = false;
  // Unit-latency transport: calls submitted before the next microtask share a wave.
  async function rpc(method, [arg] = []) {
    counts.calls++;
    if (!pending) {
      pending = true;
      counts.waves++;
      queueMicrotask(() => { pending = false; });
    }
    switch (method) {
      case 'eth_getBlockByNumber': return structuredClone(blocks[Number(arg)]);
      case 'eth_getTransactionReceipt': return structuredClone(rows.get(arg));
      case 'eth_getLogs': return structuredClone([...rows.values()].flatMap(r => r.logs).filter(log =>
        Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock) && arg.address.includes(log.address)));
      case 'eth_blockNumber': return toQuantity(height + 2);
      default: assert.fail(method);
    }
  }
  const request = (n = height) => ({ rpc, from: blocks[0], to: blocks[n], addresses, binding, receipts: [structuredClone(row(1))] });
  async function measure(verify, input, calls, waves) {
    counts.calls = counts.waves = 0;
    const result = await verify(input);
    assert.deepEqual(counts, { calls, waves });
    return result;
  }
  return { blocks, rows, row, event, request, measure };
}

test('dense replay: full, repeat, one-block suffix, hash-bound extension and cold restart', async () => {
  const small = fixture(2, 200);
  await small.measure(verifyDelta, small.request(), 406, 52);
  const { measure, request, blocks } = fixture(16, 100);
  const full = await measure(verifyDelta, request(), 1620, 203);
  assert.deepEqual(full, { blocks: '16', transactions: 1600, logs: 1 });
  assert.deepEqual(await measure(verifyDelta, request(), 1620, 203), full);
  await measure(verifyDelta, { ...request(), from: blocks[15], receipts: [] }, 105, 15);
  const verify = createIncrementalDelta();
  await measure(verify, request(15), 1519, 191);
  assert.deepEqual(await measure(verify, request(), 107, 16), full);
  assert.deepEqual(await measure(verify, request(), 3, 1), full);
  assert.deepEqual(await measure(createIncrementalDelta(), request(), 1620, 203), full);
});

for (const key of ['caseId', 'chainId', 'source', 'policy', 'prefix', 'ledger']) {
  test(`changed ${key} cannot import an old checkpoint`, async () => {
    const { request, rows, row } = fixture();
    const verify = createIncrementalDelta();
    await verify(request());
    const input = request();
    input.binding[key] = 'different';
    rows.delete(row(2).transactionHash);
    await assert.rejects(verify(input), /DELTA_RECEIPT/);
  });
}

test('receipt identity is owned; changed journal and caller-supplied cursor cannot skip audit', async () => {
  const { request } = fixture();
  const verify = createIncrementalDelta(), input = request();
  await verify(input);
  input.receipts[0].logs[0].data = '0x11';
  input.checkpoint = input.to;
  await assert.rejects(verify(input), /DELTA_IDENTITY/);
  await assert.rejects(createIncrementalDelta()(input), /DELTA_IDENTITY/);
});

for (const [name, corrupt, error] of [
  ['wrong hash', (f, input) => { input.to = { ...f.blocks[2], hash: id('wrong') }; }, /DELTA_REORG/],
  ['reorg at checkpoint', f => { f.blocks[2].hash = id('fork'); }, /DELTA_REORG/],
  ['history gap', f => { f.blocks[3].parentHash = f.blocks[1].hash; }, /DELTA_ANCESTRY/],
  ['missing receipt', f => f.rows.delete(f.row(3).transactionHash), /DELTA_RECEIPT/],
  ['unexpected event', f => f.event(3), /UNEXPECTED_DELTA/],
  ['duplicate across checkpoint', f => { f.blocks[3].transactions[0] = f.row(1).transactionHash; }, /DUPLICATE_TRANSACTION/],
  ['lost K2', (f, input) => { input.to = f.blocks[2]; input.rpc = (m, a) => m === 'eth_blockNumber' ? '0x3' : f.request().rpc(m, a); }, /DELTA_K2/],
]) test(`${name} fails closed and invalidates cursor`, async () => {
  const f = fixture(), verify = createIncrementalDelta();
  await verify(f.request(2));
  const input = f.request();
  corrupt(f, input);
  await assert.rejects(verify(input), error);
  const restored = fixture();
  await restored.measure(verify, restored.request(2), 10, 3);
});

test('duplicate transaction across 16-block chunks cannot evade full or incremental scan', async () => {
  const f = fixture(18);
  const verify = createIncrementalDelta();
  await verify(f.request(1));
  f.blocks[18].transactions[0] = f.row(2).transactionHash;
  await assert.rejects(verify(f.request()), /DUPLICATE_TRANSACTION/);
  await assert.rejects(verifyDelta(f.request()), /DUPLICATE_TRANSACTION/);
});

test('unrelated LOG5 cannot seed cold or incremental evidence even if protected logs match', async () => {
  const f = fixture();
  f.event(2);
  const log = f.row(2).logs[0];
  log.address = toBeHex(999, 20);
  log.topics = Array(5).fill(id('topic'));
  for (const verify of [createTipDelta(), createIncrementalDelta(), verifyDelta])
    await assert.rejects(verify(f.request()), /DELTA_LOG_ENCODING/);
  log.topics.pop();
  assert.equal((await createTipDelta()(f.request())).logs, 1);
});

test('duplicate log coordinate rejected even when journal, receipts and eth_getLogs agree', async () => {
  const f = fixture();
  f.event(1);
  await assert.rejects(createIncrementalDelta()(f.request()), /DELTA_LOG_INDEX/);
  await assert.rejects(verifyDelta(f.request()), /DELTA_LOG_INDEX/);
});
