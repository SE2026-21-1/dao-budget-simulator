import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes,
  executeCaseStage, executeBootstrapSegment } from '../scripts/sc10_case_execution.mjs';
import { PROFILE_TTL300, PROFILE_TTL480, PROFILE_TTL720, TARGET_AUTHORITY_TTL_SECONDS,
  profileLifetimeSeconds, authorityLifetimeSeconds } from '../scripts/sc10_authority_policy.mjs';
import { selectedFundingBudget, requiredFundingRemaining } from '../scripts/sc10_funding_budget.mjs';
import { sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

// Public deterministic keys, synthetic RPC and in-memory persistence only.
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });
const authorityOf = grant => JSON.parse(grant.authorityBytes);
const expires = grant => Date.parse(authorityOf(grant).expiresAt);
function approve(grant, authority) {
  const authorityBytes = encode(authority);
  return { ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
}
function readOnly(proof, status) {
  assert.equal(proof.status, status, proof.errorCode);
  assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
}
async function fixture(prefix = 0) {
  const c = fundingFixture(2, PROFILE_TTL720);
  while (c.saved.sends + 1 < prefix) await executeFundingSegment(await c.grant());
  if (c.saved.sends < prefix) {
    const old = await c.grant(), end = expires(old);
    c.saved.onJournal = async value => {
      if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') c.saved.now = end;
    };
    await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.onJournal = undefined;
    const proof = await reconcileFundingCampaign(c.options);
    readOnly(proof, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, prefix);
    c.saved.now = end + 1;
    await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  }
  return c;
}

test('candidate lifetimes are explicit and profile-bound without promoting whole-case or production defaults', () => {
  assert.equal(TARGET_AUTHORITY_TTL_SECONDS, 480);
  assert.equal(PROFILE_TTL720, 'dao-budget-sc10-case-profile-v3');
  assert.equal(profileLifetimeSeconds(PROFILE_TTL720), 720);
  assert.equal(authorityLifetimeSeconds('dao-budget-sc10-funding-segment-authority-v5'), 720);
  for (const [format, age] of [[PROFILE_TTL300, 300], [PROFILE_TTL480, 480], [PROFILE_TTL720, 720]]) {
    const c = fundingFixture(2, format);
    assert.equal(c.profile.policy.ttlSeconds, age);
    const profile = structuredClone(c.profile); profile.policy.ttlSeconds = age === 720 ? 480 : 720;
    const profileBytes = encode(profile);
    assert.throws(() => validateCaseProfile({ ...c.options, profileBytes, approvedProfileSha256: sha256(profileBytes) }));
  }
  assert.equal(authorityLifetimeSeconds('dao-budget-sc10-bootstrap-segment-authority-v2'), 480);
  assert.equal(authorityLifetimeSeconds('dao-budget-sc10-bootstrap-segment-authority-v3'), 720);
  assert.equal(authorityLifetimeSeconds('dao-budget-sc10-case-authority-v2'), 480);
  assert.equal(authorityLifetimeSeconds('dao-budget-sc10-case-authority-v3'), undefined);
});

for (const prefix of [0, 1, 2, 3, 4, 5]) {
  test(`candidate start ${prefix}: verified history and original boundary execute with unchanged budget and raw approval`, async () => {
    const c = await fixture(prefix), grant = await c.grant(), authority = authorityOf(grant);
    assert.equal(authority.format, 'dao-budget-sc10-funding-segment-authority-v5');
    assert.equal(authority.maxAgeSeconds, 720); assert.equal(expires(grant) - Date.parse(authority.createdAt), 720000);
    assert.equal(authority.fromPrefix, prefix); assert.equal(authority.toPrefix, (Math.floor(prefix / 2) + 1) * 2);
    assert.deepEqual(authority.remainingPathBudget, selectedFundingBudget(prefix, authority.toPrefix));
    assert.deepEqual(authority.deadlineAdmission, { format: 'dao-budget-sc10-deadline-admission-v1',
      beforeClaimMs: 300000, beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 });
    const raw = Buffer.concat([grant.authorityBytes, Buffer.from('\n ')]), digest = sha256(raw);
    // Dispatch may occur beyond the old480 lifetime, but only with V5's original expiry.
    c.saved.onSign = async () => {
      const index = c.saved.sends;
      c.saved.now = expires(grant) - requiredFundingRemaining(authority, index, { phase: 'signed' }) - 1;
    };
    const result = await executeFundingSegment({ ...grant, authorityBytes: raw, approvedAuthoritySha256: digest });
    assert.equal(result.confirmedPrefix, authority.toPrefix); assert.equal(c.saved.sends, authority.toPrefix);
    assert.equal(result.authorityRaw, raw.toString()); assert.equal(result.authoritySha256, digest);
    assert.ok(c.saved.now > Date.parse(authority.createdAt) + 480000);
    c.saved.onSign = undefined; c.saved.now = expires(grant) + 1;
    const proof = await reconcileFundingCampaign(c.options);
    readOnly(proof, authority.toPrefix === 6 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE');
    assert.equal(proof.confirmedPrefix, authority.toPrefix);
  });
  for (const delta of [-1, 0, 1]) test(`candidate start ${prefix}: remaining-path sign reserve is strict (${delta})`, async () => {
    const c = await fixture(prefix), grant = await c.grant(), authority = authorityOf(grant), baseline = c.saved.signs;
    c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE' && c.saved.signs === baseline)
        c.saved.now = expires(grant) - requiredFundingRemaining(authority, prefix) - delta;
    };
    if (delta > 0) assert.equal((await executeFundingSegment(grant)).confirmedPrefix, authority.toPrefix);
    else {
      await assert.rejects(executeFundingSegment(grant), { code: prefix % 2 ? 'INSUFFICIENT_AUTHORITY_MARGIN' : 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
      assert.equal(c.saved.signs, baseline); assert.equal(c.saved.sends, prefix);
    }
  });
}

for (const defect of ['v4-profilev3', 'v5-profilev2', 'v5-profilev1', 'lifetime480', 'lifetime721', 'extended-expiry',
  'missing-budget', 'missing-deadline', 'changed-budget', 'extra-budget', 'changed-sign-floor', 'changed-dispatch-floor',
  'changed-claim-floor', 'changed-private-floor', 'stale-raw', 'profile-hash', 'accounts-hash', 'helper-hash']) {
  test(`candidate rejects ${defect} before RPC, claim, or private access`, async () => {
    const format = defect === 'v5-profilev2' ? PROFILE_TTL480 : defect === 'v5-profilev1' ? PROFILE_TTL300 : PROFILE_TTL720;
    const c = fundingFixture(2, format), grant = await c.grant(), authority = authorityOf(grant);
    if (defect.startsWith('v5-profile')) Object.assign(authority, { format: 'dao-budget-sc10-funding-segment-authority-v5',
      maxAgeSeconds: 720, expiresAt: new Date(Date.parse(authority.createdAt) + 720000).toISOString(),
      deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 300000,
        beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 }, remainingPathBudget: selectedFundingBudget(0, 2) });
    if (defect === 'v4-profilev3') Object.assign(authority, { format: 'dao-budget-sc10-funding-segment-authority-v4',
      maxAgeSeconds: 480, expiresAt: new Date(Date.parse(authority.createdAt) + 480000).toISOString() });
    if (defect === 'lifetime480') authority.maxAgeSeconds = 480;
    if (defect === 'lifetime721') authority.maxAgeSeconds = 721;
    if (defect === 'extended-expiry') authority.expiresAt = new Date(expires(grant) + 1).toISOString();
    if (defect === 'missing-budget') delete authority.remainingPathBudget;
    if (defect === 'missing-deadline') delete authority.deadlineAdmission;
    if (defect === 'changed-budget') authority.remainingPathBudget.rpcWaveMicroseconds--;
    if (defect === 'extra-budget') authority.remainingPathBudget.override = true;
    const field = { 'changed-sign-floor': 'beforeSignMs', 'changed-dispatch-floor': 'beforeDispatchMs',
      'changed-claim-floor': 'beforeClaimMs', 'changed-private-floor': 'beforePrivateMs' }[defect];
    if (field) authority.deadlineAdmission[field]--;
    if (defect === 'stale-raw') authority.sessionId = 'unapproved-change';
    if (defect === 'profile-hash') authority.profileSha256 = '1'.repeat(64);
    if (defect === 'accounts-hash') authority.accountsSha256 = '2'.repeat(64);
    if (defect === 'helper-hash') authority.helperSha = '3'.repeat(40);
    const changed = approve(grant, authority), calls = c.saved.rpc.length;
    if (defect === 'stale-raw') changed.approvedAuthoritySha256 = grant.approvedAuthoritySha256;
    await assert.rejects(executeFundingSegment(changed));
    assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0);
    assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  });
}

for (const elapsed of [60000, 720000, 720001]) test(`candidate approved expiry is exclusive at ${elapsed}ms without refresh`, async () => {
  const c = await fixture(), grant = await c.grant(), authority = authorityOf(grant);
  if (elapsed === 60000) authority.expiresAt = new Date(c.saved.now + elapsed).toISOString();
  c.saved.now += elapsed;
  await assert.rejects(executeFundingSegment(approve(grant, authority)), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0); assert.equal(c.saved.sends, 0);
});

for (const boundary of ['public-rpc', 'claim', 'private-persistence', 'private-rpc', 'private-callback', 'intent', 'sign-rpc',
  'signature', 'signed-persistence', 'signed-attempt', 'dispatch-persistence', 'dispatch-rpc']) {
  test(`candidate expiry across awaited ${boundary} blocks the next capability`, async () => {
    const c = await fixture(), grant = await c.grant(), end = expires(grant); let phase, expired = false;
    const expire = async () => { await Promise.resolve(); c.saved.now = end; expired = true; };
    if (boundary === 'claim') c.saved.onClaim = expire;
    if (boundary === 'private-callback') c.saved.onLoad = expire;
    if (boundary === 'signature') c.saved.onSign = expire;
    c.saved.onAttempt = async value => {
      phase = value.phase;
      if ((boundary === 'private-persistence' && phase === 'LOADING_SIGNER')
        || (boundary === 'signed-attempt' && phase === 'SIGNED_PERSISTED_GATE')
        || (boundary === 'dispatch-persistence' && phase === 'SUBMISSION_GATE')) await expire();
    };
    c.saved.onJournal = async value => {
      if ((boundary === 'intent' && value.records.at(-1)?.status === 'AWAITING_SIGNER')
        || (boundary === 'signed-persistence' && value.records.at(-1)?.status === 'SIGNED')) await expire();
    };
    c.saved.onRpc = async method => {
      if ((boundary === 'public-rpc' && method === 'eth_chainId')
        || (boundary === 'private-rpc' && phase === 'LOADING_SIGNER' && method === 'eth_chainId')
        || (boundary === 'sign-rpc' && phase === 'PRE_SIGN_PERSISTED_GATE' && method === 'eth_estimateGas')
        || (boundary === 'dispatch-rpc' && phase === 'SUBMISSION_GATE' && method === 'eth_estimateGas')) await expire();
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(expired, true); assert.equal(c.saved.sends, 0);
    const signed = ['signature', 'signed-persistence', 'signed-attempt', 'dispatch-persistence', 'dispatch-rpc'].includes(boundary);
    assert.equal(c.saved.signs, signed ? 1 : 0);
    if (signed) {
      const identity = JSON.parse(c.entries[0].journalBytes).records[0].transactionHash;
      assert.match(identity, /^0x[0-9a-f]{64}$/);
      c.saved.onAttempt = c.saved.onJournal = c.saved.onRpc = c.saved.onSign = undefined;
      const proof = await reconcileFundingCampaign(c.options); readOnly(proof, 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
      await assert.rejects(executeFundingSegment(grant));
      const fresh = approve(grant, { ...authorityOf(grant), sessionId: 'fresh-but-not-permission',
        createdAt: new Date(c.saved.now).toISOString(), expiresAt: new Date(c.saved.now + 720000).toISOString(), historySha256: proof.historySha256 });
      await assert.rejects(executeFundingSegment(fresh), { code: 'PREFIX_NOT_AUTHORIZED' });
      assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0); assert.equal(c.state.claims, 1);
      assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].transactionHash, identity);
    }
  });
}

for (const boundary of ['private', 'sign', 'signed', 'dispatch', 'next-sign']) test(`candidate rejects monotonic rollback at ${boundary}`, async () => {
  const c = await fixture(), grant = await c.grant(), origin = c.saved.now; c.saved.now += 1000;
  const rollback = async () => { await Promise.resolve(); c.saved.now = origin + 999; };
  if (boundary === 'private') c.saved.onLoad = rollback;
  if (boundary === 'signed') c.saved.onSign = rollback;
  c.saved.onAttempt = async value => {
    if ((boundary === 'sign' && value.phase === 'PRE_SIGN_PERSISTED_GATE')
      || (boundary === 'dispatch' && value.phase === 'SUBMISSION_GATE')) await rollback();
  };
  if (boundary === 'next-sign') c.saved.onJournal = async value => {
    if (value.records[0]?.status === 'CONFIRMED_K2') await rollback();
  };
  await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_CLOCK_ROLLBACK' });
  assert.equal(c.saved.signs, ['private', 'sign'].includes(boundary) ? 0 : 1);
  assert.equal(c.saved.sends, boundary === 'next-sign' ? 1 : 0);
});

for (const elapsed of [720000, 720001]) test(`candidate production monotonic clock expires at ${elapsed}ms with stalled wall time`, async t => {
  const c = await fixture(), grant = await c.grant(); let monotonic = 0;
  t.mock.method(Date, 'now', () => c.saved.now); t.mock.method(performance, 'now', () => monotonic);
  c.saved.onLoad = async () => { monotonic = elapsed; };
  await assert.rejects(executeFundingSegment({ ...grant, clock: undefined }), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.saved.loads, 1); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
});

for (const mode of ['PENDING', 'INCLUDED']) test(`candidate receipt ${mode} timeout retains factual HOLD and never resends`, async () => {
  const c = await fixture(), grant = await c.grant(); c.saved.mode = mode;
  await assert.rejects(executeFundingSegment(grant), { code: 'CASE_OPERATION_FAILED' });
  const journal = JSON.parse(c.entries[0].journalBytes), identity = journal.records[0].transactionHash;
  assert.equal(journal.records[0].status, 'SUBMITTED'); assert.equal(journal.failure.submitAttempted, true);
  c.saved.now = expires(grant) + 1;
  readOnly(await reconcileFundingCampaign(c.options), mode === 'PENDING' ? 'PENDING_HOLD' : 'INCLUDED_NOT_K2_HOLD');
  await assert.rejects(executeFundingSegment(grant));
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 1);
  assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].transactionHash, identity);
});

test('candidate final factual receipt may arrive after expiry; exported history preserves original lifetimes', async () => {
  const c = await fixture(4), grant = await c.grant(), end = expires(grant);
  c.saved.onRpc = async method => { if (c.saved.sends === 6 && method === 'eth_getTransactionReceipt') c.saved.now = end + 1; };
  assert.equal((await executeFundingSegment(grant)).confirmedPrefix, 6);
  const proof = await reconcileFundingCampaign(c.options); readOnly(proof, 'COMPLETE_K2');
  const raw = encode(proof.fundingEvidence);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(raw), raw);
  for (const entry of proof.fundingEvidence.history) {
    const authority = JSON.parse(JSON.parse(entry.journalRaw).authorityRaw);
    assert.equal(authority.format, 'dao-budget-sc10-funding-segment-authority-v5'); assert.equal(authority.maxAgeSeconds, 720);
  }
  await assert.rejects(executeFundingSegment(grant)); assert.equal(c.saved.sends, 6);
});

for (const boundary of ['signature', 'signed-persistence', 'dispatch-rpc']) test(`candidate ${boundary} must re-admit the unchanged remaining path after await`, async () => {
  const c = await fixture(), grant = await c.grant(), authority = authorityOf(grant); let phase;
  const advance = async () => {
    await Promise.resolve();
    c.saved.now = expires(grant) - requiredFundingRemaining(authority, 0, { phase: boundary === 'dispatch-rpc' ? 'dispatch' : 'signed' });
  };
  if (boundary === 'signature') c.saved.onSign = advance;
  c.saved.onAttempt = async value => { phase = value.phase; };
  if (boundary === 'signed-persistence') c.saved.onJournal = async value => {
    if (value.records.at(-1)?.status === 'SIGNED') await advance();
  };
  if (boundary === 'dispatch-rpc') c.saved.onRpc = async () => { if (phase === 'SUBMISSION_GATE') await advance(); };
  await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_FUNDING_REMAINING_PATH' });
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0);
  readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
});

for (const delta of [-1, 0, 1]) test(`candidate final dispatch keeps the strict30s floor (${delta})`, async () => {
  const c = await fixture(), grant = await c.grant();
  c.saved.onAttempt = async value => {
    if (value.phase === 'SUBMISSION_GATE' && c.saved.sends === 1) c.saved.now = expires(grant) - 30000 - delta;
  };
  if (delta > 0) assert.equal((await executeFundingSegment(grant)).confirmedPrefix, 2);
  else {
    await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
    assert.equal(c.saved.sends, 1); assert.equal(c.saved.signs, 2);
    readOnly(await reconcileFundingCampaign(c.options), 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  }
});

test('candidate standalone recovery and retained history revalidate raw policy and lifetime despite repaired hashes', async () => {
  const c = await fixture(4); await executeFundingSegment(await c.grant());
  const proof = await reconcileFundingCampaign(c.options); readOnly(proof, 'COMPLETE_K2');
  for (const defect of ['stale-raw', 'lifetime', 'policy', 'budget', 'unknown-format']) {
    const bundle = structuredClone(proof.fundingEvidence), entry = bundle.history[0], journal = JSON.parse(entry.journalRaw);
    const authority = JSON.parse(journal.authorityRaw);
    const code = { 'stale-raw': 'AUTHORITY_SHA_MISMATCH', lifetime: 'INVALID_AUTHORITY_TIME',
      policy: 'INVALID_DEADLINE_ADMISSION', budget: 'INVALID_FUNDING_REMAINING_PATH_BUDGET',
      'unknown-format': 'AUTHORITY_BINDING_MISMATCH' }[defect];
    if (defect === 'lifetime') authority.maxAgeSeconds = 480;
    if (defect === 'policy') authority.deadlineAdmission.beforeSignMs--;
    if (defect === 'budget') authority.remainingPathBudget.rpcWaveMicroseconds--;
    if (defect === 'stale-raw') authority.sessionId = 'changed-without-raw-approval';
    if (defect === 'unknown-format') {
      authority.format = 'dao-budget-sc10-funding-segment-authority-v999';
      delete authority.deadlineAdmission; delete authority.remainingPathBudget;
    }
    journal.authorityRaw = encode(authority).toString();
    if (defect !== 'stale-raw') journal.authoritySha256 = sha256(journal.authorityRaw);
    entry.claim.authoritySha256 = journal.authoritySha256;
    entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n'); journal.claimSha256 = entry.claimSha256;
    entry.journalRaw = encode(journal).toString(); entry.journalSha256 = sha256(entry.journalRaw);
    const attempt = JSON.parse(entry.attemptRaw); attempt.authoritySha256 = journal.authoritySha256; attempt.claimSha256 = entry.claimSha256;
    entry.attemptRaw = encode(attempt).toString(); entry.attemptSha256 = sha256(entry.attemptRaw);
    Object.assign(entry.seal, { claimSha256: entry.claimSha256, journalSha256: entry.journalSha256, attemptSha256: entry.attemptSha256 });
    bundle.historySha256 = sha256(JSON.stringify(bundle.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
    assert.throws(() => copyFundingCampaignEvidenceBytes(encode(bundle)), { code });
    const history = structuredClone(c.entries);
    Object.assign(history[0], { claim: entry.claim, claimSha256: entry.claimSha256,
      journalBytes: Buffer.from(entry.journalRaw), journalSha256: entry.journalSha256,
      attemptBytes: Buffer.from(entry.attemptRaw), attemptSha256: entry.attemptSha256, seal: entry.seal });
    const recovered = await reconcileFundingCampaign({ ...c.options, store: { ...c.options.store, readHistory: async () => history } });
    readOnly(recovered, 'BLOCKED'); assert.equal(recovered.errorCode, code);
    assert.equal(c.saved.sends, 6);
  }
});

for (const kind of ['case', 'bootstrap']) test(`candidate profile cannot accidentally execute historical ${kind} authority`, async () => {
  const c = await fixture(), grant = await c.grant(), source = authorityOf(grant);
  const fields = ['caseId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha', 'owner', 'sessionId',
    'createdAt', 'expiresAt', 'maxAgeSeconds', 'feeCapWei', 'fundingOutflowCapWei', 'totalBudgetWei', 'anchor', 'custodyExclusiveUse', 'backup'];
  const authority = Object.fromEntries(fields.map(key => [key, source[key]]));
  authority.format = `dao-budget-sc10-${kind === 'case' ? 'case' : 'bootstrap-segment'}-authority-v2`;
  authority.maxAgeSeconds = 480; authority.expiresAt = new Date(c.saved.now + 480000).toISOString();
  const fundingJournalBytes = encode({}), approvedFundingJournalSha256 = sha256(fundingJournalBytes);
  if (kind === 'case') Object.assign(authority, { stage: 'FUNDING', prerequisiteJournalSha256: null });
  else Object.assign(authority, { stage: 'BOOTSTRAP', campaignId: c.options.campaignId, fundingJournalSha256: approvedFundingJournalSha256,
    sixSignerTrust: 'CONFIRMED_BY_OWNER', fromPrefix: 0, toPrefix: 5, historySha256: source.historySha256, prefixProofSha256: source.prefixProofSha256 });
  const calls = c.saved.rpc.length;
  await assert.rejects((kind === 'case' ? executeCaseStage : executeBootstrapSegment)({ ...approve(grant, authority), stage: authority.stage,
    fundingJournalBytes, approvedFundingJournalSha256, bootstrapAudit: async () => ({}) }), { code: 'AUTHORITY_BINDING_MISMATCH' });
  assert.equal(c.saved.rpc.length, calls); assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
});
