import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalAuditLogs } from '../scripts/governance_local.mjs';

const hash = byte => `0x${byte.repeat(32)}`;
const address = `0x${'ab'.repeat(20)}`;
const block = {
  hash: hash('11'), parentHash: hash('00'), number: '0x1', transactions: [hash('aa'), hash('bb')],
};
const manifest = { scanFromBlock: '1', localChain: { genesisHash: block.parentHash }, contracts: { GOV: { address } } };
const receipts = block.transactions.map((transactionHash, index) => {
  const identity = { transactionHash, transactionIndex: `0x${index}`, blockHash: block.hash, blockNumber: block.number };
  return { ...identity, status: '0x1', logs: [{ ...identity, address, removed: false, logIndex: `0x${index}` }] };
});

function audit(batch, fallback, unavailable = new Error('Method not found')) {
  return canonicalAuditLogs(async (method, params) => {
    if (method === 'eth_getBlockByNumber') return block;
    if (method === 'eth_getBlockReceipts') {
      assert.deepEqual(params, [block.hash]);
      if (fallback) throw unavailable;
      return batch;
    }
    if (method === 'eth_getTransactionReceipt' && fallback) return fallback(params[0]);
    assert.fail(`Unexpected RPC method: ${method}`);
  }, manifest, block.number);
}

test('block receipts replay in canonical order even when the response array is shuffled', async () => {
  const result = await audit([receipts[1], receipts[0]]);
  assert.deepEqual(result.logs, receipts.flatMap(receipt => receipt.logs));
});

for (const [label, batch, error] of [
  ['truncated batch', [receipts[0]], /Incomplete block receipt response/],
  ['null receipt', [receipts[0], null], /Malformed block receipt/],
  ['duplicate receipt', [receipts[0], receipts[0]], /Duplicate block receipt/],
  ['unrelated transaction', [receipts[0], { ...receipts[1], transactionHash: hash('cc') }], /Missing block receipt/],
  ['wrong block hash', [receipts[0], { ...receipts[1], blockHash: hash('22') }], /Noncanonical audit receipt/],
  ['wrong block number', [receipts[0], { ...receipts[1], blockNumber: '0x2' }], /Wrong audit receipt block/],
  ['wrong transaction index', [receipts[0], { ...receipts[1], transactionIndex: '0x0' }], /Wrong audit receipt transaction index/],
]) {
  test(`block receipts reject ${label}`, async () => assert.rejects(audit(batch), error));
}

test('fallback requires each receipt to match the transaction requested', async () => {
  const lookup = tx => block.transactions.indexOf(tx);
  const result = await audit(null, tx => receipts[lookup(tx)]);
  assert.deepEqual(result.logs, receipts.flatMap(receipt => receipt.logs));
  await assert.rejects(audit(null, tx => receipts[1 - lookup(tx)]), /Wrong audit receipt transaction/);
});

test('unsupported block receipts fall back, but a transient RPC failure does not', async () => {
  const lookup = tx => receipts[block.transactions.indexOf(tx)];
  for (const error of [new Error('Method not supported'), Object.assign(new Error('Unavailable'), { code: -32004 })]) {
    const result = await audit(null, lookup, error);
    assert.deepEqual(result.logs, receipts.flatMap(receipt => receipt.logs));
  }
  await assert.rejects(audit(null, lookup, new Error('RPC timed out')), /RPC timed out/);
});
