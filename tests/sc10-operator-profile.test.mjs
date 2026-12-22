import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from './helpers/sc10-academic-transport.mjs';
import { costs, operatorAdmission, operatorLimit, operatorReads } from './helpers/sc10-operator-admission.mjs';
import { createProfile } from './helpers/sc10-operator-profile.mjs';

async function fixture(limit = operatorLimit) {
  let time = 0;
  const now = () => time, advance = ms => { time += ms; };
  const admission = await operatorAdmission({ now, sleep: advance, limit });
  const trace = createProfile(now);
  trace.mark(0, 'review');
  return { admission, trace, advance, rpc: read => operatorReads(read, admission, trace) };
}

test('concurrent read retries cost tCU and POSTs, not extra logical or duplicate requests', async () => {
  const { rpc, trace } = await fixture();
  const calls = [];
  const read = rpc(async method => {
    calls.push(method);
    if (calls.length <= 2) throw new DOMException('read', 'TimeoutError');
    return method;
  });
  const methods = ['eth_call', 'eth_getBalance', 'eth_getBalance', 'eth_getBlockByNumber'];
  assert.deepEqual(await Promise.all(methods.map(method => read(method, ['0x0']))), methods);
  assert.deepEqual(calls, [...methods, 'eth_call', 'eth_getBalance']);
  const { summary, stages, rows, waves } = trace.report();
  for (const stats of [summary, stages.review, rows.F1, rows.F1.stages.review]) {
    assert.equal(stats.rpc, 4);
    assert.equal(stats.attempts, 6);
    assert.equal(stats.posts, 5); // local genesis is not a POST
    assert.equal(stats.retries, 2);
    assert.deepEqual(stats.retryMethods, { eth_call: 1, eth_getBalance: 1 });
    assert.equal(stats.retryCu, 46);
    assert.equal(stats.cu, 132);
    assert.equal(stats.peak10s, 132);
    assert.deepEqual(stats.methods, { eth_call: 1, eth_getBalance: 2, eth_getBlockByNumber: 1 });
    assert.deepEqual(stats.methodCu, { eth_call: 52, eth_getBalance: 60, eth_getBlockByNumber: 20 });
    assert.deepEqual(stats.duplicateMethods, { eth_getBalance: 1 });
    assert.equal(stats.withinStageDuplicates, 1);
  }
  assert.deepEqual(waves.map(w => w.cu), [86, 26, 20]);
  assert.deepEqual(waves.filter(w => w.retry).map(w => w.methods), [['eth_call'], ['eth_getBalance']]);
});

test('an exhausted retry counts at its paced start; unissued queued reads cost nothing', async () => {
  const { rpc, trace } = await fixture(500);
  const calls = [];
  const read = rpc(async method => {
    calls.push(method);
    throw new Error('RPC_TIMEOUT');
  });
  await Promise.all([assert.rejects(read('eth_getBlockReceipts'), /RPC_SLOW/),
    assert.rejects(read('eth_call'), /RPC_SLOW/)]);
  assert.deepEqual(calls, ['eth_getBlockReceipts', 'eth_getBlockReceipts']);
  const { summary, waves } = trace.report();
  assert.equal(summary.rpc, 1);
  assert.equal(summary.attempts, 2);
  assert.equal(summary.posts, 2);
  assert.equal(summary.cu, 1000);
  assert.equal(summary.retryCu, 500);
  assert.equal(summary.peak10s, 500);
  assert.deepEqual(waves.map(w => w.start), [0, 10000]);
});

test('no retry for a write, ambiguous disconnect, quota rejection or active-quote timeout', async () => {
  const { admission, rpc, trace } = await fixture();
  let calls = 0;
  const fail = error => rpc(async () => { calls++; throw error; });
  assert.throws(() => fail(new Error('RPC_TIMEOUT'))('eth_sendRawTransaction'), /Unexpected read/);
  await assert.rejects(fail(new Error('ECONNRESET'))('eth_getBalance'), /ECONNRESET/);
  await assert.rejects(fail({ status: 429 })('eth_getBalance'), /RPC_QUOTA/);
  await admission.beforeQuote();
  await assert.rejects(fail(new Error('RPC_TIMEOUT'))('eth_call'), /RPC_SLOW/);
  admission.beforeSign({}, false);
  await assert.rejects(fail(new Error('RPC_TIMEOUT'))('eth_call'), /RPC_SLOW/);
  const { summary } = trace.report();
  assert.equal(calls, 4);
  assert.equal(summary.attempts, calls);
  assert.equal(summary.retries, 0);
  assert.equal(summary.cu, 92);
});

// Offline sensitivity only: every read in a wave sees the same one-way delay.
// Other users' arrivals are already in provider time, outside the client pacer.
function providerPeak(waves, delay, shared = []) {
  const arrivals = waves.map(wave => ({ ...wave, start: wave.start + delay(wave.start) }));
  for (const { start, method } of shared)
    arrivals.push({ start, methods: [method], cu: costs[method], posts: 1, elapsed: 0 });
  return summarize(arrivals.sort((a, b) => a.start - b.start)).peak10s;
}

test('client headroom does not guarantee a 3000-tCU arrival window under jitter or account sharing', async () => {
  const { advance, rpc, trace } = await fixture();
  const read = rpc(async () => {});
  for (let i = 0; i < 5; i++) {
    await read('eth_getBlockReceipts');
    advance(200); // RTT; both modeled one-way delays fit
  }
  await Promise.all([read('eth_blockNumber'), read('eth_getBalance'), read('eth_getTransactionReceipt')]);
  advance(200);
  await read('eth_getBlockReceipts'); // paced to exactly 10s after the first dense read
  const { summary, waves } = trace.report();
  assert.equal(summary.peak10s, 2550);
  assert.equal(waves.at(-1).start, 10000);
  const fixed = () => 100, variable = start => start === 0 ? 150 : 50;
  const shared = [{ start: 500, method: 'eth_getBlockReceipts' }];
  assert.equal(providerPeak(waves, fixed), 2550);
  assert.equal(providerPeak(waves, variable), 3050);
  assert.equal(providerPeak(waves, fixed, shared), 3050);
  assert.equal(providerPeak(waves, variable, shared), 3550);
});
