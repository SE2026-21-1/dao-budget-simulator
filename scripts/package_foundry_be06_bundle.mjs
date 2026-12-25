#!/usr/bin/env node
import { resolve } from 'node:path';
import { packageFoundryManifestBundle } from '../indexer/be06/foundry-bundle.ts';
import { publicError } from '../indexer/errors.ts';

const usage = `Usage:
  npm run be06:package-foundry -- \\
    --manifest <foundry-sepolia-manifest.json> \\
    --expected-source-commit <40-hex-deployment-sha> \\
    --expected-manifest-sha256 <64-hex-independently-published-manifest-sha256> \\
    --output <absolute-new-bundle-directory> \\
    [--exporter-source-commit <40-hex-published-exporter-sha, must match the manifest>]`;

function parseArgs(argv) {
  const out = new Map();
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i], v = argv[i + 1];
    if (!k?.startsWith('--') || !v || v.startsWith('--') || out.has(k)) {
      throw new Error(usage);
    }
    out.set(k, v);
  }
  return out;
}

try {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath = args.get('--manifest');
  const outputDir = args.get('--output');
  const expectedSourceCommit = args.get('--expected-source-commit');
  const expectedManifestSha256 = args.get('--expected-manifest-sha256');
  const exporterSourceCommit = args.get('--exporter-source-commit');
  if (!manifestPath || !outputDir || !expectedSourceCommit || !expectedManifestSha256) {
    process.stderr.write(`${usage}\n`);
    process.exit(1);
  }
  const summary = await packageFoundryManifestBundle({
    manifestPath: resolve(manifestPath),
    outputDir,
    expectedSourceCommit,
    expectedManifestSha256,
    ...(exporterSourceCommit !== undefined ? { exporterSourceCommit } : {}),
  });
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({ type: 'error', ...publicError(error) })}\n`);
  process.exit(1);
}
