#!/usr/bin/env node
// Human-only execution entrypoint. Importing this module never reads private material or connects to RPC.
import { constants } from 'node:fs';
import { open, lstat, readFile, readlink, realpath, statfs } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Transaction, Wallet, ZeroAddress, getAddress, toQuantity } from 'ethers';
import { copyPublicJsonBytes, parsePublicJson } from './sepolia_public_json.mjs';

export const DEPLOYMENT_SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
export const ENDPOINT = 'https://ethereum-sepolia-rpc.publicnode.com';
const ACCOUNTS_SHA = 'edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d';
export const ROLES = Object.freeze(['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider']);
const ORDER = ['A', 'B', 'C', 'D', 'funding', 'caller'];
const VALUES = ['484175500000000', '308821000000000', '214547000000000', '484175500000000', '85199500000000', '461834500000000'];
const FEE = 500000000n, GAS = 248870n, OUTFLOW = 2785363000000000n;
const RESERVE = 35854554500000000n, CAMPAIGN = 38639917500000000n;
const REVIEWED = ['governance_sepolia.mjs', 'governance_local.mjs', 'governance_operations.mjs', 'receipt.mjs',
  'deploy_sepolia.mjs', 'check_roles_sepolia.mjs', 'preflight_sepolia.mjs', 'sepolia_cli.mjs', 'check_sepolia_readonly.mjs', 'smoke_lifecycle.mjs'];
const root = fileURLToPath(new URL('../', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export class FundingError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const check = (condition, code) => { if (!condition) throw new FundingError(code); };
const safeError = error => error instanceof FundingError ? error
  : new FundingError(['DUPLICATE_PUBLIC_JSON_KEY', 'INVALID_PUBLIC_JSON'].includes(error?.code)
    ? error.code : 'FUNDING_OPERATION_FAILED');
function keys(value, names, code) {
  check(value && typeof value === 'object' && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...names].sort()), code);
}
function integer(value) {
  check(typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value) && value.length <= 78
    && BigInt(value) < (1n << 256n), 'NONCANONICAL_INTEGER');
  return BigInt(value);
}
function quantity(value) {
  check(typeof value === 'string' && /^0x(?:0|[1-9a-fA-F][0-9a-fA-F]*)$/.test(value), 'UNKNOWN_RPC_QUANTITY');
  return BigInt(value);
}
function iso(value) {
  check(typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value, 'INVALID_VALIDITY');
  return Date.parse(value);
}
function address(value) {
  check(typeof value === 'string' && getAddress(value) !== ZeroAddress, 'INVALID_ADDRESS');
  return getAddress(value);
}

/** Public bytes, not reserialized objects, are bound to the explicit human approvals. */
export function validateFundingPacket({ packetBytes, accountsBytes, approvedPacketSha256, approvedAccountsSha256 }) {
  try {
    packetBytes = copyPublicJsonBytes(packetBytes);
    accountsBytes = copyPublicJsonBytes(accountsBytes);
    check(/^[0-9a-f]{64}$/.test(approvedPacketSha256) && digest(packetBytes) === approvedPacketSha256, 'PACKET_SHA_MISMATCH');
    check(/^[0-9a-f]{64}$/.test(approvedAccountsSha256) && digest(accountsBytes) === approvedAccountsSha256, 'ACCOUNTS_SHA_MISMATCH');
    const packet = parsePublicJson(packetBytes), map = parsePublicJson(accountsBytes);
    keys(map, ['format', 'chainId', 'approvedSourceCommit', 'signerOwner', 'accounts'], 'INVALID_ROLE_MAP');
    check(map.format === 'dao-budget-sepolia-accounts-v1' && map.chainId === '11155111'
      && map.approvedSourceCommit === DEPLOYMENT_SOURCE && map.signerOwner === 'dung0611', 'ROLE_MAP_BINDING_MISMATCH');
    keys(map.accounts, ROLES, 'INVALID_ROLES');
    const accounts = Object.fromEntries(ROLES.map(role => [role, address(map.accounts[role])]));
    check(new Set(Object.values(accounts).map(value => value.toLowerCase())).size === 9, 'DUPLICATE_ROLE');
    check(packet.format === 'dao-budget-sepolia-native-funding-v1'
      && packet.status === 'PROPOSED_UNSIGNED_NOT_AUTHORIZED' && packet.deploymentSource === DEPLOYMENT_SOURCE
      && packet.accountsSha256 === approvedAccountsSha256 && packet.owner === map.signerOwner
      && packet.chainId === '11155111' && packet.endpoint === ENDPOINT, 'PACKET_BINDING_MISMATCH');
    check(integer(packet.feeCapWei) === FEE && integer(packet.totalFundingOutflowCapWei) === OUTFLOW
      && integer(packet.preserveDeployerReserveWei) === RESERVE
      && integer(packet.totalCampaignReserveWei) === CAMPAIGN, 'RESERVE_OR_CAP_MISMATCH');
    keys(packet.validity, ['createdAt', 'expiresAt', 'maxAgeSeconds'], 'INVALID_VALIDITY');
    const created = iso(packet.validity.createdAt), expires = iso(packet.validity.expiresAt);
    check(packet.validity.maxAgeSeconds === 300 && expires > created && expires - created <= 300000, 'INVALID_VALIDITY');
    keys(packet.anchor, ['number', 'hash'], 'INVALID_ANCHOR');
    integer(packet.anchor.number);
    check(/^0x[0-9a-fA-F]{64}$/.test(packet.anchor.hash), 'INVALID_ANCHOR');
    check(packet.startingNonce === '0', 'INVALID_STARTING_NONCE');
    keys(packet.initialBalancesWei, ROLES, 'INVALID_BALANCES');
    keys(packet.expectedActorNonces, ROLES, 'INVALID_NONCES');
    for (const role of ROLES) {
      integer(packet.initialBalancesWei[role]);
      keys(packet.expectedActorNonces[role], ['latest', 'pending'], 'INVALID_NONCES');
      const { latest, pending } = packet.expectedActorNonces[role];
      check(integer(latest) === integer(pending), 'OUTSTANDING_ACTOR_TRANSACTION');
      check(latest === '0' && pending === '0', 'INITIAL_ACTOR_NONCE_NOT_ZERO');
    }
    check(Array.isArray(packet.transactions) && packet.transactions.length === 6, 'INVALID_TRANSACTIONS');
    let total = 0n;
    packet.transactions.forEach((transaction, index) => {
      keys(transaction, ['role', 'from', 'to', 'valueWei', 'nonce', 'gasLimit', 'gasEstimate'], 'INVALID_TRANSACTION');
      check(transaction.role === ORDER[index] && address(transaction.from) === accounts.deployer
        && address(transaction.to) === accounts[ORDER[index]] && transaction.valueWei === VALUES[index]
        && transaction.nonce === String(index) && transaction.gasLimit === String(GAS)
        && transaction.gasEstimate === '207391', 'TRANSACTION_APPROVAL_MISMATCH');
      check((integer(transaction.gasEstimate) * 120n + 99n) / 100n === integer(transaction.gasLimit), 'INVALID_GAS_HEADROOM');
      total += integer(transaction.valueWei) + GAS * FEE;
    });
    check(total === OUTFLOW && OUTFLOW + RESERVE === CAMPAIGN, 'AGGREGATE_RESERVE_MISMATCH');
    return { packet, accounts, packetSha256: approvedPacketSha256, accountsSha256: approvedAccountsSha256 };
  } catch (error) { throw safeError(error); }
}

function unexpired(packet, clock) {
  const now = clock();
  check(Number.isFinite(now) && now >= iso(packet.validity.createdAt)
    && now < iso(packet.validity.expiresAt) && now - iso(packet.validity.createdAt) <= 300000, 'PACKET_EXPIRED_OR_FUTURE');
}

async function stateGate(rpc, context, completed, clock, implementation, initial = false) {
  const { packet, accounts } = context;
  unexpired(packet, clock);
  if (context.original) {
    const { verifyRemainderPrefix } = await import('./reconcile_sepolia_native_funding.mjs');
    await verifyRemainderPrefix(context, rpc);
  }
  await implementation.requireSepolia(rpc);
  const anchor = await rpc('eth_getBlockByNumber', [toQuantity(BigInt(packet.anchor.number)), false]);
  check(anchor?.hash?.toLowerCase() === packet.anchor.hash.toLowerCase()
    && BigInt(anchor.number) === BigInt(packet.anchor.number), 'ANCHOR_NOT_CANONICAL');
  check(BigInt(await rpc('eth_blockNumber')) >= BigInt(packet.anchor.number) + 2n, 'ANCHOR_NOT_K2');
  await Promise.all(ROLES.map(async role => {
    check(await rpc('eth_getCode', [accounts[role], 'latest']) === '0x'
      && await rpc('eth_getCode', [accounts[role], 'pending']) === '0x', 'ACTOR_CODE_DRIFT');
    const expected = BigInt(packet.expectedActorNonces[role].latest) + (role === 'deployer' ? BigInt(completed) : 0n);
    const latest = BigInt(await rpc('eth_getTransactionCount', [accounts[role], 'latest']));
    const pending = BigInt(await rpc('eth_getTransactionCount', [accounts[role], 'pending']));
    check(latest === expected && pending === expected, 'ACTOR_NONCE_DRIFT');
    const balance = BigInt(await rpc('eth_getBalance', [accounts[role], 'latest']));
    const pendingBalance = BigInt(await rpc('eth_getBalance', [accounts[role], 'pending']));
    check(balance === pendingBalance, 'PENDING_BALANCE_DRIFT');
    if (role !== 'deployer' || initial) {
      const credit = packet.transactions.slice(0, completed).find(transaction => transaction.role === role)?.valueWei ?? '0';
      check(balance === BigInt(packet.initialBalancesWei[role]) + BigInt(credit), 'ACTOR_BALANCE_DRIFT');
    }
    if (role === 'deployer') {
      const remaining = packet.transactions.slice(completed).reduce((sum, tx) => sum + BigInt(tx.valueWei) + GAS * FEE, 0n);
      check(balance >= remaining + RESERVE, 'INSUFFICIENT_PRESERVED_RESERVE');
    }
  }));
}

async function gate(rpc, context, completed, clock, implementation, initial = false) {
  await stateGate(rpc, context, completed, clock, implementation, initial);
  const { packet } = context;
  const quote = quantity(await rpc('eth_gasPrice'));
  check(quote > 0n, 'FEE_CAP_EXCEEDED');
  const pending = await rpc('eth_getBlockByNumber', ['pending', false]);
  const baseFee = quantity(pending?.baseFeePerGas);
  check(baseFee >= 0n, 'FEE_CAP_EXCEEDED');
  const headroom = (baseFee * 9n + 7n) / 8n;
  const price = quote > headroom ? quote : headroom;
  check(price <= FEE, 'FEE_CAP_EXCEEDED');
  unexpired(packet, clock);
  return price;
}

async function estimate(rpc, transaction, gasPrice) {
  const request = { from: transaction.from, to: transaction.to, value: toQuantity(BigInt(transaction.valueWei)), data: '0x' };
  const current = BigInt(await rpc('eth_estimateGas', [request, 'pending']));
  check(current > 0n && (current * 120n + 99n) / 100n <= GAS, 'GAS_HEADROOM_EXCEEDED');
  const pending = await rpc('eth_getBlockByNumber', ['pending', false]);
  check(BigInt(pending.gasLimit) >= GAS, 'BLOCK_GAS_LIMIT_EXCEEDED');
  check(quantity(pending?.baseFeePerGas) <= gasPrice, 'SIGNED_PRICE_BELOW_BASE_FEE');
}

function validateSigned(raw, unsigned) {
  const decoded = Transaction.from(raw);
  check(decoded.isSigned() && decoded.type === 0 && decoded.chainId === 11155111n
    && decoded.from === unsigned.from && decoded.to === unsigned.to
    && decoded.nonce === unsigned.nonce && decoded.value === unsigned.value
    && decoded.gasLimit === unsigned.gasLimit && decoded.gasPrice === unsigned.gasPrice
    && decoded.data === '0x', 'SIGNED_TRANSACTION_MISMATCH');
}

/** Dependency-injected consumer API. reserveJournal must exclusively create a NEW durable journal.
 * loadSigner is called only after public preflight and the fsynced reservation; sign is test injection.
 * No retry/resume, transport override, fee override or confirmation override is supported.
 */
export async function fundSepoliaNative({ packetBytes, accountsBytes, approvedPacketSha256, approvedAccountsSha256,
  rpc, reserveJournal, sign, loadSigner, clock = Date.now, executionHelperSha }) {
  let persist, manifest;
  let phase = 'VALIDATING', journalReservationAttempted = false, signerLoadAttempted = false;
  let signAttempted = false, submitAttempted = false;
  let packetSha256 = null, accountsSha256 = null;
  try {
    packetBytes = copyPublicJsonBytes(packetBytes);
    accountsBytes = copyPublicJsonBytes(accountsBytes);
    packetSha256 = digest(packetBytes);
    accountsSha256 = digest(accountsBytes);
    const isRemainder = parsePublicJson(packetBytes).format === 'dao-budget-sepolia-native-funding-remainder-v1';
    const validate = isRemainder
      ? (await import('./reconcile_sepolia_native_funding.mjs')).validateFundingRemainder : validateFundingPacket;
    const context = validate({ packetBytes, accountsBytes, approvedPacketSha256, approvedAccountsSha256 });
    const implementation = await import('./governance_sepolia.mjs');
    phase = 'INITIAL_GATE';
    const initialPrice = await gate(rpc, context, 0, clock, implementation, true);
    phase = 'INITIAL_ESTIMATE';
    for (const transaction of context.packet.transactions) await estimate(rpc, transaction, initialPrice);
    unexpired(context.packet, clock);
    check(typeof reserveJournal === 'function', 'NEW_JOURNAL_REQUIRED');
    phase = 'RESERVING_JOURNAL';
    journalReservationAttempted = true;
    persist = await reserveJournal();
    manifest = { format: 'dao-budget-sepolia-native-funding-journal-v1', status: 'RESERVED_BEFORE_UNLOCK',
      deploymentSource: DEPLOYMENT_SOURCE, packetSha256: context.packetSha256, accountsSha256: context.accountsSha256,
      chainId: '11155111', confirmations: '2', transactions: [], receipts: [] };
    manifest.sender = context.accounts.deployer;
    manifest.validUntil = context.packet.validity.expiresAt;
    manifest.approvedFeeCapWei = context.packet.feeCapWei;
    manifest.approvedOutflowCapWei = context.packet.totalFundingOutflowCapWei;
    if (context.original) {
      manifest.originalPacketSha256 = context.packet.originalPacketSha256;
      manifest.executionPacketRaw = packetBytes.toString('utf8');
      manifest.canonicalPrefix = context.packet.canonicalPrefix;
      manifest.sourceJournalSha256 = context.packet.journalSha256;
    }
    await persist(manifest);
    // Reservation/fsync may cross expiry or state drift for either packet format.
    phase = 'RESERVED_GATE';
    const reservedPrice = await gate(rpc, context, 0, clock, implementation, true);
    phase = 'RESERVED_ESTIMATE';
    for (const transaction of context.packet.transactions) await estimate(rpc, transaction, reservedPrice);
    unexpired(context.packet, clock);
    phase = 'LOADING_SIGNER';
    signerLoadAttempted = true;
    const signer = loadSigner ? await loadSigner(context.accounts.deployer) : sign;
    check(typeof signer === 'function', 'SIGNER_REQUIRED');
    for (const [index, approved] of context.packet.transactions.entries()) {
      phase = 'PRE_SIGN_GATE';
      const price = await gate(rpc, context, index, clock, implementation);
      phase = 'PRE_SIGN_ESTIMATE';
      await estimate(rpc, approved, price);
      const unsigned = Object.freeze({ type: 0, chainId: 11155111n, from: context.accounts.deployer,
        to: context.accounts[approved.role], nonce: Number(approved.nonce), value: BigInt(approved.valueWei),
        gasLimit: GAS, gasPrice: price, data: '0x' });
      const record = { role: approved.role, nonce: approved.nonce, to: unsigned.to, valueWei: approved.valueWei,
        gasLimit: String(GAS), gasPriceWei: String(price), status: 'AWAITING_SIGNER' };
      manifest.transactions.push(record);
      await persist(manifest);
      unexpired(context.packet, clock);
      phase = 'SIGNING';
      signAttempted = true;
      const raw = await signer(unsigned);
      validateSigned(raw, unsigned);
      // The signed price is frozen; later gates must never replace or resend it.
      phase = 'SIGNED_GATE';
      await gate(rpc, context, index, clock, implementation);
      phase = 'SIGNED_ESTIMATE';
      await estimate(rpc, approved, unsigned.gasPrice);
      phase = 'SUBMITTING';
      submitAttempted = true;
      const hash = await implementation.submitSignedTransaction(rpc, raw, async expectedHash => {
        record.transactionHash = expectedHash;
        record.status = 'SIGNED';
        await persist(manifest);
        // Recheck after the durable write, immediately before network submission.
        phase = 'SUBMISSION_GATE';
        await gate(rpc, context, index, clock, implementation);
        phase = 'SUBMISSION_ESTIMATE';
        await estimate(rpc, approved, unsigned.gasPrice);
        unexpired(context.packet, clock);
      });
      record.status = 'SUBMITTED';
      await persist(manifest);
      phase = 'CONFIRMING';
      const receipt = await implementation.waitConfirmed(rpc, hash);
      record.status = 'CONFIRMED_K2';
      manifest.receipts.push({ ...receipt, role: approved.role });
      await persist(manifest);
    }
    phase = 'FINAL_RECONCILIATION';
    await stateGate(rpc, context, context.packet.transactions.length, clock, implementation);
    const { verifySessionReceipts } = await import('./reconcile_sepolia_native_funding.mjs');
    await verifySessionReceipts(context.packet.transactions, manifest.transactions, manifest.receipts, rpc);
    unexpired(context.packet, clock);
    manifest.status = 'FUNDED_K2';
    await persist(manifest);
    return manifest;
  } catch (error) {
    const failure = safeError(error);
    failure.failureEvidence = Object.freeze({
      format: 'dao-budget-sepolia-native-funding-failure-v1',
      executionHelperSha: typeof executionHelperSha === 'string' && /^[0-9a-f]{40}$/.test(executionHelperSha) ? executionHelperSha : null,
      deploymentSource: DEPLOYMENT_SOURCE, packetSha256, accountsSha256, phase, errorCode: failure.code,
      journalReservationAttempted, signerLoadAttempted, signAttempted, submitAttempted,
    });
    if (persist && manifest) {
      manifest.status = 'FAIL_STOP';
      manifest.failure = failure.code;
      try { await persist(manifest); } catch { /* Keep the last durable signed identity; never resend. */ }
    }
    throw failure;
  }
}

async function verifyToolkit(head) {
  check(/^[0-9a-f]{40}$/.test(head), 'INVALID_TOOLKIT_HEAD');
  const git = args => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  check(git(['rev-parse', 'HEAD']).toString().trim() === head, 'TOOLKIT_HEAD_MISMATCH');
  git(['diff', '--quiet', 'HEAD', '--']);
  git(['ls-files', '--error-unmatch', 'scripts/fund_sepolia_native.mjs']);
  for (const module of REVIEWED) {
    check(git(['show', `${DEPLOYMENT_SOURCE}:scripts/${module}`]).equals(await readFile(join(root, 'scripts', module))), 'REVIEWED_SOURCE_MISMATCH');
  }
}

async function privateParent(path) {
  check(process.platform === 'linux' && isAbsolute(path) && resolve(path) === path
    && await realpath(dirname(path)) === dirname(path) && !/^\/mnt\/[a-z](?:\/|$)/i.test(path), 'UNSAFE_PRIVATE_PATH');
  let current = parse(path).root;
  for (const component of dirname(path).slice(current.length).split('/').filter(Boolean)) {
    current = join(current, component);
    const info = await lstat(current);
    check(info.isDirectory() && !info.isSymbolicLink(), 'UNSAFE_KEYSTORE_PATH');
    // Traversal ancestors need not be private; the containing directory must be owned0700.
    check(info.uid === 0 || info.uid === process.getuid(), 'UNSAFE_DIRECTORY_OWNER');
    check((info.mode & 0o022) === 0 || (info.uid === 0 && (info.mode & 0o1000) !== 0), 'UNSAFE_DIRECTORY_PERMISSIONS');
    try { await lstat(join(current, '.git')); throw new FundingError('KEYSTORE_INSIDE_CHECKOUT'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const parent = await lstat(dirname(path));
  check(parent.uid === process.getuid() && (parent.mode & 0o7777) === 0o700, 'PRIVATE_DIRECTORY_REQUIRED');
  check([0xef53, 0x01021994, 0x794c7630, 0x9123683e, 0x58465342].includes(Number((await statfs(dirname(path))).type) >>> 0), 'UNSUPPORTED_FILESYSTEM');
}

/** Public forensic metadata still needs a durable private, non-replaceable journal parent. */
export async function reserveFundingJournal(path, evidence = {}) {
  await privateParent(path);
  const { journal } = await import('./sepolia_cli.mjs');
  const persist = await journal(path);
  return value => persist({ ...value, ...evidence });
}

async function privateKeystore(path, expectedAddress) {
  await privateParent(path);
  check(await realpath(path) === path, 'UNSAFE_KEYSTORE_PATH');
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let text;
  try {
    const info = await handle.stat();
    check(info.isFile() && info.nlink === 1 && info.uid === process.getuid()
      && (info.mode & 0o7777) === 0o600 && info.size > 0 && info.size <= 1024 * 1024, 'PRIVATE_FILE_REQUIRED');
    text = await handle.readFile('utf8');
  } finally { await handle.close(); }
  const store = JSON.parse(text), crypto = store.crypto ?? store.Crypto, k = crypto?.kdfparams;
  // ethers selects the first case-insensitive field; do not bound a different KDF.
  for (const object of [store, crypto, crypto?.cipherparams, k]) {
    check(object && typeof object === 'object' && !Array.isArray(object), 'INVALID_KEYSTORE_CRYPTO');
    const names = Object.keys(object).map(name => name.toLowerCase());
    check(new Set(names).size === names.length, 'AMBIGUOUS_KEYSTORE_FIELDS');
  }
  check(store.version === 3 && typeof store.address === 'string' && /^[0-9a-f]{40}$/.test(store.address)
    && address(`0x${store.address}`) === expectedAddress && !('privateKey' in store) && !('mnemonic' in store), 'KEYSTORE_ADDRESS_MISMATCH');
  check(crypto?.cipher === 'aes-128-ctr' && /^[0-9a-f]{64}$/i.test(crypto.ciphertext)
    && /^[0-9a-f]{64}$/i.test(crypto.mac) && /^[0-9a-f]{32}$/i.test(crypto.cipherparams?.iv)
    && typeof k?.salt === 'string' && /^[0-9a-f]{32,128}$/i.test(k.salt) && k.salt.length % 2 === 0, 'INVALID_KEYSTORE_CRYPTO');
  const scrypt = crypto.kdf === 'scrypt' && Number.isSafeInteger(k?.n) && k.n >= 2 && k.n <= 1048576
    && (BigInt(k.n) & BigInt(k.n - 1)) === 0n && Number.isSafeInteger(k.r) && k.r >= 1 && k.r <= 32
    && Number.isSafeInteger(k.p) && k.p >= 1 && k.p <= 16 && k.dklen === 32 && 128 * k.n * k.r <= 512 * 1024 * 1024;
  const pbkdf2 = crypto.kdf === 'pbkdf2' && Number.isSafeInteger(k?.c) && k.c >= 1 && k.c <= 10000000
    && k.prf === 'hmac-sha256' && k.dklen === 32;
  check(scrypt || pbkdf2, 'UNSUPPORTED_KDF');
  const passwordPipe = await open('/proc/self/fd/3', constants.O_RDONLY | constants.O_NONBLOCK);
  let password;
  try {
    check((await passwordPipe.stat()).isFIFO() && /^pipe:\[\d+\]$/.test(await readlink('/proc/self/fd/3')), 'ANONYMOUS_PASSWORD_PIPE_REQUIRED');
    const chunks = [];
    let size = 0;
    const deadline = Date.now() + 30000;
    for (;;) {
      check(Date.now() < deadline, 'PASSWORD_PIPE_TIMEOUT');
      const buffer = Buffer.alloc(1024);
      let bytesRead;
      try { ({ bytesRead } = await passwordPipe.read(buffer, 0, buffer.length, null)); }
      catch (error) {
        if (error.code === 'EAGAIN') { await new Promise(resolve => setTimeout(resolve, 10)); continue; }
        throw error;
      }
      if (!bytesRead) break;
      size += bytesRead;
      check(size <= 4096, 'PASSWORD_PIPE_TOO_LARGE');
      chunks.push(buffer.subarray(0, bytesRead));
    }
    const bytes = Buffer.concat(chunks);
    password = bytes.toString('utf8').replace(/\r?\n$/, '');
    bytes.fill(0);
    for (const chunk of chunks) chunk.fill(0);
    check(password.length > 0 && !/[\r\n\u0000]/.test(password), 'INVALID_PASSWORD_PIPE');
    const wallet = await Wallet.fromEncryptedJson(text, password);
    check(wallet.address === expectedAddress, 'UNLOCKED_ADDRESS_MISMATCH');
    return async ({ from, ...unsigned }) => {
      check(from === wallet.address, 'SIGNER_ADDRESS_MISMATCH');
      return wallet.signTransaction(unsigned);
    };
  } finally { password = undefined; text = undefined; await passwordPipe.close(); }
}

/** Human-only secret boundary; exported for isolated synthetic-keystore regression. No RPC. */
export async function loadFundingSigner(path, expectedAddress) {
  try { return await privateKeystore(path, expectedAddress); }
  catch (error) { throw safeError(error); }
}

export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') {
      console.log('HUMAN ONLY; no authority supplied by this command. Password: anonymous pipe FD3. Required flag/value pairs: --packet --accounts --deployer-keystore --output --approve-chain --approve-source --approve-packet-sha256 --approve-accounts-sha256 --approve-toolkit-head --approve-fee-cap-wei --approve-outflow-cap-wei --approve-valid-until --authorization-ref --attest-exclusive-use --acknowledge-off-machine-backup. Both attestations must be CONFIRMED_BY_OWNER. --packet accepts the original six-transfer format or a separately approved unsigned remainder; gross approval remains exactly 2785363000000000. A remainder needs its own SHA/deadline/authority/toolkit HEAD and NEW journal; embedded canonical prefix is independently reverified before private access. Stale packets, existing journals and drift stop; no automatic retry/resume.');
      return 0;
    }
    // Parsing locally ensures even the reviewed CLI module is checked before use.
    const names = ['--packet', '--accounts', '--deployer-keystore', '--output', '--approve-chain', '--approve-source',
      '--approve-packet-sha256', '--approve-accounts-sha256', '--approve-toolkit-head', '--approve-fee-cap-wei',
      '--approve-outflow-cap-wei', '--approve-valid-until', '--authorization-ref',
      '--attest-exclusive-use', '--acknowledge-off-machine-backup'];
    check(argv.length === names.length * 2, 'EXPLICIT_HUMAN_APPROVALS_REQUIRED');
    const args = {};
    for (let index = 0; index < argv.length; index += 2) {
      check(names.includes(argv[index]) && !Object.hasOwn(args, argv[index]) && argv[index + 1], 'INVALID_CLI_OPTIONS');
      args[argv[index]] = argv[index + 1];
    }
    check(args['--approve-chain'] === '11155111' && args['--approve-source'] === DEPLOYMENT_SOURCE
      && args['--approve-fee-cap-wei'] === String(FEE) && args['--approve-outflow-cap-wei'] === String(OUTFLOW), 'APPROVAL_BINDING_MISMATCH');
    check(args['--authorization-ref'].trim() === args['--authorization-ref'] && args['--authorization-ref'].length <= 512
      && args['--authorization-ref'].length > 0 && !/[\u0000-\u001f\u007f]/.test(args['--authorization-ref']), 'PUBLIC_AUTHORIZATION_REF_REQUIRED');
    check(args['--attest-exclusive-use'] === 'CONFIRMED_BY_OWNER', 'EXCLUSIVE_USE_ATTESTATION_REQUIRED');
    check(args['--acknowledge-off-machine-backup'] === 'CONFIRMED_BY_OWNER', 'OFF_MACHINE_BACKUP_ACKNOWLEDGEMENT_REQUIRED');
    check(args['--approve-accounts-sha256'] === ACCOUNTS_SHA, 'APPROVED_PUBLIC_MAP_REQUIRED');
    await verifyToolkit(args['--approve-toolkit-head']);
    const packetBytes = await readFile(args['--packet']), accountsBytes = await readFile(args['--accounts']);
    const input = { packetBytes, accountsBytes, approvedPacketSha256: args['--approve-packet-sha256'],
      approvedAccountsSha256: args['--approve-accounts-sha256'] };
    const validate = parsePublicJson(packetBytes).format === 'dao-budget-sepolia-native-funding-remainder-v1'
      ? (await import('./reconcile_sepolia_native_funding.mjs')).validateFundingRemainder : validateFundingPacket;
    const { packet } = validate(input);
    check(args['--approve-valid-until'] === packet.validity.expiresAt, 'VALID_UNTIL_APPROVAL_MISMATCH');
    const { createRpc } = await import('./governance_local.mjs');
    const result = await fundSepoliaNative({ ...input, executionHelperSha: args['--approve-toolkit-head'], rpc: createRpc(ENDPOINT),
      reserveJournal: () => reserveFundingJournal(args['--output'], {
        toolkitHead: args['--approve-toolkit-head'], authorizationRef: args['--authorization-ref'],
        exclusiveUseAttestation: args['--attest-exclusive-use'], offMachineBackupAcknowledgement: args['--acknowledge-off-machine-backup'],
      }), loadSigner: expectedAddress => loadFundingSigner(args['--deployer-keystore'], expectedAddress) });
    console.log(JSON.stringify({ status: result.status, journal: args['--output'], confirmedTransfers: result.receipts.length }));
    return 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'FAIL_STOP', error: safeError(error).code,
      failureEvidence: error instanceof FundingError ? error.failureEvidence ?? null : null,
      recovery: 'Preserve the journal and chain; never rerun, retry, or resend automatically. Human reconciliation required.' }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
