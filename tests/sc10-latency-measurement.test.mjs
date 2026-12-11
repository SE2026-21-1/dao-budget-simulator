import test from 'node:test';
import assert from 'node:assert/strict';
import { createVirtualScheduler, measureSyntheticBoundary, measureGuardedFundingBoundary } from '../scripts/sc10_measure_funding_latency.mjs';

test('virtual scheduler flushes earliest ties before resumed source dispatch', async () => {
  const clock = createVirtualScheduler(), events = [];
  const slow = clock.wait(20).then(() => events.push(['slow', clock.now]));
  const first = clock.wait(10).then(async () => {
    events.push(['first', clock.now]);
    await clock.wait(5); events.push(['resumed', clock.now]);
  });
  const tied = clock.wait(10).then(() => events.push(['tied', clock.now]));
  await Promise.all([slow, first, tied]);
  assert.deepEqual(events, [['first', 10], ['tied', 10], ['resumed', 15], ['slow', 20]]);
  assert.equal(clock.maxActive, 3);
  assert.equal(clock.now, 20);
  assert.throws(() => clock.wait(-1));
});

test('prefix2 model retains engine-produced fake history and exact persisted identities before dispatch', async () => {
  const row = await measureSyntheticBoundary({ prefix: 2, latencyMs: 106.47999535544213, firstRowK2Ms: 36000 });
  assert.equal(row.failure, null);
  assert.equal(row.resultStatus, 'SEGMENT_K2');
  assert.equal(row.retainedBefore.length, 1);
  assert.equal(row.retainedAfter.length, 2);
  assert.equal(row.maxOutstanding, 4);
  assert.equal(row.signs.length, 2); assert.equal(row.sends.length, 2);
  assert.equal(row.lastDispatchMs, row.sends[1].atMs);
  for (const entry of row.retainedAfter) {
    const journal = JSON.parse(entry.journalRaw), attempt = JSON.parse(entry.attemptRaw);
    assert.equal(journal.status, 'SEGMENT_K2');
    assert.equal(attempt.phase, 'COMPLETE');
    assert.equal(journal.records.length, 2);
    assert.equal(entry.seal.journalSha256, entry.journalSha256);
  }
  for (const send of row.sends) {
    assert.equal(send.persistedStatus, 'SIGNED');
    assert.match(send.persistedHash, /^0x[0-9a-f]{64}$/);
  }
  assert(row.requests.some(request => request.settledMs - request.dispatchMs >= 36000));
  assert(row.journals.some(journal => journal.records.some(record => record.status === 'AWAITING_SIGNER')));
  assert(row.journals.some(journal => journal.records.some(record => record.status === 'SIGNED')));
});

test('modeled expiry after factual first K2 retains one dispatch, sealed failure and actual reviewable prefix', async () => {
  const row = await measureSyntheticBoundary({ prefix: 0, latencyMs: 1, firstRowK2Ms: 300000 });
  assert.equal(row.failure.code, 'AUTHORITY_EXPIRED_OR_FUTURE');
  assert.equal(row.sends.length, 1); assert.equal(row.signs.length, 1);
  assert.equal(row.lastDispatchMs, null);
  assert.equal(row.finalJournalStatus, 'FAIL_STOP');
  assert.equal(row.finalJournalRecords[0].status, 'CONFIRMED_K2');
  assert.equal(row.failure.evidence.signedIdentityPersisted, true);
  assert.equal(row.failure.evidence.submitAttempted, true);
  assert.equal(row.sealed, true);
  assert.equal(row.holdStatusAfterFailure, 'PREFIX_K2_REVIEWABLE');
});

for (const [prefix, preSignWaves] of [[0, 293], [2, 372], [4, 462]]) {
  test(`V4 prefix ${prefix}: full-grant model charges all eight pre-sign durable calls once`, async () => {
    const row = await measureGuardedFundingBoundary({ prefix, latencyMs: 187.657 });
    assert.equal(row.failure, null);
    assert.equal(row.status, prefix === 4 ? 'FUNDING_K2' : 'SEGMENT_K2');
    assert.deepEqual(row.signs.map(sign => sign.precedingWrites), [8, 15]);
    // HUMAN + full-loader assumptions + eight durable calls + actual source waves.
    // Omitting the pre-sign writes used to overstate availability by 24000ms.
    assert(Math.abs(row.signs[0].atMs - (30000 + 20000 + 24000 + preSignWaves * 187.657)) < 0.001);
    assert.equal(row.signs[0].remainingMs, row.ttlMs - row.signs[0].atMs);
    assert(row.signs[0].remainingMs > row.requiredFirstSignMs);
    assert(row.signs[1].remainingMs > 120000);
    assert.equal(row.sends.length, 2);
    assert.equal(row.writes, 22);
    assert(row.maxOutstanding <= 4);
  });
}

test('V4 full-grant model refuses prefix4 before signing when current observed-mean sensitivity lacks reserve', async () => {
  const row = await measureGuardedFundingBoundary({ prefix: 4, latencyMs: 267.3447759302325 });
  assert.equal(row.failure.code, 'INSUFFICIENT_FUNDING_REMAINING_PATH');
  assert.equal(row.failure.phase, 'PRE_SIGN_PERSISTED_GATE');
  assert.equal(row.requiredFirstSignMs, 284500);
  assert(Math.abs(row.failure.remainingMs - 282486.71352023425) < 0.001);
  assert.deepEqual(row.signs, []); assert.deepEqual(row.sends, []);
});

test('guarded measurement rejects unsupported prefixes and unbounded latency before fixture work', async () => {
  for (const options of [{ prefix: 6, latencyMs: 1 }, { prefix: '0', latencyMs: 1 },
    ...[-1, NaN, Infinity, 5001].map(latencyMs => ({ prefix: 0, latencyMs }))])
    await assert.rejects(measureGuardedFundingBoundary(options));
});
