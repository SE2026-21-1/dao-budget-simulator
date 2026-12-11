import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes } from '../scripts/sc10_case_execution.mjs';
import { selectedFundingBudget, validateFundingBudget, requiredFundingRemaining } from '../scripts/sc10_funding_budget.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { createVirtualScheduler } from '../scripts/sc10_measure_funding_latency.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

const policy = () => ({ format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 300000,
  beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 });
const expected = new Map([[0, [112, 125, 122, 254475, 44448, 236966, 223458]],
  [2, [156, 159, 156, 269112, 47638, 247475, 229838]], [4, [192, 205, 202, 284500, 51954, 259485, 238470]]]);
const authorityOf = grant => JSON.parse(grant.authorityBytes);
const expires = grant => Date.parse(authorityOf(grant).expiresAt);
const approve = (grant, authority) => {
  const authorityBytes = encode(authority);
  return { ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
};
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });

function structuralReceiptClock(t) {
  // These source traces model RPC/sign/write work, not host scheduling or the
  // receipt watchdog. Pause BOTH watchdog clocks; setImmediate still drives
  // real engine awaits and every receipt/canonical/K2 check still runs.
  // The authority clock remains the separate, advancing virtual scheduler.
  t.mock.method(performance, 'now', () => 0);
  t.mock.timers.enable({ apis: ['setTimeout'] });
}
async function fixture(prefix = 0) {
  const c = fundingFixture(2, PROFILE_TTL480);
  // Predecessors are actual engine-produced historical grants, never invented journals.
  while (c.saved.sends < prefix) await executeFundingSegment(await c.grant());
  return c;
}
async function grantV4(c) {
  const grant = await c.grant(), authority = authorityOf(grant);
  return approve(grant, { ...authority, format: 'dao-budget-sc10-funding-segment-authority-v4',
    deadlineAdmission: policy(), remainingPathBudget: selectedFundingBudget(authority.fromPrefix, authority.toPrefix) });
}

for (const [prefix, [first, between, last, firstMs, lastSignedMs, firstSignedMs, firstDispatchMs]] of expected) {
  test(`prefix ${prefix}: exact selected arithmetic, suffix-only costs and unchanged floors`, () => {
    const authority = { fromPrefix: prefix, toPrefix: prefix + 2, deadlineAdmission: policy(),
      remainingPathBudget: selectedFundingBudget(prefix, prefix + 2) };
    assert.deepEqual(authority.remainingPathBudget.stages, [
      { operationIndex: prefix, postSignRpcWaves: first, beforeNextSignRpcWaves: between },
      { operationIndex: prefix + 1, postSignRpcWaves: last, beforeNextSignRpcWaves: 0 }]);
    assert.equal(requiredFundingRemaining(authority, prefix), firstMs);
    assert.equal(requiredFundingRemaining(authority, prefix, { phase: 'signed' }), firstSignedMs);
    assert.equal(requiredFundingRemaining(authority, prefix, { phase: 'dispatch' }), firstDispatchMs);
    assert.equal(requiredFundingRemaining(authority, prefix + 1), 120000);
    assert.equal(requiredFundingRemaining(authority, prefix + 1, { phase: 'signed' }), lastSignedMs);
    assert.equal(requiredFundingRemaining(authority, prefix + 1, { phase: 'dispatch' }), 30000);
    assert.throws(() => requiredFundingRemaining(authority, prefix - 1), { code: 'INVALID_FUNDING_REMAINING_PATH_BUDGET' });
    assert.throws(() => requiredFundingRemaining(authority, prefix + 2), { code: 'INVALID_FUNDING_REMAINING_PATH_BUDGET' });
  });

  // The old committed critical-path matrix predates second-pass prefix pooling;
  // these intervals observe this source, not relabeled historical trace timings.
  test(`prefix ${prefix}: actual source wave intervals match selected phases`, async t => {
    structuralReceiptClock(t);
    const c = await fixture(prefix), grant = await grantV4(c), scheduler = createVirtualScheduler();
    const signs = [], sends = [], signedGates = [], submissionGates = [], signWrites = [], sendWrites = [];
    const signedGateWrites = [], submissionGateWrites = [], original = grant.rpc, start = c.saved.now;
    let writes = 0;
    let inclusionDelayed = false;
    c.saved.onSign = async () => { signs.push(scheduler.now); signWrites.push(writes); };
    c.saved.onJournal = async () => { writes++; };
    c.saved.onAttempt = async value => {
      writes++;
      if (value.phase === 'SIGNED_PERSISTED_GATE') { signedGates.push(scheduler.now); signedGateWrites.push(writes); }
      if (value.phase === 'SUBMISSION_GATE') { submissionGates.push(scheduler.now); submissionGateWrites.push(writes); }
    };
    const result = await executeFundingSegment({ ...grant, clock: () => start + scheduler.now,
      rpc: async (method, params) => {
        if (method === 'eth_sendRawTransaction') { sends.push(scheduler.now); sendWrites.push(writes); }
        const delay = method === 'eth_getTransactionReceipt' && sends.length === 1 && !inclusionDelayed;
        if (delay) inclusionDelayed = true;
        await scheduler.wait(1 + (delay ? 68000 : 0));
        return original(method, params);
      } });
    assert.equal(result.confirmedPrefix, prefix + 2);
    assert.equal(sends[0] - signs[0], first);
    assert.equal(signs[1] - sends[0] - 68000, between);
    assert.equal(sends[1] - signs[1], last);
    assert.equal(submissionGates[0] - signedGates[0], first / 2);
    assert.equal(sends[0] - submissionGates[0], first / 2);
    assert.equal(submissionGates[1] - signedGates[1], last / 2);
    assert.equal(sends[1] - submissionGates[1], last / 2);
    assert.deepEqual([sendWrites[0] - signWrites[0], signWrites[1] - sendWrites[0],
      sendWrites[1] - signWrites[1]], [3, 4, 3]);
    assert.deepEqual(signedGateWrites.map((count, row) => count - signWrites[row]), [2, 2]);
    assert.deepEqual(submissionGateWrites.map((count, row) => count - signWrites[row]), [3, 3]);
    assert.ok(scheduler.maxActive <= 4);
  });

  for (const boundary of ['sign', 'signed', 'dispatch']) for (const delta of [-1, 0, 1])
    test(`prefix ${prefix}: ${boundary} remaining-path ${delta < 0 ? 'below' : delta ? 'above' : 'equal'} is strict`, async () => {
      const c = await fixture(prefix), grant = await grantV4(c), end = expires(grant);
      const required = { sign: firstMs, signed: firstSignedMs, dispatch: firstDispatchMs }[boundary];
      const baseline = { signs: c.saved.signs, sends: c.saved.sends };
      const advance = async () => { await Promise.resolve(); c.saved.now = end - required - delta; };
      if (boundary === 'signed') c.saved.onSign = async () => { if (c.saved.signs === baseline.signs + 1) await advance(); };
      c.saved.onAttempt = async value => {
        if (value.phase === (boundary === 'sign' ? 'PRE_SIGN_PERSISTED_GATE' : boundary === 'dispatch' ? 'SUBMISSION_GATE' : '')
          && c.saved.sends === baseline.sends) await advance();
      };
      if (delta > 0) {
        assert.equal((await executeFundingSegment(grant)).confirmedPrefix, prefix + 2);
        assert.equal(c.saved.signs - baseline.signs, 2); assert.equal(c.saved.sends - baseline.sends, 2);
      } else {
        await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
        assert.equal(c.saved.signs - baseline.signs, boundary === 'sign' ? 0 : 1);
        assert.equal(c.saved.sends, baseline.sends);
      }
    });

  test(`prefix ${prefix}: remaining above old120s but below whole suffix refuses first signature`, async () => {
    const c = await fixture(prefix), grant = await grantV4(c), baseline = c.saved.signs;
    c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE') c.saved.now = expires(grant) - 150000;
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
    assert.equal(c.saved.signs, baseline); assert.equal(c.saved.sends, prefix);
  });

  test(`prefix ${prefix}: old completion-only budget refuses before the first signature`, async () => {
    const c = await fixture(prefix), grant = await grantV4(c);
    const oldCompletion = { 0: 197369, 2: 218387, 4: 242407 }[prefix];
    c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE') c.saved.now = expires(grant) - oldCompletion - 1;
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
    assert.equal(c.saved.signs, prefix); assert.equal(c.saved.sends, prefix);
  });

  for (const delta of [0, 1]) test(`prefix ${prefix}: second signature uses only remaining stage,120s ${delta ? 'above' : 'equal'}`, async () => {
    const c = await fixture(prefix), grant = await grantV4(c), baseline = c.saved.signs;
    c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE' && c.saved.sends === prefix + 1)
        c.saved.now = expires(grant) - 120000 - delta;
    };
    if (delta) {
      assert.equal((await executeFundingSegment(grant)).confirmedPrefix, prefix + 2);
      assert.equal(c.saved.signs - baseline, 2); assert.equal(c.saved.sends, prefix + 2);
    } else {
      await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
      assert.equal(c.saved.signs - baseline, 1); assert.equal(c.saved.sends, prefix + 1);
    }
  });

  for (const delta of [-1, 0, 1]) test(`prefix ${prefix}: second signed gate counts only pending proof/write/reserve (${delta})`, async () => {
    const c = await fixture(prefix), grant = await grantV4(c), baseline = c.saved.signs;
    c.saved.onSign = async () => {
      if (c.saved.signs === baseline + 2) c.saved.now = expires(grant) - lastSignedMs - delta;
    };
    if (delta > 0) assert.equal((await executeFundingSegment(grant)).confirmedPrefix, prefix + 2);
    else await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
    assert.equal(c.saved.signs - baseline, 2); assert.equal(c.saved.sends, prefix + (delta > 0 ? 2 : 1));
  });
}

for (const change of ['missing-budget', 'missing-deadline', 'changed-wave', 'changed-stage', 'changed-range',
  'extra-budget-key', 'string-cost', 'substituted-prefix', 'wrong-stage-index', 'wrong-format', 'invalid-deadline', 'lowered-deadline', 'raw-binding'])
  test(`V4 rejects ${change} before any RPC, claim or private capability`, async () => {
    const c = await fixture(), grant = await grantV4(c), authority = authorityOf(grant);
    if (change === 'missing-budget') delete authority.remainingPathBudget;
    if (change === 'missing-deadline') delete authority.deadlineAdmission;
    if (change === 'changed-wave') authority.remainingPathBudget.rpcWaveMicroseconds--;
    if (change === 'changed-stage') authority.remainingPathBudget.stages[0].postSignRpcWaves--;
    if (change === 'changed-range') { authority.fromPrefix = 1; authority.toPrefix = 2; }
    if (change === 'extra-budget-key') authority.remainingPathBudget.override = true;
    if (change === 'string-cost') authority.remainingPathBudget.signingMsPerTransaction = '1000';
    if (change === 'substituted-prefix') authority.remainingPathBudget = selectedFundingBudget(2, 4);
    if (change === 'wrong-stage-index') authority.remainingPathBudget.stages[0].operationIndex = 1;
    if (change === 'wrong-format') authority.remainingPathBudget.format = 'dao-budget-sc10-funding-remaining-path-v2';
    if (change === 'invalid-deadline') authority.deadlineAdmission.beforeSignMs = 0;
    if (change === 'lowered-deadline') authority.deadlineAdmission.beforeSignMs--;
    if (change === 'raw-binding') authority.sessionId = 'changed-approved-bytes';
    const changed = approve(grant, authority), calls = c.saved.rpc.length;
    if (change === 'raw-binding') changed.approvedAuthoritySha256 = grant.approvedAuthoritySha256;
    await assert.rejects(executeFundingSegment(changed));
    assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0);
    assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  });

test('only original2/2/2 boundaries or explicitly granted untouched suffixes are selected', async () => {
  for (const [from, to] of [[0, 3], [0, 6], [1, 3], [2, 6], [3, 6], [4, 5], ['0', 2]])
    assert.throws(() => selectedFundingBudget(from, to), { code: 'INVALID_FUNDING_REMAINING_PATH_BUDGET' });
  const c = fundingFixture(3, PROFILE_TTL480), grant = await c.grant();
  const authority = { ...authorityOf(grant), format: 'dao-budget-sc10-funding-segment-authority-v4',
    deadlineAdmission: policy(), remainingPathBudget: selectedFundingBudget(0, 2) };
  const calls = c.saved.rpc.length;
  await assert.rejects(executeFundingSegment(approve(grant, authority)), { code: 'INVALID_FUNDING_SEGMENT_RANGE' });
  assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0);
  const budget = selectedFundingBudget(0, 2); budget.stages.reverse();
  assert.throws(() => validateFundingBudget(budget, 0, 2), { code: 'INVALID_FUNDING_REMAINING_PATH_BUDGET' });
});

for (const delay of ['rpc', 'sign', 'signed-journal', 'signed-attempt', 'dispatch-attempt', 'dispatch-rpc'])
  test(`awaited ${delay} cannot use a stale clock or a cached remaining-path admission`, async () => {
    const c = await fixture(), grant = await grantV4(c), end = expires(grant);
    let phase, changed = false;
    const required = delay === 'rpc' ? 254475 : delay.startsWith('dispatch-') ? 223458 : 236966;
    const advance = async () => { await Promise.resolve(); changed = true; c.saved.now = end - required; };
    c.saved.onAttempt = async value => {
      phase = value.phase;
      if (!changed && ((delay === 'signed-attempt' && phase === 'SIGNED_PERSISTED_GATE')
        || (delay === 'dispatch-attempt' && phase === 'SUBMISSION_GATE'))) await advance();
    };
    c.saved.onRpc = async () => {
      if (!changed && ((delay === 'rpc' && phase === 'PRE_SIGN_PERSISTED_GATE')
        || (delay === 'dispatch-rpc' && phase === 'SUBMISSION_GATE'))) await advance();
    };
    if (delay === 'sign') c.saved.onSign = advance;
    if (delay === 'signed-journal') c.saved.onJournal = async value => {
      if (!changed && value.records.at(-1)?.status === 'SIGNED') await advance();
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
    assert.equal(changed, true); assert.equal(c.saved.signs, delay === 'rpc' ? 0 : 1); assert.equal(c.saved.sends, 0);
  });

test('post-sign budget refusal retains exact identity, reconciles HOLD and restart/new grant cannot resend', async () => {
  const c = await fixture(), grant = await grantV4(c), end = expires(grant);
  c.saved.onSign = async () => { await Promise.resolve(); c.saved.now = end - 236966; };
  await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
  const journal = JSON.parse(c.entries[0].journalBytes), identity = journal.records[0].transactionHash;
  assert.match(identity, /^0x[0-9a-f]{64}$/); assert.equal(journal.records[0].status, 'SIGNED');
  assert.equal(journal.authorityRaw, grant.authorityBytes.toString());
  assert.equal(journal.authoritySha256, grant.approvedAuthoritySha256);
  assert.equal(journal.failure.signedIdentityPersisted, true); assert.equal(journal.failure.submitAttempted, false);
  c.saved.onSign = undefined;
  const store = { readHistory: () => c.options.store.readHistory(), claim: value => c.options.store.claim(value) };
  const proof = await reconcileFundingCampaign({ ...c.options, store });
  assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD', proof.errorCode);
  assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
  c.saved.now = end - 1;
  await assert.rejects(executeFundingSegment({ ...grant, store }));
  await assert.rejects(executeFundingSegment(approve({ ...grant, store }, { ...authorityOf(grant),
    sessionId: 'new-review-not-replacement', historySha256: proof.historySha256 })), { code: 'PREFIX_NOT_AUTHORIZED' });
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0); assert.equal(c.state.claims, 1);
  assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].transactionHash, identity);
});

test('V4 lost signed persistence acknowledgement recovers identity, not permission', async () => {
  const c = await fixture(), grant = await grantV4(c); let failed = false;
  c.saved.onJournal = async value => {
    if (!failed && value.records.at(-1)?.status === 'SIGNED') { failed = true; throw new Error('fake acknowledgement lost'); }
  };
  await assert.rejects(executeFundingSegment(grant), error => error.failureEvidence.signedIdentityPersisted === true);
  const journal = JSON.parse(c.entries[0].journalBytes), attempt = JSON.parse(c.entries[0].attemptBytes);
  assert.deepEqual(journal.failure, attempt); assert.equal(attempt.signedIdentityPersisted, true);
  assert.equal(attempt.submitAttempted, false); assert.equal(c.entries[0].seal.journalSha256, sha256(c.entries[0].journalBytes));
  c.saved.onJournal = undefined;
  assert.equal((await reconcileFundingCampaign(c.options)).status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  await assert.rejects(executeFundingSegment(grant));
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0);
});

test('V4 owns input bytes/clock while fresh post-sign actor proof still blocks drift', async () => {
  const c = await fixture(), grant = await grantV4(c), originalAuthority = Buffer.from(grant.authorityBytes);
  c.saved.onJournal = async value => {
    if (value.records.length === 0) {
      grant.authorityBytes.fill(0); grant.profileBytes.fill(0); grant.accountsBytes.fill(0);
      grant.clock = () => Infinity;
    }
  };
  c.saved.onSign = async () => { c.nonces.deployer = String(BigInt(c.nonces.deployer) + 1n); };
  await assert.rejects(executeFundingSegment(grant), { code: 'ACTOR_NONCE_DRIFT' });
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0);
  assert.equal(c.saved.journals.at(-1).authorityRaw, originalAuthority.toString());
  assert.match(c.saved.journals.at(-1).records[0].transactionHash, /^0x[0-9a-f]{64}$/);
});

test('feasible V4 exact2/2/2 sequence exports raw-bound evidence; final factual K2 may be late', async () => {
  const c = await fixture();
  for (const prefix of [0, 2, 4]) {
    const grant = await grantV4(c), end = expires(grant);
    // Only final receipt/factual reconciliation is delayed, after the last send.
    c.saved.onRpc = async method => {
      if (method === 'eth_getTransactionReceipt' && c.saved.sends === prefix + 2) c.saved.now = end + 1;
    };
    assert.equal((await executeFundingSegment(grant)).confirmedPrefix, prefix + 2);
    assert.equal(JSON.parse(c.entries.at(-1).journalBytes).authorityRaw, grant.authorityBytes.toString());
    c.saved.onRpc = undefined;
  }
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode);
  const bytes = encode(proof.fundingEvidence);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
  assert.equal(c.saved.signs, 6); assert.equal(c.saved.sends, 6); assert.equal(c.state.claims, 3);
  assert.equal(c.state.finishes, 3);
  // Rehash every affected envelope, so the shared authority validator, rather
  // than an incidental stale outer digest, rejects a substituted budget.
  for (const change of ['missing-budget', 'changed-budget', 'missing-deadline', 'substituted-prefix']) {
    const forged = structuredClone(proof.fundingEvidence), entry = forged.history.at(-1);
    const journal = JSON.parse(entry.journalRaw), attempt = JSON.parse(entry.attemptRaw), authority = JSON.parse(journal.authorityRaw);
    if (change === 'missing-budget') delete authority.remainingPathBudget;
    if (change === 'changed-budget') authority.remainingPathBudget.stages[0].postSignRpcWaves--;
    if (change === 'missing-deadline') delete authority.deadlineAdmission;
    if (change === 'substituted-prefix') authority.remainingPathBudget = selectedFundingBudget(2, 4);
    journal.authorityRaw = JSON.stringify(authority);
    journal.authoritySha256 = attempt.authoritySha256 = entry.claim.authoritySha256 = sha256(journal.authorityRaw);
    entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
    journal.claimSha256 = attempt.claimSha256 = entry.seal.claimSha256 = entry.claimSha256;
    entry.journalRaw = JSON.stringify(journal); entry.attemptRaw = JSON.stringify(attempt);
    entry.seal.journalSha256 = entry.journalSha256 = sha256(entry.journalRaw);
    entry.seal.attemptSha256 = entry.attemptSha256 = sha256(entry.attemptRaw);
    forged.historySha256 = sha256(JSON.stringify(forged.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
    assert.throws(() => copyFundingCampaignEvidenceBytes(encode(forged)), {
      code: change.startsWith('missing-') ? 'INVALID_FUNDING_SEGMENT_AUTHORITY_SCHEMA' : 'INVALID_FUNDING_REMAINING_PATH_BUDGET' });
  }
});

for (const version of [1, 2, 3]) test(`historical V${version} raw grant and timing contract stay unchanged`, async () => {
  const c = fundingFixture(2, version === 3 ? PROFILE_TTL480 : 'dao-budget-sc10-case-profile-v1');
  const grant = await c.grant({ format: `dao-budget-sc10-funding-segment-authority-v${version}`,
    ...(version === 2 ? { deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1',
      beforeClaimMs: 4000, beforePrivateMs: 3000, beforeSignMs: 2000, beforeDispatchMs: 1000 } } : {}) });
  const end = expires(grant);
  // Historical grants still sign below the new whole-path requirement.
  c.saved.onAttempt = async value => {
    if (value.phase === 'PRE_SIGN_PERSISTED_GATE') c.saved.now = end - (version === 3 ? 3000 : 120001);
  };
  assert.equal((await executeFundingSegment(grant)).confirmedPrefix, 2);
  assert.equal(JSON.parse(c.entries[0].journalBytes).authorityRaw, grant.authorityBytes.toString());
  assert.equal((await reconcileFundingCampaign(c.options)).status, 'PREFIX_K2_REVIEWABLE');
  assert.equal(c.saved.signs, 2); assert.equal(c.saved.sends, 2);
});

for (const [prefix, postSignWaves, lastSignedMs] of [[0, 146, 46699], [2, 182, 50077], [4, 228, 54393]])
  test(`clean partial prefix ${prefix + 1}: only a fresh explicit suffix grant reaches the original boundary`, async t => {
    structuralReceiptClock(t);
    const c = await fixture(prefix), old = await grantV4(c), end = expires(old), baseline = c.saved.signs;
    c.saved.onJournal = async value => {
      if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') c.saved.now = end;
    };
    await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(c.saved.sends, prefix + 1); assert.equal(c.saved.signs, baseline + 1);
    c.saved.onJournal = undefined;
    const proof = await reconcileFundingCampaign(c.options);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode); assert.equal(proof.confirmedPrefix, prefix + 1);
    assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
    c.saved.now = end + 1;
    await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    const fresh = await grantV4(c), authority = authorityOf(fresh);
    assert.equal(authority.fromPrefix, prefix + 1); assert.equal(authority.toPrefix, prefix + 2);
    assert.deepEqual(authority.remainingPathBudget.stages, [{ operationIndex: prefix + 1,
      postSignRpcWaves: postSignWaves, beforeNextSignRpcWaves: 0 }]);
    assert.equal(requiredFundingRemaining(authority, prefix + 1), 120000);
    assert.equal(requiredFundingRemaining(authority, prefix + 1, { phase: 'signed' }), lastSignedMs);
    assert.equal(requiredFundingRemaining(authority, prefix + 1, { phase: 'dispatch' }), 30000);
    const scheduler = createVirtualScheduler(), original = fresh.rpc, epoch = c.saved.now;
    let signAt, sendAt, signedGateAt, submissionGateAt;
    c.saved.onSign = async () => { signAt = scheduler.now; };
    c.saved.onAttempt = async value => {
      if (value.phase === 'SIGNED_PERSISTED_GATE') signedGateAt = scheduler.now;
      if (value.phase === 'SUBMISSION_GATE') submissionGateAt = scheduler.now;
    };
    assert.equal((await executeFundingSegment({ ...fresh, clock: () => epoch + scheduler.now,
      rpc: async (method, params) => {
        if (method === 'eth_sendRawTransaction') sendAt = scheduler.now;
        await scheduler.wait(1);
        return original(method, params);
      } })).confirmedPrefix, prefix + 2);
    assert.equal(sendAt - signAt, postSignWaves);
    assert.equal(submissionGateAt - signedGateAt, postSignWaves / 2);
    assert.equal(sendAt - submissionGateAt, postSignWaves / 2);
    assert.equal(c.saved.signs, baseline + 2); assert.equal(c.saved.sends, prefix + 2);
  });

for (const [prefix, [, , , firstMs]] of expected)
  test(`prefix ${prefix}: sustained assumed RPC/sign/write/inter-row costs fit the exact dispatch horizon once`, async t => {
    structuralReceiptClock(t);
    const c = await fixture(prefix), grant = await grantV4(c), scheduler = createVirtualScheduler(), original = grant.rpc;
    const epoch = c.saved.now, signs = [], sends = [];
    let delayed = false;
    c.saved.onJournal = async () => { await scheduler.wait(3000); };
    c.saved.onAttempt = async () => { await scheduler.wait(3000); };
    c.saved.onSign = async () => { signs.push(scheduler.now); await scheduler.wait(1000); };
    // Separate REVIEW assumptions, not measured bounds: HUMAN30s before entry,
    // then loader20s once. They advance original authority time but are already
    // elapsed at signing and therefore absent from the remaining-path formula.
    await scheduler.wait(30000);
    assert.ok(expires(grant) - (epoch + scheduler.now) >= 400000, 'modeled helper entry retains400s');
    c.saved.onLoad = async () => {
      assert.ok(expires(grant) - (epoch + scheduler.now) >= 300000, 'modeled private-loader entry retains300s');
      await scheduler.wait(20000);
    };
    const result = await executeFundingSegment({ ...grant, clock: () => epoch + scheduler.now,
      rpc: async (method, params) => {
        if (method === 'eth_sendRawTransaction') sends.push(scheduler.now);
        const interRow = method === 'eth_getTransactionReceipt' && sends.length === 1 && !delayed;
        if (interRow) delayed = true;
        await scheduler.wait(187.657 + (interRow ? 68000 : 0));
        return original(method, params);
      } });
    assert.equal(result.confirmedPrefix, prefix + 2);
    // Propagate every future capability floor, not just the final30s reserve.
    assert.equal(Math.max(Math.ceil(sends[1] - signs[0]) + 30000,
      Math.ceil(signs[1] - signs[0]) + 120000), firstMs);
  });

for (const prefix of [0, 2, 4]) for (const delta of [-1, 0, 1])
  test(`prefix ${prefix}: final dispatch retains strict historical30s floor (${delta})`, async () => {
    const c = await fixture(prefix), grant = await grantV4(c), baseline = c.saved.signs;
    c.saved.onAttempt = async value => {
      if (value.phase === 'SUBMISSION_GATE' && c.saved.sends === prefix + 1) c.saved.now = expires(grant) - 30000 - delta;
    };
    if (delta > 0) assert.equal((await executeFundingSegment(grant)).confirmedPrefix, prefix + 2);
    else await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
    assert.equal(c.saved.signs, baseline + 2); assert.equal(c.saved.sends, prefix + (delta > 0 ? 2 : 1));
  });

for (const boundary of ['private', 'sign', 'signed', 'dispatch', 'next-sign']) {
  test(`wall clock rollback at ${boundary} cannot renew remaining authority`, async () => {
    const c = await fixture(), grant = await grantV4(c), origin = c.saved.now;
    let changed = false;
    const rollback = () => { changed = true; c.saved.now = origin + 999; };
    // All samples remain inside createdAt/expiresAt. The old expiry comparison
    // alone would admit every signature and dispatch despite the backwards step.
    c.saved.now = origin + 1000;
    if (boundary === 'private') c.saved.onLoad = rollback;
    if (boundary === 'signed') c.saved.onSign = rollback;
    c.saved.onAttempt = async value => {
      if (boundary === 'sign' && value.phase === 'PRE_SIGN_PERSISTED_GATE') rollback();
      if (boundary === 'dispatch' && value.phase === 'SUBMISSION_GATE') rollback();
    };
    if (boundary === 'next-sign') c.saved.onJournal = async value => {
      if (value.records[0]?.status === 'CONFIRMED_K2') rollback();
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_CLOCK_ROLLBACK' });
    assert.equal(changed, true);
    assert.equal(c.saved.signs, ['private', 'sign'].includes(boundary) ? 0 : 1);
    assert.equal(c.saved.sends, boundary === 'next-sign' ? 1 : 0);
    if (['signed', 'dispatch'].includes(boundary)) {
      assert.match(JSON.parse(c.entries[0].journalBytes).records[0].transactionHash, /^0x[0-9a-f]{64}$/);
      assert.equal((await reconcileFundingCampaign(c.options)).status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
    }
    await assert.rejects(executeFundingSegment(grant));
    assert.equal(c.saved.sends, boundary === 'next-sign' ? 1 : 0);
  });
}

for (const elapsed of [480000, 480001]) for (const clock of [undefined, null]) {
  test(`production ${clock === null ? 'null' : 'default'} clock: monotonic elapsed ${elapsed}ms expires with a stalled wall`, async t => {
    const c = await fixture(), grant = await grantV4(c);
    let monotonic = 0;
    t.mock.method(Date, 'now', () => c.saved.now);
    t.mock.method(performance, 'now', () => monotonic);
    c.saved.onLoad = async () => { monotonic = elapsed; };
    await assert.rejects(executeFundingSegment({ ...grant, clock }), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(c.saved.loads, 1); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  });
}

test('production monotonic elapsed consumes remaining-path reserve without extending TTL', async t => {
  const c = await fixture(), grant = await grantV4(c);
  let monotonic = 0;
  t.mock.method(Date, 'now', () => c.saved.now);
  t.mock.method(performance, 'now', () => monotonic);
  c.saved.onLoad = async () => { monotonic = 480000 - 254475; };
  await assert.rejects(executeFundingSegment({ ...grant, clock: undefined }), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
  assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
});
