// One-row review and public, append-only witness. The independent owner
// keeps the last seal outside the executor. No secret or raw tx goes to disk.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign, verify } from 'node:crypto';
import { link, mkdir, readdir, unlink, open } from 'node:fs/promises';
import { join } from 'node:path';
import { Transaction, getCreateAddress, keccak256 } from 'ethers';
import { persistCheckpoint, loadCheckpoint } from '../../scripts/sc10_checkpoint.mjs';
import { sha256, uint } from '../../scripts/sc10_case_profile.mjs';
import { loadCaseSigner } from '../../scripts/sc10_case_signers.mjs';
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

export function intent(binding, index, previous, op, price, challenge) {
  assert.match(challenge, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, 'ROW_CHALLENGE');
  assert.ok(uint(price) > 0n && uint(price) <= uint(binding.cap), 'FEE_CAP');
  const create = op.createdRole ? getCreateAddress({ from: op.from, nonce: op.nonce }) : null;
  if (create) assert.equal(create, binding.creates[index - 6]);
  const domain = binding.mode === 'SEPOLIA' ? 'SC10_SEPOLIA_OPTION_B_V1:dung0611' : 'OWNED_ANVIL_OPTION_B_ONLY';
  return { domain, deployment: digest(binding), index, previous, op, price,
    chainId: '11155111', type: 0, create, maximumWei: String(uint(op.valueWei) + uint(op.gasLimit) * uint(price)), challenge };
}

export const sessionBytes = (row, openedAt, closesAt) =>
  Buffer.from(JSON.stringify(['OPTION_B_ONE_ROW_V1', digest(row), openedAt, closesAt]));

// Enrollment identifies the reviewer; it never grants spending authority.
// Every row has a separate decision. Slow review consumes no market quote.
export function reviewer(plan, now) {
  const pair = generateKeyPairSync('ed25519');
  const review = { publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex'),
    packetSha256: digest(plan), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
  enroll(review, pair.privateKey);
  return oneRowReviewer(plan, now, review, bytes => sign(null, bytes, pair.privateKey).toString('hex'), false);
}

function livePolicy(review, plan) {
  assert.ok(Object.hasOwn(review, 'enrollmentSha256'), 'ENROLLMENT_REQUIRED');
  operatorKey(review);
  assert.equal(review.packetSha256, digest(plan), 'PLAN_MISMATCH');
}

export function operationalReviewer(plan, now, review, signMessage) {
  livePolicy(review, plan);
  return oneRowReviewer(structuredClone(plan), now, Object.freeze({ ...review }), signMessage, true);
}

function oneRowReviewer(plan, now, review, signMessage, live) {
  const issued = new Set();
  return { review, async decide(binding, index, previous, price, reviewOnce) {
    assert.equal(binding.mode === 'SEPOLIA', live, 'REVIEW_DOMAIN');
    assert.deepEqual(binding.review, review, 'REVIEW_POLICY');
    assert.ok(Number.isSafeInteger(index) && index >= 0 && index < plan.length, 'ROW_INDEX');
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
      signature: await signMessage(sessionBytes(row, openedAt, closesAt)) };
    if (live) {
      verifySession(row, session, review);
      assert.equal(row.deployment, digest(binding), 'CLAIM_SCOPE');
    }
    let revoked = false, used = false;
    function active() {
      const at = now();
      assert.ok(!revoked && at >= openedAt && at < closesAt, 'SESSION_EXPIRED_OR_REVOKED');
    }
    active();
    return { openedAt, active, revoke() { revoked = true; },
      async quote(estimate) {
        active();
        assert.ok(!used, 'QUOTE_ALREADY_USED');
        used = true;
        const quotedAt = now(), expiresAt = Math.min(quotedAt + review.quoteMs, closesAt);
        assert.equal(await estimate(uint(price)), uint(price), 'CHANGED_PRICE');
        active();
        const approval = { decision: 'APPROVE_ONCE', operator: live ? 'dung0611' : 'DISPOSABLE_REVIEWER',
          intent: digest({ row, session }), quotedAt, issuedAt: now(), expiresAt };
        assert.ok(expiresAt - approval.issuedAt > review.loadMs, 'EXPIRED');
        approval.signature = await signMessage(decisionBytes(approval));
        if (live) {
          checkClaim(binding, plan, index, previous, { row, session, approval });
          active();
          assert.ok(now() + review.loadMs < expiresAt, 'EXPIRED');
        }
        return { row, session, approval };
      },
      authorize(claim) {
        active();
        assert.equal(claim.session.signature, session.signature, 'SESSION_MISMATCH');
      } };
  } };
}

function verifySession(row, { openedAt, closesAt, signature }, review) {
  assert.match(signature, /^[0-9a-f]{128}$/);
  assert.ok(verify(null, sessionBytes(row, openedAt, closesAt), operatorKey(review),
    Buffer.from(signature, 'hex')), 'SESSION_SIGNATURE');
}

export function checkClaim(binding, plan, index, previous, { row, session, approval }) {
  assert.deepEqual(row, intent(binding, index, previous, plan[index], row.price, row.challenge), 'CLAIM_SCOPE');
  const campaign = approval.decision === 'CAMPAIGN_APPROVED';
  if (campaign) {
    const first = approval.scope === 'M2_FUNDING' ? approval.fromPrefix : 6;
    const last = approval.scope === 'M2_FUNDING' ? approval.toPrefix : 23;
    assert.ok(index >= first && index < last, 'CAMPAIGN_INDEX');
    assert.equal(approval.operator, 'dung0611');
    assert.equal(approval.campaignSha256, digest(plan.slice(first, last)), 'CAMPAIGN_SCOPE');
    assert.equal(session.campaignSha256, approval.campaignSha256, 'CAMPAIGN_SCOPE');
    assert.equal(approval.intent, digest({ row, session }));
    assert.ok(Number.isSafeInteger(session.openedAt) && Number.isSafeInteger(session.closesAt)
      && session.closesAt > session.openedAt && approval.quotedAt >= session.openedAt
      && approval.expiresAt === session.closesAt, 'CAMPAIGN_SESSION');
    return;
  }
  assert.equal(approval.decision, 'APPROVE_ONCE');
  const live = binding.mode === 'SEPOLIA';
  if (live) livePolicy(binding.review, plan);
  assert.equal(approval.operator, live ? 'dung0611' : 'DISPOSABLE_REVIEWER');
  const { openedAt, closesAt } = session;
  assert.ok(Number.isSafeInteger(openedAt) && openedAt >= Date.parse(binding.createdAt)
    && closesAt === openedAt + binding.pins.lifetimeMs && approval.quotedAt >= openedAt, 'SESSION_SCOPE');
  verifySession(row, session, binding.review);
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
    return publish(phase, data, at);
  }
  async function publish(phase, data, at) {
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
  // Cold recovery has no signing capability. Reconciliation and effect
  // observation happen outside; bind their result to the entire sealed row.
  async function settle(record, effect, at) {
    assert.ok(unresolved, 'NOT_COLD_TAIL');
    const entries = await read(), tail = entries.at(-1);
    assert.ok(['DISPATCHING', 'SUBMITTED'].includes(tail.phase), 'AMBIGUOUS_TAIL');
    assert.ok(Number.isSafeInteger(at) && at >= tail.at, 'SETTLEMENT_TIME');
    const { transactionHash, index } = tail;
    assert.match(transactionHash, /^0x[0-9a-f]{64}$/);
    const { row } = entries[index * steps.length];
    const { from, to, data, valueWei, nonce, gasLimit, id } = row.op;
    assert.equal(record.operationId, id);
    assert.equal(record.status, 'CONFIRMED_K2');
    assert.equal(record.transactionHash, transactionHash);
    assert.equal(record.receipt.transactionHash, transactionHash);
    assert.equal(record.receipt.status, '0x1');
    assert.deepEqual(record.unsigned, { from, to, data, valueWei, nonce, gasLimit, gasPriceWei: row.price });
    const evidence = structuredClone({ record, effect });
    const audit = digest(evidence);
    if (tail.phase === 'DISPATCHING') await publish('SUBMITTED', { transactionHash }, at);
    return publish('CONFIRMED_K2', { transactionHash, ...evidence, audit }, at);
  }
  return { read, append, settle, current, pin: () => ({ ...pin }),
    consume() {
      assert.ok(signable, 'CLAIM_NOT_LIVE');
      signable = false;
      return current();
    } };
}

// The custody closure accepts no bytes or transaction from a caller. Only
// the next authenticated, unconsumed ledger row can reach a fresh wallet.
export function custody(wallets, binding, plan) {
  assert.notEqual(binding.mode, 'SEPOLIA', 'CUSTODY_DOMAIN');
  return rowSigner(binding, plan, (op, tx) => {
    const wallet = wallets[op.role];
    assert.equal(wallet.address, op.from);
    return wallet.signTransaction(tx);
  });
}

export function operationalCustody(context, configPath, binding, plan) {
  assert.equal(binding.mode, 'SEPOLIA', 'CUSTODY_DOMAIN');
  assert.equal(context.profile.owner, 'dung0611', 'CUSTODY_OWNER');
  assert.equal(binding.profileSha256, context.profileSha256, 'CUSTODY_PROFILE');
  assert.equal(binding.accountsSha256, context.accountsSha256, 'CUSTODY_ACCOUNTS');
  livePolicy(binding.review, plan);
  const deployment = digest(binding);
  const prepared = new Set();
  return async index => {
    assert.ok(Number.isSafeInteger(index) && index >= 0 && index < plan.length, 'ROW_INDEX');
    assert.equal(digest(binding), deployment, 'CLAIM_SCOPE');
    assert.equal(digest(plan), binding.review.packetSha256, 'PLAN_MISMATCH');
    const { role, stage, from } = plan[index];
    assert.equal(context.accounts[role], from, 'SIGNED_SENDER');
    assert.ok(!prepared.has(index), 'DUPLICATE_PREPARATION');
    prepared.add(index);
    let sign = await loadCaseSigner({ context, configPath, stage }, { role, fd: 3 });
    return async (disk, requested, now, session) => {
      assert.equal(requested, index, 'ROW_INDEX');
      assert.ok(sign, 'DUPLICATE_SIGNATURE');
      const loaded = sign;
      sign = undefined;
      assert.equal(digest(binding), deployment, 'CLAIM_SCOPE');
      const signRow = rowSigner(binding, plan, (op, tx) => {
        assert.equal(digest(binding), deployment, 'CLAIM_SCOPE');
        return loaded({ from: op.from, ...tx });
      });
      return signRow(disk, index, now, session);
    };
  };
}

function rowSigner(binding, plan, sign) {
  const consumed = new Set();
  return async (disk, index, now, session) => {
    const claim = await disk.consume();
    assert.equal(claim.phase, 'CLAIMED');
    assert.equal(claim.index, index);
    checkClaim(binding, plan, index, claim.previous, claim);
    session.authorize(claim);
    const op = plan[index];
    assert.ok(!consumed.has(index), 'DUPLICATE_SIGNATURE');
    const at = now();
    assert.ok(at >= claim.at && at + binding.review.signMs < claim.approval.expiresAt, 'EXPIRED');
    consumed.add(index);
    const raw = await sign(op, request(op, claim.row.price));
    if (binding.mode === 'SEPOLIA') {
      session.authorize(claim);
      assert.ok(now() + binding.review.dispatchMs < claim.approval.expiresAt, 'EXPIRED');
    }
    const transactionHash = keccak256(raw);
    verifySigned(Transaction.from(raw), op, claim.row.price, transactionHash);
    return { raw, transactionHash };
  };
}
