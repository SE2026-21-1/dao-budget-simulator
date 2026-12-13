import { constants } from 'node:fs';
import { lstat, realpath, open, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { userInfo } from 'node:os';
import { createHash } from 'node:crypto';
import { reserveFundingJournal } from './fund_sepolia_native.mjs';
import { CaseError } from './sc10_case_profile.mjs';
import { getAddress } from 'ethers';

export const CASE_ATTEMPT_LEDGER_DIRECTORY = join(userInfo().homedir, '.local/state/dao-budget-simulator/sc10-case-attempts');
const check = (yes, code) => { if (!yes) throw new CaseError(code); };
const digest = value => createHash('sha256').update(value).digest('hex');
const inode = info => `${info.dev}:${info.ino}`;
async function absent(path) {
  try { await lstat(path); throw new CaseError('CASE_PATH_ALREADY_EXISTS'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
async function ancestors(path, allowMissing = false, allowCheckout = false) {
  check(process.platform === 'linux' && isAbsolute(path) && resolve(path) === path
    && !/^\/mnt\/[a-z](?:\/|$)/i.test(path), 'UNSAFE_CASE_PATH');
  let current = parse(path).root, missing = false;
  const existing = [];
  for (const part of path.slice(current.length).split('/').filter(Boolean)) {
    current = join(current, part);
    if (!missing) {
      let info;
      try { info = await lstat(current); }
      catch (error) { if (allowMissing && error.code === 'ENOENT') { missing = true; continue; } throw error; }
      check(info.isDirectory() && !info.isSymbolicLink(), 'UNSAFE_CASE_DIRECTORY');
      check(info.uid === 0 || info.uid === process.getuid(), 'UNSAFE_CASE_DIRECTORY_OWNER');
      check((info.mode & 0o022) === 0 || (info.uid === 0 && (info.mode & 0o1000) !== 0), 'UNSAFE_CASE_DIRECTORY_PERMISSIONS');
      check(await realpath(current) === current, 'NONCANONICAL_CASE_DIRECTORY');
      if (!allowCheckout) {
        try { await lstat(join(current, '.git')); throw new CaseError('CASE_LEDGER_INSIDE_CHECKOUT'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      existing.push({ path: current, identity: inode(info) });
    }
  }
  return existing;
}
async function inputIdentity(path) {
  check(isAbsolute(path) && resolve(path) === path, 'NONCANONICAL_CASE_INPUT');
  await ancestors(dirname(path), false, true);
  check(await realpath(path) === path, 'NONCANONICAL_CASE_INPUT');
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    check(info.isFile() && info.nlink === 1, 'ALIASED_CASE_INPUT');
    const outside = await lstat(path);
    check(inode(info) === inode(outside) && !outside.isSymbolicLink(), 'CASE_INPUT_REPLACED');
    return inode(info);
  } finally { await handle.close(); }
}
async function unchanged(identities) {
  for (const item of identities) check(inode(await lstat(item.path)) === item.identity, 'CASE_PARENT_REPLACED');
}
async function guardedJournal(path) {
  const persist = await reserveFundingJournal(path);
  let identity = inode(await lstat(path));
  return async value => {
    const before = await lstat(path);
    check(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && inode(before) === identity,
      'CASE_JOURNAL_REPLACED_OR_ALIASED');
    await persist(value);
    identity = inode(await lstat(path));
  };
}

async function reservations({ ledgerDirectory, journalPath, inputPaths, caseId, profileSha256, stage, deployer, chainId = '11155111' }) {
  check(typeof caseId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(caseId)
    && /^[0-9a-f]{64}$/.test(profileSha256) && ['FUNDING', 'BOOTSTRAP'].includes(stage), 'INVALID_CASE_RESERVATION_BINDING');
  check(chainId === '11155111' && typeof deployer === 'string' && getAddress(deployer) === deployer, 'INVALID_CASE_ACTOR_FENCE');
  check(Array.isArray(inputPaths) && inputPaths.length >= 3 && inputPaths.every(value => typeof value === 'string'), 'CANONICAL_INPUT_PATHS_REQUIRED');
  check(new Set(inputPaths).size === inputPaths.length && !inputPaths.includes(journalPath), 'CASE_PATH_ALIAS');
  check(isAbsolute(journalPath) && resolve(journalPath) === journalPath, 'NONCANONICAL_CASE_OUTPUT');
  const parents = [...await ancestors(dirname(journalPath)), ...await ancestors(ledgerDirectory, true)];
  const parentAliases = new Map();
  for (const parent of parents) {
    check(!parentAliases.has(parent.identity) || parentAliases.get(parent.identity) === parent.path, 'CASE_PARENT_INODE_ALIAS');
    parentAliases.set(parent.identity, parent.path);
  }
  const identities = await Promise.all(inputPaths.map(inputIdentity));
  check(new Set(identities).size === identities.length, 'CASE_INPUT_INODE_ALIAS');
  await absent(journalPath);
  const outputParent = await lstat(dirname(journalPath));
  check(outputParent.uid === process.getuid() && (outputParent.mode & 0o7777) === 0o700, 'PRIVATE_CASE_OUTPUT_DIRECTORY_REQUIRED');
  const lockPath = join(ledgerDirectory, `${digest(`${caseId}\n${stage}`)}.attempt.json`);
  const actorLockPath = join(ledgerDirectory, `${digest(`${chainId}\n${deployer.toLowerCase()}\n${stage}`)}.actor-attempt.json`);
  for (const path of [lockPath, actorLockPath]) {
    check(path !== journalPath && !inputPaths.includes(path), 'CASE_PATH_ALIAS');
    await absent(path);
  }
  // No writes (including mkdir) happen until every supplied path and inode has passed.
  await unchanged(parents);
  await mkdir(ledgerDirectory, { recursive: true, mode: 0o700 });
  await ancestors(ledgerDirectory);
  const ledger = await lstat(ledgerDirectory);
  check(ledger.uid === process.getuid() && (ledger.mode & 0o7777) === 0o700, 'PRIVATE_CASE_LEDGER_REQUIRED');
  parents.push({ path: ledgerDirectory, identity: inode(ledger) });
  // Flush directory creation before relying on the global attempt lock.
  for (let path = ledgerDirectory; ; path = dirname(path)) {
    const directory = await open(path, 'r'); try { await directory.sync(); } finally { await directory.close(); }
    if (path === dirname(path)) break;
  }
  let attemptReserved = false, journalReserved = false;
  const bound = { caseId, profileSha256, stage, chainId, deployer };
  const verify = value => { check(value.caseId === caseId && value.profileSha256 === profileSha256 && value.stage === stage,
    'CASE_RESERVATION_BINDING_MISMATCH'); };
  return Object.freeze({
    reserveAttempt: async () => {
      check(!attemptReserved, 'CASE_ATTEMPT_ALREADY_RESERVED');
      await unchanged(parents); await absent(journalPath);
      const persistCase = await guardedJournal(lockPath);
      const reserved = { format: 'dao-budget-sc10-case-attempt-v1', ...bound, status: 'RESERVED_UNPOPULATED_HOLD', canSign: false, canSend: false, canResume: false };
      await persistCase(reserved);
      const persistActor = await guardedJournal(actorLockPath);
      const persist = async value => { await persistCase(value); await persistActor(value); };
      await persist(reserved);
      attemptReserved = true;
      let previous = {};
      return async value => {
        verify(value);
        for (const [name, prior] of Object.entries(previous)) if (prior === true && (name.endsWith('Attempted') || name.endsWith('CapabilityEntered') || ['attemptPopulated', 'journalPopulated', 'signedIdentityPersisted'].includes(name)))
          check(value[name] === true, 'NONMONOTONIC_CASE_ATTEMPT');
        await persist(value); previous = structuredClone(value);
      };
    },
    reserveJournal: async () => {
      check(attemptReserved && !journalReserved, 'CASE_ATTEMPT_REQUIRED');
      await unchanged(parents); await absent(journalPath);
      const persist = await guardedJournal(journalPath); journalReserved = true;
      return async value => { verify(value); await persist(value); };
    },
  });
}

/** Production fixed root: changing output or profile never changes a case/stage's lock. */
export function createCaseReservations(options) {
  check(options.ledgerDirectory === undefined || options.ledgerDirectory === CASE_ATTEMPT_LEDGER_DIRECTORY, 'FIXED_CASE_LEDGER_REQUIRED');
  return reservations({ ...options, ledgerDirectory: CASE_ATTEMPT_LEDGER_DIRECTORY });
}
/** Synthetic dependency injection only; never exposed as a production CLI flag. */
export function createSyntheticCaseReservations(options) { return reservations(options); }
