import { constants } from 'node:fs';
import { bounded, nextBootstrap } from './sc10_bootstrap_schedule.mjs';
import { lstat, realpath, open, mkdir, readdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { userInfo } from 'node:os';
import { createHash } from 'node:crypto';
import { reserveFundingJournal } from './fund_sepolia_native.mjs';
import { CaseError, SOURCE } from './sc10_case_profile.mjs';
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

async function reservations({ ledgerDirectory, journalPath, inputPaths, caseId, profileSha256, stage, deployer, chainId = '11155111' }, minimumInputs = 3) {
  check(typeof caseId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(caseId)
    && /^[0-9a-f]{64}$/.test(profileSha256) && ['FUNDING', 'BOOTSTRAP'].includes(stage), 'INVALID_CASE_RESERVATION_BINDING');
  check(chainId === '11155111' && typeof deployer === 'string' && getAddress(deployer) === deployer, 'INVALID_CASE_ACTOR_FENCE');
  check(Array.isArray(inputPaths) && inputPaths.length >= minimumInputs && inputPaths.every(value => typeof value === 'string'), 'CANONICAL_INPUT_PATHS_REQUIRED');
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

const continuationBindingKeys = ['caseId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha',
  'deployer', 'fundingJournalSha256', 'campaignId', 'stage', 'chainId'];
const continuationClaimKeys = ['ordinal', 'fromPrefix', 'toPrefix', 'historySha256', 'authoritySha256', 'prefixProofSha256'];
const continuationHold = 'BOOTSTRAP_CONTINUATION_HOLD';
const continuationBytes = value => Buffer.from(`${JSON.stringify(value)}\n`);
const continuationHistoryHash = history => digest(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const continuationHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const bootstrapContinuationDescriptor = Object.freeze({
  stage: 'BOOTSTRAP', bindingKeys: continuationBindingKeys, minimumInputs: 3, total: 17,
  requireAttempt: false,
});
const fundingContinuationDescriptor = Object.freeze({
  stage: 'FUNDING', bindingKeys: continuationBindingKeys.filter(key => key !== 'fundingJournalSha256').concat('segmentSize'),
  minimumInputs: 2, total: 6, requireAttempt: true,
});

async function continuationSyncDirectory(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}

// Every immutable file carries its own inode identity. Copying identical bytes to
// a replacement inode is not accepted as retaining the original evidence.
async function continuationCreate(path, value) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try {
    const info = await handle.stat();
    const bytes = continuationBytes({ ...value, fileIdentity: inode(info) });
    await handle.writeFile(bytes); await handle.sync();
    await continuationSyncDirectory(dirname(path));
    return { value: JSON.parse(bytes), bytes, identity: inode(info), sha256: digest(bytes) };
  } finally { await handle.close(); }
}

async function continuationRead(path, selfBound = true) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    check(info.isFile() && info.nlink === 1 && info.uid === process.getuid()
      && (info.mode & 0o7777) === 0o600 && info.size > 0 && info.size <= 16 * 1024 * 1024, continuationHold);
    const bytes = await handle.readFile();
    const after = await handle.stat(), outside = await lstat(path);
    check(inode(info) === inode(outside) && !outside.isSymbolicLink() && outside.nlink === 1
      && info.size === after.size && info.mtimeMs === after.mtimeMs && info.ctimeMs === after.ctimeMs
      && bytes.length === info.size, continuationHold);
    const value = JSON.parse(bytes);
    if (selfBound) check(value.fileIdentity === inode(info), continuationHold);
    return { value, bytes, identity: inode(info), sha256: digest(bytes) };
  } finally { await handle.close(); }
}

function continuationStore(options, ledgerDirectory, descriptor) {
  const { stage, bindingKeys: continuationBindingKeys, minimumInputs, total, requireAttempt } = descriptor;
  const continuationHold = `${stage}_CONTINUATION_HOLD`;
  const continuationEqual = (actual, expected, keys) => {
    check(actual && keys.every(key => actual[key] === expected[key]), continuationHold);
  };
  const format = kind => `dao-budget-sc10-${stage.toLowerCase()}-${kind}-v1`;
  // Capture all caller-owned state synchronously, including values passed to
  // persistence below, before the first filesystem await.
  const binding = Object.freeze(Object.fromEntries(continuationBindingKeys.map(key =>
    [key, key === 'stage' ? stage : key === 'chainId' ? '11155111' : options[key]])));
  const inputPaths = Array.isArray(options.inputPaths) ? [...options.inputPaths] : null;
  check(typeof binding.caseId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(binding.caseId)
    && typeof binding.campaignId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(binding.campaignId)
    && ['profileSha256', 'accountsSha256', ...(requireAttempt ? [] : ['fundingJournalSha256'])].every(key => continuationHash(binding[key]))
    && typeof binding.helperSha === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(binding.helperSha)
    && binding.deploymentSource === SOURCE && typeof binding.deployer === 'string'
    && getAddress(binding.deployer) === binding.deployer
    && (!requireAttempt || ([2, 3, 6].includes(binding.segmentSize)
      && (options.stage === undefined || options.stage === stage)
      && (options.chainId === undefined || options.chainId === '11155111'))), `INVALID_${stage}_CONTINUATION_BINDING`);
  const nextBoundary = prefix => requireAttempt ? (Math.floor(prefix / binding.segmentSize) + 1) * binding.segmentSize
    : nextBootstrap(prefix, descriptor.schedule);
  check(inputPaths && inputPaths.length >= minimumInputs && inputPaths.every(path => typeof path === 'string')
    && new Set(inputPaths).size === inputPaths.length, 'CANONICAL_INPUT_PATHS_REQUIRED');
  check(typeof ledgerDirectory === 'string' && isAbsolute(ledgerDirectory) && resolve(ledgerDirectory) === ledgerDirectory,
    'UNSAFE_CASE_PATH');
  const actorKey = digest(`11155111\n${binding.deployer.toLowerCase()}\n${stage}`);
  const campaignDirectory = join(ledgerDirectory, `${actorKey}.${stage.toLowerCase()}-continuation`);
  const descriptorPath = join(campaignDirectory, 'campaign.json');
  const caseFence = join(ledgerDirectory, `${digest(`${binding.caseId}\n${stage}`)}.attempt.json`);
  const actorFence = join(ledgerDirectory, `${actorKey}.actor-attempt.json`);
  let retainedParents, retainedInputs;
  let tail = Promise.resolve();
  const serialize = work => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  const hold = async work => {
    try { return await work(); }
    catch (error) {
      if (error.code === continuationHold) throw error;
      const failure = new CaseError(continuationHold);
      failure.cause = error; throw failure;
    }
  };
  const privateDirectory = async path => {
    const info = await lstat(path);
    check(info.isDirectory() && !info.isSymbolicLink() && info.uid === process.getuid()
      && (info.mode & 0o7777) === 0o700, continuationHold);
    return info;
  };
  const preflight = async () => {
    const parents = await ancestors(ledgerDirectory, true);
    for (const path of inputPaths) parents.push(...await ancestors(dirname(path), false, true));
    const aliases = new Map();
    for (const item of parents) {
      check(!aliases.has(item.identity) || aliases.get(item.identity) === item.path, continuationHold);
      aliases.set(item.identity, item.path);
    }
    const identities = await Promise.all(inputPaths.map(inputIdentity));
    check(new Set(identities).size === identities.length, 'CASE_INPUT_INODE_ALIAS');
    if (requireAttempt) for (const path of inputPaths) {
      const info = await lstat(path);
      check(info.isFile() && !info.isSymbolicLink() && info.nlink === 1
        && info.uid === process.getuid() && (info.mode & 0o022) === 0, continuationHold);
    }
    check(!inputPaths.some(path => path === ledgerDirectory || path.startsWith(`${ledgerDirectory}/`)), 'CASE_PATH_ALIAS');
    if (retainedParents) await unchanged(retainedParents);
    if (retainedInputs) check(identities.every((identity, index) => identity === retainedInputs[index]), continuationHold);
    else retainedInputs = identities;
    retainedParents = [...new Map([...(retainedParents ?? []), ...parents].map(item => [item.path, item])).values()];
    return parents;
  };
  const readInternal = async activeDirectory => {
    await preflight();
    try { await lstat(ledgerDirectory); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const ledgerInfo = await privateDirectory(ledgerDirectory);
    try { await lstat(campaignDirectory); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // An old whole-stage reservation is never adopted by a new campaign.
      await absent(caseFence); await absent(actorFence); return [];
    }
    await ancestors(campaignDirectory); const campaignInfo = await privateDirectory(campaignDirectory);
    const descriptor = await continuationRead(descriptorPath);
    check(descriptor.value.format === format('campaign')
      && descriptor.value.directoryIdentity === inode(campaignInfo)
      && descriptor.value.ledgerIdentity === inode(ledgerInfo) && Array.isArray(descriptor.value.ledgerParents), continuationHold);
    const ledgerParents = await ancestors(ledgerDirectory);
    check(JSON.stringify(descriptor.value.ledgerParents) === JSON.stringify(ledgerParents), continuationHold);
    continuationEqual(descriptor.value, binding, continuationBindingKeys);
    check(Array.isArray(descriptor.value.fences) && descriptor.value.fences.length === 2, continuationHold);
    for (const [index, path] of [caseFence, actorFence].entries()) {
      const fence = await continuationRead(path, false), expected = descriptor.value.fences[index];
      check(expected.path === path && expected.identity === fence.identity && expected.sha256 === fence.sha256, continuationHold);
      continuationEqual(fence.value, binding, ['caseId', 'profileSha256', 'deployer', 'chainId', 'stage']);
    }
    const names = (await readdir(campaignDirectory)).sort();
    check(names.includes('campaign.json') && names.every(name => name === 'campaign.json' || /^segment-\d{6}$/.test(name)), continuationHold);
    let segments = names.filter(name => name !== 'campaign.json');
    const history = [];
    check(segments.length > 0, continuationHold);
    if (activeDirectory !== undefined) {
      check(join(campaignDirectory, segments.at(-1)) === activeDirectory, continuationHold);
      segments = segments.slice(0, -1);
    }
    let prefix = 0;
    for (const [ordinal, name] of segments.entries()) {
      check(name === `segment-${String(ordinal).padStart(6, '0')}`, continuationHold);
      const directory = join(campaignDirectory, name), info = await privateDirectory(directory);
      const files = (await readdir(directory)).sort();
      check(files.includes('claim.json') && files.includes('journal.json') && files.includes('seal.json')
        && files.every(file => ['claim.json', 'journal.json', 'attempt.json', 'seal.json'].includes(file)), continuationHold);
      const claimed = await continuationRead(join(directory, 'claim.json'));
      const journal = await continuationRead(join(directory, 'journal.json'), false);
      const sealed = await continuationRead(join(directory, 'seal.json'));
      const claim = claimed.value, seal = sealed.value;
      continuationEqual(claim, binding, continuationBindingKeys);
      check(claim.format === format('segment-claim') && claim.ordinal === ordinal
        && claim.directoryIdentity === inode(info) && claim.fromPrefix === prefix
        && claim.toPrefix === nextBoundary(prefix)
        && claim.historySha256 === continuationHistoryHash(history)
        && continuationHash(claim.authoritySha256) && continuationHash(claim.prefixProofSha256), continuationHold);
      continuationEqual(journal.value, binding, continuationBindingKeys);
      continuationEqual(journal.value, claim, continuationClaimKeys);
      check(journal.value.format === format('segment-journal')
        && journal.value.claimSha256 === claimed.sha256 && Array.isArray(journal.value.records)
        && journal.value.records.length <= claim.toPrefix - claim.fromPrefix, continuationHold);
      if (binding.scheduleVersion) check(journal.value.status === (claim.toPrefix === total ? 'BOOTSTRAP_K2' : 'SEGMENT_K2')
        && journal.value.records.length === claim.toPrefix - prefix
        && journal.value.records.every(row => row.status === 'CONFIRMED_K2' && row.receipt?.transactionHash === row.transactionHash), continuationHold);
      if (requireAttempt) check(journal.value.confirmations === '2'
        && ['SEGMENT_K2', 'FUNDING_K2', 'FAIL_STOP'].includes(journal.value.status), continuationHold);
      continuationEqual(seal, binding, continuationBindingKeys);
      check(seal.format === format('segment-seal') && seal.ordinal === ordinal
        && seal.claimSha256 === claimed.sha256 && seal.journalSha256 === journal.sha256
        && seal.claimIdentity === claimed.identity && seal.journalIdentity === journal.identity
        && seal.directoryIdentity === inode(info), continuationHold);
      let attempt;
      if (requireAttempt) check(files.includes('attempt.json') && continuationHash(seal.attemptSha256)
        && typeof seal.attemptIdentity === 'string', continuationHold);
      if (seal.attemptSha256 !== null) {
        attempt = await continuationRead(join(directory, 'attempt.json'), false);
        check(attempt.sha256 === seal.attemptSha256 && attempt.identity === seal.attemptIdentity, continuationHold);
        continuationEqual(attempt.value, binding, requireAttempt ? continuationBindingKeys : ['caseId', 'profileSha256', 'stage']);
      } else check(!files.includes('attempt.json'), continuationHold);
      history.push({ claim, claimSha256: claimed.sha256, journalBytes: Buffer.from(journal.bytes), journalSha256: journal.sha256, seal,
        ...(requireAttempt ? { attemptBytes: Buffer.from(attempt.bytes), attemptSha256: attempt.sha256 } : {}) });
      prefix += journal.value.records.length;
      // Unknown/unsigned tails may be retained for inspection, but never supply
      // a predecessor for another segment.
      if (ordinal < segments.length - 1) check(journal.value.records.every(record =>
        ['SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status) && typeof record.transactionHash === 'string'), continuationHold);
    }
    return history;
  };
  const claimInternal = async request => {
    const parents = await preflight();
    const history = await readInternal();
    const previous = history.at(-1), priorJournal = previous && JSON.parse(previous.journalBytes);
    const prefix = previous ? previous.claim.fromPrefix + priorJournal.records.length : 0;
    check(Number.isSafeInteger(request.fromPrefix) && request.fromPrefix === prefix && prefix < total
      && request.toPrefix === nextBoundary(prefix)
      && request.historySha256 === continuationHistoryHash(history)
      && continuationHash(request.authoritySha256) && continuationHash(request.prefixProofSha256), continuationHold);
    if (previous) check(priorJournal.records.every(record => ['SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status)
      && typeof record.transactionHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(record.transactionHash)), continuationHold);
    await unchanged(parents);
    if (!history.length) {
      await mkdir(ledgerDirectory, { recursive: true, mode: 0o700 });
      await ancestors(ledgerDirectory);
      const ledgerInfo = await privateDirectory(ledgerDirectory);
      retainedParents.push({ path: ledgerDirectory, identity: inode(ledgerInfo) });
      await mkdir(campaignDirectory, { mode: 0o700 }); // exclusive campaign ownership
      await continuationSyncDirectory(ledgerDirectory);
      const campaignInfo = await privateDirectory(campaignDirectory);
      const legacy = await reservations({ ledgerDirectory, journalPath: join(campaignDirectory, 'legacy-unused-journal.json'),
        inputPaths, caseId: binding.caseId, profileSha256: binding.profileSha256, stage, deployer: binding.deployer }, minimumInputs);
      await legacy.reserveAttempt();
      const fences = [];
      for (const path of [caseFence, actorFence]) {
        const file = await continuationRead(path, false);
        fences.push({ path, identity: file.identity, sha256: file.sha256 });
      }
      await continuationCreate(descriptorPath, { format: format('campaign'),
        ...binding, directoryIdentity: inode(campaignInfo), ledgerIdentity: inode(ledgerInfo),
        ledgerParents: await ancestors(ledgerDirectory), fences });
      await continuationSyncDirectory(dirname(ledgerDirectory));
    }
    const ordinal = history.length, directory = join(campaignDirectory, `segment-${String(ordinal).padStart(6, '0')}`);
    await mkdir(directory, { mode: 0o700 }); // exclusive ordinal claim, including across processes
    await continuationSyncDirectory(campaignDirectory);
    const directoryIdentity = inode(await privateDirectory(directory));
    const claimed = await continuationCreate(join(directory, 'claim.json'), {
      format: format('segment-claim'), ...binding, ordinal, ...request, directoryIdentity });
    const claimSha256 = claimed.sha256;
    let sealed = false, sealFailed = false, previousAttempt = {}, persistAttemptFile, persistJournalFile;
    let journalIdentity, attemptIdentity, journalSha256, attemptSha256;
    const verifyLease = async () => {
      check(!sealed && !sealFailed, continuationHold);
      await preflight(); await ancestors(directory);
      check(inode(await privateDirectory(directory)) === directoryIdentity, continuationHold);
      const retained = await continuationRead(join(directory, 'claim.json'));
      check(retained.sha256 === claimSha256 && retained.identity === claimed.identity, continuationHold);
      await absent(join(directory, 'seal.json'));
      const retainedHistory = await readInternal(directory);
      check(continuationHistoryHash(retainedHistory) === request.historySha256, continuationHold);
      const descriptor = await continuationRead(descriptorPath);
      continuationEqual(descriptor.value, binding, continuationBindingKeys);
      for (const fence of descriptor.value.fences) {
        const actual = await continuationRead(fence.path, false);
        check(actual.identity === fence.identity && actual.sha256 === fence.sha256, continuationHold);
      }
    };
    const persistAttempt = value => {
      const snapshot = structuredClone(value);
      return serialize(() => hold(async () => {
        await verifyLease(); continuationEqual(snapshot, binding, requireAttempt ? continuationBindingKeys : ['caseId', 'profileSha256', 'stage']);
        for (const [key, prior] of Object.entries(previousAttempt)) if (prior === true
          && (key.endsWith('Attempted') || key.endsWith('CapabilityEntered')
            || ['attemptPopulated', 'journalPopulated', 'signedIdentityPersisted'].includes(key)))
          check(snapshot[key] === true, 'NONMONOTONIC_CASE_ATTEMPT');
        if (!persistAttemptFile) persistAttemptFile = await guardedJournal(join(directory, 'attempt.json'));
        else {
          const prior = await continuationRead(join(directory, 'attempt.json'), false);
          check(prior.identity === attemptIdentity && prior.sha256 === attemptSha256, continuationHold);
        }
        await persistAttemptFile(snapshot);
        const actual = await continuationRead(join(directory, 'attempt.json'), false);
        attemptIdentity = actual.identity; attemptSha256 = actual.sha256;
        previousAttempt = snapshot;
      }));
    };
    const persistJournal = value => {
      const snapshot = structuredClone(value);
      return serialize(() => hold(async () => {
        await verifyLease(); continuationEqual(snapshot, binding, continuationBindingKeys);
        continuationEqual(snapshot, claimed.value, continuationClaimKeys);
        check(snapshot.format === format('segment-journal') && snapshot.claimSha256 === claimSha256
          && Array.isArray(snapshot.records) && snapshot.records.length <= request.toPrefix - request.fromPrefix, continuationHold);
        if (!persistJournalFile) persistJournalFile = await guardedJournal(join(directory, 'journal.json'));
        else {
          const prior = await continuationRead(join(directory, 'journal.json'), false);
          check(prior.identity === journalIdentity && prior.sha256 === journalSha256, continuationHold);
        }
        await persistJournalFile(snapshot);
        const actual = await continuationRead(join(directory, 'journal.json'), false);
        journalIdentity = actual.identity; journalSha256 = actual.sha256;
      }));
    };
    const finish = () => serialize(() => hold(async () => {
      await verifyLease();
      const journal = await continuationRead(join(directory, 'journal.json'), false);
      check(journal.identity === journalIdentity && journal.sha256 === journalSha256, continuationHold);
      if (requireAttempt) check(persistAttemptFile && journal.value.confirmations === '2'
        && ['SEGMENT_K2', 'FUNDING_K2', 'FAIL_STOP'].includes(journal.value.status), continuationHold);
      const attempt = persistAttemptFile ? await continuationRead(join(directory, 'attempt.json'), false) : null;
      if (attempt) check(attempt.identity === attemptIdentity && attempt.sha256 === attemptSha256, continuationHold);
      const seal = await continuationCreate(join(directory, 'seal.json'), {
        format: format('segment-seal'), ...binding, ordinal, claimSha256,
        journalSha256: journal.sha256, claimIdentity: claimed.identity, journalIdentity: journal.identity,
        directoryIdentity, attemptSha256: attempt?.sha256 ?? null, attemptIdentity: attempt?.identity ?? null });
      sealed = true;
      return seal.value;
    }).catch(error => {
      if (requireAttempt) sealFailed = true;
      throw error;
    }));
    return Object.freeze({ ordinal, claimSha256, persistAttempt, persistJournal, finish });
  };
  return Object.freeze({
    readHistory: () => serialize(() => hold(readInternal)),
    claim: value => {
      const request = Object.fromEntries(['fromPrefix', 'toPrefix', 'historySha256', 'authoritySha256', 'prefixProofSha256'].map(key => [key, value[key]]));
      return serialize(() => hold(() => claimInternal(request)));
    },
  });
}

/** Fixed production state; the output directory is deliberately not an input. */
export function createBootstrapContinuationStore(options) {
  check(options.ledgerDirectory === undefined || options.ledgerDirectory === CASE_ATTEMPT_LEDGER_DIRECTORY, 'FIXED_CASE_LEDGER_REQUIRED');
  return continuationStore(options, CASE_ATTEMPT_LEDGER_DIRECTORY, bootstrapContinuationDescriptor);
}

/** Synthetic fixture injection only, never a production CLI option. */
export function createSyntheticBootstrapContinuationStore(options) {
  if (options.schedule !== undefined) {
    check(options.schedule === bounded && options.ledgerDirectory !== CASE_ATTEMPT_LEDGER_DIRECTORY, 'OFFLINE_SCHEDULE_ONLY');
    const store = continuationStore({ ...options, scheduleVersion: bounded.version }, options.ledgerDirectory,
      { ...bootstrapContinuationDescriptor, schedule: bounded, bindingKeys: [...continuationBindingKeys, 'scheduleVersion'] });
    return Object.freeze({ ...store, schedule: bounded });
  }
  return continuationStore(options, options.ledgerDirectory, bootstrapContinuationDescriptor);
}

/** Fixed production FUNDING fences, independent of output and campaign names. */
export function createFundingContinuationStore(options) {
  check(options.ledgerDirectory === undefined || options.ledgerDirectory === CASE_ATTEMPT_LEDGER_DIRECTORY, 'FIXED_CASE_LEDGER_REQUIRED');
  return continuationStore(options, CASE_ATTEMPT_LEDGER_DIRECTORY, fundingContinuationDescriptor);
}

/** Synthetic fixture injection only, never a production CLI option. */
export function createSyntheticFundingContinuationStore(options) {
  return continuationStore(options, options.ledgerDirectory, fundingContinuationDescriptor);
}
