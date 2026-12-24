import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, open, readFile, realpath, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const markerName = '.option-b-provider-debt';
const evidenceFormat = 'sc10-option-b-provider-recovery-evidence-v1';
const reportFormat = 'sc10-option-b-provider-recovery-v1';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function writeExclusive(path, bytes) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); }
  finally { await handle.close(); }
}

async function syncDirectory(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); }
  finally { await handle.close(); }
}

export async function recoverProviderMarker(directory, evidencePath, now = Date.now) {
  const canonical = await realpath(directory);
  assert.equal(canonical, resolve(directory), 'PROVIDER_DIRECTORY');
  const markerPath = join(canonical, markerName);
  const evidenceBytes = await readFile(evidencePath);
  const evidence = JSON.parse(evidenceBytes);
  assert.equal(evidence.format, evidenceFormat, 'RECOVERY_EVIDENCE_FORMAT');
  const marker = await lstat(markerPath);
  assert.ok(marker.isFile() && !marker.isSymbolicLink() && marker.nlink === 1, 'PROVIDER_MARKER');
  assert.equal(marker.uid, process.getuid(), 'PROVIDER_MARKER_OWNER');
  assert.equal(marker.size, 0, 'PROVIDER_MARKER_CONTENT');
  const markerBytes = await readFile(markerPath);
  const markerStat = { dev: String(marker.dev), ino: String(marker.ino), size: marker.size, sha256: hash(markerBytes) };
  for (const [key, value] of Object.entries({ directory: canonical, markerPath, ...markerStat }))
    assert.equal(evidence[key], value, `RECOVERY_BINDING_${key.toUpperCase()}`);
  assert.equal(evidence.ownerProcessAbsent, true, 'OWNER_PROCESS_PRESENT');
  assert.equal(evidence.outstandingRpcRequests, 0, 'OUTSTANDING_RPC');
  assert.equal(evidence.ambiguousDispatch, false, 'AMBIGUOUS_DISPATCH');
  const graceful = evidence.providerDebt === 'SETTLED' && evidence.closeStatus === 'QUARANTINED_ZERO_DEBT';
  const crashed = evidence.providerDebt === 'SETTLED_BY_EXTERNAL_RECONCILIATION'
    && evidence.recoveryMode === 'CRASHED_SESSION_EXTERNAL_RECONCILIATION'
    && evidence.providerSettlement?.status === 'SETTLED'
    && Number.isSafeInteger(evidence.providerSettlement.waitedMs)
    && evidence.providerSettlement.waitedMs >= 12500
    && /^[0-9a-f]{64}$/.test(evidence.providerSettlement.evidenceSha256)
    && evidence.quotaDebtCleared === true
    && /^[0-9a-f]{64}$/.test(evidence.quotaEvidenceSha256)
    && evidence.chainReconciliation?.status === 'PASS'
    && evidence.chainReconciliation.chainId === '11155111'
    && evidence.chainReconciliation.ambiguousDispatch === false
    && /^[0-9a-f]{64}$/.test(evidence.chainReconciliation.evidenceSha256);
  assert.ok(graceful || crashed, 'PROVIDER_DEBT_UNRESOLVED');

  const suffix = `${now()}-${markerStat.ino}`;
  const archivePath = join(canonical, `${markerName}.recovered-${suffix}`);
  const reportPath = join(canonical, `.option-b-provider-recovery-${suffix}.json`);
  const report = {
    format: reportFormat, disposition: 'STALE_MARKER_RECOVERED',
    recoveryMode: evidence.recoveryMode ?? 'GRACEFUL_CLOSE_EVIDENCE',
    providerDebt: evidence.providerDebt, recoveredAt: new Date(now()).toISOString(),
    directory: canonical, marker: markerStat, evidenceSha256: hash(evidenceBytes), evidencePath,
    archivePath, activeMarkerRemoved: true,
  };
  await writeExclusive(reportPath, Buffer.from(JSON.stringify(report) + '\n'));
  await rename(markerPath, archivePath);
  await syncDirectory(canonical);
  return { ...report, reportPath };
}