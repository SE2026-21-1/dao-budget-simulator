import assert from 'node:assert/strict';
import { toQuantity } from 'ethers';
import { canonicalBootstrap, emptySuccessor, pendingFrames } from '../../scripts/sc10_canonical_getters.mjs';
import { estimateOffer } from '../../scripts/sc10_case_execution.mjs';
import { quantity, sha256, uint } from '../../scripts/sc10_case_profile.mjs';
import { directFormat } from '../../scripts/sc10_transaction_permit.mjs';
import { mapProofReads } from '../../scripts/sc10_independent_reads.mjs';
import { balances } from './sc10-b-recovery.mjs';

export const orderFor = (op, { approvedTipWei } = { approvedTipWei: 1 }) =>
  ({ stage: op.stage, format: directFormat, review: { approvedTipWei } });

export function audit(context, records, rpc, history, root) {
  const { profileSha256, accountsSha256, profile } = context;
  const journal = { caseId: profile.caseId, stage: 'BOOTSTRAP', profileSha256, accountsSha256, records: records.slice(6) };
  return canonicalBootstrap({ context, journal, confirmedPrefix: journal.records.length, root, rpc, history });
}

async function account(rpc, address, tag, nonce, balance, identity, focus) {
  if (focus && tag === 'pending' && address !== focus.from && address !== focus.to) {
    assert.equal(quantity(await rpc('eth_getTransactionCount', [address, tag])), nonce, 'NONCE_DRIFT');
    return;
  }
  const [code, count, value] = await Promise.all(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']
    .map(method => rpc(method, [address, tag])));
  assert.ok(identity ? sha256(code) === identity.runtimeSha256 : code === '0x', 'CODE_DRIFT');
  assert.equal(quantity(count), nonce, 'NONCE_DRIFT');
  assert.equal(quantity(value), balance, 'BALANCE_DRIFT');
}

export async function actors({ profile, accounts }, plan, records, rpc, tags, focus) {
  const state = balances(profile, plan, records);
  await mapProofReads(Object.entries(accounts), async ([role, address]) => {
    const { nonce, balance } = state[role];
    for (const tag of tags) await account(rpc, address, tag, nonce, balance, undefined, focus);
  });
  return state;
}

// Funding and demo have no bootstrap getters to synthesize. Check actual
// account code, nonce and balance, not NUMBER from a pending codeFrame call.
export async function guard(context, plan, records, rpc, gate, { compact = false, review } = {}) {
  const { profile } = context, op = plan[records.length];
  assert.ok(!compact || review, 'MISSING_REVIEW');
  const order = orderFor(op, review);
  const observe = pendingFrames(rpc, profile);
  let previous, price, tip;
  async function destinations(tags, focus) {
    await mapProofReads(profile.creates, async ({ role, address }) => {
      const identity = op.stage === 'DEMO' ? gate.proof.identities[role] : null;
      for (const tag of tags) await account(rpc, address, tag, identity ? 1n : 0n, 0n, identity, focus);
    });
  }
  if (op.stage === 'BOOTSTRAP') {
    await gate.admitEmptySuffix();
    const height = await gate.prepareNumbered();
    await actors(context, plan, records, rpc, [height]);
  } else {
    tip = await rpc('eth_getBlockByNumber', ['latest', false]);
    const h = quantity(tip.number);
    const [anchor, middle] = await Promise.all([h - 2n, h - 1n].map(n => rpc('eth_getBlockByNumber', [toQuantity(n), false])));
    assert.ok(anchor.number === toQuantity(h - 2n) && middle.number === toQuantity(h - 1n)
      && tip.parentHash === middle.hash && middle.parentHash === anchor.hash, 'K2_ANCESTRY');
    await actors(context, plan, records, rpc, [anchor.number, tip.number]);
    await destinations([anchor.number, tip.number]);
  }
  async function admit(offer) {
    assert.equal(price, undefined);
    price = offer;
    if (op.stage === 'BOOTSTRAP') return gate.admitEmptySuffix();
    const old = quantity(tip.number);
    tip = await emptySuccessor(rpc, tip, profile);
    return Number(quantity(tip.number) - old);
  }
  const pending = async focus => {
    assert.equal(quantity(await rpc('eth_chainId')), 11155111n);
    const [, state] = await mapProofReads([
      () => estimateOffer(rpc, context, order, op, price),
      () => actors(context, plan, records, rpc, ['pending'], focus),
    ], read => read());
    assert.equal(state[op.role].nonce, uint(op.nonce));
    assert.ok(state[op.role].balance >= uint(op.valueWei) + uint(op.gasLimit) * price, 'FUNDS');
  };
  let next = 'PRE_SIGN';
  async function boundary(phase, beforeClose) {
    assert.ok(price && phase === next, 'NOT_ADMITTED');
    next = null;
    await verify(phase, beforeClose);
    if (phase === 'PRE_SIGN') next = 'PRE_DISPATCH';
  }
  async function verify(phase, beforeClose) {
    const focus = compact && phase === 'PRE_DISPATCH' ? op : undefined;
    const check = () => pending(focus);
    if (op.stage === 'BOOTSTRAP') return gate.boundary(phase, check, beforeClose, { compact });
    const open = await observe(previous, compact);
    assert.deepEqual(open.tip, tip, 'HEAD_DRIFT');
    await mapProofReads([check, () => destinations(['pending'], focus)], read => read());
    if (beforeClose) await beforeClose();
    const close = await observe(open, compact);
    for (const frame of [previous, open]) if (frame) for (const [key, hash] of frame.senders) {
      assert.ok(!close.senders.has(key) || close.senders.get(key) === hash, 'PENDING_REPLACEMENT');
      close.senders.set(key, hash);
    }
    assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'REORG');
    assert.deepEqual(await rpc('eth_getBlockByNumber', ['latest', false]), tip, 'HEAD_DRIFT');
    previous = close;
  }
  return { admit, boundary };
}
