import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { bindOperator, inventory, verifyEnrollment } from '../scripts/sc10_tx_direct.mjs';
import { directGasPrice, estimateOffer, executeBootstrapSegment, executeFundingSegment } from '../scripts/sc10_case_execution.mjs';
import { directFormat } from '../scripts/sc10_transaction_permit.mjs';
import { createDirectStore } from '../scripts/sc10_case_journal.mjs';
import { bounded } from '../scripts/sc10_bootstrap_schedule.mjs';
import { ENDPOINT, SOURCE, sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { readonlyRpc } from '../scripts/sc10_case_cli.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { buildDeploymentPlan } from '../scripts/sc10_deployment_coordinator.mjs';
import { reviewPacket } from '../scripts/sc10_tx_packet.mjs';
import { directMargin, requestPermit, verifyActivePermits } from '../scripts/sc10_transaction_permit.mjs';
import { encode, fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { requireActivation, verifyStageEvidence } from '../scripts/sc10_tx_activation.mjs';

const caseId = 'sc10-fresh-00000000-0000-4000-8000-000000000001';
function setup() {
  const { options } = fundingFixture(2, PROFILE_TTL480, { caseId });
  const context = validateCaseProfile(options);
  const pins = { helper: options.helperSha, policy: 'a'.repeat(64), application: 'b'.repeat(40),
    deploymentSource: SOURCE, endpoint: ENDPOINT, chainId: '11155111', wrapper: 'c'.repeat(64) };
  const planBytes = encode(buildDeploymentPlan({ ...options, helperSource: pins.helper, operationalPolicySha256: pins.policy,
    applicationReleaseSource: pins.application, strategy: 'TRANSACTION_SCOPED_PROPOSED' }));
  const input = { ...options, planBytes, approvedPlanSha256: sha256(planBytes) };
  const packet = reviewPacket(input, pins);
  const pair = generateKeyPairSync('ed25519');
  const signature = message => sign(null, Buffer.from(message), pair.privateKey).toString('hex');
  const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex');
  const dossier = 'sc10-fresh-txr1-20261219-01', operator = 'dung0611', witness = 'nvdungmim', challenge = 'd'.repeat(64);
  const enrollment = encode({ dossier, operator, witness, publicKey, challenge,
    signature: signature(JSON.stringify(['SC10/TX-r1/ENROLL', dossier, operator, witness, publicKey, challenge])) });
  const review = { publicKey, enrollmentSha256: sha256(enrollment), installationSha256: sha256(encode(pins)),
    packetSha256: sha256(JSON.stringify(packet, null, 2) + '\n'), approvedTipWei: 1,
    quoteMs: 500, loadMs: 80, signMs: 20, dispatchMs: 10 };
  const config = { input, pins, enrollment, review, approvedReviewSha256: sha256(encode(review)) };
  const session = { sessionId: 'synthetic-only', createdAt: new Date(1000).toISOString(), expiresAt: new Date(1450).toISOString(),
    custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' };
  const proof = { status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix: 0, historySha256: sha256('[]'), prefixProofSha256: sha256('proof') };
  const anchor = { number: '10', hash: '0x' + 'a'.repeat(64) };
  const make = (stage, prefix = 0) => inventory(context, { ...proof, confirmedPrefix: prefix }, stage, review, pins.helper, anchor,
    stage === 'FUNDING' ? session : { ...session, sixSignerTrust: session.backup }, sha256('{}'));
  return { config, context, make, ask: ({ message }) => signature(message) };
}

test('Direct type-0 quote rounds up below-base suggestions and never reprices an approved row', () => {
  const cap = 500000000n, review = { approvedTipWei: 7 };
  const price = directGasPrice(review, 290501n, 321275n, cap);
  assert.equal(price, 361442n);
  assert.equal(directGasPrice(review, cap, 321275n, cap), cap);
  assert.equal(directGasPrice(review, 410000n, price - 7n, cap, price), price);
  assert.throws(() => directGasPrice(review, 310000n, price - 6n, cap, price), /BELOW_REVIEWED_TIP/);
  assert.throws(() => directGasPrice(review, cap + 1n, 1n, cap), /FEE_CAP/);
  assert.throws(() => directGasPrice(review, 1n, 444444444n, cap), /FEE_CAP/);
  assert.throws(() => directGasPrice(review, 1n, 1n, cap, cap + 1n), /FEE_CAP/);
});

for (const stage of ['FUNDING', 'BOOTSTRAP']) test(`Direct ${stage}: enforce the final pending floor before capability`, async t => {
  const order = { format: directFormat, stage, review: { approvedTipWei: 7 } };
  const context = { profile: { policy: { feeCapWei: '500000000', gasPaddingNumerator: 120, gasPaddingDenominator: 100 } } };
  const row = { from: '0x' + '11'.repeat(20), to: stage === 'FUNDING' ? '0x' + '22'.repeat(20) : null,
    data: '0x', nonce: '0', valueWei: '0', gasLimit: '25200' };
  const enter = t.mock.fn();
  async function gate(updatedBase, fixed = 495000007n, initial = 440000000n) {
    const calls = [];
    const rpc = async (method, params) => {
      calls.push(method);
      if (method === 'eth_gasPrice') return '0x1';
      if (method === 'eth_estimateGas') {
        assert.equal(BigInt(params[0].gasPrice), fixed);
        assert.equal(params[1], 'pending');
        return '0x5208';
      }
      assert.deepEqual(params, ['pending', false]);
      return { baseFeePerGas: '0x' + (calls.length === 2 ? initial : updatedBase).toString(16), gasLimit: '0x100000' };
    };
    const price = await estimateOffer(rpc, context, order, row, fixed);
    assert.deepEqual(calls, ['eth_gasPrice', 'eth_getBlockByNumber', 'eth_estimateGas', 'eth_getBlockByNumber']);
    enter(price);
  }
  await assert.rejects(gate(450000000n), { code: 'FEE_CAP_EXCEEDED' });
  await assert.rejects(gate(440000001n, 440000007n), { code: 'SIGNED_PRICE_BELOW_REVIEWED_TIP' });
  assert.equal(enter.mock.callCount(), 0);
  await gate(444444438n); // ceil(9*base/8) + 7 == cap
  await gate(430000000n);
  await gate(0n, 7n, 0n);
  assert.deepEqual(enter.mock.calls.map(c => c.arguments[0]), [495000007n, 495000007n, 7n]);
});

test('Direct requires a separately pinned positive integer tip, never an RPC default', () => {
  const { config, ask } = setup();
  for (const approvedTipWei of [undefined, null, '1', -1, 0, 0.1, 500000001]) {
    const review = { ...config.review, approvedTipWei };
    assert.throws(() => bindOperator({ ...config, review, approvedReviewSha256: sha256(encode(review)) }, ask),
      /INVALID_APPROVED_TIP/);
  }
  assert.throws(() => bindOperator({ ...config, review: { ...config.review, approvedTipWei: 2 } }, ask), /OPERATOR_PIN/);
});

test('Direct binds witnessed enrollment, installation, decision and absolute close independently', async () => {
  const { config, context, make, ask } = setup();
  const { enrollment, review, pins } = config;
  assert.equal(verifyEnrollment(enrollment, review.enrollmentSha256), review.publicKey);
  for (const patch of [{ operator: 'other' }, { witness: 'other' }, { challenge: 'f'.repeat(64) }, { extra: true }]) {
    const bytes = encode({ ...JSON.parse(enrollment), ...patch });
    assert.throws(() => verifyEnrollment(bytes, sha256(bytes)), /INVALID_ENROLLMENT/);
  }
  assert.throws(() => bindOperator({ ...config, pins: { ...pins, wrapper: 'e'.repeat(64) } }, ask), /INSTALLATION_PIN/);
  assert.throws(() => bindOperator({ ...config, review: { ...review, loadMs: 79 } }, ask), /OPERATOR_PIN/);
  const order = make('FUNDING');
  const { decide } = bindOperator(config, ask);
  const { id, from, to, nonce, data, valueWei, gasLimit } = context.profile.funding[0];
  const journal = { ...order, chainId: '11155111', claimSha256: sha256('claim'), authoritySha256: sha256(encode(order)),
    aborts: [], permits: [], records: [{ operationId: id, status: 'AWAITING_SIGNER', signAttempted: false,
      unsigned: { from, to, nonce, data, valueWei, gasLimit, gasPriceWei: '1' } }] };
  // A valid detached signature is reviewable but cannot grant a live permit
  // without independently bounded time, even on a synchronized host.
  let detached;
  await assert.rejects(requestPermit(order, journal, async input => (detached = await decide(input)),
    () => 1100, 1020), { code: 'CLOCK_BOUND_REQUIRED' });
  assert.deepEqual(journal.permits, []);
  assert.equal(detached.expiresAt, 1450);
  const cold = { ...journal, permits: [detached] };
  verifyActivePermits(order, cold);
  const repriced = structuredClone(cold);
  repriced.records[0].unsigned.gasPriceWei = '2';
  assert.throws(() => verifyActivePermits(order, repriced), /PERMIT_NOT_APPROVED/);
  cold.claimSha256 = sha256('substitute');
  assert.throws(() => verifyActivePermits(order, cold), /PERMIT_NOT_APPROVED/);
  assert.throws(() => make('BOOTSTRAP', 16), /PREFIX_NOT_AUTHORIZED/);
  assert.equal(make('BOOTSTRAP', 15).toPrefix, 17);
});

const observation = ms => ({ observedAt: new Date(ms).toISOString(), status: 'MEASURED_NOT_AUTHORIZED',
  currentErrorBoundUs: 1001, coverageFromMs: 1010 });

test('Direct checks the uncertain opening, original quote coverage and both edges of the session', () => {
  const order = setup().make('FUNDING'), approval = { quotedAt: 1020, issuedAt: 1100, expiresAt: 1450 };
  assert.throws(() => directMargin(order, { ...observation(1001), coverageFromMs: 995 }), /AUTHORITY_EXPIRED/);
  assert.throws(() => directMargin(order, observation(1448)), /AUTHORITY_EXPIRED/);
  assert.throws(() => directMargin(order, observation(1101), 'load', approval), /PERMIT_EXPIRED/);
  assert.equal(directMargin(order, observation(1102), 'load', approval), 266);
  assert.throws(() => directMargin(order, observation(1102), 'sign', approval), /SIGN_GATE_TIMING_REQUIRED/);
  assert.throws(() => directMargin(order, observation(1380), 'sign', approval, 25, 1388), /INSUFFICIENT_OPERATOR_MARGIN/);
  assert.throws(() => directMargin(order, { ...observation(1150), coverageFromMs: 1021 }, 'load', approval), /QUOTE_NOT_COVERED/);
  for (const patch of [{ currentErrorBoundUs: null }, { currentErrorBoundUs: 0 }, { status: 'HOLD' }])
    assert.throws(() => directMargin(order, { ...observation(1150), ...patch }, 'load', approval), /CLOCK_BOUND_REQUIRED/);
});

test('Direct rejects equality at each remaining-path floor for session, approval and error-adjusted quote', () => {
  const order = setup().make('FUNDING');
  for (const [sessionClose, expiresAt, deadline] of [[1450, 1450, 1450], [1600, 1410, 1410], [1600, 1520, 1518]]) {
    const approval = { quotedAt: 1020, issuedAt: 1100, expiresAt };
    const session = { ...order, expiresAt: new Date(sessionClose).toISOString() };
    for (const [phase, cost, gate] of [['load', 80, 0], ['sign', 20, 0], ['sign', 70, 30], ['dispatch', 10, 0]]) {
      const atFloor = deadline - 2 - cost;
      assert.equal(directMargin(session, observation(atFloor - 1), phase, approval, gate), 1);
      assert.throws(() => directMargin(session, observation(atFloor), phase, approval, gate), /INSUFFICIENT_OPERATOR_MARGIN/);
    }
  }
});

// Independent wire encoder. Only synthetic Ed25519 keys, never an EOA.
function activationFixture(f) {
  const pair = generateKeyPairSync('ed25519');
  const issuer = 'nvdungmim', { accountsSha256, profileSha256 } = f.context;
  const root = { issuer, publicKey: pair.publicKey, caseId, accountsSha256 };
  const intakeBytes = encode({ status: 'EXTERNAL_INTAKE_RECONCILED_K2', chainId: '11155111', caseId,
    accountsSha256, profileSha256, reconciliationSha256: sha256('synthetic intake') });
  function issue(order, dependency = intakeBytes, chain = '11155111', dossier = 'sc10-fresh-txr1-20261219-01') {
    const authorityBytes = encode(order), inventorySha256 = sha256(authorityBytes);
    const stage = order.stage, funding = stage === 'FUNDING', prerequisiteSha256 = sha256(dependency);
    const message = encode(['SC10/TX-r1/STAGE/v1', dossier, chain, issuer, stage, inventorySha256,
      funding ? 'EXTERNAL_INTAKE_RECONCILED_K2' : 'F6_COMPLETE_K2', prerequisiteSha256]);
    const signature = sign(null, message, pair.privateKey).toString('hex');
    return { authorityBytes, approvedAuthoritySha256: inventorySha256, approvedReviewSha256: f.config.approvedReviewSha256,
      activationBytes: encode({ inventorySha256, issuer, stage, prerequisiteSha256, signature }),
      ...(funding ? { intakeBytes: dependency } : { fundingJournalBytes: dependency, approvedFundingJournalSha256: prerequisiteSha256 }) };
  }
  return { root, issue };
}

test('stage admission rejects untrusted, stale, cross-domain, incomplete and substituted evidence', () => {
  const f = setup(), { root, issue } = activationFixture(f);
  const order = f.make('FUNDING'), input = issue(order), grant = JSON.parse(input.activationBytes);
  const reject = (candidate, trust = root, now = 1100) =>
    assert.throws(() => verifyStageEvidence(trust, candidate, now), /DIRECT_NOT_ACTIVATED|Invalid public JSON/);
  for (const activationBytes of [undefined, Buffer.from('{'), encode({}), encode({ ...grant, publicKey: 'self' }),
    encode({ ...grant, signature: '0'.repeat(128) }), encode({ ...grant, issuer: 'dung0611' }),
    encode({ ...grant, stage: 'BOOTSTRAP' })]) reject({ ...input, activationBytes });
  for (const trust of [null, activationFixture(f).root, { ...root, issuer: 'other' },
    { ...root, accountsSha256: sha256('other') }]) reject(input, trust);
  for (const time of [999, 1450, NaN]) reject(input, root, time);
  reject(issue(order, undefined, '1'));
  reject(issue(order, undefined, '11155111', 'other'));
  reject(issue(order, encode({ ...JSON.parse(input.intakeBytes), status: 'PENDING' })));
  reject({ ...input, intakeBytes: undefined });
  reject({ ...input, intakeBytes: encode({}) });
  reject({ ...input, approvedReviewSha256: sha256('other') });
  for (const patch of [{ stage: 'DEMO' }, { fromPrefix: 6, toPrefix: 8 }, { owner: 'other' },
    { caseId: caseId.replace(/1$/, '2') }, { accountsSha256: sha256('other') }, { deploymentSource: '0'.repeat(40) }])
    reject(issue({ ...order, ...patch }));
  for (const patch of [{ profileSha256: sha256('other') }, { helperSha: '1'.repeat(40) }, { sessionId: 'renew' },
    { expiresAt: new Date(1600).toISOString() }, { prefixProofSha256: sha256('other') },
    ...['installationSha256', 'enrollmentSha256', 'packetSha256'].map(key => ({ review: { ...order.review, [key]: sha256('other') } }))]) {
    const changed = { ...order, ...patch };
    reject({ ...issue(changed), approvedReviewSha256: sha256(encode(changed.review)), activationBytes: input.activationBytes });
  }
  const b = f.make('BOOTSTRAP');
  reject(issue(b, encode({})));
  reject(issue(b, encode({ different: true })));
  reject({ ...issue(b, encode({})), fundingJournalBytes: undefined });
  reject({ ...issue(b, encode({})), activationBytes: input.activationBytes });
  reject({ ...input, activationBytes: issue(f.make('FUNDING', 2)).activationBytes });
  assert.throws(() => requireActivation({ ...input, root }), /DIRECT_NOT_ACTIVATED/);
});

test('one installation: profile → plan → packet → enrollment → 3 F and 7 B inventories, 23 cold decisions', async () => {
  const f = setup(), { root, issue } = activationFixture(f), { decide } = bindOperator(f.config, f.ask);
  const history = [], intents = new Set();
  for (const stage of ['FUNDING', 'BOOTSTRAP']) {
    // Model the retained F6 export as a digest dependency only. The executor
    // still requires originalFunding and a canonical chain replay.
    const dependency = stage === 'BOOTSTRAP' ? encode({ status: 'COMPLETE_K2', stage: 'FUNDING', chainId: '11155111',
      confirmations: '2', caseId, helperSha: f.config.pins.helper, profileSha256: f.context.profileSha256,
      format: 'dao-budget-sc10-funding-campaign-evidence-v1', deploymentSource: SOURCE, segmentSize: 2,
      campaignId: `direct-funding-${caseId}`, historySha256: sha256(encode(history)), prefixProofSha256: sha256('F proof'),
      accountsSha256: f.context.accountsSha256,
      history: history.map(j => ({ claim: { fromPrefix: j.fromPrefix, toPrefix: j.toPrefix }, journal: j })) }) : undefined;
    for (const prefix of stage === 'FUNDING' ? [0, 2, 4] : [0, ...bounded.ends.slice(0, -1)]) {
      const order = { ...f.make(stage, prefix), sessionId: `${stage}-${prefix}`, historySha256: sha256(encode(history)) };
      if (dependency) order.fundingJournalSha256 = sha256(dependency);
      const input = issue(order, dependency);
      verifyStageEvidence(root, input, 1000);
      verifyStageEvidence(root, input, 1449);
      const journal = { ...order, chainId: '11155111', claimSha256: sha256(order.sessionId),
        authoritySha256: input.approvedAuthoritySha256, aborts: [], permits: [], records: [] };
      for (let i = prefix; i < order.toPrefix; i++) {
        const { id, from, to, nonce, data, valueWei, gasLimit } = f.context.profile[stage.toLowerCase()][i];
        const row = { operationId: id, status: 'AWAITING_SIGNER', signAttempted: false,
          unsigned: { from, to, nonce, data, valueWei, gasLimit, gasPriceWei: '1' } };
        journal.records.push(row);
        let detached;
        await assert.rejects(requestPermit(order, journal, async request => (detached = await decide(request)),
          () => 1100, 1020), { code: 'CLOCK_BOUND_REQUIRED' });
        assert.equal(journal.permits.length, i - prefix);
        intents.add(detached.intent);
        journal.permits.push(detached);
        verifyActivePermits(order, journal);
        assert.throws(() => verifyActivePermits(order, { ...journal, claimSha256: sha256('replay') }), /PERMIT_NOT_APPROVED/);
        const transactionHash = '0x' + sha256(id);
        Object.assign(row, { status: 'CONFIRMED_K2', transactionHash, receipt: { transactionHash } });
      }
      history.push(journal);
    }
  }
  assert.equal(intents.size, 23);
  assert.deepEqual(history.map(j => j.toPrefix), [2, 4, 6, 3, 5, 8, 10, 13, 15, 17]);
});

for (const stage of ['FUNDING', 'BOOTSTRAP']) test(`Direct ${stage} refuses valid inventory before access, even in local mode`, async t => {
  const { config, make, context } = setup();
  const order = make(stage), authorityBytes = encode(order);
  const binding = { ...order, deployer: context.accounts.deployer, inputPaths: ['/profile', '/accounts', '/inventory', '/plan'] };
  assert.throws(() => createDirectStore({ ...binding, ledgerDirectory: '/tmp/alternative' }), /INVALID_DIRECT_STORE/);
  const store = createDirectStore(binding);
  const denied = t.mock.fn(() => { throw new Error('unexpected capability'); });
  const execute = stage === 'FUNDING' ? executeFundingSegment : executeBootstrapSegment;
  const { root, issue } = activationFixture({ context, config });
  const signed = issue(order, stage === 'FUNDING' ? undefined : encode({}));
  for (const extra of [{}, { ...signed, root, trustedAuthority: root, recoverBeforeCapability: true }])
    await assert.rejects(execute({ ...config.input, store, schedule: bounded, clock: undefined, campaignId: order.campaignId,
      authorityBytes, approvedAuthoritySha256: sha256(authorityBytes), approvedReviewSha256: config.approvedReviewSha256,
      ...(stage === 'BOOTSTRAP' && { fundingJournalBytes: encode({}), approvedFundingJournalSha256: sha256('{}') }),
      ...extra, bootstrapAudit: denied, rpc: denied, loadSigner: denied, decide: denied }), { code: 'DIRECT_NOT_ACTIVATED' });
  assert.equal(denied.mock.callCount(), 0);
});

test('single and batch reads expose HTTP 429 to bounded refresh without transport-level retries', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  const rpc = readonlyRpc();
  await assert.rejects(rpc('eth_blockNumber'), { status: 429 });
  await assert.rejects(rpc('eth_call', [{ data: '0x' }, '0xa']), { status: 429 });
  assert.throws(() => rpc('eth_sendRawTransaction'), /READ_ONLY_METHOD_DENIED/);
  assert.equal(fetch.mock.callCount(), 2);
});
