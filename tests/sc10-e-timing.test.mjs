import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { admissionWindow, accountPacer } from './helpers/sc10-e-admission.mjs';
import { lifetime, matrix } from './helpers/sc10-e-timing.mjs';

const rows = JSON.parse(readFileSync(new URL('../fixtures/sc10-e-67f7651-waves.json', import.meta.url)));

test('burst debt survives stages and blocks signing before the tail would need quota', async () => {
  let now = 0;
  const gate = admissionWindow({ now: () => now, sleep: async ms => { now += ms; }, ageOf: tip => tip.age });
  const fresh = { age: 0 };
  for (let i = 0; i < 5; i++) await gate.wave(500);
  assert.throws(() => gate.beforeSign(fresh, true), /UNSIGNED_QUOTA/);
  gate.beforeSign(fresh, false);
  await gate.wave(500);
  await gate.wave(500);
  assert.equal(now, 10000);
  assert.throws(() => gate.beforeSign({ age: 7000 }, false), /UNSIGNED_RUNWAY/);
  assert.throws(() => gate.beforeSend({ age: 12000 }), /SIGNED_RUNWAY/);
  const old = { age: 10500, hash: 'a', number: '0xa' };
  await gate.align(old, async () => now < 12500 ? old : { number: '0xb', hash: 'b' });
  assert.equal(now, 12500);
  await assert.rejects(gate.align(old, async () => old), /UNSIGNED_HEAD_WAIT/);
  await assert.rejects(gate.align(old, async () => ({ ...old, hash: 'fork' })), /PRIME_REORG/);
  let calls = 0;
  await assert.rejects(gate.align(old, async () => { calls++; throw new Error('HTTP_429'); }), /429/);
  assert.equal(calls, 1);
});

test('independent rolling observer sees no shared-account overrun across dense replay', () => {
  const pace = accountPacer(), history = [];
  let now = 0;
  for (let i = 0; i < 300; i++) {
    const cu = [500, 80, 60, 500, 26][i % 5];
    now = pace(now + 53, cu);
    history.push({ now, cu });
    const recent = history.filter(h => h.now + 10000 > now);
    assert.ok(recent.reduce((n, h) => n + h.cu, 0) <= 3000);
  }
  assert.ok(history.reduce((n, h) => n + h.cu, 0) <= 3000 + 0.24 * now + 1e-6);
});

test('signed fsync is charged to guard, and an unseen head transition is not a pass', () => {
  const f6 = rows[5];
  const stalled = { ...f6, persistence: { ms: 10000 } };
  const slow = matrix([stalled], true, true).summary;
  assert.ok(slow.signed > 0);
  assert.equal(slow.counts.signed_timeout, slow.signed);
  const late = matrix([{ ...f6, guard: { ...f6.guard, local: 3000 } }], true).summary;
  assert.ok(late.counts.dispatch_race > 0);
  assert.ok(late.counts.signed_head > 0);
  assert.ok(lifetime(rows, 15000).auditOnlyMinimumMs > 480000);
});
