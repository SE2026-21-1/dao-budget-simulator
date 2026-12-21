import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { bounded } from '../scripts/sc10_bootstrap_schedule.mjs';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { preparedCase as caseId } from '../scripts/sc10_prepared_clock.mjs';
import { pinnedStageMessage, requireActivation, stageMessage, verifyStageEvidence } from '../scripts/sc10_tx_activation.mjs';
import { assemble, fingerprint, grantInputs } from '../scripts/sc10_tx_delegate.mjs';
import { directFormat } from '../scripts/sc10_transaction_permit.mjs';

const encode = value => Buffer.from(JSON.stringify(value));
const der = key => key.export({ type: 'spki', format: 'der' });

test('fingerprint covers exact Ed25519 SPKI, not a raw point or another algorithm', () => {
  const bytes = der(generateKeyPairSync('ed25519').publicKey);
  assert.equal(fingerprint(bytes), createHash('sha256').update(bytes).digest('hex'));
  for (const wrong of [bytes.subarray(-32), Buffer.concat([bytes, Buffer.of(0)]), der(generateKeyPairSync('x25519').publicKey)])
    assert.throws(() => fingerprint(wrong));
});

for (const stage of ['FUNDING', 'BOOTSTRAP']) test(`${stage}: independently pinned bytes → offline signature → verifier only`, () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const operator = generateKeyPairSync('ed25519');
  const common = { caseId, accountsSha256: sha256('synthetic map'), profileSha256: sha256('profile'), helperSha: 'b'.repeat(40) };
  const root = { ...common, issuer: 'nvdungmim', publicKey };
  const review = { publicKey: der(operator.publicKey).toString('hex'), approvedTipWei: 1, packetSha256: sha256('packet'),
    enrollmentSha256: sha256('enrollment'), installationSha256: sha256('install'), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
  const funding = stage === 'FUNDING';
  const dependency = encode({ ...common, chainId: '11155111', ...(funding
    ? { status: 'EXTERNAL_INTAKE_RECONCILED_K2', reconciliationSha256: sha256('receipt') }
    : { status: 'COMPLETE_K2', stage: 'FUNDING', confirmations: '2', history: [{ claim: { toPrefix: 6 } }] }) });
  const order = { ...common, stage, format: directFormat, owner: 'dung0611', deploymentSource: SOURCE, review,
    campaignId: `direct-${stage.toLowerCase()}-${caseId}`, sessionId: 'test', createdAt: new Date(1000), expiresAt: new Date(2000),
    fromPrefix: 0, ...(funding ? { toPrefix: 2, segmentSize: 2 }
      : { toPrefix: 3, scheduleVersion: bounded.version, fundingJournalSha256: sha256(dependency) }) };
  const pins = { stage, inventorySha256: sha256(encode(order)), approvedReviewSha256: sha256(encode(review)), prerequisiteSha256: sha256(dependency) };
  const { grant, input } = grantInputs(encode(order), dependency, pins);
  const message = stageMessage(root, input, grant, 1000);
  const signed = { ...input, activationBytes: assemble(grant, sign(null, message, privateKey)) };
  verifyStageEvidence(root, signed, 1999);
  assert.throws(() => verifyStageEvidence(root, signed, 2000));
  assert.throws(() => verifyStageEvidence(root, { ...input, activationBytes: assemble(grant, sign(null, message, operator.privateKey)) }, 1000));
  assert.throws(() => stageMessage({ ...root, publicKey: operator.publicKey }, input, grant, 1000));
  assert.throws(() => grantInputs(encode({ ...order, sessionId: 'renewed' }), dependency, pins));
  assert.throws(() => grantInputs(encode(order), Buffer.concat([dependency, Buffer.of(32)]), pins));
  assert.throws(() => pinnedStageMessage(input, grant), /DIRECT_NOT_ACTIVATED/);
  assert.throws(() => requireActivation(signed), /DIRECT_NOT_ACTIVATED/);
});
