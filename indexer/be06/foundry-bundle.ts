import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { IndexerError } from '../errors.js';
import {
  BUNDLE_ABI_NAMES,
  FOUNDRY_BUNDLE_COMPLETE_FORMAT,
  FOUNDRY_BUNDLE_COMPLETION,
  FOUNDRY_BUNDLE_FORMAT,
  SEPOLIA_GENESIS_HASH,
  readVerifiedManifestBundle,
} from './bundle.js';

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const encode = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

function fail(message: string): never {
  throw new IndexerError('BE06_BUNDLE_INVALID', message);
}

async function syncDirectory(dirPath: string): Promise<void> {
  const handle = await open(dirPath, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}

async function validateOutputParent(outputDir: string): Promise<void> {
  if (!isAbsolute(outputDir) || resolve(outputDir) !== outputDir) {
    fail('Canonical absolute output bundle directory is required.');
  }
  const parent = dirname(outputDir);
  if (await realpath(parent) !== parent) {
    fail('Output bundle parent must not traverse symlinks.');
  }
  let current = parse(outputDir).root;
  for (const part of parent.slice(current.length).split('/').filter(Boolean)) {
    current = join(current, part);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink()) fail('Unsafe bundle output ancestor.');
  }
}

export interface PackageFoundryBundleOptions {
  manifestPath: string;
  outputDir: string;
  expectedSourceCommit: string;
  expectedManifestSha256: string;
  exporterSourceCommit?: string;
}

export interface PackagedFoundryBundleSummary {
  format: typeof FOUNDRY_BUNDLE_FORMAT;
  outputDir: string;
  sourceCommit: string;
  exporterSourceCommit: string;
  manifestSha256: string;
  packagedProvenanceSha256: string;
  independentTrustAnchor: 'expectedManifestSha256';
  approvalStatus: 'UNAPPROVED_LOCAL_PACKAGING_ONLY_INSPECT_PROVENANCE_BEFORE_PINNING';
  auditHeight: string;
  tipHeight: string;
  receipts: number;
}

/** Package a TV4 Foundry DEPLOYED_K2 Sepolia manifest into a Linux-safe,
 * content-addressed BE06 verified bundle and immediately self-verify intake.
 * Requires an independently published expectedManifestSha256. The locally
 * produced packagedProvenanceSha256 is NOT itself an independent approval
 * until the reviewer inspects provenance.json and explicitly pins it. */
export async function packageFoundryManifestBundle(
  options: PackageFoundryBundleOptions,
): Promise<PackagedFoundryBundleSummary> {
  if (process.platform !== 'linux') {
    fail('Foundry BE06 bundle packaging requires Linux safe directory handling.');
  }
  const expectedSource = options.expectedSourceCommit.toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(expectedSource)) {
    fail('expectedSourceCommit must be a 40-hex lowercase commit SHA.');
  }
  if (!/^[0-9a-f]{64}$/.test(options.expectedManifestSha256)) {
    fail('expectedManifestSha256 must be an independently provided 64-hex SHA-256 digest.');
  }
  await validateOutputParent(options.outputDir);
  const manifestBytes = await readFile(options.manifestPath);
  const manifestSha256 = sha256(manifestBytes);
  if (manifestSha256 !== options.expectedManifestSha256) {
    fail(`Foundry manifest SHA-256 mismatch: expected ${options.expectedManifestSha256}, actual ${manifestSha256}.`);
  }
  let manifest: Record<string, unknown>;
  try {
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('Manifest must be a JSON object.');
    manifest = parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof IndexerError) throw error;
    fail('Foundry manifest cannot be parsed as UTF-8 JSON.');
  }
  if (manifest.sourceCommit !== expectedSource) {
    fail(`Foundry manifest sourceCommit mismatch: expected ${expectedSource}.`);
  }
  // The digest-pinned manifest records which commit exported it; the option can only confirm that value.
  const exporterSource = manifest.exporterSourceCommit;
  if (typeof exporterSource !== 'string' || !/^[0-9a-f]{40}$/.test(exporterSource)) {
    fail('Foundry manifest must record its exporterSourceCommit.');
  }
  if (options.exporterSourceCommit !== undefined && options.exporterSourceCommit.toLowerCase() !== exporterSource) {
    fail(`Foundry manifest exporterSourceCommit mismatch: the manifest records ${exporterSource}.`);
  }
  const roleCheck = manifest.roleCheck as Record<string, unknown> | undefined;
  const tipCheck = roleCheck?.tipCheck as Record<string, unknown> | undefined;
  const manifestAbis = manifest.abi as Record<string, unknown> | undefined;
  if (!roleCheck || !tipCheck || !manifestAbis) {
    fail('Foundry manifest missing roleCheck, tipCheck, or abi fields.');
  }

  await mkdir(options.outputDir, { mode: 0o700 }); // Fail-closed if outputDir already exists.
  await syncDirectory(dirname(options.outputDir));
  const abiDir = join(options.outputDir, 'abi');
  await mkdir(abiDir, { mode: 0o700 });

  const outputs: Record<string, { sha256: string; bytes: number }> = {};
  await writeFile(join(options.outputDir, 'manifest.json'), manifestBytes, { flag: 'wx', mode: 0o400 });
  outputs['manifest.json'] = { sha256: manifestSha256, bytes: manifestBytes.length };

  for (const key of BUNDLE_ABI_NAMES) {
    const abiValue = manifestAbis[key];
    if (!Array.isArray(abiValue)) fail(`Foundry manifest missing ABI array for ${key}.`);
    const abiBytes = Buffer.from(JSON.stringify(abiValue));
    await writeFile(join(abiDir, `${key}.json`), abiBytes, { flag: 'wx', mode: 0o400 });
    outputs[`abi/${key}.json`] = { sha256: sha256(abiBytes), bytes: abiBytes.length };
  }
  await syncDirectory(abiDir);

  const provenance = {
    format: FOUNDRY_BUNDLE_FORMAT,
    deploymentMethod: 'foundry',
    chainId: '11155111',
    confirmations: '2',
    genesisHash: SEPOLIA_GENESIS_HASH,
    sourceCommit: expectedSource,
    exporterSourceCommit: exporterSource,
    manifestSha256,
    canSign: false,
    canSend: false,
    canResume: false,
    sourceAudit: {
      height: roleCheck.height,
      blockHash: roleCheck.blockHash,
      timestamp: roleCheck.timestamp,
      tipCheck: {
        height: tipCheck.height,
        blockHash: tipCheck.blockHash,
      },
    },
    outputs,
    completion: FOUNDRY_BUNDLE_COMPLETION,
  };
  const provenanceBytes = encode(provenance);
  const provenanceSha256 = sha256(provenanceBytes);
  await writeFile(join(options.outputDir, 'provenance.json'), provenanceBytes, { flag: 'wx', mode: 0o400 });

  const complete = {
    format: FOUNDRY_BUNDLE_COMPLETE_FORMAT,
    status: 'COMPLETE',
    provenanceSha256,
    outputs: {
      ...outputs,
      'provenance.json': { sha256: provenanceSha256, bytes: provenanceBytes.length },
    },
  };
  await writeFile(join(options.outputDir, 'complete.json'), encode(complete), { flag: 'wx', mode: 0o400 });
  await syncDirectory(options.outputDir);

  // Immediately self-verify the packaged bundle fail-closed through the exact BE06 intake path.
  const verified = await readVerifiedManifestBundle(options.outputDir, provenanceSha256, expectedSource, manifestSha256);

  return {
    format: FOUNDRY_BUNDLE_FORMAT,
    outputDir: options.outputDir,
    sourceCommit: expectedSource,
    exporterSourceCommit: exporterSource,
    manifestSha256,
    packagedProvenanceSha256: provenanceSha256,
    independentTrustAnchor: 'expectedManifestSha256',
    approvalStatus: 'UNAPPROVED_LOCAL_PACKAGING_ONLY_INSPECT_PROVENANCE_BEFORE_PINNING',
    auditHeight: verified.chainProof.auditHeight.toString(),
    tipHeight: String(tipCheck.height),
    receipts: verified.chainProof.receipts.length,
  };
}
