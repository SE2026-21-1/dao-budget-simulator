#!/usr/bin/env node
// Human-only, offline compatibility copy. Never generate keys or call a signer.
import { constants, fstatSync } from 'node:fs';
import { access, lstat, mkdir, open, readdir, readlink, statfs } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decryptKeystoreJson, getAddress, ZeroAddress } from 'ethers';
import { APPROVED_SOURCE, ROLES, BOOTSTRAP, DEMO, PreparationError, binding,
  reviewedImplementation, keystoreAddress, parseArgs, fail } from './sepolia_account_preparation.mjs';

function requireSafe(value, code) { if (!value) throw new PreparationError(code); }
function exactKeys(value, keys, code) {
  requireSafe(value && typeof value === 'object' && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort()), code);
}
function canonicalPath(path) {
  requireSafe(typeof path === 'string' && isAbsolute(path) && resolve(path) === path
    && !/^\/mnt\/[a-z](?:\/|$)/i.test(path), 'UNSAFE_PATH');
}
async function components(path, allowGit = false) {
  requireSafe(process.platform === 'linux', 'LINUX_REQUIRED');
  canonicalPath(path);
  let current = parse(path).root;
  for (const part of path.slice(current.length).split('/').filter(Boolean)) {
    current = join(current, part);
    const info = await lstat(current);
    requireSafe(info.isDirectory() && !info.isSymbolicLink(), 'UNSAFE_PATH');
    requireSafe(!(info.mode & 0o022) || (info.uid === 0 && (info.mode & 0o1000)), 'UNSAFE_PATH');
    if (!allowGit) {
      try { await lstat(join(current, '.git')); throw new PreparationError('OUTPUT_INSIDE_GIT'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  const type = Number((await statfs(path)).type) >>> 0;
  requireSafe([0xef53, 0x01021994, 0x794c7630, 0x9123683e, 0x58465342].includes(type), 'UNSUPPORTED_FILESYSTEM');
}
async function privateDirectory(path) {
  await components(path);
  const info = await lstat(path);
  requireSafe(info.uid === process.getuid() && (info.mode & 0o7777) === 0o700, 'PRIVATE_DIRECTORY_REQUIRED');
}
async function readJson(path, privateFile = true) {
  canonicalPath(path);
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await handle.stat({ bigint: true });
    requireSafe(before.isFile() && before.nlink === 1n && before.uid === BigInt(process.getuid())
      && before.size <= 1024n * 1024n && (privateFile ? (before.mode & 0o7777n) === 0o600n
        : (before.mode & 0o7022n) === 0n), 'PRIVATE_FILE_REQUIRED');
    const bytes = await handle.readFile();
    const after = await handle.stat({ bigint: true });
    requireSafe(before.size === after.size && before.mtimeNs === after.mtimeNs
      && before.ctimeNs === after.ctimeNs && BigInt(bytes.length) === before.size, 'SOURCE_CHANGED');
    requireSafe(Buffer.from(bytes.toString('utf8')).equals(bytes), 'INVALID_UTF8');
    return { bytes, value: JSON.parse(bytes.toString('utf8')) };
  } finally { await handle.close(); }
}
function keystore(value, expectedAddress) {
  requireSafe(value && !Array.isArray(value) && value.version === 3, 'INVALID_KEYSTORE');
  requireSafe(!('privateKey' in value) && !('mnemonic' in value), 'PLAINTEXT_KEY_FORBIDDEN');
  requireSafe(Object.keys(value).filter(key => key.toLowerCase() === 'crypto').length === 1, 'INVALID_KEYSTORE');
  const crypto = value.crypto ?? value.Crypto;
  requireSafe(crypto?.cipher === 'aes-128-ctr' && typeof crypto.ciphertext === 'string'
    && /^[0-9a-f]{64}$/i.test(crypto.ciphertext) && /^[0-9a-f]{64}$/i.test(crypto.mac)
    && /^[0-9a-f]{32}$/i.test(crypto.cipherparams?.iv), 'INVALID_KEYSTORE');
  // Reject case-alias ambiguity: ethers spelunk is case-insensitive.
  for (const object of [crypto, crypto.cipherparams, crypto.kdfparams]) {
    requireSafe(object && typeof object === 'object' && !Array.isArray(object)
      && new Set(Object.keys(object).map(key => key.toLowerCase())).size === Object.keys(object).length, 'INVALID_KEYSTORE');
  }
  const k = crypto.kdfparams;
  // Same resource bounds as the pinned exporter, plus bounded hex salt.
  const scrypt = crypto.kdf === 'scrypt' && Number.isSafeInteger(k.n) && k.n >= 2 && k.n <= 1048576
    && (BigInt(k.n) & BigInt(k.n - 1)) === 0n && Number.isSafeInteger(k.r) && k.r >= 1 && k.r <= 32
    && Number.isSafeInteger(k.p) && k.p >= 1 && k.p <= 16 && k.dklen === 32 && 128 * k.n * k.r <= 512 * 1024 * 1024;
  const pbkdf2 = crypto.kdf === 'pbkdf2' && Number.isSafeInteger(k.c) && k.c >= 1
    && k.c <= 10000000 && k.prf === 'hmac-sha256' && k.dklen === 32;
  requireSafe((scrypt || pbkdf2) && typeof k.salt === 'string'
    && /^(?:[0-9a-f]{2}){1,64}$/i.test(k.salt), 'UNSUPPORTED_KDF');
  // ethers recognizes this optional extension case-insensitively. Reject malformed
  // mnemonic metadata before passwords; the original Wallet consumer validates it.
  const extensionKeys = Object.keys(value).filter(key => key.toLowerCase() === 'x-ethers');
  requireSafe(extensionKeys.length <= 1, 'INVALID_KEYSTORE');
  if (extensionKeys.length) {
    const extension = value[extensionKeys[0]];
    requireSafe(extension && typeof extension === 'object' && !Array.isArray(extension)
      && new Set(Object.keys(extension).map(key => key.toLowerCase())).size === Object.keys(extension).length, 'INVALID_KEYSTORE');
    const metadata = Object.fromEntries(Object.entries(extension).map(([key, value]) => [key.toLowerCase(), value]));
    requireSafe(metadata.version == null || typeof metadata.version === 'string', 'INVALID_KEYSTORE');
    if (metadata.version === '0.1') {
      requireSafe(scrypt && typeof metadata.mnemoniccounter === 'string'
        && /^(?:0x)?[0-9a-fA-F]{32}$/.test(metadata.mnemoniccounter)
        && typeof metadata.mnemonicciphertext === 'string'
        && /^(?:0x)?(?:[0-9a-fA-F]{2}){16}(?:[0-9a-fA-F]{8}){0,4}$/.test(metadata.mnemonicciphertext)
        && (metadata.locale == null || typeof metadata.locale === 'string')
        && (metadata.path == null || typeof metadata.path === 'string'), 'INVALID_KEYSTORE');
      const path = metadata.path || "m/44'/60'/0'/0/0";
      const parts = path.split('/');
      if (parts[0] === 'm') parts.shift();
      requireSafe(parts.every(part => /^[0-9]+'?$/.test(part)
        && Number.parseInt(part, 10) < 0x80000000), 'INVALID_KEYSTORE');
    }
  }
  if (Object.hasOwn(value, 'address')) {
    requireSafe(typeof value.address === 'string' && /^(?:0x)?[0-9a-f]{40}$/i.test(value.address), 'INVALID_KEYSTORE');
    const address = getAddress(`0x${value.address.replace(/^0x/i, '')}`);
    requireSafe(address !== ZeroAddress && address === expectedAddress, 'EXISTING_ADDRESS_MISMATCH');
  }
}
async function absent(path) {
  try { await lstat(path); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  throw new PreparationError('DESTINATION_EXISTS');
}
async function layout(path, source, owner) {
  await privateDirectory(path);
  exactKeys(Object.fromEntries((await readdir(path)).map(name => [name, true])),
    ['bootstrap', 'demo', 'PREPARATION.json'], 'INCOMPLETE_OR_EXISTING_OUTPUT');
  const preparation = await readJson(join(path, 'PREPARATION.json'));
  exactKeys(preparation.value, ['approvedSourceCommit', 'signerOwner'], 'INVALID_PREPARATION');
  requireSafe(preparation.value.approvedSourceCommit === source && preparation.value.signerOwner === owner, 'PREPARATION_BINDING_MISMATCH');
  for (const [group, roles] of [['bootstrap', BOOTSTRAP], ['demo', DEMO]]) {
    await privateDirectory(join(path, group));
    requireSafe(JSON.stringify((await readdir(join(path, group))).sort()) === JSON.stringify([...roles].sort()), 'KEYSTORE_ROLE_SET_MISMATCH');
  }
  return preparation;
}
async function password(fd) {
  requireSafe(fstatSync(fd).isFIFO() && /^pipe:\[\d+\]$/.test(await readlink(`/proc/self/fd/${fd}`)), 'PASSWORD_PIPE_REQUIRED');
  const handle = await open(`/proc/self/fd/${fd}`, 'r');
  const buffer = Buffer.alloc(4097);
  try {
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
      if (!bytesRead) break;
      length += bytesRead;
    }
    requireSafe(length > 0 && length <= 4096, 'PASSWORD_BOUNDS');
    const result = buffer.subarray(0, length).toString('utf8').replace(/\r?\n$/, '');
    requireSafe(result.length > 0, 'PASSWORD_BOUNDS');
    return result;
  } finally { buffer.fill(0); await handle.close(); }
}
async function writeNew(path, bytes) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
}
async function syncDirectory(path) {
  const handle = await open(path, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

// The witnessed fresh-account ceremony uses the same private storage rules.
export { privateDirectory, syncDirectory, writeNew };

export async function normalizeKeystores(sourceDirectory, destination, expectedMapPath, source, owner, passwordFd, demoPasswordFd) {
  binding(source, owner);
  requireSafe(passwordFd === 3 && demoPasswordFd === 4, 'PASSWORD_FDS_3_4_REQUIRED');
  canonicalPath(sourceDirectory); canonicalPath(destination); canonicalPath(expectedMapPath);
  requireSafe(sourceDirectory !== destination && !destination.startsWith(sourceDirectory + sep)
    && !sourceDirectory.startsWith(destination + sep), 'DISTINCT_LAYOUTS_REQUIRED');
  await privateDirectory(dirname(destination));
  await access(dirname(destination), constants.W_OK | constants.X_OK);
  await absent(destination);
  await components(dirname(expectedMapPath), true);
  const expected = await readJson(expectedMapPath, false);
  exactKeys(expected.value, ['format', 'chainId', 'approvedSourceCommit', 'signerOwner', 'accounts'], 'INVALID_EXPECTED_MAP');
  exactKeys(expected.value.accounts, ROLES, 'INVALID_EXPECTED_MAP');
  requireSafe(expected.value.signerOwner === owner && expected.value.approvedSourceCommit === source, 'EXPECTED_BINDING_MISMATCH');
  const implementation = await reviewedImplementation();
  const accounts = implementation.validateRoleMap(expected.value, source);
  const preparation = await layout(sourceDirectory, source, owner);
  const stores = [];
  // Validate every exact output candidate before ANY password read or decryption.
  requireSafe(!destination.endsWith('/.git'), 'UNSAFE_PATH');
  for (const role of ROLES) {
    const group = BOOTSTRAP.includes(role) ? 'bootstrap' : 'demo';
    const path = join(sourceDirectory, group, role);
    const snapshot = await readJson(path);
    let output = snapshot.bytes;
    const added = !Object.hasOwn(snapshot.value, 'address');
    if (added) {
      const text = output.toString('utf8');
      // Preserve every original byte after the first object opener, including crypto metadata.
      const opener = text.indexOf('{');
      const address = `"address":"${accounts[role].slice(2).toLowerCase()}",`;
      requireSafe(output.length + Buffer.byteLength(address) <= 1024 * 1024, 'PRIVATE_FILE_REQUIRED');
      output = Buffer.from(text.slice(0, opener + 1) + address + text.slice(opener + 1));
    }
    requireSafe(output.length <= 1024 * 1024, 'PRIVATE_FILE_REQUIRED');
    const candidate = JSON.parse(output.toString('utf8'));
    requireSafe(keystoreAddress(candidate) === accounts[role], 'EXISTING_ADDRESS_MISMATCH');
    keystore(candidate, accounts[role]);
    stores.push({ role, group, path, ...snapshot, output, added });
  }
  let bootstrapPassword, demoPassword;
  try {
    bootstrapPassword = await password(passwordFd);
    demoPassword = await password(demoPasswordFd);
    for (const store of stores) {
      try {
        const account = await decryptKeystoreJson(store.output.toString('utf8'),
          BOOTSTRAP.includes(store.role) ? bootstrapPassword : demoPassword);
        requireSafe(account.address === accounts[store.role], 'DERIVED_ADDRESS_MISMATCH');
        // Do not retain/return the decrypted private key or instantiate a signer.
      } catch (error) {
        throw new PreparationError(error instanceof PreparationError ? error.code : 'UNLOCK_OR_ADDRESS_FAILED');
      }
    }
  } finally { bootstrapPassword = undefined; demoPassword = undefined; }
  // Detect source edits during KDF work. Same-user concurrent mutation is unsupported.
  const currentPreparation = await layout(sourceDirectory, source, owner);
  requireSafe(preparation.bytes.equals(currentPreparation.bytes), 'SOURCE_CHANGED');
  for (const store of stores) requireSafe(store.bytes.equals((await readJson(store.path)).bytes), 'SOURCE_CHANGED');
  await privateDirectory(dirname(destination));
  await absent(destination);
  await mkdir(destination, { mode: 0o700 }); // exclusive; never roll back/delete a partial destination
  await mkdir(join(destination, 'bootstrap'), { mode: 0o700 });
  await mkdir(join(destination, 'demo'), { mode: 0o700 });
  await writeNew(join(destination, 'PREPARATION.json'), preparation.bytes);
  const added = [];
  for (const store of stores) {
    await writeNew(join(destination, store.group, store.role), store.output);
    if (store.added) added.push(store.role);
  }
  for (const group of ['bootstrap', 'demo']) await syncDirectory(join(destination, group));
  await syncDirectory(destination);
  await syncDirectory(dirname(destination));
  return { status: 'KEYSTORE_METADATA_NORMALIZED_NOT_EXPORTED_NOT_AUTHORIZED', approvedSourceCommit: APPROVED_SOURCE,
    signerOwner: owner, rolesVerified: ROLES.length, addressesAdded: added,
    expectedMapSha256: createHash('sha256').update(expected.bytes).digest('hex') };
}

const help = 'Human-only offline compatibility copy; no key generation, re-encryption, export, signing or network.\n'
  + 'node scripts/normalize_sepolia_keystores.mjs --source-directory <absolute-private-layout> --destination-directory <NEW-absolute-private-layout> --expected-map <public-json> --approved-source <e17-full-SHA> --signer-owner <owner> --password-fd 3 --demo-password-fd 4\n'
  + 'Passwords only through inherited anonymous pipes FD3/4. Existing destination or source outputs are refused; preserve partial copies for private reconciliation.';
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length === 3 && ['--help', '-h'].includes(process.argv[2])) console.log(help);
  else {
    try {
      const args = parseArgs(process.argv.slice(2), ['--source-directory', '--destination-directory', '--expected-map',
        '--approved-source', '--signer-owner', '--password-fd', '--demo-password-fd']);
      requireSafe(args['--password-fd'] === '3' && args['--demo-password-fd'] === '4', 'PASSWORD_FDS_3_4_REQUIRED');
      console.log(JSON.stringify(await normalizeKeystores(args['--source-directory'], args['--destination-directory'],
        args['--expected-map'], args['--approved-source'], args['--signer-owner'], 3, 4)));
    } catch (error) { fail(error); }
  }
}
