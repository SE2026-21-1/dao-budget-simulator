import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { lstat, open, realpath, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { accountBudget } from './sc10_inactive_adapter.mjs';
import { quantity } from './sc10_case_profile.mjs';

// The reviewed origin is public. The URL (possibly carrying a provider key)
// lives only in the owner process; no fallback URL, redirect or batch billing.
export function transport(origin, endpoint, post = fetch) {
  const url = new URL(endpoint);
  assert.ok(url.protocol === 'https:' && url.origin === origin && !url.username && !url.password && !url.hash, 'RPC_ORIGIN');
  let serial = 0;
  return async (method, params) => {
    const id = ++serial;
    const response = await post(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
    if (!response.ok) throw Object.assign(new Error('PROVIDER_HTTP'), { status: response.status });
    const row = await response.json();
    assert.ok(row?.id === id && row.jsonrpc === '2.0' && !('error' in row) && 'result' in row, 'PROVIDER_RESPONSE');
    return row.result;
  };
}

// One dedicated account and one dispatcher. The marker is durable before
// the first request. Neither a stale PID nor time since a crash clears it.
export async function openProvider(directory, request, elapsed, delay) {
  const canonical = await realpath(directory);
  assert.equal(canonical, resolve(directory), 'PROVIDER_DIRECTORY');
  const parent = await open(canonical, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  const path = join(canonical, '.option-b-provider-debt');
  let identity;
  try {
    const info = await parent.stat();
    assert.ok(info.uid === process.getuid() && !(info.mode & 0o022), 'PROVIDER_DIRECTORY');
    const marker = await open(path, 'wx', 0o600);
    try {
      identity = await marker.stat({ bigint: true });
      await marker.sync();
    } finally { await marker.close(); }
    await parent.sync();
  } finally { await parent.close(); }
  const provider = pacedProvider(request, elapsed, delay);
  return { ...provider, async close() {
    await provider.close();
    const handle = await open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try {
      const current = await lstat(path, { bigint: true });
      assert.ok(current.dev === identity.dev && current.ino === identity.ino && current.nlink === 1n, 'PROVIDER_MARKER');
      await unlink(path);
      await handle.sync();
    } finally { await handle.close(); }
  } };
}

// Charge at dispatch, release in response order. This bounds observable
// intervals; no hidden provider arrival timestamp or latency bound is assumed.
export function pacedProvider(request, clock = () => performance.now(), delay = sleep) {
  let critical = false, sending = false, draining = false, closed = false;
  let stopped = false, unresolved = false, observed = 0;
  let inFlight = 0, waiting = 0, debt = 0, newestTimestamp, changed;
  const settled = [];
  function elapsed() {
    try {
      const at = clock();
      assert.ok(Number.isFinite(at) && at >= observed, 'ACCOUNT_CLOCK');
      observed = at;
      return at;
    } catch (error) {
      unresolved = true;
      throw error;
    }
  }
  const account = accountBudget(elapsed);
  let lastResponse = observed;
  function spent() {
    const at = elapsed();
    while (settled.length && settled[0].until <= at) debt -= settled.shift().cost;
    return debt;
  }
  function available() {
    assert.ok(!closed && !stopped && !unresolved, 'ACCOUNT_QUARANTINE');
    assert.ok(!draining, 'ACCOUNT_BUSY');
  }
  const budget = Object.freeze({
    totals: account.totals, peak: account.peak,
    reserve(remaining) {
      available();
      account.reserve(remaining, spent());
    },
  });
  function nextResponse() {
    changed ??= Promise.withResolvers();
    return changed.promise;
  }
  async function waitUntil(until) {
    let at = elapsed();
    while (at < until) {
      await delay(Math.ceil(until - at));
      const next = elapsed();
      assert.ok(next > at, 'ACCOUNT_CLOCK');
      at = next;
    }
  }
  async function quarantine() {
    assert.ok(!unresolved, 'ACCOUNT_QUARANTINE');
    await waitUntil(lastResponse + 12500);
    assert.ok(!spent(), 'ACCOUNT_DEBT');
  }
  async function ready(required) {
    available();
    assert.ok(!critical && !waiting, 'ACCOUNT_BUSY');
    draining = true;
    try {
      while (inFlight) await nextResponse();
      assert.ok(!stopped && !unresolved, 'ACCOUNT_QUARANTINE');
      while (spent() + required > 1920) await waitUntil(settled[0].until);
      account.reserve(required, debt);
    } finally { draining = false; }
  }
  async function drain(now) {
    available();
    assert.ok(!critical && !inFlight && !waiting, 'ACCOUNT_BUSY');
    draining = true;
    try {
      await quarantine();
      if (!now) return;
      assert.ok(Number.isSafeInteger(newestTimestamp), 'MISSING_HEAD');
      const age = now() - newestTimestamp * 1000;
      assert.ok(age >= 0, 'FUTURE_HEAD');
      // Alignment is an optimization only. Both numbered closes still apply.
      await waitUntil(elapsed() + 12000 - age % 12000);
      critical = true;
    } finally { draining = false; }
  }
  async function issue(method, params) {
    const write = method === 'eth_sendRawTransaction';
    let cost;
    for (;;) {
      available();
      assert.ok(write || !sending, 'ACCOUNT_BUSY');
      try {
        cost = account.debit(method, critical && !write, critical ? 2400 : 1920, spent());
        break;
      } catch (error) {
        if (critical || write) {
          stopped = true;
          throw error;
        }
        if (error.message !== 'ACCOUNT_QUOTA') throw error;
        // Wait only before dispatch, never reissue a failed RPC.
        waiting++;
        try {
          if (settled.length) await waitUntil(settled[0].until);
          else await nextResponse();
        } finally { waiting--; }
      }
    }
    debt += cost;
    inFlight++;
    try {
      const value = await request(method, params, cost);
      if (method === 'eth_getBlockByNumber' && params[0] === 'latest') newestTimestamp = Number(quantity(value.timestamp));
      return value;
    } catch (error) {
      stopped = true;
      // A throttle is an observed response, not permission to retry.
      if (error?.status !== 429) unresolved = true;
      throw error;
    } finally {
      inFlight--;
      changed?.resolve();
      changed = undefined;
      lastResponse = elapsed();
      settled.push({ cost, until: lastResponse + 10500 });
    }
  }
  return {
    budget, elapsed, drain: () => drain(), align: drain,
    readyForPrepare: () => ready(1920),
    // estimateOffer: gas price, pending header, estimate, pending header.
    readyForQuote: () => ready(80),
    async close() {
      assert.ok(!closed && !draining, 'ACCOUNT_BUSY');
      closed = true;
      while (inFlight) await nextResponse();
      await quarantine();
    },
    rpc(method, params = []) {
      assert.ok(method.startsWith('eth_') && method !== 'eth_sendRawTransaction', 'READ_ONLY');
      if (method === 'eth_call') {
        const tag = params[1];
        if (typeof tag === 'object') assert.ok(tag?.requireCanonical === true && /^0x[0-9a-f]{64}$/.test(tag.blockHash));
        else quantity(tag);
      }
      return issue(method, params);
    },
    async send(method, params) {
      assert.ok(critical && !sending && !inFlight && method === 'eth_sendRawTransaction', 'DISPATCH_DENIED');
      sending = true;
      const hash = await issue(method, params);
      critical = false;
      sending = false;
      return hash;
    },
  };
}
