// Test-only telemetry. Account time includes virtual sleeps; wallMs measures
// actual host elapsed time. Neither is an input to the operator's decisions.
import assert from 'node:assert/strict';
import { summarize } from './sc10-academic-transport.mjs';
import { costs, sendCU } from './sc10-operator-admission.mjs';

const send = 'eth_sendRawTransaction';
const rowName = index => index == null || index >= 23 ? null : index < 6 ? `F${index + 1}` : `B${index - 5}`;

function totals(spans, waves) {
  const stats = summarize(waves);
  const methodCu = {}, duplicateMethods = {};
  for (const [method, count] of Object.entries(stats.methods))
    methodCu[method] = count * (method === send ? sendCU : costs[method]);
  assert.equal(Object.values(methodCu).reduce((sum, value) => sum + value, 0), stats.cu);
  // rpc/methods count logical requests. attempts includes every invocation
  // (even a failed retry); posts excludes the locally served genesis fixture.
  // CU, methodCu and rolling peaks include all debits at their own starts.
  const attempts = stats.rpc, retryMethods = {};
  let retryCu = 0;
  for (const wave of waves) {
    if (!wave.retry) continue;
    const [method] = wave.methods;
    stats.rpc--;
    stats.methods[method]--;
    retryMethods[method] = (retryMethods[method] ?? 0) + 1;
    retryCu += wave.cu;
  }
  let ms = 0, wallMs = 0, duplicates = 0, withinStageDuplicates = 0;
  for (const span of spans) {
    ms += span.ms;
    wallMs += span.wallMs;
    withinStageDuplicates += span.withinStageDuplicates;
    for (const [method, count] of Object.entries(span.duplicateMethods)) {
      duplicates += count;
      duplicateMethods[method] = (duplicateMethods[method] ?? 0) + count;
    }
  }
  return { ...stats, attempts, retries: attempts - stats.rpc, retryMethods, retryCu, methodCu,
    duplicates, duplicateMethods, withinStageDuplicates, ms, wallMs, spans: spans.length };
}

function byStage(spans, waves) {
  const groups = Object.groupBy(waves, wave => wave.stage);
  return Object.fromEntries(Object.entries(Object.groupBy(spans, span => span.stage))
    .map(([stage, parts]) => [stage, totals(parts, groups[stage] ?? [])]));
}

export function createProfile(now) {
  const origin = now(), wall = performance.now();
  const waves = [], spans = [], seen = new Map();
  let current, lastRow;
  const trace = { waves, now: () => now() - origin, stage: 'setup', mark, request, report };

  function finish(at, elapsed) {
    return { ...current, ms: at - current.start, wallMs: elapsed - current.wallStart,
      waves: waves.length - current.offset };
  }

  function mark(index, stage) {
    const start = now() - origin, wallStart = performance.now() - wall;
    if (current) spans.push(finish(start, wallStart));
    trace.stage = stage;
    current = { row: rowName(index), stage, start, wallStart, offset: waves.length,
      duplicateMethods: {}, withinStageDuplicates: 0 };
    // Sends bypass the read-only meter. Mark once at the final dispatch gate;
    // no raw transaction enters the collector. This counts attempts, not ACKs.
    if (stage === 'send') {
      waves.push({ stage, start, methods: [send], cu: sendCU, posts: 1 });
    }
  }

  // Called in meter order after account admission, once per logical read.
  // Exact wire-parameter repetition within one row is not evidence of safe
  // reuse: latest/pending may have changed, including across stage boundaries.
  function request(method, params) {
    if (current.row !== lastRow) {
      seen.clear();
      lastRow = current.row;
    }
    const key = JSON.stringify([method, params]);
    let stages = seen.get(key);
    if (!stages) seen.set(key, stages = new Set());
    else {
      const counts = current.duplicateMethods;
      counts[method] = (counts[method] ?? 0) + 1;
      if (stages.has(current.stage)) current.withinStageDuplicates++;
    }
    stages.add(current.stage);
  }

  function report() {
    const timeline = [...spans, finish(now() - origin, performance.now() - wall)];
    const samples = [];
    for (const span of timeline) {
      for (let i = span.offset; i < span.offset + span.waves; i++) {
        const wave = waves[i];
        assert.equal(wave.stage, span.stage);
        samples.push({ row: span.row, stage: span.stage, start: wave.start, methods: wave.methods,
          cu: wave.cu, posts: wave.posts, elapsed: wave.elapsed ?? span.wallMs, retry: wave.retry });
      }
    }
    const rows = {}, grouped = Object.groupBy(samples, wave => wave.row);
    for (const [row, parts] of Object.entries(Object.groupBy(timeline, span => span.row))) {
      if (row === 'null') continue;
      const reads = grouped[row] ?? [];
      rows[row] = { ...totals(parts, reads), stages: byStage(parts, reads) };
    }
    return { summary: totals(timeline, samples), stages: byStage(timeline, samples), rows, timeline, waves: samples };
  }

  mark(null, 'setup');
  return trace;
}
