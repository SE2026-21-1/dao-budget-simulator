const METHODS = new Set(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value); Object.values(value).forEach(freeze);
  }
  return value;
}

// Only for independent reads. Drain started work before propagating the first failure.
export async function mapProofReads(items, read, limit = 4) {
  const results = new Array(items.length);
  let next = 0, failed = false, failure;
  async function worker() {
    while (!failed && next < items.length) {
      const index = next++;
      try { results[index] = await read(items[index], index); }
      catch (error) { if (!failed) { failed = true; failure = error; } }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failed) throw failure;
  return results;
}

// Offline experiment only. This checks the envelope, not the evidence:
// both scanners must still replay every slot against the pinned header.
export async function readOfflineBlockReceipts(offlineBlockRpc, block) {
  const rows = await offlineBlockRpc('eth_getBlockReceipts', [block.number]);
  if (!Array.isArray(rows) || rows.length !== block.transactions.length)
    throw new Error('BLOCK_RECEIPT_COUNT');
  return rows;
}

/** Parallelize disjoint addresses only; retain each address's observation order. */
export async function readIndependent(rpc, requests) {
  return readGroups(rpc, requests);
}

export async function readBootstrapActors(rpc, addresses, confirmedBlock) {
  if (typeof confirmedBlock !== 'string' || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(confirmedBlock))
    throw new TypeError('INVALID_CONFIRMED_BLOCK');
  const tags = [confirmedBlock, 'latest', 'pending'];
  return readGroups(rpc, addresses.flatMap(address =>
    ['eth_getTransactionCount', 'eth_getCode'].flatMap(method =>
      tags.map(tag => [method, [address, tag]]))), confirmedBlock);
}

async function readGroups(rpc, requests, confirmedBlock) {
  if (typeof rpc !== 'function' || !Array.isArray(requests)) throw new TypeError('INVALID_INDEPENDENT_READ_REQUEST');
  const owned = structuredClone(requests), groups = new Map();
  for (let index = 0; index < owned.length; index++) {
    const request = owned[index];
    if (!Array.isArray(request) || request.length !== 2 || !METHODS.has(request[0])
      || !Array.isArray(request[1]) || request[1].length !== 2
      || typeof request[1][0] !== 'string' || request[1][0].length === 0
      || (!['latest', 'pending'].includes(request[1][1]) && !(confirmedBlock && request[1][1] === confirmedBlock))) {
      throw new TypeError('INVALID_INDEPENDENT_READ_REQUEST');
    }
    const address = request[1][0].toLowerCase();
    if (!groups.has(address)) groups.set(address, []);
    groups.get(address).push(index);
  }
  freeze(owned);
  const orderedGroups = [...groups.values()], results = new Array(owned.length);
  let next = 0, failed = false, failure;
  async function worker() {
    while (!failed && next < orderedGroups.length) {
      const indexes = orderedGroups[next++];
      for (const index of indexes) {
        if (failed) return;
        try {
          results[index] = await rpc(...owned[index]);
        } catch (error) {
          if (!failed) { failed = true; failure = error; }
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, orderedGroups.length) }, () => worker()));
  if (failed) throw failure;
  return results;
}
