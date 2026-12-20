import assert from 'node:assert/strict';
import test from 'node:test';
import { measureDirectTiming, timingMargin, timingRpc } from '../scripts/sc10_tx_timing.mjs';
import { inventory } from '../scripts/sc10_tx_direct.mjs';

const order = { expiresAt: new Date(2000).toISOString(), review: { quoteMs: 500, loadMs: 80, signMs: 40, dispatchMs: 10 } };

test('timing admits neither writes nor signing methods to the fee transport', async () => {
  const methods = [], samples = [];
  const rpc = timingRpc(samples, undefined, async method => { methods.push(method); return '0x2'; });
  for (const method of ['eth_sendRawTransaction', 'eth_sendTransaction', 'eth_sign', 'personal_sign', 'wallet_sendCalls'])
    await assert.rejects(rpc(method, []), /READ_ONLY_METHOD_DENIED/);
  for (const method of ['eth_gasPrice', 'eth_estimateGas']) assert.equal(await rpc(method, []), '0x2');
  assert.deepEqual(methods, ['eth_gasPrice', 'eth_estimateGas']);
  assert.deepEqual(samples.map(s => s.method), methods);
});

test('unsigned refresh cannot renew the first quote or extend a shorter session', () => {
  assert.equal(timingMargin(order, 1000, 1420, 'load'), 80);
  assert.throws(() => timingMargin(order, 1000, 1421, 'load'), /INSUFFICIENT_OPERATOR_MARGIN/);
  assert.throws(() => timingMargin(order, 1000, 1500, 'dispatch'), /PERMIT_EXPIRED/);
  assert.equal(timingMargin(order, 1800, 1990, 'dispatch'), 10);
  assert.throws(() => timingMargin(order, 1800, 2000, 'dispatch'), /PERMIT_EXPIRED/);
});

test('pre-sign reserves both remaining observation passes and dispatch margin', () => {
  assert.equal(timingMargin(order, 1000, 1390, 'sign', 50), 110);
  assert.throws(() => timingMargin(order, 1000, 1391, 'sign', 50), /INSUFFICIENT_OPERATOR_MARGIN/);
});

test('no timing inventory for a pending predecessor or synthetic mid-segment positions', () => {
  const context = { profile: { caseId: 'sc10-fresh-00000000-0000-4000-8000-000000000001' } };
  const hashes = { historySha256: 'a'.repeat(64), prefixProofSha256: 'b'.repeat(64) };
  for (const [stage, confirmedPrefix, status] of [
    ['FUNDING', 0, 'PENDING_HOLD'], ['FUNDING', 1, 'PREFIX_K2_REVIEWABLE'], ['BOOTSTRAP', 16, 'PREFIX_K2_REVIEWABLE'],
  ]) {
    assert.throws(() => inventory(context, { ...hashes, confirmedPrefix, status }, stage, {}, '', {}, {}, 'c'.repeat(64)),
      /PREFIX_NOT_AUTHORIZED/);
  }
});
test('invalid delay cannot become a one millisecond timer and understate the sample', async () => {
  for (const delay of ['-1', '0.1', 'Infinity', '2e4', '2147483648'])
    await assert.rejects(measureDirectTiming({}, delay), /INVALID_SIMULATED_DELAY/);
});
