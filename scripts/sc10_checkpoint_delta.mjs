import assert from 'node:assert/strict';
import { isHexString, toQuantity } from 'ethers';
import { quantity } from './sc10_case_profile.mjs';
import { mapProofReads } from './sc10_independent_reads.mjs';

// RPC consistency proof, not a trustless header or receipt-trie proof. No retries.
export async function verifyDelta({ rpc, from, to, addresses, receipts }) {
  const first = quantity(from.number), last = quantity(to.number);
  assert.ok(last > first && isHexString(from.hash, 32) && isHexString(to.hash, 32), 'DELTA_RANGE');
  const targets = new Set(addresses.map(address => address.toLowerCase()));
  assert.ok(targets.size === 5 && [...targets].every(a => isHexString(a, 20)), 'DELTA_SCOPE');
  const header = number => rpc('eth_getBlockByNumber', [number, false]);
  const check = (block, expected) => assert.ok(block?.number === expected.number && block.hash === expected.hash, 'DELTA_REORG');
  const seen = new Set();
  let parent = from.hash, matched = 0, logs = 0;
  const wanted = new Set(receipts.map(r => r.transactionHash));
  assert.equal(wanted.size, receipts.length, 'DUPLICATE_TRANSACTION');
  for (let start = first + 1n; start <= last; start += 16n) {
    const numbers = Array.from({ length: Number(last - start < 16n ? last - start + 1n : 16n) }, (_, i) => toQuantity(start + BigInt(i)));
    const [blocks, reported] = await Promise.all([
      mapProofReads(numbers, header, 8),
      rpc('eth_getLogs', [{ fromBlock: numbers[0], toBlock: numbers.at(-1), address: addresses }]),
    ]);
    const slots = [];
    for (const [i, block] of blocks.entries()) {
      assert.ok(block?.number === numbers[i] && isHexString(block.hash, 32) && block.parentHash === parent && Array.isArray(block.transactions), 'DELTA_ANCESTRY');
      parent = block.hash;
      for (const [index, hash] of block.transactions.entries()) {
        assert.ok(isHexString(hash, 32) && !seen.has(hash), 'DUPLICATE_TRANSACTION');
        seen.add(hash);
        slots.push({ hash, index, block });
      }
    }
    const rows = await mapProofReads(slots, ({ hash }) => rpc('eth_getTransactionReceipt', [hash]), 8);
    const actual = [];
    for (const [i, r] of rows.entries()) {
      const { hash, block, index } = slots[i];
      assert.ok(r?.transactionHash === hash && r.blockHash === block.hash && r.blockNumber === block.number &&
        quantity(r.transactionIndex) === BigInt(index) && Array.isArray(r.logs), 'DELTA_RECEIPT');
      const expected = wanted.has(hash);
      if (expected) {
        assert.equal(r.status, '0x1', 'DELTA_REVERT');
        assert.deepEqual(r, receipts[matched++], 'DELTA_IDENTITY');
      }
      for (const log of r.logs) {
        assert.ok(isHexString(log.address, 20) && log.transactionHash === hash && log.blockNumber === block.number &&
          log.blockHash === block.hash && log.transactionIndex === r.transactionIndex && log.removed === false, 'DELTA_LOG_IDENTITY');
        if (!targets.has(log.address.toLowerCase())) continue;
        assert.ok(expected, 'UNEXPECTED_DELTA');
        actual.push(log);
      }
    }
    assert.deepEqual(reported, actual, 'DELTA_LOGS');
    logs += actual.length;
  }
  assert.equal(matched, receipts.length, 'MISSING_TRANSACTION');
  assert.equal(parent, to.hash, 'DELTA_REORG');
  const [a, b, tip] = await Promise.all([header(from.number), header(to.number), rpc('eth_blockNumber')]);
  check(a, from); check(b, to);
  assert.ok(quantity(tip) >= last + 2n, 'DELTA_K2');
  return { blocks: String(last - first), transactions: seen.size, logs };
}
