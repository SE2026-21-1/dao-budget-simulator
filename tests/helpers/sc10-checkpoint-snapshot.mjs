// Offline replay only. Expected digests come from the driver, never from disk.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkCheckpoint, digest, recover } from './sc10-checkpoint.mjs';

export async function readBoundary(directory, writeIndex, expected, canonical) {
  const read = async name => JSON.parse(await readFile(join(directory, name), 'utf8'));
  const { cp, seal } = await read(`seal-${expected.prefix}.json`);
  assert.equal(seal, expected.seal, 'STALE_SEAL');
  assert.ok(cp && digest(cp) === expected.checkpoint, 'CHECKPOINT_BINDING');
  const journal = await read(`checkpoint-${writeIndex}.json`);
  recover(journal, expected.seal, expected.prefix);
  assert.equal(cp.binding, journal.binding, 'CASE_BINDING');
  assert.equal(cp.prefix, journal.records.length, 'PREFIX');
  const tail = journal.records.at(-1).receipt;
  assert.ok(tail.blockNumber === cp.number && tail.blockHash === cp.hash, 'CHECKPOINT_TAIL');
  checkCheckpoint(cp, canonical);
  return journal.records;
}

// Same bootstrap rows in the exporter fixture and replay, NOT the same authority or mode.
export function checkBootstrapRows(manifest, bootstrap, records) {
  assert.equal(records.length, bootstrap.length);
  assert.equal(manifest.transactions.length, records.length);
  assert.equal(manifest.receipts.length, records.length);
  for (const [i, { id, label }] of bootstrap.entries()) {
    const { operationId, transactionHash, receipt, unsigned, status } = records[i];
    assert.equal(operationId, id, 'OPERATION_ORDER');
    assert.equal(status, 'CONFIRMED_K2');
    assert.equal(receipt.transactionHash, transactionHash, 'RECEIPT_IDENTITY');
    assert.deepEqual(manifest.transactions[i], { label, transactionHash, status, transaction: unsigned }, 'EXPORT_TRANSACTION');
    assert.deepEqual(manifest.receipts[i], { ...receipt, label }, 'EXPORT_RECEIPT');
  }
}
