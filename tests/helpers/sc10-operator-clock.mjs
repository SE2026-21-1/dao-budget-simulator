// Inactive, owned-Anvil exercise. telemetry() reads local Linux clocks, boot
// identity, timesyncd status and OS sync flags only. No NTS or UTC attestation.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { telemetry } from '../../scripts/sc10_nts.mjs';

function observe(sample) {
  // The host sampler returns a validated, immutable snapshot. A fixture may
  // reuse a mutable object; never let it change an earlier observation.
  if (sample === telemetry) return telemetry();
  const t = { ...sample() };
  assert.ok(t.synced === true, 'CLOCK_NOT_SYNCHRONIZED');
  assert.ok(Number.isSafeInteger(t.pid) && t.pid > 0 &&
    /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(t.bootId) &&
    [t.mono, t.boot, t.wall, t.resolutionMs].every(n => Number.isFinite(n) && n > 0) &&
    Number.isFinite(t.captureMs) && t.captureMs >= 0 && t.captureMs + t.resolutionMs <= 1,
  'CLOCK_TELEMETRY_UNAVAILABLE');
  return t;
}

function continuous(a, b) {
  assert.ok(a.bootId === b.bootId && a.pid === b.pid, 'CLOCK_RESTART');
  const elapsed = b.mono - a.mono;
  assert.ok(elapsed >= 0 && b.wall >= a.wall && b.boot >= a.boot, 'CLOCK_ROLLBACK');
  // BOOTTIME includes suspend; MONOTONIC does not. Allow only read noise.
  const noise = a.captureMs + b.captureMs + 2 * (a.resolutionMs + b.resolutionMs);
  assert.ok(Math.abs(b.boot - a.boot - elapsed) <= noise, 'CLOCK_SUSPEND');
  assert.ok(Math.abs(b.wall - a.wall - elapsed) <= noise, 'CLOCK_STEP');
}

// check() uses epoch milliseconds; now() uses the Linux monotonic timescale,
// not a block timestamp or a process-relative performance.now() deadline.
export function operatorClock(sample = telemetry) {
  const anchor = observe(sample);
  let last = anchor, latest = anchor.wall, live = true;

  function check(expiresAt) {
    assert.ok(live, 'CLOCK_REVALIDATION_REQUIRED');
    live = false; // Even a failed read is terminal; revalidate in a new session.
    const t = observe(sample);
    continuous(last, t);
    if (last !== anchor) continuous(anchor, t);
    // Small corrections within read noise must not buy extra time. Keep the
    // latest epoch projected back to the opening monotonic reading.
    const elapsed = t.mono - anchor.mono;
    latest = Math.max(latest, t.wall - elapsed);
    const epoch = Math.floor(latest + elapsed);
    if (expiresAt !== undefined) {
      assert.ok(Number.isSafeInteger(expiresAt), 'CLOCK_EXPIRY');
      assert.ok(epoch < expiresAt, 'CLOCK_EXPIRED');
    }
    last = t;
    live = true;
    return epoch;
  }

  function now() {
    // Quota arithmetic can sample this many times per wave. Do not spawn
    // systemctl/busctl/python for each debit; check sync at gates and sleeps.
    if (sample === telemetry) return performance.now();
    check();
    return last.mono;
  }

  async function sleep(ms) {
    assert.ok(Number.isFinite(ms) && ms >= 0 && ms <= 2147483647, 'CLOCK_DELAY');
    check();
    await delay(Math.ceil(ms));
    check();
  }

  return Object.freeze({ check, now, sleep });
}
