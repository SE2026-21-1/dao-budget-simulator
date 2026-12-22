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
  const child = { ...header(head + 1), withdrawals: [], transactions: [{ hash: id('pending') }] };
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
  ['pendingClose', 'PENDING_CHANGED', h => ({ ...h, stateRoot: hash(2) })],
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
