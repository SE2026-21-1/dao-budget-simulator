import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { id } from 'ethers';
import { validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { exportDeployment, verifyDisposableExport } from '../scripts/sc10_option_b_export.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';

// Deliberately incomplete offline evidence. No synthetic receipt or approval is
// promoted to live evidence, even if a caller supplies a fresh-looking case ID.
const caseId = 'sc10-fresh-e0d330cd-53eb-4eb3-aa03-d27c8d5c2892';
const { options } = fundingFixture(2, undefined, { caseId });
const context = validateCaseProfile(options);
const records = [...context.profile.funding, ...context.profile.bootstrap].map(op =>
  ({ operationId: op.id, status: 'CONFIRMED_K2', transactionHash: id(op.id) }));
const base = { context, records, proof: {}, seal: 'b'.repeat(64), rpc: () => assert.fail('unverified exporter reached RPC') };

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-b-export-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'profile.json'), options.profileBytes);
  await writeFile(join(directory, 'accounts.json'), options.accountsBytes);
  await mkdir(join(directory, 'option-b-ledger'), { mode: 0o700 });
  const binding = { mode: 'SEPOLIA', profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
    helperSha: options.helperSha, campaignId: `option-b-${caseId}`, cap: context.profile.policy.feeCapWei,
    creates: context.profile.creates.map(c => c.address) };
  const slot = join(directory, 'option-b-ledger', '0');
  await writeFile(slot, JSON.stringify(binding));
  return { directory, binding, slot };
}

test('deployment export refuses disposable case identity, other custody and unconfirmed or reused setup rows', async () => {
  const profile = context.profile;
  const altered = changes => ({ ...context, profile: { ...profile, ...changes } });
  const disposable = altered({ caseId: `sc10-synthetic-owned-fork-${context.accounts.deployer.slice(2).toLowerCase()}` });
  await assert.rejects(exportDeployment({ ...base, context: disposable, fixture: true }), /FRESH_CASE_REQUIRED/);
  await assert.rejects(verifyDisposableExport(base), /DISPOSABLE_CASE_REQUIRED/);
  await assert.rejects(exportDeployment({ ...base, context: altered({ owner: 'DISPOSABLE_REVIEWER' }) }), /TV4_OWNER_REQUIRED/);
  await assert.rejects(exportDeployment({ ...base, records: records.slice(6) }), /INCOMPLETE_SETUP/);
  await assert.rejects(exportDeployment({ ...base, records: [{ ...records[0], status: 'SUBMITTED' }, ...records.slice(1)] }), /UNRESOLVED_SETUP/);
  await assert.rejects(exportDeployment({ ...base, records: [records.at(-1), ...records.slice(1)] }), /DUPLICATE_SETUP/);
  await assert.rejects(exportDeployment({ ...base, seal: `0x${base.seal}` }), /LEDGER_SEAL/);
});

test('a claimed setup pin cannot replace retained history, the account pin, or the live domain', async t => {
  const { directory, binding, slot } = await fixture(t);
  const run = () => exportDeployment({ ...base, directory });
  await assert.rejects(run(), /STALE_OR_AMBIGUOUS_TAIL/);
  for (const [changes, error] of [
    [{ mode: undefined }, /LIVE_LEDGER_REQUIRED/],
    [{ localGenesis: id('disposable') }, /LIVE_LEDGER_REQUIRED/],
    [{ campaignId: 'another-case' }, /CAMPAIGN_BINDING/],
    [{ accountsSha256: 'c'.repeat(64) }, /LEDGER_ACCOUNTS/],
    [{ profileSha256: 'd'.repeat(64) }, /LEDGER_PROFILE/],
  ]) {
    await writeFile(slot, JSON.stringify({ ...binding, ...changes }));
    await assert.rejects(run(), error);
  }
  await writeFile(slot, JSON.stringify(binding));
  await writeFile(join(directory, 'accounts.json'), Buffer.concat([options.accountsBytes, Buffer.from('\n')]));
  await assert.rejects(run(), { code: 'INVALID_CASE_PROFILE' });
  assert.deepEqual((await readdir(directory)).sort(), ['accounts.json', 'option-b-ledger', 'profile.json']);
});

test('an aliased case cannot publish over another case or change its marker', async t => {
  const { directory } = await fixture(t);
  const path = join(directory, 'deployment-bundle');
  await mkdir(path);
  const marker = join(path, 'complete.json');
  await writeFile(marker, 'previous');
  const alias = join(directory, 'alias');
  await symlink(directory, alias);
  await assert.rejects(exportDeployment({ ...base, directory: alias }), /UNSAFE_DIRECTORY/);
  assert.equal(await readFile(marker, 'utf8'), 'previous');
});
