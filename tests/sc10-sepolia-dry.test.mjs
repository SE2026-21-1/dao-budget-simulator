import assert from 'node:assert/strict';
import test from 'node:test';
import { dryConfig, openTranscript } from './sepolia/sc10-sepolia-dry-transport.mjs';
import { replayDryRun, startDryRun } from './sepolia/sc10-sepolia-dry.mjs';

const encode = JSON.stringify;
const config = encode(dryConfig);
const approve = (run, display = run.review()) => run.decide(display, `APPROVE_ONCE ${display.grant}`);

test('strict offline configuration: only the pinned Sepolia profile and genesis, no endpoints or keys', async () => {
  for (const change of [{ chainId: '1' }, { chainId: 11155111 }, { genesisHash: '0x' + '0'.repeat(64) },
    { confirmations: '1' }, { mode: 'SEND' }, { approvedProfileSha256: undefined }, { approvedAccountsSha256: '0'.repeat(64) },
    { rpc: 'forbidden' }, { signer: 'forbidden' }]) {
    await assert.rejects(startDryRun(encode({ ...dryConfig, ...change })), /OFFLINE_CONFIG/);
  }
  await assert.rejects(startDryRun(`{"chainId":"1",${config.slice(1)}`), { code: 'DUPLICATE_PUBLIC_JSON_KEY' });
});

test('mock rejects drift independently of review and has no raw submission interface', async () => {
  const transcript = await openTranscript(config);
  const intent = transcript.intent(6);
  assert.equal(intent.op.createdRole, 'GOV');
  assert.equal(intent.chainId, '11155111');
  for (const change of [{ chainId: '1' }, { type: 2 }, { create: null }, { gasPriceWei: '1' }, { maximumWei: '0' },
    ...['from', 'to', 'data', 'nonce', 'valueWei', 'gasLimit'].map(key => ({ op: { ...intent.op, [key]: 'changed' } }))]) {
    assert.throws(() => transcript.simulate(6, { ...intent, ...change }), /INTENT_DRIFT/);
  }
  assert.throws(() => transcript.simulate(6, '0xdeadbeef'), /INTENT_DRIFT/);
  assert.throws(() => transcript.simulate(7, intent), /INTENT_DRIFT/);
});

test('one exact challenge per operation; refusal, changed review and duplicate approval never advance', async () => {
  const run = await startDryRun(config);
  const first = run.review();
  assert.throws(() => run.review(), /REVIEW_PENDING/);
  assert.throws(() => run.decide(first, 'APPROVE_ONCE'), /REVIEW_REQUIRED/);
  assert.throws(() => approve(run, first), /NO_PENDING_REVIEW/);
  const next = run.review();
  assert.notEqual(next.grant, first.grant);
  next.review.intent.op.valueWei = '0';
  assert.throws(() => approve(run, next), /REVIEW_CHANGED/);
  assert.equal(run.checkpoint(), '[]');
  const valid = run.review();
  approve(run, valid);
  assert.throws(() => approve(run, valid), /NO_PENDING_REVIEW/);
  assert.throws(() => run.decide(run.review(), `APPROVE_ONCE ${valid.grant}`), /REVIEW_REQUIRED/);
  assert.equal(run.review().review.index, 1);
});

test('replay refuses stale pins, historical drift, exhausted floors and ambiguous tails', async () => {
  const run = await startDryRun(config);
  const first = approve(run), second = approve(run);
  const rows = JSON.parse(run.checkpoint());
  await assert.rejects(replayDryRun(config, encode(rows), first.pin), /STALE_CHECKPOINT/);
  await assert.rejects(replayDryRun(config, encode(rows.slice(0, 1)), second.pin), /STALE_CHECKPOINT/);
  await assert.rejects(replayDryRun(config, encode(rows)), /EXTERNAL_PIN_REQUIRED/);
  for (const change of [{ expiresAt: rows[0].expiresAt + 1 }, { deadline: rows[0].deadline + 1 },
    { intentSha256: '0'.repeat(64) }, { outcome: { ...rows[0].outcome, auditSha256: '0'.repeat(64) } },
    { outcome: { ...rows[0].outcome, status: 'PENDING' } }]) {
    await assert.rejects(replayDryRun(config, encode([{ ...rows[0], ...change }, rows[1]]), second.pin), /CHECKPOINT_DRIFT/);
  }
  for (const late of [{ simulatedAt: rows[0].deadline - 20000 },
    { quotedAt: rows[0].expiresAt - 20000, simulatedAt: rows[0].expiresAt - 20000 }]) {
    await assert.rejects(replayDryRun(config, encode([{ ...rows[0], ...late }]), first.pin), /DEADLINE/);
  }
  await assert.rejects(replayDryRun(config, encode([...rows, { phase: 'APPROVED' }]), second.pin), /REVIEW_REQUIRED/);
});

test('no-send rehearsal: cold replay, exact 6 + 17 deployment handoff and seven separate governance reviews', async () => {
  let run = await startDryRun(config), pin;
  const identities = new Set();
  for (let index = 0; index < 30; index++) {
    if ([6, 11, 23].includes(index)) run = await replayDryRun(config, run.checkpoint(), pin);
    if (index < 23) assert.throws(() => run.handoff(), /INCOMPLETE_SETUP/);
    if (index === 23) {
      const handoff = run.handoff();
      assert.equal(handoff.setupPin, pin);
      assert.equal(handoff.classification, 'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST');
      assert.equal(handoff.format, 'dao-budget-sepolia-governance-v1');
      assert.deepEqual(Object.keys(handoff.abiSha256), ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor']);
      assert.deepEqual([handoff.canSign, handoff.canSend, handoff.canResume], [false, false, false]);
      assert.deepEqual(run.validateHandoff(encode(handoff)), handoff);
      for (const change of [{ classification: 'SEPOLIA' }, { canSend: true }, { setupPin: '0'.repeat(64) },
        { abiSha256: {} }, { contracts: { ...handoff.contracts, Treasury: handoff.contracts.GOV } }]) {
        assert.throws(() => run.validateHandoff(encode({ ...handoff, ...change })), /HANDOFF_DRIFT/);
      }
    }
    const display = run.review();
    assert.equal(display.review.index, index);
    assert.equal(display.review.intent.op.stage, index < 6 ? 'FUNDING' : index < 23 ? 'BOOTSTRAP' : 'DEMO');
    const result = approve(run, display);
    assert.equal(result.status, 'SIMULATED_K2');
    identities.add(result.transactionHash);
    pin = result.pin;
  }
  assert.equal(identities.size, 30);
  const restored = await replayDryRun(config, run.checkpoint(), pin);
  assert.deepEqual(restored.handoff(), run.handoff());
  assert.throws(() => restored.review(), /REHEARSAL_COMPLETE/);
});
