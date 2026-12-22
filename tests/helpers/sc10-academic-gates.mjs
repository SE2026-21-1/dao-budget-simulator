import assert from 'node:assert/strict';
import { Transaction } from 'ethers';
import { estimateOffer } from '../../scripts/sc10_case_execution.mjs';
import { CaseError } from '../../scripts/sc10_case_profile.mjs';
import { directFormat } from '../../scripts/sc10_transaction_permit.mjs';
import { fundingFrameR2 } from './sc10-impact.mjs';
import { accounting, actors, catchUp, confirmed, digest, extend, header, rowHistory, transaction } from './sc10-academic-proof.mjs';

// Experimental time floors only; neither a real clock attestation nor a grant.
export function remaining(now, deadline, floor) {
  assert.ok(Number.isFinite(now) && deadline - now > floor, 'DEADLINE');
}

export function prepareGate({ context, plan, state, binding }, ledger) {
  const { profile, accounts } = context;
  const records = confirmed(ledger), index = records.length, op = plan[index];
  assert.equal(ledger.entries.length, 3 * index, 'UNRESOLVED_TAIL');
  const prefix = records.at(-1), hashes = prefix?.hashes ?? {};
  const expected = accounting(profile, records);
  const roles = [op.role, op.recipientRole].filter(Boolean);
  const scope = { ...binding, ledger: ledger.seal, prefix: index };
  const order = { format: directFormat, stage: op.stage, review: { approvedTipWei: 1 } };
  const offer = (rpc, price) => estimateOffer(rpc, context, order, op, price);
  const cursor = rowHistory(binding, records);
  let getterParent;
  async function observe(rpc, price, signedHash, selected) {
    const [chain, genesis, open] = await Promise.all([rpc('eth_chainId'), header(rpc, '0x0'),
      fundingFrameR2(rpc, profile, undefined)]);
    assert.equal(chain, '0xaa36a7', 'CHAIN');
    assert.equal(genesis.hash, binding.genesis, 'GENESIS');
    // Never spend a one-slot reservation scanning a larger, unbudgeted
    // suffix. Verify the selected ancestor before requesting a new prime.
    if (selected) {
      if (BigInt(open.tip.number) > BigInt(selected.number)) {
        assert.deepEqual(await pinned(rpc, selected), { number: selected.number, hash: selected.hash }, 'ADMISSION_REORG');
        throw new CaseError('CHECKPOINT_HEAD_CHANGED');
      }
      assert.equal(open.tip.number, selected.number, 'ADMISSION_ROLLBACK');
      assert.equal(open.tip.hash, selected.hash, 'ADMISSION_REORG');
    }
    // Never carry a mutable observation or a provisional scan across gates.
    // Recheck the tentative end hash, scan only its new descendants, then
    // commit both partitions together after a successful live frame close.
    const pending = cursor.pendingScan;
    delete cursor.pendingScan;
    let closed;
    const unsigned = selected && signedHash === undefined && price !== undefined;
    const close = async () => { closed = await verifyFrame(rpc, open, price, signedHash, unsigned); };
    if (!pending) {
      await extend(rpc, scope, cursor.end, open.tip, [], cursor, close);
      return closed;
    }
    assert.deepEqual(await pinned(rpc, cursor.end), cursor.end, 'PREFIX_REORG');
    const prior = { has: key => cursor.seen.has(key) || cursor.prior?.has(key) };
    const trial = { ...pending, prior };
    try {
      await extend(rpc, scope, trial.end, open.tip, [], trial, close);
    } catch (error) {
      if (trial.pendingScan) {
        for (const key of trial.pendingScan.seen) pending.seen.add(key);
        cursor.pendingScan = { end: trial.pendingScan.end, seen: pending.seen };
      }
      throw error;
    }
    for (const key of trial.seen) cursor.seen.add(key);
    cursor.end = trial.end;
    return closed;
  }
  async function pinned(rpc, point) {
    const { number, hash } = await header(rpc, point.number);
    return { number, hash };
  }
  async function verifyFrame(rpc, open, price, signedHash, unsigned) {
    let proveAdvance;
    const deferAdvance = unsigned ? prove => { proveAdvance = prove; } : undefined;
    const checks = [offer(rpc, price)];
    for (const tag of [open.tip.number, 'pending']) {
      checks.push(actors(rpc, accounts, expected, roles, tag));
      if (index >= 6) checks.push(state.before(rpc, index - 5, tag, hashes, open.tip, deferAdvance));
    }
    if (signedHash) for (const method of ['eth_getTransactionByHash', 'eth_getTransactionReceipt'])
      checks.push(rpc(method, [signedHash]).then(value => assert.equal(value, null, 'TAIL_PRESENT')));
    const results = await Promise.allSettled(checks);
    const error = results.find(r => r.status === 'rejected');
    if (error) throw error.reason;
    if (proveAdvance) {
      const tip = await proveAdvance();
      // Require a coherent live close on that exact parent, retaining the
      // opening sender/nonce set. A second split frame isn't corroboration.
      try { await fundingFrameR2(rpc, profile, undefined, { tip, senders: open.senders }); }
      catch (error) {
        if (error.code === 'CHECKPOINT_HEAD_CHANGED') throw new CaseError('CHECKPOINT_HEAD_DRIFT');
        throw error;
      }
      getterParent = { number: tip.number, hash: tip.hash };
      throw new CaseError('CHECKPOINT_HEAD_CHANGED');
    }
    const frame = await fundingFrameR2(rpc, profile, undefined, open);
    return { ...frame, price: results[0].value };
  }
  async function prime(rpc) {
    const tip = await header(rpc, 'latest');
    if (getterParent) {
      assert.ok(BigInt(tip.number) >= BigInt(getterParent.number), 'ADMISSION_ROLLBACK');
      assert.deepEqual(await pinned(rpc, getterParent), getterParent, 'ADMISSION_REORG');
      getterParent = undefined;
    }
    if (cursor.pendingScan) {
      // A new prime abandons a provisional close, never its reorg check.
      assert.deepEqual(await pinned(rpc, cursor.pendingScan.end), cursor.pendingScan.end, 'PREFIX_REORG');
      delete cursor.pendingScan;
    }
    await catchUp(rpc, scope, cursor, tip);
    return tip;
  }
  return { index, op, scope, offer, observe, prime };
}

// Synthetic approval is an explicit independent comparison of the entire
// envelope against the immutable, validated case, not a reusable permission.
export function approve(context, scope, index, intent) {
  const { profile } = context;
  const op = index < 6 ? profile.funding[index] : profile.bootstrap[index - 6];
  assert.deepEqual(intent.scope, scope);
  assert.deepEqual(intent.op, op);
  assert.equal(intent.create, op.createdRole ? profile.creates[index - 6].address : null);
  assert.equal(intent.chain, '11155111');
  assert.equal(intent.deadline, intent.q + 60000);
  assert.equal(intent.tip, 1);
  assert.ok(BigInt(intent.price) > 0n && BigInt(intent.price) <= BigInt(profile.policy.feeCapWei));
  assert.equal(intent.maximumWei, String(BigInt(op.valueWei) + BigInt(op.gasLimit) * BigInt(intent.price)));
  return digest(intent);
}

export async function execute(env, ledger, gate, wallet, dispatch, hooks) {
  const { index, op, scope, observe, offer } = gate;
  const { rpc, trace, context } = env;
  const q = performance.now(), deadline = q + 60000;
  trace.gate = 'quote';
  const price = await offer(rpc);
  const intent = { scope, op, chain: context.profile.chainId, q, deadline, price: String(price), tip: 1,
    maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price),
    create: op.createdRole ? context.profile.creates[index - 6].address : null };
  const intentSha256 = approve(context, scope, index, intent);
  remaining(performance.now(), deadline, 20000);
  await ledger.append({ index, phase: 'APPROVED', intent, intentSha256 });
  const request = transaction(op, price);
  let signed, raw;
  for (const name of ['load', 'sign', 'signed', 'dispatch']) {
    trace.gate = name;
    await hooks.beforeGate(name, q);
    const start = performance.now();
    for (let refresh = 0; ; refresh++) {
      remaining(performance.now(), deadline, 3000);
      try { await observe(rpc, price, signed?.hash); break; }
      catch (error) {
        if (error.code !== 'CHECKPOINT_HEAD_CHANGED' || refresh >= 2) throw error;
        trace.refreshes++;
      }
    }
    const floor = name === 'load' ? 20000 : name === 'sign' ? Math.max(13000, 2 * (performance.now() - start) + 3000) : 3000;
    remaining(performance.now(), deadline, floor);
    assert.equal(digest(intent), intentSha256);
    if (name === 'load') assert.equal(wallet.address, op.from, 'SIGNER');
    if (name === 'sign') {
      raw = await wallet.signTransaction(request);
      signed = Transaction.from(raw);
      assert.equal(signed.unsignedHash, Transaction.from(request).unsignedHash);
      assert.equal(signed.from, op.from);
      await ledger.append({ index, phase: 'SIGNED', transactionHash: signed.hash });
      await hooks.signed(ledger, signed.hash);
    }
  }
  trace.stage = 'post';
  const ack = await dispatch(raw, deadline);
  assert.equal(ack, signed.hash, 'ACK_MISMATCH');
}
