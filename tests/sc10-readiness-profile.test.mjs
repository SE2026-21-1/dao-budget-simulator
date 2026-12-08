import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { prepareCandidate, loadPublicInputs, validateCandidate, INPUT_HASHES } from '../docs/evidence/pr88-readiness-preparation/prepare-profile.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
const directory = new URL('../docs/evidence/pr88-readiness-preparation/', import.meta.url);
const inputs = await loadPublicInputs();
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
test('actual public candidate reproduces the reviewed builder with only the two owner-selected policy changes', async () => {
  const result = prepareCandidate(inputs), persisted = await readFile(new URL('profile-candidate.json', directory));
  assert.deepEqual(result.candidateBytes, persisted);
  assert.deepEqual(result.differences, JSON.parse(await readFile(new URL('profile-semantic-diff.json', directory))));
  assert.deepEqual(result.provenance, JSON.parse(await readFile(new URL('profile-provenance.json', directory))));
  assert.deepEqual(result.differences.map(change => change.path), ['/format', '/policy/ttlSeconds']);
  assert.equal(result.provenance.previousProfileSha256, INPUT_HASHES['case-profile.json']);
  assert.equal(result.provenance.candidateProfileSha256, sha256(persisted));
  assert.equal(result.provenance.status, 'PREPARED_NOT_ACCEPTED_NOT_INSTALLED_NOT_AUTHORITY');
  assert.equal(result.provenance.acceptedBindingsChanged, false); assert.equal(result.provenance.actualStateAssumedEmpty, false);
  const previous = JSON.parse(inputs['case-profile.json']), candidate = JSON.parse(persisted);
  for (const field of ['caseId', 'owner', 'creates', 'initialNonces', 'initialBalancesWei', 'funding', 'bootstrap', 'demo', 'totalBudgetWei', 'fundingOutflowCapWei', 'reserveAfterFundingWei', 'sourceBindings', 'manifestTemplate']) assert.deepEqual(candidate[field], previous[field]);
});
test('candidate validation rejects even schema-valid plan metadata changes with recomputed approval hashes', () => {
  const { candidateBytes } = prepareCandidate(inputs), candidate = JSON.parse(candidateBytes);
  for (const change of [p => { p.funding[0].label += ' changed'; }, p => { p.bootstrap[16].label += ' changed'; }, p => { p.demo[0].label += ' changed'; }]) {
    const altered = structuredClone(candidate); change(altered);
    assert.throws(() => validateCandidate(inputs, encode(altered)), /UNAPPROVED_PROFILE_SEMANTIC_DELTA/);
  }
});
test('public input byte drift and dependent provenance drift cannot be accepted as a new actual candidate', () => {
  const { candidateBytes } = prepareCandidate(inputs);
  for (const name of Object.keys(INPUT_HASHES)) {
    const changed = { ...inputs, [name]: Buffer.concat([inputs[name], Buffer.from('\n')]) };
    assert.throws(() => validateCandidate(changed, candidateBytes), /PUBLIC_INPUT_DIGEST_MISMATCH/);
  }
  for (const field of ['accountsSha256', 'basisSha256', 'provenanceSha256', 'manifestSha256']) {
    const changed = JSON.parse(candidateBytes); changed[field] = '0'.repeat(64);
    assert.throws(() => validateCandidate(inputs, encode(changed)));
  }
});
test('candidate cannot silently revert lifetime, add an authority or relabel simulation receipts as deployed', () => {
  const { candidateBytes } = prepareCandidate(inputs);
  for (const change of [p => { p.policy.ttlSeconds = 300; }, p => { p.maxAgeSeconds = 480; }, p => { p.manifestTemplate.status = 'DEPLOYED_K2'; }, p => { p.manifestTemplate.receipts.push({ synthetic: true }); }]) {
    const altered = JSON.parse(candidateBytes); change(altered);
    assert.throws(() => validateCandidate(inputs, encode(altered)), /INVALID_CASE_PROFILE/);
  }
});
