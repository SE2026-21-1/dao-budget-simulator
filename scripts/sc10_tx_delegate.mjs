// Offline public inputs only. OpenSSL, not this process, holds the signing key.
import { createPublicKey } from 'node:crypto';
import { flags, outputNew, readPublic } from './sc10_case_cli.mjs';
import { CaseError, sha256 } from './sc10_case_profile.mjs';
import { dossier, pinnedStageMessage, requireActivation } from './sc10_tx_activation.mjs';
import { preparedCase } from './sc10_prepared_clock.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

const issuer = 'nvdungmim';
const check = ok => { if (!ok) throw new CaseError('DELEGATE_INPUT_INVALID'); };

export function fingerprint(der) {
  check(der.length === 44);
  const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
  check(key.asymmetricKeyType === 'ed25519' && key.export({ format: 'der', type: 'spki' }).equals(der));
  return sha256(der);
}

export function grantInputs(authorityBytes, dependency, pins) {
  const { stage, caseId, sessionId, createdAt, expiresAt, fromPrefix, toPrefix } = parsePublicJson(authorityBytes);
  const { inventorySha256, prerequisiteSha256, approvedReviewSha256 } = pins;
  check(caseId === preparedCase && stage === pins.stage && ['FUNDING', 'BOOTSTRAP'].includes(stage) &&
    sha256(authorityBytes) === inventorySha256 && sha256(dependency) === prerequisiteSha256);
  const input = { authorityBytes, approvedAuthoritySha256: inventorySha256, approvedReviewSha256,
    ...(stage === 'FUNDING' ? { intakeBytes: dependency }
      : { fundingJournalBytes: dependency, approvedFundingJournalSha256: prerequisiteSha256 }) };
  const grant = { issuer, stage, inventorySha256, prerequisiteSha256 };
  return { input, grant, summary: { dossier, caseId, sessionId, createdAt, expiresAt, fromPrefix, toPrefix, ...grant } };
}

export function assemble(grant, signature) {
  check(signature.length === 64);
  return Buffer.from(JSON.stringify({ ...grant, signature: signature.toString('hex') }));
}

async function main([command, ...args]) {
  if (command === 'fingerprint') {
    const a = flags(args, ['--spki']);
    return { status: 'UNAUTHENTICATED', issuer, dossier, caseId: preparedCase,
      spkiSha256: fingerprint(await readPublic(a['--spki'])) };
  }
  check(command === 'prepare' || command === 'assemble');
  const a = flags(args, ['--inventory', '--approve-inventory-sha256', '--stage', '--prerequisite',
    '--approve-prerequisite-sha256', '--approve-review-sha256', '--output', ...(command === 'assemble' ? ['--signature'] : [])]);
  const { input, grant, summary } = grantInputs(await readPublic(a['--inventory']), await readPublic(a['--prerequisite']), {
    stage: a['--stage'], inventorySha256: a['--approve-inventory-sha256'],
    prerequisiteSha256: a['--approve-prerequisite-sha256'], approvedReviewSha256: a['--approve-review-sha256'] });
  const message = pinnedStageMessage(input, grant);
  if (command === 'prepare') {
    await outputNew(a['--output'], message);
    return { status: 'UNSIGNED', ...summary, messageSha256: sha256(message) };
  }
  const activationBytes = assemble(grant, await readPublic(a['--signature']));
  requireActivation({ ...input, activationBytes });
  await outputNew(a['--output'], activationBytes);
  return { status: 'DETACHED_EVIDENCE_ONLY', ...summary, activationSha256: sha256(activationBytes) };
}

if (import.meta.main) main(process.argv.slice(2)).then(result => console.log(JSON.stringify(result)), () => {
  console.error('DELEGATE_REFUSED');
  process.exitCode = 1;
});
