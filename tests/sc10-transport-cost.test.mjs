import assert from 'node:assert/strict';
import test from 'node:test';
import { compareTransport, peakCu } from './helpers/sc10-transport-cost.mjs';

test('rolling CU counts bursts across bucket boundaries but excludes dispatch exactly 10s earlier', () => {
  assert.equal(peakCu([100, 200, 300, 400], 5000, 10000), 700);
  assert.equal(peakCu([100, 200, 300, 400], 4999, 10000), 900);
  assert.equal(peakCu([100, 200, 300, 400], 20000, 60000), 900);
});

test('unsigned schedule reproduces TV1 reference rows and prices every transport entry, not each POST', async t => {
  // #20 comment 7905349853: V, per-row pre-q, post-q calls and post-q waves.
  const published = {
    F1: [112, 112, 492, 182], F6: [174, 177, 740, 370], B1: [151, 151, 633, 121],
    B5: [518, 1059, 2101, 181], B10: [570, 1200, 2309, 189],
    B16: [600, 600, 2429, 189], B17: [605, 2090, 2449, 189],
  };
  const waveMs = 113, rows = await compareTransport(waveMs);
  assert.deepEqual(rows.map(r => r.row), ['F', 'B'].flatMap(stage =>
    Array.from({ length: stage === 'F' ? 6 : 17 }, (_, i) => stage + (i + 1))));
  t.diagnostic('row preRPC(before/after) preCU(before/after) liveWaves(before/after) postRPC POSTs CU postWaves(before/after) postMs(before/after) postPeak10s(before/after) postPeak60s(after)');
  for (const { row, before, after } of rows) {
    const a = before.post, b = after.post;
    t.diagnostic([row, `${before.preEstimate.rpc}/${after.preEstimate.rpc}`, `${before.preEstimate.cu}/${after.preEstimate.cu}`,
      `${before.live.waves}/${after.live.waves}`, b.rpc, b.posts, b.cu, `${a.waves}/${b.waves}`, `${a.ms}/${b.ms}`,
      `${a.peak10s}/${b.peak10s}`, b.peak60s].join(' '));
    if (published[row]) assert.deepEqual([before.live.logical, before.preEstimate.rpc, a.logical, a.waves], published[row], row);
    assert.deepEqual(b.methods, a.methods, `${row}: reordering must retain all reads`);
    assert.equal(b.logical, b.rpc, `${row}: no duplicate numbered getters in this model`);
    assert.equal(b.cu, b.peak60s, `${row}: all dispatches fit a single 60s window at this RTT`);
    assert.ok(b.waves <= a.waves);
    if (row === 'F6') {
      assert.equal(after.preEstimate.waves, 65);
      assert.equal(b.waves, 282);
      assert.equal(b.cu, 13922);
    }
    if (row === 'B16' || row === 'B17') {
      assert.equal(b.waves, 169);
      assert.ok(b.posts < b.rpc);
      assert.deepEqual(b.methods.eth_call, { rpc: 1508, cu: 39208 });
      assert.equal(b.cu, row === 'B16' ? 56608 : 56968);
      assert.ok(b.peak10s > 3000 && b.peak60s > 18000, 'Free quota remains insufficient');
    }
  }
});
