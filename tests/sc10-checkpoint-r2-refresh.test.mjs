import test from 'node:test';
import assert from 'node:assert/strict';
import { observationGate } from '../scripts/sc10_observation.mjs';
import { CaseError } from '../scripts/sc10_case_profile.mjs';

test('unresponsive observation cannot outlive the quote budget or re-enter the worker', async () => {
  const order = { expiresAt: new Date(1000).toISOString(), review: { quoteMs: 50, signMs: 5 } };
  let calls = 0;
  const gate = observationGate(() => { calls++; return new Promise(() => {}); }, () => 100,
    order, { permits: [{ expiresAt: 120 }] }, () => assert.fail('private observation ran'));
  await assert.rejects(gate('sign'), { code: 'OBSERVATION_BUDGET_EXHAUSTED' });
  assert.equal(calls, 1);
});

function fixture(action) {
  const hash = n => '0x' + String(n).padStart(64, '0');
  const state = { height: 1, now: 10, calls: 0 };
  const rpc = async (method, [tag]) => {
    assert.equal(method, 'eth_getBlockByNumber');
    const n = tag === 'latest' ? state.height : Number(tag);
    return { number: '0x' + n.toString(16), hash: hash(n), parentHash: hash(state.orphan ? 99 : n - 1) };
  };
  const order = { expiresAt: new Date(1000).toISOString(), review: { quoteMs: 500, loadMs: 50, signMs: 20, dispatchMs: 5 } };
  const gate = observationGate(rpc, () => state.now, order, { permits: [{ expiresAt: 500 }] }, async () => {
    const observed = state.height;
    action(state, ++state.calls);
    return observed;
  });
  return { gate, state };
}
for (const n of [1, 3]) test(`refresh discards stale data on +${n} canonical extension`, async () => {
  const { gate, state } = fixture((s, i) => { if (i < 3) s.height += n; });
  assert.equal(await gate('load'), 1 + 2 * n);
  assert.equal(state.calls, 3);
});
for (const failure of [{ code: 'ETIMEDOUT' }, { status: 429 }]) test(`transient read ${JSON.stringify(failure)}`, async () => {
  const { gate, state } = fixture((s, i) => { if (i === 1) throw failure; });
  assert.equal(await gate('dispatch'), 1);
  assert.equal(state.calls, 2);
});
for (const [code, action, attempts] of [
  ['OBSERVATION_BUDGET_EXHAUSTED', () => { throw { status: 429 }; }, 3],
  ['OBSERVATION_BUDGET_EXHAUSTED', s => s.height++, 3],
  ['PERMIT_EXPIRED_OR_FUTURE', s => { s.height++; s.now = 500; }, 1],
  ['PERMIT_EXPIRED_OR_FUTURE', s => { s.now = 1001; throw { code: 'ETIMEDOUT' }; }, 1],
  ['INSUFFICIENT_OPERATOR_MARGIN', s => { s.height++; s.now = 451; }, 1],
  ['OBSERVATION_REORG', s => { s.height++; s.orphan = true; }, 1],
  ['OBSERVATION_INCONSISTENT', () => { throw new CaseError('CHECKPOINT_HEAD_CHANGED'); }, 1],
  ['ACTOR_NONCE_DRIFT', s => { s.height++; throw new CaseError('ACTOR_NONCE_DRIFT'); }, 1],
]) test(`observation HOLD: ${code} after ${attempts}`, async () => {
  const { gate, state } = fixture(action);
  await assert.rejects(gate('load'), { code });
  assert.equal(state.calls, attempts);
});
