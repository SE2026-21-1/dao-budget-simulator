import assert from 'node:assert/strict';

// Planning budgets are assumptions, not network/KDF upper bounds. Enforce the
// selected minimum time at runtime instead of claiming that a model proves GO.
export function fundingTiming(policy) {
  assert.equal(policy.format, 'sc10-funding-222-timing-policy-v3');
  assert.equal(policy.status, 'OWNER_REVIEW_REQUIRED');
  assert.equal(policy.targetAuthorityTtlSeconds, 480);
  assert.equal(policy.boundProfileTtlSeconds, 480);
  assert.equal(policy.ownerScheduleSelected, '2/2/2');
  const d = policy.deadlineAdmission;
  const fields = ['beforeClaimMs', 'beforePrivateMs', 'beforeSignMs', 'beforeDispatchMs'];
  assert(d && typeof d === 'object' && !Array.isArray(d));
  assert.deepEqual(Object.keys(d).sort(), ['format', ...fields].sort());
  assert.equal(d.format, 'dao-budget-sc10-deadline-admission-v1');
  assert(fields.every((key, i) => Number.isSafeInteger(d[key]) && d[key] > 0
    && d[key] <= 300000 && (!i || d[key] <= d[fields[i - 1]])));
  const execute = policy.minimumSecondsBeforeExecute;
  const privateInput = policy.minimumSecondsBeforePrivateInput;
  assert(Number.isSafeInteger(execute) && Number.isSafeInteger(privateInput));
  assert(privateInput > 20 && privateInput <= execute && execute < 480);
  assert(execute * 1000 >= d.beforeClaimMs);
  assert(privateInput * 1000 >= d.beforePrivateMs);
  assert(d.beforeSignMs > d.beforeDispatchMs);
  // The selected policy promises a 30-second local dispatch reserve, not an
  // inclusion guarantee. Refuse policy edits that silently remove that reserve.
  assert(d.beforeDispatchMs >= 30000);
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
