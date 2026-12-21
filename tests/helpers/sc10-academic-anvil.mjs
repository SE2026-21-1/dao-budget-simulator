// Owned Anvil only. No caller-supplied transport, account, signer, map or grant.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readLogPages } from '../../scripts/sc10_log_pages.mjs';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { quantity } from '../../scripts/sc10_case_profile.mjs';
import { createOfflineCase, buildSyntheticCase } from './sc10-case-fork.mjs';
import { openLedger } from './sc10-academic-ledger.mjs';
import { createState } from './sc10-academic-state.mjs';
import { anchor, audit, confirmed, digest, header, reconcile } from './sc10-academic-proof.mjs';
import { execute, prepareGate, remaining } from './sc10-academic-gates.mjs';
import { meter, summarize } from './sc10-academic-transport.mjs';
import { exerciseFailures } from './sc10-academic-faults.mjs';

const milestones = new Set([6, 11, 16, 17, 18, 22, 23]);
const label = index => index < 6 ? `F${index + 1}` : `B${index - 5}`;

export async function rehearse({ moving = true, paced = false, slots = false, faults = false, stopAfterSign = false } = {}) {
  const node = await createOfflineCase();
  try {
    assert.equal(node.report.endpoint, null);
    const { context, source, wallets, profile } = await buildSyntheticCase(node, PROFILE_TTL480);
    const plan = [...profile.funding, ...profile.bootstrap];
    const state = await createState(profile, source);
    const binding = { chainId: profile.chainId, genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash,
      caseId: profile.caseId, source: profile.deploymentSource, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, policy: 'OFFLINE_ACADEMIC_C_ONLY', config: digest(profile.manifestTemplate),
      addresses: profile.creates.map(c => c.address), start: anchor(await header(node.rpc, 'latest')) };
    const directory = join(node.directory, 'academic-ledger');
    let ledger = await openLedger(directory, binding, null);
    const report = { classification: 'OWNED_ANVIL_ONLY_NOT_AUTHORIZED', directory: node.directory,
      binding, moving, paced, slots, audits: [], rows: [], rejected: [] };
    const trace = { waves: [], stage: 'prepare', pace: false };
    let advanced = false;
    const read = meter(async (method, params) => {
      // Advance a real head in the middle of a read set. The close must force
      // a complete fresh observation without a second approval or signature.
      if (moving && !trace.slotTrial && !advanced && trace.stage === 'q' && trace.gate === 'load' && method === 'eth_estimateGas') {
        advanced = true;
        await node.rpc('anvil_mine', ['0x1']);
      }
      if (trace.advanceAudit && method === 'eth_call') {
        trace.advanceAudit = false;
        await node.rpc('anvil_mine', ['0x1']);
      }
      return node.rpc(method, params);
    }, trace);
    const rpc = (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
    const schedule = [];
    const env = { context, plan, state, binding, rpc, trace };
    const reopen = () => openLedger(directory, binding, ledger.seal);
    async function milestone(count) {
      trace.stage = 'audit';
      trace.advanceAudit = moving && count > 6;
      ledger = await reopen();
      const start = trace.waves.length;
      const proof = await audit(env, ledger);
      if (moving && count > 6)
        assert.ok(quantity(proof.canonicalClose.number) > BigInt(proof.tipAnchor.number), 'AUDIT_ADVANCE_NOT_OBSERVED');
      report.audits.push({ count, seal: ledger.seal, proof: digest(proof), reads: summarize(trace.waves.slice(start)) });
      return proof;
    }
    if (faults) {
      // Advance a nonempty suffix during a real frame, then prove the next
      // attempt re-pins its end without re-fetching the scanned log range.
      const probe = prepareGate(env, ledger);
      const ranges = [];
      let change = true;
      const observe = () => probe.observe(async (method, params) => {
        if (method === 'eth_getLogs') ranges.push(params[0]);
        if (method === 'eth_estimateGas' && change) {
          change = false;
          await node.rpc('anvil_mine', ['0x1']);
        }
        return rpc(method, params);
      });
      await node.rpc('anvil_mine', ['0x1']);
      await assert.rejects(observe(), { code: 'CHECKPOINT_HEAD_CHANGED' });
      await observe();
      assert.equal(ranges.length, 2);
      assert.equal(quantity(ranges[1].fromBlock), quantity(ranges[0].toBlock) + 1n);
      report.rejected.push('MOVING_CLOSE_SUFFIX_ONLY');
    }
    const deploymentStart = performance.now();
    for (const [index, op] of plan.entries()) {
      const row = label(index);
      trace.stage = 'prepare';
      const gate = prepareGate(env, ledger);
      if (faults) await exerciseFailures(env, ledger, gate, report.rejected);
      const pre = trace.waves.length;
      await gate.observe(rpc);
      const start = trace.waves.length;
      trace.stage = 'q';
      trace.refreshes = 0;
      trace.slotTrial = slots && row === 'B17';
      trace.pace = paced || trace.slotTrial;
      advanced = false;
      let deadline;
      node.beginScenario(row, async tx => {
        const disk = await reopen();
        const tail = disk.entries.at(-1);
        assert.equal(tail.phase, 'SIGNED');
        assert.equal(tail.transactionHash, tx.hash);
        assert.equal(tail.index, index);
        const now = performance.now();
        remaining(now, deadline, 3000);
        trace.qMs = now - disk.entries.at(-2).intent.q;
        if (trace.slotTrial) assert.ok(trace.qMs < 48000, 'SLOT_OVERRUN');
      });
      let dispatched = false;
      const dispatch = async (raw, cutoff) => {
        assert.equal(dispatched, false);
        dispatched = true;
        deadline = cutoff;
        trace.pace = false;
        const hash = await node.rpc('eth_sendRawTransaction', [raw]);
        if (faults && !index) throw new Error('LOST_ACK');
        return hash;
      };
      try {
        await execute(env, ledger, gate, wallets[op.role], dispatch, {
          // Separate B17 stress run: one fresh observation per 12s wall slot,
          // charging waits to the original quote. No background traffic assumed.
          async beforeGate(name, q) {
            if (!trace.slotTrial || name === 'load') return;
            const target = q + { sign: 12000, signed: 24000, dispatch: 36000 }[name];
            assert.ok(performance.now() < target, 'SLOT_OVERRUN');
            while (performance.now() < target) await sleep(Math.ceil(target - performance.now()));
            await node.rpc('anvil_mine', ['0x1']);
          },
          async signed() {
            if (stopAfterSign) throw new Error('PROCESS_STOP');
            if (moving && !trace.slotTrial) await node.rpc('anvil_mine', ['0x1']);
          },
        });
      } catch (error) {
        if (error.message !== 'LOST_ACK' && error.message !== 'PROCESS_STOP') throw error;
        ledger = await reopen();
        assert.throws(() => prepareGate(env, ledger), /UNRESOLVED_TAIL/);
        assert.equal(node.report.sends.length, dispatched ? 1 : 0);
        if (!dispatched) {
          await assert.rejects(reconcile(env, ledger), /MISSING_RECEIPT_RECONCILE/);
          return { status: 'SIGNED_UNKNOWN_HOLD', sends: node.report.sends.length, seal: ledger.seal };
        }
        report.rejected.push('LOST_ACK_NO_RESEND');
      }
      const end = trace.waves.length;
      await reconcile(env, ledger);
      const post = trace.waves.length;
      assert.equal(node.report.sends.length, index + 1);
      if (moving && !trace.slotTrial) assert.ok(trace.refreshes >= 1, 'HEAD_ADVANCE_NOT_OBSERVED');
      const q = trace.waves.slice(start, end);
      schedule.push({ row, waves: q, preWaves: trace.waves.slice(pre, start) });
      const result = { row, refreshes: trace.refreshes, qMs: Math.ceil(trace.qMs),
        pre: summarize(trace.waves.slice(pre, start)), actual: summarize(q),
        gates: Object.fromEntries(['quote', 'load', 'sign', 'signed', 'dispatch'].map(name =>
          [name, summarize(q.filter(w => w.gate === name))])),
        projected113: summarize(q, 113), projected211: summarize(q, 211), post: summarize(trace.waves.slice(end, post)) };
      if (trace.slotTrial) assert.equal(result.actual.methods.eth_getLogs, 3);
      if (paced || trace.slotTrial) assert.ok(result.actual.peak10s <= 3000, 'Q_BURST');
      report.rows.push(result);
      if (import.meta.main) console.log(row, result.actual.rpc, result.actual.posts, result.actual.cu, result.actual.waves,
        result.qMs, result.projected113.ms, result.projected211.ms, result.refreshes);
      if (milestones.has(index + 1) || (faults && !index)) {
        const proof = await milestone(index + 1);
        if (index === 22) {
          assert.equal(proof.sourceAudits.at(-1).stage, 'final');
          assert.equal(proof.tokenState.seeded, true);
          assert.deepEqual(proof.tokenState.delegated, ['A', 'B', 'C', 'D']);
          const records = confirmed(ledger);
          const contracts = Object.fromEntries(profile.creates.map(({ role, address }, i) => [role, {
            ...profile.manifestTemplate.contracts[role], address, ...proof.identities[role],
            deploymentBlock: records[6 + i].receipt.blockNumber, transactionHash: records[6 + i].transactionHash }]));
          await node.save('academic-manifest.json', { classification: report.classification, binding, contracts,
            accounts: context.accounts, ledger: ledger.seal, config: source.CONFIG, records, proof });
          await node.save('academic-abis.json', Object.fromEntries(Object.entries(source.artifacts).map(([k, v]) => [k, v.abi])));
        }
      }
    }
    assert.equal(node.report.remoteMutations, 0);
    report.deploymentMs = Math.ceil(performance.now() - deploymentStart);
    report.seal = ledger.seal;
    report.sends = node.report.sends.length;
    await node.save('academic-evidence.json', report);
    await node.save('academic-waves.json', { rows: schedule });
    return report;
  } finally { await node.close(); }
}

if (import.meta.main) {
  const mode = process.argv[2] ?? 'moving';
  assert.ok(['stable', 'moving', 'paced', 'slots'].includes(mode) && process.argv.length <= 3);
  const result = await rehearse({ moving: mode !== 'stable', paced: mode === 'paced', slots: mode === 'slots' });
  console.log(result.classification, result.sends, result.directory);
}
