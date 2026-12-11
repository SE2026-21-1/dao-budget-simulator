import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeFundingSegment, reconcileFundingCampaign } from '../scripts/sc10_case_execution.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';

const turn = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
beforeEach(t => { let now = Date.parse('2026-12-05T10:00:00Z'); t.mock.method(Date, 'now', () => now++); });
async function retained(prefix = 6) {
  const c = fundingFixture(2);
  while (c.saved.sends < prefix) await executeFundingSegment(await c.grant());
  return c;
}

// Per-identity RPC ordering stays serial, although different second-pass identities
// complete in reverse order. No speculative history/tail classification is pooled.
test('whole-prefix barrier, max4 reverse completion and ordered public records preserve every receipt observation', async () => {
  const c = await retained(), hashes = [...c.transactions.keys()], original = c.options.rpc;
  const visits = new Map(), methods = new Map(hashes.map(hash => [hash, []])), pending = [], completed = [], classified = new Set();
  let firstHash, active = 0, maximum = 0;
  const proofPromise = reconcileFundingCampaign({ ...c.options, rpc: async (method, params = []) => {
    if (method === 'eth_getTransactionByHash') {
      const hash = params[0], visit = (visits.get(hash) ?? 0) + 1; visits.set(hash, visit);
      if (visit === 1) firstHash = hash;
      if (visit === 2) {
        assert.equal(classified.size, 6, 'second pass crossed the first-pass K2 barrier');
        const done = deferred(); pending.push({ hash, done }); active++; maximum = Math.max(maximum, active);
        await done.promise; active--; completed.push(hash);
      }
    }
    if (['eth_getTransactionByHash', 'eth_getTransactionReceipt'].includes(method)) methods.get(params[0])?.push(method);
    const value = await original(method, params);
    if (method === 'eth_blockNumber' && firstHash) { classified.add(firstHash); firstHash = undefined; }
    return value;
  } });
  // Finite turn budget, no dependency on host-speed sleeps.
  for (let turns = 0; pending.length < 4 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 4);
  for (const item of pending.splice(0).reverse()) { item.done.resolve(); await turn(); }
  for (let turns = 0; pending.length < 2 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 2);
  for (const item of pending.splice(0).reverse()) item.done.resolve();
  const proof = await proofPromise;
  assert.equal(proof.status, 'COMPLETE_K2', proof.errorCode); assert.equal(maximum, 4);
  assert.deepEqual(completed.slice(0, 4), hashes.slice(0, 4).reverse());
  assert.deepEqual(proof.records.map(record => record.transactionHash), hashes);
  for (const hash of hashes) assert.deepEqual(methods.get(hash), [
    'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getTransactionReceipt',
    'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getTransactionReceipt']);
  assert.equal(proof.canSign, false); assert.equal(proof.canSend, false); assert.equal(c.saved.signs, 6); assert.equal(c.saved.sends, 6);
});

for (const fault of ['missing', 'wrong-receipt', 'receipt-drift', 'reorg']) test(`second-pass ${fault} cannot hide behind the first successful observation`, async () => {
  const c = await retained(2), original = c.options.rpc, hash = [...c.transactions.keys()][0];
  let visits = 0, receiptReads = 0, second = false;
  const result = await reconcileFundingCampaign({ ...c.options, rpc: async (method, params = []) => {
    if (method === 'eth_getTransactionByHash' && params[0] === hash) second = ++visits === 2;
    const value = await original(method, params);
    if (second && method === 'eth_getTransactionReceipt' && params[0] === hash) {
      receiptReads++;
      if (fault === 'missing') return null;
      if (fault === 'wrong-receipt') return { ...value, transactionHash: '0x' + '12'.repeat(32) };
      if (fault === 'receipt-drift' && receiptReads === 2) return { ...value, cumulativeGasUsed: '0x1' };
    }
    if (second && fault === 'reorg' && method === 'eth_getBlockByNumber' && params[0] === '0xc')
      return { ...value, hash: '0x' + '12'.repeat(32) };
    return value;
  } });
  assert.equal(result.status, 'BLOCKED'); assert.equal(result.canSign, false); assert.equal(result.canSend, false);
  assert.equal(c.saved.loads, 1); assert.equal(c.saved.signs, 2); assert.equal(c.saved.sends, 2);
});

test('failed second-pass worker stops queued identities and drains started proofs before readonly failure returns', async () => {
  const c = await retained(), original = c.options.rpc, visits = new Map(), pending = [];
  let settled = false;
  const result = reconcileFundingCampaign({ ...c.options, rpc: async (method, params = []) => {
    if (method === 'eth_getTransactionByHash') {
      const visit = (visits.get(params[0]) ?? 0) + 1; visits.set(params[0], visit);
      if (visit === 2) { const done = deferred(); pending.push(done); await done.promise; }
    }
    return original(method, params);
  } }).then(value => { settled = true; return value; });
  for (let turns = 0; pending.length < 4 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 4); pending[0].reject(new Error('synthetic proof failure')); await turn();
  assert.equal(settled, false);
  for (const item of pending.slice(1)) item.resolve();
  assert.equal((await result).status, 'BLOCKED');
  assert.equal([...visits.values()].filter(value => value === 2).length, 4, 'queued fifth/sixth identity started after failure');
});

test('post-persistence prefix failure drains proof RPCs before failure journal and never enters new private capability', async () => {
  const c = await retained(4), grant = await c.grant(), original = grant.rpc;
  const visits = new Map(), pending = []; let armed = false, failurePersisted = false, settled = false;
  c.saved.onAttempt = value => { if (value.phase === 'LOADING_SIGNER') { armed = true; visits.clear(); } };
  c.saved.onJournal = value => { if (value.status === 'FAIL_STOP') { assert(pending.every(item => item.settled)); failurePersisted = true; } };
  grant.rpc = async (method, params = []) => {
    if (armed && method === 'eth_getTransactionByHash') {
      const visit = (visits.get(params[0]) ?? 0) + 1; visits.set(params[0], visit);
      if (visit === 2) {
        const done = deferred(), item = { done, settled: false }; pending.push(item);
        try { await done.promise; } finally { item.settled = true; }
      }
    }
    return original(method, params);
  };
  const run = executeFundingSegment(grant).then(() => assert.fail('proof failure must block execution'), error => { settled = true; return error; });
  for (let turns = 0; pending.length < 4 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 4); pending[0].done.reject(new Error('synthetic post-persist proof failure')); await turn();
  assert.equal(settled, false); assert.equal(failurePersisted, false);
  for (const item of pending.slice(1)) item.done.resolve();
  const error = await run;
  assert.equal(error.code, 'CASE_OPERATION_FAILED'); assert.equal(failurePersisted, true);
  assert.equal(c.saved.loads, 2); assert.equal(c.saved.signs, 4); assert.equal(c.saved.sends, 4);
  assert.equal(c.saved.journals.at(-1).status, 'FAIL_STOP'); assert.equal(c.state.active, false);
});
