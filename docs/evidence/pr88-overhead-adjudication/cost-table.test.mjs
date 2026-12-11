import assert from 'node:assert/strict';
import test from 'node:test';
import { adapterCosts, calculate, chainBudget, fundingCosts, traceCounts } from './cost-table.mjs';

const close = (actual, expected) => assert(Math.abs(actual - expected) < 0.0011, `${actual} != ${expected}`);

test('last dispatch excludes final K2, and allowances/margin are subtracted once', () => {
  const five = chainBudget(5, 3);
  assert.equal(five.lastDispatchSeconds, 240);
  assert.equal(five.completionK2Seconds, 300);
  assert.equal(five.proofHumanPrivateSeconds, 22);
  assert.equal(five.proofResidualSeconds, -28);
  assert.equal(five.classification, 'INFEASIBLE_UNDER_ASSUMPTIONS');
  assert.equal(chainBudget(5, 1).proofResidualSeconds, 68);
  assert.equal(chainBudget(5, 2).proofResidualSeconds, 20);
  assert.equal(chainBudget(2, 3).proofResidualSeconds, 152);
  assert.equal(chainBudget(1, 3).lastDispatchSeconds, 0);
  assert.equal(chainBudget(1, 3).completionK2Seconds, 60);
  // Exactly consuming the nominal allowance is not a strict-before-expiry PASS.
  assert.equal(chainBudget(5, 3, { ttlSeconds: 328 }).classification, 'INFEASIBLE_UNDER_ASSUMPTIONS');
  assert.throws(() => chainBudget(0, 3));
});

test('adapter count follows CREATE stages and separates source scans and unrelated history', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(p => adapterCosts(p).pinnedStateOnePass), [5, 56, 75, 111, 181, 197]);
  assert.equal(adapterCosts(0, { blocks: 50, transactions: 30 }).adapterCallsExcludingSourceGates, 135);
  assert.equal(adapterCosts(5).adapterCallsExcludingSourceGates, 539);
  const before = adapterCosts(10, { blocks: 100, transactions: 20 });
  const after = adapterCosts(10, { blocks: 103, transactions: 21 });
  assert.equal(after.adapterCallsExcludingSourceGates - before.adapterCallsExcludingSourceGates, 7);
  assert.equal(before.pinnedStateTwoPasses, 394);
  assert.deepEqual([9, 10, 11, 12, 17].map(p => adapterCosts(p).sourceRolePasses), [0, 2, 2, 4, 4]);
  assert.equal(after.actualBoundarySeconds, null);
  assert.throws(() => adapterCosts(18));
});

test('request counts include the final send but not its response or later proof', () => {
  const trace = { logicalRequests: 4, sends: [{ atMs: 10, requestCount: 2 }], requests: [
    { method: 'eth_chainId', dispatchMs: 0 },
    { method: 'eth_sendRawTransaction', dispatchMs: 10 },
    { method: 'eth_getTransactionReceipt', dispatchMs: 20 },
    { method: 'eth_blockNumber', dispatchMs: 30 },
  ] };
  assert.deepEqual(traceCounts(trace), {
    throughLastDispatch: { logical: 2, sends: 1, reads: 1 },
    afterLastDispatch: { logical: 2, sends: 0, reads: 2 },
    complete: { logical: 4, sends: 1, reads: 3 },
  });
  trace.sends[0].requestCount = 3;
  assert.throws(() => traceCounts(trace), /includes the final send/);
});

test('retained files preserve all boundaries, classifications and phase reconciliation', async () => {
  const result = await calculate();
  assert.equal(result.status, 'TIMING_NO_GO');
  assert.deepEqual(result.funding.map(r => r.boundary), ['0→2', '2→4', '4→6']);
  assert.deepEqual(result.funding.map(r => r.readsThroughLastDispatch), [1497, 1709, 2017]);
  assert.deepEqual(result.funding.map(r => r.logicalComplete), [1633, 1872, 2208]);
  assert.deepEqual(result.funding.map(r => r.dependencyWaves), [652, 843, 1061]);
  for (const row of result.funding) {
    close(Object.values(row.phaseSeconds).reduce((a, b) => a + b, 0) + row.injectedWaitSeconds, row.lastDispatchSeconds);
    assert(row.finalObservationSeconds > row.lastDispatchSeconds);
    close(row.projections[1].lastDispatchPlusAllowancesSeconds, row.lastDispatchSeconds + 88);
    close(row.chainSensitivity[2].lastDispatchSeconds, row.lastDispatchSeconds);
    assert.equal(row.privateKdfHumanFsyncSeconds, null);
  }
  close(result.funding[2].projections[1].lastDispatchPlusAllowancesSeconds, 347.103);
  assert.deepEqual(result.bootstrap.map(r => r.boundary), ['0→5', '5→10', '10→15', '15→17']);
  assert.deepEqual(result.bootstrap.map(r => r.scenarios[2].lastDispatchSeconds), [240, 240, 240, 60]);
  assert.deepEqual(result.bootstrap.map(r => r.scenarios[2].proofResidualSeconds), [-28, -28, -28, 152]);
  assert(result.bootstrap.every(r => r.actualBoundarySeconds === null && r.classification === 'CHAIN_ONLY_ASSUMPTION_NOT_BOOTSTRAP_TRACE'));
  assert.deepEqual(result.priorTraceCounts.throughLastDispatch, { logical: 2019, sends: 2, reads: 2017 });
  assert.deepEqual(result.priorTraceCounts.afterLastDispatch, { logical: 189, sends: 0, reads: 189 });
  assert.equal(result.tv1.classification, 'RETAINED_TV1_FULL_STAGE_OWNED_ANVIL_NOT_SEGMENT_TIMINGS_NOT_RERUN');
});

test('funding models cannot silently become measured timings or omit boundaries', () => {
  assert.throws(() => fundingCosts({ kind: 'MEASURED', rows: [] }));
  assert.throws(() => fundingCosts({ kind: 'SYNTHETIC_MODEL_NOT_AUTHORITY', rows: [] }));
});
