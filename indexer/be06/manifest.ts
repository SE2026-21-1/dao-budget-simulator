import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseConfig } from '../config.js';
import { IndexerError } from '../errors.js';
import type { ContractConfig, IndexerConfig } from '../types.js';
import { readVerifiedManifestBundle, type BundleChainProof } from './bundle.js';
import { hex, quantity, rpcObject, type RpcTransport } from '../rpc.js';
import { readHeader } from '../reader.js';
import type { BlockHeader } from '../types.js';

const ROLE_KEYS = new Map<string, ContractConfig['role']>([
  ['governor', 'governor'], ['Governor', 'governor'],
  ['timelock', 'timelock'], ['Timelock', 'timelock'],
  ['treasury', 'treasury'], ['Treasury', 'treasury'],
  ['budget_token', 'budget_token'], ['BUD', 'budget_token'],
]);
const SEPOLIA_FORMAT = 'dao-budget-sepolia-governance-v1';
const VALID_FORMATS = new Set([
  'dao-budget-local-handoff-v1',
  'dao-budget-local-governance-v1',
  'dao-budget-be06-manifest-v1',
  SEPOLIA_FORMAT,
]);

export interface LoadedManifest {
  config: IndexerConfig;
  format: string;
  sourceCommit: string | null;
  deploymentName: string | null;
  governanceToken: { address: string; deploymentBlock: bigint; abiVersion: string };
  manifestSha256: string;
}

const verifiedBundles = new WeakMap<LoadedManifest, BundleChainProof>();

/** Programmatic rebuilds must use the same immutable verified Sepolia intake
 * as the CLI. Parsing a fixture or copying a loaded object does not carry trust. */
export function assertBe06ManifestIntake(manifest: LoadedManifest): void {
  if (manifest.format === SEPOLIA_FORMAT || manifest.config.chainId === 11155111n) {
    if (!verifiedBundles.has(manifest)) {
      throw new IndexerError('BE06_BUNDLE_REQUIRED', 'Sepolia requires an unchanged verified manifest bundle and independently approved provenance digest.');
    }
  }
}

function requireChain(ok: unknown, message: string): asserts ok {
  if (!ok) throw new IndexerError('BE06_BUNDLE_CHAIN_MISMATCH', message);
}

/** Reobserve original approved evidence on the current chain, not just code at
 * a newly selected H. Called before writes and again before rebuild acceptance. */
export async function verifyBe06ManifestChain(manifest: LoadedManifest, rpc: RpcTransport): Promise<void> {
  assertBe06ManifestIntake(manifest);
  const proof = verifiedBundles.get(manifest);
  if (!proof) return; // Legacy local handoffs retain their existing guards.
  const requested = manifest.config.toBlock;
  requireChain(requested !== 'latest' && requested >= proof.auditHeight, 'Requested H precedes the approved final audit.');
  requireChain(quantity(await rpc.call('eth_chainId', []), 'bundle chainId') === proof.chainId, 'Approved bundle chain changed.');
  const head = quantity(await rpc.call('eth_blockNumber', []), 'bundle current head');
  requireChain(head >= requested + BigInt(proof.confirmations), 'Approved bundle/current H no longer has K2.');
  const blocks = new Map<bigint, BlockHeader>();
  for (const expected of proof.anchors) {
    requireChain(expected.number <= head, 'Approved proof anchor is beyond the current head.');
    const block = await readHeader(rpc, expected.number);
    requireChain(block.hash === expected.hash && (expected.timestamp === undefined || block.timestamp === expected.timestamp),
      'Approved bundle anchor is no longer canonical.');
    if (expected.number === 0n) requireChain(block.hash === proof.genesisHash, 'Approved Sepolia genesis differs.');
    const response = await rpc.call('eth_getBlockByHash', [expected.hash, false]);
    requireChain(response !== null, 'Approved block hash is unavailable; preserve the bundle as unresolved.');
    const byHash = rpcObject(response, 'approved block by hash');
    requireChain(quantity(byHash.number, 'approved block number') === block.number
      && hex(byHash.hash, 'approved block hash', 32) === block.hash
      && hex(byHash.parentHash, 'approved parent hash', 32) === block.parentHash
      && quantity(byHash.timestamp, 'approved block timestamp') === block.timestamp
      && Array.isArray(byHash.transactions) && byHash.transactions.length === block.transactions.length
      && byHash.transactions.every((value, index) => hex(value, 'approved block transaction', 32) === block.transactions[index]),
    'Approved block-by-hash/number identity or membership differs.');
    blocks.set(expected.number, block);
  }
  for (const expected of proof.receipts) {
    const response = await rpc.call('eth_getTransactionReceipt', [expected.transactionHash]);
    requireChain(response !== null, 'Approved receipt is unavailable; this proves neither unsent nor safe to retry.');
    const receipt = rpcObject(response, 'approved receipt');
    requireChain(quantity(receipt.status, 'approved receipt status') === 1n
      && hex(receipt.transactionHash, 'approved receipt transaction', 32) === expected.transactionHash
      && hex(receipt.blockHash, 'approved receipt block hash', 32) === expected.blockHash
      && quantity(receipt.blockNumber, 'approved receipt block number') === expected.blockNumber
      && quantity(receipt.transactionIndex, 'approved receipt index') === expected.transactionIndex
      && hex(receipt.from, 'approved receipt sender', 20) === expected.from
      && (expected.to === null ? receipt.to === null : hex(receipt.to, 'approved receipt destination', 20) === expected.to)
      && (expected.contractAddress === null ? receipt.contractAddress === null
        : hex(receipt.contractAddress, 'approved created address', 20) === expected.contractAddress),
    'Approved receipt identity, status, sender, destination or creation differs.');
    const block = blocks.get(expected.blockNumber);
    requireChain(block && expected.transactionIndex < BigInt(block.transactions.length)
      && block.transactions[Number(expected.transactionIndex)] === expected.transactionHash,
    'Approved transaction is absent from its canonical block/index.');
  }
  // Catch a canonical change during the multi-read observation, without
  // caching an old verification across metadata/ingestion/publication awaits.
  for (const expected of proof.anchors) {
    requireChain((await readHeader(rpc, expected.number)).hash === expected.hash, 'Approved bundle reorganized during revalidation.');
  }
  const finalHead = quantity(await rpc.call('eth_blockNumber', []), 'bundle final head');
  requireChain(finalHead >= requested + BigInt(proof.confirmations)
    && proof.anchors.every(value => value.number <= finalHead), 'Approved proof lost confirmations during revalidation.');
  requireChain(quantity(await rpc.call('eth_chainId', []), 'bundle final chainId') === proof.chainId, 'Approved bundle chain changed during revalidation.');
}

export async function loadBe06ManifestBundle(path: string, approvedProvenanceSha256: string,
  rpcUrl: string, atBlock: string, deploymentId = '1', expectedSourceCommit?: string,
  expectedManifestSha256?: string): Promise<LoadedManifest> {
  const { manifestBytes, chainProof } = await readVerifiedManifestBundle(path, approvedProvenanceSha256, expectedSourceCommit, expectedManifestSha256);
  const loaded = parseBe06Manifest(JSON.parse(manifestBytes.toString('utf8')), rpcUrl, atBlock, deploymentId);
  if (loaded.config.toBlock === 'latest' || loaded.config.toBlock < chainProof.auditHeight) {
    throw new IndexerError('BE06_BUNDLE_BEFORE_AUDIT', 'Requested H must cover the approved final source audit.');
  }
  loaded.manifestSha256 = createHash('sha256').update(manifestBytes).digest('hex');
  for (const contract of loaded.config.contracts) Object.freeze(contract);
  Object.freeze(loaded.config.contracts);
  Object.freeze(loaded.config);
  Object.freeze(loaded.governanceToken);
  Object.freeze(loaded);
  verifiedBundles.set(loaded, chainProof);
  return loaded;
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new IndexerError('INVALID_CONFIG', `${field} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function decimal(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new IndexerError('INVALID_CONFIG', `${field} must be a canonical decimal string.`);
  }
  return value;
}

export function parseBe06Manifest(value: unknown, rpcUrl: string, atBlock: string,
  deploymentId = '1'): LoadedManifest {
  const input = record(value, 'manifest');
  const format = input.format;
  if (typeof format !== 'string' || !VALID_FORMATS.has(format)) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest format is not a verified DAO deployment handoff format.');
  }
  const chainId = decimal(input.chainId, 'chainId');
  if (format === SEPOLIA_FORMAT && (chainId !== '11155111' || input.mode !== 'SEPOLIA'
      || input.status !== 'DEPLOYED_K2' || input.confirmations !== '2')) {
    throw new IndexerError('INVALID_CONFIG', 'Sepolia handoff requires chain 11155111, SEPOLIA mode and DEPLOYED_K2 with two confirmations.');
  }
  const sourceCommit = input.sourceCommit;
  if (typeof sourceCommit !== 'string' || !/^[0-9a-f]{40}$/i.test(sourceCommit)) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest sourceCommit must be a full 40-hex commit SHA.');
  }
  const entries = Array.isArray(input.contracts)
    ? input.contracts.map((entry) => {
      const item = record(entry, 'manifest contract');
      return [String(item.role), item] as const;
    })
    : Object.entries(record(input.contracts, 'manifest.contracts'));
  const contractObject = Array.isArray(input.contracts) ? null : record(input.contracts, 'manifest.contracts');
  const governanceTokenInput = contractObject?.GOV ?? contractObject?.governance_token ?? input.governanceToken ??
    (Array.isArray(input.contracts) ? input.contracts.find((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const item = entry as Record<string, unknown>;
      return item.role === 'GOV' || item.role === 'governance_token';
    }) : undefined);
  if (governanceTokenInput === undefined) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest must identify a governance token address.');
  }
  const governanceTokenRecord = record(governanceTokenInput, 'manifest.governanceToken');
  const governanceAddress = governanceTokenRecord.address;
  if (typeof governanceAddress !== 'string' || !/^0x[0-9a-f]{40}$/i.test(governanceAddress)
      || /^0x0{40}$/i.test(governanceAddress)) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest must identify a nonzero governance token address.');
  }
  const governanceAbiVersion = governanceTokenRecord.abiVersion;
  if (typeof governanceAbiVersion !== 'string' || governanceAbiVersion !== 'sc02-governance-token-v1') {
    throw new IndexerError('UNSUPPORTED_ABI', 'Manifest governance token ABI version is not supported.');
  }
  const governanceToken = {
    address: governanceAddress.toLowerCase(),
    deploymentBlock: BigInt(decimal(governanceTokenRecord.deploymentBlock, 'governanceToken.deploymentBlock')),
    abiVersion: governanceAbiVersion,
  };
  const contracts = entries.map(([key, value]) => {
    const item = record(value, `manifest.contracts.${key}`);
    const role = ROLE_KEYS.get(key) ?? (typeof item.role === 'string' ? ROLE_KEYS.get(item.role) : undefined);
    if (!role) return null;
    return {
      role,
      address: item.address,
      deploymentBlock: item.deploymentBlock,
      abiVersion: item.abiVersion,
    };
  }).filter((item): item is { role: ContractConfig['role']; address: unknown; deploymentBlock: unknown; abiVersion: unknown } => item !== null);

  const uniqueRoles = new Set(contracts.map((contract) => contract.role));
  if (uniqueRoles.size !== 4 || contracts.length !== 4) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest must identify each of the four BE03 contract roles exactly once.');
  }
  const first = contracts.reduce((min, item) => {
    const block = BigInt(decimal(item.deploymentBlock, `${item.role}.deploymentBlock`));
    return block < min ? block : min;
  }, BigInt(decimal(contracts[0]!.deploymentBlock, 'deploymentBlock')));
  const rawK = input.confirmations ?? record(input.confirmationPolicy ?? {}, 'manifest.confirmationPolicy').depth ?? 2;
  const confirmations = typeof rawK === 'string' && /^(0|[1-9][0-9]*)$/.test(rawK) ? Number(rawK) : rawK;
  const rawFrom = input.scanFromBlock ?? first.toString();
  const fromBlock = decimal(rawFrom, 'scanFromBlock');
  if (BigInt(fromBlock) > first) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest scanFromBlock skips an indexed contract deployment block.');
  }
  const config = parseConfig({
    chainId,
    deploymentId,
    fromBlock,
    toBlock: decimal(atBlock, 'atBlock'),
    batchSize: input.batchSize === undefined ? '500' : decimal(input.batchSize, 'batchSize'),
    confirmations,
    contracts,
  }, { RPC_URL: rpcUrl });
  if (config.contracts.length !== 4 || config.contracts.some((contract) => !uniqueRoles.has(contract.role))) {
    throw new IndexerError('INVALID_CONFIG', 'Manifest scope is incomplete.');
  }
  if (config.contracts.some((contract) => contract.address === governanceToken.address)) {
    throw new IndexerError('INVALID_CONFIG', 'Governance token address must be distinct from the four BE03 contracts.');
  }
  return {
    config,
    format,
    sourceCommit: sourceCommit.toLowerCase(),
    deploymentName: typeof input.deploymentName === 'string' && input.deploymentName.trim()
      ? input.deploymentName.trim() : null,
    governanceToken,
    manifestSha256: '',
  };
}

export async function loadBe06Manifest(path: string, rpcUrl: string, atBlock: string,
  deploymentId = '1'): Promise<LoadedManifest> {
  let bytes: Buffer;
  let value: unknown;
  try {
    bytes = await readFile(path);
    value = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new IndexerError('INVALID_CONFIG', 'Manifest cannot be read as UTF-8 JSON.');
  }
  const input = record(value, 'manifest');
  if (input.format === SEPOLIA_FORMAT || input.chainId === '11155111' || input.exportProvenance !== undefined) {
    throw new IndexerError('BE06_BUNDLE_REQUIRED', 'Standalone Sepolia/export manifests are refused. Use --manifest-bundle and --bundle-provenance-sha256.');
  }
  const loaded = parseBe06Manifest(value, rpcUrl, atBlock, deploymentId);
  loaded.manifestSha256 = createHash('sha256').update(bytes).digest('hex');
  return loaded;
}

export function deploymentScope(config: Pick<IndexerConfig, 'chainId' | 'contracts'>): {
  chainId: string;
  contracts: { role: string; address: string; deploymentBlock: string; abiVersion: string }[];
} {
  return {
    chainId: config.chainId.toString(),
    contracts: config.contracts.map((contract) => ({
      role: contract.role,
      address: contract.address.toLowerCase(),
      deploymentBlock: contract.deploymentBlock.toString(),
      abiVersion: contract.abiVersion,
    })).sort((a, b) => a.role.localeCompare(b.role)),
  };
}

export function sameDeploymentScope(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
