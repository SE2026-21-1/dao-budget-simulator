#!/usr/bin/env node
// Offline arithmetic only: never imports an executor, transport, wallet or store.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const round = n => Math.round(n * 1000) / 1000;
export const INPUTS = Object.freeze({
  'docs/evidence/pr88-proof-deadlines/comparison.json': 'f920032ad57a671733d0b783df2181f0d8ea1a93fbf84802357422db3573453c',
  'docs/evidence/pr88-proof-deadlines/BOOTSTRAP.md': '95ae7ab5799e440722abdb0ff0a5a935570f66bede1bcbc8783c7abf18daf3ba',
  'docs/evidence/sc10-funding-read-latency-20261206/critical-path-summary.json': '21b526dd2d89d7f20179f5d672f3cc1b17d5054e04d72bcc7612bc9ffb8d779a',
  'docs/evidence/sc10-funding-read-latency-20261206/candidate-synthetic-prefix4-trace.json': 'f7e320fb3bba2402b123426877169b0ee94269cb7f205133ebfae73cf136c8dc',
  'scripts/sc10_measure_funding_latency.mjs': 'f2c3917c19c59bc8628b54dae947ffc7325c4e79734c690ade5de7c76223800d',
  'scripts/sc10_case_execution.mjs': '0768a6fbef1c7f7cdc778c957551840e097f7c844607d0adacd4a7fa2935277a',
  'scripts/sc10_case_bootstrap.mjs': '30125e66b9a0329b859038403593e7634dce926357571cf839a2021eb08e29ad',
});
export const TV1 = Object.freeze({
  revision: 'e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e',
  candidate: 'af404140284290a35d4bdcca6edc6fd64ad28107',
  classification: 'RETAINED_TV1_FULL_STAGE_OWNED_ANVIL_NOT_SEGMENT_TIMINGS_NOT_RERUN',
  summarySha256: '1a87485b240fa804135e4e73ba0a9687c095c43411cfaa355d1321c9925f7872',
  resultsSha256: '9b2fc3a81e1965f51fbf26188ad5c49176e78328ae17f3a464d68f88cc7b0e4e',
  reportSha256: 'e0ba3020c256805f5ff562515e6bc6f1dd2955e6f76ffd75d881c2ec01dbd232',
  // Extracted from that exact summary; no network fetch is performed by this calculator.
  phases: [
    { name: 'funding6', wallSeconds: 27.5873702, logicalCalls: 2761, persistenceSeconds: 15.9563535, fakeSigningSeconds: 0.0142021 },
    { name: 'bootstrap17', wallSeconds: 114.9923235, logicalCalls: 20876, persistenceSeconds: 43.8578204, fakeSigningSeconds: 0.0748377 },
  ],
  history: [
    { unrelatedTransactions: 0, calls: 1818, wallSeconds: 4.5877912 },
    { unrelatedTransactions: 10, calls: 1968, wallSeconds: 5.3681377 },
    { unrelatedTransactions: 50, calls: 2568, wallSeconds: 5.0886681 },
  ],
});

export function chainBudget(rows, inclusionBlocks, { blockSeconds = 12, descendants = 2,
  ttlSeconds = 300, humanSeconds = 30, privateSignFsyncSeconds = 20,
  safetySeconds = 30, pollingSeconds = 8 } = {}) {
  assert(Number.isInteger(rows) && rows > 0);
  assert(Number.isInteger(inclusionBlocks) && inclusionBlocks > 0);
  for (const value of [blockSeconds, descendants, ttlSeconds, humanSeconds, privateSignFsyncSeconds, safetySeconds, pollingSeconds])
    assert(Number.isFinite(value) && value >= 0);
  const perRow = (inclusionBlocks + descendants) * blockSeconds;
  const lastDispatchSeconds = (rows - 1) * perRow;
  const completionK2Seconds = rows * perRow;
  const proofHumanPrivateSeconds = ttlSeconds - lastDispatchSeconds - safetySeconds - pollingSeconds;
  const proofResidualSeconds = proofHumanPrivateSeconds - humanSeconds - privateSignFsyncSeconds;
  return { rows, inclusionBlocks, lastDispatchSeconds, completionK2Seconds,
    proofHumanPrivateSeconds, proofResidualSeconds,
    classification: proofResidualSeconds <= 0 ? 'INFEASIBLE_UNDER_ASSUMPTIONS' : 'UNRESOLVED_NOT_A_PASS' };
}

/** One full adapter audit only, excluding source-role scans, signed tail and enclosing campaign gates. */
export function adapterCosts(prefix, { actors = 9, candidates = 15, blocks = 0, transactions = 0 } = {}) {
  assert(Number.isInteger(prefix) && prefix >= 0 && prefix <= 17);
  for (const value of [actors, candidates, blocks, transactions]) assert(Number.isInteger(value) && value >= 0);
  const pinnedStateOnePass = 5 + (prefix >= 1 ? 6 + 3 * candidates : 0)
    + (prefix >= 2 ? 4 + candidates : 0) + (prefix >= 3 ? 6 + 2 * candidates : 0)
    + (prefix >= 4 ? 10 + 4 * candidates : 0) + (prefix >= 5 ? 16 : 0);
  const historyCalls = prefix > 0 ? 2 * blocks + transactions : 0;
  return { prefix, pinnedStateOnePass, pinnedStateTwoPasses: 2 * pinnedStateOnePass,
    historyCalls, adapterCallsExcludingSourceGates: 17 + 12 * actors + 4 * prefix + historyCalls + 2 * pinnedStateOnePass,
    sourceRolePasses: prefix < 10 ? 0 : prefix < 12 ? 2 : 4,
    actualBoundarySeconds: null, classification: 'SOURCE_COUNT_FORMULA_NOT_WALL_MEASUREMENT' };
}

export function traceCounts(trace) {
  const last = trace.sends.at(-1);
  assert(last && Number.isInteger(last.requestCount));
  const request = trace.requests[last.requestCount - 1];
  assert.equal(request?.method, 'eth_sendRawTransaction', 'requestCount includes the final send');
  assert.equal(request.dispatchMs, last.atMs);
  assert.equal(trace.requests.length, trace.logicalRequests);
  const counts = requests => ({ logical: requests.length,
    sends: requests.filter(r => r.method === 'eth_sendRawTransaction').length,
    reads: requests.filter(r => r.method !== 'eth_sendRawTransaction').length });
  return { throughLastDispatch: counts(trace.requests.slice(0, last.requestCount)),
    afterLastDispatch: counts(trace.requests.slice(last.requestCount)), complete: counts(trace.requests) };
}

export function fundingCosts(comparison) {
  assert.equal(comparison.kind, 'SYNTHETIC_MODEL_NOT_AUTHORITY');
  assert.deepEqual(comparison.rows.map(r => [r.prefix, r.toPrefix]), [[0, 2], [2, 4], [4, 6]]);
  const allowancesMs = Object.values(comparison.separateProposedUnmeasuredAllowances).reduce((a, b) => a + b, 0);
  assert.equal(allowancesMs, 88000);
  return comparison.rows.map(({ prefix, toPrefix, candidate: c, baseline }) => {
    assert.equal(c.signs.length, 2); assert.equal(c.sends.length, 2);
    assert(c.sends.every(s => s.persistedStatus === 'SIGNED'));
    assert.equal(c.lastDispatchMs, c.sends[1].atMs);
    const marker = phase => {
      const found = c.phases.find(s => s.phase === phase);
      assert(found, `missing ${phase}`); return found.atMs;
    };
    const claim = marker('RESERVING_ATTEMPT'), load = marker('LOADING_SIGNER');
    const [sign1, sign2] = c.signs.map(s => s.atMs), [send1, send2] = c.sends.map(s => s.atMs);
    assert(0 <= claim && claim <= load && load <= sign1 && sign1 <= send1 && send1 <= sign2 && sign2 <= send2);
    const phaseMs = { preclaim: claim, claimToLoadMarker: load - claim,
      loadMarkerToFirstSign: sign1 - load, firstSignToFirstSend: send1 - sign1,
      firstSendToSecondSignExcludingInjectedWait: sign2 - send1 - comparison.firstRowK2Ms,
      secondSignToLastSend: send2 - sign2 };
    assert(phaseMs.firstSendToSecondSignExcludingInjectedWait >= 0);
    assert(Math.abs(Object.values(phaseMs).reduce((a, b) => a + b, 0) + comparison.firstRowK2Ms - send2) < 0.01);
    const waves = Math.round((send2 - comparison.firstRowK2Ms) / comparison.latencyMs);
    assert.equal(waves, c.dependencyWavesBeforeLastDispatch);
    return { boundary: `${prefix}→${toPrefix}`, classification: 'RETAINED_VIRTUAL_ENGINE_MODEL_NOT_MEASURED_PRIVATE_COST',
      phaseSeconds: Object.fromEntries(Object.entries(phaseMs).map(([k, v]) => [k, round(v / 1000)])),
      injectedWaitSeconds: comparison.firstRowK2Ms / 1000,
      lastDispatchSeconds: round(send2 / 1000), finalObservationSeconds: round(c.virtualFinalObservationMs / 1000),
      baselineLastDispatchSeconds: round(baseline.lastDispatchMs / 1000),
      logicalThroughLastDispatch: c.logicalRequestsThroughLastDispatch,
      readsThroughLastDispatch: c.logicalRequestsThroughLastDispatch - c.sends.length,
      logicalComplete: c.logicalRequestsCompleteRun, dependencyWaves: waves,
      privateKdfHumanFsyncSeconds: null,
      projections: [106.47999535544213, comparison.latencyMs, 143.99].map(latencyMs => ({
        latencyMs, lastDispatchPlusAllowancesSeconds: round((waves * latencyMs + comparison.firstRowK2Ms + allowancesMs) / 1000),
        classification: 'ARITHMETIC_SCENARIO_NOT_END_TO_END_PERCENTILE_OR_TTL_PASS',
      })),
      chainSensitivity: [1, 2, 3].map(b => ({ inclusionBlocks: b,
        lastDispatchSeconds: round(waves * comparison.latencyMs / 1000 + (b + 2) * 12),
        proofHumanPrivateResidualSeconds: round(300 - waves * comparison.latencyMs / 1000 - (b + 2) * 12 - 38) })),
    };
  });
}

export async function calculate() {
  const files = {};
  for (const [path, expected] of Object.entries(INPUTS)) {
    const bytes = await readFile(new URL(path, root));
    assert.equal(hash(bytes), expected, `source/evidence drift: ${path}`);
    if (path.endsWith('.json')) files[path] = JSON.parse(bytes);
  }
  const comparison = files['docs/evidence/pr88-proof-deadlines/comparison.json'];
  const prior = files['docs/evidence/sc10-funding-read-latency-20261206/critical-path-summary.json'];
  assert.equal(prior.timingInput.empiricalP95Milliseconds, comparison.latencyMs);
  const bootstrap = [[0, 5], [5, 10], [10, 15], [15, 17]].map(([from, to]) => ({
    boundary: `${from}→${to}`, actualBoundarySeconds: null,
    classification: 'CHAIN_ONLY_ASSUMPTION_NOT_BOOTSTRAP_TRACE',
    adapterAtStart: adapterCosts(from), adapterAtEnd: adapterCosts(to),
    scenarios: [1, 2, 3].map(b => chainBudget(to - from, b)),
  }));
  return { format: 'pr88-retained-offline-cost-envelope-v1', status: 'TIMING_NO_GO',
    localSourceSha256: INPUTS, retainedEngineSources: comparison.sourceHashes,
    assumptions: { ttlSeconds: 300, blockSeconds: 12, descendants: 2,
      humanSeconds: 30, privateSignFsyncSeconds: 20, safetySeconds: 30, pollingSeconds: 8,
      meaning: 'Proposed unmeasured allowances counted once; chain timing is not an inclusion guarantee.' },
    funding: fundingCosts(comparison), bootstrap,
    priorTraceCounts: traceCounts(files['docs/evidence/sc10-funding-read-latency-20261206/candidate-synthetic-prefix4-trace.json']),
    tv1: TV1 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Usage: node cost-table.mjs (offline JSON to stdout)');
  console.log(JSON.stringify(await calculate(), null, 2));
}
