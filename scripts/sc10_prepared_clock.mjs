import { CaseError } from './sc10_case_profile.mjs';
import { acquireNts, telemetry } from './sc10_nts.mjs';

// Inactive candidate for exactly one dossier on Sepolia. This is an empirical
// guard, not a bound on continuous UTC accuracy or a governance clock.
export const preparedCase = 'sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d';
const guard = 500;
const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const monotonic = () => Number(process.hrtime.bigint()) / 1e6;

// Direct always constructs its own clock. Only offline fixtures inject samples.
export function createPreparedClock({ binary, onMargin, sample = telemetry, acquire = acquireNts, elapsed = monotonic } = {}) {
  let session, order, last, report, claim, prefix, q, quotedAt, previous;
  let offer;
  // Intersect every guarded session window on the same monotonic timeline.
  // Even an accepted slew must never buy time on a later K2 row.
  let opens = -Infinity, closes = Infinity;
  function restrictSession(anchor) {
    opens = Math.max(opens, anchor.mono + (Date.parse(order.createdAt) + guard - anchor.wall));
    closes = Math.min(closes, anchor.mono + (Date.parse(order.expiresAt) - guard - anchor.wall));
  }
  function observe(point = sample()) {
    check(point?.synced === true && [point.mono, point.boot, point.wall].every(Number.isFinite) &&
      point.bootId && Number.isSafeInteger(point.pid), 'CLOCK_TELEMETRY_REQUIRED');
    if (last) {
      check(point.bootId === last.bootId && point.pid === last.pid, 'CLOCK_RESTART');
      check(point.mono >= last.mono && point.wall >= last.wall && point.boot >= last.boot, 'CLOCK_ROLLBACK');
      const delta = point.mono - session.mono;
      // Detect discontinuities against the original session, not just adjacent
      // readings. Allow Linux slewing (500 ppm) plus capture/scheduling noise.
      check(Math.abs(point.boot - session.boot - delta) <= 5, 'CLOCK_SUSPEND');
      check(Math.abs(point.wall - session.wall - delta) <= 5 + delta / 2000, 'CLOCK_STEP');
    }
    last = point;
    return point;
  }
  function now() {
    const mono = elapsed();
    check(session && Number.isFinite(mono) && mono >= last.mono && (previous === undefined || mono >= previous), 'CLOCK_ROLLBACK');
    previous = mono;
    const anchor = report?.anchor ?? session;
    const utc = anchor.wall + (mono - anchor.mono);
    check(mono >= opens && mono < closes, 'AUTHORITY_EXPIRED_OR_FUTURE');
    return utc;
  }
  function start(authority) {
    check(!session, 'CLOCK_RESTART');
    order = authority;
    session = observe();
    restrictSession(session);
    now();
  }
  async function prepare(journal, operation, screen) {
    check(journal.chainId === '11155111' && journal.caseId === order.caseId && /^[a-f0-9]{64}$/.test(journal.claimSha256) &&
      (!claim || journal.claimSha256 === claim), 'CLOCK_CLAIM_MISMATCH');
    const index = journal.fromPrefix + journal.records.length;
    check((prefix === undefined || index === prefix + 1) && journal.records.every(row => row.status === 'CONFIRMED_K2') &&
      operation.id === `${order.stage.toLowerCase()}.${index}`, 'CLOCK_ROW_MISMATCH');
    prefix = index;
    claim = journal.claimSha256;
    q = quotedAt = offer = undefined;
    await screen({ chainId: journal.chainId, caseId: order.caseId, claimSha256: claim, prefix,
      operation: structuredClone(operation), stage: order.stage, sessionClose: order.expiresAt });
    observe(); now();
    const fresh = await acquire(binary);
    check(fresh?.mode === 'EMPIRICAL_NTS' && Number.isFinite(fresh.oldestMs) && fresh.anchor,
      'CLOCK_TELEMETRY_REQUIRED');
    // Refuse a session that expired during acquisition, even if the next
    // sample moves UTC slightly backwards. Never re-anchor inside a row.
    observe(fresh.anchor); now();
    restrictSession(fresh.anchor);
    report = fresh;
    now();
  }
  function quote() {
    if (q === undefined) {
      observe();
      quotedAt = Math.floor(now());
      q = previous;
      check(report && q >= report.oldestMs && q - report.oldestMs <= 15000, 'NTS_STALE');
    }
    return quotedAt;
  }
  function pinOffer(price) {
    check(q !== undefined && (offer === undefined || offer === price), 'PREPARED_PRICE_DRIFT');
    offer = price;
  }
  function margin(journal, phase, approval, signStart) {
    check(q !== undefined && approval?.quotedAt === quotedAt && claim === journal.claimSha256 &&
      prefix === journal.fromPrefix + journal.permits.length - (journal.permits.includes(approval) ? 1 : 0), 'CLOCK_ROW_MISMATCH');
    observe();
    const utc = now();
    check(approval.issuedAt === undefined || utc - guard >= approval.issuedAt, 'PERMIT_EXPIRED_OR_FUTURE');
    const remainingMs = Math.min(order.review.quoteMs - (previous - q), closes - previous,
      approval.expiresAt - utc - guard);
    const floorMs = phase === 'sign' ? Math.max(order.review.signMs, 2 * (utc - signStart) + order.review.dispatchMs)
      : order.review[`${phase}Ms`];
    check(remainingMs > floorMs, 'INSUFFICIENT_OPERATOR_MARGIN');
    onMargin?.({ phase, remainingMs, floorMs });
    return remainingMs - floorMs;
  }
  return Object.freeze(Object.assign(now, { start, prepare, quote, pinOffer, margin, evidence: () => report }));
}
