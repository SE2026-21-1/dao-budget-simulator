// Synthetic funding + bootstrap only. The caller retains the latest seal off-ledger.
import assert from 'node:assert/strict';
import { mkdir, open, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readPublic } from '../../scripts/sc10_case_cli.mjs';
import { sha256 } from '../../scripts/sc10_case_profile.mjs';
import { loadCheckpoint, persistCheckpoint } from '../../scripts/sc10_checkpoint.mjs';

const phases = ['APPROVED', 'SIGNED', 'CONFIRMED'];
const maxEntries = (6 + 17) * phases.length;
const digest = /^[a-f0-9]{64}$/;
const privateField = /^(?:password|privatekey|mnemonic|seed|keystore|(?:signed)?raw(?:tx|transaction)?|(?:signed|serialized)(?:tx|transaction)|serialized)$/i;

function freezePublic(value) {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      assert.ok(!privateField.test(key.replaceAll(/[-_]/g, '')), 'LEDGER_PRIVATE_FIELD');
      freezePublic(value[key]);
    }
    Object.freeze(value);
  }
  return value;
}

// Own the exact JSON snapshot before the first await. Never silently drop fields.
function snapshot(value) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'LEDGER_JSON');
  const copy = JSON.parse(JSON.stringify(value));
  assert.ok(isDeepStrictEqual(value, copy), 'LEDGER_JSON');
  return freezePublic(copy);
}

function checkEntry(entries, ordinal, row) {
  assert.ok(ordinal < maxEntries && row?.index === Math.floor(ordinal / phases.length) &&
    row.phase === phases[ordinal % phases.length], 'LEDGER_SEQUENCE');
  if (row.phase === 'APPROVED') {
    assert.match(row.intentSha256, digest, 'LEDGER_INTENT');
  } else if (row.phase === 'SIGNED') {
    assert.match(row.transactionHash, /^0x[0-9a-fA-F]{64}$/, 'LEDGER_TRANSACTION');
    for (let i = 1; i < ordinal; i += phases.length) {
      assert.notEqual(entries[i].transactionHash.toLowerCase(), row.transactionHash.toLowerCase(), 'LEDGER_REPLAY');
    }
  } else {
    assert.ok(row.transactionHash === entries[ordinal - 1].transactionHash &&
      row.receipt?.transactionHash === row.transactionHash && row.anchor != null, 'LEDGER_CONFIRMATION');
  }
}

async function prepare(directory) {
  try { await mkdir(directory, { mode: 0o700 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  assert.equal((await readdir(directory)).length, 0, 'LEDGER_EXISTS');
  const parent = await open(dirname(directory), 'r');
  try { await parent.sync(); } finally { await parent.close(); }
}

export async function openLedger(directory, binding, expectedSeal) {
  const root = resolve(directory);
  const file = ordinal => join(root, `${String(ordinal).padStart(2, '0')}.json`);
  const header = { format: 'sc10-academic-ledger-v1', binding: snapshot(binding) };
  const entries = [], seals = [];
  if (expectedSeal === null) {
    await prepare(root);
    seals.push(await persistCheckpoint(file(0), header));
  } else {
    assert.match(expectedSeal, digest, 'LEDGER_SEAL');
    const count = (await readdir(root)).length;
    assert.ok(count > 0 && count <= maxEntries + 1, 'LEDGER_LENGTH');
    // Authenticate backwards from the external pin, then replay forwards. No
    // scanning for an earlier good prefix if a write was torn or removed.
    seals[count - 1] = expectedSeal;
    for (let i = count - 1; i > 0; i--) {
      const { previous, payload } = await loadCheckpoint(file(i), seals[i]);
      seals[i - 1] = previous;
      entries[i - 1] = freezePublic(payload);
    }
    assert.deepEqual(await loadCheckpoint(file(0), seals[0]), header, 'LEDGER_BINDING');
    entries.forEach((row, i) => checkEntry(entries, i, row));
  }

  let writing = false;
  return Object.freeze({
    get seal() { return seals.at(-1); },
    sealAt(ordinal) { return seals[ordinal]; },
    get entries() { return entries.slice(); },
    async append(value) {
      assert.ok(!writing, 'LEDGER_BUSY');
      writing = true;
      try {
        const payload = snapshot(value);
        checkEntry(entries, entries.length, payload);
        assert.equal((await readdir(root)).length, seals.length, 'LEDGER_STALE');
        await Promise.all(seals.map(async (seal, i) => {
          assert.equal(sha256(await readPublic(file(i))), seal, 'LEDGER_DRIFT');
        }));
        // Exclusive creation at the same ordinal arbitrates concurrent writers.
        // Publish in memory only after both file and directory have been synced.
        const next = await persistCheckpoint(file(seals.length), { previous: seals.at(-1), payload });
        seals.push(next);
        entries.push(payload);
      } finally { writing = false; }
    },
  });
}
