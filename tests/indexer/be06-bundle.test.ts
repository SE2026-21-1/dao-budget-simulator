import assert from 'node:assert/strict';
import { mkdir, open, readFile, rename, rm, symlink, writeFile, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { assertBe06ManifestIntake, loadBe06Manifest, loadBe06ManifestBundle, parseBe06Manifest, verifyBe06ManifestChain } from '../../indexer/be06/manifest.js';
import { main } from '../../indexer/be06/cli.js';
import { rebuildDatabase } from '../../indexer/be06/rebuild.js';
import { fixture, SOURCE, hash, encode, blockHash } from '../helpers/be06-bundle-synthetic.js';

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

test('verified bundle rejects requested H before its final source audit without RPC or database setup', async t => {
  const f = await fixture(t);
  // Regression for the reproduced H5 admission against the approved H20 audit.
  await assert.rejects(loadBe06ManifestBundle(f.directory, f.approved, rpc, '5'), { code: 'BE06_BUNDLE_BEFORE_AUDIT' });
});

test('approved receipt and anchor checks are fresh on every acceptance pass, including current K2 loss', async t => {
  const f = await fixture(t);
  const loaded = await loadBe06ManifestBundle(f.directory, f.approved, rpc, '20');
  const chain = f.chainRpc();
  await verifyBe06ManifestChain(loaded, chain);
  chain.receipts[0]!.from = f.manifest.contracts.BUD!.address;
  await assert.rejects(verifyBe06ManifestChain(loaded, chain), { code: 'BE06_BUNDLE_CHAIN_MISMATCH' });
  const unconfirmed = f.chainRpc();
  unconfirmed.head = 21n;
  await assert.rejects(verifyBe06ManifestChain(loaded, unconfirmed), { code: 'BE06_BUNDLE_CHAIN_MISMATCH' });
});

test('current receipt ambiguity, reorg, identity and canonical membership drift refuse before migrations', async t => {
  const f = await fixture(t);
  const loaded = await loadBe06ManifestBundle(f.directory, f.approved, rpc, '20');
  const firstHash = f.proof.records[0]!.transactionHash;
  for (const kind of ['null', 'status', 'relocated', 'receipt-reorg', 'index', 'sender', 'destination', 'creation',
    'anchor', 'genesis', 'by-hash', 'membership', 'late-anchor']) {
    const chain = f.chainRpc();
    let observedReceipt = false, migrationAttempts = 0;
    const drift = { async call(method: string, params: unknown[]): Promise<unknown> {
      const result = await chain.call(method, params);
      if (method === 'eth_getTransactionReceipt') {
        observedReceipt = true;
        if (params[0] === firstHash) {
          if (kind === 'null') return null;
          assert.ok(result && typeof result === 'object');
          if (kind === 'status') return { ...result, status: '0x0' };
          if (kind === 'relocated') return { ...result, blockNumber: '0x2' };
          if (kind === 'receipt-reorg') return { ...result, blockHash: blockHash(999) };
          if (kind === 'index') return { ...result, transactionIndex: '0x1' };
          if (kind === 'sender') return { ...result, from: f.manifest.contracts.BUD!.address };
          if (kind === 'destination') return { ...result, to: f.manifest.contracts.BUD!.address };
          if (kind === 'creation') return { ...result, contractAddress: f.manifest.contracts.BUD!.address };
        }
      }
      if (method === 'eth_getBlockByNumber') {
        assert.ok(result && typeof result === 'object');
        if (params[0] === '0x0' && kind === 'genesis') return { ...result, hash: blockHash(0) };
        if (params[0] === '0xa' && (kind === 'anchor' || (kind === 'late-anchor' && observedReceipt)))
          return { ...result, hash: blockHash(999) };
      }
      if (method === 'eth_getBlockByHash' && params[0] === blockHash(10) && kind === 'by-hash') {
        assert.ok(result && typeof result === 'object');
        return { ...result, number: '0xb' };
      }
      if (kind === 'membership' && ['eth_getBlockByNumber', 'eth_getBlockByHash'].includes(method)
          && result && typeof result === 'object' && 'number' in result && result.number === '0x1') {
        return { ...result, transactions: [blockHash(999)] };
      }
      return result;
    } };
    const reference = { async query() {
      return { rows: [{ database: 'reference', address: '127.0.0.1', port: 5432 }] };
    } } as unknown as Pool;
    const target = { async query(sql: string) {
      if (sql.includes('current_database()')) return { rows: [{ database: 'target', address: '127.0.0.1', port: 5432 }] };
      assert.ok(sql.includes('AS objects'));
      return { rows: [{ objects: '0' }] };
    }, async connect() {
      migrationAttempts++;
      throw new Error('No migration/registration permitted after proof drift');
    } } as unknown as Pool;
    await assert.rejects(rebuildDatabase({ manifest: loaded, atBlock: '20', rpc: drift, referencePool: reference, targetPool: target }),
      { code: 'BE06_BUNDLE_CHAIN_MISMATCH' }, kind);
    assert.equal(migrationAttempts, 0, `${kind}: rejected before any migration or registration`);
  }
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
