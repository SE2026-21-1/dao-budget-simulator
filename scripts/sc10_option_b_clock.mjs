// Inactive Sepolia operator. Only local systemd and Linux clock observations;
// the unauthenticated packet is a freshness check, not a UTC guarantee.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { release, version } from 'node:os';
import { CaseError } from './sc10_case_profile.mjs';
import { hostClockObservation } from './sc10_clock_preflight.mjs';
import { telemetry } from './sc10_nts.mjs';

const hold = reason => { throw new CaseError(`CLOCK_${reason}`); };
const unavailable = () => hold('TELEMETRY_UNAVAILABLE');
const noise = t => t.captureMs + 2 * t.resolutionMs;
const positive = n => Number.isSafeInteger(n) && n > 0;

function local(command, args) {
  const { status, stdout } = spawnSync(command, args, {
    encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'], env: { LC_ALL: 'C' },
  });
  if (status !== 0) unavailable();
  return stdout.trim();
}

function checkSync() {
  // timedated is transient. Query before the non-activating D-Bus reads,
  // including after a long owner pause. Never start or adjust timesyncd.
  const flags = local('/usr/bin/timedatectl', ['show', '--property=NTP', '--property=NTPSynchronized']);
  if (flags !== 'NTP=yes\nNTPSynchronized=yes' && flags !== 'NTPSynchronized=yes\nNTP=yes')
    hold('NOT_SYNCHRONIZED');
}

function sleepHistory(id) {
  let count;
  try { count = Number(readFileSync('/sys/power/suspend_stats/success', 'ascii')); }
  catch (error) {
    if (error.syscall) unavailable();
    throw error;
  }
  const journal = local('/usr/bin/journalctl', ['--quiet', '--no-pager', `--boot=${id}`,
    '--output=json', '--output-fields=MESSAGE_ID', '_UID=0', 'PRIORITY=6',
    'MESSAGE_ID=8811e6df2a8e40f58a94cea26f8ebf14']); // SD_MESSAGE_SLEEP_STOP
  return { count, journal };
}

function lastResume(t, history) {
  // BOOTTIME reveals accumulated sleep, not when it ended. Require the
  // same boot's journal to account for every successful kernel suspend.
  if (t.boot < t.mono - noise(t)) unavailable();
  if (t.boot - t.mono <= noise(t)) return { wallUs: 0, monoUs: 0 };
  const id = t.bootId.replaceAll('-', '');
  const { count, journal } = history(id);
  const rows = journal.split('\n');
  if (!positive(count) || count !== rows.length) unavailable();
  let wallUs, monoUs = 0;
  for (const row of rows) {
    let entry;
    try { entry = JSON.parse(row); }
    catch (error) {
      if (error instanceof SyntaxError) unavailable();
      throw error;
    }
    wallUs = Number(entry?.__REALTIME_TIMESTAMP);
    const next = Number(entry?.__MONOTONIC_TIMESTAMP);
    if (entry?._BOOT_ID !== id || !positive(wallUs) || wallUs > t.wall * 1000 ||
        !positive(next) || next <= monoUs || next > t.mono * 1000) unavailable();
    monoUs = next;
  }
  return { wallUs, monoUs };
}

function continuous(a, b) {
  if (a.bootId !== b.bootId || a.pid !== b.pid) hold('RESTART');
  const elapsed = b.mono - a.mono, tolerance = noise(a) + noise(b);
  if (elapsed < 0 || b.wall < a.wall || b.boot < a.boot) hold('ROLLBACK');
  if (Math.abs(b.boot - a.boot - elapsed) > tolerance) hold('SUSPEND');
  if (Math.abs(b.wall - a.wall - elapsed) > tolerance) hold('STEP');
}

function fresh(report, resume, t, epoch) {
  if (report.status !== 'MEASURED_NOT_AUTHORIZED') hold(report.reason);
  const { sampleUnixUs, pollIntervalUs, offsetUs, sampleUncertaintyUs } = report;
  if (!positive(sampleUnixUs) || !positive(pollIntervalUs) || !Number.isFinite(offsetUs) ||
      !Number.isFinite(sampleUncertaintyUs) || sampleUncertaintyUs < 0) unavailable();
  // Re-age through the closing read. Equality at the poll deadline or wake
  // is unsafe. A wall step before opening cannot bypass the elapsed check.
  const ageUs = Math.ceil(epoch * 1000) - sampleUnixUs;
  if (sampleUnixUs > t.wall * 1000) hold('INCONSISTENT_TIMESTAMPS');
  if (ageUs >= pollIntervalUs) hold('PAST_POLL_INTERVAL');
  const awakeUs = (t.mono - noise(t)) * 1000 - resume.monoUs;
  if (sampleUnixUs <= resume.wallUs || t.wall * 1000 - sampleUnixUs >= awakeUs) hold('PRE_RESUME_SAMPLE');
  // Screen the observed offset, path/root uncertainty, 500 ppm aging and
  // local read/rounding against the operator's 500 ms reserve. Neither
  // jitter nor NTPSynchronized establishes a bound on true UTC error.
  const estimateUs = Math.abs(offsetUs) + sampleUncertaintyUs + Math.ceil(ageUs / 2000) + (noise(t) + 1) * 1000;
  if (estimateUs > 500000) hold('UNCERTAINTY');
}

// Fault-injection boundary for offline evidence only. The operational entry
// below fixes all observations and accepts no caller-provided time or report.
export function checkedClock({ sample, history, read, close = t => t.mono }) {
  function observe() {
    const t = sample();
    if (t.synced !== true) hold('NOT_SYNCHRONIZED');
    if (!positive(t.pid) || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(t.bootId) ||
        ![t.mono, t.boot, t.wall, t.resolutionMs].every(n => Number.isFinite(n) && n > 0) ||
        !Number.isFinite(t.captureMs) || t.captureMs < 0 || t.captureMs + t.resolutionMs > 1) unavailable();
    return Object.isFrozen(t) ? t : { ...t };
  }
  const anchor = observe(), resume = lastResume(anchor, history);
  let previous = anchor, projected = anchor.wall, closed = anchor.mono, live = true;
  function now() {
    if (!live) hold('REVALIDATION_REQUIRED');
    live = false;
    const report = read(), point = observe();
    continuous(previous, point);
    if (previous !== anchor) continuous(anchor, point);
    if (point.mono < closed) hold('ROLLBACK');
    closed = close(point);
    if (!Number.isFinite(closed) || closed < point.mono) hold('ROLLBACK');
    // Keep the latest projected epoch: even accepted read noise must not
    // give time back to a quote, session or signed activation.
    projected = Math.max(projected, point.wall - (point.mono - anchor.mono));
    const epoch = projected + (closed - anchor.mono);
    fresh(report, resume, point, epoch);
    previous = point;
    live = true;
    return Math.floor(epoch);
  }
  now(); // Bracket the preflight itself, including every cold restart.
  return now;
}

export function operationalClock() {
  if (process.platform !== 'linux' || /microsoft|wsl/i.test(`${release()} ${version()}`) ||
      process.env.WSL_INTEROP || process.env.WSL_DISTRO_NAME) unavailable();
  checkSync();
  return checkedClock({
    sample: telemetry, history: sleepHistory,
    read() { checkSync(); return hostClockObservation(); },
    close(t) {
      // Include Python exit and scheduling delay after the bracketed sample.
      const mono = Number(process.hrtime.bigint()) / 1e6;
      if (Math.abs(Date.now() - t.wall - (mono - t.mono)) > 1 + noise(t)) hold('STEP');
      return mono;
    },
  });
}
