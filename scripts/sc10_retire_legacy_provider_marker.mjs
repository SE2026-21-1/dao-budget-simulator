#!/usr/bin/env node
import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, open, readFile, realpath, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const markerName = '.option-b-provider-debt';
const format = 'sc10-legacy-provider-retirement-evidence-v1';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function writeNew(path, bytes) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
}
async function syncDirectory(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}
export async function retireLegacyProviderMarker(directory, evidencePath, now = Date.now) {
  const canonical = await realpath(directory);
  assert.equal(canonical, resolve(directory), 'PROVIDER_DIRECTORY');
  const markerPath = join(canonical, markerName), evidenceBytes = await readFile(evidencePath);
  const evidence = JSON.parse(evidenceBytes);
  assert.equal(evidence.format, format, 'RETIREMENT_EVIDENCE_FORMAT');
  const marker = await lstat(markerPath);
  assert.ok(marker.isFile() && !marker.isSymbolicLink() && marker.nlink === 1, 'PROVIDER_MARKER');
  assert.equal(marker.uid, process.getuid(), 'PROVIDER_MARKER_OWNER');
  const markerBytes = await readFile(markerPath);
  const actual = { directory: canonical, markerPath, dev: String(marker.dev), ino: String(marker.ino), size: marker.size, sha256: hash(markerBytes) };
  for (const [key, value] of Object.entries(actual)) assert.equal(evidence[key], value, `RETIREMENT_BINDING_${key.toUpperCase()}`);
  assert.equal(evidence.ownerProcessAbsent, true, 'OWNER_PROCESS_PRESENT');
  assert.equal(evidence.ambiguousDispatch, false, 'AMBIGUOUS_DISPATCH');
  assert.equal(evidence.executionReconciliation, 'PASS', 'EXECUTION_RECONCILIATION');
  assert.equal(evidence.providerQuotaStatus, 'CURRENT_SESSION_READY', 'PROVIDER_QUOTA_NOT_READY');
  const suffix = `${now()}-${actual.ino}`;
  const archivePath = join(canonical, `${markerName}.legacy-retired-${suffix}`);
  const reportPath = join(canonical, `.option-b-provider-retirement-${suffix}.json`);
  const report = { format: 'sc10-legacy-provider-retirement-v1', disposition: 'LEGACY_AUTHORITY_RETIRED',
    providerDebt: 'UNKNOWN_RETIRED', retiredAt: new Date(now()).toISOString(), marker: actual,
    evidenceSha256: hash(evidenceBytes), evidencePath, archivePath, activeMarkerRemoved: true };
  await writeNew(reportPath, Buffer.from(JSON.stringify(report) + '\n'));
  await rename(markerPath, archivePath);
  await syncDirectory(canonical);
  return { ...report, reportPath };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    assert.equal(args.length, 4, 'Usage: node scripts/sc10_retire_legacy_provider_marker.mjs --directory DIR --evidence FILE');
    assert.equal(args[0], '--directory'); assert.equal(args[2], '--evidence');
    console.log(JSON.stringify(await retireLegacyProviderMarker(args[1], args[3]), null, 2));
  } catch (error) { console.error(JSON.stringify({ status: 'HOLD', code: error.message })); process.exitCode = 1; }
}
