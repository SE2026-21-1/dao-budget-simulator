import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeSnapshot, operatorClock } from './helpers/sc10-operator-clock.mjs';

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

const active = 'NTP=yes\nNTPSynchronized=yes';
const native = (ms, discipline = '0 1 4500 200', bootMs = ms) =>
  `${discipline} ${start.bootId} ${(start.mono + ms) * 1000 - 4} ${(start.boot + bootMs) * 1000} ` +
  `${(start.wall + ms) * 1000} ${(start.mono + ms) * 1000 + 4} 1`;

test('native Linux requires an active provider and usable kernel discipline, never WSL flags', () => {
  const open = (kernel, flags, output) => operatorClock(() => nativeSnapshot(kernel, flags, output));
  for (const kernel of ['5.10.16.3-microsoft-standard-WSL2', '4.4.0-Microsoft', '6.6-WSL']) {
    for (const evidence of [native(0), native(0, '0 0 0 0')])
      assert.throws(() => open(kernel, active, evidence), /CLOCK_TELEMETRY_UNAVAILABLE/);
  }
  for (const flags of ['', 'NTP=yes', 'NTP=no\nNTPSynchronized=yes', 'NTP=yes\nNTPSynchronized=no'])
    assert.throws(() => open('linux', flags, native(0)), /CLOCK_NOT_SYNCHRONIZED/);
  assert.equal(open('linux', active, native(0, '0 8193 4500 200')).check(), start.wall);
  for (const fields of ['0 0 0 0', '5 1 4500 200', '1 1 4500 200', '0 65 4500 200', '0 4097 4500 200',
    '0 17 4500 200', '0 33 4500 200', '0 2049 4500 200',
    '0 1 16000000 200', '0 1 4500 16000000', '0 1 0 200', '0 1 4500 0'])
    assert.throws(() => open('linux', active, native(0, fields)), /CLOCK_NOT_SYNCHRONIZED/);
  for (const output of ['', native(0, '0 1 NaN 200'), native(0, '0 1  200'), `${native(0)} 0`])
    assert.throws(() => open('linux', active, output), /CLOCK_TELEMETRY_UNAVAILABLE/);
});

test('native bracket preserves expiry, suspend detection and terminal loss of either sync signal', () => {
  for (const [flags, output, reason] of [
    [active, native(20), /CLOCK_EXPIRED/],
    [active, native(20, undefined, 21), /CLOCK_SUSPEND/],
    [active, native(9), /CLOCK_ROLLBACK/],
    [active, native(20, '5 64 16000000 16000000'), /CLOCK_NOT_SYNCHRONIZED/],
    ['NTP=no\nNTPSynchronized=yes', native(20), /CLOCK_NOT_SYNCHRONIZED/],
  ]) {
    let point = native(0), provider = active;
    const clock = operatorClock(() => nativeSnapshot('linux', provider, point));
    point = native(10);
    assert.equal(clock.check(), start.wall + 10);
    provider = flags;
    point = output;
    assert.throws(() => clock.check(start.wall + 20), reason);
    point = native(30);
    provider = active;
    assert.throws(clock.now, /CLOCK_REVALIDATION_REQUIRED/);
  }
});

const wake = { _BOOT_ID: start.bootId.replaceAll('-', ''),
  __REALTIME_TIMESTAMP: String((start.wall - 5000) * 1000),
  __MONOTONIC_TIMESTAMP: String((start.mono - 5000) * 1000) };
const packet = { status: 'MEASURED_NOT_AUTHORIZED', sampleUnixUs: (start.wall - 1000) * 1000,
  pollIntervalUs: 64000000 };

const history = (entry = wake, count = 1) => ({ count, journal: JSON.stringify(entry) });

function synchronizedClock(read, sleeps = history(), sample = () => nativeSnapshot('linux', active, native(0))) {
  return operatorClock(sample, { read, history: () => sleeps });
}

test('positive flags and kernel discipline cannot substitute for a fresh post-resume packet', () => {
  const open = patch => synchronizedClock(() => ({ ...packet, ...patch }));
  assert.equal(open({}).check(), start.wall);
  for (const reason of ['TELEMETRY_UNAVAILABLE', 'NOT_SYNCHRONIZED', 'PAST_POLL_INTERVAL', 'UNUSABLE_PACKET'])
    assert.throws(() => open({ status: 'HOLD', reason }), new RegExp(`CLOCK_${reason}`));
  assert.throws(() => open({ sampleUnixUs: start.wall * 1000 + 1 }), /CLOCK_INCONSISTENT_TIMESTAMPS/);
  assert.throws(() => open({ pollIntervalUs: 1000000 }), /CLOCK_PAST_POLL_INTERVAL/);
  assert.equal(open({ pollIntervalUs: 1000001 }).check(), start.wall);
  for (const age of [5000, 6000])
    assert.throws(() => open({ sampleUnixUs: (start.wall - age) * 1000 }), /CLOCK_PRE_RESUME_SAMPLE/);
});

test('prior suspend requires same-boot wake evidence on both clock timelines', () => {
  const open = entry => synchronizedClock(() => packet, history(entry));
  for (const sleeps of [history(wake, 0), history(wake, 2), { count: 1, journal: '' }])
    assert.throws(() => synchronizedClock(() => packet, sleeps), /CLOCK_TELEMETRY/);
  const earlier = { ...wake, __REALTIME_TIMESTAMP: '1', __MONOTONIC_TIMESTAMP: '1' };
  const two = { count: 2, journal: `${JSON.stringify(earlier)}\n${JSON.stringify(wake)}` };
  assert.throws(() => synchronizedClock(() => ({ ...packet, sampleUnixUs: (start.wall - 6000) * 1000 }), two),
    /CLOCK_PRE_RESUME/);
  for (const entry of [null, { ...wake, _BOOT_ID: '0'.repeat(32) }, { ...wake, __REALTIME_TIMESTAMP: '' },
    { ...wake, __MONOTONIC_TIMESTAMP: String((start.mono + 1) * 1000) }])
    assert.throws(() => open(entry), /CLOCK_TELEMETRY/);
  assert.throws(() => open({ ...wake, __REALTIME_TIMESTAMP: String(packet.sampleUnixUs) }), /CLOCK_PRE_RESUME/);
  assert.throws(() => open({ ...wake, __MONOTONIC_TIMESTAMP: String((start.mono - 500) * 1000) }), /CLOCK_PRE_RESUME/);
  const uninterrupted = () => ({ ...start, boot: start.mono });
  assert.equal(synchronizedClock(() => packet, undefined, uninterrupted).check(), start.wall);
  assert.throws(() => synchronizedClock(() => ({ ...packet, sampleUnixUs: (start.wall - 51000) * 1000 }),
    undefined, uninterrupted), /CLOCK_PRE_RESUME/);
});

test('re-age at the gate, and never revive a clock after stale evidence or a suspend during preflight', () => {
  let ms = 0;
  const clock = synchronizedClock(() => ({ ...packet, pollIntervalUs: 1001000 }), undefined,
    () => nativeSnapshot('linux', active, native(ms)));
  ms = 1;
  assert.throws(clock.check, /CLOCK_PAST_POLL_INTERVAL/);
  assert.throws(clock.now, /CLOCK_REVALIDATION_REQUIRED/);
  let resumed = false;
  assert.throws(() => synchronizedClock(() => { resumed = true; return packet; }, undefined,
    () => nativeSnapshot('linux', active, native(0, undefined, resumed ? 1 : 0))), /CLOCK_SUSPEND/);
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
