// One explicitly authorized row. No default provider, keystore or approval.
import assert from 'node:assert/strict';
import { Transaction } from 'ethers';
import { submitSignedTransaction } from './governance_sepolia.mjs';
import { estimateOffer } from './sc10_case_execution.mjs';
import { quantity } from './sc10_case_profile.mjs';
import { actors, audit, guard, orderFor } from '../tests/helpers/sc10-b-guard.mjs';
import { digest, steps, verifySigned } from '../tests/helpers/sc10-b-ledger.mjs';
import { reconcile } from '../tests/helpers/sc10-b-recovery.mjs';

const label = i => i < 6 ? `F${i + 1}` : i < 23 ? `B${i - 5}` : `D${i - 22}`;

export async function executeRow(state, io) {
  const { context, binding, plan, records, disk, index, gate } = state;
  const { review } = binding;
  const { now, rpc, send, budget, prepareSigner, decide, campaign, approve, activate, checkAuthority,
    drain, waitForK2, mark, local, elapsed } = io;
  assert.ok(Number.isInteger(index) && index >= 0 && index < 30 && index === records.length, 'INVALID_PREFIX');
  assert.equal(disk.pin().count, index * steps.length, 'AMBIGUOUS_TAIL');
  const op = plan[index], id = label(index), previous = disk.pin().seal;
  const feeReview = binding.mode === 'SEPOLIA' ? review : { approvedTipWei: 1 };
  mark(index, 'AUDIT');
  if (index) {
    const end = await disk.current(), last = records.at(-1);
    assert.deepEqual(end.record, last);
    assert.equal(end.audit, digest({ record: last, effect: end.effect }));
    const { blockNumber, blockHash } = last.receipt;
    assert.equal((await rpc('eth_getBlockByNumber', [blockNumber, false])).hash, blockHash, 'ORPHANED_PREFIX');
    assert.ok(quantity(await rpc('eth_blockNumber')) >= quantity(blockNumber) + 2n, 'K2');
  }
  checkAuthority();
  const session = await local(index, 'REVIEW', () => campaign
    ? campaign.decide(binding, index, previous, binding.cap)
    : decide(binding, index, previous, binding.cap,
      request => {
        const { row, grant, lifetimeMs } = request;
        assert.deepEqual(row.op, op);
        assert.equal(row.previous, previous);
        assert.equal(row.deployment, digest(binding));
        assert.equal(row.price, binding.cap);
        assert.equal(grant, digest({ row, lifetimeMs }));
        return approve(request);
      }));
  const activation = campaign ? campaign.activation : await activate(session.openedAt, previous);
  checkAuthority();
  session.active();
  const sign = await prepareSigner(index);
  await io.readyForPrepare();
  mark(index, 'PREPARE');
  const { admit, boundary } = await guard(context, plan, records, rpc, gate, { review: feeReview });
  await io.readyForQuote();
  mark(index, 'APPROVAL');
  const claim = await session.quote(fixed => estimateOffer(rpc, context, orderFor(op, feeReview), op, fixed));
  const price = BigInt(claim.row.price), cutoff = claim.approval.expiresAt;
  function margin(floor) {
    checkAuthority(floor, claim);
    session.authorize(claim);
    assert.ok(now() + floor < cutoff, 'DEADLINE');
  }
  const persist = (phase, data) => local(index, 'JOURNAL', async () => {
    await disk.append(phase, data, now());
    io.checkpoint?.(disk.pin(), phase);
  });
  margin(review.loadMs);
  await drain(id);
  mark(index, 'ADMISSION');
  const before = budget.totals();
  const crossed = await admit(price);
  const required = 2 * 1091 + 50;
  const ceiling = 2400;
  assert.ok(budget.totals().cu - before.cu + required <= ceiling, 'DISPATCH_RESERVE');
  budget.reserve(required);
  // Admission can cost more than three children. Leave the previous K2
  // seal intact on rejection; a retry requires an entirely new decision.
  margin(review.loadMs);
  await persist('CLAIMED', { ...claim, activation });
  margin(review.loadMs);
  const start = elapsed();
  mark(index, 'PRE_SIGN');
  await boundary('PRE_SIGN');
  const signing = elapsed(), floor = Math.max(review.signMs, 2 * (signing - start) + review.dispatchMs);
  margin(floor);
  const signingMargin = cutoff - now() - floor;
  const { raw, transactionHash } = await local(index, 'SIGN', () => sign(disk, index, now, session));
  const identity = { transactionHash };
  let timing;
  const hash = await submitSignedTransaction(async (method, params) => {
    margin(review.dispatchMs);
    return send(method, params);
  }, raw, async expected => {
    assert.equal(expected, transactionHash);
    await persist('SIGNED', identity);
    margin(review.signMs);
    await io.afterSigned?.();
    const dispatchStart = elapsed();
    mark(index, 'PRE_DISPATCH');
    await boundary('PRE_DISPATCH', async () => {
      margin(review.dispatchMs);
      await persist('DISPATCHING', identity);
      mark(index, 'PRE_DISPATCH');
    });
    const durable = await disk.current();
    assert.equal(durable.phase, 'DISPATCHING');
    assert.equal(durable.index, index);
    verifySigned(Transaction.from(raw), op, String(price), durable.transactionHash);
    io.beforeSend?.(id, tx => verifySigned(tx, op, String(price), durable.transactionHash));
    const criticalCU = budget.totals().cu - before.cu + 50;
    assert.ok(criticalCU <= ceiling, 'DISPATCH_RESERVE');
    timing = { id, criticalMs: elapsed() - start, preSignMs: signing - start, signingMargin, criticalCU,
      headroomCU: 2400 - criticalCU, preDispatchMs: elapsed() - dispatchStart,
      dispatchMargin: cutoff - now() - review.dispatchMs };
    mark(index, 'SEND');
  });
  await persist('SUBMITTED', { transactionHash: hash });
  mark(index, 'CONFIRM');
  await waitForK2(hash);
  const result = await confirmRow(state, io, hash, String(price));
  const { record, effect } = result;
  await persist('CONFIRMED_K2', { ...identity, record, effect, audit: digest({ record, effect }) });
  return { ...result, timing, crossed, session };
}

export async function confirmRow(state, io, hash, price) {
  const { context, plan, records, index, root, history, gate } = state;
  const { rpc, checkEffect, mark, elapsed } = io;
  const op = plan[index];
  const { block, record } = await reconcile(rpc, op, price, hash);
  if (op.stage === 'DEMO') checkEffect(record.receipt, block);
  records.push(record);
  await actors(context, plan, records, rpc, [block.number, 'pending']);
  const effect = { blockHash: block.hash };
  let nextGate = gate, auditMs;
  if (records.length >= 6 && records.length <= 23) {
    mark(Math.min(index + 1, 22), records.length === 23 ? 'CONFIRM' : 'AUDIT');
    const began = elapsed();
    nextGate = await audit(state.original ?? context, records, rpc, history, root);
    effect.tipAnchor = nextGate.proof.tipAnchor;
    auditMs = elapsed() - began;
    effect.proofSha256 = digest(nextGate.proof);
    if (records.length === 23) effect.identities = nextGate.proof.identities;
  }
  return { record, effect, gate: nextGate, auditMs };
}
