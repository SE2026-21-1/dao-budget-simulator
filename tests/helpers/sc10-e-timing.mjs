// Replay measured dependency waves. No RPC or signing. Heights sampled at request
// start, as in #137. Each experiment begins with a verified cursor at q, not a
// campaign prediction; neither jitter nor phase counts are probabilities.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signFloor } from './sc10-sequential-guard.mjs';
import { accountPacer, runway, slotMs as slot } from './sc10-e-admission.mjs';

const jitter = [150, 187.5, 150, 300, 112.5];
const rtts = [53, 80, 113, 162, 211, 'jitter'];
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_call: 26, eth_getLogs: 60, eth_getBlockReceipts: 500,
  eth_getBlockByNumber: 20, eth_getBalance: 20, eth_getCode: 20, eth_getTransactionCount: 20,
  eth_getTransactionByHash: 20, eth_getTransactionReceipt: 20, eth_gasPrice: 20, eth_estimateGas: 20 };

export function rowsFromTrace({ phases, waves }) {
  const rows = [];
  for (const [i, p] of phases.entries()) {
    if (p.name === 'end') continue;
    if (p.name === 'preflight') rows.push({ row: rows.length < 6 ? `F${rows.length + 1}` : `B${rows.length - 5}` });
    const end = phases[i + 1];
    const group = waves.slice(p.offset, end.offset);
    let reads = 0, cu = 0, wire = 0;
    for (const w of group) {
      assert.ok(w.methods.length > 0 && w.methods.length <= 4);
      assert.equal(w.cu, w.methods.reduce((a, m) => a + costs[m], 0));
      reads += w.methods.length;
      cu += w.cu;
      wire += w.elapsed;
    }
    const ms = end.at - p.at;
    rows.at(-1)[p.name] = { ms, reads, cu, local: Math.max(0, ms - wire), waves: group.map(w => w.cu) };
    if (p.name === 'sign' && end.rawAt !== undefined) {
      assert.ok(p.at <= end.rawAt && end.rawAt <= end.at);
      rows.at(-1).sign.decodeMs = end.at - end.rawAt;
    }
  }
  assert.equal(rows.length, 23);
  assert.equal(rows.filter(r => r.audit).length, 7);
  for (const r of rows) {
    assert.deepEqual(r.quote.waves, [20, 20, 20, 20]);
    assert.deepEqual(r.preSign.waves.slice(0, 3), [65, 10, 20]);
    assert.ok(r.guard.waves.length && r.reconcile.reads);
  }
  return rows;
}

function project(row, rtt, human, phase, io, aligned, lag, campaign) {
  const pace = campaign?.pace ?? accountPacer();
  let now = campaign?.now ?? 0, due = 0, peak = 0, charge = 0, left = 0;
  const starts = [], charges = [];
  let inQuote = false, queuedMs = 0, preflightWait = 0, deltaCu = 0;
  function send(cu) {
    const start = aligned ? pace(now, cu) : Math.max(now, due);
    if (inQuote) queuedMs += start - now;
    else preflightWait += start - now;
    while (left < starts.length && start >= starts[left] + 10000) charge -= charges[left++];
    charge += cu;
    peak = Math.max(peak, charge);
    now = start + (rtt === 'jitter' ? jitter[starts.length % jitter.length] : rtt);
    starts.push(start);
    charges.push(cu);
    due = start + cu * 1000 / 240;
    return start;
  }
  if (!campaign?.atQuote) row.preflight.waves.forEach(send);
  if (campaign) {
    if (!campaign.atQuote) now += row.preflight.local;
    phase = (phase + now) % slot;
  }
  const q = now;
  inQuote = true;
  const deadline = Math.min(campaign?.expires ?? Infinity, q + 60000);
  const height = at => Math.floor((phase + at - q) / slot);
  const margins = {};
  const result = { row: row.row, rtt, human, phase, signed: false, margins, preflightWait,
    q, creditAtQuote: aligned ? pace.available(q) : undefined };
  const done = stop => {
    if (campaign) campaign.now = now;
    return { ...result, stop, peak, elapsed: now - q, queuedMs, deltaCu };
  };
  row.quote.waves.forEach(send);
  // Optional fixed review slot: no exact approval before its scheduled
  // release. Never shorten a slow review or restart the quote.
  result.reviewHold = Math.max(0, (campaign?.reviewSlot ?? 0) - human);
  now += human + result.reviewHold + io.approval;
  if (campaign) now += row.quote.local;
  margins.approval = deadline - now - 20000;
  if (deadline - now <= 20000) return done('approval_floor');
  now += io.load;
  const age = h => phase + now - q - h * slot + lag;
  // Delta after human reaction, 236 tx/block: header(s) plus page anchors,
  // 4-block log pages, canonical rechecks, serialized block receipts, close.
  function suffix(h) {
    assert.ok(h >= 0 && h <= 5);
    if (!h) return;
    deltaCu += 520 * h + 40 * Math.min(2, h) + 60 * Math.ceil(h / 4) + 40;
    const bounds = Math.min(2, h);
    for (let n = h + bounds; n > 0; n -= 4) send(20 * Math.min(n, 4));
    for (let i = 0; i < h; i += 4) send(60);
    send(20 * bounds);
    for (let i = 0; i < h; i++) send(500);
    send(40);
  }
  let cursor = 0;
  if (aligned) {
    cursor = height(send(20));
    send(20);
    suffix(cursor);
    if (campaign) now += row.prime.local;
    // No mutable observation is retained. Wait at most one slot, still
    // charged to the original q. Lag denotes publication after slot start.
    if (!runway(age(cursor), 9000)) {
      now += Math.max(0, slot - age(cursor));
      for (let i = 0; i < 4; i++) {
        if (deadline - now <= 20000) return done('load_floor');
        if (height(send(20)) > cursor) break;
        if (i === 3) return done('unsigned_head_wait');
        now += 1000;
      }
    }
    margins.load = deadline - now - 20000;
    if (deadline - now <= 20000) return done('load_floor');
  }
  const start = now;
  const [open, heightRead, pin, ...rest] = row.preSign.waves;
  const h = height(send(open));
  if (height(send(heightRead)) !== h) return done('unsigned_head');
  send(pin);
  suffix(h - cursor);
  rest.forEach(send);
  if (height(starts.at(-1)) !== h) return done('unsigned_head');
  if (campaign) now += row.preSign.local;
  result.preSignMs = now - start;
  margins.sign = deadline - now - signFloor(now - start);
  margins.runway = slot - age(h) - 5000;
  if (aligned) margins.quotaCU = pace.available(now) - row.guard.cu - 50;
  if (deadline - now <= signFloor(now - start)) return done('sign_floor');
  if (aligned && !runway(age(h), 5000)) return done('unsigned_runway');
  if (aligned && pace.available(now) < row.guard.cu + 50) return done('unsigned_quota');
  if (campaign?.strict && queuedMs) return done('fresh_quota');
  result.signed = true;
  now += io.sign;
  const signedAt = now - (row.sign.decodeMs ?? 0);
  now += io.persistence;
  const cutoff = Math.min(signedAt + 10000, deadline - 3000);
  if (now >= cutoff) return done('signed_timeout');
  let changed = false;
  for (const cost of row.guard.waves) {
    if (height(send(cost)) !== h) changed = true;
    if (now >= cutoff) return done('signed_timeout');
    if (changed) return done('signed_head');
  }
  now += io.guardLocal;
  margins.guard = signedAt + 10000 - now;
  margins.dispatch = deadline - now - 3000;
  margins.beforeSend = slot - age(h) - 1;
  if (campaign && !runway(age(h), 1)) return done('signed_runway');
  if (aligned) {
    const at = now;
    send(50);
    assert.equal(starts.at(-1), at);
    now = at; // admission, not ACK
  }
  result.guardMs = now - signedAt;
  if (now >= cutoff) return done('signed_timeout');
  // A change after the last read may go unobserved: do not call it a safe stop.
  return done(height(now) === h ? 'pass' : 'dispatch_race');
}
// Forecast only, using the declared workload, never future RPC responses.
// No approval, account debit, or sleeping on a speculative path.
export function planWindow(row, rtt, human, phase, lag, state) {
  const io = localIO(row);
  const limit = state.atQuote ? 0 : 2 * slot;
  for (let wait = 0; wait <= limit && state.now + wait < state.expires; wait += 125) {
    const trial = { ...state, pace: state.pace.fork(), now: state.now + wait };
    const outcome = project(row, rtt, human, phase, io, true, lag, trial);
    if (outcome.stop === 'pass' && !outcome.queuedMs) return wait;
  }
  return null;
}

function localIO(row) {
  return { approval: row.approval.ms, load: 124.8477, sign: row.sign.ms,
    persistence: row.persistence.ms, guardLocal: row.guard.local };
}

// A conditional schedule, not authority: assume an independent approval is
// available at each cut. One attempt; planning before preflight never resets account debt.
// Optimistic after dispatch: next-slot inclusion, two descendants, measured
// reconcile/audit waves, no extra catch-up, no NTS or reviewer wait modelled.
export function campaignProjection(rows, rtt, human, phase, lag = 0, admit = false,
  { forecastHuman = human, reviewSlot = 0 } = {}) {
  assert.ok(rows.every(row => row.prime), 'Need a measured E qualification trace with prime');
  const state = { pace: accountPacer(), now: 0, expires: null, strict: admit, reviewSlot };
  const cuts = [], decisions = [];
  const report = (completed, result) => ({ completed, result, cuts, decisions, elapsed: state.now,
    peak: state.pace.peak(), wait: decisions.reduce((total, d) => total + d.wait + d.preflightWait, 0) });
  let wave = 0;
  for (const [index, row] of rows.entries()) {
    if (state.expires === null) state.expires = state.now + 480000;
    const wait = admit ? planWindow(row, rtt, forecastHuman, phase, lag, state) : 0;
    if (wait === null) return report(index, { row: row.row, signed: false, stop: 'prequote_capacity' });
    state.now += wait;
    const result = project(row, rtt, human, phase, localIO(row), true, lag, state);
    decisions.push({ ...result, wait, sessionAtDispatch: state.expires - state.now });
    if (result.stop !== 'pass') return report(index, result);
    const included = state.now + slot - (state.now + phase) % slot;
    state.now = included + 2 * slot;
    for (const stage of [row.reconcile, row.audit]) {
      if (!stage) continue;
      if (stage === row.audit) {
        cuts.push({ row: row.row, remainingAtClose: state.expires - state.now });
        state.expires = null;
      }
      for (const cost of stage.waves) {
        state.now = state.pace(state.now, cost) + (rtt === 'jitter' ? jitter[wave++ % jitter.length] : rtt);
      }
      state.now += stage.local;
    }
  }
  return report(rows.length);
}

function summary(cases) {
  const counts = {};
  let peak = 0, signed = 0;
  for (const c of cases) {
    counts[c.stop] = (counts[c.stop] ?? 0) + 1;
    peak = Math.max(peak, c.peak);
    signed += Number(c.signed);
  }
  assert.ok(peak <= 3000, 'QUOTA');
  return { total: cases.length, signed, peak, counts };
}

export function matrix(rows, measured, aligned = false, lag = 0) {
  const cases = [];
  for (const row of rows) {
    const io = measured ? { approval: row.approval.ms, load: 124.8477, sign: row.sign.ms,
      persistence: row.persistence.ms, guardLocal: row.guard.local } :
      { approval: 2310.87 - 316.89, load: 112.11, sign: 3.83, persistence: 316.89, guardLocal: 0 };
    for (const rtt of rtts) for (const human of [15000, 20000]) for (let phase = 0; phase < slot; phase += 1000)
      cases.push(project(row, rtt, human, phase, io, aligned, lag));
  }
  return { summary: summary(cases), comparable: summary(cases.filter(c => ![53, 80].includes(c.rtt))),
    rows: Object.fromEntries(rows.map(({ row }) => [row, summary(cases.filter(c => c.row === row))])), cases };
}

// Optimistic: no slot misses, no fresh history during replay. Even with an
// initially full account bucket, these deadlines cannot buy a whole campaign.
export function lifetime(rows, humanMs) {
  let previous = 0, cu = 0;
  const stages = [];
  for (const [i, row] of rows.entries()) {
    cu += row.preflight.cu + row.quote.cu + row.preSign.cu + row.guard.cu + 50 + row.reconcile.cu + (row.prime?.cu ?? 0);
    if (!row.audit) continue;
    const count = i + 1 - previous;
    stages.push({ end: row.row, count, readsAndSendCu: cu, auditCu: row.audit.cu,
      humanAndTwoSlotsMs: count * (humanMs + 24000), auditSteadyMs: row.audit.cu * 1000 / 240 });
    previous = i + 1;
    cu = 0;
  }
  const auditCu = stages.reduce((n, s) => n + s.auditCu, 0);
  return { stages, auditOnlyMinimumMs: (auditCu - 3000) / 0.24,
    humanAndTwoSlotsMs: rows.length * (humanMs + 24000) };
}

if (import.meta.main) {
  const rows = process.argv[2] ? rowsFromTrace(JSON.parse(readFileSync(process.argv[2], 'utf8'))) :
    JSON.parse(readFileSync(new URL('../../fixtures/sc10-e-67f7651-waves.json', import.meta.url), 'utf8'));
  const audits = rows.filter(r => r.audit).map(r => r.audit.cu);
  const total = audits.reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ classification: 'OFFLINE_E_WAVE_PROJECTION_NOT_LIVE', rows, audits, total,
    auditQuotaMs: total * 1000 / 240, proxy: matrix(rows, false), local: matrix(rows, true),
    lifetime15: lifetime(rows, 15000), lifetime20: lifetime(rows, 20000),
    aligned: matrix(rows, false, true), alignedLocal: matrix(rows, true, true), lag2s: matrix(rows, true, true, 2000) }));
}
