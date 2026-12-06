import test from 'node:test';
import assert from 'node:assert/strict';
import { createVirtualScheduler, measureSyntheticBoundary } from '../scripts/sc10_measure_funding_latency.mjs';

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
