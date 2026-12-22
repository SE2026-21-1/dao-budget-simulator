import assert from 'node:assert/strict';
import { Transaction, getAddress, id, isHexString, keccak256, toBeHex, toQuantity } from 'ethers';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { createTipDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
import { quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { mapProofReads } from '../../scripts/sc10_independent_reads.mjs';
import { SOURCE_ROOT } from './sc10-case-fork.mjs';

export const digest = value => sha256(JSON.stringify(value));
export const header = (rpc, tag) => rpc('eth_getBlockByNumber', [tag, false]);
export const anchor = ({ number, hash }) => ({ number, hash });
export const confirmed = ledger => ledger.entries.filter(entry => entry.phase === 'CONFIRMED');

export function transaction(op, price) {
  return { type: 0, chainId: 11155111, nonce: Number(op.nonce), to: op.to, data: op.data,
    gasPrice: BigInt(price), gasLimit: BigInt(op.gasLimit), value: BigInt(op.valueWei) };
}

// Replay debits exactly; prefunding is a transfer, not a second fee. Preserve
// each sender's original 5% reserve and all remaining demo gas at the cap.
export function accounting(profile, records) {
  const balances = { ...profile.initialBalancesWei }, nonces = { ...profile.initialNonces };
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  for (const role of Object.keys(balances)) {
    balances[role] = BigInt(balances[role]);
    nonces[role] = BigInt(nonces[role]);
  }
  for (const [index, { receipt }] of records.entries()) {
    const op = plan[index];
    assert.equal(nonces[op.role]++, BigInt(op.nonce));
    balances[op.role] -= quantity(receipt.gasUsed) * quantity(receipt.effectiveGasPrice) + BigInt(op.valueWei);
    if (op.recipientRole) balances[op.recipientRole] += BigInt(op.valueWei);
  }
  for (const [role, value] of Object.entries(balances)) {
    if (profile.funding.slice(records.length).some(op => op.recipientRole === role)) continue;
    let original = 0n, remaining = 0n;
    for (const [i, op] of plan.entries()) if (op.role === role) {
      const fee = BigInt(op.gasLimit) * BigInt(profile.policy.feeCapWei);
      original += fee;
      if (i >= records.length) remaining += fee + BigInt(op.valueWei);
    }
    assert.ok(value >= remaining + (original + 19n) / 20n, `RESERVE:${role}`);
  }
  return { balances, nonces };
}

export async function actors(rpc, accounts, expected, roles, tag) {
  await Promise.all(roles.map(async role => {
    const args = [accounts[role], tag];
    const [code, nonce, balance] = await Promise.all(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].map(m => rpc(m, args)));
    assert.equal(code, '0x', `EOA:${role}`);
    assert.equal(quantity(nonce), expected.nonces[role], `NONCE:${role}`);
    assert.equal(quantity(balance), expected.balances[role], `BALANCE:${role}`);
  }));
}

// The meter dispatches four independent reads per wave. Save tCU while
// singles fit in one RTT (0..80 vs 500); beyond that use the reserved block
// read rather than serializing up to seven waves at the old cost crossover.
export const singleReceiptLimit = 4;

// Choose once from the pinned header. Never retry via the other method;
// both paths still pass through #129's complete slot checks.
function receiptReads(read, inspect) {
  const slots = new Map();
  async function rpc(method, params = []) {
    const value = await read(method, params);
    if (method === 'eth_getBlockByNumber' && params[0] === value?.number && params[1] === false)
      slots.set(value.number, value.transactions);
    return value;
  }
  async function offlineBlockRpc(method, [number]) {
    assert.equal(method, 'eth_getBlockReceipts');
    const hashes = slots.get(number);
    slots.delete(number);
    assert.ok(Array.isArray(hashes), 'MISSING_BLOCK_SCOPE');
    inspect?.(number, hashes);
    if (hashes.length > singleReceiptLimit) return read(method, [number]);
    return mapProofReads(hashes, hash => read('eth_getTransactionReceipt', [hash]));
  }
  return { rpc, offlineBlockRpc };
}

// Only confirmed, fully reconciled ancestry crosses rows. A restarted process
// must reconstruct it from the cold audit, never from the last height alone.
const confirmedHistory = new WeakMap();
export function rowHistory(binding, records) {
  const prior = confirmedHistory.get(binding);
  if (records.length) {
    assert.equal(prior?.records, digest(records), 'COLD_REPLAY_REQUIRED');
    assert.deepEqual(prior.end, records.at(-1).anchor, 'PREFIX_REORG');
  }
  return { end: records.at(-1)?.anchor ?? binding.start, seen: new Set(), prior: records.length ? prior.seen : undefined };
}

// Hashes are staged while #129 verifies each slot. Nothing is visible to
// another gate until receipt, logs, ancestry AND the caller's frame close.
export async function extend(rpc, binding, from, to, receipts = [], history, close) {
  if (history) assert.deepEqual(history.end, from, 'NONCONTIGUOUS_SUFFIX');
  const span = quantity(to.number) - quantity(from.number);
  assert.ok(span >= 0n && span <= 16n, 'ANCESTRY_LIMIT');
  assert.deepEqual(anchor(await header(rpc, from.number)), from, 'PREFIX_REORG');
  if (!span) {
    assert.deepEqual(anchor(to), from, 'HEAD_MISMATCH');
    assert.equal(receipts.length, 0, 'MISSING_INCLUSION');
    return close?.();
  }
  const staged = new Set();
  const scan = receiptReads(rpc, (_, hashes) => {
    for (const hash of hashes) {
      const key = hash.toLowerCase();
      assert.ok(!history?.prior?.has(key) && !history?.seen.has(key), 'DUPLICATE_TRANSACTION');
      staged.add(key);
    }
  });
  await createTipDelta(scan)({ rpc: scan.rpc, binding, addresses: binding.addresses, from, to, receipts });
  try {
    await close?.();
  } catch (error) {
    // A completed canonical scan is not permission to continue. Only its
    // immutable evidence can survive a moving close, privately in this gate.
    if (history && error.code === 'CHECKPOINT_HEAD_CHANGED') {
      history.pendingScan = { end: anchor(to), seen: staged };
    }
    throw error;
  }
  if (history) {
    assert.deepEqual(history.end, from, 'STALE_SUFFIX');
    for (const key of staged) history.seen.add(key);
    history.end = anchor(to);
  }
}

// Scan only immutable ancestry. No pending/state reads or sign permission can
// cross a long milestone. The caller owns this private, disposable cursor.
export async function catchUp(rpc, scope, history, target) {
  assert.ok(quantity(target.number) - quantity(history.end.number) <= 16n * 16n, 'AUDIT_BACKLOG');
  while (quantity(target.number) - quantity(history.end.number) > 16n) {
    const number = toQuantity(quantity(history.end.number) + 16n);
    const next = await header(rpc, number);
    assert.equal(next.number, number, 'DELTA_ANCESTRY');
    await extend(rpc, scope, history.end, next, [], history);
  }
  await extend(rpc, scope, history.end, target, [], history);
}

async function inclusion(rpc, op, hash, price) {
  const [tx, r] = await Promise.all([rpc('eth_getTransactionByHash', [hash]), rpc('eth_getTransactionReceipt', [hash])]);
  assert.ok(tx && r, 'MISSING_RECEIPT_RECONCILE');
  const expected = Transaction.from(transaction(op, price));
  const observed = Transaction.from({ type: Number(quantity(tx.type)), chainId: quantity(tx.chainId), to: tx.to,
    nonce: Number(quantity(tx.nonce)), data: tx.input, gasPrice: quantity(tx.gasPrice), gasLimit: quantity(tx.gas),
    value: quantity(tx.value), signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } });
  assert.equal(observed.unsignedHash, expected.unsignedHash, 'WRONG_INTENT');
  assert.equal(observed.from, op.from);
  assert.equal(observed.hash, hash);
  assert.equal(tx.hash, hash);
  assert.equal(r.transactionHash, hash);
  for (const row of [tx, r]) {
    assert.equal(getAddress(row.from), op.from);
    assert.equal(row.to === null ? null : getAddress(row.to), op.to);
  }
  for (const key of ['blockHash', 'blockNumber', 'transactionIndex']) assert.equal(tx[key], r[key]);
  assert.equal(r.status, '0x1');
  assert.ok(quantity(r.gasUsed) > 0n && quantity(r.gasUsed) <= BigInt(op.gasLimit));
  assert.equal(quantity(r.effectiveGasPrice), BigInt(price));
  if (!op.createdRole) assert.equal(r.contractAddress, null);
  if (op.stage === 'FUNDING') {
    // Amsterdam emits a native transfer from the system address, not BUD.
    assert.equal(r.logs.length, 1);
    const [log] = r.logs;
    assert.equal(log.address, '0xfffffffffffffffffffffffffffffffffffffffe');
    assert.deepEqual(log.topics, [id('Transfer(address,address,uint256)'), toBeHex(op.from, 32), toBeHex(op.to, 32)]);
    assert.equal(log.data, toBeHex(BigInt(op.valueWei), 32));
  }
  return r;
}

export async function reconcile({ rpc, plan, binding, state, context }, ledger) {
  const records = confirmed(ledger), index = records.length, op = plan[index];
  const signed = ledger.entries.at(-1), approval = ledger.entries.at(-2);
  assert.equal(signed.phase, 'SIGNED');
  assert.equal(signed.index, index);
  assert.equal(approval.intentSha256, digest(approval.intent));
  const { transactionHash } = signed, { price } = approval.intent;
  const receipt = await inclusion(rpc, op, transactionHash, price);
  const tip = await header(rpc, 'latest');
  const previous = records.at(-1)?.anchor ?? binding.start;
  assert.ok(quantity(receipt.blockNumber) > quantity(previous.number), 'PREFIX_ORDER');
  const history = rowHistory(binding, records);
  const scope = { ...binding, ledger: ledger.seal, prefix: index };
  if (quantity(tip.number) - quantity(previous.number) > 16n) {
    const before = toQuantity(quantity(receipt.blockNumber) - 1n);
    const boundary = await header(rpc, before);
    assert.equal(boundary.number, before, 'DELTA_ANCESTRY');
    await catchUp(rpc, scope, history, boundary);
  }
  if (quantity(tip.number) - quantity(history.end.number) > 16n) {
    // A lost ACK can be discovered well after K2. Verify the receipt with
    // its two descendants, then scan the remaining suffix without resubmitting.
    const k2 = toQuantity(quantity(receipt.blockNumber) + 2n);
    const included = await header(rpc, k2);
    assert.equal(included.number, k2, 'DELTA_ANCESTRY');
    await extend(rpc, scope, history.end, included, [receipt], history);
    await catchUp(rpc, scope, history, tip);
  } else await extend(rpc, scope, history.end, tip, [receipt], history);
  const hashes = { ...records.at(-1)?.hashes };
  if (index >= 6) {
    const runtime = await state.after(rpc, index - 5, receipt, receipt.blockNumber, hashes);
    if (op.createdRole) { assert.ok(isHexString(runtime, 32)); hashes[op.createdRole] = runtime; }
  }
  const expected = accounting(context.profile, [...records, { receipt }]);
  await actors(rpc, context.accounts, expected, [op.role, op.recipientRole].filter(Boolean), tip.number);
  assert.deepEqual(await rpc('eth_getTransactionReceipt', [transactionHash]), receipt, 'RECEIPT_DRIFT');
  assert.deepEqual(anchor(await header(rpc, tip.number)), anchor(tip), 'REORG');
  await ledger.append({ index, phase: 'CONFIRMED', transactionHash, receipt, anchor: anchor(tip), hashes,
    operationId: op.id, unsigned: { from: op.from, to: op.to, data: op.data, nonce: op.nonce,
      valueWei: op.valueWei, gasLimit: op.gasLimit, gasPriceWei: price } });
  const seen = history.prior ?? new Set();
  for (const key of history.seen) seen.add(key);
  confirmedHistory.set(binding, { records: digest(confirmed(ledger)), end: history.end, seen,
    seal: ledger.seal, deployment: digest(binding) });
}

// Only the reconciled K2 boundary is durable. A later live close is a check
// on continuation, not a replacement for the evidence the reviewer retained.
function incrementalProof(binding, ledger, records) {
  return { auditMode: binding.auditMode, status: 'NOT_AUTHORIZED', canSign: false, canSend: false, canResume: false,
    deployment: digest(binding), ledger: ledger.seal, confirmedRows: records.length,
    recordsSha256: digest(records), anchor: records.at(-1).anchor };
}

const intermediate = count => count > 0 && count !== 6 && count < 23;

function fundingProof(ledger, count, tip) {
  return { stage: 'FUNDING', confirmedPrefix: count, tip, ledger: ledger.seal };
}

// The final cold scan verifies all inclusions and K2 anchors. Rebuild each
// earlier commitment from that exact prefix. Full bootstrap proofs also
// contain historical contract state; isolate their pinned RPC and cache.
export async function historicalProof(env, ledger, records) {
  const { binding } = env;
  if (binding.auditMode === 'INCREMENTAL_V1' && intermediate(records.length))
    return incrementalProof(binding, ledger, records);
  if (records.length < 6)
    return fundingProof(ledger, records.length, records.at(-1)?.anchor ?? binding.start);
  return auditBoundary({ ...env, binding: structuredClone(binding) }, ledger, { atBoundary: true });
}

// Called after reopening the just-confirmed ledger. The seal authenticates
// approvals and signatures too, not just the rows represented by rowHistory.
export async function checkpointAudit(env, ledger) {
  const { context, binding, rpc } = env;
  assert.equal(binding.auditMode, 'INCREMENTAL_V1', 'AUDIT_MODE');
  const records = confirmed(ledger), count = records.length;
  assert.ok(count > 0 && count <= 23 && ledger.entries.length === count * 3, 'UNRESOLVED_TAIL');
  const history = rowHistory(binding, records), prior = confirmedHistory.get(binding);
  assert.equal(prior.seal, ledger.seal, 'CHECKPOINT_SEAL');
  assert.equal(prior.deployment, digest(binding), 'CHECKPOINT_BINDING');
  if (!intermediate(count)) return auditBoundary(env, ledger, { warm: true });

  const { profile, accounts } = context;
  const expected = accounting(profile, records), { hashes, anchor: pin } = records.at(-1);
  const [tip, chain, genesis] = await Promise.all([header(rpc, 'latest'), rpc('eth_chainId'), header(rpc, '0x0')]);
  assert.equal(quantity(chain), BigInt(binding.chainId), 'CHAIN');
  assert.equal(genesis.hash, binding.genesis, 'GENESIS');
  await catchUp(rpc, { ...binding, ledger: ledger.seal, prefix: count }, history, tip);
  // Reconcile checked the changed operation's exact effect at inclusion.
  // Never carry actor state, pending state or live code across checkpoints.
  for (const tag of new Set([pin.number, tip.number, 'pending'])) {
    await actors(rpc, accounts, expected, Object.keys(accounts), tag);
    await mapProofReads(profile.creates, async ({ role, address }, index) => {
      const args = [address, tag];
      const code = await rpc('eth_getCode', args);
      if (index + 6 < count) {
        assert.equal(keccak256(code), hashes[role], `RUNTIME:${role}`);
      } else {
        assert.equal(code, '0x', 'EARLY_CREATE');
        for (const method of ['eth_getTransactionCount', 'eth_getBalance'])
          assert.equal(await rpc(method, args), '0x0', 'EARLY_CREATE');
      }
    });
  }
  assert.deepEqual(anchor(await header(rpc, 'latest')), anchor(tip), 'AUDIT_HEAD_DRIFT');
  assert.equal(prior.seal, ledger.seal, 'CHECKPOINT_SEAL');
  return incrementalProof(binding, ledger, records);
}

// A mined but unjournaled tail can already have changed every live check.
// Historical replay is NOT evidence of pending state or a current close.
function historical(rpc, number) {
  return async (method, params = []) => {
    if (method === 'eth_blockNumber') return number;
    return rpc(method, params.map(tag => tag === 'latest' || tag === 'pending' ? number : tag));
  };
}

// Recovery always starts cold. Reproduce the authenticated shape only AFTER
// the complete audit, including a second, pinned replay if the head advanced.
// That second replay must never overwrite the live audit's history.
export async function auditBoundary(env, ledger, { atBoundary = false, reproduce = true, warm = false } = {}) {
  const { binding, rpc } = env;
  const records = confirmed(ledger), pin = records.at(-1)?.anchor ?? binding.start;
  const pinned = historical(rpc, pin.number);
  const proof = await audit(atBoundary ? { ...env, rpc: pinned } : env, ledger, { warm });
  if (!reproduce) return proof;
  const close = proof.canonicalClose ?? proof.tip;
  const original = close.number === pin.number ? proof :
    await audit({ ...env, binding: structuredClone(binding), rpc: pinned }, ledger);
  assert.deepEqual(original.canonicalClose ?? original.tip, pin, 'PREFIX_REORG');
  return binding.auditMode === 'INCREMENTAL_V1' && intermediate(records.length)
    ? incrementalProof(binding, ledger, records) : original;
}

export async function audit({ context, binding, rpc, plan }, ledger, { warm = false } = {}) {
  const records = confirmed(ledger), { profile, accounts, profileSha256, accountsSha256 } = context;
  assert.equal(ledger.entries.length, records.length * 3, 'UNRESOLVED_TAIL');
  const tip = await header(rpc, 'latest');
  // One ordered cold scan, not a new scanner per receipt. Preserve each
  // record's original K2 boundary as well as the final tip boundary.
  const scope = { ...binding, ledger: ledger.seal, prefix: records.length };
  // Only the same process with the exact reconciled prefix may use a warm
  // checkpoint. Cold/restart never trusts a height, seal or receipt cache.
  const verified = warm ? rowHistory(binding, records) : null;
  const seen = verified?.prior ?? new Set(), tail = new Set(), pins = new Map();
  let previous = binding.start;
  for (const [index, record] of records.entries()) {
    const receipt = await inclusion(rpc, plan[index], record.transactionHash, record.unsigned.gasPriceWei);
    assert.deepEqual(receipt, record.receipt, 'COLD_RECEIPT_DRIFT');
    assert.ok(quantity(receipt.blockNumber) > quantity(previous.number) &&
      quantity(receipt.blockNumber) + 2n <= quantity(record.anchor.number), 'DELTA_K2');
    pins.set(record.anchor.number, record.anchor.hash);
    previous = record.anchor;
  }
  const cold = receiptReads(async (method, params) => {
    const block = await rpc(method, params);
    if (method === 'eth_getBlockByNumber' && pins.has(params[0])) {
      assert.equal(block.hash, pins.get(params[0]), 'PREFIX_REORG');
      pins.delete(params[0]);
    }
    return block;
  }, (number, hashes) => {
    const partition = quantity(number) <= quantity(previous.number) ? seen : tail;
    for (const hash of hashes) partition.add(hash.toLowerCase());
  });
  if (warm) {
    for (const [height, hash] of pins) {
      assert.deepEqual(anchor(await header(rpc, height)), { number: height, hash }, 'PREFIX_REORG');
    }
    pins.clear();
    await catchUp(rpc, scope, verified, tip);
  } else if (quantity(tip.number) > quantity(binding.start.number)) {
    await createTipDelta(cold)({ rpc: cold.rpc, binding: scope, addresses: binding.addresses,
      from: binding.start, to: tip, receipts: records.map(record => record.receipt) });
  } else assert.deepEqual(anchor(tip), binding.start, 'PREFIX_REORG');
  assert.equal(pins.size, 0, 'MISSING_ANCHOR');
  const history = verified ?? { end: anchor(tip), seen: tail, prior: seen };
  function publish() {
    // Post-prefix blocks are rescanned if a new row starts from the last K2 pin.
    confirmedHistory.set(binding, { records: digest(records), end: previous, seen });
  }
  const expected = accounting(profile, records);
  for (const tag of [tip.number, 'pending']) {
    await actors(rpc, accounts, expected, Object.keys(accounts), tag);
    if (records.length <= 6) for (const address of binding.addresses) {
      for (const method of ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'])
        assert.equal(await rpc(method, [address, tag]), method === 'eth_getCode' ? '0x' : '0x0', 'EARLY_CREATE');
    }
  }
  // The bootstrap auditor requires the deployer's six native transfers.
  if (records.length < 6) {
    assert.deepEqual(anchor(await header(rpc, 'latest')), anchor(tip), 'AUDIT_HEAD_DRIFT');
    publish();
    return fundingProof(ledger, records.length, anchor(tip));
  }
  const bootstrap = records.slice(6).map(record => ({ ...record, status: 'CONFIRMED_K2' }));
  const scan = receiptReads(rpc);
  const proof = await auditCaseBootstrapPrefix({ context, root: SOURCE_ROOT, rpc: scan.rpc, confirmedPrefix: bootstrap.length,
    journal: { stage: 'BOOTSTRAP', profileSha256, accountsSha256, caseId: profile.caseId, records: bootstrap } }, scan);
  assert.deepEqual(Object.fromEntries(Object.entries(proof.identities).map(([key, v]) => [key, v.runtimeKeccak256])), records.at(-1)?.hashes ?? {});
  // A long cold audit may span several blocks. Never relabel the original
  // proof as current: connect both observations and verify every later slot.
  const audited = { number: toQuantity(BigInt(proof.tipAnchor.number)), hash: proof.tipAnchor.hash };
  await catchUp(rpc, scope, history, audited);
  for (let attempt = 0; attempt < 8; attempt++) {
    const close = anchor(await header(rpc, 'latest'));
    await catchUp(rpc, scope, history, close);
    for (const tag of [close.number, 'pending']) await actors(rpc, accounts, expected, Object.keys(accounts), tag);
    const latest = anchor(await header(rpc, 'latest'));
    if (quantity(latest.number) > quantity(close.number)) continue;
    assert.deepEqual(latest, close, 'AUDIT_HEAD_DRIFT');
    publish();
    return { ...proof, canonicalClose: close, ledger: ledger.seal, recordsSha256: digest(records) };
  }
  assert.fail('AUDIT_HEAD_DRIFT');
}
