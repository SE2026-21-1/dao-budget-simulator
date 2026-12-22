import { generateKeyPairSync, sign } from 'node:crypto';
import { inventory } from '../../scripts/sc10_tx_direct.mjs';
import { ENDPOINT, SOURCE, sha256, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { buildDeploymentPlan } from '../../scripts/sc10_deployment_coordinator.mjs';
import { reviewPacket } from '../../scripts/sc10_tx_packet.mjs';
import { encode, fundingFixture } from './sc10-funding-synthetic.mjs';

export const caseId = 'sc10-fresh-00000000-0000-4000-8000-000000000001';
export function setup(options = fundingFixture(2, PROFILE_TTL480, { caseId }).options, quoteMs = 500) {
  const context = validateCaseProfile(options);
  const pins = { helper: options.helperSha, policy: 'a'.repeat(64), application: 'b'.repeat(40),
    deploymentSource: SOURCE, endpoint: ENDPOINT, chainId: '11155111', wrapper: 'c'.repeat(64) };
  const planBytes = encode(buildDeploymentPlan({ ...options, helperSource: pins.helper, operationalPolicySha256: pins.policy,
    applicationReleaseSource: pins.application, strategy: 'TRANSACTION_SCOPED_PROPOSED' }));
  const input = { ...options, planBytes, approvedPlanSha256: sha256(planBytes) };
  const packet = reviewPacket(input, pins);
  const pair = generateKeyPairSync('ed25519');
  const signature = message => sign(null, Buffer.from(message), pair.privateKey).toString('hex');
  const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex');
  const dossier = 'sc10-fresh-txr1-20261219-01', operator = 'dung0611', witness = 'nvdungmim', challenge = 'd'.repeat(64);
  const enrollment = encode({ dossier, operator, witness, publicKey, challenge,
    signature: signature(JSON.stringify(['SC10/TX-r1/ENROLL', dossier, operator, witness, publicKey, challenge])) });
  const review = { publicKey, enrollmentSha256: sha256(enrollment), installationSha256: sha256(encode(pins)),
    packetSha256: sha256(JSON.stringify(packet, null, 2) + '\n'), approvedTipWei: 1,
    quoteMs, loadMs: 80, signMs: 20, dispatchMs: 10 };
  const config = { input, pins, enrollment, review, approvedReviewSha256: sha256(encode(review)) };
  const session = { sessionId: 'synthetic-only', createdAt: new Date(1000).toISOString(), expiresAt: new Date(950 + quoteMs).toISOString(),
    custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' };
  const proof = { status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix: 0, historySha256: sha256('[]'), prefixProofSha256: sha256('proof') };
  const anchor = { number: '10', hash: '0x' + 'a'.repeat(64) };
  const make = (stage, prefix = 0) => inventory(context, { ...proof, confirmedPrefix: prefix }, stage, review, pins.helper, anchor,
    stage === 'FUNDING' ? session : { ...session, sixSignerTrust: session.backup }, sha256('{}'));
  return { config, context, make, ask: ({ message }) => signature(message) };
}

// Independent wire encoder. Only synthetic Ed25519 keys, never an EOA.
export function activationFixture(f) {
  const pair = generateKeyPairSync('ed25519');
  const issuer = 'nvdungmim', { accountsSha256, profileSha256 } = f.context;
  const root = { issuer, publicKey: pair.publicKey, caseId, accountsSha256 };
  const intakeBytes = encode({ status: 'EXTERNAL_INTAKE_RECONCILED_K2', chainId: '11155111', caseId,
    accountsSha256, profileSha256, reconciliationSha256: sha256('synthetic intake') });
  function issue(order, dependency = intakeBytes, chain = '11155111', dossier = 'sc10-fresh-txr1-20261219-01') {
    const authorityBytes = encode(order), inventorySha256 = sha256(authorityBytes);
    const stage = order.stage, funding = stage === 'FUNDING', prerequisiteSha256 = sha256(dependency);
    const message = encode(['SC10/TX-r1/STAGE/v1', dossier, chain, issuer, stage, inventorySha256,
      funding ? 'EXTERNAL_INTAKE_RECONCILED_K2' : 'F6_COMPLETE_K2', prerequisiteSha256]);
    const signature = sign(null, message, pair.privateKey).toString('hex');
    return { authorityBytes, approvedAuthoritySha256: inventorySha256, approvedReviewSha256: f.config.approvedReviewSha256,
      activationBytes: encode({ inventorySha256, issuer, stage, prerequisiteSha256, signature }),
      ...(funding ? { intakeBytes: dependency } : { fundingJournalBytes: dependency, approvedFundingJournalSha256: prerequisiteSha256 }) };
  }
  return { root, issue };
}
