// Offline admission rehearsal only. Direct's production trust root stays null.
import assert from 'node:assert/strict';
import { createPublicKey, randomBytes, sign } from 'node:crypto';
import { profileLifetimeSeconds } from '../../scripts/sc10_authority_policy.mjs';
import { SOURCE, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { dossier, verifyStageEvidence } from '../../scripts/sc10_tx_activation.mjs';
import { inventory, verifyEnrollment } from '../../scripts/sc10_tx_direct.mjs';
import { operatorKey } from '../../scripts/sc10_tx_operator.mjs';
import { activationFixture, caseId as shadowId } from './sc10-direct-synthetic.mjs';
import { encode } from './sc10-funding-synthetic.mjs';

const digest = value => sha256(encode(value));
const fileDigest = value => sha256(JSON.stringify(value, null, 2) + '\n');
const enrollments = new WeakMap();
const issuer = 'nvdungmim';

// Keep only the public proof, outside the exact operator decision wire shape.
export function enroll(review, privateKey) {
  const { publicKey } = review, operator = 'dung0611', challenge = randomBytes(32).toString('hex');
  const message = encode(['SC10/TX-r1/ENROLL', dossier, operator, issuer, publicKey, challenge]);
  const signature = sign(null, message, privateKey).toString('hex');
  enrollments.set(review, { dossier, operator, witness: issuer, publicKey, challenge, signature });
}

function admission(context, review, enrollment, createdAt) {
  const { profile, accounts, accountsSha256, profileSha256 } = context;
  const caseId = `sc10-synthetic-owned-fork-${accounts.deployer.slice(2).toLowerCase()}`;
  assert.equal(profile.caseId, caseId, 'DISPOSABLE_CASE_REQUIRED');
  assert.equal(profile.deploymentSource, SOURCE);
  assert.equal(profile.chainId, '11155111');
  assert.equal(fileDigest(profile), profileSha256, 'PROFILE_BINDING');
  assert.equal(fileDigest(profile.manifestTemplate.roleMap), accountsSha256, 'ACCOUNT_BINDING');
  assert.equal(profile.accountsSha256, accountsSha256);
  assert.deepEqual(accounts, profile.manifestTemplate.roleMap.accounts);
  operatorKey(review);
  assert.equal(review.packetSha256, digest([...profile.funding, ...profile.bootstrap, ...profile.demo]), 'PLAN_BINDING');
  const enrollmentSha256 = digest(enrollment);
  assert.equal(verifyEnrollment(encode(enrollment), enrollmentSha256), review.publicKey, 'OPERATOR_KEY_MISMATCH');
  const lifetimeMs = profileLifetimeSeconds(profile.format) * 1000;
  assert.equal(lifetimeMs, profile.policy.ttlSeconds * 1000);
  const expiresAt = Date.parse(createdAt) + lifetimeMs;

  // The independent fixture uses a reserved fresh UUID on its wire. Never
  // rewrite the profile or proposal data. Commit the actual disposable ID,
  // original file digests and entire plan under that synthetic alias.
  const scope = { domain: 'OWNED_ANVIL_OPTION_B_ONLY', caseId, shadowId, accountsSha256, profileSha256,
    packetSha256: review.packetSha256, realTransactionAuthority: false };
  const installationSha256 = digest({ scope, source: SOURCE, bindings: profile.sourceBindings });
  const directReview = { ...review, enrollmentSha256, installationSha256, approvedTipWei: 1 };
  const reconciliationSha256 = digest({ scope, nonces: profile.initialNonces, balances: profile.initialBalancesWei });
  const intakeBytes = encode({ status: 'EXTERNAL_INTAKE_RECONCILED_K2', chainId: profile.chainId,
    caseId: shadowId, accountsSha256, profileSha256, reconciliationSha256 });
  // This is the synthetic opening inventory, not a claim of on-chain K2
  // completion or a replacement for the subsequent per-row decisions.
  const proof = { status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix: 0, historySha256: digest([]),
    prefixProofSha256: sha256(intakeBytes) };
  const anchor = { number: '0', hash: `0x${profile.basisSha256}` };
  const session = { sessionId: digest(scope), createdAt, expiresAt: new Date(expiresAt).toISOString(),
    custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' };
  const order = inventory({ profile: { ...profile, caseId: shadowId }, accountsSha256, profileSha256 },
    proof, 'FUNDING', directReview, installationSha256.slice(0, 40), anchor, session);
  const input = { authorityBytes: encode(order), approvedAuthoritySha256: digest(order),
    approvedReviewSha256: digest(directReview), intakeBytes };
  return { input, window: { createdAt, expiresAt, lifetimeMs } };
}

const issuers = new WeakMap();

export async function authenticate(context, review, nowMs) {
  const enrollment = enrollments.get(review);
  assert.ok(enrollment, 'ENROLLMENT_REQUIRED');
  const { input, window } = admission(context, review, enrollment, new Date(nowMs).toISOString());
  const { root, issue } = activationFixture({ context, config: input });
  issuers.set(review, issue);
  const { activationBytes } = issue(JSON.parse(input.authorityBytes), input.intakeBytes);
  verifyStageEvidence(root, { ...input, activationBytes }, nowMs);
  enrollments.delete(review);
  return { ...window, evidence: { enrollment, activation: JSON.parse(activationBytes),
    issuerPublicKey: root.publicKey.export({ format: 'der', type: 'spki' }).toString('hex') } };
}

// The owner retains the original pins independently of the ledger. Rebuild
// the inventory and prerequisite, never trust a serialized replacement order.
export function verifyEvidence(context, review, pins, nowMs) {
  const { enrollment, activation, issuerPublicKey } = pins.evidence;
  const { input, window } = admission(context, review, enrollment, pins.createdAt);
  assert.equal(pins.expiresAt, window.expiresAt, 'SESSION_EXPIRY');
  assert.equal(pins.lifetimeMs, window.lifetimeMs, 'SESSION_LIFETIME');
  assert.match(issuerPublicKey, /^[a-f0-9]{88}$/);
  const publicKey = createPublicKey({ key: Buffer.from(issuerPublicKey, 'hex'), format: 'der', type: 'spki' });
  verifyStageEvidence({ issuer, publicKey, caseId: shadowId, accountsSha256: context.accountsSha256 },
    { ...input, activationBytes: encode(activation) }, nowMs);
}

// Bind each storage segment to a fresh single-row decision, sealed K2 prefix and
// actual receipt anchor. The synthetic funding projection is not a Direct
// store and is never passed to originalFunding or a live command.
export function segment(context, review, pins, records, previous, anchor, openedAt, at, retained) {
  // Verify the original enrollment at issuance, not as current authorization.
  verifyEvidence(context, review, pins, Date.parse(pins.createdAt));
  assert.ok(openedAt >= Date.parse(pins.createdAt), 'SESSION_ROLLBACK');
  const { input } = admission(context, review, pins.evidence.enrollment, new Date(openedAt).toISOString());
  const first = JSON.parse(input.authorityBytes);
  const bootstrap = records.length >= 6;
  const stage = bootstrap ? 'BOOTSTRAP' : 'FUNDING';
  const proof = { status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix: records.length - (bootstrap ? 6 : 0),
    historySha256: digest(records), prefixProofSha256: previous };
  const session = { ...first, sessionId: digest([first.sessionId, previous]),
    ...(bootstrap ? { sixSignerTrust: 'CONFIRMED_BY_OWNER' } : {}) };
  let dependency = input.intakeBytes;
  if (bootstrap) {
    const history = [0, 2, 4].map(fromPrefix => ({ claim: { fromPrefix, toPrefix: fromPrefix + 2 },
      records: records.slice(fromPrefix, fromPrefix + 2) }));
    dependency = encode({ format: 'dao-budget-sc10-funding-campaign-evidence-v1', status: 'COMPLETE_K2',
      stage: 'FUNDING', chainId: '11155111', confirmations: '2', caseId: shadowId, helperSha: first.helperSha,
      profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, deploymentSource: SOURCE,
      campaignId: first.campaignId, segmentSize: 2, history, historySha256: digest(history),
      prefixProofSha256: digest(records.slice(0, 6)) });
  }
  const order = inventory({ ...context, profile: { ...context.profile, caseId: shadowId } }, proof, stage,
    first.review, first.helperSha, anchor, session, bootstrap ? sha256(dependency) : undefined);
  const activation = retained ?? JSON.parse(issuers.get(review)(order, dependency).activationBytes);
  const publicKey = createPublicKey({ key: Buffer.from(pins.evidence.issuerPublicKey, 'hex'), format: 'der', type: 'spki' });
  verifyStageEvidence({ issuer, publicKey, caseId: shadowId, accountsSha256: context.accountsSha256 },
    { authorityBytes: encode(order), approvedAuthoritySha256: digest(order), activationBytes: encode(activation),
      approvedReviewSha256: input.approvedReviewSha256, ...(bootstrap
        ? { fundingJournalBytes: dependency, approvedFundingJournalSha256: sha256(dependency) }
        : { intakeBytes: dependency }) }, at);
  return activation;
}
