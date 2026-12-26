// Fake-only, six small virtual runs. No public transport, actual store or private input.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { measureSyntheticBoundary } from '../../../scripts/sc10_measure_funding_latency.mjs';
const [baselineRoot, candidateRoot, output] = process.argv.slice(2);
assert(baselineRoot && candidateRoot && output, 'explicit disposable baseline, candidate and new output required');
const hash = value => createHash('sha256').update(value).digest('hex');
const latencyMs = 187.65634399999544, firstRowK2Ms = 60000;
const allowances = { humanReviewMs: 30000, privateSignFsyncMs: 20000, safetyMs: 30000, pollingMs: 8000 };
const allowanceMs = Object.values(allowances).reduce((sum, value) => sum + value, 0);
const multiset = row => {
  const counts = new Map();
  for (const request of row.requests) {
    // Never retain raw signed transaction bytes in comparison evidence.
    const key = request.method === 'eth_sendRawTransaction' ? request.method : JSON.stringify([request.method, request.params]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b));
};
const result = { format: 'sc10-proof-scheduling-comparison-v1', kind: 'SYNTHETIC_MODEL_NOT_AUTHORITY',
  baselineRoot: resolve(baselineRoot), candidateRoot: resolve(candidateRoot), latencyMs, firstRowK2Ms,
  separateProposedUnmeasuredAllowances: allowances, status: 'TIMING_NO_GO', rows: [] };
for (const prefix of [0, 2, 4]) {
  const baseline = await measureSyntheticBoundary({ root: baselineRoot, prefix, latencyMs, firstRowK2Ms });
  const candidate = await measureSyntheticBoundary({ root: candidateRoot, prefix, latencyMs, firstRowK2Ms });
  for (const row of [baseline, candidate]) {
    assert.equal(row.enforceExpiry, true); assert.equal(row.failure, null);
    assert.equal(row.sends.length, 2); assert.equal(row.signs.length, 2); assert(row.maxOutstanding <= 4);
    assert(row.sends.every(send => send.atMs < 300000 && send.persistedStatus === 'SIGNED'));
  }
  const observations = multiset(baseline); assert.deepEqual(multiset(candidate), observations);
  assert.deepEqual(candidate.finalJournalRecords, baseline.finalJournalRecords);
  assert.deepEqual(candidate.retainedBefore, baseline.retainedBefore);
  assert.equal(candidate.logicalRequestsThroughLastDispatch, baseline.logicalRequestsThroughLastDispatch);
  assert(candidate.lastDispatchMs <= baseline.lastDispatchMs);
  const compact = row => {
    const waves = Math.round((row.lastDispatchMs - firstRowK2Ms) / latencyMs);
    return { helperHead: row.helperHead, executionSha256: row.executionSha256,
      independentReadsSha256: row.independentReadsSha256, lastDispatchMs: row.lastDispatchMs,
      logicalRequestsThroughLastDispatch: row.logicalRequestsThroughLastDispatch,
      logicalRequestsCompleteRun: row.logicalRequests, maxOutstanding: row.maxOutstanding,
      dependencyWavesBeforeLastDispatch: waves, virtualFinalObservationMs: row.virtualElapsedMs,
      cpuWallMs: row.cpuWallMs, sealed: row.sealed, resultStatus: row.resultStatus,
      requestMultisetSha256: hash(JSON.stringify(multiset(row))),
      finalRecordsSha256: hash(JSON.stringify(row.finalJournalRecords)),
      scenarios: [106.47999535544213, latencyMs, 143.99].map(ms => ({ perCallAssumptionMs: ms,
        lastDispatchPlusSeparateAllowancesMs: Math.round((waves * ms + firstRowK2Ms + allowanceMs) * 1000) / 1000,
        note: 'arithmetic projection, not an additional engine run, bound, percentile or TTL PASS' })),
      phases: row.stages.filter((stage, index, all) => index === 0 || stage.phase !== all[index - 1].phase),
      signs: row.signs, sends: row.sends };
  };
  result.rows.push({ prefix, toPrefix: prefix + 2, sameLogicalObservations: true,
    sameRetainedHistoryAndFinalRecords: true, baseline: compact(baseline), candidate: compact(candidate) });
}
result.sourceHashes = Object.fromEntries(await Promise.all(['scripts/sc10_case_execution.mjs',
  'scripts/sc10_measure_funding_latency.mjs', 'scripts/sc10_independent_reads.mjs',
  'tests/helpers/sc10-funding-synthetic.mjs'].map(async path => [path,
  { baseline: hash(await readFile(resolve(baselineRoot, path))), candidate: hash(await readFile(resolve(candidateRoot, path))) }])));
await writeFile(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: result.status, pairs: result.rows.length, engineRuns: 6,
  sameLogicalObservations: true, sameRetainedHistoryAndFinalRecords: true, output }));
