import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { accountPacer, admissionWindow } from './helpers/sc10-e-admission.mjs';
import { campaignProjection, planWindow } from './helpers/sc10-e-timing.mjs';
import { schedules } from './helpers/sc10-e-campaign.mjs';

const rows = JSON.parse(readFileSync(new URL('../fixtures/sc10-e-10baafa-waves.json', import.meta.url)));

test('one account through seven cuts: forecast, then one attempt with no in-quote quota waits', () => {
  for (const run of schedules(rows, true)) {
    assert.equal(run.completed, 23, JSON.stringify(run.result));
    assert.ok(run.peak <= 3000);
    assert.deepEqual(run.cuts.map(c => c.row), ['F6', 'B5', 'B10', 'B11', 'B12', 'B16', 'B17']);
    for (const d of run.decisions) {
      assert.equal(d.queuedMs, 0);
      assert.ok(d.sessionAtDispatch > 3000 && d.elapsed < 57000 && d.guardMs < 10000);
      assert.ok(d.margins.quotaCU >= 0 && d.margins.sign > 0 && d.margins.beforeSend > 0);
    }
  }
});

test('fixed review slot does not require foreknowledge of reaction or clip late input', () => {
  const early = campaignProjection(rows, 53, 15000, 0, 0, true, { forecastHuman: 20000, reviewSlot: 20000 });
  const late = campaignProjection(rows, 53, 40000, 0, 0, true, { forecastHuman: 20000, reviewSlot: 20000 });
  assert.equal(early.completed, 23);
  assert.ok(early.decisions.every(d => d.reviewHold === 5000 && d.elapsed >= 20000));
  assert.equal(late.result.stop, 'approval_floor');
  assert.equal(late.result.signed, false);
});

test('forecast cannot debit real credits, discard debt or extend an expired session', () => {
  const pace = accountPacer();
  for (let i = 0; i < 6; i++) pace(0, 500);
  const state = { pace, now: 0, expires: 480000 };
  assert.equal(planWindow(rows[0], 80, 15000, 0, 0, { ...state, atQuote: true }), null);
  assert.equal(planWindow(rows[0], 80, 15000, 0, 0, { ...state, expires: 10000 }), null);
  assert.equal(pace.available(9999), 0);
  assert.equal(pace.available(10000), 2400);
  const impossible = { ...rows[0], persistence: { ms: 10000 } };
  const run = campaignProjection([impossible], 80, 15000, 0, 0, true);
  assert.equal(run.result.stop, 'prequote_capacity');
  assert.equal(run.decisions.length, 0);
});

test('fresh preflight invalidates forecast; after q even unexpected quota debt never sleeps', async () => {
  let now = 0;
  const gate = admissionWindow({ now: () => now, sleep: async ms => { now += ms; }, ageOf: () => 0 });
  const forecast = (pace, at, atQuote) => planWindow(rows[0], 80, 15000, 0, 0,
    { pace, now: at, atQuote, expires: 480000 });
  await gate.beforePreflight(forecast);
  for (let i = 0; i < 6; i++) await gate.wave(500);
  assert.throws(() => gate.openQuote(forecast), /PREQUOTE_CAPACITY/);
  await assert.rejects(gate.beforePreflight(() => 24001), /PREQUOTE_CAPACITY/);
  gate.openQuote(() => 0);
  const time = now;
  await assert.rejects(gate.wave(20), /FRESH_QUOTA/);
  await assert.rejects(gate.beforePreflight(forecast), /ACTIVE_QUOTE/);
  assert.equal(now, time);
});
