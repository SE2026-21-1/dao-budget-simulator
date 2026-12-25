import assert from 'node:assert/strict';
import { toQuantity } from 'ethers';

const TRANSIENT = /HTTP (429|5\d\d)|timeout|aborted|fetch failed|terminated|ECONN/i;

/** Read-only transport for long canonical scans: bounded retries, plus read-ahead once blocks are read in
 * sequence. Each response reaches the caller unmodified and at most once, so the audit's own integrity
 * and omission checks still decide. */
export function readAhead(rpc, { width = 8, retryMs = 500 } = {}) {
  const read = async (method, params) => {
    assert.match(method, /^eth_(get\w+|call|chainId|blockNumber)$/, 'Read-only transport');
    for (let attempt = 0; ; attempt++) {
      try { return await rpc(method, params); }
      catch (error) {
        if (attempt >= 4 || !TRANSIENT.test(`${error.message} ${error.cause?.code ?? ''}`)) throw error;
        await new Promise(resolve => setTimeout(resolve, retryMs * 2 ** attempt));
      }
    }
  };
  const blocks = new Map(), receipts = new Map();
  const take = (map, key) => { const value = map.get(key); map.delete(key); return value; };
  const prefetch = number => {
    const block = read('eth_getBlockByNumber', [toQuantity(number), false]);
    // A failed prefetch surfaces when the caller consumes it, not as an unhandled rejection.
    block.then(value => {
      if (!value?.hash) return;
      const batch = read('eth_getBlockReceipts', [value.hash]);
      batch.catch(() => {});
      receipts.set(value.hash, batch);
    }, () => {});
    return block;
  };
  let head = 0n, last = -2n, run = 0;
  return async (method, params = []) => {
    if (method === 'eth_getBlockReceipts') return take(receipts, params[0]) ?? read(method, params);
    if (method === 'eth_getBlockByNumber' && params[1] === false && /^0x[0-9a-f]+$/i.test(params[0])) {
      const number = BigInt(params[0]);
      run = number === last + 1n ? run + 1 : 0;
      last = number;
      if (run < 2) {
        blocks.clear();
        receipts.clear();
        return read(method, params);
      }
      const block = take(blocks, number);
      for (let next = number + 1n; next <= number + BigInt(width) && next <= head; next++)
        if (!blocks.has(next)) blocks.set(next, prefetch(next));
      return block ?? read(method, params);
    }
    const result = await read(method, params);
    if (method === 'eth_blockNumber') head = BigInt(result);
    return result;
  };
}
