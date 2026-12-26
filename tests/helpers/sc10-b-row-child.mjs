// Only the parent-owned Anvil transport is reachable; never load a URL.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { rehearseRow } from '../../scripts/sc10_option_b_cli.mjs';
import { validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { openProvider } from '../../scripts/sc10_option_b_provider.mjs';

assert.ok(process.send && process.env.SC10_OPTION_C_LOCAL === '1');
const [{ directory, binding, trust, pin, epoch }] = await once(process, 'message');
const original = validateCaseProfile({ profileBytes: await readFile(join(directory, 'synthetic-profile.json')),
  accountsBytes: await readFile(join(directory, 'synthetic-accounts.json')),
  approvedProfileSha256: binding.profileSha256, approvedAccountsSha256: binding.accountsSha256 });
const { profile } = original;
const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
const campaign = { binding, original, context: original, plan, directory, root: process.env.SC10_CASE_SOURCE_ROOT };
let serial = 0, elapsed = 0;
const pending = new Map();
process.on('message', ({ id, result, error }) => {
  const { resolve, reject } = pending.get(id);
  pending.delete(id);
  if (error) reject(new Error(error)); else resolve(result);
});
const request = (method, params) => new Promise((resolve, reject) => {
  const id = ++serial;
  pending.set(id, { resolve, reject });
  process.send({ id, method, params });
});
// Real IPC and receipts, virtual pacing only. The stress replay covers RTT.
const provider = await openProvider(directory, request, () => elapsed, async ms => { elapsed += ms; });
let result;
try {
  result = await rehearseRow(campaign, trust, pin, provider, () => Date.now() + epoch);
  assert.equal(pending.size, 0);
} finally { await provider.close(); }
process.send({ completed: result, pacingMs: elapsed });
process.disconnect();
