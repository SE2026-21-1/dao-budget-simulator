import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { accountBudget } from './sc10_inactive_adapter.mjs';
import { numberedRead } from '../tests/helpers/sc10-b-rpc.mjs';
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

// Dedicated account only. Charge before transport, retain debt until 10.5s
// AFTER response (an upper bound on arrival). A timeout poisons this run.
export function pacedProvider(request, elapsed = () => performance.now(), delay = sleep) {
  const budget = accountBudget(elapsed);
  let critical = false, poisoned = false, sending = false, lastResponse = elapsed();
  let inFlight = 0, newestTimestamp;
  const outstanding = new Set();
  const spent = () => {
    let total = 0;
    for (const item of outstanding) {
      if (item.end + 10500 <= elapsed()) outstanding.delete(item);
      else total += item.cost;
    }
    return total;
  };
  async function drain() {
    assert.ok(!critical && !inFlight && !poisoned, 'ACCOUNT_BUSY');
    await delay(Math.max(0, Math.ceil(lastResponse + 12500 - elapsed())));
    assert.ok(!inFlight && !spent() && !poisoned, 'ACCOUNT_DEBT');
  }
  async function issue(method, params) {
    const write = method === 'eth_sendRawTransaction';
    let cost;
    for (;;) {
      assert.ok(!poisoned, 'ACCOUNT_QUARANTINE');
      try {
        // Use the stricter of the send-time and response-time windows.
        cost = budget.debit(method, critical && !write, 1920, spent());
        break;
      } catch (error) {
        if (critical || write || error.message !== 'ACCOUNT_QUOTA') throw error;
        const end = Math.min(...Array.from(outstanding, item => item.end));
        await delay(Number.isFinite(end) ? Math.max(1, Math.ceil(end + 10500 - elapsed())) : 50);
      }
    }
    const item = { end: Infinity, cost };
    outstanding.add(item);
    inFlight++;
    try {
      const value = await request(method, params, cost);
      if (method === 'eth_getBlockByNumber' && params[0] === 'latest') newestTimestamp = Number(quantity(value.timestamp));
      return value;
    } catch (error) {
      if (error.status !== 429) poisoned = true;
      throw error;
    } finally {
      inFlight--;
      lastResponse = item.end = elapsed();
    }
  }
  return {
    budget, drain, elapsed,
    async align(now) {
      await drain();
      assert.ok(Number.isSafeInteger(newestTimestamp), 'MISSING_HEAD');
      const age = now() - newestTimestamp * 1000;
      assert.ok(age >= 0, 'FUTURE_HEAD');
      // Alignment is an optimization only. Both numbered closes still apply.
      await delay(12000 - age % 12000);
      critical = true;
    },
    rpc(method, params = []) {
      assert.ok(method.startsWith('eth_') && method !== 'eth_sendRawTransaction', 'READ_ONLY');
      if (method === 'eth_call') {
        const tag = params[1];
        if (typeof tag === 'object') assert.ok(tag?.requireCanonical === true && /^0x[0-9a-f]{64}$/.test(tag.blockHash));
        else quantity(tag);
      }
      return critical ? issue(method, params) : numberedRead(issue, method, params, delay);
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
