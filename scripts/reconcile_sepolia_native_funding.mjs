#!/usr/bin/env node
// Public inputs only. Never accepts a private journal, signer, wallet or submission capability.
import { createHash } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAddress, getCreateAddress, toQuantity } from 'ethers';
import { DEPLOYMENT_SOURCE, ENDPOINT, FundingError, ROLES, validateFundingPacket } from './fund_sepolia_native.mjs';
import { requireSepolia } from './governance_sepolia.mjs';
import { copyPublicJsonBytes, parsePublicJson } from './sepolia_public_json.mjs';

export const REMAINDER_FORMAT = 'dao-budget-sepolia-native-funding-remainder-v1';
export const PUBLIC_JOURNAL_FORMAT = 'dao-budget-sepolia-native-funding-public-journal-v1';
export const READ_ONLY_METHODS = Object.freeze(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const FEE = 500000000n, GAS = 248870n, CAP = 2785363000000000n, RESERVE = 35854554500000000n;
const check = (ok, code) => { if (!ok) throw new FundingError(code); };
const safe = error => error instanceof FundingError ? error : new FundingError(
  ['DUPLICATE_PUBLIC_JSON_KEY', 'INVALID_PUBLIC_JSON'].includes(error?.code) ? error.code : 'RECONCILIATION_FAILED');
const hash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value);
const sameHash = (a, b) => hash(a) && hash(b) && a.toLowerCase() === b.toLowerCase();
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function integer(value) {
  check(typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value) && value.length <= 78
    && BigInt(value) < (1n << 256n), 'INVALID_PUBLIC_INTEGER');
  return BigInt(value);
}
function fields(object, names) {
  check(object && typeof object === 'object' && !Array.isArray(object)
    && equal(Object.keys(object).sort(), [...names].sort()), 'INVALID_PUBLIC_SCHEMA');
}
function readonly(rpc) {
  return async (method, params = []) => {
    check(READ_ONLY_METHODS.includes(method), 'READ_ONLY_METHOD_REQUIRED');
    return rpc(method, params);
  };
}
function total(transactions) {
  return transactions.reduce((sum, tx) => sum + BigInt(tx.valueWei) + GAS * FEE, 0n);
}
function proofCost(proof) {
  fields(proof, ['nonce', 'transactionHash', 'blockNumber', 'blockHash', 'transactionIndex', 'gasUsed', 'effectiveGasPrice', 'spentWei']);
  check(hash(proof.transactionHash) && hash(proof.blockHash), 'INVALID_PREFIX_PROOF');
  integer(proof.nonce); integer(proof.blockNumber); integer(proof.transactionIndex);
  const used = integer(proof.gasUsed), price = integer(proof.effectiveGasPrice);
  check(used > 0n && used <= GAS && price > 0n && price <= FEE, 'PREFIX_COST_OUT_OF_BOUNDS');
  return used * price;
}
function snapshot(original, prefix) {
  const balances = { ...original.initialBalancesWei };
  let spent = 0n;
  prefix.forEach((proof, index) => {
    const tx = original.transactions[index];
    check(tx && proof.nonce === tx.nonce, 'NONCONTIGUOUS_PREFIX');
    const cost = BigInt(tx.valueWei) + proofCost(proof);
    check(integer(proof.spentWei) === cost, 'PREFIX_COST_MISMATCH');
    spent += cost;
    balances[tx.role] = String(BigInt(balances[tx.role]) + BigInt(tx.valueWei));
  });
  check(BigInt(balances.deployer) >= spent, 'PREFIX_BALANCE_UNDERFLOW');
  balances.deployer = String(BigInt(balances.deployer) - spent);
  return { balances, spent };
}

/** Validates every original approval unchanged; the expired original is evidence, not new authority. */
export function validateFundingRemainder({ packetBytes, accountsBytes, approvedPacketSha256, approvedAccountsSha256 }) {
  try {
    packetBytes = copyPublicJsonBytes(packetBytes);
    accountsBytes = copyPublicJsonBytes(accountsBytes);
    check(/^[0-9a-f]{64}$/.test(approvedPacketSha256) && sha(packetBytes) === approvedPacketSha256, 'PACKET_SHA_MISMATCH');
    const packet = parsePublicJson(packetBytes);
    fields(packet, ['format', 'status', 'originalPacketRaw', 'originalPacketSha256', 'journalSha256', 'deploymentSource',
      'accountsSha256', 'owner', 'chainId', 'endpoint', 'feeCapWei', 'totalFundingOutflowCapWei', 'preserveDeployerReserveWei',
      'totalCampaignReserveWei', 'validity', 'anchor', 'startingNonce', 'canonicalPrefix', 'prefixSpentWei',
      'initialBalancesWei', 'expectedActorNonces', 'transactions', 'exclusiveUseAttestation', 'offMachineBackupAcknowledgement']);
    check(packet.format === REMAINDER_FORMAT && packet.status === 'PROPOSED_UNSIGNED_NOT_AUTHORIZED', 'INVALID_REMAINDER_FORMAT');
    check(typeof packet.originalPacketRaw === 'string', 'ORIGINAL_PACKET_RAW_REQUIRED');
    const originalPacketBytes = Buffer.from(packet.originalPacketRaw, 'utf8');
    const base = validateFundingPacket({ packetBytes: originalPacketBytes, accountsBytes,
      approvedPacketSha256: packet.originalPacketSha256, approvedAccountsSha256 });
    const original = base.packet;
    for (const name of ['deploymentSource', 'accountsSha256', 'owner', 'chainId', 'endpoint', 'feeCapWei',
      'totalFundingOutflowCapWei', 'preserveDeployerReserveWei', 'totalCampaignReserveWei']) {
      check(packet[name] === original[name], 'REMAINDER_BINDING_MISMATCH');
    }
    check(/^[0-9a-f]{64}$/.test(packet.journalSha256), 'INVALID_JOURNAL_SHA');
    check(packet.exclusiveUseAttestation === 'PENDING' && packet.offMachineBackupAcknowledgement === 'PENDING', 'UNSIGNED_AUTHORITY_REQUIRED');
    fields(packet.validity, ['createdAt', 'expiresAt', 'maxAgeSeconds']);
    const created = Date.parse(packet.validity.createdAt), expires = Date.parse(packet.validity.expiresAt);
    check(Number.isFinite(created) && Number.isFinite(expires) && new Date(created).toISOString() === packet.validity.createdAt
      && new Date(expires).toISOString() === packet.validity.expiresAt && packet.validity.maxAgeSeconds === 300
      && expires - created === 300000, 'INVALID_VALIDITY');
    fields(packet.anchor, ['number', 'hash']);
    integer(packet.anchor.number); check(hash(packet.anchor.hash), 'INVALID_ANCHOR');
    check(Array.isArray(packet.canonicalPrefix) && packet.canonicalPrefix.length < 6, 'INVALID_PREFIX');
    const k = packet.canonicalPrefix.length;
    check(packet.startingNonce === String(k), 'INVALID_STARTING_NONCE');
    check(equal(packet.transactions, original.transactions.slice(k)), 'REMAINDER_SUFFIX_MISMATCH');
    const { balances, spent } = snapshot(original, packet.canonicalPrefix);
    check(integer(packet.prefixSpentWei) === spent && spent + total(packet.transactions) <= CAP, 'AGGREGATE_CAP_EXCEEDED');
    check(equal(packet.initialBalancesWei, balances), 'REMAINDER_BALANCE_MISMATCH');
    const nonces = Object.fromEntries(ROLES.map(role => [role, { latest: role === 'deployer' ? String(k) : '0', pending: role === 'deployer' ? String(k) : '0' }]));
    check(equal(packet.expectedActorNonces, nonces), 'REMAINDER_NONCE_MISMATCH');
    check(ROLES.every(role => original.expectedActorNonces[role].latest === '0'
      && original.expectedActorNonces[role].pending === '0'), 'BOOTSTRAP_OR_DEMO_STARTED');
    check(BigInt(balances.deployer) >= total(packet.transactions) + RESERVE, 'INSUFFICIENT_PRESERVED_RESERVE');
    return { ...base, packet, original, originalPacketBytes, packetSha256: approvedPacketSha256 };
  } catch (error) { throw safe(error); }
}

async function canonicalProof(rpc, approved, transactionHash, head) {
  check(hash(transactionHash), 'MALFORMED_SIGNED_IDENTITY');
  const tx = await rpc('eth_getTransactionByHash', [transactionHash]);
  const receipt = await rpc('eth_getTransactionReceipt', [transactionHash]);
  check(tx !== null && tx !== undefined, 'UNKNOWN_SIGNED_HASH');
  check(sameHash(tx.hash, transactionHash) && getAddress(tx.from) === getAddress(approved.from)
    && getAddress(tx.to) === getAddress(approved.to) && BigInt(tx.value) === BigInt(approved.valueWei)
    && BigInt(tx.nonce) === BigInt(approved.nonce) && BigInt(tx.type) === 0n && BigInt(tx.chainId) === 11155111n
    && BigInt(tx.gas) === GAS && BigInt(tx.gasPrice) > 0n && BigInt(tx.gasPrice) <= FEE && tx.input === '0x', 'TRANSACTION_IDENTITY_MISMATCH');
  check(receipt && tx.blockHash !== null && tx.blockNumber !== null, 'PENDING_SIGNED_HASH');
  check([0n, 1n].includes(BigInt(receipt.status)), 'INVALID_RECEIPT_STATUS');
  check(sameHash(receipt.transactionHash, transactionHash) && sameHash(receipt.blockHash, tx.blockHash)
    && BigInt(receipt.blockNumber) === BigInt(tx.blockNumber)
    && BigInt(receipt.transactionIndex) === BigInt(tx.transactionIndex), 'RECEIPT_IDENTITY_MISMATCH');
  check(getAddress(receipt.from) === getAddress(approved.from) && getAddress(receipt.to) === getAddress(approved.to)
    && BigInt(receipt.type) === 0n, 'RECEIPT_IDENTITY_MISMATCH');
  const number = BigInt(receipt.blockNumber), index = BigInt(receipt.transactionIndex);
  check(number >= 0n && head >= number + 2n, 'PREFIX_NOT_K2');
  const block = await rpc('eth_getBlockByNumber', [toQuantity(number), false]);
  check(block && sameHash(block.hash, receipt.blockHash) && BigInt(block.number) === number, 'PREFIX_REORG');
  check(Array.isArray(block.transactions) && index >= 0n && index < BigInt(block.transactions.length)
    && sameHash(block.transactions[Number(index)], transactionHash), 'PREFIX_MEMBERSHIP_MISMATCH');
  const proof = { nonce: approved.nonce, transactionHash: transactionHash.toLowerCase(), blockNumber: String(number),
    blockHash: receipt.blockHash.toLowerCase(), transactionIndex: String(index), gasUsed: String(BigInt(receipt.gasUsed)),
    effectiveGasPrice: String(BigInt(receipt.effectiveGasPrice)), spentWei: '0' };
  check(BigInt(proof.effectiveGasPrice) === BigInt(tx.gasPrice), 'PREFIX_PRICE_MISMATCH');
  proof.spentWei = String(BigInt(approved.valueWei) + proofCost(proof));
  // Re-read the receipt: one inconsistent provider snapshot is never authority for a suffix.
  const again = await rpc('eth_getTransactionReceipt', [transactionHash]);
  for (const key of ['transactionHash', 'from', 'to', 'type', 'blockHash', 'blockNumber', 'transactionIndex', 'status', 'gasUsed', 'effectiveGasPrice']) {
    check(again?.[key] === receipt[key], 'PREFIX_RECEIPT_CHANGED');
  }
  check(BigInt(receipt.status) === 1n, 'REVERTED_NONCE_CONSUMED');
  return proof;
}

/** Reobserve this session at handoff; do not silently replace receipts after a reorg. */
export async function verifySessionReceipts(transactions, records, receipts, rpcInput) {
  const rpc = readonly(rpcInput);
  await requireSepolia(rpc);
  const head = BigInt(await rpc('eth_blockNumber'));
  check(records.length === transactions.length && receipts.length === transactions.length, 'INCOMPLETE_SESSION_RECEIPTS');
  for (const [index, approved] of transactions.entries()) {
    const record = records[index], receipt = receipts[index];
    check(record.status === 'CONFIRMED_K2' && sameHash(record.transactionHash, receipt.transactionHash), 'SESSION_IDENTITY_MISMATCH');
    const actual = await canonicalProof(rpc, approved, record.transactionHash, head);
    check(actual.effectiveGasPrice === record.gasPriceWei
      && sameHash(actual.blockHash, receipt.blockHash)
      && BigInt(actual.blockNumber) === BigInt(receipt.blockNumber)
      && BigInt(actual.transactionIndex) === BigInt(receipt.transactionIndex)
      && BigInt(actual.gasUsed) === BigInt(receipt.gasUsed)
      && BigInt(actual.effectiveGasPrice) === BigInt(receipt.effectiveGasPrice)
      && BigInt(receipt.status) === 1n, 'SESSION_RECEIPT_CHANGED');
  }
}

async function emptyCreates(rpc, accounts, tags) {
  for (let nonce = 6; nonce <= 10; nonce++) {
    const destination = getCreateAddress({ from: accounts.deployer, nonce });
    for (const tag of tags) {
      check(await rpc('eth_getCode', [destination, tag]) === '0x'
        && BigInt(await rpc('eth_getTransactionCount', [destination, tag])) === 0n
        && BigInt(await rpc('eth_getBalance', [destination, tag])) === 0n, 'CONDITIONAL_CREATE_NOT_EMPTY');
    }
  }
}
async function checkSnapshot(rpc, accounts, balances, k, tags) {
  for (const role of ROLES) {
    for (const tag of tags) {
      check(await rpc('eth_getCode', [accounts[role], tag]) === '0x', 'ACTOR_CODE_DRIFT');
      check(BigInt(await rpc('eth_getTransactionCount', [accounts[role], tag])) === (role === 'deployer' ? BigInt(k) : 0n), 'ACTOR_NONCE_DRIFT');
      check(BigInt(await rpc('eth_getBalance', [accounts[role], tag])) === BigInt(balances[role]), 'ACTOR_BALANCE_DRIFT');
    }
  }
  await emptyCreates(rpc, accounts, tags);
}

/** Independent public preflight, also called by the funding helper before any journal/unlock. */
export async function verifyRemainderPrefix(context, rpcInput) {
  const rpc = readonly(rpcInput), { packet, original, accounts } = context;
  await requireSepolia(rpc);
  const head = BigInt(await rpc('eth_blockNumber'));
  const originalAnchor = await rpc('eth_getBlockByNumber', [toQuantity(BigInt(original.anchor.number)), false]);
  check(sameHash(originalAnchor?.hash, original.anchor.hash)
    && BigInt(originalAnchor.number) === BigInt(original.anchor.number), 'ORIGINAL_ANCHOR_NOT_CANONICAL');
  for (const [index, embedded] of packet.canonicalPrefix.entries()) {
    const actual = await canonicalProof(rpc, original.transactions[index], embedded.transactionHash, head);
    check(equal(actual, embedded), 'FORGED_OR_CHANGED_PREFIX');
    check(BigInt(actual.blockNumber) <= BigInt(packet.anchor.number), 'PREFIX_AFTER_REMAINDER_ANCHOR');
  }
  await emptyCreates(rpc, accounts, ['latest', 'pending']);
}

/** Pure dependency-injected public reconciliation. No clock, filesystem or network is accessed implicitly. */
export async function reconcileSepoliaNativeFunding({ packetBytes, accountsBytes, publicJournalBytes,
  approvedPacketSha256, approvedAccountsSha256, approvedJournalSha256, rpc: rpcInput, now }) {
  try {
    packetBytes = copyPublicJsonBytes(packetBytes);
    accountsBytes = copyPublicJsonBytes(accountsBytes);
    publicJournalBytes = copyPublicJsonBytes(publicJournalBytes);
    const base = validateFundingPacket({ packetBytes, accountsBytes, approvedPacketSha256, approvedAccountsSha256 });
    const { packet: original, accounts } = base;
    check(sha(publicJournalBytes) === approvedJournalSha256, 'JOURNAL_SHA_MISMATCH');
    const journal = parsePublicJson(publicJournalBytes);
    fields(journal, ['format', 'status', 'deploymentSource', 'packetSha256', 'originalPacketSha256', 'accountsSha256',
      'chainId', 'confirmations', 'sender', 'validUntil', 'approvedFeeCapWei', 'approvedOutflowCapWei',
      'executionPacketRaw', 'canonicalPrefix', 'transactions']);
    check(journal.format === PUBLIC_JOURNAL_FORMAT && journal.deploymentSource === DEPLOYMENT_SOURCE
      && journal.originalPacketSha256 === approvedPacketSha256 && journal.accountsSha256 === approvedAccountsSha256
      && journal.chainId === '11155111' && journal.confirmations === '2' && getAddress(journal.sender) === accounts.deployer
      && journal.approvedFeeCapWei === String(FEE) && journal.approvedOutflowCapWei === String(CAP), 'JOURNAL_BINDING_MISMATCH');
    check(['RESERVED_BEFORE_UNLOCK', 'FAIL_STOP', 'FUNDED_K2'].includes(journal.status), 'INVALID_JOURNAL_STATUS');
    check(typeof journal.executionPacketRaw === 'string' && sha(Buffer.from(journal.executionPacketRaw)) === journal.packetSha256, 'JOURNAL_PACKET_MISMATCH');
    let previousPrefix = [];
    if (journal.packetSha256 === approvedPacketSha256) {
      check(journal.executionPacketRaw === packetBytes.toString('utf8') && equal(journal.canonicalPrefix, []), 'JOURNAL_PACKET_MISMATCH');
      check(journal.validUntil === original.validity.expiresAt, 'JOURNAL_DEADLINE_MISMATCH');
    } else {
      const previous = validateFundingRemainder({ packetBytes: Buffer.from(journal.executionPacketRaw), accountsBytes,
        approvedPacketSha256: journal.packetSha256, approvedAccountsSha256 });
      check(previous.packet.originalPacketRaw === packetBytes.toString('utf8')
        && equal(previous.packet.canonicalPrefix, journal.canonicalPrefix), 'JOURNAL_PREFIX_MISMATCH');
      check(journal.validUntil === previous.packet.validity.expiresAt, 'JOURNAL_DEADLINE_MISMATCH');
      previousPrefix = previous.packet.canonicalPrefix;
    }
    check(ROLES.every(role => original.expectedActorNonces[role].latest === '0'
      && original.expectedActorNonces[role].pending === '0'), 'BOOTSTRAP_OR_DEMO_STARTED');
    check(Array.isArray(journal.transactions) && journal.transactions.length <= 6 - previousPrefix.length, 'INVALID_PUBLIC_TRANSACTIONS');
    const identities = previousPrefix.map(proof => proof.transactionHash);
    for (const [offset, record] of journal.transactions.entries()) {
      const approved = original.transactions[previousPrefix.length + offset];
      const names = ['role', 'nonce', 'to', 'valueWei', 'gasLimit', 'gasPriceWei', 'status'];
      if (Object.hasOwn(record, 'transactionHash')) names.push('transactionHash');
      fields(record, names);
      check(record.role === approved.role && record.nonce === approved.nonce && getAddress(record.to) === getAddress(approved.to)
        && record.valueWei === approved.valueWei && record.gasLimit === String(GAS)
        && integer(record.gasPriceWei) > 0n && integer(record.gasPriceWei) <= FEE, 'JOURNAL_TRANSACTION_MISMATCH');
      // AWAITING_SIGNER can mean a signature was made just before a crash. It is not proof of no identity.
      check(Object.hasOwn(record, 'transactionHash'), 'UNKNOWN_SIGNING_STATE');
      check(['SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status)
        && hash(record.transactionHash), 'MALFORMED_SIGNED_IDENTITY');
      identities.push(record.transactionHash);
    }
    const rpc = readonly(rpcInput);
    await requireSepolia(rpc);
    const head = BigInt(await rpc('eth_blockNumber'));
    check(head >= 2n, 'INSUFFICIENT_HISTORY');
    const anchorNumber = head - 2n, tag = toQuantity(anchorNumber);
    const anchor = await rpc('eth_getBlockByNumber', [tag, false]);
    check(hash(anchor?.hash) && BigInt(anchor.number) === anchorNumber, 'INVALID_CONFIRMED_ANCHOR');
    const originalAnchor = await rpc('eth_getBlockByNumber', [toQuantity(BigInt(original.anchor.number)), false]);
    check(sameHash(originalAnchor?.hash, original.anchor.hash) && BigInt(originalAnchor.number) === BigInt(original.anchor.number)
      && anchorNumber >= BigInt(original.anchor.number), 'ORIGINAL_ANCHOR_NOT_CANONICAL');
    const prefix = [];
    for (const [index, identity] of identities.entries()) prefix.push(await canonicalProof(rpc, original.transactions[index], identity, head));
    for (const [index, previous] of previousPrefix.entries()) check(equal(prefix[index], previous), 'FORGED_OR_CHANGED_PREFIX');
    for (const [offset, record] of journal.transactions.entries()) {
      check(prefix[previousPrefix.length + offset].effectiveGasPrice === record.gasPriceWei, 'JOURNAL_SIGNED_PRICE_MISMATCH');
    }
    const k = prefix.length, { balances, spent } = snapshot(original, prefix);
    const transactions = original.transactions.slice(k);
    check(spent + total(transactions) <= CAP, 'AGGREGATE_CAP_EXCEEDED');
    check(BigInt(balances.deployer) >= total(transactions) + RESERVE, 'INSUFFICIENT_PRESERVED_RESERVE');
    await checkSnapshot(rpc, accounts, balances, k, [tag, 'latest', 'pending']);
    check(sameHash((await rpc('eth_getBlockByNumber', [tag, false]))?.hash, anchor.hash), 'ANCHOR_REORG');
    for (const [index, proof] of prefix.entries()) check(equal(await canonicalProof(rpc, original.transactions[index], proof.transactionHash,
      BigInt(await rpc('eth_blockNumber'))), proof), 'PREFIX_REORG');
    const evidence = { originalPacketSha256: approvedPacketSha256, accountsSha256: approvedAccountsSha256,
      journalSha256: approvedJournalSha256, deploymentSource: DEPLOYMENT_SOURCE, confirmedPrefixLength: k, prefixSpentWei: String(spent) };
    if (k === 6) return { status: 'COMPLETE', ...evidence, canonicalPrefix: prefix, remainder: null };
    const observedAt = typeof now === 'function' ? now() : now;
    check(Number.isSafeInteger(observedAt) && observedAt >= 0, 'EXPLICIT_RECONCILIATION_TIME_REQUIRED');
    const remainder = { format: REMAINDER_FORMAT, status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED', originalPacketRaw: packetBytes.toString('utf8'),
      originalPacketSha256: approvedPacketSha256, journalSha256: approvedJournalSha256,
      ...Object.fromEntries(['deploymentSource', 'accountsSha256', 'owner', 'chainId', 'endpoint', 'feeCapWei',
        'totalFundingOutflowCapWei', 'preserveDeployerReserveWei', 'totalCampaignReserveWei'].map(key => [key, original[key]])),
      validity: { createdAt: new Date(observedAt).toISOString(), expiresAt: new Date(observedAt + 300000).toISOString(), maxAgeSeconds: 300 },
      anchor: { number: String(anchorNumber), hash: anchor.hash }, startingNonce: String(k), canonicalPrefix: prefix,
      prefixSpentWei: String(spent), initialBalancesWei: balances,
      expectedActorNonces: Object.fromEntries(ROLES.map(role => [role, { latest: role === 'deployer' ? String(k) : '0', pending: role === 'deployer' ? String(k) : '0' }])),
      transactions, exclusiveUseAttestation: 'PENDING', offMachineBackupAcknowledgement: 'PENDING' };
    validateFundingRemainder({ packetBytes: Buffer.from(JSON.stringify(remainder)), accountsBytes,
      approvedPacketSha256: sha(Buffer.from(JSON.stringify(remainder))), approvedAccountsSha256 });
    return { status: 'REMAINDER_UNSIGNED', ...evidence, remainder };
  } catch (error) {
    const failure = safe(error);
    return { status: failure.code === 'REVERTED_NONCE_CONSUMED' ? 'BLOCKED_NEW_SCENARIO' : 'BLOCKED', error: failure.code, remainder: null };
  }
}

export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') {
      console.log('READ ONLY; human-exported sanitized PUBLIC journal only, never a private journal. Required flag/value pairs: --packet --accounts --public-journal --approve-packet-sha256 --approve-accounts-sha256 --approve-journal-sha256 --output. Pinned Sepolia PublicNode/genesis; allowlisted read methods only. NEW output is an unsigned remainder or blocked/complete report. No sign/send/resume/retry.');
      return 0;
    }
    const names = ['--packet', '--accounts', '--public-journal', '--approve-packet-sha256', '--approve-accounts-sha256', '--approve-journal-sha256', '--output'];
    check(argv.length === names.length * 2, 'EXPLICIT_PUBLIC_INPUTS_REQUIRED');
    const args = {};
    for (let index = 0; index < argv.length; index += 2) {
      check(names.includes(argv[index]) && !Object.hasOwn(args, argv[index]) && argv[index + 1], 'INVALID_CLI_OPTIONS');
      args[argv[index]] = argv[index + 1];
    }
    // Reserve output first: an existing report/packet can never be overwritten.
    check(args['--approve-accounts-sha256'] === 'edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d', 'APPROVED_PUBLIC_MAP_REQUIRED');
    const output = await open(args['--output'], 'wx', 0o600);
    try {
      const packetBytes = await readFile(args['--packet']), accountsBytes = await readFile(args['--accounts']);
      const publicJournalBytes = await readFile(args['--public-journal']);
      const { createRpc } = await import('./governance_local.mjs');
      const result = await reconcileSepoliaNativeFunding({ packetBytes, accountsBytes, publicJournalBytes,
        approvedPacketSha256: args['--approve-packet-sha256'], approvedAccountsSha256: args['--approve-accounts-sha256'],
        approvedJournalSha256: args['--approve-journal-sha256'], rpc: createRpc(ENDPOINT), now: Date.now });
      await output.writeFile(`${JSON.stringify(result.remainder ?? result, null, 2)}\n`);
      await output.sync();
      console.log(JSON.stringify({ status: result.status, output: args['--output'], ...(result.error ? { error: result.error } : {}) }));
      return result.status.startsWith('BLOCKED') ? 1 : 0;
    } finally { await output.close(); }
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', error: safe(error).code }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
