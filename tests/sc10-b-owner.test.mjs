import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { once } from 'node:events';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { rowAuthority, verifyInstallation } from '../scripts/sc10_option_b_authority.mjs';
import { serveOwner, signActivation, signInventory } from '../scripts/sc10_option_b_owner.mjs';
import { decisionBytes } from '../scripts/sc10_tx_operator.mjs';
import { checkClaim, digest, intent, sessionBytes } from './helpers/sc10-b-ledger.mjs';

function disposable() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('hex'),
    sign: bytes => sign(null, bytes, privateKey).toString('hex') };
}

async function fixture() {
  const issuer = disposable(), owner = disposable();
  const plan = [{ stage: 'FUNDING', from: `0x${'1'.repeat(40)}`, to: `0x${'2'.repeat(40)}`,
    nonce: '0', valueWei: '1000', data: '0x', gasLimit: '21000' }];
  const review = { publicKey: owner.publicKey, packetSha256: digest(plan), enrollmentSha256: 'a'.repeat(64),
    installationSha256: 'b'.repeat(64), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000, approvedTipWei: 1 };
  const trust = { issuerPublicKey: issuer.publicKey, caseId: `sc10-fresh-${randomUUID()}`,
    accountsSha256: 'd'.repeat(64), providerOrigin: 'https://provider.invalid' };
  const pins = { inventorySha256: 'e'.repeat(64), lifetimeMs: 480000, providerOrigin: trust.providerOrigin };
  const binding = { mode: 'SEPOLIA', review, pins, campaignId: `option-b-${trust.caseId}`, accountsSha256: trust.accountsSha256,
    createdAt: new Date(0).toISOString(), cap: '1000' };
  const index = 0, previous = 'f'.repeat(64);
  const installation = await signInventory(trust, binding, issuer.sign);
  const activation = await signActivation(trust, binding, index, previous, { createdAt: 1000, expiresAt: 481000 }, issuer.sign);
  const clock = { at: 1000, revoked: false, approvals: 0, signatures: 0 };
  return { trust, binding, plan, index, previous, installation, activation, clock, owner, issuer,
    now: () => clock.at,
    checkAuthority() { assert.ok(!clock.revoked, 'REVOKED'); },
    approve({ grant }) { clock.approvals++; return `APPROVE_ONCE ${grant}`; },
    sign(bytes) { clock.signatures++; return owner.sign(bytes); } };
}

test('issuer produces verifier-compatible files only for the pinned inventory, row, seal and bounded window', async () => {
  const { trust, binding, previous, installation, activation, owner, issuer } = await fixture();
  verifyInstallation(trust, binding, installation.signature);
  rowAuthority(trust.issuerPublicKey, binding, 0, previous, activation)(1001);
  assert.throws(() => rowAuthority(trust.issuerPublicKey, binding, 1, previous, activation), /ACTIVATION_MISMATCH/);
  assert.throws(() => rowAuthority(trust.issuerPublicKey, binding, 0, 'c'.repeat(64), activation), /ACTIVATION_MISMATCH/);
  await assert.rejects(signInventory(trust, binding, owner.sign), /INSTALLATION_SIGNATURE/);
  await assert.rejects(signActivation(trust, binding, 0, previous, activation, owner.sign), /ACTIVATION_MISMATCH/);
  const denied = () => assert.fail('out-of-scope issuer call');
  await assert.rejects(signInventory({ ...trust, issuerPublicKey: owner.publicKey }, binding, denied), /SEPARATE_AUTHORITY/);
  await assert.rejects(signInventory({ ...trust, caseId: 'different' }, binding, denied), /CASE_PIN/);
  await assert.rejects(signActivation(trust, binding, 30, previous, activation, denied), /ROW_INDEX/);
  await assert.rejects(signActivation(trust, binding, 0, previous, { ...activation, expiresAt: 481001 }, denied), /ACTIVATION_WINDOW/);
  const changed = { ...binding, pins: { ...binding.pins, inventorySha256: '7'.repeat(64) } };
  const next = await signInventory(trust, changed, issuer.sign);
  assert.throws(() => verifyInstallation(trust, binding, next.signature), /INSTALLATION_SIGNATURE/);
});

// Exercise the real CLI client on an anonymous fd4. No test listener, service,
// private key, provider or device is shared with the executor.
test('a three-minute human review precedes the session and live quote on fd4', async t => {
  const state = await fixture();
  const { binding, plan, previous, clock } = state;
  const accepted = clock.at + 180000;
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { Socket } from 'node:net';
    import { decisionChannel } from './scripts/sc10_option_b_cli.mjs';
    import { operationalReviewer } from './tests/helpers/sc10-b-ledger.mjs';
    const { binding, plan, previous, accepted } = JSON.parse(process.argv[1]);
    const socket = new Socket({ fd: 4, readable: true, writable: true });
    const channel = decisionChannel(socket);
    const reviewer = operationalReviewer(plan, () => accepted, binding.review, channel);
    const session = await reviewer.decide(binding, 0, previous, binding.cap, channel.approve);
    console.log(JSON.stringify(await session.quote(price => price)));
    socket.destroy();`, JSON.stringify({ binding, plan, previous, accepted })], {
    cwd: new URL('../', import.meta.url), stdio: ['ignore', 'pipe', 'pipe', 'ignore', 'pipe'] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = '', errors = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { errors += data; });
  const closed = once(child, 'close');
  await serveOwner(child.stdio[4], { ...state, approve(request) {
    assert.equal(clock.signatures, 0);
    clock.at = accepted;
    return state.approve(request);
  } });
  assert.equal((await closed)[0], 0, errors);
  const claim = JSON.parse(output);
  checkClaim(binding, plan, 0, previous, claim);
  assert.equal(claim.session.openedAt, accepted);
  assert.equal(claim.approval.quotedAt, accepted);
  assert.equal(claim.approval.expiresAt, accepted + 60000);
  assert.equal(clock.approvals, 1);
  assert.equal(clock.signatures, 2);
});

function frames({ binding, previous, plan, owner, clock }) {
  const row = intent(binding, 0, previous, structuredClone(plan[0]), binding.cap, randomUUID());
  const { lifetimeMs } = binding.pins;
  const request = { row, lifetimeMs, grant: digest({ row, lifetimeMs }) };
  const openedAt = clock.at, closesAt = openedAt + lifetimeMs;
  const opening = sessionBytes(row, openedAt, closesAt);
  const session = { openedAt, closesAt, signature: owner.sign(opening) };
  const approval = { operator: 'dung0611', intent: digest({ row, session }), quotedAt: openedAt,
    issuedAt: openedAt, expiresAt: openedAt + binding.review.quoteMs };
  return [{ ordinal: 0, request }, { ordinal: 1, messageBase64: opening.toString('base64') },
    { ordinal: 2, messageBase64: decisionBytes(approval).toString('base64') }];
}

async function reject(state, packets, expected, signatures) {
  let replies = '', cursor = 0;
  const socket = new Duplex({
    read() { this.push(cursor === packets.length ? null : JSON.stringify(packets[cursor++]) + '\n'); },
    write(bytes, encoding, done) { replies += bytes; done(); },
    allowHalfOpen: true,
  });
  const result = serveOwner(socket, state);
  await assert.rejects(result, expected);
  assert.equal(state.clock.signatures, signatures);
  assert.ok((replies.match(/^[a-f0-9]{128}$/gm)?.length ?? 0) < 2, 'released second signature');
}

for (const field of ['challenge', 'chainId', 'previous', 'deployment', 'price', 'create', 'maximumWei',
  'from', 'to', 'nonce', 'data', 'valueWei', 'gasLimit']) {
  test(`owner refuses recomputed grant with substituted ${field} before human review`, async () => {
    const state = await fixture(), packets = frames(state);
    const { request } = packets[0], { row, lifetimeMs } = request;
    const target = Object.hasOwn(row, field) ? row : row.op;
    target[field] = '9';
    request.grant = digest({ row, lifetimeMs });
    await reject(state, packets, field === 'challenge' ? /ROW_CHALLENGE/ : /OWNER_INTENT/, 0);
    assert.equal(state.clock.approvals, 0);
  });
}

for (const [fault, expected, signatures] of [
  ['refusal', /REVIEW_REQUIRED/, 0], ['expired review', /ACTIVATION_EXPIRED/, 0],
  ['old opening', /SESSION_TIME/, 0], ['wrong opening', /SESSION_SCOPE/, 0],
  ['duplicate opening', /DECISION_ORDER/, 1], ['unrelated quote', /DECISION_SCOPE/, 1],
  ['revoked', /REVOKED/, 1], ['late signature', /QUOTE_EXPIRED/, 2],
]) {
  test(`owner withholds transaction approval: ${fault}`, async () => {
    const state = await fixture(), packets = frames(state);
    const { approve, sign, clock } = state;
    if (fault === 'refusal') state.approve = () => 'APPROVE_ONCE';
    if (fault === 'expired review' || fault === 'old opening') state.approve = request => {
      clock.at += fault === 'expired review' ? 480000 : 100;
      return approve(request);
    };
    if (fault === 'wrong opening') packets[1] = frames(state)[1];
    if (fault === 'duplicate opening') packets[2] = packets[1];
    if (fault === 'unrelated quote') packets[2] = frames(state)[2];
    state.sign = bytes => {
      const signature = sign(bytes);
      if (fault === 'revoked') clock.revoked = true;
      if (fault === 'late signature' && clock.signatures === 2) clock.at += 40000;
      return signature;
    };
    await reject(state, packets, expected, signatures);
  });
}
