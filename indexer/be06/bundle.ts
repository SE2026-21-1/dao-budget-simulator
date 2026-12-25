import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, readFile, readdir, realpath, type FileHandle } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Interface } from 'ethers';
import { IndexerError } from '../errors.js';

const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const GENESIS = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const SPECS = {
  GOV: ['GovernanceToken', 'sc02-governance-token-v1'], BUD: ['BudgetToken', 'oz-5.4.0-erc20'],
  Treasury: ['Treasury', 'sc01-itreasury-v1'], Timelock: ['TimelockController', 'oz-5.4.0-timelock'],
  Governor: ['BudgetGovernor', 'oz-5.4.0-governor'],
} as const;
const ABI_NAMES = Object.keys(SPECS) as (keyof typeof SPECS)[];
const OUTPUTS = ['manifest.json', 'proof.json', 'provenance.json', ...ABI_NAMES.map(key => `abi/${key}.json`)];
const FOUNDRY_OUTPUTS = ['manifest.json', 'provenance.json', ...ABI_NAMES.map(key => `abi/${key}.json`)];
const LEGACY_DIR_MEMBERS = ['abi', 'complete.json', 'manifest.json', 'proof.json', 'provenance.json'];
const FOUNDRY_DIR_MEMBERS = ['abi', 'complete.json', 'manifest.json', 'provenance.json'];
const ACCOUNT_NAMES = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'];
const BINDINGS = ['caseId', 'campaignId', 'profileSha256', 'accountsSha256', 'fundingJournalSha256',
  'historySha256', 'helperSha', 'sourceCommit', 'prefixProofSha256'];
const CAPABILITIES = ['canSign', 'canSend', 'canResume'];
const COMPLETION_CONTRACT = 'Accept this bundle only with complete.json and matching byte digests. No DB, serving, demo or release acceptance.';
export const FOUNDRY_BUNDLE_FORMAT = 'dao-budget-foundry-sepolia-bundle-v1';
export const FOUNDRY_BUNDLE_COMPLETE_FORMAT = 'dao-budget-foundry-sepolia-bundle-complete-v1';
export const FOUNDRY_BUNDLE_COMPLETION = COMPLETION_CONTRACT;
export const SEPOLIA_GENESIS_HASH = GENESIS;
export const BUNDLE_ABI_NAMES = ABI_NAMES;
type Json = Record<string, unknown>;
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export interface BundleChainProof {
  readonly chainId: bigint;
  readonly genesisHash: string;
  readonly confirmations: number;
  readonly auditHeight: bigint;
  readonly anchors: readonly Readonly<{ number: bigint; hash: string; timestamp?: bigint }>[];
  readonly receipts: readonly Readonly<{
    transactionHash: string; blockHash: string; blockNumber: bigint; transactionIndex: bigint;
    contractAddress: string | null; from: string; to: string | null;
  }>[];
}

function receiptAddress(value: unknown, nullable = false): string | null {
  if (nullable && value === null) return null;
  requireValue(typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0{40}$/i.test(value),
    'Missing receipt address binding.');
  return value.toLowerCase();
}

function requireValue(ok: unknown, message: string): asserts ok {
  if (!ok) throw new IndexerError('BE06_BUNDLE_INVALID', message);
}
function object(value: unknown): Json {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), 'Bundle object required.');
  return value as Json;
}
function keys(value: unknown, expected: string[]): Json {
  const row = object(value);
  requireValue(isDeepStrictEqual(Object.keys(row).sort(), [...expected].sort()), 'Unexpected bundle schema or output path.');
  return row;
}
function same(a: unknown, b: unknown, label: string): void {
  requireValue(isDeepStrictEqual(a, b), `Bundle ${label} differs.`);
}
function hash(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value); }
function commitSha(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{40}$/.test(value); }
function blockHash(value: unknown): value is string { return typeof value === 'string' && /^0x[0-9a-f]{64}$/.test(value); }
function decimal(value: unknown): bigint {
  requireValue(typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value), 'Noncanonical bundle block.');
  return BigInt(value);
}
function rpcQuantity(value: unknown): bigint {
  requireValue(typeof value === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(value), 'Invalid receipt quantity.');
  return BigInt(value);
}
function noAuthority(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    requireValue(!['__proto__', 'prototype'].includes(key), 'Unsafe bundle JSON key.');
    if (CAPABILITIES.includes(key)) requireValue(child === false, 'Bundle evidence must not grant capabilities.');
    noAuthority(child);
  }
}
function evidence(value: unknown): Json {
  const row = object(value);
  for (const key of CAPABILITIES) same(row[key], false, key);
  return row;
}
function parse(bytes: Buffer): Json {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const row = object(JSON.parse(text));
  noAuthority(row);
  return row;
}
function outputTable(value: unknown, expected: string[]): Record<string, { sha256: string; bytes: number }> {
  const rows = keys(value, expected);
  const outputs: Record<string, { sha256: string; bytes: number }> = {};
  for (const [name, descriptor] of Object.entries(rows)) {
    const row = keys(descriptor, ['sha256', 'bytes']);
    requireValue(hash(row.sha256) && typeof row.bytes === 'number' && Number.isSafeInteger(row.bytes)
      && row.bytes > 0 && row.bytes <= 64 * 1024 * 1024, 'Invalid bundle output digest or byte length.');
    outputs[name] = { sha256: row.sha256, bytes: row.bytes };
  }
  return outputs;
}
function anchor(value: unknown): Json {
  const row = object(value);
  decimal(row.height);
  requireValue(blockHash(row.blockHash), 'Missing bundle audit block hash.');
  return row;
}

// A pinned directory descriptor prevents an ancestor/abi swap from redirecting
// reads. Linux procfs is required because Node has no openat/O_BENEATH API.
async function directory(path: string): Promise<FileHandle> {
  const before = await lstat(path);
  requireValue(before.isDirectory() && !before.isSymbolicLink() && await realpath(path) === path, 'Unsafe bundle directory.');
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    const after = await handle.stat();
    requireValue(before.dev === after.dev && before.ino === after.ino, 'Bundle directory changed while opening.');
    return handle;
  } catch (error) { await handle.close(); throw error; }
}
const relativeTo = (handle: FileHandle, name = '') => `/proc/self/fd/${handle.fd}${name ? `/${name}` : ''}`;
async function readRegular(handle: FileHandle, name: string, expectedBytes?: number): Promise<Buffer> {
  const file = await open(relativeTo(handle, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await file.stat({ bigint: true });
    requireValue(before.isFile() && before.size > 0n && before.size <= 64n * 1024n * 1024n, 'Unsafe or oversized bundle file.');
    if (expectedBytes !== undefined) same(before.size, BigInt(expectedBytes), 'output byte length');
    // Bound allocation even if an untrusted regular file grows during intake.
    const buffer = Buffer.allocUnsafe(Number(before.size) + 1);
    let length = 0;
    while (length < buffer.length) {
      const read = await file.read(buffer, length, buffer.length - length, length);
      if (read.bytesRead === 0) break;
      length += read.bytesRead;
    }
    const bytes = buffer.subarray(0, length);
    const after = await file.stat({ bigint: true });
    requireValue(before.dev === after.dev && before.ino === after.ino && before.size === after.size
      && before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs && BigInt(bytes.length) === after.size,
    'Bundle file changed while reading.');
    return bytes;
  } finally { await file.close(); }
}
function canonicalAbi(value: unknown): string[] {
  requireValue(Array.isArray(value) && value.length > 0, 'Full compiler ABI required.');
  const abi = new Interface(value);
  requireValue(abi.fragments.length === value.length, 'ABI contains invalid or duplicate fragments.');
  const fragments = abi.fragments.map(fragment => fragment.format('json')).sort();
  requireValue(new Set(fragments).size === fragments.length, 'Duplicate ABI fragment.');
  return fragments;
}

function createAnchorMap() {
  const anchors = new Map<bigint, { number: bigint; hash: string; timestamp?: bigint }>();
  const addAnchor = (number: bigint, hashValue: unknown, timestamp?: bigint) => {
    requireValue(blockHash(hashValue), 'Missing canonical proof anchor.');
    const previous = anchors.get(number);
    requireValue(!previous || (previous.hash === hashValue && (timestamp === undefined || previous.timestamp === undefined
      || timestamp === previous.timestamp)), 'Conflicting proof anchors at one height.');
    anchors.set(number, { number, hash: hashValue, ...(timestamp === undefined && previous?.timestamp === undefined ? {}
      : { timestamp: timestamp ?? previous?.timestamp }) });
  };
  return { anchors, addAnchor };
}

function verifyProof(manifest: Json, provenance: Json, result: Json): BundleChainProof {
  const proof = evidence(object(result.proof).bootstrapProof);
  const bindings = keys(manifest.exportProvenance, BINDINGS);
  for (const key of BINDINGS) same(bindings[key], provenance[key], key);
  for (const key of ['caseId', 'campaignId']) {
    const value = bindings[key];
    requireValue(typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value), 'Invalid bundle identity.');
  }
  for (const key of ['profileSha256', 'accountsSha256', 'fundingJournalSha256', 'historySha256', 'prefixProofSha256'])
    requireValue(hash(bindings[key]), 'Missing approved evidence binding.');
  requireValue(typeof bindings.helperSha === 'string' && /^[0-9a-f]{40,64}$/.test(bindings.helperSha), 'Invalid helper source binding.');
  same(bindings.sourceCommit, SOURCE, 'deployment source');
  same(result.status, 'COMPLETE_K2', 'reconciliation status');
  same(result.confirmedPrefix, 17, 'reconciliation prefix');
  same(result.historySha256, bindings.historySha256, 'history proof');
  same(result.prefixProofSha256, bindings.prefixProofSha256, 'prefix proof');
  same(proof.status, 'NOT_AUTHORIZED', 'proof status');
  same(proof.confirmedPrefix, 17, 'bootstrap prefix');
  same(proof.signedTail, false, 'signed tail');
  same(proof.remainingProposalBlocked, false, 'blocked tail');
  same(proof.remaining, [], 'remaining operations');
  same(proof.sourceAuditApplicability, 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED', 'source audit applicability');
  for (const key of ['caseId', 'profileSha256', 'accountsSha256', 'sourceCommit']) same(proof[key], bindings[key], `proof ${key}`);
  same(provenance.adapterAnchor, proof.anchor, 'adapter anchor');
  const proofAnchor = object(proof.anchor), proofTip = object(proof.tipAnchor);
  requireValue(blockHash(proofAnchor.hash) && blockHash(proofTip.hash), 'Missing bootstrap anchor.');
  requireValue(decimal(proofTip.number) >= decimal(proofAnchor.number) + 2n, 'Bootstrap anchor lacks K2.');
  const audit = anchor(manifest.roleCheck);
  same(audit.stage, 'final', 'final audit stage');
  same(audit.chainId, '11155111', 'audit chain');
  same(audit.sourceCommit, SOURCE, 'audit source');
  decimal(audit.timestamp);
  const tip = anchor(audit.tipCheck);
  requireValue(decimal(tip.height) >= decimal(audit.height) + 2n, 'Source audit lacks K2.');
  same(audit.anchorRecheck, { height: audit.height, blockHash: audit.blockHash }, 'audit recheck');
  same(audit.tipAnchorRecheck, { height: tip.height, blockHash: tip.blockHash }, 'audit tip recheck');
  same(provenance.sourceAudit, { height: audit.height, blockHash: audit.blockHash, timestamp: audit.timestamp, tipCheck: audit.tipCheck }, 'source audit anchor');
  requireValue(Array.isArray(proof.sourceAudits) && proof.sourceAudits.length === 2, 'Both source audits required.');
  same(manifest.preRenounceRoleCheck, proof.sourceAudits[0], 'bootstrap source audit');
  const { anchorRecheck: _confirmed, tipAnchorRecheck: _tip, ...originalAudit } = audit;
  same(originalAudit, proof.sourceAudits[1], 'final source audit');
  requireValue(Array.isArray(manifest.receipts) && manifest.receipts.length === 17 && Array.isArray(manifest.transactions)
    && manifest.transactions.length === 17 && Array.isArray(result.records) && result.records.length === 17
    && Array.isArray(proof.receiptLinks) && proof.receiptLinks.length === 17
    && Array.isArray(proof.confirmedOperationIds) && proof.confirmedOperationIds.length === 17, 'Incomplete deployment evidence.');
  const { anchors, addAnchor } = createAnchorMap();
  addAnchor(0n, GENESIS);
  addAnchor(decimal(proofAnchor.number), proofAnchor.hash);
  addAnchor(decimal(proofTip.number), proofTip.hash);
  for (const value of proof.sourceAudits) {
    const sourceAudit = anchor(value), sourceTip = anchor(sourceAudit.tipCheck);
    same(sourceAudit.chainId, '11155111', 'source audit network');
    same(sourceAudit.sourceCommit, SOURCE, 'source audit source');
    requireValue(decimal(sourceTip.height) >= decimal(sourceAudit.height) + 2n, 'Source audit confirmation gap.');
    addAnchor(decimal(sourceAudit.height), sourceAudit.blockHash, decimal(sourceAudit.timestamp));
    addAnchor(decimal(sourceTip.height), sourceTip.blockHash);
  }
  same(object(manifest.preRenounceRoleCheck).stage, 'bootstrap', 'pre-renounce source audit stage');
  const receipts: BundleChainProof['receipts'][number][] = [];
  const transactions = new Set<string>();
  for (let i = 0; i < 17; i++) {
    const row = object(result.records[i]), receipt = object(row.receipt), link = object(proof.receiptLinks[i]);
    same(row.status, 'CONFIRMED_K2', 'receipt status');
    requireValue(blockHash(row.transactionHash) && !transactions.has(row.transactionHash), 'Duplicate/missing transaction identity.');
    transactions.add(row.transactionHash);
    same(receipt.transactionHash, row.transactionHash, 'receipt identity');
    same(receipt.status, '0x1', 'creation/operation success');
    same(object(manifest.transactions[i]).transactionHash, row.transactionHash, 'manifest transaction');
    // Source manifests add a human label to the original receipt.
    const { label: _label, ...manifestReceipt } = object(manifest.receipts[i]);
    same(manifestReceipt, receipt, 'manifest receipt');
    same(link.operationId, row.operationId, 'operation link');
    same(proof.confirmedOperationIds[i], row.operationId, 'operation order');
    same(link.transactionHash, row.transactionHash, 'receipt link');
    same(link.blockHash, receipt.blockHash, 'receipt block hash');
    requireValue(blockHash(receipt.blockHash), 'Invalid receipt block hash.');
    same(link.blockNumber, rpcQuantity(receipt.blockNumber).toString(), 'receipt block');
    same(link.transactionIndex, rpcQuantity(receipt.transactionIndex).toString(), 'receipt index');
    same(link.contractAddress, receipt.contractAddress, 'created address');
    same(link.k2, true, 'receipt confirmation');
    const from = receiptAddress(receipt.from), to = receiptAddress(receipt.to, true);
    requireValue(from !== null, 'Missing receipt sender.');
    const unsigned = object(row.unsigned);
    same(receiptAddress(unsigned.from), from, 'receipt signer');
    same(receiptAddress(unsigned.to, true), to, 'receipt destination');
    same(receiptAddress(link.signer), from, 'receipt signer link');
    same(decimal(link.nonce), decimal(unsigned.nonce), 'receipt nonce link');
    const blockNumber = decimal(link.blockNumber);
    addAnchor(blockNumber, receipt.blockHash);
    receipts.push(Object.freeze({ transactionHash: row.transactionHash, blockHash: receipt.blockHash,
      blockNumber, transactionIndex: decimal(link.transactionIndex),
      contractAddress: receiptAddress(receipt.contractAddress, true), from, to }));
    requireValue(decimal(link.blockNumber) <= decimal(audit.height), 'Receipt is after the final audit.');
  }
  return Object.freeze({ chainId: 11155111n, genesisHash: GENESIS, confirmations: 2,
    auditHeight: decimal(audit.height), anchors: Object.freeze([...anchors.values()].map(value => Object.freeze(value))),
    receipts: Object.freeze(receipts) });
}

function validateFoundryAccounts(manifest: Json, sourceCommit: string): Record<string, string> {
  const roleMap = keys(manifest.roleMap, ['format', 'chainId', 'approvedSourceCommit', 'signerOwner', 'accounts']);
  same(roleMap.format, 'dao-budget-sepolia-accounts-v1', 'role-map format');
  same(roleMap.chainId, '11155111', 'role-map chain');
  same(roleMap.approvedSourceCommit, sourceCommit, 'role-map source');
  requireValue(typeof roleMap.signerOwner === 'string' && roleMap.signerOwner.trim().length > 0, 'Missing role-map signer owner.');
  const mapAccounts = keys(roleMap.accounts, ACCOUNT_NAMES);
  const manifestAccounts = keys(manifest.accounts, ACCOUNT_NAMES);
  const normalized: Record<string, string> = {};
  const unique = new Set<string>();
  for (const name of ACCOUNT_NAMES) {
    const mapAddr = receiptAddress(mapAccounts[name]);
    const acctAddr = receiptAddress(manifestAccounts[name]);
    requireValue(mapAddr !== null && acctAddr !== null, `Invalid account ${name}.`);
    same(mapAddr, acctAddr, `account ${name}`);
    requireValue(!unique.has(acctAddr), `Duplicate account address for ${name}.`);
    unique.add(acctAddr);
    normalized[name] = acctAddr;
  }
  return normalized;
}

function verifyFoundryProof(manifest: Json, provenance: Json, sourceCommit: string,
  contracts: Json, accounts: Record<string, string>): {
  chainProof: BundleChainProof;
  createByAddress: Map<string, BundleChainProof['receipts'][number]>;
} {
  const audit = anchor(manifest.roleCheck);
  same(audit.stage, 'final', 'final audit stage');
  same(audit.chainId, '11155111', 'audit chain');
  same(audit.confirmations, '2', 'audit confirmations');
  same(audit.sourceCommit, sourceCommit, 'audit source');
  const auditHeight = decimal(audit.height);
  const auditTimestamp = decimal(audit.timestamp);
  const tip = anchor(audit.tipCheck);
  const tipHeight = decimal(tip.height);
  requireValue(tipHeight >= auditHeight + 2n, 'Source audit lacks K2.');
  same(provenance.sourceAudit, {
    height: audit.height,
    blockHash: audit.blockHash,
    timestamp: audit.timestamp,
    tipCheck: { height: tip.height, blockHash: tip.blockHash },
  }, 'source audit anchor');

  requireValue(Array.isArray(manifest.transactions) && manifest.transactions.length === 17
    && Array.isArray(manifest.receipts) && manifest.receipts.length === 17, 'Incomplete Foundry deployment evidence.');

  const govAddress = receiptAddress(object(contracts.GOV).address)!;
  const budAddress = receiptAddress(object(contracts.BUD).address)!;
  const treasuryAddress = receiptAddress(object(contracts.Treasury).address)!;
  const timelockAddress = receiptAddress(object(contracts.Timelock).address)!;
  const governorAddress = receiptAddress(object(contracts.Governor).address)!;
  const contractAddresses = [govAddress, budAddress, treasuryAddress, timelockAddress, governorAddress];
  requireValue(new Set(contractAddresses).size === 5, 'Duplicate contract addresses in Foundry manifest.');
  const accountSet = new Set(Object.values(accounts));
  for (const addr of contractAddresses) requireValue(!accountSet.has(addr), 'Contract address collides with signer account.');

  const minDeploymentBlock = ABI_NAMES.reduce((min, key) => {
    const b = decimal(object(contracts[key]).deploymentBlock);
    return b < min ? b : min;
  }, decimal(object(contracts.GOV).deploymentBlock));
  same(manifest.scanFromBlock, minDeploymentBlock.toString(), 'scanFromBlock');

  const { anchors, addAnchor } = createAnchorMap();
  addAnchor(0n, GENESIS);
  addAnchor(auditHeight, audit.blockHash, auditTimestamp);
  addAnchor(tipHeight, tip.blockHash);

  const receipts: BundleChainProof['receipts'][number][] = [];
  const createByAddress = new Map<string, BundleChainProof['receipts'][number]>();
  const seenHashes = new Set<string>();
  const delegatedSigners = new Set<string>();
  const delegateRoles = new Set([accounts.A!, accounts.B!, accounts.C!, accounts.D!]);
  const coreCallTargets = new Set([treasuryAddress, timelockAddress]);
  let fundingSeedCount = 0;

  for (let i = 0; i < 17; i++) {
    const tx = object(manifest.transactions[i]);
    const rawTxHash = tx.transactionHash ?? tx.hash;
    requireValue(blockHash(rawTxHash) && !seenHashes.has(rawTxHash), 'Duplicate/missing Foundry transaction identity.');
    seenHashes.add(rawTxHash);
    const receipt = object(manifest.receipts[i]);
    requireValue(blockHash(receipt.transactionHash) && receipt.transactionHash === rawTxHash, 'Foundry receipt order/identity mismatch.');
    same(receipt.status, '0x1', 'Foundry receipt status');
    requireValue(blockHash(receipt.blockHash), 'Invalid Foundry receipt block hash.');
    const blockNumber = rpcQuantity(receipt.blockNumber);
    const transactionIndex = rpcQuantity(receipt.transactionIndex);
    requireValue(blockNumber <= auditHeight, 'Foundry receipt is after the final audit.');
    const from = receiptAddress(receipt.from);
    const to = receiptAddress(receipt.to, true);
    const contractAddress = receiptAddress(receipt.contractAddress, true);
    requireValue(from !== null, 'Missing Foundry receipt sender.');
    addAnchor(blockNumber, receipt.blockHash);

    const normalizedReceipt = Object.freeze({
      transactionHash: rawTxHash,
      blockHash: receipt.blockHash,
      blockNumber,
      transactionIndex,
      contractAddress,
      from,
      to,
    });
    if (i < 12) {
      same(from, accounts.deployer, 'Foundry core receipt sender');
      if (to === null) {
        requireValue(contractAddress !== null && !createByAddress.has(contractAddress), 'Invalid or duplicate Foundry CREATE receipt.');
        createByAddress.set(contractAddress, normalizedReceipt);
      } else {
        requireValue(contractAddress === null && coreCallTargets.has(to), 'Unexpected Foundry core call destination.');
      }
    } else {
      requireValue(contractAddress === null && to !== null, 'Invalid Foundry follow-up receipt.');
      if (to === govAddress) {
        requireValue(delegateRoles.has(from) && !delegatedSigners.has(from), 'Unexpected or duplicate GOV delegate signer.');
        delegatedSigners.add(from);
      } else if (to === budAddress) {
        same(from, accounts.funding, 'BUD seed sender');
        fundingSeedCount += 1;
      } else {
        requireValue(false, 'Unexpected Foundry follow-up destination.');
      }
    }
    receipts.push(normalizedReceipt);
  }
  requireValue(createByAddress.size === 5, 'Foundry deployment requires exactly 5 contract CREATE receipts.');
  requireValue(delegatedSigners.size === 4 && fundingSeedCount === 1, 'Foundry follow-up requires 4 GOV delegations and 1 BUD seed.');

  return {
    chainProof: Object.freeze({
      chainId: 11155111n,
      genesisHash: GENESIS,
      confirmations: 2,
      auditHeight,
      anchors: Object.freeze([...anchors.values()].map(value => Object.freeze(value))),
      receipts: Object.freeze(receipts),
    }),
    createByAddress,
  };
}

async function readOutput(handle: FileHandle, name: string, expected: { bytes: number; sha256: string }): Promise<Buffer> {
  const bytes = await readRegular(handle, name, expected.bytes);
  same(digest(bytes), expected.sha256, `${name} digest`);
  return bytes;
}

/** Offline public export intake supporting both legacy SC10 v1 bundles and
 * verified Foundry Sepolia bundles. The approved provenance digest is an
 * independent trust input, never copied from the bundle. */
export async function readVerifiedManifestBundle(
  path: string,
  approvedProvenanceSha256: string,
  expectedSourceCommit?: string,
  expectedManifestSha256?: string,
): Promise<{
  manifestBytes: Buffer; chainProof: BundleChainProof;
}> {
  requireValue(process.platform === 'linux', 'Safe manifest bundle intake requires Linux procfs directory descriptors.');
  requireValue(isAbsolute(path) && resolve(path) === path && hash(approvedProvenanceSha256), 'Canonical bundle directory and independently approved provenance SHA256 required.');
  if (expectedSourceCommit !== undefined) {
    requireValue(commitSha(expectedSourceCommit.toLowerCase()), 'Invalid expected deployment source commit.');
  }
  if (expectedManifestSha256 !== undefined) {
    requireValue(hash(expectedManifestSha256), 'Invalid expected manifest SHA256.');
  }
  let root: FileHandle | undefined, abiDirectory: FileHandle | undefined;
  try {
    root = await directory(path);
    const members = (await readdir(relativeTo(root))).sort();
    const isLegacy = isDeepStrictEqual(members, LEGACY_DIR_MEMBERS);
    const isFoundry = isDeepStrictEqual(members, FOUNDRY_DIR_MEMBERS);
    requireValue(isLegacy || isFoundry, 'Bundle directory members differs.');
    const abiPath = join(path, 'abi');
    abiDirectory = await directory(abiPath);
    // Bind the opened abi directory to the root descriptor, not a path replacement.
    const abiStat = await lstat(relativeTo(root, 'abi')), openedAbi = await abiDirectory.stat();
    requireValue(abiStat.dev === openedAbi.dev && abiStat.ino === openedAbi.ino && !abiStat.isSymbolicLink(), 'ABI directory changed.');
    same((await readdir(relativeTo(abiDirectory))).sort(), ABI_NAMES.map(key => `${key}.json`).sort(), 'ABI members');
    const markerBefore = await lstat(relativeTo(root, 'complete.json'), { bigint: true });
    const markerBytes = await readRegular(root, 'complete.json');
    const marker = keys(parse(markerBytes), ['format', 'status', 'provenanceSha256', 'outputs']);
    same(marker.status, 'COMPLETE', 'completion status');
    same(marker.provenanceSha256, approvedProvenanceSha256, 'approved provenance');

    let manifestBytes: Buffer;
    let chainProof: BundleChainProof;

    if (isLegacy) {
      same(marker.format, 'dao-budget-sc10-manifest-export-complete-v1', 'completion format');
      if (expectedSourceCommit !== undefined) same(expectedSourceCommit.toLowerCase(), SOURCE, 'expected deployment source');
      const outputs = outputTable(marker.outputs, OUTPUTS);
      // Authenticate the bounded provenance bytes against the independent pin
      // before reading any potentially large manifest/proof/ABI payload.
      same(outputs['provenance.json']!.sha256, approvedProvenanceSha256, 'approved provenance output');
      if (expectedManifestSha256 !== undefined) same(outputs['manifest.json']!.sha256, expectedManifestSha256, 'expected manifest digest');
      const provenance = evidence(keys(parse(await readOutput(root, 'provenance.json', outputs['provenance.json']!)),
        ['format', ...BINDINGS, ...CAPABILITIES, 'sourceAudit', 'adapterAnchor', 'outputs', 'completion']));
      same(provenance.format, 'dao-budget-sc10-manifest-export-v1', 'provenance format');
      same(provenance.completion, COMPLETION_CONTRACT, 'completion contract');
      const priorOutputs = outputTable(provenance.outputs, OUTPUTS.filter(name => name !== 'provenance.json'));
      for (const name of Object.keys(priorOutputs)) same(priorOutputs[name], outputs[name], 'provenance output binding');
      manifestBytes = await readOutput(root, 'manifest.json', outputs['manifest.json']!);
      const manifest = parse(manifestBytes);
      same(manifest.format, 'dao-budget-sepolia-governance-v1', 'manifest format');
      same(manifest.mode, 'SEPOLIA', 'manifest mode');
      same(manifest.status, 'DEPLOYED_K2', 'manifest state');
      same(manifest.chainId, '11155111', 'manifest chain');
      same(manifest.confirmations, '2', 'manifest K');
      same(manifest.sourceCommit, SOURCE, 'manifest source');
      same(manifest.network, { chainId: '11155111', confirmations: '2', rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
        genesisHash: GENESIS, format: manifest.format }, 'network identity');
      const contracts = keys(manifest.contracts, ABI_NAMES);
      const artifacts = keys(object(manifest.provenance).artifacts, ABI_NAMES);
      same(object(manifest.provenance).sourceCommit, SOURCE, 'artifact source');
      const result = evidence(parse(await readOutput(root, 'proof.json', outputs['proof.json']!)));
      chainProof = verifyProof(manifest, provenance, result);
      for (const [i, key] of ABI_NAMES.entries()) {
        const [name, version] = SPECS[key], contract = object(contracts[key]), artifact = object(artifacts[key]);
        same(contract.abiVersion, version, 'ABI version');
        // Each ABI is verified and consumed independently; do not retain all five
        // buffers alongside the manifest and parsed evidence.
        const abiBytes = await readOutput(abiDirectory, `${key}.json`, outputs[`abi/${key}.json`]!);
        same(outputs[`abi/${key}.json`]!.sha256, artifact.abiSha256, 'compiler ABI digest');
        // Full semantic comparison, including constructor/events/errors, not a
        // selector subset. Canonical shared ABIs are the application's e17 surface.
        const expected = JSON.parse(await readFile(new URL(`../../shared/abi/${name}.json`, import.meta.url), 'utf8'));
        same(canonicalAbi(JSON.parse(abiBytes.toString('utf8'))), canonicalAbi(expected), `${key} full ABI`);
        const identity = object(object(object(manifest.roleCheck).identities)[key]);
        requireValue(Array.isArray(result.records), 'Missing deployment records.');
        const receipt = object(object(result.records[i]).receipt);
        requireValue(typeof contract.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(contract.address), 'Invalid contract address.');
        same(contract.address.toLowerCase(), String(receipt.contractAddress).toLowerCase(), 'creation address');
        same(contract.transactionHash, receipt.transactionHash, 'creation transaction');
        same(contract.deploymentBlock, rpcQuantity(receipt.blockNumber).toString(), 'creation block');
        requireValue(typeof identity.address === 'string', 'Missing audited address.');
        same(identity.address.toLowerCase(), contract.address.toLowerCase(), 'audited address');
        same(identity.deploymentBlock, contract.deploymentBlock, 'audited deployment block');
        same(identity.transactionHash, contract.transactionHash, 'audited creation');
        same(identity.abiSha256, artifact.abiSha256, 'audited ABI');
      }
    } else {
      same(marker.format, FOUNDRY_BUNDLE_COMPLETE_FORMAT, 'completion format');
      const outputs = outputTable(marker.outputs, FOUNDRY_OUTPUTS);
      same(outputs['provenance.json']!.sha256, approvedProvenanceSha256, 'approved provenance output');
      if (expectedManifestSha256 !== undefined) same(outputs['manifest.json']!.sha256, expectedManifestSha256, 'expected manifest digest');
      const provenance = evidence(keys(parse(await readOutput(root, 'provenance.json', outputs['provenance.json']!)),
        ['format', 'deploymentMethod', 'chainId', 'confirmations', 'genesisHash', 'sourceCommit', 'exporterSourceCommit', 'manifestSha256',
          ...CAPABILITIES, 'sourceAudit', 'outputs', 'completion']));
      same(provenance.format, FOUNDRY_BUNDLE_FORMAT, 'provenance format');
      same(provenance.deploymentMethod, 'foundry', 'deployment method');
      same(provenance.chainId, '11155111', 'provenance chain');
      same(provenance.confirmations, '2', 'provenance K');
      same(provenance.genesisHash, GENESIS, 'provenance genesis');
      requireValue(commitSha(provenance.sourceCommit), 'Invalid Foundry deployment source commit.');
      requireValue(commitSha(provenance.exporterSourceCommit), 'Invalid Foundry exporter source commit.');
      const sourceCommit = provenance.sourceCommit;
      if (expectedSourceCommit !== undefined) same(sourceCommit, expectedSourceCommit.toLowerCase(), 'expected deployment source');
      same(provenance.manifestSha256, outputs['manifest.json']!.sha256, 'provenance manifest digest');
      if (expectedManifestSha256 !== undefined) same(provenance.manifestSha256, expectedManifestSha256, 'expected provenance manifest digest');
      same(provenance.completion, COMPLETION_CONTRACT, 'completion contract');
      const priorOutputs = outputTable(provenance.outputs, FOUNDRY_OUTPUTS.filter(name => name !== 'provenance.json'));
      for (const name of Object.keys(priorOutputs)) same(priorOutputs[name], outputs[name], 'provenance output binding');

      manifestBytes = await readOutput(root, 'manifest.json', outputs['manifest.json']!);
      const manifest = parse(manifestBytes);
      same(manifest.format, 'dao-budget-sepolia-governance-v1', 'manifest format');
      same(manifest.mode, 'SEPOLIA', 'manifest mode');
      same(manifest.status, 'DEPLOYED_K2', 'manifest state');
      same(manifest.chainId, '11155111', 'manifest chain');
      same(manifest.confirmations, '2', 'manifest K');
      same(manifest.sourceCommit, sourceCommit, 'manifest source');
      same(manifest.exporterSourceCommit, provenance.exporterSourceCommit, 'exporter source');
      same(manifest.network, { chainId: '11155111', confirmations: '2', rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
        genesisHash: GENESIS, format: manifest.format }, 'network identity');
      const accounts = validateFoundryAccounts(manifest, sourceCommit);
      const contracts = keys(manifest.contracts, ABI_NAMES);
      const artifacts = keys(object(manifest.provenance).artifacts, ABI_NAMES);
      same(object(manifest.provenance).sourceCommit, sourceCommit, 'artifact source');
      const manifestAbis = manifest.abi !== undefined ? keys(manifest.abi, ABI_NAMES) : null;
      const foundryProof = verifyFoundryProof(manifest, provenance, sourceCommit, contracts, accounts);
      chainProof = foundryProof.chainProof;
      const auditedIdentities = keys(object(manifest.roleCheck).identities, ABI_NAMES);
      for (const key of ABI_NAMES) {
        const [name, version] = SPECS[key], contract = object(contracts[key]), artifact = object(artifacts[key]);
        same(contract.abiVersion, version, 'ABI version');
        const abiBytes = await readOutput(abiDirectory, `${key}.json`, outputs[`abi/${key}.json`]!);
        same(outputs[`abi/${key}.json`]!.sha256, artifact.abiSha256, 'compiler ABI digest');
        const parsedAbi = JSON.parse(abiBytes.toString('utf8'));
        const expected = JSON.parse(await readFile(new URL(`../../shared/abi/${name}.json`, import.meta.url), 'utf8'));
        const canonicalExpected = canonicalAbi(expected);
        same(canonicalAbi(parsedAbi), canonicalExpected, `${key} full ABI`);
        if (manifestAbis !== null) {
          same(canonicalAbi(manifestAbis[key]), canonicalExpected, `${key} manifest ABI`);
          same(digest(Buffer.from(JSON.stringify(manifestAbis[key]))), artifact.abiSha256, `${key} manifest ABI digest`);
        }
        const contractAddr = receiptAddress(contract.address)!;
        const createReceipt = foundryProof.createByAddress.get(contractAddr);
        requireValue(createReceipt !== undefined, `${key} missing CREATE receipt.`);
        requireValue(blockHash(contract.transactionHash), `${key} invalid creation tx hash.`);
        same(contract.transactionHash, createReceipt.transactionHash, 'creation transaction');
        same(contract.deploymentBlock, createReceipt.blockNumber.toString(), 'creation block');
        const identity = object(auditedIdentities[key]);
        const identityAddr = receiptAddress(identity.address)!;
        same(identityAddr, contractAddr, 'audited address');
        same(identity.deploymentBlock, contract.deploymentBlock, 'audited deployment block');
        same(identity.transactionHash, contract.transactionHash, 'audited creation');
        same(identity.abiSha256, artifact.abiSha256, 'audited ABI');
      }
    }

    // Marker publication is atomic, not a whole-directory snapshot. Keep the
    // exact validated in-memory bytes and refuse a marker replacement/drift.
    same(await readRegular(root, 'complete.json'), markerBytes, 'completion marker changed during intake');
    const markerAfter = await lstat(relativeTo(root, 'complete.json'), { bigint: true });
    requireValue(markerBefore.dev === markerAfter.dev && markerBefore.ino === markerAfter.ino
      && markerBefore.mtimeNs === markerAfter.mtimeNs && markerBefore.ctimeNs === markerAfter.ctimeNs, 'Completion marker replaced during intake.');
    const currentRoot = await lstat(path), heldRoot = await root.stat();
    requireValue(currentRoot.dev === heldRoot.dev && currentRoot.ino === heldRoot.ino && !currentRoot.isSymbolicLink(), 'Bundle root changed.');
    return { manifestBytes, chainProof };
  } catch (error) {
    if (error instanceof IndexerError) throw error;
    throw new IndexerError('BE06_BUNDLE_INVALID', 'Manifest bundle is incomplete, unsafe or inconsistent.');
  } finally { await Promise.all([root?.close(), abiDirectory?.close()]); }
}
