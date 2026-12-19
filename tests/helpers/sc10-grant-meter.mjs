// Opt-in offline rehearsal only. Observe the executor, never advance its clock or issue a grant.
import assert from 'node:assert/strict';
import { requiredFundingRemaining } from '../../scripts/sc10_funding_budget.mjs';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';

// sc10-checkpoint-proposal §8.2, with the slow inclusion + K2 wait. Extend the
// journal allowance to each observed claim, attempt and seal, not just row snapshots.
const assumptions = Object.freeze({ waveMs: 113, inclusionK2Ms: 90000, humanMs: 30000,
  loadMs: 20000, signMs: 1000, persistenceMs: 3000 });

function estimate(counts) {
  const rpcMs = counts.waves * assumptions.waveMs;
  const confirmationMs = counts.confirmations * assumptions.inclusionK2Ms;
  const overheadMs = counts.loads * assumptions.loadMs + counts.signatures * assumptions.signMs
    + (counts.claims + counts.attemptWrites + counts.journalWrites + counts.seals) * assumptions.persistenceMs;
  return { rpcMs, confirmationMs, overheadMs, requiredMs: rpcMs + confirmationMs + overheadMs };
}

// Post-dispatch deltas are outside the signing deadline. Do not charge the
// entry allowance again, or combine the terminal proof with run.reconcile().
function interval(start, end) {
  const counts = Object.fromEntries(Object.keys(start).map(key => [key, end[key] - start[key]]));
  return { ...counts, model: estimate(counts) };
}

export async function measureGrant(segment, label) {
  const { options } = segment;
  const { rpc, store, loadSigner } = options;
  const authority = parsePublicJson(options.authorityBytes);
  const { fromPrefix, toPrefix, deadlineAdmission } = authority;
  const funding = authority.stage === 'FUNDING';
  assert.ok(label === `${funding ? 'F' : 'B'}${fromPrefix}-${toPrefix}`, 'Grant label mismatch');
  if (funding) assert.equal(authority.format, 'dao-budget-sc10-funding-segment-authority-v4');
  const transactions = toPrefix - fromPrefix;
  const created = Date.parse(authority.createdAt), ttlMs = Date.parse(authority.expiresAt) - created;
  const counts = { rpc: 0, waves: 0, claims: 0, attemptWrites: 0, journalWrites: 0, seals: 0,
    loads: 0, signatures: 0, confirmations: 0 };
  const gates = [];
  let nextWave = true, dispatch, confirmed;
  const entryAgeMs = Date.now() - created, start = performance.now();
  const snapshot = () => ({ ...counts, wallMs: Math.round(performance.now() - start) });
  function gate(phase, floorMs = 0) {
    const index = fromPrefix + counts.confirmations;
    if (funding && ['sign', 'signed', 'dispatch'].includes(phase)) {
      floorMs = requiredFundingRemaining(authority, index, { phase });
    }
    const { rpc, waves, wallMs } = snapshot();
    const cost = estimate(counts);
    cost.overheadMs += assumptions.humanMs;
    cost.requiredMs += assumptions.humanMs + entryAgeMs;
    const marginMs = ttlMs - cost.requiredMs - floorMs;
    gates.push({ phase, index, rpc, waves, wallMs, ...cost, floorMs, marginMs,
      remainingMustBe: phase === 'password' ? '>=' : '>' });
  }

  // Same overlapping-worker convention as sc10-execution-profile: open the
  // next wave when the request that started the current wave settles. This is
  // an observed scheduling proxy, not HTTP counts or an exact dependency DAG.
  options.rpc = async (method, params) => {
    const first = nextWave;
    if (first) { counts.waves++; nextWave = false; }
    counts.rpc++;
    if (method === 'eth_sendRawTransaction') {
      // Include this logical call (conservatively one wave) before its response.
      gate('dispatch');
      dispatch = snapshot();
    }
    try { return await rpc(method, params); } finally { if (first) nextWave = true; }
  };
  options.store = { ...store, async claim(input) {
    gate('claim', deadlineAdmission?.beforeClaimMs);
    const lease = await store.claim(input);
    counts.claims++;
    return { ...lease,
      async persistAttempt(value) {
        // These transitions immediately follow the reserved and signed gates.
        if (value.phase === 'LOADING_SIGNER') gate('reserved');
        if (value.phase === 'SUBMISSION_GATE') gate('signed');
        await lease.persistAttempt(value);
        counts.attemptWrites++;
      },
      async persistJournal(value) {
        const status = value.records.at(-1)?.status;
        if (status === 'AWAITING_SIGNER') gate('intent');
        await lease.persistJournal(value);
        counts.journalWrites++;
        if (status === 'CONFIRMED_K2' && value.records.length > counts.confirmations) {
          counts.confirmations++;
          if (counts.confirmations === transactions) confirmed = snapshot();
        }
      },
      async finish() { await lease.finish(); counts.seals++; },
    };
  } };
  options.loadSigner = async request => {
    gate('private', deadlineAdmission?.beforePrivateMs);
    // Funding wrapper thresholds are modeling assumptions, not executor checks.
    if (funding) gate('password', 300000);
    const sign = await loadSigner(request);
    counts.loads++;
    return async transaction => {
      gate('sign');
      const result = await sign(transaction);
      counts.signatures++;
      return result;
    };
  };
  try {
    gate('entry', funding ? 400000 : 0);
    await segment.execute();
    const execution = snapshot();
    assert.equal(counts.confirmations, transactions);
    assert.equal(gates.filter(g => g.phase === 'dispatch').length, transactions);
    const { rpcMs, confirmationMs, overheadMs, requiredMs } = gates.at(-1);
    const minMarginMs = Math.min(...gates.map(g => g.marginMs));
    const fits = gates.every(g => g.remainingMustBe === '>=' ? g.marginMs >= 0 : g.marginMs > 0);
    return { segment: label, transactions, ttlMs, entryAgeMs, dispatch, execution,
      finalConfirmation: interval(dispatch, confirmed), reconciliation: interval(confirmed, execution), gates,
      model: { assumptions, rpcMs, confirmationMs, overheadMs, requiredMs, minMarginMs,
        result: fits ? 'HEADROOM_BEFORE_UNKNOWN_COSTS' : 'HOLD_MODEL_DEFICIT',
        unknownAdditionalMs: null,
        unknown: 'Host validation/CPU, operator and loader variance, durable ledger I/O, polling, RPC concurrency and pending churn',
        scope: 'Offline to last dispatch; funding entry/password floors modeled only. Not an operational bound.' } };
  } finally {
    Object.assign(options, { rpc, store, loadSigner });
  }
}
