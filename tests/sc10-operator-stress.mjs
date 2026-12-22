// node tests/sc10-operator-stress.mjs <operator rpc.json> [--receipts]
// Default: paired 236 tx/slot matrices and continuous campaign projections.
// --receipts: independent rows at each density, measuring the scan first.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { singleReceiptLimit } from './helpers/sc10-academic-proof.mjs';
import { operatorAdmission, operatorLimit, operatorWindowMs } from './helpers/sc10-operator-admission.mjs';
import { operatorScan } from './helpers/sc10-operator-scan.mjs';
import { signFloor } from './helpers/sc10-sequential-guard.mjs';

const targeted = process.argv[3] === '--receipts';
assert.equal(process.argv.length, targeted ? 4 : 3, 'Expected <operator rpc.json> [--receipts]');
const trace = JSON.parse(await readFile(process.argv[2]));
const baseline = JSON.parse(await readFile(new URL('../fixtures/sc10-e-10baafa-waves.json', import.meta.url)));
const jitter = [150, 187.5, 150, 300, 112.5];
const rows = baseline.map(row => {
  const waves = trace.waves.filter(w => w.row === row.row);
  const stage = name => waves.filter(w => w.stage === name).map(w => w.cu);
  const presign = stage('presign');
  assert.deepEqual(presign.slice(0, 3), [65, 10, 20]);
  const observationCU = presign.reduce((a, b) => a + b);
  assert.ok(observationCU <= 700);
  assert.deepEqual(stage('guard'), row.guard.waves);
  assert.deepEqual(stage('quote'), row.quote.waves);
  assert.deepEqual(stage('sync'), [20, 20]);
  assert.deepEqual(stage('send'), [50]);
  return { ...row, presign, observationCU, review: stage('review'),
    post: [...stage('reconcile'), ...stage('audit')] };
});
assert.equal(rows.length, 23);

// Independent rows remain the paired comparison. A separate projection
// keeps account time, debt, jitter sequence and slot phase across 23 rows.
async function simulator(rtt, phase, lag, overhead, campaign, suffix) {
  let time = 0, rolling = 0, peak = 0, left = 0, checkpoint = 0;
  const charges = [];
  const a = await operatorAdmission({ now: () => time, sleep: async ms => { time += ms; }, limit: operatorLimit });
  function debit(cost) {
    while (left < charges.length && charges[left].time + operatorWindowMs <= time) rolling -= charges[left++].cost;
    charges.push({ time, cost });
    rolling += cost;
    peak = Math.max(peak, rolling);
    assert.ok(peak <= operatorLimit);
  }
  async function wave(cost) {
    await a.wave(cost);
    const at = time;
    debit(cost);
    time += rtt === 'jitter' ? jitter[(charges.length - 1) % jitter.length] : rtt;
    return at;
  }
  async function stage(costs) { for (const cost of costs) await wave(cost); }
  return async function run(row, delay = 0) {
    let attempt = 0, cursor = 0;
    const slot = at => Math.floor((at + phase) / 12000);
    if (campaign) {
      // Charge history even during the previous audit, and again when
      // reconciliation reconstructs the suffix from its own durable boundary.
      const target = slot(time);
      for (let h = checkpoint; h < target; h++) await stage(suffix);
      cursor = target;
    }
    // Use the successful review, not the preceding rejected answers on F2.
    await stage(row.review.slice(-(row.presign.length + 2)));
    time += row.preflight.local;
    const expires = time + 480000;
    time += delay;
    const prime = time;
    await stage(row.prime.waves);
    if (campaign) while (cursor < slot(prime)) { await stage(suffix); cursor++; }
    time += row.prime.local;
    await a.beforeQuote();
    const origin = campaign ? 0 : prime;
    const delayed = slot(time - origin) + 1;
    const height = at => {
      const elapsed = at - origin + phase;
      const h = Math.floor(elapsed / 12000);
      return h === delayed && elapsed % 12000 < lag ? h - 1 : h;
    };
    const tip = number => ({ number, hash: `h${number}`, parentHash: `h${number - 1}` });
    const latest = async () => tip(height(await wave(20)));
    async function sync() {
      const head = await latest();
      await wave(20);
      while (cursor < head.number) { await stage(suffix); cursor++; }
      return head;
    }
    await a.synchronize(sync);
    const q = time;
    const check = () => assert.ok(Math.min(expires, q + 60000) - time > 20000, 'DEADLINE');
    await stage(row.quote.waves);
    time += row.quote.local + 124.8477 + row.approval.ms + overhead;
    let start, frame;
    const result = stop => ({ stop, attempt, peak, time });
    try {
      frame = await a.admit({ latest, check, manual: false, funding: row.row.startsWith('F'), retry: () => attempt++,
        prime: sync, observationCU: row.observationCU,
        async observe() {
          start = time;
          const head = height(await wave(row.presign[0]));
          const heightCheck = height(await wave(row.presign[1]));
          await wave(row.presign[2]);
          while (cursor < head) { await stage(suffix); cursor++; }
          await stage(row.presign.slice(3));
          time += row.preSign.local;
          if (head !== heightCheck || height(charges.at(-1).time) !== head)
            throw Object.assign(new Error('advance'), { code: 'CHECKPOINT_HEAD_CHANGED' });
          return { tip: tip(head) };
        }
      });
      check();
      assert.ok(q + 60000 - time > signFloor(time - start), 'DEADLINE');
      a.afterPersistence(frame.tip);
    } catch (error) {
      if (/^(ADMISSION_EXHAUSTED|ADMISSION_RUNWAY|FRESH_QUOTA|UNSIGNED_QUOTA|DEADLINE)\b/.test(error.message))
        return result(error.message.split('\n')[0]);
      throw error;
    }
    const cutoff = Math.min(q + 57000, time + 10000);
    time += row.sign.ms + row.persistence.ms + overhead;
    for (const cost of row.guard.waves) {
      if (time >= cutoff || height(await wave(cost)) !== frame.tip.number) return result('signed_hold');
    }
    time += row.guard.local;
    if (time >= cutoff || height(time) !== frame.tip.number) return result('dispatch_race');
    a.beforeSend(frame.tip);
    debit(50);
    if (campaign) {
      // Conditional next-slot inclusion + two descendants. Measured post
      // waves plus a conservative extra whole-receipt charge on every slot.
      // This models load, not provider correctness or live moving audit closure.
      const target = frame.tip.number + 3;
      time = target * 12000 - phase;
      for (let h = checkpoint; h < target; h++) await stage(suffix);
      checkpoint = target;
      await stage(row.post);
      time += row.reconcile.local + (row.audit?.local ?? 0);
    }
    return result('pass');
  };
}

async function matrix(size, scan, overhead) {
  // Prime/sync and presign already charge extend's initial prefix pin.
  const [pin, ...suffix] = scan;
  assert.equal(pin, 20);
  const totals = {}, report = [], campaigns = [];
  for (const rtt of [53, 80, 113, 162, 211, 'jitter']) for (const lag of [0, 1000, 2000]) {
    const counts = {};
    let peak = 0, readmissions = 0;
    for (const row of rows) for (let phase = 0; phase < 12000; phase += 1000) {
      const run = await simulator(rtt, phase, lag, overhead, false, suffix);
      const { stop, attempt, peak: high, time } = await run(row);
      if (stop !== 'pass') console.error({ size, row: row.row, phase, rtt, lag, overhead, stop, attempt, time });
      counts[stop] = (counts[stop] ?? 0) + 1;
      totals[stop] = (totals[stop] ?? 0) + 1;
      peak = Math.max(peak, high);
      readmissions += attempt;
    }
    assert.equal((counts.signed_hold ?? 0) + (counts.dispatch_race ?? 0), 0);
    assert.equal(counts.pass, 276, JSON.stringify({ size, scan, overhead, rtt, lag, counts }));
    report.push({ rtt, lag, ...counts, peak, readmissions });
    if (targeted) continue;
    for (let phase = 0; phase < 12000; phase += 1000) {
      const run = await simulator(rtt, phase, lag, overhead, true, suffix);
      let completed = 0, result;
      for (const row of rows) {
        result = await run(row, [5000, 10000, 15000, 20000, 22000, 25000, 30000, 45000, 60000, 120000][completed % 10]);
        if (result.stop !== 'pass') break;
        completed++;
      }
      assert.ok(!['signed_hold', 'dispatch_race'].includes(result.stop));
      campaigns.push({ rtt, lag, phase, completed, ...result });
    }
  }
  if (targeted) {
    console.log(JSON.stringify({ size, scan, scanCU: scan.reduce((a, b) => a + b), overhead, totals, report }));
    return;
  }
  const completed = campaigns.filter(c => c.completed === 23);
  assert.equal(completed.length, campaigns.length, JSON.stringify(campaigns.filter(c => c.completed !== 23)));
  console.log(JSON.stringify({ overhead, totals, report, projected: { complete: completed.length, total: campaigns.length,
    peak: Math.max(...campaigns.map(c => c.peak)), minMs: Math.min(...completed.map(c => c.time)),
    maxMs: Math.max(...completed.map(c => c.time)), stops: campaigns.filter(c => c.completed !== 23) } }));
}

const sizes = targeted ? new Set([0, 1, singleReceiptLimit - 1, singleReceiptLimit, singleReceiptLimit + 1,
  5, 10, 15, 20, 24, 25, 26, 30, 40, 50, 100, 150, 200, 236, 250]) : [236];
for (const size of sizes) {
  const { run, waves } = operatorScan(size);
  await run();
  const scan = waves.map(wave => wave.cu);
  for (const overhead of [0, 200]) await matrix(size, scan, overhead);
}
