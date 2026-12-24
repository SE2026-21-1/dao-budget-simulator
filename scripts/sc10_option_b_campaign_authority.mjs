import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { sha256 } from './sc10_case_profile.mjs';
import { digest, intent } from '../tests/helpers/sc10-b-ledger.mjs';

function issuerKey(issuerPublicKey) {
  const key = createPublicKey({ key: Buffer.from(issuerPublicKey, 'hex'), format: 'der', type: 'spki' });
  assert.equal(key.asymmetricKeyType, 'ed25519', 'ISSUER_KEY');
  return key;
}

const ranges = Object.freeze({
  M2_FUNDING: Object.freeze({ first: 0, last: 6 }),
  M3_M4: Object.freeze({ first: 6, last: 23 }),
});
export const CAMPAIGN_LIFETIME_MS = 900000;

function campaignRange(scope, authorization = {}) {
  assert.ok(Object.hasOwn(ranges, scope), 'CAMPAIGN_SCOPE');
  const base = ranges[scope];
  if (scope !== 'M2_FUNDING') return base;
  const { fromPrefix, toPrefix } = authorization;
  assert.ok(Number.isSafeInteger(fromPrefix) && Number.isSafeInteger(toPrefix)
    && fromPrefix >= base.first && fromPrefix < toPrefix && toPrefix <= base.last, 'CAMPAIGN_SUFFIX');
  return { first: fromPrefix, last: toPrefix };
}

export function campaignPlan(plan, scope = 'M3_M4', authorization = {}) {
  const { first, last } = campaignRange(scope, authorization);
  assert.ok(Array.isArray(plan) && plan.length >= last, 'PLAN_REQUIRED');
  const rows = plan.slice(first, last);
  assert.equal(rows.length, last - first, 'CAMPAIGN_ROWS');
  assert.ok(rows.every(op => op.stage === (scope === 'M2_FUNDING' ? 'FUNDING' : undefined)
    || (scope === 'M3_M4' && ['CREATION', 'BOOTSTRAP'].includes(op.stage))), 'CAMPAIGN_ORDER');
  if (scope === 'M3_M4') assert.ok(rows.every((op, index) => op.stage === (index < 5 ? 'CREATION' : 'BOOTSTRAP')), 'M3_M4_ORDER');
  return rows;
}

export function campaignMessage(binding, plan, authorization) {
  const { createdAt, expiresAt, scope } = authorization;
  const { first, last } = campaignRange(scope, authorization);
  assert.ok(Number.isSafeInteger(createdAt) && Number.isSafeInteger(expiresAt)
    && createdAt >= Date.parse(binding.createdAt) && expiresAt > createdAt
    && expiresAt - createdAt <= CAMPAIGN_LIFETIME_MS, 'CAMPAIGN_WINDOW');
  const rows = digest(campaignPlan(plan, scope, authorization));
  const message = ['SC10/OPTION-B/CAMPAIGN/1', 'nvdungmim', 'dung0611',
    digest(binding), scope, rows, binding.cap, createdAt, expiresAt];
  if (scope === 'M2_FUNDING') message.splice(5, 0, first, last);
  return Buffer.from(JSON.stringify(message));
}

export function verifyCampaign(issuerPublicKey, binding, plan, authorization) {
  const keys = authorization.scope === 'M2_FUNDING'
    ? ['createdAt', 'expiresAt', 'format', 'fromPrefix', 'scope', 'signature', 'toPrefix']
    : ['createdAt', 'expiresAt', 'format', 'scope', 'signature'];
  assert.deepEqual(Object.keys(authorization).sort(), keys.sort(), 'CAMPAIGN_SCHEMA');
  assert.equal(authorization.format, 'sc10-option-b-campaign-v1', 'CAMPAIGN_FORMAT');
  campaignRange(authorization.scope, authorization);
  assert.match(authorization.signature, /^[0-9a-f]{128}$/, 'CAMPAIGN_SIGNATURE');
  assert.ok(verify(null, campaignMessage(binding, plan, authorization), issuerKey(issuerPublicKey),
    Buffer.from(authorization.signature, 'hex')), 'CAMPAIGN_SIGNATURE');
  return Object.freeze({ ...authorization });
}

export function campaignReviewer(binding, plan, authorization, now) {
  const { first, last } = campaignRange(authorization.scope, authorization);
  const campaignSha256 = digest(campaignPlan(plan, authorization.scope, authorization));
  const openedAt = now();
  let currentRow;
  const session = {
    openedAt,
    closesAt: authorization.expiresAt,
    campaignSha256,
    active() {
      const at = now();
      assert.ok(at >= openedAt && at < authorization.expiresAt, 'CAMPAIGN_EXPIRED');
    },
    authorize(claim) {
      session.active();
      assert.equal(claim.session, session, 'CAMPAIGN_SESSION');
      assert.equal(claim.approval.campaignSha256, campaignSha256, 'CAMPAIGN_SCOPE');
    },
    async quote(estimate) {
      session.active();
      const row = currentRow;
      const price = await estimate(binding.cap);
      assert.equal(price, binding.cap, 'CAMPAIGN_FEE_CAP');
      const quotedAt = now();
      const approval = {
        decision: 'CAMPAIGN_APPROVED', operator: 'dung0611', scope: authorization.scope, campaignSha256,
        ...(authorization.scope === 'M2_FUNDING' ? { fromPrefix: first, toPrefix: last } : {}),
        intent: digest({ row, session }), quotedAt, issuedAt: quotedAt, expiresAt: authorization.expiresAt,
      };
      return { row, session, approval };
    },
  };
  return {
    activation: authorization,
    async decide(_binding, index, previous, price) {
      assert.ok(index >= first && index < last, 'CAMPAIGN_INDEX');
      assert.equal(price, binding.cap, 'CAMPAIGN_FEE_CAP');
      currentRow = intent(binding, index, previous, plan[index], price, randomUUID());
      return session;
    },
    checkAuthority(margin = 0) {
      session.active();
      assert.ok(now() + margin < authorization.expiresAt, 'CAMPAIGN_MARGIN');
    },
  };
}

export const CAMPAIGN_SCOPE = 'M3_M4';
export const CAMPAIGN_ROWS = ranges.M3_M4.last - ranges.M3_M4.first;
export const campaignDigest = value => sha256(JSON.stringify(value));
