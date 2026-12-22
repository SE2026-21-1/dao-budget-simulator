// Synthetic E only. Retain each returned pin in independent reviewer custody
// before proceeding. Never reconstruct expectedPin from the writer's .pins.
// Rolling back even that external reviewer is outside this local model.
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { mkdir, open, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { outputNew, readPublic } from '../../scripts/sc10_case_cli.mjs';
import { quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { loadCheckpoint, persistCheckpoint } from '../../scripts/sc10_checkpoint.mjs';
import { approve } from './sc10-academic-gates.mjs';
import { openLedger } from './sc10-academic-ledger.mjs';
import { anchor, audit, auditBoundary, digest, header, historicalProof, reconcile } from './sc10-academic-proof.mjs';
import { inventory, signFloor } from './sc10-sequential-guard.mjs';

const cycle = ['APPROVED', 'SIGNED', 'DISPATCHING', 'CONFIRMED'];
const phase = i => i === 0 ? 'START' : cycle[(i - 1) % 4];
const rows = i => Math.floor(i / 4) * 3 + Math.min(i % 4, 2);
const file = (root, i) => join(root, `${String(i).padStart(2, '0')}.json`);
const key = bytes => createPublicKey({ type: 'spki', format: 'der', key: bytes });
const message = value => Buffer.from(digest(value), 'hex');
const sha = /^[0-9a-f]{64}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const boundary = event => event === 'START' || event === 'CONFIRMED';

function paths(directory, binding) {
  assert.equal(binding.policy, 'OFFLINE_SEQUENTIAL_E_ONLY');
  const strict = Object.hasOwn(binding, 'operatorInventory');
  if (Object.hasOwn(binding, 'auditMode')) {
    assert.ok(binding.mode === 'ONE_TX' && binding.auditMode === 'INCREMENTAL_V1', 'AUDIT_MODE');
  }
  if (strict || binding.mode === 'ONE_TX') {
    assert.match(binding.operatorInventory, sha, 'WITNESS_INVENTORY');
    assert.equal(binding.operatorInventory, inventory(), 'WITNESS_INVENTORY');
  }
  const root = resolve(directory);
  return { root, strict, pins: `${root}.pins`, ledger: join(dirname(root), 'sequential-ledger'),
    scope: digest({ format: 'sc10-e-witness-v1', root, binding }) };
}

async function size({ root, pins }) {
  const count = (await readdir(root)).length;
  assert.ok(count <= 1 + 4 * 23 && (await readdir(pins)).length === count + 1, 'WITNESS_LENGTH');
  return count;
}

function newReviewer() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { der: publicKey.export({ type: 'spki', format: 'der' }), privateKey };
}

// DISPATCHING is a write-ahead fence, not an ACK. Failure after either
// exclusive write poisons this handle; never repair a gap or sign it again.
export async function createWitness(directory, binding) {
  binding = structuredClone(binding);
  const store = paths(directory, binding);
  const { root, pins } = store;
  await mkdir(root, { mode: 0o700 });
  await mkdir(pins, { mode: 0o700 });
  const parent = await open(dirname(root), 'r');
  try { await parent.sync(); } finally { await parent.close(); }
  const pair = newReviewer();
  await outputNew(join(pins, 'reviewer.der'), pair.der);
  return writer(store, binding, pair);
}

function writer(store, binding, { der, privateKey }, prior) {
  const { root, pins, scope, strict } = store;
  const rotationAt = prior?.count;
  const fingerprint = sha256(der);
  let ordinal = rotationAt ?? 0, previous = prior?.pin ?? null, lastSeal = prior?.seal, busy = false;
  async function record(ledger, event, afterCheckpoint, proof, timing) {
    assert.ok(!busy, 'WITNESS_BUSY');
    busy = true;
    const { seal, entries } = ledger;
    assert.equal(event, phase(ordinal), 'WITNESS_PHASE');
    assert.equal(entries.length, rows(ordinal), 'WITNESS_LEDGER');
    assert.equal(await size(store), ordinal, 'WITNESS_STALE');
    if (ordinal) {
      assert.equal((await readPublic(file(pins, ordinal - 1))).toString(), previous, 'WITNESS_PIN');
      await loadCheckpoint(file(root, ordinal - 1), previous);
    }
    const disk = await loadCheckpoint(file(store.ledger, entries.length), seal);
    if (!ordinal) assert.deepEqual(disk.binding, binding);
    else if (event === 'DISPATCHING') assert.equal(seal, lastSeal, 'WITNESS_SIGNED_SEAL');
    else {
      assert.equal(disk.previous, lastSeal, 'WITNESS_GAP');
      assert.equal(disk.payload.phase, event, 'WITNESS_PHASE');
    }
    const statement = { scope, fingerprint, ordinal, event, previous, seal };
    if (strict && boundary(event)) {
      assert.match(proof, sha, 'WITNESS_AUDIT');
      statement.audit = proof;
    } else assert.equal(proof, undefined, 'WITNESS_AUDIT');
    if (strict && ordinal && event !== 'APPROVED') {
      assert.ok(timing, 'WITNESS_TIME');
      statement.timing = timing;
    }
    // The independent reviewer retains the old pin before restart and the
    // successor pin before proceeding. That successor authenticates both the
    // new public key and its exact predecessor. No private key crosses a cut.
    if (ordinal === rotationAt) statement.rotation = der.toString('base64');
    const signature = sign(null, message(statement), privateKey).toString('base64');
    const pin = await persistCheckpoint(file(root, ordinal), { statement, signature });
    // Fault boundary for the isolated writer: the witness is durable, but
    // neither its local pin nor the independent reviewer's copy exists yet.
    if (afterCheckpoint) await afterCheckpoint();
    await outputNew(file(pins, ordinal), pin);
    previous = pin;
    lastSeal = seal;
    ordinal++;
    busy = false;
    return pin;
  }
  return Object.freeze(prior ? { record, seal: prior.seal, audit: prior.audit } : { record });
}

// Epoch samples constrain the review; process-local monotonic samples
// constrain the session, quote and guard. Never compare either to replay time.
function checkTimeline(intent, ttl, times, offset) {
  const { session, q, deadline, review, claimedAt, approvedAt } = intent;
  const { issuedAt, expiresAt } = review;
  assert.match(session.id, uuid);
  assert.ok(Number.isSafeInteger(issuedAt) && issuedAt > 0 && expiresAt === issuedAt + ttl);
  assert.ok(Number.isSafeInteger(claimedAt) && claimedAt >= issuedAt && expiresAt - claimedAt > 20000);
  assert.ok(Number.isFinite(session.opened) && session.opened >= 0 &&
    session.expires <= Number.MAX_SAFE_INTEGER && session.expires === session.opened + ttl);
  assert.ok(Number.isFinite(q) && q >= session.opened && deadline === q + 60000);
  let wall = claimedAt, mono = q;
  function gate(sample, floor) {
    assert.ok(Number.isSafeInteger(sample.wall) && sample.wall >= wall && expiresAt - sample.wall > floor);
    assert.ok(Number.isFinite(sample.mono) && sample.mono >= mono &&
      Math.min(session.expires, deadline) - sample.mono > floor);
    ({ wall, mono } = sample);
  }
  gate(approvedAt, 20000);
  if (offset >= times.length) return;
  const { observation, signing, returned } = times[offset];
  assert.ok(Number.isFinite(observation) && observation >= mono && observation <= signing.mono);
  gate(signing, Math.max(20000, signFloor(signing.mono - observation)));
  assert.ok(Number.isFinite(returned) && returned >= mono);
  mono = returned;
  // DISPATCHING is a fence only. CONFIRMED additionally authenticates the
  // final admission sample taken after the fence, immediately before send.
  for (let i = offset + 1; i < times.length && i <= offset + 2; i++) {
    const at = times[i];
    gate(at, 3000);
    assert.ok(mono - returned < 10000);
  }
}

function checkSegment(intent, point, claims) {
  const { scope, op, chain, price, tip, maximumWei, create, review, session } = intent;
  const { issuedAt, expiresAt, challenge } = review;
  assert.match(challenge, uuid);
  assert.ok(!claims.has(challenge), 'WITNESS_CLAIM');
  claims.add(challenge);
  assert.ok(Number.isSafeInteger(expiresAt) && expiresAt > 0);
  assert.deepEqual(review, { scope, op, chain, price, tip, maximumWei, create,
    effect: op.id, issuedAt, expiresAt, challenge }, 'WITNESS_REVIEW');
  assert.equal(session.inventory, point.inventory, 'WITNESS_INVENTORY');
  assert.deepEqual(session.segment, { ...point, claim: challenge, grant: digest(point) }, 'WITNESS_SEGMENT');
}

async function replay(store, binding, context) {
  const { root, pins, scope, strict } = store;
  const der = await readPublic(join(pins, 'reviewer.der'));
  let reviewer = key(der), fingerprint = sha256(der);
  assert.equal(reviewer.asymmetricKeyType, 'ed25519');
  const count = await size(store);
  assert.ok(count > 0);
  const seals = [], audits = [], times = [];
  let previous = null;
  for (let ordinal = 0; ordinal < count; ordinal++) {
    const pin = (await readPublic(file(pins, ordinal))).toString();
    const { statement, signature } = await loadCheckpoint(file(root, ordinal), pin);
    const { seal, rotation } = statement, event = phase(ordinal);
    assert.match(seal, sha);
    if (rotation !== undefined) {
      assert.ok(strict && event === 'APPROVED', 'WITNESS_ROTATION');
      const next = Buffer.from(rotation, 'base64');
      reviewer = key(next);
      assert.equal(reviewer.asymmetricKeyType, 'ed25519');
      assert.equal(reviewer.export({ type: 'spki', format: 'der' }).toString('base64'), rotation);
      const rotated = sha256(next);
      assert.notEqual(rotated, fingerprint);
      fingerprint = rotated;
    }
    const expected = { scope, fingerprint, ordinal, event, previous, seal };
    if (strict && boundary(event)) {
      assert.match(statement.audit, sha);
      audits.push(statement.audit);
      expected.audit = statement.audit;
    }
    if (strict && ordinal && event !== 'APPROVED') {
      assert.ok(statement.timing, 'WITNESS_TIME');
      expected.timing = statement.timing;
    }
    times.push(statement.timing);
    if (rotation !== undefined) expected.rotation = rotation;
    assert.deepEqual(statement, expected);
    assert.ok(verify(null, message(statement), reviewer, Buffer.from(signature, 'base64')));
    if (event === 'DISPATCHING') assert.equal(seal, seals.at(-1));
    seals.push(seal);
    previous = pin;
  }
  const seal = seals.at(-1);
  const { entries, sealAt } = await openLedger(store.ledger, binding, seal);
  if (strict) seals.forEach((value, ordinal) =>
    assert.equal(value, sealAt(rows(ordinal)), 'WITNESS_PREFIX'));
  assert.equal(entries.length, rows(count - 1));
  // The authenticated witness binds the ephemeral operator, not a new grant.
  const deployment = digest(binding);
  const claims = new Set();
  const plan = strict && digest([...context.profile.funding, ...context.profile.bootstrap]);
  for (let i = 0; i < entries.length; i += 3) {
    const { index, intent, intentSha256, signature } = entries[i];
    assert.equal(intent.session.deployment, deployment);
    assert.match(intent.session.inventory, sha);
    if (strict) {
      checkTimeline(intent, context.profile.policy.ttlSeconds * 1000, times, index * 4 + 2);
      checkSegment(intent, { start: index, end: index + 1, seal: seals[index * 4],
        deployment, plan, audit: audits[index], inventory: binding.operatorInventory,
        review: digest(intent.review) }, claims);
    } else {
      // The unsegmented #144 crash fixtures establish only transaction facts.
      // A partial segment or review is not a way to opt out of strict replay.
      assert.ok(!Object.hasOwn(intent.session, 'segment') && !Object.hasOwn(intent, 'review'), 'WITNESS_SEGMENT');
    }
    const approval = approve(context, { ...binding, ledger: seals[index * 4], prefix: index }, index, intent);
    assert.equal(approval, intentSha256);
    const operator = key(Buffer.from(intent.session.operator, 'base64'));
    assert.equal(operator.asymmetricKeyType, 'ed25519');
    assert.ok(verify(null, Buffer.from(approval, 'hex'), operator, Buffer.from(signature, 'base64')));
    const confirmed = entries[i + 2];
    if (confirmed) {
      const { op, price } = intent;
      assert.equal(confirmed.operationId, op.id, 'WITNESS_OPERATION');
      assert.deepEqual(confirmed.unsigned, { from: op.from, to: op.to, data: op.data, nonce: op.nonce,
        valueWei: op.valueWei, gasLimit: op.gasLimit, gasPriceWei: price }, 'WITNESS_TRANSACTION');
    }
  }
  const prefix = Math.floor((count - 1) / 4);
  return { entries, seal, count, event: phase(count - 1), pin: previous, audit: audits.at(-1), audits, sealAt,
    prefix: { entries: entries.slice(0, prefix * 3), seal: seals[prefix * 4] } };
}

const reads = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBlockByHash',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockReceipts', 'eth_getBalance',
  'eth_getCode', 'eth_getTransactionCount', 'eth_call', 'eth_getStorageAt', 'eth_getLogs']);

async function auditPrefix(env, disk, atBoundary) {
  const original = await auditBoundary(env, disk.prefix, { atBoundary, reproduce: Boolean(disk.audit) });
  if (disk.audit) assert.equal(digest(original), disk.audit, 'WITNESS_AUDIT');
  const records = [];
  for (let i = 0; i + 1 < disk.audits.length; i++) {
    const ledger = { seal: disk.sealAt(i * 3), get entries() { return disk.prefix.entries.slice(0, i * 3); } };
    const proof = await historicalProof(env, ledger, records);
    assert.equal(digest(proof), disk.audits[i], 'WITNESS_AUDIT');
    records.push(disk.prefix.entries[i * 3 + 2]);
  }
}

async function classify(env, disk) {
  const { rpc, plan, binding } = env;
  const { entries, event, prefix, seal } = disk;
  const tail = entries.at(-1);
  if (tail?.phase !== 'SIGNED') {
    await auditPrefix(env, disk, false);
    // APPROVED is evidence of the last durable event only. A signature
    // might have been produced before the writer could journal its hash.
    return event === 'APPROVED' ? 'APPROVED_ONLY' : 'PREFIX_VERIFIED';
  }
  const prior = prefix.entries.at(-1)?.anchor ?? binding.start;
  assert.deepEqual(anchor(await header(rpc, prior.number)), prior, 'PREFIX_REORG');
  await auditPrefix(env, disk, true);
  const hash = tail.transactionHash, op = plan[tail.index];
  const [tx, receipt, head] = await Promise.all([rpc('eth_getTransactionByHash', [hash]),
    rpc('eth_getTransactionReceipt', [hash]), header(rpc, 'latest')]);
  assert.ok(tx === null || tx.hash === hash);
  assert.ok(receipt === null || receipt.transactionHash === hash);
  if (event === 'SIGNED' && (tx || receipt)) return 'TRANSPORT_CONFLICT';
  if (receipt) {
    const block = await header(rpc, receipt.blockNumber);
    if (block?.number !== receipt.blockNumber || block.hash !== receipt.blockHash ||
        block.transactions[Number(quantity(receipt.transactionIndex))] !== hash ||
        quantity(head.number) < quantity(receipt.blockNumber)) return 'REORG';
    if (!tx) return 'MISSING_TRANSACTION';
    for (const field of ['blockHash', 'blockNumber', 'transactionIndex'])
      if (tx[field] !== receipt[field]) return 'REORG';
    assert.ok(receipt.status === '0x0' || receipt.status === '0x1');
    if (quantity(head.number) < quantity(receipt.blockNumber) + 2n) return 'RECEIPT_PRE_K2';
    if (receipt.status === '0x0') return 'REVERTED';
    // Only a private in-memory view receives the proposed observation. No
    // ledger handle, signer, approval or writable claim escapes this function.
    const view = { entries, seal, async append(row) {
      assert.deepEqual(row.receipt, receipt, 'RECEIPT_DRIFT');
      entries.push(row);
    } };
    await reconcile(env, view);
    await audit(env, view);
    return 'OBSERVED_K2';
  }
  const nonce = BigInt(op.nonce);
  const [latest, pending] = await Promise.all(['latest', 'pending'].map(async tag =>
    quantity(await rpc('eth_getTransactionCount', [op.from, tag]))));
  if (latest !== nonce || (pending !== nonce && !(tx && pending === nonce + 1n))) return 'NONCE_DRIFT';
  if (tx) return 'HASH_ONLY';
  await audit(env, prefix);
  return event === 'SIGNED' ? 'PRE_TRANSPORT' : 'OUTCOME_UNKNOWN';
}

// Caller injects an independently validated synthetic profile and owned reads.
// A negative lookup never clears DISPATCHING. Even K2 is reviewer evidence only.
export async function recover(directory, options) {
  return inspect(directory, options, false);
}

export async function resumeWitness(directory, options) {
  const result = await inspect(directory, options, true);
  assert.ok(result.record, `WITNESS_RESUME:${result.reason}`);
  return result;
}

async function inspect(directory, { binding, context, state, rpc: read, expectedPin }, resume) {
  const hold = { status: 'HOLD', canSign: false, canSend: false, canResume: false };
  let failure = 'INTEGRITY';
  try {
    assert.match(expectedPin, sha);
    // Only a clean continuation needs the live cold audit's rowHistory.
    if (!resume) binding = structuredClone(binding);
    const store = paths(directory, binding);
    assert.equal(binding.profileSha256, context.profileSha256);
    assert.equal(binding.accountsSha256, context.accountsSha256);
    const { profile } = context;
    assert.equal(binding.source, profile.deploymentSource);
    assert.equal(binding.chainId, profile.chainId);
    assert.equal(binding.genesis, profile.manifestTemplate.network.genesisHash);
    assert.equal(binding.caseId, profile.caseId);
    assert.equal(binding.config, digest(profile.manifestTemplate));
    assert.deepEqual(binding.addresses, profile.creates.map(c => c.address));
    const disk = await replay(store, binding, context);
    assert.equal(disk.pin, expectedPin);
    if (resume) assert.ok(store.strict && boundary(disk.event) && disk.entries.length < 3 * 23, 'WITNESS_BOUNDARY');
    const rpc = async (method, params) => {
      assert.ok(reads.has(method));
      return read(method, params);
    };
    failure = 'UNRESOLVED';
    assert.equal(quantity(await rpc('eth_chainId')), BigInt(profile.chainId));
    assert.equal((await header(rpc, '0x0')).hash, binding.genesis);
    const reason = await classify({ context, binding, state, rpc, plan: [...profile.funding, ...profile.bootstrap] }, disk);
    failure = 'INTEGRITY';
    assert.equal((await replay(store, binding, context)).pin, disk.pin);
    if (resume) {
      assert.equal(reason, 'PREFIX_VERIFIED');
      return writer(store, binding, newReviewer(), disk);
    }
    const review = reason === 'OBSERVED_K2' || reason === 'PREFIX_VERIFIED';
    return { ...hold, status: review ? 'REVIEW_ONLY' : 'HOLD', reason, event: disk.event,
      evidence: store.strict ? 'ONE_TX' : 'LEGACY_FACTUAL_ONLY',
      confirmed: disk.prefix.entries.length / 3, pin: disk.pin, seal: disk.seal,
      transactionHash: disk.entries.at(-1)?.transactionHash ?? null };
  } catch (error) {
    // Do not return provider text, file contents or assertion operands.
    if (/^WITNESS_AUDIT\b/.test(error?.message)) failure = 'INTEGRITY';
    if (failure === 'UNRESOLVED' && /^(?:PREFIX_REORG|DELTA_REORG|REORG|RECEIPT_DRIFT|COLD_RECEIPT_DRIFT)\b/.test(error?.message)) failure = 'REORG';
    if (failure === 'UNRESOLVED' && /^NONCE:/.test(error?.message)) failure = 'NONCE_DRIFT';
    return { ...hold, reason: failure };
  }
}
