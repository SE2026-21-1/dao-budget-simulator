#!/usr/bin/env node
// Observe the local systemd-timesyncd sample only. No NTP request, clock adjustment or TX-r1 grant.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function properties(service, suffix, ...names) {
  const bus = `org.freedesktop.${service}`;
  const { status, stdout } = spawnSync('/usr/bin/busctl', ['--system', '--auto-start=no', '--json=short',
    'get-property', bus, `/org/freedesktop/${service}`, bus + suffix, ...names],
  { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
  if (status !== 0) return [];
  try {
    return stdout.trim().split('\n').map(line => JSON.parse(line));
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}

// Evaluate a separately checked UTC comparison and its reviewed limits. The
// local daemon cannot supply these. Never infer drift from frequency or jitter.
function bound(report, reference, nowMs) {
  if (!reference) return;
  const { sampleUnixUs, source, checkedAtMs, elapsedUs, offsetUs, uncertaintyUs,
    maxAgeUs, driftPpm, correctionUs } = reference;
  if (sampleUnixUs !== report.sampleUnixUs || typeof source !== 'string' || !source.trim() ||
    source === report.server || !Number.isSafeInteger(offsetUs) ||
    ![checkedAtMs, uncertaintyUs, maxAgeUs, correctionUs].every(v => Number.isSafeInteger(v) && v > 0) ||
    !Number.isSafeInteger(elapsedUs) || elapsedUs < 0 || !Number.isFinite(driftPpm) || driftPpm <= 0) return;
  const ageUs = (nowMs - checkedAtMs) * 1000, atCheckUs = checkedAtMs * 1000 - sampleUnixUs;
  // elapsedUs is measured independently of wall time from the comparison.
  const sampleAge = Math.max(report.ageUs, atCheckUs + elapsedUs);
  if (atCheckUs < 0 || ageUs < 0 || sampleAge > Math.min(maxAgeUs, report.pollIntervalUs)) return;
  const driftUs = Math.ceil(sampleAge * driftPpm / 1e6);
  if (Math.abs(ageUs - elapsedUs) > uncertaintyUs + driftUs) return;
  const uncertainty = report.sampleUncertaintyUs + driftUs + correctionUs + uncertaintyUs;
  if (Math.abs(offsetUs - report.offsetUs) > uncertainty) return;
  const errorUs = Math.ceil(Math.abs(report.offsetUs) + uncertainty);
  if (!Number.isSafeInteger(errorUs)) return;
  report.currentErrorBoundUs = errorUs;
  report.coverageFromMs = checkedAtMs;
  report.limits = 'Conditional on the supplied independent UTC comparison and reviewed limits. Measurement only.';
}

export function clockObservation(sync, source, nowMs, reference) {
  const report = { status: 'HOLD', admission: 'HOLD', observedAt: new Date(nowMs).toISOString(),
    source: 'systemd-timesyncd', currentErrorBoundUs: null,
    limits: 'Single unauthenticated SNTP sample, before local correction. Jitter is not a bound. No independent UTC check, drift bound or approved freshness/allowance.' };
  const hold = reason => ({ ...report, reason });
  const [ntp, synchronized] = sync;
  const [packet, server, poll, rootLimit] = source;
  if (ntp?.type !== 'b' || synchronized?.type !== 'b' || packet?.type !== '(uuuuittayttttbtt)'
    || !Array.isArray(packet.data) || packet.data.length !== 15 || server?.type !== 's'
    || typeof server.data !== 'string' || !server.data.trim() || poll?.type !== 't' || rootLimit?.type !== 't') return hold('TELEMETRY_UNAVAILABLE');
  report.ntp = ntp.data;
  report.synchronized = synchronized.data;
  report.server = server.data;
  if (ntp.data !== true || synchronized.data !== true) return hold('NOT_SYNCHRONIZED');

  // NTPMessage timestamps are Unix microseconds: local send, server receive/send, local receive.
  const [leap, version, mode, stratum, , rootDelayUs, rootDispersionUs, , t1, t2, t3, t4, ignored,
    packetCount, jitterUs] = packet.data;
  if (leap !== 0 || version !== 4 || mode !== 4 || ignored !== false || !Number.isInteger(stratum)
    || stratum < 1 || stratum > 15 || ![t1, t2, t3, t4, packetCount, poll.data, rootLimit.data]
      .every(v => Number.isSafeInteger(v) && v > 0)
    || ![rootDelayUs, rootDispersionUs, jitterUs].every(v => Number.isSafeInteger(v) && v >= 0))
    return hold('UNUSABLE_PACKET');
  const delayUs = (t4 - t1) - (t3 - t2);
  const ageUs = nowMs * 1000 - t4;
  if (t3 < t2 || delayUs < 0 || ageUs < 0) return hold('INCONSISTENT_TIMESTAMPS');
  const rootDistanceUs = rootDelayUs / 2 + rootDispersionUs;
  // Positive offset means the remote clock was ahead. Allow all path delay on either leg.
  Object.assign(report, { packetCount, stratum, sampleUnixUs: t4, ageUs, pollIntervalUs: poll.data,
    offsetUs: ((t2 - t1) + (t3 - t4)) / 2, delayUs, rootDistanceUs, rootDistanceMaxUs: rootLimit.data,
    jitterUs, sampleUncertaintyUs: rootDistanceUs + delayUs / 2 });
  if (rootDistanceUs > rootLimit.data) return hold('ROOT_DISTANCE_EXCEEDED');
  // A missed poll is a warning, not a TX-r1 freshness policy. Even a new sample cannot admit.
  if (ageUs > poll.data) return hold('PAST_POLL_INTERVAL');
  bound(report, reference, nowMs);
  return { ...report, status: 'MEASURED_NOT_AUTHORIZED' };
}

// No approved independent UTC feed or drift/correction limits at this
// installation. Do not accept a caller-supplied bound, including from the CLI.
export function hostClockObservation() {
  return clockObservation(properties('timedate1', '', 'NTP', 'NTPSynchronized'),
    properties('timesync1', '.Manager', 'NTPMessage', 'ServerName', 'PollIntervalUSec', 'RootDistanceMaxUSec'), Date.now());
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2) {
    console.error('Usage: node scripts/sc10_clock_preflight.mjs');
    process.exitCode = 2;
  } else {
    const report = hostClockObservation();
    console.log(JSON.stringify(report, null, 2));
    if (report.status === 'HOLD') process.exitCode = 1;
  }
}
