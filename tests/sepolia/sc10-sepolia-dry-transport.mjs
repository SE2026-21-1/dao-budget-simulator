// Historical disposable-fork transcript only. No provider, key, wallet or raw transaction.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getAddress, toQuantity } from 'ethers';
import { SEPOLIA, requireSepolia } from '../../scripts/governance_sepolia.mjs';
import { quantity, sha256, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';

const evidence = new URL('../../docs/evidence/sc10-new-case-adapter-20261205/', import.meta.url);
const load = name => readFile(new URL(name, evidence));
export const dryConfig = Object.freeze({ format: 'dao-budget-sc10-offline-sepolia-v1', mode: 'NO_SEND',
  chainId: SEPOLIA.chainId, genesisHash: SEPOLIA.genesisHash, confirmations: SEPOLIA.confirmations,
  approvedProfileSha256: '8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d',
  approvedAccountsSha256: '9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac' });

export const digest = value => sha256(JSON.stringify(value));

// The mock accepts only the public operation under review. It cannot take a
// destination URL, caller-supplied RPC function or even a serialized envelope.
export async function openTranscript(configBytes) {
  const config = parsePublicJson(configBytes);
  assert.deepEqual(config, dryConfig, 'OFFLINE_CONFIG');
  const [profileBytes, accountsBytes, basisBytes, manifestBytes] = await Promise.all([
    load('case-profile.json'), load('accounts.json'), load('basis-report.json'), load('simulation-manifest.json')]);
  const { profile } = validateCaseProfile({ ...config, profileBytes, accountsBytes });
  assert.equal(sha256(basisBytes), profile.basisSha256, 'BASIS_PIN');
  assert.equal(sha256(manifestBytes), profile.manifestSha256, 'MANIFEST_PIN');
  const basis = parsePublicJson(basisBytes), { manifest, classification } = parsePublicJson(manifestBytes);
  assert.equal(classification, 'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST');
  assert.equal(basis.realTransactionAuthority, false);
  assert.equal(basis.caseId, profile.caseId);
  await requireSepolia(async (method, params) => {
    if (method === 'eth_chainId') return toQuantity(basis.fork.metadata.chainId);
    assert.equal(method, 'eth_getBlockByNumber');
    assert.deepEqual(params, ['0x0', false]);
    return { hash: manifest.network.genesisHash };
  });
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const setup = profile.funding.length + profile.bootstrap.length;
  assert.equal(basis.steps.length, plan.length);
  const hashes = new Set();
  const results = plan.map((op, index) => {
    const { request, localTransaction: tx, localGasPriceWei: price, paddedGas } = basis.steps[index];
    const { receipt } = tx;
    const create = op.createdRole ? profile.manifestTemplate.contracts[op.createdRole].address : null;
    assert.equal(tx.classification, 'OWNED_LOCAL_FORK_ONLY');
    assert.equal(hashes.has(tx.hash), false);
    hashes.add(tx.hash);
    assert.equal(getAddress(request.from), op.from);
    assert.equal(request.to ? getAddress(request.to) : null, op.to);
    assert.equal(request.data, op.data);
    assert.equal(quantity(request.value), BigInt(op.valueWei));
    assert.equal(quantity(tx.nonce), BigInt(op.nonce));
    assert.equal(paddedGas, op.gasLimit);
    assert.ok(BigInt(price) > 0n && BigInt(price) <= BigInt(profile.policy.feeCapWei));
    assert.equal(receipt.transactionHash, tx.hash);
    assert.equal(receipt.status, '0x1');
    assert.equal(receipt.type, '0x0');
    assert.equal(getAddress(receipt.from), op.from);
    assert.equal(receipt.to ? getAddress(receipt.to) : null, op.to);
    assert.equal(receipt.contractAddress ? getAddress(receipt.contractAddress) : null, create);
    assert.equal(quantity(receipt.effectiveGasPrice), BigInt(price));
    assert.ok(quantity(receipt.gasUsed) <= BigInt(op.gasLimit));
    // Pinned historical observations, not an independent canonical-chain proof.
    const audit = index < setup ? basis.bootstrapAudit : basis.audits[index < setup + 5 ? 0 : 1].result;
    assert.equal(audit.chainId, config.chainId);
    assert.equal(audit.confirmations, config.confirmations);
    assert.ok(quantity(receipt.blockNumber) <= BigInt(audit.height));
    assert.ok(BigInt(audit.height) + BigInt(config.confirmations) <= BigInt(audit.tipCheck.height));
    const intent = { chainId: config.chainId, type: 0, op, create, gasPriceWei: price,
      maximumWei: String(BigInt(op.valueWei) + BigInt(price) * BigInt(op.gasLimit)) };
    return { intent, outcome: { status: 'SIMULATED_K2', transactionHash: tx.hash,
      receiptSha256: digest(receipt), auditSha256: digest(audit) } };
  });

  // Consume the project's fork-only governance-v1 schema, never relabel it as
  // SEPOLIA or emit an export completion marker accepted by the live indexer.
  const template = profile.manifestTemplate;
  for (const key of ['format', 'chainId', 'network', 'confirmations', 'sourceCommit', 'accounts', 'roleMap',
    'provenance', 'testnetScripts', 'config']) assert.deepEqual(manifest[key], template[key], `MANIFEST_${key}`);
  assert.equal(manifest.mode, 'DISPOSABLE_FORK_NOT_TESTNET');
  assert.equal(manifest.status, 'DEPLOYED_K2');
  assert.deepEqual(manifest.roleCheck, basis.bootstrapAudit);
  assert.equal(manifest.roleCheck.stage, 'final');
  assert.equal(manifest.transactions.length, profile.bootstrap.length);
  assert.equal(manifest.receipts.length, profile.bootstrap.length);
  for (const [i, op] of profile.bootstrap.entries()) {
    const index = profile.funding.length + i;
    const { receipt, hash } = basis.steps[index].localTransaction;
    const gasPrice = results[index].intent.gasPriceWei;
    assert.deepEqual(manifest.transactions[i], { label: op.label, estimate: op.gasEstimate, gasLimit: op.gasLimit,
      gasPrice, status: 'CONFIRMED_K2', transactionHash: hash, transaction: { chainId: config.chainId, type: 0,
        from: op.from, ...(op.to && { to: op.to }), data: op.data, nonce: toQuantity(op.nonce),
        value: toQuantity(op.valueWei), gasLimit: toQuantity(op.gasLimit), gasPrice: toQuantity(gasPrice) } });
    assert.deepEqual(manifest.receipts[i], { ...receipt, label: op.label });
    if (op.createdRole) assert.deepEqual(manifest.contracts[op.createdRole], { ...template.contracts[op.createdRole],
      deploymentBlock: String(quantity(receipt.blockNumber)), transactionHash: hash });
  }
  const handoff = { classification, manifestSha256: profile.manifestSha256, format: manifest.format,
    sourceCommit: manifest.sourceCommit, chainId: manifest.chainId, contracts: manifest.contracts,
    scanFromBlock: manifest.scanFromBlock, roleCheckSha256: digest(manifest.roleCheck),
    abiSha256: Object.fromEntries(Object.entries(profile.sourceBindings.artifacts).map(([k, a]) => [k, a.abiSha256])) };
  return Object.freeze({ setup, length: plan.length, ttlMs: profile.policy.ttlSeconds * 1000,
    intent: index => structuredClone(results[index].intent),
    simulate(index, intent) {
      assert.deepEqual(intent, results[index].intent, 'INTENT_DRIFT');
      return { ...results[index].outcome };
    },
    deployment: () => structuredClone(handoff) });
}
