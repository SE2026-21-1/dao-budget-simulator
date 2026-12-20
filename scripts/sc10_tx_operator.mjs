// Inactive TX-r1 adapter. A detached operator decision is not a chain signature.
// No transport, private material, clock defaults, retry or automatic approval here.
import { createPublicKey, verify } from 'node:crypto';
import { CaseError, sha256 } from './sc10_case_profile.mjs';

const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const digest = value => sha256(JSON.stringify(value));
const positive = value => Number.isSafeInteger(value) && value > 0;

// Integer wei per gas, pinned in the independent Direct review. Neither the
// provider suggestion nor a synthetic rehearsal can choose this minimum.
export function reviewedTip(review) {
  const tip = review?.approvedTipWei;
  check(positive(tip) && tip <= 500000000, 'INVALID_APPROVED_TIP');
  return BigInt(tip);
}

export function operatorKey(review) {
  const direct = review && Object.hasOwn(review, 'enrollmentSha256');
  if (direct) reviewedTip(review);
  if (direct) check([review.enrollmentSha256, review.installationSha256].every(value =>
    typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)), 'INVALID_OPERATOR_POLICY');
  check(review && Object.keys(review).sort().join() === (direct
    ? 'approvedTipWei,dispatchMs,enrollmentSha256,installationSha256,loadMs,packetSha256,publicKey,quoteMs,signMs'
    : 'dispatchMs,loadMs,packetSha256,publicKey,quoteMs,signMs') &&
    /^[0-9a-f]{64}$/.test(review.packetSha256) && typeof review.publicKey === 'string' &&
    /^[0-9a-f]{88}$/.test(review.publicKey) && [review.loadMs, review.signMs, review.dispatchMs, review.quoteMs].every(positive) &&
    review.quoteMs > review.loadMs && review.loadMs >= review.signMs && review.signMs >= review.dispatchMs, 'INVALID_OPERATOR_POLICY');
  const key = createPublicKey({ key: Buffer.from(review.publicKey, 'hex'), type: 'spki', format: 'der' });
  check(key.asymmetricKeyType === 'ed25519' && key.export({ type: 'spki', format: 'der' }).toString('hex') === review.publicKey,
    'INVALID_OPERATOR_KEY');
  return key;
}

export const freshCase = id => /^sc10-fresh-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);

// Deliberately empty until a separately reviewed case activation. The pin
// excludes the helper revision (which must independently pin this file).
const activatedCases = new Set();
export function requireActivation(order) {
  check(activatedCases.has(digest([order.caseId, order.accountsSha256, order.owner,
    order.review?.publicKey, order.review?.enrollmentSha256, order.stage])), 'DIRECT_NOT_ACTIVATED');
}

// Both execution and cold verification reconstruct these exact bytes, including
// the digest of the quoted row, original claim and preceding canonical proof.
export function decisionBytes({ intent, operator, quotedAt, issuedAt, expiresAt }) {
  return Buffer.from(JSON.stringify(['SC10/TX-r1/APPROVE_ONCE', intent, operator, quotedAt, issuedAt, expiresAt]));
}

export function verifyDecision(order, approval) {
  const key = operatorKey(order.review);
  check(positive(approval.quotedAt) && approval.quotedAt >= Date.parse(order.createdAt) && approval.quotedAt <= approval.issuedAt &&
    approval.expiresAt - approval.quotedAt <= order.review.quoteMs &&
    approval.expiresAt - approval.issuedAt >= order.review.loadMs, 'QUOTE_OR_ALLOWANCE_INVALID');
  check(typeof approval.signature === 'string' && /^[0-9a-f]{128}$/.test(approval.signature) &&
    verify(null, decisionBytes(approval), key, Buffer.from(approval.signature, 'hex')), 'OPERATOR_SIGNATURE_INVALID');
}

// packet is the validated reviewPacket output. The review digest comes from a
// separate approval, never from the inventory being consumed. No demo rows.
export function operatorAdapter(packet, review, approvedReviewSha256, ask) {
  operatorKey(review);
  check(digest(review) === approvedReviewSha256 && sha256(JSON.stringify(packet, null, 2) + '\n') === review.packetSha256 &&
    packet.status === 'TX_R1_REVIEW_ONLY' && packet.chainId === '11155111' && packet.confirmations === 2 &&
    packet.inventory.length === 23 && typeof ask === 'function', 'OPERATOR_PIN_MISMATCH');
  const snapshot = structuredClone(packet);
  return Object.freeze({ approvedReviewSha256, async decide({ order, transaction, intent, requestedAt, quotedAt, prefix,
    claimSha256, displayMargin }) {
    const row = snapshot.inventory[order.stage === 'FUNDING' ? prefix : 6 + prefix];
    check(['FUNDING', 'BOOTSTRAP'].includes(order.stage) && digest(order.review) === approvedReviewSha256 &&
      order.caseId === snapshot.caseId && order.feeCapWei === snapshot.budget.feeCapWei &&
      order.totalBudgetWei === snapshot.budget.totalBudgetWei && order.fundingOutflowCapWei === snapshot.budget.fundingOutflowCapWei &&
      order.profileSha256 === snapshot.profileSha256 && order.accountsSha256 === snapshot.accountsSha256 &&
      order.helperSha === snapshot.identities.helperSource && order.deploymentSource === snapshot.identities.deploymentSource &&
      row?.stage === order.stage && row.operationId === transaction.operationId &&
      ['from', 'to', 'nonce', 'data', 'valueWei', 'gasLimit'].every(field => row[field] === transaction.unsigned[field]) &&
      BigInt(transaction.unsigned.gasPriceWei) <= BigInt(snapshot.budget.feeCapWei), 'OPERATOR_ROW_MISMATCH');
    const expiresAt = Math.min(Date.parse(order.expiresAt), quotedAt + order.review.quoteMs);
    check(expiresAt - requestedAt >= order.review.loadMs, 'INSUFFICIENT_OPERATOR_MARGIN');
    const challenge = { decision: 'APPROVE_ONCE', operator: order.owner, intent, quotedAt, issuedAt: requestedAt, expiresAt };
    const { valueWei, gasLimit, gasPriceWei } = transaction.unsigned;
    const maximumWei = String(BigInt(valueWei) + BigInt(gasLimit) * BigInt(gasPriceWei));
    const signature = await ask({ chainId: snapshot.chainId, order, transaction, prefix, claimSha256,
      maximumWei, displayMargin, challenge: { ...challenge },
      message: decisionBytes(challenge).toString() });
    return { ...challenge, signature };
  } });
}
