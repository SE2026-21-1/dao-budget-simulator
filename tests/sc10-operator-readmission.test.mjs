import assert from 'node:assert/strict';
import test from 'node:test';
import { concat, id, toBeHex, toQuantity, Transaction, ZeroHash } from 'ethers';
import { prepareGate } from './helpers/sc10-academic-gates.mjs';
import { anchor, digest, header, reconcile, transaction } from './helpers/sc10-academic-proof.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { operatorAdmission, operatorLimit } from './helpers/sc10-operator-admission.mjs';
import { scopedState, unpackGetters } from './helpers/sc10-operator-getters.mjs';

const height = n => ({ number: toQuantity(n), hash: id(String(n)), parentHash: id(String(n - 1)) });
const word = n => toBeHex(n, 32);
const block = height(7);
function response({ parent = block.hash, number = 8, success = 1, size = 32, value = 1 } = {}) {
  return concat([word(number), parent, word(success), word(size), word(value), ZeroHash, ZeroHash, ZeroHash]);
}

const state = scopedState({ async before(read, b, tag) {
  const role = await read('eth_call', [{ to: '0x' + 'ab'.repeat(20), data: '0x91d14854' + '0'.repeat(128) }, tag]);
  assert.equal(role, word(1), 'STALE_ROLE');
} });

test('actor-independent getter frame rejects wrong block/parent, reverted or truncated calls and incorrect role', async () => {
  for (const value of [response({ number: 7 }), response({ parent: ZeroHash }), response({ success: 0 }),
    response({ size: 129 }), response().slice(0, -2)])
    assert.throws(() => unpackGetters(value, 1, block, 'pending'), /GETTER_/);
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

// Reach the bootstrap gate through six independently reconciled K2 rows.
// The public funding fixture is in-memory only; no network or node is used.
async function funded() {
  const chain = fundingFixture(), { profile, accounts } = chain, price = chain.saved.quote;
  const plan = [...profile.funding, ...profile.bootstrap];
  const blocks = new Map();
  let head = 12;
  const binding = { start: anchor(height(head)), genesis: profile.manifestTemplate.network.genesisHash,
    source: profile.deploymentSource, caseId: profile.caseId, chainId: profile.chainId,
    policy: 'OFFLINE_SEQUENTIAL_E_ONLY', addresses: profile.creates.map(c => c.address) };
  const ledger = { entries: [], seal: digest(binding),
    append(row) { this.entries.push(row); this.seal = digest(this.entries); } };
  const rpc = async (method, params = []) => {
    if (method === 'eth_getLogs') return [];
    if (method === 'eth_getBlockByNumber' && !['0x0', 'pending'].includes(params[0])) {
      const n = params[0] === 'latest' ? head : Number(params[0]);
      return { ...height(n), stateRoot: id(`state-${n}`), transactions: blocks.get(n) ?? [] };
    }
    return chain.options.rpc(method, params);
  };
  const env = { context: { profile, accounts }, plan, binding, state, rpc };
  for (const [index, op] of profile.funding.entries()) {
    const raw = await chain.wallets.deployer.signTransaction(transaction(op, price));
    const transactionHash = Transaction.from(raw).hash;
    const intent = { op, price: String(price) };
    ledger.append({ index, phase: 'APPROVED', intent, intentSha256: digest(intent) });
    ledger.append({ index, phase: 'SIGNED', transactionHash });
    chain.saved.journals.push({ records: [{ transactionHash, status: 'SIGNED' }] });
    await chain.options.rpc('eth_sendRawTransaction', [raw]);
    const { number: blockNumber, hash: blockHash } = height(++head);
    blocks.set(head, [transactionHash]);
    const slot = { blockNumber, blockHash, transactionIndex: '0x0' };
    Object.assign(chain.transactions.get(transactionHash), slot);
    const receipt = Object.assign(chain.receipts.get(transactionHash), slot);
    receipt.logs.push({ ...slot, transactionHash, logIndex: '0x0', removed: false,
      address: '0xfffffffffffffffffffffffffffffffffffffffe', data: word(op.valueWei),
      topics: [id('Transfer(address,address,uint256)'), word(op.from), word(op.to)] });
    head += 2;
    await reconcile(env, ledger);
  }
  return { env, ledger, price, head };
}

test('pending getter advancement re-admits only a coherent unsigned frame under the original quote', async t => {
  const { env, ledger, price, head } = await funded();
  async function attempt({ jump = 1, getter, signed, pinned, nonce, withdrawal, fork, stale, expire, reorg } = {}) {
    const { a, ctx, advance } = await gate(), probe = prepareGate(env, ledger);
    let latest = head, moved = false;
    const reads = [], estimates = [];
    async function rpc(method, params = []) {
      const [arg, tag] = params;
      if (method === 'eth_call') {
        reads.push(tag);
        if (tag !== 'pending') return response({ number: Number(tag) + (pinned ? 1 : 0), parent: height(Number(tag)).parentHash });
        const first = !moved;
        if (first) {
          moved = true;
          latest += jump;
          if (expire) advance(40000);
        }
        return response({ number: latest + 1, parent: height(latest).hash, ...(first && getter) });
      }
      if (method === 'eth_blockNumber') return toQuantity(latest);
      if (method === 'eth_getBlockByNumber' && arg === 'pending') return {
        ...await env.rpc(method, params), number: toQuantity(latest + 1), parentHash: height(latest).hash,
        transactions: [], stateRoot: id('pending'),
        withdrawals: moved && withdrawal ? [{ address: probe.op.from }] : [] };
      if (method === 'eth_getBlockByNumber' && arg !== '0x0') {
        const n = arg === 'latest' ? (stale && moved ? head : latest) : Number(arg);
        const block = await env.rpc(method, [toQuantity(n), false]);
        if (fork && n === head + 1) return { ...block, parentHash: id('other branch') };
        if (reorg && ctx.retries && n === latest) return { ...block, hash: id('replacement') };
        return block;
      }
      if (method === 'eth_getTransactionCount' && nonce && tag === 'pending') return '0xff';
      if (method === 'eth_estimateGas') estimates.push(arg);
      return env.rpc(method, params);
    }
    ctx.prime = () => probe.prime(rpc);
    ctx.latest = () => header(rpc, 'latest');
    ctx.observe = selected => probe.observe(rpc, price, signed, selected);
    return { a, ctx, reads, estimates };
  }
  for (const jump of [1, 2]) await t.test(`verified extension by ${jump}`, async () => {
    const { a, ctx, reads, estimates } = await attempt({ jump });
    const frame = await a.admit(ctx);
    assert.equal(frame.tip.hash, height(head + jump).hash);
    assert.equal(frame.price, price);
    assert.equal(ctx.retries, 1);
    assert.deepEqual(reads, [toQuantity(head), 'pending', toQuantity(head + jump), 'pending']);
    assert.deepEqual(estimates[1], estimates[0]);
    await assert.rejects(a.admit(ctx), /NO_FRESH_QUOTE/);
  });
  for (const [name, options, expected, retries = 0] of [
    ['same-height conflict', { jump: 0, getter: { parent: ZeroHash } }, /GETTER_PARENT/],
    ['wrong advanced parent', { getter: { parent: ZeroHash } }, /GETTER_PARENT/],
    ['orphaned extension', { jump: 2, fork: true }, /GETTER_PARENT/],
    ['contradictory latest', { stale: true }, /CHECKPOINT_HEAD_DRIFT/],
    ['reorg before re-prime', { reorg: true }, /ADMISSION_REORG/, 1],
    ['pinned getter drift', { pinned: true }, /GETTER_HEIGHT/],
    ['concurrent role change', { getter: { value: 0 } }, /STALE_ROLE/],
    ['concurrent revert', { getter: { success: 0 } }, /GETTER_REVERT/],
    ['concurrent nonce change', { nonce: true }, /NONCE:deployer/],
    ['unsafe close', { withdrawal: true }, /PENDING_DIRECT_WITHDRAWAL/],
    ['already signed', { signed: id('signed') }, /GETTER_HEIGHT/],
    ['original quote spent', { expire: true }, /DEADLINE/],
  ]) await t.test(name, async () => {
    const { a, ctx } = await attempt(options);
    await assert.rejects(a.admit(ctx), expected);
    assert.equal(ctx.retries, retries);
  });
});
