// A new process gets only public pins, paths and the owned read-only loopback proxy.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRpc } from '../../scripts/governance_local.mjs';
import { bounded } from '../../scripts/sc10_bootstrap_schedule.mjs';
import { rehearsalPin } from './sc10-option-c-pin.mjs';
import { SOURCE, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { createSyntheticBootstrapContinuationStore } from '../../scripts/sc10_case_journal.mjs';
import { exportCheckpoint, sealBootstrap } from '../../scripts/sc10_checkpoint.mjs';

process.once('message', async ({ directory, url, pins, approved, root }) => {
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const path = name => join(directory, name);
  assert.equal(pins.helperSha, await rehearsalPin(), 'REHEARSAL_PIN');
  const input = { ...pins, schedule: bounded, profileBytes: await readFile(path('synthetic-profile.json')),
    accountsBytes: await readFile(path('synthetic-accounts.json')), fundingJournalBytes: await readFile(path('funding.json')) };
  const context = validateCaseProfile(input);
  const store = await createSyntheticBootstrapContinuationStore({ schedule: bounded, r2: pins.r2, ledgerDirectory: path('option-bootstrap/ledger'),
    caseId: context.profile.caseId, profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
    deploymentSource: SOURCE, helperSha: pins.helperSha, deployer: context.accounts.deployer, campaignId: pins.campaignId,
    fundingJournalSha256: pins.approvedFundingJournalSha256,
    inputPaths: ['synthetic-profile.json', 'synthetic-accounts.json', 'synthetic-basis.json'].map(path) });
  const read = createRpc(url);
  let requests = 0, waves = 0, pending = 0;
  const rpc = async (method, params) => {
    if (!pending++) waves++;
    requests++;
    try { return await read(method, params); } finally { pending--; }
  };
  const options = { ...input, store, rpc, root };
  const file = path('bootstrap-checkpoint.json');
  const start = performance.now();
  const result = approved === undefined ? await sealBootstrap(options, file)
    : await exportCheckpoint({ ...options, output: path('local-only-bundle') }, file, approved);
  if (approved === undefined) setInterval(() => {}, 60000); // writer must be killed, not gracefully closed
  process.send({ result, requests, waves, verificationMs: performance.now() - start });
});
