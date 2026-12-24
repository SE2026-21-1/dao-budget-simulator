import assert from 'node:assert/strict';

export function bindReceiptSequence(transactions, receipts) {
  assert.equal(transactions.length, 17, 'TRANSACTION_COUNT');
  assert.equal(receipts.length, 17, 'RECEIPT_COUNT');
  const hashes = transactions.map(transaction => (transaction.hash ?? transaction.transactionHash).toLowerCase());
  assert.equal(new Set(hashes).size, 17, 'UNIQUE_TRANSACTION_HASHES');
  for (const [index, transaction] of transactions.entries()) {
    const hash = transaction.hash ?? transaction.transactionHash;
    assert.equal(receipts[index].transactionHash.toLowerCase(), hash.toLowerCase(), 'RECEIPT_ORDER_BINDING');
  }
  return receipts;
}
