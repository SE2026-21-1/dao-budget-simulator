// Inactive proposal: only the synthetic Option C adapter supplies decisions.
import { CaseError, sha256 } from './sc10_case_profile.mjs';
import { verifyDecision } from './sc10_tx_operator.mjs';

export const orderFormat = 'sc10-offline-inventory-v1';
const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const digest = value => sha256(JSON.stringify(value));

// The sealed claim owns each ordinal exactly once. Bind the decision to the
// actual quote and the preceding K2 evidence, not just to a reusable row id.
function intent(journal, index) {
  const { operationId, unsigned } = journal.records[index];
  const previous = journal.records[index - 1];
  if (previous) check(previous.status === 'CONFIRMED_K2' && previous.transactionHash &&
    previous.transactionHash === previous.receipt?.transactionHash, 'PERMIT_PREDECESSOR');
  return digest({ chainId: journal.chainId, claim: journal.claimSha256, inventory: journal.authoritySha256,
    prefix: journal.fromPrefix + index, previous: previous ? digest(previous) : journal.prefixProofSha256,
    operationId, unsigned });
}

function validate(order, approval, expected) {
  const fields = 'decision,expiresAt,intent,issuedAt,operator' + (order.review ? ',quotedAt,signature' : '');
  check(approval && Object.keys(approval).sort().join() === fields &&
    approval.decision === 'APPROVE_ONCE' && approval.operator === order.owner && approval.intent === expected,
  'PERMIT_NOT_APPROVED');
  check(Number.isSafeInteger(approval.issuedAt) && Number.isSafeInteger(approval.expiresAt) &&
    approval.issuedAt >= Date.parse(order.createdAt) && approval.issuedAt < approval.expiresAt &&
    approval.expiresAt <= Date.parse(order.expiresAt), 'PERMIT_WINDOW');
  if (order.review) verifyDecision(order, approval);
}

export function verifyPermits(order, journal) {
  if (order.format !== orderFormat) return;
  check(journal.status !== 'FAIL_STOP' && Array.isArray(journal.permits) &&
    journal.permits.length === journal.records.length && journal.records.length === order.toPrefix - order.fromPrefix,
  'PERMIT_HISTORY_HOLD');
  for (const [i, approval] of journal.permits.entries()) {
    validate(order, approval, intent(journal, i));
    check(journal.records[i].status === 'CONFIRMED_K2', 'PERMIT_HISTORY_HOLD');
  }
}

export async function requestPermit(order, journal, decide, clock, quotedAt) {
  const i = journal.records.length - 1;
  check(order.format === orderFormat && i === journal.permits.length && i >= 0 &&
    journal.records[i].status === 'AWAITING_SIGNER' && i < order.toPrefix - order.fromPrefix, 'PERMIT_ALREADY_USED');
  const expected = intent(journal, i), requestedAt = Math.floor(clock());
  const approval = Object.freeze(structuredClone(await decide({ intent: expected, order,
    transaction: structuredClone(journal.records[i]), requestedAt, quotedAt, prefix: journal.fromPrefix + i })));
  validate(order, approval, expected);
  check(approval.issuedAt >= requestedAt && (!order.review || approval.quotedAt === quotedAt), 'PERMIT_PREAPPROVED');
  const current = () => {
    const now = clock();
    check(now >= approval.issuedAt && now < approval.expiresAt, 'PERMIT_EXPIRED_OR_FUTURE');
    check(intent(journal, i) === expected, 'PERMIT_INTENT_DRIFT');
  };
  current();
  journal.permits.push(approval);
  let next = 'load';
  return phase => {
    check(next !== null && phase === next, 'PERMIT_ALREADY_USED');
    current();
    if (order.review) check(approval.expiresAt - clock() >= order.review[`${phase}Ms`], 'INSUFFICIENT_OPERATOR_MARGIN');
    next = phase === 'load' ? 'sign' : phase === 'sign' ? 'dispatch' : null;
  };
}
