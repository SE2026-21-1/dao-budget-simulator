import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { toBeHex, toQuantity } from 'ethers';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { beaconRoots } from '../scripts/sc10_code_frame.mjs';
import { inspectRoute } from './helpers/sc10-checkpoint-rpc.mjs';

const url = 'https://example.invalid/private-token';
const height = 12375000, hash = n => toBeHex(n, 32), tx = hash(42);
function header(n) {
  return { number: toQuantity(n), hash: n === 0 ? SEPOLIA.genesisHash : n === 12374960
    ? '0xb063369363a8d7fd7f6573ef0cce570b725febc3db8e698084542953860a826d' : hash(n),
    parentHash: hash(Math.max(0, n - 1)), transactions: [tx], gasLimit: '0xbebc200', baseFeePerGas: '0x1' };
}
function sample({ method, params: [first, tag] }) {
  const receipt = { transactionHash: tx, blockHash: hash(height - 2), blockNumber: toQuantity(height - 2),
    transactionIndex: '0x0', status: '0x1', logs: [] };
  switch (method) {
    case 'eth_chainId': return '0xaa36a7';
    case 'eth_getBlockByNumber':
      if (first === 'pending') return { ...header(height + 1), transactions: [{ hash: tx }], withdrawals: [] };
      return header(first === 'latest' ? height : first === 'finalized' ? height - 20 : Number(first));
    case 'eth_getBlockByHash': return header(first === SEPOLIA.genesisHash ? 0 : Number(first));
    case 'eth_blockNumber': return toQuantity(height);
    case 'eth_call':
      if (typeof tag === 'object') {
        assert.deepEqual(tag, { blockHash: header(12374960).hash, requireCanonical: true });
        return hash(12374960);
      }
      return hash(tag === 'pending' ? height + 1 : Number(tag));
    case 'eth_getCode': return '0x6000';
    case 'eth_getStorageAt': return hash(0);
    case 'eth_getBalance': case 'eth_getTransactionCount': case 'eth_gasPrice': return '0x1';
    case 'eth_estimateGas': return '0xcf08';
    case 'eth_getTransactionReceipt': return receipt;
    case 'eth_getTransactionByHash': return { ...receipt, hash: tx };
    case 'eth_getBlockReceipts': return [receipt];
    case 'eth_getLogs': return [];
    default: throw new Error('Unexpected method');
  }
}
function run(mutate = (_, response) => response) {
  return inspectRoute(url, { pause: async () => {}, async post(_, { body, redirect }) {
    assert.equal(redirect, 'error');
    const request = JSON.parse(body);
    const reply = q => ({ id: q.id, result: sample(q), jsonrpc: '2.0' });
    const result = mutate(request, Array.isArray(request) ? request.map(reply).reverse() : reply(request));
    return result instanceof Response ? result : Response.json(result);
  } });
}

test('bounded reads with out-of-order IDs, public control only, no authority even on complete evidence', async () => {
  const pages = [], reads = [];
  const report = await run((q, r) => {
    reads.push(...[].concat(q));
    if (q.method === 'eth_getLogs') pages.push([Number(q.params[0].fromBlock), Number(q.params[0].toBlock)]);
    return r;
  });
  assert.equal(report.status, 'SAMPLE_ONLY_NOT_AUTHORIZED');
  assert.equal(report.metrics.sampleTransactions, 1);
  assert.ok(reads.length <= 50);
  assert.doesNotMatch(JSON.stringify(reads), /eth_send|sign|private-token/);
  assert.deepEqual([...new Set(JSON.stringify(reads).match(/"0x[a-f0-9]{40}"/g))], [JSON.stringify(beaconRoots)]);
  assert.deepEqual(pages, [[height - 17, height - 2], ...[0, 4, 8, 12].map(i => [height - 17 + i, height - 14 + i])]);
});

test('stop before workload on identity mismatch, throttling or timeout; never print upstream errors', async () => {
  for (const [reason, response] of [
    ['IDENTITY_OR_ANCHOR', () => ({ jsonrpc: '2.0', id: 1, result: '0x1' })],
    ['RATE_LIMIT', () => new Response(url, { status: 429 })],
    ['RATE_LIMIT', () => ({ error: { code: -32005, message: url } })],
    ['HTTP_FAILURE', () => new Response(url, { status: 403 })],
    ['TIMEOUT', () => { throw new DOMException(url, 'TimeoutError'); }],
    ['TRANSPORT_OR_JSON', () => { throw new Error(url); }],
  ]) {
    const report = await run(response);
    assert.equal(report.stop.reason, reason);
    assert.equal(report.metrics.posts, 1);
    assert.ok(!JSON.stringify(report).includes('private-token'));
  }
  const wrong = await run((q, r) => q.params[0] === '0x0' ? { ...r, result: header(10) } : r);
  assert.equal(wrong.stop.reason, 'WRONG_GENESIS');
  const fork = await run((q, r) => q.params[0] === '0xbcd3b0' ? { ...r, result: header(10) } : r);
  assert.equal(fork.stop.stage, 'checkpoint');
});

test('HTTP 200 cannot hide wrong tags, partial batches, receipts, unavailable state, range limits or reorg', async () => {
  for (const [stage, breakRead] of [
    ['pendingChild', (q, r) => q.params?.[0] === 'pending' ? { ...r, result: header(height) } : r],
    ['finalized', (q, r) => q.params?.[0] === 'finalized' ? { ...r, result: header(height) } : r],
    ['batch', (_, r) => Array.isArray(r) ? r.slice(1) : r],
    ['batch', (_, r) => Array.isArray(r) ? [r[0], r[0], r[2]] : r],
    ['receipt', (q, r) => q.method === 'eth_getTransactionReceipt' ? { ...r, result: null } : r],
    ['blockReceipts', (q, r) => q.method === 'eth_getBlockReceipts' ? { ...r, result: [] } : r],
    ['historical', (q, r) => q.method === 'eth_call' && q.params[1] === '0xbcd3b0' ? { ...r, result: hash(height) } : r],
    ['canonicalState', (q, r) => q.method === 'eth_getCode' && q.params[1]?.requireCanonical ? { ...r, result: '0x6001' } : r],
    ['canonicalState', (q, r) => q.method === 'eth_call' && q.params[1]?.requireCanonical ? { ...r, result: hash(height) } : r],
    ['canonicalState', (q, r) => q.params?.[1]?.requireCanonical
      ? { id: q.id, jsonrpc: '2.0', error: { code: -32000, message: url } } : r],
    ['logs16', (q, r) => q.method === 'eth_getLogs' && Number(q.params[0].toBlock) - Number(q.params[0].fromBlock) > 4
      ? { id: q.id, jsonrpc: '2.0', error: { code: -32602, message: url } } : r],
    ['canonicalClose', (q, r) => q.params?.[0] === toQuantity(height) ? { ...r, result: header(height + 1) } : r],
  ]) {
    const report = await run(breakRead);
    assert.equal(report.status, 'INCOMPLETE');
    assert.equal(report.checks[stage], 'UNPROVEN', stage);
    if (stage === 'logs16') assert.equal(report.checks.logsPaged, 'OBSERVED');
    assert.ok(!JSON.stringify(report).includes('private-token'));
  }
});

test('matching receipt copies cannot authenticate contradictory logs, including later block slots', async () => {
  function withLogs(position, change) {
    return run((q, response) => {
      const row = response.result;
      if (q.method === 'eth_getBlockByNumber' && q.params[0] === toQuantity(height - 2))
        row.transactions.push(hash(43));
      if (!['eth_getTransactionReceipt', 'eth_getBlockReceipts'].includes(q.method)) return response;
      if (Array.isArray(row)) row.push({ ...row[0], transactionHash: hash(43), transactionIndex: '0x1' });
      for (const [i, receipt] of [].concat(row).entries()) {
        const { blockHash, blockNumber, transactionHash, transactionIndex } = receipt;
        receipt.logs = [{ blockHash, blockNumber, transactionHash, transactionIndex, logIndex: toQuantity(i),
          address: '0x' + '11'.repeat(20), topics: [], data: '0x', removed: false, ...(i === position && change) }];
      }
      return response;
    });
  }
  assert.equal((await withLogs(0, {})).status, 'SAMPLE_ONLY_NOT_AUTHORIZED');
  for (const position of [0, 1]) for (const change of [
    { removed: true, blockHash: hash(1), transactionHash: hash(2) }, { removed: true }, { removed: undefined },
    { blockHash: hash(1) }, { blockNumber: '0x7' }, { transactionIndex: '0x2' }, { transactionHash: hash(2) },
    { logIndex: '0x3' }, { data: '0x1' }, { topics: ['0x'] },
  ]) {
    const report = await withLogs(position, change);
    assert.equal(report.status, 'INCOMPLETE');
    assert.equal(report.checks.receipt, position ? 'OBSERVED' : 'UNPROVEN');
    assert.equal(report.checks.blockReceipts, 'UNPROVEN');
  }
});

test('CLI rejects endpoint arguments, insecure schemes, userinfo and multiline configuration without echo', () => {
  const path = fileURLToPath(new URL('./helpers/sc10-checkpoint-rpc.mjs', import.meta.url));
  for (const [flag, input] of [[url, ''], ['--stdin', 'http://example.invalid/private-token'],
    ['--stdin', 'https://private-token@example.invalid'], ['--stdin', url + '\n' + url]]) {
    const result = spawnSync(process.execPath, [path, flag], { input, encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trim(), 'RPC_PROBE_REFUSED');
  }
});
