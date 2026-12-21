import assert from 'node:assert/strict';
import test from 'node:test';
import { openSessionClock } from './helpers/sc10-e-clock.mjs';
import { ntsFixture } from './helpers/sc10-nts-fixture.mjs';

function fixture() {
  const raw = ntsFixture(), { start, anchor } = raw;
  const session = { id: 'synthetic-1', claimSha256: 'a'.repeat(64), fromPrefix: 0,
    issuedAt: anchor.wall - 10000, expiresAt: anchor.wall + 470000, uncertaintyMs: 1000 };
  let point = start, acquisitions = 0;
  function at(ms, patch) {
    point = { ...anchor, mono: anchor.mono + ms, boot: anchor.boot + ms, wall: anchor.wall + ms, ...patch };
  }
  const open = (delay = 0) => openSessionClock(session, { sample: () => point,
    acquire() { acquisitions++; at(delay); return raw; } });
  const quote = (clock, index = 0) => clock.quote(session.claimSha256, index);
  const decision = (token, close = session.expiresAt) => ({ quote: token, issuedAt: token.quotedAt, expiresAt: close });
  return { session, raw, at, open, quote, decision, acquisitions: () => acquisitions };
}

test('one independent opening covers multiple rows, not multiple uses of a permit', async () => {
  const f = fixture(), clock = await f.open();
  for (let i = 0; i < 23; i++) {
    const elapsed = i * 18000;
    f.at(elapsed);
    const token = f.quote(clock, i);
    f.at(elapsed + 1000);
    assert.equal(f.quote(clock, i), token);
    const permit = clock.approve(f.decision(token));
    f.at(elapsed + 15000);
    assert.equal(permit.margin(13000), 32000);
    assert.equal(permit.dispatch(), 42000);
    if (i === 22) assert.throws(permit.dispatch, /PERMIT_REPLAY/);
  }
  assert.equal(f.acquisitions(), 1);
});

test('reject absent/insufficient UTC reserve, stale or unauthenticated opening evidence', async () => {
  for (const [reserve, reason] of [[undefined, /SESSION_WINDOW/], [120, /UTC_RESERVE/]]) {
    const f = fixture();
    f.session.uncertaintyMs = reserve;
    await assert.rejects(f.open(), reason);
  }
  await assert.rejects(fixture().open(12300), /NTS_STALE/);
  const f = fixture();
  f.raw.sources[1].log = f.raw.sources[1].log.replace('111 111', '111 011');
  await assert.rejects(f.open(), { code: 'NTS_AUTHENTICATION_FAILED' });
  const expired = fixture();
  expired.session.expiresAt = expired.raw.anchor.wall + 1000;
  await assert.rejects(expired.open(), /SESSION_EXPIRED_OR_FUTURE/);
});

test('absolute opening uses the early UTC endpoint for session and permit', async () => {
  const f = fixture();
  f.session.issuedAt = f.raw.anchor.wall - 999;
  await assert.rejects(f.open(), /SESSION_EXPIRED_OR_FUTURE/);
  const g = fixture(), clock = await g.open(), token = g.quote(clock);
  g.at(999);
  assert.throws(() => clock.approve(g.decision(token)), /PERMIT_EXPIRED_OR_FUTURE/);
  g.at(1000);
  assert.throws(() => clock.approve(g.decision(token)), /REAPPROVAL_REQUIRED/);
});

for (const earliest of ['quote', 'permit', 'session']) test(`strict ${earliest} dispatch floor, no refresh on retry`, async () => {
  const f = fixture(), close = f.raw.anchor.wall + 31000;
  if (earliest === 'session') f.session.expiresAt = close;
  const clock = await f.open(), token = f.quote(clock);
  f.at(1000);
  const permit = clock.approve(f.decision(f.quote(clock), earliest === 'permit' ? close : undefined));
  const edge = earliest === 'quote' ? 57000 : 27000;
  f.at(edge - 1);
  assert.equal(permit.margin(3000), 1);
  f.at(edge);
  assert.throws(permit.dispatch, /DEADLINE/);
  assert.throws(() => f.quote(clock), /REAPPROVAL_REQUIRED/);
  assert.equal(token.deadline - token.q, 60000);
});

test('dispatch fails closed after a signed row loses continuity, even if readings recover', async () => {
  for (const [reason, patch] of [
    [/CLOCK_TELEMETRY/, { synced: false }], [/CLOCK_TELEMETRY/, { captureMs: NaN }],
    [/CLOCK_RESTART/, { pid: 99 }], [/CLOCK_RESTART/, { bootId: 'changed' }],
    [/CLOCK_STEP/, { wall: Date.UTC(2026, 11, 20, 13, 0, 9) }],
    [/CLOCK_SUSPEND/, { boot: 70000 }], [/CLOCK_ROLLBACK/, { mono: 50000 }],
  ]) {
    const f = fixture(), clock = await f.open(), token = f.quote(clock);
    f.at(1000);
    const permit = clock.approve(f.decision(token));
    f.at(2000, patch);
    assert.throws(permit.dispatch, reason);
    f.at(3000);
    assert.throws(permit.dispatch, /REAPPROVAL_REQUIRED/);
  }
});

test('expiry cannot renew a quote or transfer a prior approval to a fresh session', async () => {
  const f = fixture(), clock = await f.open(), token = f.quote(clock);
  f.at(60000);
  assert.throws(() => f.quote(clock), /QUOTE_EXPIRED/);
  assert.throws(() => clock.approve(f.decision(token)), /REAPPROVAL_REQUIRED/);
  const g = fixture();
  g.session.id = 'synthetic-2';
  const next = await g.open();
  g.quote(next);
  g.at(1000);
  assert.throws(() => next.approve(f.decision(token)), /PERMIT_REPLAY/);
});

test('fresh quote requires the same claim and exact next prefix', async () => {
  for (const [claim, prefix] of [['b'.repeat(64), 1], ['a'.repeat(64), 0], ['a'.repeat(64), 2]]) {
    const f = fixture(), clock = await f.open(), token = f.quote(clock);
    f.at(1000);
    clock.approve(f.decision(token)).dispatch();
    assert.throws(() => clock.quote(claim, prefix), /QUOTE_SCOPE/);
  }
});
