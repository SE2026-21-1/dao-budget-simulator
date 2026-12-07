// Wire versions bind maximum lifetime, never refresh an approved authority.
// Deadline-admission thresholds are a separate, unchanged contract.
export const PROFILE_TTL300 = 'dao-budget-sc10-case-profile-v1';
export const PROFILE_TTL480 = 'dao-budget-sc10-case-profile-v2';
export const TARGET_AUTHORITY_TTL_SECONDS = 480;
const profiles = new Map([[PROFILE_TTL300, 300], [PROFILE_TTL480, 480]]);
const authorities = new Map([
  ['dao-budget-sc10-case-authority-v1', 300],
  ['dao-budget-sc10-case-authority-v2', 480],
  ['dao-budget-sc10-bootstrap-segment-authority-v1', 300],
  ['dao-budget-sc10-bootstrap-segment-authority-v2', 480],
  ['dao-budget-sc10-funding-segment-authority-v1', 300],
  ['dao-budget-sc10-funding-segment-authority-v2', 300],
  ['dao-budget-sc10-funding-segment-authority-v3', 480],
]);
export const profileLifetimeSeconds = format => profiles.get(format);
export const authorityLifetimeSeconds = format => authorities.get(format);
