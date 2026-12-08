import assert from 'node:assert/strict';

export const FUNDING_DEADLINE_ADMISSION = Object.freeze({
  format: 'dao-budget-sc10-deadline-admission-v1',
  beforeClaimMs: 300000, beforePrivateMs: 240000,
  beforeSignMs: 120000, beforeDispatchMs: 30000,
});

// Planning budgets are assumptions, not network/KDF upper bounds. Enforce the
// selected minimum time at runtime instead of claiming that a model proves GO.
export function fundingTiming(policy) {
  assert.equal(policy.format, 'sc10-funding-222-timing-policy-v3');
  assert.equal(policy.status, 'OWNER_REVIEW_REQUIRED');
  assert.equal(policy.targetAuthorityTtlSeconds, 480);
  assert.equal(policy.boundProfileTtlSeconds, 480);
  assert.equal(policy.ownerScheduleSelected, '2/2/2');
  const d = policy.deadlineAdmission;
  assert.deepEqual(d, FUNDING_DEADLINE_ADMISSION,
    'The versioned funding policy must retain its exact selected deadlines');
  const execute = policy.minimumSecondsBeforeExecute;
  const privateInput = policy.minimumSecondsBeforePrivateInput;
  assert.equal(execute, 400);
  assert.equal(privateInput, 300);
  return Object.freeze({ minimumSecondsBeforeExecute: execute,
    minimumSecondsBeforePrivateInput: privateInput,
    deadlineAdmission: Object.freeze({ ...d }) });
}

export function checkAuthorityTiming(authority, policy) {
  const timing = fundingTiming(policy);
  assert.equal(authority.format, 'dao-budget-sc10-funding-segment-authority-v3');
  assert.equal(authority.maxAgeSeconds, 480);
  assert.deepEqual(authority.deadlineAdmission, timing.deadlineAdmission,
    'Authority must bind the exact displayed timing policy');
  return timing;
}
