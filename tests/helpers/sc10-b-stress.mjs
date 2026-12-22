// Offline sensitivity analysis, not an executor or a prediction of operator
// latency. The trace is the only source of the transaction's RPC mix/order.
import assert from 'node:assert/strict';
import { accountBudget } from '../../scripts/sc10_inactive_adapter.mjs';

const slot = 12000, inventory = 480000, quarantine = 12500;
const policy = { quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
const focus = ['B11', 'B12', 'B17'];
const profiles = {
  base: { jitterPct: 0, approvalMs: 0, persistenceMs: 0, extraReceipts: 0 },
  aligned: { jitterPct: 0, approvalMs: 0, persistenceMs: 0, extraReceipts: 0, align: true },
  loaded: { jitterPct: 25, approvalMs: 15000, persistenceMs: 500, extraReceipts: 64 },
};

// Starts before the earliest completion share a wave. This is a scheduling
// proxy, not a dependency graph. Retain local work between measured spans.
function compile(trace) {
  const rows = new Map(), timeline = [];
  let wave, end = 0;
  for (const event of trace.toSorted((a, b) => a.at - b.at)) {
    const { id, at, ms, stage, method, cu } = event;
    assert.ok(Number.isFinite(at) && at >= 0 && Number.isFinite(ms) && ms >= 0, 'INVALID_TIMING');
    assert.ok(method === null ? cu === 0 : Number.isSafeInteger(cu) && cu > 0 && cu <= 2400, 'INVALID_CHARGE');
    if (!rows.has(id)) rows.set(id, []);
    if (!method || wave?.id !== id || wave.stage !== stage || at >= wave.close) {
      wave = { id, stage, gap: Math.max(0, at - end), local: method ? 0 : ms,
        close: method ? at + ms : at, calls: [] };
      rows.get(id).push(wave);
      timeline.push(wave);
    }
    if (method) {
      wave.calls.push(event);
      wave.close = Math.min(wave.close, at + ms);
    }
    end = Math.max(end, at + ms);
  }
  assert.ok(rows.size, 'EMPTY_TRACE');
  // B's audit may run during its predecessor's confirmation, before a
  // restart. Don't move that work to the other side of a quarantine.
  const campaign = new Map();
  let offset = 0;
  for (const [id, waves] of rows) {
    const end = timeline.indexOf(waves.at(-1), offset);
    assert.ok(end >= offset, 'INTERLEAVED_TRANSACTIONS');
    campaign.set(id, timeline.slice(offset, end + 1));
    offset = end + 1;
  }
  return { rows, campaign };
}

function replay(rows, options) {
  const { rttMs, publicationMs, jitterPct, approvalMs, persistenceMs, extraReceipts, fault } = options;
  let now = 0, used = 0, sample = 0;
  const budget = accountBudget(() => now), recent = [];
  const result = { confirmed: 0, sends: 0, readmissions: 0, headChanges: 0, deadlineStops: 0,
    signedHolds: 0, quotaWaitMs: 0, quarantines: 0 };
  const head = () => Math.floor((now - publicationMs) / slot);
  const latency = () => {
    // Deterministic per-request variation, including concurrent workers.
    sample = (sample * 1664525 + 1013904223) >>> 0;
    return Math.round(rttMs * (1 + jitterPct / 100 * (sample / 2 ** 31 - 1)));
  };
  const drain = () => { now += quarantine; result.quarantines++; };
  // Plan admission against the rolling window, then debit the real #148
  // bucket (including refill). Never replace the account across restarts.
  function charge(method, cu, reserve, until) {
    assert.ok(cu + reserve <= 2400, 'INVALID_CHARGE');
    for (;;) {
      while (recent.length && recent[0].at + 10500 <= now) used -= recent.shift().cu;
      if (used + cu + reserve <= 2400) break;
      const next = recent[0].at + 10500;
      if (next >= until) return false;
      result.quotaWaitMs += next - now;
      now = next;
    }
    const before = budget.totals().cu;
    budget.debit(method);
    assert.equal(budget.totals().cu - before, cu, 'TRACE_COST_DRIFT');
    recent.push({ at: now, cu });
    used += cu;
    return true;
  }
  drain();
  const anchors = new Map(), audits = new Map();
  let restarted = 0;
  function execute(id, waves) {
    let pin, expires = inventory, quoted = false, signed = false, sent = false;
    let preSign, signMarginMs, criticalMs;
    const stagesMs = options.detail ? {} : undefined;
    const bootstrap = id.startsWith('B');
    function outcome(reason) {
      if (reason === 'DEADLINE') result.deadlineStops++;
      if (signed && !sent) result.signedHolds++;
      return { id, reason, auditMs: audits.get(id) ?? 0, criticalMs, signMarginMs, stagesMs };
    }
    function stop(reason) {
      if (preSign !== undefined) criticalMs ??= now - preSign;
      return outcome(reason);
    }
    function read(method, until) {
      if (!charge(method, 20, 50, until)) return false;
      now += latency();
      return true;
    }
    let admissionReads = 0, prepared;
    const paced = waves.some(w => w.stage === 'ADMISSION');
    for (const { id: owner, stage, gap, local, calls } of waves) {
      // Owned mining injected known empty children. The model replaces
      // those reads with the actual number of crossed slots below.
      if (stage === 'ADMISSION' && pin !== undefined && admissionReads >= 2) continue;
      if (stage === 'RECOVERY' && restarted !== result.confirmed + 1) {
        drain();
        restarted = result.confirmed + 1;
      }
      now += Math.ceil(gap);
      const start = now;
      if (stage === 'AUDIT' && !anchors.has(owner)) {
        anchors.set(owner, head());
        for (let i = 0; i < extraReceipts; i++) {
          if (!read('eth_getTransactionReceipt', inventory)) return stop('QUOTA');
        }
      }
      if (stage === 'PREPARE' && prepared === undefined) {
        const previous = anchors.get(id);
        prepared = head();
        if (bootstrap && previous !== undefined && prepared > previous) {
          if (prepared - previous > 32 || fault === 'unproven') return stop('UNPROVEN_SUFFIX');
          for (let i = previous; i < prepared; i++)
            if (!read('eth_getBlockByNumber', inventory)) return stop('QUOTA');
          result.readmissions++;
          result.headChanges++;
        }
      }
      if (stage === 'APPROVAL' && !quoted) {
        quoted = true;
        expires = Math.min(inventory, now + policy.quoteMs);
        now += approvalMs;
      }
      if (stage === 'ADMISSION') admissionReads += calls.length;
      if (pin === undefined && (paced ? stage === 'ADMISSION'
        : stage === 'PRE_SIGN' || (bootstrap && quoted && stage === 'JOURNAL'))) {
        if (paced) drain();
        // Sensitivity case: delay only the unsigned observation, never
        // refresh the quote or wait for a new head after pinning.
        if (options.align) now = (head() + 1) * slot + publicationMs;
        if (now + policy.loadMs >= expires) return stop('DEADLINE');
        const previous = prepared ?? (bootstrap ? anchors.get(id) : head());
        assert.ok(previous !== undefined, 'MISSING_AUDIT');
        pin = head();
        if (fault === 'reorg') return stop('REORG');
        if (pin !== previous) {
          result.headChanges++;
          // Charge the actual modeled suffix separately from the two
          // invariant latest and old-H rechecks already in the trace.
          if (fault === 'unproven' || pin < previous || pin - previous > 32) return stop('UNPROVEN_SUFFIX');
          if (paced && pin - previous > 3) return stop('QUOTA');
          for (let i = previous; i < pin; i++) {
            if (!read('eth_getBlockByNumber', expires - policy.signMs)) return stop('QUOTA');
          }
          if (head() !== pin) return stop('UNSTABLE_SUFFIX');
          result.readmissions++;
        }
      }
      if (stage === 'PRE_SIGN' && preSign === undefined) {
        if (now + policy.loadMs >= expires) return stop('DEADLINE');
        preSign = now;
      }
      if (stage === 'SIGN' && !signed) {
        assert.ok(quoted && preSign !== undefined, 'MISSING_SIGN_GATES');
        signMarginMs = expires - now - Math.max(policy.signMs, 2 * (now - preSign) + policy.dispatchMs);
        if (signMarginMs <= 0) return stop('DEADLINE');
        if (head() !== pin) { result.headChanges++; return stop('UNSIGNED_DRIFT'); }
        signed = true;
      }
      if (stage === 'JOURNAL' && (fault !== 'signedAdvance' || signed)) now += persistenceMs;
      const alreadySent = sent;
      let finish = now + Math.ceil(local);
      for (const { method, cu } of calls) {
        const send = method === 'eth_sendRawTransaction';
        if (send) {
          assert.ok(stage === 'SEND' && signed && !sent, 'INVALID_DISPATCH');
          criticalMs = now - preSign;
          if (now + policy.dispatchMs >= expires) return stop('DEADLINE');
          if (head() !== pin) { result.headChanges++; return stop('SIGNED_DRIFT'); }
        }
        const until = sent ? Infinity : send ? now : expires - (signed ? policy.dispatchMs : policy.signMs);
        if (!charge(method, cu, sent || send ? 0 : 50, until)) return stop('QUOTA');
        finish = Math.max(finish, now + latency());
        if (send) { sent = true; result.sends++; }
      }
      now = finish;
      if (stage === 'AUDIT') audits.set(owner, (audits.get(owner) ?? 0) + now - start);
      if (stagesMs && ['PRE_SIGN', 'SIGN', 'JOURNAL', 'PRE_DISPATCH'].includes(stage))
        stagesMs[stage] = (stagesMs[stage] ?? 0) + now - start;
      if (sent && !alreadySent) {
        // Inclusion in the next slot plus two successors, visible after publication.
        now = (Math.floor(now / slot) + 3) * slot + publicationMs;
      }
    }
    assert.ok(sent, 'MISSING_SEND');
    result.confirmed++;
    return outcome('MODELED_K2');
  }
  if (fault === 'quota') {
    // Already admitted account traffic. No reset and no room to wait within
    // the remaining inventory lifetime.
    now = inventory - 1000;
    for (let i = 0; i < 40; i++) charge('eth_getLogs', 60, 0, Infinity);
  }
  let last;
  for (const [id, waves] of rows) {
    if (result.confirmed !== restarted && [1, 6, 12, 22].includes(result.confirmed)) drain();
    last = execute(id, waves);
    if (last.reason !== 'MODELED_K2') break;
  }
  return { ...result, ...budget.totals(), peakCU: budget.peak(), headroomCU: 2400 - budget.peak(), elapsedMs: now, last };
}

export function stress(trace) {
  const { rows, campaign } = compile(trace), campaigns = [], diagnostics = [];
  for (const [profile, parameters] of Object.entries(profiles)) {
    for (const rttMs of [53, 80, 113, 162, 211]) for (const publicationMs of [0, 1000, 2000]) {
      const options = { ...parameters, rttMs, publicationMs };
      campaigns.push({ profile, rttMs, publicationMs, ...replay(campaign, options) });
      // Independent cold starts, not continuation past a hold or a new TTL
      // for an existing campaign. Exercise late rows even after an early stop.
      if (!publicationMs) for (const id of focus) if (rows.has(id)) {
        const { last, peakCU, quotaWaitMs, readmissions, cu, attempts } =
          replay([[id, rows.get(id)]], { ...options, detail: true });
        diagnostics.push({ profile, rttMs, ...last, peakCU, quotaWaitMs, readmissions, cu, attempts });
      }
    }
  }
  const first = [rows.entries().next().value];
  const bootstrap = Array.from(rows).find(([id]) => id.startsWith('B'));
  const faults = {};
  for (const [fault, patch] of Object.entries({ reorg: {}, unproven: { approvalMs: slot },
    signedAdvance: { persistenceMs: slot }, expiry: { approvalMs: 40000 }, quota: {} })) {
    const needsAudit = ['reorg', 'unproven'].includes(fault);
    if (needsAudit && !bootstrap) continue;
    faults[fault] = replay(needsAudit ? [bootstrap] : first,
      { ...profiles.base, rttMs: 53, publicationMs: 0, ...patch, fault });
  }
  return { classification: 'OFFLINE_MODEL_ONLY', providerArrivalVerified: false, inventoryMs: inventory,
    assumptions: { inclusion: 'NEXT_SLOT_PLUS_K2', suffix: 'PROVEN_EMPTY_MAX_32_THEN_3_AT_ADMISSION',
      diagnostics: 'ISOLATED_COLD_ROWS_NOT_CONTINUATION', approval: 'DELAY_INPUT_NOT_FORECAST' },
    slotMs: slot, quarantineMs: quarantine, dispatchReserveCU: 50, policy, profiles, campaigns, diagnostics, faults };
}
