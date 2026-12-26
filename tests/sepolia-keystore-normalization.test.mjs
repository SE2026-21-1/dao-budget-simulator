import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { spawn, execFileSync } from 'node:child_process';
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { chmod, cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile, symlink, link } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Wallet, encryptKeystoreJson, keccak256, concat } from 'ethers';
import { APPROVED_SOURCE, REVIEWED_MODULES, ROLES, BOOTSTRAP, initialize } from '../scripts/sepolia_account_preparation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const passwords = ['synthetic-bootstrap-only-827!', 'synthetic-demo-only-914!'];
const owner = 'synthetic-only-custodian';
const originalToolkitCommit = '01fe9d0d652d02417d87eb871cbd24d0a35eda5a';
const wallets = {};
let parent, original, originalToolkit, expectedPath, expected, serial = 0;
const group = role => BOOTSTRAP.includes(role) ? 'bootstrap' : 'demo';
// Fast, valid V3 PBKDF2 fixtures ONLY. No production KDF tuning/generation option exists.
function fixture(wallet, password) {
  const salt = randomBytes(32), iv = randomBytes(16);
  const key = pbkdf2Sync(password, salt, 1000, 32, 'sha256');
  const cipher = createCipheriv('aes-128-ctr', key.subarray(0, 16), iv);
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(wallet.privateKey.slice(2), 'hex')), cipher.final()]);
  const value = { version: 3, id: 'synthetic-only', originalExtension: { preserved: true }, crypto: {
    cipher: 'aes-128-ctr', cipherparams: { iv: iv.toString('hex') }, ciphertext: ciphertext.toString('hex'),
    kdf: 'pbkdf2', kdfparams: { c: 1000, dklen: 32, prf: 'hmac-sha256', salt: salt.toString('hex') },
    mac: keccak256(concat([key.subarray(16), ciphertext])).slice(2),
  } };
  key.fill(0);
  return value;
}
async function cli(script, args, { secrets = passwords, fault = false, regularFd = false } = {}) {
  const transport = regularFd
    ? 'IFS= read -r bootstrap; IFS= read -r demo; file="$1"; shift; exec "$@" 3<"$file" 4< <(printf "%s" "$demo")'
    : 'IFS= read -r bootstrap; IFS= read -r demo; exec "$@" 3< <(printf "%s" "$bootstrap") 4< <(printf "%s" "$demo")';
  const command = [process.execPath, '--import', join(root, 'tests/helpers/sepolia-preparation-guard.mjs')];
  if (fault) command.push('--import', join(root, 'tests/helpers/sepolia-normalization-write-failure.mjs'));
  const toolkit = script === 'normalize_sepolia_keystores.mjs' ? root : originalToolkit;
  command.push(join(toolkit, 'scripts', script), ...args);
  const child = spawn('bash', ['--noprofile', '--norc', '-c', transport, 'synthetic-only', ...(regularFd ? [expectedPath] : []), ...command],
    { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', data => { out += data; });child.stderr.on('data', data => { err += data; });
  child.stdin.on('error', () => {});child.stdin.end(`${secrets[0]}\n${secrets[1]}\n`);
  const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
  assert.notEqual(code, 90, 'network/signing must never be attempted');
  for (const secret of [...passwords, ...secrets, ...Object.values(wallets).flatMap(wallet => [wallet.privateKey, wallet.privateKey.slice(2), wallet.mnemonic.phrase])]) {
    assert.equal((out + err).includes(secret), false, 'no synthetic secret may appear in output');
  }
  if (code !== 0) {
    assert.equal(out, '');const failure = JSON.parse(err);
    assert.equal(failure.status, 'ACCOUNT_PREPARATION_FAILED');
    assert.deepEqual(Object.keys(failure).sort(), ['status', 'code', 'recovery'].sort());
  }
  return { code, out, err };
}
const toolkitArgs = directory => ['--directory', directory, '--approved-source', APPROVED_SOURCE, '--signer-owner', owner];
const normalizeArgs = (source, destination, map = expectedPath) => ['--source-directory', source, '--destination-directory', destination,
  '--expected-map', map, '--approved-source', APPROVED_SOURCE, '--signer-owner', owner, '--password-fd', '3', '--demo-password-fd', '4'];
const normalize = (source, destination, options, map) => cli('normalize_sepolia_keystores.mjs', normalizeArgs(source, destination, map), options);
async function copy() { const path = join(parent, `source-${serial++}`);await cp(original, path, { recursive: true });return path; }
const destination = () => join(parent, `normalized-${serial++}`);
async function mutate(source, role, fn) {
  const path = join(source, group(role), role), value = JSON.parse(await readFile(path));fn(value);await writeFile(path, JSON.stringify(value));
}
async function snapshot(directory) {
  const result = {};
  for (const name of await readdir(directory)) {
    const path = join(directory, name), info = await lstat(path);
    result[name] = info.isDirectory() ? await snapshot(path) : (await readFile(path)).toString('hex');
  }
  return result;
}
async function rejected(source, dest, options, map) {
  const before = await snapshot(source);const result = await normalize(source, dest, options, map);
  assert.equal(result.code, 1);assert.deepEqual(await snapshot(source), before);
  await assert.rejects(lstat(dest), { code: 'ENOENT' });return JSON.parse(result.err).code;
}
before(async () => {
  parent = await mkdtemp(join(tmpdir(), 'sc10-normalization-SYNTHETIC-'));await chmod(parent, 0o700);
  // Exercise exact immutable original consumers, not the normalizer's updated module.
  originalToolkit = join(parent, 'original-toolkit');await mkdir(join(originalToolkit, 'scripts'), { recursive: true });
  await writeFile(join(originalToolkit, '.git'), `gitdir: ${execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: root, encoding: 'utf8' }).trim()}\n`);
  await symlink(join(root, 'node_modules'), join(originalToolkit, 'node_modules'));
  await writeFile(join(originalToolkit, 'package.json'), '{"type":"module"}');
  for (const name of ['sepolia_account_preparation.mjs', 'prepare_sepolia_accounts.mjs', 'validate_sepolia_accounts.mjs', ...REVIEWED_MODULES]) {
    await writeFile(join(originalToolkit, 'scripts', name),
      execFileSync('git', ['show', `${originalToolkitCommit}:scripts/${name}`], { cwd: root }));
  }
  original = join(parent, 'source');await initialize(original, APPROVED_SOURCE, owner);
  for (const role of ROLES) {
    const wallet = Wallet.createRandom();wallets[role] = wallet;
    let value = fixture(wallet, passwords[BOOTSTRAP.includes(role) ? 0 : 1]);
    if (role === 'outsider') {
      // Also exercise default ethers scrypt, not only PBKDF2, without weakening parameters.
      value = JSON.parse(await encryptKeystoreJson({ address: wallet.address, privateKey: wallet.privateKey,
        mnemonic: { entropy: wallet.mnemonic.entropy, path: wallet.path, locale: 'en' } }, passwords[1]));
      delete value.address;
    }
    await writeFile(join(original, group(role), role), ` \n${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  }
  expected = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: APPROVED_SOURCE,
    signerOwner: owner, accounts: Object.fromEntries(ROLES.map(role => [role, wallets[role].address])) };
  expectedPath = join(parent, 'expected.json');await writeFile(expectedPath, JSON.stringify(expected), { mode: 0o600 });
});
after(async () => { if (parent) await rm(parent, { recursive: true, force: true }); });

test('missing-address source fails original exporter; normalized copy derives all9 and original exporter/validator accept it', async () => {
  const source = await copy(), dest = destination(), before = await snapshot(source);
  const old = await cli('prepare_sepolia_accounts.mjs', ['export', ...toolkitArgs(source)]);
  assert.equal(old.code, 1);assert.equal(JSON.parse(old.err).code, 'INVALID_KEYSTORE');
  const result = await normalize(source, dest);assert.equal(result.code, 0, result.err);
  const status = JSON.parse(result.out);assert.equal(status.rolesVerified, 9);assert.deepEqual(status.addressesAdded, ROLES);
  assert.deepEqual(await snapshot(source), before);
  assert.deepEqual(await readFile(join(dest, 'PREPARATION.json')), await readFile(join(source, 'PREPARATION.json')));
  for (const role of ROLES) {
    const path = join(dest, group(role), role), raw = await readFile(path, 'utf8');
    const value = JSON.parse(raw), originalRaw = await readFile(join(source, group(role), role), 'utf8');
    assert.equal(value.address, wallets[role].address.slice(2).toLowerCase());
    assert.equal(raw.replace(`"address":"${value.address}",`, ''), originalRaw, 'only address bytes are inserted');
    delete value.address;assert.deepEqual(value, JSON.parse(originalRaw), 'crypto/KDF/ciphertext/MAC/IV/salt and all extension data unchanged');
    assert.equal((await lstat(path)).mode & 0o7777, 0o600);
  }
  for (const path of [dest, join(dest, 'bootstrap'), join(dest, 'demo')])assert.equal((await lstat(path)).mode & 0o7777, 0o700);
  assert.deepEqual((await readdir(dest)).sort(), ['PREPARATION.json', 'bootstrap', 'demo'].sort());
  assert.equal((await cli('prepare_sepolia_accounts.mjs', ['export', ...toolkitArgs(dest)])).code, 0);
  const validated = await cli('validate_sepolia_accounts.mjs', [...toolkitArgs(dest), '--password-fd', '3', '--demo-password-fd', '4']);
  assert.equal(validated.code, 0, validated.err);
  assert.equal(JSON.parse(validated.out).status, 'OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED');
  assert.deepEqual(JSON.parse(await readFile(join(dest, 'accounts.json'))).accounts, expected.accounts);
});

test('exact 1MiB output is consumable, but first-over and 1MiB missing-address sources fail before password input', async () => {
  const limit = 1024 * 1024;
  const insertion = Buffer.byteLength(`"address":"${wallets.A.address.slice(2).toLowerCase()}",`);
  const pad = async (source, role, size) => {
    const path = join(source, group(role), role), bytes = await readFile(path);
    await writeFile(path, Buffer.concat([bytes, Buffer.alloc(size - bytes.length, 0x20)]));
    assert.equal((await lstat(path)).size, size);
  };
  for (const size of [limit - insertion + 1, limit]) {
    const source = await copy();await pad(source, 'outsider', size);
    assert.equal(await rejected(source, destination(), { regularFd: true }), 'PRIVATE_FILE_REQUIRED');
  }
  const source = await copy(), dest = destination();
  await pad(source, 'A', limit - insertion);
  await mutate(source, 'B', value => { value.address = wallets.B.address.slice(2).toLowerCase(); });
  await pad(source, 'B', limit);
  const before = await snapshot(source), retained = await readFile(join(source, 'bootstrap/B'));
  const result = await normalize(source, dest);assert.equal(result.code, 0, result.err);
  assert.deepEqual(await snapshot(source), before);
  assert.equal((await lstat(join(dest, 'bootstrap/A'))).size, limit);
  assert.deepEqual(await readFile(join(dest, 'bootstrap/B')), retained);
  const exported = await cli('prepare_sepolia_accounts.mjs', ['export', ...toolkitArgs(dest)]);
  assert.equal(exported.code, 0, exported.err);
  const validated = await cli('validate_sepolia_accounts.mjs', [...toolkitArgs(dest), '--password-fd', '3', '--demo-password-fd', '4']);
  assert.equal(validated.code, 0, validated.err);
});

test('malformed optional ethers mnemonic metadata fails before password input without output', async () => {
  for (const fn of [
    metadata => { metadata.mnemonicCiphertext = '00'; },
    metadata => { metadata.mnemonicCiphertext = '00'.repeat(17); },
    metadata => { metadata.mnemonicCounter = '00'; },
    metadata => { metadata.path = "m/2147483648'/0"; },
    metadata => { metadata.path = 'm/not-an-index'; },
    metadata => { metadata.locale = 1; },
    metadata => { metadata.version = 1; },
    metadata => { metadata.Version = metadata.version; },
  ]) {
    const source = await copy();
    await mutate(source, 'outsider', value => { fn(value['x-ethers']); });
    assert.equal(await rejected(source, destination(), { regularFd: true }), 'INVALID_KEYSTORE');
  }
});

test('wrong bootstrap or demo password creates no destination and never reveals exceptions/secrets', async () => {
  for (const secrets of [['wrong-synthetic-password', passwords[1]], [passwords[0], 'wrong-synthetic-password']]) {
    assert.equal(await rejected(await copy(), destination(), { secrets }), 'UNLOCK_OR_ADDRESS_FAILED');
  }
});

test('wrong expected address, swapped roles, missing/extra role, duplicate address and wrong binding fail closed', async () => {
  for (const fn of [
    map => { map.accounts.A = Wallet.createRandom().address; },
    map => { [map.accounts.A, map.accounts.B] = [map.accounts.B, map.accounts.A]; },
    map => { delete map.accounts.outsider; },
    map => { map.accounts.extra = Wallet.createRandom().address; },
    map => { map.accounts.A = map.accounts.B; },
    map => { map.signerOwner = 'different-synthetic-owner'; },
    map => { map.approvedSourceCommit = '0'.repeat(40); },
  ]) {
    const map = structuredClone(expected);fn(map);const path = join(parent, `expected-${serial++}.json`);
    await writeFile(path, JSON.stringify(map), { mode: 0o600 });await rejected(await copy(), destination(), undefined, path);
  }
});

test('existing wrong address or metadata matching expected but encrypted key different is refused', async () => {
  const source = await copy();await mutate(source, 'A', value => { value.address = wallets.B.address.slice(2).toLowerCase(); });
  assert.equal(await rejected(source, destination()), 'EXISTING_ADDRESS_MISMATCH');
  const forged = await copy();const cryptoB = JSON.parse(await readFile(join(forged, 'bootstrap/B'))).crypto;
  await mutate(forged, 'A', value => { value.address = wallets.A.address.slice(2).toLowerCase();value.crypto = cryptoB; });
  assert.equal(await rejected(forged, destination()), 'UNLOCK_OR_ADDRESS_FAILED');
});

test('correct existing address retains entire bytes; uppercase Crypto container remains compatible', async () => {
  const source = await copy(), dest = destination();
  await mutate(source, 'B', value => { value.address = wallets.B.address.slice(2).toLowerCase(); });
  await mutate(source, 'A', value => { value.Crypto = value.crypto;delete value.crypto; });
  const bytes = await readFile(join(source, 'bootstrap/B'));
  assert.equal((await normalize(source, dest)).code, 0);
  assert.deepEqual(await readFile(join(dest, 'bootstrap/B')), bytes);
  assert.equal((await cli('prepare_sepolia_accounts.mjs', ['export', ...toolkitArgs(dest)])).code, 0);
});

test('all9 crypto/KDF bounds are checked before any unlock; unsafe KDF cannot hide behind wrong password', async () => {
  const mutations = [
    value => { value.crypto.kdfparams.n = 1073741824;value.crypto.kdf = 'scrypt'; },
    value => { value.crypto.kdfparams.c = 10000001; },
    value => { value.crypto.kdfparams.salt = 'zz'; },
    value => { value.crypto.cipherparams.iv = '00'; },
    value => { value.crypto.mac = '00'; },
    value => { value.crypto.ciphertext = '00'; },
    value => { value.version = '3'; },
    value => { value.privateKey = 'synthetic-plaintext-forbidden'; },
    value => { value.Crypto = value.crypto; },
  ];
  for (const fn of mutations) {
    const source = await copy();await mutate(source, 'recipient', fn);
    const code = await rejected(source, destination(), { secrets: ['wrong-synthetic-password', passwords[1]] });
    assert.notEqual(code, 'UNLOCK_OR_ADDRESS_FAILED');
  }
});

test('source role set, binding and existing export outputs must be reconciled, never copied over', async () => {
  for (const change of [
    async source => rm(join(source, 'demo/caller')),
    async source => writeFile(join(source, 'bootstrap/extra'), '{}', { mode: 0o600 }),
    async source => writeFile(join(source, 'accounts.json'), '{}', { mode: 0o600 }),
    async source => writeFile(join(source, 'PREPARATION.json'), JSON.stringify({ approvedSourceCommit: APPROVED_SOURCE, signerOwner: 'other' })),
  ]) { const source = await copy();await change(source);await rejected(source, destination()); }
});

test('unsafe file/directory modes, symlinks, hardlinks, FIFO and Git paths are refused', async () => {
  for (const change of [
    async source => chmod(join(source, 'bootstrap/A'), 0o644),
    async source => chmod(join(source, 'demo'), 0o755),
    async source => { await rm(join(source, 'bootstrap/A'));await symlink(join(original, 'bootstrap/A'), join(source, 'bootstrap/A')); },
    async source => link(join(source, 'bootstrap/A'), join(parent, `hardlink-${serial++}`)),
  ]) { const source = await copy();await change(source);await rejected(source, destination()); }
  const fifo = await copy();await rm(join(fifo, 'bootstrap/A'));execFileSync('mkfifo', ['-m', '600', join(fifo, 'bootstrap/A')]);
  const failed = await normalize(fifo, destination());assert.equal(failed.code, 1);
  const symbolic = join(parent, `symlink-${serial++}`);await symlink(original, symbolic);
  assert.equal((await normalize(symbolic, destination())).code, 1);
  for (const dest of [join(root, 'never-create-real-keys'), '/mnt/c/never-create-real-keys', join(parent, '.git')]) {
    assert.equal((await normalize(original, dest)).code, 1);
  }
  const publicParent = join(parent, `public-${serial++}`);await mkdir(publicParent, { mode: 0o755 });
  assert.equal((await normalize(original, join(publicParent, 'new'))).code, 1);
});

test('same/nested paths and any existing destination including symlink are refused without modifying them', async () => {
  const source = await copy(), before = await snapshot(source);
  for (const dest of [source, join(source, 'nested'), parent])assert.equal((await normalize(source, dest)).code, 1);
  assert.deepEqual(await snapshot(source), before);
  const existing = destination();await mkdir(existing, { mode: 0o700 });await writeFile(join(existing, 'sentinel'), 'preserve');
  const snapshotBefore = await snapshot(existing);assert.equal((await normalize(source, existing)).code, 1);
  assert.deepEqual(await snapshot(existing), snapshotBefore);
  const symbolic = destination();await symlink(existing, symbolic);assert.equal((await normalize(source, symbolic)).code, 1);
});

test('FD3/4 must be anonymous pipes, not files; invalid options and descriptors are refused', async () => {
  assert.equal(await rejected(await copy(), destination(), { regularFd: true }), 'PASSWORD_PIPE_REQUIRED');
  const args = normalizeArgs(original, destination());args[args.indexOf('--password-fd') + 1] = '5';
  assert.equal((await cli('normalize_sepolia_keystores.mjs', args)).code, 1);
  assert.equal((await cli('normalize_sepolia_keystores.mjs', [...normalizeArgs(original, destination()), '--password', 'not-a-real-secret'])).code, 1);
});

test('write failure after verification retains partial destination and unchanged source; retry refuses it', async () => {
  const source = await copy(), dest = destination(), before = await snapshot(source);
  const failed = await normalize(source, dest, { fault: true });assert.equal(failed.code, 1);
  assert.deepEqual(await snapshot(source), before);
  assert.ok(await lstat(join(dest, 'bootstrap/A')));
  await assert.rejects(lstat(join(dest, 'bootstrap/B')), { code: 'ENOENT' });
  const partial = await snapshot(dest);assert.equal((await normalize(source, dest)).code, 1);
  assert.deepEqual(await snapshot(dest), partial);
});
