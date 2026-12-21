// Inactive E experiment. The caller owns signature/intent verification, durable
// claim, ABORT history and K2. A clock token is never authority to sign or send.
import assert from 'node:assert/strict';
import { TARGET_AUTHORITY_TTL_SECONDS } from '../../scripts/sc10_authority_policy.mjs';
import { validateNts } from '../../scripts/sc10_nts.mjs';

function continuous(a, b) {
  assert.ok(a.bootId === b.bootId && a.pid === b.pid, 'CLOCK_RESTART');
  const elapsed = b.mono - a.mono;
  assert.ok(elapsed >= 0 && b.wall >= a.wall && b.boot >= a.boot, 'CLOCK_ROLLBACK');
  // Only tolerate uncertainty of the clock reads, not an assumed drift rate.
  const noise = a.captureMs + b.captureMs + 2 * (a.resolutionMs + b.resolutionMs);
  assert.ok(Math.abs(b.boot - a.boot - elapsed) <= noise, 'CLOCK_SUSPEND');
  assert.ok(Math.abs(b.wall - a.wall - elapsed) <= noise, 'CLOCK_STEP');
}

function observe(sample) {
  const t = { ...sample() };
  assert.ok(t.synced === true && [t.mono, t.boot, t.wall, t.resolutionMs].every(n => Number.isFinite(n) && n > 0) &&
    Number.isFinite(t.captureMs) && t.captureMs >= 0 && t.captureMs + t.resolutionMs <= 1, 'CLOCK_TELEMETRY');
  return t;
}

// Synthetic, pre-verified session; UTC fields are epoch milliseconds. The
// explicit reserve is a policy assumption, NOT proof of continuous accuracy.
export async function openSessionClock({ id, claimSha256, fromPrefix, issuedAt, expiresAt, uncertaintyMs },
  { sample, acquire }) {
  assert.ok(typeof id === 'string' && id.length && /^[a-f0-9]{64}$/.test(claimSha256) &&
    Number.isSafeInteger(fromPrefix) && fromPrefix >= 0, 'SESSION_BINDING');
  assert.ok([issuedAt, expiresAt, uncertaintyMs].every(Number.isSafeInteger) && uncertaintyMs > 0 &&
    issuedAt < expiresAt && expiresAt - issuedAt <= TARGET_AUTHORITY_TTL_SECONDS * 1000, 'SESSION_WINDOW');
  const before = observe(sample);
  const { start, sources, anchor } = await acquire();
  // Recheck raw two-operator evidence once, not an asserted success flag or
  // a cached report. The existing 500 ms sanity filter applies at opening only.
  const evidence = validateNts(start, sources, anchor);
  continuous(before, start);
  const observedMs = Math.ceil(Math.max(...evidence.intervals.flatMap(i => [-i.lowMs, i.highMs])));
  assert.ok(uncertaintyMs >= observedMs, 'UTC_RESERVE');

  let last = anchor, prefix = fromPrefix, current, approved = false, live = true;
  let earliest = anchor.wall, latest = anchor.wall;
  function gate(check) {
    assert.ok(live, 'REAPPROVAL_REQUIRED');
    live = false; // A failed read, expired window or rejected decision is terminal.
    const t = observe(sample);
    continuous(last, t);
    continuous(anchor, t);
    last = t;
    // Keep the most restrictive UTC projections; slewing cannot buy time.
    const elapsed = t.mono - anchor.mono;
    earliest = Math.min(earliest, t.wall - elapsed);
    latest = Math.max(latest, t.wall - elapsed);
    const early = Math.floor(earliest + elapsed) - uncertaintyMs;
    const late = Math.ceil(latest + elapsed) + uncertaintyMs;
    assert.ok(early >= issuedAt && late < expiresAt, 'SESSION_EXPIRED_OR_FUTURE');
    const result = check(t.mono, early, late);
    live = true;
    return result;
  }
  gate(now => assert.ok(now - evidence.oldestMs <= 15000, 'NTS_STALE'));

  // Call before the first fee RPC. Read retries cannot move q. Advance only
  // after the executor has independently reconciled the preceding row to K2.
  function quote(claim, index) {
    return gate(now => {
      assert.ok(claim === claimSha256 && index === prefix && !approved, 'QUOTE_SCOPE');
      current ??= Object.freeze({ id, claimSha256, prefix, q: now, deadline: now + 60000,
        quotedAt: Math.floor(anchor.wall + (now - anchor.mono)) });
      assert.ok(now < current.deadline, 'QUOTE_EXPIRED');
      return current;
    });
  }

  function approve({ quote: token, issuedAt: open, expiresAt: close }) {
    function margin(now, early, late, floorMs) {
      assert.ok(current && current === token, 'PERMIT_REPLAY');
      assert.ok(early >= open && late < close, 'PERMIT_EXPIRED_OR_FUTURE');
      const remaining = Math.min(current.deadline - now, expiresAt - late, close - late);
      assert.ok(Number.isFinite(floorMs) && floorMs >= 0 && remaining > floorMs, 'DEADLINE');
      return remaining - floorMs;
    }
    gate((now, early, late) => {
      assert.ok(!approved && current && current === token, 'PERMIT_REPLAY');
      assert.ok(Number.isSafeInteger(open) && Number.isSafeInteger(close) &&
        open >= current.quotedAt && open < close && close <= expiresAt, 'PERMIT_WINDOW');
      margin(now, early, late, 20000);
      approved = true;
    });
    return Object.freeze({
      margin: floorMs => gate((now, early, late) => margin(now, early, late, floorMs)),
      dispatch: () => gate((now, early, late) => {
        const slack = margin(now, early, late, 3000);
        current = undefined;
        approved = false;
        prefix++;
        return slack;
      })
    });
  }
  return Object.freeze({ quote, approve, evidence, observedMs });
}
