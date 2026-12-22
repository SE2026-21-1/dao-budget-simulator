// Inactive. The only live path is the single, fixed sample below. No case,
// wallet, dotenv, provider SDK, retries, follow-redirects or RPC override.
import { request } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import { approvedCall, PendingChildError, sample, sampleReasons } from './sc10-operator-rpc-sample.mjs';

// #145 throughput CU, not billing CU. Keep this narrower than operatorReads.
const costs = { eth_chainId: 5, eth_getBlockByNumber: 20, eth_call: 26,
  eth_getBlockReceipts: 500, eth_getTransactionReceipt: 20, eth_getLogs: 60 };
const maxBytes = 8 * 1024 * 1024;
class Stop extends Error {}

function charge(method) {
  if (typeof method !== 'string' || !Object.hasOwn(costs, method)) throw new Stop('FORBIDDEN_METHOD');
  return costs[method];
}

// Pure offline policy checks; neither exports a dispatcher or captures a URL.
export function checkRequest(method, params) {
  charge(method);
  if (!Array.isArray(params)) throw new Stop('INVALID_PARAMS');
  if (method === 'eth_call') {
    const [tx, tag] = params;
    if (params.length !== 2 || !approvedCall(tx)) throw new Stop('FORBIDDEN_CALL');
    if (tag !== 'pending' && !(typeof tag === 'string' && /^0x[1-9a-f][0-9a-f]*$/.test(tag))) {
      throw new Stop('UNSUPPORTED_SELECTOR');
    }
  }
}

// A wave is charged atomically before dispatch, including every batch member.
// The live sample only issues singles. Never amortize a 500-CU wave over
// concurrent reads or treat an idle period as credit for a burst.
export function diagnosticBudget(start) {
  const window = [];
  let due = start, rolling = 0, peak10s = 0, methods = 0, posts = 0, cu = 0;
  return {
    get due() { return due; },
    debit(at, batch) {
      if (at >= start + 60000) throw new Stop('DURATION');
      if (at < due) throw new Stop('PACING');
      if (!batch.length || methods + batch.length > 50) throw new Stop('METHOD_LIMIT');
      let cost = 0;
      for (const method of batch) cost += charge(method);
      while (window.length && at - window[0].at >= 10000) rolling -= window.shift().cost;
      if (rolling + cost > 2550) throw new Stop('ROLLING_QUOTA');
      window.push({ at, cost });
      rolling += cost;
      peak10s = Math.max(peak10s, rolling);
      due = at + Math.max(250, Math.ceil(cost / 0.24));
      methods += batch.length;
      cu += cost;
      posts++;
      return methods;
    },
    totals: () => ({ methods, posts, cu, peak10s })
  };
}

async function receive(post, options, id) {
  const response = await post(options);
  if (response.status === 429) throw new Stop('RATE_LIMIT');
  if (response.redirected || (response.status >= 300 && response.status < 400)) throw new Stop('REDIRECT');
  if (response.status !== 200) throw new Stop('HTTP_ERROR');
  const chunks = [];
  let size = 0;
  for await (const bytes of response.body) {
    size += bytes.byteLength;
    if (size > maxBytes) throw new Stop('RESPONSE_LIMIT');
    chunks.push(bytes);
  }
  let row;
  try {
    const bytes = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, size);
    row = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch { throw new Stop('INVALID_JSON'); }
  if (row?.jsonrpc !== '2.0' || row.id !== id || Object.keys(row).length !== 3) throw new Stop('INVALID_RPC');
  if (Object.hasOwn(row, 'error')) {
    const code = row.error?.code;
    if (code === 429) throw new Stop('RATE_LIMIT');
    if (code === -32601 || code === -32602) throw new Stop('UNSUPPORTED_SELECTOR');
    throw new Stop('RPC_ERROR');
  }
  if (row.result == null) throw new Stop('INVALID_RPC');
  return row.result;
}

export async function diagnose({ post, now = () => performance.now(), sleep = delay }) {
  const start = now(), end = start + 60000, budget = diagnosticBudget(start);
  async function rpc(method, params = []) {
    checkRequest(method, params);
    if (budget.due >= end) throw new Stop('DURATION');
    let at = now();
    while (at < budget.due) {
      await sleep(Math.ceil(budget.due - at));
      at = now();
    }
    const id = budget.debit(at, [method]);
    const controller = new AbortController();
    const until = Math.min(end, at + 5000);
    const timeout = until === end ? 'DURATION' : 'TIMEOUT';
    let timer;
    try {
      const expiry = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Stop(timeout)), until - at);
      });
      const result = await Promise.race([expiry, receive(post, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        redirect: 'error', signal: controller.signal
      }, id)]);
      if (now() >= until) throw new Stop(timeout);
      return result;
    } catch (error) {
      controller.abort();
      if (now() >= until) throw new Stop(timeout);
      throw error instanceof Stop ? error : new Stop('TRANSPORT');
    } finally { clearTimeout(timer); }
  }
  const limitations = new Set();
  let report;
  try {
    const counts = await sample(rpc, limitations);
    if (now() >= end) throw new Stop('DURATION');
    report = { status: 'PASS', reason: 'SAMPLE_ONLY', ...budget.totals(), ...counts };
  } catch (error) {
    const reason = error instanceof Stop || sampleReasons.has(error?.message) ? error.message : 'INCONSISTENT_SAMPLE';
    report = { status: 'INCONCLUSIVE', reason, ...budget.totals() };
    if (error instanceof PendingChildError) report.codes = error.codes;
  }
  if (limitations.size) report.limitations = [...limitations];
  return report;
}

export function approvedEndpoint(value) {
  return typeof value === 'string' && /^https:\/\/eth-sepolia\.g\.alchemy\.com\/v2\/[A-Za-z0-9_-]{1,128}$/.test(value);
}

async function hiddenEndpoint() {
  const input = process.stdin;
  if (!input.isTTY || !process.stderr.isTTY) throw new Stop('TTY_REQUIRED');
  let value = '';
  input.setRawMode(true);
  try {
    process.stderr.write('Approved Sepolia HTTPS endpoint (hidden): ');
    for await (const bytes of input.iterator({ destroyOnReturn: false })) {
      for (const byte of bytes) {
        if (byte === 13 || byte === 10) {
          if (!approvedEndpoint(value)) throw new Stop('ENDPOINT_POLICY');
          return value;
        }
        if (byte === 3 || byte === 4) throw new Stop('CANCELLED');
        if (value.length < 256) value += String.fromCharCode(byte);
      }
    }
    throw new Stop('CANCELLED');
  } finally {
    input.pause();
    input.setRawMode(false);
    process.stderr.write('\n');
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--approved-tv4') throw new Stop('INACTIVE');
  if (process.execArgv.length || process.env.NODE_OPTIONS || process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE ||
      process.env.DEBUG || process.env.SSLKEYLOGFILE || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Stop('UNSAFE_RUNTIME');
  }
  const endpoint = await hiddenEndpoint();
  // One fresh native HTTPS request. No connection pool retry, redirect handler,
  // credential-bearing URL in the test API, or raw provider error in the report.
  return diagnose({ post: ({ method, headers, body, signal }) => new Promise((resolve, reject) => {
    const req = request(endpoint, { method, headers, signal, agent: false }, response => {
      resolve({ status: response.statusCode, body: response });
    });
    req.on('error', reject);
    req.end(body);
  }) });
}

if (import.meta.main) {
  const report = await main().catch(error => ({ status: 'INCONCLUSIVE',
    reason: error instanceof Stop ? error.message : 'INPUT_ERROR' }));
  console.log(JSON.stringify(report));
  if (report.status !== 'PASS') process.exitCode = 1;
}
