import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { retireLegacyProviderMarker } from '../scripts/sc10_retire_legacy_provider_marker.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-legacy-retire-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const markerPath = join(directory, '.option-b-provider-debt'); await writeFile(markerPath, Buffer.alloc(0), { mode: 0o600 });
  const marker = await stat(markerPath), evidencePath = join(directory, 'evidence.json');
  await writeFile(evidencePath, JSON.stringify({ format: 'sc10-legacy-provider-retirement-evidence-v1', directory, markerPath,
    dev: String(marker.dev), ino: String(marker.ino), size: 0, sha256: sha(Buffer.alloc(0)), ownerProcessAbsent: true,
    ambiguousDispatch: false, executionReconciliation: 'PASS', providerQuotaStatus: 'CURRENT_SESSION_READY' }));
  return { directory, markerPath, evidencePath };
}
test('legacy marker retirement archives metadata and leaves M2 evidence untouched', async t => {
  const f = await fixture(t), result = await retireLegacyProviderMarker(f.directory, f.evidencePath, () => 123);
  assert.equal(result.disposition, 'LEGACY_AUTHORITY_RETIRED'); assert.equal(result.providerDebt, 'UNKNOWN_RETIRED');
  await assert.rejects(stat(f.markerPath), { code: 'ENOENT' }); assert.equal((await readFile(result.archivePath)).length, 0);
});
test('legacy retirement refuses missing current-state safety', async t => {
  const f = await fixture(t), evidence = JSON.parse(await readFile(f.evidencePath, 'utf8'));
  evidence.providerQuotaStatus = 'UNKNOWN'; await writeFile(f.evidencePath, JSON.stringify(evidence));
  await assert.rejects(retireLegacyProviderMarker(f.directory, f.evidencePath), /PROVIDER_QUOTA_NOT_READY/);
  assert.equal((await stat(f.markerPath)).size, 0);
});
