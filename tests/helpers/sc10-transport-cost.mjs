// node tests/helpers/sc10-transport-cost.mjs [waveMs]
// #20 comments 7905349853 / 7906675568, Direct Prepared, one-based rows.
// Synthetic *schedule*, not a signed fixture or proof of chain state. Replay the
// requests through executionRpc, counting JSON-RPC entries AFTER its actual
// microtask dedup/batching. No signer, RPC responses from a network or sends.
import assert from 'node:assert/strict';
import { bounded } from '../../scripts/sc10_bootstrap_schedule.mjs';
import { executionRpc } from '../../scripts/sc10_case_cli.mjs';
import { mapProofReads, readIndependent } from '../../scripts/sc10_independent_reads.mjs';

// https://www.alchemy.com/docs/reference/compute-unit-costs — throughput, not billing.
const tariff = {
  eth_chainId: 5, eth_blockNumber: 10, eth_getBlockByNumber: 20, eth_getBalance: 20,
  eth_getTransactionCount: 20, eth_getCode: 20, eth_getTransactionByHash: 20,
  eth_getTransactionReceipt: 20, eth_call: 26, eth_gasPrice: 20, eth_estimateGas: 20,
};
const block = 'eth_getBlockByNumber', height = 'eth_blockNumber', code = 'eth_getCode';
const nonce = 'eth_getTransactionCount', balance = 'eth_getBalance';
const transaction = 'eth_getTransactionByHash', receipt = 'eth_getTransactionReceipt';
const indices = n => Array.from({ length: n }, (_, i) => i);
const addresses = indices(14).map(i => `0x${(i + 1).toString(16).padStart(40, '0')}`);
const actors = addresses.slice(0, 9), creates = addresses.slice(9);
const tags = ['latest', 'pending'];
const actorReads = actors.flatMap(a => [code, nonce, balance].flatMap(m => tags.map(tag => [m, [a, tag]])));
const emptyReads = creates.flatMap(a => tags.flatMap(tag => [code, nonce, balance].map(m => [m, [a, tag]])));

// Fixed H within each row, +3 blocks between rows, empty pending, zero
// background transactions, no retry, contention, operator, CPU or disk delay.
// Dispatch windows are half-open; a wave costs one uniform RTT regardless of width.
export function peakCu(waveCu, waveMs, windowMs) {
  assert.ok(Number.isFinite(waveMs) && waveMs > 0 && Number.isFinite(windowMs) && windowMs > 0);
  let peak = 0, sum = 0, start = 0;
  for (const [i, cu] of waveCu.entries()) {
    sum += cu;
    while ((i - start) * waveMs >= windowMs) sum -= waveCu[start++];
    peak = Math.max(peak, sum);
  }
  return peak;
}

function summary(trace, waveMs) {
  const { logical, posts, methods, waveCu } = trace;
  const waves = waveCu.length, ms = waves * waveMs;
  return { logical, posts, methods, rpc: Object.values(methods).reduce((n, m) => n + m.rpc, 0),
    cu: waveCu.reduce((a, b) => a + b, 0), waves, ms,
    peak10s: peakCu(waveCu, waveMs, 10000), peak60s: peakCu(waveCu, waveMs, 60000) };
}

// Observe actual request bodies at the fetch boundary. No synthetic value is
// consumed by a verifier. Resolve all outstanding requests together, as in TV1.
function recorder() {
  let trace, barrier;
  async function offlineFetch(_, { body }) {
    const requests = JSON.parse(body);
    trace.posts++;
    if (!barrier) {
      trace.waveCu.push(0);
      barrier = new Promise(resolve => setImmediate(() => { barrier = undefined; resolve(); }));
    }
    const answer = ({ id, method }) => {
      assert.ok(Object.hasOwn(tariff, method), `Unexpected method: ${method}`);
      const m = trace.methods[method] ??= { rpc: 0, cu: 0 };
      m.rpc++;
      m.cu += tariff[method];
      trace.waveCu[trace.waveCu.length - 1] += tariff[method];
      return { jsonrpc: '2.0', id, result: '0x' };
    };
    const result = Array.isArray(requests) ? requests.map(answer) : answer(requests);
    await barrier;
    return { ok: true, json: async () => result };
  }
  const transport = executionRpc();
  return { offlineFetch, start() {
    trace = { logical: 0, posts: 0, methods: {}, waveCu: [] };
    return trace;
  }, rpc(method, params) {
    trace.logical++;
    return transport(method, params);
  } };
}

// observeState: 15 candidates incl. zero, 4 voters; retain distinct (to,data)
// from the anchored audit. clock() is checked at H only, never at pending.
function getterPlan(p) {
  const count = [0, 51, 70, 105, 174, 188][Math.min(p, 5)];
  const firstClock = [0, 5, 9, 10, 11, 21][Math.min(p, 5)];
  return indices(count).map(i => ({ call: { to: creates[0], data: `0x${i.toString(16).padStart(8, '0')}` },
    clock: i === firstClock || (p >= 5 && i === firstClock + 1) }));
}

// Separate static estimate for per-row preparation, excluding segment open/close.
// Initial rows reuse segment preparation; later ones extend 3 ancestors. On B
// rerun tip delta + two anchored state passes and e17 B10/final role audits.
// Cold transport/waves are NOT measured. Price distinct logical requests, not
// POSTs; each audit pass reads Treasury roles, Timelock roles and operations.
function preEstimate(live, funding, p, getters, candidate) {
  const first = funding ? p % 2 === 0 : p === 0 || bounded.ends.includes(p);
  const ancestry = first ? 0 : 3;
  let rpc = live.rpc + ancestry, cu = live.cu + 20 * ancestry;
  if (funding || first) return { rpc, cu, ancestry, waves: live.waves + ancestry };
  const audits = [];
  if (p >= 10) audits.push(10);
  if (p >= 12) audits.push(p);
  const spans = [];
  for (let remaining = 3 * p; remaining > 0; remaining -= 16) spans.push(Math.min(remaining, 16));
  function role(deployment, prefix) {
    if (prefix < deployment) return;
    const blocks = 3 * (prefix - deployment);
    spans.push(blocks + 1, blocks + 3); // K2 anchor, tip
  }
  role(3, p); role(4, p);
  for (const m of audits) { role(3, m); role(4, m); role(4, m); }
  const logs = candidate ? spans.reduce((n, span) => n + Math.ceil(span / 4), 0) : spans.length;
  const headerReads = candidate ? spans.reduce((n, span) => n + (span === 1 ? 2 : 4), 0) : 0;
  // Excluding logs: 137 fixed + 12 per planned row; each e17 pass pair
  // adds 301 fixed (264 eth_call) + 6 per row. blockNumber is served locally.
  const cold = 137 + 12 * p + 2 * getters + audits.reduce((n, m) => n + 301 + 6 * m, 0) + headerReads;
  rpc += cold + logs;
  cu += 20 * cold - 15 * (1 + 3 * audits.length) + 6 * (2 * getters + 264 * audits.length) + 60 * logs;
  return { rpc, cu, ancestry, logs, headerReads, waves: null };
}

async function replay(meter, stage, p, candidate, waveMs) {
  const { rpc } = meter, funding = stage === 'F';
  const getters = funding ? [] : getterPlan(p);
  const header = () => rpc(block, ['latest', false]);
  const frame = () => Promise.all([header(), rpc(block, ['pending', true]), rpc(height)]);
  async function chain() {
    await rpc('eth_chainId'); await rpc(block, ['0x0', false]); await rpc(block, ['0x10', false]); await rpc(height);
  }
  async function tail() { await rpc(transaction); await rpc(receipt); }
  async function k2() { await tail(); await header(); await rpc(receipt); await rpc(height); }
  const prefix = count => mapProofReads(indices(count), k2);
  const actorPass = () => readIndependent(rpc, actorReads);
  async function codeFrame() {
    await Promise.all([rpc(code, [addresses[0], '0x20']),
      ...['0x1e', ...tags].map(tag => rpc('eth_call', [{ data: '0xff' }, tag])),
      ...addresses.map(async (a, i) => {
        await rpc(code, [a, '0x1e']);
        if (!funding && i >= actors.length) await rpc(code, [a, 'latest']);
      })]);
  }
  async function fundingProof() {
    await frame();
    await Promise.all([header(), header(), codeFrame()]);
    const history = Math.floor(p / 2);
    for (let i = 0; i < history; i++) {
      await chain();
      if (!i) await rpc(balance);
      if (candidate) await prefix(2);
      else { await k2(); await k2(); }
    }
    await prefix(p);
    if (candidate) await Promise.all([actorPass(), readIndependent(rpc, emptyReads)]);
    else { await actorPass(); await readIndependent(rpc, emptyReads); }
    for (let i = 0; i < history; i++) await chain();
  }
  async function impact() {
    await frame();
    await Promise.all([header(), header(), header()]);
    await codeFrame();
    const readGetters = () => mapProofReads(getters, async ({ call, clock }) => {
      await rpc('eth_call', [call, '0x20']);
      if (!clock) await rpc('eth_call', [call, 'pending']);
    }, 16);
    const identities = () => mapProofReads(creates, async a => {
      for (const tag of ['0x20', 'pending']) for (const method of [code, nonce, balance]) await rpc(method, [a, tag]);
    }, 5);
    if (candidate) await Promise.all([readGetters(), identities()]);
    else { await readGetters(); await identities(); }
    await frame();
  }
  async function observation() {
    await header();
    await chain();
    if (funding) await fundingProof();
    else await Promise.all([prefix(6).then(() => prefix(p)), actorPass(), impact()]);
  }
  async function quote(signedTail) {
    await rpc('eth_gasPrice'); await header(); await rpc('eth_estimateGas'); await header();
    if (signedTail) await tail();
    if (funding) await frame();
    await header();
  }
  const pre = meter.start();
  await observation();
  const post = meter.start();
  await quote(false);
  // Strict limits for cumulative non-RPC time, not predictions of operator
  // reaction, NTS age, filesystem latency or absolute session/permit expiry.
  const slackMs = { quote: 60000 - post.waveCu.length * waveMs - 20000 };
  for (const phase of ['load', 'sign', 'signed', 'dispatch']) {
    const start = post.waveCu.length;
    await observation();
    await quote(phase === 'signed' || phase === 'dispatch');
    const elapsed = post.waveCu.length * waveMs;
    const signFloor = Math.max(13000, 2 * (post.waveCu.length - start) * waveMs + 3000);
    slackMs[phase] = 60000 - elapsed - (phase === 'load' ? 20000 : phase === 'sign' ? signFloor : 3000);
  }
  const live = summary(pre, waveMs);
  return { live, preEstimate: preEstimate(live, funding, p, getters.length, candidate), post: summary(post, waveMs), slackMs,
    liveAndPostPeak10s: peakCu([...pre.waveCu, ...post.waveCu], waveMs, 10000) };
}

// Run in an isolated test process or as the CLI; fetch is intercepted for the
// entire comparison. Only transport counts for the synthetic schedule are
// observed; wave times and throughput units are projections, not provider data.
export async function compareTransport(waveMs = 113) {
  const meter = recorder(), rows = [];
  const original = globalThis.fetch;
  globalThis.fetch = meter.offlineFetch;
  try {
    for (const stage of ['F', 'B']) for (const p of indices(stage === 'F' ? 6 : 17)) {
      const before = await replay(meter, stage, p, false, waveMs);
      const after = await replay(meter, stage, p, true, waveMs);
      rows.push({ row: `${stage}${p + 1}`, before, after });
    }
    return rows;
  } finally { globalThis.fetch = original; }
}

if (import.meta.main) {
  const waveMs = Number(process.argv[2] ?? 113);
  console.log(JSON.stringify({ model: 'offline synthetic Direct schedule; no send', waveMs,
    rows: await compareTransport(waveMs) }, null, 2));
}
