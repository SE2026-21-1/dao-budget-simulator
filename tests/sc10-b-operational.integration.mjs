// Explicit isolated integration only. No URL, key, profile or RPC parameter.
import assert from 'node:assert/strict';
import test from 'node:test';
import { toQuantity } from 'ethers';
import { confirmRow, executeRow } from '../scripts/sc10_option_b.mjs';
import { waitConfirmed } from '../scripts/governance_sepolia.mjs';
import { verifyAnchor } from '../scripts/sc10_option_b_campaign.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { quantity } from '../scripts/sc10_case_profile.mjs';
import { prepareDemoPayload } from '../scripts/sc10_demo_payload.mjs';
import { pacedProvider } from '../scripts/sc10_option_b_provider.mjs';
import { historicalGetters } from '../scripts/sc10_canonical_getters.mjs';
import { profileTrace } from './helpers/sc10-b-rpc.mjs';
import { createOfflineCase, freshDisposableCase, SOURCE_ROOT } from './helpers/sc10-case-fork.mjs';
import { exportSynthetic } from './helpers/sc10-b-bundle.mjs';
import { checkExport } from './helpers/sc10-b-positive.mjs';
import { governance } from './helpers/sc10-b-demo.mjs';
import { authenticate, segment, verifyEvidence } from './helpers/sc10-b-evidence.mjs';
import { actors, audit } from './helpers/sc10-b-guard.mjs';
import { custody, digest, ledger, reviewer } from './helpers/sc10-b-ledger.mjs';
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
  const provider = pacedProvider(transport, () => virtual, async ms => { virtual += ms; });
  virtual += 12500;
  function mark(index, name) { id = label(index); stage = name; }
  async function local(index, name, run) {
    mark(index, name);
    const event = { id, stage, method: null, at: elapsed(), cu: 0 };
    trace.push(event);
    try { return await run(); } finally { event.ms = elapsed() - event.at; }
  }
  async function transport(method, params, cu) {
    const send = method === 'eth_sendRawTransaction';
    if (method === 'eth_call') {
      const tag = params[1];
      if (stage === 'EXPORT' && typeof tag === 'object') {
        assert.match(tag.blockHash, /^0x[0-9a-f]{64}$/);
        assert.deepEqual(tag, { blockHash: tag.blockHash, requireCanonical: true });
      } else quantity(tag);
    }
    const event = { id, stage, method, at: elapsed(), cu, quotaMs: virtual };
    const tag = method === 'eth_getBlockByNumber' ? params[0] : params[1];
    event.scope = send ? 'transport' : tag === 'pending' ? 'pending' : tag?.blockHash ? 'hashPinned'
      : typeof tag === 'string' && tag.startsWith('0x') ? 'numbered' : 'liveOrIdentity';
    if (method === 'eth_call') event.height = params[1];
    trace.push(event);
    try { return await node.rpc(method, params); } finally { event.ms = elapsed() - event.at; }
  }
  return { ...provider, mark, local, trace, elapsed, quarantine() { virtual += 12500; } };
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
  const { trace, rpc, send, mark, local, budget, elapsed, quarantine, align, readyForPrepare, readyForQuote } = meter(node);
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
  await mine(2);
  await verifyAnchor({ binding, context }, rpc);
  await actors(context, plan, records, rpc, ['pending']);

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
      gate = await audit(context, records, pinned, history, SOURCE_ROOT);
      trace[start].auditStart = true;
      assert.equal(digest(gate.proof), recovered.effect.proofSha256, 'HISTORICAL_AUDIT');
    }
    assert.equal(node.report.sends.length, sends);
    restarts.push(count);
  }

  async function execute(index, checkEffect) {
    verifyEvidence(context, review, pins, Date.parse(pins.createdAt));
    const result = await executeRow({ context, binding, plan, records, disk, index, history, gate,
      root: SOURCE_ROOT }, {
      now, rpc, budget, decide, checkEffect, mark, local, elapsed, readyForPrepare, readyForQuote,
      checkAuthority: () => assert.ok(!node.report.remoteMutations),
      approve: ({ grant }) => `APPROVE_ONCE ${grant}`,
      activate: (openedAt, previous) => starts.includes(index) ? segment(context, review, pins, records, previous,
        prefixAnchor(binding, records), openedAt, now()) : undefined,
      prepareSigner: async () => sign,
      async drain(id) {
        await align(() => Number(quantity(initial.timestamp)) * 1000 + 3600000);
        if (['B11', 'B12', 'B17'].includes(id)) {
          for (let i = 0; i < (id === 'B17' ? 2 : 1); i++) {
            await delay(50);
            await mine(1);
          }
        }
      },
      afterSigned: async () => { if (fault === 'signed advance') await mine(1); },
      beforeSend: (id, verify) => node.beginScenario(id, verify),
      async send(method, params) {
        const hash = await send(method, params);
        if (fault === 'lost ACK') throw new Error('LOST_ACK');
        return hash;
      },
      async waitForK2(hash) {
        await waitConfirmed(rpc, hash);
        if (index === 0) offset += 600000;
      },
    });
    const { record, session, timing, crossed, auditMs } = result;
    gate = result.gate;
    advances += crossed;
    timings.push({ ...timing, fullPrefixMs: audits[timing.id] });
    if (records.length < 23) audits[label(index + 1)] = auditMs;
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
    if (lost) {
      const { record, effect } = await confirmRow({ context, plan, records, index: 0 }, { rpc }, tail.transactionHash, claim.row.price);
      await reopened.settle(record, effect, now());
      const resolved = await coldRead(directory, binding, reopened.pin(), now());
      assert.deepEqual(resolved.records, [record]);
      await assert.rejects(reopened.settle(record, effect, now()), /AMBIGUOUS_TAIL/);
    } else await assert.rejects(reconcile(rpc, plan[0], claim.row.price, tail.transactionHash), /UNKNOWN_TAIL/);
    assert.equal(node.report.sends.length, lost ? 1 : 0);
    return;
  }

  for (let index = 0; index < 23; index++) await execute(index);
  assert.deepEqual(restarts, cuts);
  assert.equal(advances, 4);
  assert.equal(records.filter(row => row.receipt.contractAddress).length, 5);
  mark(22, 'EXPORT');
  await checkExport({ directory, context, source, records, proof: gate.proof, seal: disk.pin().seal, rpc });
  const bundle = await exportSynthetic({ directory, context, source, records, proof: gate.proof, seal: disk.pin().seal, rpc });
  const demo = await governance({ profile, accounts, source, rpc, mine, execute: (i, check) => execute(23 + i, check) });
  assert.deepEqual(demo.proposals.map(row => row.proposalId), proposals.map(row => row.proposalId));
  await restart();
  assert.equal(node.report.remoteMutations, 0);
  assert.equal(node.report.sends.length, 30);
  assert.equal(new Set(node.report.sends.map(row => row.hash)).size, 30);
  assert.deepEqual(node.report.sends.map(row => row.hash), records.map(row => row.transactionHash));
  assert.equal(budget.totals().attempts, trace.filter(row => row.method).length);
  assert.ok(budget.peak() > 1920 && budget.peak() <= 2400);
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
  assert.ok(model.campaigns.every(c => c.arrivalPeakCU <= 2400 && c.peakCU <= 2400 &&
    c.peakResponseDebtCU <= 2400 && c.peakNoncriticalCU <= 1920));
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
