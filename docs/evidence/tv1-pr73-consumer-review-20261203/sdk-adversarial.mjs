import assert from 'node:assert/strict';
import {
  BUD_UNIT, UINT256_MAX, LIMITS, MAX_SCENARIO_JSON_LENGTH, ScenarioValidationError,
  parseBUD, formatBUD, parseBaseUnits, parseScenarioJSON, stringifySimulation,
  validateDefinition, validateScenario, simulateBudget, withExecutionOrder,
  compareExecutionOrders, compareScenarios,
} from '/tmp/tv1-pr73-review/simulator/index.ts';
import { scenarioPreset, scenarioInputs, simulateDraft, importScenario, scenarioErrorMessage } from '/tmp/tv1-pr73-review/frontend/src/data/whatIf.ts';
import { formatWhatIfBUD } from '/tmp/tv1-pr73-review/frontend/src/data/whatIfFormatting.ts';

// Independent consumer evidence only: no product writes, network, wallet, chain or randomness.
const treasuryAddress = '0x1111111111111111111111111111111111111111';
const recipient = '0x2222222222222222222222222222222222222222';
const rid = n => `0x${BigInt(n).toString(16).padStart(64, '0')}`;
const proposal = (proposalId, amount, requestId = rid(1), executionAllowed = true) => ({ proposalId, executionAllowed, request: { requestId, recipient, amount } });
const execute = proposalId => ({ kind: 'execute', proposalId });
const topup = amount => ({ kind: 'top-up', amount });
const definition = (initialBalance = 0n, proposals = []) => ({ treasuryAddress, initialBalance, proposals });
const scenario = (initialBalance = 0n, proposals = [], steps = []) => ({ ...definition(initialBalance, proposals), steps });
const results = [];
const rejections = [];
let prefixChecks = 0;
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
function exactBUD(value, signed = false) {
  const n = value < 0n ? -value : value;
  const fractional = (n % 1000000000000000000n).toString().padStart(18, '0').replace(/0+$/, '');
  return `${value < 0n ? '-' : signed && value > 0n ? '+' : ''}${n / 1000000000000000000n}${fractional ? '.' + fractional : ''}`;
}
function rejects(label, fn, code, path) {
  assert.throws(fn, error => {
    assert.ok(error instanceof ScenarioValidationError, label);
    assert.equal(error.code, code, label);
    if (path !== undefined) assert.equal(error.path, path, label);
    assert.equal(error.message, `${error.code}: ${error.path}`, label);
    rejections.push({ label, code: error.code, path: error.path });
    return true;
  }, label);
}
function checked(input, expectedOutcomes) {
  const before = stringifySimulation(input);
  freeze(input);
  const result = simulateBudget(input);
  assert.equal(stringifySimulation(input), before, 'input immutability');
  assert.deepEqual(simulateBudget(input), result, 'deterministic replay');
  assert.deepEqual(simulateDraft(importScenario(before)).variants[0].result, result, 'canonical import and frontend draft consumer preserve complete SDK result');
  if (expectedOutcomes) assert.deepEqual(result.trace.map(step => step.outcome), expectedOutcomes);
  assert.equal(result.initialBalance + result.totalTopUps, result.finalBalance + result.totalDisbursed, 'BigInt conservation');
  assert.equal(new Set(result.paidRequestIds).size, result.paidRequestIds.length);
  let paid = new Set((input.initialPaidRequestIds ?? []).map(id => id.toLowerCase()));
  let executed = new Set();
  let balance = input.initialBalance;
  let disbursed = 0n;
  let funded = 0n;
  for (let i = 0; i < input.steps.length; i++) {
    const step = input.steps[i];
    const trace = result.trace[i];
    assert.equal(trace.stepIndex, i);
    assert.equal(trace.balanceBefore, balance);
    const beforePaid = [...paid];
    const beforeExecuted = [...executed];
    if (step.kind === 'top-up') {
      if (trace.outcome === 'applied') { balance += step.amount; funded += step.amount; }
      else { assert.equal(trace.outcome, 'balance-overflow'); assert.ok(balance + step.amount > UINT256_MAX); }
    } else {
      const p = input.proposals.find(p => p.proposalId === step.proposalId);
      assert.equal(trace.amount, p.request.amount);
      assert.equal(trace.requestId, p.request.requestId.toLowerCase());
      if (trace.outcome === 'executed') {
        assert.ok(p.executionAllowed && !paid.has(trace.requestId) && !executed.has(p.proposalId));
        balance -= p.request.amount; disbursed += p.request.amount;
        paid.add(trace.requestId); executed.add(p.proposalId);
      } else {
        assert.equal(trace.balanceAfter, trace.balanceBefore, 'failed execute balance atomicity');
        assert.deepEqual([...paid], beforePaid); assert.deepEqual([...executed], beforeExecuted);
      }
    }
    assert.ok(balance >= 0n && balance <= UINT256_MAX);
    assert.equal(trace.balanceAfter, balance);
    const prefix = simulateBudget({ ...input, steps: input.steps.slice(0, i + 1) });
    assert.equal(prefix.finalBalance, balance);
    assert.equal(prefix.totalDisbursed, disbursed);
    assert.equal(prefix.totalTopUps, funded);
    assert.deepEqual(prefix.paidRequestIds, [...paid], 'prefix paid state, including failures');
    assert.deepEqual(prefix.executedProposalIds, [...executed], 'prefix execution state, including failures');
    assert.deepEqual(prefix.trace, result.trace.slice(0, i + 1));
    prefixChecks++;
  }
  assert.deepEqual(result.paidRequestIds, [...paid]);
  assert.deepEqual(result.executedProposalIds, [...executed]);
  assert.equal(result.totalTopUps, funded); assert.equal(result.totalDisbursed, disbursed);
  assert.deepEqual(result.failedProposalIds, result.proposals.filter(p => p.attempts > 0 && !executed.has(p.proposalId)).map(p => p.proposalId));
  assert.deepEqual(result.unattemptedProposalIds, input.proposals.filter(p => !input.steps.some(step => step.kind === 'execute' && step.proposalId === p.proposalId)).map(p => p.proposalId));
  for (const p of result.proposals) {
    assert.equal(p.attempts, input.steps.filter(step => step.kind === 'execute' && step.proposalId === p.proposalId).length);
    assert.equal(p.executed, executed.has(p.proposalId));
    if (p.attempts === 0) assert.equal(p.lastOutcome, null);
  }
  return result;
}
function summarize(result) { return { outcomes: result.trace.map(t => t.outcome), finalBalance: result.finalBalance, totalDisbursed: result.totalDisbursed, totalTopUps: result.totalTopUps, executed: result.executedProposalIds, failed: result.failedProposalIds, unattempted: result.unattemptedProposalIds, paid: result.paidRequestIds }; }
function run(name, fn) { const output = fn(); results.push({ case: name, status: 'PASS', ...output }); }
function alignedPreset(name) {
  const draft = scenarioPreset(name);
  // Request labels are opaque; align fixture IDs before comparing complete SDK results.
  draft.proposals.forEach((p, i) => { p.requestId = rid(name === 'shared' ? 1 : i + 1); });
  return draft;
}

run('A: 1000 BUD; A800/B400, both orders and signed differences', () => {
  const base = definition(1000n * BUD_UNIT, [proposal('A', 800n * BUD_UNIT), proposal('B', 400n * BUD_UNIT, rid(2))]);
  const comparison = compareExecutionOrders(base, [{ name: 'A first', proposalIds: ['A', 'B'] }, { name: 'B first', proposalIds: ['B', 'A'] }]);
  const a = checked(withExecutionOrder(base, ['A', 'B']), ['executed', 'insufficient-budget']);
  const b = checked(withExecutionOrder(base, ['B', 'A']), ['executed', 'insufficient-budget']);
  assert.equal(a.finalBalance, 200n * BUD_UNIT); assert.equal(b.finalBalance, 600n * BUD_UNIT);
  assert.deepEqual(comparison.variants.map(v => v.result), [a, b]);
  assert.deepEqual(comparison.differences[0], { name: 'B first', newlyExecutedProposalIds: ['B'], noLongerExecutedProposalIds: ['A'], totalDisbursedDelta: -400n * BUD_UNIT, totalTopUpsDelta: 0n, finalBalanceDelta: 400n * BUD_UNIT });
  assert.deepEqual(simulateDraft(alignedPreset('order')).variants.map(v => v.result), [a, b]);
  return { variants: [summarize(a), summarize(b)], delta: comparison.differences[0] };
});
run('B: 100 BUD/P1000; execute/topup900/execute/execute', () => {
  const s = scenario(100n * BUD_UNIT, [proposal('P', 1000n * BUD_UNIT)], [execute('P'), topup(900n * BUD_UNIT), execute('P'), execute('P')]);
  const result = checked(s, ['insufficient-budget', 'applied', 'executed', 'proposal-already-executed']);
  assert.equal(result.finalBalance, 0n); assert.equal(result.totalDisbursed, 1000n * BUD_UNIT);
  assert.deepEqual(result.failedProposalIds, []); assert.equal(result.proposals[0].attempts, 3);
  assert.equal(result.proposals[0].lastOutcome, 'proposal-already-executed');
  assert.deepEqual(simulateDraft(alignedPreset('retry')).variants[0].result, result);
  return { result: summarize(result), summary: result.proposals[0] };
});
run('C: shared request, both orders with sufficient budget', () => {
  const base = definition(2000n * BUD_UNIT, [proposal('A', 800n * BUD_UNIT), proposal('B', 400n * BUD_UNIT)]);
  const a = checked(withExecutionOrder(base, ['A', 'B']), ['executed', 'request-already-paid']);
  const b = checked(withExecutionOrder(base, ['B', 'A']), ['executed', 'request-already-paid']);
  assert.equal(a.finalBalance, 1200n * BUD_UNIT); assert.equal(b.finalBalance, 1600n * BUD_UNIT);
  assert.deepEqual(simulateDraft(alignedPreset('shared')).variants.map(v => v.result), [a, b]);
  const failFirst = checked(scenario(1n, [proposal('Big', 2n), proposal('Small', 1n)], [execute('Big'), execute('Small'), execute('Big')]), ['insufficient-budget', 'executed', 'request-already-paid']);
  return { variants: [summarize(a), summarize(b)], failedFirstDoesNotConsumeId: summarize(failFirst) };
});
run('D: prepaid request remains paid and cannot disburse', () => {
  const result = checked({ ...scenario(2000n * BUD_UNIT, [proposal('A', 800n * BUD_UNIT)], [execute('A'), topup(1n), execute('A')]), initialPaidRequestIds: [rid(1), rid(99)] }, ['request-already-paid', 'applied', 'request-already-paid']);
  assert.equal(result.totalDisbursed, 0n); assert.deepEqual(result.executedProposalIds, []);
  assert.deepEqual(result.paidRequestIds, [rid(1), rid(99)]);
  return { result: summarize(result) };
});
run('E: topup does not change false eligibility; unattempted distinct', () => {
  const result = checked(scenario(0n, [proposal('Blocked', 1n, rid(1), false), proposal('Untouched', 1n, rid(2))], [execute('Blocked'), topup(2n), execute('Blocked')]), ['not-eligible', 'applied', 'not-eligible']);
  assert.equal(result.finalBalance, 2n); assert.deepEqual(result.failedProposalIds, ['Blocked']);
  assert.deepEqual(result.unattemptedProposalIds, ['Untouched']); assert.deepEqual(result.paidRequestIds, []);
  assert.deepEqual(result.proposals[1], { proposalId: 'Untouched', requestId: rid(2), attempts: 0, executed: false, lastOutcome: null });
  return { result: summarize(result), summaries: result.proposals };
});
run('F: uint256 overflow is atomic and excluded from applied topups', () => {
  const result = checked(scenario(UINT256_MAX, [proposal('P', UINT256_MAX)], [topup(1n), execute('P'), topup(UINT256_MAX), topup(1n)]), ['balance-overflow', 'executed', 'applied', 'balance-overflow']);
  assert.equal(result.totalTopUps, UINT256_MAX); assert.equal(result.finalBalance, UINT256_MAX);
  return { result: summarize(result) };
});
run('G: precision, uint256 bounds, cumulative flows, canonical JSON', () => {
  assert.equal(BUD_UNIT, 1000000000000000000n); assert.equal(UINT256_MAX, (1n << 256n) - 1n);
  for (const amount of [0n, 1n, BUD_UNIT + 123456789012345678n, UINT256_MAX]) {
    assert.equal(formatBUD(amount), exactBUD(amount)); assert.equal(parseBUD(exactBUD(amount)), amount);
    assert.equal(parseBaseUnits(amount.toString()), amount); assert.equal(formatWhatIfBUD(amount), exactBUD(amount) + ' BUD');
  }
  const one = checked(scenario(1n, [proposal('Wei', 1n)], [execute('Wei')]), ['executed']);
  const zero = checked(scenario(0n, [proposal('Wei', 1n)], [execute('Wei')]), ['insufficient-budget']);
  assert.equal(parseBUD('1.123456789012345678'), 1123456789012345678n);
  for (const value of ['+1', '-1', '01', '1e18', '1E18', ' 1', '1 ', '1,000', '.1', '1.', '0.0000000000000000001']) rejects(`parseBUD ${JSON.stringify(value)}`, () => parseBUD(value), 'INVALID_UINT256', 'BUD');
  for (const value of ['+1', '-1', '01', '1e18', '1.0', '', 1, 1n, null]) rejects(`parseBaseUnits ${String(value)}`, () => parseBaseUnits(value), 'INVALID_UINT256', 'amount');
  rejects('uint256 max+1 integer', () => parseBaseUnits((UINT256_MAX + 1n).toString()), 'INVALID_UINT256');
  rejects('uint256 max+1 human BUD', () => parseBUD(exactBUD(UINT256_MAX + 1n)), 'INVALID_UINT256');
  rejects('signed formatBUD', () => formatBUD(-1n), 'INVALID_UINT256');
  rejects('cumulative formatBUD', () => formatBUD(UINT256_MAX + 1n), 'INVALID_UINT256');
  rejects('zero request amount', () => validateScenario(scenario(0n, [proposal('P', 0n)])), 'INVALID_UINT256', 'proposals[0].request.amount');
  rejects('zero topup', () => validateScenario(scenario(0n, [], [topup(0n)])), 'INVALID_UINT256', 'steps[0].amount');
  for (const value of [-1n, UINT256_MAX + 1n, 1, '1']) rejects(`invalid raw initialBalance ${String(value)} (${typeof value})`, () => validateScenario(scenario(value)), 'INVALID_UINT256', 'initialBalance');
  const bigBase = definition(UINT256_MAX, [proposal('P1', UINT256_MAX), proposal('P2', UINT256_MAX, rid(2)), proposal('P3', UINT256_MAX, rid(3))]);
  const steps = [execute('P1'), topup(UINT256_MAX), execute('P2'), topup(UINT256_MAX), execute('P3'), topup(1n)];
  const big = checked({ ...bigBase, steps }, ['executed', 'applied', 'executed', 'applied', 'executed', 'applied']);
  assert.equal(big.totalTopUps, 2n * UINT256_MAX + 1n); assert.equal(big.totalDisbursed, 3n * UINT256_MAX);
  const comparisons = [compareScenarios(bigBase, [{ name: 'Empty', steps: [] }, { name: 'Funded', steps }]), compareScenarios(bigBase, [{ name: 'Funded', steps }, { name: 'Empty', steps: [] }])];
  for (const comparison of comparisons) for (const [key, value] of Object.entries(comparison.differences[0])) if (typeof value === 'bigint') assert.equal(formatWhatIfBUD(value, true), exactBUD(value, true) + ' BUD', key);
  assert.equal(formatWhatIfBUD(big.totalTopUps), exactBUD(big.totalTopUps) + ' BUD');
  const valid = scenario(1n, [proposal('P', 1n)], [topup(1n), execute('P')]);
  const wire = JSON.parse(stringifySimulation(valid));
  assert.equal(wire.initialBalance, '1'); assert.equal(wire.proposals[0].request.amount, '1'); assert.equal(wire.steps[0].amount, '1');
  assert.deepEqual(parseScenarioJSON(JSON.stringify(wire)), validateScenario(valid));
  assert.deepEqual(scenarioInputs(importScenario(JSON.stringify(wire))).plans[0].steps, valid.steps);
  for (const key of ['initialBalance', 'request.amount', 'topup.amount']) {
    const numeric = structuredClone(wire);
    if (key === 'initialBalance') numeric.initialBalance = 1;
    else if (key === 'request.amount') numeric.proposals[0].request.amount = 1;
    else numeric.steps[0].amount = 1;
    rejects(`JSON monetary number ${key}`, () => parseScenarioJSON(JSON.stringify(numeric)), 'INVALID_UINT256');
  }
  for (const value of ['01', '+1', '-1', '1e18', '1.0', (UINT256_MAX + 1n).toString()]) rejects(`JSON noncanonical ${value}`, () => parseScenarioJSON(JSON.stringify({ ...wire, initialBalance: value })), 'INVALID_UINT256');
  const json = JSON.parse(stringifySimulation(comparisons[1]));
  assert.equal(json.differences[0].totalDisbursedDelta, (-3n * UINT256_MAX).toString());
  assert.equal(typeof json.variants[0].result.totalDisbursed, 'string');
  assert.equal(typeof json.variants[0].result.trace[0].stepIndex, 'number', 'indexes intentionally remain numbers');
  return { oneWei: summarize(one), zeroBalance: summarize(zero), cumulative: summarize(big), signedDeltas: comparisons.map(c => c.differences[0]), canonicalScenario: wire };
});
run('H: validation, normalization, plan shape and exact SDK limits', () => {
  assert.deepEqual(LIMITS, { proposals: 1000, steps: 10000, paidRequests: 10000, comparisons: 16 });
  assert.equal(MAX_SCENARIO_JSON_LENGTH, 2000000);
  const base = scenario(1n, [proposal('P', 1n)], [execute('P')]);
  for (const value of ['invalid', '0x1234', '0x' + '00'.repeat(20)]) rejects(`invalid treasury ${value}`, () => validateScenario({ ...base, treasuryAddress: value }), 'INVALID_ADDRESS', 'treasuryAddress');
  const recipientBase = value => ({ ...base, proposals: [{ ...base.proposals[0], request: { ...base.proposals[0].request, recipient: value } }] });
  for (const value of ['invalid', '0x' + '00'.repeat(20), treasuryAddress, '0x52908400098527886e0F7030069857D2E4169EE7']) rejects(`invalid recipient ${value}`, () => validateScenario(recipientBase(value)), 'INVALID_ADDRESS', 'proposals[0].request.recipient');
  const checksum = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359';
  assert.equal(validateScenario(recipientBase(checksum)).proposals[0].request.recipient, checksum.toLowerCase());
  const normal = validateScenario({ ...base, proposals: [proposal('P', 1n, '0x' + 'AB'.repeat(32))] });
  assert.equal(normal.proposals[0].request.requestId, '0x' + 'ab'.repeat(32));
  for (const value of ['0x', '0x' + 'aa'.repeat(31), '0x' + 'aa'.repeat(33), '0x' + 'gg'.repeat(32)]) rejects(`invalid bytes32 ${value}`, () => validateScenario({ ...base, proposals: [proposal('P', 1n, value)] }), 'INVALID_REQUEST_ID', 'proposals[0].request.requestId');
  const zeroId = checked(scenario(1n, [proposal('P', 1n, rid(0))], [execute('P')]), ['executed']);
  assert.deepEqual(zeroId.paidRequestIds, [rid(0)]);
  rejects('duplicate proposal', () => validateScenario({ ...base, proposals: [proposal('P', 1n), proposal('P', 1n, rid(2))] }), 'DUPLICATE_PROPOSAL_ID');
  assert.equal(validateDefinition(definition(1n, [proposal('P', 1n), proposal('p', 1n)])).proposals.length, 2);
  rejects('duplicate paid ID normalized', () => validateScenario({ ...base, initialPaidRequestIds: ['0x' + 'ab'.repeat(32), '0x' + 'AB'.repeat(32)] }), 'DUPLICATE_PAID_REQUEST_ID', 'initialPaidRequestIds[1]');
  rejects('unknown reference invalidates entire timeline', () => simulateBudget({ ...base, steps: [execute('P'), execute('Unknown')] }), 'UNKNOWN_PROPOSAL', 'steps[1].proposalId');
  rejects('duplicate plans', () => compareScenarios(definition(), [{ name: 'X', steps: [] }, { name: 'X', steps: [] }]), 'INVALID_SHAPE', 'alternatives[1].name');
  rejects('empty plan list', () => compareScenarios(definition(), []), 'INVALID_SHAPE', 'alternatives');
  const empty = compareScenarios(definition(1n, [proposal('P', 1n)]), [{ name: 'Empty', steps: [] }]).variants[0].result;
  assert.deepEqual(empty.unattemptedProposalIds, ['P']); assert.deepEqual(empty.failedProposalIds, []); assert.equal(empty.proposals[0].lastOutcome, null);
  for (const label of ['', ' P', 'P ', 'x'.repeat(129)]) rejects(`invalid label ${JSON.stringify(label)}`, () => validateDefinition(definition(0n, [proposal(label, 1n)])), 'INVALID_PROPOSAL_ID');
  assert.equal(validateDefinition(definition(0n, [proposal('x'.repeat(128), 1n)])).proposals.length, 1);
  for (const order of [[], ['P', 'P'], ['Unknown'], Array(1)]) rejects('invalid permutation', () => withExecutionOrder(definition(1n, [proposal('P', 1n)]), order), 'INVALID_EXECUTION_ORDER', 'order');
  rejects('unknown object field', () => validateScenario({ ...base, typo: true }), 'INVALID_SHAPE', 'scenario');
  rejects('explicit null paid list', () => validateScenario({ ...base, initialPaidRequestIds: null }), 'INVALID_SHAPE', 'initialPaidRequestIds');
  const manyProposals = Array.from({ length: 1000 }, (_, i) => proposal(`P${i}`, 1n, rid(i)));
  assert.equal(validateDefinition(definition(0n, manyProposals)).proposals.length, 1000);
  rejects('proposal limit +1', () => validateDefinition(definition(0n, [...manyProposals, proposal('Overflow', 1n)])), 'LIMIT_EXCEEDED', 'proposals');
  const manySteps = Array.from({ length: 10000 }, () => execute('P'));
  assert.equal(validateScenario({ ...base, steps: manySteps }).steps.length, 10000);
  rejects('step limit +1', () => validateScenario({ ...base, steps: [...manySteps, execute('P')] }), 'LIMIT_EXCEEDED', 'steps');
  const manyPaid = Array.from({ length: 10000 }, (_, i) => rid(i));
  assert.equal(validateDefinition({ ...definition(), initialPaidRequestIds: manyPaid }).initialPaidRequestIds.length, 10000);
  rejects('paid limit +1', () => validateDefinition({ ...definition(), initialPaidRequestIds: [...manyPaid, rid(10000)] }), 'LIMIT_EXCEEDED', 'initialPaidRequestIds');
  const plans = Array.from({ length: 16 }, (_, i) => ({ name: `Plan${i}`, steps: [] }));
  assert.equal(compareScenarios(definition(), plans).variants.length, 16);
  rejects('comparison limit +1', () => compareScenarios(definition(), [...plans, { name: 'Plan16', steps: [] }]), 'LIMIT_EXCEEDED', 'alternatives');
  const text = stringifySimulation(scenario());
  assert.deepEqual(parseScenarioJSON(text + ' '.repeat(MAX_SCENARIO_JSON_LENGTH - text.length)), validateScenario(scenario()));
  rejects('JSON length limit +1', () => parseScenarioJSON(text + ' '.repeat(MAX_SCENARIO_JSON_LENGTH + 1 - text.length)), 'LIMIT_EXCEEDED', 'scenarioJSON');
  rejects('invalid JSON', () => parseScenarioJSON('{'), 'INVALID_JSON', 'scenario');
  assert.ok(scenarioErrorMessage(new Error('SECRET_URL')).indexOf('SECRET_URL') === -1);
  return { emptyPlan: summarize(empty), zeroRequestId: summarize(zeroId), exactLimits: LIMITS, maxJSONLength: MAX_SCENARIO_JSON_LENGTH };
});
console.log(JSON.stringify({ checkout: '/tmp/tv1-pr73-review', expectedCommit: '614b09550a4057ff16f562df89ed5f7dd641777f', mode: 'independent deterministic offline consumer review', caseCount: results.length, rejectionCount: rejections.length, prefixChecks, results, rejections }, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2));
