import assert from 'node:assert/strict';
import test from 'node:test';
import { waitForSlot } from '../scripts/sc10_m1_provider_probe.mjs';

const genesisMs = 1655733600_000, slotMs = 12000, missedEvery = 64;

test('M1 waits only until the first Sepolia slot + 2.5 s at or after launch', () => {
  // Leave 500 ms beyond the nominal 2 s publication scenario, still allowing
  // 9.5 s before the next slot. Neither publication nor clock accuracy is assured.
  const start = genesisMs + 10_000_000 * slotMs;
  for (let phase = 0; phase < slotMs; phase++) {
    const delay = waitForSlot(start + phase);
    assert.ok(Number.isInteger(delay) && delay >= 0 && delay < slotMs);
    assert.equal((phase + delay) % slotMs, 2500);
  }
});

// Same seeded jitter, provider arrival proxy and missed-slot cadence as
// helpers/sc10-b-stress.mjs. A missed slot does not advance the visible head.
function randomStream() {
  let sample = 0;
  return () => (sample = (sample * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function head(at, publicationMs, variation) {
  const slot = Math.floor(at / slotMs);
  const lag = Math.max(0, publicationMs + variation[slot]);
  const visible = at % slotMs < lag ? slot - 1 : slot;
  return visible - Math.floor(visible / missedEvery);
}

test('M1 alignment cannot rule out a late publication; missed slots alone are not drift', () => {
  const start = missedEvery * slotMs, variation = new Int16Array(missedEvery + 2);
  assert.equal(head(start - 1, 0, variation), head(start, 0, variation));
  const next = start + slotMs;
  variation[missedEvery + 1] = 1000; // 3 s publication, outside the nominal sweep
  const launch = next + waitForSlot(genesisMs + next);
  assert.notEqual(head(launch + 200, 2000, variation), head(launch + 1000, 2000, variation));
});

test('M1 offline sensitivity: visible head crossing between latest reads 03 and 17', t => {
  const random = randomStream();
  // One launch per millisecond of phase, in successive slots. Allow space for
  // the initial slot, rollover while waiting and a run spanning a boundary.
  const variation = Int16Array.from({ length: slotMs + 4 }, () => Math.round(1000 * random() - 500));
  t.diagnostic('Model only: 12000 paired launches/RTT; crossing % unscheduled -> scheduled by publication 0/1/2 s (±500 ms, floor 0)');
  for (const rtt of [53, 80, 113, 162, 211, 300, 500]) {
    const draw = randomStream(), baseline = [0, 0, 0], scheduled = [0, 0, 0];
    for (let phase = 0; phase < slotMs; phase++) {
      const start = (phase + 1) * slotMs + phase;
      const delay = waitForSlot(genesisMs + start);
      // 0–50 ms scheduling slip, two RTTs for cold TCP/TLS then connection
      // reuse, ±25% per POST and 5 ms between calls for local work.
      let now = start + Math.round(50 * draw()) + 2 * rtt, opening, closing;
      for (let step = 1; step <= 17; step++) {
        const ms = Math.round(rtt * (0.75 + 0.5 * draw()));
        if (step === 3 || step === 17) {
          const arrival = now + Math.round(ms * (0.25 + 0.5 * draw()));
          if (step === 3) opening = arrival;
          else closing = arrival;
        }
        now += ms + 5;
      }
      for (let seconds = 0; seconds <= 2; seconds++) {
        const lag = seconds * 1000;
        if (head(opening, lag, variation) !== head(closing, lag, variation)) baseline[seconds]++;
        if (head(opening + delay, lag, variation) !== head(closing + delay, lag, variation)) scheduled[seconds]++;
      }
    }
    const percent = count => (100 * count / slotMs).toFixed(2);
    t.diagnostic(`${rtt} ms: ${baseline.map(percent).join('/')} -> ${scheduled.map(percent).join('/')}`);
    // Uniform starts expose roughly 14 serial intervals per produced slot.
    // Alignment should reduce that risk, not relax the stable-head decision.
    const expected = 14 * (rtt + 5) / slotMs * (1 - 1 / missedEvery);
    for (let i = 0; i < baseline.length; i++) {
      assert.ok(Math.abs(baseline[i] / slotMs - expected) < 0.02);
      assert.ok(scheduled[i] < baseline[i]);
    }
  }
});
