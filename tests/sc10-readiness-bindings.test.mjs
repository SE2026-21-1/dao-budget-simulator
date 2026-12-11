import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, readFile, readdir, lstat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SOURCE } from '../scripts/sc10_case_profile.mjs';
import { createSyntheticCaseReservations, createSyntheticFundingContinuationStore,
  createSyntheticBootstrapContinuationStore } from '../scripts/sc10_case_journal.mjs';

// Store-contract fixtures only: no authority producer, RPC, signer, wallet or real ledger.
const sha = value => createHash('sha256').update(value).digest('hex');
const oldProfile = '8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d';
const syntheticNewProfile = sha('synthetic-v2-profile-not-the-public-candidate');
const historySha = history => sha(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const createStore = (stage, options) => stage === 'FUNDING'
  ? createSyntheticFundingContinuationStore(options) : createSyntheticBootstrapContinuationStore(options);
const boundary = stage => stage === 'FUNDING' ? 2 : 5;
const request = (stage, history = [], fromPrefix = 0) => ({ fromPrefix, toPrefix: boundary(stage),
  historySha256: historySha(history), authoritySha256: sha('synthetic authority identity'), prefixProofSha256: sha('synthetic prefix identity') });
const changes = [{}, { profileSha256: syntheticNewProfile }, { helperSha: '4'.repeat(40) }, { campaignId: 'synthetic-other-campaign' }];

async function fixture(t, stage) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-readiness-bindings-synthetic-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const inputPaths = [];
  for (const name of ['profile', 'accounts', 'prerequisite']) {
    const path = join(directory, `${name}.json`);
    await writeFile(path, '{}\n', { mode: 0o600 }); inputPaths.push(path);
  }
  const options = { caseId: 'synthetic-readiness-case', campaignId: 'synthetic-readiness-campaign',
    profileSha256: oldProfile, accountsSha256: sha('synthetic accounts'), deploymentSource: SOURCE,
    helperSha: '3'.repeat(40), deployer: '0x1000000000000000000000000000000000000001',
    ledgerDirectory: join(directory, 'ledger'), inputPaths,
    ...(stage === 'FUNDING' ? { segmentSize: 2 } : { fundingJournalSha256: sha('synthetic funding prerequisite') }) };
  return { directory, options, store: createStore(stage, options) };
}

async function paths(f, stage) {
  const campaign = join(f.options.ledgerDirectory,
    (await readdir(f.options.ledgerDirectory)).find(name => name.endsWith(`.${stage.toLowerCase()}-continuation`)));
  return { campaign, segment: join(campaign, 'segment-000000') };
}

// Preserve bytes AND inode identities, including directory membership, across refusals.
async function retainedTree(path) {
  const info = await lstat(path), identity = `${info.dev}:${info.ino}`;
  if (!info.isDirectory()) return { identity, bytes: (await readFile(path)).toString('hex') };
  const entries = {};
  for (const name of (await readdir(path)).sort()) entries[name] = await retainedTree(join(path, name));
  return { identity, entries };
}

async function populate(f, stage, { attempt = true, records = [] } = {}) {
  const grant = request(stage), lease = await f.store.claim(grant), p = await paths(f, stage);
  const claim = JSON.parse(await readFile(join(p.segment, 'claim.json')));
  const { format, fileIdentity, directoryIdentity, ...boundClaim } = claim;
  if (attempt) await lease.persistAttempt({ ...boundClaim, format: 'dao-budget-sc10-case-attempt-v1',
    attemptPopulated: true, signAttempted: false, submitAttempted: false });
  await lease.persistJournal({ ...boundClaim, format: `dao-budget-sc10-${stage.toLowerCase()}-segment-journal-v1`,
    claimSha256: lease.claimSha256, confirmations: '2', status: 'FAIL_STOP', records });
  return { lease, ...p };
}

for (const stage of ['FUNDING', 'BOOTSTRAP']) {
  const HOLD = { code: `${stage}_CONTINUATION_HOLD` };

  test(`${stage}: an incomplete old binding cannot become empty history under profile/helper/campaign changes`, async t => {
    for (const state of ['claim-only', 'attempt-without-journal', 'journal-without-seal', 'missing-descriptor']) {
      const f = await fixture(t, stage);
      if (state === 'journal-without-seal') await populate(f, stage);
      else {
        const lease = await f.store.claim(request(stage));
        if (state === 'attempt-without-journal') {
          const claim = JSON.parse(await readFile(join((await paths(f, stage)).segment, 'claim.json')));
          await lease.persistAttempt({ ...claim, format: 'dao-budget-sc10-case-attempt-v1',
            attemptPopulated: true, signAttempted: false, submitAttempted: false });
        }
        if (state === 'missing-descriptor') await rm(join((await paths(f, stage)).campaign, 'campaign.json'));
      }
      const before = await retainedTree(f.options.ledgerDirectory);
      for (const patch of changes) {
        const candidate = createStore(stage, { ...f.options, ...patch });
        await assert.rejects(candidate.readHistory(), HOLD, state);
        await assert.rejects(candidate.claim(request(stage)), HOLD, state);
      }
      assert.deepEqual(await retainedTree(f.options.ledgerDirectory), before, state);
    }
  });

  test(`${stage}: a sealed UNKNOWN tail remains inspection-only and cannot be dropped or rebound`, async t => {
    const f = await fixture(t, stage), { lease } = await populate(f, stage, { records: [{ status: 'UNKNOWN' }] });
    await lease.finish();
    const history = await f.store.readHistory(), before = await retainedTree(f.options.ledgerDirectory);
    assert.equal(JSON.parse(history[0].journalBytes).records[0].status, 'UNKNOWN');
    for (const patch of changes) {
      const candidate = createStore(stage, { ...f.options, ...patch });
      if (Object.keys(patch).length) await assert.rejects(candidate.readHistory(), HOLD);
      await assert.rejects(candidate.claim(request(stage, history, 1)), HOLD);
      await assert.rejects(candidate.claim(request(stage)), HOLD);
    }
    assert.deepEqual(await retainedTree(f.options.ledgerDirectory), before);
  });

  test(`${stage}: old whole-stage fences reject changed identities without adopting a continuation`, async t => {
    const f = await fixture(t, stage);
    const reservation = await createSyntheticCaseReservations({ ...f.options, stage, journalPath: join(f.directory, 'unused-journal.json') });
    await reservation.reserveAttempt();
    const before = await retainedTree(f.options.ledgerDirectory);
    for (const patch of [...changes, { caseId: 'synthetic-other-case' },
      { deployer: '0x2000000000000000000000000000000000000002' }]) {
      const candidate = createStore(stage, { ...f.options, ...patch });
      await assert.rejects(candidate.readHistory(), HOLD);
      await assert.rejects(candidate.claim(request(stage)), HOLD);
    }
    assert.deepEqual(await retainedTree(f.options.ledgerDirectory), before);
  });
}

test('funding requires its retained attempt; bootstrap optional attempt does not permit prerequisite rebinding', async t => {
  const funding = await fixture(t, 'FUNDING'), missing = await populate(funding, 'FUNDING', { attempt: false });
  await assert.rejects(missing.lease.finish(), { code: 'FUNDING_CONTINUATION_HOLD' });
  await assert.rejects(createStore('FUNDING', funding.options).readHistory(), { code: 'FUNDING_CONTINUATION_HOLD' });
  const beforeFunding = await retainedTree(funding.options.ledgerDirectory);
  await assert.rejects(createStore('FUNDING', { ...funding.options, profileSha256: syntheticNewProfile }).claim(request('FUNDING')),
    { code: 'FUNDING_CONTINUATION_HOLD' });
  assert.deepEqual(await retainedTree(funding.options.ledgerDirectory), beforeFunding);

  const bootstrap = await fixture(t, 'BOOTSTRAP'), optional = await populate(bootstrap, 'BOOTSTRAP', { attempt: false });
  const seal = await optional.lease.finish();
  assert.equal(seal.attemptSha256, null);
  const history = await bootstrap.store.readHistory(), beforeBootstrap = await retainedTree(bootstrap.options.ledgerDirectory);
  assert.equal(history[0].seal.attemptSha256, null);
  const candidate = createStore('BOOTSTRAP', { ...bootstrap.options, fundingJournalSha256: sha('different prerequisite') });
  await assert.rejects(candidate.readHistory(), { code: 'BOOTSTRAP_CONTINUATION_HOLD' });
  await assert.rejects(candidate.claim(request('BOOTSTRAP', history)), { code: 'BOOTSTRAP_CONTINUATION_HOLD' });
  assert.deepEqual(await retainedTree(bootstrap.options.ledgerDirectory), beforeBootstrap);
});
