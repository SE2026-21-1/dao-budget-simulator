import assert from 'node:assert/strict';
import test from 'node:test';
import { validateNts } from '../scripts/sc10_nts.mjs';
import { createPreparedClock } from '../scripts/sc10_prepared_clock.mjs';
import { ntsFixture } from './helpers/sc10-nts-fixture.mjs';

// Conditional Δ2 arithmetic only. Neither empirical NTS agreement nor the
// prepared clock's slew tolerance establishes a maximum UTC drift rate.
function covered(report, ppm, elapsedUs) {
  if (![ppm, elapsedUs].every(n => Number.isSafeInteger(n) && n >= 0)) return false;
  const e0Us = Math.ceil(1000 * Math.max(...report.intervals.flatMap(i => [-i.lowMs, i.highMs])));
  return BigInt(e0Us + 5000) * 1000000n + BigInt(ppm) * BigInt(elapsedUs) <= 500000n * 1000000n;
}

async function row({ direction = 1, sessionMs = 90000, quoteMs = 60000 } = {}) {
  const { start, sources, anchor } = ntsFixture();
  // Binary fractions keep the exact 15 s boundary representable after adding q.
  for (const point of [start, anchor, ...sources.map(s => s.capture)]) {
    point.captureMs = 0.0625;
    point.resolutionMs = 0.03125;
  }
  for (const source of sources) source.log = source.log.replaceAll('1.000e-02', direction < 0 ? '-3.740e-01' : '3.740e-01');
  const report = validateNts(start, sources, anchor);
  let point = start;
  const clock = createPreparedClock({ sample: () => point, elapsed: () => point.mono,
    acquire: () => { point = anchor; return report; } });
  const order = { stage: 'FUNDING', caseId: 'offline', createdAt: new Date(start.wall - 1000).toISOString(),
    expiresAt: new Date(anchor.wall + sessionMs).toISOString(), review: { quoteMs, dispatchMs: 1000 } };
  const journal = { chainId: '11155111', caseId: order.caseId, claimSha256: 'a'.repeat(64), fromPrefix: 0, records: [], permits: [] };
  clock.start(order);
  const screens = [];
  const prepare = () => clock.prepare(journal, { id: `funding.${journal.records.length}` }, screen => screens.push(screen));
  await prepare();
  function at(ms, patch) {
    point = { ...anchor, mono: anchor.mono + ms, boot: anchor.boot + ms, wall: anchor.wall + ms, ...patch };
  }
  function approve(permitMs = 90000) {
    const permit = { quotedAt: clock.quote(), issuedAt: anchor.wall, expiresAt: anchor.wall + permitMs };
    journal.permits.push(permit);
    return () => clock.margin(journal, 'dispatch', permit);
  }
  return { clock, journal, prepare, screens, report, at, approve };
}

for (const direction of [-1, 1]) test(`Δ2: ${direction < 0 ? 'slow' : 'fast'} drift reaches 500 ms between signed and dispatch`, async () => {
  const { report, at, approve } = await row({ direction });
  const { anchor, oldestMs, intervals } = report;
  const margin = approve();
  // Hypothetical 250 ppm consumes 1 µs per 4 ms. Count from the older
  // source's last sample, not q, the signed checkpoint or a later row.
  const edge = direction < 0 ? -intervals[1].lowMs : intervals[1].highMs;
  const limitMs = (495000 - Math.ceil(edge * 1000)) * 4;
  const ageUs = Math.ceil((anchor.mono - oldestMs) * 1000);
  for (const delta of [-1, 0, 1]) {
    const elapsedUs = limitMs * 1000 + delta;
    const ms = (elapsedUs - ageUs) / 1000;
    at(ms, { wall: anchor.wall + ms + direction * ms / 4000 });
    assert.ok(margin() > 0); // Existing dispatch guard alone still passes.
    assert.equal(covered(report, 250, elapsedUs), delta <= 0);
  }
  for (const ppm of [undefined, NaN, -250]) assert.equal(covered(report, ppm, ageUs), false);
  assert.equal(covered(report, 250, -1), false);
});

test('first quote ages the older source through 15 s inclusive', async () => {
  for (const age of [14999, 15000, 15001]) {
    const { report, at, clock } = await row();
    at(age - (report.anchor.mono - report.oldestMs));
    if (age > 15000) assert.throws(clock.quote, { code: 'NTS_STALE' });
    else assert.equal(clock.quote(), Math.floor(clock()));
  }
});

for (const [first, sessionMs, permitMs, quoteMs] of [
  ['session', 30500, 90000, 60000], ['permit', 90000, 30500, 60000], ['quote', 90000, 90000, 30000],
]) test(`signed and dispatch respect earliest ${first} deadline, even after quote retry`, async () => {
  const { clock, at, approve } = await row({ sessionMs, quoteMs });
  const margin = approve(permitMs), q = clock.quote();
  at(28999);
  assert.equal(clock.quote(), q);
  assert.equal(margin(), 1);
  at(29000);
  assert.throws(margin, { code: 'INSUFFICIENT_OPERATOR_MARGIN' });
});

test('claim cannot change at the next K2 row before review', async () => {
  const { journal, prepare, screens } = await row();
  journal.records.push({ status: 'CONFIRMED_K2' });
  journal.claimSha256 = 'b'.repeat(64);
  await assert.rejects(prepare(), { code: 'CLOCK_CLAIM_MISMATCH' });
  assert.deepEqual(screens.map(s => s.prefix), [0]);
});

test('loss of continuity after signed blocks dispatch despite remaining time', async () => {
  for (const [code, patch] of [
    ['CLOCK_RESTART', { pid: 43 }], ['CLOCK_RESTART', { bootId: 'new-boot' }],
    ['CLOCK_TELEMETRY_REQUIRED', { synced: false }], ['CLOCK_SUSPEND', { boot: 100000 }],
    ['CLOCK_STEP', { wall: Date.UTC(2026, 11, 20, 13, 0, 15) }],
  ]) {
    const { at, approve } = await row();
    const margin = approve();
    at(1000);
    assert.ok(margin() > 0);
    at(2000, patch);
    assert.throws(margin, { code });
  }
});
