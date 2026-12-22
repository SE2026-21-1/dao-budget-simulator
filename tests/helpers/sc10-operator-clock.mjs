// Inactive, owned-Anvil exercise. Local OS synchronization and elapsed-time
// continuity only. Neither provider proves a UTC error bound.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { release, version } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { CaseError } from '../../scripts/sc10_case_profile.mjs';
import { telemetry } from '../../scripts/sc10_nts.mjs';

const probe = fileURLToPath(new URL('./sc10-operator-clock.py', import.meta.url));
const unavailable = () => { throw new CaseError('CLOCK_TELEMETRY_UNAVAILABLE'); };

function read(command, args) {
  const { status, stdout } = spawnSync(command, args, {
    encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'], env: { LC_ALL: 'C' },
  });
  if (status !== 0) unavailable();
  return stdout.trim();
}

// Pure decoder for fault injection. A daemon can disappear while Linux still
// reports TIME_OK; require an active OS-recognized provider at every gate too.
export function nativeSnapshot(kernel, flags, output) {
  if (/microsoft|wsl/i.test(kernel)) unavailable();
  const [state, status, maxError, estError, bootId, before, boot, wall, after, resolution] =
    output.split(' ').map((field, index) => {
      if (index === 4) return field;
      const value = Number(field);
      if (!/^\d+$/.test(field) || !Number.isSafeInteger(value) || index > 9) unavailable();
      return value;
    });
  if (!resolution || status > 0xffff || !before || after < before) unavailable();
  // Linux timex.h: STA_INS/DEL, STA_UNSYNC, PPS faults and STA_CLOCKERR.
  // STA_NANO (0x2000) denotes units, not a fault. Reject missing/saturated
  // kernel errors (NTP_PHASE_LIMIT is 16 s) and anything but TIME_OK.
  const faults = 0x0030 | 0x0040 | 0x0e00 | 0x1000;
  const active = flags === 'NTP=yes\nNTPSynchronized=yes' || flags === 'NTPSynchronized=yes\nNTP=yes';
  if (!active || state !== 0 || (status & faults) ||
      maxError <= 0 || maxError >= 16000000 || estError <= 0 || estError >= 16000000)
    throw new CaseError('CLOCK_NOT_SYNCHRONIZED');
  return { bootId, pid: process.pid, synced: true, mono: (before + after) / 2000,
    boot: boot / 1000, wall: wall / 1000, captureMs: (after - before) / 1000, resolutionMs: resolution / 1000 };
}

function nativeTelemetry() {
  const kernel = `${release()} ${version()}`;
  const flags = read('/usr/bin/timedatectl', ['show', '--property=NTP', '--property=NTPSynchronized']);
  return nativeSnapshot(kernel, flags, read('/usr/bin/python3', ['-I', '-S', probe]));
}

function observe(sample) {
  // A fixture may reuse a mutable object; snapshot earlier observations.
  if (sample === telemetry) return telemetry();
  const t = sample === nativeTelemetry ? nativeTelemetry() : { ...sample() };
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

// check() uses epoch milliseconds; now() measures monotonic intervals only.
export function operatorClock(sample) {
  const host = sample === undefined;
  let anchor;
  if (host) {
    // A WSL guest may expose plausible flags without a usable host suspend
    // signal. Do not infer synchronization from either the guest or Windows.
    if (process.platform !== 'linux' || /microsoft|wsl/i.test(`${release()} ${version()}`) ||
        process.env.WSL_INTEROP || process.env.WSL_DISTRO_NAME) unavailable();
    // Select once, never downgrade a negative sync result or change sources
    // after opening. The original active-timesyncd path remains preferred.
    sample = telemetry;
    try { anchor = telemetry(); }
    catch (error) {
      if (error.code !== 'CLOCK_TELEMETRY_UNAVAILABLE') throw error;
      sample = nativeTelemetry;
    }
  }
  anchor ??= observe(sample);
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
    assert.ok(live, 'CLOCK_REVALIDATION_REQUIRED');
    if (host) return performance.now();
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
