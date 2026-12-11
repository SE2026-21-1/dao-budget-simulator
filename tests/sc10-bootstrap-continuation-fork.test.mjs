import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { toQuantity } from 'ethers';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { executeCaseStage, executeBootstrapSegment, reconcileBootstrapCampaign } from '../scripts/sc10_case_execution.mjs';
import { createSyntheticCaseReservations, createSyntheticBootstrapContinuationStore } from '../scripts/sc10_case_journal.mjs';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { exportBootstrapManifest } from '../scripts/sc10_manifest_export.mjs';
import { ALLOW_RPC_ENV, SOURCE_ROOT, buildSyntheticCase, createOwnedCaseFork } from './helpers/sc10-case-fork.mjs';

const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const audit = input => auditCaseBootstrapPrefix({ ...input, root: SOURCE_ROOT });
const noAuthority = result => { assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(result.canResume, false); };
const helperSha = 'b'.repeat(40); // Explicit synthetic helper binding, never an actual execution approval.

async function fundingStage(fork, fixture, { expireAtLastReceipt = false } = {}) {
  const directory = join(fork.directory, 'initial-fake-funding');
  await mkdir(directory, { mode: 0o700 });
  const reservations = await createSyntheticCaseReservations({ ledgerDirectory: join(directory, 'ledger'), journalPath: join(directory, 'journal.json'),
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json'].map(name => join(fork.directory, name)),
    caseId: fixture.profile.caseId, profileSha256: fixture.context.profileSha256, deployer: fixture.accounts.deployer, stage: 'FUNDING' });
  const now = Date.now();
  let clock = now;
  const dispatchTimes = [];
  const anchor = await fork.rpc('eth_getBlockByNumber', [toQuantity(BigInt(await fork.rpc('eth_blockNumber')) - 2n), false]);
  const authorityBytes = encode({ format: 'dao-budget-sc10-case-authority-v1', caseId: fixture.profile.caseId,
    profileSha256: fixture.context.profileSha256, accountsSha256: fixture.context.accountsSha256, deploymentSource: SOURCE,
    helperSha, owner: fixture.profile.owner, stage: 'FUNDING', sessionId: 'synthetic-initial-funding', createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 300000).toISOString(), maxAgeSeconds: 300, feeCapWei: fixture.profile.policy.feeCapWei,
    fundingOutflowCapWei: fixture.profile.fundingOutflowCapWei, totalBudgetWei: fixture.profile.totalBudgetWei,
    anchor: { number: String(BigInt(anchor.number)), hash: anchor.hash }, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: null });
  let journal;
  fork.beginScenario('continuation-initial-funding', async signed => {
    const record = journal.records.at(-1); assert.equal(record.status, 'SIGNED'); assert.equal(record.transactionHash, signed.hash);
    assert.equal(record.unsigned.nonce, String(signed.nonce));
  });
  const funded = await executeCaseStage({ ...fixture.approval, ...reservations, stage: 'FUNDING', helperSha, authorityBytes,
    approvedAuthoritySha256: sha256(authorityBytes), clock: () => clock,
    rpc: async (method, params = []) => {
      if (method === 'eth_sendRawTransaction') dispatchTimes.push(clock);
      if (expireAtLastReceipt && method === 'eth_getTransactionReceipt' && dispatchTimes.length === 6) clock = now + 300000;
      return fork.rpc(method, params);
    },
    reserveJournal: async () => { const persist = await reservations.reserveJournal(); return async value => { await persist(value); journal = value; }; },
    loadSigner: async () => unsigned => fixture.wallets.deployer.signTransaction(unsigned), confirmationOptions: { pollMs: 1, timeoutMs: 10000 } });
  if (expireAtLastReceipt) {
    assert.equal(clock, now + 300000); assert.equal(dispatchTimes.length, 6);
    assert.ok(dispatchTimes.every(time => time < now + 300000));
    assert.deepEqual(JSON.parse(await readFile(join(directory, 'journal.json'))), funded);
    await fork.save('F85-expired-funding-dispatch-proof.json', {
      classification: 'SYNTHETIC_CLOCK_FAKE_KEYS_LOCAL_FORK_ONLY', expiresAt: now + 300000,
      finalizedAt: clock, dispatchTimes, status: funded.status, count: funded.records.length });
  }
  return funded;
}

async function campaign(fork, fixture, funded, name, { grantStartAt = 0 } = {}) {
  const directory = join(fork.directory, name); await mkdir(directory, { mode: 0o700 });
  const fundingJournalBytes = encode(funded), approvedFundingJournalSha256 = sha256(fundingJournalBytes);
  const campaignId = `synthetic-${name}`;
  const store = await createSyntheticBootstrapContinuationStore({ ledgerDirectory: join(directory, 'ledger'),
    caseId: fixture.profile.caseId, profileSha256: fixture.context.profileSha256, accountsSha256: fixture.context.accountsSha256,
    deploymentSource: SOURCE, helperSha, deployer: fixture.accounts.deployer, campaignId, fundingJournalSha256: approvedFundingJournalSha256,
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json'].map(file => join(fork.directory, file)) });
  const base = { ...fixture.approval, fundingJournalBytes, approvedFundingJournalSha256, helperSha, campaignId, store, rpc: fork.rpc, bootstrapAudit: audit };
  let clock, stats, latestJournal, latestAttempt;
  async function grant(fault, supplied = {}) {
    const proof = await reconcileBootstrapCampaign(base); noAuthority(proof);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', `Fresh prefix proof: ${proof.errorCode}`);
    const fromPrefix = proof.confirmedPrefix, toPrefix = [5, 10, 15, 17].find(end => end > fromPrefix);
    const now = Math.max(Date.now(), grantStartAt); clock = now; stats = { loads: 0, signs: 0, sends: 0 }; latestJournal = undefined; latestAttempt = undefined;
    const anchor = await fork.rpc('eth_getBlockByNumber', [toQuantity(BigInt(await fork.rpc('eth_blockNumber')) - 2n), false]);
    const authorityBytes = encode({ format: 'dao-budget-sc10-bootstrap-segment-authority-v1', caseId: fixture.profile.caseId, campaignId,
      profileSha256: fixture.context.profileSha256, accountsSha256: fixture.context.accountsSha256, deploymentSource: SOURCE, helperSha,
      owner: fixture.profile.owner, stage: 'BOOTSTRAP', sessionId: `synthetic-${name}-${fromPrefix}-${now}`, createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 300000).toISOString(), maxAgeSeconds: 300, feeCapWei: fixture.profile.policy.feeCapWei,
      fundingOutflowCapWei: fixture.profile.fundingOutflowCapWei, totalBudgetWei: fixture.profile.totalBudgetWei,
      anchor: { number: String(BigInt(anchor.number)), hash: anchor.hash }, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER',
      sixSignerTrust: 'CONFIRMED_BY_OWNER', fundingJournalSha256: approvedFundingJournalSha256,
      fromPrefix, toPrefix, historySha256: proof.historySha256, prefixProofSha256: proof.prefixProofSha256, ...supplied });
    let injected = false;
    const controlledStore = { ...store, claim: async input => {
      const lease = await store.claim(input);
      if (fault === 'hard-crash-after-claim') throw new Error('SIMULATED_PROCESS_STOP_AFTER_DURABLE_CLAIM');
      return { ...lease,
        persistAttempt: async value => { await lease.persistAttempt(value); latestAttempt = value; },
        persistJournal: async value => {
          if (fault === 'before-journal') throw new Error('SIMULATED_JOURNAL_WRITE_FAILURE');
          await lease.persistJournal(value); latestJournal = value;
          const confirmed = value.records.filter(row => row.status === 'CONFIRMED_K2').length;
          if (fault === 'expiry-between-operations' && confirmed === 2 && !injected) { injected = true; clock = now + 300001; }
          if (fault === 'after-signed-persist' && value.records.at(-1)?.status === 'SIGNED') clock = now + 300001;
        } };
    } };
    fork.beginScenario(`${name}-prefix-${fromPrefix}`, async signed => {
      const durable = latestJournal?.records.at(-1); assert.equal(durable?.status, 'SIGNED'); assert.equal(durable.transactionHash, signed.hash);
      assert.equal(durable.unsigned.nonce, String(signed.nonce)); assert.equal(durable.unsigned.gasPriceWei, String(signed.gasPrice));
      assert.equal(durable.unsigned.gasLimit, String(signed.gasLimit)); assert.equal(durable.unsigned.data, signed.data);
      assert.equal(durable.unsigned.from, signed.from); assert.equal(durable.unsigned.valueWei, String(signed.value));
    });
    const options = { ...base, store: controlledStore, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes), clock: () => clock,
      confirmationOptions: { pollMs: 1, timeoutMs: 10000 },
      rpc: async (method, params = []) => {
        if (method === 'eth_sendRawTransaction') {
          if (fault === 'ambiguous-submission') throw new Error('SYNTHETIC_NO_RESPONSE_NO_LOCAL_ACCEPTANCE');
          const hash = await fork.rpc(method, params); stats.sends++;
          if (fault === 'lost-response') throw new Error('SYNTHETIC_ACCEPTED_LOST_RESPONSE');
          return hash;
        }
        return fork.rpc(method, params);
      },
      loadSigner: async () => {
        stats.loads++; assert.ok(latestJournal, 'Real journal before signer'); assert.ok(latestAttempt, 'Durable attempt before signer');
        return async unsigned => { stats.signs++;
          const wallet = Object.values(fixture.wallets).find(value => value.address === unsigned.from); assert.ok(wallet);
          const raw = await wallet.signTransaction(unsigned);
          if (fault === 'signature-then-throw') throw new Error('SYNTHETIC_SIGNATURE_COMPUTED_BUT_NOT_RETURNED');
          return raw;
        };
      } };
    return { options, authorityBytes, fromPrefix, toPrefix, stats, execute: () => executeBootstrapSegment(options), get journal() { return latestJournal; }, get attempt() { return latestAttempt; } };
  }
  return { base, store, grant, reconcile: () => reconcileBootstrapCampaign(base), directory };
}

test('synthetic segmented bootstrap requires explicit owned-fork permission', async () => {
  await assert.rejects(createOwnedCaseFork(), /allowRPCReadOnly/);
});

test('synthetic retained campaign: segmented completion, clean prefix expiry and real local reorg', {
  skip: process.env[ALLOW_RPC_ENV] !== '1' ? `Requires ${ALLOW_RPC_ENV}=1; no remote I/O by default` : false,
  timeout: 240000,
}, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true }); t.diagnostic(`Owned continuation evidence: ${fork.directory}`);
  try {
    const fixture = await buildSyntheticCase(fork), funded = await fundingStage(fork, fixture);
    assert.equal(funded.status, 'FUNDED_K2'); const fundedSnapshot = await fork.snapshot();
    const run = await campaign(fork, fixture, funded, 'segmented-complete');
    const first = await run.grant('expiry-between-operations');
    await assert.rejects(first.execute()); assert.equal(first.stats.signs, 2); assert.equal(first.stats.sends, 2);
    const expiredProof = await run.reconcile(); assert.equal(expiredProof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(expiredProof.confirmedPrefix, 2); noAuthority(expiredProof);
    await fork.save('continuation-expired-prefix2.json', expiredProof);
    const staleSigns = first.stats.signs; await assert.rejects(first.execute()); assert.equal(first.stats.signs, staleSigns);
    const expectedPrefixes = [5, 10, 15, 17];
    let complete;
    for (const prefix of expectedPrefixes) {
      const segment = await run.grant(); assert.equal(segment.toPrefix, prefix);
      await segment.execute(); const proof = await run.reconcile(); noAuthority(proof);
      assert.equal(proof.confirmedPrefix, prefix); assert.equal(proof.status, prefix === 17 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE');
      if (prefix === 17) complete = proof;
      await fork.save(`continuation-prefix-${prefix}.json`, proof);
      const signs = segment.stats.signs; await assert.rejects(segment.execute()); assert.equal(segment.stats.signs, signs);
    }
    const history = await run.store.readHistory(); assert.equal(history.length, 5, 'Expiry prefix2 is retained, not reset');
    assert.equal(fork.report.sends.filter(row => row.scenario.startsWith('segmented-complete')).length, 17);
    assert.equal(complete.status, 'COMPLETE_K2');
    const retainedBefore = await run.store.readHistory(), sendsBefore = fork.report.sends.length;
    const output = join(run.directory, 'manifest-bundle');
    const exported = await exportBootstrapManifest({ ...run.base, root: SOURCE_ROOT,
      approvedHistorySha256: complete.historySha256, output });
    noAuthority(exported); assert.equal(exported.status, 'EXPORTED_DEPLOYED_K2');
    const manifest = JSON.parse(await readFile(join(output, 'manifest.json')));
    const marker = JSON.parse(await readFile(join(output, 'complete.json')));
    assert.equal(manifest.status, 'DEPLOYED_K2'); assert.equal(manifest.sourceCommit, SOURCE);
    for (const [index, operation] of fixture.profile.bootstrap.entries()) {
      assert.equal(manifest.transactions[index].label, operation.label);
      assert.deepEqual(manifest.receipts[index], { ...complete.records[index].receipt, label: operation.label });
    }
    for (const [index, creation] of fixture.profile.creates.entries()) {
      const receipt = complete.records[index].receipt;
      assert.equal(manifest.contracts[creation.role].address, creation.address);
      assert.equal(manifest.contracts[creation.role].deploymentBlock, String(BigInt(receipt.blockNumber)));
      assert.equal(manifest.contracts[creation.role].transactionHash, receipt.transactionHash);
      const bytes = await readFile(join(output, `abi/${creation.role}.json`));
      assert.equal(sha256(bytes), manifest.provenance.artifacts[creation.role].abiSha256);
    }
    for (const [name, expected] of Object.entries(marker.outputs)) {
      const bytes = await readFile(join(output, name));
      assert.equal(sha256(bytes), expected.sha256); assert.equal(bytes.length, expected.bytes);
    }
    assert.equal(sha256(await readFile(join(output, 'provenance.json'))), marker.provenanceSha256);
    assert.deepEqual(await run.store.readHistory(), retainedBefore);
    assert.equal(fork.report.sends.length, sendsBefore, 'Export has no send capability');
    // Real local rollback removes completed contracts/receipts; immutable retained journals cannot follow it.
    assert.equal(await fork.revert(fundedSnapshot), true);
    const reorg = await run.reconcile(); assert.ok(['BLOCKED', 'HOLD'].includes(reorg.status)); noAuthority(reorg);
    await fork.save('continuation-reorg-hold.json', reorg);
    const reorgOutput = join(run.directory, 'reorg-manifest-bundle');
    await assert.rejects(exportBootstrapManifest({ ...run.base, root: SOURCE_ROOT,
      approvedHistorySha256: complete.historySha256, output: reorgOutput }), /refused/);
    await assert.rejects(readdir(reorgOutput), { code: 'ENOENT' });
    assert.equal(fork.report.sends.length, sendsBefore);
    assert.equal(fork.report.remoteMutations, 0);
    assert.equal(new Set(fork.report.sends.map(row => `${row.scenario}:${row.hash}`)).size, fork.report.sends.length);
    assert.equal(t.signal.aborted, false, 'A timed-out case cannot publish a PASS report');
    fork.report.status = 'SYNTHETIC_CONTINUATION_OPERATIONAL_PASS_NOT_ACTUAL_N1_ACCEPTANCE';
  } catch (error) { fork.report.status = 'SYNTHETIC_CONTINUATION_OPERATIONAL_FAILED'; fork.report.failure = error.stack; throw error; }
  finally { await fork.close(); }
});

test('synthetic retained campaign: journal/sign/submission faults never authorize a retry', {
  skip: process.env[ALLOW_RPC_ENV] !== '1' ? `Requires ${ALLOW_RPC_ENV}=1; no remote I/O by default` : false,
  timeout: 240000,
}, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true }); t.diagnostic(`Owned continuation fault evidence: ${fork.directory}`);
  try {
    const fixture = await buildSyntheticCase(fork), funded = await fundingStage(fork, fixture);
    assert.equal(funded.status, 'FUNDED_K2');
    for (const fault of ['hard-crash-after-claim', 'before-journal', 'signature-then-throw', 'after-signed-persist', 'ambiguous-submission', 'lost-response']) {
      const snapshot = await fork.snapshot(); const failureRun = await campaign(fork, fixture, funded, `failure-${fault}`);
      const segment = await failureRun.grant(fault); await assert.rejects(segment.execute());
      const proof = await failureRun.reconcile(); noAuthority(proof);
      if (fault === 'lost-response') { assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 1); assert.equal(segment.stats.sends, 1); }
      else { assert.notEqual(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.notEqual(proof.status, 'COMPLETE_K2'); }
      if (['hard-crash-after-claim', 'before-journal'].includes(fault)) { assert.equal(segment.stats.loads, 0); assert.equal(segment.stats.signs, 0); }
      if (fault === 'signature-then-throw') assert.equal(segment.stats.signs, 1);
      const signs = segment.stats.signs; await assert.rejects(segment.execute()); assert.equal(segment.stats.signs, signs);
      await fork.save(`continuation-${fault}.json`, { stats: segment.stats, proof });
      assert.equal(await fork.revert(snapshot), true);
    }
    assert.equal(fork.report.remoteMutations, 0);
    assert.equal(new Set(fork.report.sends.map(row => `${row.scenario}:${row.hash}`)).size, fork.report.sends.length);
    assert.equal(t.signal.aborted, false, 'A timed-out case cannot publish a PASS report');
    fork.report.status = 'SYNTHETIC_CONTINUATION_OPERATIONAL_PASS_NOT_ACTUAL_N1_ACCEPTANCE';
  } catch (error) { fork.report.status = 'SYNTHETIC_CONTINUATION_OPERATIONAL_FAILED'; fork.report.failure = error.stack; throw error; }
  finally { await fork.close(); }
});

test('F85 expired fully-proved funding is usable only under a fresh exact continuation grant', {
  skip: process.env[ALLOW_RPC_ENV] !== '1' ? `Requires ${ALLOW_RPC_ENV}=1; no remote I/O by default` : false,
  timeout: 240000,
}, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true }); t.diagnostic(`Owned F85 prerequisite evidence: ${fork.directory}`);
  try {
    const fixture = await buildSyntheticCase(fork);
    const funded = await fundingStage(fork, fixture, { expireAtLastReceipt: true });
    assert.equal(funded.status, 'FUNDED_K2');
    const originalExpiry = Date.parse(JSON.parse(funded.authorityRaw).expiresAt);
    const run = await campaign(fork, fixture, funded, 'F85-expired-funding-prerequisite', { grantStartAt: originalExpiry + 1 });
    const prefix = await run.reconcile(); noAuthority(prefix);
    assert.equal(prefix.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(prefix.confirmedPrefix, 0);
    let forbiddenLoads = 0;
    await assert.rejects(executeBootstrapSegment({ ...run.base, loadSigner: async () => { forbiddenLoads++; throw new Error('NO_AUTHORITY'); } }));
    assert.equal(forbiddenLoads, 0); assert.deepEqual(await run.store.readHistory(), []);
    assert.equal(fork.report.sends.length, 6);
    const grant = await run.grant(), authority = JSON.parse(grant.authorityBytes);
    assert.ok(Date.parse(authority.createdAt) > originalExpiry);
    const result = await grant.execute(); assert.equal(result.status, 'SEGMENT_K2');
    assert.equal(result.confirmedPrefix, 5); assert.equal(grant.stats.signs, 5); assert.equal(grant.stats.sends, 5);
    const proof = await run.reconcile(); noAuthority(proof);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 5);
    await fork.save('F85-fresh-continuation-prefix5.json', proof);
    assert.equal(fork.report.sends.length, 11); assert.equal(fork.report.remoteMutations, 0);
    assert.equal(t.signal.aborted, false);
    fork.report.status = 'SYNTHETIC_F85_EXPIRED_FUNDING_FRESH_CONTINUATION_PASS_NOT_REAL_AUTHORITY';
  } catch (error) { fork.report.status = 'SYNTHETIC_F85_PREREQUISITE_FAILED'; fork.report.failure = error.stack; throw error; }
  finally { await fork.close(); }
});
