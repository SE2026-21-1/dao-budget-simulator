import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes,
  executeCaseStage, reconcileCaseStage, executeBootstrapSegment, reconcileBootstrapCampaign } from '../scripts/sc10_case_execution.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode, cap } from './helpers/sc10-funding-synthetic.mjs';

// Polling keeps its existing10ms limit, but advances on deterministic clock reads,
// not host CPU scheduling. Authority expiry uses each fixture's separate fake clock.
beforeEach(t => {
  let pollingTime = Date.parse('2026-12-05T10:00:00.000Z');
  t.mock.method(Date, 'now', () => pollingTime++);
});

async function complete(c) {
  while (c.saved.sends < 6) await executeFundingSegment(await c.grant());
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode); return proof;
}
function bootstrapOptions(c, proof) {
  const fundingJournalBytes = encode(proof.fundingEvidence);
  return { ...c.options, helperSha: '8'.repeat(40), campaignId: 'separate-bootstrap', fundingJournalBytes,
    approvedFundingJournalSha256: sha256(fundingJournalBytes), bootstrapAudit: async ({ confirmedPrefix }) => ({ synthetic: true, confirmedPrefix }),
    store: { readHistory: async () => [], claim: async () => { throw new Error('no grant, no claim'); } } };
}
function wholeBootstrapGrant(c, proof) {
  const bytes = encode(proof.fundingEvidence), digest = sha256(bytes), helperSha = '8'.repeat(40);
  const first = JSON.parse(JSON.parse(c.entries[0].journalBytes).authorityRaw);
  for (const key of ['campaignId', 'segmentSize', 'fromPrefix', 'toPrefix', 'historySha256', 'prefixProofSha256']) delete first[key];
  const authorityBytes = encode({ ...first, format: 'dao-budget-sc10-case-authority-v1', helperSha, stage: 'BOOTSTRAP',
    sessionId: 'separate-bootstrap-grant', createdAt: new Date(c.saved.now).toISOString(), expiresAt: new Date(c.saved.now + 300000).toISOString(),
    sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: digest });
  return { ...bootstrapOptions(c, proof), stage: 'BOOTSTRAP', authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    prerequisiteJournalBytes: bytes, approvedPrerequisiteJournalSha256: digest,
    reserveAttempt: async () => async value => { c.saved.attempts.push(structuredClone(value)); },
    reserveJournal: async () => async value => { c.saved.journals.push(structuredClone(value)); } };
}

for (const size of [2, 3, 6]) test(`funding ${size}-row boundaries retain original six identities, raw attempts and full-budget reserves`, async () => {
  const c = fundingFixture(size); let outflow = 0n;
  for (let end = size; end <= 6; end += size) {
    const grant = await c.grant(), result = await executeFundingSegment(grant);
    assert.equal(result.toPrefix, end); assert.equal(result.records.length, size);
    assert.equal(c.saved.sends, end, 'no automatic next segment');
    assert.equal(result.status, end === 6 ? 'FUNDING_K2' : 'SEGMENT_K2');
    const proof = await reconcileFundingCampaign(c.options);
    assert.equal(proof.confirmedPrefix, end); assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(proof.canResume, false);
    assert.ok(BigInt(proof.proof.accounting.fundingOutflowWei) > outflow); outflow = BigInt(proof.proof.accounting.fundingOutflowWei);
    assert.ok(outflow + BigInt(proof.proof.accounting.remainingFundingOutflowWei) <= BigInt(c.profile.fundingOutflowCapWei));
    assert.ok(BigInt(proof.proof.accounting.remainingReserveWei.deployer) > 0n);
    if (end < 6) assert.equal(proof.fundingEvidence, undefined);
    await assert.rejects(executeFundingSegment(grant), { code: 'HISTORY_SHA_MISMATCH' });
  }
  c.saved.rpc.length = 0; c.saved.quote = cap + 1n;
  const proof = await reconcileFundingCampaign(c.options), bytes = encode(proof.fundingEvidence);
  assert.equal(proof.status, 'COMPLETE_K2'); assert.equal(c.saved.rpc.includes('eth_gasPrice'), false);
  assert.equal(new Set(proof.records.map(record => record.transactionHash)).size, 6);
  assert.deepEqual(proof.records.map(record => record.unsigned.nonce), c.profile.funding.map(row => row.nonce));
  assert.equal(c.saved.signs, 6); assert.equal(c.saved.sends, 6); assert.equal(c.state.claims, 6 / size);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
  const backing = Buffer.concat([Buffer.from('bad'), bytes, Buffer.from('tail')]);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(new Uint8Array(backing.buffer, backing.byteOffset + 3, bytes.length)), bytes);
  for (const [index, entry] of proof.fundingEvidence.history.entries()) {
    assert.equal(entry.attemptRaw, c.entries[index].attemptBytes.toString());
    assert.equal(entry.seal.attemptSha256, sha256(entry.attemptRaw));
    assert.equal(JSON.parse(entry.attemptRaw).phase, 'COMPLETE');
    assert.equal(JSON.parse(entry.journalRaw).format, 'dao-budget-sc10-funding-segment-journal-v1');
  }
});

test('clean expiry at original row1 requires fresh authority and continues only to original boundary2', async () => {
  const c = fundingFixture(), old = await c.grant();
  c.saved.onJournal = value => { if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') c.saved.now += 300000; };
  await assert.rejects(executeFundingSegment(old), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  c.saved.onJournal = undefined;
  const proof = await reconcileFundingCampaign(c.options); assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 1);
  assert.equal(JSON.parse(c.entries[0].journalBytes).status, 'FAIL_STOP');
  await assert.rejects(executeFundingSegment(old));
  const next = await c.grant(); assert.equal(JSON.parse(next.authorityBytes).fromPrefix, 1); assert.equal(JSON.parse(next.authorityBytes).toPrefix, 2);
  await executeFundingSegment(next); assert.equal(c.saved.sends, 2); assert.equal(c.state.claims, 2);
});

test('post-LOADING_SIGNER durable write is followed by complete public and expiry gates before private callback', async () => {
  for (const drift of ['expiry', 'nonce', 'balance', 'code', 'quote', 'gas']) {
    const c = fundingFixture(), grant = await c.grant(); let armed = false;
    c.saved.onAttempt = value => {
      if (value.phase !== 'LOADING_SIGNER' || armed) return; armed = true;
      if (drift === 'expiry') c.saved.now += 300000;
      if (drift === 'nonce') c.nonces.deployer = '999';
      if (drift === 'balance') c.balances.deployer = '0';
      if (drift === 'quote') c.saved.quote = cap + 1n;
    };
    // The private-load gate itself must include the fee bound, not just the later signing gate.
    const rpc = grant.rpc;
    if (drift === 'code') grant.rpc = async (method, params) => armed && method === 'eth_getCode' ? '0x01' : rpc(method, params);
    if (drift === 'gas') grant.rpc = async (method, params) => armed && method === 'eth_estimateGas' ? '0xffffffff' : rpc(method, params);
    await assert.rejects(executeFundingSegment(grant), undefined, drift);
    assert.equal(c.saved.loads, 0, drift); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  }
});

test('expiry across intent/signature/signed persistence/send gates never dispatches a replacement', async () => {
  for (const boundary of ['intent', 'signature', 'signed', 'send', 'submitted']) {
    const c = fundingFixture(), grant = await c.grant();
    if (boundary === 'intent') c.saved.onJournal = value => { if (value.records.at(-1)?.status === 'AWAITING_SIGNER') c.saved.now += 300000; };
    if (boundary === 'signature') c.saved.onSign = () => { c.saved.now += 300000; };
    if (boundary === 'signed') c.saved.onJournal = value => { if (value.records.at(-1)?.status === 'SIGNED') c.saved.now += 300000; };
    if (boundary === 'send') c.saved.onAttempt = value => { if (value.phase === 'SUBMISSION_GATE') c.saved.now += 300000; };
    if (boundary === 'submitted') c.saved.onJournal = value => { if (value.records.at(-1)?.status === 'SUBMITTED') c.saved.now += 300000; };
    await assert.rejects(executeFundingSegment(grant), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.saved.onJournal = c.saved.onAttempt = c.saved.onSign = undefined;
    const proof = await reconcileFundingCampaign(c.options);
    assert.equal(proof.status, boundary === 'intent' ? 'SIGNING_UNKNOWN_HOLD' : boundary === 'submitted' ? 'PREFIX_K2_REVIEWABLE' : 'SIGNED_SUBMISSION_UNKNOWN_HOLD', boundary);
    assert.equal(c.saved.sends, boundary === 'submitted' ? 1 : 0); assert.equal(c.state.claims, 1);
  }
});

test('late final factual K2 completes a segment and all6 without any late sign/send or fee selection', async () => {
  for (const size of [2, 6]) {
    const c = fundingFixture(size), grant = await c.grant(), dispatch = [];
    c.saved.onRpc = method => {
      if (method === 'eth_sendRawTransaction') dispatch.push(c.saved.now);
      if (method === 'eth_getTransactionReceipt' && c.saved.sends === size) c.saved.now = Date.parse(JSON.parse(grant.authorityBytes).expiresAt);
    };
    const result = await executeFundingSegment(grant); assert.equal(result.confirmedPrefix, size);
    assert.ok(dispatch.every(time => time < c.saved.now)); assert.equal(c.saved.signs, size);
    c.saved.onRpc = undefined; c.saved.quote = cap + 1n; c.saved.rpc.length = 0;
    const proof = await reconcileFundingCampaign(c.options); assert.equal(proof.confirmedPrefix, size);
    assert.equal(c.saved.rpc.includes('eth_gasPrice'), false);
    if (size === 6) assert.ok(proof.fundingEvidence); else assert.equal(proof.fundingEvidence, undefined);
  }
});

test('a signature computed before a throwing callback remains a real signing-unknown HOLD with no resend', async () => {
  const c = fundingFixture(), grant = await c.grant();
  grant.loadSigner = async () => {
    c.saved.loads++;
    return async ({ from, ...request }) => {
      c.saved.signs++; assert.equal(from, c.accounts.deployer);
      await c.wallets.deployer.signTransaction(request);
      throw new Error('signature computed but callback response lost');
    };
  };
  await assert.rejects(executeFundingSegment(grant));
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'SIGNING_UNKNOWN_HOLD'); assert.equal(proof.confirmedPrefix, 0);
  assert.equal(c.saved.signs, 1); assert.equal(c.saved.sends, 0);
  assert.equal(JSON.parse(c.entries[0].attemptBytes).signAttempted, true);
  assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].signAttempted, true);
  await assert.rejects(executeFundingSegment(grant)); assert.equal(c.saved.signs, 1);
});

test('unknown, pending and included tails HOLD; accepted lost response joins only independent canonical K2 and is never resent', async () => {
  for (const mode of ['UNKNOWN', 'PENDING', 'INCLUDED', 'ACCEPTED_LOST']) {
    const c = fundingFixture(), grant = await c.grant(); c.saved.mode = mode;
    await assert.rejects(executeFundingSegment(grant));
    const proof = await reconcileFundingCampaign(c.options);
    assert.equal(proof.status, mode === 'UNKNOWN' ? 'SIGNED_SUBMISSION_UNKNOWN_HOLD' : mode === 'PENDING' ? 'PENDING_HOLD' : mode === 'INCLUDED' ? 'INCLUDED_NOT_K2_HOLD' : 'PREFIX_K2_REVIEWABLE', mode);
    assert.equal(c.saved.sends, 1); assert.equal(proof.fundingEvidence, undefined);
    if (mode === 'ACCEPTED_LOST') {
      assert.equal(proof.confirmedPrefix, 1); assert.equal(JSON.parse(c.entries[0].journalBytes).records[0].status, 'SIGNED');
      c.saved.mode = 'K2'; await executeFundingSegment(await c.grant()); assert.equal(c.saved.sends, 2);
      assert.equal(new Set([...c.transactions.keys()]).size, 2);
    } else await assert.rejects(executeFundingSegment(grant));
  }
});

test('actual persistence and one-shot sealing failures retain an unsealed HOLD, never fabricated empty evidence', async () => {
  for (const boundary of ['claim', 'attempt', 'journal', 'seal']) {
    const c = fundingFixture(), grant = await c.grant();
    const fail = () => { throw new Error('synthetic durable boundary failure'); };
    if (boundary === 'claim') c.saved.onClaim = fail;
    if (boundary === 'attempt') c.saved.onAttempt = fail;
    if (boundary === 'journal') c.saved.onJournal = fail;
    if (boundary === 'seal') c.saved.onFinish = fail;
    await assert.rejects(executeFundingSegment(grant));
    assert.equal(c.state.active, true); assert.equal(c.entries.length, 0);
    const proof = await reconcileFundingCampaign(c.options); assert.equal(proof.status, 'BLOCKED'); assert.equal(proof.fundingEvidence, undefined);
    assert.equal(c.state.finishes, boundary === 'seal' ? 1 : 0, 'failed seal is never retried');
    if (boundary !== 'seal') assert.equal(c.saved.loads, 0);
  }
});

test('concurrent claim and duplicate old grant cannot sign duplicate funding identities', async () => {
  const c = fundingFixture(), grant = await c.grant();
  const results = await Promise.allSettled([executeFundingSegment(grant), executeFundingSegment(grant)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(c.saved.sends, 2); assert.equal(c.state.claims, 1);
  await assert.rejects(executeFundingSegment(grant)); assert.equal(c.saved.sends, 2);
});

test('authority, schedule, budget, full profile and retained history cannot be substituted before a fresh claim', async () => {
  for (const update of [{ segmentSize: 3 }, { fromPrefix: 1 }, { toPrefix: 3 }, { totalBudgetWei: '1' }, { feeCapWei: '1' },
    { historySha256: '0'.repeat(64) }, { prefixProofSha256: '0'.repeat(64) }, { campaignId: 'other' }, { deploymentSource: '0'.repeat(40) },
    { helperSha: '0'.repeat(40) }, { maxAgeSeconds: 301 }, { unknown: true }]) {
    const c = fundingFixture(), grant = await c.grant(update); await assert.rejects(executeFundingSegment(grant));
    assert.equal(c.state.claims, 0); assert.equal(c.saved.loads, 0);
  }
  const c = fundingFixture(); await executeFundingSegment(await c.grant());
  for (const update of [{ segmentSize: 3 }, { campaignId: 'other' }, { helperSha: '0'.repeat(40) }, { approvedProfileSha256: '0'.repeat(64) }, { approvedAccountsSha256: '0'.repeat(64) }]) {
    assert.equal((await reconcileFundingCampaign({ ...c.options, ...update })).status, 'BLOCKED');
  }
});

test('original cumulative gross cap, remaining full30-row reserve, nonce and canonical receipts remain binding', async () => {
  for (const drift of ['receipt', 'reorg', 'nonce', 'balance', 'cap', 'attempt', 'missing-attempt', 'seal']) {
    const c = fundingFixture(); await executeFundingSegment(await c.grant());
    const hash = JSON.parse(c.entries[0].journalBytes).records[0].transactionHash;
    if (drift === 'receipt') c.receipts.set(hash, { ...c.receipts.get(hash), gasUsed: '0x5209' });
    if (drift === 'reorg') c.saved.reorg = true;
    if (drift === 'nonce') c.nonces.deployer = '99';
    if (drift === 'balance') c.balances.deployer = '0';
    if (drift === 'cap') c.rewrite(0, journal => { journal.records[0].unsigned.gasPriceWei = String(cap + 1n); });
    if (drift === 'attempt') c.rewrite(0, (_journal, attempt) => { attempt.signAttempted = false; });
    if (drift === 'missing-attempt') delete c.entries[0].attemptBytes;
    if (drift === 'seal') c.entries[0].seal.attemptSha256 = '0'.repeat(64);
    const sends = c.saved.sends; assert.equal((await reconcileFundingCampaign(c.options)).status, 'BLOCKED', drift);
    assert.equal(c.saved.sends, sends); assert.equal(c.saved.loads, 1);
  }
  const c = fundingFixture(); c.balances.deployer = c.profile.fundingOutflowCapWei;
  assert.equal((await reconcileFundingCampaign(c.options)).status, 'BLOCKED', 'a segment-only balance cannot reset full funding+bootstrap/demo reserve');
});

test('impossible private telemetry with empty records cannot manufacture a clean continuation prefix', async () => {
  const c = fundingFixture(), grant = await c.grant();
  c.saved.onRpc = method => { if (method === 'eth_estimateGas') throw new Error('before intent'); };
  await assert.rejects(executeFundingSegment(grant)); c.saved.onRpc = undefined;
  assert.equal((await reconcileFundingCampaign(c.options)).status, 'PREFIX_K2_REVIEWABLE');
  c.rewrite(0, (journal, attempt) => { attempt.signCapabilityEntered = true; attempt.signAttempted = true; journal.failure = structuredClone(attempt); });
  assert.equal((await reconcileFundingCampaign(c.options)).status, 'BLOCKED');
});

test('approval bytes and retained raw history are owned across asynchronous public/private gates', async () => {
  const c = fundingFixture(), grant = await c.grant(); let mutated = false;
  c.saved.onAttempt = () => { if (mutated) return; mutated = true; grant.profileBytes.fill(0); grant.accountsBytes.fill(0); grant.authorityBytes.fill(0); };
  const result = await executeFundingSegment(grant); assert.equal(result.confirmedPrefix, 2); assert.equal(c.saved.sends, 2);
  const retained = fundingFixture(); await executeFundingSegment(await retained.grant()); let altered = false;
  retained.saved.onRpc = () => {
    if (altered) return; altered = true;
    retained.entries[0].journalBytes.fill(0); retained.entries[0].attemptBytes.fill(0);
    retained.entries[0].claim.campaignId = 'mutated'; retained.entries[0].seal.attemptSha256 = '0'.repeat(64);
  };
  const proof = await reconcileFundingCampaign({ ...retained.options,
    store: { ...retained.options.store, readHistory: async () => retained.entries } });
  assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode); assert.equal(proof.confirmedPrefix, 2);
});

test('strict public bundle checker rejects duplicate/private/malformed raw evidence and never accepts a partial export', async () => {
  const c = fundingFixture(6), proof = await complete(c), original = proof.fundingEvidence;
  for (const change of [value => { value.privateKey = 'secret'; }, value => { value.history[0].seal.attemptIdentity = null; },
    value => { delete value.history[0].attemptRaw; }, value => { value.history[0].attemptRaw = '{"phase":1,"phase":2}'; },
    value => { value.history[0].journalRaw = value.history[0].journalRaw.replace('"records":', '"privateKey":"secret","records":'); },
    value => { value.history[0].attemptSha256 = '0'.repeat(64); }, value => { value.status = 'PREFIX_K2_REVIEWABLE'; },
    value => { value.history[0].claim.ordinal = 'private-key'; }]) {
    const value = structuredClone(original); change(value); assert.throws(() => copyFundingCampaignEvidenceBytes(encode(value)));
  }
  assert.throws(() => copyFundingCampaignEvidenceBytes(Buffer.from('{"format":1,"format":2}')), { code: 'DUPLICATE_PUBLIC_JSON_KEY' });
  assert.throws(() => copyFundingCampaignEvidenceBytes(Buffer.alloc(4 * 1024 * 1024 + 1)));
  // Rehashed private receipt fields are still not public schema, even with internally consistent seals.
  const value = structuredClone(original), entry = value.history[0], journal = JSON.parse(entry.journalRaw);
  journal.records[0].receipt.privateKey = 'secret'; entry.journalRaw = JSON.stringify(journal); entry.journalSha256 = sha256(entry.journalRaw);
  entry.seal.journalSha256 = entry.journalSha256; value.historySha256 = sha256(JSON.stringify(value.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  assert.throws(() => copyFundingCampaignEvidenceBytes(encode(value)), { code: 'INVALID_FUNDING_PUBLIC_RECEIPT' });
});

test('completed raw bundle is public proof only: fresh separate bootstrap authority and all6 fresh chain proofs remain mandatory', async () => {
  const c = fundingFixture(6), proof = await complete(c), options = bootstrapOptions(c, proof);
  const review = await reconcileBootstrapCampaign(options); assert.equal(review.status, 'PREFIX_K2_REVIEWABLE', review.errorCode);
  assert.equal(review.confirmedPrefix, 0); assert.equal(review.canSign, false);
  const loads = c.saved.loads;
  await assert.rejects(executeBootstrapSegment(options)); assert.equal(c.saved.loads, loads);
  const fundingAuthority = JSON.parse(JSON.parse(c.entries[0].journalBytes).authorityRaw), authorityBytes = encode(fundingAuthority);
  await assert.rejects(executeBootstrapSegment({ ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) }));
  assert.equal(c.saved.loads, loads);
  // A later bootstrap helper is independent of the historical funding helper.
  c.saved.now += 300000;
  const journal = await executeCaseStage(wholeBootstrapGrant(c, proof)); assert.equal(journal.status, 'BOOTSTRAP_K2');
  assert.equal(c.saved.sends, 23); assert.equal(c.saved.signs, 23);
  const journalBytes = encode(journal), reconciled = await reconcileCaseStage({ ...wholeBootstrapGrant(c, proof), journalBytes, approvedJournalSha256: sha256(journalBytes) });
  assert.equal(reconciled.status, 'COMPLETE_K2', reconciled.errorCode);
  const hash = proof.records[5].transactionHash;
  c.receipts.set(hash, { ...c.receipts.get(hash), status: '0x0' });
  const blocked = await reconcileCaseStage({ ...wholeBootstrapGrant(c, proof), journalBytes, approvedJournalSha256: sha256(journalBytes) });
  assert.equal(blocked.status, 'BLOCKED', 'completion status does not replace fresh funding receipt proof');
});

test('retained bootstrap segment consumes all6 raw funding histories only with its own fresh exact grant', async () => {
  const c = fundingFixture(), proof = await complete(c), options = bootstrapOptions(c, proof), history = [];
  const binding = { caseId: c.profile.caseId, campaignId: options.campaignId, profileSha256: c.options.approvedProfileSha256,
    accountsSha256: c.options.approvedAccountsSha256, deploymentSource: c.binding.deploymentSource, helperSha: options.helperSha,
    deployer: c.accounts.deployer, fundingJournalSha256: options.approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
  options.store = { readHistory: async () => structuredClone(history), claim: async request => {
    const ordinal = history.length, claim = { format: 'dao-budget-sc10-bootstrap-segment-claim-v1', ...binding, ordinal, ...request };
    const claimSha256 = sha256(JSON.stringify(claim) + '\n'); let journalBytes;
    return { ordinal, claimSha256,
      persistAttempt: async value => { c.saved.attempts.push(structuredClone(value)); },
      persistJournal: async value => { c.saved.journals.push(structuredClone(value)); journalBytes = encode(value); },
      finish: async () => { const journalSha256 = sha256(journalBytes); history.push({ claim, claimSha256, journalBytes, journalSha256,
        seal: { format: 'dao-budget-sc10-bootstrap-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256 } }); } };
  } };
  const review = await reconcileBootstrapCampaign(options); assert.equal(review.status, 'PREFIX_K2_REVIEWABLE', review.errorCode);
  const authority = JSON.parse(wholeBootstrapGrant(c, proof).authorityBytes); delete authority.prerequisiteJournalSha256;
  const authorityBytes = encode({ ...authority, format: 'dao-budget-sc10-bootstrap-segment-authority-v1', campaignId: options.campaignId,
    fundingJournalSha256: options.approvedFundingJournalSha256, fromPrefix: 0, toPrefix: 5,
    historySha256: review.historySha256, prefixProofSha256: review.prefixProofSha256 });
  const result = await executeBootstrapSegment({ ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) });
  assert.equal(result.status, 'SEGMENT_K2'); assert.equal(result.confirmedPrefix, 5); assert.equal(c.saved.sends, 11);
  assert.equal((await reconcileBootstrapCampaign(options)).confirmedPrefix, 5);
  assert.equal(JSON.parse(history[0].journalBytes).fundingJournalSha256, sha256(encode(proof.fundingEvidence)));
});

test('bundle bootstrap consumer rejects lowK2, source receipt drift, identity substitutions and missing actual attempts before signer', async () => {
  for (const drift of ['receipt', 'identity', 'signature', 'lowK2', 'attempt']) {
    const c = fundingFixture(6), proof = await complete(c), options = wholeBootstrapGrant(c, proof), hash = proof.records[0].transactionHash;
    if (drift === 'receipt') c.receipts.set(hash, { ...c.receipts.get(hash), gasUsed: '0x5209' });
    if (drift === 'identity') c.transactions.set(hash, { ...c.transactions.get(hash), value: '0x1' });
    if (drift === 'signature') c.transactions.set(hash, { ...c.transactions.get(hash), r: '0x' + '00'.repeat(32) });
    if (drift === 'lowK2') { const rpc = options.rpc; options.rpc = async (method, params) => method === 'eth_blockNumber' ? '0xd' : rpc(method, params); }
    if (drift === 'attempt') {
      const value = structuredClone(proof.fundingEvidence); delete value.history[0].attemptRaw;
      options.prerequisiteJournalBytes = encode(value); options.approvedPrerequisiteJournalSha256 = sha256(options.prerequisiteJournalBytes);
      const authority = JSON.parse(options.authorityBytes); authority.prerequisiteJournalSha256 = options.approvedPrerequisiteJournalSha256;
      options.authorityBytes = encode(authority); options.approvedAuthoritySha256 = sha256(options.authorityBytes);
    }
    const loads = c.saved.loads; await assert.rejects(executeCaseStage(options)); assert.equal(c.saved.loads, loads, drift); assert.equal(c.saved.sends, 6);
  }
});

test('a final accepted lost response exports only after fresh all6 K2 proof, retaining its actual SIGNED raw tail', async () => {
  const c = fundingFixture(6), grant = await c.grant();
  c.saved.onRpc = method => { if (method === 'eth_sendRawTransaction' && c.saved.sends === 5) c.saved.mode = 'ACCEPTED_LOST'; };
  await assert.rejects(executeFundingSegment(grant)); c.saved.onRpc = undefined;
  assert.equal(c.saved.sends, 6); assert.equal(c.saved.signs, 6);
  c.saved.quote = cap + 1n; c.saved.rpc.length = 0;
  const proof = await reconcileFundingCampaign(c.options);
  assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode); assert.equal(c.saved.rpc.includes('eth_gasPrice'), false);
  const entry = proof.fundingEvidence.history[0], journal = JSON.parse(entry.journalRaw), attempt = JSON.parse(entry.attemptRaw);
  assert.equal(journal.status, 'FAIL_STOP'); assert.equal(journal.records[5].status, 'SIGNED');
  assert.equal(journal.records[5].receipt, undefined); assert.equal(attempt.submitAttempted, true);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(encode(proof.fundingEvidence)), encode(proof.fundingEvidence));
  const bootstrap = await reconcileBootstrapCampaign(bootstrapOptions(c, proof));
  assert.equal(bootstrap.status, 'PREFIX_K2_REVIEWABLE', bootstrap.errorCode);
  await assert.rejects(executeFundingSegment(grant)); assert.equal(c.saved.sends, 6);
});

test('an empty funding prefix still binds Sepolia chain and genesis before it can be reviewed', async () => {
  for (const drift of ['chain', 'genesis']) {
    const c = fundingFixture(), rpc = c.options.rpc;
    const proof = await reconcileFundingCampaign({ ...c.options, rpc: async (method, params) => {
      if (drift === 'chain' && method === 'eth_chainId') return '0x1';
      if (drift === 'genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0') return { number: '0x0', hash: '0x' + '00'.repeat(32) };
      return rpc(method, params);
    } });
    assert.equal(proof.status, 'BLOCKED'); assert.equal(proof.errorCode, drift === 'chain' ? 'WRONG_CHAIN' : 'WRONG_GENESIS');
    assert.equal(c.saved.loads, 0); assert.equal(c.state.claims, 0);
  }
});

test('protocol-native receipt logs survive funding export and bootstrap proof without becoming a credit source', async () => {
  function nativeLogs(fixture, blockTimestamp) {
    fixture.saved.onRpc = (method, params) => {
      if (method !== 'eth_getTransactionReceipt') return;
      const receipt = fixture.receipts.get(params[0]), tx = fixture.transactions.get(params[0]);
      if (!receipt || receipt.logs.length || !fixture.profile.funding.some(row => row.to?.toLowerCase() === tx.to?.toLowerCase())) return;
      receipt.blockTimestamp = blockTimestamp;
      receipt.logs = [{
        address: '0xfffffffffffffffffffffffffffffffffffffffe',
        topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
          '0x' + tx.from.slice(2).toLowerCase().padStart(64, '0'), '0x' + tx.to.slice(2).toLowerCase().padStart(64, '0')],
        data: '0x' + BigInt(tx.value).toString(16).padStart(64, '0'), blockNumber: receipt.blockNumber,
        transactionHash: receipt.transactionHash, transactionIndex: receipt.transactionIndex, blockHash: receipt.blockHash,
        blockTimestamp: typeof blockTimestamp === 'number' ? '0x' + blockTimestamp.toString(16) : blockTimestamp,
        logIndex: receipt.transactionIndex, removed: false,
      }];
    };
  }
  const c = fundingFixture(2); nativeLogs(c, 1796530087);
  const proof = await complete(c), bytes = encode(proof.fundingEvidence);
  assert.equal(proof.records.length, 6); assert.ok(proof.records.every(record => record.receipt.logs.length === 1));
  assert.deepEqual(copyFundingCampaignEvidenceBytes(bytes), bytes);
  const consumer = bootstrapOptions(c, proof), prefix = await reconcileBootstrapCampaign(consumer);
  assert.equal(prefix.status, 'PREFIX_K2_REVIEWABLE', prefix.errorCode); assert.equal(prefix.confirmedPrefix, 0);
  const outflow = proof.records.reduce((sum, record, index) => sum + BigInt(c.profile.funding[index].valueWei)
    + BigInt(record.receipt.gasUsed) * BigInt(record.receipt.effectiveGasPrice), 0n);
  assert.equal(proof.proof.accounting.fundingOutflowWei, String(outflow), 'Funding value comes from exact original rows, never Transfer-looking logs');
  function changedBundle(change) {
    const bundle = structuredClone(proof.fundingEvidence), entry = bundle.history[0], journal = JSON.parse(entry.journalRaw);
    change(journal.records[0].receipt); entry.journalRaw = JSON.stringify(journal); entry.journalSha256 = sha256(entry.journalRaw);
    entry.seal.journalSha256 = entry.journalSha256;
    bundle.historySha256 = sha256(JSON.stringify(bundle.history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
    return encode(bundle);
  }
  for (const [mutate, code] of [[log => { log.privateKey = 'not-public-schema'; }, 'INVALID_FUNDING_PUBLIC_LOG'],
    [log => { log.removed = true; }, 'INVALID_FUNDING_PUBLIC_LOG'],
    [log => { log.blockNumber = '0x00'; }, 'NONCANONICAL_RPC_QUANTITY'],
    [log => { log.transactionHash = '0x' + 'dd'.repeat(32); }, 'INVALID_FUNDING_PUBLIC_LOG'],
    [log => { log.topics[0] = '0x01'; }, 'INVALID_FUNDING_PUBLIC_LOG'],
    [log => { log.data = '0x0'; }, 'INVALID_FUNDING_PUBLIC_LOG']]) {
    assert.throws(() => copyFundingCampaignEvidenceBytes(changedBundle(receipt => mutate(receipt.logs[0]))), { code });
  }
  for (const timestamp of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '0x00', {}, 'not-a-timestamp']) {
    assert.throws(() => copyFundingCampaignEvidenceBytes(changedBundle(receipt => { receipt.blockTimestamp = timestamp; })),
      { code: typeof timestamp === 'number' ? 'INVALID_FUNDING_PUBLIC_RECEIPT' : 'NONCANONICAL_RPC_QUANTITY' });
  }
  // A valid alternate representation needs its own actual history, not a rewritten seal/authority chain.
  const hexCase = fundingFixture(2); nativeLogs(hexCase, '0x6b14dfa7');
  const hexProof = await complete(hexCase), hexTimestamp = encode(hexProof.fundingEvidence);
  assert.deepEqual(copyFundingCampaignEvidenceBytes(hexTimestamp), hexTimestamp);
  const loads = c.saved.loads, signs = c.saved.signs, sends = c.saved.sends;
  const changedHash = proof.records[0].transactionHash, changedReceipt = structuredClone(c.receipts.get(changedHash));
  changedReceipt.logs[0].data = '0x99'; c.receipts.set(changedHash, changedReceipt);
  const drift = await reconcileBootstrapCampaign(consumer);
  assert.equal(drift.status, 'BLOCKED'); assert.equal(drift.errorCode, 'JOURNAL_RECEIPT_DRIFT'); assert.equal(drift.canSign, false);
  assert.equal(c.saved.loads, loads); assert.equal(c.saved.signs, signs); assert.equal(c.saved.sends, sends);
});
