// Offline public preparation only. No RPC, signer, authority, campaign or store API.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCaseProfile, validateCaseProfile, sha256, SOURCE } from '../../../scripts/sc10_case_profile.mjs';
import { parsePublicJson } from '../../../scripts/sepolia_public_json.mjs';
const root = new URL('../../../', import.meta.url);
const inputDirectory = 'docs/evidence/sc10-new-case-adapter-20261205/';
export const INPUT_HASHES = Object.freeze({
  'case-profile.json': '8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d',
  'accounts.json': '9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac',
  'basis-report.json': 'a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e',
  'artifact-provenance.json': 'db0807805ee4746bf040c55cc114788201f77937d7227b28b23b4d285b8bc773',
  'simulation-manifest.json': '40371e32af1b2f1da962ae54dd4ef8ad1d2afded39ba9f5cf7ffc53fd613fee5',
});
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
function semanticDiff(before, after, path = '') {
  if (Object.is(before, after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object'
      && Array.isArray(before) === Array.isArray(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].sort().flatMap(key =>
      semanticDiff(before[key], after[key], path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')));
  }
  return [{ path, before, after }];
}
export async function loadPublicInputs() {
  return Object.fromEntries(await Promise.all(Object.keys(INPUT_HASHES).map(async name =>
    [name, await readFile(new URL(inputDirectory + name, root))])));
}
export function validateCandidate(inputs, candidateBytes) {
  for (const [name, expected] of Object.entries(INPUT_HASHES)) assert.equal(sha256(inputs[name]), expected, `PUBLIC_INPUT_DIGEST_MISMATCH:${name}`);
  const previous = parsePublicJson(inputs['case-profile.json']);
  const approval = { accountsBytes: inputs['accounts.json'], approvedAccountsSha256: INPUT_HASHES['accounts.json'] };
  validateCaseProfile({ ...approval, profileBytes: inputs['case-profile.json'], approvedProfileSha256: INPUT_HASHES['case-profile.json'] });
  const context = validateCaseProfile({ ...approval, profileBytes: candidateBytes, approvedProfileSha256: sha256(candidateBytes) });
  const differences = semanticDiff(previous, context.profile);
  assert.deepEqual(differences, [
    { path: '/format', before: 'dao-budget-sc10-case-profile-v1', after: 'dao-budget-sc10-case-profile-v2' },
    { path: '/policy/ttlSeconds', before: 300, after: 480 },
  ], 'UNAPPROVED_PROFILE_SEMANTIC_DELTA');
  assert.equal(context.profile.manifestTemplate.status, 'IN_PROGRESS');
  assert.deepEqual(context.profile.manifestTemplate.transactions, []); assert.deepEqual(context.profile.manifestTemplate.receipts, []);
  return { context, differences };
}
export function prepareCandidate(inputs) {
  for (const [name, expected] of Object.entries(INPUT_HASHES)) assert.equal(sha256(inputs[name]), expected, `PUBLIC_INPUT_DIGEST_MISMATCH:${name}`);
  const previous = parsePublicJson(inputs['case-profile.json']);
  const profile = buildCaseProfile({ caseId: previous.caseId, accountsBytes: inputs['accounts.json'],
    basisBytes: inputs['basis-report.json'], provenanceBytes: inputs['artifact-provenance.json'], manifestBytes: inputs['simulation-manifest.json'],
    approvedAccountsSha256: INPUT_HASHES['accounts.json'], approvedBasisSha256: INPUT_HASHES['basis-report.json'],
    approvedProvenanceSha256: INPUT_HASHES['artifact-provenance.json'], approvedManifestSha256: INPUT_HASHES['simulation-manifest.json'] });
  const candidateBytes = encode(profile), { differences } = validateCandidate(inputs, candidateBytes);
  return { candidateBytes, differences, provenance: {
    format: 'pr88-public-profile-candidate-v1', status: 'PREPARED_NOT_ACCEPTED_NOT_INSTALLED_NOT_AUTHORITY', timingStatus: 'TIMING_NO_GO',
    reviewedBuilderHead: 'b90853f3abdcd925846c36ef93dfb14b3f1a353d', deploymentSource: SOURCE,
    caseId: profile.caseId, owner: profile.owner, campaignId: 'sc10-new-20261205t083534z-funding-222',
    previousProfileSha256: INPUT_HASHES['case-profile.json'], candidateProfileSha256: sha256(candidateBytes),
    publicInputs: Object.fromEntries(Object.entries(INPUT_HASHES).map(([name, digest]) => [inputDirectory + name, digest])),
    dependentDigests: { accountsSha256: profile.accountsSha256, basisSha256: profile.basisSha256,
      provenanceSha256: profile.provenanceSha256, manifestSha256: profile.manifestSha256 },
    sourceBindingsSha256: sha256(JSON.stringify(profile.sourceBindings)), transactionPlanSha256: sha256(JSON.stringify({ funding: profile.funding, bootstrap: profile.bootstrap, demo: profile.demo })),
    actualStateAssumedEmpty: false, acceptedBindingsChanged: false, estimatesRegenerated: false,
    manifestClassification: 'UNCHANGED_IN_PROGRESS_TEMPLATE_NOT_ACTUAL_DEPLOYMENT',
  } };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'NO_INPUT_PATH_OR_OPERATIONAL_OVERRIDE_ARGUMENTS');
  const { candidateBytes, differences, provenance } = prepareCandidate(await loadPublicInputs());
  for (const [name, bytes] of [['profile-candidate.json', candidateBytes], ['profile-semantic-diff.json', encode(differences)], ['profile-provenance.json', encode(provenance)]])
    await writeFile(new URL(name, import.meta.url), bytes, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify(provenance));
}
