import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { isHexString, toQuantity } from 'ethers';
import { quantity } from './sc10_case_profile.mjs';
import { mapProofReads, readOfflineBlockReceipts } from './sc10_independent_reads.mjs';

// RPC consistency proof, not a trustless header or receipt-trie proof. No retries.
export async function verifyDelta(request) {
  return scan(request, new Set());
}

async function canonical(rpc, from, to, confirm = true) {
  const header = block => rpc('eth_getBlockByNumber', [block.number, false]);
  const [a, b, tip] = await Promise.all([header(from), header(to), confirm && rpc('eth_blockNumber')]);
  assert.ok(a?.number === from.number && a.hash === from.hash &&
    b?.number === to.number && b.hash === to.hash, 'DELTA_REORG');
  if (confirm) assert.ok(quantity(tip) >= quantity(to.number) + 2n, 'DELTA_K2');
}

// One in-memory cursor per synthetic grant. Only a completed scan can seed it.
// A changed proof scope or cold restart forces full replay. No pending/state reads
// belong here; the independent bootstrap audit never consumes this cursor.
export function createIncrementalDelta() {
  return cursorFor(true);
}

// The tip itself isn't K2. Require every planned row to be K2, and scan
// both unconfirmed blocks for *any* additional protected effect.
export function createTipDelta({ offlineBlockRpc } = {}) {
  return cursorFor(false, offlineBlockRpc);
}

function cursorFor(confirmed, offlineBlockRpc) {
  let cursor, busy = false;
  return async ({ rpc, from, to, addresses, receipts, binding, collect }) => {
    if (!confirmed) for (const receipt of receipts)
      assert.ok(quantity(receipt.blockNumber) + 2n <= quantity(to.number), 'DELTA_K2');
    assert.ok(!busy, 'DELTA_BUSY');
    busy = true;
    const prior = cursor;
    cursor = undefined; // A failed extension poisons even the retained transaction set.
    try {
      for (const key of ['caseId', 'chainId', 'source', 'policy', 'prefix', 'ledger']) {
        const value = binding?.[key];
        assert.ok((typeof value === 'string' && value.length > 0) ||
          (['chainId', 'prefix'].includes(key) && Number.isSafeInteger(value) && value >= 0), 'DELTA_BINDING');
      }
      const start = { number: from.number, hash: from.hash };
      const end = { number: to.number, hash: to.hash };
      const same = prior && isDeepStrictEqual(prior.scope, { binding, addresses, receipts });
      const scope = same ? prior.scope : structuredClone({ binding, addresses, receipts });
      const seen = same ? prior.seen : new Set();
      let logs = 0;
      if (same) {
        assert.deepEqual(start, prior.start, 'DELTA_REORG');
        const advance = quantity(end.number) - quantity(prior.end.number);
        assert.ok(advance >= 0n && (advance || end.hash === prior.end.hash), 'DELTA_REORG');
        await canonical(rpc, start, prior.end, confirmed && advance === 0n);
        logs = prior.logs;
        if (advance) {
          // Every planned receipt already matched. No protected event is
          // permitted in an extension at this identical ledger/prefix.
          const suffix = await scan({ rpc, from: prior.end, to: end, addresses: scope.addresses, receipts: [] },
            seen, confirmed, undefined, offlineBlockRpc);
          logs += suffix.logs;
        }
      } else {
        ({ logs } = await scan({ rpc, from: start, to: end, addresses: scope.addresses, receipts: scope.receipts },
          seen, confirmed, collect, offlineBlockRpc));
      }
      cursor = { scope, start, end, seen, logs };
      return { blocks: String(quantity(end.number) - quantity(start.number)), transactions: seen.size, logs };
    } finally {
      busy = false;
    }
  };
}

async function scan({ rpc, from, to, addresses, receipts }, seen, confirmed = true, collect, offlineBlockRpc) {
  const first = quantity(from.number), last = quantity(to.number);
  assert.ok(last > first && isHexString(from.hash, 32) && isHexString(to.hash, 32), 'DELTA_RANGE');
  const targets = new Set(addresses.map(address => address.toLowerCase()));
  assert.ok(targets.size === 5 && [...targets].every(a => isHexString(a, 20)), 'DELTA_SCOPE');
  const header = number => rpc('eth_getBlockByNumber', [number, false]);
  let parent = from.hash, matched = 0, logs = 0;
  const wanted = new Set(receipts.map(r => r.transactionHash.toLowerCase()));
  assert.equal(wanted.size, receipts.length, 'DUPLICATE_TRANSACTION');
  for (let start = first + 1n; start <= last; start += 16n) {
    const numbers = Array.from({ length: Number(last - start < 16n ? last - start + 1n : 16n) }, (_, i) => toQuantity(start + BigInt(i)));
    const [blocks, reported] = await Promise.all([
      mapProofReads(numbers, header, 8),
      rpc('eth_getLogs', [{ fromBlock: numbers[0], toBlock: numbers.at(-1), address: addresses }]),
    ]);
    const slots = offlineBlockRpc === undefined ? [] : undefined;
    for (const [i, block] of blocks.entries()) {
      assert.ok(block?.number === numbers[i] && isHexString(block.hash, 32) && block.parentHash === parent && Array.isArray(block.transactions), 'DELTA_ANCESTRY');
      parent = block.hash;
      for (const [index, hash] of block.transactions.entries()) {
        assert.ok(isHexString(hash, 32) && !seen.has(hash.toLowerCase()), 'DUPLICATE_TRANSACTION');
        seen.add(hash.toLowerCase());
        slots?.push({ hash, index, block });
      }
    }
    const actual = [];
    let nextLog;
    if (slots) {
      const rows = await mapProofReads(slots, ({ hash }) => rpc('eth_getTransactionReceipt', [hash]), 8);
      for (const [i, r] of rows.entries()) {
        const { block, index, hash } = slots[i];
        inspect(r, block, index, hash);
      }
    } else {
      const batches = await mapProofReads(blocks, block => readOfflineBlockReceipts(offlineBlockRpc, block), 8);
      for (const [i, rows] of batches.entries())
        for (const [index, r] of rows.entries()) inspect(r, blocks[i], index, blocks[i].transactions[index]);
    }
    function inspect(r, block, index, hash) {
      assert.ok(r?.transactionHash === hash && r.blockHash === block.hash && r.blockNumber === block.number &&
        quantity(r.transactionIndex) === BigInt(index) && Array.isArray(r.logs), 'DELTA_RECEIPT');
      if (index === 0) nextLog = 0n;
      if (!confirmed) assert.ok(r.status === '0x1' || (r.status === '0x0' && r.logs.length === 0), 'DELTA_STATUS');
      const expected = wanted.has(hash.toLowerCase());
      if (expected) {
        assert.equal(r.status, '0x1', 'DELTA_REVERT');
        assert.deepEqual(r, receipts[matched++], 'DELTA_IDENTITY');
      }
      for (const log of r.logs) {
        assert.ok(isHexString(log.address, 20) && log.transactionHash === hash && log.blockNumber === block.number &&
          log.blockHash === block.hash && log.transactionIndex === r.transactionIndex && log.removed === false, 'DELTA_LOG_IDENTITY');
        assert.equal(quantity(log.logIndex), nextLog++, 'DELTA_LOG_INDEX');
        assert.ok(Array.isArray(log.topics) && log.topics.length <= 4 && log.topics.every(t => isHexString(t, 32)) &&
          isHexString(log.data, true), 'DELTA_LOG_ENCODING');
        if (!targets.has(log.address.toLowerCase())) continue;
        assert.ok(expected, 'UNEXPECTED_DELTA');
        actual.push(log);
      }
      if (!confirmed) collect?.(block, r);
    }
    assert.deepEqual(reported, actual, 'DELTA_LOGS');
    logs += actual.length;
  }
  assert.equal(matched, receipts.length, 'MISSING_TRANSACTION');
  assert.equal(parent, to.hash, 'DELTA_REORG');
  await canonical(rpc, from, to, confirmed);
  return { blocks: String(last - first), transactions: seen.size, logs };
}
