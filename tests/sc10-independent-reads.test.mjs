import test from 'node:test';
import assert from 'node:assert/strict';
import { readBootstrapActors, readIndependent } from '../scripts/sc10_independent_reads.mjs';
import { createRpc } from '../scripts/governance_local.mjs';
import { readonlyRpc } from '../scripts/sc10_case_cli.mjs';

test('numbered calls correlate by id only inside one batch, never across passes or pending reads', async t => {
  const posts = [];
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const requests = JSON.parse(body);
    posts.push(requests);
    const reply = ({ id, params }) => ({ jsonrpc: '2.0', id, result: params[0].data });
    return Response.json(Array.isArray(requests) ? requests.reverse().map(reply) : reply(requests));
  });
  const rpc = readonlyRpc(), call = (data, block = '0x1') => rpc('eth_call', [{ data }, block]);
  assert.deepEqual(await Promise.all([call('0xaa'), call('0xbb'), call('0xaa')]), ['0xaa', '0xbb', '0xaa']);
  await call('0xaa');
  await Promise.all([call('0xaa', 'pending'), call('0xaa', 'pending'), call('0xaa', 'latest')]);
  assert.deepEqual(posts.map(p => Array.isArray(p) ? p.length : p.params[1]), [2, 1, 'pending', 'pending', 'latest']);
  assert.throws(() => rpc('eth_sendRawTransaction', []), /READ_ONLY_METHOD_DENIED/);
});

test('same-turn numbered duplicates across the eighth slot share only their own snapshot', async t => {
  const posts = [], barrier = deferred();
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const batch = JSON.parse(body);
    posts.push(batch);
    const pass = posts.length;
    if (pass === 1) await barrier.promise;
    return Response.json(batch.map(({ id }) => ({ jsonrpc: '2.0', id, result: `0x0${pass}` })));
  });
  const rpc = readonlyRpc();
  const call = (i, block = '0x1') => rpc('eth_call', [{ data: `0x0${i}` }, block]);
  const first = Promise.all([...Array.from({ length: 8 }, (_, i) => call(i)), call(0), call(0, '0x2')]);
  await turn();
  assert.equal(await call(0), '0x03');
  barrier.resolve();
  assert.deepEqual(await first, [...Array(9).fill('0x01'), '0x02']);
  assert.deepEqual(posts.map(batch => batch.length), [8, 1, 1]);
});

for (const fault of ['duplicate', 'missing', 'wrong-id', 'error', 'timeout', 'interrupted', '502']) {
  test(`batch ${fault} rejects every consumer without retry`, async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async (_, { body }) => {
      if (fault === 'timeout') throw new DOMException('timeout', 'TimeoutError');
      if (fault === 'interrupted') throw new TypeError('disconnected');
      if (fault === '502') return new Response(null, { status: 502 });
      const rows = JSON.parse(body).map(({ id }) => ({ id, jsonrpc: '2.0', result: '0x01' }));
      if (fault === 'duplicate') rows[1].id = rows[0].id;
      if (fault === 'missing') rows.pop();
      if (fault === 'wrong-id') rows[1].id = -1;
      if (fault === 'error') rows[1].error = { code: -1 };
      return Response.json(rows);
    });
    const rpc = readonlyRpc();
    const results = await Promise.allSettled(['0xaa', '0xbb'].map(data => rpc('eth_call', [{ data }, '0x2'])));
    assert.deepEqual(results.map(r => r.status), ['rejected', 'rejected']);
    assert.equal(fetch.mock.callCount(), 1);
  });
}

const turn = () => new Promise(resolve => setImmediate(resolve));
const requests = count => Array.from({ length: count }, (_, index) =>
  ['eth_getBalance', [`account-${index}`, 'latest']]);
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('bootstrap reads preserve H/latest/pending per actor without opening arbitrary historical reads', async () => {
  const tags = ['0x2a', 'latest', 'pending'];
  const expected = ['eth_getTransactionCount', 'eth_getCode'].flatMap(method => tags.map(tag => `${method}:${tag}`));
  const seen = new Map();
  const rpc = async (method, [actor, tag]) => {
    const calls = seen.get(actor) ?? [];
    calls.push(`${method}:${tag}`);
    seen.set(actor, calls);
    if (actor === 'first') await turn();
    return `${actor}:${method}:${tag}`;
  };
  for (const tag of ['latest', '0x00', '0xA', undefined, 42])
    await assert.rejects(readBootstrapActors(rpc, ['first'], tag), /INVALID_CONFIRMED_BLOCK/);
  await assert.rejects(readIndependent(rpc, [['eth_getCode', ['first', '0x2a']]]), TypeError);
  assert.equal(seen.size, 0);
  const actors = ['first', 'second', 'third', 'fourth', 'last'];
  assert.deepEqual(await readBootstrapActors(rpc, actors, '0x2a'),
    actors.flatMap(actor => expected.map(call => `${actor}:${call}`)));
  for (const actor of actors) assert.deepEqual(seen.get(actor), expected);
});

test('fixed four singleton workers preserve input order under reverse completions', async () => {
  const pending = [], calls = [];
  let active = 0, peak = 0;
  const result = readIndependent(async (method, params) => {
    const index = calls.length, done = deferred();
    calls.push([method, params]); pending[index] = done;
    peak = Math.max(peak, ++active);
    try { return await done.promise; } finally { active--; }
  }, requests(11));
  assert.equal(calls.length, 4);
  for (const batch of [[3, 2, 1, 0], [7, 6, 5, 4], [10, 9, 8]]) {
    for (const index of batch) pending[index].resolve(`result-${index}`);
    await turn();
  }
  assert.deepEqual(await result, Array.from({ length: 11 }, (_, index) => `result-${index}`));
  assert.deepEqual(calls, requests(11));
  assert.equal(peak, 4); assert.equal(active, 0);
  assert.deepEqual(await readIndependent(() => { throw new Error('empty dispatch'); }, []), []);
});

test('all descriptors are owned before first dispatch and RPC receives immutable params', async () => {
  const input = requests(9), original = structuredClone(input), observed = [];
  const result = await readIndependent(async (method, params) => {
    if (!observed.length) {
      input[8][0] = 'eth_sendRawTransaction'; input[8][1][0] = 'changed';
      input[7] = ['personal_unlockAccount', []]; input.length = 1;
    }
    assert.equal(Object.isFrozen(params), true);
    assert.throws(() => { params[0] = 'mutated'; }, TypeError);
    assert.throws(() => params.push('extra'), TypeError);
    observed.push([method, [...params]]);
    await turn(); return params[0];
  }, input);
  assert.deepEqual(observed, original);
  assert.deepEqual(result, original.map(([, params]) => params[0]));
});

test('invalid or mutating descriptors anywhere reject before any RPC starts', async () => {
  const invalid = [null, {}, [], ['eth_sendRawTransaction', ['raw', 'latest']],
    ['eth_estimateGas', ['from', 'pending']], ['eth_chainId', []], ['personal_unlockAccount', []],
    ['eth_getBalance', []], ['eth_getBalance', ['a', {}]], ['eth_getCode', ['a', 'latest'], 'extra']];
  for (const descriptor of invalid) {
    let calls = 0;
    await assert.rejects(readIndependent(() => { calls++; }, [...requests(5), descriptor]), TypeError);
    assert.equal(calls, 0);
  }
  await assert.rejects(readIndependent(null, []), TypeError);
  await assert.rejects(readIndependent(() => {}, {}), TypeError);
  await assert.rejects(readIndependent(() => {}, new Array(2)), TypeError);
});

for (const code of ['SYNTHETIC_RPC_FAILURE', 'ETIMEDOUT']) test(`${code} stops queued reads, drains all started reads and never retries`, async () => {
  const pending = [], failure = Object.assign(new Error(code), { code });
  let calls = 0, settled = false;
  const result = readIndependent(() => { calls++; const done = deferred(); pending.push(done); return done.promise; }, requests(20));
  const observed = result.then(() => { settled = true; }, error => { settled = true; assert.equal(error, failure); });
  assert.equal(calls, 4);
  pending[1].reject(failure); await turn();
  assert.equal(settled, false); assert.equal(calls, 4);
  pending[0].resolve('0x0'); pending[2].reject(new Error('secondary failure')); await turn();
  assert.equal(settled, false); assert.equal(calls, 4);
  pending[3].resolve('0x0'); await observed;
  assert.equal(settled, true); assert.equal(calls, 4);
});

test('synchronous throws and even undefined rejection are failures, not missing successes', async () => {
  let calls = 0;
  await assert.rejects(readIndependent(() => { calls++; throw new Error('sync'); }, requests(10)), /sync/);
  assert.equal(calls, 1);
  const result = await readIndependent(() => Promise.reject(undefined), requests(10)).then(
    () => ({ passed: true }), error => ({ passed: false, error }));
  assert.deepEqual(result, { passed: false, error: undefined });
});

test('existing transport keeps singleton IDs and rejects batch-shaped, missing, duplicate and mismatched responses without fallback', async t => {
  let shape, calls = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body); calls.push(body);
    assert.equal(Array.isArray(body), false);
    assert.ok(options.signal instanceof AbortSignal);
    const payload = { jsonrpc: '2.0', id: body.id, result: body.params[0] };
    return { ok: true, json: async () => shape(payload) };
  });
  const rpc = createRpc('http://127.0.0.1:1/');
  shape = payload => payload;
  assert.deepEqual(await readIndependent(rpc, requests(8)), requests(8).map(([, params]) => params[0]));
  assert.deepEqual(calls.map(call => call.id), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const invalid of [payload => [payload], payload => [payload, payload],
    payload => [{ ...payload, id: payload.id + 1 }, payload], () => [],
    ({ result, ...payload }) => payload, payload => ({ ...payload, id: payload.id + 1 }),
    payload => ({ ...payload, error: { code: -32000, message: 'synthetic rejection' } })]) {
    shape = invalid; calls = [];
    await assert.rejects(readIndependent(rpc, requests(8)));
    assert.equal(calls.length, 4);
  }
});
