// Explicit isolated integration only. No URL, key, profile or RPC parameter.
import assert from 'node:assert/strict';
import test from 'node:test';
import { toQuantity } from 'ethers';
import { submitSignedTransaction } from '../scripts/governance_sepolia.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { estimateOffer } from '../scripts/sc10_case_execution.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { quantity } from '../scripts/sc10_case_profile.mjs';
import { prepareDemoPayload } from '../scripts/sc10_demo_payload.mjs';
import { accountBudget } from '../scripts/sc10_inactive_adapter.mjs';
import { historicalGetters } from '../scripts/sc10_canonical_getters.mjs';
import { numberedRead, profileTrace } from './helpers/sc10-b-rpc.mjs';
import { createOfflineCase, freshDisposableCase } from './helpers/sc10-case-fork.mjs';
import { exportSynthetic } from './helpers/sc10-b-bundle.mjs';
import { governance } from './helpers/sc10-b-demo.mjs';
import { authenticate, segment, verifyEvidence } from './helpers/sc10-b-evidence.mjs';
import { actors, audit, guard, orderFor } from './helpers/sc10-b-guard.mjs';
import { custody, digest, ledger, reviewer, steps, verifySigned } from './helpers/sc10-b-ledger.mjs';
import { coldRead, prefixAnchor, reconcile, starts } from './helpers/sc10-b-recovery.mjs';
import { stress } from './helpers/sc10-b-stress.mjs';

const label = i => i < 6 ? `F${i + 1}` : i < 23 ? `B${i - 5}` : `D${i - 22}`;
const cuts = [1, 6, 11, 12, 22, 23];

// Meter actual calls before local transport. Model provider pacing separately
// from wall time; never sleep a synthetic node to imitate a public provider.
function meter(node) {
  const start = performance.now(), trace = [];
  const elapsed = () => performance.now() - start;
  let virtual = 0, stage = 'AUDIT', id = 'F1';
  const budget = accountBudget(() => virtual);
  virtual += 12500;
  function mark(index, name) { id = label(index); stage = name; }
  async function local(index, name, run) {
    mark(index, name);
    const event = { id, stage, method: null, at: elapsed(), cu: 0 };
    trace.push(event);
    try { return await run(); } finally { event.ms = elapsed() - event.at; }
  }
  async function transport(method, params = []) {
    const send = method === 'eth_sendRawTransaction';
    if (method === 'eth_call') {
      const tag = params[1];
      if (stage === 'EXPORT' && typeof tag === 'object') {
        assert.match(tag.blockHash, /^0x[0-9a-f]{64}$/);
        assert.deepEqual(tag, { blockHash: tag.blockHash, requireCanonical: true });
      } else quantity(tag);
    }
    let cu;
    const critical = send || ['ADMISSION', 'PRE_SIGN', 'PRE_DISPATCH'].includes(stage);
    try { cu = budget.debit(method, critical && !send, critical ? 2400 : 1920); }
    catch (error) {
      if (critical || error.message !== 'ACCOUNT_QUOTA') throw error;
      virtual += 10500;
      cu = budget.debit(method, false, 1920);
    }
    const event = { id, stage, method, at: elapsed(), cu, quotaMs: virtual };
    const tag = method === 'eth_getBlockByNumber' ? params[0] : params[1];
    event.scope = send ? 'transport' : tag === 'pending' ? 'pending' : tag?.blockHash ? 'hashPinned'
      : typeof tag === 'string' && tag.startsWith('0x') ? 'numbered' : 'liveOrIdentity';
    if (method === 'eth_call') event.height = params[1];
    trace.push(event);
    try { return await node.rpc(method, params); } finally { event.ms = elapsed() - event.at; }
  }
  return { mark, local, trace, elapsed, budget, quarantine() { virtual += 12500; },
    rpc(method, params = []) {
      assert.ok(method.startsWith('eth_') && method !== 'eth_sendRawTransaction');
      return ['AUDIT', 'RECOVERY', 'EXPORT'].includes(stage)
        ? numberedRead(transport, method, params) : transport(method, params);
    },
    send(method, params) { assert.equal(method, 'eth_sendRawTransaction'); return transport(method, params); } };
}

async function run(node, t, fault) {
  assert.equal(node.report.endpoint, null);
  assert.equal(node.report.classification, 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET');
  const { directory } = node;
  t.diagnostic(directory);
  const { context, source, wallets, approval } = await freshDisposableCase(node, PROFILE_TTL480);
  const { accounts, profile, profileSha256, accountsSha256 } = context;
  const proposals = ['D1', 'D6'].map(action => prepareDemoPayload(approval, action).proposal);
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const { trace, rpc, send, mark, local, budget, elapsed, quarantine } = meter(node);
  const audits = {};
  const mine = n => node.rpc('anvil_mine', [toQuantity(n)]);
  let offset = 0, history = historicalGetters();
  const caches = [];
  const epoch = Date.now(), now = () => epoch + Math.floor(elapsed()) + offset;
  const { review, decide } = reviewer(structuredClone(plan), now);
  const pins = await authenticate(context, review, now());
  const initial = await rpc('eth_getBlockByNumber', ['latest', false]);
  const anchor = { number: String(quantity(initial.number)), hash: initial.hash };
  const binding = { profileSha256, accountsSha256, pins, review, anchor, createdAt: pins.createdAt,
    cap: profile.policy.feeCapWei, creates: profile.creates.map(c => c.address), localGenesis: node.anchor.hash };
  const sign = custody(wallets, binding, plan);
  let disk = await ledger(directory, binding, plan), records = [], gate, advances = 0;
  const timings = [], restarts = [];
  await actors(context, plan, records, rpc, [initial.number, 'pending']);

  async function restart() {
    const count = records.length, pin = disk.pin(), sends = node.report.sends.length;
    mark(count - 1, 'RECOVERY');
    quarantine();
    caches.push(history.stats());
    history = historicalGetters();
    disk = gate = records = undefined;
    const recovered = await coldRead(directory, binding, pin, now());
    disk = await ledger(directory, binding, plan, pin);
    records = recovered.records;
    assert.equal(records.length, count);
    await node.verifyOwned();
    assert.equal((await rpc('eth_getBlockByNumber', [initial.number, false])).hash, initial.hash);
    for (const [i, row] of records.entries()) {
      const { record } = await reconcile(rpc, plan[i], row.unsigned.gasPriceWei, row.transactionHash, row.receipt);
      assert.deepEqual(record, row);
    }
    await actors(context, plan, records, rpc, ['latest', 'pending']);
    if (count >= 6 && count <= 23) {
      const start = trace.length;
      const height = toQuantity(BigInt(recovered.effect.tipAnchor.number));
      let opening = true;
      const pinned = (method, params = []) => {
        if (opening && method === 'eth_getBlockByNumber' && params[0] === 'latest') {
          opening = false;
          return rpc(method, [height, false]);
        }
        return rpc(method, params);
      };
      gate = await audit(context, records, pinned, history);
      trace[start].auditStart = true;
      assert.equal(digest(gate.proof), recovered.effect.proofSha256, 'HISTORICAL_AUDIT');
    }
    assert.equal(node.report.sends.length, sends);
    restarts.push(count);
  }

  async function execute(index, checkEffect) {
    assert.equal(index, records.length);
    assert.equal(disk.pin().count, index * steps.length, 'AMBIGUOUS_TAIL');
    const op = plan[index], id = label(index), previous = disk.pin().seal;
    mark(index, 'AUDIT');
    verifyEvidence(context, review, pins, Date.parse(pins.createdAt));
    if (index) {
      const end = await disk.current(), last = records.at(-1);
      assert.deepEqual(end.record, last);
      assert.equal(end.audit, digest({ record: last, effect: end.effect }));
      const { blockNumber, blockHash } = last.receipt;
      assert.equal((await rpc('eth_getBlockByNumber', [blockNumber, false])).hash, blockHash, 'ORPHANED_PREFIX');
      assert.ok(quantity(await rpc('eth_blockNumber')) >= quantity(blockNumber) + 2n, 'K2');
    }
    const session = await local(index, 'REVIEW', () => decide(binding, index, previous, binding.cap,
      ({ row, grant, lifetimeMs }) => {
        assert.deepEqual(row.op, op);
        assert.equal(row.previous, previous);
        assert.equal(row.deployment, digest(binding));
        assert.equal(row.price, binding.cap);
        assert.equal(grant, digest({ row, lifetimeMs }));
        return `APPROVE_ONCE ${grant}`;
      }));
    const activation = starts.includes(index) ? segment(context, review, pins, records, previous,
      prefixAnchor(binding, records), session.openedAt, now()) : undefined;
    mark(index, 'PREPARE');
    const { admit, boundary } = await guard(context, plan, records, rpc, gate);
    mark(index, 'APPROVAL');
    const claim = await session.quote(fixed => estimateOffer(rpc, context, orderFor(op), op, fixed));
    const price = BigInt(claim.row.price);
    const cutoff = claim.approval.expiresAt;
    const margin = floor => {
      session.authorize(claim);
      assert.ok(now() + floor < cutoff, 'DEADLINE');
    };
    const persist = (phase, data) => local(index, 'JOURNAL', () => disk.append(phase, data, now()));
    margin(review.loadMs);
    await persist('CLAIMED', { ...claim, activation });
    margin(review.loadMs);
    // A cleared account before pinning means neither boundary needs a
    // quota wait. This is a virtual drain, not measured provider headroom.
    quarantine();
    if (['B11', 'B12', 'B17'].includes(id)) {
      for (let i = 0; i < (id === 'B17' ? 2 : 1); i++) {
        await delay(50);
        await mine(1);
      }
    }
    mark(index, 'ADMISSION');
    const before = budget.totals();
    const crossed = await admit(price);
    // Two passes over all 14 accounts, R2, fees, estimate and a numbered
    // getter frame each. Reserve the whole critical section before custody.
    budget.reserve(2 * 1091 + 50);
    advances += crossed;
    margin(review.loadMs);
    const start = elapsed();
    mark(index, 'PRE_SIGN');
    await boundary('PRE_SIGN');
    const signing = elapsed(), floor = Math.max(review.signMs, 2 * (signing - start) + review.dispatchMs);
    margin(floor);
    const signingMargin = cutoff - now() - floor;
    const { raw, transactionHash } = await local(index, 'SIGN', () => sign(disk, index, now, session));
    margin(review.signMs);
    const identity = { transactionHash };
    const dispatch = async (method, params) => {
      const hash = await send(method, params);
      if (fault === 'lost ACK') throw new Error('LOST_ACK');
      return hash;
    };
    const hash = await submitSignedTransaction(dispatch, raw, async expected => {
      assert.equal(expected, transactionHash);
      await persist('SIGNED', identity);
      if (fault === 'signed advance') await mine(1);
      const dispatchStart = elapsed();
      mark(index, 'PRE_DISPATCH');
      await boundary('PRE_DISPATCH', async () => {
        margin(review.dispatchMs);
        await persist('DISPATCHING', identity);
        mark(index, 'PRE_DISPATCH');
      });
      node.beginScenario(id, async tx => {
        const durable = await disk.current();
        assert.equal(durable.phase, 'DISPATCHING');
        assert.equal(durable.index, index);
        verifySigned(tx, op, String(price), durable.transactionHash);
        margin(review.dispatchMs);
      });
      const criticalCU = budget.totals().cu - before.cu + 50;
      assert.ok(criticalCU <= 2400);
      timings.push({ id, criticalMs: elapsed() - start, preSignMs: signing - start, signingMargin, criticalCU,
        headroomCU: 2400 - criticalCU, preDispatchMs: elapsed() - dispatchStart, fullPrefixMs: audits[id],
        dispatchMargin: cutoff - now() - review.dispatchMs });
      mark(index, 'SEND');
    });
    await persist('SUBMITTED', { transactionHash: hash });
    if (index === 0) offset += 600000; // expired before reconciliation
    mark(index, 'CONFIRM');
    const { block, record } = await reconcile(rpc, op, String(price), hash);
    if (checkEffect) checkEffect(record.receipt, block);
    records.push(record);
    await actors(context, plan, records, rpc, [block.number, 'pending']);
    const effect = { blockHash: block.hash };
    if (records.length >= 6 && records.length <= 23) {
      mark(Math.min(index + 1, 22), records.length === 23 ? 'CONFIRM' : 'AUDIT');
      const began = elapsed();
      gate = await audit(context, records, rpc, history);
      effect.tipAnchor = gate.proof.tipAnchor;
      if (records.length < 23) audits[label(index + 1)] = elapsed() - began;
      effect.proofSha256 = digest(gate.proof);
    }
    await persist('CONFIRMED_K2', { ...identity, record, effect, audit: digest({ record, effect }) });
    if (cuts.includes(records.length)) {
      offset += pins.lifetimeMs;
      assert.throws(session.active, /SESSION_EXPIRED/);
      await restart();
    }
    mark(index, 'CONFIRM');
    return record;
  }

  if (fault) {
    const lost = fault === 'lost ACK';
    await assert.rejects(execute(0), lost ? /LOST_ACK/ : /CHECKPOINT_HEAD_CHANGED/);
    const reopened = await ledger(directory, binding, plan, disk.pin());
    const tail = await reopened.current();
    assert.equal(tail.phase, lost ? 'DISPATCHING' : 'SIGNED');
    await assert.rejects(coldRead(directory, binding, disk.pin(), now()), /AMBIGUOUS_TAIL/);
    await assert.rejects(execute(0), /AMBIGUOUS_TAIL/);
    const [claim] = await reopened.read();
    mark(0, 'RECOVERY');
    const observe = reconcile(rpc, plan[0], claim.row.price, tail.transactionHash);
    if (lost) assert.equal((await observe).record.status, 'CONFIRMED_K2');
    else await assert.rejects(observe, /UNKNOWN_TAIL/);
    assert.equal(node.report.sends.length, lost ? 1 : 0);
    return;
  }

  for (let index = 0; index < 23; index++) await execute(index);
  assert.deepEqual(restarts, cuts);
  assert.equal(advances, 4);
  assert.equal(records.filter(row => row.receipt.contractAddress).length, 5);
  mark(22, 'EXPORT');
  const bundle = await exportSynthetic({ directory, context, source, records, proof: gate.proof, seal: disk.pin().seal, rpc });
  const demo = await governance({ profile, accounts, source, rpc, mine, execute: (i, check) => execute(23 + i, check) });
  assert.deepEqual(demo.proposals.map(row => row.proposalId), proposals.map(row => row.proposalId));
  await restart();
  assert.equal(node.report.remoteMutations, 0);
  assert.equal(node.report.sends.length, 30);
  assert.equal(new Set(node.report.sends.map(row => row.hash)).size, 30);
  assert.deepEqual(node.report.sends.map(row => row.hash), records.map(row => row.transactionHash));
  assert.equal(budget.totals().attempts, trace.filter(row => row.method).length);
  for (const timing of timings) {
    const stages = {};
    for (const row of trace) if (row.id === timing.id) {
      const stage = stages[row.stage] ??= { calls: 0, cu: 0, workMs: 0 };
      if (row.method) stage.calls++;
      stage.cu += row.cu;
      stage.workMs += row.ms;
    }
    timing.stages = stages;
  }
  const summary = { classification: 'OWNED_ANVIL_ONLY_NOT_SEPOLIA', durationMs: elapsed(), restarts, advances,
    caches, profile: profileTrace(trace), sessions: timings.length,
    setup: 23, creations: 5, demo, bundle, ...budget.totals(), modeledPeak: budget.peak(), timings, pin: disk.pin() };
  await node.save('adapter-trace.json', trace);
  await node.save('adapter-result.json', summary);
  const model = stress(trace);
  await node.save('adapter-stress.json', model);
  t.diagnostic(JSON.stringify(model.summary));
  assert.equal(model.summary.completed, 45);
  assert.ok(model.campaigns.every(c => c.confirmed === 30 && c.sends === 30 && c.interactions === 30));
  t.diagnostic(JSON.stringify({ attempts: summary.attempts, cu: summary.cu, durationMs: summary.durationMs }));
}

test('Option B: 23 + 7 actual owned Anvil transactions, K2, cold replay and synthetic export', async t => {
  const node = await createOfflineCase();
  try { await run(node, t); } finally { await node.close(); }
});

for (const fault of ['signed advance', 'lost ACK']) test(`owned Anvil F1: ${fault}, read-only restart`, async t => {
  const node = await createOfflineCase();
  try { await run(node, t, fault); } finally { await node.close(); }
});
