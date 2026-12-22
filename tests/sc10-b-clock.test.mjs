import assert from 'node:assert/strict';
import test from 'node:test';
import { clockObservation } from '../scripts/sc10_clock_preflight.mjs';
import { checkedClock } from '../scripts/sc10_option_b_clock.mjs';

const start = { wall: Date.UTC(2026, 11, 22), mono: 50000, boot: 60000,
  bootId: '12345678-1234-4abc-8def-123456789abc', pid: 42, synced: true,
  captureMs: 0.008, resolutionMs: 0.001 };
const wake = { _BOOT_ID: start.bootId.replaceAll('-', ''),
  __REALTIME_TIMESTAMP: String((start.wall - 5000) * 1000),
  __MONOTONIC_TIMESTAMP: String((start.mono - 5000) * 1000) };
const history = (...rows) => ({ count: rows.length, journal: rows.map(row => JSON.stringify(row)).join('\n') });
const received = (start.wall - 1000) * 1000;
const sync = [{ type: 'b', data: true }, { type: 'b', data: true }];
const packet = [0, 4, 4, 2, -24, 10000, 500, [1, 2, 3, 4], received - 100000,
  received - 60000, received - 60000, received, false, 5, 15000];
const source = [{ type: '(uuuuittayttttbtt)', data: packet }, { type: 's', data: 'time.example' },
  { type: 't', data: 64000000 }, { type: 't', data: 5000000 }];
const report = clockObservation(sync, source, start.wall);

function fixture(initial = {}, evidence = {}, sleeps = history(wake)) {
  const point = { ...start, ...initial }, observation = { ...report, ...evidence };
  let delay = 0;
  const now = checkedClock({ sample: () => point, read: () => observation,
    history: () => sleeps, close: t => t.mono + delay });
  function at(ms, patch = {}, closingMs = 0) {
    Object.assign(point, start, { wall: start.wall + ms, mono: start.mono + ms, boot: start.boot + ms }, patch);
    delay = closingMs;
  }
  return { now, at, observation };
}

test('synchronized flags cannot replace a current usable systemd packet or precise host telemetry', () => {
  assert.equal(fixture().now(), start.wall);
  for (const patch of [{ synced: false }, { synced: 'yes' }, { pid: 0 }, { bootId: '' }, { mono: NaN },
    { boot: start.mono - 1 }, { wall: Infinity }, { captureMs: 1 }, { resolutionMs: 0 }])
    assert.throws(() => fixture(patch), /CLOCK_NOT_SYNCHRONIZED|CLOCK_TELEMETRY_UNAVAILABLE/);
  for (const result of [clockObservation(sync, [], start.wall),
    clockObservation(sync, source.with(0, { ...source[0], data: packet.with(12, true) }), start.wall),
    clockObservation(sync, source, start.wall + 64000)])
    assert.throws(() => fixture({}, result), new RegExp(`CLOCK_${result.reason}`));
  assert.throws(() => fixture({}, { sampleUnixUs: start.wall * 1000 + 1 }), /CLOCK_INCONSISTENT_TIMESTAMPS/);
  assert.throws(() => fixture({}, { pollIntervalUs: 1000000 }), /CLOCK_PAST_POLL_INTERVAL/);
  assert.equal(fixture({}, { pollIntervalUs: 1000001 }).now(), start.wall);
});

test('wake must be accounted for on both timelines and the current boot, including cold restart', () => {
  const earlier = { ...wake, __MONOTONIC_TIMESTAMP: '1', __REALTIME_TIMESTAMP: '1' };
  const two = history(earlier, wake);
  assert.equal(fixture({}, {}, two).now(), start.wall);
  for (const sleeps of [history(), { ...two, count: 1 }, { count: 1, journal: '' }, history(null),
    history({ ...wake, _BOOT_ID: '0'.repeat(32) }), history(wake, earlier),
    history({ ...wake, __MONOTONIC_TIMESTAMP: String((start.mono + 1) * 1000) })])
    assert.throws(() => fixture({}, {}, sleeps), /CLOCK_TELEMETRY_UNAVAILABLE/);
  for (const entry of [{ ...wake, __REALTIME_TIMESTAMP: String(received) },
    { ...wake, __MONOTONIC_TIMESTAMP: String((start.mono - 500) * 1000) }])
    assert.throws(() => fixture({}, {}, history(entry)), /CLOCK_PRE_RESUME_SAMPLE/);
  assert.throws(() => fixture({}, { sampleUnixUs: (start.wall - 6000) * 1000 }, two), /CLOCK_PRE_RESUME_SAMPLE/);
  assert.equal(fixture({ boot: start.mono }, {}, history()).now(), start.wall);
  assert.throws(() => fixture({ boot: start.mono }, { sampleUnixUs: (start.wall - 50000) * 1000 }), /CLOCK_PRE_RESUME_SAMPLE/);
});

test('fresh evidence is re-aged through the closing read, and a failed gate cannot be revived', () => {
  const { now, at, observation } = fixture({}, { pollIntervalUs: 1003000 });
  at(1, {}, 1);
  assert.equal(now(), start.wall + 2);
  at(2, {}, 1);
  assert.throws(now, /CLOCK_PAST_POLL_INTERVAL/);
  observation.sampleUnixUs = (start.wall + 2) * 1000;
  at(3);
  assert.throws(now, /CLOCK_REVALIDATION_REQUIRED/);
  let resumed = false;
  assert.throws(() => checkedClock({ sample: () => ({ ...start, boot: start.boot + Number(resumed) }),
    history: () => history(wake), read() { resumed = true; return report; } }), /CLOCK_SUSPEND/);
});

test('offset, path uncertainty and sample age consume the same reserve even with zero jitter', () => {
  for (const patch of [{ sampleUncertaintyUs: undefined }, { sampleUncertaintyUs: -1 }, { offsetUs: NaN }])
    assert.throws(() => fixture({}, patch), /CLOCK_TELEMETRY_UNAVAILABLE/);
  for (const patch of [{ offsetUs: -450000 }, { offsetUs: 450000 }, { sampleUncertaintyUs: 492000 }])
    assert.throws(() => fixture({}, { ...patch, jitterUs: 0 }), /CLOCK_UNCERTAINTY/);
  const { at, now } = fixture({}, { offsetUs: 440000 });
  at(6000);
  assert.throws(now, /CLOCK_UNCERTAINTY/);
});

test('sync loss, identity change, rollback, step or suspend invalidate all later decisions', () => {
  for (const [reason, patch] of [
    [/CLOCK_NOT_SYNCHRONIZED/, { synced: false }], [/CLOCK_RESTART/, { pid: 43 }],
    [/CLOCK_RESTART/, { bootId: '98765432-1234-4abc-8def-123456789abc' }],
    [/CLOCK_ROLLBACK/, { mono: start.mono + 999 }], [/CLOCK_ROLLBACK/, { boot: start.boot + 999 }],
    [/CLOCK_ROLLBACK/, { wall: start.wall + 999 }], [/CLOCK_STEP/, { wall: start.wall + 2001 }],
    [/CLOCK_STEP/, { wall: start.wall + 1999 }], [/CLOCK_SUSPEND/, { boot: start.boot + 3000, wall: start.wall + 3000 }],
  ]) {
    const { now, at } = fixture();
    at(1000);
    assert.equal(now(), start.wall + 1000);
    at(2000, patch);
    assert.throws(now, reason);
    at(3000);
    assert.throws(now, /CLOCK_REVALIDATION_REQUIRED/);
  }
});

test('read noise cannot accumulate into a step or extend a quote through its exact deadline', () => {
  const { now, at } = fixture();
  at(1000, { wall: start.wall + 1000.015 });
  assert.equal(now(), start.wall + 1000);
  at(2000, { wall: start.wall + 2000.03 });
  assert.throws(now, /CLOCK_STEP/);
  const clock = fixture();
  const deadline = clock.now() + 60000;
  clock.at(59999.5);
  assert.equal(clock.now(), deadline - 1);
  clock.at(60000, { wall: deadline - 0.01 });
  assert.equal(clock.now(), deadline);
});
