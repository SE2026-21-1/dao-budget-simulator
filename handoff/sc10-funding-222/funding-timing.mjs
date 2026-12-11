import assert from 'node:assert/strict';
import {selectedFundingBudget,validateFundingBudget} from '../../scripts/sc10_funding_budget.mjs';
import {SHARED_DEADLINE_FORMAT,SHARED_DEADLINE_AUTHORITY_FORMAT} from '../../scripts/sc10_execution_deadline.mjs';

export const FUNDING_DEADLINE_ADMISSION = Object.freeze({
  format: 'dao-budget-sc10-deadline-admission-v1',
  beforeClaimMs: 300000, beforePrivateMs: 240000,
  beforeSignMs: 120000, beforeDispatchMs: 30000,
});

// Planning budgets are assumptions, not network/KDF upper bounds. Enforce the
// selected minimum time at runtime instead of claiming that a model proves GO.
export function fundingTiming(policy) {
  const sharedDeadline = policy.format === 'sc10-funding-222-timing-policy-v6';
  const ttl = sharedDeadline || policy.format === 'sc10-funding-222-timing-policy-v5' ? 720 : 480;
  assert(['sc10-funding-222-timing-policy-v4', 'sc10-funding-222-timing-policy-v5', 'sc10-funding-222-timing-policy-v6'].includes(policy.format));
  if (sharedDeadline) for (const [key, value] of Object.entries({
    installationFormat: 'sc10-funding-222-approved-installation-v5', authorityFormat: SHARED_DEADLINE_AUTHORITY_FORMAT,
    executionCommand: 'execute-deadline-segment', sharedDeadlineFormat: SHARED_DEADLINE_FORMAT
  })) assert.equal(policy[key], value);
  assert.equal(policy.status, 'OWNER_REVIEW_REQUIRED');
  assert.equal(policy.targetAuthorityTtlSeconds, ttl);
  assert.equal(policy.boundProfileTtlSeconds, ttl);
  assert.equal(policy.ownerScheduleSelected, '2/2/2');
  const d = policy.deadlineAdmission;
  assert.deepEqual(d, FUNDING_DEADLINE_ADMISSION,
    'The versioned funding policy must retain its exact selected deadlines');
  const execute = policy.minimumSecondsBeforeExecute;
  const privateInput = policy.minimumSecondsBeforePrivateInput;
  assert.equal(execute, 400);
  assert.equal(privateInput, 300);
  assert.deepEqual(policy.remainingPathBudgets,[0,1,2,3,4,5].map(prefix=>selectedFundingBudget(prefix,Math.floor(prefix/2)*2+2)),
    'The displayed remaining-path assumptions must match the versioned funding model');
  return Object.freeze({ minimumSecondsBeforeExecute: execute,
    minimumSecondsBeforePrivateInput: privateInput,
    deadlineAdmission: Object.freeze({ ...d }),
    remainingPathBudgets: structuredClone(policy.remainingPathBudgets) });
}

export function checkAuthorityTiming(authority, policy) {
  const timing = fundingTiming(policy);
  const sharedDeadline = policy.format === 'sc10-funding-222-timing-policy-v6';
  const candidate = sharedDeadline || policy.format === 'sc10-funding-222-timing-policy-v5';
  assert.equal(authority.format, sharedDeadline ? SHARED_DEADLINE_AUTHORITY_FORMAT : candidate ? 'dao-budget-sc10-funding-segment-authority-v5' : 'dao-budget-sc10-funding-segment-authority-v4');
  assert.equal(authority.maxAgeSeconds, candidate ? 720 : 480);
  if (sharedDeadline) assert.deepEqual(authority.sharedDeadline, {format: SHARED_DEADLINE_FORMAT, expiresAt: authority.expiresAt});
  assert.deepEqual(authority.deadlineAdmission, timing.deadlineAdmission,
    'Authority must bind the exact displayed timing policy');
  validateFundingBudget(authority.remainingPathBudget,authority.fromPrefix,authority.toPrefix);
  assert.deepEqual(authority.remainingPathBudget,
    timing.remainingPathBudgets.find(budget=>budget.fromPrefix===authority.fromPrefix),
    'Authority must bind the displayed prefix-specific remaining-path budget');
  if (sharedDeadline) {
    assert.equal(Date.parse(authority.expiresAt) - Date.parse(authority.createdAt), 720000);
    assert.equal(new Date(Date.parse(authority.expiresAt)).toISOString(), authority.expiresAt);
    assert.equal(new Date(Date.parse(authority.createdAt)).toISOString(), authority.createdAt);
  }
  return timing;
}
