import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { authenticate, verifyEvidence } from './helpers/sc10-b-evidence.mjs';
import { reviewer } from './helpers/sc10-b-ledger.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';

const digest = value => sha256(JSON.stringify(value, null, 2) + '\n');

test('offline admission binds enrollment, complete plan and the unrenewable original window across restart', async () => {
  const { profile, accounts, saved } = fundingFixture();
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const { review } = reviewer(plan, () => saved.now);
  const context = { profile, accounts };
  await assert.rejects(authenticate(context, review, saved.now), /DISPOSABLE_CASE_REQUIRED/);
  // Exercise the admission wire with the disposable naming and file encoding.
  profile.caseId = `sc10-synthetic-owned-fork-${accounts.deployer.slice(2).toLowerCase()}`;
  context.accountsSha256 = profile.accountsSha256 = digest(profile.manifestTemplate.roleMap);
  context.profileSha256 = digest(profile);
  const pins = JSON.parse(JSON.stringify(await authenticate(context, review, saved.now)));
  const replay = (evidence, at = saved.now) => verifyEvidence(context, structuredClone(review), evidence, at);
  replay(pins, pins.expiresAt - 1);
  assert.throws(() => replay(pins, pins.expiresAt), /DIRECT_NOT_ACTIVATED/);
  await assert.rejects(authenticate(context, review, saved.now + 1), /ENROLLMENT_REQUIRED/);
  assert.throws(() => replay({ ...pins, createdAt: new Date(saved.now + 1).toISOString(),
    expiresAt: pins.expiresAt + 1 }, saved.now + 1), /DIRECT_NOT_ACTIVATED/);
  for (const field of ['activation', 'enrollment']) {
    const forged = structuredClone(pins);
    forged.evidence[field].signature = '0'.repeat(128);
    assert.throws(() => replay(forged), /DIRECT_NOT_ACTIVATED|INVALID_ENROLLMENT_PROOF/);
  }
  profile.demo.at(-1).valueWei = '1';
  context.profileSha256 = digest(profile);
  assert.throws(() => replay(pins), /PLAN_BINDING/);
});
