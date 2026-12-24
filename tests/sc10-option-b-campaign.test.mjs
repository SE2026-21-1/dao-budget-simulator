import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { CAMPAIGN_LIFETIME_MS, campaignMessage, campaignReviewer, verifyCampaign } from '../scripts/sc10_option_b_campaign_authority.mjs';
import { checkClaim } from './helpers/sc10-b-ledger.mjs';

function fixture() {
  const pair = generateKeyPairSync('ed25519');
  const binding = {
    mode: 'SEPOLIA', createdAt: '2026-12-24T00:00:00.000Z', cap: '500000000',
    profileSha256: 'a'.repeat(64), accountsSha256: 'b'.repeat(64),
    pins: { lifetimeMs: 480000 }, review: { packetSha256: 'c'.repeat(64) },
  };
  const plan = Array.from({ length: 23 }, (_, index) => ({
    id: `operation.${index}`, stage: index < 6 ? 'FUNDING' : index < 11 ? 'CREATION' : 'BOOTSTRAP',
    role: 'deployer', from: '0x0000000000000000000000000000000000000001',
    to: '0x0000000000000000000000000000000000000002', data: '0x', valueWei: '0', nonce: String(index),
    gasLimit: '248870', createdRole: null,
  }));
  const authorization = { format: 'sc10-option-b-campaign-v1', scope: 'M3_M4', createdAt: Date.parse(binding.createdAt) + 1000,
    expiresAt: Date.parse(binding.createdAt) + 30000 };
  const issuerPublicKey = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('hex');
  authorization.signature = sign(null, campaignMessage(binding, plan, authorization), pair.privateKey).toString('hex');
  return { binding, plan, authorization, issuerPublicKey };
}

test('campaign authorization binds the exact ordered M3/M4 plan', () => {
  const f = fixture();
  assert.deepEqual(verifyCampaign(f.issuerPublicKey, f.binding, f.plan, f.authorization), f.authorization);
  const changed = structuredClone(f.plan);
  changed[10].data = '0x01';
  assert.throws(() => verifyCampaign(f.issuerPublicKey, f.binding, changed, f.authorization), /CAMPAIGN_SIGNATURE/);
});

test('campaign session creates machine-checked claims without per-row approval', async () => {
  const f = fixture();
  const auth = verifyCampaign(f.issuerPublicKey, f.binding, f.plan, f.authorization);
  let now = auth.createdAt + 1;
  const campaign = campaignReviewer(f.binding, f.plan, auth, () => now++);
  const session = await campaign.decide(f.binding, 6, 'd'.repeat(64), f.binding.cap);
  const claim = await session.quote(async fixed => fixed);
  checkClaim(f.binding, f.plan, 6, 'd'.repeat(64), claim);
  assert.equal(claim.approval.decision, 'CAMPAIGN_APPROVED');
  assert.equal(claim.approval.campaignSha256.length, 64);
});

test('campaign authorization rejects an expired window', () => {
  const f = fixture();
  const expired = { ...f.authorization, createdAt: Date.parse(f.binding.createdAt) - 1 };
  assert.throws(() => campaignMessage(f.binding, f.plan, expired), /CAMPAIGN_WINDOW/);
});

test('campaign lifetime covers one bounded sequential M3/M4 run and has a hard cap', () => {
  const f = fixture();
  const long = { ...f.authorization, expiresAt: f.authorization.createdAt + CAMPAIGN_LIFETIME_MS };
  assert.doesNotThrow(() => campaignMessage(f.binding, f.plan, long));
  const tooLong = { ...long, expiresAt: long.createdAt + CAMPAIGN_LIFETIME_MS + 1 };
  assert.throws(() => campaignMessage(f.binding, f.plan, tooLong), /CAMPAIGN_WINDOW/);
});

test('one campaign session object authorizes all seventeen ordered rows', async () => {
  const f = fixture();
  const auth = verifyCampaign(f.issuerPublicKey, f.binding, f.plan, f.authorization);
  let now = auth.createdAt + 1;
  const campaign = campaignReviewer(f.binding, f.plan, auth, () => now++);
  let session;
  for (let index = 6; index < 23; index++) {
    const current = await campaign.decide(f.binding, index, 'd'.repeat(64), f.binding.cap);
    session ??= current;
    assert.equal(current, session);
    const claim = await current.quote(async fixed => fixed);
    checkClaim(f.binding, f.plan, index, 'd'.repeat(64), claim);
  }
});

test('one campaign session authorizes all six M2 funding rows', async () => {
  const f = fixture();
  const authorization = { format: 'sc10-option-b-campaign-v1', scope: 'M2_FUNDING', fromPrefix: 0, toPrefix: 6,
    createdAt: Date.parse(f.binding.createdAt) + 1000, expiresAt: Date.parse(f.binding.createdAt) + 30000 };
  const pair = generateKeyPairSync('ed25519');
  authorization.signature = sign(null, campaignMessage(f.binding, f.plan, authorization), pair.privateKey).toString('hex');
  const issuerPublicKey = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('hex');
  const auth = verifyCampaign(issuerPublicKey, f.binding, f.plan, authorization);
  let now = auth.createdAt + 1;
  const campaign = campaignReviewer(f.binding, f.plan, auth, () => now++);
  let session;
  for (let index = 0; index < 6; index++) {
    const current = await campaign.decide(f.binding, index, 'd'.repeat(64), f.binding.cap);
    session ??= current;
    assert.equal(current, session);
    const claim = await current.quote(async fixed => fixed);
    checkClaim(f.binding, f.plan, index, 'd'.repeat(64), claim);
  }
});

test('M2 campaign binds a partially completed funding suffix', async () => {
  const f = fixture();
  const authorization = { format: 'sc10-option-b-campaign-v1', scope: 'M2_FUNDING', fromPrefix: 2, toPrefix: 6,
    createdAt: Date.parse(f.binding.createdAt) + 1000, expiresAt: Date.parse(f.binding.createdAt) + 30000 };
  const pair = generateKeyPairSync('ed25519');
  authorization.signature = sign(null, campaignMessage(f.binding, f.plan, authorization), pair.privateKey).toString('hex');
  const issuerPublicKey = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('hex');
  const auth = verifyCampaign(issuerPublicKey, f.binding, f.plan, authorization);
  const campaign = campaignReviewer(f.binding, f.plan, auth, () => auth.createdAt + 1);
  await assert.rejects(campaign.decide(f.binding, 1, 'd'.repeat(64), f.binding.cap), /CAMPAIGN_INDEX/);
  await assert.doesNotReject(campaign.decide(f.binding, 2, 'd'.repeat(64), f.binding.cap));
});
