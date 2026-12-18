import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getCreateAddress, toQuantity } from 'ethers';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { copyFundingCampaignEvidenceBytes, executeFundingSegment, reconcileFundingCampaign,
  executeBootstrapSegment, reconcileBootstrapCampaign } from '../scripts/sc10_case_execution.mjs';
import { createSyntheticBootstrapContinuationStore } from '../scripts/sc10_case_journal.mjs';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { ALLOW_RPC_ENV, SOURCE_ROOT, buildSyntheticCase, createOwnedCaseFork } from './helpers/sc10-case-fork.mjs';
import { admitDurableSigned, encode, fundingCampaign, noAuthority, retainedSegmentFiles } from './helpers/sc10-funding-continuation-fork.mjs';

const ownedOptions = { skip: process.env[ALLOW_RPC_ENV] !== '1'
  ? `Requires ${ALLOW_RPC_ENV}=1; no fork or remote I/O by default` : false, timeout: 240000 };
const audit = request => auditCaseBootstrapPrefix({ ...request, root: SOURCE_ROOT });
const assertHeld = proof => {
  noAuthority(proof);
  assert.notEqual(proof.status, 'PREFIX_K2_REVIEWABLE');
  assert.notEqual(proof.status, 'COMPLETE_K2');
  assert.equal(proof.fundingEvidence, undefined, 'A held campaign cannot export completed funding');
};

async function bootstrapConsumer(fork, fixture, fundingJournalBytes, notBefore) {
  const directory = join(fork.directory, 'separate-bootstrap');
  await mkdir(directory, { mode: 0o700 });
  const helperSha = 'b'.repeat(40), campaignId = 'synthetic-separate-bootstrap';
  const approvedFundingJournalSha256 = sha256(fundingJournalBytes);
  const store = await createSyntheticBootstrapContinuationStore({ ledgerDirectory: join(directory, 'ledger'),
    caseId: fixture.profile.caseId, campaignId, profileSha256: fixture.context.profileSha256,
    accountsSha256: fixture.context.accountsSha256, deploymentSource: SOURCE, helperSha,
    deployer: fixture.accounts.deployer, fundingJournalSha256: approvedFundingJournalSha256,
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json', 'completed-funding-bundle.json']
      .map(file => join(fork.directory, file)) });
  const base = { ...fixture.approval, fundingJournalBytes, approvedFundingJournalSha256,
    helperSha, campaignId, store, rpc: fork.rpc, bootstrapAudit: audit };
  const proof = await reconcileBootstrapCampaign(base); noAuthority(proof);
  assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode); assert.equal(proof.confirmedPrefix, 0);
  let loads = 0, signs = 0, journal;
  const loadSigner = async () => {
    loads++;
    return async unsigned => { signs++; return fixture.wallets.deployer.signTransaction(unsigned); };
  };
  const before = fork.report.sends.length;
  await assert.rejects(executeBootstrapSegment({ ...base, loadSigner }));
  assert.equal(loads, 0); assert.equal(signs, 0); assert.equal(fork.report.sends.length, before);
  assert.deepEqual(await store.readHistory(), [], 'A funding bundle is evidence, never bootstrap authority');
  await fork.save('bootstrap-no-authority-prefix0.json', proof);
  // Reject corrupted public evidence before any bootstrap history exists, so the
  // negative cannot merely be an unrelated successor/store hash mismatch.
  for (const mutation of ['schedule', 'attempt']) {
    const badBundle = JSON.parse(fundingJournalBytes);
    if (mutation === 'schedule') badBundle.segmentSize = 3;
    else badBundle.history[0].attemptRaw += '\n';
    const badBytes = encode(badBundle);
    assert.throws(() => copyFundingCampaignEvidenceBytes(badBytes));
    const badConsumer = await reconcileBootstrapCampaign({ ...base, fundingJournalBytes: badBytes,
      approvedFundingJournalSha256: sha256(badBytes) });
    assertHeld(badConsumer);
    await assert.rejects(executeBootstrapSegment({ ...base, fundingJournalBytes: badBytes,
      approvedFundingJournalSha256: sha256(badBytes), loadSigner }));
    assert.equal(loads, 0); assert.equal(signs, 0); assert.equal(fork.report.sends.length, before);
    assert.deepEqual(await store.readHistory(), []);
    await fork.save(`funding-bundle-${mutation}-consumer-blocked.json`, badConsumer);
  }
  const now = Math.max(Date.now(), notBefore);
  const anchor = await fork.rpc('eth_getBlockByNumber', [toQuantity(BigInt(await fork.rpc('eth_blockNumber')) - 2n), false]);
  const authorityBytes = encode({ format: 'dao-budget-sc10-bootstrap-segment-authority-v1',
    caseId: fixture.profile.caseId, campaignId, profileSha256: fixture.context.profileSha256,
    accountsSha256: fixture.context.accountsSha256, deploymentSource: SOURCE, helperSha,
    owner: fixture.profile.owner, stage: 'BOOTSTRAP', sessionId: 'synthetic-fresh-bootstrap-only-prefix5',
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 300000).toISOString(), maxAgeSeconds: 300,
    feeCapWei: fixture.profile.policy.feeCapWei, fundingOutflowCapWei: fixture.profile.fundingOutflowCapWei,
    totalBudgetWei: fixture.profile.totalBudgetWei,
    anchor: { number: String(BigInt(anchor.number)), hash: anchor.hash }, custodyExclusiveUse: 'CONFIRMED_BY_OWNER',
    backup: 'CONFIRMED_BY_OWNER', sixSignerTrust: 'CONFIRMED_BY_OWNER', fundingJournalSha256: approvedFundingJournalSha256,
    fromPrefix: 0, toPrefix: 5, historySha256: proof.historySha256, prefixProofSha256: proof.prefixProofSha256 });
  const controlledStore = { ...store, claim: async request => {
    const lease = await store.claim(request);
    return { ...lease, persistJournal: async value => { await lease.persistJournal(value); journal = value; } };
  } };
  fork.beginScenario('separate-bootstrap-prefix0', signed => admitDurableSigned(journal, signed));
  const options = { ...base, store: controlledStore, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    clock: () => now, loadSigner, confirmationOptions: { pollMs: 1, timeoutMs: 10000 } };
  const result = await executeBootstrapSegment(options);
  assert.equal(result.status, 'SEGMENT_K2'); assert.equal(result.confirmedPrefix, 5);
  assert.equal(loads, 1); assert.equal(signs, 5); assert.equal(fork.report.sends.length - before, 5);
  const reconciled = await reconcileBootstrapCampaign(base); noAuthority(reconciled);
  assert.equal(reconciled.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(reconciled.confirmedPrefix, 5);
  const sourceProof = reconciled.proof.bootstrapProof;
  assert.equal(sourceProof.sourceCommit, SOURCE);
  assert.deepEqual(sourceProof.confirmedOperationIds, fixture.profile.bootstrap.slice(0, 5).map(row => row.id));
  assert.equal(sourceProof.sourceAuditApplicability, 'PREFIX_BEFORE_FULL_SOURCE_BOOTSTRAP_GATE');
  assert.equal(sourceProof.sourceAudits.length, 0, 'Full source role gate is not applicable at creation prefix5');
  assert.equal(sourceProof.createIdentities.length, 5);
  for (const creation of sourceProof.createIdentities) {
    assert.equal(creation.actual, creation.predicted);
    assert.equal(creation.predicted, getCreateAddress({ from: fixture.accounts.deployer, nonce: BigInt(creation.nonce) }));
    assert.notEqual(await fork.rpc('eth_getCode', [creation.actual, 'latest']), '0x');
  }
  assert.ok(sourceProof.receiptLinks.every(row => row.k2 === true));
  await assert.rejects(executeBootstrapSegment(options));
  assert.equal(signs, 5); assert.equal(loads, 1); assert.equal(fork.report.sends.length - before, 5,
    'A completed first bootstrap segment never dispatches a successor automatically');
  await fork.save('bootstrap-separate-fresh-authority.json', JSON.parse(authorityBytes));
  await fork.save('bootstrap-from-persisted-funding-prefix5.json', reconciled);
  return { base, authorityBytes };
}

async function closeOwnedFork(fork) {
  await fork.close();
  const pid = fork.report.initialOwnership.os.pid;
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, 'Owned Anvil child must be gone after teardown');
  await fork.save('owned-child-closed.json', { pid, closed: true, remoteMutations: fork.report.remoteMutations });
}

async function finishOwnedTest(fork, t, status) {
  await fork.verifyOwned();
  assert.equal(fork.report.remoteMutations, 0);
  assert.equal(new Set(fork.report.sends.map(row => `${row.scenario}:${row.hash}`)).size, fork.report.sends.length);
  assert.equal(t.signal.aborted, false, 'An expired test cannot publish PASS');
  fork.report.status = status;
}

test('funding continuation owned fork permission is explicit before any I/O', async () => {
  await assert.rejects(createOwnedCaseFork(), /allowRPCReadOnly/);
});

test('owned funding 2/2/2 retains six unique receipts and feeds only separately authorized bootstrap prefix5', ownedOptions, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true });
  t.diagnostic(`Owned funding continuation evidence: ${fork.directory}`);
  try {
    for (const method of ['eth_sendRawTransaction', 'eth_sendTransaction', 'anvil_setBalance', 'evm_mine', 'personal_unlockAccount']) {
      await fork.assertFirewallRejects(method);
    }
    const fixture = await buildSyntheticCase(fork), initial = await fork.snapshot();
    const run = await fundingCampaign(fork, fixture, 'complete-2-2-2');
    let forbiddenLoads = 0;
    await assert.rejects(executeFundingSegment({ ...run.base, loadSigner: async () => { forbiddenLoads++; } }));
    assert.equal(forbiddenLoads, 0); assert.deepEqual(await run.store.readHistory(), []); assert.equal(fork.report.sends.length, 0);
    const grants = [], grantHashes = [], originalCap = fixture.profile.fundingOutflowCapWei;
    const changedCap = await run.grant(undefined, { fundingOutflowCapWei: '1' });
    await assert.rejects(changedCap.execute());
    assert.equal(changedCap.stats.loads, 0); assert.equal(changedCap.stats.signs, 0);
    assert.deepEqual(await run.store.readHistory(), [], 'A segment cannot introduce its own smaller or larger gross cap');
    let complete;
    for (const end of [2, 4, 6]) {
      // A controlled clock, not faster mining, models finalization after the first grant expires.
      const grant = await run.grant(end === 2 ? 'expiry-final-receipt' : undefined);
      grants.push(grant); grantHashes.push(sha256(grant.authorityBytes));
      const authority = JSON.parse(grant.authorityBytes);
      assert.equal(authority.fundingOutflowCapWei, originalCap);
      assert.equal(authority.totalBudgetWei, fixture.profile.totalBudgetWei);
      assert.equal(authority.segmentSize, 2);
      const result = await grant.execute();
      assert.equal(result.status, end === 6 ? 'FUNDING_K2' : 'SEGMENT_K2');
      assert.equal(result.confirmedPrefix, end); assert.equal(grant.stats.signs, 2); assert.equal(grant.stats.sends, 2);
      assert.ok(grant.stats.signTimes.every(time => time < grant.expiresAt));
      assert.ok(grant.stats.sendTimes.every(time => time < grant.expiresAt));
      if (end === 2) assert.equal(grant.clock, grant.expiresAt, 'Late final receipt is factual evidence, not renewed dispatch authority');
      const proof = await run.reconcile(); noAuthority(proof);
      assert.equal(proof.status, end === 6 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, end);
      assert.equal(fork.report.sends.length, end, 'Only the newly granted exact boundary may execute');
      if (end < 6) assert.equal(proof.fundingEvidence, undefined);
      await fork.save(`funding-prefix-${end}.json`, proof);
      const loads = grant.stats.loads;
      await assert.rejects(grant.execute()); assert.equal(grant.stats.loads, loads); assert.equal(grant.stats.signs, 2);
      complete = proof;
    }
    assert.equal(new Set(grantHashes).size, 3, 'Every original boundary has a fresh exact grant');
    assert.equal(new Set(fork.report.sends.map(row => row.hash)).size, 6);
    assert.deepEqual(fork.report.sends.map(row => row.nonce), [0, 1, 2, 3, 4, 5]);
    const history = await run.store.readHistory(); assert.equal(history.length, 3);
    for (const [ordinal, entry] of history.entries()) {
      assert.equal(entry.claim.ordinal, ordinal); assert.equal(entry.claim.fromPrefix, ordinal * 2); assert.equal(entry.claim.toPrefix, ordinal * 2 + 2);
      assert.equal(entry.claim.authoritySha256, grantHashes[ordinal]);
      assert.equal(sha256(entry.journalBytes), entry.journalSha256); assert.equal(sha256(entry.attemptBytes), entry.attemptSha256);
      assert.equal(entry.seal.journalSha256, entry.journalSha256); assert.equal(entry.seal.attemptSha256, entry.attemptSha256);
      const journal = JSON.parse(entry.journalBytes);
      assert.equal(JSON.parse(journal.authorityRaw).fundingOutflowCapWei, originalCap);
      assert.equal(journal.records.length, 2); assert.ok(journal.records.every(row => row.status === 'CONFIRMED_K2'));
    }
    const head = BigInt(await fork.rpc('eth_blockNumber'));
    let actualOutflow = 0n;
    for (const [index, record] of complete.records.entries()) {
      const operation = fixture.profile.funding[index], receipt = await fork.rpc('eth_getTransactionReceipt', [record.transactionHash]);
      assert.equal(record.operationId, operation.id); assert.equal(record.unsigned.valueWei, operation.valueWei);
      assert.equal(record.unsigned.nonce, String(index)); assert.ok(head >= BigInt(receipt.blockNumber) + 2n);
      assert.deepEqual(record.receipt, receipt);
      actualOutflow += BigInt(operation.valueWei) + BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice);
    }
    assert.ok(actualOutflow <= BigInt(originalCap), 'One cumulative gross cap covers all six original rows');
    assert.ok(BigInt(await fork.rpc('eth_getBalance', [fixture.accounts.deployer, 'latest'])) >= BigInt(fixture.profile.reserveAfterFundingWei));
    const readOnlyComplete = await reconcileFundingCampaign({ ...run.base, rpc: (method, params) => {
      assert.ok(!['eth_gasPrice', 'eth_estimateGas', 'eth_sendRawTransaction'].includes(method), 'Complete reconciliation cannot select fees or dispatch');
      return fork.rpc(method, params);
    } });
    assert.equal(readOnlyComplete.status, 'COMPLETE_K2'); noAuthority(readOnlyComplete);
    assert.equal(complete.fundingEvidence.format, 'dao-budget-sc10-funding-campaign-evidence-v1');
    assert.equal(complete.fundingEvidence.status, 'COMPLETE_K2');
    assert.equal(complete.fundingEvidence.history.length, history.length);
    for (const [index, retained] of history.entries()) {
      const exported = complete.fundingEvidence.history[index];
      assert.deepEqual(exported.claim, retained.claim); assert.deepEqual(exported.seal, retained.seal);
      assert.equal(exported.claimSha256, retained.claimSha256);
      assert.equal(exported.journalRaw, Buffer.from(retained.journalBytes).toString('utf8'));
      assert.equal(exported.attemptRaw, Buffer.from(retained.attemptBytes).toString('utf8'));
      assert.equal(exported.journalSha256, retained.journalSha256);
      assert.equal(exported.attemptSha256, retained.attemptSha256);
    }
    await fork.save('completed-funding-bundle.json', complete.fundingEvidence);
    const persistedBytes = await readFile(join(fork.directory, 'completed-funding-bundle.json'));
    assert.deepEqual(Buffer.from(copyFundingCampaignEvidenceBytes(persistedBytes)), persistedBytes);
    const padded = Buffer.concat([Buffer.from('prefix:'), persistedBytes, Buffer.from(':suffix')]);
    const view = new Uint8Array(padded.buffer, padded.byteOffset + 7, persistedBytes.length);
    assert.deepEqual(Buffer.from(copyFundingCampaignEvidenceBytes(view)), persistedBytes, 'Export checks respect exact view bounds');
    await fork.save('funding-cumulative-accounting.json', { classification: 'SYNTHETIC_KNOWN_KEYS_OWNED_LOOPBACK_ONLY',
      actualOutflowWei: String(actualOutflow), immutableFundingOutflowCapWei: originalCap,
      reserveAfterFundingWei: fixture.profile.reserveAfterFundingWei, grantSha256s: grantHashes });
    const lastReceipt = complete.records.at(-1).receipt;
    const lowK2 = await reconcileFundingCampaign({ ...run.base, rpc: (method, params) => method === 'eth_blockNumber'
      ? toQuantity(BigInt(lastReceipt.blockNumber) + 1n) : fork.rpc(method, params) });
    assertHeld(lowK2); await fork.save('funding-low-k2-hold.json', lowK2);
    const drift = await reconcileFundingCampaign({ ...run.base, rpc: async (method, params) => {
      const result = await fork.rpc(method, params);
      return method === 'eth_getTransactionReceipt' && params[0] === complete.records[0].transactionHash
        ? { ...result, blockHash: '0x' + 'a'.repeat(64) } : result;
    } });
    assertHeld(drift); await fork.save('funding-receipt-drift-hold.json', drift);
    const bootstrap = await bootstrapConsumer(fork, fixture, persistedBytes, Math.max(...grants.map(grant => grant.expiresAt)) + 1);
    assert.notEqual(JSON.parse(bootstrap.authorityBytes).helperSha, complete.fundingEvidence.helperSha,
      'Funding history retains its own helper binding, independent of the later bootstrap grant');
    assert.equal(fork.report.sends.length, 11, 'No unchanged full seventeen-operation campaign rerun');
    assert.equal(await fork.revert(initial), true);
    const reorg = await run.reconcile(); assertHeld(reorg);
    await fork.save('funding-real-local-reorg-hold.json', reorg);
    await finishOwnedTest(fork, t, 'SYNTHETIC_FUNDING_222_AND_SEPARATE_BOOTSTRAP_PREFIX5_PASS_NOT_ACTUAL_N1_ACCEPTANCE');
  } catch (error) { fork.report.status = 'SYNTHETIC_FUNDING_CONTINUATION_FAILED'; fork.report.failure = error.stack; throw error; }
  finally { await closeOwnedFork(fork); }
});

test('owned funding faults retain real unsealed or ambiguous evidence and require fresh same-boundary grants', ownedOptions, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true });
  t.diagnostic(`Owned funding fault evidence: ${fork.directory}`);
  try {
    const fixture = await buildSyntheticCase(fork);
    for (const fault of ['hard-crash-after-claim', 'before-journal', 'expiry-loading-signer', 'signature-then-throw',
      'after-signed-persist', 'unknown-submission', 'lost-response', 'expiry-between-operations', 'hard-before-seal']) {
      const snapshot = await fork.snapshot();
      const run = await fundingCampaign(fork, fixture, `fault-${fault}`), grant = await run.grant(fault);
      let failure;
      await assert.rejects(grant.execute(), error => { failure = error; return true; });
      assert.ok(failure.failureEvidence); noAuthority(failure.failureEvidence);
      const proof = await run.reconcile(); noAuthority(proof);
      const reviewable = ['lost-response', 'expiry-between-operations', 'expiry-loading-signer'].includes(fault);
      if (reviewable) {
        assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', `${fault}: ${proof.errorCode}`);
        assert.equal(proof.confirmedPrefix, fault === 'expiry-loading-signer' ? 0 : 1);
      } else assertHeld(proof);
      if (['expiry-loading-signer', 'after-signed-persist', 'expiry-between-operations'].includes(fault)) {
        assert.equal(failure.code, 'AUTHORITY_EXPIRED_OR_FUTURE');
      }
      if (fault === 'signature-then-throw') {
        assert.equal(proof.status, 'SIGNING_UNKNOWN_HOLD');
        assert.equal(grant.attempt.signAttempted, true);
        assert.equal(grant.journal.records[0].transactionHash, undefined);
      }
      if (['after-signed-persist', 'unknown-submission'].includes(fault)) {
        assert.equal(proof.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
        assert.match(grant.journal.records[0].transactionHash, /^0x[0-9a-f]{64}$/);
      }
      if (fault === 'expiry-loading-signer') assert.equal(grant.attempt.signerLoadAttempted, true);
      if (['hard-crash-after-claim', 'before-journal', 'expiry-loading-signer'].includes(fault)) {
        assert.equal(grant.stats.loads, 0); assert.equal(grant.stats.signs, 0); assert.equal(grant.stats.sends, 0);
      }
      if (['after-signed-persist', 'unknown-submission', 'signature-then-throw'].includes(fault)) {
        assert.equal(grant.stats.signs, 1); assert.equal(grant.stats.sends, 0);
      }
      if (fault === 'lost-response') { assert.equal(grant.stats.submits, 1); assert.equal(grant.stats.sends, 1); }
      if (fault === 'lost-response') {
        assert.equal(grant.journal.records[0].status, 'SIGNED', 'The retained unknown response journal is never rewritten as a success');
        assert.equal(proof.records[0].status, 'CONFIRMED_K2', 'Only independent actual canonical receipt proof can join the prefix');
      }
      if (fault === 'hard-before-seal') { assert.equal(grant.stats.signs, 2); assert.equal(grant.stats.sends, 2); }
      const files = await retainedSegmentFiles(run);
      assert.equal(files.length, 1);
      assert.ok(files[0].names.includes('claim.json'));
      if (['hard-crash-after-claim', 'before-journal', 'hard-before-seal'].includes(fault)) {
        assert.equal(files[0].names.includes('seal.json'), false, 'A hard/unsealed failure cannot manufacture a seal');
        if (fault !== 'hard-before-seal') assert.equal(files[0].names.includes('journal.json'), false, 'Missing journals remain missing');
        if (fault === 'hard-crash-after-claim') assert.deepEqual(files[0].names, ['claim.json']);
        if (fault === 'hard-before-seal') {
          assert.equal(files[0].files['journal.json'].status, 'SEGMENT_K2');
          assert.equal(files[0].files['attempt.json'].phase, 'COMPLETE');
        }
      } else assert.ok(files[0].names.includes('seal.json'), 'Handled failures retain their real attempt/journal seal');
      const signs = grant.stats.signs, sends = grant.stats.sends, loads = grant.stats.loads;
      await assert.rejects(grant.execute());
      assert.equal(grant.stats.signs, signs); assert.equal(grant.stats.sends, sends); assert.equal(grant.stats.loads, loads);
      await fork.save(`funding-${fault}.json`, { classification: 'CONTROLLED_FAULT_FAKE_KEYS_OWNED_FORK_ONLY',
        stats: grant.stats, failure: failure.failureEvidence, proof, retainedFiles: files });
      if (['lost-response', 'expiry-between-operations'].includes(fault)) {
        const fresh = await run.grant();
        assert.equal(fresh.fromPrefix, 1); assert.equal(fresh.toPrefix, 2, 'A partial segment continues to its original boundary, not prefix3');
        assert.notEqual(sha256(fresh.authorityBytes), sha256(grant.authorityBytes));
        const resumed = await fresh.execute(); assert.equal(resumed.confirmedPrefix, 2);
        assert.equal(fresh.stats.signs, 1); assert.equal(fresh.stats.sends, 1, 'Already canonical funding is never resent');
        const after = await run.reconcile(); assert.equal(after.confirmedPrefix, 2); assert.equal(after.status, 'PREFIX_K2_REVIEWABLE'); noAuthority(after);
        assert.equal((await run.store.readHistory()).length, 2);
        await fork.save(`funding-${fault}-fresh-original-boundary2.json`, after);
      }
      assert.equal(await fork.revert(snapshot), true);
    }
    await finishOwnedTest(fork, t, 'SYNTHETIC_FUNDING_FAULT_RETENTION_PASS_NOT_ACTUAL_N1_ACCEPTANCE');
  } catch (error) { fork.report.status = 'SYNTHETIC_FUNDING_CONTINUATION_FAULT_FAILED'; fork.report.failure = error.stack; throw error; }
  finally { await closeOwnedFork(fork); }
});
