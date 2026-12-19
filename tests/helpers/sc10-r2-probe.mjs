// Node 24: node tests/helpers/sc10-r2-probe.mjs --publicnode
// Two public observations, not an activation gate. No profile, wallet or RPC URL input.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { getCreateAddress, id, isHexString, toQuantity } from 'ethers';
import { fundingFrame, fundingFrameR2 } from './sc10-impact.mjs';

const endpoint = 'https://ethereum-sepolia-rpc.publicnode.com';
const addresses = Array.from({ length: 14 }, (_, i) => `0x${id(`sc10-r2-synthetic-${i}`).slice(-40)}`);
const profile = {
  manifestTemplate: { accounts: addresses.slice(0, 9) },
  creates: addresses.slice(9).map(address => ({ address })),
  policy: { feeCapWei: '500000000' },
};
const operation = { gasLimit: '25200' };
const block = (tag, full = false) => ['eth_getBlockByNumber', [tag, full]];
const methods = ['eth_getTransactionCount', 'eth_getBalance', 'eth_getCode'];
const state = (address, tag) => methods.map(method => [method, [address, tag]]);
// Simulated initcode returns NUMBER as a word, without relying on a deployed contract.
const number = tag => ['eth_call', [{ data: '0x4360005260206000f3' }, tag]];

async function batch(reads) {
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(reads.map(([method, params = []], id) => ({ jsonrpc: '2.0', method, params, id }))),
  });
  assert.ok(response.ok, `HTTP ${response.status}`);
  const results = new Map();
  for (const row of await response.json()) {
    assert.ok(row.jsonrpc === '2.0' && Number.isInteger(row.id) && reads[row.id] && !results.has(row.id));
    results.set(row.id, row.error ? null : row.result);
  }
  return reads.map((_, i) => results.get(i) ?? null);
}

const validQuantity = x => typeof x === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(x);
const validState = (x, i) => i % 3 === 2 ? isHexString(x, true) : validQuantity(x);

async function observe() {
  const at = new Date().toISOString();
  const [chainId, height, tip, pending] = await batch([['eth_chainId'], ['eth_blockNumber'], block('latest'), block('pending', true)]);
  assert.equal(chainId, '0xaa36a7');
  const H = BigInt(tip.number), parent = toQuantity(H - 1n), tags = [tip.number, 'pending'];
  const child = pending.parentHash === tip.hash && pending.number === toQuantity(H + 1n);
  const txs = pending.transactions;
  const sender = txs[0]?.from;
  const creation = txs.find(tx => tx.to === null && validQuantity(tx.nonce) && isHexString(tx.from, 20));
  const created = creation && getCreateAddress(creation);
  const reads = addresses.flatMap(address => tags.flatMap(tag => state(address, tag)));
  const [historical, ...values] = await batch([block(parent), ...reads,
    ...tags.map(number), ...[...tags, parent].flatMap(tag => state(sender ?? addresses[0], tag)),
    ...tags.map(tag => ['eth_getCode', [created ?? addresses[0], tag]]), block('latest')]);
  const [latestNumber, pendingNumber, nonce, balance, code, nextNonce, nextBalance, nextCode,
    oldNonce, oldBalance, oldCode, before, after, close] = values.slice(reads.length);
  const stable = child && tip.number === height && close?.hash === tip.hash && close.number === height;
  const missing = methods.map(() => 0);
  let nonempty = 0;
  for (let i = 0; i < reads.length; i++) {
    if (!validState(values[i], i)) missing[i % 3]++;
    else if (values[i] !== (i % 3 === 2 ? '0x' : '0x0')) nonempty++;
  }

  // Give both implementations precisely the same captured data. Never fall through
  // to a newer live frame or supply a made-up answer for an uncaptured request.
  const replay = async (method, params = []) => {
    if (method === 'eth_blockNumber') return height;
    if (method === 'eth_getBlockByNumber') {
      if (params[0] === 'latest' && params[1] === false) return tip;
      if (params[0] === 'pending' && params[1] === true) return pending;
    }
    throw new Error(`Uncaptured read: ${method}`);
  };
  async function classify(frame) {
    try {
      const { tip: _, senders: __, ...stats } = await frame(replay, profile, operation);
      return { result: 'PASS', ...stats };
    } catch (error) {
      if (!error.code) throw error;
      return { result: 'HOLD', reason: error.code };
    }
  }
  const old = await classify(fundingFrame), r2 = await classify(fundingFrameR2);
  const protectedAddress = value => addresses.includes(value?.toLowerCase());
  const direct = txs.filter(tx => protectedAddress(tx.from) || protectedAddress(tx.to) ||
    tx.authorizationList?.some(auth => protectedAddress(auth.address))).length;
  const credits = Number(protectedAddress(pending.miner)) +
    (pending.withdrawals?.filter(row => protectedAddress(row.address)).length ?? 0);
  return {
    at, chainId, height, H: Number(H), hash: tip.hash, pendingParent: pending.parentHash, child, stable,
    close: close?.number, miner: pending.miner, withdrawals: pending.withdrawals?.length ?? null,
    transactions: txs.length, full: txs.every(tx => isHexString(tx.hash, 32) && isHexString(tx.from, 20)),
    blobs: txs.filter(tx => tx.type === '0x3').length,
    callsOrBlobsOrCreates: txs.filter(tx => tx.type === '0x3' || tx.to === null || tx.input !== '0x').length,
    directEndpoints: direct, directCredits: credits, authorizations: txs.reduce((n, tx) => n + (tx.authorizationList?.length ?? 0), 0),
    protectedReads: reads.length, missingNonceBalanceCode: missing, nonempty,
    historical: historical?.hash === tip.parentHash && historical.number === parent && [oldNonce, oldBalance, oldCode].every(validState),
    numberWitness: stable && isHexString(latestNumber, 32) && isHexString(pendingNumber, 32) &&
      BigInt(latestNumber) === H && BigInt(pendingNumber) === H + 1n,
    senderNonce: [nonce, nextNonce],
    nonceWitness: stable && !!sender && validQuantity(nonce) && nonce === txs[0].nonce &&
      validQuantity(nextNonce) && BigInt(nextNonce) > BigInt(nonce),
    balanceWitness: stable && !!sender && validQuantity(balance) && validQuantity(nextBalance) && balance !== nextBalance,
    codeWitness: stable && ((!!created && before === '0x' && isHexString(after, true) && after !== '0x') ||
      (!!sender && isHexString(code, true) && isHexString(nextCode, true) && code !== nextCode)),
    old, r2,
  };
}

if (import.meta.main) {
  assert.deepEqual(process.argv.slice(2), ['--publicnode']);
  const first = await observe();
  console.log(JSON.stringify(first));
  await delay(13_000);
  const second = await observe();
  console.log(JSON.stringify(second));
  const advanced = second.H - first.H;
  assert.ok(advanced > 0 && advanced <= 5, 'No bounded extension observed');
  const history = await batch(Array.from({ length: advanced + 1 }, (_, i) => block(toQuantity(first.H + i))));
  assert.equal(history[0].hash, first.hash);
  assert.equal(history.at(-1).hash, second.hash);
  for (const [i, header] of history.entries()) {
    assert.equal(header.number, toQuantity(first.H + i));
    if (i) assert.equal(header.parentHash, history[i - 1].hash);
  }
  console.log(JSON.stringify({ advanced, canonicalExtension: true, transactions: first.transactions + second.transactions }));
}
