import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAddress, id, toQuantity } from 'ethers';
import { readLogPages } from '../scripts/sc10_log_pages.mjs';
import { verifyDelta } from '../scripts/sc10_checkpoint_delta.mjs';
import { executionRpc, readonlyRpc } from '../scripts/sc10_case_cli.mjs';

const addresses = ['GOV', 'BUD', 'Governor', 'Treasury', 'Timelock'].map(key => getAddress(id(key).slice(0, 42)));
const role = id('RoleGranted'), revoke = id('RoleRevoked');
const filter = { fromBlock: '0x8', toBlock: '0x10', address: addresses[3], topics: [[role, revoke]] };
const blockHash = n => id(`block:${toQuantity(n)}`);
function log(n, changes) {
  return { blockNumber: toQuantity(n), blockHash: blockHash(n), transactionHash: id(`tx:${n}`),
    transactionIndex: '0x0', logIndex: '0x0', address: addresses[3].toLowerCase(), removed: false,
    data: '0x', topics: [role], ...changes };
}
function source(page, header = number => ({ number, hash: blockHash(number) })) {
  return async (method, [arg, full]) => {
    if (method === 'eth_getLogs') return page(arg);
    assert.equal(method, 'eth_getBlockByNumber');
    assert.equal(full, false);
    return header(arg);
  };
}

for (const transport of [executionRpc, readonlyRpc]) {
  test(`${transport.name}: upstream range cap, actual RPC envelopes and mid-page 429`, async t => {
    const pages = [];
    let throttle = false;
    t.mock.method(globalThis, 'fetch', async (_, { body, redirect }) => {
      const { method, id, params: [arg] } = JSON.parse(body);
      assert.equal(redirect, 'error');
      if (method === 'eth_getBlockByNumber')
        return Response.json({ jsonrpc: '2.0', id, result: { number: arg, hash: blockHash(arg) } });
      assert.equal(method, 'eth_getLogs');
      assert.deepEqual(arg.topics, filter.topics);
      assert.ok(Number(arg.toBlock) - Number(arg.fromBlock) < 4);
      pages.push(arg.fromBlock);
      if (throttle && arg.fromBlock === '0xc') return new Response(null, { status: 429 });
      return Response.json({ jsonrpc: '2.0', id, result: [log(Number(arg.fromBlock))] });
    });
    const rpc = transport();
    assert.deepEqual(await rpc('eth_getLogs', [filter]), [log(8), log(12), log(16)]);
    throttle = true;
    await assert.rejects(rpc('eth_getLogs', [filter]), { status: 429 });
    assert.deepEqual(pages, ['0x8', '0xc', '0x10', '0x8', '0xc']);
  });
}

test('role OR filter and exact coverage survive an empty middle page and one-block tail', async () => {
  const expected = [log(8), log(11), log(11, { logIndex: '0x3', topics: [revoke] }), log(16)];
  const pages = [];
  const read = source(page => {
    pages.push(page);
    return expected.filter(row => BigInt(row.blockNumber) >= BigInt(page.fromBlock) && BigInt(row.blockNumber) <= BigInt(page.toBlock));
  });
  assert.deepEqual(await readLogPages(read, [filter]), expected);
  assert.deepEqual(pages, [['0x8', '0xb'], ['0xc', '0xf'], ['0x10', '0x10']].map(([fromBlock, toBlock]) =>
    ({ ...filter, fromBlock, toBlock })));
});

test('topic positions include wildcard slots and matching four-topic events', async () => {
  const exact = { ...filter, toBlock: '0x8', topics: [role, null, [revoke]] };
  const rows = [log(8, { topics: [role, role, revoke, role] })];
  assert.deepEqual(await readLogPages(source(() => rows), [exact]), rows);
  for (const topics of [[role], [role, revoke, role]])
    await assert.rejects(readLogPages(source(() => [log(8, { topics })]), [exact]), /PAGE_LOG/);
});

test('bad or ambiguous scope never reaches the transport', async () => {
  let calls = 0;
  for (const change of [{ fromBlock: '0x11' }, { fromBlock: '0x08' }, { toBlock: 'latest' }, { blockHash: blockHash(8) },
    { address: [] }, { address: [addresses[0], '0x'] }, { topics: [[]] }, { topics: Array(5).fill(role) }])
    await assert.rejects(readLogPages(async () => { calls++; }, [{ ...filter, ...change }]), /PAGE_SCOPE|NONCANONICAL_RPC_QUANTITY/);
  assert.equal(calls, 0);
});

for (const [name, rows, error] of [
  ['non-array', null, /PAGE_RESPONSE/], ['removed', [log(8, { removed: true })], /PAGE_LOG/],
  ['other address', [log(8, { address: addresses[4] })], /PAGE_LOG/],
  ['other event', [log(8, { topics: [id('Other')] })], /PAGE_LOG/],
  ['LOG5', [log(8, { topics: Array(5).fill(role) })], /PAGE_LOG/],
  ['short topic', [log(8, { topics: [role, '0x00'] })], /PAGE_LOG/],
  ['odd data', [log(8, { data: '0x1' })], /PAGE_LOG/],
  ['malformed hash', [log(8, { transactionHash: '0x01' })], /PAGE_LOG/],
  ['noncanonical index', [log(8, { logIndex: '0x00' })], /NONCANONICAL_RPC_QUANTITY/],
  ['next page', [log(12)], /PAGE_LOG/], ['below range', [log(7)], /PAGE_LOG/],
  ['duplicate', [log(9), log(9)], /PAGE_ORDER/], ['reverse blocks', [log(11), log(9)], /PAGE_ORDER/],
  ['reverse log indices', [log(9, { logIndex: '0x1' }), log(9)], /PAGE_ORDER/],
  ['reverse transactions', [log(9, { transactionIndex: '0x1', transactionHash: id('later') }), log(9, { logIndex: '0x2' })], /PAGE_ORDER/],
  ['mixed block', [log(9), log(9, { logIndex: '0x2', blockHash: id('fork') })], /PAGE_ORDER/],
  ['mixed transaction', [log(9), log(9, { logIndex: '0x2', transactionHash: id('other') })], /PAGE_ORDER/],
  ['wrong anchor', [log(8, { blockHash: id('fork') })], /PAGE_ANCHOR/],
]) test(`reject first invalid page: ${name}`, async () => {
  let calls = 0;
  await assert.rejects(readLogPages(source(() => { calls++; return rows; }), [filter]), error);
  assert.equal(calls, 1);
});

test('middle page outage propagates unchanged without retry, fallback, partial result or tail read', async () => {
  const outage = Object.assign(new Error('limited'), { status: 429 });
  const starts = [];
  const read = source(page => {
    starts.push(page.fromBlock);
    if (page.fromBlock === '0xc') throw outage;
    return [log(8)];
  });
  await assert.rejects(readLogPages(read, [filter]), error => error === outage);
  assert.deepEqual(starts, ['0x8', '0xc']);
});

for (const bound of [filter.fromBlock, filter.toBlock]) test(`even empty results fail on anchor ${bound} reorg`, async () => {
  let seen = false;
  const read = source(() => [], number => {
    const hash = number === bound && seen ? id('fork') : blockHash(number);
    if (number === bound) seen = true;
    return { number, hash };
  });
  await assert.rejects(readLogPages(read, [filter]), /PAGE_REORG/);
});

test('verifyDelta: paged and wide evidence agree; independent receipt replay catches middle-page loss', async () => {
  const receipts = [1, 5, 16].map(n => {
    const row = log(n, { address: addresses[n % addresses.length], topics: [] });
    const { blockNumber, blockHash, transactionHash, transactionIndex } = row;
    return { blockNumber, blockHash, transactionHash, transactionIndex, status: '0x1', logs: [row] };
  });
  const at = n => ({ number: toQuantity(n), hash: blockHash(n) });
  const request = { from: at(0), to: at(16), addresses, receipts };
  const pages = [];
  let omit = false;
  async function rpc(method, [arg] = []) {
    if (method === 'eth_blockNumber') return '0x12';
    if (method === 'eth_getBlockByNumber') return { ...at(arg), parentHash: blockHash(Math.max(0, Number(arg) - 1)),
      transactions: receipts.filter(r => r.blockNumber === arg).map(r => r.transactionHash) };
    if (method === 'eth_getTransactionReceipt') return structuredClone(receipts.find(r => r.transactionHash === arg));
    assert.equal(method, 'eth_getLogs');
    assert.deepEqual(arg, { fromBlock: arg.fromBlock, toBlock: arg.toBlock, address: addresses });
    pages.push([arg.fromBlock, arg.toBlock]);
    return receipts.filter(r => Number(r.blockNumber) >= Number(arg.fromBlock) && Number(r.blockNumber) <= Number(arg.toBlock) &&
      !(omit && r.blockNumber === '0x5')).flatMap(r => structuredClone(r.logs));
  }
  const paged = (method, params) => method === 'eth_getLogs' ? readLogPages(rpc, params) : rpc(method, params);
  const wide = await verifyDelta({ ...request, rpc });
  assert.deepEqual(await verifyDelta({ ...request, rpc: paged }), wide);
  assert.deepEqual(pages, [['0x1', '0x10'], ['0x1', '0x4'], ['0x5', '0x8'], ['0x9', '0xc'], ['0xd', '0x10']]);
  omit = true;
  await assert.rejects(verifyDelta({ ...request, rpc: paged }), /DELTA_LOGS/);
});
