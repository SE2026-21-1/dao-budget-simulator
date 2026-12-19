import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, mkdir, rm, lstat, chmod, link, symlink, rename, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { getAddress } from 'ethers';
import { SOURCE } from '../scripts/sc10_case_profile.mjs';
import { createFundingContinuationStore, createSyntheticFundingContinuationStore, createSyntheticBootstrapContinuationStore,
  createSyntheticCaseReservations } from '../scripts/sc10_case_journal.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const h = character => character.repeat(64);
const HOLD = { code: 'FUNDING_CONTINUATION_HOLD' };
const historyHash = history => sha(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const bindingKeys = ['caseId', 'campaignId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha', 'deployer', 'segmentSize'];
const request = (history = [], fromPrefix = 0, toPrefix = 2) => ({ fromPrefix, toPrefix, historySha256: historyHash(history), authoritySha256: h('a'), prefixProofSha256: h('b') });
const binding = options => ({ ...Object.fromEntries(bindingKeys.map(key => [key, options[key]])), stage: 'FUNDING', chainId: '11155111' });
const attempt = f => ({ format: 'dao-budget-sc10-case-attempt-v1', ...binding(f.options), attemptPopulated: true, signAttempted: true });

async function fixture(t, segmentSize = 2) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-funding-ledger-synthetic-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const inputPaths = [];
  for (const name of ['profile', 'accounts', 'authority']) {
    const path = join(directory, `${name}.json`);
    await writeFile(path, '{}', { mode: 0o600 }); inputPaths.push(path);
  }
  const options = { caseId: 'synthetic-funding-continuation', campaignId: 'synthetic-funding-campaign', profileSha256: h('1'),
    accountsSha256: h('2'), deploymentSource: SOURCE, helperSha: h('3'),
    deployer: getAddress('0x1000000000000000000000000000000000000001'), segmentSize,
    ledgerDirectory: join(directory, 'ledger'), inputPaths };
  return { directory, options, store: createSyntheticFundingContinuationStore(options) };
}

function journal(f, lease, grant = request(), count = grant.toPrefix - grant.fromPrefix) {
  return { format: 'dao-budget-sc10-funding-segment-journal-v1', ...binding(f.options), confirmations: '2',
    ordinal: lease.ordinal, claimSha256: lease.claimSha256, ...grant,
    status: count !== grant.toPrefix - grant.fromPrefix ? 'FAIL_STOP' : grant.toPrefix === 6 ? 'FUNDING_K2' : 'SEGMENT_K2',
    initialBalancesWei: { deployer: '1000000000000000000' },
    records: Array.from({ length: count }, (_, index) => ({ operationId: `funding-${grant.fromPrefix + index}`,
      status: 'CONFIRMED_K2', transactionHash: `0x${sha(`synthetic-${grant.fromPrefix + index}`)}`, receipt: { status: '0x1' } })) };
}

async function paths(f, ordinal = 0) {
  const name = (await readdir(f.options.ledgerDirectory)).find(name => name.endsWith('.funding-continuation'));
  const campaign = join(f.options.ledgerDirectory, name);
  return { campaign, segment: join(campaign, `segment-${String(ordinal).padStart(6, '0')}`) };
}

async function sealed(f, grant = request([], 0, f.options.segmentSize), count = grant.toPrefix - grant.fromPrefix) {
  const lease = await f.store.claim(grant), value = journal(f, lease, grant, count);
  await lease.persistAttempt(attempt(f)); await lease.persistJournal(value);
  const seal = await lease.finish();
  return { lease, value, seal, history: await f.store.readHistory() };
}

// Each invocation opens its own store in a genuinely independent process. No
// signer, private authority, RPC transport, or production ledger is reachable.
function processStore(f, grant, seal = false) {
  const source = `import { createSyntheticFundingContinuationStore } from ${JSON.stringify(new URL('../scripts/sc10_case_journal.mjs', import.meta.url).href)};
    const [options, grant, attempt, journal, seal] = JSON.parse(process.env.SC10_SYNTHETIC_LEDGER);
    try {
      const lease = await createSyntheticFundingContinuationStore(options).claim(grant);
      if (seal) {
        await lease.persistAttempt(attempt);
        await lease.persistJournal({ ...journal, ordinal: lease.ordinal, claimSha256: lease.claimSha256 });
        await lease.finish();
      }
      console.log(JSON.stringify({ ordinal: lease.ordinal, claimSha256: lease.claimSha256 }));
    } catch (error) { console.log(JSON.stringify({ errorCode: error.code })); }`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source], {
      env: { ...process.env, SC10_SYNTHETIC_LEDGER: JSON.stringify([f.options, grant, attempt(f), journal(f, { ordinal: 0, claimSha256: h('0') }, grant), seal]) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) reject(new Error(`Synthetic ledger child exited ${code}: ${stderr}`));
      else { try { resolve(JSON.parse(stdout)); } catch (error) { reject(error); } }
    });
  });
}

test('production root is fixed; funding size and binding validation happen synchronously before writes', async t => {
  const f = await fixture(t);
  assert.throws(() => createFundingContinuationStore(f.options), { code: 'FIXED_CASE_LEDGER_REQUIRED' });
  for (const patch of [{ segmentSize: 1 }, { segmentSize: 4 }, { segmentSize: '2' }, { segmentSize: 2.5 }, { segmentSize: undefined },
    { deploymentSource: h('0') }, { campaignId: '../reset' }, { helperSha: 'bad' }, { stage: 'BOOTSTRAP' }, { chainId: '1' }]) {
    assert.throws(() => createSyntheticFundingContinuationStore({ ...f.options, ...patch }), { code: 'INVALID_FUNDING_CONTINUATION_BINDING' });
  }
  for (const length of [39, 41, 63, 65]) assert.throws(() => createSyntheticFundingContinuationStore({ ...f.options, helperSha: 'a'.repeat(length) }));
  assert.deepEqual(await createSyntheticFundingContinuationStore({ ...f.options, helperSha: 'a'.repeat(40) }).readHistory(), []);
  await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
});

test('public profile and accounts suffice for readonly and execution store paths; bootstrap still requires three inputs', async t => {
  const f = await fixture(t);
  f.options.inputPaths = f.options.inputPaths.slice(0, 2);
  f.store = createSyntheticFundingContinuationStore(f.options);
  assert.deepEqual(await f.store.readHistory(), []);
  await sealed(f);
  assert.equal((await createSyntheticFundingContinuationStore(f.options).readHistory()).length, 1);
  assert.throws(() => createSyntheticBootstrapContinuationStore({ ...f.options, fundingJournalSha256: h('4') }), { code: 'CANONICAL_INPUT_PATHS_REQUIRED' });
});

test('sealed funding histories expose only the retained actual attempt bytes and real inode/SHA seal', async t => {
  const f = await fixture(t), { lease, seal, history } = await sealed(f), p = await paths(f), entry = history[0];
  assert.equal(Object.isFrozen(f.store), true); assert.equal(Object.isFrozen(lease), true);
  for (const key of bindingKeys) { assert.equal(entry.claim[key], f.options[key]); assert.equal(seal[key], f.options[key]); }
  assert.equal('fundingJournalSha256' in entry.claim, false);
  assert.equal(entry.claim.format, 'dao-budget-sc10-funding-segment-claim-v1');
  assert.equal(seal.format, 'dao-budget-sc10-funding-segment-seal-v1');
  assert.deepEqual(entry.attemptBytes, await readFile(join(p.segment, 'attempt.json')));
  assert.equal(entry.attemptSha256, sha(entry.attemptBytes)); assert.equal(seal.attemptSha256, entry.attemptSha256);
  const info = await lstat(join(p.segment, 'attempt.json'));
  assert.equal(seal.attemptIdentity, `${info.dev}:${info.ino}`);
  assert.equal(entry.journalSha256, sha(entry.journalBytes));
  assert.equal(entry.claimSha256, sha(await readFile(join(p.segment, 'claim.json'))));
  const descriptor = JSON.parse(await readFile(join(p.campaign, 'campaign.json')));
  assert.equal(descriptor.format, 'dao-budget-sc10-funding-campaign-v1');
  assert.equal(descriptor.segmentSize, 2);
  const names = await readdir(f.options.ledgerDirectory);
  assert.equal(names.filter(name => name.endsWith('.attempt.json')).length, 1);
  assert.equal(names.filter(name => name.endsWith('.actor-attempt.json')).length, 1);
  await assert.rejects(createSyntheticCaseReservations({ ...f.options, stage: 'FUNDING', journalPath: join(f.directory, 'legacy-output.json') }));
});

test('legacy FUNDING case and actor fences block continuation and are never adopted', async t => {
  for (const patch of [{}, { caseId: 'another-case' }, { deployer: getAddress('0x2000000000000000000000000000000000000002') }]) {
    const f = await fixture(t);
    const old = await createSyntheticCaseReservations({ ...f.options, stage: 'FUNDING', journalPath: join(f.directory, 'legacy.json') });
    await old.reserveAttempt();
    const candidate = createSyntheticFundingContinuationStore({ ...f.options, ...patch });
    await assert.rejects(candidate.readHistory(), HOLD); await assert.rejects(candidate.claim(request()), HOLD);
    assert.equal((await readdir(f.options.ledgerDirectory)).some(name => name.endsWith('.funding-continuation')), false);
  }
});

test('BOOTSTRAP fences, descriptors, optional attempt behavior and schemas remain independent and unchanged', async t => {
  const f = await fixture(t); await sealed(f);
  const options = { ...f.options, fundingJournalSha256: h('4') }, store = createSyntheticBootstrapContinuationStore(options);
  assert.deepEqual(await store.readHistory(), []);
  const grant = request([], 0, 5), lease = await store.claim(grant);
  const oldBinding = { ...binding(options), fundingJournalSha256: h('4'), stage: 'BOOTSTRAP' };
  delete oldBinding.segmentSize;
  await lease.persistJournal({ format: 'dao-budget-sc10-bootstrap-segment-journal-v1', ...oldBinding,
    ...grant, ordinal: lease.ordinal, claimSha256: lease.claimSha256, records: [] });
  const seal = await lease.finish(), history = await store.readHistory();
  assert.equal(seal.format, 'dao-budget-sc10-bootstrap-segment-seal-v1'); assert.equal(seal.attemptSha256, null);
  assert.equal('attemptBytes' in history[0], false); assert.equal('segmentSize' in history[0].claim, false);
  assert.equal((await f.store.readHistory()).length, 1);
});

test('all funding schedules finish six unique original rows, retaining every predecessor across API instances', async t => {
  for (const size of [2, 3, 6]) {
    const f = await fixture(t, size);
    let history = [], from = 0;
    for (let to = size; to <= 6; to += size) {
      f.store = createSyntheticFundingContinuationStore(f.options);
      const next = (await sealed(f, request(history, from, to))).history;
      for (const [index, entry] of history.entries()) assert.deepEqual(next[index], entry);
      history = next; from = to;
    }
    const records = history.flatMap(entry => JSON.parse(entry.journalBytes).records);
    assert.equal(records.length, 6); assert.equal(new Set(records.map(record => record.operationId)).size, 6);
    assert.equal(history.length, 6 / size);
    assert.equal(JSON.parse(history.at(-1).journalBytes).status, 'FUNDING_K2');
    await assert.rejects(f.store.claim(request(history, 6, 6)), HOLD);
  }
});

test('fresh processes retain history, actual claims and exclusive successor ordinals', async t => {
  const f = await fixture(t), first = await processStore(f, request(), true);
  assert.equal(first.ordinal, 0);
  const history = await createSyntheticFundingContinuationStore(f.options).readHistory();
  assert.equal(history[0].claimSha256, first.claimSha256);
  const results = await Promise.all([processStore(f, request(history, 2, 4)), processStore(f, request(history, 2, 4))]);
  assert.equal(results.filter(result => result.ordinal === 1).length, 1);
  assert.equal(results.filter(result => result.errorCode === HOLD.code).length, 1);
  await assert.rejects(createSyntheticFundingContinuationStore(f.options).readHistory(), HOLD);
});

test('concurrent case/actor claims have exactly one durable winner, regardless of campaign, profile or authority', async t => {
  for (const patch of [{}, { caseId: 'another-case' }, { profileSha256: h('9') }, { campaignId: 'another-campaign' }, { segmentSize: 3 },
    { deployer: getAddress('0x2000000000000000000000000000000000000002') }]) {
    const f = await fixture(t), other = createSyntheticFundingContinuationStore({ ...f.options, ...patch });
    const outcomes = await Promise.allSettled([f.store.claim(request()), other.claim({ ...request([], 0, patch.segmentSize ?? 2), authoritySha256: h('c') })]);
    assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1);
    assert.equal(outcomes.find(outcome => outcome.status === 'rejected').reason.code, HOLD.code);
  }
});

test('new campaigns, profile/map/helper/size/source identities and output changes cannot reset retained history', async t => {
  const f = await fixture(t), first = await sealed(f);
  for (const patch of [{ caseId: 'new-case' }, { campaignId: 'new-campaign' }, { profileSha256: h('8') }, { accountsSha256: h('8') },
    { helperSha: h('8') }, { segmentSize: 3 }, { segmentSize: 6 }]) {
    const store = createSyntheticFundingContinuationStore({ ...f.options, ...patch });
    await assert.rejects(store.readHistory(), HOLD); await assert.rejects(store.claim(request(first.history, 2, 4)), HOLD);
  }
  for (const grant of [request(), request(first.history, 1, 2), request(first.history, 2, 6), { ...request(first.history, 2, 4), historySha256: h('0') }])
    await assert.rejects(f.store.claim(grant), HOLD);
  f.store = createSyntheticFundingContinuationStore({ ...f.options, journalPath: join(f.directory, 'unused-output.json') });
  const second = await sealed(f, request(first.history, 2, 4));
  assert.equal(second.lease.ordinal, 1); assert.deepEqual(second.history[0], first.history[0]);
  await assert.rejects(lstat(join(f.directory, 'unused-output.json')), { code: 'ENOENT' });
});

test('clean partial prefixes continue only to the same original next boundary for size two, three and six', async t => {
  for (const size of [2, 3, 6]) {
    const f = await fixture(t, size), first = await sealed(f, request([], 0, size), 1);
    for (const grant of [request(first.history, 0, size), request(first.history, size, 6), request(first.history, 1, size === 6 ? 3 : 6)])
      await assert.rejects(f.store.claim(grant), HOLD);
    const next = await sealed(f, request(first.history, 1, size));
    assert.equal(next.history[1].claim.fromPrefix, 1); assert.equal(next.history[1].claim.toPrefix, size);
    assert.deepEqual(next.history[0], first.history[0]);
  }
});

test('unknown, unsigned and no-hash tails cannot be dropped or used as a successor prefix', async t => {
  for (const kind of ['UNKNOWN', 'AWAITING_SIGNER', 'no-hash']) {
    const f = await fixture(t), grant = request(), lease = await f.store.claim(grant), value = journal(f, lease, grant, 1);
    if (kind === 'no-hash') delete value.records[0].transactionHash; else value.records[0].status = kind;
    await lease.persistAttempt(attempt(f)); await lease.persistJournal(value); await lease.finish();
    const history = await f.store.readHistory();
    await assert.rejects(f.store.claim(request(history, 1, 2)), HOLD); await assert.rejects(f.store.claim(request(history, 0, 2)), HOLD);
  }
});

test('caller options, inputs, claims, attempts and journals snapshot synchronously; returned history owns its bytes', async t => {
  const f = await fixture(t), saved = structuredClone(f.options), grant = request(), pendingClaim = f.store.claim(grant);
  grant.fromPrefix = 1; grant.authoritySha256 = h('c'); f.options.segmentSize = 6; f.options.caseId = 'mutated'; f.options.inputPaths[0] = '/unreachable/mutated.json';
  const lease = await pendingClaim;
  f.options = saved;
  const telemetry = attempt(f), pendingAttempt = lease.persistAttempt(telemetry);
  telemetry.signAttempted = false; telemetry.segmentSize = 3; await pendingAttempt;
  const value = journal(f, lease), pendingJournal = lease.persistJournal(value);
  value.records[0].status = 'UNKNOWN'; value.caseId = 'mutated'; await pendingJournal; await lease.finish();
  const history = await f.store.readHistory();
  assert.equal(history[0].claim.segmentSize, 2); assert.equal(history[0].claim.authoritySha256, h('a'));
  assert.equal(JSON.parse(history[0].attemptBytes).signAttempted, true);
  assert.equal(JSON.parse(history[0].journalBytes).records[0].status, 'CONFIRMED_K2');
  history[0].journalBytes.fill(0); history[0].attemptBytes.fill(0); history[0].claim.fromPrefix = 99; history[0].seal.attemptSha256 = h('0');
  const retained = await f.store.readHistory();
  assert.equal(retained[0].claim.fromPrefix, 0); assert.equal(retained[0].attemptSha256, sha(retained[0].attemptBytes));
});

test('attempt capability flags are monotonic; every journal claim binding is exact; sealing is final', async t => {
  const f = await fixture(t), lease = await f.store.claim(request()), telemetry = { ...attempt(f), signCapabilityEntered: true, signedIdentityPersisted: true };
  await lease.persistAttempt(telemetry);
  for (const key of ['attemptPopulated', 'signAttempted', 'signCapabilityEntered', 'signedIdentityPersisted'])
    await assert.rejects(lease.persistAttempt({ ...telemetry, [key]: false }), HOLD);
  await assert.rejects(lease.persistAttempt({ ...telemetry, segmentSize: 3 }), HOLD);
  const value = journal(f, lease);
  for (const patch of [{ ordinal: 2 }, { claimSha256: h('0') }, { campaignId: 'other' }, { segmentSize: 3 }, { historySha256: h('0') },
    { authoritySha256: h('0') }, { prefixProofSha256: h('0') }, { fromPrefix: 1 }, { toPrefix: 4 }])
    await assert.rejects(lease.persistJournal({ ...value, ...patch }), HOLD);
  await lease.persistJournal(value); await lease.finish();
  const before = await f.store.readHistory();
  await assert.rejects(lease.persistAttempt(telemetry), HOLD); await assert.rejects(lease.persistJournal(value), HOLD); await assert.rejects(lease.finish(), HOLD);
  assert.deepEqual(await f.store.readHistory(), before);
});

test('hard crashes and failed seals never fabricate attempt, journal or completion files', async t => {
  for (const point of ['claim', 'attempt-only', 'journal-only', 'attempt-and-journal', 'unfinished-status', 'wrong-confirmations']) {
    const f = await fixture(t), lease = await f.store.claim(request()), value = journal(f, lease);
    const hasAttempt = !['claim', 'journal-only'].includes(point), hasJournal = !['claim', 'attempt-only'].includes(point);
    if (hasAttempt) await lease.persistAttempt(attempt(f));
    if (point === 'unfinished-status') value.status = 'RESERVED_BEFORE_SIGNER';
    if (point === 'wrong-confirmations') value.confirmations = '1';
    if (hasJournal) await lease.persistJournal(value);
    if (point !== 'attempt-and-journal') await assert.rejects(lease.finish(), HOLD);
    const p = await paths(f), before = (await readdir(p.segment)).sort(), fresh = createSyntheticFundingContinuationStore(f.options);
    await assert.rejects(fresh.readHistory(), HOLD); await assert.rejects(fresh.claim(request()), HOLD);
    assert.deepEqual((await readdir(p.segment)).sort(), before);
    assert.equal(before.includes('attempt.json'), hasAttempt); assert.equal(before.includes('journal.json'), hasJournal); assert.equal(before.includes('seal.json'), false);
  }
});

test('noncanonical paths, input aliases, unsafe owners/modes and checkout ledgers fail before any writes', async t => {
  for (const kind of ['symlink', 'hardlink', 'noncanonical', 'symlink-parent', 'ledger-mode', 'input-mode', 'git-parent', 'input-output-alias']) {
    const f = await fixture(t);
    if (kind === 'symlink' || kind === 'hardlink') {
      const alias = join(f.directory, 'alias.json');
      await (kind === 'symlink' ? symlink : link)(f.options.inputPaths[0], alias); f.options.inputPaths[0] = alias;
    }
    if (kind === 'noncanonical') f.options.inputPaths[0] = f.directory + '/./profile.json';
    if (kind === 'symlink-parent') { const real = join(f.directory, 'real'); await mkdir(real, { mode: 0o700 }); await symlink(real, join(f.directory, 'alias')); f.options.ledgerDirectory = join(f.directory, 'alias', 'ledger'); }
    if (kind === 'ledger-mode') { await mkdir(f.options.ledgerDirectory, { mode: 0o700 }); await chmod(f.options.ledgerDirectory, 0o755); }
    if (kind === 'input-mode') await chmod(f.options.inputPaths[0], 0o666);
    if (kind === 'git-parent') await mkdir(join(f.directory, '.git'), { mode: 0o700 });
    if (kind === 'input-output-alias') f.options.ledgerDirectory = f.options.inputPaths[0];
    await assert.rejects(createSyntheticFundingContinuationStore(f.options).claim(request()), HOLD);
    if (!['ledger-mode', 'input-output-alias'].includes(kind)) await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
  }
});

test('observed parent and input inode drift is rejected before claiming', async t => {
  for (const kind of ['parent', 'input']) {
    const f = await fixture(t); await f.store.readHistory();
    if (kind === 'parent') {
      await rename(f.directory, f.directory + '-retained'); t.after(() => rm(f.directory + '-retained', { recursive: true, force: true }));
      await mkdir(f.directory, { mode: 0o700 }); for (const path of f.options.inputPaths) await writeFile(path, '{}', { mode: 0o600 });
    } else { const path = f.options.inputPaths[0]; await rename(path, path + '.retained'); await writeFile(path, '{}', { mode: 0o600 }); }
    await assert.rejects(f.store.claim(request()), HOLD); await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
  }
});

test('retained attempt/journal/claim/seal replacement, aliasing, deletion and corruption are never adopted', async t => {
  for (const kind of ['attempt-replace', 'journal-replace', 'claim-replace', 'seal-replace', 'attempt-hardlink', 'attempt-symlink', 'attempt-corrupt',
    'attempt-mode', 'journal-mode', 'campaign-mode', 'ledger-mode', 'descriptor-corrupt', 'missing-attempt', 'missing-seal', 'null-attempt-seal', 'ordinal-gap']) {
    const f = await fixture(t); await sealed(f); const p = await paths(f), attemptFile = join(p.segment, 'attempt.json');
    if (kind.endsWith('-replace')) {
      const target = join(p.segment, kind.split('-')[0] + '.json');
      await copyFile(target, target + '.copy'); await chmod(target + '.copy', 0o600); await rename(target + '.copy', target);
    }
    if (kind === 'attempt-hardlink') await link(attemptFile, join(f.directory, 'attempt-alias.json'));
    if (kind === 'attempt-symlink') { await rename(attemptFile, join(f.directory, 'retained-attempt.json')); await symlink(join(f.directory, 'retained-attempt.json'), attemptFile); }
    if (kind === 'attempt-corrupt') await writeFile(attemptFile, '{}');
    if (kind === 'attempt-mode') await chmod(attemptFile, 0o644);
    if (kind === 'journal-mode') await chmod(join(p.segment, 'journal.json'), 0o644);
    if (kind === 'campaign-mode') await chmod(p.campaign, 0o755);
    if (kind === 'ledger-mode') await chmod(f.options.ledgerDirectory, 0o755);
    if (kind === 'descriptor-corrupt') await writeFile(join(p.campaign, 'campaign.json'), '{}');
    if (kind === 'missing-attempt') await rm(attemptFile);
    if (kind === 'missing-seal') await rm(join(p.segment, 'seal.json'));
    if (kind === 'null-attempt-seal') {
      const path = join(p.segment, 'seal.json'), seal = JSON.parse(await readFile(path));
      seal.attemptSha256 = null; seal.attemptIdentity = null; await writeFile(path, JSON.stringify(seal)); await rm(attemptFile);
    }
    if (kind === 'ordinal-gap') await rename(p.segment, join(p.campaign, 'segment-000001'));
    const fresh = createSyntheticFundingContinuationStore(f.options);
    await assert.rejects(fresh.readHistory(), HOLD); await assert.rejects(fresh.claim(request()), HOLD);
  }
});

test('active lease rejects predecessor corruption and external attempt/journal changes before sealing', async t => {
  for (const kind of ['predecessor', 'attempt', 'journal']) {
    const f = await fixture(t), first = await sealed(f), grant = request(first.history, 2, 4), lease = await f.store.claim(grant);
    await lease.persistAttempt(attempt(f)); await lease.persistJournal(journal(f, lease, grant));
    const file = kind === 'predecessor' ? join((await paths(f)).segment, 'journal.json') : join((await paths(f, 1)).segment, `${kind}.json`);
    await writeFile(file, '{}');
    await assert.rejects(lease.finish(), HOLD); await assert.rejects(f.store.readHistory(), HOLD);
  }
});

test('incomplete descriptor or claim roots are permanently non-adoptable HOLD evidence', async t => {
  for (const kind of ['remove-claim', 'remove-descriptor', 'remove-segment', 'extra-directory']) {
    const f = await fixture(t); await f.store.claim(request()); const p = await paths(f);
    if (kind === 'remove-claim') await rm(join(p.segment, 'claim.json'));
    if (kind === 'remove-descriptor') await rm(join(p.campaign, 'campaign.json'));
    if (kind === 'remove-segment') await rm(p.segment, { recursive: true });
    if (kind === 'extra-directory') await mkdir(join(p.campaign, 'reset'), { mode: 0o700 });
    const fresh = createSyntheticFundingContinuationStore(f.options);
    await assert.rejects(fresh.readHistory(), HOLD); await assert.rejects(fresh.claim(request()), HOLD);
  }
});

test('a failed funding seal permanently closes the lease instead of allowing missing-file repair into PASS', async t => {
  for (const point of ['missing-attempt', 'missing-journal']) {
    const f = await fixture(t), lease = await f.store.claim(request()), value = journal(f, lease);
    if (point === 'missing-attempt') await lease.persistJournal(value);
    else await lease.persistAttempt(attempt(f));
    await assert.rejects(lease.finish(), HOLD);
    const p = await paths(f), before = (await readdir(p.segment)).sort();
    await assert.rejects(lease.persistAttempt(attempt(f)), HOLD);
    await assert.rejects(lease.persistJournal(value), HOLD);
    await assert.rejects(lease.finish(), HOLD);
    await assert.rejects(createSyntheticFundingContinuationStore(f.options).readHistory(), HOLD);
    assert.deepEqual((await readdir(p.segment)).sort(), before);
  }
});
