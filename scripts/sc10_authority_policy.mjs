// Wire versions bind maximum lifetime, never refresh an approved authority.
// Historical admission stays unchanged; funding V4/V5 bind the same remaining-path model.
export const PROFILE_TTL300 = 'dao-budget-sc10-case-profile-v1';
export const PROFILE_TTL480 = 'dao-budget-sc10-case-profile-v2';
export const PROFILE_TTL720 = 'dao-budget-sc10-case-profile-v3';
export const TARGET_AUTHORITY_TTL_SECONDS = 480;
const profiles = new Map([[PROFILE_TTL300, 300], [PROFILE_TTL480, 480], [PROFILE_TTL720, 720]]);
const authorities = new Map([
  ['dao-budget-sc10-case-authority-v1', 300],
  ['dao-budget-sc10-case-authority-v2', 480],
  ['dao-budget-sc10-bootstrap-segment-authority-v1', 300],
  ['dao-budget-sc10-bootstrap-segment-authority-v2', 480],
  ['dao-budget-sc10-funding-segment-authority-v1', 300],
  ['dao-budget-sc10-funding-segment-authority-v2', 300],
  ['dao-budget-sc10-funding-segment-authority-v3', 480],
  ['dao-budget-sc10-funding-segment-authority-v4', 480],
  ['dao-budget-sc10-funding-segment-authority-v5', 720],
]);
export const profileLifetimeSeconds = format => profiles.get(format);
export const authorityLifetimeSeconds = format => authorities.get(format);
