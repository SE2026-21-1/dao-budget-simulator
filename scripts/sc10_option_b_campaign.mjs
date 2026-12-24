import assert from 'node:assert/strict';
import { join } from 'node:path';
import { toQuantity } from 'ethers';
import { CASE_ATTEMPT_LEDGER_DIRECTORY, createCaseReservations } from './sc10_case_journal.mjs';
import { readPublic } from './sc10_case_cli.mjs';
import { quantity, sha256, uint } from './sc10_case_profile.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { requireSepolia } from './governance_sepolia.mjs';
import { historicalGetters } from './sc10_canonical_getters.mjs';
import { rowAuthority } from './sc10_option_b_authority.mjs';
import { verifyCampaign } from './sc10_option_b_campaign_authority.mjs';
import { confirmRow } from './sc10_option_b.mjs';
import { digest, ledger, steps } from '../tests/helpers/sc10-b-ledger.mjs';
import { actors, audit } from '../tests/helpers/sc10-b-guard.mjs';
import { history, reconcile } from '../tests/helpers/sc10-b-recovery.mjs';
import { demoChecks, verifyGovernance } from '../tests/helpers/sc10-b-demo.mjs';

// Use the original actor AND case namespace, not an alternative path chosen
// by the invoking process. Both stage locks are permanent, including on crash.
export async function fences({ directory, original, binding }, create) {
  const { profile: { caseId }, profileSha256, accounts: { deployer } } = original;
  for (const stage of ['FUNDING', 'BOOTSTRAP']) {
    const journalPath = join(directory, `${stage}.reservation`);
    const fixed = { caseId, profileSha256, stage, chainId: '11155111', deployer };
    const identity = { ...fixed, format: 'sc10-option-b-reservation-v1', directory, deployment: digest(binding) };
    if (create) {
      const lease = await createCaseReservations({ ...fixed, journalPath,
        inputPaths: ['profile', 'accounts', 'inventory', 'enrollment', 'intake'].map(name => join(directory, name + '.json')) });
      const persistAttempt = await lease.reserveAttempt();
      const persistJournal = await lease.reserveJournal();
      await persistAttempt(identity);
      await persistJournal(identity);
    }
    const actorKey = sha256(`11155111\n${deployer.toLowerCase()}\n${stage}`);
    const caseKey = sha256(`${caseId}\n${stage}`);
    for (const path of [journalPath, join(CASE_ATTEMPT_LEDGER_DIRECTORY, `${caseKey}.attempt.json`),
      join(CASE_ATTEMPT_LEDGER_DIRECTORY, `${actorKey}.actor-attempt.json`)]) {
      assert.deepEqual(parsePublicJson(await readPublic(path)), identity, 'CASE_FENCE');
    }
  }
}

export async function verifyAnchor({ binding, context }, rpc, checkAccounts = true) {
  await requireSepolia(rpc);
  const height = uint(binding.anchor.number), number = toQuantity(height);
  assert.ok(quantity(await rpc('eth_blockNumber')) >= height + 2n, 'INTAKE_K2');
  const header = () => rpc('eth_getBlockByNumber', [number, false]);
  const anchor = await header();
  assert.ok(anchor.number === number && anchor.hash === binding.anchor.hash, 'INTAKE_REORG');
  if (checkAccounts) await actors(context, [], [], rpc, [number]);
  assert.equal((await header()).hash, anchor.hash, 'INTAKE_REORG');
}

// Verify signed activations as historical facts, never as current authorizations.
export function verifyLineage(entries, binding, issuerPublicKey, plan) {
  for (let n = 0; n < entries.length; n += steps.length) {
    const claim = entries[n];
    if (claim.activation?.scope === 'M3_M4') {
      const campaign = verifyCampaign(issuerPublicKey, binding, plan, claim.activation);
      assert.ok(claim.index >= 6 && claim.index < 23, 'CAMPAIGN_INDEX');
      assert.equal(claim.session.campaignSha256, digest(plan.slice(6, 23)), 'CAMPAIGN_SCOPE');
      assert.equal(campaign.scope, 'M3_M4');
      assert.ok(claim.session.openedAt >= claim.activation.createdAt, 'CAMPAIGN_TIME');
      assert.ok(claim.at < claim.activation.expiresAt, 'CAMPAIGN_EXPIRED');
      continue;
    }
    const check = rowAuthority(issuerPublicKey, binding, claim.index, claim.previous, claim.activation);
    check(claim.session.openedAt);
    check(claim.at, binding.review.loadMs);
    if (entries[n + 1]) check(entries[n + 1].at, binding.review.signMs);
    if (entries[n + 2]) check(entries[n + 2].at, binding.review.dispatchMs);
  }
}

export async function reopen(campaign, pin, issuerPublicKey, io, settle = false) {
  const { binding, original, directory, root, plan, source } = campaign;
  const { rpc } = io;
  assert.ok(Number.isSafeInteger(pin.count) && pin.count >= 0 && pin.count <= steps.length * plan.length, 'CHECKPOINT_COUNT');
  const disk = await ledger(directory, binding, plan, pin);
  const entries = await disk.read(), tail = entries.at(-1);
  verifyLineage(entries, binding, issuerPublicKey, plan);
  const complete = entries.length - entries.length % steps.length;
  if (complete !== entries.length) assert.ok(settle && ['DISPATCHING', 'SUBMITTED'].includes(tail.phase), 'AMBIGUOUS_TAIL');
  const records = history(entries.slice(0, complete), plan, binding);
  const index = records.length, checks = demoChecks(original.profile, source);
  const transactions = [];
  for (const [i, row] of records.entries()) {
    const { block, record } = await reconcile(rpc, plan[i], row.unsigned.gasPriceWei, row.transactionHash, row.receipt);
    assert.deepEqual(record, row, 'RECEIPT_DRIFT');
    if (i >= 23) {
      checks.effect(i - 23)(record.receipt, block);
      transactions.push({ block: String(quantity(block.number)), blockHash: block.hash });
    }
  }
  const state = { ...campaign, index, disk, records, history: historicalGetters() };
  if (index >= 23) {
    const setup = entries[23 * steps.length - 1].effect;
    const header = await rpc('eth_getBlockByNumber', [toQuantity(uint(setup.tipAnchor.number)), false]);
    assert.equal(header.hash, setup.tipAnchor.hash, 'SETUP_REORG');
    state.gate = { proof: { identities: setup.identities } };
  }
  if (complete !== entries.length) {
    // Dispatching after a lost ACK is reconciled ONLY by the already sealed
    // hash. Never infer acceptance from an incremented account nonce.
    const { record, effect } = await confirmRow(state, { ...io, checkEffect: checks.effect(index - 23) },
      tail.transactionHash, entries[complete].row.price);
    await disk.settle(record, effect, io.now());
    return { status: 'SETTLED_K2', pin: disk.pin() };
  }
  await actors(state.context, plan, records, rpc, ['latest', 'pending']);
  if (index >= 6 && index <= 23) {
    // Reproduce the sealed proof at its own original H. Only the first header
    // is pinned; pending reads and every subsequent live gate stay fresh.
    const tag = toQuantity(uint(tail.effect.tipAnchor.number));
    let first = true;
    const pinned = (method, params = []) => {
      if (first && method === 'eth_getBlockByNumber' && params[0] === 'latest') {
        first = false;
        return rpc(method, [tag, false]);
      }
      return rpc(method, params);
    };
    state.gate = await audit(original, records, pinned, state.history, root);
    assert.equal(digest(state.gate.proof), tail.effect.proofSha256, 'HISTORICAL_AUDIT');
    if (index < 23 && quantity(await rpc('eth_blockNumber')) - quantity(tag) > 96n)
      state.gate = await audit(original, records, rpc, state.history, root);
  }
  if (index === 30) return { status: 'DEMO_VERIFIED', pin, demo: await verifyGovernance(checks, original.accounts, rpc, transactions) };
  return { state, checkEffect: checks.effect(index - 23) };
}
