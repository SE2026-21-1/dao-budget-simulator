import { CaseError } from './sc10_case_profile.mjs';

// REVIEW assumptions, not measured latency bounds or operational acceptance.
const FORMAT = 'dao-budget-sc10-funding-remaining-path-v1';
const STAGES = new Map([
  [0, [[112, 125], [122, 0]]],
  // A fresh odd suffix classifies its predecessor as retained history, not
  // an active row: serial receipt + two anchor gates add12/13 proof waves.
  [1, [[146, 0]]],
  [2, [[156, 159], [156, 0]]],
  [3, [[182, 0]]],
  [4, [[192, 205], [202, 0]]],
  [5, [[228, 0]]],
]);
const fail = () => { throw new CaseError('INVALID_FUNDING_REMAINING_PATH_BUDGET'); };

export function selectedFundingBudget(fromPrefix, toPrefix) {
  if (!Number.isInteger(fromPrefix)) fail();
  const base = Math.floor(fromPrefix / 2) * 2, stages = STAGES.get(fromPrefix);
  if (!stages || toPrefix !== base + 2) fail();
  return { format: FORMAT, fromPrefix, toPrefix, rpcWaveMicroseconds: 187657,
    signingMsPerTransaction: 1000, persistenceMsPerTransaction: 9000,
    interTransactionInclusionK2Ms: 60000, interTransactionPollingMs: 8000, dispatchReserveMs: 30000,
    interTransactionPersistenceMs: 12000,
    stages: stages.map(([postSignRpcWaves, beforeNextSignRpcWaves], offset) => ({
      operationIndex: fromPrefix + offset, postSignRpcWaves, beforeNextSignRpcWaves })) };
}

function exact(value, expected) {
  if (expected === null || typeof expected !== 'object') return value === expected;
  return value !== null && typeof value === 'object' && Array.isArray(value) === Array.isArray(expected)
    && Object.keys(value).length === Object.keys(expected).length
    && Object.keys(expected).every(key => Object.hasOwn(value, key) && exact(value[key], expected[key]));
}

export function validateFundingBudget(value, fromPrefix, toPrefix) {
  if (!exact(value, selectedFundingBudget(fromPrefix, toPrefix))) fail();
  return value;
}

// Only the suffix through the last dispatch is budgeted. Final receipt/K2 may
// factually complete later; HUMAN review and signer loading have already elapsed.
export function requiredFundingRemaining(authority, index, { phase = 'sign' } = {}) {
  if (!authority || typeof authority !== 'object') fail();
  const budget = validateFundingBudget(authority.remainingPathBudget, authority.fromPrefix, authority.toPrefix);
  if (!Number.isInteger(index) || index < authority.fromPrefix || index >= authority.toPrefix
    || !['sign', 'signed', 'dispatch'].includes(phase)) fail();
  const signFloor = authority.deadlineAdmission?.beforeSignMs;
  const dispatchFloor = authority.deadlineAdmission?.beforeDispatchMs;
  if (!Number.isSafeInteger(signFloor) || signFloor <= 0
    || !Number.isSafeInteger(dispatchFloor) || dispatchFloor <= 0) fail();
  let waves = 0, local = 0;
  let required = phase === 'sign' ? signFloor : dispatchFloor;
  for (const stage of budget.stages) if (stage.operationIndex >= index) {
    const future = stage.operationIndex > index;
    // Every downstream gate must still have its own strict reserve when reached.
    // Completing the suffix with30s left is insufficient if its next sign needs120s.
    if (future)
      required = Math.max(required, Math.ceil(waves * budget.rpcWaveMicroseconds / 1000) + local + signFloor);
    if (future || phase === 'sign') {
      local += budget.signingMsPerTransaction + budget.persistenceMsPerTransaction * 2 / 3;
      waves += stage.postSignRpcWaves / 2;
      required = Math.max(required, Math.ceil(waves * budget.rpcWaveMicroseconds / 1000) + local + dispatchFloor);
    }
    if (future || phase !== 'dispatch') {
      local += budget.persistenceMsPerTransaction / 3;
      waves += stage.postSignRpcWaves / 2;
      required = Math.max(required, Math.ceil(waves * budget.rpcWaveMicroseconds / 1000) + local + dispatchFloor);
    }
    if (stage.operationIndex + 1 < authority.toPrefix) {
      waves += stage.beforeNextSignRpcWaves;
      local += budget.interTransactionInclusionK2Ms + budget.interTransactionPollingMs
        + budget.interTransactionPersistenceMs;
    }
  }
  return Math.max(required, Math.ceil(waves * budget.rpcWaveMicroseconds / 1000) + local + budget.dispatchReserveMs);
}
