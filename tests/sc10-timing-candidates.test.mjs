import test from 'node:test';
import assert from 'node:assert/strict';
import { traceFundingPrefix, compareTiming } from '../scripts/sc10_timing_candidates.mjs';
import { selectedFundingBudget, requiredFundingRemaining } from '../scripts/sc10_funding_budget.mjs';

for (let prefix = 0; prefix < 6; prefix++) {
  test(`prefix ${prefix}: independent checkpoint trace preserves original boundary and all capability reserves`, async () => {
    const trace = await traceFundingPrefix(prefix);
    assert.equal(trace.toPrefix, Math.floor(prefix / 2) * 2 + 2);
    const signs = trace.events.filter(event => event.phase === 'sign');
    const sends = trace.events.filter(event => event.phase === 'dispatch');
    assert.equal(signs.length, prefix % 2 ? 1 : 2);
    assert.equal(sends.length, signs.length);
    assert.equal(signs[0].durableCalls, 8);
    assert.equal(sends[0].interRowWaits, 0);
    const authority = { fromPrefix: prefix, toPrefix: trace.toPrefix,
      remainingPathBudget: selectedFundingBudget(prefix, trace.toPrefix),
      deadlineAdmission: { beforeSignMs: 120000, beforeDispatchMs: 30000 } };
    for (const [phase, events, minimum] of [['sign', signs, 120000], ['dispatch', sends, 30000]])
      for (const [offset, event] of events.entries()) {
        const required = requiredFundingRemaining(authority, prefix + offset, { phase });
        assert.equal(event.remainingPathMs, required);
        assert.equal(event.minimumFloorMs, minimum);
        assert.equal(event.floorMs, Math.max(minimum, required));
      }
    if (!(prefix % 2)) {
      assert.equal(signs[0].rpcWaves, [293, 372, 462][prefix / 2]);
      assert.equal(signs[1].durableCalls, 15);
      assert.equal(signs[1].interRowWaits, 1);
      const row = compareTiming(trace, { rpcMs: 267.3447759302325 });
      const nextSign = row.constraints.filter(c => c.phase === 'sign')[1];
      assert(Math.abs(nextSign.requiredHorizonMs - (284000 + [530, 687, 859][prefix / 2] * 267.3447759302325)) < 0.001);
    }
    for (const row of [compareTiming(trace, { rpcMs: 0 }), compareTiming(trace, { rpcMs: 380.276402 })])
      for (const candidate of row.candidates) {
        assert.equal(candidate.qualifiedSlackMs, null);
        assert.equal(candidate.operationalDisposition, 'NOT_ESTABLISHED_NOT_AUTHORITY');
      }
  });
}

for (let prefix = 0; prefix < 6; prefix++) {
  test(`shared deadline prefix ${prefix}: actual candidate path retains margins30/60 without claiming GO`, async () => {
    const trace = await traceFundingPrefix(prefix, { sharedDeadline: true });
    assert.equal(trace.toPrefix, Math.floor(prefix / 2) * 2 + 2);
    assert.equal(trace.events.filter(event => event.phase === 'sign')[0].durableCalls, 8);
    for (const margin of [30000, 60000]) {
      const row = compareTiming(trace, { rpcMs: 380.276402, omittedPostGrantMs: 23004.70239799688, ownerMarginMs: margin });
      const candidate = row.candidates.find(candidate => candidate.ttlSeconds === 720);
      assert.equal(candidate.qualifiedSlackMs, 720000 - row.enumeratedHorizonMs - 23004.70239799688 - margin);
      assert.equal(candidate.operationalDisposition, 'NOT_ESTABLISHED_NOT_AUTHORITY');
      assert(row.constraints.every(event => event.floorMs >= (event.phase === 'sign' ? 120000 : event.phase === 'dispatch' ? 30000 : 300000)));
    }
  });
}

test('unmeasured overhead and owner margin cannot silently become a production fit', () => {
  const trace = { prefix: 0, toPrefix: 2, events: [{ phase: 'sign', floorMs: 120000,
    rpcWaves: 0, durableCalls: 0, signatures: 0, interRowWaits: 0 }] };
  const row = compareTiming(trace, { rpcMs: 1, omittedPostGrantMs: 50000, ownerMarginMs: 1 });
  assert.equal(row.candidates[0].qualifiedSlackMs, -1);
  assert.equal(row.candidates[0].operationalDisposition, 'NOT_ESTABLISHED_NOT_AUTHORITY');
  for (const options of [{ rpcMs: NaN }, { rpcMs: -1 }, { rpcMs: 1, omittedPostGrantMs: -1 },
    { rpcMs: 1, ownerMarginMs: Infinity }]) assert.throws(() => compareTiming(trace, options));
});

test('funding6→8 and unsupported prefixes are rejected before fixture capability', async () => {
  for (const prefix of [6, 8, -1, '0', NaN, 0.5]) await assert.rejects(traceFundingPrefix(prefix));
});
