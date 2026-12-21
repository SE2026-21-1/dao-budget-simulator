// Protocol model only. Inputs represent independently reviewed evidence; this
// does not verify signatures, authorize an action, or persist recovery state.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { campaignProjection } from './helpers/sc10-e-timing.mjs';

const ends = [6, 11, 16, 17, 18, 22, 23];
function model(identity, initialSeal) {
  let prefix = 0, seal = initialSeal, session, tail, audited = false;
  const used = new Set();
  function check(point) {
    assert.deepEqual(point, { identity, prefix, seal }, 'CONTINUITY');
  }
  return {
    audit(point) {
      assert.ok(!session && !tail, 'OPEN_OR_UNRESOLVED');
      check(point);
      audited = true;
    },
    open({ point, claim, end, start, expires }, now) {
      assert.ok(!session && !tail && audited, 'NOT_READY');
      check(point);
      assert.ok(claim && !used.has(claim) && end > prefix && end === ends.find(n => n > prefix), 'SCOPE');
      assert.ok(start <= now && now < expires && expires - start <= 480000, 'WINDOW');
      used.add(claim);
      session = { end, expires, start };
      audited = false;
    },
    signed(index, hash, q, now) {
      assert.ok(session && !tail && index === prefix && index < session.end && hash, 'SCOPE');
      assert.ok(session.start <= q && q <= now && now < Math.min(session.expires, q + 60000), 'WINDOW');
      tail = { hash, q, now };
    },
    dispatch(hash, now) {
      assert.ok(session && tail && hash === tail.hash && !tail.sent, 'SCOPE');
      assert.ok(now >= tail.now && now < Math.min(tail.now + 10000, tail.q + 57000, session.expires - 3000), 'WINDOW');
      tail.sent = true;
    },
    close() { session = undefined; },
    confirm(point, hash, status, nextSeal) {
      check(point);
      assert.ok(tail?.sent && hash === tail.hash && status === 'COMPLETE_K2_EFFECTS' && nextSeal && seal !== nextSeal, 'TAIL');
      prefix++;
      seal = nextSeal;
      tail = undefined;
    }
  };
}

const point = prefix => ({ identity: 'case/profile/plan/manifest/ledger', prefix, seal: `seal-${prefix}` });
const grant = (i, start) => ({ point: point(i), claim: `claim-${i}`, start, expires: start + 480000, end: ends.find(n => n > i) });

test('seven explicit windows, no signer during long audit, no implicit rollover', () => {
  const m = model(point(0).identity, point(0).seal);
  let t = 0, start = 0;
  for (const end of ends) {
    assert.throws(() => m.open(grant(start, t), t), /NOT_READY/);
    m.audit(point(start));
    assert.throws(() => m.open({ ...grant(start, t), point: { ...point(start), seal: 'stale' } }, t), /CONTINUITY/);
    m.open(grant(start, t), t);
    assert.throws(() => m.audit(point(start)), /OPEN_OR_UNRESOLVED/);
    for (let i = start; i < end; i++) {
      const hash = `tx-${i}`;
      m.signed(i, hash, t, t + 20000);
      m.dispatch(hash, t + 21000);
      assert.throws(() => m.dispatch(hash, t + 22000), /SCOPE/);
      t += 60000;
      m.confirm(point(i), hash, 'COMPLETE_K2_EFFECTS', point(i + 1).seal);
    }
    assert.throws(() => m.signed(end, 'extra', t, t), /SCOPE/);
    m.close();
    t += 600000;
    start = end;
  }
  m.audit(point(23));
  assert.throws(() => m.open(grant(23, t), t), /SCOPE/);
});

test('expiry, stale seal, signed and ambiguous tails cannot mint another session', () => {
  const m = model(point(0).identity, point(0).seal);
  m.audit(point(0));
  assert.throws(() => m.open(grant(0, 0), 480000), /WINDOW/);
  m.open(grant(0, 0), 0);
  m.close();
  m.audit(point(0));
  assert.throws(() => m.open(grant(0, 0), 1), /SCOPE/);
  m.open({ ...grant(0, 0), claim: 'distinct' }, 1);
  assert.throws(() => m.signed(0, 'h', 1, 60001), /WINDOW/);
  m.signed(0, 'h', 450000, 476000);
  assert.throws(() => m.dispatch('h', 477000), /WINDOW/);
  assert.throws(() => m.audit(point(0)), /OPEN_OR_UNRESOLVED/);
  m.close();
  assert.throws(() => m.audit(point(0)), /OPEN_OR_UNRESOLVED/);
});

test('unknown after dispatch blocks the next grant even after expiry', () => {
  const m = model(point(0).identity, point(0).seal);
  m.audit(point(0));
  m.open(grant(0, 0), 0);
  m.signed(0, 'h', 450000, 476000);
  m.dispatch('h', 476999);
  m.close();
  for (const status of ['UNKNOWN', 'REVERT', 'RECEIPT_OBSERVED', 'REORG'])
    assert.throws(() => m.confirm(point(0), 'h', status, 'next'), /TAIL/);
  assert.throws(() => m.confirm(point(0), 'other', 'COMPLETE_K2_EFFECTS', 'next'), /TAIL/);
  assert.throws(() => m.audit(point(0)), /OPEN_OR_UNRESOLVED/);
  assert.throws(() => m.open(grant(1, 500000), 500000), /NOT_READY/);
});

test('projection stops on first expired opportunity rather than picking another phase', () => {
  const rows = JSON.parse(readFileSync(new URL('../fixtures/sc10-e-67f7651-waves.json', import.meta.url)));
  assert.throws(() => campaignProjection(rows, 80, 40000, 0), /measured/);
  const held = campaignProjection(rows.map(r => ({ ...r, prime: { local: 1 } })), 80, 40000, 0);
  assert.equal(held.completed, 0);
  assert.equal(held.result.stop, 'approval_floor');
  assert.equal(held.result.signed, false);
});
