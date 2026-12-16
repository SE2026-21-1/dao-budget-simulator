import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { link, lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { exportCaseBootstrapManifest } from './sc10_case_bootstrap.mjs';
import { outputNew } from './sc10_case_cli.mjs';
import { CASE_ATTEMPT_LEDGER_DIRECTORY } from './sc10_case_journal.mjs';
import { sha256 } from './sc10_case_profile.mjs';
import { copyPublicJsonBytes } from './sepolia_public_json.mjs';

const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
async function syncDirectory(path) {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}
async function outputParent(path) {
  assert.ok(isAbsolute(path) && resolve(path) === path, 'Canonical absolute output directory required');
  assert.ok(path !== CASE_ATTEMPT_LEDGER_DIRECTORY && !path.startsWith(CASE_ATTEMPT_LEDGER_DIRECTORY + '/'), 'Output cannot modify retained history');
  let current = parse(path).root;
  for (const part of dirname(path).slice(current.length).split('/').filter(Boolean)) {
    current = join(current, part);
    const info = await lstat(current);
    assert.ok(info.isDirectory() && !info.isSymbolicLink(), 'Unsafe output parent');
    assert.ok(info.uid === 0 || info.uid === process.getuid(), 'Unsafe output parent owner');
    assert.ok((info.mode & 0o022) === 0 || (info.uid === 0 && (info.mode & 0o1000) !== 0), 'Unsafe output parent permissions');
  }
  assert.equal(await realpath(dirname(path)), dirname(path), 'Output parent alias');
}

/** New bundle only. complete.json is the sole commit point; preserve all failure output. */
export async function exportBootstrapManifest(options) {
  const output = options.output;
  const own = { ...options, profileBytes: copyPublicJsonBytes(options.profileBytes), accountsBytes: copyPublicJsonBytes(options.accountsBytes),
    fundingJournalBytes: copyPublicJsonBytes(options.fundingJournalBytes),
    store: { readHistory: options.store.readHistory.bind(options.store) } };
  await outputParent(output);
  try {
    await lstat(output);
    throw new Error('Manifest output already exists');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const result = await exportCaseBootstrapManifest(own);
  await outputParent(output);
  await mkdir(output, { mode: 0o700 }); // Exclusive: existing files, directories and symlinks all refuse.
  await syncDirectory(dirname(output));
  await mkdir(join(output, 'abi'), { mode: 0o700 });
  await syncDirectory(output);
  const outputs = {};
  const put = async (name, bytes) => {
    await outputNew(join(output, name), bytes);
    outputs[name] = { sha256: sha256(bytes), bytes: bytes.length };
  };
  for (const [key, abi] of Object.entries(result.abis)) {
    // Exact original digest representation, with no reformatting or ABI filtering.
    const bytes = Buffer.from(JSON.stringify(abi));
    assert.equal(sha256(bytes), result.manifest.provenance.artifacts[key].abiSha256, `${key}: ABI output digest differs`);
    await put(`abi/${key}.json`, bytes);
  }
  await put('proof.json', encode(result.reconciliation));
  await put('manifest.json', encode(result.manifest));
  const provenance = { format: 'dao-budget-sc10-manifest-export-v1', ...result.bindings,
    canSign: false, canSend: false, canResume: false,
    sourceAudit: { height: result.manifest.roleCheck.height, blockHash: result.manifest.roleCheck.blockHash,
      timestamp: result.manifest.roleCheck.timestamp, tipCheck: result.manifest.roleCheck.tipCheck },
    adapterAnchor: result.reconciliation.proof.bootstrapProof.anchor,
    outputs, completion: 'Accept this bundle only with complete.json and matching byte digests. No DB, serving, demo or release acceptance.' };
  const provenanceBytes = encode(provenance);
  await put('provenance.json', provenanceBytes);
  // A synced temporary inode is linked atomically and exclusively, then the
  // directory is synced. A crash cannot expose a partially written commit marker.
  await outputNew(join(output, '.complete.pending'), encode({ format: 'dao-budget-sc10-manifest-export-complete-v1',
    status: 'COMPLETE', provenanceSha256: sha256(provenanceBytes), outputs }));
  await link(join(output, '.complete.pending'), join(output, 'complete.json'));
  await syncDirectory(output);
  await unlink(join(output, '.complete.pending'));
  await syncDirectory(output);
  return Object.freeze({ status: 'EXPORTED_DEPLOYED_K2', output, manifestSha256: outputs['manifest.json'].sha256,
    provenanceSha256: sha256(provenanceBytes), canSign: false, canSend: false, canResume: false });
}
