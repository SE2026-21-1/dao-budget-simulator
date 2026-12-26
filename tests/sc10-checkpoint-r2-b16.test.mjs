import assert from 'node:assert/strict';
import test from 'node:test';
import { Transaction, id, toBeHex, toQuantity } from 'ethers';
import { observationGate } from '../scripts/sc10_observation.mjs';
import { fixture } from './helpers/sc10-bootstrap-synthetic.mjs';
import { syntheticActors } from './helpers/sc10-case-fork.mjs';
import { createImpactGate } from './helpers/sc10-impact.mjs';

// Public synthetic wallets, disjoint from the protected actors. Calldata plus an
// access list must remain unclassified, not be treated as a harmless transfer.
const { A, B, C } = syntheticActors().wallets;
const tx = Transaction.from(await A.signTransaction({ type: 2, chainId: 11155111, nonce: 0,
  to: B.address, data: '0xf00dbabe', gasLimit: 100000n, maxFeePerGas: 10n, maxPriorityFeePerGas: 1n,
  accessList: [{ address: C.address, storageKeys: [id('slot')] }] }));
const candidate = { hash: tx.hash, from: tx.from, to: tx.to, input: tx.data, type: '0x2', chainId: '0xaa36a7',
  nonce: '0x0', gas: toQuantity(tx.gasLimit), value: '0x0', accessList: tx.accessList,
  maxFeePerGas: '0xa', maxPriorityFeePerGas: '0x1', r: tx.signature.r, s: tx.signature.s,
  yParity: toQuantity(tx.signature.yParity) };

// TV1 transport: all outstanding calls at setImmediate resolve in one wave.
// Time advances at response, not once per RPC or once per Promise.all.
function scenario(t, density, latency = 0, direct = false) {
  const f = fixture(16), read = f.rpc, rows = new Map(), observed = new Set();
  const state = { height: 57, rpc: 0, waves: 0, overhead: 0, ms: 0, observed };
  function advance(waves, calls) {
    state.waves += waves;
    state.overhead += calls;
    state.ms += waves * latency;
    if (latency) state.height = 57 + Math.floor(state.ms / 12000);
  }
  let wave;
  f.rpc = async (method, params = []) => {
    state.rpc++;
    wave ??= new Promise(resolve => setImmediate(() => {
      wave = undefined;
      advance(1, 0);
      resolve();
    }));
    await wave;
    const [arg] = params;
    if (method === 'eth_blockNumber') return toQuantity(state.height);
    if (method === 'eth_call' && !arg.to) {
      const tag = params[1] === 'pending' ? toQuantity(state.height + 1) : params[1] === 'latest' ? toQuantity(state.height) : params[1];
      return read(method, [arg, tag]);
    }
    if (method === 'eth_getBlockByNumber') {
      if (arg === 'pending') return { number: toQuantity(state.height + 1), parentHash: id(`block-${state.height}`),
        stateRoot: id('pending'), miner: null, withdrawals: [], gasLimit: '0x3938700', baseFeePerGas: '0x1',
        transactions: latency ? [candidate] : [] };
      const number = arg === 'latest' ? state.height : Number(arg);
      const block = await read(method, [toQuantity(number), false]);
      block.stateRoot = id(`state-${number}`);
      if (number >= 10) for (let i = 0; i < density; i++) {
        const hash = toBeHex(number * density + i, 32);
        if (!rows.has(hash)) rows.set(hash, { transactionHash: hash, blockHash: block.hash, blockNumber: block.number,
          transactionIndex: toQuantity(block.transactions.length), status: '0x1', logs: [] });
        block.transactions.push(hash);
      }
      return block;
    }
    if (method === 'eth_getTransactionReceipt' && rows.has(arg)) {
      observed.add(arg);
      return rows.get(arg);
    }
    if (method === 'eth_getLogs' && Array.isArray(arg.address)) return f.activeReceipts.flatMap(r => r.logs).filter(log =>
      arg.address.includes(log.address) && Number(log.blockNumber) >= Number(arg.fromBlock) && Number(log.blockNumber) <= Number(arg.toBlock));
    if (f.context.profile.creates.some(c => c.address === arg)) {
      if (method === 'eth_getTransactionCount') return '0x1';
      if (method === 'eth_getBalance') return '0x0';
    }
    return read(method, params);
  };
  async function measure(label, run) {
    observed.clear();
    const { rpc, waves, height, overhead } = state, start = process.hrtime.bigint();
    let error;
    try { return await run(); }
    catch (e) { error = e; throw e; }
    finally {
      const count = state.waves - waves;
      t.diagnostic(JSON.stringify({ B16: label, direct, density, from: height, to: state.height,
        measuredRpc: state.rpc - rpc, modeledExtraRpc: state.overhead - overhead, waves: count,
        localWallMs: Number(process.hrtime.bigint() - start) / 1e6,
        ...(latency ? { latency, modelMs: count * latency } : { model105Ms: count * 105, model113Ms: count * 113 }),
        result: error ? error.code ?? error.message : 'OK' }));
    }
  }
  return { f, state, advance, measure, gate: createImpactGate(f.root, { r2: true, direct }) };
}

for (const density of [0, 100]) test(`B16 impact: cold, warm, H+1 with ${density} extra transactions/block`, async t => {
  const { f, state, gate, measure } = scenario(t, density);
  const cold = await measure('cold', () => gate(f));
  assert.equal(cold.tipAnchor.number, '57');
  assert.equal(state.observed.size, 48 * density);
  const warm = await measure('warm', () => gate(f));
  assert.deepEqual(warm, cold);
  state.height++;
  const next = await measure('+1', () => gate(f));
  assert.equal(next.confirmedPrefix, 16);
  assert.equal(Number((next.observationTip ?? next.tipAnchor).number), 58);
  if (next.observationTip) assert.deepEqual(next.tipAnchor, cold.tipAnchor, 'historical audit cannot be relabeled H+1');
  assert.equal(next.status, 'NOT_AUTHORIZED');
  for (let i = 0; i < density; i++) assert.ok(state.observed.has(toBeHex(58 * density + i, 32)), 'unverified K2 gap');
  for (const hash of state.observed) assert.ok(Number(hash) >= 56 * density, 'replayed confirmed background receipts');
});

for (const fault of ['orphan', 'nonce', 'missing receipt', 'hidden event']) test(`B16 H+1 rejects ${fault}`, async t => {
  const { f, gate, state } = scenario(t, 1), read = f.rpc;
  await gate(f);
  state.height++;
  const address = f.context.profile.creates[0].address;
  let injected = false;
  f.rpc = async (method, params = []) => {
    const result = await read(method, params);
    if (fault === 'orphan' && method === 'eth_getBlockByNumber' && params[0] === '0x39') {
      injected = true;
      return { ...result, hash: id('orphan') };
    }
    if (fault === 'nonce' && method === 'eth_getTransactionCount' && params[0] === address && params[1] === 'pending') {
      injected = true;
      return '0x2';
    }
    if (method === 'eth_getTransactionReceipt' && params[0] === toBeHex(58, 32)) {
      if (fault === 'missing receipt') { injected = true; return null; }
      if (fault === 'hidden event') {
        injected = true;
        const { status, logs, ...slot } = result;
        return { ...result, logs: [{ ...slot, address, removed: false, logIndex: '0x0', topics: [id('hidden')], data: '0x' }] };
      }
    }
    return result;
  };
  await assert.rejects(gate(f), error => {
    assert.ok(injected, 'failure unrelated to injected evidence');
    if (fault === 'nonce') assert.equal(error.code, 'CREATE_NONCE_DRIFT');
    if (fault === 'orphan') assert.equal(error.code, 'CHECKPOINT_ORPHANED');
    if (fault === 'missing receipt') assert.match(error.message, /DELTA_RECEIPT/);
    if (fault === 'hidden event') assert.match(error.message, /UNEXPECTED_DELTA/);
    return true;
  });
});

test('direct B16 rechecks canonical suffix, rejects reported effects and leaves hidden receipts to cold audit', async t => {
  const { f, gate, state, measure } = scenario(t, 100, 0, true);
  const read = f.rpc;
  await measure('cold', () => gate(f));
  await measure('warm', () => gate(f));
  state.height++;
  let filter;
  f.rpc = async (method, params = []) => {
    if (method === 'eth_getLogs') filter = params[0];
    return read(method, params);
  };
  const proof = await measure('+1', () => gate(f));
  assert.equal(proof.observationTip.hash, id('block-58'));
  assert.equal(state.observed.size, 0);
  assert.deepEqual(filter, { fromBlock: '0x3a', toBlock: '0x3a', address: f.context.profile.creates.map(c => c.address) });
  state.height++;
  f.rpc = async (method, params = []) => method === 'eth_getLogs' ? [{ address: filter.address[0] }] : read(method, params);
  await assert.rejects(gate(f), /UNEXPECTED_DELTA/);
  f.rpc = async (method, params = []) => {
    const result = await read(method, params);
    if (method !== 'eth_getTransactionReceipt' || params[0] !== toBeHex(5800, 32)) return result;
    const { status, logs, ...slot } = result;
    return { ...result, logs: [{ ...slot, address: filter.address[0], removed: false, logIndex: '0x0', topics: [], data: '0x' }] };
  };
  await assert.rejects(createImpactGate(f.root, { r2: true, direct: true }).prepare(f), /UNEXPECTED_DELTA/);
});

const review = { quoteMs: 60000, loadMs: 20000, signMs: 5000, dispatchMs: 1000 };

// Compare TV1's impact-only advancing-head repro independently of the modeled
// surrounding work. Start nine seconds into a slot, with a fresh grant.
for (const latency of [105, 113]) test(`B16 impact only, advancing heads, ${latency}ms/wave`, async t => {
  const { f, gate, state, measure } = scenario(t, 0, latency);
  state.ms = 9000;
  const clock = () => state.ms;
  t.mock.method(performance, 'now', clock);
  let attempts = 0;
  const order = { expiresAt: new Date(300000).toISOString(), review };
  const observe = observationGate(f.rpc, clock, order, { permits: [] }, () => {
    attempts++;
    return gate(f);
  });
  if (gate.prepare) await measure('sparse preparation', () => gate.prepare(f));
  try {
    const proof = await measure('advancing impact only', () => observe());
    assert.equal(Number((proof.observationTip ?? proof.tipAnchor).number), state.height);
    assert.ok(state.height > 57);
    assert.deepEqual(proof.pendingObservations.map(row => row.unclassified), [1, 1]);
  } finally {
    t.diagnostic(JSON.stringify({ attempts, totalMsIncludingPreparation: clock() - 9000 }));
  }
});

// Sensitivity model, not an execution/permit test. Only impact + observation are
// executed. Other RPC dependencies are modeled; operator/CPU/fsync time is zero.
// No signer, permit issuance, transport or network. HOLD is a feasibility result.
for (const direct of [false, true]) for (const latency of [105, 113])
test(`B16 12s heads, complex pending, ${latency}ms/wave, direct=${direct}`, async t => {
  const { f, gate, state, advance, measure } = scenario(t, 100, latency, direct);
  const clock = () => state.ms;
  t.mock.method(performance, 'now', clock);
  const order = { expiresAt: new Date(300000).toISOString(), review };
  const journal = { permits: [] };
  let phase, quote, attempts = 0;
  const prepared = typeof gate.prepare === 'function';
  const observe = observationGate(f.rpc, clock, order, journal, async () => {
    attempts++;
    // Chain (4), 6+16 receipt proofs (5 reads each, groups of 4), 9 actors
    // (6 reads each, groups of 4). Before r2 preparation these ran serially.
    advance(prepared ? 4 : 52, 168);
    const start = state.waves;
    const proof = await gate(f);
    assert.deepEqual(proof.pendingObservations.map(row => row.complex), [1, 1]);
    if (prepared) advance(Math.max(0, 30 - (state.waves - start)), 0);
    if (phase === 'quote') quote ??= clock();
    advance(4, 4); // fee, pending, estimate, pending
    if (phase === 'signed' || phase === 'dispatch') advance(2, 2); // tail hash + receipt
    return proof;
  });
  try {
    if (prepared) await measure('prepare outside observation', () => gate.prepare(f));
    for (phase of ['reserved', 'pre-private', 'quote', 'load', 'sign', 'signed', 'dispatch']) {
      const floor = phase === 'signed' ? 'dispatch' : phase;
      const started = clock();
      const proof = await measure(`modeled engine: ${phase}`, () => observe(journal.permits.length ? floor : undefined));
      assert.equal(Number((proof.observationTip ?? proof.tipAnchor).number), state.height);
      if (phase === 'quote') journal.permits.push({ expiresAt: Math.min(quote + review.quoteMs, Date.parse(order.expiresAt)) });
      if (journal.permits.length) {
        const margin = journal.permits[0].expiresAt - clock() - review[phase === 'quote' ? 'loadMs' : `${floor}Ms`];
        t.diagnostic(JSON.stringify({ phase, ageMs: clock() - quote, marginMs: margin }));
        assert.ok(margin >= 0);
        if (phase === 'sign' && journal.permits[0].expiresAt - clock() < 2 * (clock() - started) + review.dispatchMs)
          throw Object.assign(new Error('pre-sign admission'), { code: 'INSUFFICIENT_OPERATOR_MARGIN' });
      }
    }
  } catch (error) {
    assert.ok(!direct && ['OBSERVATION_BUDGET_EXHAUSTED', 'OBSERVATION_HISTORY_GAP', 'PERMIT_EXPIRED_OR_FUTURE', 'INSUFFICIENT_OPERATOR_MARGIN'].includes(error.code),
      error.stack);
    t.diagnostic(JSON.stringify({ HOLD: phase, code: error.code, ageMs: quote === undefined ? null : clock() - quote }));
  } finally {
    t.diagnostic(JSON.stringify({ scope: 'modeled B16 through pre-dispatch or first HOLD', direct, attempts,
      measuredRpc: state.rpc, modeledExtraRpc: state.overhead, waves: state.waves, elapsedMs: state.ms, head: state.height }));
  }
});
