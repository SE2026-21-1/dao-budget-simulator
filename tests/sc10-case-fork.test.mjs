import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getCreateAddress, toQuantity } from 'ethers';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { executeCaseStage, reconcileCaseStage, proposeCaseStageSuffix, inspectCaseAttempt } from '../scripts/sc10_case_execution.mjs';
import { createSyntheticCaseReservations } from '../scripts/sc10_case_journal.mjs';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { ALLOW_RPC_ENV, SOURCE_ROOT, buildSyntheticCase, createOwnedCaseFork } from './helpers/sc10-case-fork.mjs';

const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const noAuthority = value => {
  assert.equal(value.canSign, false);
  assert.equal(value.canSend, false);
  assert.equal(value.canResume, false);
};
const audit = options => auditCaseBootstrapPrefix({ ...options, root: SOURCE_ROOT });

async function stageRun(fork, fixture, { name, stage = 'FUNDING', prerequisite, fault, checkpoints = [] }) {
  const directory = join(fork.directory, name);
  await mkdir(directory, { mode: 0o700 });
  const ledgerDirectory = join(directory, 'attempt-ledger');
  const journalPath = join(directory, 'execution-journal.json');
  const reservationOptions = { ledgerDirectory, journalPath,
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json'].map(file => join(fork.directory, file)),
    caseId: fixture.profile.caseId, profileSha256: fixture.context.profileSha256, deployer: fixture.accounts.deployer, stage };
  const reservations = await createSyntheticCaseReservations(reservationOptions);
  const helperSha = sha256(await readFile(new URL('../scripts/sc10_case_execution.mjs', import.meta.url)));
  const now = Date.now();
  let clock = now;
  const block = await fork.rpc('eth_getBlockByNumber', [toQuantity(BigInt(await fork.rpc('eth_blockNumber')) - 2n), false]);
  const prerequisiteJournalBytes = prerequisite ? encode(prerequisite) : undefined;
  const approvedPrerequisiteJournalSha256 = prerequisiteJournalBytes ? sha256(prerequisiteJournalBytes) : undefined;
  // Never an actual N1 live packet: known fake actors and owned loopback fork only.
  const authorityBytes = encode({ format: 'dao-budget-sc10-case-authority-v1', caseId: fixture.profile.caseId,
    profileSha256: fixture.context.profileSha256, accountsSha256: fixture.context.accountsSha256,
    deploymentSource: SOURCE, helperSha, owner: fixture.profile.owner, stage, sessionId: `synthetic-${name}`,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 300000).toISOString(), maxAgeSeconds: 300,
    feeCapWei: fixture.profile.policy.feeCapWei, fundingOutflowCapWei: fixture.profile.fundingOutflowCapWei,
    totalBudgetWei: fixture.profile.totalBudgetWei, anchor: { number: String(BigInt(block.number)), hash: block.hash },
    custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER',
    ...(stage === 'BOOTSTRAP' ? { sixSignerTrust: 'CONFIRMED_BY_OWNER' } : {}),
    prerequisiteJournalSha256: approvedPrerequisiteJournalSha256 ?? null });
  const stats = { loads: 0, signs: 0, sends: 0, submitCalls: 0, rpcCalls: 0, journalWrites: 0 };
  const captured = new Map();
  let latestJournal, latestAttempt, injected = false;
  const input = { ...fixture.approval, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    stage, helperSha, prerequisiteJournalBytes, approvedPrerequisiteJournalSha256,
    clock: () => clock, bootstrapAudit: audit, confirmationOptions: { pollMs: 1, timeoutMs: 10000 },
    reserveAttempt: async () => {
      const persist = await reservations.reserveAttempt();
      return async value => { await persist(value); latestAttempt = value; };
    },
    reserveJournal: async () => {
      if (fault === 'pre-journal') throw new Error('INJECTED_PRE_JOURNAL_FAILURE');
      const persist = await reservations.reserveJournal();
      return async value => {
        await persist(value); latestJournal = value; stats.journalWrites++;
        const count = value.records.filter(record => record.status === 'CONFIRMED_K2').length;
        if (checkpoints.includes(count) && value.records.length === count && !captured.has(count)) {
          const snapshot = await fork.snapshot();
          const journalBytes = await readFile(journalPath);
          assert.deepEqual(JSON.parse(journalBytes), value);
          const checkpointPath = join(directory, `interrupted-at-${count}.json`);
          await writeFile(checkpointPath, journalBytes, { flag: 'wx', mode: 0o600 });
          captured.set(count, { snapshot, journalBytes, journal: value });
        }
        if (fault === 'post-signed-persistence' && value.records.at(-1)?.status === 'SIGNED' && !injected) {
          injected = true; clock = now + 300001;
        }
      };
    },
    loadSigner: async received => {
      stats.loads++;
      assert.equal(Object.isFrozen(received), true);
      assert.equal(latestAttempt.attemptPopulated, true);
      assert.equal(latestAttempt.journalPopulated, true);
      assert.equal(latestJournal.status, 'RESERVED_BEFORE_SIGNER');
      assert.deepEqual(JSON.parse(await readFile(journalPath)), latestJournal);
      return async unsigned => {
        const wallet = Object.values(fixture.wallets).find(candidate => candidate.address === unsigned.from);
        assert.ok(wallet, 'Only a synthetic actor may sign');
        stats.signs++;
        const raw = await wallet.signTransaction(unsigned);
        if (fault === 'post-sign') throw new Error('INJECTED_AFTER_REAL_SYNTHETIC_SIGNATURE');
        if (fault === 'expiry') clock = now + 300001;
        if (fault === 'fee') await fork.rpc('anvil_setNextBlockBaseFeePerGas', [toQuantity(500000001n)]);
        return raw;
      };
    },
    rpc: async (method, params = []) => {
      stats.rpcCalls++;
      if (fault === 'gas' && stats.signs && method === 'eth_estimateGas') {
        // Explicit failure-only oracle fault. Successful receipts/state are never mocked.
        return toQuantity(BigInt(fixture.profile[stage.toLowerCase()][0].gasLimit) + 1n);
      }
      if (method === 'eth_sendRawTransaction') {
        stats.submitCalls++;
        if (fault === 'unknown-submission') throw new Error('INJECTED_DISCONNECT_BEFORE_LOCAL_ACCEPTANCE');
        const result = await fork.rpc(method, params); stats.sends++;
        if (fault === 'lost-response') throw new Error('INJECTED_LOST_RESPONSE_AFTER_LOCAL_ACCEPTANCE');
        return result;
      }
      return fork.rpc(method, params);
    } };
  fork.beginScenario(name, async signed => {
    const persisted = JSON.parse(await readFile(journalPath));
    const record = persisted.records.at(-1), unsigned = record?.unsigned;
    assert.equal(record?.status, 'SIGNED', 'Durable SIGNED identity must precede local submission');
    assert.equal(record.transactionHash, signed.hash);
    assert.equal(signed.from, unsigned.from);
    assert.equal(signed.to?.toLowerCase() ?? null, unsigned.to?.toLowerCase() ?? null);
    assert.equal(signed.data, unsigned.data);
    assert.equal(signed.value, BigInt(unsigned.valueWei));
    assert.equal(BigInt(signed.nonce), BigInt(unsigned.nonce));
    assert.equal(signed.gasLimit, BigInt(unsigned.gasLimit));
    assert.equal(signed.gasPrice, BigInt(unsigned.gasPriceWei));
    assert.ok(Object.values(fixture.wallets).some(wallet => wallet.address === signed.from));
  });
  return { input, stats, captured, journalPath, reservationOptions,
    journal: () => latestJournal, attempt: () => latestAttempt,
    async readAttempt() {
      const names = (await readdir(ledgerDirectory)).filter(file => file.endsWith('.attempt.json'));
      assert.equal(names.length, 1);
      return readFile(join(ledgerDirectory, names[0]));
    },
    execute: () => executeCaseStage(input),
    async reconcile(journalBytes = encode(latestJournal), rpc = fork.rpc) {
      return reconcileCaseStage({ ...fixture.approval, stage, journalBytes,
        approvedJournalSha256: sha256(journalBytes), rpc, bootstrapAudit: audit });
    },
    async assertNoRetry() {
      const before = { ...stats };
      await assert.rejects(executeCaseStage(input));
      assert.equal(stats.signs, before.signs); assert.equal(stats.sends, before.sends);
      assert.equal(stats.loads, before.loads); assert.equal(stats.rpcCalls, before.rpcCalls);
      await assert.rejects(createSyntheticCaseReservations({ ...reservationOptions,
        journalPath: join(directory, 'alternate-output-does-not-reset-attempt.json') }));
      await assert.rejects(createSyntheticCaseReservations({ ...reservationOptions,
        caseId: `${fixture.profile.caseId}-changed`, profileSha256: 'a'.repeat(64),
        journalPath: join(directory, 'changed-profile-does-not-reset-actor-stage.json') }));
    } };
}

test('owned case fork requires explicit test-only read permission before any I/O', async () => {
  await assert.rejects(createOwnedCaseFork(), /allowRPCReadOnly/);
});

test('synthetic operational six funding + seventeen bootstrap on an OS-owned Sepolia fork', {
  skip: process.env[ALLOW_RPC_ENV] !== '1' ? `Requires ${ALLOW_RPC_ENV}=1; no fork or RPC starts by default` : false,
  timeout: 240000,
}, async t => {
  const fork = await createOwnedCaseFork({ allowRPCReadOnly: true });
  t.diagnostic(`Owned synthetic evidence: ${fork.directory}`);
  try {
    for (const method of ['eth_sendRawTransaction', 'eth_sendTransaction', 'anvil_setBalance', 'evm_mine', 'personal_unlockAccount']) {
      await fork.assertFirewallRejects(method);
    }
    const fixture = await buildSyntheticCase(fork);
    assert.equal(fixture.profile.funding.length, 6); assert.equal(fixture.profile.bootstrap.length, 17);
    assert.equal(fixture.profile.demo.length, 7);
    const initial = await fork.snapshot();
    const funding = await stageRun(fork, fixture, { name: 'complete-funding', checkpoints: [3] });
    const funded = await funding.execute();
    assert.equal(funded.status, 'FUNDED_K2'); assert.equal(funding.stats.signs, 6); assert.equal(funding.stats.sends, 6);
    const fundingProof = await funding.reconcile();
    assert.equal(fundingProof.status, 'COMPLETE_K2'); assert.equal(fundingProof.confirmedPrefix, 6); noAuthority(fundingProof);
    await funding.assertNoRetry();
    const bootstrap = await stageRun(fork, fixture, { name: 'complete-bootstrap', stage: 'BOOTSTRAP', prerequisite: funded,
      checkpoints: [3, 10, 11, 12] });
    const bootstrapped = await bootstrap.execute();
    assert.equal(bootstrapped.status, 'BOOTSTRAP_K2');
    assert.equal(bootstrap.stats.signs, 17); assert.equal(bootstrap.stats.sends, 17);
    assert.equal(funding.stats.sends + bootstrap.stats.sends, 23);
    const completed = await bootstrap.reconcile(encode(bootstrapped), (method, params) => {
      assert.ok(!['eth_gasPrice', 'eth_estimateGas'].includes(method), 'Reconciliation cannot select a new spend fee');
      return fork.rpc(method, params);
    });
    assert.equal(completed.status, 'COMPLETE_K2'); assert.equal(completed.confirmedPrefix, 17); noAuthority(completed);
    const proof = completed.proof.bootstrapProof;
    assert.deepEqual(proof.confirmedOperationIds, fixture.profile.bootstrap.map(row => row.id));
    assert.equal(proof.sourceAudits.length, 2, 'Both original e17 bootstrap and final source audits required');
    for (const creation of proof.createIdentities) {
      assert.equal(creation.actual, creation.predicted);
      assert.equal(creation.predicted, getCreateAddress({ from: fixture.accounts.deployer, nonce: BigInt(creation.nonce) }));
      assert.notEqual(await fork.rpc('eth_getCode', [creation.actual, 'latest']), '0x');
    }
    for (const [role, row] of Object.entries(proof.actorNonces)) {
      const expected = BigInt(fixture.profile.initialNonces[role]) + BigInt(
        [...fixture.profile.funding, ...fixture.profile.bootstrap].filter(operation => operation.role === role).length);
      assert.equal(BigInt(row.latest), expected); assert.equal(row.latest, row.pending);
    }
    await fork.save('complete23-source-proof.json', completed);
    await bootstrap.assertNoRetry();

    // Real intermediate durable journals + matching local snapshots model process interruption;
    // no receipt, signature, source role audit, or CREATE/state proof is invented.
    for (const prefix of [12, 11, 10, 3]) {
      const checkpoint = bootstrap.captured.get(prefix); assert.ok(checkpoint);
      assert.equal(await fork.revert(checkpoint.snapshot), true);
      const partial = await bootstrap.reconcile(checkpoint.journalBytes);
      assert.equal(partial.status, 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED', `bootstrap prefix ${prefix}: ${partial.errorCode}`);
      assert.equal(partial.confirmedPrefix, prefix); assert.equal(partial.remaining.length, 17 - prefix); noAuthority(partial);
      assert.deepEqual(partial.proof.bootstrapProof.confirmedOperationIds, fixture.profile.bootstrap.slice(0, prefix).map(row => row.id));
      assert.equal(partial.proof.bootstrapProof.sourceAudits.length, prefix >= 12 ? 2 : prefix >= 10 ? 1 : 0);
      await bootstrap.assertNoRetry();
      if (prefix === 12) {
        const reorganized = await bootstrap.reconcile(encode(bootstrapped));
        assert.equal(reorganized.status, 'BLOCKED', 'Previously confirmed suffix vanished in a real local reorg');
        noAuthority(reorganized);
        await fork.save('reorg-blocked.json', reorganized);
      }
      const proposal = await proposeCaseStageSuffix({ ...fixture.approval, stage: 'BOOTSTRAP',
        journalBytes: checkpoint.journalBytes, approvedJournalSha256: sha256(checkpoint.journalBytes),
        authorityBytes: bootstrap.input.authorityBytes, approvedAuthoritySha256: bootstrap.input.approvedAuthoritySha256,
        rpc: fork.rpc, bootstrapAudit: audit });
      assert.equal(proposal.status, 'PROPOSED_UNSIGNED_NOT_AUTHORIZED'); noAuthority(proposal);
      assert.equal(proposal.confirmedPrefix, prefix);
      await fork.save(`bootstrap-prefix-${prefix}-proof.json`, partial);
    }
    const fundingCheckpoint = funding.captured.get(3);
    assert.equal(await fork.revert(fundingCheckpoint.snapshot), true);
    const partialFunding = await funding.reconcile(fundingCheckpoint.journalBytes);
    assert.equal(partialFunding.status, 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED');
    assert.equal(partialFunding.confirmedPrefix, 3); assert.equal(partialFunding.remaining.length, 3); noAuthority(partialFunding);
    await funding.assertNoRetry();
    await fork.save('funding-prefix-3-proof.json', partialFunding);

    assert.equal(await fork.revert(initial), true);
    for (const fault of ['pre-journal', 'post-sign', 'expiry', 'gas', 'fee', 'post-signed-persistence', 'unknown-submission', 'lost-response']) {
      const snapshot = await fork.snapshot();
      const run = await stageRun(fork, fixture, { name: `fault-${fault}`, fault });
      let failure;
      try { await run.execute(); assert.fail(`Fault ${fault} unexpectedly completed`); }
      catch (error) { failure = error; }
      assert.ok(failure.failureEvidence, `${fault} must expose precise durable failure flags`);
      noAuthority(failure.failureEvidence);
      assert.equal(failure.failureEvidence.attemptPopulated, true);
      if (fault === 'pre-journal') {
        assert.equal(run.stats.signs, 0); assert.equal(run.stats.sends, 0); assert.equal(run.stats.loads, 0);
        assert.equal(failure.failureEvidence.journalReservationAttempted, true);
        assert.equal(failure.failureEvidence.journalPopulated, false);
        await assert.rejects(readFile(run.journalPath), { code: 'ENOENT' });
        const attemptBytes = await run.readAttempt();
        const inspected = inspectCaseAttempt({ ...fixture.approval, stage: 'FUNDING', attemptBytes,
          approvedAttemptSha256: sha256(attemptBytes) });
        assert.equal(inspected.status, 'HOLD', 'Absent journal does not prove reservation or signing never started');
        assert.equal(inspected.guardMayBeReset, false); noAuthority(inspected);
      } else {
        assert.equal(run.stats.signs, 1); assert.equal(run.stats.loads, 1);
        assert.equal(run.stats.sends, fault === 'lost-response' ? 1 : 0);
        const result = await run.reconcile();
        noAuthority(result);
        const expected = fault === 'lost-response' ? 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED'
          : fault === 'post-sign' ? 'SIGNING_UNKNOWN_HOLD' : 'SIGNED_SUBMISSION_UNKNOWN_HOLD';
        assert.equal(result.status, expected, `${fault}: ${result.errorCode}`);
        assert.equal(result.confirmedPrefix, fault === 'lost-response' ? 1 : 0);
        if (fault === 'gas') assert.equal(failure.code, 'GAS_HEADROOM_EXCEEDED');
        if (fault === 'fee') assert.equal(failure.code, 'FEE_CAP_EXCEEDED');
        if (fault === 'expiry' || fault === 'post-signed-persistence') assert.equal(failure.code, 'AUTHORITY_EXPIRED_OR_FUTURE');
        if (fault !== 'post-sign') {
          assert.equal(failure.failureEvidence.signedIdentityPersisted, true);
          assert.ok(run.journal().records[0].transactionHash);
        }
        await fork.save(`fault-${fault}-reconciliation.json`, result);
      }
      await run.assertNoRetry();
      await fork.save(`fault-${fault}-evidence.json`, { stats: run.stats, failure: failure.failureEvidence });
      assert.equal(await fork.revert(snapshot), true);
    }
    assert.equal(fork.report.remoteMutations, 0);
    assert.equal(new Set(fork.report.sends.map(row => `${row.scenario}:${row.hash}`)).size, fork.report.sends.length);
    fork.report.status = 'SYNTHETIC_OWNED_FORK_OPERATIONAL23_AND_FAILURES_PASS_NOT_N1_ACCEPTANCE';
  } catch (error) {
    fork.report.status = 'SYNTHETIC_OWNED_FORK_TEST_FAILED'; fork.report.failure = error.stack;
    throw error;
  } finally { await fork.close(); }
});
