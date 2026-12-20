import assert from 'node:assert/strict';
import test from 'node:test';
import { validateNts } from '../scripts/sc10_nts.mjs';
import { ntsFixture } from './helpers/sc10-nts-fixture.mjs';

const validate = ({ start, sources, anchor }) => validateNts(start, sources, anchor);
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

test('15 seconds is inclusive for each final sample and cannot be reset by taking a new anchor', () => {
  function aged(extra) {
    const f = ntsFixture();
    f.anchor.captureMs = 0.123;
    for (const s of f.sources) {
      s.capture.captureMs = 0.123;
      s.logWallMs = s.capture.wall - 0.75;
    }
    advance(f.anchor, 12299 + extra);
    return validate(f);
  }
  const report = aged(0);
  assert.equal(report.anchor.mono - report.oldestMs, 15000);
  assert.throws(() => aged(1), { code: 'NTS_STALE' });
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
