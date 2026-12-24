import assert from 'node:assert/strict';
import test from 'node:test';
import { bindReceiptSequence } from '../scripts/foundry_manifest_receipts.mjs';

const hash = index => `0x${String(index).padStart(64, '0')}`;
const transactions = Array.from({ length: 17 }, (_, index) => ({ hash: hash(index) }));
const receipts = transactions.map(transaction => ({ transactionHash: transaction.hash, status: '0x1' }));

test('binds all 17 core and follow-up transactions to receipts in order', () => {
  assert.equal(bindReceiptSequence(transactions, receipts).length, 17);
});

test('rejects a missing receipt or mismatched receipt hash', () => {
  assert.throws(() => bindReceiptSequence(transactions, receipts.slice(0, 16)), /RECEIPT_COUNT/);
  const mismatched = receipts.map(receipt => ({ ...receipt }));
  mismatched[7].transactionHash = hash(99);
  assert.throws(() => bindReceiptSequence(transactions, mismatched), /RECEIPT_ORDER_BINDING/);
});
