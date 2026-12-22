import assert from 'node:assert/strict';
import test from 'node:test';
import { concat, id, toBeHex, ZeroHash } from 'ethers';
import { operatorAdmission, operatorLimit } from './helpers/sc10-operator-admission.mjs';
import { scopedState, unpackGetters } from './helpers/sc10-operator-getters.mjs';

const height = n => ({ number: `0x${n}`, hash: id(String(n)), parentHash: id(String(n - 1)) });
const word = n => toBeHex(n, 32);
const block = height(7);
function response({ parent = block.hash, number = 8, success = 1, size = 32, value = 1 } = {}) {
  return concat([word(number), parent, word(success), word(size), word(value), ZeroHash, ZeroHash, ZeroHash]);
}

test('actor-independent getter frame rejects wrong block/parent, reverted or truncated calls and incorrect role', async () => {
  for (const value of [response({ number: 7 }), response({ parent: ZeroHash }), response({ success: 0 }),
    response({ size: 129 }), response().slice(0, -2)])
    assert.throws(() => unpackGetters(value, 1, block, 'pending'), /GETTER_/);
  const state = scopedState({ async before(read, b, tag) {
    const role = await read('eth_call', [{ to: '0x' + 'ab'.repeat(20), data: '0x91d14854' + '0'.repeat(128) }, tag]);
    assert.equal(role, word(1), 'STALE_ROLE');
  } });
  await state.before(async () => response(), 11, 'pending', {}, block);
  await assert.rejects(state.before(async () => response({ value: 0 }), 11, 'pending', {}, block), /STALE_ROLE/);
});

async function gate() {
  let ms = 0;
  const a = await operatorAdmission({ limit: operatorLimit, now: () => ms, sleep: async n => { ms += n; } });
  await a.beforeQuote();
  const ctx = { funding: false, manual: true, check() { assert.ok(ms < 40000, 'DEADLINE'); },
    prime: async () => block, latest: async () => block, observe: async () => ({ tip: block }),
    retry() { ctx.retries++; }, retries: 0 };
  return { a, ctx, advance(n) { ms += n; } };
}

test('only demonstrable unsigned advances refresh; signed, orphaned, role and nonce conflicts never do', async () => {
  const { a, ctx } = await gate();
  let attempts = 0;
  ctx.observe = async () => {
    if (!attempts++) throw Object.assign(new Error(), { code: 'CHECKPOINT_HEAD_CHANGED' });
    return { tip: block };
  };
  await a.admit(ctx);
  assert.equal(ctx.retries, 1);
  await assert.rejects(a.admit(ctx), /NO_FRESH_QUOTE/);
  assert.throws(() => a.resetUnsigned(), /NOT_UNSIGNED/);
  for (const code of ['CHECKPOINT_ORPHANED', 'PENDING_REPLACEMENT', 'NONCE:deployer', 'STALE_ROLE', 'REVIEW_PRICE_CHANGED']) {
    const { a, ctx } = await gate();
    ctx.observe = async () => { throw Object.assign(new Error(code), { code }); };
    await assert.rejects(a.admit(ctx), { code });
    assert.equal(ctx.retries, 0);
  }
});

test('same-height disagreement, repeated head churn and spent quote fail closed without new authority', async () => {
  const { a, ctx, advance } = await gate();
  await assert.rejects(a.admit({ ...ctx, latest: async () => ({ ...block, hash: ZeroHash }) }), /ADMISSION_REORG/);
  ctx.observe = async () => ({ tip: height(8) });
  await assert.rejects(a.admit(ctx), /ADMISSION_EXHAUSTED/);
  assert.equal(ctx.retries, 3);
  advance(40000);
  await assert.rejects(a.admit(ctx), /DEADLINE/);
});
