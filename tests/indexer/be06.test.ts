import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBe06Manifest } from '../../indexer/be06/manifest.js';
import { normalizedDiff } from '../../indexer/be06/compare.js';
import { Interface } from 'ethers';
import type { Pool } from 'pg';
import { rebuildDatabase } from '../../indexer/be06/rebuild.js';
import { IndexerError } from '../../indexer/errors.js';
import { SyncError } from '../../indexer/syncer.js';

const manifest = () => ({
  format: 'dao-budget-local-handoff-v1',
  sourceCommit: '1234567890abcdef1234567890abcdef12345678',
  chainId: '31337',
  contracts: {
    BUD: { address: '0x4444444444444444444444444444444444444444', deploymentBlock: '10', abiVersion: 'oz-5.4.0-erc20' },
    Treasury: { address: '0x1111111111111111111111111111111111111111', deploymentBlock: '11', abiVersion: 'sc01-itreasury-v1' },
    Timelock: { address: '0x3333333333333333333333333333333333333333', deploymentBlock: '12', abiVersion: 'oz-5.4.0-timelock' },
    Governor: { address: '0x2222222222222222222222222222222222222222', deploymentBlock: '13', abiVersion: 'oz-5.4.0-governor' },
    GOV: { address: '0x5555555555555555555555555555555555555555', deploymentBlock: '9', abiVersion: 'sc02-governance-token-v1' },
  },
  confirmationPolicy: { depth: '2' },
});

test('BE06 parses the verified TV4 handoff without requiring a source deployment id', () => {
  const parsed = parseBe06Manifest(manifest(), 'http://127.0.0.1:8545', '80');
  assert.equal(parsed.config.chainId, 31337n);
  assert.equal(parsed.config.toBlock, 80n);
  assert.equal(parsed.config.fromBlock, 10n);
  assert.equal(parsed.config.confirmations, 2);
  assert.equal(parsed.config.contracts.length, 4);
  assert.equal(parsed.governanceToken.address, '0x5555555555555555555555555555555555555555');
  assert.equal(parsed.sourceCommit, '1234567890abcdef1234567890abcdef12345678');
});

test('BE06 rejects an incomplete or unsupported manifest and a source range that skips deployment', () => {
  const incomplete = manifest();
  delete (incomplete.contracts as Record<string, unknown>).Governor;
  assert.throws(() => parseBe06Manifest(incomplete, 'http://127.0.0.1:8545', '80'), /four BE03 contract roles/);

  const unsupported = { ...manifest(), format: 'synthetic-fixture' };
  assert.throws(() => parseBe06Manifest(unsupported, 'http://127.0.0.1:8545', '80'), /verified DAO deployment/);

  const skipped = { ...manifest(), scanFromBlock: '14' };
  assert.throws(() => parseBe06Manifest(skipped, 'http://127.0.0.1:8545', '80'), /skips an indexed contract/);
  const missingGov = { ...manifest(), contracts: { ...manifest().contracts } };
  delete (missingGov.contracts as Record<string, unknown>).GOV;
  assert.throws(() => parseBe06Manifest(missingGov, 'http://127.0.0.1:8545', '80'), /governance token address/);
});

test('BE06 rejects duplicate raw roles, duplicate addresses and unsupported GOV metadata', () => {
  const duplicateRole = manifest();
  Object.assign(duplicateRole.contracts, { governor: duplicateRole.contracts.Governor });
  assert.throws(() => parseBe06Manifest(duplicateRole, 'http://127.0.0.1:8545', '80'), /exactly once/);
  const duplicateAddress = manifest();
  duplicateAddress.contracts.GOV.address = duplicateAddress.contracts.BUD.address;
  assert.throws(() => parseBe06Manifest(duplicateAddress, 'http://127.0.0.1:8545', '80'), /distinct/);
  const unsupportedGov = manifest();
  unsupportedGov.contracts.GOV.abiVersion = 'unsupported';
  assert.throws(() => parseBe06Manifest(unsupportedGov, 'http://127.0.0.1:8545', '80'), /ABI version is not supported/);
});

test('manifest H and confirmation settings stay canonical and bounded', () => {
  assert.throws(() => parseBe06Manifest(manifest(), 'http://127.0.0.1:8545', '080'), /canonical decimal/);
  const badK = { ...manifest(), confirmations: 2.5 };
  assert.throws(() => parseBe06Manifest(badK, 'http://127.0.0.1:8545', '80'), /confirmations must be an integer/);
});

test('normalized compare ignores internal IDs, UUID revisions and ingestion timestamps by construction', () => {
  const normalized = {
    context: { chainId: '31337', scope: { chainId: '31337', contracts: [] }, atBlock: '80', blockHash: `0x${'1'.repeat(64)}`, blockTimestamp: '1800000000' },
    proposals: [{ proposalId: '1', requestId: `0x${'0'.repeat(64)}` }, { proposalId: '2', requestId: `0x${'0'.repeat(64)}` }],
    treasury: { totalIn: '10', totalOut: '0', balance: '10' },
  };
  const rebuilt = structuredClone(normalized);
  assert.deepEqual(normalizedDiff(normalized, rebuilt), []);
  assert.deepEqual(normalizedDiff(normalized.proposals, rebuilt.proposals), []);
  // Internal deployment IDs and timestamps are deliberately not export fields.
  const localOnly = { deploymentId: '1', snapshotRevision: 'old', publishedAt: 'then', indexedAt: 'then', apiCache: { row: 1 } };
  const targetOnly = { deploymentId: '9', snapshotRevision: 'new', publishedAt: 'now', indexedAt: 'now', apiCache: { row: 2 } };
  assert.equal(Object.keys(localOnly).length, Object.keys(targetOnly).length);
  assert.deepEqual(normalizedDiff(normalized, rebuilt), []);
});

test('normalized compare reports precise values for data, scope, H and hash mismatches', () => {
  const reference = { context: { scope: 'scope-a', atBlock: '80', blockHash: '0xaaa' }, proposals: [{ proposalId: '1', amount: '5' }] };
  const rebuild = { context: { scope: 'scope-b', atBlock: '81', blockHash: '0xbbb' }, proposals: [{ proposalId: '1', amount: '6' }] };
  assert.deepEqual(normalizedDiff(reference, rebuild), [
    { path: 'context.atBlock', reference: '80', rebuild: '81' },
    { path: 'context.blockHash', reference: '0xaaa', rebuild: '0xbbb' },
    { path: 'context.scope', reference: 'scope-a', rebuild: 'scope-b' },
    { path: 'proposals[proposal:1].amount', reference: '5', rebuild: '6' },
  ]);
  const zeroRequest = `0x${'0'.repeat(64)}`;
  assert.deepEqual(normalizedDiff(
    [{ proposalId: '1', requestId: zeroRequest }, { proposalId: '2', requestId: zeroRequest }],
    [{ proposalId: '1', requestId: zeroRequest }],
    'proposals',
  ), [{ path: 'proposals[proposal:2]', reference: { proposalId: '2', requestId: zeroRequest }, rebuild: null }]);
});

test('BE06 parses a SYNTHETIC finalized Sepolia handoff and rejects invalid network or lifecycle metadata', () => {
  const synthetic = {
    ...manifest(), format: 'dao-budget-sepolia-governance-v1', chainId: '11155111',
    mode: 'SEPOLIA', status: 'DEPLOYED_K2', confirmations: '2', scanFromBlock: '9',
  };
  const rpc = 'http://127.0.0.1:8545';
  const parsed = parseBe06Manifest(synthetic, rpc, '80');
  assert.equal(parsed.config.chainId, 11155111n);
  assert.equal(parsed.config.fromBlock, 9n);
  assert.equal(parsed.config.confirmations, 2);
  for (const invalid of [{ chainId: '31337' }, { mode: 'DISPOSABLE_FORK_NOT_TESTNET' },
    { status: 'IN_PROGRESS' }, { confirmations: '1' }]) {
    assert.throws(() => parseBe06Manifest({ ...synthetic, ...invalid }, rpc, '80'), /Sepolia handoff requires/);
  }
});

// Exercise the public rebuild through metadata registration, then simulate an RPC
// outage at raw ingestion. No PostgreSQL or projection fixtures are required.
const metadataAbi = new Interface([
  'function CLOCK_MODE() view returns (string)', 'function clock() view returns (uint48)',
  'function token() view returns (address)', 'function treasury() view returns (address)', 'function timelock() view returns (address)',
  'function proposalThreshold() view returns (uint256)', 'function votingDelay() view returns (uint256)',
  'function votingPeriod() view returns (uint256)', 'function quorumNumerator() view returns (uint256)',
  'function quorumDenominator() view returns (uint256)', 'function budgetToken() view returns (address)',
  'function getMinDelay() view returns (uint256)', 'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
]);
const metadataHash = (block: bigint) => `0x${block.toString(16).padStart(64, '0')}`;

function metadataRpc(governanceToken = manifest().contracts.GOV.address, metadataCommitted = () => false) {
  return {
    async call(method: string, params: unknown[]): Promise<unknown> {
      if (method === 'eth_chainId') {
        if (metadataCommitted()) throw new IndexerError('RPC_UNAVAILABLE', 'Raw RPC unavailable.', true);
        return '0x7a69';
      }
      if (method === 'eth_blockNumber') return '0x52';
      if (method === 'eth_getBlockByNumber') {
        const block = BigInt(params[0] as string);
        return { number: `0x${block.toString(16)}`, hash: metadataHash(block), parentHash: metadataHash(block - 1n),
          timestamp: `0x${(1_800_000_000n + block).toString(16)}`, transactions: [] };
      }
      if (method === 'eth_getCode') return '0x60006000';
      if (method === 'eth_call') {
        const transaction = params[0];
        assert.ok(transaction && typeof transaction === 'object' && 'data' in transaction);
        assert.equal(typeof transaction.data, 'string');
        const call = metadataAbi.parseTransaction({ data: String(transaction.data) })!;
        const contracts = manifest().contracts;
        const results: Record<string, unknown[]> = {
          CLOCK_MODE: ['mode=timestamp'], clock: [1_800_000_080n], token: [governanceToken],
          treasury: [contracts.Treasury.address], timelock: [contracts.Timelock.address],
          proposalThreshold: [50n], votingDelay: [60n], votingPeriod: [300n],
          quorumNumerator: [20n], quorumDenominator: [100n], budgetToken: [contracts.BUD.address],
          getMinDelay: [120n], totalSupply: [2_000n], balanceOf: [0n],
        };
        return metadataAbi.encodeFunctionResult(call.fragment, results[call.name]!);
      }
      throw new Error(`Unexpected RPC method ${method}`);
    },
  };
}

class MetadataPool {
  deployments: unknown[][] = [];
  contracts: unknown[][] = [];
  rollbacks = 0;
  releases: boolean[] = [];
  private migrated = false;
  constructor(readonly database: string, readonly failure?: { at: string; error: Error }, readonly rollbackFailure?: Error) {}

  async query(sql: string) {
    if (sql.includes('current_database()')) return { rows: [{ database: this.database, address: '127.0.0.1', port: 5432 }] };
    if (sql.includes('AS objects')) return { rows: [{ objects: '0' }] };
    throw new Error(`Unexpected pool query: ${sql}`);
  }

  async connect() {
    if (!this.migrated) return {
      query: async () => ({ rows: [] }),
      release: () => { this.migrated = true; },
    };
    let pending: { deployments: unknown[][]; contracts: unknown[][] } | undefined;
    return {
      query: async (sql: string, values: unknown[] = []) => {
        if (sql === 'BEGIN' && this.failure?.at === 'BEGIN') throw this.failure.error;
        if (sql === 'BEGIN') pending = { deployments: [], contracts: [] };
        else if (sql === 'COMMIT') {
          if (this.failure?.at === 'COMMIT') throw this.failure.error;
          this.deployments = pending!.deployments;
          this.contracts = pending!.contracts;
          pending = undefined;
        } else if (sql === 'ROLLBACK') {
          pending = undefined;
          this.rollbacks++;
          if (this.rollbackFailure) throw this.rollbackFailure;
        } else if (sql.includes('INSERT INTO deployments')) {
          if (this.failure?.at === 'deployment') throw this.failure.error;
          pending!.deployments.push(values);
          return { rows: [{ deployment_id: '42' }] };
        } else if (sql.includes('INSERT INTO deployment_contracts')) {
          if (this.failure && values[2] === this.failure.at) throw this.failure.error;
          if (pending!.contracts.some((row) => row[2] === values[2] || row[3] === values[3])) {
            throw new Error('Duplicate contract role/address');
          }
          pending!.contracts.push(values);
        } else throw new Error(`Unexpected client query: ${sql}`);
        return { rows: [] };
      },
      release: (discard = false) => { this.releases.push(discard); },
    };
  }
}

test('BE06 commits exact five-role serving metadata without changing raw scope or deployment identity', async () => {
  const loaded = parseBe06Manifest({ ...manifest(), deploymentName: '  receiver-visible-name  ', scanFromBlock: '8' },
    'http://127.0.0.1:8545', '80', '999');
  const target = new MetadataPool('target');
  await assert.rejects(rebuildDatabase({
    manifest: loaded, atBlock: '80', rpc: metadataRpc(undefined, () => target.deployments.length > 0),
    referencePool: new MetadataPool('reference') as unknown as Pool, targetPool: target as unknown as Pool,
  }), (error: unknown) => error instanceof SyncError && error.report.error?.code === 'RPC_UNAVAILABLE'
    && error.report.deploymentId === '42');
  assert.deepEqual(target.contracts, [
    ...loaded.config.contracts.map((contract) => ['42', '31337', contract.role, contract.address,
      contract.deploymentBlock.toString(), contract.abiVersion]),
    ['42', '31337', 'governance_token', loaded.governanceToken.address, '9', 'sc02-governance-token-v1'],
  ]);
  assert.equal(target.deployments.length, 1);
  assert.equal(target.deployments[0]![1], 'receiver-visible-name');
  assert.equal(target.deployments[0]![2], '10', 'deployment block remains the earliest raw contract, not GOV or scanFromBlock');
  assert.equal(JSON.parse(target.deployments[0]![4] as string).governanceToken, loaded.governanceToken.address);
  assert.deepEqual(loaded.config.contracts.map((contract) => contract.role), ['budget_token', 'treasury', 'timelock', 'governor']);
  assert.equal(loaded.config.fromBlock, 8n);
  assert.equal(loaded.config.deploymentId, '999', 'the source numeric id is not the generated target id or API name');
});

test('BE06 rolls back registration failures at every transaction boundary and role', async () => {
  for (const at of ['BEGIN', 'deployment', 'budget_token', 'treasury', 'timelock', 'governor', 'governance_token', 'COMMIT']) {
    const failure = Object.assign(new Error(`Registration failure at ${at}`), { code: '23505' });
    const target = new MetadataPool('target', { at, error: failure });
    await assert.rejects(rebuildDatabase({
      manifest: parseBe06Manifest(manifest(), 'http://127.0.0.1:8545', '80'), atBlock: '80', rpc: metadataRpc(),
      referencePool: new MetadataPool('reference') as unknown as Pool, targetPool: target as unknown as Pool,
    }), (error: unknown) => error === failure);
    assert.deepEqual(target.deployments, [], at);
    assert.deepEqual(target.contracts, [], at);
    assert.equal(target.rollbacks, 1, at);
    assert.deepEqual(target.releases, [false], at);
  }
});

test('BE06 preserves the registration error and discards a client when rollback fails', async () => {
  const failure = new Error('GOV registration failed');
  const target = new MetadataPool('target', { at: 'governance_token', error: failure }, new Error('Connection lost during rollback'));
  await assert.rejects(rebuildDatabase({
    manifest: parseBe06Manifest(manifest(), 'http://127.0.0.1:8545', '80'), atBlock: '80', rpc: metadataRpc(),
    referencePool: new MetadataPool('reference') as unknown as Pool, targetPool: target as unknown as Pool,
  }), (error: unknown) => error === failure);
  assert.deepEqual(target.deployments, []);
  assert.deepEqual(target.contracts, []);
  assert.deepEqual(target.releases, [true]);
});

test('BE06 refuses unverified GOV linkage before registering any target metadata', async () => {
  const target = new MetadataPool('target');
  await assert.rejects(rebuildDatabase({
    manifest: parseBe06Manifest(manifest(), 'http://127.0.0.1:8545', '80'), atBlock: '80',
    rpc: metadataRpc(manifest().contracts.BUD.address),
    referencePool: new MetadataPool('reference') as unknown as Pool, targetPool: target as unknown as Pool,
  }), (error: unknown) => error instanceof IndexerError && error.code === 'BE06_CONTRACT_LINK_MISMATCH');
  assert.deepEqual(target.deployments, []);
  assert.deepEqual(target.contracts, []);
});
