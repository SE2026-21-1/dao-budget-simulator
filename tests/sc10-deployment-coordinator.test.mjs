import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeploymentPlan, validateDeploymentPlan, reconcileDeploymentPlan } from '../scripts/sc10_deployment_coordinator.mjs';
import { executeFundingSegment } from '../scripts/sc10_case_execution.mjs';
import { sha256, SOURCE } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

function fixture(strategy = 'EXISTING_SEGMENTS') {
  const c = fundingFixture();
  c.options.confirmationOptions = { pollMs: 1, timeoutMs: 100 };
  const plan = buildDeploymentPlan({ ...c.options, strategy, helperSource: c.options.helperSha,
    operationalPolicySha256: '8'.repeat(64), applicationReleaseSource: '9'.repeat(40) });
  const planBytes = encode(plan);
  const options = { ...c.options, planBytes, approvedPlanSha256: sha256(planBytes), stage: 'FUNDING' };
  return { c, plan, options };
}
async function complete(c) {
  for (let i = 0; i < 3; i++) await executeFundingSegment(await c.grant());
}
function noNewCapabilities(c, before) {
  assert.deepEqual([c.saved.loads, c.saved.signs, c.saved.sends, c.state.claims], before);
}
const counters = c => [c.saved.loads, c.saved.signs, c.saved.sends, c.state.claims];

test('approved plan binds all30 ordered operations, budgets and five distinct identities without conferring authority', () => {
  const { c, plan, options } = fixture('TRANSACTION_SCOPED_PROPOSED');
  assert.equal(validateDeploymentPlan(options).caseId, c.profile.caseId);
  assert.equal(plan.identities.deploymentSource, SOURCE);
  assert.notEqual(plan.identities.deploymentSource, plan.identities.helperSource);
  assert.notEqual(plan.identities.helperSource, plan.identities.applicationReleaseSource);
  assert.equal(plan.identities.evidenceSha256, null);
  assert.equal(plan.operations.length, 30);
  assert.deepEqual(plan.operations.map(row => row.operationId), [...c.profile.funding, ...c.profile.bootstrap, ...c.profile.demo].map(row => row.id));
  assert.deepEqual(plan.operations.slice(1).map(row => row.predecessor), plan.operations.slice(0, -1).map(row => row.operationId));
  assert.equal(plan.budget.totalBudgetWei, c.profile.totalBudgetWei);
  assert.deepEqual(plan.reviewBoundaries.FUNDING, [1, 2, 3, 4, 5, 6]);
  assert.equal(plan.reviewBoundaries.BOOTSTRAP.at(-1), 17);
  assert.match(plan.executionCompatibility, /^NOT_EXECUTABLE/);
  assert.deepEqual([plan.canSign, plan.canSend, plan.canResume], [false, false, false]);
  // A plan is not accepted by the old engine as an authority, even hash-approved.
  return assert.rejects(executeFundingSegment({ ...c.options, authorityBytes: options.planBytes,
    approvedAuthoritySha256: options.approvedPlanSha256 }), /INVALID_FUNDING_SEGMENT_AUTHORITY_SCHEMA/);
});

test('plan tampering, source drift and incompatible schedules fail before public RPC or signer work', async () => {
  for (const change of [p => { p.budget.totalBudgetWei = '1'; }, p => { p.operations.reverse(); },
    p => { p.identities.deploymentSource = '0'.repeat(40); }, p => { p.reviewBoundaries.FUNDING = [6]; },
    p => { p.unapproved = true; }]) {
    const { c, plan, options } = fixture();
    const altered = structuredClone(plan); change(altered);
    const planBytes = encode(altered);
    const result = await reconcileDeploymentPlan({ ...options, planBytes, approvedPlanSha256: sha256(planBytes) });
    assert.equal(result.status, 'BLOCKED'); assert.equal(result.confirmedPrefix, null);
    assert.equal(c.saved.rpc.length, 0); noNewCapabilities(c, [0, 0, 0, 0]);
  }
  const { c, options } = fixture();
  assert.equal((await reconcileDeploymentPlan({ ...options, approvedPlanSha256: '0'.repeat(64) })).errorCode, 'PLAN_SHA_MISMATCH');
  assert.equal((await reconcileDeploymentPlan({ ...options, helperSha: '0'.repeat(40) })).errorCode, 'PLAN_HELPER_OR_SCHEDULE_MISMATCH');
  assert.throws(() => buildDeploymentPlan({ ...c.options, helperSource: c.options.helperSha,
    applicationReleaseSource: '9'.repeat(40), operationalPolicySha256: '8'.repeat(64), segmentSize: 1 }), /INVALID_PLAN_STRATEGY/);
});

test('same raw six-operation campaign is independently observed without fee, persistence or successor capabilities', async () => {
  const { c, options } = fixture('TRANSACTION_SCOPED_PROPOSED');
  let observed = await reconcileDeploymentPlan(options);
  assert.equal(observed.status, 'PREFIX_K2_REVIEWABLE');
  assert.equal(observed.nextOperationForReview, c.profile.funding[0].id);
  assert(observed.operations.every(row => row.state === 'NOT_VERIFIED'));
  await executeFundingSegment(await c.grant());
  let before = counters(c), rpcOffset = c.saved.rpc.length;
  observed = await reconcileDeploymentPlan(options);
  assert.equal(observed.confirmedPrefix, 2);
  assert.equal(observed.nextOperationForReview, c.profile.funding[2].id);
  assert.equal(observed.operations[0].transactionHash, c.entries[0] && JSON.parse(c.entries[0].journalBytes).records[0].transactionHash);
  noNewCapabilities(c, before);
  assert(!c.saved.rpc.slice(rpcOffset).some(method => /send|estimateGas|gasPrice/.test(method)));
  for (let i = 0; i < 2; i++) await executeFundingSegment(await c.grant());
  before = counters(c); observed = await reconcileDeploymentPlan(options);
  assert.equal(observed.status, 'COMPLETE_K2'); assert.equal(observed.confirmedPrefix, 6);
  assert.equal(observed.nextOperationForReview, null);
  assert.equal(observed.deploymentVerification, 'DEPLOYMENT_INCOMPLETE');
  assert(observed.operations.every(row => row.state === 'CONFIRMED_K2'));
  assert.equal(observed.monitor.confirmationLatencyMs, null);
  assert.equal(observed.monitor.persistenceLatencyMs, null);
  assert.equal(observed.canSign, false); assert.equal(observed.canSend, false); assert.equal(observed.canResume, false);
  noNewCapabilities(c, before);
});

for (const failure of ['timeout', 'disconnect', 'wrong-chain', 'inconsistent-chain', 'nonce-drift', 'unsealed']) {
  test(`read-only ${failure} never infers an untouched prefix or loads a signer`, async () => {
    const { c, options } = fixture();
    const original = options.rpc;
    let chains = 0;
    const rpc = async (method, params) => {
      if (failure === 'timeout') return new Promise(() => {});
      if (failure === 'disconnect') throw new Error('SYNTHETIC_PRIVATE_ENDPOINT_MUST_NOT_LEAK');
      if (method === 'eth_chainId' && (failure === 'wrong-chain' || failure === 'inconsistent-chain' && chains++ > 0)) return '0x1';
      return original(method, params);
    };
    if (failure === 'nonce-drift') c.nonces.deployer = '99';
    if (failure === 'unsealed') c.state.active = true;
    const result = await reconcileDeploymentPlan({ ...options, rpc, rpcTimeoutMs: 5 });
    // An empty funding proof asks chainId once; force a second observation for drift below.
    if (failure === 'inconsistent-chain' && result.status !== 'BLOCKED') {
      const again = await reconcileDeploymentPlan({ ...options, rpc });
      assert.equal(again.status, 'BLOCKED'); assert.equal(again.confirmedPrefix, null);
    } else { assert.equal(result.status, 'BLOCKED'); assert.equal(result.confirmedPrefix, null); }
    assert(!JSON.stringify(result).includes('SYNTHETIC_PRIVATE_ENDPOINT'));
    noNewCapabilities(c, [0, 0, 0, 0]);
  });
}

for (const failure of ['missing-receipt', 'reverted-receipt', 'reorg']) {
  test(`previous completion is not cached across ${failure}`, async () => {
    const { c, options } = fixture(); await complete(c);
    assert.equal((await reconcileDeploymentPlan(options)).status, 'COMPLETE_K2');
    const before = counters(c), [hash, receipt] = c.receipts.entries().next().value;
    if (failure === 'missing-receipt') c.receipts.delete(hash);
    if (failure === 'reverted-receipt') c.receipts.set(hash, { ...receipt, status: '0x0' });
    if (failure === 'reorg') c.saved.reorg = true;
    const result = await reconcileDeploymentPlan(options);
    assert.equal(result.status, 'BLOCKED'); assert.equal(result.confirmedPrefix, null);
    noNewCapabilities(c, before);
  });
}

test('an in-flight pending identity is HOLD, never a new authorization or NOT_EXECUTED', async () => {
  const { c, options } = fixture(); c.saved.mode = 'PENDING';
  await assert.rejects(executeFundingSegment(await c.grant()));
  const before = counters(c), result = await reconcileDeploymentPlan(options);
  assert.equal(result.status, 'PENDING_HOLD'); assert.equal(result.confirmedPrefix, 0);
  assert.equal(result.operations[0].state, 'PENDING_HOLD');
  assert.equal(result.nextOperationForReview, null);
  noNewCapabilities(c, before);
});

test('CLI rejects execution commands without opening files or RPC', async t => {
  const { main } = await import('../scripts/sc10_deployment_coordinator_cli.mjs');
  t.mock.method(console, 'error', () => {});
  assert.equal(await main(['execute']), 1);
  assert.equal(await main(['execute-segment']), 1);
});
