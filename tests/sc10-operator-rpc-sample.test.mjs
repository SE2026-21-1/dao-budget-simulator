import assert from 'node:assert/strict';
import test from 'node:test';
import { concat, id, toBeHex, toQuantity, ZeroHash } from 'ethers';
import { diagnose } from './helpers/sc10-operator-rpc-diagnostic.mjs';
import { approvedCall, sample } from './helpers/sc10-operator-rpc-sample.mjs';

const checkpoint = 0xbcd3b0, head = checkpoint + 100;
const hash = n => n === checkpoint ? '0xb063369363a8d7fd7f6573ef0cce570b725febc3db8e698084542953860a826d' : id(String(n));
const word = n => toBeHex(n, 32);
const direct = word(11155111);
const getter = { to: '0xca11bde05977b3631167028862be2a173976ca11', data: id('getChainId()').slice(0, 10) };
function framed(n, success = 1, size = 32, result = direct, parent = hash(n - 1)) {
  return concat([word(n), parent, word(success), word(size), result, ZeroHash, ZeroHash, ZeroHash]);
}

const pendingTx = { hash: id('pending'), from: getter.to, nonce: '0x0' };

function fixture() {
  const steps = [];
  const add = (name, method, params, result) => steps.push({ name, method, params, result: structuredClone(result) });
  const block = (name, tag, result) => add(name, 'eth_getBlockByNumber', [tag, tag === 'pending'], result);
  add('chain', 'eth_chainId', [], '0xaa36a7');
  block('genesis', '0x0', { number: '0x0', hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' });
  const header = n => ({ number: toQuantity(n), hash: hash(n), parentHash: hash(n - 1),
    stateRoot: id(`state${n}`), transactions: [id(`a${n}`), id(`b${n}`)] });
  const headers = Array.from({ length: 4 }, (_, i) => header(checkpoint - 3 + i));
  for (const [i, h] of headers.toReversed().entries()) block(`history${i}`, h.number, h);
  const page = [];
  let first;
  for (const [i, h] of headers.entries()) {
    const rows = h.transactions.map((transactionHash, j) => {
      const identity = { transactionHash, transactionIndex: toQuantity(j), blockHash: h.hash, blockNumber: h.number };
      const log = { ...identity, address: getter.to, data: '0x', topics: [id('event')], removed: false, logIndex: toQuantity(j) };
      page.push(log);
      return { ...identity, status: '0x1', logs: [log] };
    });
    first ??= rows[0];
    add(`receipts${i}`, 'eth_getBlockReceipts', [h.number], rows);
  }
  add('spot', 'eth_getTransactionReceipt', [first.transactionHash], first);
  add('page', 'eth_getLogs', [{ fromBlock: '0xbcd3ad', toBlock: '0xbcd3b0' }], page);
  for (const [i, h] of headers.entries()) block(`recheck${i}`, h.number, h);
  const tip = header(head);
  block('open', 'latest', tip);
  block('parent', toQuantity(head - 1), header(head - 1));
  const child = { ...header(head + 1), withdrawals: [], transactions: [pendingTx] };
  block('child', 'pending', child);
  for (const [tag, n] of [[tip.number, head], ['pending', head + 1]]) {
    add(`direct${tag}`, 'eth_call', [getter, tag], direct);
    add(`frame${tag}`, 'eth_call', [null, tag], framed(n));
  }
  block('pendingClose', 'pending', child);
  block('canonical', tip.number, tip);
  block('close', 'latest', tip);
  return steps;
}

test('single-post diagnostic pays for receipt waves before opening the stable getter window', async () => {
  const steps = fixture(), observed = [];
  let time = 0;
  const report = await diagnose({ now: () => time, sleep: async ms => { time += ms; }, post: async ({ body }) => {
    const { id, method, params } = JSON.parse(body);
    const { result } = steps[observed.length];
    observed.push({ time, method, params });
    return Response.json({ jsonrpc: '2.0', id, result });
  } });
  assert.equal(report.status, 'PASS', report.reason);
  assert.equal(observed.length, steps.length);
  for (const [i, { method, params, name }] of steps.entries()) {
    const actual = observed[i];
    assert.equal(actual.method, method);
    if (name.startsWith('frame')) {
      assert.equal(actual.params[1], params[1]);
      assert.ok(approvedCall(actual.params[0]) && !('to' in actual.params[0]));
    } else assert.deepEqual(actual.params, params);
    if (method === 'eth_getBlockReceipts') assert.ok(observed[i + 1].time - actual.time >= 500 / 0.24);
  }
  assert.equal(approvedCall({ ...getter, from: getter.to }), false);
  assert.equal(approvedCall({ ...getter, data: '0x' }), false);
});

const corruptions = [
  ['chain', 'WRONG_CHAIN', () => '0x1'],
  ['genesis', 'WRONG_GENESIS', h => ({ ...h, hash: hash(1) })],
  ['history0', 'WRONG_CHECKPOINT', h => ({ ...h, hash: hash(2) })],
  ['history1', 'HISTORY_IDENTITY', h => ({ ...h, number: '0x0' })],
  ['history2', 'HISTORY_IDENTITY', h => ({ ...h, hash: hash(3) })],
  ['history3', 'HISTORY_IDENTITY', h => ({ ...h, parentHash: h.hash })],
  ['history1', 'HISTORY_TRANSACTIONS', h => ({ ...h, transactions: [id(`a${checkpoint}`)] })],
  ['history1', 'HISTORY_TRANSACTIONS', h => ({ ...h, transactions: ['0xab'] })],
  ['receipts0', 'RECEIPT_COUNT', rows => rows.slice(1)],
  ['receipts2', 'RECEIPT_IDENTITY', rows => rows.reverse()],
  ['spot', 'RECEIPT_MISMATCH', () => null],
  ['spot', 'RECEIPT_MISMATCH', row => ({ ...row, logs: [] })],
  ['page', 'LOG_PAGE_MISMATCH', logs => logs.slice(0, -1)],
  ['page', 'LOG_PAGE_MISMATCH', logs => logs.reverse()],
  ['page', 'LOG_PAGE_MISMATCH', logs => { logs[4].data = '0x01'; return logs; }],
  ['recheck1', 'HISTORY_CHANGED', h => ({ ...h, transactions: [] })],
  ['open', 'INVALID_HEAD', h => ({ ...h, number: toQuantity(checkpoint) })],
  ['open', 'INVALID_HEAD', h => ({ ...h, hash: ZeroHash })],
  ['child', 'PENDING_CHILD', h => ({ ...h, parentHash: hash(4) })],
  ['child', 'PENDING_CHILD', h => ({ ...h, number: toQuantity(head) })],
  ['parent', 'HEAD_PARENT', h => ({ ...h, hash: hash(2) })],
  ['child', 'PENDING_CHILD', h => ({ ...h, transactions: [null] })],
  ['pendingClose', 'PENDING_CHANGED', h => ({ ...h, parentHash: hash(2) })],
  [`direct${toQuantity(head)}`, 'DIRECT_CHAIN', () => word(1)],
  ['directpending', 'DIRECT_LENGTH', () => '0xaa36a7'],
  [`frame${toQuantity(head)}`, 'GETTER_HEIGHT', () => framed(head + 1)],
  ['framepending', 'GETTER_HEIGHT', () => framed(head)],
  ['framepending', 'GETTER_PARENT', () => framed(head + 1, 1, 32, direct, hash(1))],
  ['framepending', 'GETTER_FRAME_LENGTH', value => value.slice(0, -2)],
  ['framepending', 'GETTER_REVERT', () => framed(head + 1, 0)],
  ['framepending', 'GETTER_RETURN_SIZE', () => framed(head + 1, 1, 31)],
  ['framepending', 'GETTER_RETURN_SIZE', () => framed(head + 1, 1, 129)],
  ['framepending', 'GETTER_MISMATCH', () => framed(head + 1, 1, 32, word(1))],
  ['canonical', 'HEAD_CHANGED', h => ({ ...h, hash: hash(1) })],
  ['close', 'HEAD_CHANGED', h => ({ ...h, parentHash: hash(2) })],
];
for (const patch of [{ blockHash: hash(1) }, { blockNumber: '0x0' }, { transactionHash: hash(1) }, { transactionIndex: '0x0' }]) {
  corruptions.push(['receipts1', 'RECEIPT_IDENTITY', rows => { Object.assign(rows[1], patch); return rows; }]);
  corruptions.push(['receipts1', 'LOG_IDENTITY', rows => { Object.assign(rows[1].logs[0], patch); return rows; }]);
}
for (const patch of [{ status: '0x0' }, { status: '0x2' }, { logs: null }])
  corruptions.push(['receipts3', 'RECEIPT_STATUS', rows => { Object.assign(rows[1], patch); return rows; }]);
for (const patch of [{ removed: true }, { logIndex: '0x2' }, { address: '0x' }, { topics: ['0x'] }, { data: '0x1' }])
  corruptions.push(['receipts1', 'removed' in patch || 'logIndex' in patch ? 'LOG_IDENTITY' : 'LOG_CONTENT',
    rows => { Object.assign(rows[1].logs[0], patch); return rows; }]);

test('stop at the first inconsistent response, including a wholly empty log sample', async () => {
  for (const [name, message, change] of [...corruptions, ['receipts3', 'EMPTY_SAMPLE']]) {
    const steps = fixture();
    const index = steps.findIndex(step => step.name === name);
    if (change) steps[index].result = change(steps[index].result);
    else for (const step of steps.filter(s => s.method === 'eth_getBlockReceipts'))
      for (const row of step.result) row.logs = [];
    let calls = 0;
    await assert.rejects(sample(async () => steps[calls++].result), { message }, name);
    assert.equal(calls, index + 1, name);
  }
});

const marker = 'https://secret.invalid/v2/synthetic_not_a_key';
const txHash = id('pending');
const variants = [
  ...[undefined, null, head + 1, '0x0abc', '0xABC', {}, marker].map(number => [{ number }, ['NUMBER_FORMAT']]),
  ...['0x0', toQuantity(head), toQuantity(head - 1)].map(number => [{ number }, ['NUMBER_BEHIND']]),
  [{ number: toQuantity(head + 2) }, ['NUMBER_AHEAD']],
  [{ number: '0x' + 'f'.repeat(4096), parentHash: hash(head + 1) }, ['NUMBER_AHEAD', 'PARENT_MISMATCH']],
  [{ number: toQuantity(head), parentHash: hash(head - 1) }, ['NUMBER_BEHIND', 'PARENT_MISMATCH']],
  ...[undefined, null, hash(4)].map(parentHash => [{ parentHash }, ['PARENT_MISMATCH']]),
  ...[undefined, null, '0x01'].map(stateRoot => [{ stateRoot }, ['ROOT_SHAPE']]),
  ...[null, {}].map(withdrawals => [{ withdrawals }, ['WITHDRAWALS_SHAPE']]),
  [{ withdrawals: [null, { address: marker }] }, ['WITHDRAWAL_ADDRESS']],
  ...[undefined, null, marker].map(transactions => [{ transactions }, ['TX_LIST']]),
  [{ transactions: [txHash, txHash] }, ['TX_HASH_ONLY']],
  ...[null, {}, { hash: ZeroHash }, { hash: marker }, ZeroHash, '0x01'].map(tx =>
    [{ transactions: [tx] }, ['TX_HASH_INVALID']]),
  [{ number: marker, parentHash: marker, stateRoot: marker, withdrawals: [{}],
    transactions: [null, txHash, txHash, { hash: marker }] },
  ['NUMBER_FORMAT', 'PARENT_MISMATCH', 'ROOT_SHAPE', 'WITHDRAWAL_ADDRESS', 'TX_HASH_ONLY', 'TX_HASH_INVALID']],
  [marker, ['NUMBER_FORMAT', 'PARENT_MISMATCH', 'ROOT_SHAPE', 'TX_LIST'], ['WITHDRAWALS_ABSENT']],
  [{ stateRoot: ZeroHash }, [], ['ROOT_ZERO']],
  [{ withdrawals: undefined }, [], ['WITHDRAWALS_ABSENT']],
  [{ transactions: [] }, [], ['EMPTY_TRANSACTIONS']],
  [{ transactions: [{ hash: txHash }] }, ['TX_SENDER', 'TX_NONCE']],
  [{ transactions: [{ ...pendingTx, from: marker }] }, ['TX_SENDER']],
  ...['0x01', '0x10000000000000000', null, 0, marker].map(nonce =>
    [{ transactions: [{ ...pendingTx, nonce }] }, ['TX_NONCE']]),
  [{ transactions: [pendingTx, pendingTx] }, ['TX_DUPLICATE']],
  [null, undefined],
  [{}, []], [{ withdrawals: [{ address: getter.to }] }, []]
];

async function replay(run, patch, closing = patch, changes = {}) {
  const steps = fixture(), requests = [];
  for (const step of steps) {
    const change = step.name === 'child' ? patch : step.name === 'pendingClose' ? closing : changes[step.name];
    if (change === undefined) continue;
    step.result = change && typeof change === 'object' ? { ...step.result, ...change } : change;
  }
  let time = 0;
  const report = await run({ now: () => time, sleep: async ms => { time += ms; }, post({ body }) {
    const { id, method, params } = JSON.parse(body);
    const { result } = steps[requests.length];
    requests.push({ time, id, method, params });
    return Response.json({ jsonrpc: '2.0', id, result });
  } });
  return { report, requests };
}

test('pending diagnostics emit only ordered predicate codes, with unchanged request prefix and charges', async () => {
  const plan = await replay(diagnose, {});
  for (const [patch, codes, limitations] of variants) {
    const { report, requests } = await replay(diagnose, patch);
    const pass = codes?.length === 0;
    const methods = pass ? 26 : 19;
    assert.equal(requests.length, methods);
    assert.deepEqual(requests, plan.requests.slice(0, methods));
    const expected = { status: pass ? 'PASS' : 'INCONCLUSIVE',
      reason: pass ? 'SAMPLE_ONLY' : codes ? 'PENDING_CHILD' : 'INVALID_RPC',
      methods, posts: methods, cu: pass ? 2489 : 2325, peak10s: plan.report.peak10s };
    if (pass) Object.assign(expected, { blocks: 4, receipts: 8, logs: 8, getterPairs: 2 });
    else if (codes) expected.codes = codes;
    if (limitations) expected.limitations = limitations;
    assert.deepEqual(JSON.parse(JSON.stringify(report)), expected);
  }
});

test('pending candidate may rebuild under the same H; only overlapping identities must agree', async () => {
  const next = { ...pendingTx, hash: id('next'), nonce: '0x1' };
  const other = { ...pendingTx, hash: id('other'), from: '0x' + '12'.repeat(20) };
  const opening = { transactions: [pendingTx, next] };
  const mixedCase = { ...pendingTx, from: '0x' + getter.to.slice(2).toUpperCase(), blockHash: null };
  const plan = await replay(diagnose, opening);
  for (const transactions of [[next, mixedCase], [mixedCase], [other, mixedCase, next], [other], []]) {
    const { report, requests } = await replay(diagnose, opening, {
      transactions, stateRoot: hash(2), timestamp: '0x42', hash: null, miner: null,
      withdrawals: [{ address: getter.to }], extraData: marker
    });
    assert.deepEqual(requests, plan.requests);
    assert.deepEqual(report, transactions.length ? plan.report : { ...plan.report, limitations: ['EMPTY_TRANSACTIONS'] });
  }
});

test('closing pending observation rechecks the child and rejects duplicate, replaced or rebound identities', async () => {
  const replaced = { ...pendingTx, hash: hash(5) };
  for (const [closing, codes] of [
    [{ number: toQuantity(head + 2), parentHash: hash(6) }, ['NUMBER_AHEAD', 'PARENT_MISMATCH']],
    [{ number: toQuantity(head) }, ['NUMBER_BEHIND']],
    [{ stateRoot: null }, ['ROOT_SHAPE']],
    [{ withdrawals: [{ address: marker }] }, ['WITHDRAWAL_ADDRESS']],
    [{ transactions: [txHash] }, ['TX_HASH_ONLY']],
    [{ transactions: [{ ...pendingTx, nonce: '0x00' }] }, ['TX_NONCE']],
    [{ transactions: [pendingTx, pendingTx] }, ['TX_DUPLICATE']],
    [{ transactions: [replaced] }, ['TX_REPLACEMENT']],
    [{ transactions: [{ ...replaced, from: '0x' + getter.to.slice(2).toUpperCase() }] }, ['TX_REPLACEMENT']],
    [{ transactions: [{ ...pendingTx, nonce: '0x1' }] }, ['TX_IDENTITY_CHANGED']]
  ]) {
    const { report, requests } = await replay(diagnose, {}, closing);
    assert.equal(requests.length, 24);
    assert.deepEqual(report, { status: 'INCONCLUSIVE', reason: 'PENDING_CHANGED', codes,
      methods: 24, posts: 24, cu: 2449, peak10s: 2180 });
  }
});

test('pending limitations survive later failure without exposing provider fields', async () => {
  const { report } = await replay(diagnose, { stateRoot: ZeroHash, withdrawals: undefined },
    { stateRoot: ZeroHash, withdrawals: undefined }, { close: { hash: marker } });
  assert.deepEqual(report, { status: 'INCONCLUSIVE', reason: 'HEAD_CHANGED', methods: 26, posts: 26,
    cu: 2489, peak10s: 2180, limitations: ['ROOT_ZERO', 'WITHDRAWALS_ABSENT'] });
});

test('numbered and latest close ignore decorations but pin mined consensus fields and ordered transactions', async () => {
  const plan = await replay(diagnose, {});
  for (const stage of ['canonical', 'close']) {
    const run = change => replay(diagnose, {}, {}, { [stage]: change });
    assert.deepEqual(await run({ size: '0x1', totalDifficulty: '0x0', provider: marker }), plan);
    for (const [change, reason] of [
      [{ number: toQuantity(head + 1) }, stage === 'close' ? 'LATEST_AHEAD' : 'HEAD_CHANGED'],
      [{ number: toQuantity(head - 1) }, 'HEAD_CHANGED'],
      [{ hash: hash(2) }, 'HEAD_CHANGED'], [{ parentHash: hash(3) }, 'HEAD_CHANGED'],
      [{ stateRoot: hash(4) }, 'HEAD_STATE_ROOT'],
      [{ transactions: [id(`b${head}`), id(`a${head}`)] }, 'HEAD_TRANSACTIONS'],
      [{ transactions: undefined }, 'HEAD_TRANSACTIONS'],
      [{ transactionsRoot: hash(4) }, 'HEAD_HEADER'], [{ timestamp: '0x42' }, 'HEAD_HEADER']
    ]) {
      const { report, requests } = await run(change);
      const methods = stage === 'canonical' ? 25 : 26;
      assert.equal(requests.length, methods);
      assert.deepEqual(report, { status: 'INCONCLUSIVE', reason, methods, posts: methods,
        cu: methods === 25 ? 2469 : 2489, peak10s: 2180 });
    }
  }
});
