import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// Same throughput (not billing) assumptions as #132. Genesis comes from the
// owned test harness, so count it as a logical read but not a loopback POST.
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_getBlockByNumber: 20, eth_getBalance: 20,
  eth_getTransactionCount: 20, eth_getCode: 20, eth_getTransactionByHash: 20,
  eth_getBlockReceipts: 500, eth_getTransactionReceipt: 20, eth_call: 26, eth_gasPrice: 20, eth_estimateGas: 20, eth_getLogs: 60 };

export function summarize(waves, latency) {
  let ms = 0, cu = 0, rpc = 0, posts = 0, left = 0, window = 0, peak10s = 0;
  const starts = [], methods = {};
  for (const wave of waves) {
    const start = latency == null ? wave.start - waves[0].start : ms;
    starts.push(start);
    for (const method of wave.methods) methods[method] = (methods[method] ?? 0) + 1;
    rpc += wave.methods.length;
    posts += wave.posts;
    cu += wave.cu;
    window += wave.cu;
    while (start - starts[left] >= 10000) window -= waves[left++].cu;
    peak10s = Math.max(peak10s, window);
    ms = start + (latency == null ? wave.elapsed : Math.max(latency, wave.cu * 1000 / 240));
  }
  return { rpc, posts, methods, cu, waves: waves.length, peak10s, ms: Math.ceil(ms) };
}

// Record at dispatch, not settlement: a slow batch can contain independently
// paced retries. Keep their actual order and use the account clock if supplied.
export function startWave(trace, batch, cu, start) {
  const wave = { stage: trace.stage, gate: trace.gate, start: trace.now?.() ?? start,
    methods: batch.map(item => item.method), cu, posts: 0 };
  for (const item of batch)
    if (item.method !== 'eth_getBlockByNumber' || item.params[0] !== '0x0') wave.posts++;
  trace.waves.push(wave);
  return wave;
}

// Flush independent reads together, drain all queued work on error. No transport
// retry, coalescing or cached state. Pacing debt survives gate/row boundaries.
export function meter(read, trace) {
  const queue = [];
  let busy = false, due = 0, failed;
  async function flush() {
    while (queue.length) {
      // Never combine two dense blocks or run them beside other reads.
      let width = 0;
      while (width < 4 && width < queue.length && queue[width].method !== 'eth_getBlockReceipts') width++;
      const batch = queue.splice(0, width || 1);
      if (trace.pace) while (performance.now() < due) await sleep(Math.ceil(due - performance.now()));
      const cu = batch.reduce((sum, item) => sum + costs[item.method], 0);
      if (trace.admission) {
        try { await trace.admission.wave(cu); }
        catch (error) {
          failed = error;
          for (const item of [...batch, ...queue.splice(0)]) item.reject(error);
          break;
        }
      }
      const start = performance.now();
      due = start + cu * 1000 / 240;
      const wave = startWave(trace, batch, cu, start);
      const results = await Promise.allSettled(batch.map(async item => read(item.method, item.params)));
      wave.elapsed = performance.now() - start;
      const error = results.find(result => result.status === 'rejected');
      if (error) {
        failed = error.reason;
        for (const item of [...batch, ...queue.splice(0)]) item.reject(failed);
        break;
      }
      batch.forEach((item, i) => item.resolve(results[i].value));
    }
    busy = false;
  }
  return (method, params = []) => {
    assert.ok(Object.hasOwn(costs, method), `Unexpected read: ${method}`);
    if (failed) return Promise.reject(failed);
    const item = Promise.withResolvers();
    queue.push({ method, params, ...item });
    if (!busy) { busy = true; queueMicrotask(flush); }
    return item.promise;
  };
}
