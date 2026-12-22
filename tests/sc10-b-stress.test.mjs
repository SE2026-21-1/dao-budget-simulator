import assert from 'node:assert/strict';
import test from 'node:test';
import { stress } from './helpers/sc10-b-stress.mjs';

function row(id = 'B11', start = 0) {
  let at = start;
  function span(stage, method = null, cu = method ? 20 : 0) {
    return { id, stage, method, cu, ms: 1, at: at++ };
  }
  return [span('AUDIT', 'eth_getBlockByNumber'), span('APPROVAL', 'eth_gasPrice'), span('APPROVAL'),
    span('PRE_SIGN', 'eth_getCode'), span('SIGN'), span('JOURNAL'), span('PRE_DISPATCH', 'eth_getCode'),
    span('SEND', 'eth_sendRawTransaction', 50), span('CONFIRM', 'eth_getTransactionReceipt')];
}

test('stress: no dispatch through unproven drift, reorg, deadline, signed head change or account debt', () => {
  const { faults, campaigns } = stress(row());
  assert.equal(campaigns[0].sends, 1);
  assert.equal(campaigns[0].cu, 150);
  for (const sample of Object.values(faults)) assert.equal(sample.sends, 0);
  assert.equal(faults.unproven.last.reason, 'UNPROVEN_SUFFIX');
  assert.equal(faults.unproven.readmissions, 0);
  assert.equal(faults.reorg.last.reason, 'REORG');
  assert.equal(faults.expiry.deadlineStops, 1);
  assert.equal(faults.signedAdvance.signedHolds, 1);
  assert.equal(faults.quota.last.reason, 'QUOTA');
  assert.equal(faults.quota.peakCU, 2400);
});

test('stress: empty suffix before PRE_SIGN can be proven, drift during the gate cannot be reused', () => {
  const trace = row();
  const delayed = from => trace.map((e, i) => i >= from ? { ...e, at: e.at + 12000 } : e);
  const early = stress(delayed(3)).campaigns[0];
  assert.equal(early.readmissions, 1);
  assert.equal(early.sends, 1);
  assert.ok(early.cu > 150);
  const late = stress(delayed(4)).campaigns[0];
  assert.equal(late.last.reason, 'UNSIGNED_DRIFT');
  assert.equal(late.readmissions, 0);
  assert.equal(late.sends, 0);
});

test('stress: charge overlapping reads individually and pace before taking the dispatch reserve', () => {
  const trace = row();
  for (let i = 0; i < 117; i++) trace.push({ ...trace[0] });
  const base = stress(trace).campaigns[0];
  assert.equal(base.quotaWaitMs, 10500);
  assert.equal(base.attempts, 123);
  assert.equal(base.cu, 2490);
  assert.equal(base.peakCU, 2340);
  assert.equal(base.sends, 1);
  trace[0].cu = 5;
  assert.throws(() => stress(trace), /TRACE_COST_DRIFT/);
});

test('stress: inventory lifetime is absolute across K2, restart and independent late-row diagnostics', () => {
  const trace = Array.from({ length: 17 }, (_, i) => row(`B${i + 1}`, i * 9)).flat();
  const { campaigns, diagnostics } = stress(trace);
  assert.equal(campaigns[0].deadlineStops, 1);
  assert.ok(campaigns[0].quarantines > 1);
  assert.ok(campaigns[0].sends < 17);
  assert.ok(diagnostics.some(d => d.id === 'B17' && d.reason === 'MODELED_K2'));
});

test('stress: funding pins at PRE_SIGN, late persistence is a signed hold, not a fresh quote', () => {
  const trace = row('F1');
  for (const e of trace.slice(3)) e.at += 12000;
  for (const e of trace.slice(6)) e.at += 45000;
  const base = stress(trace).campaigns[0];
  assert.equal(base.readmissions, 0);
  assert.equal(base.deadlineStops, 1);
  assert.equal(base.signedHolds, 1);
  assert.equal(base.sends, 0);
});

test('stress: predecessor audit remains before cold recovery and must be re-admitted afterwards', () => {
  const trace = [...row('F6'), ...row('B1', 10)];
  trace[9].at = 9;
  trace.push({ id: 'F6', stage: 'RECOVERY', method: null, at: 10, ms: 1, cu: 0 });
  const base = stress(trace).campaigns[0];
  assert.equal(base.quarantines, 2);
  assert.equal(base.readmissions, 1);
  assert.equal(base.sends, 2);
});
