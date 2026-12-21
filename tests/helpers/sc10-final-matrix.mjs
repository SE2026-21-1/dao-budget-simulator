// Offline projection only. Input is the moving Anvil capture, not a provider.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const gates = ['quote', 'load', 'sign', 'signed', 'dispatch'];
const header = 'eth_getBlockByNumber';
const model = {
  kind: 'OFFLINE_PROJECTION_NOT_WALL_TIME',
  rtts: [113, 162, 211, 'jitter'], jitterMs: [150, 187.5, 150, 300, 112.5], humanMs: [15000, 20000],
  phaseMs: Array.from({ length: 12 }, (_, i) => 1000 * i), blockMs: 12000, txPerBlock: 236,
  cuPerSecond: 240, limit10s: 3000, deadlineMs: 60000, maxRefreshesPerGate: 2,
  b16ProxyMs: { otherDurable: 2310.87 - 316.89, load: 112.11, sign: 3.83, signedPersistence: 316.89 },
  scope: 'One row from a verified cursor at q; phase = head age at q. Captured preWaves seed jitter, debt and peak only. RPC/cu and qMs end at first stop or dispatch check; no send, K2 or audit.',
  fixedControl: 'Unloaded moving capture, including its forced refresh, without synthetic head changes. Outside acceptance.',
};
// Exact ticks for hundredths of a millisecond and 1000/240 ms per tCU.
const ticks = 300, cost = 1000 * ticks / model.cuPerSecond;
const ms = value => Number((value / ticks).toFixed(3));
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_call: 26, eth_getLogs: 60,
  eth_getBlockByNumber: 20, eth_getBalance: 20, eth_getCode: 20, eth_getTransactionCount: 20,
  eth_getTransactionByHash: 20, eth_getTransactionReceipt: 20, eth_gasPrice: 20, eth_estimateGas: 20,
  eth_getBlockReceipts: 500 };
const shape = waves => waves.map(w => w.methods);

function templates({ row, waves, preWaves }) {
  assert.ok(preWaves.length && waves.length);
  for (const group of [preWaves, waves]) for (const { methods, cu } of group) {
    assert.ok(methods.length >= 1 && methods.length <= 4);
    assert.equal(cu, methods.reduce((sum, method) => sum + costs[method], 0));
  }
  const fixed = Object.groupBy(waves, w => w.gate);
  assert.deepEqual(Object.keys(fixed), gates);
  assert.deepEqual(waves, gates.flatMap(g => fixed[g]));
  assert.deepEqual(shape(fixed.quote), [['eth_gasPrice'], [header], ['eth_estimateGas'], [header]]);
  const retry = fixed.load.findIndex((w, i) => i > 0 && w.methods.includes('eth_chainId'));
  assert.ok(retry > 0, `${row}: missing forced load refresh`);
  const load = fixed.load.slice(0, retry);
  // At one empty mined block: scanner header with pager anchor, logs, pager
  // close, canonical pair. Locate the boundary rather than assuming a length.
  function withoutSuffix(observation) {
    const end = observation.findIndex(w => w.methods.includes('eth_gasPrice'));
    assert.deepEqual(shape(observation.slice(3, end)), [[header, header], ['eth_getLogs'], [header], [header, header]]);
    return observation.slice(0, 3).concat(observation.slice(end));
  }
  assert.deepEqual(shape(withoutSuffix(fixed.load.slice(retry))), shape(load));
  const base = { load, sign: fixed.sign, signed: withoutSuffix(fixed.signed), dispatch: fixed.dispatch };
  for (const observation of Object.values(base)) {
    assert.deepEqual(shape(observation.slice(0, 3)), [['eth_chainId', header, header, header], ['eth_blockNumber'], [header]]);
    assert.ok(observation[3].methods.includes('eth_gasPrice'));
    assert.deepEqual(observation.at(-1).methods, [header, header, 'eth_blockNumber']);
    assert.equal(observation.filter(w => w.methods.includes('eth_chainId')).length, 1);
    assert.ok(!observation.some(w => w.methods.includes('eth_getLogs')));
  }
  return { row, preWaves, fixed, base };
}

function project({ row, preWaves, fixed, base }, rtt, humanMs, phaseMs) {
  const control = phaseMs === null;
  const starts = [], charges = [], marginMs = {}, gateEndMs = {};
  let now = 0, due = 0, left = 0, rolling = 0, peak10s = 0, rpc = 0, cu = 0;
  let cursor = 0, refreshes = 0, denseBlocks = 0, gate = 'prepare', stop = null;
  const quota = Symbol('quota');
  function wave(count, charge) {
    const start = Math.max(now, due);
    const latency = rtt === 'jitter' ? model.jitterMs[starts.length % model.jitterMs.length] : rtt;
    while (left < starts.length && start - starts[left] >= 10000 * ticks) rolling -= charges[left++];
    starts.push(start);
    charges.push(charge);
    rolling += charge;
    peak10s = Math.max(peak10s, rolling);
    rpc += count;
    cu += charge;
    due = start + charge * cost;
    now = start + latency * ticks;
    if (rolling > model.limit10s) throw quota;
    return start;
  }
  const recorded = w => wave(w.methods.length, w.cu);
  const headers = count => wave(count, count * costs[header]);
  function scan(span) {
    // Even the last attempt starts before q+57s. At most five advances
    // since q, so every block header fits the scanner's eight workers.
    assert.ok(span > 0 && span <= 5);
    const bounds = Math.min(2, span);
    for (let n = span + bounds; n > 0; n -= 4) headers(Math.min(n, 4));
    for (let i = 0; i < span; i += 4) wave(1, costs.eth_getLogs);
    headers(bounds);
    for (let i = 0; i < span; i++) {
      denseBlocks++;
      wave(1, costs.eth_getBlockReceipts);
    }
    headers(2);
  }
  for (const w of preWaves) recorded(w);
  const preMs = ms(now), preRpc = rpc, preCu = cu;
  rpc = cu = 0;
  // The fence starts immediately before the fee request, not after it.
  const q = now, elapsed = () => now - q;
  const height = start => Math.floor((start - q + phaseMs * ticks) / (model.blockMs * ticks));
  let staged = 0;
  function observe(observation) {
    const open = height(recorded(observation[0]));
    if (height(recorded(observation[1])) !== open) {
      headers(1); // fundingFrameR2 advanced(): latest recheck before rejection
      return false;
    }
    recorded(observation[2]); // always recheck the committed cursor
    if (staged > cursor) headers(1); // provisional end recheck
    if (open > staged) scan(open - staged);
    for (let i = 3; i < observation.length; i++) recorded(observation[i]);
    staged = open;
    if (height(starts.at(-1)) !== open) return false;
    cursor = open;
    return true;
  }
  const proxy = model.b16ProxyMs;
  const addMs = duration => { now += Math.round(duration * ticks); };
  try {
    for (gate of gates) {
      const start = now;
      if (gate === 'quote' || control) {
        for (const w of fixed[gate]) recorded(w);
        if (gate === 'load') refreshes++;
      } else {
        for (let attempt = 0; ; attempt++) {
          if (elapsed() >= (model.deadlineMs - 3000) * ticks) { stop = `${gate}:expired`; break; }
          if (observe(base[gate])) break;
          if (attempt === model.maxRefreshesPerGate) { stop = `${gate}:churn`; break; }
          refreshes++;
        }
        if (stop) break;
      }
      if (gate === 'quote') addMs(humanMs);
      const floor = gate === 'quote' || gate === 'load' ? 20000 * ticks : gate === 'sign'
        ? Math.max(13000 * ticks, 2 * (now - start) + 3000 * ticks) : 3000 * ticks;
      const margin = model.deadlineMs * ticks - elapsed() - floor;
      marginMs[gate] = ms(margin);
      gateEndMs[gate] = ms(elapsed());
      if (margin <= 0) { stop = `${gate}:floor`; break; }
      if (gate === 'quote') addMs(proxy.otherDurable);
      if (gate === 'load') addMs(proxy.load);
      if (gate === 'sign') addMs(proxy.sign + proxy.signedPersistence);
    }
  } catch (error) {
    if (error !== quota) throw error;
    stop = `${gate}:quota`;
  }
  assert.equal(stop === null, Object.keys(marginMs).length === gates.length && Object.values(marginMs).every(m => m > 0));
  assert.ok(refreshes <= 4 * model.maxRefreshesPerGate);
  return { row, rtt, humanMs, phaseMs, stop, gateEndMs, marginMs, refreshes, denseBlocks,
    rpc, cu, peak10s, qMs: ms(elapsed()), preMs, preRpc, preCu };
}

function summarize(cases) {
  const firstFailures = {}, minMarginMs = {}, evaluated = {};
  const failed = new Set(), rows = new Set();
  let pass = 0, maxQMs = 0, maxPeak10s = 0, totalRpc = 0, totalCu = 0, totalRefreshes = 0, totalDenseBlocks = 0;
  for (const c of cases) {
    rows.add(c.row);
    if (c.stop) {
      firstFailures[c.stop] = (firstFailures[c.stop] ?? 0) + 1;
      failed.add(c.row);
    } else pass++;
    maxQMs = Math.max(maxQMs, c.qMs);
    maxPeak10s = Math.max(maxPeak10s, c.peak10s);
    totalRpc += c.rpc;
    totalCu += c.cu;
    totalRefreshes += c.refreshes;
    totalDenseBlocks += c.denseBlocks;
  }
  for (const gate of gates) {
    const margins = cases.flatMap(c => c.marginMs[gate] ?? []);
    evaluated[gate] = margins.length;
    minMarginMs[gate] = margins.length ? Math.min(...margins) : null;
  }
  assert.equal(pass + Object.values(firstFailures).reduce((a, b) => a + b, 0), cases.length);
  return { cases: cases.length, pass, rowsPassed: rows.size - failed.size, firstFailures, evaluated, minMarginMs,
    maxQMs, maxPeak10s, totalRpc, totalCu, totalRefreshes, totalDenseBlocks };
}

assert.equal(process.argv.length, 3, 'node tests/helpers/sc10-final-matrix.mjs <moving.json>');
const input = JSON.parse(readFileSync(process.argv[2], 'utf8')).rows;
assert.deepEqual(input.map(r => r.row), Array.from({ length: 23 }, (_, i) => i < 6 ? `F${i + 1}` : `B${i - 5}`));
const traces = input.map(templates);
const cases = [], byScenario = [], fixedControl = [];
for (const rtt of model.rtts) for (const humanMs of model.humanMs) {
  const start = cases.length;
  for (const trace of traces) {
    for (const phase of model.phaseMs) cases.push(project(trace, rtt, humanMs, phase));
    if (['B11', 'B12', 'B17'].includes(trace.row)) fixedControl.push(project(trace, rtt, humanMs, null));
  }
  byScenario.push({ rtt, humanMs, ...summarize(cases.slice(start)) });
}
const rows = traces.map(({ row }) => ({ row, ...summarize(cases.filter(c => c.row === row)) }));
assert.equal(cases.length, 2208);
assert.equal(fixedControl.length, 24);
assert.ok(rows.every(r => r.cases === 96));
console.log(JSON.stringify({ model, summary: summarize(cases), byScenario, rows, fixedControl, cases }));
