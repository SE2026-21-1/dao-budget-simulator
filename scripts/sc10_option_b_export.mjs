import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { link, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getAddress, id, Interface, ZeroHash } from 'ethers';
import { loadBe06ManifestBundle, parseBe06Manifest, verifyBe06ManifestChain } from '../indexer/be06/manifest.ts';
import { readChainMetadata } from '../indexer/be06/rebuild.ts';
import { readHeader } from '../indexer/reader.ts';
import { digest, ledger, steps } from '../tests/helpers/sc10-b-ledger.mjs';
import { history, reconcile } from '../tests/helpers/sc10-b-recovery.mjs';
import { CONFIG, SPECS } from './governance_local.mjs';
import { outputNew, readPublic } from './sc10_case_cli.mjs';
import { CASE_ATTEMPT_LEDGER_DIRECTORY } from './sc10_case_journal.mjs';
import { ENDPOINT, SOURCE, quantity, sha256, uint, validateCaseProfile } from './sc10_case_profile.mjs';
import { freshCase } from './sc10_tx_operator.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

const passive = { canSign: false, canSend: false, canResume: false };
const encode = value => Buffer.from(JSON.stringify(value, (key, item) => {
  assert.ok(!/^(privateKey|secretKey|mnemonic|password|raw|signedRaw|rawTransaction|signedTransaction|signature|__proto__|prototype)$/i.test(key), 'NONPUBLIC_EVIDENCE');
  if (Object.hasOwn(passive, key) || key === 'realTransactionAuthority') assert.equal(item, false, 'AUTHORITY');
  return item;
}, 2) + '\n');

async function sync(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}

async function retained(directory, context, records, proof, seal, fixture) {
  const { profile, profileSha256, accountsSha256 } = context;
  const { caseId } = profile;
  const prefix = fixture ? 'synthetic-' : '';
  const approved = validateCaseProfile({ profileBytes: await readPublic(join(directory, `${prefix}profile.json`)),
    accountsBytes: await readPublic(join(directory, `${prefix}accounts.json`)),
    approvedProfileSha256: profileSha256, approvedAccountsSha256: accountsSha256 });
  assert.deepEqual(approved, context, 'CASE_BINDING');
  const binding = parsePublicJson(await readPublic(join(directory, 'option-b-ledger', '0')));
  let { campaignId, helperSha } = binding;
  if (fixture) {
    assert.ok(!['mode', 'campaignId', 'helperSha'].some(key => Object.hasOwn(binding, key)), 'DISPOSABLE_LEDGER_REQUIRED');
    assert.match(binding.localGenesis, /^0x[a-f0-9]{64}$/, 'LOCAL_GENESIS_REQUIRED');
    assert.notEqual(binding.localGenesis, profile.manifestTemplate.network.genesisHash, 'LOCAL_GENESIS_REQUIRED');
    campaignId = `offline-${caseId}`;
    helperSha = sha256(await readFile(new URL(import.meta.url)));
  } else {
    assert.ok(binding.mode === 'SEPOLIA' && !Object.hasOwn(binding, 'localGenesis'), 'LIVE_LEDGER_REQUIRED');
    assert.equal(campaignId, `option-b-${caseId}`, 'CAMPAIGN_BINDING');
    assert.match(helperSha, /^[a-f0-9]{40}$/, 'HELPER_SOURCE');
  }
  assert.equal(binding.profileSha256, profileSha256, 'LEDGER_PROFILE');
  assert.equal(binding.accountsSha256, accountsSha256, 'LEDGER_ACCOUNTS');
  assert.equal(binding.cap, profile.policy.feeCapWei, 'LEDGER_FEE');
  assert.deepEqual(binding.creates, profile.creates.map(c => c.address), 'LEDGER_CREATES');
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const disk = await ledger(directory, binding, plan, { count: steps.length * records.length, seal });
  const entries = await disk.read();
  assert.deepEqual(history(entries, plan, binding), records, 'SETUP_HISTORY');
  assert.equal(entries.at(-1).effect.proofSha256, digest(proof), 'PROOF_SEAL');
  // The two checkpoint seals cover exactly the six funding rows and the full
  // setup, respectively. No continuation journal or legacy authority is minted.
  const bindings = { caseId, campaignId, profileSha256, accountsSha256,
    fundingJournalSha256: entries[profile.funding.length * steps.length].previous, historySha256: seal,
    helperSha, sourceCommit: SOURCE, prefixProofSha256: digest(proof) };
  return { disk, bindings, plan, anchor: binding.anchor, localGenesis: binding.localGenesis };
}

function roles(audit, contracts, deployer, proof) {
  const timelock = contracts.Timelock.address.toLowerCase(), governor = contracts.Governor.address.toLowerCase();
  const admins = audit.stage === 'bootstrap' ? [timelock, deployer.toLowerCase()].sort() : [timelock];
  const expected = {
    Treasury: { [ZeroHash]: admins, [id('SPENDER_ROLE')]: [timelock] },
    Timelock: { [ZeroHash]: admins, [id('PROPOSER_ROLE')]: [governor], [id('EXECUTOR_ROLE')]: [governor],
      [id('CANCELLER_ROLE')]: [governor] },
  };
  for (const [key, holders] of Object.entries(expected)) {
    const report = audit.roles[key];
    assert.equal(report.fromBlock, contracts[key].deploymentBlock);
    assert.equal(report.toBlock, audit.height);
    assert.deepEqual(report.roles.map(({ role, adminRole, holders }) => ({ role, adminRole, holders })),
      Object.entries(holders).map(([role, holders]) => ({ role, adminRole: ZeroHash, holders })), `${key}: ${audit.stage} roles`);
    if (audit.stage === 'final') assert.deepEqual(proof.roles[key].holders, holders, `${key}: final holders`);
  }
}

function fragments(abi) {
  const items = new Interface(abi).fragments.map(f => f.format('json')).sort();
  assert.ok(items.length && items.length === abi.length && new Set(items).size === items.length, 'INVALID_ABI');
  return items;
}

async function assemble(context, source, records, proof, bindings) {
  const { profile, accounts, profileSha256, accountsSha256 } = context;
  const { caseId, chainId, manifestTemplate: template } = profile;
  assert.deepEqual(source.provenance, template.provenance, 'SOURCE_DRIFT');
  assert.equal(sha256(encode(source.provenance)), profile.provenanceSha256, 'ARTIFACT_PROVENANCE');
  for (const [key, value] of Object.entries({ caseId, profileSha256, accountsSha256, sourceCommit: SOURCE,
    ...passive, confirmedPrefix: 17, status: 'NOT_AUTHORIZED', signedTail: false, remainingProposalBlocked: false,
    sourceAuditApplicability: 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED' })) assert.equal(proof[key], value, key);
  assert.deepEqual(proof.remaining, []);
  assert.deepEqual(proof.tokenState, { delegated: ['A', 'B', 'C', 'D'], seeded: true });
  assert.deepEqual(proof.confirmedOperationIds, profile.bootstrap.map(op => op.id));
  assert.deepEqual(proof.sourceAudits.map(a => a.stage), ['bootstrap', 'final']);
  const [preRenounceRoleCheck, final] = proof.sourceAudits;
  assert.deepEqual(proof.anchor, { number: final.height, hash: final.blockHash });
  assert.deepEqual(proof.tipAnchor, { number: final.tipCheck.height, hash: final.tipCheck.blockHash });
  const bootstrap = records.slice(6);
  const links = bootstrap.map(({ operationId, transactionHash, receipt }, i) => ({ operationId, transactionHash,
    signer: profile.bootstrap[i].from, nonce: profile.bootstrap[i].nonce, blockNumber: String(quantity(receipt.blockNumber)),
    blockHash: receipt.blockHash, transactionIndex: String(quantity(receipt.transactionIndex)), contractAddress: receipt.contractAddress, k2: true }));
  assert.deepEqual(proof.receiptLinks, links, 'BOOTSTRAP_LINKS');
  assert.equal(preRenounceRoleCheck.height, links[9].blockNumber);
  assert.ok(uint(preRenounceRoleCheck.tipCheck.height) < uint(links[10].blockNumber), 'PRE_RENOUNCE_K2');
  assert.ok(uint(links.at(-1).blockNumber) <= uint(final.height), 'SETUP_AFTER_AUDIT');
  const contracts = {}, abis = {};
  for (const [i, key] of Object.keys(SPECS).entries()) {
    const { transactionHash, blockNumber: deploymentBlock, contractAddress } = links[i];
    const address = getAddress(contractAddress), abiVersion = SPECS[key].abiVersion;
    assert.deepEqual(template.contracts[key], { address, abiVersion });
    assert.deepEqual(proof.createIdentities[i], { role: key, nonce: profile.bootstrap[i].nonce, predicted: address, actual: address });
    const artifact = source.artifacts[key], provenance = source.provenance.artifacts[key];
    const bytes = Buffer.from(JSON.stringify(artifact.abi)), abiSha256 = sha256(bytes);
    assert.equal(abiSha256, provenance.abiSha256, `${key}: compiler ABI drift`);
    const shared = JSON.parse(await readFile(new URL(`../shared/abi/${SPECS[key].name}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(fragments(artifact.abi), fragments(shared), `${key}: shared ABI drift`);
    const { object, immutableReferences = {} } = artifact.deployedBytecode;
    assert.equal(sha256(artifact.bytecode.object), provenance.creationBytecodeSha256);
    assert.equal(sha256(object), provenance.runtimeBytecodeSha256);
    assert.deepEqual(immutableReferences, provenance.immutableReferences);
    const runtime = Buffer.from(object.slice(2), 'hex');
    for (const ranges of Object.values(immutableReferences)) for (const { start, length } of ranges) runtime.fill(0, start, start + length);
    const normalized = runtime.toString('hex'), identity = proof.identities[key];
    assert.equal(identity.address, address);
    assert.equal(identity.normalizedRuntimeSha256, sha256(normalized));
    for (const audit of proof.sourceAudits) assert.deepEqual(audit.identities[key], { address, deploymentBlock,
      transactionHash, abiSha256, runtimeSha256: identity.runtimeSha256, normalizedRuntimeSha256: sha256(`0x${normalized}`) });
    contracts[key] = { address, abiVersion, deploymentBlock, transactionHash };
    abis[key] = bytes;
  }
  for (const audit of proof.sourceAudits) {
    assert.equal(audit.chainId, chainId);
    assert.equal(audit.sourceCommit, SOURCE);
    assert.equal(audit.confirmations, '2');
    assert.deepEqual(audit.config, CONFIG);
    assert.equal(uint(audit.tipCheck.height), uint(audit.height) + 2n, 'SOURCE_K2');
    roles(audit, contracts, accounts.deployer, proof);
  }
  const manifest = { ...template, status: 'DEPLOYED_K2', deploymentName: `sepolia-b-${bindings.historySha256}`,
    scanFromBlock: contracts.GOV.deploymentBlock, contracts, preRenounceRoleCheck, exportProvenance: bindings,
    transactions: bootstrap.map(({ transactionHash, status, unsigned }, i) =>
      ({ label: profile.bootstrap[i].label, transactionHash, status, transaction: unsigned })),
    receipts: bootstrap.map(({ receipt }, i) => ({ ...receipt, label: profile.bootstrap[i].label })) };
  return { manifest, abis };
}

async function verifyChain(rpc, manifest, plan, records, proof, anchor) {
  const transport = { call: rpc };
  const [, final] = proof.sourceAudits;
  const parsed = parseBe06Manifest(manifest, ENDPOINT, final.height);
  assert.equal(quantity(await rpc('eth_chainId', [])), 11155111n, 'NETWORK');
  assert.equal((await readHeader(transport, 0n)).hash, manifest.network.genesisHash, 'GENESIS');
  assert.equal((await readHeader(transport, uint(anchor.number))).hash, anchor.hash, 'CASE_ANCHOR');
  let prior = uint(anchor.number), priorIndex;
  for (const [i, row] of records.entries()) {
    const { receipt, transactionHash, unsigned } = row;
    const block = quantity(receipt.blockNumber), index = quantity(receipt.transactionIndex);
    assert.ok(block > prior || (block === prior && index > priorIndex), 'RECEIPT_ORDER');
    prior = block;
    priorIndex = index;
    assert.equal(receipt.type, '0x0', 'SETUP_TRANSACTION_TYPE');
    const { record } = await reconcile(rpc, plan[i], unsigned.gasPriceWei, transactionHash, receipt);
    assert.deepEqual(record, row, 'SETUP_DRIFT');
  }
  const metadata = await readChainMetadata(parsed.config, transport, uint(final.height), final.blockHash,
    uint(final.timestamp), parsed.governanceToken);
  assert.deepEqual({ ...metadata.governanceConfig, treasurySeed: metadata.treasuryBalance }, CONFIG, 'BE06_CONFIGURATION');
  for (const { address, codeHash } of Object.values(metadata.contractCodeHashes)) {
    const identity = Object.values(proof.identities).find(row => row.address.toLowerCase() === address);
    assert.equal(codeHash, identity.runtimeKeccak256, 'BE06_RUNTIME');
  }
  for (const audit of proof.sourceAudits) {
    const block = await readHeader(transport, uint(audit.height));
    assert.equal(block.hash, audit.blockHash, 'AUDIT_REORG');
    assert.equal(block.timestamp, uint(audit.timestamp));
    const tip = await readHeader(transport, uint(audit.tipCheck.height));
    assert.equal(tip.hash, audit.tipCheck.blockHash, 'TIP_REORG');
    if (audit === final) manifest.roleCheck = { ...audit,
      anchorRecheck: { height: audit.height, blockHash: block.hash },
      tipAnchorRecheck: { height: audit.tipCheck.height, blockHash: tip.hash } };
  }
  assert.ok(quantity(await rpc('eth_blockNumber', [])) >= uint(final.tipCheck.height), 'LOST_K2');
}

/** Read-only replay. The reviewer must retain and independently approve the
 * resulting provenance digest; this writer grants no intake or send authority. */
export async function exportDeployment(input) {
  return publish(input);
}

// The strict BE06 protocol requires its fixed network/mode/status fields.
// Exercise that wire only in a private disposable directory. Never return a
// bundle, digest, verified intake object or frontend from this separate probe.
const offline = { classification: 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET',
  synthetic: true, realTransactionAuthority: false };
export async function verifyDisposableExport(input) {
  const output = await mkdtemp(join(tmpdir(), 'sc10-synthetic-be06-'));
  try {
    await publish(input, output);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}

async function publish({ directory, context, source, records, proof, seal, rpc }, temporary) {
  const fixture = temporary !== undefined, output = temporary ?? directory;
  if (fixture) {
    assert.equal(context.profile.caseId, `sc10-synthetic-owned-fork-${context.accounts.deployer.slice(2).toLowerCase()}`,
      'DISPOSABLE_CASE_REQUIRED');
  } else {
    assert.ok(freshCase(context.profile.caseId), 'FRESH_CASE_REQUIRED');
    assert.equal(context.profile.owner, 'dung0611', 'TV4_OWNER_REQUIRED');
  }
  assert.match(seal, /^[a-f0-9]{64}$/, 'LEDGER_SEAL');
  assert.equal(records.length, 23, 'INCOMPLETE_SETUP');
  assert.ok(records.every(r => r.status === 'CONFIRMED_K2'), 'UNRESOLVED_SETUP');
  assert.equal(new Set(records.map(r => r.transactionHash)).size, 23, 'DUPLICATE_SETUP');
  records = structuredClone(records);
  proof = structuredClone(proof);
  assert.ok(directory === resolve(directory) && await realpath(directory) === directory, 'UNSAFE_DIRECTORY');
  const parent = await stat(directory);
  assert.ok(parent.isDirectory() && parent.uid === process.getuid() && !(parent.mode & 0o077), 'PRIVATE_CASE_REQUIRED');
  assert.ok(directory !== CASE_ATTEMPT_LEDGER_DIRECTORY && !directory.startsWith(CASE_ATTEMPT_LEDGER_DIRECTORY + '/'));
  const { disk, bindings, plan, anchor, localGenesis } = await retained(directory, context, records, proof, seal, fixture);
  const { manifest, abis } = await assemble(context, source, records, proof, bindings);
  const scope = fixture ? offline : undefined;
  if (fixture) {
    const genesis = await rpc('eth_getBlockByHash', [localGenesis, false]);
    assert.ok(genesis?.number === '0x0' && genesis.hash === localGenesis, 'LOCAL_GENESIS_REQUIRED');
    Object.assign(manifest, scope, { deploymentName: `synthetic-b-${seal}` });
    delete manifest.roleMap; // The template's owner declaration does not describe test custody.
  }
  const path = join(output, 'deployment-bundle');
  await mkdir(path, { mode: 0o700 });
  await sync(output);
  await verifyChain(rpc, manifest, plan, records, proof, anchor);
  const { chainId, deploymentName, contracts, roleCheck, format, scanFromBlock, sourceCommit } = manifest;
  const frontend = { ...scope, contractSourceCommit: sourceCommit, chainId, deploymentId: deploymentName,
    contracts: Object.fromEntries(Object.entries(contracts).map(([key, { address }]) =>
      [key, { address: address.toLowerCase(), ...(['GOV', 'BUD'].includes(key) ? { decimals: 18 } : {}) }])) };
  const frontendBytes = encode(frontend), frontendSha256 = sha256(frontendBytes);
  const frontendPath = join(output, 'frontend.json'); // BE06 has an exact closed file inventory.
  await mkdir(join(path, 'abi'), { mode: 0o700 });
  const outputs = {};
  async function put(name, bytes) {
    await outputNew(join(path, name), bytes);
    outputs[name] = { sha256: sha256(bytes), bytes: bytes.length };
  }
  for (const [key, bytes] of Object.entries(abis)) await put(`abi/${key}.json`, bytes);
  await put('manifest.json', encode(manifest));
  const manifestSha256 = outputs['manifest.json'].sha256;
  const handoff = { ...scope, manifestSha256, frontendSha256, format, sourceCommit, chainId, deploymentName, contracts, scanFromBlock,
    roleCheckSha256: digest(roleCheck), abiSha256: Object.fromEntries(Object.keys(contracts).map(key =>
      [key, outputs[`abi/${key}.json`].sha256])), setupPin: seal, ...passive };
  await put('proof.json', encode({ ...scope, ...passive, status: 'COMPLETE_K2', confirmedPrefix: 17, ...bindings,
    fundingRecords: records.slice(0, 6), records: records.slice(6), proof: { bootstrapProof: proof }, handoff }));
  const { height, blockHash, timestamp, tipCheck } = roleCheck;
  await put('provenance.json', encode({ format: 'dao-budget-sc10-manifest-export-v1', ...bindings, ...passive,
    sourceAudit: { height, blockHash, timestamp, tipCheck }, adapterAnchor: proof.anchor, outputs,
    completion: 'Accept this bundle only with complete.json and matching byte digests. No DB, serving, demo or release acceptance.' }));
  await outputNew(frontendPath, frontendBytes);
  assert.equal(sha256(await readPublic(frontendPath)), frontendSha256, 'FRONTEND_DRIFT');
  assert.deepEqual((await readdir(path)).sort(), ['abi', 'manifest.json', 'proof.json', 'provenance.json']);
  assert.deepEqual((await readdir(join(path, 'abi'))).sort(), Object.keys(SPECS).map(key => `${key}.json`).sort());
  for (const [name, descriptor] of Object.entries(outputs)) {
    const bytes = await readPublic(join(path, name));
    assert.ok(bytes.length === descriptor.bytes && sha256(bytes) === descriptor.sha256, 'OUTPUT_DRIFT');
  }
  await disk.read(); // No changed history or successor during the chain observation.
  const provenanceSha256 = outputs['provenance.json'].sha256;
  const marker = encode({ format: 'dao-budget-sc10-manifest-export-complete-v1', status: 'COMPLETE', provenanceSha256, outputs });
  const pending = join(path, '.complete.pending');
  await outputNew(pending, marker);
  await link(pending, join(path, 'complete.json'));
  await sync(path);
  await unlink(pending);
  await sync(path);
  assert.deepEqual(await readPublic(join(path, 'complete.json')), marker, 'MARKER_DRIFT');
  const loaded = await loadBe06ManifestBundle(path, provenanceSha256, fixture ? 'http://127.0.0.1:0' : ENDPOINT, height);
  assert.equal(loaded.manifestSha256, manifestSha256);
  if (fixture) {
    assert.equal(loaded.deploymentName, `synthetic-b-${seal}`);
    await verifyBe06ManifestChain(loaded, { call: rpc });
    return;
  }
  return { status: 'EXPORTED_DEPLOYED_K2', ...passive, path, manifestSha256, provenanceSha256,
    completeSha256: sha256(marker), frontend, frontendPath, frontendSha256, handoff };
}
