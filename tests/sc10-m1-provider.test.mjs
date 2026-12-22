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
  timestamp: '0x69100000', transactions: [word(12)] };
const latest = { number: '0x100', hash: word(20), parentHash: word(19), stateRoot: word(21),
  timestamp: '0x69100018', transactions: [] };
const tx = { from: `0x${'ab'.repeat(20)}`, nonce: '0x2', hash: word(30) };
const addition = { from: `0x${'cd'.repeat(20)}`, nonce: '0x2', hash: word(31) };
const pending = {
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
async function sample(status, step, fault, options = {}, posts = step) {
  const calls = [];
  let active = 0, peak = 0;
  async function post({ id, method, params }) {
    const index = calls.length;
    calls.push({ id, method, params: structuredClone(params) });
    peak = Math.max(peak, ++active);
    try {
      await Promise.resolve();
      const envelope = { jsonrpc: '2.0', id, result: transcript[index]?.[2] };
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
  assert.equal(report.step, status === 'PASS_SAMPLE_ONLY' ? 17 : step);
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
  assert.ok(!JSON.stringify(report).includes(tx.hash));
});

for (const { id, method } of requests) test(`stop at ${id} ${method} without retry or fallback`, async () => {
  await sample('TIMEOUT', id, () => { throw Object.assign(new Error(secret), { name: 'TimeoutError' }); });
  await sample('RATE_LIMITED', id, () => ({ status: 429, body: secret }));
  await sample('INVALID_RESPONSE', id, () => ({ status: 200, body: `{${secret}` }));
  await sample('INVALID_RESPONSE', id, envelope => response({ ...envelope, id: String(id) }));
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
  await sample('UNSUPPORTED_CAPABILITY', 13, rpcError(-32602));
  await sample('UNSUPPORTED_CAPABILITY', 14, rpcError(-32601));
  await sample('UNSUPPORTED_CAPABILITY', 14, ({ id, jsonrpc }) =>
    response({ id, jsonrpc, error: { code: -32000, message: `historical unavailable ${secret}` } }));
  await sample('INCONCLUSIVE', 14, rpcError(-32000));
});

test('a new head is drift rather than permanent incompatibility', async () => {
  await sample('HEAD_DRIFT', 17, result({ ...latest, number: '0x101', hash: word(22),
    parentHash: latest.hash, timestamp: '0x69100024' }));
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
  [9, 'numeric balance', 1], [10, 'zero gas price', '0x0'], [11, 'numeric estimate', 21000],
  [11, 'below intrinsic gas', '0x5207'], [11, 'above block gas limit', '0x3938701'],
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
