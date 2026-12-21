import assert from 'node:assert/strict';
import test from 'node:test';
import { toBeHex, toQuantity } from 'ethers';
import { createTipDelta } from '../scripts/sc10_checkpoint_delta.mjs';
import { readLogPages } from '../scripts/sc10_log_pages.mjs';
import { actors, anchor, extend, header } from './helpers/sc10-academic-proof.mjs';
import { meter } from './helpers/sc10-academic-transport.mjs';

// Offline suffix model, not an execution of the cold audit or a Sepolia measurement.
// The historical audit contributes quota time only; its wave trace is not inferred.
const auditCU = Number(process.env.TV4_AUDIT_CU ?? 64657);
const density = 236, chunk = 16, maxRounds = 16;
const profiles = { 113: [113], 162: [162], 211: [211], jitter: [150, 187.5, 150, 300, 112.5] };
const addresses = Array.from({ length: 5 }, (_, i) => toBeHex(i + 1, 20));
const binding = { addresses, caseId: 'offline', chainId: 11155111, source: 'synthetic', policy: 'test', prefix: 23, ledger: 'sealed' };
const roles = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'];
const accounts = Object.fromEntries(roles.map((role, i) => [role, toBeHex(i + 100, 20)]));
const zero = Object.fromEntries(roles.map(role => [role, 0n]));
const from = { number: '0x1', hash: toBeHex(1, 32) };

// Immutable background fixture shared across phases. No transaction is planned
// after the audit anchor. Only the cursor owns the set of verified hashes.
const chain = new Map();
function block(n) {
  if (!chain.has(n)) {
    const number = toQuantity(n), hash = toBeHex(n, 32);
    const transactions = Array.from({ length: density }, (_, i) => toBeHex(n * density + i, 32));
    const rows = transactions.map((transactionHash, i) => ({ blockNumber: number, blockHash: hash,
      transactionHash, transactionIndex: toQuantity(i), status: '0x1', logs: [] }));
    chain.set(n, { header: { number, hash, parentHash: toBeHex(n - 1, 32), transactions }, rows });
  }
  return chain.get(n);
}

function fixture(head) {
  const trace = { waves: [] }, batches = [], pages = [];
  let fault;
  const read = meter(async (method, [tag, at]) => {
    if (method === 'eth_getBlockByNumber') {
      const n = tag === 'latest' ? head() : Number(tag);
      assert.ok(n <= head());
      const value = block(n).header;
      if (n === 18 && fault === 'duplicate') return { ...value, transactions: value.transactions.with(-1, block(2).header.transactions[0]) };
      if (n === 18 && fault === 'reorg' && batches.includes(18)) return { ...value, hash: toBeHex(999, 32) };
      return value;
    }
    if (method === 'eth_getBlockReceipts') {
      const n = Number(tag);
      batches.push(n);
      const { rows } = block(n);
      if (fault === 'partial' && n === 18) return rows.slice(1);
      return rows;
    }
    if (method === 'eth_getLogs') {
      const a = Number(tag.fromBlock), b = Number(tag.toBlock);
      assert.deepEqual(tag.address, addresses);
      assert.ok(a <= b && b - a < 4);
      for (let n = a; n <= b; n++) pages.push(n);
      return [];
    }
    assert.ok(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].includes(method), method);
    assert.ok(at === 'pending' || Number(at) <= head());
    return method === 'eth_getCode' ? '0x' : '0x0';
  }, trace);
  const rpc = (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
  const cursor = createTipDelta({ offlineBlockRpc: read });
  const scan = to => cursor({ rpc, from, to, addresses, binding, receipts: [] });
  return { trace, batches, pages, rpc, scan, inject: kind => { fault = kind; } };
}

// Six ticks/ms gives exact 25 ticks/tCU at 240 tCU/s. Charge a wave at
// dispatch, advance by max(RTT, pacing), never reset debt between chunks.
async function catchUp(phase, latency) {
  const debt = auditCU * 25, starts = [];
  let now = debt, left = 0, window = 0, peak10s = 0, rpcCount = 0, cu = 0;
  const head = () => 1 + Math.floor((now + phase * 6000) / 72000);
  const initial = head() - 1;
  const { trace: { waves }, batches, pages, rpc } = fixture(head);
  const history = { end: from, seen: new Set() };
  function advance() {
    while (starts.length < waves.length) {
      const i = starts.length, wave = waves[i];
      starts.push(now);
      window += wave.cu;
      while (now - starts[left] >= 60000) window -= waves[left++].cu;
      // Include the fluid audit tail in windows straddling the boundary.
      const tail = Math.min(auditCU, Math.max(0, Math.ceil((60000 - now + debt) / 25)));
      peak10s = Math.max(peak10s, window + tail);
      assert.ok(peak10s <= 3000, 'ROLLING_QUOTA');
      rpcCount += wave.methods.length;
      cu += wave.cu;
      now += Math.max(latency[i % latency.length] * 6, wave.cu * 25);
    }
  }
  async function poll(tag = 'latest') {
    const point = anchor(await header(rpc, tag)); // sampled at dispatch
    advance();
    return point;
  }
  let verified = from, closes = 0, chunks = 0;
  for (let round = 1; round <= maxRounds; round++) {
    const tip = await poll();
    const limit = Number(verified.number) + chunk;
    const target = Number(tip.number) > limit ? await poll(toQuantity(limit)) : tip;
    if (target.number !== verified.number) {
      await extend(rpc, binding, verified, target, [], history);
      advance();
      const blocks = Number(target.number) - 1;
      assert.equal(history.seen.size, blocks * density);
      assert.deepEqual(history.end, target);
      verified = target;
      chunks++;
    } else assert.deepEqual(target, verified, 'HEAD_REORG');
    if (target !== tip) continue;
    const current = await poll();
    if (current.number !== verified.number) continue;
    assert.deepEqual(current, verified, 'HEAD_REORG');
    closes++;
    for (const tag of [verified.number, 'pending']) {
      await actors(rpc, accounts, { nonces: zero, balances: zero }, roles, tag);
      advance();
    }
    const close = await poll();
    if (close.number !== verified.number) continue;
    assert.deepEqual(close, verified, 'CLOSE_REORG');
    if (head() !== Number(close.number)) continue; // crossed a slot during final poll
    const expected = Array.from({ length: head() - 1 }, (_, i) => i + 2);
    assert.deepEqual(batches, expected, 'RECEIPT_COVERAGE');
    assert.deepEqual(pages, expected, 'LOG_COVERAGE');
    return { phase, initial, blocks: expected.length, chunks, closes, round, peak10s, rpc: rpcCount, cu,
      catchUpMs: Math.ceil((now - debt) / 6), totalMs: Math.ceil(now / 6) };
  }
  assert.fail(`AUDIT_BACKLOG: phase=${phase} latency=${latency} verified=${verified.number} head=${head()}`);
}

test('offline moving audit model: continuous dense suffix through canonical actor close', async t => {
  assert.ok(Number.isSafeInteger(auditCU) && auditCU > 0, 'TV4_AUDIT_CU');
  const summary = {};
  for (const [profile, latency] of Object.entries(profiles)) {
    const rows = [];
    for (let phase = 0; phase < 12; phase++) rows.push(await catchUp(phase, latency));
    summary[profile] = Object.fromEntries(Object.keys(rows[0]).map(key => {
      const values = rows.map(row => row[key]);
      return [key, [Math.min(...values), Math.max(...values)]];
    }));
  }
  t.diagnostic(JSON.stringify({ model: 'quota-only initial debt + metered dense suffix; min/max by RTT', auditCU,
    source: process.env.TV4_AUDIT_CU === undefined ? 'historical reference' : 'TV4_AUDIT_CU',
    density, chunk, maxRounds, cases: 48, summary }));
});

for (const [fault, error] of [['duplicate', /DUPLICATE_TRANSACTION/], ['partial', /BLOCK_RECEIPT_COUNT/], ['reorg', /DELTA_REORG/]]) {
  test(`retained dense cursor: ${fault} rejects extension and invalidates prior progress`, async () => {
    const f = fixture(() => 18);
    await f.scan(anchor(block(17).header));
    f.inject(fault);
    const tip = anchor(block(18).header);
    await assert.rejects(f.scan(tip), error);
    f.inject(undefined);
    f.batches.length = f.pages.length = 0;
    const replay = await f.scan(tip);
    assert.equal(replay.transactions, 17 * density);
    const expected = Array.from({ length: 17 }, (_, i) => i + 2);
    assert.deepEqual(f.batches, expected);
    assert.deepEqual(f.pages, expected);
  });
}
