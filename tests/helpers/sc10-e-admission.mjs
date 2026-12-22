// Offline only. One queue for the entire account. The model assumes no other
// clients and that the first window is idle. Never infer time from block height.
import assert from 'node:assert/strict';

export const slotMs = 12000;

// Average 240 tCU/s, at most 3000 in a rolling ten seconds. Credit can accrue
// during review, never across a new account, restart or independent worker.
export function accountPacer(limit = 3000, windowMs = 10000) {
  assert.ok(Number.isSafeInteger(windowMs) && windowMs >= 10000);
  assert.ok(Number.isInteger(limit) && limit >= 500 && limit <= 3000);
  return bucket([], 0, 0, limit, limit, windowMs);
}

function bucket(recent, used, last, credit, limit, windowMs) {
  let peak = used;
  function schedule(now, cost) {
    assert.ok(Number.isFinite(now) && now >= last && Number.isInteger(cost) && cost > 0 && cost <= 500);
    let at = Math.max(now, last + (cost - credit) / 0.24);
    while (recent.length && (used + cost > limit || recent[0].at + windowMs <= at)) {
      const old = recent.shift();
      at = Math.max(at, old.at + windowMs);
      used -= old.cost;
    }
    credit = Math.min(limit, credit + (at - last) * 0.24) - cost;
    last = at;
    recent.push({ at, cost });
    used += cost;
    peak = Math.max(peak, used);
    return at;
  }
  schedule.fork = () => bucket(recent.slice(), used, last, credit, limit, windowMs);
  schedule.peak = () => peak;
  // Reserve nothing until the actual requests. With one exclusive dispatcher,
  // a positive result means the entire guard + send can start without queuing.
  schedule.available = now => {
    assert.ok(Number.isFinite(now) && now >= last);
    let rolling = used;
    for (const item of recent) {
      if (item.at + windowMs > now) break;
      rolling -= item.cost;
    }
    return Math.min(limit - rolling, credit + (now - last) * 0.24);
  };
  schedule.earliest = (now, cost) => {
    assert.ok(now >= last && Number.isInteger(cost) && cost > 0 && cost <= 500);
    let rolling = used, at = Math.max(now, last + (cost - credit) / 0.24);
    for (const item of recent) {
      if (rolling + cost <= limit) break;
      at = Math.max(at, item.at + windowMs);
      rolling -= item.cost;
    }
    return at;
  };
  return schedule;
}

// Only an unsigned scheduling hint, never a replacement for canonical close.
// If the predicted slot cannot cover signing + durable admission, stop before
// creating a signed tail. A missed slot or early reorg still trips the guard.
export function runway(ageMs, requiredMs) {
  assert.ok(Number.isFinite(ageMs) && ageMs >= 0 && Number.isFinite(requiredMs) && requiredMs > 0);
  return ageMs + requiredMs < slotMs;
}

// Inject only time and sleep, never an endpoint, wallet or signing permission.
// Slot budgets are scenario parameters, not certified latency bounds.
export function admissionWindow({ now, sleep, ageOf }) {
  const pace = accountPacer();
  let locked = false;
  return {
    async beforePreflight(forecast) {
      assert.ok(!locked, 'ACTIVE_QUOTE');
      const wait = forecast(pace.fork(), now(), false);
      assert.ok(Number.isFinite(wait) && wait >= 0 && wait <= 2 * slotMs, 'PREQUOTE_CAPACITY');
      if (wait) await sleep(wait);
    },
    openQuote(forecast) {
      assert.ok(!locked && forecast(pace.fork(), now(), true) === 0, 'PREQUOTE_CAPACITY');
      locked = true;
    },
    async wave(cost) {
      const at = pace.earliest(now(), cost);
      if (locked) assert.ok(at <= now(), 'FRESH_QUOTA');
      while (now() < at) await sleep(Math.ceil(at - now()));
      const started = now();
      assert.equal(pace(started, cost), started);
    },
    async align(tip, latest) {
      const age = ageOf(tip);
      if (runway(age, 9000)) return;
      if (age < slotMs) await sleep(slotMs - age);
      // A timestamp is not delivery. Only successful, unchanged reads may
      // continue waiting. No RPC retry on failure and no deadline reset.
      for (let i = 0; i < 4; i++) {
        const next = await latest();
        if (BigInt(next.number) > BigInt(tip.number)) return;
        assert.equal(next.hash, tip.hash, 'PRIME_REORG');
        if (i < 3) await sleep(1000);
      }
      assert.fail('UNSIGNED_HEAD_WAIT');
    },
    beforeSign(tip, funding) {
      assert.ok(runway(ageOf(tip), 5000), 'UNSIGNED_RUNWAY');
      // Measured #140 guard costs plus one eth_sendRawTransaction (50).
      assert.ok(pace.available(now()) >= (funding ? 490 : 370) + 50, 'UNSIGNED_QUOTA');
    },
    beforeSend(tip) {
      assert.ok(runway(ageOf(tip), 1), 'SIGNED_RUNWAY');
      const started = now();
      assert.equal(pace(started, 50), started, 'SIGNED_QUOTA');
      locked = false;
    }
  };
}
