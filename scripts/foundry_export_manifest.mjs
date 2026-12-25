#!/usr/bin/env node
// Export a completed deploy_sepolia.mjs journal as the public manifest. Read-only: never signs or sends.
//   node scripts/foundry_export_manifest.mjs --journal JOURNAL --accounts ROLE_MAP --source SHA --root CHECKOUT \
//     --rpc-url URL --output NEW_FILE
// --root is a built checkout of --source, the reviewed commit the deployment is audited against. The exporter
// may run from a later commit, so the manifest records that commit separately.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Interface, ZeroHash, getAddress, getCreateAddress, id } from 'ethers';
import { CONFIG, SPECS, createRpc, loadProject } from './governance_local.mjs';
import { SEPOLIA, checkSepoliaRoles, validateRoleMap } from './governance_sepolia.mjs';
import { bindReceiptSequence } from './foundry_manifest_receipts.mjs';
import { options } from './sepolia_cli.mjs';
import { readAhead } from './sepolia_read_ahead.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const identity = (...fields) => fields.join().toLowerCase();

/** The twelve calls that follow the five creations, in deployment order. */
function plannedCalls(accounts, contracts, artifacts) {
  const { deployer, funding } = accounts;
  const timelock = contracts.Timelock.address, governor = contracts.Governor.address;
  const call = (from, key, method, args) => identity(from, contracts[key].address,
    new Interface(artifacts[key].abi).encodeFunctionData(method, args), 0n);
  return [
    call(deployer, 'Treasury', 'grantRole', [id('SPENDER_ROLE'), timelock]),
    call(deployer, 'Treasury', 'grantRole', [ZeroHash, timelock]),
    ...['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE'].map(role =>
      call(deployer, 'Timelock', 'grantRole', [id(role), governor])),
    call(deployer, 'Treasury', 'renounceRole', [ZeroHash, deployer]),
    call(deployer, 'Timelock', 'renounceRole', [ZeroHash, deployer]),
    ...['A', 'B', 'C', 'D'].map(name => call(accounts[name], 'GOV', 'delegate', [accounts[name]])),
    call(funding, 'BUD', 'transfer', [contracts.Treasury.address, CONFIG.treasurySeed]),
  ];
}

export async function exportManifest(rpc, { root, source, roleMap, journalBytes, exporterSourceCommit }) {
  const { artifacts, provenance } = await loadProject(root);
  assert.equal(source, provenance.sourceCommit, 'SOURCE_COMMIT');
  const accounts = validateRoleMap(roleMap, source);
  const journal = JSON.parse(journalBytes);
  assert.equal(journal.mode, 'SEPOLIA', 'JOURNAL_MODE');
  assert.equal(journal.status, 'DEPLOYED_K2', 'JOURNAL_STATUS');
  assert.match(journal.sourceCommit, /^[0-9a-f]{40}$/, 'JOURNAL_SOURCE_COMMIT');
  assert.deepEqual(journal.accounts, accounts, 'JOURNAL_ACCOUNTS');
  assert.equal(journal.preRenounceRoleCheck?.stage, 'bootstrap', 'JOURNAL_PRE_RENOUNCE_AUDIT');
  assert.equal(journal.preFundingRoleCheck?.stage, 'final', 'JOURNAL_PRE_FUNDING_AUDIT');

  // Trust only hashes from the journal: everything else is read back from the canonical chain.
  const receipts = [];
  for (const { label, status, transactionHash, transaction } of journal.transactions) {
    assert.equal(status, 'CONFIRMED_K2', `JOURNAL_ROW ${label}`);
    const receipt = await rpc('eth_getTransactionReceipt', [transactionHash]);
    assert.equal(receipt?.status, '0x1', `RECEIPT ${label}`);
    const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]);
    assert.equal(block?.hash, receipt.blockHash, `CANONICAL_RECEIPT ${label}`);
    const sent = await rpc('eth_getTransactionByHash', [transactionHash]);
    assert.equal(block.number, receipt.blockNumber, `RECEIPT_BLOCK ${label}`);
    assert.equal(block.transactions[BigInt(receipt.transactionIndex)]?.toLowerCase(), transactionHash.toLowerCase(),
      `BLOCK_MEMBERSHIP ${label}`);
    assert.equal(sent.hash.toLowerCase(), transactionHash.toLowerCase(), `TRANSACTION_HASH ${label}`);
    assert.deepEqual([sent.blockHash, sent.blockNumber, sent.transactionIndex],
      [receipt.blockHash, receipt.blockNumber, receipt.transactionIndex], `TRANSACTION_POSITION ${label}`);
    assert.equal(identity(receipt.from, receipt.to), identity(sent.from, sent.to), `RECEIPT_PARTIES ${label}`);
    assert.equal(receipt.contractAddress === null ? null : getAddress(receipt.contractAddress),
      sent.to === null ? getCreateAddress(sent) : null, `RECEIPT_CONTRACT ${label}`);
    assert.equal(identity(transaction.from, transaction.to, transaction.data, BigInt(transaction.value), BigInt(transaction.nonce)),
      identity(sent.from, sent.to, sent.input, BigInt(sent.value), BigInt(sent.nonce)), `JOURNAL_TRANSACTION ${label}`);
    receipts.push({ ...receipt, label });
  }
  bindReceiptSequence(journal.transactions, receipts);
  const head = BigInt(await rpc('eth_blockNumber'));
  assert.ok(receipts.every(receipt => head >= BigInt(receipt.blockNumber) + 2n), 'K2');

  const contracts = {}, abi = {};
  for (const [index, [key, spec]] of Object.entries(SPECS).entries()) {
    const receipt = receipts[index];
    assert.ok(receipt.contractAddress, `${key}_CREATE`);
    contracts[key] = {
      address: getAddress(receipt.contractAddress),
      deploymentBlock: String(BigInt(receipt.blockNumber)),
      transactionHash: receipt.transactionHash,
      abiVersion: spec.abiVersion,
      artifactSha256: provenance.artifacts[key].sha256,
    };
    abi[key] = artifacts[key].abi;
  }
  // The role audit covers creations and roles, but not delegations or the Treasury seed.
  const calls = journal.transactions.slice(Object.keys(SPECS).length);
  for (const [index, planned] of plannedCalls(accounts, contracts, artifacts).entries()) {
    const { label, transaction } = calls[index];
    assert.equal(identity(transaction.from, transaction.to, transaction.data, BigInt(transaction.value)), planned, `PLANNED_CALL ${label}`);
  }

  // Take the names from the journal: the audit accepts exactly the set deploy_sepolia.mjs records.
  const testnetScripts = {};
  for (const path of Object.keys(journal.testnetScripts)) {
    assert.match(path, /^scripts\/[a-z_]+\.mjs$/, 'JOURNAL_SCRIPT_PATH');
    testnetScripts[path] = sha(await readFile(join(root, path)));
  }
  const manifest = {
    format: SEPOLIA.format,
    mode: 'SEPOLIA',
    status: 'DEPLOYED_K2',
    chainId: SEPOLIA.chainId,
    network: { ...SEPOLIA },
    confirmations: SEPOLIA.confirmations,
    sourceCommit: source,
    journalSourceCommit: journal.sourceCommit,
    exporterSourceCommit,
    journalSha256: sha(journalBytes),
    roleMap,
    accounts,
    config: { ...CONFIG },
    provenance,
    testnetScripts,
    contracts,
    abi,
    transactions: journal.transactions.map(({ receipt, ...record }) => record),
    receipts,
    scanFromBlock: contracts.GOV.deploymentBlock,
    preRenounceRoleCheck: journal.preRenounceRoleCheck,
    preFundingRoleCheck: journal.preFundingRoleCheck,
  };
  manifest.roleCheck = await checkSepoliaRoles(rpc, manifest, { root });
  return manifest;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = options(process.argv.slice(2), ['--journal', '--accounts', '--source', '--root', '--rpc-url', '--output']);
  const own = fileURLToPath(new URL('../', import.meta.url)), root = resolve(args['--root']);
  const git = (cwd, ...command) => execFileSync('git', command, { cwd, encoding: 'utf8' }).trim();
  // Both recorded commits must describe the code that actually ran.
  for (const cwd of [own, root]) assert.equal(git(cwd, 'status', '--porcelain', '--untracked-files=no'), '', `LOCAL_CHANGES ${cwd}`);
  const manifest = await exportManifest(readAhead(createRpc(args['--rpc-url'])), {
    root,
    source: args['--source'],
    roleMap: JSON.parse(await readFile(args['--accounts'], 'utf8')),
    journalBytes: await readFile(args['--journal']),
    exporterSourceCommit: git(own, 'rev-parse', 'HEAD'),
  });
  const bytes = `${JSON.stringify(manifest, null, 2)}\n`;
  await writeFile(resolve(args['--output']), bytes, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ status: manifest.status, output: args['--output'], sha256: sha(bytes),
    transactions: manifest.transactions.length }, null, 2));
}
