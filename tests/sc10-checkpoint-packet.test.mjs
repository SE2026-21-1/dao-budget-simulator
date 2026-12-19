import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPacket } from '../scripts/sc10_tx_packet.mjs';
import { buildDeploymentPlan } from '../scripts/sc10_deployment_coordinator.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';

test('review packet separates deployment debits from demo and rejects repinned inputs', () => {
  const { profile, options } = fundingFixture(2, PROFILE_TTL480);
  const pins = { helper: options.helperSha, policy: '8'.repeat(64), application: '9'.repeat(40) };
  function input(strategy = 'TRANSACTION_SCOPED_PROPOSED') {
    const planBytes = encode(buildDeploymentPlan({ ...options, strategy, helperSource: pins.helper,
      operationalPolicySha256: pins.policy, applicationReleaseSource: pins.application }));
    return { ...options, planBytes, approvedPlanSha256: sha256(planBytes) };
  }
  const source = input();
  const packet = reviewPacket(source, pins);
  assert.equal(packet.canSign || packet.canSend || packet.canResume, false);
  assert.deepEqual(packet.separateWalletActions.map(x => x.operationId), profile.demo.map(x => x.id));
  assert.deepEqual(packet.inventory.map(x => x.operationId), [...profile.funding, ...profile.bootstrap].map(x => x.id));
  assert.equal(packet.inventory[6].to, null);
  assert.equal(packet.inventory[6].data, profile.bootstrap[0].data);
  assert.equal(packet.inventory.slice(0, 6).reduce((sum, row) => sum + BigInt(row.maximumDebitWei), 0n),
    BigInt(profile.fundingOutflowCapWei));
  for (const key of Object.keys(pins)) assert.throws(() => reviewPacket(source, { ...pins, [key]: 'a'.repeat(pins[key].length) }), /TX_PACKET_BINDING/);
  assert.throws(() => reviewPacket(input('EXISTING_SEGMENTS'), pins), /TX_PACKET_BINDING/);
  assert.throws(() => reviewPacket({ ...source, approvedPlanSha256: '0'.repeat(64) }, pins), /PLAN_SHA_MISMATCH/);
});
