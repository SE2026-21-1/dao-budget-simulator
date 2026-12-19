// Additional read-only evidence. A checkpoint never replaces the fixed ledger or authorizes a successor.
import assert from 'node:assert/strict';
import { toQuantity } from 'ethers';
import { outputNew, readPublic } from './sc10_case_cli.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { sha256, validateCaseProfile, quantity } from './sc10_case_profile.mjs';
import { reconcileBootstrapCampaign } from './sc10_case_execution.mjs';
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { exportBootstrapManifest } from './sc10_manifest_export.mjs';
import { verifyDelta } from './sc10_checkpoint_delta.mjs';

// Only the digest retained separately by the reviewer pins bytes after process loss.
export async function persistCheckpoint(path, value) {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  parsePublicJson(bytes);
  const seal = sha256(bytes);
  await outputNew(path, bytes); // exclusive create, sync file and parent before returning a digest
  return seal;
}

export async function loadCheckpoint(path, approved) {
  assert.match(approved, /^[a-f0-9]{64}$/);
  const bytes = await readPublic(path);
  assert.equal(sha256(bytes), approved, 'CHECKPOINT_SEAL');
  return parsePublicJson(bytes);
}

function binding(options) {
  const { profile, profileSha256, accountsSha256 } = validateCaseProfile(options);
  const { helperSha, campaignId, approvedHistorySha256, approvedFundingJournalSha256 } = options;
  assert.equal(sha256(options.fundingJournalBytes), approvedFundingJournalSha256, 'CHECKPOINT_FUNDING');
  return { format: 'sc10-bootstrap-checkpoint-v1', caseId: profile.caseId, source: profile.deploymentSource,
    ...(options.schedule ? { scheduleVersion: options.schedule.version } : {}),
    profileSha256, accountsSha256, helperSha, campaignId, approvedHistorySha256, approvedFundingJournalSha256 };
}

async function history(store) {
  return (await store.readHistory()).map(({ claim, claimSha256, journalBytes, journalSha256, seal }) => {
    assert.equal(sha256(journalBytes), journalSha256, 'CHECKPOINT_JOURNAL');
    const journal = parsePublicJson(journalBytes);
    assert.ok(journal.records.length && journal.records.every(r => r.status === 'CONFIRMED_K2' &&
      r.transactionHash && r.transactionHash === r.receipt?.transactionHash), 'CHECKPOINT_TAIL_HOLD');
    return { claim, claimSha256, journalRaw: journalBytes.toString('utf8'), journalSha256, seal };
  });
}

export async function sealBootstrap(options, path) {
  const identity = binding(options);
  const entries = await history(options.store);
  const result = await reconcileBootstrapCampaign({ ...options,
    bootstrapAudit: input => auditCaseBootstrapPrefix({ ...input, root: options.root }) });
  assert.ok(['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(result.status) && result.confirmedPrefix > 0, 'CHECKPOINT_HOLD');
  assert.equal(result.historySha256, identity.approvedHistorySha256, 'CHECKPOINT_HISTORY');
  assert.deepEqual(await history(options.store), entries, 'CHECKPOINT_DRIFT');
  const { confirmedPrefix, prefixProofSha256 } = result;
  const { blockHash, blockNumber } = result.records.at(-1).receipt;
  const seal = await persistCheckpoint(path, { identity, entries, confirmedPrefix, prefixProofSha256, blockHash, blockNumber });
  return { status: 'REVIEW_ONLY', seal, confirmedPrefix, canSign: false, canSend: false, canResume: false };
}

export async function openBootstrap(options, path, approved) {
  const cp = await loadCheckpoint(path, approved);
  assert.deepEqual(cp.identity, binding(options), 'CHECKPOINT_BINDING');
  const readHistory = async () => {
    // Reject authentic but stale snapshots, including a new partial/ambiguous attempt.
    assert.deepEqual(await history(options.store), cp.entries, 'CHECKPOINT_DRIFT');
    return cp.entries.map(({ journalRaw, ...entry }) => ({ ...entry, journalBytes: Buffer.from(journalRaw) }));
  };
  await readHistory();
  const records = cp.entries.flatMap(entry => parsePublicJson(entry.journalRaw).records);
  assert.equal(records.length, cp.confirmedPrefix, 'CHECKPOINT_PREFIX');
  const tail = records.at(-1).receipt;
  assert.ok(tail.blockNumber === cp.blockNumber && tail.blockHash === cp.blockHash, 'CHECKPOINT_TAIL');
  const start = toQuantity(quantity(records[0].receipt.blockNumber) - 1n);
  const block = await options.rpc('eth_getBlockByNumber', [start, false]);
  assert.equal(block.number, start, 'CHECKPOINT_START');
  const delta = await verifyDelta({ rpc: options.rpc, from: block, to: { number: cp.blockNumber, hash: cp.blockHash },
    addresses: validateCaseProfile(options).profile.creates.map(c => c.address), receipts: records.map(r => r.receipt) });
  return { cp, readHistory, delta };
}

export async function exportCheckpoint(options, path, approved) {
  const { cp, readHistory, delta } = await openBootstrap(options, path, approved);
  assert.equal(cp.confirmedPrefix, 17, 'INCOMPLETE_CHECKPOINT');
  // The original exporter still revalidates signatures, grants, funding, source, roles and K2.
  const result = await exportBootstrapManifest({ ...options, store: { readHistory } });
  return { ...result, checkpointSha256: approved, delta };
}
