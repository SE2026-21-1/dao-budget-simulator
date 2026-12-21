// Inventory is storage, never a spending grant. Direct requires a detached decision.
import { CaseError, sha256 } from './sc10_case_profile.mjs';
import { verifyDecision } from './sc10_tx_operator.mjs';
import { hostClockObservation } from './sc10_clock_preflight.mjs';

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

// The same comparison must cover the original quote. Its current, age-grown
// error conservatively covers both ends; a newer sample cannot reset the TTL.
export function directMargin(order, observation, phase, approval, signGateMs, executionNow) {
  const { currentErrorBoundUs, coverageFromMs, observedAt, status } = observation;
  check(status === 'MEASURED_NOT_AUTHORIZED' && Number.isSafeInteger(currentErrorBoundUs) && currentErrorBoundUs > 0 &&
    Number.isSafeInteger(coverageFromMs), 'CLOCK_BOUND_REQUIRED');
  const now = Date.parse(observedAt), errorMs = Math.ceil(currentErrorBoundUs / 1000);
  const latest = Math.max(now, executionNow ?? now) + errorMs;
  const open = Date.parse(order.createdAt), close = Date.parse(order.expiresAt);
  check(coverageFromMs <= now && now - errorMs >= open && latest < close, 'AUTHORITY_EXPIRED_OR_FUTURE');
  if (!phase) return close - latest;
  const { quotedAt, issuedAt, expiresAt } = approval;
  check(coverageFromMs <= quotedAt && quotedAt <= now && quotedAt - errorMs >= open, 'CLOCK_QUOTE_NOT_COVERED');
  check(issuedAt === undefined || now - errorMs >= issuedAt, 'PERMIT_EXPIRED_OR_FUTURE');
  const deadline = Math.min(close, expiresAt, quotedAt - errorMs + order.review.quoteMs);
  check(phase !== 'sign' || (Number.isFinite(signGateMs) && signGateMs >= 0), 'SIGN_GATE_TIMING_REQUIRED');
  const floor = phase === 'sign' ? Math.max(order.review.signMs, 2 * signGateMs + order.review.dispatchMs)
    : order.review[`${phase}Ms`];
  const margin = deadline - latest - floor;
  check(margin > 0, 'INSUFFICIENT_OPERATOR_MARGIN');
  return margin;
}

export async function requestPermit(order, journal, decide, clock, quotedAt) {
  const i = journal.records.length - 1;
  check(isInventory(order) && i === journal.permits.length && i >= 0 &&
    journal.records[i].status === 'AWAITING_SIGNER' && i < order.toPrefix - order.fromPrefix, 'PERMIT_ALREADY_USED');
  const expected = intent(journal, i), requestedAt = Math.floor(clock());
  const transaction = structuredClone(journal.records[i]);
  const approval = Object.freeze(structuredClone(await decide({ intent: expected, order,
    transaction, requestedAt, quotedAt, prefix: journal.fromPrefix + i,
    claimSha256: journal.claimSha256,
    displayMargin: clock.margin && (challenge => clock.margin(journal, 'load',
      { quotedAt, expiresAt: challenge.expiresAt })) })));
  if (clock.margin) check(intent(journal, i, transaction) === expected, 'OPERATOR_ROW_MISMATCH');
  validate(order, approval, expected);
  check(approval.issuedAt >= requestedAt && (!order.review || approval.quotedAt === quotedAt), 'PERMIT_PREAPPROVED');
  const current = (phase, signGateStart) => {
    check(intent(journal, i) === expected, 'PERMIT_INTENT_DRIFT');
    if (clock.margin) return clock.margin(journal, phase ?? 'load', approval, signGateStart);
    const observation = order.format === directFormat && hostClockObservation();
    const now = clock();
    check(now >= approval.issuedAt && now < approval.expiresAt, 'PERMIT_EXPIRED_OR_FUTURE');
    if (observation) directMargin(order, observation, phase ?? 'load', approval,
      phase === 'sign' ? now - signGateStart : undefined, now);
    else if (phase && order.review) check(approval.expiresAt - now >= order.review[`${phase}Ms`], 'INSUFFICIENT_OPERATOR_MARGIN');
  };
  current();
  journal.permits.push(approval);
  let next = 'load';
  return (phase, signGateStart) => {
    check(next !== null && phase === next, 'PERMIT_ALREADY_USED');
    current(phase, signGateStart);
    next = phase === 'load' ? 'sign' : phase === 'sign' ? 'dispatch' : null;
  };
}
