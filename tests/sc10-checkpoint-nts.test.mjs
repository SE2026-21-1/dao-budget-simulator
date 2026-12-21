import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import test from 'node:test';
import { validateNts, validateNts6 } from '../scripts/sc10_nts.mjs';
import { withPinnedChrony } from '../scripts/sc10_chrony_pin.mjs';
import { createPreparedClock } from '../scripts/sc10_prepared_clock.mjs';
import { ntsFixture } from './helpers/sc10-nts-fixture.mjs';

const validate = ({ start, sources, anchor }) => validateNts(start, sources, anchor);
const validate6 = ({ start, sources, anchor }) => validateNts6(start, sources, anchor);
function fails(code, change) {
  const fixture = ntsFixture();
  change(fixture);
  assert.throws(() => validate(fixture), { code });
}

function advance(t, ms) {
  t.mono += ms;
  t.boot += ms;
  t.wall += ms;
}

test('empirical evidence preserves all measurements and ages the older LAST sample, not the first or process exit', () => {
  const fixture = ntsFixture();
  const report = validate(fixture);
  assert.equal(report.mode, 'EMPIRICAL_NTS');
  assert.equal(report.acquisitionMs, 6500);
  // Last UTC second starts 1500 ms before the anchor, plus 1 s date
  // precision, 200 ms flight, 10 ms capture and 20 microseconds of brackets.
  assert.ok(Math.abs(report.anchor.mono - report.oldestMs - 2710.020) < 1e-6);
  const [ptb, netnod] = report.intervals;
  assert.equal(report.oldestMs, netnod.lastMs);
  assert.ok(netnod.lastMs < ptb.lastMs);
  assert.equal(netnod.samples.at(-1).rttMs, 200);
  assert.equal(netnod.samples.at(-1).peerDispersionMs, 0.4);
  assert.equal(netnod.samples.at(-1).offsetMs, 10);
  assert.equal(netnod.log, fixture.sources[1].log);
  assert.ok(netnod.lowMs < -100.4 && netnod.highMs > 120.4);
  assert.throws(() => { report.anchor.mono++; }, TypeError);
  assert.throws(() => { netnod.samples[0].rttMs = 0; }, TypeError);
  assert.throws(() => { report.intervals.pop(); }, TypeError);
});

test('IPv6 identity uses the full address, not raw spelling or a prefix; evidence retains raw rows', () => {
  const f = ntsFixture(6);
  const expanded = '2001:0DB8:0000:0000:0000:0000:0000:0001';
  f.sources[0].log = f.sources[0].log.replace('2001:db8::1', expanded);
  f.sources[1].log = f.sources[1].log.replaceAll('2001:db8:1::2', '2001:db8::2');
  const report = validate6(f);
  assert.equal(report.family, 6);
  assert.deepEqual(report.intervals.map(i => i.ip), ['2001:db8::1', '2001:db8::2']);
  assert.equal(report.intervals[0].samples[0].ip, '2001:db8::1');
  assert.equal(report.intervals[0].log, f.sources[0].log);
  f.sources[1].log = f.sources[1].log.replaceAll('2001:db8::2', expanded);
  assert.throws(() => validate6(f), { code: 'NTS_SOURCE_INVALID' });
  f.sources[1].log = f.sources[1].log.replace(expanded, '2001:db8::3');
  assert.throws(() => validate6(f), { code: 'NTS_SOURCE_INVALID' });
});

test('fixed transports reject wrong families, mixed rows, mapped, scoped and ambiguous peers', () => {
  assert.throws(() => validate(ntsFixture(6)), { code: 'NTS_SAMPLE_INVALID' });
  assert.throws(() => validate6(ntsFixture()), { code: 'NTS_SAMPLE_INVALID' });
  for (const ip of ['192.0.2.1', '::ffff:192.0.2.1', '0:0:0:0:0:FFFF:c000:201', '::c000:201',
    '2001:db8::192.0.2.1', 'fe80::1%eth0', '2001:db8::1%3', '[2001:db8::1]', '2001::db8::1',
    '2001:db8::10000', '2001:db8::1/64', '::', '::1', '']) {
    const f = ntsFixture(6);
    f.sources[0].log = f.sources[0].log.replace('2001:db8::1', ip);
    assert.throws(() => validate6(f), { code: 'NTS_SAMPLE_INVALID' }, ip);
  }
  const mixed = ntsFixture(6);
  mixed.sources[1] = ntsFixture().sources[1];
  assert.throws(() => validate6(mixed), { code: 'NTS_SAMPLE_INVALID' });
  for (const ip of ['192.0.02.1', '192.0.2.1:123', '2001:db8::1'])
    fails('NTS_SAMPLE_INVALID', f => { f.sources[0].log = f.sources[0].log.replace('192.0.2.1', ip); });
});

test('IPv6 requires both authenticated operators and all six agreeing measurements', () => {
  for (const [code, mutate] of [
    ['NTS_SOURCE_INVALID', s => { s.host = 'other.example'; }],
    ['NTS_AUTHENTICATION_FAILED', s => { s.output = s.output.replace('+NTS', '-NTS'); }],
    ['NTS_AUTHENTICATION_FAILED', s => { s.log = s.log.replace('111 111', '111 011'); }],
    ['NTS_SAMPLE_COUNT', s => { s.log += s.log; }],
    ['NTS_DISAGREE', s => { s.log = s.log.replace('1.000e-02', '3.000e-01'); }],
    ['NTS_OFFSET', s => { s.logWallMs -= 400; }]
  ]) {
    const f = ntsFixture(6);
    mutate(f.sources[1]);
    assert.throws(() => validate6(f), { code });
  }
});

test('the host and elapsed translation, both dispersions, root delay and printed precision contribute to the guard', () => {
  const fixture = ntsFixture();
  fixture.sources[0].capture.wall += 0.005;
  fixture.sources[0].log = fixture.sources[0].log.replaceAll('0.000e+00 0.000e+00', '2.000e-02 1.000e-02');
  const [ptb] = validate(fixture).intervals;
  assert.ok(ptb.translationMs > 0.004 && ptb.translationMs < 0.006);
  // +10 ms, +/- (100 + 0.4 + 10 + 10 + 5 + brackets and rounding).
  assert.ok(ptb.lowMs < -115.4 && ptb.lowMs > -116);
  assert.ok(ptb.highMs > 135.4 && ptb.highMs < 136);
});

test('one missing, repeated, mixed or unauthenticated source cannot open a row', () => {
  fails('NTS_SOURCE_INVALID', f => f.sources.pop());
  fails('NTS_SOURCE_INVALID', f => { f.sources[1] = f.sources[0]; });
  fails('NTS_SOURCE_INVALID', f => { f.sources[1].log = f.sources[0].log; });
  fails('NTS_SOURCE_INVALID', f => { f.sources[0].log = f.sources[0].log.replace('192.0.2.1', '192.0.2.2'); });
  for (const value of ['+NTS', '4.5', 'Disabled control of system clock', '(ignored)']) {
    fails('NTS_AUTHENTICATION_FAILED', ({ sources }) => { sources[1].output = sources[1].output.replace(value, ''); });
  }
  fails('NTS_AUTHENTICATION_FAILED', f => { f.sources[0].log = f.sources[0].log.replace('111 111', '111 011'); });
});

test('exactly three ordered dated packets per source, normal leap, valid stratum, RTT and dispersion are mandatory', () => {
  fails('NTS_SAMPLE_COUNT', f => { f.sources[0].log = f.sources[0].log.split('\n').slice(1).join('\n'); });
  fails('NTS_SAMPLE_COUNT', f => { f.sources[0].log += f.sources[0].log; });
  fails('NTS_SAMPLE_TIME', f => { f.sources[1].log = f.sources[1].log.replace('13:00:05', '13:00:06'); });
  fails('NTS_SAMPLE_TIME', f => { f.sources[1].log = f.sources[1].log.replace('13:00:03', '13:00:01'); });
  for (const [from, to] of [['13:00:03', 'invalid'], [' N ', ' ? '], [' N 1 ', ' N 16 '], [' N 1 ', ' N 0 '],
    [' 1111 ', ' 0111 '], ['2.000e-01', '0.000e+00'], ['2.000e-01', 'NaN'], ['4.000e-04', '-1.000e-04'],
    ['0.000e+00', '-1.000e-01'], ['4B D K', '4B D D']]) {
    fails('NTS_SAMPLE_INVALID', ({ sources }) => { sources[1].log = sources[1].log.replace(from, to); });
  }
});

test('disjoint intervals, disagreement hidden inside a hull and excess capture delay fail closed', () => {
  fails('NTS_DISAGREE', f => { f.sources[0].log = f.sources[0].log.replaceAll('1.000e-02', '3.000e-01'); });
  fails('NTS_DISAGREE', f => { f.sources[0].log = f.sources[0].log.replace('1.000e-02', '3.000e-01'); });
  fails('NTS_OFFSET', f => { f.sources[0].logWallMs -= 400; });
  fails('NTS_CAPTURE_INVALID', f => { f.sources[0].logWallMs = NaN; });
  fails('NTS_CAPTURE_INVALID', f => { f.sources[0].logWallMs += 50; });
});

test('inclusive ±500 ms outer envelope; 0.1 ms more fails and retains diagnostic samples only', () => {
  for (const sign of ['', '-']) {
    function edge(offset) {
      const fixture = ntsFixture();
      for (const s of fixture.sources) {
        s.logWallMs = s.capture.wall - 0.875;
        // 100 ms half-RTT + 10 ms dispersion + 0.105 ms printed
        // precision + 0.895 ms capture/brackets = 111 ms radius.
        s.log = s.log.replaceAll('1.000e-02', `${sign}${offset}e-01`).replaceAll('4.000e-04', '1.000e-02');
      }
      return validate(fixture);
    }
    const interval = edge('3.890').intervals[0];
    assert.equal(sign ? interval.lowMs : interval.highMs, sign ? -500 : 500);
    assert.throws(() => edge('3.891'), error => {
      assert.equal(error.code, 'NTS_OFFSET');
      assert.equal(error.diagnostics.intervals[1].samples[2].rttMs, 200);
      assert.equal(error.diagnostics.anchor, undefined);
      return true;
    });
  }
});

// Make the final sample age an exact integer for checks at the inclusive edge.
function boundaryFixture(family) {
  const f = ntsFixture(family);
  f.anchor.captureMs = 0.123;
  for (const s of f.sources) {
    s.capture.captureMs = 0.123;
    s.logWallMs = s.capture.wall - 0.75;
  }
  return f;
}

for (const [family, check] of [[4, validate], [6, validate6]]) test(`IPv${family}: 15 seconds inclusive for each final sample`, () => {
  function aged(extra) {
    const f = boundaryFixture(family);
    advance(f.anchor, 12299 + extra);
    return check(f);
  }
  const report = aged(0);
  assert.equal(report.anchor.mono - report.oldestMs, 15000);
  assert.throws(() => aged(1), { code: 'NTS_STALE' });
});

test('offline IPv6 evidence must still be fresh at the first quote after preparation', async () => {
  const report = validate6(boundaryFixture(6));
  const journal = { caseId: 'synthetic', chainId: '11155111', claimSha256: 'a'.repeat(64),
    fromPrefix: 0, records: [] };
  for (const age of [15000, 15001]) {
    const point = { ...report.start };
    const clock = createPreparedClock({ sample: () => ({ ...point }), elapsed: () => point.mono,
      async acquire() {
        Object.assign(point, report.anchor);
        return report;
      } });
    clock.start({ stage: 'FUNDING', caseId: journal.caseId, createdAt: new Date(point.wall - 1000).toISOString(),
      expiresAt: new Date(point.wall + 60000).toISOString() });
    await clock.prepare(journal, { id: 'funding.0' }, async () => {});
    advance(point, report.oldestMs + age - point.mono);
    if (age === 15000) assert.equal(clock.quote(), Math.floor(point.wall));
    else assert.throws(clock.quote, { code: 'NTS_STALE' });
  }
});

test('sync loss, clock step, suspend, restart, uncertain or missing telemetry during acquisition hold', () => {
  fails('CLOCK_NOT_SYNCHRONIZED', f => { f.start.synced = false; });
  fails('CLOCK_NOT_SYNCHRONIZED', f => { delete f.anchor.synced; });
  for (const patch of [{ pid: 43 }, { bootId: '12345678-1234-4abc-8def-123456789abd' }]) {
    fails('CLOCK_DISCONTINUITY', f => Object.assign(f.anchor, patch));
  }
  fails('CLOCK_DISCONTINUITY', f => { f.sources[1].capture.wall -= 100; });
  fails('CLOCK_DISCONTINUITY', f => { f.anchor.wall += 100; });
  fails('CLOCK_DISCONTINUITY', f => { f.anchor.boot += 100; });
  for (const patch of [{ boot: NaN }, { captureMs: 2 }, { mono: undefined }, { resolutionMs: 0 }, { bootId: '' }]) {
    fails('CLOCK_TELEMETRY_UNAVAILABLE', f => Object.assign(f.sources[0].capture, patch));
  }
});

test('Chrony timeouts hold both fixed transports without retry, fallback or scratch files', async t => {
  const calls = [];
  const { start } = ntsFixture();
  const { execFile } = childProcess;
  t.after(() => {
    childProcess.execFile = execFile;
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  t.mock.method(process, 'getuid', () => 1000);
  t.mock.method(process, 'geteuid', () => 1000);
  t.mock.method(process.hrtime, 'bigint', () => 67000004000n);
  t.mock.method(childProcess, 'spawnSync', binary => ({ status: 0, stdout: {
    '/usr/bin/systemctl': 'active', '/usr/bin/busctl': 'b true\nb true',
    '/usr/bin/python3': `${start.bootId} 50000000 60000000 ${start.wall * 1000} 50000008 1`
  }[binary] }));
  // Replace (rather than proxy) execFile so its custom promisifier cannot
  // bypass fault injection and start the real daemon.
  childProcess.execFile = (binary, args, options, callback) => {
    calls.push({ binary, args, options });
    callback(Object.assign(new Error('private child output'), { killed: true, signal: 'SIGTERM' }));
  };
  syncBuiltinESMExports();
  const { acquireNts, diagnoseNts6 } = await import('../scripts/sc10_nts.mjs?timeout');
  for (const [family, acquire] of [[4, acquireNts], [6, diagnoseNts6]]) {
    calls.length = 0;
    await assert.rejects(acquire(), error => {
      assert.equal(error.code, 'NTS_ACQUISITION_FAILED');
      assert.deepEqual(error.diagnostics, { family, acquisitionMs: 17000, sources: [
        { host: 'ptbtime1.ptb.de', status: 'TIMEOUT' }, { host: 'nts.netnod.se', status: 'TIMEOUT' }
      ] });
      return true;
    });
    assert.equal(calls.length, 2);
    for (const [i, { binary, args, options }] of calls.entries()) {
      assert.equal(binary, '/usr/sbin/chronyd');
      assert.deepEqual(args.slice(0, 4), [`-${family}`, '-Q', '-t', '15']);
      assert.ok(args.includes(`server ${['ptbtime1.ptb.de', 'nts.netnod.se'][i]} iburst nts maxsamples 3`));
      assert.ok(args.includes('authselectmode require'));
      assert.equal(options.timeout, 17000);
      assert.equal(existsSync(options.cwd), false);
    }
  }
});

test('standalone diagnostic rejects unverified executables before acquisition', {
  skip: process.platform !== 'linux' || process.arch !== 'x64'
}, async t => {
  const dir = mkdtempSync('/tmp/sc10-test-pin-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const binary = `${dir}/chronyd`;
  writeFileSync(binary, Buffer.alloc(306232), { mode: 0o500 });
  symlinkSync(binary, `${dir}/link`);
  t.mock.method(process, 'getuid', () => 1000);
  t.mock.method(process, 'geteuid', () => 1000);
  for (const path of [undefined, 'chronyd', dir, `${dir}/link`, binary])
    await assert.rejects(withPinnedChrony(path, assert.fail), { code: 'NTS_BINARY_PIN' });
  t.mock.method(process, 'geteuid', () => 0);
  await assert.rejects(withPinnedChrony(binary, assert.fail), { code: 'NTS_CONFIGURATION' });
});
