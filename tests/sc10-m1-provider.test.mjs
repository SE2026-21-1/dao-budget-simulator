import assert from 'node:assert/strict';
import test from 'node:test';
import { probe } from '../scripts/sc10_m1_provider_probe.mjs';

const address = '0x000000000000000000000000000000000000dead';
const transfer = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const word = n => `0x${n.toString(16).padStart(64, '0')}`;
const genesis = {
  number: '0x0', hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9',
  parentHash: word(0), stateRoot: word(1), timestamp: '0x6159af19', transactions: [],
};
const h = { number: '0xfe', hash: word(10), parentHash: word(9), stateRoot: word(11),
  timestamp: '0x6b300000', transactions: [word(12)] };
const latest = { number: '0x100', hash: word(20), parentHash: word(19), stateRoot: word(21),
  timestamp: '0x6b300018', transactions: [] };
const tx = { from: `0x${'ab'.repeat(20)}`, nonce: '0x2', hash: word(30) };
const addition = { from: `0x${'cd'.repeat(20)}`, nonce: '0x2', hash: word(31) };
const pending = {
  timestamp: '0x6b300024',
  number: '0x101', parentHash: latest.hash, stateRoot: word(0), transactions: [tx],
  withdrawals: [], gasLimit: '0x3938700', baseFeePerGas: '0x1',
};
const number = { data: '0x4360005260206000f3' };
const block = 'eth_getBlockByNumber';
// Independent transcript: method, exact params, successful result, throughput CU.
// Only eth_chainId is free for billing. Cross a hex digit boundary computing H.
const transcript = [
  ['eth_chainId', [], '0xaa36a7', 5],
  [block, ['0x0', false], genesis, 20],
  [block, ['latest', false], latest, 20],
  [block, ['0xfe', false], h, 20],
  ['eth_getBlockByHash', [h.hash, false], h, 20],
  [block, ['pending', true], pending, 20],
  ['eth_getTransactionCount', [address, 'pending'], '0x0', 20],
  ['eth_getCode', [address, 'pending'], '0x', 20],
  ['eth_getBalance', [address, 'pending'], '0xde0b6b3a7640000', 20],
  ['eth_gasPrice', [], '0x3b9aca00', 20],
  ['eth_estimateGas', [{ from: address, to: address, value: '0x0', data: '0x' }, 'pending'], '0x5208', 20],
  ['eth_call', [number, '0xfe'], word(254), 26],
  ['eth_call', [number, { blockHash: h.hash, requireCanonical: true }], word(254), 26],
  ['eth_getLogs', [{ address, fromBlock: '0xfe', toBlock: '0xfe', topics: [transfer] }], [], 60],
  [block, ['pending', true], { ...pending, transactions: [addition, tx] }, 20],
  [block, ['0xfe', false], h, 20],
  [block, ['latest', false], latest, 20],
];
const requests = transcript.map(([method, params], i) => ({ id: i + 1, method, params }));
const response = envelope => ({ status: 200, body: JSON.stringify(envelope) });
const result = value => envelope => response({ ...envelope, result: value });
const marker = 'private-marker.invalid';
const secret = `https://${marker}/v2/fake-token`;
const rpcError = code => ({ id, jsonrpc }) => response({ id, jsonrpc, error: { code, message: secret } });

// Record outside the probe's error boundary: a caught assertion inside post must
// not disguise a retry, a parallel request, a batch or a different method.
async function sample(status, step, fault, options = {}, posts = step, earlier = {}) {
  const calls = [];
  let active = 0, peak = 0;
  async function post(packet) {
    const { id, method, params } = JSON.parse(JSON.stringify(packet));
    const index = calls.length;
    calls.push({ id, method, params });
    peak = Math.max(peak, ++active);
    try {
      await Promise.resolve();
      const envelope = { jsonrpc: '2.0', id, result: earlier[id] ?? transcript[index]?.[2] };
      return fault && index + 1 === step ? fault(envelope) : response(envelope);
    } finally { active--; }
  }
  const report = await probe({ post, now: () => 0, isolated: () => true, unknownDebt: false,
    maxPosts: 17, maxTcu: 377, maxBilling: 372, ...options });
  assert.deepEqual(calls, requests.slice(0, posts));
  assert.equal(peak, posts ? 1 : 0);
  assert.equal(active, 0);
  assert.doesNotMatch(JSON.stringify(report), /private-marker|fake-token/);
  assert.equal(report.status, status, `step ${step}: ${JSON.stringify(report)}`);
  assert.equal(report.step, ['PASS_SAMPLE_ONLY', 'DIAGNOSTIC_FINDINGS'].includes(status) ? 17 : step);
  if (step) assert.equal(report.method, requests[report.step - 1].method);
  const tcu = transcript.slice(0, posts).reduce((total, row) => total + row[3], 0);
  assert.equal(report.posts, posts);
  assert.equal(report.tcu, tcu);
  assert.equal(report.billingCU, posts ? tcu - 5 : 0);
  assert.equal(report.elapsedMs, 0);
  assert.equal(report.safeStop, true);
  assert.equal(report.unknownDebt, status === 'TIMEOUT' || status === 'UNKNOWN_DEBT');
  if (status !== 'PASS_SAMPLE_ONLY') {
    for (const key of ['domain', 'expected', 'observed']) assert.match(report[key], /\S/, key);
  }
  return report;
}

test('exact serial read allowlist; zero pending root and unrelated additions are compatible', async () => {
  const report = await sample('PASS_SAMPLE_ONLY', 17);
  assert.deepEqual([report.posts, report.tcu, report.billingCU], [17, 377, 372]);
  assert.deepEqual(report.limitations, ['ROOT_ZERO']);
  assert.deepEqual(Object.values(report.capabilities), Array(17).fill('VERIFIED'));
  assert.ok(!JSON.stringify(report).includes(tx.hash));
});

for (const { id, method } of requests) test(`stop at ${id} ${method} without retry or fallback`, async () => {
  await sample('TIMEOUT', id, () => { throw Object.assign(new Error(secret), { name: 'TimeoutError' }); });
  const stopped = await sample('RATE_LIMITED', id, () => ({ status: 429, body: secret }));
  const evidence = Object.values(stopped.capabilities);
  assert.deepEqual(evidence.slice(0, id - 1), Array(id - 1).fill('VERIFIED'));
  assert.equal(evidence[id - 1], 'RATE_LIMITED');
  assert.ok(evidence.slice(id).every(value => value === 'UNTESTED' || value === 'DEPENDENCY_BLOCKED'));
  await sample('INVALID_RESPONSE', id, () => ({ status: 200, body: `{${secret}` }));
  await sample('INVALID_RESPONSE', id, envelope => response({ ...envelope, id: String(id) }));
  await sample('INVALID_RESPONSE', id, () => ({ status: 302, body: secret }));
});

test('reject ambiguous, batched and malformed envelopes, even if they contain the expected result', async () => {
  for (const change of [e => [e], e => ({ ...e, jsonrpc: '1.0' }), e => ({ ...e, id: 2 }),
    e => ({ ...e, result: undefined }), e => ({ ...e, error: { code: -32601, message: secret } })]) {
    await sample('INVALID_RESPONSE', 1, e => response(change(e)));
  }
});

for (const [step, label, value] of [
  [1, 'wrong chain', '0x1'], [2, 'wrong genesis', { ...genesis, hash: word(5) }],
  [4, 'numbered H at K1', { ...h, number: '0xff' }],
  [5, 'hash selector returned another height', { ...h, number: '0xff' }],
  [5, 'hash selector returned another hash', { ...h, hash: word(5) }],
  [5, 'inconsistent H state root', { ...h, stateRoot: word(5) }],
  [16, 'closing H reorg', { ...h, hash: word(5) }],
  [16, 'closing H parent changed', { ...h, parentHash: word(5) }],
  [17, 'same-height tip reorg', { ...latest, hash: word(5) }],
]) test(label, async () => { await sample('CANONICAL_MISMATCH', step, result(value)); });

for (const step of [12, 13]) test(`NUMBER at step ${step} distinguishes H-1, H+1 and latest`, async () => {
  const observations = new Set();
  for (const height of [253, 255, 256]) {
    const report = await sample('CANONICAL_MISMATCH', step, result(word(height)));
    observations.add(report.observed);
  }
  assert.equal(observations.size, 3);
  await sample('INVALID_RESPONSE', step, result('0xfe'));
});

test('method and selector failures are not mistaken for a reorg or empty logs', async () => {
  assert.equal((await sample('INCONCLUSIVE', 13, rpcError(-32602))).observed, 'PARAMS_REJECTED');
  await sample('UNSUPPORTED_CAPABILITY', 14, rpcError(-32601));
  const unavailable = await sample('INCONCLUSIVE', 14, ({ id, jsonrpc }) =>
    response({ id, jsonrpc, error: { code: -32000, message: `historical unavailable ${secret}` } }));
  assert.equal(unavailable.observed, 'READ_UNAVAILABLE');
  await sample('INCONCLUSIVE', 14, rpcError(-32000));
});

test('a new head is drift rather than permanent incompatibility', async () => {
  const advanced = await sample('HEAD_DRIFT', 17, result({ ...latest, number: '0x101', hash: word(22),
    parentHash: latest.hash, timestamp: '0x6b300024' }));
  assert.equal(advanced.observed, 'LATEST_ADVANCED');
  assert.equal(advanced.capabilities.anchorClose, 'VERIFIED');
  assert.equal(advanced.capabilities.latestClose, 'HEAD_DRIFT');
  assert.equal((await sample('HEAD_DRIFT', 17, result(h))).observed, 'LATEST_REGRESSED');
  await sample('HEAD_DRIFT', 15, result({ ...pending, number: '0x102', parentHash: word(22) }));
});

for (const step of [6, 15]) test(`pending ${step} must be a child of latest, not H`, async () => {
  await sample('PENDING_INCONSISTENCY', step, result({ ...pending, parentHash: h.hash }));
  await sample('INVALID_RESPONSE', step, result({ ...pending, transactions: [tx.hash] }));
});

test('disappearing membership is not a replacement or a frozen-pool requirement', async () => {
  await sample('PASS_SAMPLE_ONLY', 15, result({ ...pending, transactions: [] }), {}, 17);
});

for (const [label, transactions] of [
  ['sender changed', [{ ...tx, from: addition.from }]],
  ['nonce changed', [{ ...tx, nonce: '0x3' }]], ['replacement', [{ ...tx, hash: addition.hash }]],
  ['same sender and nonce twice', [tx, { ...tx, hash: addition.hash }]],
  ['same hash at two nonces', [tx, { ...tx, nonce: '0x3' }]],
]) test(`pending inconsistency despite both roots being zero: ${label}`, async () => {
  await sample('PENDING_INCONSISTENCY', 15, result({ ...pending, transactions }));
});

for (const [step, label, value] of [
  [3, 'missing header hash', { ...latest, hash: undefined }],
  [4, 'zero canonical root', { ...h, stateRoot: word(0) }],
  [6, 'missing pending root', { ...pending, stateRoot: undefined }],
  [7, 'noncanonical nonce quantity', '0x00'], [8, 'malformed code', '0xz'],
  [9, 'numeric balance', 1], [10, 'malformed gas price', '0x00'], [11, 'numeric estimate', 21000],
  [14, 'logs not an array', {}], [14, 'missing log fields', [{}]],
]) test(`invalid response: ${label}`, async () => { await sample('INVALID_RESPONSE', step, result(value)); });

test('competing traffic and unresolved earlier debt forbid even the first POST', async () => {
  await sample('INCONCLUSIVE', 0, null, { isolated: () => false });
  await sample('UNKNOWN_DEBT', 0, null, { unknownDebt: true });
});

test('a blocked attempt is neither sent nor charged, including a partial logs allowance', async () => {
  for (const options of [{ maxPosts: 16 }, { maxTcu: 376 }, { maxBilling: 371 }]) {
    await sample('BUDGET_EXCEEDED', 17, null, options, 16);
  }
  await sample('BUDGET_EXCEEDED', 14, null, { maxTcu: 316 }, 13);
});

test('an ambiguous transport failure creates debt without leaking the route or making another call', async () => {
  await sample('UNKNOWN_DEBT', 11, () => { throw new Error(secret); });
});

test('malformed transaction identity must not reach diagnostics as raw provider data', async () => {
  const report = await sample('INVALID_RESPONSE', 6, result({ ...pending,
    transactions: [{ ...tx, nonce: secret, input: '0xdeadbeef00' }] }));
  const serialized = JSON.stringify(report);
  for (const raw of [tx.from, tx.hash, '0xdeadbeef00']) assert.ok(!serialized.includes(raw));
});

test('competing activity detected after a response prevents the next POST', async () => {
  let isolated = true;
  await sample('INCONCLUSIVE', 7, envelope => { isolated = false; return response(envelope); },
    { isolated: () => isolated });
});

test('timeout actually aborts an unresponsive transport, with no second call', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0, aborted = false;
  const pendingReport = probe({ isolated: () => true, post: (_, signal) => {
    calls++;
    signal.addEventListener('abort', () => { aborted = true; });
    return new Promise(() => {});
  } });
  t.mock.timers.tick(5001);
  const report = await pendingReport;
  assert.deepEqual([report.status, report.unknownDebt, calls, aborted], ['TIMEOUT', true, 1, true]);
});

test('header decorations are not identity; consensus fields and transaction order still bind', async () => {
  for (const step of [5, 16, 17]) {
    const header = step === 17 ? latest : h;
    await sample('PASS_SAMPLE_ONLY', step, result({ ...header, size: '0xff', totalDifficulty: null, extra: secret }), {}, 17);
    for (const delta of [{ transactions: [word(13)] }, { gasLimit: '0x12345' }, { withdrawals: [] },
      { timestamp: '0x6b300034' }, { blockAccessListHash: word(44) }]) {
      await sample('CANONICAL_MISMATCH', step, result({ ...header, ...delta }));
    }
  }
  const withTwo = { ...h, transactions: [word(1), word(2)] };
  await sample('CANONICAL_MISMATCH', 16, result({ ...withTwo, transactions: [word(2), word(1)] }),
    {}, 16, { 4: withTwo, 5: withTwo });
});

test('valid historical logs require exact filter and canonical membership, not just a nonempty array', async () => {
  const log = { address, topics: [transfer], data: '0x', removed: false, blockHash: h.hash, blockNumber: h.number,
    transactionHash: h.transactions[0], transactionIndex: '0x0', logIndex: '0x1' };
  await sample('PASS_SAMPLE_ONLY', 14, result([log]), {}, 17);
  for (const delta of [{ blockHash: latest.hash }, { blockNumber: latest.number }, { transactionHash: word(14) },
    { transactionIndex: '0x1' }]) await sample('CANONICAL_MISMATCH', 14, result([{ ...log, ...delta }]));
  for (const delta of [{ address: tx.from }, { topics: [] }, { removed: true }, { data: '0xa' }, { logIndex: '0x01' }])
    await sample('INVALID_RESPONSE', 14, result([{ ...log, ...delta }]));
  await sample('INVALID_RESPONSE', 14, result([log, log]));
});

test('pending churn permits reordering, not conflicting identities or unusable gas limits', async () => {
  await sample('PASS_SAMPLE_ONLY', 15, result({ ...pending, transactions: [addition, tx], stateRoot: word(90) }),
    {}, 17, { 6: { ...pending, transactions: [tx, addition] } });
  for (const step of [6, 15]) {
    for (const gasLimit of ['0x0', '0x1387', '0x8000000000000000', '0x01', null])
      assert.equal((await sample('INVALID_RESPONSE', step, result({ ...pending, gasLimit }))).observed,
        'INVALID_PENDING_GAS_LIMIT');
    await sample('INVALID_RESPONSE', step, result({ ...pending, transactions: [{ ...tx, hash: word(0) }] }));
  }
});

test('step 11 rejects invalid wire data before interpreting estimates', async () => {
  for (const bad of [null, '', '0x', '0x00', '0X1', '0xA', '0x05208', '0x-1', '21000', '0x5208 ', '0x1' + '0'.repeat(64)])
    assert.equal((await sample('INVALID_RESPONSE', 11, result(bad))).observed,
      bad === null ? 'MISSING_RESULT' : 'INVALID_GAS_QUANTITY');
  for (const body of ['', 'null', '{"jsonrpc":"2.0","id":11,"id":11,"result":"0x5208"}', Buffer.from([0xff])])
    await sample('INVALID_RESPONSE', 11, () => ({ status: 200, body }));
  for (const id of [null, 10, 12, '11'])
    await sample('INVALID_RESPONSE', 11, e => response({ ...e, id }));
  await sample('RATE_LIMITED', 11, rpcError(429));
  assert.equal((await sample('INCONCLUSIVE', 11, rpcError(-32603))).observed, 'ESTIMATE_RPC_ERROR');
  assert.equal((await sample('UNSUPPORTED_CAPABILITY', 11, rpcError(-32601))).observed, 'METHOD_REJECTED');
  assert.equal((await sample('UNSUPPORTED_CAPABILITY', 14, rpcError(4444))).observed, 'HISTORY_PRUNED');
});

test('settled late response and exhausted sample time stop without another debit', async () => {
  for (const [id, delay, reason] of [[1, 5000, 'LATE_RESPONSE'], [12, 2500, 'LATE_RESPONSE']]) {
    let time = 0, count = 0;
    const report = await probe({ isolated: () => true, now: () => time, post: packet => {
      count++;
      time += delay;
      return response({ id: packet.id, jsonrpc: '2.0', result: transcript[count - 1][2] });
    } });
    assert.deepEqual([report.status, report.observed, report.posts, count, report.elapsedMs, report.unknownDebt],
      ['TIMEOUT', reason, id, id, delay * id, false]);
  }
});

test('quota and transport stops override earlier diagnostics without retry', async () => {
  const earlier = { 11: '0x1' };
  for (let step = 12; step <= 17; step++) {
    await sample('RATE_LIMITED', step, rpcError(-32005), {}, step, earlier);
    await sample('RATE_LIMITED', step, () => ({ status: 429 }), {}, step, earlier);
    await sample('TIMEOUT', step, () => { throw new DOMException(secret, 'TimeoutError'); }, {}, step, earlier);
    await sample('UNKNOWN_DEBT', step, () => { throw new Error(secret); }, {}, step, earlier);
    await sample('BUDGET_EXCEEDED', step, null, { maxPosts: step - 1 }, step - 1, earlier);
    let isolated = true;
    await sample('INCONCLUSIVE', step, e => { isolated = false; return response(e); },
      { isolated: () => isolated }, step, earlier);
  }
});

const limit = BigInt(pending.gasLimit);
for (const gas of [0n, 1n, 11999n, 12000n, 12001n, 20999n, 21000n, 21001n, 25200n,
  limit - 1n, limit, limit + 1n, (1n << 256n) - 1n]) {
  test(`Amsterdam self estimate ${gas}: an isolated observation, not a transaction quote`, async () => {
    const anomaly = gas < 12000n || gas > limit;
    const report = await sample(anomaly ? 'DIAGNOSTIC_FINDINGS' : 'PASS_SAMPLE_ONLY', 11,
      result('0x' + gas.toString(16)), {}, 17);
    assert.deepEqual([report.estimateGas, report.pendingGasLimit, report.closingGasLimit],
      [String(gas), String(limit), String(limit)]);
    assert.equal(report.intrinsicLowerBound, '12000');
    assert.equal(report.diagnosticUpperBound, String(limit));
    assert.equal(report.transactionPreflight, 'UNTESTED');
    assert.equal(report.capabilities.estimateGas, anomaly ? 'ANOMALOUS_DIAGNOSTIC' : 'VERIFIED');
    if (anomaly) assert.deepEqual(report.findings[0], { step: 11, method: 'eth_estimateGas', domain: 'pending',
      elapsedMs: 0, posts: 11, tcu: 205, billingCU: 200, reason: gas < 12000n ?
      'ESTIMATE_BELOW_INTRINSIC' : 'ESTIMATE_ABOVE_PENDING_GAS_LIMIT' });
    else assert.deepEqual(report.findings, []);
    for (const name of ['numberedCall', 'canonicalHashCall', 'historicalLogs', 'pendingClose', 'anchorClose', 'latestClose'])
      assert.equal(report.capabilities[name], 'VERIFIED');
  });
}

const hex = n => `0x${n.toString(16)}`;
function forkFrames(parent, open, close, gas) {
  const time = offset => hex(1791294816 + offset);
  const tip = { ...latest, timestamp: time(parent) };
  const anchor = { ...h, timestamp: time(parent - 24) };
  return { 3: tip, 4: anchor, 5: anchor, 6: { ...pending, timestamp: time(open) }, 11: hex(gas),
    15: { ...pending, timestamp: time(close) }, 16: anchor, 17: tip };
}
const ambiguous = 'ESTIMATE_FORK_AMBIGUOUS';
for (const [parent, open, close, gas, reasons] of [
  [-24, -12, -12, 20999, ['ESTIMATE_BELOW_INTRINSIC']],
  [-24, -12, -12, 21000, []],
  [-24, -12, -12, 2 ** 24 + 1, ['ESTIMATE_ABOVE_TX_CAP']],
  [-12, 0, 0, 12000, [ambiguous]], [-12, 12, 12, 20999, [ambiguous]],
  [-12, 0, 0, 21000, [ambiguous]], [-12, 0, 0, 11999, [ambiguous, 'ESTIMATE_BELOW_INTRINSIC']],
  [-12, 0, 0, 2 ** 24 + 1, [ambiguous]],
  [-12, 0, 0, 2 ** 32, [ambiguous, 'ESTIMATE_ABOVE_PENDING_GAS_LIMIT', 'ESTIMATE_ABOVE_TX_CAP']],
  [-24, -12, 0, 12000, [ambiguous]], [-24, -12, 0, 2 ** 24 + 1, [ambiguous]],
  [-24, 0, -12, 12000, [ambiguous, 'PENDING_TIMESTAMP_REGRESSION']],
  [0, 12, 12, 12000, []], [12, 24, 36, 20999, []], [0, 24, 12, 21000, ['PENDING_TIMESTAMP_REGRESSION']],
]) test(`fork offsets ${parent}/${open}/${close}, gas ${gas}`, async () => {
  const report = await sample(reasons.length ? 'DIAGNOSTIC_FINDINGS' : 'PASS_SAMPLE_ONLY',
    17, null, {}, 17, forkFrames(parent, open, close, gas));
  assert.deepEqual(report.findings.map(f => f.reason), reasons);
  assert.equal(report.transactionGasCap, Math.max(open, close) >= 0 ? '4294967295' : '16777216');
  assert.equal(report.capabilities.estimateGas, reasons.length ? 'ANOMALOUS_DIAGNOSTIC' : 'VERIFIED');
  assert.equal(report.capabilities.latestClose, 'VERIFIED');
});

for (const step of [6, 15]) test(`validate pending timestamp at ${step}`, async () => {
  for (const timestamp of [undefined, '0x01', '0x10000000000000000']) {
    const r = await sample('INVALID_RESPONSE', step, result({ ...pending, timestamp }));
    assert.equal(r.observed, 'INVALID_PENDING_TIMESTAMP');
  }
  const r = await sample('PENDING_INCONSISTENCY', step, result({ ...pending, timestamp: latest.timestamp }));
  assert.equal(r.observed, 'NOT_AFTER_PARENT');
});

test('fork uncertainty survives a later fatal response', async () => {
  const r = await sample('RATE_LIMITED', 12, () => ({ status: 429 }), {}, 12, forkFrames(-12, 0, 0, 12000));
  assert.deepEqual(r.findings.map(f => f.reason), [ambiguous]);
  assert.equal(r.closingTimestamp, null);
});

test('both estimate prerequisites propagate failure without blocking independent unsent reads', async () => {
  for (const [step, value] of [[6, null], [6, { ...pending, gasLimit: '0x0' }], [8, '0xz']]) {
    const { capabilities: c } = await sample('INVALID_RESPONSE', step, result(value));
    assert.equal(c.estimateGas, 'DEPENDENCY_BLOCKED');
    assert.equal(c.pendingClose, step === 6 ? 'DEPENDENCY_BLOCKED' : 'UNTESTED');
    assert.equal(c.numberedCall, 'UNTESTED');
    assert.equal(c.anchorByHash, 'VERIFIED');
  }
  const { capabilities: c } = await sample('INVALID_RESPONSE', 2, result(null));
  for (const key of ['pendingOpen', 'pendingCode', 'estimateGas', 'pendingClose', 'canonicalHashCall'])
    assert.equal(c[key], 'DEPENDENCY_BLOCKED');
  assert.equal(c.chainId, 'VERIFIED');
});

test('multiple findings survive close and do not conceal a later reorg', async () => {
  const earlier = { 10: '0x0', 11: '0x1', 15: { ...pending, gasLimit: '0x3938701' } };
  const report = await sample('DIAGNOSTIC_FINDINGS', 17, null, {}, 17, earlier);
  assert.deepEqual(report.findings.map(({ step, reason }) => [step, reason]), [
    [10, 'ZERO_PRICE'], [11, 'ESTIMATE_BELOW_INTRINSIC'], [15, 'ESTIMATE_CONTEXT_INCONSISTENT']]);
  const stopped = await sample('CANONICAL_MISMATCH', 16, result({ ...h, hash: word(80) }), {}, 16, earlier);
  assert.equal(stopped.observed, 'H_REORG');
  assert.deepEqual(stopped.findings, report.findings);
  assert.equal(stopped.capabilities.latestClose, 'UNTESTED');
  assert.equal(stopped.capabilities.anchorClose, 'CANONICAL_MISMATCH');
});

test('missing dependencies are distinct from unattempted independent checks', async () => {
  const bad = await sample('CANONICAL_MISMATCH', 4, result(latest));
  assert.equal(bad.capabilities.numberedCall, 'DEPENDENCY_BLOCKED');
  assert.equal(bad.capabilities.gasPrice, 'UNTESTED');
  const changed = await sample('INCONCLUSIVE', 8, result('0x1234'));
  assert.equal(changed.capabilities.estimateGas, 'DEPENDENCY_BLOCKED');
  assert.equal(changed.capabilities.historicalLogs, 'UNTESTED');
});

test('unsettled elapsed time is charged without pretending the response arrived', async () => {
  let time = 0;
  const report = await probe({ isolated: () => true, now: () => time, post: () => {
    time = 5000;
    throw new DOMException(secret, 'TimeoutError');
  } });
  assert.deepEqual([report.status, report.posts, report.elapsedMs, report.tcu, report.billingCU, report.unknownDebt],
    ['TIMEOUT', 1, 5000, 5, 0, true]);
});

test('gas evidence uses relative response times and never includes pending identities or a raw error', async () => {
  let time = 123456;
  const report = await probe({ isolated: () => true, now: () => time, post: ({ id }) => {
    time += 13;
    if (id === 16) return rpcError(-32001)({ id, jsonrpc: '2.0' });
    return response({ id, jsonrpc: '2.0', result: id === 11 ? '0x1' : transcript[id - 1][2] });
  } });
  assert.equal(report.observed, 'RESOURCE_NOT_FOUND');
  assert.deepEqual(report.responseElapsedMs, Array.from({ length: 16 }, (_, i) => (i + 1) * 13));
  assert.equal(report.findings[0].elapsedMs, 143);
  assert.equal(report.unknownDebt, false);
  const line = JSON.stringify(report);
  for (const value of [address, tx.hash, tx.from, h.hash, marker, 'fake-token', '123456']) assert.ok(!line.includes(value));
});

for (let step = 12; step <= 17; step++) {
  test(`suffix ${step}: settled failures retain the synthetic finding and stop at the exact request`, async () => {
    for (const [status, reason, fault] of [
      ['UNSUPPORTED_CAPABILITY', 'METHOD_REJECTED', rpcError(-32004)],
      ['INCONCLUSIVE', 'PARAMS_REJECTED', rpcError(-32602)],
      ['INCONCLUSIVE', 'RESOURCE_UNAVAILABLE', rpcError(-32002)],
      ['INVALID_RESPONSE', 'MISSING_RESULT', result(null)],
      ['INVALID_RESPONSE', 'RPC_ERROR_SHAPE', ({ id, jsonrpc }) => response({ id, jsonrpc, error: { code: secret } })],
    ]) {
      const report = await sample(status, step, fault, {}, step, { 11: '0x3938701' });
      assert.equal(report.observed, reason);
      assert.equal(report.findings[0].reason, 'ESTIMATE_ABOVE_PENDING_GAS_LIMIT');
      assert.equal(report.capabilities.estimateGas, 'ANOMALOUS_DIAGNOSTIC');
    }
  });
}

test('historical calls discriminate revert, ignored selector, stale heights and unavailable state', async () => {
  for (const step of [12, 13]) {
    assert.equal((await sample('INCONCLUSIVE', step, rpcError(3))).observed, 'EXECUTION_REVERT');
    for (const [value, reason] of [[0, 'BELOW_H'], [253, 'H_MINUS_1'], [255, 'H_PLUS_1'], [256, 'H_PLUS_2'], [257, 'ABOVE_H']])
      assert.equal((await sample('CANONICAL_MISMATCH', step, result(word(value)))).observed, reason);
    await sample('INCONCLUSIVE', step, ({ id, jsonrpc }) =>
      response({ id, jsonrpc, error: { code: -32000, message: `missing trie ${secret}` } }));
  }
});

test('pending aliases, missing withdrawals and same-height reorgs never qualify on a zero root', async () => {
  for (const delta of [{ withdrawals: null }, { withdrawals: [null] }, { stateRoot: null }, { baseFeePerGas: '0x00' },
    { transactions: null }, { transactions: [{ ...tx, nonce: '0x10000000000000000' }] }])
    await sample('INVALID_RESPONSE', 15, result({ ...pending, ...delta }));
  const alias = await sample('PENDING_INCONSISTENCY', 15, result(latest));
  assert.equal(alias.observed, 'CHILD_BEHIND');
  const reorg = await sample('CANONICAL_MISMATCH', 17, result({ ...latest, hash: word(33) }), {}, 17, { 11: '0x0' });
  assert.equal(reorg.observed, 'TIP_REORG');
  assert.equal(reorg.findings[0].reason, 'ESTIMATE_BELOW_INTRINSIC');
});

// Chain ID and the empty-code premise have no safe different semantic value.
// Vary only serialization there; never invent a relaxation to fill the matrix.
for (const { id, method } of requests) test(`independent evidence after benign variation at ${id} ${method}`, async () => {
  const variations = {
    2: { ...genesis, size: '0x100' }, 3: { ...latest, totalDifficulty: null },
    4: { ...h, extra: secret }, 5: { ...h, size: '0x100' },
    6: { ...pending, transactions: [] }, 7: '0x7', 9: '0x0', 10: '0x0', 11: '0x1',
    12: word(254).replace('fe', 'FE'), 13: word(254).replace('fe', 'Fe'),
    14: [{ address: address.replace('dead', 'DEAD'), topics: [transfer], data: '0x', removed: false,
      blockHash: h.hash, blockNumber: h.number, transactionHash: h.transactions[0], transactionIndex: '0x0', logIndex: '0x0' }],
    15: { ...pending, gasLimit: '0x3938701' }, 16: { ...h, size: '0x100' }, 17: { ...latest, extra: secret },
  };
  const diagnostic = [10, 11, 15].includes(id);
  const report = await sample(diagnostic ? 'DIAGNOSTIC_FINDINGS' : 'PASS_SAMPLE_ONLY', id, envelope => ({
    status: 200, body: Buffer.from(JSON.stringify({ result: variations[id] ?? envelope.result, id, jsonrpc: '2.0' }, null, 2)),
  }), {}, 17);
  assert.equal(report.capabilities.anchorClose, 'VERIFIED');
  assert.equal(report.capabilities.latestClose, 'VERIFIED');
  assert.equal(report.capabilities.historicalLogs, 'VERIFIED');
  assert.equal(report.capabilities.canonicalHashCall, 'VERIFIED');
  assert.equal(report.capabilities.numberedCall, 'VERIFIED');
  if (diagnostic) assert.equal(report.findings[0].step, id);
  if (id === 6) assert.ok(report.limitations.includes('EMPTY_TRANSACTIONS'));
});
