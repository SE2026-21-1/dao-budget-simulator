import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createExecutionDeadline, SHARED_DEADLINE_FORMAT, SHARED_DEADLINE_AUTHORITY_FORMAT } from '../scripts/sc10_execution_deadline.mjs';
import { executeFundingSegment, executeFundingSharedDeadlineSegment, reconcileFundingCampaign,
  copyFundingCampaignEvidenceBytes } from '../scripts/sc10_case_execution.mjs';
import { PROFILE_TTL720, PROFILE_TTL480, TARGET_AUTHORITY_TTL_SECONDS, authorityLifetimeSeconds } from '../scripts/sc10_authority_policy.mjs';
import { requiredFundingRemaining, selectedFundingBudget } from '../scripts/sc10_funding_budget.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';
import {readFile} from 'node:fs/promises';
import {createPublicHelper} from '../handoff/sc10-funding-222/public-core.mjs';
import {checkAuthorityTiming} from '../handoff/sc10-funding-222/funding-timing.mjs';
const producerPolicy = JSON.parse(await readFile(new URL('../handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-timing-policy.json', import.meta.url)));
const producer = createPublicHelper({installation: {root: '/SYNTHETIC', publicRoot: '/SYNTHETIC', sourceRoot: '/SYNTHETIC',
  format: 'sc10-funding-222-approved-installation-v5'}, cli: {}, engine: {}, createRpc: () => { throw Error('NO_NETWORK'); }});

// Public deterministic synthetic signing only; no sockets, files, keystores or providers.
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const authorityOf = grant => JSON.parse(grant.authorityBytes);
const endOf = grant => Date.parse(authorityOf(grant).expiresAt);
function approve(grant, authority) {
  const authorityBytes = encode(authority);
  return { ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
}
function readOnly(proof, status) {
  assert.equal(proof.status, status, proof.errorCode);
  assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
}
function scheduler(saved) {
  let next = 0;
  const jobs = new Map(), poll = deferred();
  return {
    setTimeout(callback, ms) {
      const handle = ++next;
      jobs.set(handle, { callback, due: saved.now + ms });
      if (ms <= 4000) poll.resolve();
      return handle;
    },
    clearTimeout(handle) { jobs.delete(handle); },
    advanceTo(now) {
      saved.now = now;
      while (true) {
        const nextJob = [...jobs].filter(([, job]) => job.due <= now).sort((a, b) => a[1].due - b[1].due)[0];
        if (!nextJob) break;
        jobs.delete(nextJob[0]); nextJob[1].callback();
      }
    },
    poll: poll.promise,
    get pending() { return jobs.size; },
  };
}
async function fixture(prefix = 0) {
  const c = fundingFixture(2, PROFILE_TTL720);
  while (c.saved.sends + 1 < prefix) await executeFundingSegment(await c.grant());
  if (c.saved.sends < prefix) {
    const old = await c.grant();
    c.saved.onJournal = async value => {
      if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') c.saved.now = endOf(old);
    };
    await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.onJournal = undefined; c.saved.now++;
  }
  c.timers = scheduler(c.saved);
  c.candidate = async () => {
    const proof = await reconcileFundingCampaign(c.options);
    const authority = producer.buildAuthority(c.profile, c.binding, proof, {number: '10', hash: '0x' + 'aa'.repeat(32)},
      c.saved.now, producerPolicy.deadlineAdmission);
    checkAuthorityTiming(authority, producerPolicy);
    return { ...approve(c.options, authority), deadlineTimers: c.timers, confirmationOptions: { pollMs: 4000 } };
  };
  return c;
}

for (const prefix of [0, 1, 2, 3, 4, 5]) {
  test(`shared deadline start ${prefix}: exact raw grant executes only original boundary and reconciles after expiry`, async () => {
    const c = await fixture(prefix), grant = await c.candidate(), authority = authorityOf(grant);
    const raw = Buffer.concat([grant.authorityBytes, Buffer.from('\n ')]), approvedAuthoritySha256 = sha256(raw);
    assert.deepEqual(authority.remainingPathBudget, selectedFundingBudget(prefix, authority.toPrefix));
    const result = await executeFundingSharedDeadlineSegment({ ...grant, authorityBytes: raw, approvedAuthoritySha256 });
    assert.equal(result.confirmedPrefix, authority.toPrefix); assert.equal(c.saved.sends, authority.toPrefix);
    assert.equal(result.authorityRaw, raw.toString()); assert.equal(result.authoritySha256, approvedAuthoritySha256);
    assert.equal(result.status, authority.toPrefix === 6 ? 'FUNDING_K2' : 'SEGMENT_K2');
    c.saved.now = endOf(grant) + 1;
    const proof = await reconcileFundingCampaign(c.options);
    readOnly(proof, authority.toPrefix === 6 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE');
    assert.equal(proof.confirmedPrefix, authority.toPrefix);
    if (proof.fundingEvidence) {
      const bytes = encode(proof.fundingEvidence);
      assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
    }
    await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(c.saved.sends, authority.toPrefix); assert.equal(c.timers.pending, 0);
  });
  test(`shared deadline start ${prefix}: selected raw remaining-path sign reserve remains strict`, async () => {
    const c = await fixture(prefix), grant = await c.candidate(), authority = authorityOf(grant), signs = c.saved.signs;
    c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE') c.saved.now = endOf(grant) - requiredFundingRemaining(authority, prefix);
    };
    await assert.rejects(executeFundingSharedDeadlineSegment(grant), {
      code: prefix % 2 ? 'INSUFFICIENT_AUTHORITY_MARGIN' : 'INSUFFICIENT_FUNDING_REMAINING_PATH',
    });
    assert.equal(c.saved.signs, signs); assert.equal(c.saved.sends, prefix);
  });
}

test('shared deadline is separately versioned: V5 and production480 retain their old contract', async () => {
  assert.equal(TARGET_AUTHORITY_TTL_SECONDS, 480);
  assert.equal(authorityLifetimeSeconds(SHARED_DEADLINE_AUTHORITY_FORMAT), 720);
  const c = await fixture(), v5 = await c.grant(), v6 = await c.candidate(), calls = c.saved.rpc.length;
  await assert.rejects(executeFundingSharedDeadlineSegment(v5), { code: 'SHARED_DEADLINE_ENTRYPOINT_REQUIRED' });
  await assert.rejects(executeFundingSegment(v6), { code: 'SHARED_DEADLINE_ENTRYPOINT_REQUIRED' });
  assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
  // Historical V5 still permits final factual K2 after its expiry.
  c.saved.onRpc = async method => { if (c.saved.sends === 2 && method === 'eth_getTransactionReceipt') c.saved.now = endOf(v5) + 1; };
  assert.equal((await executeFundingSegment(v5)).confirmedPrefix, 2);
  const historical = fundingFixture(2, PROFILE_TTL480);
  assert.equal((await executeFundingSegment(await historical.grant())).confirmedPrefix, 2);
});

for (const defect of ['missing-contract', 'extra-contract', 'wrong-format', 'renewed-expiry', 'stale-raw', 'weak-sign', 'weak-dispatch', 'wrong-budget', 'wrong-profile']) {
  test(`shared deadline raw contract rejects ${defect} before any capability`, async () => {
    const c = await fixture(), grant = await c.candidate(), authority = authorityOf(grant);
    if (defect === 'missing-contract') delete authority.sharedDeadline;
    if (defect === 'extra-contract') authority.sharedDeadline.timeoutMs = 720000;
    if (defect === 'wrong-format') authority.sharedDeadline.format += '-other';
    if (defect === 'renewed-expiry') authority.sharedDeadline.expiresAt = new Date(endOf(grant) + 1).toISOString();
    if (defect === 'weak-sign') authority.deadlineAdmission.beforeSignMs--;
    if (defect === 'weak-dispatch') authority.deadlineAdmission.beforeDispatchMs--;
    if (defect === 'wrong-budget') authority.remainingPathBudget.stages[0].postSignRpcWaves--;
    if (defect === 'wrong-profile') authority.profileSha256 = '0'.repeat(64);
    const changed = approve(grant, authority), calls = c.saved.rpc.length;
    if (defect === 'stale-raw') changed.approvedAuthoritySha256 = '0'.repeat(64);
    await assert.rejects(executeFundingSharedDeadlineSegment(changed));
    assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
  });
}

for (const delta of [0, 1]) test(`shared deadline expiry is exclusive without renewal (${delta})`, async () => {
  const c = await fixture(), grant = await c.candidate(), calls = c.saved.rpc.length;
  c.saved.now = endOf(grant) + delta;
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.saved.rpc.length, calls); assert.equal(c.saved.loads, 0);
});

test('shared deadline slow RPC expires pending public read and aborts without waiting for a late response', async () => {
  const c = await fixture(), grant = await c.candidate(), started = deferred(), late = deferred(), completed = deferred();
  let signal;
  const running = executeFundingSharedDeadlineSegment({ ...grant, rpc: async (method, params, options) => {
    signal = options.signal; started.resolve(); await late.promise; completed.resolve(); return c.options.rpc(method, params);
  } });
  const rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await started.promise; c.timers.advanceTo(endOf(grant)); await rejected;
  assert.equal(signal.aborted, true); assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
  late.resolve(); await completed.promise;
  assert.equal(c.saved.loads, 0); assert.equal(c.saved.sends, 0); assert.equal(c.timers.pending, 0);
});

test('shared deadline scheduling stall checks after await before claim or private capability', async () => {
  const c = await fixture(), grant = await c.candidate();
  c.saved.onRpc = async () => { await Promise.resolve(); c.saved.now = endOf(grant) + 100000; };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'EXECUTION_DEADLINE_EXPIRED' });
  assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0); assert.equal(c.saved.sends, 0);
});

test('shared deadline scheduling stall cannot start an RPC queued before expiry', async () => {
  const saved = { now: 0 }, timers = scheduler(saved), deadline = createExecutionDeadline({ expiresAt: 10, clock: () => saved.now, timers });
  let calls = 0;
  const operation = deadline.run(() => { calls++; return 'late'; });
  saved.now = 11;
  await assert.rejects(operation, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  assert.equal(calls, 0); assert.equal(timers.pending, 0);
});

for (const mode of ['PENDING', 'INCLUDED']) test(`shared deadline ${mode === 'PENDING' ? 'pending receipt' : 'K2'} wait stops at original expiry, never fabricates confirmation`, async () => {
  const c = await fixture(), grant = await c.candidate(); c.saved.mode = mode;
  const running = executeFundingSharedDeadlineSegment(grant), rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await c.timers.poll; c.timers.advanceTo(endOf(grant)); await rejected;
  const journal = JSON.parse(c.entries[0].journalBytes), record = journal.records[0];
  assert.equal(journal.status, 'FAIL_STOP'); assert.equal(journal.failure.phase, 'CONFIRMING');
  assert.equal(record.status, 'SUBMITTED'); assert.ok(record.transactionHash); assert.equal(c.saved.sends, 1);
  assert.equal(Boolean(record.receipt), mode === 'INCLUDED');
  readOnly(await reconcileFundingCampaign(c.options), mode === 'PENDING' ? 'PENDING_HOLD' : 'INCLUDED_NOT_K2_HOLD');
  await assert.rejects(executeFundingSharedDeadlineSegment(grant));
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 1); assert.equal(c.timers.pending, 0);
});

test('shared deadline receipt arrival near expiry does not refresh the subsequent K2 wait', async () => {
  const c = await fixture(), grant = await c.candidate(); c.saved.mode = 'INCLUDED';
  c.saved.onRpc = async method => {
    if (c.saved.sends && method === 'eth_getTransactionReceipt') c.saved.now = endOf(grant) - 1;
  };
  const running = executeFundingSharedDeadlineSegment(grant), rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await c.timers.poll; c.timers.advanceTo(endOf(grant)); await rejected;
  assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].status, 'SUBMITTED'); assert.equal(c.saved.sends, 1);
});

for (const prefix of [0, 5]) test(`shared deadline dispatch timeout start ${prefix} preserves hash/phase as UNKNOWN and ignores late accepted response`, async () => {
  const c = await fixture(prefix), grant = await c.candidate(), started = deferred(), late = deferred(), completed = deferred();
  let signal;
  const running = executeFundingSharedDeadlineSegment({ ...grant, rpc: async (method, params, options) => {
    const response = await c.options.rpc(method, params);
    if (method === 'eth_sendRawTransaction') { signal = options.signal; started.resolve(); await late.promise; completed.resolve(); }
    return response;
  } });
  const rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_MUTATION_UNKNOWN' });
  await started.promise; c.timers.advanceTo(endOf(grant)); await rejected;
  const journal = JSON.parse(c.entries.at(-1).journalBytes), record = journal.records[0], writes = c.saved.journals.length;
  assert.equal(journal.failure.phase, 'SUBMITTING'); assert.equal(journal.failure.submitAttempted, true);
  assert.equal(journal.failure.signedIdentityPersisted, true); assert.equal(record.status, 'SIGNED');
  assert.ok(record.transactionHash); assert.equal(signal.aborted, true); assert.equal(c.saved.sends, prefix + 1);
  late.resolve(); await completed.promise; await Promise.resolve();
  assert.equal(c.saved.journals.length, writes); assert.equal(c.saved.sends, prefix + 1);
  const proof = await reconcileFundingCampaign(c.options);
  readOnly(proof, prefix === 5 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, prefix + 1);
  await assert.rejects(executeFundingSharedDeadlineSegment(grant)); assert.equal(c.saved.sends, prefix + 1);
});

test('shared deadline transport mutation failure is UNKNOWN, not permission to resend', async () => {
  const c = await fixture(), grant = await c.candidate(); c.saved.mode = 'UNKNOWN';
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'RPC_MUTATION_RESULT_UNKNOWN' });
  const journal = JSON.parse(c.entries[0].journalBytes);
  assert.equal(journal.failure.submitAttempted, true); assert.ok(journal.records[0].transactionHash);
  c.saved.now = endOf(grant) + 1;
  readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  assert.equal(c.saved.sends, 1);
});

for (const boundary of ['load', 'signature', 'signed-store']) test(`shared deadline noncancellable ${boundary} drains before failure writes and never enables a later capability`, async () => {
  const c = await fixture(), grant = await c.candidate(), started = deferred(), release = deferred();
  let active = false, completed = false, failureWhileActive = false;
  const block = async () => { active = true; started.resolve(); await release.promise; active = false; completed = true; };
  if (boundary === 'load') c.saved.onLoad = block;
  if (boundary === 'signature') c.saved.onSign = block;
  if (boundary === 'signed-store') c.saved.onJournal = async value => {
    if (!completed && value.records.at(-1)?.status === 'SIGNED') await block();
  };
  c.saved.onAttempt = async value => { if (value.format === 'dao-budget-sc10-case-failure-v1' && active) failureWhileActive = true; };
  let settled = false;
  const running = executeFundingSharedDeadlineSegment(grant).finally(() => { settled = true; });
  const rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await started.promise; c.timers.advanceTo(endOf(grant)); await Promise.resolve();
  assert.equal(settled, false); assert.equal(active, true); assert.equal(c.saved.sends, 0);
  release.resolve(); await rejected;
  assert.equal(failureWhileActive, false); assert.equal(completed, true); assert.equal(c.saved.sends, 0);
  assert.equal(c.saved.signs, boundary === 'load' ? 0 : 1);
  if (boundary !== 'load') {
    const journal = JSON.parse(c.entries[0].journalBytes);
    assert.ok(journal.records[0].transactionHash); assert.equal(journal.records[0].status, 'SIGNED');
    readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  }
});

for (const boundary of ['private', 'signature', 'dispatch', 'K2']) test(`shared deadline monotonic rollback at ${boundary} cannot renew execution`, async () => {
  const c = await fixture(), grant = await c.candidate(); let rolled = false;
  const rollback = () => { if (!rolled) { c.saved.now--; rolled = true; } };
  if (boundary === 'private') c.saved.onLoad = async () => rollback();
  if (boundary === 'signature') c.saved.onSign = async () => rollback();
  if (boundary === 'dispatch') c.saved.onRpc = async method => { if (method === 'eth_sendRawTransaction') rollback(); };
  if (boundary === 'K2') c.saved.onRpc = async method => { if (c.saved.sends && method === 'eth_getTransactionReceipt') rollback(); };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'AUTHORITY_CLOCK_ROLLBACK' });
  assert.equal(c.saved.sends, ['dispatch', 'K2'].includes(boundary) ? 1 : 0);
  assert.equal(c.saved.signs, boundary === 'private' ? 0 : 1);
  assert.equal(c.timers.pending, 0);
});

test('shared deadline store failure after signing recovers identity but never dispatches', async () => {
  const c = await fixture(), grant = await c.candidate(); let failed = false;
  c.saved.onJournal = async value => {
    if (!failed && value.records.at(-1)?.status === 'SIGNED') { failed = true; throw new Error('lost durability acknowledgement'); }
  };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'CASE_OPERATION_FAILED' });
  const journal = JSON.parse(c.entries[0].journalBytes);
  assert.equal(journal.status, 'FAIL_STOP'); assert.ok(journal.records[0].transactionHash);
  assert.equal(journal.failure.signedIdentityPersisted, true); assert.equal(c.saved.sends, 0);
  c.saved.now = endOf(grant) + 1; readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
});

test('shared deadline persistent store failure stays unsealed HOLD without signature or recovery fiction', async () => {
  const c = await fixture(), grant = await c.candidate();
  c.saved.onJournal = async () => { throw new Error('durability unavailable'); };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'CASE_OPERATION_FAILED' });
  assert.equal(c.state.active, true); assert.equal(c.state.finishes, 0); assert.equal(c.saved.loads, 0); assert.equal(c.saved.sends, 0);
  readOnly(await reconcileFundingCampaign(c.options), 'BLOCKED');
});

test('shared deadline partial K2 is readonly after expiry; only a fresh exact suffix grant can finish boundary', async () => {
  const c = await fixture(), grant = await c.candidate();
  c.saved.onJournal = async value => {
    if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') c.saved.now = endOf(grant);
  };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'EXECUTION_DEADLINE_EXPIRED' });
  c.saved.onJournal = undefined;
  const proof = await reconcileFundingCampaign(c.options); readOnly(proof, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 1);
  await assert.rejects(executeFundingSharedDeadlineSegment(grant)); assert.equal(c.saved.sends, 1);
  c.saved.now++;
  const suffix = await c.candidate(); assert.equal(authorityOf(suffix).fromPrefix, 1); assert.equal(authorityOf(suffix).toPrefix, 2);
  assert.equal((await executeFundingSharedDeadlineSegment(suffix)).confirmedPrefix, 2); assert.equal(c.saved.sends, 2);
});

test('shared deadline reorg rejects canonical receipt proof before K2 and blocks suffix authority', async () => {
  const c = await fixture(), grant = await c.candidate();
  c.saved.onRpc = async method => { if (c.saved.sends && method === 'eth_getTransactionReceipt') c.saved.reorg = true; };
  await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'RECEIPT_NOT_CANONICAL' });
  const journal = JSON.parse(c.entries[0].journalBytes);
  assert.equal(journal.records[0].status, 'SUBMITTED'); assert.equal(c.saved.sends, 1);
  readOnly(await reconcileFundingCampaign(c.options), 'BLOCKED');
});

for (const delta of [-1, 0, 1]) test(`shared deadline final dispatch keeps strict30s reserve (${delta})`, async () => {
  const c = await fixture(5), grant = await c.candidate(), sends = c.saved.sends;
  c.saved.onAttempt = async value => {
    if (value.phase === 'SUBMISSION_GATE') c.saved.now = endOf(grant) - 30000 - delta;
  };
  if (delta > 0) assert.equal((await executeFundingSharedDeadlineSegment(grant)).confirmedPrefix, 6);
  else {
    await assert.rejects(executeFundingSharedDeadlineSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
    assert.equal(c.saved.sends, sends);
    readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  }
});

for (const waitMethod of ['eth_getTransactionReceipt', 'eth_blockNumber']) test(`shared deadline bounds an inflight ${waitMethod} during confirmation, not just polling delays`, async () => {
  const c = await fixture(), grant = await c.candidate(), started = deferred(), late = deferred(), completed = deferred();
  const running = executeFundingSharedDeadlineSegment({ ...grant, rpc: async (method, params, options) => {
    if (c.saved.sends && method === waitMethod) { started.resolve(); await late.promise; completed.resolve(); }
    return c.options.rpc(method, params, options);
  } });
  const rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await started.promise; c.timers.advanceTo(endOf(grant)); await rejected;
  const journal = JSON.parse(c.entries[0].journalBytes), writes = c.saved.journals.length;
  assert.equal(journal.records[0].status, 'SUBMITTED'); assert.ok(journal.records[0].transactionHash);
  assert.equal(journal.failure.phase, 'CONFIRMING'); assert.equal(c.saved.sends, 1);
  late.resolve(); await completed.promise; await Promise.resolve();
  assert.equal(c.saved.journals.length, writes); assert.equal(c.saved.sends, 1);
  const proof = await reconcileFundingCampaign(c.options);
  readOnly(proof, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 1);
});

test('shared deadline claim durability drains at expiry and leaves an unsealed HOLD, never a signer', async () => {
  const c = await fixture(), grant = await c.candidate(), started = deferred(), release = deferred();
  c.saved.onClaim = async () => { started.resolve(); await release.promise; };
  let settled = false;
  const running = executeFundingSharedDeadlineSegment(grant).finally(() => { settled = true; });
  const rejected = assert.rejects(running, error => {
    assert.equal(error.code, 'EXECUTION_DEADLINE_EXPIRED');
    assert.equal(error.failureEvidence.phase, 'RESERVING_ATTEMPT');
    assert.ok(error.failureEvidence.claimSha256);
    return true;
  });
  await started.promise; c.timers.advanceTo(endOf(grant)); await Promise.resolve();
  assert.equal(settled, false); assert.equal(c.saved.loads, 0);
  release.resolve(); await rejected;
  assert.equal(c.state.active, true); assert.equal(c.state.finishes, 0); assert.equal(c.saved.signs, 0);
  readOnly(await reconcileFundingCampaign(c.options), 'BLOCKED');
});

test('shared deadline final seal durability drains without claiming a hard physical completion bound', async () => {
  const c = await fixture(), grant = await c.candidate(), started = deferred(), release = deferred();
  c.saved.onFinish = async () => { started.resolve(); await release.promise; };
  let settled = false;
  const running = executeFundingSharedDeadlineSegment(grant).finally(() => { settled = true; });
  const rejected = assert.rejects(running, { code: 'EXECUTION_DEADLINE_EXPIRED' });
  await started.promise; c.timers.advanceTo(endOf(grant)); await Promise.resolve();
  assert.equal(settled, false); assert.equal(c.saved.sends, 2);
  release.resolve(); await rejected;
  assert.equal(c.state.finishes, 1); assert.equal(c.saved.sends, 2);
  const proof = await reconcileFundingCampaign(c.options);
  readOnly(proof, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 2);
});
