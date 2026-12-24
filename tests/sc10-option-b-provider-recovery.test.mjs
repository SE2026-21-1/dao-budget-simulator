import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { recoverProviderMarker } from '../scripts/sc10_option_b_provider_recovery.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-provider-recovery-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const markerPath = join(directory, '.option-b-provider-debt');
  await writeFile(markerPath, Buffer.alloc(0), { mode: 0o600 });
  const marker = await stat(markerPath);
  const evidencePath = join(directory, 'recovery-evidence.json');
  const evidence = {
    format: 'sc10-option-b-provider-recovery-evidence-v1', directory, markerPath,
    dev: String(marker.dev), ino: String(marker.ino), size: 0, sha256: sha(Buffer.alloc(0)),
    ownerProcessAbsent: true, outstandingRpcRequests: 0, ambiguousDispatch: false,
    providerDebt: 'SETTLED', closeStatus: 'QUARANTINED_ZERO_DEBT',
  };
  await writeFile(evidencePath, JSON.stringify(evidence));
  return { directory, markerPath, evidencePath };
}

test('recovery archives a settled stale marker and preserves evidence', async t => {
  const f = await fixture(t);
  const result = await recoverProviderMarker(f.directory, f.evidencePath, () => 1234567890);
  assert.equal(result.disposition, 'STALE_MARKER_RECOVERED');
  await assert.rejects(stat(f.markerPath), { code: 'ENOENT' });
  assert.equal((await readFile(result.archivePath)).length, 0);
  assert.match((await readFile(result.reportPath, 'utf8')), /STALE_MARKER_RECOVERED/);
});

test('recovery refuses unknown debt without changing the marker', async t => {
  const f = await fixture(t);
  const evidence = JSON.parse(await readFile(f.evidencePath, 'utf8'));
  evidence.providerDebt = 'UNKNOWN';
  await writeFile(f.evidencePath, JSON.stringify(evidence));
  await assert.rejects(recoverProviderMarker(f.directory, f.evidencePath), /PROVIDER_DEBT_UNRESOLVED/);
  assert.equal((await stat(f.markerPath)).size, 0);
});
