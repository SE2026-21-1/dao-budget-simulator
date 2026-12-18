import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Interface, id, toQuantity } from 'ethers';
import { exportBootstrapManifest } from '../scripts/sc10_manifest_export.mjs';
import { checkBootstrapRows } from './helpers/sc10-checkpoint-snapshot.mjs';
import { buildDeploymentPlan, reconcileDeploymentPlan } from '../scripts/sc10_deployment_coordinator.mjs';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { campaignFixture, root, accounts, artifacts, CONFIG, SEPOLIA, keys } from './helpers/sc10-bootstrap-synthetic.mjs';
import { readVerifiedManifestBundle } from '../indexer/be06/bundle.ts';
import { assertBe06ManifestIntake, loadBe06ManifestBundle, verifyBe06ManifestChain } from '../indexer/be06/manifest.ts';

// Public deterministic fake keys, source compiler artifacts already on disk and
// an in-memory protocol/RPC model only. No real deployment/fork/chain authority.
const encode = value => Buffer.from(JSON.stringify(value));
async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'sc10-manifest-synthetic-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}
const absent = path => assert.rejects(readFile(path), { code: 'ENOENT' });

// Exercise the unchanged production consumer against actual exporter bytes.
// This is an in-process protocol model, never a claimed Sepolia deployment,
// trusted real-chain observation, database rebuild or serving acceptance.
const consumerUrl = 'http://127.0.0.1:1'; // Configuration only; never contacted.
function syntheticConsumerRpc(options, chainProof) {
  const numbers = new Map(chainProof.anchors.map(anchor => [anchor.hash, toQuantity(anchor.number)]));
  return {
    call(method, params = []) {
      if (method === 'eth_getBlockByHash') {
        const number = numbers.get(params[0]);
        return number === undefined ? null : options.rpc('eth_getBlockByNumber', [number, params[1]]);
      }
      return options.rpc(method, params);
    },
  };
}

// Mutating public test evidence and explicitly reapproving its synthetic bytes
// distinguishes semantic intake checks from byte-integrity rejection. This is
// deliberately not a production exporter or authority-generation interface.
async function reapproveSyntheticBundle(output, alter) {
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json')));
  const proof = JSON.parse(await readFile(join(output, 'proof.json')));
  const provenance = JSON.parse(await readFile(join(output, 'provenance.json')));
  const marker = JSON.parse(await readFile(join(output, 'complete.json')));
  alter({ manifest, proof, provenance });
  await writeFile(join(output, 'manifest.json'), encode(manifest));
  await writeFile(join(output, 'proof.json'), encode(proof));
  const outputs = {};
  for (const name of Object.keys(marker.outputs).filter(name => name !== 'provenance.json')) {
    const bytes = await readFile(join(output, name));
    outputs[name] = { sha256: sha256(bytes), bytes: bytes.length };
  }
  provenance.outputs = outputs;
  const bytes = encode(provenance), approved = sha256(bytes);
  await writeFile(join(output, 'provenance.json'), bytes);
  await writeFile(join(output, 'complete.json'), encode({ ...marker, provenanceSha256: approved,
    outputs: { ...outputs, 'provenance.json': { sha256: approved, bytes: bytes.length } } }));
  return approved;
}

test('coordinator independently observes all17 bootstrap operations but does not promote stage proof to deployment acceptance', async () => {
  const c = await campaignFixture();
  const plan = buildDeploymentPlan({ ...c.options, helperSource: c.options.helperSha,
    applicationReleaseSource: '9'.repeat(40), operationalPolicySha256: '8'.repeat(64) });
  const planBytes = encode(plan);
  const result = await reconcileDeploymentPlan({ ...c.options, planBytes, approvedPlanSha256: sha256(planBytes),
    stage: 'BOOTSTRAP', segmentSize: 2, bootstrapAudit: input => auditCaseBootstrapPrefix({ ...input, root }) });
  assert.equal(result.status, 'COMPLETE_K2', result.reconciliation?.errorCode);
  assert.equal(result.confirmedPrefix, 17);
  assert.equal(result.deploymentVerification, 'DEPLOYMENT_UNVERIFIED');
  assert(result.operations.every(row => row.state === 'CONFIRMED_K2' && row.transactionHash));
  assert.equal(result.nextOperationForReview, null);
  assert.deepEqual([result.canSign, result.canSend, result.canResume], [false, false, false]);
});

test('exporter v1 output passes the real BE06 offline consumer without granting real-chain acceptance', async t => {
  const c = await campaignFixture(), parent = await directory(t), output = join(parent, 'bundle');
  assert.equal(c.profile.format, 'dao-budget-sc10-case-profile-v1');
  assert.equal(c.profile.policy.ttlSeconds, 300);
  const summary = await exportBootstrapManifest({ ...c.options, output });
  const manifestBytes = await readFile(join(output, 'manifest.json'));
  const { manifestBytes: consumed, chainProof } = await readVerifiedManifestBundle(output, summary.provenanceSha256);
  assert.deepEqual(consumed, manifestBytes);
  const manifest = JSON.parse(consumed), provenance = JSON.parse(await readFile(join(output, 'provenance.json')));
  const reconciliation = JSON.parse(await readFile(join(output, 'proof.json')));
  const proof = reconciliation.proof.bootstrapProof;
  assert.equal(provenance.format, 'dao-budget-sc10-manifest-export-v1');
  assert.equal(manifest.sourceCommit, SOURCE);
  assert.equal(manifest.config.votingDelay, '60');
  assert.equal(manifest.config.votingPeriod, '300');
  assert.equal(manifest.config.minDelay, '120');
  assert.equal(chainProof.chainId, 11155111n);
  assert.equal(chainProof.genesisHash, SEPOLIA.genesisHash);
  assert.equal(chainProof.confirmations, 2);
  assert.equal(chainProof.receipts.length, 17);
  assert.equal(manifest.transactions.length, 17);
  assert.equal(manifest.receipts.length, 17);
  assert.equal(reconciliation.records.length, 17);
  assert.equal(proof.signedTail, false);
  assert.deepEqual(proof.remaining, []);
  assert.deepEqual(proof.sourceAudits.map(audit => [audit.stage, audit.sourceCommit]), [['bootstrap', SOURCE], ['final', SOURCE]]);
  assert.deepEqual(Object.keys(manifest.contracts), keys);
  for (const key of keys) {
    const bytes = await readFile(join(output, `abi/${key}.json`));
    assert.deepEqual(JSON.parse(bytes), artifacts[key].abi);
    assert.equal(sha256(bytes), manifest.provenance.artifacts[key].abiSha256);
  }
  const loaded = await loadBe06ManifestBundle(output, summary.provenanceSha256, consumerUrl, String(chainProof.auditHeight));
  assertBe06ManifestIntake(loaded);
  assert.equal(loaded.manifestSha256, summary.manifestSha256);
  assert.equal(loaded.governanceToken.address, manifest.contracts.GOV.address.toLowerCase());
  assert.deepEqual(loaded.config.contracts.map(contract => contract.role).sort(), ['budget_token', 'governor', 'timelock', 'treasury']);
  // This executes the actual fresh-chain validator against a labeled fake RPC;
  // it is not recorded as network/deployment/rebuild acceptance.
  await verifyBe06ManifestChain(loaded, syntheticConsumerRpc(c.options, chainProof));
  assert.equal(summary.canSign || summary.canSend || summary.canResume, false);
});

test('current Dev profile-v2 TTL480 retains the same v1 export/intake wire without activating TTL720', async t => {
  const c = await campaignFixture(17, profile => {
    profile.format = 'dao-budget-sc10-case-profile-v2';
    profile.policy.ttlSeconds = 480;
  });
  const parent = await directory(t), output = join(parent, 'v2-profile-bundle');
  const funding = JSON.parse(c.options.fundingJournalBytes);
  assert.equal(JSON.parse(funding.authorityRaw).format, 'dao-budget-sc10-case-authority-v2');
  for (const entry of c.history) {
    const authority = JSON.parse(JSON.parse(entry.journalBytes).authorityRaw);
    assert.equal(authority.format, 'dao-budget-sc10-bootstrap-segment-authority-v2');
    assert.equal(authority.maxAgeSeconds, 480);
    assert.equal(authority.expiresAt, '2026-12-05T10:08:00.000Z');
  }
  const summary = await exportBootstrapManifest({ ...c.options, output });
  const loaded = await loadBe06ManifestBundle(output, summary.provenanceSha256, consumerUrl, '58');
  assertBe06ManifestIntake(loaded);
  const provenance = JSON.parse(await readFile(join(output, 'provenance.json')));
  assert.equal(provenance.format, 'dao-budget-sc10-manifest-export-v1');
  const { chainProof } = await readVerifiedManifestBundle(output, summary.provenanceSha256);
  assert.equal(chainProof.receipts.length, 17);
  await verifyBe06ManifestChain(loaded, syntheticConsumerRpc(c.options, chainProof));
});

test('BE06 rejects damaged, incomplete and semantically invalid actual exporter output', async t => {
  const c = await campaignFixture(), parent = await directory(t), original = join(parent, 'original');
  const summary = await exportBootstrapManifest({ ...c.options, output: original });
  const missing = ['complete.json', 'manifest.json', 'proof.json', 'provenance.json', ...keys.map(key => `abi/${key}.json`)];
  const variants = ['digest', 'byte-length', ...missing.map(name => `missing:${name}`),
    'receipt-evidence', 'transaction-evidence', 'source', 'source-audit', 'signed-tail'];
  for (const [index, kind] of variants.entries()) {
    const output = join(parent, `corrupt-${index}`);
    await cp(original, output, { recursive: true, errorOnExist: true, force: false });
    let approved = summary.provenanceSha256;
    if (kind === 'digest') {
      const path = join(output, 'proof.json'), bytes = await readFile(path);
      bytes[0] = 32; // Same length; the original authenticated digest must reject.
      await writeFile(path, bytes);
    } else if (kind === 'byte-length') {
      const path = join(output, 'abi/GOV.json');
      await writeFile(path, Buffer.concat([await readFile(path), Buffer.from(' ')]));
    } else if (kind.startsWith('missing:')) {
      await rm(join(output, kind.slice('missing:'.length)));
    } else {
      approved = await reapproveSyntheticBundle(output, ({ manifest, proof }) => {
        if (kind === 'receipt-evidence') manifest.receipts.pop();
        if (kind === 'transaction-evidence') manifest.transactions.pop();
        if (kind === 'source') manifest.sourceCommit = '0'.repeat(40);
        if (kind === 'source-audit') proof.proof.bootstrapProof.sourceAudits.pop();
        if (kind === 'signed-tail') proof.proof.bootstrapProof.signedTail = true;
      });
    }
    await assert.rejects(loadBe06ManifestBundle(output, approved, consumerUrl, '58'), { code: 'BE06_BUNDLE_INVALID' }, kind);
  }
});

test('BE06 revalidates actual exporter receipt identities and refuses local-chain relabeling', async t => {
  const c = await campaignFixture(), parent = await directory(t), output = join(parent, 'bundle');
  const summary = await exportBootstrapManifest({ ...c.options, output });
  const { chainProof } = await readVerifiedManifestBundle(output, summary.provenanceSha256);
  const loaded = await loadBe06ManifestBundle(output, summary.provenanceSha256, consumerUrl, String(chainProof.auditHeight));
  const original = syntheticConsumerRpc(c.options, chainProof);
  for (const kind of ['missing-receipt', 'wrong-chain', 'wrong-genesis']) {
    const modeled = {
      async call(method, params = []) {
        if (kind === 'missing-receipt' && method === 'eth_getTransactionReceipt' && params[0] === chainProof.receipts[0].transactionHash) return null;
        if (kind === 'wrong-chain' && method === 'eth_chainId') return '0x7a69';
        const result = await original.call(method, params);
        if (kind === 'wrong-genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0')
          return { ...result, hash: id('owned-anvil-not-sepolia') };
        return result;
      },
    };
    await assert.rejects(verifyBe06ManifestChain(loaded, modeled), { code: 'BE06_BUNDLE_CHAIN_MISMATCH' }, kind);
  }
});

test('known-fake complete protocol exports source schema and all original compiler ABIs without real deployment claims', async t => {
  const c = await campaignFixture(), parent = await directory(t), output = join(parent, 'bundle');
  const historyBefore = c.history.map(entry => Buffer.from(entry.journalBytes));
  const summary = await exportBootstrapManifest({ ...c.options, output });
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json'))), marker = JSON.parse(await readFile(join(output, 'complete.json')));
  const proof = JSON.parse(await readFile(join(output, 'proof.json'))).proof.bootstrapProof;
  assert.equal(proof.status, 'NOT_AUTHORIZED'); assert.equal(proof.confirmedPrefix, 17); assert.equal(proof.signedTail, false);
  assert.deepEqual(proof.remaining, []); assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  assert.equal(proof.sourceAudits.at(-1).sourceCommit, SOURCE);
  assert.equal(summary.status, 'EXPORTED_DEPLOYED_K2');
  assert.equal(manifest.format, 'dao-budget-sepolia-governance-v1'); assert.equal(manifest.chainId, '11155111');
  assert.equal(manifest.mode, 'SEPOLIA'); assert.equal(manifest.status, 'DEPLOYED_K2'); assert.equal(manifest.confirmations, '2');
  assert.equal(manifest.sourceCommit, SOURCE); assert.deepEqual(manifest.accounts, accounts); assert.deepEqual(manifest.config, CONFIG);
  checkBootstrapRows(manifest, c.profile.bootstrap, c.f.journal.records);
  assert.equal(manifest.transactions.length, 17); assert.equal(manifest.receipts.length, 17);
  for (const [i, op] of c.profile.bootstrap.entries()) {
    assert.equal(manifest.transactions[i].label, op.label); assert.equal(manifest.receipts[i].label, op.label);
    assert.equal(manifest.transactions[i].transactionHash, c.f.activeReceipts[i].transactionHash);
    assert.equal(manifest.receipts[i].blockHash, c.f.activeReceipts[i].blockHash);
  }
  for (const [i, key] of keys.entries()) {
    assert.equal(manifest.contracts[key].address, c.f.activeReceipts[i].contractAddress);
    assert.equal(manifest.contracts[key].deploymentBlock, String(BigInt(c.f.activeReceipts[i].blockNumber)));
    assert.equal(manifest.contracts[key].transactionHash, c.f.activeReceipts[i].transactionHash);
    const bytes = await readFile(join(output, `abi/${key}.json`));
    assert.deepEqual(JSON.parse(bytes), artifacts[key].abi); assert.equal(sha256(bytes), manifest.provenance.artifacts[key].abiSha256);
  }
  assert.equal(manifest.scanFromBlock, manifest.contracts.GOV.deploymentBlock);
  assert.equal(manifest.preRenounceRoleCheck.stage, 'bootstrap'); assert.equal(manifest.roleCheck.stage, 'final');
  assert.equal(manifest.roleCheck.anchorRecheck.blockHash, manifest.roleCheck.blockHash);
  assert.equal(manifest.roleCheck.tipAnchorRecheck.blockHash, manifest.roleCheck.tipCheck.blockHash);
  assert.equal(manifest.exportProvenance.historySha256, c.options.approvedHistorySha256);
  for (const [name, expected] of Object.entries(marker.outputs)) {
    const bytes = await readFile(join(output, name)); assert.equal(sha256(bytes), expected.sha256); assert.equal(bytes.length, expected.bytes);
  }
  assert.equal(sha256(await readFile(join(output, 'provenance.json'))), marker.provenanceSha256);
  assert.ok(!(await readdir(output)).includes('.complete.pending'));
  assert.deepEqual(c.history.map(entry => Buffer.from(entry.journalBytes)), historyBefore);
  assert.equal(summary.canSign || summary.canSend || summary.canResume, false);
});

test('partial, unsigned, signed unknown and pending bootstrap tails cannot export terminal status', async t => {
  const parent = await directory(t);
  for (const kind of ['partial', 'unsigned', 'unknown', 'pending']) {
    const c = await campaignFixture(kind === 'partial' ? 15 : 17), output = join(parent, kind);
    if (kind !== 'partial') c.rewrite(3, journal => {
      journal.status = 'FAIL_STOP'; const tail = journal.records.at(-1); delete tail.receipt;
      if (kind === 'unsigned') { tail.status = 'AWAITING_SIGNER'; delete tail.transactionHash; }
      else tail.status = 'SIGNED';
    });
    if (kind === 'unknown' || kind === 'pending') {
      const rpc = c.options.rpc, tailHash = c.f.activeReceipts.at(-1).transactionHash;
      c.options.rpc = (method, params = []) => {
        if (params[0] === tailHash && method === 'eth_getTransactionReceipt') return null;
        if (params[0] === tailHash && method === 'eth_getTransactionByHash') return kind === 'unknown' ? null :
          { ...c.f.transactions[tailHash], blockHash: null, blockNumber: null, transactionIndex: null };
        return rpc(method, params);
      };
    }
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }), /refused/); await absent(join(output, 'manifest.json'));
  }
});

test('chain, deployment, receipt, canonical, runtime, role and late complete-receipt drift all refuse export', async t => {
  const parent = await directory(t);
  for (const kind of ['chain', 'genesis', 'receipt', 'creation', 'below-k2', 'membership', 'runtime', 'roles', 'reorg', 'late-fee', 'late-sender', 'late-destination']) {
    const c = await campaignFixture(), output = join(parent, kind), rpc = c.options.rpc, first = c.f.activeReceipts[0];
    let canonicalReads = 0, stateObserved = false;
    c.options.rpc = async (method, params = []) => {
      const result = await rpc(method, params);
      if (method === 'eth_call') stateObserved = true;
      if (kind === 'chain' && method === 'eth_chainId') return '0x1';
      if (kind === 'genesis' && method === 'eth_getBlockByNumber' && params[0] === '0x0') return { ...result, hash: id('wrong-genesis') };
      if (kind === 'below-k2' && method === 'eth_blockNumber') return c.f.activeReceipts.at(-1).blockNumber;
      if (kind === 'creation' && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) return { ...result, contractAddress: accounts.outsider };
      if (stateObserved && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) {
        if (kind === 'late-fee') return { ...result, effectiveGasPrice: '0x1' };
        if (kind === 'late-sender') return { ...result, from: accounts.outsider };
        if (kind === 'late-destination') return { ...result, to: accounts.outsider };
      }
      if (kind === 'receipt' && method === 'eth_getTransactionReceipt' && params[0] === first.transactionHash) return { ...result, gasUsed: '0x10001' };
      if (kind === 'membership' && method === 'eth_getBlockByNumber' && params[0] === first.blockNumber) return { ...result, transactions: [id('wrong-member')] };
      if (kind === 'runtime' && method === 'eth_getCode' && params[0].toLowerCase() === c.profile.creates[0].address.toLowerCase()) return '0x6000';
      if (kind === 'roles' && method === 'eth_call' && params[0].to.toLowerCase() === c.profile.creates[2].address.toLowerCase()) {
        const iface = new Interface(artifacts.Treasury.abi), parsed = iface.parseTransaction({ data: params[0].data });
        if (parsed.name === 'hasRole') return iface.encodeFunctionResult(parsed.fragment, [true]);
      }
      if (kind === 'reorg' && method === 'eth_getBlockByNumber' && params[0] === '0x3a' && ++canonicalReads >= 3) return { ...result, hash: id('reorg-during-export') };
      return result;
    };
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }), /refused/); await absent(join(output, 'complete.json'));
  }
});

test('approved profile/source/artifact/ABI/history/funding mismatches and unsealed history refuse', async t => {
  const parent = await directory(t);
  for (const kind of ['profile-bytes', 'accounts', 'source', 'artifact', 'abi', 'history', 'funding', 'unsealed', 'history-changed']) {
    const c = await campaignFixture(17, profile => {
      if (kind === 'source') profile.manifestTemplate.provenance.sourceHashes[Object.keys(profile.manifestTemplate.provenance.sourceHashes)[0]] = '0'.repeat(64);
      if (kind === 'artifact') profile.manifestTemplate.provenance.artifacts.GOV.sha256 = '0'.repeat(64);
      if (kind === 'abi') profile.manifestTemplate.provenance.artifacts.GOV.abiSha256 = '0'.repeat(64);
    }), output = join(parent, kind);
    if (kind === 'profile-bytes') c.options.profileBytes = Buffer.concat([c.options.profileBytes, Buffer.from(' ')]);
    if (kind === 'accounts') c.options.approvedAccountsSha256 = '0'.repeat(64);
    if (kind === 'history') c.options.approvedHistorySha256 = '0'.repeat(64);
    if (kind === 'funding') c.options.approvedFundingJournalSha256 = '0'.repeat(64);
    if (kind === 'unsealed') c.options.store.readHistory = async () => { throw new Error('unsealed history HOLD'); };
    if (kind === 'history-changed') {
      const read = c.options.store.readHistory; let count = 0;
      c.options.store.readHistory = async () => { const history = await read(); if (++count > 1) history.at(-1).seal.ordinal = 99; return history; };
    }
    await assert.rejects(exportBootstrapManifest({ ...c.options, output }),
      ['source', 'artifact', 'abi'].includes(kind) ? /BOOTSTRAP_AUDIT_BLOCKED/ : undefined);
    await absent(join(output, 'manifest.json'));
  }
});

test('existing output directory/file/symlink and symlinked parent are never overwritten', async t => {
  const parent = await directory(t), c = await campaignFixture();
  const existing = join(parent, 'existing'), file = join(parent, 'file'), alias = join(parent, 'alias'), parentAlias = join(parent, 'parent-alias');
  await mkdir(existing); await writeFile(join(existing, 'sentinel'), 'unchanged'); await writeFile(file, 'unchanged');
  await symlink(existing, alias); await symlink(existing, parentAlias);
  for (const output of [existing, file, alias, join(parentAlias, 'new')]) await assert.rejects(exportBootstrapManifest({ ...c.options, output }));
  assert.equal(await readFile(file, 'utf8'), 'unchanged'); assert.equal(await readFile(join(existing, 'sentinel'), 'utf8'), 'unchanged');
  assert.deepEqual(await readdir(existing), ['sentinel']);
});
