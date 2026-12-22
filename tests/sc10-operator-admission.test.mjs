import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { meter } from './helpers/sc10-academic-transport.mjs';
import { operatorAdmission } from './helpers/sc10-operator-admission.mjs';
import { signFloor } from './helpers/sc10-sequential-guard.mjs';

const rows = JSON.parse(readFileSync(new URL('../fixtures/sc10-e-10baafa-waves.json', import.meta.url)));
function clock(time = 0) {
  // #144 control: unpadded full account, not the operator policy.
  const c = { limit: 3000, windowMs: 10000, time, slept: 0, now: () => c.time,
    async sleep(ms) { c.slept += ms; c.time += ms; } };
  return c;
}
async function spend(admission, cu) {
  for (; cu > 0; cu -= 500) await admission.wave(Math.min(500, cu));
}

for (const [funding, guard] of [[true, 490], [false, 370]]) {
  test(`admit exactly ${guard} guard + 50 send, never borrow from the next window`, async () => {
    const c = clock(), a = await operatorAdmission(c);
    const limit = 3000 - guard - 50;
    await a.beforeQuote();
    await spend(a, limit + 1);
    assert.throws(() => a.beforeSign({}, funding), /UNSIGNED_QUOTA/);
    await assert.rejects(a.beforeQuote(), /ACTIVE_QUOTE/);
    assert.equal(c.slept, 0);
    a.resetUnsigned();
    await a.beforeQuote();
    assert.equal(c.slept, Math.ceil((limit + 1) / 0.24));
    await spend(a, limit);
    a.beforeSign({}, funding);
    assert.throws(() => a.resetUnsigned(), /NOT_UNSIGNED/);
    for (const cost of rows[funding ? 0 : 6].guard.waves) await a.wave(cost);
    a.beforeSend({});
    assert.throws(() => a.beforeSend({}), /NO_SIGNED_TAIL/);
    const dispatched = c.time;
    await a.wave(1); // reconciliation is unlocked, but the send filled the window
    assert.equal(c.time - dispatched, 10000);
    await a.beforeQuote(); // even the last 1 CU must leave the window
    assert.equal(c.time - dispatched, 20000);
  });
}

test('no quota sleep after q; a signed guard cannot spend the send reserve', async () => {
  const c = clock(), a = await operatorAdmission(c);
  await a.beforeQuote();
  await spend(a, 3000);
  await assert.rejects(a.wave(1), /FRESH_QUOTA/);
  assert.equal(c.slept, 0);
  a.resetUnsigned();
  await a.beforeQuote();
  assert.equal(c.slept, 12500);
  await spend(a, 2460);
  a.beforeSign(null, true);
  await assert.rejects(a.wave(491), /SIGNED_QUOTA/);
  assert.equal(c.slept, 12500);
});

test('SIGKILL with a spent account: reopen quarantines before the first read on any clock origin', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-operator-account-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    const { operatorAdmission } = await import(process.argv[1]);
    const a = await operatorAdmission({ directory: process.argv[2], now: () => 987654321,
      sleep: () => { throw new Error('first use of isolated account'); } });
    for (const cost of [500, 500, 500, 500, 400]) await a.wave(cost);
    process.kill(process.pid, 'SIGKILL');
  `, new URL('./helpers/sc10-operator-admission.mjs', import.meta.url).href, directory], { encoding: 'utf8' });
  assert.equal(child.signal, 'SIGKILL', child.stderr);
  for (const origin of [-500, 1e12]) {
    const c = clock(origin), a = await operatorAdmission({ now: c.now, sleep: c.sleep, directory });
    await spend(a, 2400);
    assert.equal(c.slept, 12500);
    await a.wave(1);
    assert.equal(c.slept, 23000);
  }
});

function metered(admission, read) {
  return meter((method, params) => admission.read(read, method, params), { admission, waves: [] });
}

test('four concurrent timeouts share one account; only one 20-CU retry fits the first wake', async () => {
  const c = clock();
  const a = await operatorAdmission({ ...c, async sleep(ms) {
    const until = c.now() + ms;
    await setImmediate(); // let all four workers observe the same depleted window
    c.time = Math.max(c.time, until);
  } });
  await a.wave(20);
  c.time = 1000;
  await spend(a, 2900);
  const starts = [];
  const rpc = metered(a, async (_, [id]) => {
    starts.push(c.now());
    if (starts.length <= 4) throw new DOMException('read', 'TimeoutError');
    return id;
  });
  const ids = [0, 1, 2, 3];
  assert.deepEqual(await Promise.all(ids.map(id => rpc('eth_getBalance', [id]))), ids);
  assert.deepEqual(starts, [1000, 1000, 1000, 1000, 10000, 11000, 11000, 11000]);
});

test('dense sync can queue the alignment poll, but cannot renew the quote or spend guard credit', async () => {
  for (const deadline of [10500, 10501]) {
    const { now, sleep } = clock();
    const a = await operatorAdmission({ now, sleep });
    const tip = { number: '0x3', hash: 'h3' };
    let observed = false;
    await a.beforeQuote();
    const result = a.admit({
      manual: true, funding: true,
      check() { assert.ok(now() < deadline, 'DEADLINE'); },
      async prime() { await spend(a, 2399); return tip; },
      async latest() { await a.wave(20); return tip; },
      async observe() { observed = true; await spend(a, 1360); return { tip }; }
    });
    if (deadline === 10500) await assert.rejects(result, /DEADLINE/);
    else {
      await result;
      await spend(a, 490);
      a.beforeSend(tip);
    }
    assert.equal(observed, deadline > 10500);
    assert.equal(now(), 10500);
  }
});

test('one settled timeout retry pays another full dense read, not another first wave', async () => {
  const c = clock(), a = await operatorAdmission(c);
  await spend(a, 2000);
  const starts = [];
  const rpc = metered(a, async () => {
    starts.push(c.now());
    throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
  });
  await assert.rejects(rpc('eth_getBlockReceipts'), /RPC_SLOW/);
  assert.deepEqual(starts, [0, 0]);
  await a.wave(5);
  assert.equal(c.slept, 10000);
});

test('no writes, application retries, 429 retries, or retries after opening q', async () => {
  const c = clock(), a = await operatorAdmission(c);
  let calls = 0;
  const fail = error => async () => { calls++; throw error; };
  await assert.rejects(a.read(fail(new Error('RPC_TIMEOUT')), 'eth_sendRawTransaction', []), /READ_ONLY/);
  assert.equal(calls, 0);
  await assert.rejects(metered(a, fail({ status: 429 }))('eth_call'), /RPC_QUOTA/);
  await assert.rejects(metered(a, fail(new Error('BAD_PAYLOAD')))('eth_call'), /BAD_PAYLOAD/);
  assert.equal(calls, 2);
  await a.beforeQuote();
  const opened = c.time;
  await assert.rejects(metered(a, fail(new Error('RPC_TIMEOUT')))('eth_gasPrice'), /RPC_SLOW/);
  assert.equal(calls, 3);
  assert.equal(c.time, opened);
});

// One independent row from a verified cursor at prime. Hidden environment:
// First published head after refill is 0/1/2s late, successor on schedule.
// Charge every dense slot since prime. No inclusion, K2 or campaign claim.
const jitter = [150, 187.5, 150, 300, 112.5];
async function replay(row, rtt, phase, lag, overhead) {
  const c = clock(), a = await operatorAdmission(c);
  let peak = 0, rolling = 0, left = 0, lockedAt;
  const charges = [];
  function record(cost) {
    const at = c.now();
    while (left < charges.length && charges[left].at + 10000 <= at) rolling -= charges[left++].cost;
    charges.push({ at, cost });
    rolling += cost;
    peak = Math.max(peak, rolling);
    assert.ok(peak <= 3000);
    if (lockedAt !== undefined) assert.equal(c.slept, lockedAt);
    return at;
  }
  async function wave(cost) {
    await a.wave(cost);
    const at = record(cost);
    c.time += rtt === 'jitter' ? jitter[(charges.length - 1) % jitter.length] : rtt;
    return at;
  }
  async function stage(part) {
    for (const cost of part.waves) await wave(cost);
    c.time += part.local;
  }
  await stage(row.preflight);
  const prime = c.now();
  // Phase is the age of the current slot at prime, never input to admission.
  await stage(row.prime);
  await a.beforeQuote();
  const delayed = Math.floor((c.now() - prime + phase) / 12000) + 1;
  const height = at => {
    const time = at - prime + phase;
    const h = Math.floor(time / 12000);
    return h === delayed && time % 12000 < lag ? h - 1 : h;
  };
  const tip = number => ({ number, hash: `h${number}`, parentHash: `h${number - 1}` });
  const q = c.now();
  const done = stop => ({ stop, peak });
  await stage(row.quote);
  c.time += 124.8477; // #144 synthetic loader proxy
  await a.align(async () => tip(height(await wave(20))), false);
  lockedAt = c.slept;
  const start = c.now();
  const costs = row.preSign.waves;
  const head = height(await wave(costs[0]));
  if (height(await wave(costs[1])) !== head) return done('unsigned_head');
  await wave(costs[2]);
  // #144 dense delta since prime, including the slot observed by align().
  try {
    for (let i = 0; i < head; i++) for (const cost of [40, 60, 20, 500, 40]) await wave(cost);
    for (let i = 3; i < costs.length; i++) await wave(costs[i]);
  } catch (error) {
    if (/^FRESH_QUOTA\b/.test(error.message)) return done('unsigned_quota');
    throw error;
  }
  if (height(charges.at(-1).at) !== head) return done('unsigned_head');
  c.time += row.preSign.local;
  if (q + 60000 - c.time <= signFloor(c.time - start)) return done('unsigned_deadline');
  try {
    a.beforeSign(tip(head), row.row.startsWith('F'));
    c.time += row.approval.ms + overhead;
    a.afterPersistence(tip(head));
  } catch (error) {
    if (error.message === 'UNSIGNED_QUOTA') return done('unsigned_quota');
    if (error.message === 'ADMISSION_RUNWAY') return done('unsigned_runway');
    if (error.message === 'ADMISSION_HEAD_CHANGED') return done('unsigned_head');
    throw error;
  }
  // Charge the whole measured sign/decode when the fixture lacks rawAt.
  const cutoff = Math.min(q + 57000, c.time + 10000);
  c.time += row.sign.ms + row.persistence.ms + overhead;
  for (const cost of row.guard.waves) {
    if (c.time >= cutoff) return done('signed_timeout');
    if (height(await wave(cost)) !== head) return done('signed_head');
  }
  c.time += row.guard.local;
  if (c.time >= cutoff) return done('signed_timeout');
  a.beforeSend(tip(head));
  record(50);
  return done(height(c.now()) === head ? 'pass' : 'dispatch_race');
}

for (const overhead of [0, 200]) test(`offline #144 waves, +${overhead}ms each approval and signed persistence`, async t => {
  const totals = {}, report = [];
  for (const rtt of [53, 80, 113, 162, 211, 'jitter']) for (const lag of [0, 1000, 2000]) {
    const counts = {};
    let peak = 0;
    for (const row of rows) for (let phase = 0; phase < 12000; phase += 1000) {
      const result = await replay(row, rtt, phase, lag, overhead);
      const { stop } = result;
      peak = Math.max(peak, result.peak);
      counts[stop] = (counts[stop] ?? 0) + 1;
      totals[stop] = (totals[stop] ?? 0) + 1;
    }
    assert.ok(counts.pass > 0, JSON.stringify({ rtt, lag, counts }));
    assert.equal((counts.signed_head ?? 0) + (counts.dispatch_race ?? 0) + (counts.signed_timeout ?? 0), 0);
    report.push({ rtt, lag, peak, ...counts });
  }
  assert.ok(totals.unsigned_quota > 0 && totals.unsigned_runway > 0);
  t.diagnostic(JSON.stringify({ overhead, totals, report }));
});

test('an overlong durable append consumes the signed window before the first guard RPC', async () => {
  const row = { ...rows[0], persistence: { ms: 10000 } };
  assert.equal((await replay(row, 53, 0, 0, 0)).stop, 'signed_timeout');
});
