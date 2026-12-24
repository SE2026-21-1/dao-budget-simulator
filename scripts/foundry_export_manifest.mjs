#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, SPECS, createRpc, loadProject, validateRoleMap } from './governance_local.mjs';
import { SEPOLIA, checkSepoliaRoles } from './governance_sepolia.mjs';
import { options } from './sepolia_cli.mjs';
import { bindReceiptSequence } from './foundry_manifest_receipts.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const parse = async path => JSON.parse(await readFile(path, 'utf8'));
const args = options(process.argv.slice(2), ['--broadcast', '--followup-log', '--accounts', '--output', '--source', '--rpc-url']);
const broadcast = await parse(args['--broadcast']);
const roleMap = await parse(args['--accounts']);
const project = await loadProject(root);
assert.equal(args['--source'], project.provenance.sourceCommit, 'SOURCE_COMMIT');
const accounts = validateRoleMap(roleMap, project.provenance.sourceCommit);
const followupLines = (await readFile(args['--followup-log'], 'utf8')).trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);
const followupResults = followupLines.filter(item => item.status !== 'INTENT' && item.transactionHash);
assert.equal(new Set(followupLines.filter(item => item.status === 'INTENT').map(item => item.label)).size, 5, 'FOLLOWUP_PLAN');
assert.equal(followupResults.length, 5, 'FOLLOWUP_RECEIPTS');
const rpc = createRpc(args['--rpc-url']);
const transactions = broadcast.transactions ?? [];
assert.equal(transactions.length, 12, 'FOUNDRY_CORE_TRANSACTION_COUNT');
const coreReceipts = [];
for (const transaction of transactions) {
  assert.ok(transaction.hash, 'CORE_TRANSACTION_HASH');
  const receipt = await rpc('eth_getTransactionReceipt', [transaction.hash]);
  assert.ok(receipt?.status === '0x1', `CORE_RECEIPT_${transaction.hash}`);
  assert.equal(receipt.transactionHash.toLowerCase(), transaction.hash.toLowerCase(), 'CORE_RECEIPT_BINDING');
  coreReceipts.push(receipt);
}
const receiptByHash = new Map(coreReceipts.map(receipt => [receipt.transactionHash.toLowerCase(), receipt]));
const receipts = [...coreReceipts];
const contracts = {};
const abi = {};
for (const [key, spec] of Object.entries(SPECS)) {
  const artifactPath = join(root, 'out', `${spec.name}.sol`, `${spec.name}.json`);
  const artifactBytes = await readFile(artifactPath);
  const artifact = JSON.parse(artifactBytes);
  abi[key] = artifact.abi;
  const transaction = transactions.find(item => item.transactionType === 'CREATE' && item.contractName === spec.name);
  assert.ok(transaction?.hash && transaction.contractAddress, `${key}_CREATE`);
  const receipt = receiptByHash.get(transaction.hash.toLowerCase());
  assert.ok(receipt, `${key}_RECEIPT`);
  contracts[key] = {
    address: transaction.contractAddress,
    deploymentBlock: String(BigInt(receipt.blockNumber)),
    transactionHash: transaction.hash,
    abiVersion: spec.abiVersion,
    artifactSha256: sha(artifactBytes),
  };
}
for (const result of followupResults) {
  const receipt = await rpc('eth_getTransactionReceipt', [result.transactionHash]);
  assert.ok(receipt?.status === '0x1', `FOLLOWUP_${result.transactionHash}`);
  assert.equal(receipt.transactionHash.toLowerCase(), result.transactionHash.toLowerCase(), 'FOLLOWUP_RECEIPT_BINDING');
  receipts.push(receipt);
}
const manifestTransactions = [
  ...transactions.map(transaction => ({ ...transaction, transactionHash: transaction.hash })),
  ...followupResults,
];
bindReceiptSequence(manifestTransactions, receipts);
const head = BigInt(await rpc('eth_blockNumber'));
const maxBlock = receipts.reduce((max, receipt) => {
  const block = BigInt(receipt.blockNumber);
  return block > max ? block : max;
}, 0n);
assert.ok(head >= maxBlock + 2n, 'K2');
const testnetScripts = {};
for (const name of ['governance_sepolia.mjs', 'deploy_sepolia.mjs', 'check_roles_sepolia.mjs',
  'preflight_sepolia.mjs', 'sepolia_cli.mjs', 'smoke_lifecycle.mjs', 'foundry_manifest_receipts.mjs'])
  testnetScripts[`scripts/${name}`] = sha(await readFile(join(root, 'scripts', name)));
const manifest = {
  format: SEPOLIA.format,
  mode: 'SEPOLIA',
  status: 'DEPLOYED_K2',
  chainId: SEPOLIA.chainId,
  network: { ...SEPOLIA },
  confirmations: '2',
  sourceCommit: args['--source'],
  roleMap,
  accounts,
  config: { ...CONFIG },
  provenance: project.provenance,
  testnetScripts,
  contracts,
  abi,
  transactions: manifestTransactions,
  receipts,
  scanFromBlock: contracts.GOV.deploymentBlock,
};
manifest.roleCheck = await checkSepoliaRoles(rpc, manifest, { root });
await writeFile(resolve(args['--output']), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
console.log(JSON.stringify({ status: manifest.status, output: args['--output'], transactions: manifest.transactions.length }, null, 2));
