// SC10 M1 only. No provider SDK, wallet, activation or transaction transport.
import { isDeepStrictEqual } from 'node:util';
import { parsePublicJson } from './sepolia_public_json.mjs';

const genesis = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const simulation = '0x000000000000000000000000000000000000dead';
const transfer = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
// NUMBER; PUSH1 0; MSTORE; PUSH1 32; PUSH1 0; RETURN (creation eth_call only).
const numberCode = '0x4360005260206000f3';
const zero = '0x' + '0'.repeat(64);
const hash = value => typeof value === 'string' && /^0x[\da-fA-F]{64}$/.test(value);
const address = value => typeof value === 'string' && /^0x[\da-fA-F]{40}$/.test(value);
const tag = n => '0x' + n.toString(16);
const block = 'eth_getBlockByNumber';
// https://www.alchemy.com/docs/reference/compute-unit-costs (EVM standard).
const prices = new Map([['eth_chainId', 5], [block, 20], ['eth_getBlockByHash', 20],
  ['eth_getTransactionCount', 20], ['eth_getCode', 20], ['eth_getBalance', 20], ['eth_gasPrice', 20],
  ['eth_estimateGas', 20], ['eth_call', 26], ['eth_getLogs', 60]]);

// Consensus genesis, not the execution genesis timestamp. Schedule once before
// the first POST, never poll. Alignment cannot guarantee stable publication.
export function waitForSlot(wallMs) {
  const phase = (wallMs - 1655733600000) % 12000;
  return (2500 - phase + 12000) % 12000;
}

class Stop extends Error {
  constructor(status, observed, domain) { super(status); Object.assign(this, { status, observed, domain }); }
}
function requireResult(ok, reason) {
  if (!ok) throw new Stop('INVALID_RESPONSE', reason);
}
function quantity(value, reason) {
  requireResult(typeof value === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(value), reason);
  return BigInt(value);
}
function canonical(ok, reason) {
  if (!ok) throw new Stop('CANONICAL_MISMATCH', reason, 'canonical');
}
function header(row) {
  const height = quantity(row?.number, 'HEADER_NUMBER');
  requireResult(hash(row.hash) && row.hash !== zero, 'HEADER_HASH');
  requireResult(hash(row.parentHash), 'HEADER_PARENT');
  requireResult(hash(row.stateRoot) && row.stateRoot !== zero, 'HEADER_ROOT');
  quantity(row.timestamp, 'HEADER_TIMESTAMP');
  requireResult(Array.isArray(row.transactions) && row.transactions.every(hash), 'HEADER_TRANSACTIONS');
  return height;
}
function pending(row, tip, limitations, prior) {
  const n = quantity(row?.number, 'PENDING_NUMBER');
  const child = BigInt(tip.number) + 1n;
  if (n > child) throw new Stop('HEAD_DRIFT', 'CHILD_AHEAD', 'timing');
  const conflict = reason => { throw new Stop('PENDING_INCONSISTENCY', reason, 'pending'); };
  if (n < child) conflict('CHILD_BEHIND');
  requireResult(hash(row.parentHash), 'PARENT_FORMAT');
  if (row.parentHash !== tip.hash) conflict('PARENT_MISMATCH');
  requireResult(hash(row.stateRoot), 'PENDING_ROOT');
  if (row.stateRoot === zero) limitations.add('ROOT_ZERO');
  requireResult(quantity(row.gasLimit, 'GAS_LIMIT') >= 21000n, 'GAS_LIMIT');
  quantity(row.baseFeePerGas, 'BASE_FEE');
  requireResult(Array.isArray(row.withdrawals) && row.withdrawals.every(w => address(w?.address)), 'WITHDRAWALS');
  requireResult(Array.isArray(row.transactions), 'PENDING_TRANSACTIONS');
  if (!row.transactions.length) limitations.add('EMPTY_TRANSACTIONS');
  // Like #150, compare reported identities, not array order or membership.
  // This is not signature recovery or an R2 authorization of any pending state.
  const senders = new Map(), hashes = new Map();
  for (const tx of row.transactions) {
    requireResult(!hash(tx), 'TX_HASH_ONLY');
    requireResult(hash(tx?.hash), 'TX_HASH');
    requireResult(address(tx.from), 'TX_SENDER');
    requireResult(quantity(tx.nonce, 'TX_NONCE') < 1n << 64n, 'TX_NONCE');
    const key = `${tx.from.toLowerCase()}:${tx.nonce}`, id = tx.hash.toLowerCase();
    if (senders.has(key) || hashes.has(id)) conflict('TX_DUPLICATE');
    if (prior?.senders.has(key) && prior.senders.get(key) !== id) conflict('TX_REPLACEMENT');
    if (prior?.hashes.has(id) && prior.hashes.get(id) !== key) conflict('TX_IDENTITY_CHANGED');
    senders.set(key, id);
    hashes.set(id, key);
  }
  return { senders, hashes, gasLimit: BigInt(row.gasLimit) };
}
function checkNumber(result, h) {
  requireResult(hash(result), 'NUMBER_WORD');
  const diff = BigInt(result) - h;
  if (diff !== 0n) canonical(false, diff === -1n ? 'H_MINUS_1' : diff === 1n ? 'H_PLUS_1' :
    diff === 2n ? 'H_PLUS_2' : diff < 0n ? 'BELOW_H' : 'ABOVE_H');
}
function checkLogs(logs, anchor) {
  requireResult(Array.isArray(logs), 'LOG_ARRAY');
  const indices = new Set();
  for (const log of logs) {
    requireResult(hash(log?.blockHash) && hash(log.transactionHash) && log.removed === false, 'LOG_IDENTITY');
    canonical(log.blockNumber === anchor.number && log.blockHash === anchor.hash, 'LOG_BLOCK');
    requireResult(address(log.address) && log.address.toLowerCase() === simulation && Array.isArray(log.topics) &&
      log.topics.every(hash) && log.topics[0]?.toLowerCase() === transfer && typeof log.data === 'string' &&
      /^0x(?:[\da-fA-F]{2})*$/.test(log.data), 'LOG_FILTER');
    quantity(log.logIndex, 'LOG_INDEX');
    const i = quantity(log.transactionIndex, 'LOG_TX_INDEX');
    canonical(anchor.transactions[i] === log.transactionHash, 'LOG_MEMBERSHIP');
    requireResult(!indices.has(log.logIndex), 'LOG_DUPLICATE');
    indices.add(log.logIndex);
  }
}

function decode(response, id) {
  if (response?.status === 429) throw new Stop('RATE_LIMITED', 'HTTP_429', 'provider');
  if (response?.status !== 200) throw new Stop('INVALID_RESPONSE', 'HTTP_STATUS', 'provider');
  let row;
  try { row = parsePublicJson(response.body); }
  catch { throw new Stop('INVALID_RESPONSE', 'JSON_ENCODING', 'provider'); }
  requireResult(row?.jsonrpc === '2.0' && Object.keys(row).length === 3, 'RPC_ENVELOPE');
  requireResult(row.id === id, 'RPC_ID');
  if (Object.hasOwn(row, 'error')) {
    const code = row.error?.code;
    requireResult(Number.isSafeInteger(code) && typeof row.error.message === 'string', 'RPC_ERROR_SHAPE');
    if (code === 429) throw new Stop('RATE_LIMITED', 'RPC_429', 'provider');
    if (code === -32601 || code === -32602 || code === -32004)
      throw new Stop('UNSUPPORTED_CAPABILITY', code === -32602 ? 'PARAMS_REJECTED' : 'METHOD_REJECTED', 'provider');
    if (code === -32000 && /not supported|unsupported|not available|unavailable|pruned|missing trie|historical/i.test(row.error.message))
      throw new Stop('UNSUPPORTED_CAPABILITY', 'READ_UNAVAILABLE', 'provider');
    throw new Stop('INCONCLUSIVE', code === 3 ? 'EXECUTION_REVERT' : 'RPC_ERROR', 'provider');
  }
  requireResult(row.result != null, 'MISSING_RESULT');
  return row.result;
}

async function exchange(post, packet, timeout) {
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new DOMException('Deadline', 'TimeoutError')), timeout);
    });
    return await Promise.race([post(packet, controller.signal), deadline]);
  } catch (error) {
    controller.abort();
    const expired = error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT';
    throw new Stop(expired ? 'TIMEOUT' : 'UNKNOWN_DEBT', expired ? 'REQUEST_TIMEOUT' : 'TRANSPORT_UNSETTLED', 'provider');
  } finally { clearTimeout(timer); }
}

export function inactiveReport(observed = 'INACTIVE') {
  return { status: 'INCONCLUSIVE', step: 0, method: null, domain: 'operator', expected: 'AUTHORIZED_ISOLATED_SESSION',
    observed, posts: 0, tcu: 0, billingCU: 0, elapsedMs: 0, unknownDebt: false, safeStop: true, limitations: [] };
}

// Injected transport only. No URL, RPC name, account or selector from CLI input.
export async function probe({ post, now = () => performance.now(), isolated, unknownDebt = false,
  maxPosts = 17, maxTcu = 377, maxBilling = 372 }) {
  const report = inactiveReport(), limitations = new Set();
  const start = now();
  let last = start;
  function clock() {
    const at = now();
    if (!Number.isFinite(at) || at < last) throw new Stop('INCONCLUSIVE', 'CLOCK_DRIFT', 'timing');
    last = at;
    return at;
  }
  function checkIsolation() {
    if (isolated() !== true) throw new Stop('INCONCLUSIVE', 'COMPETING_TRAFFIC', 'operator');
  }
  async function read(method, params, domain, expected) {
    const id = report.posts + 1;
    Object.assign(report, { step: id, method, domain, expected });
    checkIsolation();
    const cost = prices.get(method), bill = method === 'eth_chainId' ? 0 : cost;
    if (!cost || !(id <= Math.min(17, maxPosts) && report.tcu + cost <= Math.min(377, maxTcu) &&
        report.billingCU + bill <= Math.min(372, maxBilling))) throw new Stop('BUDGET_EXCEEDED', 'CAP', 'provider');
    const at = clock(), timeout = Math.min(5000, start + 30000 - at);
    if (timeout <= 0) throw new Stop('TIMEOUT', 'SAMPLE_DEADLINE', 'timing');
    report.posts++;
    report.tcu += cost;
    report.billingCU += bill;
    report.unknownDebt = true;
    const response = await exchange(post, { jsonrpc: '2.0', id, method, params }, timeout);
    report.unknownDebt = false;
    if (clock() >= at + timeout) throw new Stop('TIMEOUT', 'LATE_RESPONSE', 'timing');
    const result = decode(response, id);
    checkIsolation();
    return result;
  }
  try {
    if (unknownDebt) {
      report.unknownDebt = true;
      throw new Stop('UNKNOWN_DEBT', 'PRIOR_UNSETTLED', 'operator');
    }
    checkIsolation();
    const chain = await read('eth_chainId', [], 'canonical', 'SEPOLIA');
    canonical(quantity(chain, 'CHAIN_ID') === 11155111n, 'WRONG_CHAIN');
    const first = await read(block, ['0x0', false], 'canonical', 'SEPOLIA_GENESIS');
    canonical(header(first) === 0n && first.hash === genesis && first.parentHash === zero, 'WRONG_GENESIS');
    const tip = await read(block, ['latest', false], 'canonical', 'LATEST_WITH_K2');
    const height = header(tip);
    canonical(height >= 2n, 'INSUFFICIENT_DEPTH');
    const h = height - 2n, number = tag(h);
    const anchor = await read(block, [number, false], 'canonical', 'LATEST_MINUS_TWO');
    canonical(header(anchor) === h, 'H_HEIGHT');
    canonical(anchor.hash !== tip.hash && BigInt(anchor.timestamp) < BigInt(tip.timestamp), 'H_ORDER');
    const pinned = await read('eth_getBlockByHash', [anchor.hash, false], 'canonical', 'SAME_H_BY_HASH');
    header(pinned);
    canonical(isDeepStrictEqual(anchor, pinned), 'HASH_LOOKUP_DRIFT');
    const open = pending(await read(block, ['pending', true], 'pending', 'LATEST_CHILD'), tip, limitations);
    const account = [simulation, 'pending'];
    quantity(await read('eth_getTransactionCount', account, 'pending', 'NONCE_QUANTITY'), 'NONCE');
    requireResult(await read('eth_getCode', account, 'pending', 'EMPTY_CODE') === '0x', 'SIMULATION_CODE');
    quantity(await read('eth_getBalance', account, 'pending', 'BALANCE_QUANTITY'), 'BALANCE');
    requireResult(quantity(await read('eth_gasPrice', [], 'provider', 'POSITIVE_PRICE'), 'GAS_PRICE') > 0n, 'ZERO_PRICE');
    const tx = { from: simulation, to: simulation, data: '0x', value: '0x0' };
    const gas = quantity(await read('eth_estimateGas', [tx, 'pending'], 'pending', 'SELF_TRANSFER_GAS'), 'GAS_ESTIMATE');
    requireResult(gas >= 21000n && gas <= open.gasLimit, 'ESTIMATE_RANGE');
    checkNumber(await read('eth_call', [{ data: numberCode }, number], 'canonical', 'NUMBER_AT_H'), h);
    checkNumber(await read('eth_call', [{ data: numberCode }, { blockHash: anchor.hash, requireCanonical: true }],
      'canonical', 'NUMBER_AT_CANONICAL_HASH'), h);
    checkLogs(await read('eth_getLogs', [{ address: simulation, fromBlock: number, toBlock: number, topics: [transfer] }],
      'canonical', 'FILTERED_H_LOGS'), anchor);
    pending(await read(block, ['pending', true], 'pending', 'SAME_PARENT_CONSISTENT_IDENTITIES'), tip, limitations, open);
    const close = await read(block, [number, false], 'canonical', 'UNCHANGED_H');
    header(close);
    canonical(isDeepStrictEqual(anchor, close), 'H_REORG');
    const end = await read(block, ['latest', false], 'canonical', 'UNCHANGED_LATEST');
    const delta = header(end) - height;
    if (delta) throw new Stop('HEAD_DRIFT', delta > 0n ? 'LATEST_ADVANCED' : 'LATEST_REGRESSED', 'timing');
    canonical(isDeepStrictEqual(tip, end), 'TIP_REORG');
    report.status = 'PASS_SAMPLE_ONLY';
    report.observed = 'MATCH';
  } catch (error) {
    const stop = error instanceof Stop ? error : new Stop('INCONCLUSIVE', 'LOCAL_FAILURE', 'operator');
    Object.assign(report, { status: stop.status, observed: stop.observed, domain: stop.domain ?? report.domain });
  }
  report.elapsedMs = Math.ceil(last - start);
  report.limitations = [...limitations];
  return report;
}

if (import.meta.main) {
  const { launch } = await import('./sc10_m1_launcher.mjs');
  const report = await launch({ inactiveReport, probe, waitForSlot }).catch(() => inactiveReport('LAUNCH_REFUSED'));
  console.log(JSON.stringify(report));
  if (report.status !== 'PASS_SAMPLE_ONLY') process.exitCode = 1;
}
