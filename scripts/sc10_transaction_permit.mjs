// Inventory is storage, never a spending grant. Direct requires a detached decision.
import { CaseError, sha256 } from './sc10_case_profile.mjs';
import { verifyDecision } from './sc10_tx_operator.mjs';

export const orderFormat = 'sc10-offline-inventory-v1';
export const directFormat = 'sc10-direct-inventory-v1';
export const isInventory = order => order.format === orderFormat || order.format === directFormat;
const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const digest = value => sha256(JSON.stringify(value));

// The sealed claim owns each ordinal exactly once. Bind the decision to the
// actual quote and the preceding K2 evidence, not just to a reusable row id.
function intent(journal, index, record = journal.records[index], aborts = journal.aborts) {
  const { operationId, unsigned } = record;
  const previous = journal.records[index - 1];
  if (previous) check(previous.status === 'CONFIRMED_K2' && previous.transactionHash &&
    previous.transactionHash === previous.receipt?.transactionHash, 'PERMIT_PREDECESSOR');
  return digest({ chainId: journal.chainId, claim: journal.claimSha256, inventory: journal.authoritySha256,
    prefix: journal.fromPrefix + index, previous: previous ? digest(previous) : journal.prefixProofSha256,
    ...(aborts ? { aborted: digest(aborts.filter(a => a.index <= journal.fromPrefix + index)) } : {}),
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

// Every abandoned challenge remains in the signed lineage. A new decision
// cannot be substituted with an old one, even at the same price and clock.
export function verifyActivePermits(order, journal) {
  check(isInventory(order) && Array.isArray(journal.aborts) &&
    journal.permits.length === journal.records.length && journal.records.length <= order.toPrefix - order.fromPrefix,
  'PERMIT_HISTORY_HOLD');
  const prior = [], barriers = new Set();
  for (const abort of journal.aborts) {
    const i = abort.index - order.fromPrefix;
    check(Number.isInteger(i) && i >= 0 && i <= journal.records.length && abort.index < order.toPrefix &&
      abort.index >= (prior.at(-1)?.index ?? order.fromPrefix) &&
      /^[0-9a-f]{64}$/.test(abort.barrierSha256) && !barriers.has(abort.barrierSha256), 'INVALID_ABORT_HISTORY');
    barriers.add(abort.barrierSha256);
    if (abort.record !== null) {
      check(abort.record.status === 'AWAITING_SIGNER' && abort.record.signAttempted === false &&
        !Object.hasOwn(abort.record, 'transactionHash') && !Object.hasOwn(abort.record, 'receipt'), 'INVALID_ABORT_HISTORY');
      validate(order, abort.permit, intent(journal, i, abort.record, prior));
    } else check(abort.permit === null, 'INVALID_ABORT_HISTORY');
    prior.push(abort);
  }
  for (const [i, approval] of journal.permits.entries()) {
    validate(order, approval, intent(journal, i));
    const row = journal.records[i];
    check(row.status === 'CONFIRMED_K2' || (i === journal.records.length - 1 &&
      row.status === 'AWAITING_SIGNER' && row.signAttempted === false && !row.transactionHash && !row.receipt),
    'PERMIT_HISTORY_HOLD');
  }
}

export function verifyPermits(order, journal) {
  if (!isInventory(order)) return;
  if (order.format === directFormat) check(order.review && Array.isArray(journal.aborts), 'PERMIT_HISTORY_HOLD');
  check(journal.status !== 'FAIL_STOP' && Array.isArray(journal.permits) &&
    journal.permits.length === journal.records.length && journal.records.length === order.toPrefix - order.fromPrefix,
  'PERMIT_HISTORY_HOLD');
  if (Object.hasOwn(journal, 'aborts')) verifyActivePermits(order, journal);
  for (const [i, approval] of journal.permits.entries()) {
    if (!journal.aborts) validate(order, approval, intent(journal, i));
    check(journal.records[i].status === 'CONFIRMED_K2', 'PERMIT_HISTORY_HOLD');
  }
}

export async function requestPermit(order, journal, decide, clock, quotedAt) {
  const i = journal.records.length - 1;
  check(isInventory(order) && i === journal.permits.length && i >= 0 &&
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
