// Detached admission of ONE Direct inventory. Not an operator decision, a
// replacement for the original ledger, or permission to sign a transaction.
import { verify } from 'node:crypto';
import { CaseError, SOURCE, sha256, uint } from './sc10_case_profile.mjs';
import { bounded, nextBootstrap } from './sc10_bootstrap_schedule.mjs';
import { directFormat } from './sc10_transaction_permit.mjs';
import { freshCase, operatorKey } from './sc10_tx_operator.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

export const dossier = 'sc10-fresh-txr1-20261219-01';
const check = ok => { if (!ok) throw new CaseError('DIRECT_NOT_ACTIVATED'); };
const hash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
const canonicalTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const inventoryFields = ['format', 'caseId', 'campaignId', 'stage', 'owner', 'deploymentSource', 'helperSha',
  'profileSha256', 'accountsSha256', 'review', 'sessionId', 'createdAt', 'expiresAt', 'custodyExclusiveUse',
  'backup', 'anchor', 'fromPrefix', 'toPrefix', 'feeCapWei', 'totalBudgetWei', 'fundingOutflowCapWei',
  'historySha256', 'prefixProofSha256'];

// The offline encoder and Direct producer must agree before signing. Actual
// proof contents, installation and budget still require independent replay.
export function validateInventory(order) {
  const { stage, sessionId, createdAt, expiresAt, helperSha, anchor, fromPrefix, toPrefix } = order;
  const funding = stage === 'FUNDING';
  const fields = funding ? ['segmentSize'] : ['scheduleVersion', 'fundingJournalSha256', 'sixSignerTrust'];
  check(Object.keys(order).length === inventoryFields.length + fields.length &&
    inventoryFields.every(k => Object.hasOwn(order, k)) && fields.every(k => Object.hasOwn(order, k)));
  check((funding || stage === 'BOOTSTRAP') && order.format === directFormat &&
    typeof order.caseId === 'string' && freshCase(order.caseId) && order.owner === 'dung0611' &&
    order.campaignId === `direct-${stage.toLowerCase()}-${order.caseId}` && order.deploymentSource === SOURCE &&
    typeof helperSha === 'string' && /^[0-9a-f]{40}$/.test(helperSha) && !/^0+$/.test(helperSha) &&
    [order.profileSha256, order.accountsSha256, order.historySha256, order.prefixProofSha256].every(hash));
  check(typeof sessionId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(sessionId) &&
    canonicalTime(createdAt) && canonicalTime(expiresAt) && Date.parse(createdAt) < Date.parse(expiresAt) &&
    order.custodyExclusiveUse === 'CONFIRMED_BY_OWNER' && order.backup === order.custodyExclusiveUse);
  check(anchor && Object.keys(anchor).length === 2 && typeof anchor.hash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(anchor.hash));
  uint(anchor.number);
  check(uint(order.feeCapWei) > 0n && uint(order.totalBudgetWei) > uint(order.fundingOutflowCapWei) &&
    order.fundingOutflowCapWei !== '0');
  check(funding ? [0, 2, 4].includes(fromPrefix) && toPrefix === fromPrefix + 2 && order.segmentSize === 2
    : order.sixSignerTrust === order.custodyExclusiveUse && order.scheduleVersion === bounded.version &&
      hash(order.fundingJournalSha256) && Number.isInteger(toPrefix) && toPrefix === nextBootstrap(fromPrefix, bounded));
}

// No runtime source of trust. A separate group decision and reviewed pin
// BEFORE freezing the helper are required. Never take this from options.
const trustedAuthority = null;
export function requireActivation(input) {
  verifyStageEvidence(trustedAuthority, input, Date.now());
}

// Pure offline verification with an independently supplied Ed25519 public
// KeyObject. No return token or mutable registration consumed by Direct.
export function verifyStageEvidence(root, input, now) {
  check(root && input.activationBytes instanceof Uint8Array && input.activationBytes.length <= 2048);
  const grant = parsePublicJson(input.activationBytes);
  check(grant && Object.keys(grant).sort().join() === 'inventorySha256,issuer,prerequisiteSha256,signature,stage' &&
    typeof grant.signature === 'string' && /^[a-f0-9]{128}$/.test(grant.signature));
  const message = stageMessage(root, input, grant, now);
  check(verify(null, message, root.publicKey, Buffer.from(grant.signature, 'hex')));
}

// Offline encoding only. Direct never consumes a caller's choice of root.
export function stageMessage(root, input, grant, now) {
  check(root?.publicKey?.type === 'public' && root.publicKey.asymmetricKeyType === 'ed25519' &&
    root.issuer === 'nvdungmim' && hash(root.accountsSha256));
  const { authorityBytes, approvedAuthoritySha256, approvedReviewSha256,
    approvedFundingJournalSha256, fundingJournalBytes } = input;
  check(authorityBytes instanceof Uint8Array && sha256(authorityBytes) === approvedAuthoritySha256);
  const order = parsePublicJson(authorityBytes);
  check(grant.issuer === root.issuer && grant.inventorySha256 === approvedAuthoritySha256 && hash(grant.prerequisiteSha256));
  validateInventory(order);
  const { stage, review } = order;
  check(order.caseId === root.caseId && order.accountsSha256 === root.accountsSha256 && stage === grant.stage &&
    Number.isSafeInteger(now) && Date.parse(order.createdAt) <= now && now < Date.parse(order.expiresAt));
  // The inventory commits to the original session window, prefix proof and
  // review (enrollment, installed policy/app/helper, packet and allowances).
  check(hash(review?.enrollmentSha256) && hash(review.installationSha256) && hash(review.packetSha256) &&
    sha256(JSON.stringify(review)) === approvedReviewSha256 && !operatorKey(review).equals(root.publicKey));
  const funding = stage === 'FUNDING';
  if (funding) {
    check(approvedFundingJournalSha256 === undefined && fundingJournalBytes === undefined);
    check(input.intakeBytes instanceof Uint8Array && input.intakeBytes.length > 0 &&
      sha256(input.intakeBytes) === grant.prerequisiteSha256);
    const intake = parsePublicJson(input.intakeBytes);
    check(intake.status === 'EXTERNAL_INTAKE_RECONCILED_K2' && intake.chainId === '11155111' &&
      intake.caseId === order.caseId && intake.accountsSha256 === order.accountsSha256 &&
      intake.profileSha256 === order.profileSha256 && hash(intake.reconciliationSha256));
  } else {
    check(input.intakeBytes === undefined);
    // originalFunding verifies seals and retained bytes; fundingPrerequisite
    // replays the complete K2 campaign before a bootstrap decision.
    check(order.fundingJournalSha256 === approvedFundingJournalSha256 &&
      grant.prerequisiteSha256 === approvedFundingJournalSha256 && fundingJournalBytes instanceof Uint8Array &&
      sha256(fundingJournalBytes) === approvedFundingJournalSha256);
    const exportF = parsePublicJson(fundingJournalBytes);
    check(exportF.status === 'COMPLETE_K2' && exportF.stage === 'FUNDING' && exportF.chainId === '11155111' &&
      exportF.confirmations === '2' && exportF.caseId === order.caseId && exportF.helperSha === order.helperSha &&
      exportF.profileSha256 === order.profileSha256 && exportF.accountsSha256 === order.accountsSha256 &&
      exportF.format === 'dao-budget-sc10-funding-campaign-evidence-v1' && exportF.deploymentSource === SOURCE &&
      exportF.campaignId === `direct-funding-${order.caseId}` && exportF.segmentSize === 2 &&
      hash(exportF.historySha256) && hash(exportF.prefixProofSha256) && Array.isArray(exportF.history) &&
      exportF.history.length === 3 && exportF.history.every(({ claim }, i) =>
        claim?.fromPrefix === i * 2 && claim.toPrefix === i * 2 + 2));
  }
  const message = JSON.stringify(['SC10/TX-r1/STAGE/v1', dossier, '11155111', root.issuer, stage,
    approvedAuthoritySha256, funding ? 'EXTERNAL_INTAKE_RECONCILED_K2' : 'F6_COMPLETE_K2', grant.prerequisiteSha256]);
  return Buffer.from(message);
}

export function pinnedStageMessage(input, grant) {
  return stageMessage(trustedAuthority, input, grant, Date.now());
}
