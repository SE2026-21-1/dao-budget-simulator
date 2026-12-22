// Owned offline Anvil only. Never copy the profile's Sepolia network, mode,
// endpoint or signer-owner declaration into a deployment handoff.
import assert from 'node:assert/strict';
import { link, mkdir, open, readFile, readdir, realpath, stat, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { getAddress, id, Interface, toQuantity, ZeroHash } from 'ethers';
import { isAncillaryTopic } from '../../indexer/ancillary-abi.ts';
import { assertBe06ManifestIntake, loadBe06ManifestBundle, parseBe06Manifest } from '../../indexer/be06/manifest.ts';
import { readChainMetadata, verifyRequestedHash } from '../../indexer/be06/rebuild.ts';
import { buildModel } from '../../indexer/projection/model.ts';
import { readBatch, readHeader } from '../../indexer/reader.ts';
import { CONFIG, SPECS } from '../../scripts/governance_local.mjs';
import { outputNew, readPublic } from '../../scripts/sc10_case_cli.mjs';
import { CASE_ATTEMPT_LEDGER_DIRECTORY } from '../../scripts/sc10_case_journal.mjs';
import { SOURCE, quantity, sha256, uint } from '../../scripts/sc10_case_profile.mjs';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';
import { digest, ledger, steps } from './sc10-b-ledger.mjs';
import { history } from './sc10-b-recovery.mjs';
import { verifyReceipt } from './sc10-checkpoint.mjs';

// Required by the parser only; no provider is constructed.
const rpcUrl = 'http://127.0.0.1:0';
const scope = { classification: 'SYNTHETIC_OWNED_ANVIL_ONLY', mode: 'DISPOSABLE_FORK_NOT_TESTNET',
  canSign: false, canSend: false, canResume: false, realTransactionAuthority: false };
const encode = value => Buffer.from(JSON.stringify(value, (key, item) => {
  assert.ok(!/^(privateKey|secretKey|raw|signedRaw|rawTransaction|signedTransaction|signature)$/i.test(key), 'NONPUBLIC_EVIDENCE');
  if (['canSign', 'canSend', 'canResume', 'realTransactionAuthority'].includes(key)) assert.ok(item === false, 'AUTHORITY');
  return item;
}, 2) + '\n');

// Same full-fragment comparison as BE06, including constructors, errors and
// indexed event arguments. The ABI files themselves retain the compiler bytes.
function fragments(abi) {
  const items = new Interface(abi).fragments.map(fragment => fragment.format('json')).sort();
  assert.ok(items.length > 0 && items.length === abi.length && new Set(items).size === items.length, 'INVALID_ABI');
  return items;
}

// e17 hashes normalized hex with 0x. The prefix adapter hashes the same
// normalized bytes as bare hex. Derive both from the pinned compiler output.
function runtimeIdentity(artifact, provenance, identity) {
  const { object, immutableReferences = {} } = artifact.deployedBytecode;
  assert.equal(sha256(artifact.bytecode.object), provenance.creationBytecodeSha256, 'CREATION_BYTECODE');
  assert.equal(sha256(object), provenance.runtimeBytecodeSha256, 'RUNTIME_BYTECODE');
  assert.deepEqual(immutableReferences, provenance.immutableReferences, 'IMMUTABLE_REFERENCES');
  const bytes = Buffer.from(object.slice(2), 'hex');
  for (const ranges of Object.values(immutableReferences)) for (const { start, length } of ranges) {
    assert.ok(Number.isSafeInteger(start) && Number.isSafeInteger(length) && start >= 0 && length > 0 && start + length <= bytes.length);
    bytes.fill(0, start, start + length);
  }
  const normalized = bytes.toString('hex');
  assert.equal(identity.normalizedRuntimeSha256, sha256(normalized), 'PREFIX_RUNTIME');
  return sha256(`0x${normalized}`);
}

// Verify both sides of the irreversible boundary, including the complete
// holder sets. A matching stage name alone says nothing about renunciation.
function checkRoles(audit, contracts, deployer, proof) {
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
      Object.entries(holders).map(([role, holders]) => ({ role, adminRole: ZeroHash, holders })), `${key}: ${audit.stage} role audit`);
    if (audit.stage === 'final') assert.deepEqual(proof.roles[key].holders, holders, `${key}: final holders`);
  }
}

function assemble(context, source, records, proof, seal) {
  const { profile, accounts, profileSha256, accountsSha256 } = context;
  const { caseId, chainId, manifestTemplate: template } = profile;
  assert.match(caseId, /^sc10-synthetic-owned-fork-[a-f0-9]{40}$/, 'SYNTHETIC_CASE_REQUIRED');
  assert.equal(caseId, `sc10-synthetic-owned-fork-${accounts.deployer.slice(2).toLowerCase()}`, 'DEPLOYER_BINDING');
  assert.match(seal, /^[a-f0-9]{64}$/, 'LEDGER_SEAL');
  assert.equal(chainId, '11155111');
  assert.equal(profile.deploymentSource, SOURCE);
  assert.equal(sha256(encode(profile)), profileSha256, 'PROFILE_BINDING');
  assert.equal(sha256(encode(template.roleMap)), accountsSha256, 'ACCOUNT_BINDING');
  assert.equal(profile.accountsSha256, accountsSha256);
  assert.equal(sha256(encode(source.provenance)), profile.provenanceSha256, 'ARTIFACT_PROVENANCE');
  assert.deepEqual(accounts, template.accounts);
  assert.deepEqual(source.provenance, template.provenance, 'SOURCE_DRIFT');
  assert.equal(source.provenance.sourceCommit, SOURCE);
  const bindings = { caseId, profileSha256, accountsSha256, sourceCommit: SOURCE };
  for (const [key, value] of Object.entries({ ...bindings, confirmedPrefix: 17, status: 'NOT_AUTHORIZED',
    canSign: false, canSend: false, canResume: false, signedTail: false, remainingProposalBlocked: false,
    sourceAuditApplicability: 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED' })) assert.equal(proof[key], value, key);
  assert.deepEqual(proof.remaining, []);
  assert.deepEqual(proof.tokenState, { delegated: ['A', 'B', 'C', 'D'], seeded: true });
  assert.deepEqual(proof.confirmedOperationIds, profile.bootstrap.map(op => op.id));
  assert.deepEqual(proof.sourceAudits.map(a => a.stage), ['bootstrap', 'final']);
  const [preRenounceRoleCheck, roleCheck] = proof.sourceAudits;
  for (const audit of proof.sourceAudits) {
    assert.equal(audit.chainId, chainId);
    assert.equal(audit.sourceCommit, SOURCE);
    assert.equal(audit.confirmations, '2');
    assert.deepEqual(audit.config, CONFIG);
    assert.equal(uint(audit.tipCheck.height), uint(audit.height) + 2n, 'SOURCE_K2');
  }
  assert.deepEqual(proof.anchor, { number: roleCheck.height, hash: roleCheck.blockHash });
  assert.deepEqual(proof.tipAnchor, { number: roleCheck.tipCheck.height, hash: roleCheck.tipCheck.blockHash });
  const plan = [...profile.funding, ...profile.bootstrap];
  assert.equal(records.length, 23, 'INCOMPLETE_SETUP');
  assert.equal(new Set(records.map(r => r.transactionHash)).size, 23, 'DUPLICATE_SETUP');
  const links = [];
  for (const [i, { operationId, status, transactionHash, receipt, unsigned }] of records.entries()) {
    const op = plan[i], price = uint(unsigned.gasPriceWei);
    assert.equal(operationId, op.id, 'SETUP_ORDER');
    assert.equal(status, 'CONFIRMED_K2', 'UNRESOLVED_SETUP');
    assert.ok(price > 0n && price <= uint(profile.policy.feeCapWei), 'SETUP_FEE');
    assert.ok(getAddress(unsigned.from) === op.from && (unsigned.to === null ? null : getAddress(unsigned.to)) === op.to
      && ['nonce', 'gasLimit', 'valueWei', 'data'].every(k => unsigned[k] === op[k]), 'SETUP_PAYLOAD');
    assert.equal(receipt.transactionHash, transactionHash);
    assert.equal(receipt.type, '0x0', 'SETUP_TRANSACTION_TYPE');
    if (!op.createdRole) assert.equal(receipt.contractAddress, null);
    const block = quantity(receipt.blockNumber), prior = records[i - 1]?.receipt;
    if (prior) assert.ok(block > quantity(prior.blockNumber) || (block === quantity(prior.blockNumber)
      && quantity(receipt.transactionIndex) > quantity(prior.transactionIndex)), 'RECEIPT_ORDER');
    if (i >= 6) links.push({ operationId, transactionHash, signer: op.from, nonce: op.nonce,
      blockNumber: String(block), blockHash: receipt.blockHash, transactionIndex: String(quantity(receipt.transactionIndex)),
      contractAddress: receipt.contractAddress, k2: true });
  }
  assert.deepEqual(proof.receiptLinks, links, 'BOOTSTRAP_LINKS');
  assert.equal(preRenounceRoleCheck.height, links[9].blockNumber);
  assert.ok(uint(preRenounceRoleCheck.tipCheck.height) < uint(links[10].blockNumber), 'PRE_RENOUNCE_K2');
  assert.ok(uint(links.at(-1).blockNumber) <= uint(roleCheck.height), 'SETUP_AFTER_AUDIT');
  const contracts = {}, abis = {};
  for (const [i, key] of Object.keys(SPECS).entries()) {
    const { transactionHash, blockNumber: deploymentBlock, contractAddress } = links[i];
    const address = getAddress(contractAddress), abiVersion = SPECS[key].abiVersion;
    assert.deepEqual(template.contracts[key], { address, abiVersion });
    assert.deepEqual(proof.createIdentities[i], { role: key, nonce: profile.bootstrap[i].nonce, predicted: address, actual: address },
      `${key}: actual CREATE`);
    const bytes = Buffer.from(JSON.stringify(source.artifacts[key].abi));
    const abiSha256 = sha256(bytes);
    assert.equal(abiSha256, template.provenance.artifacts[key].abiSha256, `${key}: compiler ABI drift`);
    const { runtimeSha256, address: audited } = proof.identities[key];
    assert.equal(audited, address);
    const normalizedRuntimeSha256 = runtimeIdentity(source.artifacts[key], template.provenance.artifacts[key], proof.identities[key]);
    for (const audit of proof.sourceAudits) assert.deepEqual(audit.identities[key],
      { address, deploymentBlock, transactionHash, abiSha256, runtimeSha256, normalizedRuntimeSha256 }, `${key}: source identity`);
    contracts[key] = { address, abiVersion, deploymentBlock, transactionHash };
    abis[key] = bytes;
  }
  for (const audit of proof.sourceAudits) checkRoles(audit, contracts, accounts.deployer, proof);
  const bootstrap = records.slice(6);
  const manifest = { ...scope, format: template.format, status: 'SYNTHETIC_K2',
    deploymentName: `synthetic-b-${seal}`, chainId, confirmations: '2', scanFromBlock: contracts.GOV.deploymentBlock,
    sourceCommit: SOURCE, provenance: template.provenance, accounts, config: CONFIG, contracts,
    preRenounceRoleCheck, roleCheck, transactions: bootstrap.map(({ transactionHash, status, unsigned }, i) =>
      ({ label: profile.bootstrap[i].label, transactionHash, status, transaction: unsigned })),
    receipts: bootstrap.map(({ receipt }, i) => ({ ...receipt, label: profile.bootstrap[i].label })) };
  return { plan, manifest, abis, bindings: { ...bindings, ledgerSealSha256: seal } };
}

// The real four-source scanner and decoder, with GOV retained as metadata.
// Only setup receipts belong to this snapshot; never infer demo success here.
async function scanSetup(config, transport, height, records, manifest) {
  const { batch, discardedOutsideDeployment } = await readBatch(config, transport, config.fromBlock, height);
  assert.equal(discardedOutsideDeployment, 0);
  assert.equal(batch.blocks.at(-1).hash, manifest.roleCheck.blockHash, 'SCAN_REORG');
  const indexed = new Set(config.contracts.map(c => c.address));
  const events = [];
  let cursor = 0;
  for (const { receipt } of records) for (const expected of receipt.logs) {
    if (!indexed.has(expected.address.toLowerCase())) continue;
    const { log, decode } = batch.logs[cursor++];
    for (const key of ['address', 'blockHash', 'blockNumber', 'transactionHash', 'transactionIndex', 'logIndex', 'topics', 'data'])
      assert.deepEqual(log.rawLog[key], expected[key], `INDEXED_LOG_${key}`);
    assert.equal(decode.status, 'decoded', `${log.contract.role}: ${decode.message}`);
    if (isAncillaryTopic(log.contract.role, log.topics[0])) continue;
    events.push({ id: `${log.blockHash}:${log.logIndex}`, role: log.contract.role, address: log.contract.address,
      block: String(log.blockNumber), blockHash: log.blockHash, timestamp: String(batch.blocks[Number(log.blockNumber - config.fromBlock)].timestamp),
      tx: log.transactionHash, txIndex: String(log.transactionIndex), logIndex: String(log.logIndex),
      name: decode.eventName, payload: decode.payload });
  }
  assert.equal(cursor, batch.logs.length, 'INDEXED_LOG_COUNT');
  const { Treasury, Governor } = manifest.contracts;
  const model = buildModel(events, Treasury.address.toLowerCase(), Governor.address.toLowerCase());
  assert.equal(model.proposals.length, 0, 'UNEXPECTED_SETUP_PROPOSAL');
  assert.equal(model.totalIn, uint(CONFIG.treasurySeed), 'INDEXED_SEED');
  assert.equal(model.totalOut, 0n, 'UNEXPECTED_SETUP_PAYMENT');
  return { indexedLogs: cursor, businessEvents: events.length, projectedTreasuryWei: String(model.balance) };
}

async function validate(manifest, plan, records, proof, rpc) {
  const audit = manifest.roleCheck, height = uint(audit.height), tip = uint(audit.tipCheck.height);
  // #146 is a governance-v1 fork, never a Sepolia manifest. Extract just
  // the scanner descriptors into BE06's generic schema, with no trust token.
  assert.equal(manifest.format, 'dao-budget-sepolia-governance-v1');
  assert.equal(manifest.mode, scope.mode);
  assert.throws(() => parseBe06Manifest(manifest, rpcUrl, audit.height), { code: 'INVALID_CONFIG', message: /Sepolia handoff requires/ });
  const { deploymentName, chainId, sourceCommit, confirmations, scanFromBlock, contracts } = manifest;
  const parsed = parseBe06Manifest({ format: 'dao-budget-be06-manifest-v1', deploymentName, chainId, sourceCommit,
    confirmations, scanFromBlock, contracts }, rpcUrl, audit.height);
  assert.equal(parsed.deploymentName, manifest.deploymentName);
  assert.equal(parsed.sourceCommit, SOURCE);
  assert.equal(parsed.config.chainId, 11155111n);
  assert.equal(parsed.config.confirmations, 2);
  assert.equal(parsed.config.fromBlock, parsed.governanceToken.deploymentBlock);
  assert.throws(() => assertBe06ManifestIntake(parsed), { code: 'BE06_BUNDLE_REQUIRED' });
  const transport = { call: rpc };
  assert.ok(quantity(await rpc('eth_blockNumber', [])) >= tip, 'LOST_K2');
  for (const check of proof.sourceAudits) {
    const block = await readHeader(transport, uint(check.height));
    assert.equal(block.hash, check.blockHash, 'AUDIT_REORG');
    assert.equal(block.timestamp, uint(check.timestamp));
    assert.equal((await readHeader(transport, uint(check.tipCheck.height))).hash, check.tipCheck.blockHash, 'TIP_REORG');
  }
  for (const [i, { transactionHash, receipt, unsigned }] of records.entries()) {
    const tx = await rpc('eth_getTransactionByHash', [transactionHash]);
    assert.equal(tx?.type, '0x0', 'SETUP_TRANSACTION_TYPE');
    const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]);
    const again = await rpc('eth_getTransactionReceipt', [transactionHash]);
    verifyReceipt(plan[i], transactionHash, tx, receipt, block, toQuantity(tip), again, uint(unsigned.gasPriceWei));
  }
  const scan = await scanSetup(parsed.config, transport, height, records, manifest);
  const metadata = await readChainMetadata(parsed.config, transport, height, audit.blockHash, uint(audit.timestamp), parsed.governanceToken);
  assert.deepEqual({ ...metadata.governanceConfig, treasurySeed: metadata.treasuryBalance }, CONFIG, 'BE06_CONFIGURATION');
  assert.equal(scan.projectedTreasuryWei, metadata.treasuryBalance, 'BE06_SEED');
  for (const { address, codeHash } of Object.values(metadata.contractCodeHashes)) {
    const identity = Object.values(proof.identities).find(row => row.address.toLowerCase() === address);
    assert.equal(codeHash, identity.runtimeKeccak256, 'BE06_RUNTIME');
  }
  await verifyRequestedHash(transport, parsed.config, height, audit.blockHash);
  assert.equal((await readHeader(transport, tip)).hash, audit.tipCheck.blockHash, 'TIP_REORG');
  assert.ok(quantity(await rpc('eth_blockNumber', [])) >= tip, 'LOST_K2');
  return { be06: 'SCANNER_CHAIN_METADATA_AND_IN_MEMORY_PROJECTION', forkManifest: 'INVALID_CONFIG', productionIntake: 'BE06_BUNDLE_REQUIRED',
    confirmedSetup: records.length, fullAbis: Object.keys(manifest.contracts).length, ...scan, ...metadata };
}

// #139's public scope is the deployment name, not a case ID or a SQL row.
// #146's dry handoff pins the actual manifest bytes and the setup-only seal.
function handoffs(manifest, manifestSha256, setupPin) {
  const { chainId, sourceCommit, contracts, deploymentName, format, scanFromBlock, roleCheck } = manifest;
  const frontend = { synthetic: true, purpose: 'Offline frontend boundary tests only; not deployment or release evidence.',
    contractSourceCommit: sourceCommit, chainId, deploymentId: deploymentName,
    contracts: Object.fromEntries(Object.entries(contracts).map(([key, { address }]) =>
      [key, { address: address.toLowerCase(), ...(['GOV', 'BUD'].includes(key) ? { decimals: 18 } : {}) }])) };
  const abiSha256 = Object.fromEntries(Object.keys(contracts).map(key => [key, manifest.provenance.artifacts[key].abiSha256]));
  const handoff = { classification: 'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST', manifestSha256, format,
    sourceCommit, chainId, contracts, scanFromBlock, roleCheckSha256: digest(roleCheck), abiSha256, setupPin,
    canSign: false, canSend: false, canResume: false };
  return { frontend, handoff };
}

async function sync(path) {
  const handle = await open(path, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

/** New, private evidence child only. complete.json commits the byte inventory,
 * not trust in its own digests or permission to use a production deployment. */
export async function exportSynthetic({ directory, context, source, records, proof, seal, rpc }) {
  records = structuredClone(records);
  proof = structuredClone(proof);
  const { plan, manifest, abis, bindings } = assemble(context, source, records, proof, seal);
  const path = join(directory, 'synthetic-bundle');
  assert.ok(directory === resolve(directory) && await realpath(directory) === directory, 'UNSAFE_DIRECTORY');
  const parent = await stat(directory);
  assert.ok(parent.isDirectory() && parent.uid === process.getuid() && !(parent.mode & 0o022), 'UNSAFE_PARENT');
  assert.ok(directory !== CASE_ATTEMPT_LEDGER_DIRECTORY && !directory.startsWith(CASE_ATTEMPT_LEDGER_DIRECTORY + '/'));
  // Slot zero is not trusted on its own. Replay from the separately retained
  // setup head back to it before copying any journal evidence into the bundle.
  const binding = parsePublicJson(await readPublic(join(directory, 'option-b-ledger', '0')));
  assert.equal(binding.profileSha256, bindings.profileSha256, 'LEDGER_PROFILE');
  assert.equal(binding.accountsSha256, bindings.accountsSha256, 'LEDGER_ACCOUNTS');
  const disk = await ledger(directory, binding, plan, { count: steps.length * records.length, seal });
  const entries = await disk.read();
  assert.deepEqual(history(entries, plan, binding), records, 'SETUP_HISTORY');
  assert.equal(entries.at(-1).effect.proofSha256, digest(proof), 'PROOF_SEAL');
  await mkdir(path, { mode: 0o700 });
  await sync(directory);
  await mkdir(join(path, 'abi'), { mode: 0o700 });
  const outputs = {};
  async function put(name, bytes) {
    await outputNew(join(path, name), bytes);
    outputs[name] = { sha256: sha256(bytes), bytes: bytes.length };
  }
  for (const [key, bytes] of Object.entries(abis)) {
    const shared = await readFile(new URL(`../../shared/abi/${SPECS[key].name}.json`, import.meta.url), 'utf8');
    assert.deepEqual(fragments(JSON.parse(bytes)), fragments(JSON.parse(shared)), `${key}: shared ABI drift`);
    await put(`abi/${key}.json`, bytes);
  }
  await put('proof.json', encode({ ...scope, ...bindings, records, bootstrapProof: proof }));
  await put('manifest.json', encode(manifest));
  const manifestSha256 = outputs['manifest.json'].sha256;
  const stored = await readPublic(join(path, 'manifest.json'));
  assert.equal(sha256(stored), manifestSha256, 'MANIFEST_DRIFT');
  const snapshot = JSON.parse(stored);
  const validation = await validate(snapshot, plan, records, proof, rpc);
  const views = handoffs(snapshot, manifestSha256, seal);
  await put('provenance.json', encode({ format: 'dao-budget-sc10-synthetic-export-v1', ...scope, ...bindings,
    adapterAnchor: proof.anchor, tipAnchor: proof.tipAnchor, ...views, validation, outputs }));
  assert.deepEqual((await readdir(path)).sort(), ['abi', 'manifest.json', 'proof.json', 'provenance.json']);
  assert.deepEqual((await readdir(join(path, 'abi'))).sort(), Object.keys(SPECS).map(key => `${key}.json`).sort());
  for (const [name, descriptor] of Object.entries(outputs)) {
    const bytes = await readPublic(join(path, name));
    assert.ok(bytes.length === descriptor.bytes && sha256(bytes) === descriptor.sha256, 'OUTPUT_DRIFT');
  }
  const provenanceSha256 = outputs['provenance.json'].sha256;
  const complete = encode({ format: 'dao-budget-sc10-synthetic-complete-v1', status: 'SYNTHETIC_COMPLETE',
    ...scope, provenanceSha256, outputs });
  const pending = join(path, '.complete.pending');
  await outputNew(pending, complete);
  await link(pending, join(path, 'complete.json'));
  await sync(path);
  await unlink(pending);
  await sync(path);
  assert.deepEqual(await readPublic(join(path, 'complete.json')), complete, 'MARKER_DRIFT');
  // A matching digest from the synthetic writer is NOT production approval.
  await assert.rejects(loadBe06ManifestBundle(path, provenanceSha256, rpcUrl, manifest.roleCheck.height),
    { code: 'BE06_BUNDLE_INVALID' });
  return { ...scope, path, manifestSha256, provenanceSha256, completeSha256: sha256(complete),
    ...views, validation: { ...validation, productionBundle: 'BE06_BUNDLE_INVALID' } };
}
