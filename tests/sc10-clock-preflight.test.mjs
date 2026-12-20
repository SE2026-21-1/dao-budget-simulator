import assert from 'node:assert/strict';
import test from 'node:test';
import { clockObservation } from '../scripts/sc10_clock_preflight.mjs';

const now = 1_800_000_000_000;
const t1 = now * 1000 - 1_200_000;
const sync = [{ type: 'b', data: true }, { type: 'b', data: true }];
const packet = [0, 4, 4, 2, -24, 10001, 500, [1, 2, 3, 4], t1, t1 + 30000, t1 + 35000,
  t1 + 105000, false, 5, 120000];
const source = [{ type: '(uuuuittayttttbtt)', data: packet }, { type: 's', data: 'time.example' },
  { type: 't', data: 2_000_000 }, { type: 't', data: 5_000_000 }];

test('remote minus local includes both legs; sample uncertainty is not a current clock bound', () => {
  const result = clockObservation(sync, source, now);
  assert.equal(result.status, 'MEASURED_NOT_AUTHORIZED');
  assert.equal(result.offsetUs, -20000);
  assert.equal(result.delayUs, 100000);
  assert.equal(result.sampleUncertaintyUs, 55500.5);
  assert.equal(result.jitterUs, 120000);
  assert.equal(result.ageUs, 1095000);
  assert.equal(result.currentErrorBoundUs, null);
  assert.equal(result.admission, 'HOLD');
});

test('sync flag alone, malformed or ignored samples and impossible time order never qualify', () => {
  assert.equal(clockObservation(sync, [], now).reason, 'TELEMETRY_UNAVAILABLE');
  assert.equal(clockObservation([sync[0], { type: 'b', data: false }], source, now).reason, 'NOT_SYNCHRONIZED');
  for (const [index, value] of [[0, 3], [3, 16], [5, -1], [6, null], [10, t1 + 20000],
    [10, t1 + 150000], [11, now * 1000 + 1], [12, true], [13, 0]]) {
    const changed = source.with(0, { ...source[0], data: packet.with(index, value) });
    assert.equal(clockObservation(sync, changed, now).status, 'HOLD');
  }
});

test('missed poll or daemon root distance violation retains diagnostics but holds', () => {
  const stale = clockObservation(sync, source, now + 1000);
  assert.equal(stale.status, 'HOLD');
  assert.equal(stale.reason, 'PAST_POLL_INTERVAL');
  assert.equal(stale.offsetUs, -20000);
  const distant = clockObservation(sync, source.with(3, { type: 't', data: 5500 }), now);
  assert.equal(distant.status, 'HOLD');
  assert.equal(distant.reason, 'ROOT_DISTANCE_EXCEEDED');
});
