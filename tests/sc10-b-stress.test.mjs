import assert from 'node:assert/strict';
import test from 'node:test';
import { stress } from './helpers/sc10-b-stress.mjs';

function row(id = 'B11', start = 0) {
  let at = start;
  function span(stage, method = null, cu = method ? 20 : 0) {
    return { id, stage, method, cu, ms: 1, at: at++ };
  }
  return [span('AUDIT', 'eth_getBlockByNumber'), span('REVIEW'), span('PREPARE', 'eth_getCode'),
    span('APPROVAL', 'eth_gasPrice'), span('ADMISSION', 'eth_getBlockByNumber'),
    span('ADMISSION', 'eth_getBlockByNumber'), span('JOURNAL'), span('PRE_SIGN', 'eth_getCode'), span('SIGN'), span('JOURNAL'),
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

test('stress: long in-flight reads retain debt; faster overlapping responses release their own units first', () => {
  const trace = row('F1');
  // Two 1,920 CU bursts in one wave. The first request takes 12,053 ms;
  // the other 95 expire at 10,553 ms. The last read in burst two must
  // wait until 21,106 ms, not the delayed response or its later expiry.
  for (let i = 1; i < 192; i++) trace.push({ ...trace[0] });
  const { waits: { delayedResponse: delayed } } = stress(trace);
  assert.equal(delayed.last.auditMs, 21106 + 53);
  assert.equal(delayed.peakNoncriticalCU, 1920);
  assert.equal(delayed.peakResponseDebtCU, 1920);
  assert.equal(delayed.sends, 1);
});

function fullGuards(delayMs) {
  const trace = row('F1');
  for (const event of trace.slice(3)) event.at += delayMs;
  for (const gate of [trace[7], trace[10]]) {
    const add = (method, count, cu = 20) => {
      for (let i = 0; i < count; i++) trace.push({ ...gate, method, cu });
    };
    add('eth_getCode', 13); // row already has one
    add('eth_getTransactionCount', 14);
    add('eth_getBalance', 14);
    add('eth_getBlockByNumber', 8);
    add('eth_blockNumber', 2, 10);
    add('eth_call', 1, 26);
    add('eth_chainId', 1, 5);
    add('eth_gasPrice', 1);
    add('eth_estimateGas', 1);
  }
  return trace;
}

test('stress: both full guards, three-child proof and reserved dispatch fit with eight CU left', () => {
  const trace = fullGuards(12000);
  const { reservation, campaigns } = stress(trace);
  assert.deepEqual(reservation, { preSignCU: 1091, preDispatchCU: 1091, postAdmissionCU: 2232,
    admissionCU: 160, totalCU: 2392 });
  assert.equal(campaigns.length, 45);
  assert.ok(campaigns.every(c => c.peakNoncriticalCU <= 1920 && c.peakResponseDebtCU <= 2400 &&
    c.peakCU <= 2400 && c.arrivalPeakCU <= 2400));
  const base = campaigns[0];
  assert.equal(base.provenChildren, 3);
  assert.equal(base.maxCriticalCU, 2392);
  assert.equal(base.peakResponseDebtCU, 2392);
  assert.equal(base.headroomCU, 8);
  assert.equal(base.sends, 1);
  trace.push({ ...trace[10] });
  assert.throws(() => stress(trace), /PRE_DISPATCH_RESERVE_EXCEEDED/);
});

test('stress: fourth child would require 2412 CU; stop before signing rather than wait or spend dispatch reserve', () => {
  const stopped = stress(fullGuards(24000)).campaigns[0];
  assert.equal(stopped.provenChildren, 4);
  assert.equal(stopped.readmissions, 1);
  assert.equal(stopped.last.requiredCU, 2412);
  assert.equal(stopped.last.reason, 'QUOTA');
  assert.equal(stopped.last.signMarginMs, undefined);
  assert.equal(stopped.signedHolds, 0);
  assert.equal(stopped.sends, 0);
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
