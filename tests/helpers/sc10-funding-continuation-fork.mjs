import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { toQuantity } from 'ethers';
import { SOURCE, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { selectedFundingBudget } from '../../scripts/sc10_funding_budget.mjs';
import { executeFundingSegment, reconcileFundingCampaign } from '../../scripts/sc10_case_execution.mjs';
import { createSyntheticFundingContinuationStore } from '../../scripts/sc10_case_journal.mjs';

export const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
export const helperSha = 'f'.repeat(40); // Synthetic binding, not an actual execution approval.
export function noAuthority(value) {
  assert.equal(value.canSign, false);
  assert.equal(value.canSend, false);
  assert.equal(value.canResume, false);
}
export function admitDurableSigned(journal, signed) {
  const record = journal?.records.at(-1);
  assert.equal(record?.status, 'SIGNED', 'A real durable signed identity must precede transport');
  assert.equal(record.transactionHash, signed.hash);
  assert.deepEqual(record.unsigned, { from: signed.from, to: signed.to, data: signed.data,
    valueWei: String(signed.value), nonce: String(signed.nonce), gasLimit: String(signed.gasLimit), gasPriceWei: String(signed.gasPrice) });
}

export async function fundingCampaign(fork, fixture, name, { segmentSize = 2, helperSha = 'f'.repeat(40), r2 = false } = {}) {
  const ttl = fixture.profile.policy.ttlSeconds;
  const directory = join(fork.directory, name);
  await mkdir(directory, { mode: 0o700 });
  const ledgerDirectory = join(directory, 'ledger'), campaignId = `synthetic-${name}`;
  const store = await createSyntheticFundingContinuationStore({ ledgerDirectory, campaignId, segmentSize, r2,
    caseId: fixture.profile.caseId, profileSha256: fixture.context.profileSha256,
    accountsSha256: fixture.context.accountsSha256, deploymentSource: SOURCE, helperSha,
    deployer: fixture.accounts.deployer,
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json'].map(file => join(fork.directory, file)) });
  const base = { ...fixture.approval, helperSha, campaignId, segmentSize, store, rpc: fork.rpc };
  let lastClock = 0;
  async function grant(fault, supplied = {}) {
    const proof = await reconcileFundingCampaign(base);
    noAuthority(proof);
    assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', `Fresh funding prefix: ${proof.errorCode}`);
    const fromPrefix = proof.confirmedPrefix;
    const toPrefix = Math.min(6, (Math.floor(fromPrefix / segmentSize) + 1) * segmentSize);
    const now = Math.max(Date.now(), lastClock + 1);
    let clock = now, journal, attempt, injected = false;
    const stats = { loads: 0, signs: 0, submits: 0, sends: 0, signTimes: [], sendTimes: [] };
    const anchor = await fork.rpc('eth_getBlockByNumber', [toQuantity(BigInt(await fork.rpc('eth_blockNumber')) - 2n), false]);
    const authorityBytes = encode({ format: `dao-budget-sc10-funding-segment-authority-v${ttl === 480 ? 4 : 1}`,
      ...(ttl === 480 ? { deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1',
        beforeClaimMs: 300000, beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 },
        remainingPathBudget: selectedFundingBudget(fromPrefix, toPrefix) } : {}),
      caseId: fixture.profile.caseId, campaignId, segmentSize,
      profileSha256: fixture.context.profileSha256, accountsSha256: fixture.context.accountsSha256,
      deploymentSource: SOURCE, helperSha, owner: fixture.profile.owner, stage: 'FUNDING',
      sessionId: `synthetic-${name}-${fromPrefix}-${now}`, createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttl * 1000).toISOString(), maxAgeSeconds: ttl,
      feeCapWei: fixture.profile.policy.feeCapWei, fundingOutflowCapWei: fixture.profile.fundingOutflowCapWei,
      totalBudgetWei: fixture.profile.totalBudgetWei,
      anchor: { number: String(BigInt(anchor.number)), hash: anchor.hash },
      custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER',
      fromPrefix, toPrefix, historySha256: proof.historySha256, prefixProofSha256: proof.prefixProofSha256, ...supplied });
    const instrument = lease => {
      // No lease escapes this simulated process stop; only the actual claim remains.
      if (fault === 'hard-crash-after-claim') throw new Error('SYNTHETIC_PROCESS_STOP_AFTER_CLAIM');
      return { ...lease,
        persistAttempt: async value => {
          await lease.persistAttempt(value); attempt = value;
          if (fault === 'expiry-loading-signer' && value.phase === 'LOADING_SIGNER') clock = now + ttl * 1000;
        },
        persistJournal: async value => {
          if (fault === 'before-journal') throw new Error('SYNTHETIC_JOURNAL_WRITE_FAILURE');
          await lease.persistJournal(value); journal = value;
          if (fault === 'expiry-between-operations' && !injected && value.records.filter(row => row.status === 'CONFIRMED_K2').length === 1) {
            injected = true; clock = now + ttl * 1000;
          }
          if (fault === 'after-signed-persist' && value.records.at(-1)?.status === 'SIGNED') clock = now + ttl * 1000;
        },
        finish: async () => {
          if (fault === 'hard-before-seal') throw new Error('SYNTHETIC_PROCESS_STOP_BEFORE_SEAL');
          return lease.finish();
        } };
    };
    const controlledStore = { ...store, claim: async request => instrument(await store.claim(request)),
      async recoverBeforeCapability() {
        const restored = await store.recoverBeforeCapability();
        return { ...restored, lease: instrument(restored.lease) };
      } };
    fork.beginScenario(`${name}-prefix-${fromPrefix}`, signed => admitDurableSigned(journal, signed));
    const options = { ...base, store: controlledStore, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
      clock: () => clock, confirmationOptions: { pollMs: 1, timeoutMs: 10000 },
      rpc: async (method, params = []) => {
        if (fault === 'expiry-final-receipt' && method === 'eth_getTransactionReceipt' && stats.sends === toPrefix - fromPrefix) clock = now + ttl * 1000;
        if (method !== 'eth_sendRawTransaction') return fork.rpc(method, params);
        stats.submits++;
        if (fault === 'unknown-submission') throw new Error('SYNTHETIC_UNKNOWN_NO_LOCAL_ACCEPTANCE');
        stats.sendTimes.push(clock);
        const hash = await fork.rpc(method, params); stats.sends++;
        if (fault === 'lost-response') throw new Error('SYNTHETIC_LOCAL_ACCEPTANCE_RESPONSE_LOST');
        return hash;
      },
      loadSigner: async () => {
        stats.loads++;
        assert.ok(journal && attempt, 'Actual persisted journal and attempt before private entry');
        return async unsigned => {
          stats.signs++; stats.signTimes.push(clock);
          const wallet = Object.values(fixture.wallets).find(value => value.address === unsigned.from);
          assert.ok(wallet, 'Only known synthetic actors may sign');
          const raw = await wallet.signTransaction(unsigned);
          if (fault === 'signature-then-throw') throw new Error('SYNTHETIC_SIGNATURE_NOT_RETURNED');
          return raw;
        };
      } };
    return { options, authorityBytes, fromPrefix, toPrefix, stats, expiresAt: now + ttl * 1000,
      get journal() { return journal; }, get attempt() { return attempt; }, get clock() { return clock; },
      async execute() { try { return await executeFundingSegment(options); } finally { lastClock = Math.max(lastClock, clock); } } };
  }
  return { directory, ledgerDirectory, base, store, grant, reconcile: () => reconcileFundingCampaign(base) };
}

// Read retained files only: never synthesize missing attempt/journal/seal evidence.
export async function retainedSegmentFiles(run) {
  const campaigns = (await readdir(run.ledgerDirectory)).filter(name => name.endsWith('.funding-continuation'));
  assert.equal(campaigns.length, 1);
  const campaignDirectory = join(run.ledgerDirectory, campaigns[0]);
  const segments = (await readdir(campaignDirectory)).filter(name => /^segment-\d{6}$/.test(name)).sort();
  return Promise.all(segments.map(async name => {
    const directory = join(campaignDirectory, name), names = (await readdir(directory)).sort();
    const files = {};
    for (const file of names) files[file] = JSON.parse(await readFile(join(directory, file), 'utf8'));
    return { directory, names, files };
  }));
}
