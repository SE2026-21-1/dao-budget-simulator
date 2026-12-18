import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, mkdir, rm, lstat, chmod, link, symlink, rename, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { getAddress } from 'ethers';
import { SOURCE } from '../scripts/sc10_case_profile.mjs';
import { createBootstrapContinuationStore, createSyntheticBootstrapContinuationStore, createSyntheticCaseReservations } from '../scripts/sc10_case_journal.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const h = character => character.repeat(64);
const HOLD = { code: 'BOOTSTRAP_CONTINUATION_HOLD' };
const historyHash = history => sha(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const bindingKeys = ['caseId', 'campaignId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha', 'deployer', 'fundingJournalSha256'];
const request = (history = [], fromPrefix = 0, toPrefix = 5) => ({ fromPrefix, toPrefix, historySha256: historyHash(history), authoritySha256: h('a'), prefixProofSha256: h('b') });

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-bootstrap-ledger-synthetic-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const inputPaths = [];
  for (const name of ['profile', 'accounts', 'authority']) {
    const path = join(directory, `${name}.json`);
    await writeFile(path, '{}', { mode: 0o600 }); inputPaths.push(path);
  }
  const options = { caseId: 'synthetic-continuation', campaignId: 'synthetic-campaign', profileSha256: h('1'),
    accountsSha256: h('2'), deploymentSource: SOURCE, helperSha: h('3'),
    deployer: getAddress('0x1000000000000000000000000000000000000001'), fundingJournalSha256: h('4'),
    ledgerDirectory: join(directory, 'ledger'), inputPaths };
  return { directory, options, store: createSyntheticBootstrapContinuationStore(options) };
}

function journal(f, lease, grant = request(), count = 5) {
  return { format: 'dao-budget-sc10-bootstrap-segment-journal-v1',
    ...Object.fromEntries(bindingKeys.map(key => [key, f.options[key]])), stage: 'BOOTSTRAP', chainId: '11155111',
    ordinal: lease.ordinal, claimSha256: lease.claimSha256, ...grant, status: count === grant.toPrefix - grant.fromPrefix ? 'SEGMENT_K2' : 'FAIL_STOP',
    initialBalancesWei: { deployer: '1000000000000000000' },
    records: Array.from({ length: count }, (_, index) => ({ operationId: `bootstrap-${grant.fromPrefix + index}`,
      status: 'CONFIRMED_K2', transactionHash: `0x${sha(`synthetic-${grant.fromPrefix + index}`)}`, receipt: { status: '0x1' } })) };
}

async function paths(f, ordinal = 0) {
  const name = (await readdir(f.options.ledgerDirectory)).find(name => name.endsWith('.bootstrap-continuation'));
  const campaign = join(f.options.ledgerDirectory, name);
  return { campaign, segment: join(campaign, `segment-${String(ordinal).padStart(6, '0')}`) };
}

async function sealed(f, count = 5) {
  const grant = request(), lease = await f.store.claim(grant), value = journal(f, lease, grant, count);
  await lease.persistAttempt({ caseId: f.options.caseId, profileSha256: f.options.profileSha256, stage: 'BOOTSTRAP', signAttempted: true });
  await lease.persistJournal(value); const seal = await lease.finish();
  return { lease, value, seal, history: await f.store.readHistory() };
}

test('fixed production root cannot be redirected; malformed bindings fail before filesystem access', async t => {
  const f = await fixture(t);
  assert.throws(() => createBootstrapContinuationStore(f.options), { code: 'FIXED_CASE_LEDGER_REQUIRED' });
  for (const patch of [{ deploymentSource: '0'.repeat(40) }, { campaignId: '../other' }, { helperSha: 'bad' }, { deployer: 'bad' }]) {
    assert.throws(() => createSyntheticBootstrapContinuationStore({ ...f.options, ...patch }));
  }
  await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
});

test('helper identity accepts exact Git40 or SHA25664 and rejects all intermediate lengths', async t => {
  const f = await fixture(t);
  for (const length of [39, 41, 63, 65]) {
    assert.throws(() => createSyntheticBootstrapContinuationStore({ ...f.options, helperSha: 'b'.repeat(length) }),
      { code: 'INVALID_BOOTSTRAP_CONTINUATION_BINDING' });
  }
  assert.throws(() => createSyntheticBootstrapContinuationStore({ ...f.options, helperSha: 'B'.repeat(40) }),
    { code: 'INVALID_BOOTSTRAP_CONTINUATION_BINDING' });
  assert.deepEqual(await createSyntheticBootstrapContinuationStore({ ...f.options, helperSha: 'b'.repeat(64) }).readHistory(), []);
  f.options.helperSha = 'b'.repeat(40);
  f.store = createSyntheticBootstrapContinuationStore(f.options);
  const { history } = await sealed(f);
  assert.equal(history[0].claim.helperSha, f.options.helperSha);
  assert.equal(history[0].seal.helperSha, f.options.helperSha);
  assert.equal(JSON.parse(history[0].journalBytes).helperSha, f.options.helperSha);
});

test('first claim retains original case and actor BOOTSTRAP fences and full immutable fields', async t => {
  const f = await fixture(t);
  assert.deepEqual(await f.store.readHistory(), []);
  const { lease, history, seal } = await sealed(f);
  assert.equal(Object.isFrozen(f.store), true); assert.equal(Object.isFrozen(lease), true);
  assert.equal(history.length, 1); assert.equal(history[0].claim.ordinal, 0);
  for (const key of bindingKeys) {
    assert.equal(history[0].claim[key], f.options[key]); assert.equal(seal[key], f.options[key]);
  }
  assert.equal(history[0].journalSha256, sha(history[0].journalBytes));
  assert.equal(history[0].claimSha256, sha(await readFile(join((await paths(f)).segment, 'claim.json'))));
  assert.equal(seal.journalSha256, history[0].journalSha256);
  const names = await readdir(f.options.ledgerDirectory);
  assert.equal(names.filter(name => name.endsWith('.attempt.json')).length, 1);
  assert.equal(names.filter(name => name.endsWith('.actor-attempt.json')).length, 1);
  for (const name of names.filter(name => name.endsWith('.json'))) assert.equal((await lstat(join(f.options.ledgerDirectory, name))).mode & 0o7777, 0o600);
  await assert.rejects(createSyntheticCaseReservations({ ...f.options, journalPath: join(f.directory, 'old-output.json'), stage: 'BOOTSTRAP' }));
});

test('old whole-stage reservation cannot be adopted even with matching identity', async t => {
  const f = await fixture(t);
  const old = await createSyntheticCaseReservations({ ...f.options, journalPath: join(f.directory, 'legacy.json'), stage: 'BOOTSTRAP' });
  await old.reserveAttempt();
  await assert.rejects(f.store.readHistory(), HOLD); await assert.rejects(f.store.claim(request()), HOLD);
  assert.equal((await readdir(f.options.ledgerDirectory)).some(name => name.endsWith('.bootstrap-continuation')), false);
});

test('concurrent same-actor claims have one durable winner, independent of authority/case/profile/output', async t => {
  for (const patch of [{}, { caseId: 'another-case' }, { profileSha256: h('9') }, { campaignId: 'another-campaign' }]) {
    const f = await fixture(t);
    const other = createSyntheticBootstrapContinuationStore({ ...f.options, ...patch, journalPath: join(f.directory, 'another-output.json') });
    const results = await Promise.allSettled([f.store.claim(request()), other.claim({ ...request(), authoritySha256: h('c') })]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter(result => result.status === 'rejected')[0].reason.code, HOLD.code);
    await assert.rejects(createSyntheticBootstrapContinuationStore(f.options).readHistory(), HOLD);
  }
});

test('case fence also excludes concurrent campaigns with different actors', async t => {
  const f = await fixture(t), other = createSyntheticBootstrapContinuationStore({ ...f.options, deployer: getAddress('0x2000000000000000000000000000000000000002') });
  const results = await Promise.allSettled([f.store.claim(request()), other.claim(request())]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
});

test('new ordinal requires exact actual history and full immutable identity; output cannot reset it', async t => {
  const f = await fixture(t), first = await sealed(f);
  for (const patch of [{ caseId: 'new-case' }, { profileSha256: h('8') }, { accountsSha256: h('8') }, { helperSha: h('8') },
    { fundingJournalSha256: h('8') }, { campaignId: 'new-campaign' }]) {
    await assert.rejects(createSyntheticBootstrapContinuationStore({ ...f.options, ...patch }).readHistory(), HOLD);
    await assert.rejects(createSyntheticBootstrapContinuationStore({ ...f.options, ...patch }).claim(request(first.history, 5, 10)), HOLD);
  }
  await assert.rejects(f.store.claim(request()), HOLD);
  await assert.rejects(f.store.claim({ ...request(first.history, 5, 10), historySha256: h('0') }), HOLD);
  await assert.rejects(f.store.claim(request(first.history, 5, 15)), HOLD);
  await assert.rejects(f.store.claim(request(first.history, 4, 5)), HOLD);
  const changedOutput = createSyntheticBootstrapContinuationStore({ ...f.options, journalPath: join(f.directory, 'unused-alias.json') });
  const nextGrant = request(first.history, 5, 10), second = await changedOutput.claim(nextGrant);
  assert.equal(second.ordinal, 1);
  await assert.rejects(f.store.claim(nextGrant), HOLD);
  await second.persistJournal(journal(f, second, nextGrant)); await second.finish();
  assert.equal((await f.store.readHistory()).length, 2);
  assert.deepEqual(await readFile(join((await paths(f)).segment, 'journal.json')), first.history[0].journalBytes);
  await assert.rejects(lstat(join(f.directory, 'unused-alias.json')), { code: 'ENOENT' });
});

test('clean partial predecessor retains every record and reauthorizes only same next boundary', async t => {
  const f = await fixture(t), first = await sealed(f, 2);
  await assert.rejects(f.store.claim(request(first.history, 5, 10)), HOLD);
  await assert.rejects(f.store.claim(request(first.history, 1, 5)), HOLD);
  const grant = request(first.history, 2, 5), lease = await f.store.claim(grant);
  await lease.persistJournal(journal(f, lease, grant, 3)); await lease.finish();
  assert.equal((await f.store.readHistory()).length, 2);
});

test('unknown or unsigned retained tails cannot be dropped to advance a campaign', async t => {
  for (const status of ['UNKNOWN', 'AWAITING_SIGNER']) {
    const f = await fixture(t), lease = await f.store.claim(request()), value = journal(f, lease, request(), 1);
    value.records[0].status = status;
    await lease.persistJournal(value); await lease.finish();
    const history = await f.store.readHistory();
    await assert.rejects(f.store.claim(request(history, 1, 5)), HOLD);
    await assert.rejects(f.store.claim(request(history, 0, 5)), HOLD);
  }
});

test('options, claim, attempt and journal values snapshot before any async boundary', async t => {
  const f = await fixture(t), saved = { ...f.options }, grant = request();
  const pendingClaim = f.store.claim(grant);
  grant.authoritySha256 = h('c'); grant.fromPrefix = 4;
  f.options.caseId = 'mutated'; f.options.inputPaths[0] = '/unreachable/mutated.json';
  const lease = await pendingClaim;
  f.options = { ...saved, inputPaths: [join(f.directory, 'profile.json'), ...saved.inputPaths.slice(1)] };
  const attempt = { caseId: saved.caseId, profileSha256: saved.profileSha256, stage: 'BOOTSTRAP', signAttempted: true };
  const pendingAttempt = lease.persistAttempt(attempt); attempt.signAttempted = false; attempt.caseId = 'mutated'; await pendingAttempt;
  const value = journal(f, lease), pendingJournal = lease.persistJournal(value);
  value.records[0].status = 'UNKNOWN'; value.caseId = 'mutated'; await pendingJournal; await lease.finish();
  const history = await f.store.readHistory();
  assert.equal(history[0].claim.authoritySha256, h('a'));
  assert.equal(JSON.parse(history[0].journalBytes).records[0].status, 'CONFIRMED_K2');
  const files = await paths(f);
  assert.equal(JSON.parse(await readFile(join(files.segment, 'attempt.json'))).signAttempted, true);
  history[0].journalBytes.fill(0); history[0].claim.fromPrefix = 99;
  assert.equal((await f.store.readHistory())[0].claim.fromPrefix, 0);
});

test('attempt flags are monotonic, journal bindings exact, sealing forbids all subsequent updates', async t => {
  const f = await fixture(t), lease = await f.store.claim(request());
  const attempt = { caseId: f.options.caseId, profileSha256: f.options.profileSha256, stage: 'BOOTSTRAP', signAttempted: true };
  await lease.persistAttempt(attempt);
  await assert.rejects(lease.persistAttempt({ ...attempt, signAttempted: false }), HOLD);
  const value = journal(f, lease);
  for (const patch of [{ ordinal: 2 }, { claimSha256: h('0') }, { campaignId: 'other' }, { historySha256: h('0') }, { authoritySha256: h('0') }, { fromPrefix: 1 }]) {
    await assert.rejects(lease.persistJournal({ ...value, ...patch }), HOLD);
  }
  await lease.persistJournal(value); await lease.finish();
  const file = join((await paths(f)).segment, 'journal.json'), before = await readFile(file);
  await assert.rejects(lease.persistJournal(value), HOLD); await assert.rejects(lease.persistAttempt(attempt), HOLD); await assert.rejects(lease.finish(), HOLD);
  assert.deepEqual(await readFile(file), before);
});

test('no journal is fabricated for hard crashes or failed finish; partial roots stay HOLD', async t => {
  for (const point of ['claim', 'attempt', 'journal']) {
    const f = await fixture(t), lease = await f.store.claim(request());
    if (point === 'attempt') await lease.persistAttempt({ caseId: f.options.caseId, profileSha256: f.options.profileSha256, stage: 'BOOTSTRAP' });
    if (point === 'journal') await lease.persistJournal(journal(f, lease));
    else await assert.rejects(lease.finish(), HOLD);
    const store = createSyntheticBootstrapContinuationStore(f.options);
    await assert.rejects(store.readHistory(), HOLD); await assert.rejects(store.claim(request()), HOLD);
    if (point !== 'journal') await assert.rejects(lstat(join((await paths(f)).segment, 'journal.json')), { code: 'ENOENT' });
  }
});

test('input links, noncanonical paths, parent aliases and unsafe modes fail before writes', async t => {
  for (const kind of ['symlink', 'hardlink', 'noncanonical', 'symlink-parent', 'ledger-mode', 'git-parent', 'input-output-alias']) {
    const f = await fixture(t);
    if (kind === 'symlink' || kind === 'hardlink') {
      const alias = join(f.directory, 'alias.json');
      await (kind === 'symlink' ? symlink : link)(f.options.inputPaths[0], alias); f.options.inputPaths[0] = alias;
    }
    if (kind === 'noncanonical') f.options.inputPaths[0] = f.directory + '/./profile.json';
    if (kind === 'symlink-parent') { const real = join(f.directory, 'real'); await mkdir(real, { mode: 0o700 }); await symlink(real, join(f.directory, 'alias')); f.options.ledgerDirectory = join(f.directory, 'alias', 'ledger'); }
    if (kind === 'ledger-mode') { await mkdir(f.options.ledgerDirectory, { mode: 0o700 }); await chmod(f.options.ledgerDirectory, 0o755); }
    if (kind === 'git-parent') await mkdir(join(f.directory, '.git'), { mode: 0o700 });
    if (kind === 'input-output-alias') f.options.ledgerDirectory = f.options.inputPaths[0];
    const store = createSyntheticBootstrapContinuationStore(f.options);
    await assert.rejects(store.claim(request()), HOLD);
    if (!['ledger-mode', 'input-output-alias'].includes(kind)) await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
  }
});

test('parent and input inode drift are rejected after initial observation', async t => {
  for (const kind of ['parent', 'input']) {
    const f = await fixture(t); await f.store.readHistory();
    if (kind === 'parent') {
      await rename(f.directory, f.directory + '-retained');
      t.after(() => rm(f.directory + '-retained', { recursive: true, force: true }));
      await mkdir(f.directory, { mode: 0o700 });
      for (const path of f.options.inputPaths) await writeFile(path, '{}', { mode: 0o600 });
    } else { const path = f.options.inputPaths[0]; await rename(path, path + '.retained'); await writeFile(path, '{}', { mode: 0o600 }); }
    await assert.rejects(f.store.claim(request()), HOLD);
    await assert.rejects(lstat(f.options.ledgerDirectory), { code: 'ENOENT' });
  }
});

test('sealed inode replacement, hardlinks, symlinks, content corruption and permissions are never adopted', async t => {
  for (const kind of ['journal-replace', 'claim-replace', 'seal-replace', 'hardlink', 'symlink', 'journal-mode', 'campaign-mode', 'ledger-mode', 'journal-corrupt', 'seal-corrupt', 'descriptor-corrupt', 'missing-seal', 'unexpected-file', 'ordinal-gap']) {
    const f = await fixture(t); await sealed(f); const p = await paths(f), file = join(p.segment, 'journal.json');
    if (kind.endsWith('-replace')) {
      const name = kind.split('-')[0] + '.json', target = join(p.segment, name);
      await copyFile(target, target + '.copy'); await chmod(target + '.copy', 0o600); await rename(target + '.copy', target);
    }
    if (kind === 'hardlink') await link(file, join(f.directory, 'aliased-journal.json'));
    if (kind === 'symlink') { await rename(file, join(f.directory, 'original-journal.json')); await symlink(join(f.directory, 'original-journal.json'), file); }
    if (kind === 'journal-mode') await chmod(file, 0o644);
    if (kind === 'campaign-mode') await chmod(p.campaign, 0o755);
    if (kind === 'ledger-mode') await chmod(f.options.ledgerDirectory, 0o755);
    if (kind === 'journal-corrupt') await writeFile(file, '{}');
    if (kind === 'seal-corrupt') await writeFile(join(p.segment, 'seal.json'), '{');
    if (kind === 'descriptor-corrupt') await writeFile(join(p.campaign, 'campaign.json'), '{}');
    if (kind === 'missing-seal') await rm(join(p.segment, 'seal.json'));
    if (kind === 'unexpected-file') await writeFile(join(p.segment, 'unexpected.json'), '{}', { mode: 0o600 });
    if (kind === 'ordinal-gap') await rename(p.segment, join(p.campaign, 'segment-000001'));
    const fresh = createSyntheticBootstrapContinuationStore(f.options);
    await assert.rejects(fresh.readHistory(), HOLD); await assert.rejects(fresh.claim(request()), HOLD);
  }
});

test('active lease refuses predecessor mutations and externally changed journal bytes before seal', async t => {
  for (const kind of ['predecessor', 'own-journal']) {
    const f = await fixture(t), first = await sealed(f), grant = request(first.history, 5, 10), lease = await f.store.claim(grant);
    await lease.persistJournal(journal(f, lease, grant));
    const file = join((await paths(f, kind === 'predecessor' ? 0 : 1)).segment, 'journal.json');
    await writeFile(file, '{}');
    await assert.rejects(lease.finish(), HOLD); await assert.rejects(f.store.readHistory(), HOLD);
  }
});

test('descriptor-only and corrupt unpopulated campaign roots remain HOLD', async t => {
  for (const kind of ['remove-claim', 'remove-descriptor', 'remove-segment', 'extra-directory']) {
    const f = await fixture(t); await f.store.claim(request()); const p = await paths(f);
    if (kind === 'remove-claim') await rm(join(p.segment, 'claim.json'));
    if (kind === 'remove-descriptor') await rm(join(p.campaign, 'campaign.json'));
    if (kind === 'remove-segment') await rm(p.segment, { recursive: true });
    if (kind === 'extra-directory') await mkdir(join(p.campaign, 'reset'), { mode: 0o700 });
    const fresh = createSyntheticBootstrapContinuationStore(f.options);
    await assert.rejects(fresh.readHistory(), HOLD); await assert.rejects(fresh.claim(request()), HOLD);
  }
});

test('all scheduled boundaries retain immutable history and completion cannot claim another segment', async t => {
  const f = await fixture(t);
  let history = [], fromPrefix = 0;
  for (const toPrefix of [5, 10, 15, 17]) {
    const grant = request(history, fromPrefix, toPrefix), lease = await f.store.claim(grant);
    const value = journal(f, lease, grant, toPrefix - fromPrefix);
    if (toPrefix === 17) value.status = 'BOOTSTRAP_K2';
    await lease.persistJournal(value); await lease.finish();
    const next = await createSyntheticBootstrapContinuationStore(f.options).readHistory();
    for (const [index, retained] of history.entries()) assert.deepEqual(next[index], retained);
    history = next; fromPrefix = toPrefix;
  }
  assert.equal(history.length, 4);
  await assert.rejects(f.store.claim(request(history, 17, 17)), HOLD);
});
