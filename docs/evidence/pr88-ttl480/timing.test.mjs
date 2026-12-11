import test from 'node:test';
import assert from 'node:assert/strict';
import { projectTiming } from './timing.mjs';
const close = (a, b) => assert(Math.abs(a - b) < 0.0011, `${a} != ${b}`);
test('TTL480 changes lifetime residuals, not retained funding observations or proposed allowances', async () => {
  const result = await projectTiming();
  assert.equal(result.status, 'TIMING_NO_GO'); assert.equal(result.targetAuthorityTtlSeconds, 480);
  assert.deepEqual(result.funding.map(row => row.boundary), ['0→2', '2→4', '4→6']);
  assert.deepEqual(result.funding.map(row => row.dependencyWaves), [652, 843, 1061]);
  assert.deepEqual(result.funding.map(row => row.readsThroughLastDispatch), [1497, 1709, 2017]);
  const stress = result.funding.map(row => row.scenarios[2]);
  [182.352, 218.194, 259.103].forEach((value, i) => close(stress[i].lastDispatchSeconds, value));
  for (const row of result.funding) {
    assert.equal(row.actualHumanPrivateSeconds, null);
    for (const s of row.scenarios) {
      close(s.withProposedAllowancesSeconds - s.lastDispatchSeconds, 88);
      close(s.residualAtTtl480Seconds - s.residualAtTtl300Seconds, 180);
      close(s.residualAtTtl480Seconds + s.withProposedAllowancesSeconds, 480);
      assert.match(s.classification, /NOT_END_TO_END_BOUND_OR_OPERATIONAL_PASS/);
    }
  }
});
test('all bootstrap boundaries retain unknown proof cost; last dispatch excludes final K2', async () => {
  const result = await projectTiming();
  assert.deepEqual(result.bootstrap.map(row => row.boundary), ['0→5', '5→10', '10→15', '15→17']);
  assert.deepEqual(result.bootstrap.map(row => row.scenarios[2].lastDispatchSeconds), [240, 240, 240, 60]);
  assert.deepEqual(result.bootstrap.map(row => row.scenarios[2].completionK2Seconds), [300, 300, 300, 120]);
  assert.deepEqual(result.bootstrap.map(row => row.scenarios[2].residualProofAtTtl480Seconds), [152, 152, 152, 332]);
  for (const row of result.bootstrap) {
    assert.equal(row.actualBoundarySeconds, null); assert.equal(row.actualProofSeconds, null);
    for (const s of row.scenarios) {
      assert.equal(s.residualProofAtTtl480Seconds - s.residualProofAtTtl300Seconds, 180);
      assert.equal(s.classification, 'UNRESOLVED_NOT_A_PASS');
      assert.equal(s.withProposedAllowancesExcludingProofSeconds + s.residualProofAtTtl480Seconds, 480);
    }
  }
  assert.deepEqual(result.bootstrap.map(row => row.adapterAtStart.adapterCallsExcludingSourceGates), [135, 539, 559, 579]);
});
test('model does not turn per-call samples or incomplete fake overhead into a hard bound', async () => {
  const result = await projectTiming();
  assert.match(result.classifications.measured, /no new measurements/);
  assert.deepEqual(result.classifications.assumptions, { blockSeconds: 12, descendants: 2, humanSeconds: 30, privateSignFsyncSeconds: 20, safetySeconds: 30, pollingSeconds: 8 });
  assert(result.classifications.missing.includes('production-store persistence bounds'));
  for (const row of result.funding) for (const s of row.latencySensitivity) {
    close(s.lastDispatchPlusAllowancesSeconds + s.residualAtTtl480Seconds, 480);
    assert.equal(s.classification, 'PER_CALL_SCENARIO_NOT_END_TO_END_PERCENTILE');
  }
});
