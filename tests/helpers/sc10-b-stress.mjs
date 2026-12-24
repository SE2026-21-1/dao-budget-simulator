// Offline sensitivity analysis, not an executor or a prediction of operator
// latency. The trace is the only source of the transaction's RPC mix/order.
import assert from 'node:assert/strict';
import { accountBudget } from '../../scripts/sc10_inactive_adapter.mjs';

const slot = 12000, session = 480000, quarantine = 12500, missedEvery = 64;
const windowMs = 10500, cap = 2400, target = 1920, reserve = 50;
const preSignCU = 1091, preDispatchCU = 1091, postAdmissionCU = preSignCU + preDispatchCU + reserve;
// Head and numbered pin, up to three new children and one bounded log delta.
const admissionCU = 2 * 20 + 3 * 20 + 60;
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
    if (!method || event.auditStart || wave?.id !== id || wave.stage !== stage || at >= wave.close) {
      wave = { id, stage, gap: Math.ceil(Math.max(0, at - end)), local: method ? 0 : Math.ceil(ms),
        close: method ? at + ms : at, calls: [], auditStart: event.auditStart };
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
    const stages = waves.map(w => w.stage);
    let cursor = -1;
    for (const stage of ['REVIEW', 'PREPARE', 'APPROVAL', 'ADMISSION', 'JOURNAL', 'PRE_SIGN', 'SIGN',
      'JOURNAL', 'PRE_DISPATCH', 'JOURNAL', 'SEND', 'JOURNAL', 'CONFIRM', 'JOURNAL']) {
      cursor = stages.indexOf(stage, cursor + 1);
      assert.notEqual(cursor, -1, `MISSING_${stage}`);
    }
    for (const [stage, limit] of [['PRE_SIGN', preSignCU], ['PRE_DISPATCH', preDispatchCU]]) {
      let spent = 0;
      for (const wave of waves) if (wave.stage === stage) for (const call of wave.calls) spent += call.cu;
      assert.ok(spent <= limit, `${stage}_RESERVE_EXCEEDED`);
    }
    const end = timeline.indexOf(waves.at(-1), offset);
    assert.ok(end >= offset, 'INTERLEAVED_TRANSACTIONS');
    const segment = timeline.slice(offset, end + 1);
    assert.ok(segment.every(w => w.id === id || w.stage === 'AUDIT'), 'INTERLEAVED_TRANSACTIONS');
    campaign.set(id, segment);
    offset = end + 1;
  }
  return { rows, campaign };
}

// An occasional missed slot delays inclusion *and* either K2 successor.
// A miss is not a new height and must never cost a fictitious child read.
function nextBlock(n) {
  return (n + 1) % missedEvery ? n + 1 : n + 2;
}

function replay(rows, options) {
  const { rttMs, publicationMs, jitterPct, approvalMs, persistenceMs, extraReceipts, fault } = options;
  const result = { confirmed: 0, sends: 0, interactions: 0, readmissions: 0, headChanges: 0, provenChildren: 0,
    deadlineStops: 0, signedHolds: 0, quotaWaitMs: 0, alignmentMs: 0, k2WaitMs: 0, reviewDelayMs: 0,
    quarantines: 1, restarts: 0, continuedAfterRestart: 0, peakNoncriticalCU: 0, peakResponseDebtCU: 0,
    maxCriticalMs: 0, maxCriticalCU: 0 };
  let now = 0, arrival = 0, used = 0, sample = 0;
  const budget = accountBudget(() => now), provider = accountBudget(() => arrival);
  const recent = [], arrivals = [], anchors = new Map(), audits = new Map();
  const visible = () => Math.floor((now - publicationMs) / slot);
  const head = () => visible() - Math.floor(visible() / missedEvery);
  // The simulated response is known when scheduling a call. Charge from
  // issue through response + window, even when another call finishes first.
  // Seeded provider arrivals are diagnostics only, never pacing inputs.
  function expire() {
    while (recent.length && recent[0].release <= now) used -= recent.shift().cu;
  }
  function issue(method, cu, critical, reserveSend) {
    assert.equal(budget.debit(method, reserveSend, critical ? cap : target, used), cu, 'TRACE_COST_DRIFT');
    const delay = arrivals.length === 0 ? options.firstResponseDelayMs ?? 0 : 0;
    sample = (sample * 1664525 + 1013904223) >>> 0;
    const ms = delay + Math.round(rttMs * (1 + jitterPct / 100 * (sample / 2 ** 31 - 1)));
    const release = now + ms + windowMs;
    let i = recent.length;
    while (i && recent[i - 1].release > release) i--;
    recent.splice(i, 0, { release, cu });
    used += cu;
    result.peakResponseDebtCU = Math.max(result.peakResponseDebtCU, used);
    if (!critical) result.peakNoncriticalCU = Math.max(result.peakNoncriticalCU, used);
    arrivals.push({ at: now + Math.round(ms * (0.25 + (sample & 65535) / 131070)), method });
    return ms;
  }
  function pace(cu, limit, until) {
    for (;;) {
      expire();
      if (used + cu <= limit) return true;
      if (!recent.length || recent[0].release >= until) return false;
      result.quotaWaitMs += recent[0].release - now;
      now = recent[0].release;
    }
  }
  function read(method, critical, until) {
    const cost = method === 'eth_getLogs' ? 60 : 20;
    if (!pace(cost, critical ? cap - reserve : target, critical ? now : until)) return false;
    now += issue(method, cost, critical, critical);
    return true;
  }
  function execute(id, waves, nextId) {
    let prepared, pin, preSign, signMarginMs, criticalMs, k2At, reviewed, quoted, beforeAdmission, requiredCU;
    let signed = false, sent = false, recovered = false, expires = Infinity, admissionReads = 0;
    const stagesMs = options.detail ? {} : undefined;
    function outcome(reason) {
      if (reason === 'DEADLINE') result.deadlineStops++;
      if (signed && !sent) result.signedHolds++;
      if (preSign !== undefined) criticalMs ??= now - preSign;
      result.maxCriticalMs = Math.max(result.maxCriticalMs, criticalMs ?? 0);
      return { id, reason, auditMs: audits.get(id) ?? 0, criticalMs, signMarginMs, stagesMs, requiredCU };
    }
    function suffix(previous, tip, critical) {
      if (previous === tip) return;
      result.headChanges++;
      if (previous > tip || tip - previous > 128) return 'UNPROVEN_SUFFIX';
      for (let i = previous; i < tip; i++) {
        if (!read('eth_getBlockByNumber', critical, expires - policy.loadMs)) return 'QUOTA';
        if (fault === 'unproven' || fault === 'withdrawal') return 'UNPROVEN_SUFFIX';
        result.provenChildren++;
      }
      if (!read('eth_getLogs', critical, expires - policy.loadMs)) return 'QUOTA';
      if (critical && head() !== tip) return 'UNSTABLE_SUFFIX';
      result.readmissions++;
    }
    // Conservative waits after predecessor K2, in addition to actual RPC
    // work. Do not treat anvil_mine's runtime as elapsed governance time.
    now += ({ D2: 63000, D4: 303000, D5: 123000, D7: 63000 })[id] ?? 0;
    for (const { id: owner, stage, gap, local, calls, auditStart } of waves) {
      if (stage === 'RECOVERY' && !recovered) {
        assert.ok(sent && k2At === undefined, 'UNVERIFIED_RESTART');
        now += quarantine;
        result.restarts++;
        result.quarantines++;
        recovered = true;
      }
      now += gap;
      const start = now;
      const auditId = auditStart && stage === 'RECOVERY' ? nextId : owner;
      if (auditId && (auditStart || (stage === 'AUDIT' && !anchors.has(owner)))) {
        // Only an actual fresh audit in the trace can replace an old pin.
        anchors.set(auditId, head());
        for (let i = 0; i < extraReceipts; i++) {
          if (!read('eth_getTransactionReceipt', false, Infinity)) return outcome('QUOTA');
        }
      }
      if (stage === 'REVIEW') {
        assert.ok(reviewed === undefined && !calls.length, 'DUPLICATE_REVIEW');
        now += approvalMs;
        result.reviewDelayMs += approvalMs;
        result.interactions++;
        reviewed = now;
        expires = reviewed + session;
        if (fault === 'sessionExpiry') now += session;
      }
      if (!sent && now >= expires) return outcome('DEADLINE');
      if (stage === 'PREPARE' && prepared === undefined) {
        assert.notEqual(reviewed, undefined, 'MISSING_REVIEW');
        // Clear preflight debt before taking a numbered predecessor. A full
        // bootstrap prefix can take many slots, but cannot skip any child.
        if (!pace(target, target, expires - policy.loadMs)) return outcome('QUOTA');
        prepared = head();
        if (id.startsWith('B')) {
          assert.ok(anchors.has(id), 'MISSING_AUDIT');
          const reason = suffix(anchors.get(id), prepared, false);
          if (reason) return outcome(reason);
        }
      }
      if (stage === 'APPROVAL' && quoted === undefined) {
        // Reserve the whole quote before its first read, not between calls.
        let quoteCU = 0;
        for (const w of waves) if (w.stage === 'APPROVAL') for (const call of w.calls) quoteCU += call.cu;
        if (!pace(quoteCU, target, expires - policy.loadMs)) return outcome('QUOTA');
        quoted = now;
        expires = Math.min(expires, quoted + policy.quoteMs);
        if (fault === 'expiry') now += policy.quoteMs - policy.loadMs;
      }
      if (stage === 'ADMISSION' && pin === undefined) {
        assert.ok(quoted !== undefined && prepared !== undefined, 'MISSING_QUOTE');
        now += quarantine;
        result.quotaWaitMs += quarantine;
        // Base and loaded may use an already fresh publication. The aligned
        // sensitivity always waits for the next slot. Never wait after pin.
        const age = now - publicationMs - visible() * slot;
        if (options.align || age > rttMs) {
          now += slot - age;
          result.alignmentMs += slot - age;
        }
        if (now + policy.loadMs >= expires) return outcome('DEADLINE');
        pin = head();
        if (fault === 'quota') {
          // Inject competing account spend after the drain, before custody.
          expire();
          for (let i = 0; i < 40; i++) issue('eth_getLogs', 60, true, false);
        }
        if (pin < prepared || pin - prepared > 128) return outcome('UNPROVEN_SUFFIX');
        beforeAdmission = budget.totals().cu;
      }
      if (stage === 'PRE_SIGN' && preSign === undefined) {
        assert.equal(admissionReads, 2, 'MISSING_ADMISSION');
        if (now + policy.loadMs >= expires) return outcome('DEADLINE');
        if (head() !== pin) { result.headChanges++; return outcome('UNSTABLE_SUFFIX'); }
        // As in the executor, the proof itself is billable even when it
        // leaves too little for both complete gates and the single send.
        requiredCU = budget.totals().cu - beforeAdmission + postAdmissionCU;
        if (requiredCU > cap || !pace(postAdmissionCU, cap, now)) return outcome('QUOTA');
        budget.reserve(postAdmissionCU, used);
        preSign = now;
      }
      if (stage === 'SIGN') {
        assert.ok(!signed && preSign !== undefined, 'MISSING_SIGN_GATES');
        signMarginMs = expires - now - Math.max(policy.signMs, 2 * (now - preSign) + policy.dispatchMs);
        if (signMarginMs <= 0) return outcome('DEADLINE');
        if (head() !== pin) { result.headChanges++; return outcome('UNSIGNED_DRIFT'); }
        signed = true;
      }
      if (stage === 'JOURNAL') now += persistenceMs;
      if (stage === 'CONFIRM' && k2At !== undefined) {
        result.k2WaitMs += Math.max(0, k2At - now);
        now = Math.max(now, k2At);
        k2At = undefined;
      }
      let finish = now + local;
      const critical = pin !== undefined && !sent;
      for (const { method, cu } of calls) {
        if (stage === 'ADMISSION') {
          // Replace Anvil's specific child and log delta with the modeled one.
          if (admissionReads === 2) {
            assert.ok(['eth_getBlockByNumber', 'eth_getLogs'].includes(method));
            continue;
          }
          assert.equal(method, 'eth_getBlockByNumber', 'UNEXPECTED_ADMISSION');
          admissionReads++;
        }
        const send = method === 'eth_sendRawTransaction';
        if (send) {
          assert.ok(stage === 'SEND' && signed && !sent, 'INVALID_DISPATCH');
          criticalMs = now - preSign;
          if (now + policy.dispatchMs >= expires) return outcome('DEADLINE');
          if (head() !== pin) { result.headChanges++; return outcome('SIGNED_DRIFT'); }
        }
        const limit = critical ? cap - (send ? 0 : reserve) : target;
        if (!pace(cu, limit, critical ? now : sent ? Infinity : expires - policy.loadMs)) return outcome('QUOTA');
        finish = Math.max(finish, now + issue(method, cu, critical, critical && !send));
        if (send) {
          result.maxCriticalCU = Math.max(result.maxCriticalCU, budget.totals().cu - beforeAdmission);
          sent = true;
          result.sends++;
        }
      }
      now = finish;
      if (stage === 'ADMISSION' && admissionReads === 2 && prepared !== pin) {
        if (fault === 'reorg') return outcome('REORG');
        const reason = suffix(prepared, pin, true);
        if (reason) return outcome(reason);
        prepared = pin;
      }
      if (stage === 'SIGN') {
        if (fault === 'signedAdvance') now += slot;
        if (now + policy.signMs >= expires) return outcome('DEADLINE');
      }
      if (stage === 'SEND') {
        if (fault === 'lostAck') return outcome('AMBIGUOUS_SUBMISSION');
        // Inclusion and two actual successors. Confirmation consumes no
        // signing authority, even if the session has expired in the meantime.
        const earliest = now + (fault === 'longConfirmation' ? session : 0);
        k2At = nextBlock(nextBlock(nextBlock(Math.floor(earliest / slot)))) * slot + publicationMs;
        if (id === 'D7') k2At += 304000;
      }
      if (stage === 'AUDIT') audits.set(owner, (audits.get(owner) ?? 0) + now - start);
      if (stagesMs && ['PRE_SIGN', 'SIGN', 'JOURNAL', 'PRE_DISPATCH'].includes(stage))
        stagesMs[stage] = (stagesMs[stage] ?? 0) + now - start;
    }
    assert.ok(sent && k2At === undefined, 'MISSING_K2');
    if (result.restarts > result.continuedAfterRestart + Number(recovered)) result.continuedAfterRestart++;
    result.confirmed++;
    return outcome('MODELED_K2');
  }
  now += quarantine;
  let last;
  for (let i = 0; i < rows.length; i++) {
    last = execute(...rows[i], rows[i + 1]?.[0]);
    if (last.reason !== 'MODELED_K2') break;
  }
  for (const event of arrivals.sort((a, b) => a.at - b.at)) {
    arrival = event.at;
    provider.debit(event.method);
  }
  const peakCU = budget.peak(), arrivalPeakCU = provider.peak();
  return { ...result, ...budget.totals(), peakCU, headroomCU: cap - peakCU, arrivalPeakCU,
    arrivalHeadroomCU: cap - arrivalPeakCU, elapsedMs: now, missedSlots: Math.floor(visible() / missedEvery),
    status: result.confirmed === rows.length ? 'COMPLETE' : 'HOLD', last };
}

export function stress(trace) {
  const { rows, campaign } = compile(trace), sequence = [...campaign], campaigns = [], diagnostics = [];
  for (const [profile, parameters] of Object.entries(profiles)) {
    for (const rttMs of [53, 80, 113, 162, 211]) for (const publicationMs of [0, 1000, 2000]) {
      const options = { ...parameters, rttMs, publicationMs };
      campaigns.push({ profile, rttMs, publicationMs, ...replay(sequence, options) });
      // Independent cold starts, never continuation past a hold.
      if (!publicationMs) for (const id of focus) if (rows.has(id)) {
        const { last, peakCU, arrivalPeakCU, quotaWaitMs, readmissions, cu, attempts } =
          replay([[id, rows.get(id)]], { ...options, detail: true });
        diagnostics.push({ profile, rttMs, ...last, peakCU, arrivalPeakCU, quotaWaitMs, readmissions, cu, attempts });
      }
    }
  }
  const baseline = { ...profiles.base, rttMs: 53, publicationMs: 0 };
  const faults = {};
  for (const fault of ['reorg', 'unproven', 'withdrawal', 'signedAdvance', 'expiry', 'sessionExpiry', 'quota', 'lostAck'])
    faults[fault] = replay(sequence, { ...baseline, fault });
  const waits = {
    delayedReview: replay(sequence, { ...baseline, approvalMs: session + slot }),
    delayedResponse: replay(sequence, { ...baseline, firstResponseDelayMs: slot }),
    longConfirmation: replay(sequence, { ...baseline, fault: 'longConfirmation' }),
  };
  const completed = campaigns.filter(c => c.status === 'COMPLETE');
  const holds = {};
  for (const { status, last } of campaigns) if (status === 'HOLD') holds[last.reason] = (holds[last.reason] ?? 0) + 1;
  return { classification: 'OFFLINE_MODEL_ONLY', providerArrivalVerified: false, sessionMs: session,
    assumptions: { inclusion: 'NEXT_PRODUCED_BLOCK_PLUS_K2', missedEvery, arrival: 'SEEDED_25_TO_75_PERCENT_RTT',
      debt: 'ISSUE_THROUGH_RESPONSE_PLUS_WINDOW', delayedResponseExtraMs: slot,
      suffix: 'PARENT_LINKED_DIRECT_LOG_DELTA_MAX_128_NO_PROTECTED_WITHDRAWALS', diagnostics: 'ISOLATED_COLD_ROWS_NOT_CONTINUATION',
      approval: 'EXPLICIT_ONCE_EACH_ROW_DELAY_BEFORE_REVIEW_NOT_FORECAST' },
    slotMs: slot, quarantineMs: quarantine, windowMs, targetCU: target, capCU: cap, dispatchReserveCU: reserve,
    reservation: { preSignCU, preDispatchCU, postAdmissionCU, admissionCU, totalCU: admissionCU + postAdmissionCU },
    summary: { scenarios: campaigns.length, completed: completed.length, held: campaigns.length - completed.length, holds },
    policy, profiles, campaigns, diagnostics, faults, waits };
}
