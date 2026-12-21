// Fresh Direct Sepolia only. Empirical agreement, not a mathematical UTC error
// bound. This diagnostic does not authorize a row or change legacy admission.
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { isIPv4, isIPv6, SocketAddress } from 'node:net';
import { userInfo } from 'node:os';
import { isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { CaseError } from './sc10_case_profile.mjs';

const run = promisify(execFile);
const sampler = fileURLToPath(new URL('./sc10_clock_sample.py', import.meta.url));
const hosts = ['ptbtime1.ptb.de', 'nts.netnod.se'];
const hold = code => { throw new CaseError(code); };

function checkClock(t, requireSync = true) {
  if (!t || ![t.mono, t.boot, t.wall, t.resolutionMs].every(n => Number.isFinite(n) && n > 0) ||
    !Number.isFinite(t.captureMs) || t.captureMs < 0 || t.captureMs + t.resolutionMs > 1 ||
    !Number.isSafeInteger(t.pid) || t.pid <= 0 ||
    !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(t.bootId))
    hold('CLOCK_TELEMETRY_UNAVAILABLE');
  if (requireSync && t.synced !== true) hold('CLOCK_NOT_SYNCHRONIZED');
}

function observe(command, args) {
  const { status, stdout } = spawnSync(command, args,
    { encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'], env: { LC_ALL: 'C' } });
  if (status !== 0) hold('CLOCK_TELEMETRY_UNAVAILABLE');
  return stdout.trim();
}

function clockSample() {
  const [bootId, ...sample] = observe('/usr/bin/python3', ['-I', '-S', sampler]).split(' ');
  const values = sample.map(Number);
  if (values.length !== 5 || !values.every(Number.isSafeInteger)) hold('CLOCK_TELEMETRY_UNAVAILABLE');
  const [before, boot, wall, after, resolution] = values;
  return { mono: (before + after) / 2000, boot: boot / 1000, wall: wall / 1000,
    captureMs: (after - before) / 1000, resolutionMs: resolution / 1000, bootId, pid: process.pid };
}

export function telemetry() {
  // Require an active provider and current OS synchronization flags. The
  // legacy SNTP diagnostic is neither the time reference nor a fallback.
  const active = observe('/usr/bin/systemctl', ['is-active', 'systemd-timesyncd.service']);
  const flags = observe('/usr/bin/busctl', ['--system', '--auto-start=no', 'get-property',
    'org.freedesktop.timedate1', '/org/freedesktop/timedate1', 'org.freedesktop.timedate1',
    'NTP', 'NTPSynchronized']);
  const t = clockSample();
  t.synced = active === 'active' && flags === 'b true\nb true';
  checkClock(t);
  return Object.freeze(t);
}

function continuous(a, b) {
  const elapsed = b.mono - a.mono;
  const uncertainty = a.captureMs + b.captureMs + 2 * (a.resolutionMs + b.resolutionMs);
  if (a.bootId !== b.bootId || a.pid !== b.pid || elapsed < 0 ||
    Math.abs(b.wall - a.wall - elapsed) > uncertainty || Math.abs(b.boot - a.boot - elapsed) > uncertainty)
    hold('CLOCK_DISCONTINUITY');
}

function peerAddress(ip, family) {
  if (family === 4) {
    if (!isIPv4(ip)) hold('NTS_SAMPLE_INVALID');
    return ip;
  }
  // No scope, dotted tail or alternate IPv4 encoding. SocketAddress parses
  // to 16 bytes and renders that value canonically, so spelling cannot split
  // one peer into two identities. Retain the original text in the raw log.
  if (!isIPv6(ip) || ip.includes('%') || ip.includes('.')) hold('NTS_SAMPLE_INVALID');
  const address = new SocketAddress({ address: ip, family: 'ipv6' }).address;
  if (address.includes('.') || address.startsWith('::ffff:') || /^::(?:[\da-f]{1,4}:)?[\da-f]{0,4}$/.test(address))
    hold('NTS_SAMPLE_INVALID');
  return address;
}

// Chrony 4.5 rawmeasurements. Keep the original rows, including the UTC
// second, NTP tests and kernel RX flag. The seconds field dates a measurement;
// it is NOT the resolution of Chrony's separately computed offset.
function measurement(row, family) {
  const fields = row.trim().split(/\s+/);
  const [date, time, peer, leap, stratum, tests123, tests567, testsABCD] = fields;
  const ip = peerAddress(peer, family);
  const utcMs = Date.parse(`${date}T${time}Z`);
  if (fields.length !== 20 || !Number.isFinite(utcMs) ||
    new Date(utcMs).toISOString() !== `${date}T${time}.000Z` || leap !== 'N' ||
    !/^(?:[1-9]|1[0-5])$/.test(stratum) || tests123 !== '111' || testsABCD !== '1111' ||
    fields[17] !== '4B' || fields[18] !== 'D' || fields[19] !== 'K') hold('NTS_SAMPLE_INVALID');
  // RFC 5905 test 5 is authentication. Each isolated process has exactly one
  // TLS-verified NTS hostname, no other sources or key/cookie cache.
  if (tests567 !== '111') hold('NTS_AUTHENTICATION_FAILED');
  let roundingMs = 0;
  const [offsetMs, rttMs, peerDispersionMs, rootDelayMs, rootDispersionMs] = fields.slice(11, 16).map(s => {
    if (!/^-?\d\.\d{3}e[+-]\d{2}$/.test(s)) hold('NTS_SAMPLE_INVALID');
    // Half of the last printed digit (seconds -> ms), rounded outward.
    if (Number(s) !== 0) roundingMs += 0.5 * 10 ** Number(s.split('e')[1]);
    return Number(s) * 1000;
  });
  if (rttMs <= 0 || peerDispersionMs <= 0 || rootDelayMs < 0 || rootDispersionMs < 0) hold('NTS_SAMPLE_INVALID');
  return { utcMs, ip, leap, stratum: Number(stratum), offsetMs, rttMs, peerDispersionMs,
    rootDelayMs, rootDispersionMs, roundingMs };
}

function interval(start, source, anchor, host, family) {
  if (source?.host !== host || typeof source.log !== 'string') hold('NTS_SOURCE_INVALID');
  const { log, output, capture, logWallMs } = source;
  if (typeof output !== 'string' || !/chronyd version 4\.5 starting \([^\n]*\+NTS\b/.test(output) ||
    !output.includes('Disabled control of system clock') ||
    !/System clock wrong by -?\d+\.\d+ seconds \(ignored\)/.test(output)) hold('NTS_AUTHENTICATION_FAILED');
  // Full OS sync checks bracket both collectors. At each completion sample
  // only the clocks, before any D-Bus round trips or scratch cleanup.
  checkClock(capture, false);
  continuous(start, capture);
  continuous(capture, anchor);
  if (!Number.isFinite(logWallMs) || logWallMs < start.wall || logWallMs > capture.wall) hold('NTS_CAPTURE_INVALID');
  const rows = log.trim().split('\n');
  if (rows.length !== 3) hold('NTS_SAMPLE_COUNT');
  const samples = rows.map(row => measurement(row, family));
  const ip = samples[0].ip;
  // Observed last log write -> local capture plus the clock-read brackets.
  // This does not claim a guaranteed kernel RX -> userspace latency.
  const captureDelayMs = capture.wall - logWallMs;
  const uncertaintyMs = captureDelayMs + capture.captureMs + anchor.captureMs +
    2 * (capture.resolutionMs + anchor.resolutionMs);
  const translationMs = (capture.wall - anchor.wall) + (anchor.mono - capture.mono);
  let previous = start.wall - 1000;
  for (const s of samples) {
    if (s.ip !== ip) hold('NTS_SOURCE_INVALID');
    if (s.utcMs <= previous || s.utcMs > capture.wall) hold('NTS_SAMPLE_TIME');
    previous = s.utcMs;
    // Date is printed to whole seconds. Age conservatively from the early
    // edge, including the packet flight and capture, never before launch.
    s.earliestMs = Math.max(start.mono, capture.mono - (capture.wall - s.utcMs) - 1000 - s.rttMs - uncertaintyMs);
    s.ageMs = anchor.mono - s.earliestMs;
    const radius = (s.rttMs + s.rootDelayMs) / 2 + s.peerDispersionMs + s.rootDispersionMs +
      s.roundingMs + uncertaintyMs;
    const center = s.offsetMs + translationMs;
    s.lowMs = Math.floor((center - radius) * 1000) / 1000;
    s.highMs = Math.ceil((center + radius) * 1000) / 1000;
    Object.freeze(s);
  }
  const lastMs = samples.at(-1).earliestMs;
  return Object.freeze({ host, ip, log, output, capture: Object.freeze(capture), logWallMs,
    captureDelayMs, translationMs, samples: Object.freeze(samples), lastMs,
    lowMs: Math.min(...samples.map(s => s.lowMs)), highMs: Math.max(...samples.map(s => s.highMs)) });
}

// Pure evidence check for fault injection/review. Operational callers must
// acquire their own evidence; no caller-supplied report or bound is loaded.
export function validateNts(start, sources, anchor) {
  return validate(start, sources, anchor, 4);
}

export function validateNts6(start, sources, anchor) {
  return validate(start, sources, anchor, 6);
}

function validate(start, sources, anchor, family) {
  checkClock(start);
  checkClock(anchor);
  continuous(start, anchor);
  if (!Array.isArray(sources) || sources.length !== hosts.length) hold('NTS_SOURCE_INVALID');
  const intervals = hosts.map((host, i) => interval(start, sources[i], anchor, host, family));
  if (intervals[0].ip === intervals[1].ip) hold('NTS_SOURCE_INVALID');
  // Require agreement across all six samples, not just overlapping hulls
  // produced by mutually inconsistent observations.
  const samples = intervals.flatMap(i => i.samples);
  const report = Object.freeze({ mode: 'EMPIRICAL_NTS', family, start: Object.freeze(start), anchor: Object.freeze(anchor),
    acquisitionMs: anchor.mono - start.mono, oldestMs: Math.min(...intervals.map(i => i.lastMs)),
    intervals: Object.freeze(intervals) });
  function reject(code) {
    const error = new CaseError(code);
    error.diagnostics = diagnostic(report);
    throw error;
  }
  if (anchor.mono - report.oldestMs > 15000) reject('NTS_STALE');
  if (intervals.some(i => i.lowMs < -500 || i.highMs > 500)) reject('NTS_OFFSET');
  if (Math.max(...samples.map(s => s.lowMs)) > Math.min(...samples.map(s => s.highMs))) reject('NTS_DISAGREE');
  return report;
}

async function collect(binary, host, user, family) {
  const dir = mkdtempSync('/tmp/sc10-nts-');
  try {
    // Supplying directives directly avoids reading the daemon's config. -Q
    // disables clock control; never use -q, restart a service or run as root.
    const { stdout, stderr } = await run(binary, [`-${family}`, '-Q', '-t', '15', '-u', user,
      `server ${host} iburst nts maxsamples 3`, 'authselectmode require', 'port 0', 'cmdport 0',
      `bindcmdaddress ${dir}/c.sock`, `pidfile ${dir}/c.pid`, 'log rawmeasurements', 'logbanner 0', `logdir ${dir}`],
    { cwd: dir, env: { LC_ALL: 'C' }, timeout: 17000, maxBuffer: 65536 });
    const capture = clockSample();
    const path = `${dir}/measurements.log`;
    return { host, capture, output: stderr + stdout, logWallMs: statSync(path).mtimeMs, log: readFileSync(path, 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function acquireNts(binary = '/usr/sbin/chronyd') {
  return acquire(binary, 4);
}

// Inactive diagnostic only. Neither Direct nor the CLI selects a family.
export async function diagnoseNts6() {
  return diagnostic(await acquire('/usr/sbin/chronyd', 6));
}

// Explicit standalone diagnostic. Missing or invalid pins never fall back.
export async function diagnosePinnedNts6(path) {
  const { withPinnedChrony } = await import('./sc10_chrony_pin.mjs');
  return withPinnedChrony(path, async binary => diagnostic(await acquire(binary, 6)));
}

async function acquire(binary, family) {
  if (process.getuid() === 0 || process.geteuid() === 0 || !isAbsolute(binary)) hold('NTS_CONFIGURATION');
  const user = userInfo().username;
  const start = telemetry();
  const results = await Promise.allSettled(hosts.map(host => collect(binary, host, user, family)));
  for (const result of results) {
    if (result.status === 'rejected') {
      if (result.reason instanceof CaseError) throw result.reason;
      const error = new CaseError('NTS_ACQUISITION_FAILED');
      error.diagnostics = { family, acquisitionMs: Number(process.hrtime.bigint()) / 1e6 - start.mono,
        sources: results.map((r, i) => ({
          host: hosts[i], status: r.status === 'fulfilled' ? 'COLLECTED' :
            r.reason.killed && r.reason.signal === 'SIGTERM' ? 'TIMEOUT' : 'FAILED'
        })) };
      throw error;
    }
  }
  return validate(start, results.map(r => r.value), telemetry(), family);
}

function diagnostic({ mode, family, acquisitionMs, intervals, anchor, oldestMs }) {
  return { mode, family, acquisitionMs, oldestAgeMs: anchor.mono - oldestMs,
    intervals: intervals.map(({ host, lowMs, highMs, captureDelayMs, samples }) =>
      ({ host, lowMs, highMs, captureDelayMs, samples })) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length > 3) hold('NTS_CONFIGURATION');
  try {
    console.log(JSON.stringify(diagnostic(await acquireNts(process.argv[2])), null, 2));
  } catch (error) {
    if (!(error instanceof CaseError)) throw error;
    console.error(JSON.stringify({ status: 'HOLD', reason: error.code, ...error.diagnostics }, null, 2));
    process.exitCode = 1;
  }
}
