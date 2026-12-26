import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { executeFundingSegment, reconcileFundingCampaign } from '../scripts/sc10_case_execution.mjs';
import { ROLES } from '../scripts/sc10_case_profile.mjs';
import { fundingFixture, cap } from './helpers/sc10-funding-synthetic.mjs';
import { createRpc } from '../scripts/governance_local.mjs';

const turn = () => new Promise(resolve => setImmediate(resolve));
const independent = method => ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].includes(method);
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function zeroCapabilities(c) {
  assert.equal(c.saved.loads, 0); assert.equal(c.saved.signs, 0); assert.equal(c.saved.sends, 0);
  assert.equal(c.saved.rpc.includes('eth_sendRawTransaction'), false);
}
function creationRequests(c) {
  return c.profile.creates.flatMap(({ address }) => ['latest', 'pending'].flatMap(tag =>
    ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].map(method => [method, [address, tag]])));
}
function actorRequests(c) {
  return ROLES.flatMap(role => ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].flatMap(method =>
    ['latest', 'pending'].map(tag => [method, [c.accounts[role], tag]])));
}
// Fake polling time is independent of each fixture's authority clock.
beforeEach(t => {
  let pollingTime = Date.parse('2026-12-05T10:00:00.000Z');
  t.mock.method(Date, 'now', () => pollingTime++);
});

test('empty-prefix reconciliation performs exact fresh 30/54/30/54/30 groups with bounded reverse singleton completions', async () => {
  const c = fundingFixture(), calls = [], pending = [], boundaries = new Set([0, 1, 2, 32, 86, 116, 170]);
  let active = 0, peak = 0, scheduled = false;
  const rpc = (method, params = []) => {
    if (boundaries.has(calls.length)) assert.equal(active, 0, `group boundary ${calls.length}`);
    calls.push([method, [...params]]); peak = Math.max(peak, ++active);
    return new Promise((resolve, reject) => {
      pending.push({ method, params, resolve, reject });
      if (scheduled) return;
      scheduled = true;
      setImmediate(async () => {
        scheduled = false;
        for (const request of pending.splice(0).reverse()) {
          try { const value = await c.options.rpc(request.method, request.params); active--; request.resolve(value); }
          catch (error) { active--; request.reject(error); }
        }
      });
    });
  };
  const proof = await reconcileFundingCampaign({ ...c.options, rpc });
  assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode);
  assert.equal(proof.confirmedPrefix, 0); assert.equal(proof.canSign, false); assert.equal(proof.canSend, false);
  assert.deepEqual(calls.slice(0, 2), [['eth_chainId', []], ['eth_getBlockByNumber', ['0x0', false]]]);
  let offset = 2;
  for (const expected of [creationRequests(c), actorRequests(c), creationRequests(c), actorRequests(c), creationRequests(c)]) {
    const observed = calls.slice(offset, offset + expected.length);
    // Disjoint addresses may interleave; no observation is omitted, duplicated or moved across passes.
    const sorted = rows => rows.map(row => JSON.stringify(row)).sort();
    assert.deepEqual(sorted(observed), sorted(expected));
    for (const address of new Set(expected.map(([, params]) => params[0]))) {
      assert.deepEqual(observed.filter(([, params]) => params[0] === address),
        expected.filter(([, params]) => params[0] === address));
    }
    offset += expected.length;
  }
  assert.equal(calls.length, 200); assert.equal(peak, 4); assert.equal(active, 0);
  assert.deepEqual(Object.keys(proof.initialBalancesWei), ROLES);
  assert.deepEqual(Object.keys(proof.proof.balancesWei), ROLES);
  assert.equal(c.state.claims, 0); assert.equal(c.saved.attempts.length, 0); zeroCapabilities(c);
});

for (const collisionPass of [2, 3]) test(`creation pass ${collisionPass} is observed afresh rather than reused`, async () => {
  const c = fundingFixture(), first = c.profile.creates[0].address;
  let pass = 0;
  const rpc = async (method, params = []) => {
    if (method === 'eth_getCode' && params[0] === first && params[1] === 'latest') pass++;
    if (pass === collisionPass && method === 'eth_getCode' && params[0] === first) return '0x01';
    return c.options.rpc(method, params);
  };
  const result = await reconcileFundingCampaign({ ...c.options, rpc });
  assert.equal(result.status, 'BLOCKED'); assert.equal(result.errorCode, 'CREATE_ADDRESS_COLLISION');
  assert.equal(pass, collisionPass); assert.equal(c.state.claims, 0); zeroCapabilities(c);
});

for (const target of ['actor', 'creation']) for (const method of ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']) {
  for (const invalid of [undefined, null, [], {}, '0x00']) test(`${target} ${method} rejects ${JSON.stringify(invalid)} before private capability`, async () => {
    const c = fundingFixture(), grant = await c.grant(), original = grant.rpc;
    const address = target === 'actor' ? c.accounts.outsider : c.profile.creates[0].address;
    grant.rpc = async (name, params = []) => name === method && params[0] === address ? invalid : original(name, params);
    await assert.rejects(executeFundingSegment(grant), {
      code: method === 'eth_getCode' ? target === 'actor' ? 'ACTOR_CODE_DRIFT' : 'CREATE_ADDRESS_COLLISION' : 'NONCANONICAL_RPC_QUANTITY',
    });
    assert.equal(c.state.claims, 0); zeroCapabilities(c);
  });
}

for (const tag of ['latest', 'pending']) for (const method of ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']) {
  test(`creation collision ${method}/${tag} remains fatal`, async () => {
    const c = fundingFixture(), grant = await c.grant(), original = grant.rpc;
    grant.rpc = async (name, params = []) => name === method && params[0] === c.profile.creates.at(-1).address && params[1] === tag
      ? method === 'eth_getCode' ? '0x01' : '0x1' : original(name, params);
    await assert.rejects(executeFundingSegment(grant), { code: 'CREATE_ADDRESS_COLLISION' });
    assert.equal(c.state.claims, 0); zeroCapabilities(c);
  });
}

for (const [method, tag, role, value, code] of [
  ['eth_getCode', 'latest', 'outsider', '0x01', 'ACTOR_CODE_DRIFT'],
  ['eth_getCode', 'pending', 'outsider', '0x01', 'ACTOR_CODE_DRIFT'],
  ['eth_getTransactionCount', 'latest', 'outsider', '0x999', 'ACTOR_NONCE_DRIFT'],
  ['eth_getTransactionCount', 'pending', 'outsider', '0x999', 'ACTOR_NONCE_DRIFT'],
  ['eth_getBalance', 'pending', 'outsider', '0x1', 'PENDING_BALANCE_DRIFT'],
  ['eth_getBalance', null, 'outsider', '0x1', 'INITIAL_ACTOR_BALANCE_DRIFT'],
  ['eth_getBalance', null, 'deployer', '0x0', 'INSUFFICIENT_PRESERVED_RESERVE'],
]) test(`actor validation preserves ${code}/${tag ?? 'both'}`, async () => {
  const c = fundingFixture(), grant = await c.grant(), original = grant.rpc;
  grant.rpc = async (name, params = []) => name === method && params[0] === c.accounts[role] && (!tag || params[1] === tag)
    ? value : original(name, params);
  await assert.rejects(executeFundingSegment(grant), { code });
  assert.equal(c.state.claims, 0); zeroCapabilities(c);
});

for (const drift of ['expiry-at-persist', 'balance-state-at-persist', 'expiry-during-read', 'nonce-during-read', 'balance-during-read',
  'code-during-read', 'creation-during-read', 'anchor-during-read', 'quote', 'gas']) {
  test(`post-LOADING_SIGNER ${drift} fails after durable persistence with zero private/sign/send`, async () => {
    const c = fundingFixture(), grant = await c.grant(), original = grant.rpc;
    let armed = false, injected = false, afterPersistReads = 0;
    c.saved.onAttempt = async value => {
      if (value.phase !== 'LOADING_SIGNER' || armed) return;
      armed = true; await turn();
      if (drift === 'expiry-at-persist') c.saved.now += 300000;
      if (drift === 'quote') c.saved.quote = cap + 1n;
      if (drift === 'balance-state-at-persist') c.balances.outsider = '1';
    };
    grant.rpc = async (method, params = []) => {
      if (armed) afterPersistReads++;
      if (armed && !injected) {
        const actor = params[0] === c.accounts.outsider;
        const trigger = drift === 'anchor-during-read' ? method === 'eth_getBlockByNumber' && params[0] === '0xa'
          : drift === 'gas' ? method === 'eth_estimateGas'
            : drift === 'creation-during-read' ? method === 'eth_getCode' && params[0] === c.profile.creates[0].address
              : actor && method === (drift === 'nonce-during-read' ? 'eth_getTransactionCount'
                : drift === 'code-during-read' ? 'eth_getCode' : 'eth_getBalance') && params[1] === 'pending';
        if (trigger) {
          injected = true; await turn();
          if (drift === 'expiry-during-read') c.saved.now += 300000;
          if (drift === 'nonce-during-read') return '0x999';
          if (drift === 'balance-during-read') return '0x1';
          if (['code-during-read', 'creation-during-read'].includes(drift)) return '0x01';
          if (drift === 'anchor-during-read') return { number: '0xa', hash: '0x' + 'dd'.repeat(32) };
          if (drift === 'gas') return '0xffffffff';
        }
      }
      return original(method, params);
    };
    const codes = { 'expiry-at-persist': 'AUTHORITY_EXPIRED_OR_FUTURE', 'expiry-during-read': 'AUTHORITY_EXPIRED_OR_FUTURE',
      'nonce-during-read': 'ACTOR_NONCE_DRIFT', 'balance-during-read': 'PENDING_BALANCE_DRIFT',
      'code-during-read': 'ACTOR_CODE_DRIFT', 'creation-during-read': 'CREATE_ADDRESS_COLLISION',
      'anchor-during-read': 'ANCHOR_NOT_CANONICAL', 'balance-state-at-persist': 'ACTOR_BALANCE_DRIFT',
      quote: 'FEE_CAP_EXCEEDED', gas: 'GAS_HEADROOM_EXCEEDED' };
    let failure;
    await assert.rejects(executeFundingSegment(grant), error => { failure = error; return error.code === codes[drift]; });
    assert.equal(armed, true); assert.equal(c.state.claims, 1); assert.equal(c.state.finishes, 1);
    assert.equal(afterPersistReads === 0, drift === 'expiry-at-persist');
    if (drift.endsWith('during-read') || drift === 'gas') assert.equal(injected, true);
    assert.equal(failure.failureEvidence.phase, 'LOADING_SIGNER');
    assert.equal(failure.failureEvidence.signerLoadAttempted, true);
    assert.equal(failure.failureEvidence.signAttempted, false); assert.equal(failure.failureEvidence.submitAttempted, false);
    assert.equal(JSON.parse(c.entries[0].journalBytes).status, 'FAIL_STOP'); zeroCapabilities(c);
  });
}

test('a failed post-persist group drains started RPCs before durable failure and never dispatches queued reads', async () => {
  const c = fundingFixture(), grant = await c.grant(), original = grant.rpc, ready = deferred(), pending = [];
  let armed = false, active = 0, settled = false;
  c.saved.onAttempt = value => { if (value.phase === 'LOADING_SIGNER') armed = true; };
  grant.rpc = async (method, params = []) => {
    if (armed && independent(method)) {
      const done = deferred(); pending.push(done); active++;
      if (pending.length === 4) ready.resolve();
      try { await done.promise; return await original(method, params); } finally { active--; }
    }
    return original(method, params);
  };
  const failure = Object.assign(new Error('synthetic timeout'), { code: 'ETIMEDOUT' });
  const result = executeFundingSegment(grant).then(() => { settled = true; assert.fail('gate must reject'); }, error => {
    settled = true; assert.equal(error.code, 'CASE_OPERATION_FAILED');
  });
  await ready.promise; pending[1].reject(failure); await turn();
  assert.equal(pending.length, 4); assert.equal(active, 3); assert.equal(settled, false);
  assert.equal(c.state.finishes, 0); assert.equal(c.saved.journals.at(-1).status, 'RESERVED_BEFORE_SIGNER');
  for (const index of [3, 2, 0]) pending[index].resolve();
  await result;
  assert.equal(active, 0); assert.equal(pending.length, 4); assert.equal(c.state.finishes, 1); zeroCapabilities(c);
});

test('successful synthetic funding retains fee, per-identity receipt and private/durable ordering around independent groups', async t => {
  // This is a source-order/barrier test, not a real-time receipt watchdog test.
  // Keep setImmediate completions real; isolate only the receipt watchdog as in
  // the remaining-path structural cases. The authority clock is unchanged.
  t.mock.method(performance, 'now', () => 0);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const c = fundingFixture(), grant = await c.grant(), original = grant.rpc, events = [];
  let active = 0, peak = 0, receiptActive = 0;
  grant.rpc = async (method, params = []) => {
    const receiptRead = ['eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_blockNumber'].includes(method)
      || (method === 'eth_getBlockByNumber' && params[0] === '0xc');
    if (!independent(method) || !['latest', 'pending'].includes(params[1]))
      assert.equal(active, receiptRead ? receiptActive : 0, method);
    else assert.equal(receiptActive, 0, 'actor/CREATE pass crossed a receipt barrier');
    events.push({ kind: 'rpc', method, params }); peak = Math.max(peak, ++active);
    if (receiptRead) receiptActive++;
    try { await turn(); return await original(method, params); }
    finally { active--; if (receiptRead) receiptActive--; }
  };
  c.saved.onAttempt = value => events.push({ kind: 'attempt', phase: value.phase });
  c.saved.onJournal = value => events.push({ kind: 'journal', status: value.records.at(-1)?.status ?? value.status });
  const load = grant.loadSigner;
  grant.loadSigner = async context => { events.push({ kind: 'load' }); return load(context); };
  const result = await executeFundingSegment(grant);
  assert.equal(result.status, 'SEGMENT_K2'); assert.equal(result.confirmedPrefix, 2);
  assert.equal(c.saved.loads, 1); assert.equal(c.saved.signs, 2); assert.equal(c.saved.sends, 2);
  assert.equal(peak, 4); assert.equal(active, 0);
  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    if (event.method === 'eth_gasPrice') {
      assert.equal(events[index + 1].method, 'eth_getBlockByNumber');
      assert.deepEqual(events[index + 1].params, ['pending', false]);
    }
    if (event.method === 'eth_sendRawTransaction') {
      const prior = events.slice(0, index);
      assert.equal(prior.findLast(item => item.kind === 'journal').status, 'SIGNED');
      assert.equal(prior.findLast(item => item.kind === 'attempt').phase, 'SUBMISSION_GATE');
    }
  }
  const loadIndex = events.findIndex(event => event.kind === 'load');
  const loadingIndex = events.findIndex(event => event.phase === 'LOADING_SIGNER');
  assert.ok(loadIndex > loadingIndex);
  assert.equal(events.slice(loadingIndex + 1, loadIndex).filter(event => event.method === 'eth_getCode').length, 38);
  assert.equal(c.state.finishes, 1);
});

for (const fault of ['expiry', 'anchored-balance']) test(`awaited preclaim ${fault} failure creates no claim or private capability`, async () => {
  const c = fundingFixture(), grant = await c.grant(), original = grant.rpc;
  let injected = false;
  grant.rpc = async (method, params = []) => {
    const match = fault === 'expiry' ? method === 'eth_getBalance' && params[0] === c.accounts.outsider && params[1] === 'pending'
      : method === 'eth_getBalance' && params[0] === c.accounts.deployer && params[1] === '0xa';
    if (!injected && match) {
      injected = true; await turn();
      if (fault === 'expiry') c.saved.now += 300000;
      else return '0x0';
    }
    return original(method, params);
  };
  await assert.rejects(executeFundingSegment(grant), {
    code: fault === 'expiry' ? 'AUTHORITY_EXPIRED_OR_FUTURE' : 'ANCHORED_DEPLOYER_BALANCE_DRIFT',
  });
  assert.equal(injected, true); assert.equal(c.state.claims, 0);
  assert.equal(c.saved.attempts.length, 0); assert.equal(c.saved.journals.length, 0); zeroCapabilities(c);
});

for (const shape of ['batch-reordered', 'batch-missing', 'batch-duplicate', 'wrong-id', 'missing-id',
  'missing-result', 'rpc-error', 'timeout']) test(`unchanged singleton transport ${shape} fails the post-persist gate closed`, async t => {
  const c = fundingFixture(), grant = await c.grant(), calls = [];
  let armed = false, faults = 0;
  c.saved.onAttempt = value => { if (value.phase === 'LOADING_SIGNER') armed = true; };
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const request = JSON.parse(options.body); calls.push(request);
    assert.equal(Array.isArray(request), false);
    assert.ok(options.signal instanceof AbortSignal);
    let payload = { jsonrpc: '2.0', id: request.id, result: await c.options.rpc(request.method, request.params) };
    if (armed && request.method === 'eth_getTransactionCount'
      && request.params[0] === c.accounts.outsider && request.params[1] === 'latest') {
      faults++;
      if (shape === 'batch-reordered') payload = [{ ...payload, id: request.id + 1 }, payload];
      if (shape === 'batch-missing') payload = [];
      if (shape === 'batch-duplicate') payload = [payload, payload];
      if (shape === 'wrong-id') payload.id++;
      if (shape === 'missing-id') delete payload.id;
      if (shape === 'missing-result') delete payload.result;
      if (shape === 'rpc-error') payload.error = { code: -32000, message: 'synthetic failure' };
      if (shape === 'timeout') throw new DOMException('synthetic transport timeout', 'TimeoutError');
    }
    return { ok: true, json: async () => payload };
  });
  grant.rpc = createRpc('http://127.0.0.1:1/');
  await assert.rejects(executeFundingSegment(grant), error => {
    assert.equal(error.code, 'CASE_OPERATION_FAILED');
    assert.equal(error.failureEvidence.phase, 'LOADING_SIGNER');
    assert.equal(error.failureEvidence.signerLoadAttempted, true);
    assert.equal(error.failureEvidence.signAttempted, false);
    assert.equal(error.failureEvidence.submitAttempted, false);
    return true;
  });
  assert.equal(faults, 1);
  assert.deepEqual(calls.map(call => call.id), Array.from({ length: calls.length }, (_, index) => index + 1));
  assert.equal(c.state.claims, 1); assert.equal(c.state.finishes, 1); zeroCapabilities(c);
});
