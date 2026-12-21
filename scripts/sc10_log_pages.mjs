import { isHexString, toQuantity } from 'ethers';
import { CaseError, quantity } from './sc10_case_profile.mjs';

function alternatives(value, bytes) {
  const list = Array.isArray(value) ? value : [value];
  if (!list.length) throw new CaseError('PAGE_SCOPE');
  const allowed = new Set();
  for (const item of list) {
    if (!isHexString(item, bytes)) throw new CaseError('PAGE_SCOPE');
    allowed.add(item.toLowerCase());
  }
  return allowed;
}

async function anchor(read, number) {
  const header = await read('eth_getBlockByNumber', [number, false]);
  if (header?.number !== number || !isHexString(header.hash, 32)) throw new CaseError('PAGE_ANCHOR');
  return header.hash;
}

// Transport only. Callers must still compare against independent canonical
// receipt replay, including for empty pages, and close their own proof frame.
export async function readLogPages(read, params) {
  if (!Array.isArray(params) || params.length !== 1 || !params[0] || typeof params[0] !== 'object' ||
      Object.keys(params[0]).some(key => !['fromBlock', 'toBlock', 'address', 'topics'].includes(key)))
    throw new CaseError('PAGE_SCOPE');
  const filter = structuredClone(params[0]);
  const { fromBlock, toBlock, topics = [] } = filter;
  const first = quantity(fromBlock), last = quantity(toBlock);
  if (first > last || !Array.isArray(topics) || topics.length > 4) throw new CaseError('PAGE_SCOPE');
  const addresses = alternatives(filter.address, 20);
  const positions = Array.from(topics, topic => topic === null ? null : alternatives(topic, 32));
  const bounds = first === last ? [fromBlock] : [fromBlock, toBlock];
  const hashes = await Promise.all(bounds.map(number => anchor(read, number)));
  const logs = [];
  let previous;
  for (let start = first; start <= last; start += 4n) {
    const end = start + 3n < last ? start + 3n : last;
    const rows = await read('eth_getLogs', [{ ...filter, fromBlock: toQuantity(start), toBlock: toQuantity(end) }]);
    if (!Array.isArray(rows)) throw new CaseError('PAGE_RESPONSE');
    for (const row of rows) {
      const height = quantity(row?.blockNumber), index = quantity(row.logIndex), tx = quantity(row.transactionIndex);
      if (height < start || height > end || row.removed !== false || !isHexString(row.blockHash, 32) ||
          !isHexString(row.transactionHash, 32) || !isHexString(row.data, true) || !isHexString(row.address, 20) ||
          !addresses.has(row.address.toLowerCase()) || !Array.isArray(row.topics) || row.topics.length > 4 ||
          row.topics.length < positions.length || !row.topics.every(topic => isHexString(topic, 32)) ||
          positions.some((allowed, i) => allowed && !allowed.has(row.topics[i].toLowerCase())))
        throw new CaseError('PAGE_LOG');
      if ((height === first && row.blockHash !== hashes[0]) || (height === last && row.blockHash !== hashes.at(-1)))
        throw new CaseError('PAGE_ANCHOR');
      if (previous && (height < previous.height || (height === previous.height &&
          (index <= previous.index || tx < previous.tx || row.blockHash !== previous.hash ||
           (tx === previous.tx) !== (row.transactionHash === previous.transactionHash)))))
        throw new CaseError('PAGE_ORDER');
      previous = { height, index, tx, hash: row.blockHash, transactionHash: row.transactionHash };
      logs.push(row);
    }
  }
  const closing = await Promise.all(bounds.map(number => anchor(read, number)));
  if (closing.some((hash, i) => hash !== hashes[i])) throw new CaseError('PAGE_REORG');
  return logs;
}
