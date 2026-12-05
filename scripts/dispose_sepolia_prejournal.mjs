#!/usr/bin/env node
// Public-only review records. Never clears a guard, emits a funding packet or grants execution authority.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, readdir, realpath, lstat, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCreateAddress, toQuantity } from 'ethers';
import { DEPLOYMENT_SOURCE, ENDPOINT, validateFundingPacket } from './fund_sepolia_native.mjs';
import { requireSepolia } from './governance_sepolia.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

export const DISPOSITION_FORMAT = 'dao-budget-sepolia-prejournal-disposition-v1';
export const OWNER_ACK_FORMAT = 'dao-budget-sepolia-prejournal-owner-ack-v1';
const LINK_FORMAT = 'dao-budget-sepolia-prejournal-link-v1';
const MAP_SHA = 'edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const validHead = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const METHODS = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber',
  'eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']);
const CAPS = Object.freeze({ feeCapWei: '500000000', gasLimit: '248870', ttlSeconds: 300,
  confirmations: '2', cumulativeOutflowCapWei: '2785363000000000', preserveDeployerReserveWei: '35854554500000000' });
const BINDINGS = ['packet', 'accounts', 'attempt', 'authority', 'failure', 'evidence'];
const ATTESTATIONS = ['exclusiveUse', 'correctOutputAndNoDeletion', 'noOtherSigningOrSubmission',
  'completeFailureEvidence', 'authorityScopeVerified'];
class DispositionError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function check(ok, code) { if (!ok) throw new DispositionError(code); }
function fields(value, names, code) {
  check(value && typeof value === 'object' && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...names].sort()), code);
}
function json(bytes) {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 4 * 1024 * 1024, 'INVALID_PUBLIC_BYTES');
  try { return parsePublicJson(bytes); }
  catch (error) { throw new DispositionError(error.code === 'DUPLICATE_PUBLIC_JSON_KEY' ? error.code : 'INVALID_PUBLIC_JSON'); }
}
function quantity(value) {
  check(typeof value === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value), 'UNKNOWN_RPC_QUANTITY');
  return BigInt(value);
}
function iso(value) {
  check(typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value, 'INVALID_ACK_VALIDITY');
  return Date.parse(value);
}
function ackCurrent(ack, now) {
  const created = iso(ack.validity.createdAt), expires = iso(ack.validity.expiresAt);
  check(ack.validity.maxAgeSeconds === 300 && expires - created === 300000, 'INVALID_ACK_VALIDITY');
  const time = now();
  check(Number.isFinite(time) && time >= created && time < expires, 'ACK_EXPIRED_OR_FUTURE');
}
function authorityLine(text, prefix, value) {
  const matches = text.split('\n').filter(line => line.startsWith(prefix));
  check(matches.length === 1 && matches[0] === prefix + value, 'AUTHORITY_BINDING_MISMATCH');
}
function context(input) {
  const { ownerAckBytes, approvedOwnerAckSha256 } = input;
  check(validHash(approvedOwnerAckSha256) && sha(ownerAckBytes) === approvedOwnerAckSha256, 'OWNER_ACK_SHA_MISMATCH');
  // Scan every interpreted public JSON document before any schema or observation.
  const documents = Object.fromEntries(['ownerAck', 'packet', 'accounts', 'attempt', 'failure']
    .map(name => [name, json(input[`${name}Bytes`])]));
  const ack = documents.ownerAck;
  fields(ack, ['format', 'owner', 'deploymentSource', 'executionHelperSha', 'hashes', 'attestations', 'validity', 'scope'], 'INVALID_OWNER_ACK');
  check(ack.format === OWNER_ACK_FORMAT && ack.owner === 'dung0611'
    && ack.deploymentSource === DEPLOYMENT_SOURCE && validHead(ack.executionHelperSha)
    && ack.scope === 'READ_ONLY_DISPOSITION_NO_SPENDING_AUTHORITY', 'OWNER_ACK_BINDING_MISMATCH');
  fields(ack.hashes, BINDINGS, 'INVALID_ACK_HASHES');
  fields(ack.attestations, ATTESTATIONS, 'INVALID_OWNER_ATTESTATIONS');
  fields(ack.validity, ['createdAt', 'expiresAt', 'maxAgeSeconds'], 'INVALID_ACK_VALIDITY');
  for (const name of ATTESTATIONS) check(['PENDING', 'CONFIRMED_BY_OWNER'].includes(ack.attestations[name]), 'INVALID_OWNER_ATTESTATIONS');
  const hashes = {};
  for (const name of BINDINGS) {
    const bytes = input[`${name}Bytes`];
    check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 4 * 1024 * 1024, 'INVALID_PUBLIC_BYTES');
    hashes[name] = sha(bytes);
    check(validHash(ack.hashes[name]) && hashes[name] === ack.hashes[name], 'PUBLIC_BINDING_SHA_MISMATCH');
  }
  hashes.ownerAck = approvedOwnerAckSha256;
  const { packet, accounts } = validateFundingPacket({ packetBytes: input.packetBytes, accountsBytes: input.accountsBytes,
    approvedPacketSha256: hashes.packet, approvedAccountsSha256: hashes.accounts });
  const attempt = documents.attempt;
  fields(attempt, ['status', 'authorizationRef', 'packetSha256', 'expiresAt', 'recordedAt'], 'INVALID_ATTEMPT');
  check(attempt.status === 'ATTEMPT_MAY_START_NO_RERUN' && attempt.packetSha256 === hashes.packet
    && attempt.expiresAt === packet.validity.expiresAt && typeof attempt.authorizationRef === 'string'
    && attempt.authorizationRef.trim().length > 0 && attempt.authorizationRef.length <= 512, 'ATTEMPT_BINDING_MISMATCH');
  const recorded = iso(attempt.recordedAt);
  check(recorded >= iso(packet.validity.createdAt) && recorded < iso(packet.validity.expiresAt), 'ATTEMPT_OUTSIDE_ORIGINAL_VALIDITY');
  const authority = input.authorityBytes.toString('utf8');
  // Accept the existing human-wrapper authority labels; unknown/duplicate labels fail closed.
  for (const [prefix, value] of [
    ['Helper SHA: ', ack.executionHelperSha], ['Deployment preparation source: ', DEPLOYMENT_SOURCE],
    ['Accounts raw SHA256: ', hashes.accounts], ['Packet raw SHA256: ', hashes.packet],
    ['ExpiresAt (exact, no extension): ', packet.validity.expiresAt], ['ChainId: ', '11155111'],
    ['RPC: ', ENDPOINT], ['Sender: ', accounts.deployer],
    ['CUMULATIVE gross outflow cap wei: ', `${CAPS.cumulativeOutflowCapWei}.`],
  ]) {
    // Both published human text forms bind the same cap; never rewrite historical authority bytes.
    if (prefix.startsWith('CUMULATIVE')) {
      const lines = authority.split('\n').filter(line => line.startsWith(prefix));
      const allowed = [`${prefix}${CAPS.cumulativeOutflowCapWei}.`,
        `${prefix}${CAPS.cumulativeOutflowCapWei}; values + actual fees; no reset per invocation.`];
      check(lines.length === 1 && allowed.includes(lines[0]), 'AUTHORITY_BINDING_MISMATCH');
    } else authorityLine(authority, prefix, value);
  }
  const rows = authority.split('\n').filter(line => /^\d+ \| /.test(line));
  check(rows.length === 6 && rows.every((line, index) => {
    const tx = packet.transactions[index];
    return line === [tx.nonce, tx.role, accounts.deployer, accounts[tx.role], tx.valueWei,
      tx.gasLimit, tx.gasEstimate, packet.feeCapWei].join(' | ');
  }), 'AUTHORITY_TRANSACTION_MISMATCH');
  return { ack, packet, accounts, hashes, failure: documents.failure };
}
function initialFailure(context) {
  const report = context.failure;
  try {
    fields(report, ['status', 'error', 'failureEvidence', 'recovery'], 'INVALID_RUNTIME_FAILURE');
    check(report.status === 'FAIL_STOP' && /^[A-Z][A-Z0-9_]{0,95}$/.test(report.error)
      && typeof report.recovery === 'string', 'INVALID_RUNTIME_FAILURE');
    const e = report.failureEvidence;
    fields(e, ['format', 'executionHelperSha', 'deploymentSource', 'packetSha256', 'accountsSha256', 'phase',
      'errorCode', 'journalReservationAttempted', 'signerLoadAttempted', 'signAttempted', 'submitAttempted'], 'INVALID_RUNTIME_FAILURE');
    check(e.format === 'dao-budget-sepolia-native-funding-failure-v1'
      && e.executionHelperSha === context.ack.executionHelperSha && e.deploymentSource === DEPLOYMENT_SOURCE
      && e.packetSha256 === context.hashes.packet && e.accountsSha256 === context.hashes.accounts
      && e.errorCode === report.error && ['INITIAL_GATE', 'INITIAL_ESTIMATE'].includes(e.phase), 'UNPROVEN_INITIAL_PHASE');
    for (const name of ['journalReservationAttempted', 'signerLoadAttempted', 'signAttempted', 'submitAttempted']) {
      check(e[name] === false, 'EXECUTION_CAPABILITY_MAY_HAVE_BEEN_REACHED');
    }
    return true;
  } catch { return false; }
}

/** Public claims + independent read-only state observations; NEVER a no-send certificate or a retry permit. */
export async function assessPrejournalFailure(input) {
  const c = context(input); // Bad identity bindings are not eligible to enter this attempt's ledger.
  const now = input.now ?? Date.now;
  const record = { format: DISPOSITION_FORMAT, status: 'BLOCKED', reasonCode: 'UNASSESSED',
    deploymentSource: DEPLOYMENT_SOURCE, executionHelperSha: c.ack.executionHelperSha,
    hashes: c.hashes, caps: { ...CAPS }, originalValidity: { ...c.packet.validity },
    guardDisposition: 'PRESERVE_BLOCKED', canRetry: false, canSign: false, canSend: false,
    fundingAuthorityGranted: false, ownerAttestations: { ...c.ack.attestations }, observations: null };
  try {
    ackCurrent(c.ack, now);
    check(ATTESTATIONS.every(name => c.ack.attestations[name] === 'CONFIRMED_BY_OWNER'), 'OWNER_ACK_PENDING');
    check(initialFailure(c), 'INITIAL_PHASE_NOT_PROVEN');
    const rpc = async (method, params = []) => {
      check(METHODS.has(method), 'READ_ONLY_METHOD_REQUIRED');
      return input.rpc(method, params);
    };
    await requireSepolia(rpc);
    const head = quantity(await rpc('eth_blockNumber'));
    check(head >= 2n && head >= BigInt(c.packet.anchor.number) + 2n, 'INSUFFICIENT_CONFIRMED_HISTORY');
    const original = await rpc('eth_getBlockByNumber', [toQuantity(BigInt(c.packet.anchor.number)), false]);
    check(original?.hash?.toLowerCase() === c.packet.anchor.hash.toLowerCase(), 'ORIGINAL_ANCHOR_CHANGED');
    const number = head - 2n, tag = toQuantity(number);
    const header = await rpc('eth_getBlockByNumber', [tag, false]);
    check(header && quantity(header.number) === number && /^0x[0-9a-f]{64}$/i.test(header.hash), 'UNKNOWN_CONFIRMED_HEADER');
    const snapshots = [];
    for (const [role, address] of Object.entries(c.accounts)) {
      for (const block of [tag, 'latest', 'pending']) {
        const nonce = quantity(await rpc('eth_getTransactionCount', [address, block]));
        const balance = quantity(await rpc('eth_getBalance', [address, block]));
        const code = await rpc('eth_getCode', [address, block]);
        check(nonce === 0n && balance === BigInt(c.packet.initialBalancesWei[role]) && code === '0x', 'ACTOR_STATE_DRIFT_OR_PENDING');
        snapshots.push({ role, address, block, nonce: String(nonce), balanceWei: String(balance), code });
      }
    }
    for (let nonce = 6; nonce <= 10; nonce++) {
      const address = getCreateAddress({ from: c.accounts.deployer, nonce });
      for (const block of [tag, 'latest', 'pending']) {
        check(await rpc('eth_getCode', [address, block]) === '0x'
          && quantity(await rpc('eth_getTransactionCount', [address, block])) === 0n
          && quantity(await rpc('eth_getBalance', [address, block])) === 0n, 'CONDITIONAL_CREATE_DRIFT');
      }
    }
    const reobserved = await rpc('eth_getBlockByNumber', [tag, false]);
    check(reobserved?.hash === header.hash, 'CONFIRMED_ANCHOR_CHANGED');
    ackCurrent(c.ack, now);
    record.observations = { anchor: { number: String(number), hash: header.hash }, snapshots,
      conditionalCreateNonces: [6, 7, 8, 9, 10], observedAt: new Date(now()).toISOString(),
      limits: 'Provider views, not atomic state or complete mempool; runtime claims and owner attestations are trusted, not cryptographic no-sign/no-send proof.' };
    record.status = 'REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED';
    record.reasonCode = 'INITIAL_PHASE_AND_PROVIDER_STATE_CONSISTENT';
  } catch (error) {
    record.reasonCode = error instanceof DispositionError ? error.code : 'UNKNOWN_PUBLIC_OBSERVATION';
  }
  return record;
}
function validRecord(record) {
  fields(record, ['format', 'status', 'reasonCode', 'deploymentSource', 'executionHelperSha', 'hashes', 'caps',
    'originalValidity', 'guardDisposition', 'canRetry', 'canSign', 'canSend', 'fundingAuthorityGranted', 'ownerAttestations', 'observations'], 'INVALID_DISPOSITION_RECORD');
  check(record.format === DISPOSITION_FORMAT && record.deploymentSource === DEPLOYMENT_SOURCE && validHead(record.executionHelperSha)
    && ['BLOCKED', 'REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED'].includes(record.status)
    && record.guardDisposition === 'PRESERVE_BLOCKED' && record.canRetry === false && record.canSign === false
    && record.canSend === false && record.fundingAuthorityGranted === false, 'DISPOSITION_CANNOT_GRANT_AUTHORITY');
  fields(record.hashes, [...BINDINGS, 'ownerAck'], 'INVALID_DISPOSITION_BINDINGS');
  check(Object.values(record.hashes).every(validHash), 'INVALID_DISPOSITION_BINDINGS');
  fields(record.caps, Object.keys(CAPS), 'DISPOSITION_CANNOT_RESET_CAPS');
  check(Object.entries(CAPS).every(([key, value]) => record.caps[key] === value), 'DISPOSITION_CANNOT_RESET_CAPS');
}
function sameCase(previous, record) {
  check(previous.deploymentSource === record.deploymentSource && previous.executionHelperSha === record.executionHelperSha
    && BINDINGS.every(name => previous.hashes[name] === record.hashes[name])
    && JSON.stringify(previous.originalValidity) === JSON.stringify(record.originalValidity), 'LEDGER_CASE_CHANGED');
}
async function readRegular(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    check(info.isFile() && info.nlink === 1, 'LEDGER_REGULAR_UNLINKED_FILE_REQUIRED');
    return await handle.readFile();
  }
  finally { await handle.close(); }
}

/** All caller-declared public inputs are mandatory; resolve aliases before any mkdir/write. */
async function readLedgerInputs(directory, paths, expectedHashes) {
  fields(paths, [...BINDINGS, 'ownerAck'], 'PUBLIC_INPUT_PATHS_REQUIRED');
  const input = {}, parents = [];
  for (const [name, value] of Object.entries(paths)) {
    check(typeof value === 'string' && value.length > 0, 'PUBLIC_INPUT_PATH_REQUIRED');
    const path = resolve(value);
    check(await realpath(path) === path, 'INPUT_SYMLINK_REFUSED');
    const parent = dirname(path), identity = await stat(parent, { bigint: true });
    check(identity.isDirectory(), 'INPUT_DIRECTORY_REQUIRED');
    parents.push({ path: parent, dev: identity.dev, ino: identity.ino });
    const bytes = await readRegular(path);
    if (expectedHashes) check(sha(bytes) === expectedHashes[name], 'PUBLIC_INPUT_CHANGED_BEFORE_APPEND');
    input[`${name}Bytes`] = bytes;
  }
  let ancestor = resolve(directory);
  try {
    const info = await lstat(ancestor);
    check(!info.isSymbolicLink(), 'LEDGER_SYMLINK_REFUSED');
    check(info.isDirectory(), 'LEDGER_DIRECTORY_REQUIRED');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    ancestor = dirname(ancestor);
  }
  for (;;) {
    check(await realpath(ancestor) === ancestor, 'LEDGER_SYMLINK_REFUSED');
    const identity = await stat(ancestor, { bigint: true });
    check(identity.isDirectory(), 'LEDGER_DIRECTORY_REQUIRED');
    check(!parents.some(parent => parent.path === ancestor ||
      (parent.dev === identity.dev && parent.ino === identity.ino)), 'LEDGER_MUST_NOT_TOUCH_INPUT_DIRECTORIES');
    const next = dirname(ancestor);
    if (next === ancestor) break;
    ancestor = next;
  }
  for (const name of ['ownerAck', 'packet', 'accounts', 'attempt', 'failure']) json(input[`${name}Bytes`]);
  return input;
}
/** Atomic exclusive sequence slots. No HEAD replacement, guard write, journal fabrication or actionable suffix. */
export async function appendDisposition(directory, record, inputPaths) {
  let snapshot;
  try { snapshot = structuredClone(record); }
  catch { throw new DispositionError('INVALID_DISPOSITION_SNAPSHOT'); }
  validRecord(snapshot);
  directory = resolve(directory);
  await readLedgerInputs(directory, inputPaths, snapshot.hashes);
  try { await mkdir(directory, { mode: 0o755 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  check(await realpath(directory) === directory, 'LEDGER_SYMLINK_REFUSED');
  const names = (await readdir(directory)).sort();
  check(names.every((name, index) => name === `${String(index + 1).padStart(6, '0')}.json`), 'LEDGER_GAP_OR_UNEXPECTED_ENTRY');
  let previousHash = snapshot.hashes.attempt;
  for (let index = 0; index < names.length; index++) {
    const bytes = await readRegular(join(directory, names[index])), link = json(bytes);
    fields(link, ['format', 'sequence', 'attemptSha256', 'previousRecordSha256', 'disposition'], 'INVALID_LEDGER_LINK');
    validRecord(link.disposition); sameCase(link.disposition, snapshot);
    check(link.format === LINK_FORMAT && link.sequence === index + 1 && link.attemptSha256 === snapshot.hashes.attempt
      && link.previousRecordSha256 === previousHash, 'BROKEN_LEDGER_LINK');
    previousHash = sha(bytes);
  }
  check(names.length < 999999, 'LEDGER_SEQUENCE_EXHAUSTED');
  const sequence = names.length + 1, path = join(directory, `${String(sequence).padStart(6, '0')}.json`);
  const bytes = Buffer.from(JSON.stringify({ format: LINK_FORMAT, sequence, attemptSha256: snapshot.hashes.attempt,
    previousRecordSha256: previousHash, disposition: snapshot }, null, 2) + '\n');
  const handle = await open(path, 'wx', 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
  const parent = await open(directory, 'r');
  try { await parent.sync(); } finally { await parent.close(); }
  const containing = await open(dirname(directory), 'r');
  try { await containing.sync(); } finally { await containing.close(); }
  return { path, sha256: sha(bytes), sequence };
}
const help = 'PUBLIC READ-ONLY REVIEW ONLY; never an execution journal/retry/spending grant. Required pairs: --packet --accounts --attempt --authority --failure --evidence --owner-ack --approve-owner-ack-sha256 --ledger. Existing attempt/packet/evidence are never changed. Ledger must be outside all input directories. RPC pinned to Sepolia PublicNode; no signing/send/refresh.';
export async function main(argv) {
  if (argv.length === 1 && argv[0] === '--help') { console.log(help); return 0; }
  try {
    check(process.versions.node === '24.15.0', 'PINNED_NODE_REQUIRED');
    const names = ['--packet', '--accounts', '--attempt', '--authority', '--failure', '--evidence', '--owner-ack', '--approve-owner-ack-sha256', '--ledger'];
    check(argv.length === names.length * 2, 'EXPLICIT_PUBLIC_INPUTS_REQUIRED');
    const args = {};
    for (let i = 0; i < argv.length; i += 2) {
      check(names.includes(argv[i]) && !Object.hasOwn(args, argv[i]) && argv[i + 1], 'INVALID_CLI_OPTIONS');
      args[argv[i]] = argv[i + 1];
    }
    const ledger = resolve(args['--ledger']);
    const inputPaths = Object.fromEntries([...BINDINGS, 'ownerAck'].map(name =>
      [name, resolve(args[name === 'ownerAck' ? '--owner-ack' : `--${name}`])]));
    const input = await readLedgerInputs(ledger, inputPaths);
    check(sha(input.accountsBytes) === MAP_SHA, 'PINNED_ACCOUNTS_REQUIRED');
    input.approvedOwnerAckSha256 = args['--approve-owner-ack-sha256'];
    let id = 0;
    input.rpc = async (method, params = []) => {
      check(METHODS.has(method), 'READ_ONLY_METHOD_REQUIRED');
      const request = { jsonrpc: '2.0', id: ++id, method, params };
      const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request), redirect: 'error', signal: AbortSignal.timeout(15000) });
      const payload = json(Buffer.from(await response.arrayBuffer()));
      check(response.status === 200 && payload.id === request.id && payload.jsonrpc === '2.0'
        && !payload.error && Object.hasOwn(payload, 'result'), 'UNKNOWN_PUBLIC_OBSERVATION');
      return payload.result;
    };
    const record = await assessPrejournalFailure(input), link = await appendDisposition(ledger, record, inputPaths);
    console.log(JSON.stringify({ ...link, status: record.status, reasonCode: record.reasonCode, canRetry: false, fundingAuthorityGranted: false }));
    return record.status === 'BLOCKED' ? 2 : 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', error: error instanceof DispositionError ? error.code : 'DISPOSITION_FAILED', canRetry: false, fundingAuthorityGranted: false }));
    return 2;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
