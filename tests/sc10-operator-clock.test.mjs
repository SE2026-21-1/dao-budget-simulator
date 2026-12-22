import assert from 'node:assert/strict';
import test from 'node:test';
import { operatorClock } from './helpers/sc10-operator-clock.mjs';

const start = { wall: Date.UTC(2026, 11, 22), mono: 50000, boot: 60000,
  bootId: '12345678-1234-4abc-8def-123456789abc', pid: 42, synced: true,
  captureMs: 0.008, resolutionMs: 0.001 };

function fixture() {
  const point = { ...start };
  const sample = () => point;
  function at(ms, patch) {
    Object.assign(point, start, { wall: start.wall + ms, mono: start.mono + ms, boot: start.boot + ms }, patch);
  }
  return { clock: operatorClock(sample), at, sample };
}

test('opening requires synchronized Linux telemetry, not an asserted time alone', () => {
  for (const patch of [{ synced: false }, { synced: 'yes' }, { pid: 0 }, { bootId: '' },
    { mono: NaN }, { boot: undefined }, { wall: Infinity }, { captureMs: 1 }, { resolutionMs: 0 }]) {
    assert.throws(() => operatorClock(() => ({ ...start, ...patch })), /CLOCK_NOT_SYNCHRONIZED|CLOCK_TELEMETRY/);
  }
});

test('elapsed and epoch use different origins; exact expiry cannot be extended', () => {
  const { clock, at } = fixture();
  const open = clock.check(), q = clock.now();
  assert.equal(open, start.wall);
  at(59999.5);
  assert.equal(clock.now() - q, 59999.5);
  assert.equal(clock.check(open + 60000), open + 59999);
  at(60000, { wall: open + 59999.99 }); // within sampling noise but the full interval elapsed
  assert.throws(() => clock.check(open + 60000), /CLOCK_EXPIRED/);
  assert.throws(() => clock.check(open + 120000), /CLOCK_REVALIDATION_REQUIRED/);
  for (const expiry of [null, NaN, Infinity, String(open + 60000)]) {
    assert.throws(() => fixture().clock.check(expiry), /CLOCK_EXPIRY/);
  }
});

test('loss of continuity stops every gate even when subsequent observations recover', async () => {
  for (const [reason, patch] of [
    [/CLOCK_NOT_SYNCHRONIZED/, { synced: false }], [/CLOCK_TELEMETRY/, { captureMs: NaN }],
    [/CLOCK_RESTART/, { pid: 43 }], [/CLOCK_RESTART/, { bootId: '98765432-1234-4abc-8def-123456789abc' }],
    [/CLOCK_ROLLBACK/, { mono: start.mono + 999 }], [/CLOCK_ROLLBACK/, { boot: start.boot + 999 }],
    [/CLOCK_ROLLBACK/, { wall: start.wall + 999 }],
    [/CLOCK_STEP/, { wall: start.wall + 2001 }], [/CLOCK_STEP/, { wall: start.wall + 1999 }],
    [/CLOCK_SUSPEND/, { boot: start.boot + 3000, wall: start.wall + 3000 }],
  ]) {
    const { clock, at, sample } = fixture();
    at(1000);
    assert.equal(clock.check(), start.wall + 1000);
    at(2000, patch);
    assert.throws(clock.now, reason);
    at(3000);
    assert.throws(clock.check, /CLOCK_REVALIDATION_REQUIRED/);
    assert.throws(clock.now, /CLOCK_REVALIDATION_REQUIRED/);
    await assert.rejects(clock.sleep(0), /CLOCK_REVALIDATION_REQUIRED/);
    assert.equal(operatorClock(sample).check(), start.wall + 3000);
  }
});

test('small individual steps cannot accumulate beyond opening read noise', () => {
  const { clock, at } = fixture();
  at(1000, { wall: start.wall + 1000.015 });
  assert.equal(clock.check(), start.wall + 1000);
  at(2000, { wall: start.wall + 2000.03 });
  assert.throws(clock.check, /CLOCK_STEP/);
});

test('an unavailable host probe and loss of sync during a wait are terminal', async () => {
  let available = true;
  const clock = operatorClock(() => {
    if (!available) throw new Error('probe unavailable');
    return start;
  });
  available = false;
  assert.throws(clock.check, /probe unavailable/);
  available = true;
  assert.throws(clock.check, /CLOCK_REVALIDATION_REQUIRED/);

  const f = fixture();
  const waiting = f.clock.sleep(0);
  f.at(1, { synced: false });
  await assert.rejects(waiting, /CLOCK_NOT_SYNCHRONIZED/);
  f.at(2);
  assert.throws(f.clock.check, /CLOCK_REVALIDATION_REQUIRED/);
});
