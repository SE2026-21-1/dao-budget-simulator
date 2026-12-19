import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes } from '../scripts/sc10_case_execution.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

// Fake-only thresholds, not selected/accepted production allowances.
const policy = () => ({ format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 4000,
  beforePrivateMs: 3000, beforeSignMs: 2000, beforeDispatchMs: 1000 });
const v2 = () => ({ format: 'dao-budget-sc10-funding-segment-authority-v2', deadlineAdmission: policy() });
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });
const expires = grant => Date.parse(JSON.parse(grant.authorityBytes).expiresAt);

for (const change of ['missing', 'extra', 'zero', 'negative', 'fractional', 'string', 'oversized', 'ascending', 'format'])
  test(`V2 rejects ${change} deadline policy before RPC/claim/private`, async () => {
    const c = fundingFixture(), update = v2();
    if (change === 'missing') delete update.deadlineAdmission;
    if (change === 'extra') update.deadlineAdmission.extra = 1;
    if (change === 'zero') update.deadlineAdmission.beforeDispatchMs = 0;
    if (change === 'negative') update.deadlineAdmission.beforeDispatchMs = -1;
    if (change === 'fractional') update.deadlineAdmission.beforeDispatchMs = 1.5;
    if (change === 'string') update.deadlineAdmission.beforeDispatchMs = '1';
    if (change === 'oversized') update.deadlineAdmission.beforeClaimMs = 300001;
    if (change === 'ascending') update.deadlineAdmission.beforeSignMs = 3500;
    if (change === 'format') update.deadlineAdmission.format = 'unversioned';
    const grant = await c.grant(update); c.saved.rpc.length = 0;
    await assert.rejects(executeFundingSegment(grant), { code: change === 'missing'
      ? 'INVALID_FUNDING_SEGMENT_AUTHORITY_SCHEMA' : 'INVALID_DEADLINE_ADMISSION' });
    assert.equal(c.saved.rpc.length, 0); assert.equal(c.state.claims, 0);
    assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  });

test('V1 cannot silently carry a V2 margin policy and old raw approval cannot approve changed V2 policy', async () => {
  const c = fundingFixture(), legacy = await c.grant({ deadlineAdmission: policy() });
  await assert.rejects(executeFundingSegment(legacy), { code: 'INVALID_FUNDING_SEGMENT_AUTHORITY_SCHEMA' });
  const grant = await c.grant(v2()), authority = JSON.parse(grant.authorityBytes);
  authority.deadlineAdmission.beforeDispatchMs = 999;
  await assert.rejects(executeFundingSegment({ ...grant, authorityBytes: encode(authority) }), { code: 'AUTHORITY_SHA_MISMATCH' });
  assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
});

for (const boundary of ['claim', 'private', 'sign', 'signed', 'dispatch'])
  test(`exact remaining margin at ${boundary} boundary fails closed without replacement`, async () => {
    const c = fundingFixture(), grant = await c.grant(v2()), end = expires(grant);
    if (boundary === 'claim') c.saved.now = end - policy().beforeClaimMs;
    if (boundary === 'private') c.saved.onAttempt = async value => {
      if (value.phase === 'LOADING_SIGNER') { await Promise.resolve(); c.saved.now = end - policy().beforePrivateMs; }
    };
    if (boundary === 'sign') c.saved.onAttempt = async value => {
      if (value.phase === 'PRE_SIGN_PERSISTED_GATE') { await Promise.resolve(); c.saved.now = end - policy().beforeSignMs; }
    };
    if (boundary === 'signed') c.saved.onSign = async () => { await Promise.resolve(); c.saved.now = end - policy().beforeDispatchMs; };
    if (boundary === 'dispatch') c.saved.onAttempt = async value => {
      if (value.phase === 'SUBMISSION_GATE') { await Promise.resolve(); c.saved.now = end - policy().beforeDispatchMs; }
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
    assert.equal(c.saved.sends, 0);
    assert.equal(c.saved.loads, ['claim', 'private'].includes(boundary) ? 0 : 1);
    assert.equal(c.saved.signs, ['signed', 'dispatch'].includes(boundary) ? 1 : 0);
    if (boundary === 'claim') { assert.equal(c.state.claims, 0); return; }
    assert.equal(c.state.claims, 1); assert.equal(c.state.active, false);
    assert.equal(c.saved.journals.at(-1).status, 'FAIL_STOP');
    if (['signed', 'dispatch'].includes(boundary)) {
      const record = c.saved.journals.at(-1).records.at(-1);
      assert.equal(record.status, 'SIGNED'); assert.match(record.transactionHash, /^0x[0-9a-f]{64}$/);
      assert.equal(c.saved.attempts.at(-1).signedIdentityPersisted, true);
      c.saved.onAttempt = c.saved.onSign = undefined;
      const proof = await reconcileFundingCampaign(c.options);
      assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD'); assert.equal(proof.canSend, false);
      await assert.rejects(executeFundingSegment(grant));
      assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0);
    }
  });

for (const boundary of ['preclaim-rpc', 'private-rpc', 'private-persist', 'sign-persist', 'signed-persist', 'dispatch-rpc'])
  test(`actual authority expiry across awaited ${boundary} is not replaced by a budget estimate`, async () => {
    const c = fundingFixture(), grant = await c.grant(v2()), end = expires(grant); let phase;
    c.saved.onAttempt = async value => {
      phase = value.phase;
      if ((boundary === 'private-persist' && phase === 'LOADING_SIGNER')
        || (boundary === 'sign-persist' && phase === 'PRE_SIGN_PERSISTED_GATE')) {
        await Promise.resolve(); c.saved.now = end;
      }
    };
    c.saved.onJournal = async value => {
      if (boundary === 'signed-persist' && value.records.at(-1)?.status === 'SIGNED') { await Promise.resolve(); c.saved.now = end; }
    };
    c.saved.onRpc = async method => {
      if ((boundary === 'preclaim-rpc' && method === 'eth_chainId')
        || (boundary === 'private-rpc' && phase === 'LOADING_SIGNER' && method === 'eth_chainId')
        || (boundary === 'dispatch-rpc' && phase === 'SUBMISSION_GATE' && method === 'eth_estimateGas')) {
        await Promise.resolve(); c.saved.now = end;
      }
    };
    await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    assert.equal(c.saved.sends, 0);
    if (boundary === 'preclaim-rpc') assert.equal(c.state.claims, 0);
    if (boundary.startsWith('private') || boundary === 'preclaim-rpc') assert.equal(c.saved.loads, 0);
    if (boundary === 'sign-persist') assert.equal(c.saved.signs, 0);
    if (boundary === 'signed-persist' || boundary === 'dispatch-rpc') {
      assert.equal(c.saved.signs, 1); assert.match(c.saved.journals.at(-1).records.at(-1).transactionHash, /^0x[0-9a-f]{64}$/);
    }
  });

test('margin is rechecked after awaited RPC even while authority itself remains unexpired', async () => {
  const c = fundingFixture(), grant = await c.grant(v2()), end = expires(grant); let phase;
  c.saved.onAttempt = value => { phase = value.phase; };
  c.saved.onRpc = async method => {
    if (phase === 'PRE_SIGN_PERSISTED_GATE' && method === 'eth_estimateGas') {
      await Promise.resolve(); c.saved.now = end - policy().beforeSignMs;
    }
  };
  await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
  assert.equal(c.saved.loads, 1); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
});

test('V2 raw authority, cumulative funding evidence and final factual post-expiry K2 retain existing semantics', async () => {
  const c = fundingFixture();
  for (let end = 2; end <= 6; end += 2) {
    const grant = await c.grant(v2());
    c.saved.onRpc = method => {
      if (method === 'eth_getTransactionReceipt' && c.saved.sends === end) c.saved.now = expires(grant);
    };
    const result = await executeFundingSegment(grant);
    assert.equal(result.confirmedPrefix, end); assert.equal(c.saved.sends, end);
    c.saved.onRpc = undefined;
    assert.deepEqual(JSON.parse(c.entries.at(-1).journalBytes).authorityRaw, grant.authorityBytes.toString());
  }
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode);
  assert.equal(c.saved.signs, 6); assert.equal(c.state.claims, 3); assert.equal(proof.canSend, false);
  const bytes = encode(proof.fundingEvidence); assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
  assert(BigInt(proof.proof.accounting.fundingOutflowWei) <= BigInt(c.profile.fundingOutflowCapWei));
  for (const entry of proof.fundingEvidence.history) {
    const journal = JSON.parse(entry.journalRaw);
    assert.equal(JSON.parse(journal.authorityRaw).format, 'dao-budget-sc10-funding-segment-authority-v2');
    assert.equal(entry.seal.journalSha256, sha256(entry.journalRaw));
    assert.equal(entry.seal.attemptSha256, sha256(entry.attemptRaw));
  }
});

// The selected TTL480 allowances are not inferred from the small fake V2 policy.
const selectedPolicy = () => ({ format: 'dao-budget-sc10-deadline-admission-v1', beforeClaimMs: 300000,
  beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 });

for (const prefix of [0, 2, 4]) for (const below of [0, 1])
  for (const boundary of ['claim', 'private', 'sign', 'signed', 'dispatch'])
    test(`TTL480 prefix ${prefix}: selected ${boundary} reserve ${below ? 'one ms below' : 'equality'} fails closed`, async () => {
      const c = fundingFixture(2, 'dao-budget-sc10-case-profile-v2');
      while (c.saved.sends < prefix) await executeFundingSegment(await c.grant());
      const grant = await c.grant({ deadlineAdmission: selectedPolicy() }), end = expires(grant);
      const baseline = { loads: c.saved.loads, signs: c.saved.signs, claims: c.state.claims };
      const field = { claim: 'beforeClaimMs', private: 'beforePrivateMs', sign: 'beforeSignMs',
        signed: 'beforeDispatchMs', dispatch: 'beforeDispatchMs' }[boundary];
      const advance = async () => { await Promise.resolve(); c.saved.now = end - selectedPolicy()[field] + below; };
      if (boundary === 'claim') await advance();
      if (boundary === 'signed') c.saved.onSign = advance;
      c.saved.onAttempt = async value => {
        if (value.phase === { private: 'LOADING_SIGNER', sign: 'PRE_SIGN_PERSISTED_GATE',
          dispatch: 'SUBMISSION_GATE' }[boundary]) await advance();
      };
      await assert.rejects(executeFundingSegment(grant), { code: 'INSUFFICIENT_AUTHORITY_MARGIN' });
      assert.equal(c.saved.sends, prefix);
      assert.equal(c.saved.loads - baseline.loads, ['claim', 'private'].includes(boundary) ? 0 : 1);
      assert.equal(c.saved.signs - baseline.signs, ['signed', 'dispatch'].includes(boundary) ? 1 : 0);
      assert.equal(c.state.claims - baseline.claims, boundary === 'claim' ? 0 : 1);
      if (boundary === 'claim') return;
      const entry = c.entries.at(-1), journal = JSON.parse(entry.journalBytes);
      assert.equal(journal.authorityRaw, grant.authorityBytes.toString());
      assert.equal(journal.authoritySha256, grant.approvedAuthoritySha256);
      assert.equal(journal.status, 'FAIL_STOP');
      c.saved.onAttempt = c.saved.onSign = undefined;
      const proof = await reconcileFundingCampaign(c.options);
      assert.equal(proof.confirmedPrefix, prefix);
      assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
      if (['signed', 'dispatch'].includes(boundary)) {
        assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD', proof.errorCode);
        const identity = journal.records[0].transactionHash;
        assert.match(identity, /^0x[0-9a-f]{64}$/);
        // Neither the original raw grant nor a newly reviewed history can
        // turn an offline signature into permission to sign/send a replacement.
        c.saved.now = end - 1;
        await assert.rejects(executeFundingSegment(grant));
        const freshBytes = encode({ ...JSON.parse(grant.authorityBytes), sessionId: 'new-review-not-resend',
          historySha256: proof.historySha256 });
        await assert.rejects(executeFundingSegment({ ...grant, authorityBytes: freshBytes,
          approvedAuthoritySha256: sha256(freshBytes) }), { code: 'PREFIX_NOT_AUTHORIZED' });
        assert.equal(JSON.parse(c.entries.at(-1).journalBytes).records[0].transactionHash, identity);
        assert.equal(c.saved.signs - baseline.signs, 1); assert.equal(c.saved.sends, prefix);
      } else assert.equal(proof.status, boundary === 'sign' ? 'SIGNING_UNKNOWN_HOLD' : 'PREFIX_K2_REVIEWABLE', proof.errorCode);
    });

test('recovered post-sign persistence retains matching identity/attempt evidence and restart cannot resend', async () => {
  const c = fundingFixture(2, 'dao-budget-sc10-case-profile-v2');
  const grant = await c.grant({ deadlineAdmission: selectedPolicy() }); let failed = false;
  c.saved.onJournal = async value => {
    if (!failed && value.records.at(-1)?.status === 'SIGNED') {
      failed = true; await Promise.resolve(); throw new Error('synthetic signed write acknowledgement lost');
    }
  };
  await assert.rejects(executeFundingSegment(grant), error => {
    assert.equal(error.failureEvidence.signedIdentityPersisted, true); return true;
  });
  const entry = c.entries[0], journal = JSON.parse(entry.journalBytes), attempt = JSON.parse(entry.attemptBytes);
  assert.equal(journal.status, 'FAIL_STOP'); assert.equal(journal.records[0].status, 'SIGNED');
  assert.equal(attempt.signedIdentityPersisted, true); assert.equal(attempt.submitAttempted, false);
  assert.deepEqual(journal.failure, attempt);
  assert.equal(entry.seal.journalSha256, sha256(entry.journalBytes));
  assert.equal(entry.seal.attemptSha256, sha256(entry.attemptBytes));
  c.saved.onJournal = undefined;
  const restarted = { ...c.options, store: { readHistory: () => c.options.store.readHistory(),
    claim: request => c.options.store.claim(request) } };
  const proof = await reconcileFundingCampaign(restarted);
  assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD', proof.errorCode);
  await assert.rejects(executeFundingSegment({ ...grant, store: restarted.store }));
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0); assert.equal(c.state.claims, 1);
});

test('failed post-sign failure-attempt persistence never seals mismatched evidence or permits restart', async () => {
  const c = fundingFixture(2, 'dao-budget-sc10-case-profile-v2');
  const grant = await c.grant({ deadlineAdmission: selectedPolicy() });
  c.saved.onSign = async () => { await Promise.resolve(); c.saved.now = expires(grant); };
  c.saved.onAttempt = async value => {
    if (value.format === 'dao-budget-sc10-case-failure-v1') throw new Error('synthetic failure-attempt write failed');
  };
  await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.saved.journals.at(-1).records[0].status, 'SIGNED');
  assert.match(c.saved.journals.at(-1).records[0].transactionHash, /^0x[0-9a-f]{64}$/);
  assert.equal(c.state.active, true); assert.equal(c.state.finishes, 0); assert.equal(c.entries.length, 0);
  c.saved.onSign = c.saved.onAttempt = undefined;
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'BLOCKED'); assert.equal(proof.canSign, false); assert.equal(proof.canSend, false);
  c.saved.now = expires(grant) - 1;
  await assert.rejects(executeFundingSegment(grant));
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0); assert.equal(c.state.claims, 1);
});

test('TTL480 expiry during the atomic claim retains the claim but cannot enter private capability or reuse the grant', async () => {
  const c = fundingFixture(2, 'dao-budget-sc10-case-profile-v2');
  const grant = await c.grant({ deadlineAdmission: selectedPolicy() }), end = expires(grant);
  c.saved.onClaim = async () => { await Promise.resolve(); c.saved.now = end; };
  await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.state.claims, 1); assert.equal(c.state.active, false);
  assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  const journal = JSON.parse(c.entries[0].journalBytes);
  assert.equal(journal.status, 'FAIL_STOP'); assert.deepEqual(journal.records, []);
  assert.equal(journal.authorityRaw, grant.authorityBytes.toString());
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode);
  assert.equal(proof.confirmedPrefix, 0); assert.equal(proof.canResume, false);
  c.saved.onClaim = undefined; c.saved.now = end - 1;
  await assert.rejects(executeFundingSegment(grant), { code: 'HISTORY_SHA_MISMATCH' });
  assert.equal(c.state.claims, 1); assert.equal(c.saved.loads, 0); assert.equal(c.saved.sends, 0);
});
