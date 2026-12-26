import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { join } from 'node:path';
import { readPublic, common } from './sc10_case_cli.mjs';
import { sha256, uint, SOURCE } from './sc10_case_profile.mjs';
import { freshAccountCheck } from './prepare_fresh_sepolia_accounts.mjs';
import { installation, verifyEnrollment } from './sc10_tx_direct.mjs';
import { freshCase, operatorKey } from './sc10_tx_operator.mjs';
import { prepareDemoPayload } from './sc10_demo_payload.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { digest } from '../tests/helpers/sc10-b-ledger.mjs';
import { approvedInstallationTransition } from './sc10_installation_compatibility.mjs';

// Trusted installation root. This is source-pinned, not caller/config supplied.
// Changing any field changes the helper and therefore requires a new operational
// inventory and installation signature.
export const TRUSTED_ROOT = Object.freeze({
  issuerPublicKey: '302a300506032b657003210012c8edd5e88b9ca452ccbead88870f77cd9d88b702a762171d1d28d0fa1ddda7',
  caseId: 'sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d',
  accountsSha256: '75e53db2d6aaa023d47493cb92e61404dc444859c9d7db18cd33b0b653197d8b',
  providerOrigin: 'https://eth-sepolia.g.alchemy.com',
  chainId: '11155111',
  commands: Object.freeze(['prepare', 'execute', 'reconcile', 'export']),
  milestones: Object.freeze(['M2_FUNDING', 'M3_CREATION', 'M4_BOOTSTRAP']),
});
const installed = TRUSTED_ROOT;
export function admission(command) {
  assert.ok(installed.commands.includes(command), 'OPTION_B_NOT_ACTIVATED');
  return installed;
}

function issuerKey(issuerPublicKey, binding) {
  const key = createPublicKey({ key: Buffer.from(issuerPublicKey, 'hex'), format: 'der', type: 'spki' });
  assert.ok(key.asymmetricKeyType === 'ed25519' && !key.equals(operatorKey(binding.review)), 'SEPARATE_AUTHORITY');
  return key;
}

export function installationScope(root, binding) {
  const key = issuerKey(root.issuerPublicKey, binding);
  assert.equal(binding.pins.providerOrigin, root.providerOrigin, 'PROVIDER_PIN');
  assert.equal(binding.accountsSha256, root.accountsSha256, 'ACCOUNTS_PIN');
  assert.equal(binding.campaignId, `option-b-${root.caseId}`, 'CASE_PIN');
  assert.match(binding.pins.inventorySha256, /^[a-f0-9]{64}$/, 'INVENTORY_PIN');
  return { key, message: Buffer.from(JSON.stringify(['SC10/OPTION-B/INVENTORY/1', binding.pins.inventorySha256])) };
}

export function verifyInstallation(root, binding, signature) {
  const { message, key } = installationScope(root, binding);
  assert.ok(typeof signature === 'string' && /^[0-9a-f]{128}$/.test(signature) &&
    verify(null, message, key, Buffer.from(signature, 'hex')), 'INSTALLATION_SIGNATURE');
}

export async function inventory(directory, root, approved) {
  return inventoryFromBytes(directory, root, await readPublic(join(directory, 'inventory.json')), approved);
}

export async function inventoryFromBytes(directory, root, bytes, approved) {
  const file = name => join(directory, `${name}.json`);
  assert.equal(sha256(bytes), approved, 'INVENTORY_PIN');
  const config = parsePublicJson(bytes);
  const { profileSha256, accountsSha256, helperSha, application, review, anchor, initialDeployerWei, createdAt,
    providerOrigin, intakeSha256 } = config;
  assert.equal(config.format, 'sc10-option-b-inventory-v1');
  assert.equal(config.custodyExclusiveUse, 'CONFIRMED_BY_OWNER');
  assert.equal(config.backup, 'CONFIRMED_BY_OWNER');
  assert.equal(config.providerExclusiveUse, 'CONFIRMED_BY_OWNER');
  assert.ok(new URL(providerOrigin).origin === providerOrigin && providerOrigin.startsWith('https://'), 'RPC_ORIGIN');
  const { input, context } = await common({ '--profile': file('profile'), '--accounts': file('accounts'),
    '--approve-profile-sha256': profileSha256, '--approve-accounts-sha256': accountsSha256, '--source-root': root });
  const { accounts, profile } = context;
  assert.ok(freshCase(profile.caseId) && profile.owner === 'dung0611' && profile.deploymentSource === SOURCE, 'FRESH_CASE_REQUIRED');
  assert.ok(freshAccountCheck()(accounts).every((c, i) => c.address === profile.creates[i].address), 'CREATE_BINDING');
  assert.ok([...Object.values(profile.initialBalancesWei), ...Object.values(profile.initialNonces)].every(n => n === '0'), 'BASELINE');
  assert.ok(uint(initialDeployerWei) >= uint(profile.totalBudgetWei) && uint(initialDeployerWei) <= uint(profile.policy.planningCeilingWei), 'INTAKE_FUNDS');
  assert.ok(uint(anchor.number) > 0n && /^0x[0-9a-f]{64}$/.test(anchor.hash), 'ANCHOR');
  const intakeBytes = await readPublic(file('intake'));
  assert.equal(sha256(intakeBytes), intakeSha256, 'INTAKE_PIN');
  const intake = parsePublicJson(intakeBytes);
  assert.ok(intake.status === 'EXTERNAL_INTAKE_RECONCILED_K2' && intake.chainId === '11155111' &&
    intake.caseId === profile.caseId && intake.profileSha256 === profileSha256 && intake.accountsSha256 === accountsSha256 &&
    /^[a-f0-9]{64}$/.test(intake.reconciliationSha256), 'INTAKE_SCOPE');
  for (const action of ['D1', 'D6']) prepareDemoPayload(input, action);
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  assert.equal(plan.length, 30);
  operatorKey(review);
  assert.equal(verifyEnrollment(await readPublic(file('enrollment')), review.enrollmentSha256), review.publicKey);
  assert.equal(review.packetSha256, digest(plan), 'PLAN_PIN');
  const computedInstallationSha256 = digest(await installation(helperSha, application));
  assert.ok(review.installationSha256 === computedInstallationSha256
    || approvedInstallationTransition({ helper: helperSha, application, installationSha256: review.installationSha256 }),
  'INSTALLATION_PIN');
  assert.ok(review.quoteMs <= 60000 && review.loadMs >= 20000 && review.signMs >= 13000 && review.dispatchMs >= 3000, 'ALLOWANCE');
  assert.equal(new Date(createdAt).toISOString(), createdAt);
  const binding = { mode: 'SEPOLIA', campaignId: `option-b-${profile.caseId}`, profileSha256, accountsSha256, helperSha,
    pins: { inventorySha256: approved, lifetimeMs: profile.policy.ttlSeconds * 1000, providerOrigin, intakeSha256 },
    review, anchor, createdAt, initialDeployerWei, cap: profile.policy.feeCapWei, creates: profile.creates.map(c => c.address) };
  // Preserve original profile bytes for every audit. Funding projections alone
  // start from the separately reconciled intake, not the unfunded simulation.
  const funded = { ...context, profile: { ...profile, initialBalancesWei: { ...profile.initialBalancesWei, deployer: initialDeployerWei } } };
  return { context: funded, original: context, directory, root, plan, binding };
}

export function activationMessage(binding, index, previous, activation) {
  const { createdAt, expiresAt } = activation;
  assert.ok(Number.isSafeInteger(createdAt) && Number.isSafeInteger(expiresAt) && createdAt >= Date.parse(binding.createdAt) &&
    expiresAt > createdAt && expiresAt - createdAt <= binding.pins.lifetimeMs, 'ACTIVATION_WINDOW');
  return Buffer.from(JSON.stringify(['SC10/OPTION-B/ROW/1', 'nvdungmim', 'dung0611', digest(binding), index,
    previous, binding.review.packetSha256, binding.cap, createdAt, expiresAt]));
}

export function rowAuthority(issuerPublicKey, binding, index, previous, activation) {
  const { createdAt, expiresAt, signature } = activation;
  const issuer = issuerKey(issuerPublicKey, binding);
  assert.ok(typeof signature === 'string' && /^[a-f0-9]{128}$/.test(signature) && verify(null, activationMessage(binding, index, previous, activation),
    issuer, Buffer.from(signature, 'hex')), 'ACTIVATION_MISMATCH');
  return (at, margin = 0) => assert.ok(at >= createdAt && at + margin < expiresAt, 'ACTIVATION_EXPIRED');
}
