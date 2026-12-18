import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getAddress, getCreateAddress, ZeroAddress } from 'ethers';
import { ROLES } from '../scripts/sepolia_account_preparation.mjs';
import { castAddress, checkStorage, freshAccountCheck, stageConfigs } from '../scripts/prepare_fresh_sepolia_accounts.mjs';

// Public address arithmetic only: no wallet, entropy, signing, decryption, RPC or cast invocation.
const actors = Object.fromEntries(ROLES.map((role, i) => [role, getAddress('0x' + (0xaabb00 + i).toString(16).padStart(40, '0'))]));
const check = freshAccountCheck();

test('five conditional CREATEs are bound to the new deployer after six prefunds', () => {
  const creates = check(actors);
  assert.deepEqual(creates.map(c => c.role), ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor']);
  for (const [i, { address, nonce }] of creates.entries()) {
    assert.equal(nonce, i + 6);
    assert.equal(address, getCreateAddress({ from: actors.deployer, nonce: i + 6 }));
    assert.throws(() => check({ ...actors, outsider: address.toLowerCase() }), { code: 'INVALID_OR_OVERLAPPING_ADDRESSES' });
  }
});

for (const file of ['examples/sepolia-normalization.expected.json', 'evidence/sc10-new-case-adapter-20261205/accounts.json']) {
  test(`exclude every actor and both conditional CREATE ranges regardless of role or casing: ${file}`, async () => {
    const { accounts } = JSON.parse(await readFile(new URL(`../docs/${file}`, import.meta.url)));
    for (const address of Object.values(accounts)) {
      assert.throws(() => check({ ...actors, caller: address.toLowerCase() }), { code: 'HISTORICAL_ADDRESS_OVERLAP' });
    }
    for (const nonce of [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]) {
      const address = getCreateAddress({ from: accounts.deployer, nonce });
      assert.throws(() => check({ ...actors, A: address.toLowerCase() }), { code: 'HISTORICAL_ADDRESS_OVERLAP' });
    }
    assert.throws(() => check({ ...actors, deployer: accounts.deployer }), { code: 'HISTORICAL_ADDRESS_OVERLAP' });
  });
}

test('incomplete, substituted, zero and case-aliased actors fail closed', () => {
  const { D, ...partial } = actors;
  for (const map of [partial, { ...partial, wrong: D }, { ...actors, extra: D }]) {
    assert.throws(() => check(map), { code: 'INVALID_ROLE_SET' });
  }
  for (const B of [ZeroAddress, actors.A.toLowerCase()]) {
    assert.throws(() => check({ ...actors, B }), { code: 'INVALID_OR_OVERLAPPING_ADDRESSES' });
  }
});

test('Cast 1.8.5 non-TTY stdout contains one bare address, not the stderr status', () => {
  assert.equal(castAddress(`${actors.A}\n`), actors.A);
  assert.equal(castAddress(actors.A.toLowerCase()), actors.A);
});

test('reject missing, malformed, ambiguous and decorated Cast stdout without echoing it', () => {
  const line = `${actors.A}\n`;
  const status = `Created new encrypted keystore file: /private\nAddress: ${actors.B}\n`;
  for (const output of ['', '\n', ZeroAddress, actors.A.slice(2), actors.A.slice(0, -1), `${actors.A}f`,
    `${actors.A.slice(0, -1)}g`, '0x5Aeda56215b167893e80B4fE645BA6d5Bab767DE',
    `${line}${line}`, `${line}${actors.B}`, `${actors.A} ${actors.B}`, status, `Address: ${line}`,
    `${status}${line}`, `${line}unexpected`, ` ${line}`, `${line}\n`, `\x1b[32m${line}\x1b[0m`]) {
    assert.throws(() => castAddress(output), { code: 'CAST_PUBLIC_ADDRESS_REQUIRED' });
  }
});

test('reject same-device, insecure, checkout and symlink backup parents before generation', async t => {
  const root = await mkdtemp(join(tmpdir(), 'fresh-storage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const local = join(root, 'local'), backup = join(root, 'backup');
  for (const path of [local, backup]) await mkdir(path, { mode: 0o700 });
  await assert.rejects(checkStorage(local, backup), { code: 'SEPARATE_BACKUP_DEVICE_REQUIRED' });
  await symlink(backup, join(root, 'alias'));
  await assert.rejects(checkStorage(local, join(root, 'alias')), { code: 'UNSAFE_PATH' });
  await chmod(backup, 0o755);
  await assert.rejects(checkStorage(local, backup), { code: 'PRIVATE_DIRECTORY_REQUIRED' });
  await mkdir(join(backup, '.git'));
  await assert.rejects(checkStorage(local, backup), { code: 'OUTPUT_INSIDE_GIT' });
  assert.deepEqual(await readdir(local), []);
});

test('stage configs bind only the required recovered keys and exact deployment, case and map', () => {
  const caseId = 'sc10-fresh-synthetic', home = join('/private', caseId), accountsSha256 = 'ca'.repeat(32);
  const configs = stageConfigs(home, caseId, accountsSha256);
  for (const [stage, roles] of [['funding', ['deployer']], ['bootstrap', ['A', 'B', 'C', 'D', 'funding', 'deployer']]]) {
    const config = configs[`${stage}-signers.json`];
    assert.deepEqual(config, { format: 'dao-budget-sc10-case-signers-v1', caseId, owner: 'dung0611',
      deploymentSource: 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf', accountsSha256,
      signers: Object.fromEntries(roles.map(role => [role, { path: `${home}/recovered/bootstrap/${role}` }])) });
  }
});

test('noninteractive and secret-argument attempts do not reveal input or initiate a ceremony', () => {
  const tool = join(import.meta.dirname, '../scripts/prepare_fresh_sepolia_accounts.mjs');
  const args = ['--private-parent', '/not-public-local', '--backup-parent', '/not-public-backup'];
  for (const [extra, code] of [[[], 'PRIVATE_HUMAN_TERMINAL_REQUIRED'], [['--password', 'not-public-input'], 'INVALID_OPTIONS']]) {
    const child = spawnSync(process.execPath, [tool, ...args, ...extra], { encoding: 'utf8', input: 'CREATE TESTNET WALLETS\n' });
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.equal(JSON.parse(child.stderr).code, code);
    assert.doesNotMatch(child.stderr, /not-public/);
  }
});
