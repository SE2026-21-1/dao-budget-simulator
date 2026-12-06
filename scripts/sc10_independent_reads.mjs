const METHODS = new Set(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value); Object.values(value).forEach(freeze);
  }
  return value;
}

/** Parallelize disjoint addresses only; retain each address's observation order. */
export async function readIndependent(rpc, requests) {
  if (typeof rpc !== 'function' || !Array.isArray(requests)) throw new TypeError('INVALID_INDEPENDENT_READ_REQUEST');
  const owned = structuredClone(requests), groups = new Map();
  for (let index = 0; index < owned.length; index++) {
    const request = owned[index];
    if (!Array.isArray(request) || request.length !== 2 || !METHODS.has(request[0])
      || !Array.isArray(request[1]) || request[1].length !== 2
      || typeof request[1][0] !== 'string' || request[1][0].length === 0
      || !['latest', 'pending'].includes(request[1][1])) {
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
