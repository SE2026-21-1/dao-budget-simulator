// Node 24, SC10_SOURCE_ROOT=<pinned e17>: node tests/helpers/sc10-receipt-benchmark.mjs
// Synthetic read-only transport. Wall times include JS validation and fixture
// response cloning, not network I/O, provider serialization or bandwidth.
import assert from 'node:assert/strict';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { createTipDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
import { receiptChain } from './sc10-receipt-chain.mjs';

// Simultaneous requests up to setImmediate form one measured wave. Model each
// wave as a barrier; the paced scenario spaces request starts by 1 / quota.
function project(waves, latencyMs, quota = Infinity) {
  const interval = 1000 / quota;
  let end = 0, available = 0;
  for (const size of waves) {
    const last = Math.max(end, available) + (size - 1) * interval;
    end = last + latencyMs;
    available = last + interval;
  }
  return end / 1000;
}

async function scenario(span, density, bulk, session = false) {
  const { f, delta } = receiptChain(span, density), read = f.rpc;
  let wave, sizes, fault, phase, start, wall;
  f.rpc = async (method, params = []) => {
    // Isolate canonicalHistory inside a real prefix-1 audit: contiguous header
    // and receipt reads between the first actor pass and state code reads.
    if (phase === 'before' && method === 'eth_getCode') phase = 'actors';
    if (phase === 'actors' && method === 'eth_getBlockByNumber') {
      phase = 'history';
      start = performance.now();
    }
    if (phase === 'history' && method === 'eth_getCode') {
      wall = performance.now() - start;
      phase = 'after';
    }
    if (phase === 'history' || phase === 'delta') {
      if (!wave) {
        sizes.push(0);
        wave = new Promise(resolve => setImmediate(() => { wave = undefined; resolve(); }));
      }
      sizes[sizes.length - 1]++;
      await wave;
    }
    const result = await read(method, params);
    if (fault && method === 'eth_getBlockReceipts' && params[0] === delta().to.number) {
      if (fault === '429') throw new Error('HTTP 429');
      result.pop();
    }
    return result;
  };
  const options = bulk ? { offlineBlockRpc: f.rpc } : {};
  async function measure(label, to, run, expected) {
    sizes = [];
    wall = undefined;
    phase = label === 'canonicalHistory' ? 'before' : 'delta';
    start = performance.now();
    if (expected) await assert.rejects(run(), expected);
    else await run();
    if (phase !== 'delta') assert.equal(phase, 'after');
    const calls = sizes.reduce((a, b) => a + b, 0);
    if (label === 'canonicalHistory') assert.equal(calls, bulk ? 2 * span : span * (density + 1) + 1);
    const seconds = project(sizes, 105);
    console.log(JSON.stringify({ label, transport: bulk ? 'block' : 'transaction', span: to, density,
      measured: { calls, waves: sizes.length, localMs: +(wall ?? performance.now() - start).toFixed(2) },
      modelSeconds: { ms105: seconds, ms211: project(sizes, 211), ms105paced20rps: project(sizes, 105, 20) },
      modelNewBlocks105ms12s: Math.floor(seconds / 12) }));
  }
  if (!session) {
    await measure('canonicalHistory', span, () => auditCaseBootstrapPrefix(f, options));
    await measure('tipDelta', span, () => createTipDelta(options)(delta()));
    return;
  }
  const verify = createTipDelta(options);
  for (const n of [3, 16, 48, 48]) await measure('session', n, () => verify(delta(n)));
  for (const failure of ['partial', '429']) {
    fault = failure;
    await measure(`blocked-${failure}`, span, () => verify(delta()), failure === '429' ? /HTTP 429/ : /BLOCK_RECEIPT_COUNT/);
    fault = undefined;
    await measure('replay-after-failure', 48, () => verify(delta(48)));
  }
  await measure('extension', span, () => verify(delta()));
  await measure('cold-journal-recovery', span, () => createTipDelta(options)(delta()));
}

for (const [span, density] of [[3, 0], [16, 10], [48, 100], [48, 236], [16, 500]])
  for (const bulk of [false, true]) await scenario(span, density, bulk);
await scenario(64, 100, true, true);
