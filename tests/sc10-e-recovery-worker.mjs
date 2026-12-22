// IPC only. No wallet, serialized transaction, endpoint or send capability.
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readPublic } from '../scripts/sc10_case_cli.mjs';
import { validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';
import { createState } from './helpers/sc10-academic-state.mjs';
import { loadPinnedCaseSource } from './helpers/sc10-case-fork.mjs';
import { createWitness, recover } from './helpers/sc10-e-recovery.mjs';

const [mode, root] = process.argv.slice(2);
assert.ok(process.send && process.env.SC10_OPTION_C_LOCAL === '1');
const binding = JSON.parse(await readPublic(join(root, 'binding.json')));
const directory = join(root, 'witness');
if (mode === 'writer') {
  const ledger = await openLedger(join(root, 'sequential-ledger'), binding, null);
  const witness = await createWitness(directory, binding);
  let publishAudit;
  async function record(event, interrupt, timing) {
    let proof;
    if (event === 'START' || event === 'CONFIRMED') {
      const pending = Promise.withResolvers();
      publishAudit = pending.resolve;
      process.send({ auditSeal: ledger.seal });
      proof = await pending.promise;
    }
    const pin = await witness.record(ledger, event, interrupt, proof, timing);
    process.send({ pin, seal: ledger.seal });
  }
  process.on('message', async ({ row, gap, proof, timing }) => {
    if (proof) return publishAudit(proof);
    if (row) await ledger.append(row);
    if (gap === 'ledger') process.send({ gap });
    else if (gap === 'witness') {
      assert.equal(row, undefined);
      await record('DISPATCHING', () => new Promise(() => process.send({ gap })), timing);
    } else await record(row?.phase ?? 'DISPATCHING', undefined, timing);
  });
  await record('START');
} else {
  assert.equal(mode, 'reader');
  const context = validateCaseProfile({ profileBytes: await readPublic(join(root, 'synthetic-profile.json')),
    accountsBytes: await readPublic(join(root, 'synthetic-accounts.json')),
    approvedAccountsSha256: binding.accountsSha256, approvedProfileSha256: binding.profileSha256 });
  const state = await createState(context.profile, await loadPinnedCaseSource());
  const pending = new Map();
  let next = 0;
  process.on('message', ({ id, value }) => {
    pending.get(id)(value);
    pending.delete(id);
  });
  const rpc = (method, params) => new Promise(resolve => {
    const id = next++;
    pending.set(id, resolve);
    process.send({ id, method, params });
  });
  const archive = `${root}.review`;
  const expectedPin = (await readPublic(join(archive, String((await readdir(archive)).length)))).toString();
  const result = await recover(directory, { binding, context, state, rpc, expectedPin });
  process.send({ result });
  process.disconnect();
}
