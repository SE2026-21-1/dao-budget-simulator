import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, open, readFile, rename, rm, symlink, writeFile, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { Pool } from 'pg';
import { assertBe06ManifestIntake, loadBe06Manifest, loadBe06ManifestBundle, parseBe06Manifest } from '../../indexer/be06/manifest.js';
import { main } from '../../indexer/be06/cli.js';
import { rebuildDatabase } from '../../indexer/be06/rebuild.js';

// SYNTHETIC public JSON only. These internally consistent records are NOT a
// source audit, signature, actual receipt/manifest or deployment acceptance.
const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const specs = {
  GOV: ['GovernanceToken', 'sc02-governance-token-v1'], BUD: ['BudgetToken', 'oz-5.4.0-erc20'],
  Treasury: ['Treasury', 'sc01-itreasury-v1'], Timelock: ['TimelockController', 'oz-5.4.0-timelock'],
  Governor: ['BudgetGovernor', 'oz-5.4.0-governor'],
} as const;
const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const encode = (value: unknown) => Buffer.from(JSON.stringify(value));
const blockHash = (n: number) => `0x${n.toString(16).padStart(64, '0')}`;
const flags = { canSign: false, canSend: false, canResume: false };
type SyntheticContract = { address: string; abiVersion: string; deploymentBlock: string; transactionHash: string };

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'be06-public-SYNTHETIC-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'abi'));
  const files = new Map<string, Buffer>();
  const bindings = { caseId: 'SYNTHETIC-NOT-DEPLOYED', campaignId: 'PUBLIC-IO-TEST', profileSha256: '1'.repeat(64),
    accountsSha256: '2'.repeat(64), fundingJournalSha256: '3'.repeat(64), historySha256: '4'.repeat(64),
    helperSha: '5'.repeat(40), sourceCommit: SOURCE, prefixProofSha256: '6'.repeat(64) };
  const contracts: Record<string, SyntheticContract> = {};
  const artifacts: Record<string, { abiSha256: string }> = {};
  const identities: Record<string, SyntheticContract & { abiSha256: string }> = {};
  const records = Array.from({ length: 17 }, (_, index) => {
    const receipt = { transactionHash: blockHash(100 + index), status: '0x1', blockNumber: `0x${(index + 1).toString(16)}`,
      blockHash: blockHash(index + 1), transactionIndex: '0x0',
      contractAddress: index < 5 ? `0x${(index + 10).toString(16).padStart(40, '0')}` : null, logs: [] };
    return { operationId: `synthetic.${index}`, status: 'CONFIRMED_K2', transactionHash: receipt.transactionHash, receipt };
  });
  for (const [index, [key, [name, abiVersion]]] of Object.entries(specs).entries()) {
    const abi = JSON.parse(await readFile(new URL(`../../shared/abi/${name}.json`, import.meta.url), 'utf8'));
    const abiBytes = encode(abi);
    files.set(`abi/${key}.json`, abiBytes);
    const receipt = records[index]!.receipt;
    contracts[key] = { address: receipt.contractAddress!, abiVersion, deploymentBlock: String(index + 1), transactionHash: receipt.transactionHash };
    artifacts[key] = { abiSha256: hash(abiBytes) };
    identities[key] = { ...contracts[key]!, abiSha256: hash(abiBytes) };
  }
  const originalAudit = { stage: 'final', chainId: '11155111', sourceCommit: SOURCE, height: '20', blockHash: blockHash(20),
    timestamp: '1800000020', tipCheck: { height: '22', blockHash: blockHash(22) }, identities };
  const bootstrapAudit = { stage: 'bootstrap', sourceCommit: SOURCE, height: '10', blockHash: blockHash(10) };
  const roleCheck = { ...originalAudit, anchorRecheck: { height: '20', blockHash: blockHash(20) },
    tipAnchorRecheck: { height: '22', blockHash: blockHash(22) } };
  const bootstrapProof = { ...flags, status: 'NOT_AUTHORIZED', confirmedPrefix: 17, signedTail: false,
    remainingProposalBlocked: false, remaining: [], caseId: bindings.caseId, profileSha256: bindings.profileSha256,
    accountsSha256: bindings.accountsSha256, sourceCommit: SOURCE,
    sourceAuditApplicability: 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED',
    anchor: { number: '20', hash: blockHash(20) }, tipAnchor: { number: '22', hash: blockHash(22) },
    sourceAudits: [bootstrapAudit, originalAudit], confirmedOperationIds: records.map(row => row.operationId),
    receiptLinks: records.map(row => ({ operationId: row.operationId, transactionHash: row.transactionHash,
      blockNumber: String(BigInt(row.receipt.blockNumber)), blockHash: row.receipt.blockHash, transactionIndex: '0',
      contractAddress: row.receipt.contractAddress, k2: true })) };
  const manifest = { format: 'dao-budget-sepolia-governance-v1', mode: 'SEPOLIA', status: 'DEPLOYED_K2',
    sourceCommit: SOURCE, chainId: '11155111', confirmations: '2', scanFromBlock: '1',
    network: { chainId: '11155111', confirmations: '2', rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
      genesisHash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9', format: 'dao-budget-sepolia-governance-v1' },
    contracts, provenance: { sourceCommit: SOURCE, artifacts }, exportProvenance: bindings,
    roleCheck, preRenounceRoleCheck: bootstrapAudit, transactions: records.map(row => ({ transactionHash: row.transactionHash })),
    receipts: records.map(row => ({ ...row.receipt, label: 'SYNTHETIC IO ONLY' })) };
  const proof = { ...flags, status: 'COMPLETE_K2', confirmedPrefix: 17, records,
    historySha256: bindings.historySha256, prefixProofSha256: bindings.prefixProofSha256, proof: { bootstrapProof } };
  const provenance = { format: 'dao-budget-sc10-manifest-export-v1', ...bindings, ...flags, outputs: {},
    sourceAudit: { height: roleCheck.height, blockHash: roleCheck.blockHash, timestamp: roleCheck.timestamp, tipCheck: roleCheck.tipCheck },
    adapterAnchor: bootstrapProof.anchor, completion: 'Accept this bundle only with complete.json and matching byte digests. No DB, serving, demo or release acceptance.' };
  let approved = '';
  async function publish() {
    files.set('manifest.json', encode(manifest)); files.set('proof.json', encode(proof));
    const descriptors = Object.fromEntries([...files].filter(([name]) => name !== 'provenance.json')
      .map(([name, bytes]) => [name, { sha256: hash(bytes), bytes: bytes.length }]));
    provenance.outputs = descriptors;
    const provenanceBytes = encode(provenance);
    files.set('provenance.json', provenanceBytes); approved = hash(provenanceBytes);
    for (const [name, bytes] of files) await writeFile(join(directory, name), bytes);
    await writeFile(join(directory, 'complete.json'), encode({ format: 'dao-budget-sc10-manifest-export-complete-v1',
      status: 'COMPLETE', provenanceSha256: approved,
      outputs: { ...descriptors, 'provenance.json': { sha256: approved, bytes: provenanceBytes.length } } }));
    return approved;
  }
  await publish();
  return { directory, manifest, proof, provenance, files, publish, approved };
}
const rpc = 'http://127.0.0.1:1'; // config string only; no transport is created by intake.

test('complete public bundle binds five serving identities and full ABIs, without turning evidence into authority', async t => {
  const f = await fixture(t);
  const loaded = await loadBe06ManifestBundle(f.directory, f.approved, rpc, '20', '42');
  assert.equal(loaded.manifestSha256, hash(f.files.get('manifest.json')!));
  assert.equal(loaded.sourceCommit, SOURCE);
  assert.equal(loaded.config.chainId, 11155111n);
  assert.equal(loaded.config.deploymentId, '42');
  assert.equal(loaded.config.fromBlock, 1n);
  assert.deepEqual(loaded.config.contracts.map(row => row.role).sort(), ['budget_token', 'governor', 'timelock', 'treasury']);
  assert.equal(loaded.governanceToken.address, f.manifest.contracts.GOV!.address);
  assert.equal(loaded.governanceToken.deploymentBlock, 1n);
  assert.equal(loaded.governanceToken.abiVersion, 'sc02-governance-token-v1');
  const pool = { query() { throw new Error('No DB access permitted'); } } as unknown as Pool;
  await assert.rejects(rebuildDatabase({ manifest: structuredClone(loaded), atBlock: '20', referencePool: pool, targetPool: pool }), { code: 'BE06_BUNDLE_REQUIRED' });
  assert.throws(() => { loaded.governanceToken.address = f.manifest.contracts.BUD!.address; }, TypeError);
  assert.equal(loaded.governanceToken.address, f.manifest.contracts.GOV!.address);
});

test('unapproved provenance refuses before malformed payload children are read', async t => {
  const f = await fixture(t);
  await writeFile(join(f.directory, 'provenance.json'), Buffer.alloc(f.files.get('provenance.json')!.length, 32));
  await rm(join(f.directory, 'manifest.json'));
  await mkdir(join(f.directory, 'manifest.json'));
  await assert.rejects(loadBe06ManifestBundle(f.directory, f.approved, rpc, '20'), {
    code: 'BE06_BUNDLE_INVALID', message: 'Bundle provenance.json digest differs.',
  });
});

test('verified identities stay immutable across the first rebuild await, before chain validation or registration', async t => {
  const f = await fixture(t);
  const loaded = await loadBe06ManifestBundle(f.directory, f.approved, rpc, '20', '42');
  const contract = loaded.config.contracts[0]!;
  const approved = { ...contract };
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const stop = new Error('Stop on target inventory read; no RPC or DB writes');
  // Only the first read boundary is modeled; no actual database is connected.
  const reference = { async query() {
    enter();
    await waiting;
    return { rows: [{ database: 'reference', address: '127.0.0.1', port: 5432 }] };
  } } as unknown as Pool;
  const target = { async query(sql: string) {
    if (!sql.includes('current_database()')) throw stop;
    return { rows: [{ database: 'target', address: '127.0.0.1', port: 5432 }] };
  } } as unknown as Pool;
  const building = rebuildDatabase({ manifest: loaded, atBlock: '20', referencePool: reference, targetPool: target });
  const stopped = assert.rejects(building, error => error === stop);
  await entered;
  try {
    for (const mutate of [
      () => { loaded.sourceCommit = '0'.repeat(40); },
      () => { loaded.manifestSha256 = '0'.repeat(64); },
      () => { loaded.config.chainId = 31337n; },
      () => { loaded.config.rpcUrl = 'http://127.0.0.1:2'; },
      () => { loaded.config.contracts = []; },
      () => { loaded.config.contracts.push({ ...contract }); },
      () => { contract.address = f.manifest.contracts.GOV!.address; },
      () => { contract.abiVersion = 'changed'; },
      () => { contract.deploymentBlock = 999n; },
      () => { loaded.governanceToken.address = f.manifest.contracts.BUD!.address; },
      () => { loaded.governanceToken.abiVersion = 'changed'; },
      () => { loaded.governanceToken.deploymentBlock = 999n; },
      () => { loaded.governanceToken = { ...loaded.governanceToken, address: f.manifest.contracts.BUD!.address }; },
      () => { loaded.config = { ...loaded.config, chainId: 31337n }; },
    ]) assert.throws(mutate, TypeError);
    assert.equal(loaded.sourceCommit, SOURCE);
    assert.equal(loaded.manifestSha256, hash(f.files.get('manifest.json')!));
    assert.equal(loaded.config.chainId, 11155111n);
    assert.equal(loaded.config.rpcUrl, rpc);
    assert.deepEqual(contract, approved);
    assert.equal(loaded.governanceToken.address, f.manifest.contracts.GOV!.address);
    assert.equal(loaded.governanceToken.abiVersion, 'sc02-governance-token-v1');
    assert.equal(loaded.governanceToken.deploymentBlock, 1n);
  } finally {
    release();
    await stopped;
  }
});

test('standalone Sepolia/export intake and programmatic unverified rebuilds refuse before any database access', async t => {
  const f = await fixture(t), manifestPath = join(f.directory, 'manifest.json');
  await assert.rejects(loadBe06Manifest(manifestPath, rpc, '20'), { code: 'BE06_BUNDLE_REQUIRED' });
  f.manifest.format = 'dao-budget-local-handoff-v1'; f.manifest.chainId = '31337';
  await f.publish();
  await assert.rejects(loadBe06Manifest(manifestPath, rpc, '20'), { code: 'BE06_BUNDLE_REQUIRED' });
  const { exportProvenance: _export, ...legacy } = f.manifest;
  await writeFile(manifestPath, encode(legacy));
  const local = await loadBe06Manifest(manifestPath, rpc, '20');
  assert.equal(local.config.chainId, 31337n);
  local.config.chainId = 11155111n;
  const pool = { query() { throw new Error('Database touched before intake'); } } as unknown as Pool;
  await assert.rejects(rebuildDatabase({ manifest: local, atBlock: '20', referencePool: pool, targetPool: pool }), { code: 'BE06_BUNDLE_REQUIRED' });
});

test('missing marker, partial files, unapproved provenance, digest/length drift and unknown output paths refuse', async t => {
  for (const kind of ['marker', 'partial', 'digest', 'length', 'approval', 'extra', 'traversal']) {
    const f = await fixture(t);
    if (kind === 'marker') await rm(join(f.directory, 'complete.json'));
    if (kind === 'partial') await rm(join(f.directory, 'abi/GOV.json'));
    if (kind === 'digest') await writeFile(join(f.directory, 'proof.json'), Buffer.alloc(f.files.get('proof.json')!.length, 32));
    if (kind === 'length') await writeFile(join(f.directory, 'abi/GOV.json'), '[]');
    if (kind === 'extra') await writeFile(join(f.directory, 'unexpected.json'), '{}');
    if (kind === 'traversal') {
      const marker = JSON.parse(await readFile(join(f.directory, 'complete.json'), 'utf8'));
      marker.outputs['../manifest.json'] = marker.outputs['manifest.json'];
      await writeFile(join(f.directory, 'complete.json'), encode(marker));
    }
    await assert.rejects(loadBe06ManifestBundle(f.directory, kind === 'approval' ? '0'.repeat(64) : f.approved, rpc, '20'), { code: 'BE06_BUNDLE_INVALID' }, kind);
  }
});

test('even recomputed output hashes cannot excuse source/proof/creation/ABI or capability inconsistencies', async t => {
  for (const kind of ['binding', 'source', 'network', 'partial', 'anchor', 'receipt', 'creation', 'abi', 'abi-binding', 'capability']) {
    const f = await fixture(t);
    if (kind === 'binding') f.manifest.exportProvenance.historySha256 = '0'.repeat(64);
    if (kind === 'source') f.manifest.sourceCommit = '0'.repeat(40);
    if (kind === 'network') f.manifest.network.genesisHash = blockHash(0);
    if (kind === 'partial') f.proof.confirmedPrefix = 16;
    if (kind === 'anchor') f.manifest.roleCheck.anchorRecheck.blockHash = blockHash(0);
    if (kind === 'receipt') f.proof.records[0]!.receipt.status = '0x0';
    if (kind === 'creation') f.manifest.contracts.GOV!.address = f.manifest.contracts.BUD!.address;
    if (kind === 'abi') {
      const abi: { name?: string }[] = JSON.parse(f.files.get('abi/GOV.json')!.toString());
      const bytes = encode(abi.filter(row => row.name !== 'delegate'));
      f.files.set('abi/GOV.json', bytes);
      f.manifest.provenance.artifacts.GOV!.abiSha256 = hash(bytes);
      f.manifest.roleCheck.identities.GOV!.abiSha256 = hash(bytes);
    }
    if (kind === 'abi-binding') f.manifest.provenance.artifacts.GOV!.abiSha256 = '0'.repeat(64);
    if (kind === 'capability') f.proof.proof.bootstrapProof.canSign = true;
    const approved = await f.publish();
    await assert.rejects(loadBe06ManifestBundle(f.directory, approved, rpc, '20'), { code: 'BE06_BUNDLE_INVALID' }, kind);
  }
});

test('symlinked bundle parent, root, ABI directory and individual output never redirect intake', async t => {
  for (const kind of ['parent', 'root', 'abi', 'file']) {
    const f = await fixture(t);
    if (kind === 'file') {
      await rename(join(f.directory, 'proof.json'), join(f.directory, 'proof-target'));
      await symlink('proof-target', join(f.directory, 'proof.json'));
      // No extra root file: place the target outside the bundle.
      await rename(join(f.directory, 'proof-target'), `${f.directory}-proof-target`);
      await rm(join(f.directory, 'proof.json')); await symlink(`${f.directory}-proof-target`, join(f.directory, 'proof.json'));
      t.after(() => rm(`${f.directory}-proof-target`, { force: true }));
    }
    if (kind === 'abi') {
      await rename(join(f.directory, 'abi'), `${f.directory}-abi`);
      await symlink(`${f.directory}-abi`, join(f.directory, 'abi'));
      t.after(() => rm(`${f.directory}-abi`, { recursive: true, force: true }));
    }
    let path = f.directory;
    if (kind === 'root' || kind === 'parent') {
      const alias = `${f.directory}-alias`;
      await symlink(kind === 'root' ? f.directory : tmpdir(), alias);
      path = kind === 'root' ? alias : join(alias, f.directory.slice(tmpdir().length + 1));
      t.after(() => rm(alias, { force: true }));
    }
    await assert.rejects(loadBe06ManifestBundle(path, f.approved, rpc, '20'), { code: 'BE06_BUNDLE_INVALID' }, kind);
  }
});

test('marker replacement during file intake is rejected, not mistaken for atomic whole-directory publication', async t => {
  const f = await fixture(t), sample = await open(join(f.directory, 'complete.json'), 'r');
  const prototype = Object.getPrototypeOf(sample) as { read: FileHandle['read'] };
  // Select the positional Buffer overload used by the bounded consumer read.
  const original = sample.read as (buffer: Buffer, offset: number, length: number, position: number) =>
    Promise<{ bytesRead: number; buffer: Buffer }>;
  await sample.close();
  let reads = 0;
  t.mock.method(prototype, 'read', async function(this: FileHandle, buffer: Buffer, offset: number, length: number, position: number) {
    const result = await original.call(this, buffer, offset, length, position);
    if (++reads === 3) await writeFile(join(f.directory, 'complete.json'), '{}');
    return result;
  });
  await assert.rejects(loadBe06ManifestBundle(f.directory, f.approved, rpc, '20'), { code: 'BE06_BUNDLE_INVALID' });
});

test('all CLI operations require the explicit approved bundle route and reject partial packets before database setup', async t => {
  const f = await fixture(t);
  const originalRpc = process.env.RPC_URL;
  process.env.RPC_URL = rpc;
  t.after(() => {
    if (originalRpc === undefined) delete process.env.RPC_URL;
    else process.env.RPC_URL = originalRpc;
  });
  await rm(join(f.directory, 'complete.json'));
  for (const operation of ['rebuild', 'export', 'compare']) {
    await assert.rejects(main([operation, '--manifest-bundle', f.directory, '--at', '20']), { code: 'INVALID_ARGUMENT' });
    await assert.rejects(main([operation, '--manifest-bundle', f.directory, '--bundle-provenance-sha256', f.approved, '--at', '20']), { code: 'BE06_BUNDLE_INVALID' });
    await assert.rejects(main([operation, '--manifest', join(f.directory, 'manifest.json'), '--at', '20']), { code: 'BE06_BUNDLE_REQUIRED' });
    await assert.rejects(main([operation, '--manifest', join(f.directory, 'manifest.json'), '--manifest-bundle', f.directory, '--at', '20']), { code: 'INVALID_ARGUMENT' });
  }
  const unverified = parseBe06Manifest(f.manifest, rpc, '20');
  assert.throws(() => assertBe06ManifestIntake(unverified), { code: 'BE06_BUNDLE_REQUIRED' });
});
