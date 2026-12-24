// Public inputs only. Issuer and owner signing stay behind separate callbacks;
// producing these files does not install an issuer or enable a CLI command.
import assert from 'node:assert/strict';
import { verify } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { TARGET_AUTHORITY_TTL_SECONDS } from './sc10_authority_policy.mjs';
import { sha256 } from './sc10_case_profile.mjs';
import { activationMessage, installationScope, inventoryFromBytes, rowAuthority, verifyInstallation } from './sc10_option_b_authority.mjs';
import { decisionBytes, operatorKey } from './sc10_tx_operator.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { checkClaim, digest, intent, sessionBytes } from '../tests/helpers/sc10-b-ledger.mjs';

function policy({ mode, pins, review }) {
  assert.equal(mode, 'SEPOLIA', 'REVIEW_DOMAIN');
  assert.ok(Number.isSafeInteger(pins.lifetimeMs) && pins.lifetimeMs > 0 &&
    pins.lifetimeMs <= TARGET_AUTHORITY_TTL_SECONDS * 1000, 'SESSION_LIFETIME');
  assert.ok(Object.hasOwn(review, 'enrollmentSha256'), 'ENROLLMENT_REQUIRED');
  assert.ok(review.quoteMs <= 60000 && review.loadMs >= 20000 && review.signMs >= 13000 && review.dispatchMs >= 3000, 'ALLOWANCE');
}

function rowScope(index, previous) {
  assert.ok(Number.isSafeInteger(index) && index >= 0 && index < 30, 'ROW_INDEX');
  assert.match(previous, /^[a-f0-9]{64}$/, 'PREVIOUS_SEAL');
}

export async function produceInventory(directory, sourceRoot, trust, config, sign) {
  const inventoryBytes = Buffer.from(JSON.stringify(config, null, 2) + '\n');
  const inventorySha256 = sha256(inventoryBytes);
  const { binding } = await inventoryFromBytes(directory, sourceRoot, inventoryBytes, inventorySha256);
  const installation = await signInventory(trust, binding, sign);
  return { inventoryBytes, inventorySha256, installation, binding };
}

// For an already validated, independently pinned inventory.
export async function signInventory(trust, binding, sign) {
  policy(binding);
  const { message } = installationScope(trust, binding);
  const signature = await sign(message);
  verifyInstallation(trust, binding, signature);
  return { signature };
}

export async function signActivation(trust, binding, index, previous, { createdAt, expiresAt }, sign) {
  policy(binding);
  installationScope(trust, binding);
  rowScope(index, previous);
  const activation = { createdAt, expiresAt };
  activation.signature = await sign(activationMessage(binding, index, previous, activation));
  rowAuthority(trust.issuerPublicKey, binding, index, previous, activation);
  return activation;
}

export function writeFrame(socket, frame, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      socket.removeListener('error', onError);
      socket.removeListener('close', onClose);
      signal?.removeEventListener('abort', onAbort);
    };
    const finish = error => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else if (signal?.aborted) reject(Object.assign(new Error('OWNER_CANCELLED'), { code: 'OWNER_CANCELLED' }));
      else resolve();
    };
    const onError = error => finish(error);
    const onClose = () => finish(Object.assign(new Error('OWNER_DISCONNECTED'), { code: 'OWNER_DISCONNECTED' }));
    const onAbort = () => finish(Object.assign(new Error('OWNER_CANCELLED'), { code: 'OWNER_CANCELLED' }));
    socket.once('error', onError);
    socket.once('close', onClose);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      socket.write(frame, finish);
    } catch (error) {
      finish(error);
    }
  });
}

// Opposite end of the CLI's fd4, one socket per row. The operator supplies the
// verified campaign and independent head, never a row or trust key from fd4.
export async function serveOwner(socket, { trust, binding, plan, index, previous, installation, activation,
  now, approve, sign, checkAuthority, approvalDelivered, signal }) {
  const lines = createInterface({ input: socket, crlfDelay: Infinity });
  const incoming = lines[Symbol.asyncIterator]();
  async function receive(ordinal) {
    const { done, value } = await incoming.next();
    assert.ok(!done, 'OWNER_DISCONNECTED');
    const frame = parsePublicJson(value);
    assert.equal(frame.ordinal, ordinal, 'DECISION_ORDER');
    if (ordinal === 0) {
      assert.deepEqual(frame, { ordinal, request: frame.request }, 'REVIEW_FRAME');
      return frame.request;
    }
    const { messageBase64 } = frame;
    assert.deepEqual(frame, { ordinal, messageBase64 }, 'DECISION_FRAME');
    assert.ok(typeof messageBase64 === 'string' && messageBase64.length <= 1024, 'DECISION_FRAME');
    const fields = parsePublicJson(Buffer.from(messageBase64, 'base64'));
    return { fields, messageBase64 };
  }

  try {
    policy(binding);
    rowScope(index, previous);
    verifyInstallation(trust, binding, installation.signature);
    const authorized = rowAuthority(trust.issuerPublicKey, binding, index, previous, activation);
    const { review, pins: { lifetimeMs } } = binding;
    const key = operatorKey(review);
    assert.ok(index < plan.length && digest(plan) === review.packetSha256, 'PLAN_MISMATCH');
    let last = 0;
    function current() {
      checkAuthority();
      const at = now();
      assert.ok(Number.isSafeInteger(at) && at >= last, 'OWNER_CLOCK');
      authorized(at, review.loadMs);
      last = at;
      return at;
    }

    const request = await receive(0);
    const row = intent(binding, index, previous, plan[index], binding.cap, request.row.challenge);
    const grant = digest({ row, lifetimeMs });
    assert.deepEqual(request, { row, lifetimeMs, grant }, 'OWNER_INTENT');
    current();
    const answer = await approve(request);
    assert.equal(answer, `APPROVE_ONCE ${grant}`, 'REVIEW_REQUIRED');
    const acceptedAt = current();
    await writeFrame(socket, answer + '\n', signal);

    // Reconstruct both messages. In particular the second must depend on this
    // exact session signature, not merely the same transaction or grant.
    const first = await receive(1);
    const [, , openedAt] = first.fields;
    const closesAt = openedAt + lifetimeMs;
    assert.ok(Number.isSafeInteger(openedAt) && openedAt >= acceptedAt && openedAt <= current(), 'SESSION_TIME');
    const opening = sessionBytes(row, openedAt, closesAt);
    assert.equal(first.messageBase64, opening.toString('base64'), 'SESSION_SCOPE');
    const session = { openedAt, closesAt, signature: await sign(opening) };
    assert.match(session.signature, /^[0-9a-f]{128}$/, 'SESSION_SIGNATURE');
    assert.ok(verify(null, opening, key, Buffer.from(session.signature, 'hex')), 'SESSION_SIGNATURE');
    const signedAt = current();
    await writeFrame(socket, session.signature + '\n', signal);

    const second = await receive(2);
    const [, , , quotedAt, issuedAt] = second.fields;
    const expiresAt = Math.min(quotedAt + review.quoteMs, closesAt);
    const approval = { decision: 'APPROVE_ONCE', operator: 'dung0611', intent: digest({ row, session }), quotedAt, issuedAt, expiresAt };
    const decision = decisionBytes(approval);
    assert.equal(second.messageBase64, decision.toString('base64'), 'DECISION_SCOPE');
    assert.ok(Number.isSafeInteger(quotedAt) && Number.isSafeInteger(issuedAt) &&
      signedAt <= quotedAt && quotedAt <= issuedAt && issuedAt <= current(), 'DECISION_TIME');
    assert.ok(last + review.loadMs < expiresAt, 'QUOTE_EXPIRED');
    approval.signature = await sign(decision);
    checkClaim(binding, plan, index, previous, { row, session, approval });
    assert.ok(current() + review.loadMs < expiresAt, 'QUOTE_EXPIRED');
    await writeFrame(socket, approval.signature + '\n', signal);
    approvalDelivered?.();
    socket.end(() => socket.destroy());
  } catch (error) {
    socket.destroy();
    throw error;
  } finally {
    lines.close();
  }
}
