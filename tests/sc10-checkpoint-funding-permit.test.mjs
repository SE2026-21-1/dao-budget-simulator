import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';
import { fundingFrame } from './helpers/sc10-impact.mjs';
import { bounded } from '../scripts/sc10_bootstrap_schedule.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { orderFormat } from '../scripts/sc10_transaction_permit.mjs';
import { originalFunding } from '../scripts/sc10_tx_direct.mjs';
import { executeFundingSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes } from '../scripts/sc10_case_execution.mjs';

process.env.SC10_OPTION_C_LOCAL = '1';
function setup() {
  const f = fundingFixture(2, PROFILE_TTL480, { caseId: 'sc10-synthetic-owned-fork-1', campaignId: 'synthetic-tx-funding' });
  const { saved, options } = f;
  const tip = '0x' + 'cc'.repeat(32);
  async function execute(sessionId, approve = () => {}) {
    const grant = await f.grant({ sessionId });
    const { maxAgeSeconds, deadlineAdmission, ...order } = JSON.parse(grant.authorityBytes);
    const authorityBytes = encode({ ...order, format: orderFormat });
    return executeFundingSegment({ ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
      schedule: bounded, pendingFrame: fundingFrame,
      async rpc(method, params) {
        if (method === 'eth_getBlockByNumber' && params[0] === 'latest')
          return { ...await options.rpc(method, ['0xe']), stateRoot: tip };
        const result = await options.rpc(method, params);
        if (method === 'eth_getBlockByNumber' && params[0] === 'pending')
          return { ...result, parentHash: tip, number: '0xf', transactions: [], stateRoot: tip,
            withdrawals: saved.missing ? undefined : [] };
        return result;
      },
      decide({ intent, requestedAt }) {
        approve(f);
        return { decision: 'APPROVE_ONCE', operator: order.owner, intent, issuedAt: requestedAt, expiresAt: requestedAt + 1000 };
      } });
  }
  return { ...f, execute, counts: () => [f.state.claims, saved.loads, saved.signs, saved.sends] };
}

test('F2 cannot refresh an expired F0 session; new decisions succeed; retained reuse blocks proof and intake', async () => {
  const f = setup();
  await f.execute('same');
  f.saved.now += 500_000;
  await assert.rejects(f.execute('same'), { code: 'SESSION_ALREADY_USED' });
  assert.deepEqual(f.counts(), [1, 2, 2, 2]);
  await f.execute('fresh');
  await f.execute('last');
  assert.deepEqual(f.counts(), [3, 6, 6, 6]);
  const bundle = structuredClone((await reconcileFundingCampaign(f.options)).fundingEvidence);
  copyFundingCampaignEvidenceBytes(encode(bundle));
  const exported = encode(bundle);
  assert.deepEqual(await originalFunding(exported, f.options.store), exported);
  f.rewrite(1, (journal, attempt, entry) => {
    journal.authorityRaw = JSON.stringify({ ...JSON.parse(journal.authorityRaw), sessionId: 'same' });
    entry.claim.authoritySha256 = attempt.authoritySha256 = journal.authoritySha256 = sha256(journal.authorityRaw);
    entry.claimSha256 = entry.seal.claimSha256 = journal.claimSha256 = attempt.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n');
  });
  await assert.rejects(originalFunding(exported, f.options.store), { code: 'ORIGINAL_FUNDING_MISMATCH' });
  const { journalBytes, attemptBytes, ...entry } = f.entries[1];
  bundle.history[1] = { ...entry, journalRaw: journalBytes.toString(), attemptRaw: attemptBytes.toString() };
  assert.throws(() => copyFundingCampaignEvidenceBytes(encode(bundle)), { code: 'SESSION_ALREADY_USED' });
  assert.equal((await reconcileFundingCampaign(f.options)).errorCode, 'SESSION_ALREADY_USED');
});

for (const [code, drift] of [
  ['ACTOR_NONCE_DRIFT', f => { f.nonces.deployer = '99'; }],
  ['ACTOR_BALANCE_DRIFT', f => { f.balances.deployer = '1'; }],
  ['PENDING_UNKNOWN_WITHDRAWALS', f => { f.saved.missing = true; }],
  ['PERMIT_EXPIRED_OR_FUTURE', f => { f.saved.now += 1000; }],
]) test(`funding approval/persistence: ${code} before private entry`, async () => {
  const f = setup();
  if (code !== 'ACTOR_NONCE_DRIFT') f.saved.onJournal = journal => {
    if (journal.permits?.length && journal.status !== 'FAIL_STOP') drift(f);
  };
  await assert.rejects(f.execute('one', code === 'ACTOR_NONCE_DRIFT' ? drift : undefined), { code });
  assert.equal(f.saved.journals.at(-1).permits.length, 1);
  assert.deepEqual(f.counts(), [1, 0, 0, 0]);
});
