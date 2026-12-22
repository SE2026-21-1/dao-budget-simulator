// Inactive, owned-Anvil exercise. Fresh local OS synchronization and
// elapsed-time continuity only. An SNTP packet does not bound UTC error.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { release, version } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { CaseError } from '../../scripts/sc10_case_profile.mjs';
import { hostClockObservation } from '../../scripts/sc10_clock_preflight.mjs';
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

function synchronized(flags) {
  return flags === 'NTP=yes\nNTPSynchronized=yes' || flags === 'NTPSynchronized=yes\nNTP=yes';
}

function activeFlags() {
  // timedated is transient. Query it before the non-activating D-Bus reads
  // even after a long review pause. Do not start or adjust timesyncd.
  const flags = read('/usr/bin/timedatectl', ['show', '--property=NTP', '--property=NTPSynchronized']);
  if (!synchronized(flags)) throw new CaseError('CLOCK_NOT_SYNCHRONIZED');
  return flags;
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
  if (!synchronized(flags) || state !== 0 || (status & faults) ||
      maxError <= 0 || maxError >= 16000000 || estError <= 0 || estError >= 16000000)
    throw new CaseError('CLOCK_NOT_SYNCHRONIZED');
  return { bootId, pid: process.pid, synced: true, mono: (before + after) / 2000,
    boot: boot / 1000, wall: wall / 1000, captureMs: (after - before) / 1000, resolutionMs: resolution / 1000 };
}

function nativeTelemetry(flags) {
  const kernel = `${release()} ${version()}`;
  return nativeSnapshot(kernel, flags, read('/usr/bin/python3', ['-I', '-S', probe]));
}

// BOOTTIME - MONOTONIC shows accumulated sleep, not when the host woke.
// Require the current boot's successful systemd SD_MESSAGE_SLEEP_STOP
// records to account for the kernel count; a missing journal tail is unsafe.
function sleepHistory(bootId) {
  let count;
  try { count = Number(readFileSync('/sys/power/suspend_stats/success', 'ascii')); }
  catch (error) {
    if (error.syscall) unavailable();
    throw error;
  }
  const journal = read('/usr/bin/journalctl', ['--quiet', '--no-pager', `--boot=${bootId}`,
    '--output=json', '--output-fields=MESSAGE_ID', '_UID=0', 'PRIORITY=6',
    'MESSAGE_ID=8811e6df2a8e40f58a94cea26f8ebf14']);
  return { count, journal };
}

function lastResume(t, history) {
  const noise = t.captureMs + 2 * t.resolutionMs;
  if (t.boot < t.mono - noise) unavailable();
  if (t.boot - t.mono <= noise) return { wallUs: 0, monoUs: 0 };
  const id = t.bootId.replaceAll('-', '');
  const { count, journal } = history(id);
  const rows = journal.split('\n');
  if (!Number.isSafeInteger(count) || count < 1 || count !== rows.length) unavailable();
  let entry;
  try { entry = JSON.parse(rows.at(-1)); }
  catch (error) {
    if (error instanceof SyntaxError) unavailable();
    throw error;
  }
  const wallUs = Number(entry?.__REALTIME_TIMESTAMP), monoUs = Number(entry?.__MONOTONIC_TIMESTAMP);
  if (entry?._BOOT_ID !== id || !Number.isSafeInteger(wallUs) || wallUs <= 0 || wallUs > t.wall * 1000 ||
      !Number.isSafeInteger(monoUs) || monoUs <= 0 || monoUs > t.mono * 1000) unavailable();
  return { wallUs, monoUs };
}

function fresh(report, resume, t) {
  if (report.status !== 'MEASURED_NOT_AUTHORIZED') throw new CaseError(`CLOCK_${report.reason}`);
  const { sampleUnixUs, pollIntervalUs } = report;
  // Re-age at the closing bracket, not at the earlier D-Bus read. Require
  // receipt after wake on both the journal wall and elapsed-time timelines.
  const ageUs = Math.ceil(t.wall * 1000) - sampleUnixUs;
  if (ageUs < 0) throw new CaseError('CLOCK_INCONSISTENT_TIMESTAMPS');
  if (ageUs >= pollIntervalUs) throw new CaseError('CLOCK_PAST_POLL_INTERVAL');
  const awakeUs = (t.mono - t.captureMs - t.resolutionMs) * 1000 - resume.monoUs;
  if (sampleUnixUs <= resume.wallUs || ageUs >= awakeUs) throw new CaseError('CLOCK_PRE_RESUME_SAMPLE');
}

function observe(sample, flags) {
  // A fixture may reuse a mutable object; snapshot earlier observations.
  if (sample === telemetry) return telemetry();
  const t = sample === nativeTelemetry ? nativeTelemetry(flags) : { ...sample() };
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
export function operatorClock(sample, evidence) {
  const host = sample === undefined;
  let anchor;
  if (host) {
    // A WSL guest may expose plausible flags without a usable host suspend
    // signal. Do not infer synchronization from either the guest or Windows.
    if (process.platform !== 'linux' || /microsoft|wsl/i.test(`${release()} ${version()}`) ||
        process.env.WSL_INTEROP || process.env.WSL_DISTRO_NAME) unavailable();
    const flags = activeFlags();
    evidence = { history: sleepHistory, read: hostClockObservation };
    // Select once, never downgrade a negative sync result or change sources
    // after opening. The original active-timesyncd path remains preferred.
    sample = telemetry;
    try { anchor = telemetry(); }
    catch (error) {
      if (error.code !== 'CLOCK_TELEMETRY_UNAVAILABLE') throw error;
      sample = nativeTelemetry;
      anchor = observe(sample, flags);
    }
  }
  anchor ??= observe(sample);
  const resume = evidence && lastResume(anchor, evidence.history);
  let last = anchor, latest = anchor.wall, live = true;

  function check(expiresAt) {
    assert.ok(live, 'CLOCK_REVALIDATION_REQUIRED');
    live = false; // Even a failed read is terminal; revalidate in a new session.
    const flags = host && activeFlags();
    const report = evidence?.read();
    const t = observe(sample, flags);
    continuous(last, t);
    if (last !== anchor) continuous(anchor, t);
    if (evidence) fresh(report, resume, t);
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

  // Include opening and cold restarts, even on the adjtimex path. Missing
  // packet evidence is terminal, never grounds for a flags-only downgrade.
  if (evidence) check();
  return Object.freeze({ check, now, sleep });
}
