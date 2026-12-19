import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { bounded } from '../scripts/sc10_bootstrap_schedule.mjs';
import { sha256, SOURCE } from '../scripts/sc10_case_profile.mjs';
import { createSyntheticBootstrapContinuationStore, createSyntheticFundingContinuationStore } from '../scripts/sc10_case_journal.mjs';
import { orderFormat, requestPermit, verifyPermits } from '../scripts/sc10_transaction_permit.mjs';

const now = Date.parse('2026-12-19T12:00:00Z');
const hold = { code: 'FUNDING_CONTINUATION_HOLD' };
const historyHash = history => sha256(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));

async function fixture(t, stage = 'FUNDING') {
  const funding = stage === 'FUNDING';
  const create = funding ? createSyntheticFundingContinuationStore : createSyntheticBootstrapContinuationStore;
  const root = await mkdtemp(join(tmpdir(), 'sc10-r2-journal-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const inputPaths = ['profile', 'accounts', 'authority'].map(name => join(root, `${name}.json`));
  for (const path of inputPaths) await writeFile(path, '{}', { mode: 0o600 });
  const common = { stage, caseId: 'sc10-synthetic-owned-fork-1', campaignId: 'synthetic-r2', profileSha256: sha256('profile'),
    accountsSha256: sha256('accounts'), deploymentSource: SOURCE, helperSha: sha256('helper'),
    ...(funding ? { segmentSize: 2 } : { scheduleVersion: bounded.version, fundingJournalSha256: sha256('funding') }) };
  const binding = { ...common, deployer: '0x1000000000000000000000000000000000000001', chainId: '11155111' };
  const options = { ...binding, ledgerDirectory: join(root, 'ledger'), inputPaths, r2: true, ...(!funding ? { schedule: bounded } : {}) };
  const cold = () => create(options);
  const claim = async (history = []) => {
    const fromPrefix = history.at(-1)?.claim.toPrefix ?? 0;
    const range = { fromPrefix, toPrefix: funding ? fromPrefix + 2 : bounded.ends[history.length], historySha256: historyHash(history),
      prefixProofSha256: sha256(`prefix-${fromPrefix}`) };
    const order = { format: orderFormat, ...common, ...range, owner: 'operator', sessionId: `s-${fromPrefix}`,
      createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 60000).toISOString() };
    const authorityRaw = JSON.stringify(order), authoritySha256 = sha256(authorityRaw);
    const lease = await cold().claim({ ...range, authoritySha256 });
    const bound = { ...binding, authoritySha256, ordinal: lease.ordinal, claimSha256: lease.claimSha256 };
    const attempt = { format: 'dao-budget-sc10-case-attempt-v1', ...bound, phase: 'RESERVING_JOURNAL',
      attemptReservationAttempted: true, publicRpcAttempted: true, attemptPopulated: true, journalReservationAttempted: true,
      journalPopulated: true, signerLoadAttempted: false, signCapabilityEntered: false, signAttempted: false,
      signedIdentityPersisted: false, submitCapabilityEntered: false, submitAttempted: false };
    const journal = { format: `dao-budget-sc10-${stage.toLowerCase()}-segment-journal-v1`, ...bound, ...range,
      authorityRaw, confirmations: '2', initialBalancesWei: { deployer: '1000000000000000000' }, records: [], permits: [], aborts: [],
      status: 'RESERVED_BEFORE_SIGNER' };
    await lease.persistAttempt(attempt);
    await lease.persistJournal(journal);
    const name = (await readdir(options.ledgerDirectory)).find(item => item.endsWith('-continuation'));
    const directory = join(options.ledgerDirectory, name, `segment-${String(lease.ordinal).padStart(6, '0')}`);
    return { lease, attempt, journal, order, directory };
  };
  return { ...await claim(), claim, cold, options };
}

const approve = async ({ journal, lease }, previous) => {
  const index = journal.fromPrefix + journal.records.length;
  journal.records.push({ status: 'AWAITING_SIGNER', operationId: `tx-${index}`, signAttempted: false,
    unsigned: { from: journal.deployer, to: '0x2000000000000000000000000000000000000002', data: '0x',
      nonce: String(index), gasLimit: '25200', gasPriceWei: '100000000', valueWei: '1' } });
  await requestPermit(JSON.parse(journal.authorityRaw), journal, ({ intent, requestedAt }) => previous ?? ({
    decision: 'APPROVE_ONCE', operator: 'operator', intent, issuedAt: requestedAt, expiresAt: requestedAt + 1000,
  }), () => now);
  await lease.persistJournal(journal);
};

async function confirm(active) {
  const { lease, journal, attempt } = active;
  await approve(active);
  const index = journal.fromPrefix + journal.records.length - 1;
  await lease.acquireCapability(index);
  const transactionHash = `0x${sha256(`signed-${index}`)}`;
  Object.assign(journal.records.at(-1), { status: 'SIGNED', signAttempted: true, transactionHash });
  await lease.persistJournal(journal);
  Object.assign(attempt, { phase: 'SUBMISSION_GATE', signerLoadAttempted: true, signCapabilityEntered: true,
    signAttempted: true, signedIdentityPersisted: true, submitCapabilityEntered: true });
  await lease.persistAttempt(attempt);
  journal.records.at(-1).status = 'SUBMITTED';
  await lease.persistJournal(journal);
  Object.assign(journal.records.at(-1), { status: 'CONFIRMED_K2', receipt: { transactionHash, status: '0x1' } });
  await lease.persistJournal(journal);
}

async function finish(active) {
  const { journal, lease, attempt } = active;
  while (journal.fromPrefix + journal.records.length < journal.toPrefix) await confirm(active);
  journal.status = 'SEGMENT_K2';
  await lease.persistJournal(journal);
  await lease.persistAttempt({ ...attempt, phase: 'COMPLETE', submitAttempted: true });
  await lease.finish();
}

for (const stage of ['FUNDING', 'BOOTSTRAP']) test(`${stage} abort consumes approval; cold restart preserves K2, fences stale writes and seals full history`, async t => {
  const f = await fixture(t, stage);
  const blocked = { code: `${stage}_CONTINUATION_HOLD` };
  await confirm(f);
  await approve(f);
  const [first, pending] = structuredClone(f.journal.records);
  const approval = f.journal.permits[1];
  await assert.rejects(f.lease.abortBeforeCapability(0), blocked);
  const aborted = await f.lease.abortBeforeCapability(1);
  assert.deepEqual(aborted.record, pending);
  assert.deepEqual(aborted.permit, approval);
  await assert.rejects(f.lease.acquireCapability(1), blocked);
  await assert.rejects(f.cold().readHistory(), blocked);
  const active = await f.cold().recoverBeforeCapability();
  assert.deepEqual(active.history, []);
  assert.deepEqual(active.journal.records, [first]);
  assert.deepEqual(active.journal.aborts, [aborted]);
  await assert.rejects(f.lease.persistAttempt(f.attempt), blocked);
  await assert.rejects(f.lease.persistJournal(f.journal), blocked);
  await assert.rejects(active.lease.acquireCapability(1), blocked);
  await assert.rejects(active.lease.persistJournal({ ...active.journal, aborts: [] }), blocked);
  await assert.rejects(approve({ ...active, journal: structuredClone(active.journal) }, approval), { code: 'PERMIT_NOT_APPROVED' });
  await finish(active);
  const history = await f.cold().readHistory(), retained = JSON.parse(history[0].journalBytes);
  assert.deepEqual(retained, active.journal);
  assert.notEqual(retained.permits[1].intent, approval.intent);
  verifyPermits(f.order, retained);
  await assert.rejects(f.cold().recoverBeforeCapability(), blocked);
  const next = await f.claim(history);
  await approve(next);
  await assert.rejects(next.lease.acquireCapability(0), blocked);
  const recovered = await f.cold().recoverBeforeCapability();
  assert.deepEqual(recovered.history, history);
  assert.equal(recovered.journal.aborts[0].index, retained.toPrefix);
  await assert.rejects(next.lease.acquireCapability(retained.toPrefix), blocked);
  await confirm(recovered);
});

test('a pre-approval abort has no permit to reuse, and a dropped recovery response fences the previous generation', async t => {
  const f = await fixture(t);
  await assert.rejects(f.lease.acquireCapability(0), hold);
  const aborted = await f.lease.abortBeforeCapability(0);
  assert.equal(aborted.record, null);
  assert.equal(aborted.permit, null);
  const stale = await f.cold().recoverBeforeCapability();
  const owner = await f.cold().recoverBeforeCapability();
  assert.deepEqual(owner.journal.aborts[0], aborted);
  assert.notEqual(owner.journal.aborts[1].barrierSha256, aborted.barrierSha256);
  await assert.rejects(approve(stale), hold);
  await approve(owner);
  await owner.lease.acquireCapability(0);
  await assert.rejects(f.cold().recoverBeforeCapability(), hold);
});

for (const status of ['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED']) test(`lost ACK or crash after barrier: ${status} is never safe for another worker`, async t => {
  const f = await fixture(t);
  await approve(f);
  await f.lease.acquireCapability(0);
  if (status !== 'AWAITING_SIGNER') {
    Object.assign(f.journal.records[0], { status: 'SIGNED', transactionHash: `0x${sha256('signed')}`, signAttempted: true });
    await f.lease.persistJournal(f.journal);
    if (status === 'SUBMITTED') {
      f.journal.records[0].status = status;
      await f.lease.persistJournal(f.journal);
    }
  }
  await assert.rejects(f.lease.abortBeforeCapability(0), hold);
  await assert.rejects(f.lease.acquireCapability(0), hold);
  await assert.rejects(f.cold().recoverBeforeCapability(), hold);
  await assert.rejects(f.cold().readHistory(), hold);
  const names = await readdir(f.directory);
  const events = await Promise.all(names.filter(name => name.startsWith('step-')).map(async name => JSON.parse(await readFile(join(f.directory, name)))));
  assert.ok(events.some(event => event.action === 'JOURNAL' && event.value.records[0]?.status === status
    && event.value.records[0].transactionHash === f.journal.records[0].transactionHash));
});

test('ambiguous load evidence and a jump from unsigned directly to K2 cannot manufacture a clean prefix', async t => {
  const f = await fixture(t);
  await approve(f);
  await f.lease.persistAttempt({ ...f.attempt, signerLoadAttempted: true });
  await assert.rejects(f.cold().recoverBeforeCapability(), hold);
  const other = await fixture(t);
  await approve(other);
  await other.lease.acquireCapability(0);
  const transactionHash = `0x${sha256('unretained')}`;
  Object.assign(other.journal.records[0], { status: 'CONFIRMED_K2', signAttempted: true, transactionHash, receipt: { transactionHash } });
  await assert.rejects(other.lease.persistJournal(other.journal), hold);
  await assert.rejects(other.cold().recoverBeforeCapability(), hold);
});

test('partial snapshots, torn or missing barrier evidence and failure journals are not eligible for recovery', async t => {
  for (const fault of ['journal', 'barrier', 'missing', 'failed']) {
    const f = await fixture(t);
    await approve(f);
    if (fault === 'journal') {
      const files = await readdir(f.directory);
      for (const file of files.filter(file => file.startsWith('step-'))) {
        const path = join(f.directory, file), event = JSON.parse(await readFile(path));
        if (event.action === 'JOURNAL' && event.value.records.length) await truncate(path, 28);
      }
    } else if (fault === 'failed') {
      await f.lease.persistJournal({ ...f.journal, status: 'FAIL_STOP' });
      await f.lease.finish();
    } else {
      await f.lease.acquireCapability(0);
      const row = (await readdir(f.directory)).find(name => name.startsWith('row-'));
      if (fault === 'missing') await rm(join(f.directory, row));
      else await truncate(join(f.directory, row), 10);
    }
    await assert.rejects(f.cold().recoverBeforeCapability(), hold);
    await assert.rejects(f.lease.acquireCapability(0), hold);
  }
});

test('a second process and a live lease cannot both win abort vs capability', async t => {
  const f = await fixture(t);
  await approve(f);
  const script = `import { createSyntheticFundingContinuationStore } from ${JSON.stringify(new URL('../scripts/sc10_case_journal.mjs', import.meta.url).href)};
    const store = createSyntheticFundingContinuationStore(JSON.parse(process.argv[1]));
    process.once('message', async () => {
      try { await store.recoverBeforeCapability(); process.send('ABORT'); }
      catch (error) { process.send(error.code); }
      process.disconnect();
    });
    process.send('READY');`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script, JSON.stringify(f.options)], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  let result, acquired;
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.on('message', message => {
      if (message === 'READY') {
        child.send('race');
        acquired = f.lease.acquireCapability(0).then(() => 'CAPABILITY', error => error.code);
      } else result = message;
    });
    child.once('close', resolve);
  });
  assert.equal(await closed, 0);
  const winner = await acquired;
  assert.deepEqual([winner, result], winner === 'CAPABILITY' ? ['CAPABILITY', hold.code] : [hold.code, 'ABORT']);
  if (winner === 'CAPABILITY') await assert.rejects(f.cold().recoverBeforeCapability(), hold);
  else await assert.rejects(f.lease.persistJournal(f.journal), hold);
});

test('r2 recovery cannot adopt a default campaign or erase a sealed failure', async t => {
  const f = await fixture(t);
  const old = createSyntheticFundingContinuationStore({ ...f.options, r2: false });
  await assert.rejects(old.readHistory(), hold);
  const isolated = { ...f.options, ledgerDirectory: join(f.options.ledgerDirectory, 'old') };
  const legacy = createSyntheticFundingContinuationStore({ ...isolated, r2: false });
  const { fromPrefix, toPrefix, historySha256, prefixProofSha256, authoritySha256 } = f.journal;
  const lease = await legacy.claim({ fromPrefix, toPrefix, historySha256, prefixProofSha256, authoritySha256 });
  await lease.persistAttempt({ ...f.attempt, claimSha256: lease.claimSha256 });
  await lease.persistJournal({ ...f.journal, claimSha256: lease.claimSha256, status: 'FAIL_STOP' });
  await lease.finish();
  const before = await legacy.readHistory();
  await assert.rejects(createSyntheticFundingContinuationStore(isolated).recoverBeforeCapability(), hold);
  assert.deepEqual(await legacy.readHistory(), before);
});
