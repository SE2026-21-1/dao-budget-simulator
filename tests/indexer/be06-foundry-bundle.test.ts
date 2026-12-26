import assert from 'node:assert/strict';
import { chmod, open, readFile, rename, rm, symlink, writeFile, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Pool } from 'pg';
import {
  assertBe06ManifestIntake,
  loadBe06Manifest,
  loadBe06ManifestBundle,
  parseBe06Manifest,
  verifyBe06ManifestChain,
} from '../../indexer/be06/manifest.js';
import { main } from '../../indexer/be06/cli.js';
import { packageFoundryManifestBundle } from '../../indexer/be06/foundry-bundle.js';
import { rebuildDatabase } from '../../indexer/be06/rebuild.js';
import { blockHash, encode, hash } from '../helpers/be06-bundle-synthetic.js';
import {
  FOUNDRY_EXPORTER,
  FOUNDRY_SOURCE,
  SYNTHETIC_ACCOUNTS,
  SYNTHETIC_CONTRACTS,
  foundryManifestFixture,
  packagedFoundryFixture,
} from '../helpers/be06-foundry-synthetic.js';

const rpc = 'http://127.0.0.1:1'; // config string only; no transport created by offline intake.

async function writeAndPackage(
  workDir: string,
  name: string,
  manifest: Record<string, unknown>,
  expectedSource = FOUNDRY_SOURCE,
  exporterSource?: string,
) {
  const manifestPath = join(workDir, `${name}-manifest.json`);
  const outputDir = join(workDir, `${name}-bundle`);
  const bytes = encode(manifest);
  await writeFile(manifestPath, bytes);
  return packageFoundryManifestBundle({
    manifestPath,
    outputDir,
    expectedSourceCommit: expectedSource,
    expectedManifestSha256: hash(bytes),
    ...(exporterSource !== undefined ? { exporterSourceCommit: exporterSource } : {}),
  });
}

test('valid Foundry DEPLOYED_K2 bundle is packaged, verified, immutable and accepted on-chain', async t => {
  const f = await packagedFoundryFixture(t);
  const loaded = await loadBe06ManifestBundle(f.bundleDir, f.summary.packagedProvenanceSha256, rpc, '20', '7', FOUNDRY_SOURCE);
  assert.equal(loaded.sourceCommit, FOUNDRY_SOURCE);
  assert.equal(loaded.manifestSha256, f.summary.manifestSha256);
  assert.equal(loaded.config.chainId, 11155111n);
  assert.equal(loaded.config.deploymentId, '7');
  assert.equal(loaded.config.fromBlock, 1n);
  assert.deepEqual(loaded.config.contracts.map(c => c.role).sort(), ['budget_token', 'governor', 'timelock', 'treasury']);
  assert.equal(loaded.governanceToken.address, SYNTHETIC_CONTRACTS.GOV.toLowerCase());
  assert.equal(loaded.governanceToken.deploymentBlock, 1n);
  assert.equal(loaded.governanceToken.abiVersion, 'sc02-governance-token-v1');

  // Immutability & WeakMap programmatic guard preserved
  assert.throws(() => { loaded.governanceToken.address = SYNTHETIC_CONTRACTS.BUD.toLowerCase(); }, TypeError);
  const noDb = { query() { throw new Error('No DB access permitted'); } } as unknown as Pool;
  await assert.rejects(
    rebuildDatabase({ manifest: structuredClone(loaded), atBlock: '20', referencePool: noDb, targetPool: noDb }),
    { code: 'BE06_BUNDLE_REQUIRED' },
  );

  // Standalone Foundry Sepolia manifest STILL refused with BE06_BUNDLE_REQUIRED
  await assert.rejects(loadBe06Manifest(f.manifestPath, rpc, '20'), { code: 'BE06_BUNDLE_REQUIRED' });
  const unverified = parseBe06Manifest(f.manifest, rpc, '20');
  assert.throws(() => assertBe06ManifestIntake(unverified), { code: 'BE06_BUNDLE_REQUIRED' });

  // Live chain revalidation passes for matching 17 receipts, anchors and K2
  await verifyBe06ManifestChain(loaded, f.chainRpc(20n));

  // H before auditHeight is refused without RPC/DB
  await assert.rejects(
    loadBe06ManifestBundle(f.bundleDir, f.summary.packagedProvenanceSha256, rpc, '19', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_BEFORE_AUDIT' },
  );
});

test('wrong source commit is rejected across all source-binding points', async t => {
  const f = await packagedFoundryFixture(t);
  const wrongSha = 'a'.repeat(40);
  // 1. Expected source pin mismatch at intake
  await assert.rejects(
    loadBe06ManifestBundle(f.bundleDir, f.summary.packagedProvenanceSha256, rpc, '20', '1', wrongSha),
    { code: 'BE06_BUNDLE_INVALID' },
  );

  // 2. Internal source drift in provenance / roleMap / roleCheck / manifest
  for (const field of ['manifest', 'provenance', 'roleMap', 'roleCheck'] as const) {
    const built = await foundryManifestFixture(FOUNDRY_SOURCE);
    if (field === 'manifest') built.manifest.sourceCommit = wrongSha;
    if (field === 'provenance') built.manifest.provenance.sourceCommit = wrongSha;
    if (field === 'roleMap') built.manifest.roleMap.approvedSourceCommit = wrongSha;
    if (field === 'roleCheck') built.manifest.roleCheck.sourceCommit = wrongSha;
    await assert.rejects(
      writeAndPackage(f.workDir, `wrong-src-${field}`, built.manifest, FOUNDRY_SOURCE),
      { code: 'BE06_BUNDLE_INVALID' },
      field,
    );
  }
});

test('wrong provenance digest and manifest digest mismatch are rejected fail-closed', async t => {
  const f = await packagedFoundryFixture(t);
  // 1. Wrong --bundle-provenance-sha256 rejected BEFORE reading payload files
  await chmod(join(f.bundleDir, 'manifest.json'), 0o600);
  await writeFile(join(f.bundleDir, 'manifest.json'), '{not-json');
  await assert.rejects(
    loadBe06ManifestBundle(f.bundleDir, '0'.repeat(64), rpc, '20', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_INVALID' },
  );

  // 2. Wrong expectedManifestSha256 rejected during packaging
  const built = await foundryManifestFixture(FOUNDRY_SOURCE);
  const mPath = join(f.workDir, 'digest-check.json');
  await writeFile(mPath, encode(built.manifest));
  await assert.rejects(
    packageFoundryManifestBundle({
      manifestPath: mPath,
      outputDir: join(f.workDir, 'digest-check-bundle'),
      expectedSourceCommit: FOUNDRY_SOURCE,
      expectedManifestSha256: 'f'.repeat(64),
    }),
    { code: 'BE06_BUNDLE_INVALID' },
  );
});

test('missing, duplicate, reordered, reverted, wrong-signer and post-audit receipts are rejected', async t => {
  const f = await packagedFoundryFixture(t);
  const cases = [
    'missing-receipt',
    'duplicate-tx',
    'order-mismatch',
    'reverted',
    'wrong-core-signer',
    'wrong-followup-signer',
    'wrong-followup-dest',
    'post-audit-receipt',
  ] as const;

  for (const kind of cases) {
    const built = await foundryManifestFixture(FOUNDRY_SOURCE);
    const m = built.manifest;
    if (kind === 'missing-receipt') {
      m.transactions.pop();
      m.receipts.pop();
    }
    if (kind === 'duplicate-tx') {
      m.transactions[16]!.transactionHash = m.transactions[15]!.transactionHash;
      m.receipts[16]!.transactionHash = m.receipts[15]!.transactionHash;
    }
    if (kind === 'order-mismatch') {
      const tmp = m.receipts[15]!;
      m.receipts[15] = m.receipts[16]!;
      m.receipts[16] = tmp;
    }
    if (kind === 'reverted') m.receipts[10]!.status = '0x0';
    if (kind === 'wrong-core-signer') m.receipts[6]!.from = SYNTHETIC_ACCOUNTS.outsider.toLowerCase();
    if (kind === 'wrong-followup-signer') m.receipts[12]!.from = SYNTHETIC_ACCOUNTS.outsider.toLowerCase();
    if (kind === 'wrong-followup-dest') m.receipts[12]!.to = SYNTHETIC_CONTRACTS.Treasury.toLowerCase();
    if (kind === 'post-audit-receipt') {
      m.receipts[16]!.blockNumber = '0x15'; // 21 > auditHeight 20
      m.receipts[16]!.blockHash = blockHash(21);
    }
    await assert.rejects(
      writeAndPackage(f.workDir, `rcpt-${kind}`, m, FOUNDRY_SOURCE),
      { code: 'BE06_BUNDLE_INVALID' },
      kind,
    );
  }
});

test('wrong chain, conflicting block hash, missing K2, and live on-chain drift are rejected', async t => {
  const f = await packagedFoundryFixture(t);

  // Offline rejections
  for (const kind of ['wrong-chain', 'wrong-genesis', 'conflicting-block-hash', 'missing-k2'] as const) {
    const built = await foundryManifestFixture(FOUNDRY_SOURCE);
    const m = built.manifest;
    if (kind === 'wrong-chain') m.chainId = '31337';
    if (kind === 'wrong-genesis') m.network.genesisHash = blockHash(999);
    if (kind === 'conflicting-block-hash') {
      m.receipts[1]!.blockNumber = m.receipts[0]!.blockNumber;
      m.receipts[1]!.blockHash = blockHash(9999);
    }
    if (kind === 'missing-k2') {
      m.roleCheck.tipCheck.height = '21'; // only +1, lacks K=2
      m.roleCheck.tipCheck.blockHash = blockHash(21);
    }
    await assert.rejects(
      writeAndPackage(f.workDir, `chain-${kind}`, m, FOUNDRY_SOURCE),
      { code: 'BE06_BUNDLE_INVALID' },
      kind,
    );
  }

  // Live chain revalidation rejections (including missing K2, wrong chainId, receipt/anchor/genesis drift)
  const loaded = await loadBe06ManifestBundle(f.bundleDir, f.summary.packagedProvenanceSha256, rpc, '20', '1', FOUNDRY_SOURCE);

  const lowHead = f.chainRpc(20n);
  lowHead.head = 21n; // missing K2
  await assert.rejects(verifyBe06ManifestChain(loaded, lowHead), { code: 'BE06_BUNDLE_CHAIN_MISMATCH' });

  const firstHash = f.receipts[0]!.transactionHash;
  for (const kind of ['null', 'status', 'relocated', 'receipt-reorg', 'sender', 'wrong-chain', 'genesis'] as const) {
    const chain = f.chainRpc(20n);
    const drift = {
      async call(method: string, params: unknown[]): Promise<unknown> {
        const result = await chain.call(method, params);
        if (kind === 'wrong-chain' && method === 'eth_chainId') return '0x1';
        if (kind === 'genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0') {
          return { ...(result as Record<string, unknown>), hash: blockHash(777) };
        }
        if (method === 'eth_getTransactionReceipt' && params[0] === firstHash) {
          if (kind === 'null') return null;
          if (kind === 'status') return { ...(result as Record<string, unknown>), status: '0x0' };
          if (kind === 'relocated') return { ...(result as Record<string, unknown>), blockNumber: '0x2' };
          if (kind === 'receipt-reorg') return { ...(result as Record<string, unknown>), blockHash: blockHash(999) };
          if (kind === 'sender') return { ...(result as Record<string, unknown>), from: SYNTHETIC_ACCOUNTS.outsider.toLowerCase() };
        }
        return result;
      },
    };
    await assert.rejects(verifyBe06ManifestChain(loaded, drift), { code: 'BE06_BUNDLE_CHAIN_MISMATCH' }, kind);
  }
});

test('invalid ABI, contract identity mismatch, capability escalation, symlinks and TOCTOU are rejected', async t => {
  const f = await packagedFoundryFixture(t);

  // Invalid ABI / contract identity / capability
  for (const kind of ['abi-missing-fn', 'abi-digest', 'abi-version', 'contract-addr', 'identity-block', 'capability'] as const) {
    const built = await foundryManifestFixture(FOUNDRY_SOURCE);
    const m = built.manifest;
    if (kind === 'abi-missing-fn') {
      const stripped = (m.abi.GOV as { name?: string }[]).filter(item => item.name !== 'delegate');
      m.abi.GOV = stripped;
      const d = hash(Buffer.from(JSON.stringify(stripped)));
      (m.provenance.artifacts.GOV as Record<string, unknown>).abiSha256 = d;
      (m.roleCheck.identities.GOV as Record<string, unknown>).abiSha256 = d;
    }
    if (kind === 'abi-digest') (m.provenance.artifacts.GOV as Record<string, unknown>).abiSha256 = '0'.repeat(64);
    if (kind === 'abi-version') (m.contracts.GOV as Record<string, unknown>).abiVersion = 'sc02-governance-token-v999';
    if (kind === 'contract-addr') (m.contracts.GOV as Record<string, unknown>).address = SYNTHETIC_ACCOUNTS.outsider;
    if (kind === 'identity-block') (m.roleCheck.identities.GOV as Record<string, unknown>).deploymentBlock = '99';
    if (kind === 'capability') (m as Record<string, unknown>).canSign = true;
    await assert.rejects(
      writeAndPackage(f.workDir, `abi-${kind}`, m, FOUNDRY_SOURCE),
      { code: 'BE06_BUNDLE_INVALID' },
      kind,
    );
  }

  // Symlinked root rejected
  const alias = `${f.bundleDir}-symlink`;
  await symlink(f.bundleDir, alias);
  t.after(() => rm(alias, { force: true }));
  await assert.rejects(
    loadBe06ManifestBundle(alias, f.summary.packagedProvenanceSha256, rpc, '20', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_INVALID' },
  );

  // Symlinked abi file rejected
  const f2 = await packagedFoundryFixture(t);
  await chmod(join(f2.bundleDir, 'abi'), 0o700);
  await rename(join(f2.bundleDir, 'abi/GOV.json'), join(f2.workDir, 'outside-gov.json'));
  await symlink(join(f2.workDir, 'outside-gov.json'), join(f2.bundleDir, 'abi/GOV.json'));
  await assert.rejects(
    loadBe06ManifestBundle(f2.bundleDir, f2.summary.packagedProvenanceSha256, rpc, '20', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_INVALID' },
  );

  // Mid-intake complete.json replacement (TOCTOU) rejected
  const f3 = await packagedFoundryFixture(t);
  await chmod(join(f3.bundleDir, 'complete.json'), 0o600);
  const sample = await open(join(f3.bundleDir, 'complete.json'), 'r');
  const proto = Object.getPrototypeOf(sample) as { read: FileHandle['read'] };
  const original = sample.read as (b: Buffer, o: number, l: number, p: number) => Promise<{ bytesRead: number; buffer: Buffer }>;
  await sample.close();
  let reads = 0;
  t.mock.method(proto, 'read', async function(this: FileHandle, b: Buffer, o: number, l: number, p: number) {
    const out = await original.call(this, b, o, l, p);
    if (++reads === 2) await writeFile(join(f3.bundleDir, 'complete.json'), '{}');
    return out;
  });
  await assert.rejects(
    loadBe06ManifestBundle(f3.bundleDir, f3.summary.packagedProvenanceSha256, rpc, '20', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_INVALID' },
  );
});

test('BE06 CLI enforces --manifest-bundle, --bundle-provenance-sha256 and --expected-source-commit before DB access', async t => {
  const f = await packagedFoundryFixture(t);
  const origRpc = process.env.RPC_URL;
  process.env.RPC_URL = rpc;
  t.after(() => {
    if (origRpc === undefined) delete process.env.RPC_URL;
    else process.env.RPC_URL = origRpc;
  });

  // Standalone Foundry Sepolia manifest rejected via CLI
  await assert.rejects(
    main(['rebuild', '--manifest', f.manifestPath, '--at', '20']),
    { code: 'BE06_BUNDLE_REQUIRED' },
  );
  // --expected-source-commit rejected with --manifest
  await assert.rejects(
    main(['rebuild', '--manifest', f.manifestPath, '--expected-source-commit', FOUNDRY_SOURCE, '--at', '20']),
    { code: 'INVALID_ARGUMENT' },
  );
  // Wrong --expected-source-commit rejected BEFORE DB pool creation
  await assert.rejects(
    main([
      'rebuild',
      '--manifest-bundle', f.bundleDir,
      '--bundle-provenance-sha256', f.summary.packagedProvenanceSha256,
      '--expected-source-commit', 'b'.repeat(40),
      '--at', '20',
    ]),
    { code: 'BE06_BUNDLE_INVALID' },
  );
  // Invalid non-hex --expected-source-commit rejected
  await assert.rejects(
    main([
      'rebuild',
      '--manifest-bundle', f.bundleDir,
      '--bundle-provenance-sha256', f.summary.packagedProvenanceSha256,
      '--expected-source-commit', 'not-a-sha',
      '--at', '20',
    ]),
    { code: 'INVALID_ARGUMENT' },
  );
  // Packager explicitly distinguishes local packaged digest from independent approval
  assert.equal(f.summary.independentTrustAnchor, 'expectedManifestSha256');
  assert.equal(f.summary.approvalStatus, 'UNAPPROVED_LOCAL_PACKAGING_ONLY_INSPECT_PROVENANCE_BEFORE_PINNING');
  // --expected-manifest-sha256 mismatch rejected fail-closed before DB access
  await assert.rejects(
    main([
      'rebuild',
      '--manifest-bundle', f.bundleDir,
      '--bundle-provenance-sha256', f.summary.packagedProvenanceSha256,
      '--expected-source-commit', FOUNDRY_SOURCE,
      '--expected-manifest-sha256', 'c'.repeat(64),
      '--at', '20',
    ]),
    { code: 'BE06_BUNDLE_INVALID' },
  );
});

test('packaged exporter commit always matches the digest-pinned manifest', async t => {
  const f = await packagedFoundryFixture(t);
  assert.equal(f.summary.exporterSourceCommit, FOUNDRY_EXPORTER);
  const confirmed = await writeAndPackage(f.workDir, 'confirmed', f.manifest, FOUNDRY_SOURCE, FOUNDRY_EXPORTER);
  assert.equal(confirmed.exporterSourceCommit, FOUNDRY_EXPORTER);
  for (const [name, manifest, exporter] of [
    ['audited-source', f.manifest, FOUNDRY_SOURCE],
    ['unrelated', f.manifest, 'd'.repeat(40)],
    ['unrecorded', { ...f.manifest, exporterSourceCommit: undefined }, FOUNDRY_EXPORTER],
  ] as const) {
    await assert.rejects(writeAndPackage(f.workDir, name, manifest, FOUNDRY_SOURCE, exporter),
      { code: 'BE06_BUNDLE_INVALID', message: /exporterSourceCommit/ }, name);
  }

  // Intake refuses a relabelled exporter even if that provenance digest was approved.
  const packaged = JSON.parse(await readFile(join(f.bundleDir, 'provenance.json'), 'utf8'));
  const complete = JSON.parse(await readFile(join(f.bundleDir, 'complete.json'), 'utf8'));
  const provenance = encode({ ...packaged, exporterSourceCommit: FOUNDRY_SOURCE });
  const approved = hash(provenance);
  complete.provenanceSha256 = approved;
  complete.outputs['provenance.json'] = { sha256: approved, bytes: provenance.length };
  for (const [name, bytes] of [['provenance.json', provenance], ['complete.json', encode(complete)]] as const) {
    await chmod(join(f.bundleDir, name), 0o600);
    await writeFile(join(f.bundleDir, name), bytes);
  }
  await assert.rejects(loadBe06ManifestBundle(f.bundleDir, approved, rpc, '20', '1', FOUNDRY_SOURCE),
    { code: 'BE06_BUNDLE_INVALID', message: /exporter source/ });
});
