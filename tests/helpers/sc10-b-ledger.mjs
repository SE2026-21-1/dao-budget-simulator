// Synthetic reviewer and public, append-only witness. The independent owner
// keeps the last seal outside the executor. No secret or raw tx goes to disk.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign, verify } from 'node:crypto';
import { link, mkdir, readdir, unlink, open } from 'node:fs/promises';
import { join } from 'node:path';
import { Transaction, getCreateAddress, keccak256 } from 'ethers';
import { persistCheckpoint, loadCheckpoint } from '../../scripts/sc10_checkpoint.mjs';
import { sha256, uint } from '../../scripts/sc10_case_profile.mjs';
import { decisionBytes, operatorKey, verifyDecision } from '../../scripts/sc10_tx_operator.mjs';
import { enroll } from './sc10-b-evidence.mjs';

export const digest = x => sha256(JSON.stringify(x));
export const steps = ['CLAIMED', 'SIGNED', 'DISPATCHING', 'SUBMITTED', 'CONFIRMED_K2'];
export function request(op, price) {
  return { type: 0, chainId: 11155111, nonce: Number(op.nonce), to: op.to, data: op.data,
    value: uint(op.valueWei), gasLimit: uint(op.gasLimit), gasPrice: uint(price) };
}
export function verifySigned(tx, op, price, hash) {
  assert.equal(tx.unsignedHash, Transaction.from(request(op, price)).unsignedHash, 'SIGNED_INTENT');
  assert.equal(tx.from, op.from, 'SIGNED_SENDER');
  assert.equal(tx.hash, hash, 'SIGNED_HASH');
}

function intent(binding, index, previous, op, price, challenge) {
  assert.ok(uint(price) > 0n && uint(price) <= uint(binding.cap), 'FEE_CAP');
  const create = op.createdRole ? getCreateAddress({ from: op.from, nonce: op.nonce }) : null;
  if (create) assert.equal(create, binding.creates[index - 6]);
  return { domain: 'OWNED_ANVIL_OPTION_B_ONLY', deployment: digest(binding), index, previous, op, price,
    chainId: '11155111', type: 0, create, maximumWei: String(uint(op.valueWei) + uint(op.gasLimit) * uint(price)), challenge };
}

const sessionBytes = (row, openedAt, closesAt) =>
  Buffer.from(JSON.stringify(['OPTION_B_ONE_ROW_V1', digest(row), openedAt, closesAt]));

// Enrollment identifies the reviewer; it never grants spending authority.
// Every row has a separate decision. Slow review consumes no market quote.
export function reviewer(plan, now) {
  const pair = generateKeyPairSync('ed25519');
  const review = { publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex'),
    packetSha256: digest(plan), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
  enroll(review, pair.privateKey);
  const issued = new Set();
  return { review, async decide(binding, index, previous, price, reviewOnce) {
    assert.equal(digest(plan), review.packetSha256);
    assert.ok(!issued.has(index), 'DUPLICATE_CLAIM');
    const row = intent(binding, index, previous, plan[index], price, randomUUID());
    const lifetimeMs = binding.pins.lifetimeMs;
    const grant = digest({ row, lifetimeMs });
    const answer = await reviewOnce(structuredClone({ row, lifetimeMs, grant }));
    assert.equal(answer, `APPROVE_ONCE ${grant}`, 'REVIEW_REQUIRED');
    assert.ok(!issued.has(index), 'DUPLICATE_CLAIM');
    issued.add(index);
    const openedAt = now(), closesAt = openedAt + lifetimeMs;
    const session = { openedAt, closesAt,
      signature: sign(null, sessionBytes(row, openedAt, closesAt), pair.privateKey).toString('hex') };
    let revoked = false, used = false;
    function active() {
      const at = now();
      assert.ok(!revoked && at >= openedAt && at < closesAt, 'SESSION_EXPIRED_OR_REVOKED');
    }
    return { openedAt, active, revoke() { revoked = true; },
      async quote(estimate) {
        active();
        assert.ok(!used, 'QUOTE_ALREADY_USED');
        used = true;
        const quotedAt = now(), expiresAt = Math.min(quotedAt + review.quoteMs, closesAt);
        assert.equal(await estimate(uint(price)), uint(price), 'CHANGED_PRICE');
        active();
        const approval = { decision: 'APPROVE_ONCE', operator: 'DISPOSABLE_REVIEWER',
          intent: digest({ row, session }), quotedAt, issuedAt: now(), expiresAt };
        assert.ok(expiresAt - approval.issuedAt > review.loadMs, 'EXPIRED');
        approval.signature = sign(null, decisionBytes(approval), pair.privateKey).toString('hex');
        return { row, session, approval };
      },
      authorize(claim) {
        active();
        assert.equal(claim.session.signature, session.signature, 'SESSION_MISMATCH');
      } };
  } };
}

export function checkClaim(binding, plan, index, previous, { row, session, approval }) {
  assert.deepEqual(row, intent(binding, index, previous, plan[index], row.price, row.challenge), 'CLAIM_SCOPE');
  assert.equal(approval.decision, 'APPROVE_ONCE');
  assert.equal(approval.operator, 'DISPOSABLE_REVIEWER');
  const { openedAt, closesAt, signature } = session;
  assert.ok(Number.isSafeInteger(openedAt) && openedAt >= Date.parse(binding.createdAt)
    && closesAt === openedAt + binding.pins.lifetimeMs && approval.quotedAt >= openedAt, 'SESSION_SCOPE');
  assert.match(signature, /^[0-9a-f]{128}$/);
  assert.ok(verify(null, sessionBytes(row, openedAt, closesAt), operatorKey(binding.review),
    Buffer.from(signature, 'hex')), 'SESSION_SIGNATURE');
  assert.equal(approval.intent, digest({ row, session }));
  assert.equal(approval.expiresAt, Math.min(approval.quotedAt + binding.review.quoteMs, closesAt));
  verifyDecision(binding, approval);
}

// Publish a synced file without replacement. An interrupted temp/link is an
// unresolved tail, not an empty slot. Never infer the head from directory order.
export async function ledger(root, binding, plan, pin) {
  const directory = join(root, 'option-b-ledger');
  const path = n => join(directory, String(n));
  const unresolved = pin && pin.count % steps.length !== 0;
  let signable = false;
  if (!pin) {
    await mkdir(directory, { mode: 0o700 });
    pin = { count: 0, seal: await persistCheckpoint(path(0), binding) };
  }
  async function checkSize() {
    assert.equal((await readdir(directory)).length, pin.count + 1, 'STALE_OR_AMBIGUOUS_TAIL');
  }
  async function current() {
    await checkSize();
    return loadCheckpoint(path(pin.count), pin.seal);
  }
  async function read() {
    await checkSize();
    let seal = pin.seal;
    const entries = Array(pin.count);
    for (let n = pin.count; n; n--) {
      const entry = await loadCheckpoint(path(n), seal);
      const index = Math.floor((n - 1) / steps.length);
      assert.equal(entry.index, index);
      assert.equal(entry.phase, steps[(n - 1) % steps.length]);
      if (entry.phase === 'CLAIMED') checkClaim(binding, plan, index, entry.previous, entry);
      entries[n - 1] = entry;
      seal = entry.previous;
    }
    assert.deepEqual(await loadCheckpoint(path(0), seal), binding, 'INVENTORY');
    for (const [i, entry] of entries.entries()) {
      if (entry.phase === 'CLAIMED') {
        if (i) assert.ok(entry.session.openedAt >= entries[i - 1].at, 'SESSION_OVERLAP');
        continue;
      }
      const claim = entries[entry.index * steps.length];
      assert.ok(entry.at >= entries[i - 1].at);
      if (['SIGNED', 'DISPATCHING'].includes(entry.phase)) assert.ok(entry.at < claim.approval.expiresAt, 'EXPIRED');
      if (entry.phase !== 'SIGNED') assert.equal(entry.transactionHash, entries[i - 1].transactionHash);
    }
    return entries;
  }
  async function append(phase, data, at) {
    assert.ok(!unresolved, 'AMBIGUOUS_TAIL');
    const last = await current();
    assert.equal(phase, steps[pin.count % steps.length], 'LEDGER_ORDER');
    const index = Math.floor(pin.count / steps.length), count = pin.count + 1;
    if (phase === 'CLAIMED') {
      checkClaim(binding, plan, index, pin.seal, data);
      assert.ok(index === 0 || (last.phase === 'CONFIRMED_K2' && data.session.openedAt >= last.at), 'SESSION_OVERLAP');
      assert.ok(at >= data.approval.issuedAt && at + binding.review.loadMs < data.approval.expiresAt, 'EXPIRED');
    }
    const temp = join(directory, `pending-${randomUUID()}`);
    const seal = await persistCheckpoint(temp, { ...data, phase, index, at, previous: pin.seal });
    await link(temp, path(count));
    await unlink(temp);
    const dir = await open(directory, 'r');
    try { await dir.sync(); } finally { await dir.close(); }
    pin = { count, seal };
    signable = phase === 'CLAIMED';
    return current();
  }
  return { read, append, current, pin: () => ({ ...pin }),
    consume() {
      assert.ok(signable, 'CLAIM_NOT_LIVE');
      signable = false;
      return current();
    } };
}

// The custody closure accepts no bytes or transaction from a caller. Only
// the next authenticated, unconsumed ledger row can reach a fresh wallet.
export function custody(wallets, binding, plan) {
  const consumed = new Set();
  return async (disk, index, now, session) => {
    const claim = await disk.consume();
    assert.equal(claim.phase, 'CLAIMED');
    assert.equal(claim.index, index);
    checkClaim(binding, plan, index, claim.previous, claim);
    session.authorize(claim);
    const op = plan[index], wallet = wallets[op.role];
    assert.equal(wallet.address, op.from);
    assert.ok(!consumed.has(index), 'DUPLICATE_SIGNATURE');
    assert.ok(now() + binding.review.signMs < claim.approval.expiresAt, 'EXPIRED');
    consumed.add(index);
    const raw = await wallet.signTransaction(request(op, claim.row.price));
    const transactionHash = keccak256(raw);
    verifySigned(Transaction.from(raw), op, claim.row.price, transactionHash);
    return { raw, transactionHash };
  };
}
