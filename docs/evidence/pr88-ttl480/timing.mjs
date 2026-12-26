// Offline re-projection only; never executes an engine, transport, wallet or store.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chainBudget, fundingCosts, adapterCosts } from '../pr88-overhead-adjudication/cost-table.mjs';
import { TARGET_AUTHORITY_TTL_SECONDS } from '../../../scripts/sc10_authority_policy.mjs';
const root = new URL('../../../', import.meta.url);
const inputs = Object.freeze({
  'docs/evidence/pr88-proof-deadlines/comparison.json': 'f920032ad57a671733d0b783df2181f0d8ea1a93fbf84802357422db3573453c',
  'docs/evidence/pr88-overhead-adjudication/cost-table.mjs': '2e7ac599905660242c874c88786034c6f53909af258c7790173e0dc556110c86',
});
const round = value => Math.round(value * 1000) / 1000;
export async function projectTiming() {
  const files = {};
  for (const [path, expected] of Object.entries(inputs)) {
    const bytes = await readFile(new URL(path, root));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, `retained input drift: ${path}`);
    if (path.endsWith('.json')) files[path] = JSON.parse(bytes);
  }
  const comparison = files['docs/evidence/pr88-proof-deadlines/comparison.json'];
  const funding = fundingCosts(comparison).map(row => ({
    boundary: row.boundary, classification: 'RETAINED_ENGINE_MODEL_REPROJECTED_NOT_NEW_TTL_PASS',
    phaseSeconds: row.phaseSeconds, dependencyWaves: row.dependencyWaves,
    readsThroughLastDispatch: row.readsThroughLastDispatch,
    actualHumanPrivateSeconds: null, targetHostEquivalence: 'UNCONFIRMED',
    scenarios: row.chainSensitivity.map(({ inclusionBlocks, lastDispatchSeconds }) => ({
      inclusionBlocks, lastDispatchSeconds,
      withProposedAllowancesSeconds: round(lastDispatchSeconds + 88),
      residualAtTtl300Seconds: round(300 - lastDispatchSeconds - 88),
      residualAtTtl480Seconds: round(TARGET_AUTHORITY_TTL_SECONDS - lastDispatchSeconds - 88),
      classification: 'MODEL_NOT_END_TO_END_BOUND_OR_OPERATIONAL_PASS',
    })),
    latencySensitivity: row.projections.map(({ latencyMs, lastDispatchPlusAllowancesSeconds }) => ({
      latencyMs, lastDispatchPlusAllowancesSeconds,
      residualAtTtl480Seconds: round(TARGET_AUTHORITY_TTL_SECONDS - lastDispatchPlusAllowancesSeconds),
      classification: 'PER_CALL_SCENARIO_NOT_END_TO_END_PERCENTILE',
    })),
  }));
  const bootstrap = [[0, 5], [5, 10], [10, 15], [15, 17]].map(([from, to]) => ({
    boundary: `${from}→${to}`, actualBoundarySeconds: null, actualProofSeconds: null,
    classification: 'CHAIN_ONLY_ASSUMPTION_NOT_BOOTSTRAP_TRACE_OR_READY',
    adapterAtStart: adapterCosts(from), adapterAtEnd: adapterCosts(to),
    scenarios: [1, 2, 3].map(inclusionBlocks => {
      const legacy = chainBudget(to - from, inclusionBlocks), target = chainBudget(to - from, inclusionBlocks, { ttlSeconds: TARGET_AUTHORITY_TTL_SECONDS });
      return { ...target, withProposedAllowancesExcludingProofSeconds: target.lastDispatchSeconds + 88,
        residualProofAtTtl300Seconds: legacy.proofResidualSeconds,
        residualProofAtTtl480Seconds: target.proofResidualSeconds };
    }),
  }));
  return { format: 'pr88-ttl480-retained-timing-v1', status: 'TIMING_NO_GO', targetAuthorityTtlSeconds: TARGET_AUTHORITY_TTL_SECONDS,
    sourceTraceHashes: comparison.sourceHashes, retainedInputs: inputs,
    classifications: {
      measured: 'Prior public per-call latency samples and earlier local fake component samples only; no new measurements in this calculator.',
      modeled: 'Retained dependency waves at fixed per-call latency; bootstrap chain waits only. No candidate campaign rerun.',
      assumptions: { blockSeconds: 12, descendants: 2, humanSeconds: 30, privateSignFsyncSeconds: 20, safetySeconds: 30, pollingSeconds: 8 },
      missing: ['operator-host HUMAN/FD3/full loader overhead', 'production-store persistence bounds', 'actual segmented bootstrap proof and unrelated-history growth', 'operational deadline thresholds and binding/cutover disposition'],
    }, funding, bootstrap };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await projectTiming(), null, 2));
