import assert from 'node:assert/strict';
import test from 'node:test';
import { stress } from './helpers/sc10-b-stress.mjs';

function row(id = 'B11', start = 0) {
  let at = start;
  function span(stage, method = null, cu = method ? 20 : 0) {
    return { id, stage, method, cu, ms: 1, at: at++ };
  }
  return [span('AUDIT', 'eth_getBlockByNumber'), span('REVIEW'), span('PREPARE', 'eth_getCode'),
    span('APPROVAL', 'eth_gasPrice'), span('JOURNAL'), span('ADMISSION', 'eth_getBlockByNumber'),
    span('ADMISSION', 'eth_getBlockByNumber'), span('PRE_SIGN', 'eth_getCode'), span('SIGN'), span('JOURNAL'),
    span('PRE_DISPATCH', 'eth_getCode'), span('JOURNAL'), span('SEND', 'eth_sendRawTransaction', 50),
    span('JOURNAL'), span('CONFIRM', 'eth_getTransactionReceipt'), span('JOURNAL')];
}

test('stress: no dispatch through unproven drift, reorg, deadline, signed head change or account debt', () => {
  const { faults, campaigns } = stress(row());
  assert.equal(campaigns[0].sends, 1);
  for (const [fault, sample] of Object.entries(faults)) {
    assert.equal(sample.sends, fault === 'lostAck' ? 1 : 0);
    assert.equal(sample.confirmed, 0);
  }
  assert.equal(faults.lostAck.last.reason, 'AMBIGUOUS_SUBMISSION');
  assert.equal(faults.unproven.last.reason, 'UNPROVEN_SUFFIX');
  assert.equal(faults.withdrawal.last.reason, 'UNPROVEN_SUFFIX');
  assert.equal(faults.reorg.last.reason, 'REORG');
  assert.equal(faults.expiry.deadlineStops, 1);
  assert.equal(faults.sessionExpiry.deadlineStops, 1);
  assert.equal(faults.signedAdvance.signedHolds, 1);
  assert.equal(faults.quota.last.reason, 'QUOTA');
  assert.equal(faults.quota.peakCU, 2400);
});

test('stress: child and logs charged on admission; drift during a gate is not reusable', () => {
  const trace = row();
  const early = stress(trace).campaigns[0];
  assert.ok(early.readmissions >= 1);
  assert.equal(early.cu, 210 + 20 * early.provenChildren + 60 * early.readmissions);
  for (const e of trace.slice(8)) e.at += 12000;
  const late = stress(trace).campaigns[0];
  assert.equal(late.last.reason, 'UNSIGNED_DRIFT');
  assert.equal(late.sends, 0);
});

test('stress: overlapping reads are billed individually and paced before the reserve', () => {
  const trace = row();
  for (let i = 0; i < 117; i++) trace.push({ ...trace[0] });
  const base = stress(trace).campaigns[0];
  assert.ok(base.quotaWaitMs >= 23000);
  assert.equal(base.attempts, 126 + base.provenChildren + base.readmissions);
  assert.equal(base.peakNoncriticalCU, 1920);
  assert.equal(base.sends, 1);
  trace[0].cu = 5;
  assert.throws(() => stress(trace), /TRACE_COST_DRIFT/);
});

test('stress: only the compact dispatch fits a three-child admission under the operating ceiling', () => {
  const trace = row();
  const { reservation, campaigns } = stress(trace);
  assert.equal(reservation.postAdmissionCU, 1752);
  assert.equal(reservation.totalCU, 1912);
  assert.equal(campaigns.length, 45);
  assert.ok(campaigns.every(c => c.peakCU <= 1920 && c.arrivalPeakCU <= 1920));
  const late = row();
  for (const event of late.slice(3)) event.at += 37000;
  const stopped = stress(late).campaigns[0];
  assert.equal(stopped.last.reason, 'QUOTA');
  assert.equal(stopped.sends, 0);
  for (let i = 0; i < 41; i++) trace.push({ ...trace[10] });
  assert.throws(() => stress(trace), /PRE_DISPATCH_RESERVE_EXCEEDED/);
});

test('stress: independent decisions span many sessions and late confirmations cannot renew authority', () => {
  const trace = Array.from({ length: 17 }, (_, i) => row(`B${i + 1}`, i * 16)).flat();
  const { campaigns, waits, diagnostics } = stress(trace);
  for (const c of [...campaigns, ...Object.values(waits)]) {
    assert.equal(c.confirmed, 17);
    assert.equal(c.interactions, 17);
    assert.ok(c.elapsedMs > 480000 && c.missedSlots > 0);
  }
  assert.ok(waits.delayedReview.reviewDelayMs >= 17 * 480000);
  assert.ok(waits.longConfirmation.k2WaitMs >= 17 * 480000);
  assert.ok(diagnostics.some(d => d.id === 'B17' && d.reason === 'MODELED_K2'));
});

test('stress: late persistence is a signed hold, not a fresh quote', () => {
  const trace = row('F1');
  for (const e of trace.slice(10)) e.at += 60000;
  const base = stress(trace).campaigns[0];
  assert.equal(base.deadlineStops, 1);
  assert.equal(base.signedHolds, 1);
  assert.equal(base.sends, 0);
});

test('stress: predecessor audit stays before cold recovery and subsequent completion', () => {
  const trace = [...row('F6'), ...row('B1', 17)];
  trace[16].at = 14.5;
  trace.push({ id: 'F6', stage: 'RECOVERY', method: null, at: 16, ms: 1, cu: 0 });
  const base = stress(trace).campaigns[0];
  assert.equal(base.quarantines, 2);
  assert.equal(base.continuedAfterRestart, 1);
  assert.equal(base.confirmed, 2);
});
