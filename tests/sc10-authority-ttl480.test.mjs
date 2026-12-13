import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeCaseStage, reconcileCaseStage, executeBootstrapSegment, reconcileBootstrapCampaign,
  executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes } from '../scripts/sc10_case_execution.mjs';
import { sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { PROFILE_TTL300, PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

// Public deterministic keys, synthetic RPC and memory-only persistence. No live authority or provider.
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });
const endOf = grant => Date.parse(JSON.parse(grant.authorityBytes).expiresAt);
const policy = () => ({ format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 4000,
  beforePrivateMs: 3000, beforeSignMs: 2000, beforeDispatchMs: 1000 });
function approve(grant, update) {
  const authorityBytes = encode({ ...JSON.parse(grant.authorityBytes), ...update });
  return { ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
}
function caseGrant(c, update = {}, extra = {}) {
  const p = c.profile, age = p.policy.ttlSeconds;
  const authorityBytes = encode({ format: age === 480 ? 'dao-budget-sc10-case-authority-v2' : 'dao-budget-sc10-case-authority-v1',
    caseId: p.caseId, profileSha256: c.options.approvedProfileSha256, accountsSha256: c.options.approvedAccountsSha256,
    deploymentSource: p.deploymentSource, helperSha: c.options.helperSha, owner: p.owner, stage: 'FUNDING', sessionId: 'synthetic-case',
    createdAt: new Date(c.saved.now).toISOString(), expiresAt: new Date(c.saved.now + age * 1000).toISOString(), maxAgeSeconds: age,
    feeCapWei: p.policy.feeCapWei, fundingOutflowCapWei: p.fundingOutflowCapWei, totalBudgetWei: p.totalBudgetWei,
    anchor: { number: '10', hash: '0x' + 'aa'.repeat(32) }, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER',
    prerequisiteJournalSha256: null, ...update });
  let claimed = false;
  return { ...c.options, stage: 'FUNDING', ...extra, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    reserveAttempt: async () => {
      assert.equal(claimed, false, 'a retained case attempt cannot be retried'); claimed = true;
      return async value => { c.saved.attempts.push(structuredClone(value)); await c.saved.onAttempt?.(value); };
    },
    reserveJournal: async () => async value => { c.saved.journals.push(structuredClone(value)); await c.saved.onJournal?.(value); } };
}
async function bootstrapCampaign(c, fundingKind = 'case') {
  let fundingJournalBytes;
  if (fundingKind === 'bundle') {
    await executeFundingSegment(await c.grant());
    const funding = await reconcileFundingCampaign(c.options);
    assert.equal(funding.status, 'COMPLETE_K2', funding.errorCode);
    fundingJournalBytes = encode(funding.fundingEvidence);
  } else fundingJournalBytes = encode(await executeCaseStage(caseGrant(c)));
  const entries = [], state = { active: false, claims: 0 };
  const options = { ...c.options, campaignId: 'synthetic-bootstrap-ttl', fundingJournalBytes,
    approvedFundingJournalSha256: sha256(fundingJournalBytes), bootstrapAudit: async ({ journal, confirmedPrefix }) => {
      assert.ok(Object.isFrozen(journal)); assert.equal(journal.records.length, confirmedPrefix);
      await c.saved.onAudit?.(); return { synthetic: true, confirmedPrefix };
    } };
  const binding = { caseId: c.profile.caseId, campaignId: options.campaignId, profileSha256: options.approvedProfileSha256,
    accountsSha256: options.approvedAccountsSha256, deploymentSource: c.profile.deploymentSource, helperSha: options.helperSha,
    deployer: c.accounts.deployer, fundingJournalSha256: options.approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
  options.store = {
    async readHistory() { assert.equal(state.active, false, 'unsealed claim HOLD'); return structuredClone(entries); },
    async claim(request) {
      assert.equal(state.active, false); state.active = true; state.claims++;
      const ordinal = entries.length, claim = { format: 'dao-budget-sc10-bootstrap-segment-claim-v1', ...binding, ordinal, ...request };
      const claimSha256 = sha256(JSON.stringify(claim) + '\n'); let journalBytes;
      return { ordinal, claimSha256,
        async persistAttempt(value) { c.saved.attempts.push(structuredClone(value)); await c.saved.onAttempt?.(value); },
        async persistJournal(value) { c.saved.journals.push(structuredClone(value)); await c.saved.onJournal?.(value); journalBytes = encode(value); },
        async finish() {
          assert.ok(journalBytes); const journalSha256 = sha256(journalBytes);
          entries.push({ claim, claimSha256, journalBytes, journalSha256,
            seal: { format: 'dao-budget-sc10-bootstrap-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256 } });
          state.active = false;
        } };
    }
  };
  async function grant(update = {}) {
    const proof = await reconcileBootstrapCampaign(options);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode);
    const base = JSON.parse(caseGrant(c).authorityBytes); delete base.prerequisiteJournalSha256;
    const authorityBytes = encode({ ...base, format: c.profile.policy.ttlSeconds === 480
      ? 'dao-budget-sc10-bootstrap-segment-authority-v2' : 'dao-budget-sc10-bootstrap-segment-authority-v1',
      stage: 'BOOTSTRAP', campaignId: options.campaignId, sixSignerTrust: 'CONFIRMED_BY_OWNER',
      fundingJournalSha256: options.approvedFundingJournalSha256, fromPrefix: proof.confirmedPrefix,
      toPrefix: [5, 10, 15, 17].find(end => end > proof.confirmedPrefix), historySha256: proof.historySha256,
      prefixProofSha256: proof.prefixProofSha256, ...update });
    return { ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
  }
  return { options, entries, state, grant };
}
async function prepare(kind, profileFormat = PROFILE_TTL480) {
  const c = fundingFixture(6, profileFormat);
  let grant, campaign;
  if (kind === 'case') grant = caseGrant(c);
  if (kind === 'funding') grant = await c.grant();
  if (kind === 'bootstrap') { campaign = await bootstrapCampaign(c); grant = await campaign.grant(); }
  const baseline = { loads: c.saved.loads, signs: c.saved.signs, sends: c.saved.sends };
  const run = options => ({ case: executeCaseStage, funding: executeFundingSegment, bootstrap: executeBootstrapSegment })[kind](options);
  const reconcile = async () => {
    if (kind === 'funding') return reconcileFundingCampaign(c.options);
    if (kind === 'bootstrap') return reconcileBootstrapCampaign(campaign.options);
    const journalBytes = encode(c.saved.journals.at(-1));
    return reconcileCaseStage({ ...grant, journalBytes, approvedJournalSha256: sha256(journalBytes) });
  };
  return { c, grant, campaign, baseline, run, reconcile };
}

for (const kind of ['case', 'funding', 'bootstrap']) {
  test(`${kind}: target authority executes beyond 300 seconds and retains its exact approved bytes`, async () => {
    const { c, grant, baseline, run, reconcile } = await prepare(kind);
    const raw = Buffer.concat([grant.authorityBytes, Buffer.from('\n ')]), digest = sha256(raw);
    const approved = { ...grant, authorityBytes: raw, approvedAuthoritySha256: digest };
    c.saved.now += 300001;
    const result = await run(approved);
    assert.equal(result.authorityRaw, raw.toString()); assert.equal(result.authoritySha256, digest);
    assert.equal(sha256(result.authorityRaw), digest); assert.equal(c.saved.sends - baseline.sends, kind === 'bootstrap' ? 5 : 6);
    c.saved.now = endOf(grant) + 1;
    const proof = await reconcile();
    assert.equal(proof.status, kind === 'bootstrap' ? 'PREFIX_K2_REVIEWABLE' : 'COMPLETE_K2', proof.errorCode);
    assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
  });

  test(`${kind}: version/profile alignment and version-bound maximum age reject before RPC/private`, async () => {
    const { c, grant, baseline, run } = await prepare(kind), initial = JSON.parse(grant.authorityBytes);
    const legacy = { case: 'dao-budget-sc10-case-authority-v1', funding: 'dao-budget-sc10-funding-segment-authority-v1',
      bootstrap: 'dao-budget-sc10-bootstrap-segment-authority-v1' }[kind];
    for (const [change, code] of [
      [{ maxAgeSeconds: 300 }, 'INVALID_AUTHORITY_TIME'], [{ maxAgeSeconds: 481 }, 'INVALID_AUTHORITY_TIME'],
      [{ maxAgeSeconds: '480' }, 'INVALID_AUTHORITY_TIME'],
      [{ expiresAt: new Date(Date.parse(initial.createdAt) + 480001).toISOString() }, 'INVALID_AUTHORITY_TIME'],
      [{ expiresAt: initial.createdAt }, 'INVALID_AUTHORITY_TIME'],
      [{ expiresAt: new Date(Date.parse(initial.createdAt) - 1).toISOString() }, 'INVALID_AUTHORITY_TIME'],
      [{ createdAt: initial.createdAt.replace('.000Z', 'Z') }, 'INVALID_AUTHORITY_TIME'],
      [{ format: legacy, ...(kind === 'funding' ? { deadlineAdmission: undefined } : {}) }, 'AUTHORITY_BINDING_MISMATCH'],
      [{ format: 'unknown-authority', ...(kind === 'funding' ? { deadlineAdmission: undefined } : {}) }, 'AUTHORITY_BINDING_MISMATCH']
    ]) {
      const rpcCount = c.saved.rpc.length;
      await assert.rejects(run(approve(grant, change)), { code });
      assert.equal(c.saved.rpc.length, rpcCount); assert.equal(c.saved.loads, baseline.loads);
      assert.equal(c.saved.signs, baseline.signs); assert.equal(c.saved.sends, baseline.sends);
    }
  });

  test(`${kind}: legacy approval is neither extended nor rehashed into a 480-second grant`, async () => {
    const { c, grant, baseline, run } = await prepare(kind, PROFILE_TTL300);
    const frozenRaw = Buffer.from(grant.authorityBytes), frozenHash = grant.approvedAuthoritySha256;
    c.saved.now = endOf(grant);
    await assert.rejects(run(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.now += 180000;
    await assert.rejects(run(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    await assert.rejects(run(approve(grant, { maxAgeSeconds: 480,
      expiresAt: new Date(endOf(grant) + 180000).toISOString() })), { code: 'INVALID_AUTHORITY_TIME' });
    const target = { case: 'dao-budget-sc10-case-authority-v2', funding: 'dao-budget-sc10-funding-segment-authority-v3',
      bootstrap: 'dao-budget-sc10-bootstrap-segment-authority-v2' }[kind];
    await assert.rejects(run(approve(grant, { format: target, maxAgeSeconds: 480,
      expiresAt: new Date(endOf(grant) + 180000).toISOString() })), { code: 'AUTHORITY_BINDING_MISMATCH' });
    const changed = approve(grant, { expiresAt: new Date(endOf(grant) + 1).toISOString() });
    await assert.rejects(run({ ...changed, approvedAuthoritySha256: frozenHash }), { code: 'AUTHORITY_SHA_MISMATCH' });
    assert.deepEqual(grant.authorityBytes, frozenRaw); assert.equal(sha256(frozenRaw), frozenHash);
    assert.equal(c.saved.loads, baseline.loads); assert.equal(c.saved.signs, baseline.signs); assert.equal(c.saved.sends, baseline.sends);
  });

  test(`${kind}: approved shorter expiry and exact target expiry are both exclusive`, async () => {
    const { c, grant, baseline, run } = await prepare(kind), created = Date.parse(JSON.parse(grant.authorityBytes).createdAt);
    const shorter = approve(grant, { expiresAt: new Date(created + 60000).toISOString() });
    c.saved.now = created + 60000;
    await assert.rejects(run(shorter), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.now = endOf(grant);
    await assert.rejects(run(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.now = created - 1;
    await assert.rejects(run(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(c.saved.loads, baseline.loads); assert.equal(c.saved.signs, baseline.signs); assert.equal(c.saved.sends, baseline.sends);
  });

  for (const boundary of ['public-rpc', 'private-persistence', 'private-rpc', 'private-callback', 'intent-persistence',
    'sign-rpc', 'signature', 'signed-persistence', 'dispatch-persistence', 'dispatch-rpc'])
    test(`${kind}: actual expiry across awaited ${boundary} blocks the next private/sign/send capability`, async () => {
      const { c, grant, baseline, run, reconcile } = await prepare(kind), end = endOf(grant); let phase;
      const expire = async () => { await Promise.resolve(); c.saved.now = end; };
      c.saved.onAttempt = async value => {
        phase = value.phase;
        if ((boundary === 'private-persistence' && phase === 'LOADING_SIGNER')
          || (boundary === 'dispatch-persistence' && phase === 'SUBMISSION_GATE')) await expire();
      };
      c.saved.onJournal = async value => {
        const status = value.records.at(-1)?.status;
        if ((boundary === 'intent-persistence' && status === 'AWAITING_SIGNER')
          || (boundary === 'signed-persistence' && status === 'SIGNED')) await expire();
      };
      c.saved.onRpc = async method => {
        if ((boundary === 'public-rpc' && method === 'eth_chainId')
          || (boundary === 'private-rpc' && phase === 'LOADING_SIGNER' && method === 'eth_chainId')
          || (boundary === 'sign-rpc' && phase === 'PRE_SIGN_PERSISTED_GATE' && method === 'eth_estimateGas')
          || (boundary === 'dispatch-rpc' && phase === 'SUBMISSION_GATE' && method === 'eth_estimateGas')) await expire();
      };
      if (boundary === 'private-callback') c.saved.onLoad = expire;
      if (boundary === 'signature') c.saved.onSign = expire;
      await assert.rejects(run(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
      assert.equal(c.saved.sends, baseline.sends);
      const signed = ['signature', 'signed-persistence', 'dispatch-persistence', 'dispatch-rpc'].includes(boundary);
      assert.equal(c.saved.signs - baseline.signs, signed ? 1 : 0);
      if (['public-rpc', 'private-persistence', 'private-rpc'].includes(boundary)) assert.equal(c.saved.loads, baseline.loads);
      if (signed) {
        const journal = c.saved.journals.at(-1), record = journal.records.at(-1);
        assert.equal(journal.status, 'FAIL_STOP'); assert.equal(record.status, 'SIGNED');
        assert.match(record.transactionHash, /^0x[0-9a-f]{64}$/);
        assert.equal(c.saved.attempts.at(-1).signedIdentityPersisted, true);
        assert.equal(c.saved.attempts.at(-1).submitAttempted, false);
        c.saved.onRpc = c.saved.onAttempt = c.saved.onJournal = c.saved.onSign = undefined;
        const proof = await reconcile();
        assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD', proof.errorCode);
        assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
        c.saved.now = end - 1;
        await assert.rejects(run(grant));
        assert.equal(c.saved.signs - baseline.signs, 1); assert.equal(c.saved.sends, baseline.sends);
      }
    });
}

test('profile versions reject a mismatched lifetime even with a fresh matching raw approval', () => {
  for (const [format, age] of [[PROFILE_TTL300, 480], [PROFILE_TTL480, 300]]) {
    const c = fundingFixture(6, format), profile = structuredClone(c.profile); profile.policy.ttlSeconds = age;
    const profileBytes = encode(profile);
    assert.throws(() => validateCaseProfile({ ...c.options, profileBytes, approvedProfileSha256: sha256(profileBytes) }));
  }
});

test('new funding V3 requires explicit admission with the unchanged strict schema and 300000-ms ceiling', async () => {
  const c = fundingFixture(6, PROFILE_TTL480), grant = await c.grant();
  const rpcCount = c.saved.rpc.length;
  await assert.rejects(executeFundingSegment(approve(grant, { deadlineAdmission: undefined })),
    { code: 'DEADLINE_ADMISSION_REQUIRED' });
  assert.equal(c.saved.rpc.length, rpcCount); assert.equal(c.state.claims, 0);
  assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  for (const value of [null, [], {}, { ...policy(), extra: 1 }, { ...policy(), beforeClaimMs: 300001 },
    { ...policy(), beforeDispatchMs: 0 }, { ...policy(), beforeDispatchMs: -1 }, { ...policy(), beforeDispatchMs: 1.5 },
    { ...policy(), beforeDispatchMs: '1' }, { ...policy(), beforeSignMs: 3500 }, { ...policy(), format: 'unknown' }]) {
    const count = c.saved.rpc.length;
    await assert.rejects(executeFundingSegment(approve(grant, { deadlineAdmission: value })), { code: 'INVALID_DEADLINE_ADMISSION' });
    assert.equal(c.saved.rpc.length, count); assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
  }
  const withPolicy = approve(grant, { deadlineAdmission: { ...policy(), beforeClaimMs: 300000 } });
  c.saved.now = endOf(grant) - 300000;
  await assert.rejects(executeFundingSegment(withPolicy), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
  assert.equal(c.state.claims, 0); assert.equal(c.saved.signs, 0);
  c.saved.now--;
  const result = await executeFundingSegment(withPolicy);
  assert.equal(result.status, 'FUNDING_K2'); assert.deepEqual(JSON.parse(result.authorityRaw).deadlineAdmission,
    JSON.parse(withPolicy.authorityBytes).deadlineAdmission);
});

test('new whole-case BOOTSTRAP consumes the exact TTL480 funding2/2/2 bundle with unchanged accounting', async () => {
  const c = fundingFixture(2, PROFILE_TTL480);
  for (const toPrefix of [2, 4, 6]) {
    const grant = await c.grant(), approved = JSON.parse(grant.authorityBytes);
    assert.equal(approved.fromPrefix, toPrefix - 2); assert.equal(approved.toPrefix, toPrefix);
    c.saved.now += 300001;
    const result = await executeFundingSegment(grant);
    assert.equal(result.confirmedPrefix, toPrefix);
    assert.equal(JSON.parse(result.authorityRaw).fundingOutflowCapWei, c.profile.fundingOutflowCapWei);
    assert.equal(JSON.parse(result.authorityRaw).totalBudgetWei, c.profile.totalBudgetWei);
  }
  const funding = await reconcileFundingCampaign(c.options);
  assert.equal(funding.status, 'COMPLETE_K2'); assert.equal(funding.fundingEvidence.history.length, 3);
  const prerequisiteJournalBytes = encode(funding.fundingEvidence), digest = sha256(prerequisiteJournalBytes);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(prerequisiteJournalBytes), prerequisiteJournalBytes);
  const options = caseGrant(c, { stage: 'BOOTSTRAP', sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: digest },
    { stage: 'BOOTSTRAP', prerequisiteJournalBytes, approvedPrerequisiteJournalSha256: digest, bootstrapAudit: async () => ({ synthetic: true }) });
  c.saved.now += 300001;
  const result = await executeCaseStage(options);
  assert.equal(result.status, 'BOOTSTRAP_K2'); assert.equal(result.records.length, 17);
  assert.equal(JSON.parse(result.authorityRaw).format, 'dao-budget-sc10-case-authority-v2');
  assert.equal(c.saved.sends, 23);
});

for (const profileFormat of [PROFILE_TTL300, PROFILE_TTL480])
  test(`${profileFormat}: retained funding bundles and bootstrap history stay readable after actual grant expiry`, async () => {
    const c = fundingFixture(6, profileFormat), grant = await c.grant();
    // The last authorized receipt is factual evidence, not permission for another signature.
    c.saved.onRpc = method => { if (method === 'eth_getTransactionReceipt' && c.saved.sends === 6) c.saved.now = endOf(grant); };
    const result = await executeFundingSegment(grant); assert.equal(result.status, 'FUNDING_K2');
    c.saved.onRpc = undefined;
    const proof = await reconcileFundingCampaign(c.options), bytes = encode(proof.fundingEvidence);
    assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode); assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
    const journal = JSON.parse(proof.fundingEvidence.history[0].journalRaw);
    assert.equal(journal.authorityRaw, grant.authorityBytes.toString()); assert.equal(journal.authoritySha256, grant.approvedAuthoritySha256);
    assert.equal(sha256(journal.authorityRaw), grant.approvedAuthoritySha256);
    // Feed the exported bytes to bootstrap's actual prerequisite consumer.
    const fresh = fundingFixture(6, profileFormat), campaign = await bootstrapCampaign(fresh, 'bundle');
    for (const end of [5, 10, 15, 17]) {
      const next = await campaign.grant(); fresh.saved.now += 300001 * (profileFormat === PROFILE_TTL480 ? 1 : 0);
      fresh.saved.onRpc = method => {
        if (method === 'eth_getTransactionReceipt' && fresh.saved.sends === 6 + end) fresh.saved.now = endOf(next);
      };
      const segment = await executeBootstrapSegment(next);
      assert.equal(segment.confirmedPrefix, end); assert.equal(segment.authorityRaw, next.authorityBytes.toString());
      assert.equal(segment.authoritySha256, next.approvedAuthoritySha256);
      fresh.saved.onRpc = undefined;
    }
    const final = await reconcileBootstrapCampaign(campaign.options);
    assert.equal(final.status, 'COMPLETE_K2', final.errorCode); assert.equal(final.canSend, false); assert.equal(final.canResume, false);
    assert.equal(fresh.saved.sends, 23); assert.equal(fresh.saved.signs, 23);
  });

test('new TTL480 admission rejects the last millisecond without extending or rewriting the approved expiry', async () => {
  const c = fundingFixture(6, PROFILE_TTL480), grant = await c.grant(), raw = Buffer.from(grant.authorityBytes);
  c.saved.now = endOf(grant) - 1;
  await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
  assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  assert.deepEqual(grant.authorityBytes, raw); assert.equal(sha256(raw), grant.approvedAuthoritySha256);
});

test('case journal intake revalidates the embedded version lifetime after all raw hashes are repaired', async () => {
  const c = fundingFixture(6, PROFILE_TTL480), grant = caseGrant(c), journal = structuredClone(await executeCaseStage(grant));
  const authority = JSON.parse(journal.authorityRaw); authority.maxAgeSeconds = 300;
  journal.authorityRaw = encode(authority).toString(); journal.authoritySha256 = sha256(journal.authorityRaw);
  const journalBytes = encode(journal);
  const result = await reconcileCaseStage({ ...grant, journalBytes, approvedJournalSha256: sha256(journalBytes) });
  assert.equal(result.status, 'BLOCKED'); assert.equal(result.errorCode, 'INVALID_AUTHORITY_TIME');
  assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(c.saved.sends, 6);
});

for (const defect of ['lifetime', 'deadline'])
test(`funding history and public bundle intake revalidate embedded ${defect}, not only repaired hashes`, async () => {
  const c = fundingFixture(6, PROFILE_TTL480); await executeFundingSegment(await c.grant({ deadlineAdmission: policy() }));
  const proof = await reconcileFundingCampaign(c.options), bundle = structuredClone(proof.fundingEvidence);
  const retained = c.entries[0], entry = bundle.history[0], journal = JSON.parse(entry.journalRaw);
  const authority = JSON.parse(journal.authorityRaw);
  const code = defect === 'lifetime' ? 'INVALID_AUTHORITY_TIME' : 'INVALID_DEADLINE_ADMISSION';
  if (defect === 'lifetime') authority.maxAgeSeconds = 300;
  else authority.deadlineAdmission.beforeDispatchMs = authority.deadlineAdmission.beforeSignMs + 1;
  journal.authorityRaw = encode(authority).toString(); journal.authoritySha256 = sha256(journal.authorityRaw);
  entry.claim.authoritySha256 = journal.authoritySha256; entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
  journal.claimSha256 = entry.claimSha256; entry.journalRaw = encode(journal).toString(); entry.journalSha256 = sha256(entry.journalRaw);
  const attempt = JSON.parse(entry.attemptRaw); attempt.authoritySha256 = journal.authoritySha256; attempt.claimSha256 = entry.claimSha256;
  entry.attemptRaw = encode(attempt).toString(); entry.attemptSha256 = sha256(entry.attemptRaw);
  Object.assign(entry.seal, { claimSha256: entry.claimSha256, journalSha256: entry.journalSha256, attemptSha256: entry.attemptSha256 });
  bundle.historySha256 = sha256(JSON.stringify(bundle.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  assert.throws(() => copyFundingCampaignEvidenceBytes(encode(bundle)), { code });
  Object.assign(retained, { claim: entry.claim, claimSha256: entry.claimSha256, journalBytes: Buffer.from(entry.journalRaw),
    journalSha256: entry.journalSha256, attemptBytes: Buffer.from(entry.attemptRaw), attemptSha256: entry.attemptSha256, seal: entry.seal });
  const result = await reconcileFundingCampaign(c.options);
  assert.equal(result.status, 'BLOCKED'); assert.equal(result.errorCode, code);
  assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(c.saved.sends, 6);
});

test('bootstrap history intake revalidates embedded version lifetime after repaired claim/seal hashes', async () => {
  const c = fundingFixture(6, PROFILE_TTL480), campaign = await bootstrapCampaign(c);
  await executeBootstrapSegment(await campaign.grant());
  const entry = campaign.entries[0], journal = JSON.parse(entry.journalBytes), authority = JSON.parse(journal.authorityRaw);
  authority.maxAgeSeconds = 300; journal.authorityRaw = encode(authority).toString(); journal.authoritySha256 = sha256(journal.authorityRaw);
  entry.claim.authoritySha256 = journal.authoritySha256; entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
  journal.claimSha256 = entry.claimSha256; entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes);
  Object.assign(entry.seal, { claimSha256: entry.claimSha256, journalSha256: entry.journalSha256 });
  const result = await reconcileBootstrapCampaign(campaign.options);
  assert.equal(result.status, 'BLOCKED'); assert.equal(result.errorCode, 'INVALID_AUTHORITY_TIME');
  assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(c.saved.sends, 11);
});

test('historical raw V3 without admission remains readable after expiry but never becomes a new execution grant', async () => {
  const c = fundingFixture(6, PROFILE_TTL480), grant = await c.grant();
  await executeFundingSegment(grant);
  const proof = await reconcileFundingCampaign(c.options), bundle = structuredClone(proof.fundingEvidence);
  const entry = bundle.history[0], journal = JSON.parse(entry.journalRaw), authority = JSON.parse(journal.authorityRaw);
  delete authority.deadlineAdmission;
  const historicalRaw = encode(authority).toString() + '\n ';
  journal.authorityRaw = historicalRaw; journal.authoritySha256 = sha256(historicalRaw);
  entry.claim.authoritySha256 = journal.authoritySha256; entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
  journal.claimSha256 = entry.claimSha256; entry.journalRaw = encode(journal).toString(); entry.journalSha256 = sha256(entry.journalRaw);
  const attempt = JSON.parse(entry.attemptRaw); attempt.authoritySha256 = journal.authoritySha256; attempt.claimSha256 = entry.claimSha256;
  entry.attemptRaw = encode(attempt).toString(); entry.attemptSha256 = sha256(entry.attemptRaw);
  Object.assign(entry.seal, { claimSha256: entry.claimSha256, journalSha256: entry.journalSha256, attemptSha256: entry.attemptSha256 });
  bundle.historySha256 = sha256(JSON.stringify(bundle.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  const bytes = encode(bundle);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
  Object.assign(c.entries[0], { claim: entry.claim, claimSha256: entry.claimSha256, journalBytes: Buffer.from(entry.journalRaw),
    journalSha256: entry.journalSha256, attemptBytes: Buffer.from(entry.attemptRaw), attemptSha256: entry.attemptSha256, seal: entry.seal });
  c.saved.now = endOf(grant) + 1;
  const historical = await reconcileFundingCampaign(c.options);
  assert.equal(historical.status, 'COMPLETE_K2', historical.errorCode);
  assert.equal(historical.canSign, false); assert.equal(historical.canSend, false); assert.equal(historical.canResume, false);
  assert.equal(JSON.parse(historical.fundingEvidence.history[0].journalRaw).authorityRaw, historicalRaw);
  const count = c.saved.rpc.length;
  await assert.rejects(executeFundingSegment({ ...grant, authorityBytes: Buffer.from(historicalRaw),
    approvedAuthoritySha256: sha256(historicalRaw) }), { code: 'DEADLINE_ADMISSION_REQUIRED' });
  assert.equal(c.saved.rpc.length, count); assert.equal(c.saved.signs, 6); assert.equal(c.saved.sends, 6);
});
