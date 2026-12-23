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
// Compare the consensus fields and ordered body, not RPC decorations such as
// size, totalDifficulty or vendor extensions. Missing on one side is drift.
const identity = ['number', 'hash', 'parentHash', 'stateRoot', 'timestamp', 'transactions',
  'sha3Uncles', 'miner', 'transactionsRoot', 'receiptsRoot', 'logsBloom', 'difficulty',
  'gasLimit', 'gasUsed', 'extraData', 'mixHash', 'nonce', 'baseFeePerGas', 'withdrawalsRoot',
  'blobGasUsed', 'excessBlobGas', 'parentBeaconBlockRoot', 'withdrawals', 'uncles',
  'requestsHash', 'blockAccessListHash', 'slotNumber'];
function sameBlock(a, b) {
  return identity.every(key => isDeepStrictEqual(a[key], b[key]));
}
const amsterdamTime = 1791294816n;
function gasRules(timestamp) {
  return timestamp >= amsterdamTime
    ? { intrinsic: 12000n, txCap: 0xffffffffn }
    : { intrinsic: 21000n, txCap: 1n << 24n };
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
  const gasLimit = quantity(row.gasLimit, 'INVALID_PENDING_GAS_LIMIT');
  requireResult(gasLimit >= 5000n && gasLimit < 1n << 63n, 'INVALID_PENDING_GAS_LIMIT');
  const timestamp = quantity(row.timestamp, 'INVALID_PENDING_TIMESTAMP');
  requireResult(timestamp < 1n << 64n, 'INVALID_PENDING_TIMESTAMP');
  if (timestamp <= BigInt(tip.timestamp)) conflict('NOT_AFTER_PARENT');
  quantity(row.baseFeePerGas, 'BASE_FEE');
  requireResult(Array.isArray(row.withdrawals) && row.withdrawals.every(w => address(w?.address)), 'WITHDRAWALS');
  requireResult(Array.isArray(row.transactions), 'PENDING_TRANSACTIONS');
  if (!row.transactions.length) limitations.add('EMPTY_TRANSACTIONS');
  // Like #150, compare reported identities, not array order or membership.
  // This is not signature recovery or an R2 authorization of any pending state.
  const senders = new Map(), hashes = new Map();
  for (const tx of row.transactions) {
    requireResult(!hash(tx), 'TX_HASH_ONLY');
    requireResult(hash(tx?.hash) && tx.hash !== zero, 'TX_HASH');
    requireResult(address(tx.from), 'TX_SENDER');
    requireResult(quantity(tx.nonce, 'TX_NONCE') < 1n << 64n, 'TX_NONCE');
    const key = `${tx.from.toLowerCase()}:${tx.nonce}`, id = tx.hash.toLowerCase();
    if (senders.has(key) || hashes.has(id)) conflict('TX_DUPLICATE');
    if (prior?.senders.has(key) && prior.senders.get(key) !== id) conflict('TX_REPLACEMENT');
    if (prior?.hashes.has(id) && prior.hashes.get(id) !== key) conflict('TX_IDENTITY_CHANGED');
    senders.set(key, id);
    hashes.set(id, key);
  }
  return { senders, hashes, gasLimit, timestamp };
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
    requireResult(hash(log?.blockHash) && hash(log.transactionHash), 'LOG_IDENTITY');
    requireResult(log.removed === false, 'LOG_REMOVED_OR_UNKNOWN');
    quantity(log.blockNumber, 'LOG_HEIGHT');
    canonical(log.blockNumber === anchor.number, 'LOG_WRONG_HEIGHT');
    canonical(log.blockHash === anchor.hash, 'LOG_WRONG_HASH');
    requireResult(address(log.address) && log.address.toLowerCase() === simulation, 'LOG_ADDRESS');
    requireResult(Array.isArray(log.topics) && log.topics.length <= 4 && log.topics.every(hash) &&
      log.topics[0]?.toLowerCase() === transfer, 'LOG_TOPICS');
    requireResult(typeof log.data === 'string' && /^0x(?:[\da-fA-F]{2})*$/.test(log.data), 'LOG_DATA');
    quantity(log.logIndex, 'LOG_INDEX');
    const i = quantity(log.transactionIndex, 'LOG_TX_INDEX');
    canonical(anchor.transactions[i] === log.transactionHash, 'LOG_MEMBERSHIP');
    requireResult(!indices.has(log.logIndex), 'LOG_DUPLICATE');
    indices.add(log.logIndex);
  }
}

function decode(response, id, method) {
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
    if (code === 429 || code === -32005)
      throw new Stop('RATE_LIMITED', code === 429 ? 'RPC_429' : 'RPC_LIMIT', 'provider');
    if (code === 4444) throw new Stop('UNSUPPORTED_CAPABILITY', 'HISTORY_PRUNED', 'provider');
    if (code === -32001 || code === -32002)
      throw new Stop('INCONCLUSIVE', code === -32001 ? 'RESOURCE_NOT_FOUND' : 'RESOURCE_UNAVAILABLE', 'provider');
    if (code === -32601 || code === -32004)
      throw new Stop('UNSUPPORTED_CAPABILITY', 'METHOD_REJECTED', 'provider');
    if (code === -32602) throw new Stop('INCONCLUSIVE', 'PARAMS_REJECTED', 'provider');
    if (code === -32000 && /not supported|unsupported/i.test(row.error.message))
      throw new Stop('UNSUPPORTED_CAPABILITY', 'REQUEST_UNSUPPORTED', 'provider');
    if (code === -32000 && /not available|unavailable|pruned|missing trie/i.test(row.error.message))
      throw new Stop('INCONCLUSIVE', 'READ_UNAVAILABLE', 'provider');
    const reason = method === 'eth_estimateGas' ? 'ESTIMATE_RPC_ERROR' : 'RPC_ERROR';
    throw new Stop('INCONCLUSIVE', code === 3 ? 'EXECUTION_REVERT' : reason, 'provider');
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

// Fixed transcript positions. Verification is local to a response, not an
// assertion that the series closed, nor that the operational path is safe.
// Only a missing prerequisite blocks a check. Other unsent reads are untested.
const dependsOn = {
  chainId: [], genesis: ['chainId'], latest: ['genesis'], anchor: ['latest'], anchorByHash: ['anchor'],
  pendingOpen: ['latest'], pendingNonce: ['genesis'], pendingCode: ['genesis'], pendingBalance: ['genesis'],
  gasPrice: ['genesis'], estimateGas: ['pendingOpen', 'pendingCode'], numberedCall: ['anchor'],
  canonicalHashCall: ['anchorByHash'], historicalLogs: ['anchor'], pendingClose: ['pendingOpen'],
  anchorClose: ['anchor'], latestClose: ['latest'],
};
const checks = Object.keys(dependsOn);

export function inactiveReport(observed = 'INACTIVE') {
  return { status: 'INCONCLUSIVE', step: 0, method: null, domain: 'operator', expected: 'AUTHORIZED_ISOLATED_SESSION',
    observed, posts: 0, tcu: 0, billingCU: 0, elapsedMs: 0, unknownDebt: false, safeStop: true, limitations: [],
    capabilities: Object.fromEntries(checks.map(name => [name, 'UNTESTED'])), findings: [],
    estimateGas: null, pendingGasLimit: null, closingGasLimit: null, intrinsicLowerBound: null,
    latestTimestamp: null, pendingTimestamp: null, closingTimestamp: null, transactionGasCap: null,
    diagnosticUpperBound: null, responseElapsedMs: [], transactionPreflight: 'UNTESTED' };
}

// Injected transport only. No URL, RPC name, account or selector from CLI input.
export async function probe({ post, now = () => performance.now(), isolated, unknownDebt = false,
  maxPosts = 17, maxTcu = 377, maxBilling = 372 }) {
  const report = inactiveReport(), limitations = new Set();
  const { capabilities, findings } = report;
  function finding(reason) {
    const { step, method, domain, posts, tcu, billingCU } = report;
    findings.push({ step, method, domain, reason, elapsedMs: Math.ceil(last - start), posts, tcu, billingCU });
    capabilities[checks[report.step - 1]] = 'ANOMALOUS_DIAGNOSTIC';
  }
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
    let response;
    try {
      response = await exchange(post, { jsonrpc: '2.0', id, method, params }, timeout);
      report.unknownDebt = false;
    } finally {
      clock(); // Include elapsed transport time even on timeout or cancellation.
    }
    report.responseElapsedMs.push(Math.ceil(last - start));
    if (last >= at + timeout) throw new Stop('TIMEOUT', 'LATE_RESPONSE', 'timing');
    checkIsolation();
    return decode(response, id, method);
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
    report.latestTimestamp = BigInt(tip.timestamp).toString();
    const h = height - 2n, number = tag(h);
    const anchor = await read(block, [number, false], 'canonical', 'LATEST_MINUS_TWO');
    canonical(header(anchor) === h, 'H_HEIGHT');
    canonical(anchor.hash !== tip.hash && BigInt(anchor.timestamp) < BigInt(tip.timestamp), 'H_ORDER');
    const pinned = await read('eth_getBlockByHash', [anchor.hash, false], 'canonical', 'SAME_H_BY_HASH');
    header(pinned);
    canonical(sameBlock(anchor, pinned), 'HASH_LOOKUP_DRIFT');
    const open = pending(await read(block, ['pending', true], 'pending', 'LATEST_CHILD'), tip, limitations);
    report.pendingGasLimit = open.gasLimit.toString();
    report.pendingTimestamp = open.timestamp.toString();
    const account = [simulation, 'pending'];
    requireResult(quantity(await read('eth_getTransactionCount', account, 'pending', 'NONCE_QUANTITY'), 'NONCE') <
      1n << 64n, 'NONCE');
    const code = await read('eth_getCode', account, 'pending', 'EMPTY_CODE');
    requireResult(typeof code === 'string' && /^0x(?:[\da-fA-F]{2})*$/.test(code), 'SIMULATION_CODE');
    if (code !== '0x') throw new Stop('INCONCLUSIVE', 'SIMULATION_HAS_CODE', 'pending');
    quantity(await read('eth_getBalance', account, 'pending', 'BALANCE_QUANTITY'), 'BALANCE');
    if (quantity(await read('eth_gasPrice', [], 'provider', 'PRICE_QUANTITY'), 'GAS_PRICE') === 0n)
      finding('ZERO_PRICE');
    const tx = { from: simulation, to: simulation, data: '0x', value: '0x0' };
    // A pending header is not a binding on the estimator. Across Amsterdam
    // use the union of plausible ranges and separately flag uncertainty.
    const latestTime = BigInt(tip.timestamp);
    function bounds(time) {
      const rules = gasRules(time);
      report.intrinsicLowerBound = rules.intrinsic.toString();
      report.transactionGasCap = rules.txCap.toString();
      report.diagnosticUpperBound = (open.gasLimit < rules.txCap ? open.gasLimit : rules.txCap).toString();
      return rules;
    }
    const { intrinsic, txCap } = bounds(open.timestamp);
    const gas = quantity(await read('eth_estimateGas', [tx, 'pending'], 'pending', 'SELF_TRANSFER_GAS'), 'INVALID_GAS_QUANTITY');
    report.estimateGas = gas.toString();
    if (latestTime < amsterdamTime && open.timestamp >= amsterdamTime)
      finding('ESTIMATE_FORK_AMBIGUOUS');
    if (gas < intrinsic) finding('ESTIMATE_BELOW_INTRINSIC');
    if (gas > open.gasLimit) finding('ESTIMATE_ABOVE_PENDING_GAS_LIMIT');
    if (gas > txCap) finding('ESTIMATE_ABOVE_TX_CAP');
    checkNumber(await read('eth_call', [{ data: numberCode }, number], 'canonical', 'NUMBER_AT_H'), h);
    checkNumber(await read('eth_call', [{ data: numberCode }, { blockHash: anchor.hash, requireCanonical: true }],
      'canonical', 'NUMBER_AT_CANONICAL_HASH'), h);
    checkLogs(await read('eth_getLogs', [{ address: simulation, fromBlock: number, toBlock: number, topics: [transfer] }],
      'canonical', 'FILTERED_H_LOGS'), anchor);
    const closing = pending(await read(block, ['pending', true], 'pending', 'SAME_PARENT_CONSISTENT_IDENTITIES'),
      tip, limitations, open);
    report.closingGasLimit = closing.gasLimit.toString();
    report.closingTimestamp = closing.timestamp.toString();
    if (closing.timestamp < open.timestamp) {
      finding('PENDING_TIMESTAMP_REGRESSION');
      capabilities.estimateGas = 'ANOMALOUS_DIAGNOSTIC';
    }
    if (open.timestamp < amsterdamTime && closing.timestamp >= amsterdamTime) {
      // The second frame widens both bounds. Withdraw only conclusions
      // contradicted by this new evidence; keep independent findings.
      const rules = bounds(closing.timestamp);
      const stale = findings.findIndex(({ reason }) =>
        (reason === 'ESTIMATE_BELOW_INTRINSIC' && gas >= rules.intrinsic) ||
        (reason === 'ESTIMATE_ABOVE_TX_CAP' && gas <= rules.txCap));
      if (stale !== -1) findings.splice(stale, 1);
      finding('ESTIMATE_FORK_AMBIGUOUS');
      capabilities.estimateGas = 'ANOMALOUS_DIAGNOSTIC';
    }
    if (closing.gasLimit !== open.gasLimit) {
      finding('ESTIMATE_CONTEXT_INCONSISTENT');
      capabilities.estimateGas = 'ANOMALOUS_DIAGNOSTIC';
    }
    const close = await read(block, [number, false], 'canonical', 'UNCHANGED_H');
    header(close);
    canonical(sameBlock(anchor, close), 'H_REORG');
    const end = await read(block, ['latest', false], 'canonical', 'UNCHANGED_LATEST');
    const delta = header(end) - height;
    if (delta) throw new Stop('HEAD_DRIFT', delta > 0n ? 'LATEST_ADVANCED' : 'LATEST_REGRESSED', 'timing');
    canonical(sameBlock(tip, end), 'TIP_REORG');
    report.status = findings.length ? 'DIAGNOSTIC_FINDINGS' : 'PASS_SAMPLE_ONLY';
    report.observed = findings.length ? 'REVIEW_REQUIRED' : 'MATCH';
  } catch (error) {
    const stop = error instanceof Stop ? error : new Stop('INCONCLUSIVE', 'LOCAL_FAILURE', 'operator');
    Object.assign(report, { status: stop.status, observed: stop.observed, domain: stop.domain ?? report.domain });
    if (report.step && report.posts === report.step) {
      const failed = checks[report.step - 1];
      capabilities[failed] = stop.status;
      for (const name of checks.slice(report.step)) {
        if (dependsOn[name].some(dep => dep === failed || capabilities[dep] === 'DEPENDENCY_BLOCKED'))
          capabilities[name] = 'DEPENDENCY_BLOCKED';
      }
    }
  }
  const complete = report.status === 'PASS_SAMPLE_ONLY' || report.status === 'DIAGNOSTIC_FINDINGS';
  const validated = complete ? checks.length : report.step - 1;
  for (let i = 0; i < validated; i++) {
    if (capabilities[checks[i]] === 'UNTESTED') capabilities[checks[i]] = 'VERIFIED';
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
