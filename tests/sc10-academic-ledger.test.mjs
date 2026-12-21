import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { appendFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { openLedger } from './helpers/sc10-academic-ledger.mjs';

const binding = { chainId: '11155111', caseId: 'synthetic', profileSha256: sha256('profile'), source: SOURCE,
  genesis: { number: '0x0', hash: `0x${sha256('genesis')}` } };
const approved = { index: 0, phase: 'APPROVED', intentSha256: sha256('fund A'), intent: { role: 'A' } };
const signed = { index: 0, phase: 'SIGNED', transactionHash: `0x${sha256('signed A')}` };
const confirmed = { ...signed, phase: 'CONFIRMED', receipt: { status: '0x1', transactionHash: signed.transactionHash },
  anchor: { number: '0x5', hash: `0x${sha256('block 5')}` } };
const next = { index: 1, phase: 'APPROVED', intentSha256: sha256('fund B') };

async function pathFor(t) {
  const root = await mkdtemp(join(tmpdir(), 'sc10-academic-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return join(root, 'ledger');
}

test('process loss after SIGNED permits only confirmation of that hash, then the next approval', async t => {
  const directory = await pathFor(t);
  const module = new URL('./helpers/sc10-academic-ledger.mjs', import.meta.url);
  const writer = `import { openLedger } from ${JSON.stringify(module.href)};
    const [directory, binding, approved, signed] = JSON.parse(process.argv[1]);
    const ledger = await openLedger(directory, binding, null);
    await ledger.append(approved);
    await ledger.append(signed);
    process.stdout.write(ledger.seal);`;
  const { stdout: pin } = await promisify(execFile)(process.execPath,
    ['--input-type=module', '-e', writer, JSON.stringify([directory, binding, approved, signed])]);
  const ledger = await openLedger(directory, binding, pin);
  assert.deepEqual(ledger.entries, [approved, signed]);
  for (const invalid of [approved, next, signed, { ...confirmed, index: 1 }]) {
    await assert.rejects(ledger.append(invalid), /LEDGER_SEQUENCE/);
  }
  const other = `0x${sha256('other')}`;
  for (const invalid of [{ ...confirmed, transactionHash: other }, { ...confirmed, receipt: { transactionHash: other } },
    { ...confirmed, anchor: null }, { ...confirmed, receipt: null }]) {
    await assert.rejects(ledger.append(invalid), /LEDGER_CONFIRMATION/);
  }
  await ledger.append(confirmed);
  await assert.rejects(openLedger(directory, binding, pin), /CHECKPOINT_SEAL/);
  const recovered = await openLedger(directory, binding, ledger.seal);
  await recovered.append(next);
  await assert.rejects(recovered.append({ ...signed, index: 1 }), /LEDGER_REPLAY/);
  assert.deepEqual((await openLedger(directory, binding, recovered.seal)).entries, [approved, signed, confirmed, next]);
});

test('creation is exclusive; reopening requires both an external pin and the original binding', async t => {
  const directory = await pathFor(t);
  const ledger = await openLedger(directory, binding, null);
  await assert.rejects(openLedger(directory, binding, null), /LEDGER_EXISTS/);
  await assert.rejects(openLedger(directory, binding), /LEDGER_SEAL/);
  await assert.rejects(openLedger(directory, binding, sha256('wrong pin')), /CHECKPOINT_SEAL/);
  for (const key of Object.keys(binding)) {
    await assert.rejects(openLedger(directory, { ...binding, [key]: 'changed' }, ledger.seal), /LEDGER_BINDING/);
  }
  assert.deepEqual((await openLedger(directory, binding, ledger.seal)).entries, []);
});

test('only complete public JSON is committed; caller mutations and overlapping writes cannot change it', async t => {
  const directory = await pathFor(t);
  const ledger = await openLedger(directory, binding, null);
  await assert.rejects(ledger.append(signed), /LEDGER_SEQUENCE/);
  await assert.rejects(ledger.append({ ...approved, intentSha256: 'A'.repeat(64) }), /LEDGER_INTENT/);
  await assert.rejects(ledger.append({ ...approved, missing: undefined }), /LEDGER_JSON/);
  const input = structuredClone(approved);
  const write = ledger.append(input);
  input.intent.role = 'B';
  await Promise.all([write, assert.rejects(ledger.append(signed), /LEDGER_BUSY/)]);
  const view = ledger.entries;
  assert.throws(() => { view[0].intent.role = 'B'; }, TypeError);
  view.pop();
  assert.deepEqual(ledger.entries, [approved]);
  await assert.rejects(ledger.append({ ...signed, transactionHash: '0x1234' }), /LEDGER_TRANSACTION/);
  await assert.rejects(ledger.append({ ...signed, trace: [{ rawTransaction: '0x1234' }] }), /LEDGER_PRIVATE_FIELD/);
  const restarted = await openLedger(directory, binding, ledger.seal);
  await restarted.append(signed);
  assert.deepEqual(restarted.entries, [approved, signed]);
});

test('competing writers get one durable successor and the stale handle cannot overwrite it', async t => {
  const directory = await pathFor(t);
  const first = await openLedger(directory, binding, null);
  const writers = [first, await openLedger(directory, binding, first.seal)];
  const attempts = [approved, { ...approved, intentSha256: sha256('different') }];
  const results = await Promise.allSettled(writers.map((ledger, i) => ledger.append(attempts[i])));
  assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  const winner = results.findIndex(r => r.status === 'fulfilled');
  await assert.rejects(writers[1 - winner].append(attempts[1 - winner]), /LEDGER_STALE/);
  const recovered = await openLedger(directory, binding, writers[winner].seal);
  assert.deepEqual(recovered.entries, [attempts[winner]]);
});

test('changing even whitespace in a predecessor blocks restart and active extension', async t => {
  const directory = await pathFor(t);
  const ledger = await openLedger(directory, binding, null);
  await ledger.append(approved);
  await ledger.append(signed);
  const predecessor = (await readdir(directory)).sort().at(-2);
  await appendFile(join(directory, predecessor), '\n');
  await assert.rejects(openLedger(directory, binding, ledger.seal), /CHECKPOINT_SEAL/);
  await assert.rejects(ledger.append(confirmed), /LEDGER_DRIFT/);
});

test('a malformed, missing or torn tail never falls back to the last intact approval', async t => {
  const directory = await pathFor(t);
  const ledger = await openLedger(directory, binding, null);
  await ledger.append(approved);
  const olderPin = ledger.seal;
  await ledger.append(signed);
  const tail = join(directory, (await readdir(directory)).sort().at(-1));
  const invalid = (await readFile(tail, 'utf8')).replace('"SIGNED"', '"APPROVED"');
  await writeFile(tail, invalid);
  await assert.rejects(openLedger(directory, binding, sha256(invalid)), /LEDGER_SEQUENCE/);
  await rm(tail);
  await assert.rejects(openLedger(directory, binding, ledger.seal), /CHECKPOINT_SEAL/);
  await assert.rejects(ledger.append(confirmed), /LEDGER_STALE/);
  await writeFile(tail, '{');
  for (const pin of [ledger.seal, olderPin]) {
    await assert.rejects(openLedger(directory, binding, pin), /CHECKPOINT_SEAL/);
  }
});
