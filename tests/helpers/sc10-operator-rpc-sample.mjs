import { isDeepStrictEqual } from 'node:util';
import { isHexString, toQuantity } from 'ethers';
import { scopedState } from './sc10-operator-getters.mjs';

const genesis = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const checkpoint = 0xbcd3b0;
const checkpointHash = '0xb063369363a8d7fd7f6573ef0cce570b725febc3db8e698084542953860a826d';
const chainId = 11155111n;
// Multicall3.getChainId(): CHAINID only, independent of msg.sender. Pin
// the one-call #145 frame separately from the encoder used by scopedState.
const getter = Object.freeze({ to: '0xca11bde05977b3631167028862be2a173976ca11', data: '0x3408e470' });
const frame = Object.freeze({ data: `0x4360605260014303406080527f${getter.data.slice(2).padEnd(64, '0')}` +
  `610000526100806100e0610004600073${getter.to.slice(2)}5afa6100a0523d6100c0526101006060f3` });

export function approvedCall(tx) {
  return isDeepStrictEqual(tx, getter) || isDeepStrictEqual(tx, frame);
}

export const sampleReasons = new Set([
  'WRONG_CHAIN', 'WRONG_GENESIS', 'WRONG_CHECKPOINT', 'HISTORY_IDENTITY', 'HISTORY_TRANSACTIONS',
  'RECEIPT_COUNT', 'RECEIPT_IDENTITY', 'RECEIPT_STATUS', 'LOG_IDENTITY', 'LOG_CONTENT',
  'EMPTY_SAMPLE', 'RECEIPT_MISMATCH', 'LOG_PAGE_MISMATCH', 'HISTORY_CHANGED', 'INVALID_HEAD',
  'PENDING_CHILD', 'DIRECT_LENGTH', 'DIRECT_CHAIN', 'GETTER_FRAME_LENGTH', 'GETTER_HEIGHT',
  'GETTER_PARENT', 'GETTER_REVERT', 'GETTER_RETURN_SIZE', 'GETTER_MISMATCH', 'HEAD_CHANGED',
  'PENDING_CHANGED', 'HEAD_PARENT', 'LATEST_AHEAD', 'HEAD_STATE_ROOT', 'HEAD_TRANSACTIONS', 'HEAD_HEADER',
]);

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

const hash = value => isHexString(value, 32) && BigInt(value) !== 0n;
const block = (rpc, tag) => rpc('eth_getBlockByNumber', [tag, tag === 'pending']);

// Metadata only. Never attach the child, actual field values or an RPC error.
export class PendingChildError extends Error {
  constructor(codes, closing) {
    super(closing ? 'PENDING_CHANGED' : 'PENDING_CHILD');
    this.codes = codes;
  }
}

// Compare reported identities, not array positions. This is not R2 signature
// recovery, protected-address classification or evidence of a complete pool.
function identities(transactions, previous, codes) {
  const bySender = new Map(), byHash = new Map(), failures = new Set();
  for (const tx of transactions) {
    if (!hash(tx?.hash)) {
      failures.add(hash(tx) ? 'TX_HASH_ONLY' : 'TX_HASH_INVALID');
      continue;
    }
    const sender = isHexString(tx.from, 20);
    const nonce = typeof tx.nonce === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/.test(tx.nonce);
    if (!sender) failures.add('TX_SENDER');
    if (!nonce) failures.add('TX_NONCE');
    if (!sender || !nonce) continue;
    const key = `${tx.from.toLowerCase()}:${tx.nonce}`, digest = tx.hash.toLowerCase();
    if (bySender.has(key) || byHash.has(digest)) failures.add('TX_DUPLICATE');
    if (previous?.bySender.has(key) && previous.bySender.get(key) !== digest) failures.add('TX_REPLACEMENT');
    if (previous?.byHash.has(digest) && previous.byHash.get(digest) !== key) failures.add('TX_IDENTITY_CHANGED');
    bySender.set(key, digest);
    byHash.set(digest, key);
  }
  for (const code of ['TX_HASH_ONLY', 'TX_HASH_INVALID', 'TX_SENDER', 'TX_NONCE',
    'TX_DUPLICATE', 'TX_REPLACEMENT', 'TX_IDENTITY_CHANGED']) {
    if (failures.has(code)) codes.push(code);
  }
  return { bySender, byHash };
}

function checkChild(child, tip, limitations, previous) {
  const codes = [];
  const expected = toQuantity(BigInt(tip.number) + 1n);
  const number = child?.number;
  if (number !== expected) {
    if (typeof number !== 'string' || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(number)) {
      codes.push('NUMBER_FORMAT');
    } else {
      // Canonical quantities: compare without parsing an unbounded provider integer.
      const ahead = number.length === expected.length ? number > expected : number.length > expected.length;
      codes.push(ahead ? 'NUMBER_AHEAD' : 'NUMBER_BEHIND');
    }
  }
  if (child?.parentHash !== tip.hash) codes.push('PARENT_MISMATCH');
  if (!isHexString(child?.stateRoot, 32)) codes.push('ROOT_SHAPE');
  else if (BigInt(child.stateRoot) === 0n) limitations.add('ROOT_ZERO');
  // No balance or funding claim. Omission is not an empty withdrawal list;
  // R2 still requires an explicit list and rejects protected recipients.
  if (child?.withdrawals === undefined) limitations.add('WITHDRAWALS_ABSENT');
  else if (!Array.isArray(child.withdrawals)) codes.push('WITHDRAWALS_SHAPE');
  else if (!child.withdrawals.every(w => isHexString(w?.address, 20))) codes.push('WITHDRAWAL_ADDRESS');
  let current;
  if (!Array.isArray(child?.transactions)) codes.push('TX_LIST');
  else {
    if (!child.transactions.length) limitations.add('EMPTY_TRANSACTIONS');
    current = identities(child.transactions, previous, codes);
  }
  if (codes.length) throw new PendingChildError(codes, previous !== undefined);
  return current;
}

// At mined H, unlike a pending candidate, ordered membership and header
// commitments cannot legitimately change. Ignore RPC decorations (e.g. size,
// totalDifficulty), not contradictions in the reported consensus fields.
const headerFields = ['sha3Uncles', 'miner', 'transactionsRoot', 'receiptsRoot', 'logsBloom',
  'difficulty', 'gasLimit', 'gasUsed', 'timestamp', 'extraData', 'mixHash', 'nonce', 'baseFeePerGas',
  'withdrawalsRoot', 'blobGasUsed', 'excessBlobGas', 'parentBeaconBlockRoot', 'requestsHash',
  'blockAccessListHash', 'slotNumber'];

function closeHead(block, tip, latest) {
  if (latest && typeof block?.number === 'string' && /^0x[1-9a-f][0-9a-f]{0,15}$/.test(block.number) &&
      BigInt(block.number) > BigInt(tip.number)) throw new Error('LATEST_AHEAD');
  check(block?.number === tip.number && block.hash === tip.hash && block.parentHash === tip.parentHash, 'HEAD_CHANGED');
  check(block.stateRoot === tip.stateRoot, 'HEAD_STATE_ROOT');
  check(isDeepStrictEqual(block.transactions, tip.transactions), 'HEAD_TRANSACTIONS');
  check(headerFields.every(key => block[key] === tip[key]) &&
    isDeepStrictEqual(block.withdrawals, tip.withdrawals) && isDeepStrictEqual(block.uncles, tip.uncles), 'HEAD_HEADER');
}

function reconstruct(header, receipts, logs) {
  check(Array.isArray(receipts) && receipts.length === header.transactions.length, 'RECEIPT_COUNT');
  let index = 0;
  for (const [i, receipt] of receipts.entries()) {
    const matches = row => row?.blockNumber === header.number && row.blockHash === header.hash &&
      row.transactionIndex === toQuantity(i) && row.transactionHash === header.transactions[i];
    check(matches(receipt), 'RECEIPT_IDENTITY');
    check(Array.isArray(receipt.logs) && (receipt.status === '0x1' ||
      (receipt.status === '0x0' && !receipt.logs.length)), 'RECEIPT_STATUS');
    for (const log of receipt.logs) {
      check(matches(log) && log.logIndex === toQuantity(index++) && log.removed === false, 'LOG_IDENTITY');
      check(isHexString(log.address, 20) && isHexString(log.data, true) && Array.isArray(log.topics) &&
        log.topics.length <= 4 && log.topics.every(topic => isHexString(topic, 32)), 'LOG_CONTENT');
      logs.push(log);
    }
  }
}

async function history(rpc) {
  // Walk backwards from the trusted checkpoint before buying receipt waves.
  const headers = [], seen = new Set(), transactions = new Set();
  let expected = checkpointHash;
  for (let n = checkpoint; n > checkpoint - 4; n--) {
    const tag = toQuantity(n), h = await block(rpc, tag);
    check(h?.number === tag && h.hash === expected && !seen.has(h.hash),
      n === checkpoint ? 'WRONG_CHECKPOINT' : 'HISTORY_IDENTITY');
    seen.add(h.hash);
    check(hash(h.parentHash) && !seen.has(h.parentHash), 'HISTORY_IDENTITY');
    expected = h.parentHash;
    check(Array.isArray(h.transactions), 'HISTORY_TRANSACTIONS');
    for (const tx of h.transactions) {
      check(hash(tx) && !transactions.has(tx.toLowerCase()), 'HISTORY_TRANSACTIONS');
      transactions.add(tx.toLowerCase());
    }
    headers.unshift(h);
  }
  check(transactions.size, 'EMPTY_SAMPLE');
  const logs = [];
  let spot;
  for (const h of headers) {
    const rows = await rpc('eth_getBlockReceipts', [h.number]);
    reconstruct(h, rows, logs);
    spot ??= rows.find(row => row.logs.length);
  }
  check(spot, 'EMPTY_SAMPLE');
  check(isDeepStrictEqual(await rpc('eth_getTransactionReceipt', [spot.transactionHash]), spot), 'RECEIPT_MISMATCH');
  const page = await rpc('eth_getLogs', [{ fromBlock: headers[0].number, toBlock: headers.at(-1).number }]);
  check(isDeepStrictEqual(page, logs), 'LOG_PAGE_MISMATCH');
  for (const h of headers) check(isDeepStrictEqual(await block(rpc, h.number), h), 'HISTORY_CHANGED');
  return { blocks: headers.length, receipts: transactions.size, logs: logs.length };
}

const state = scopedState({ before: (rpc, _, tag) => rpc('eth_call', [getter, tag]) });

async function compare(rpc, tip, tag) {
  const direct = await rpc('eth_call', [getter, tag]);
  check(isHexString(direct, 32), 'DIRECT_LENGTH');
  check(BigInt(direct) === chainId, 'DIRECT_CHAIN');
  let wrapped;
  try {
    wrapped = await state.before(rpc, null, tag, null, tip);
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
    const reason = error.message.split('\n', 1)[0];
    throw new Error(sampleReasons.has(reason) ? reason : 'GETTER_MISMATCH');
  }
  check(isHexString(wrapped, 32), 'GETTER_RETURN_SIZE');
  check(wrapped === direct, 'GETTER_MISMATCH');
}

export async function sample(rpc, limitations = new Set()) {
  check(await rpc('eth_chainId', []) === toQuantity(chainId), 'WRONG_CHAIN');
  const origin = await block(rpc, '0x0');
  check(origin?.number === '0x0' && origin.hash === genesis, 'WRONG_GENESIS');
  const counts = await history(rpc);
  // No receipt waves or historical rechecks inside the head-sensitive window.
  const tip = await block(rpc, 'latest');
  check(typeof tip?.number === 'string' && /^0x[1-9a-f][0-9a-f]{0,15}$/.test(tip.number) &&
    BigInt(tip.number) > checkpoint && hash(tip.hash) && hash(tip.parentHash) && tip.hash !== tip.parentHash &&
    hash(tip.stateRoot) && Array.isArray(tip.transactions) && tip.transactions.every(hash), 'INVALID_HEAD');
  const parentTag = toQuantity(BigInt(tip.number) - 1n);
  const parent = await block(rpc, parentTag);
  check(parent?.number === parentTag && parent.hash === tip.parentHash, 'HEAD_PARENT');
  const opening = checkChild(await block(rpc, 'pending'), tip, limitations);
  await compare(rpc, tip, tip.number);
  await compare(rpc, tip, 'pending');
  checkChild(await block(rpc, 'pending'), tip, limitations, opening);
  closeHead(await block(rpc, tip.number), tip, false);
  closeHead(await block(rpc, 'latest'), tip, true);
  return { ...counts, getterPairs: 2 };
}
