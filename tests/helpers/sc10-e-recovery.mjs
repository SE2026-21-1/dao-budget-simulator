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
import { anchor, audit, digest, header, reconcile } from './sc10-academic-proof.mjs';

const cycle = ['APPROVED', 'SIGNED', 'DISPATCHING', 'CONFIRMED'];
const phase = i => i === 0 ? 'START' : cycle[(i - 1) % 4];
const rows = i => Math.floor(i / 4) * 3 + Math.min(i % 4, 2);
const file = (root, i) => join(root, `${String(i).padStart(2, '0')}.json`);
const key = bytes => createPublicKey({ type: 'spki', format: 'der', key: bytes });
const message = value => Buffer.from(digest(value), 'hex');

function paths(directory, binding) {
  assert.equal(binding.policy, 'OFFLINE_SEQUENTIAL_E_ONLY');
  const root = resolve(directory);
  return { root, pins: `${root}.pins`, ledger: join(dirname(root), 'sequential-ledger'),
    scope: digest({ format: 'sc10-e-witness-v1', root, binding }) };
}

async function size({ root, pins }) {
  const count = (await readdir(root)).length;
  assert.ok(count <= 1 + 4 * 23 && (await readdir(pins)).length === count + 1, 'WITNESS_LENGTH');
  return count;
}

// DISPATCHING is a write-ahead fence, not an ACK. Failure after either
// exclusive write poisons this handle; never repair a gap or sign it again.
export async function createWitness(directory, binding) {
  const store = paths(directory, binding);
  const { root, pins, scope } = store;
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  await mkdir(root, { mode: 0o700 });
  await mkdir(pins, { mode: 0o700 });
  const parent = await open(dirname(root), 'r');
  try { await parent.sync(); } finally { await parent.close(); }
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = sha256(der);
  await outputNew(join(pins, 'reviewer.der'), der);
  let ordinal = 0, previous = null, lastSeal, busy = false;
  return Object.freeze({ async record(ledger, event, afterCheckpoint) {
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
  } });
}

async function replay(store, binding, context) {
  const { root, pins, scope } = store;
  const der = await readPublic(join(pins, 'reviewer.der'));
  const reviewer = key(der), fingerprint = sha256(der);
  assert.equal(reviewer.asymmetricKeyType, 'ed25519');
  const count = await size(store);
  assert.ok(count > 0);
  const seals = [];
  let previous = null;
  for (let ordinal = 0; ordinal < count; ordinal++) {
    const pin = (await readPublic(file(pins, ordinal))).toString();
    const { statement, signature } = await loadCheckpoint(file(root, ordinal), pin);
    const { seal } = statement;
    assert.deepEqual(statement, { scope, fingerprint, ordinal, event: phase(ordinal), previous, seal });
    assert.ok(verify(null, message(statement), reviewer, Buffer.from(signature, 'base64')));
    if (phase(ordinal) === 'DISPATCHING') assert.equal(seal, seals.at(-1));
    seals.push(seal);
    previous = pin;
  }
  const seal = seals.at(-1);
  const { entries } = await openLedger(store.ledger, binding, seal);
  assert.equal(entries.length, rows(count - 1));
  // The authenticated witness binds the ephemeral operator, not a new grant.
  const deployment = digest(binding);
  for (let i = 0; i < entries.length; i += 3) {
    const { index, intent, intentSha256, signature } = entries[i];
    assert.equal(intent.session.deployment, deployment);
    const approval = approve(context, { ...binding, ledger: seals[index * 4], prefix: index }, index, intent);
    assert.equal(approval, intentSha256);
    const operator = key(Buffer.from(intent.session.operator, 'base64'));
    assert.equal(operator.asymmetricKeyType, 'ed25519');
    assert.ok(verify(null, Buffer.from(approval, 'hex'), operator, Buffer.from(signature, 'base64')));
    if (entries[i + 2]) assert.equal(entries[i + 2].unsigned.gasPriceWei, intent.price);
  }
  const prefix = Math.floor((count - 1) / 4);
  return { entries, seal, event: phase(count - 1), pin: previous,
    prefix: { entries: entries.slice(0, prefix * 3), seal: seals[prefix * 4] } };
}

const reads = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBlockByHash',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockReceipts', 'eth_getBalance',
  'eth_getCode', 'eth_getTransactionCount', 'eth_call', 'eth_getStorageAt', 'eth_getLogs']);

// A mined but unjournaled tail can already have changed every current-state
// check. First replay the confirmed prefix at its own canonical K2 boundary.
// This historical view is NOT evidence of pending state or a current close.
function historical(rpc, number) {
  return async (method, params = []) => {
    if (method === 'eth_blockNumber') return number;
    return rpc(method, params.map(tag => tag === 'latest' || tag === 'pending' ? number : tag));
  };
}

async function classify(env, disk) {
  const { rpc, plan, binding } = env;
  const { entries, event, prefix, seal } = disk;
  const tail = entries.at(-1);
  if (tail?.phase !== 'SIGNED') {
    await audit(env, prefix);
    // APPROVED is evidence of the last durable event only. A signature
    // might have been produced before the writer could journal its hash.
    return event === 'APPROVED' ? 'APPROVED_ONLY' : 'PREFIX_VERIFIED';
  }
  const prior = prefix.entries.at(-1)?.anchor ?? binding.start;
  assert.deepEqual(anchor(await header(rpc, prior.number)), prior, 'PREFIX_REORG');
  await audit({ ...env, rpc: historical(rpc, prior.number) }, prefix);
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
export async function recover(directory, { binding, context, state, rpc: read, expectedPin }) {
  const hold = { status: 'HOLD', canSign: false, canSend: false, canResume: false };
  let failure = 'INTEGRITY';
  try {
    assert.match(expectedPin, /^[0-9a-f]{64}$/);
    binding = structuredClone(binding); // isolate the audit's WeakMap from any warm caller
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
    const review = reason === 'OBSERVED_K2' || reason === 'PREFIX_VERIFIED';
    return { ...hold, status: review ? 'REVIEW_ONLY' : 'HOLD', reason, event: disk.event,
      confirmed: disk.prefix.entries.length / 3, pin: disk.pin, seal: disk.seal,
      transactionHash: disk.entries.at(-1)?.transactionHash ?? null };
  } catch (error) {
    // Do not return provider text, file contents or assertion operands.
    if (failure === 'UNRESOLVED' && /^(?:PREFIX_REORG|DELTA_REORG|REORG|RECEIPT_DRIFT|COLD_RECEIPT_DRIFT)\b/.test(error?.message)) failure = 'REORG';
    if (failure === 'UNRESOLVED' && /^NONCE:/.test(error?.message)) failure = 'NONCE_DRIFT';
    return { ...hold, reason: failure };
  }
}
