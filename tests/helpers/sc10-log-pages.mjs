import { isDeepStrictEqual } from 'node:util';
import { isHexString, toQuantity } from 'ethers';
import { quantity } from '../../scripts/sc10_case_profile.mjs';

// Offline only. The caller owns canonical header/K2 rechecks and supplies the
// independently replayed, filtered receipt sequence. Never sort or deduplicate.
export async function compareLogPages(read, filter, expected) {
  const first = quantity(filter.fromBlock), last = quantity(filter.toBlock);
  if (first > last || 'blockHash' in filter || !Array.isArray(expected)) throw new Error('PAGE_SCOPE');
  let cursor = 0, previous;
  for (let start = first; start <= last; start += 4n) {
    const end = start + 3n < last ? start + 3n : last;
    const rows = await read({ ...filter, fromBlock: toQuantity(start), toBlock: toQuantity(end) });
    if (!Array.isArray(rows)) throw new Error('PAGE_RESPONSE');
    for (const row of rows) {
      const height = quantity(row.blockNumber), index = quantity(row.logIndex), tx = quantity(row.transactionIndex);
      if (height < start || height > end || row.removed !== false || !isHexString(row.blockHash, 32) ||
        !isHexString(row.transactionHash, 32) || !isHexString(row.address, 20) || !isHexString(row.data, true) ||
        !Array.isArray(row.topics) || row.topics.length > 4 || !row.topics.every(t => isHexString(t, 32)))
        throw new Error('PAGE_LOG');
      if (previous && (height < previous.height || (height === previous.height &&
        (index <= previous.index || tx < previous.tx || row.blockHash !== previous.hash)))) throw new Error('PAGE_ORDER');
      if (!isDeepStrictEqual(row, expected[cursor++])) throw new Error('PAGE_DISAGREEMENT');
      previous = { height, index, tx, hash: row.blockHash };
    }
    if (cursor < expected.length && quantity(expected[cursor].blockNumber) <= end) throw new Error('PAGE_OMISSION');
  }
  if (cursor !== expected.length) throw new Error('PAGE_INCOMPLETE');
}
