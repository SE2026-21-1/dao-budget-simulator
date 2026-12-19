#!/usr/bin/env node
// Human-only offline ceremony. No RPC, deployment authority, signer invocation or attempt ledger.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, readFileSync } from 'node:fs';
import { lstat, mkdir, open, readFile, statfs } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getAddress, getCreateAddress, isAddress, version, ZeroAddress } from 'ethers';
import { APPROVED_SOURCE, BOOTSTRAP, DEMO, ROLES, PreparationError, initialize, exportPublic,
  fail, parseArgs, reviewedImplementation } from './sepolia_account_preparation.mjs';
import { privateDirectory, syncDirectory, writeNew } from './normalize_sepolia_keystores.mjs';

const owner = 'dung0611';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const root = resolve(import.meta.dirname, '..');
const archives = [
  ['docs/examples/sepolia-normalization.expected.json', '55f7c51663d513f85058f8cfebaf2aba24fcc52dd34a5ebc69e03ffad98d5297'],
  ['docs/evidence/sc10-new-case-adapter-20261205/accounts.json', '9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac'],
];
function requireSafe(ok, code) { if (!ok) throw new PreparationError(code); }

// Exclusion only, never evidence of control, nonce, funding or historical progress.
export function freshAccountCheck() {
  const denied = new Set();
  for (const [file, digest] of archives) {
    const bytes = readFileSync(join(root, file));
    requireSafe(sha256(bytes) === digest, 'HISTORICAL_MAP_CHANGED');
    const { accounts } = JSON.parse(bytes);
    for (const role of ROLES) denied.add(getAddress(accounts[role]));
    for (const nonce of [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]) denied.add(getCreateAddress({ from: accounts.deployer, nonce }));
  }
  return accounts => {
    requireSafe(Object.keys(accounts).length === ROLES.length && ROLES.every(role => Object.hasOwn(accounts, role)), 'INVALID_ROLE_SET');
    // Conditional only: the separate chain preflight must establish initial nonce zero and six prefunds.
    const creates = ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'].map((role, i) => ({
      role, nonce: i + 6, address: getCreateAddress({ from: accounts.deployer, nonce: i + 6 }),
    }));
    const all = [...creates.map(c => c.address), ...ROLES.map(role => getAddress(accounts[role]))];
    requireSafe(!all.includes(ZeroAddress) && new Set(all).size === all.length, 'INVALID_OR_OVERLAPPING_ADDRESSES');
    requireSafe(all.every(address => !denied.has(address)), 'HISTORICAL_ADDRESS_OVERLAP');
    return creates;
  };
}

export function castAddress(output) {
  // Cast 1.8.5 pipes only the address to stdout; status text belongs to stderr.
  const address = /^(0x[\da-fA-F]{40})\n?$/.exec(output)?.[1];
  requireSafe(address && address !== ZeroAddress && isAddress(address), 'CAST_PUBLIC_ADDRESS_REQUIRED');
  return getAddress(address);
}

export async function checkStorage(local, backup) {
  for (const path of [local, backup]) await privateDirectory(path);
  requireSafe(!local.startsWith(backup + sep) && !backup.startsWith(local + sep)
    && (await lstat(local)).dev !== (await lstat(backup)).dev, 'SEPARATE_BACKUP_DEVICE_REQUIRED');
  for (const path of [local, backup])
    requireSafe(Number((await statfs(path)).type) !== 0x01021994, 'VOLATILE_STORAGE_REFUSED');
}

// Separate from the six-entry FD3 bundle consumed by the original offline validator.
export function stageConfigs(home, caseId, accountsSha256) {
  const configuration = roles => ({
    format: 'dao-budget-sc10-case-signers-v1', caseId, owner, deploymentSource: APPROVED_SOURCE, accountsSha256,
    signers: Object.fromEntries(roles.map(role => [role, { path: join(home, 'recovered', 'bootstrap', role) }])),
  });
  return { 'funding-signers.json': configuration(['deployer']), 'bootstrap-signers.json': configuration(BOOTSTRAP) };
}

function run(tool, args) {
  return execFileSync(tool, args, { cwd: root, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: '1', GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' } });
}
function prompt(text) {
  return run('/bin/bash', ['--noprofile', '--norc', '-c', 'IFS= read -r -p "$1" answer && printf %s "$answer"', 'prompt', text]);
}
function confirm(who, phrase) {
  requireSafe(prompt(`${who}: type ${phrase}: `) === phrase, 'HUMAN_CONFIRMATION_REQUIRED');
}

// Each step starts a new shell. Neither password is sent to this coordinator or inherited via argv/env.
function unlock(tool, args) {
  const command = String.raw`set -euo pipefail
    set +x +a
    IFS= read -rs -p 'Bootstrap password: ' bootstrap; printf '\n' >&2
    IFS= read -rs -p 'Separate demo password: ' demo; printf '\n' >&2
    [[ -n $bootstrap && -n $demo && $bootstrap != "$demo" ]]
    exec "$@" 3< <(printf %s "$bootstrap") 4< <(printf %s "$demo")`;
  return JSON.parse(run('/bin/bash', ['--noprofile', '--norc', '-c', command, 'unlock', process.execPath,
    join(import.meta.dirname, tool), ...args, '--approved-source', APPROVED_SOURCE, '--signer-owner', owner,
    '--password-fd', '3', '--demo-password-fd', '4']));
}

async function createStore(source, role) {
  const group = BOOTSTRAP.includes(role) ? 'bootstrap' : 'demo';
  const directory = join(source, group);
  console.error(`Creating ${group}/${role}. Use the strong campaign-only ${group} password in cast's hidden prompt.`);
  const output = run('cast', ['wallet', 'new', directory, role]);
  const file = await open(join(directory, role), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    requireSafe(stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1, 'PRIVATE_FILE_REQUIRED');
    await file.chmod(0o600);
    await file.sync();
  } finally { await file.close(); }
  await syncDirectory(directory);
  return output;
}

async function prepare(local, backup) {
  requireSafe(process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY && !process.env.CI, 'PRIVATE_HUMAN_TERMINAL_REQUIRED');
  process.umask(0o077);
  process.env.GIT_NO_LAZY_FETCH = '1';
  await checkStorage(local, backup);
  const check = freshAccountCheck();
  requireSafe(process.version === 'v24.15.0' && version === '6.17.0' && /^cast Version: 1\.8\.5(?:-|\s|$)/.test(run('cast', ['--version'])), 'WRONG_TOOL_VERSION');
  const utilityCommit = run('git', ['rev-parse', 'HEAD']).trim();
  requireSafe(!run('git', ['status', '--porcelain', '--untracked-files=all']), 'CLEAN_REVIEWED_CHECKOUT_REQUIRED');
  const { validateRoleMap } = await reviewedImplementation();
  const caseId = `sc10-fresh-${randomUUID()}`;
  const home = join(local, caseId), vault = join(backup, caseId);
  const source = join(home, 'original'), saved = join(vault, 'encrypted'), active = join(home, 'recovered');
  const expected = join(home, 'expected.json');
  console.error(`Case ${caseId}; Sepolia 11155111; utility ${utilityCommit}; owner ${owner}. No spending authority.`);
  console.error('Only after separate fresh-case clearance. Verify reviewed utility SHA, trusted offline host, independent encrypted backup medium, separate password recovery channel and exclusive custody of all nine. No recording or shared secrets.');
  confirm(owner, 'CREATE TESTNET WALLETS');
  const witness = prompt('Witness present from inception (enter your own GitHub login without @): ');
  requireSafe(/^[a-z0-9][a-z0-9-]{0,38}$/i.test(witness) && witness.toLowerCase() !== owner, 'DISTINCT_WITNESS_REQUIRED');
  confirm(witness, 'PRESENT BEFORE CREATION');

  const logs = [];
  const record = async (event, data = {}) => {
    const line = JSON.stringify({ utc: new Date().toISOString(), caseId, event, ...data }) + '\n';
    for (const log of logs) { await log.writeFile(line); await log.sync(); }
  };
  try {
    for (const path of [home, vault]) {
      await mkdir(path, { mode: 0o700 });
      await syncDirectory(resolve(path, '..'));
      logs.push(await open(join(path, 'custody.jsonl'), 'ax', 0o600));
      await syncDirectory(path);
    }
    await record('HUMAN_DECLARATIONS_BEFORE_CREATION', { owner, witness, utilityCommit, deploymentSource: APPROVED_SOURCE,
      chainId: '11155111', roles: ROLES, scope: 'Exclusive fresh custody; witness present. Not independent approval or attempt history.' });
    await initialize(source, APPROVED_SOURCE, owner);
    await syncDirectory(home);
    const accounts = {};
    for (const role of ROLES) {
      await record('CAST_START', { role });
      const output = await createStore(source, role);
      await record('KEYSTORE_SYNCED', { role });
      accounts[role] = castAddress(output);
      await record('CAST_RETURNED', { role, address: accounts[role] });
    }
    const conditionalCreates = check(accounts);
    // Match the reviewed exporter's exact role order, encoding and final newline.
    const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: APPROVED_SOURCE,
      signerOwner: owner, accounts: Object.fromEntries([...BOOTSTRAP, ...DEMO].map(role => [role, accounts[role]])) };
    validateRoleMap(map, APPROVED_SOURCE);
    const bytes = Buffer.from(JSON.stringify(map, null, 2) + '\n');
    const accountsSha256 = sha256(bytes);
    await writeNew(expected, bytes);
    await syncDirectory(home);
    await record('PUBLIC_MAP_DISJOINT', { accountsSha256, conditionalCreates });
    const copy = (from, to) => {
      const result = unlock('normalize_sepolia_keystores.mjs', ['--source-directory', from, '--destination-directory', to, '--expected-map', expected]);
      requireSafe(result.rolesVerified === ROLES.length && result.expectedMapSha256 === accountsSha256, 'COPY_BINDING_MISMATCH');
    };
    console.error('Re-enter both passwords to verify the originals and create the encrypted backup.');
    copy(source, saved);
    await writeNew(join(vault, 'accounts.json'), bytes);
    await syncDirectory(vault);
    await record('ENCRYPTED_BACKUP_WRITTEN', { accountsSha256 });
    console.error('Retrieve passwords from the separate recovery channel now. Restore from backup, not from originals.');
    confirm(owner, 'PASSWORDS RECOVERED SEPARATELY');
    copy(saved, active);
    await exportPublic(active, APPROVED_SOURCE, owner);
    console.error('Fresh offline validation of all nine restored stores.');
    const result = unlock('validate_sepolia_accounts.mjs', ['--directory', active]);
    requireSafe(result.status === 'OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED'
      && bytes.equals(await readFile(join(active, 'accounts.json'))) && bytes.equals(await readFile(join(vault, 'accounts.json'))), 'RECOVERY_MISMATCH');
    // Apply the actual continuation reader's path/ownership checks, without loading any signer.
    const { readCasePrivateFile } = await import('./sc10_case_signers.mjs');
    for (const role of BOOTSTRAP) {
      const store = JSON.parse(await readCasePrivateFile(join(active, 'bootstrap', role)));
      requireSafe(store.address === accounts[role].slice(2).toLowerCase()
        && /^(?:[0-9a-f]{2}){16,64}$/i.test((store.crypto ?? store.Crypto).kdfparams.salt)
        && !Object.keys(store).some(key => key.toLowerCase() === 'x-ethers'), 'INCOMPATIBLE_BOOTSTRAP_STORE');
    }
    for (const [name, config] of Object.entries(stageConfigs(home, caseId, accountsSha256))) {
      const path = join(home, name);
      const data = Buffer.from(JSON.stringify(config, null, 2) + '\n');
      await writeNew(path, data);
      requireSafe(data.equals(await readCasePrivateFile(path)), 'SIGNER_CONFIG_MISMATCH');
    }
    await syncDirectory(home);
    await record('RECOVERED_AND_UNLOCK_VALIDATED', { accountsSha256 });
    console.error(`${caseId} accounts.json SHA-256 ${accountsSha256}. Witness: retain case, times and digest independently.`);
    confirm(owner, 'EXCLUSIVE CUSTODY AND RECOVERY');
    confirm(witness, 'WITNESSED CREATION AND RECOVERY');
    await record('HUMAN_DECLARATIONS_AFTER_RECOVERY', { owner, witness, accountsSha256 });
    const custody = await readFile(join(home, 'custody.jsonl'));
    requireSafe(custody.equals(await readFile(join(vault, 'custody.jsonl'))), 'CUSTODY_COPY_MISMATCH');
    return { status: 'OFFLINE_RECOVERY_PASS_NOT_AUTHORIZED', caseId, accountsSha256, publicMap: map, conditionalCreates,
      custodySha256: sha256(custody),
      notice: 'Retain witness evidence separately. No identity verification, chain observation, transaction journal, funding or deployment.' };
  } finally { for (const log of logs) await log.close(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--help') {
      console.log('Human and witness only, after separate clearance. Offline Linux, reviewed clean checkout, pinned tools, two existing private 0700 directories on separate devices.\nnode scripts/prepare_fresh_sepolia_accounts.mjs --private-parent <absolute-path> --backup-parent <absolute-path>\nKeep all partial sets. No retry, signing, chain access or transaction history.');
    } else {
      const args = parseArgs(process.argv.slice(2), ['--private-parent', '--backup-parent']);
      console.log(JSON.stringify(await prepare(args['--private-parent'], args['--backup-parent']), null, 2));
    }
  } catch (error) { fail(error); }
}
