import assert from 'node:assert/strict';
import test from 'node:test';
import { id, toQuantity } from 'ethers';
import { createTipDelta } from '../scripts/sc10_checkpoint_delta.mjs';
import { createBasisNode } from './helpers/sc10-case-fork.mjs';
import { anchor, extend, header } from './helpers/sc10-academic-proof.mjs';
import { meter, summarize } from './helpers/sc10-academic-transport.mjs';

// Dedicated unsigned background load, never the signed journal node.
test('dense block: exact receipt equivalence, no fallback on truncation, canonical fork rejection', async t => {
  const node = await createBasisNode(true);
  t.after(() => node.close());
  const { rpc, local } = node;
  const addr = i => id(`academic-background-${i}`).slice(0, 42);
  const sender = addr(0), target = addr(1), addresses = [2, 3, 4, 5, 6].map(addr);
  const binding = { caseId: 'density', source: 'synthetic', ledger: 'empty', policy: 'test', prefix: 0, chainId: 11155111, addresses };
  await rpc('anvil_setBalance', [sender, toQuantity(10n ** 18n)]);
  await local('anvil_impersonateAccount', [sender]);
  const from = anchor(await header(rpc, 'latest'));
  const snapshot = await rpc('evm_snapshot');
  for (let i = 0; i < 236; i++) await local('eth_sendTransaction', [{ from: sender, to: target, nonce: toQuantity(i),
    gas: '0x186a0', gasPrice: toQuantity(500000000), value: '0x1' }]);
  await rpc('anvil_mine', ['0x1']);
  const to = await header(rpc, 'latest');
  assert.equal(to.transactions.length, 236);
  const reference = { waves: [] }, candidate = { waves: [] }, singles = [];
  const baseline = meter(async (m, p) => {
    const value = await rpc(m, p);
    if (m === 'eth_getTransactionReceipt') singles.push(value);
    return value;
  }, reference);
  const result = await createTipDelta()({ rpc: baseline, binding, from, to, addresses, receipts: [] });
  assert.equal(result.transactions, 236);
  const byHash = new Map(singles.map(receipt => [receipt.transactionHash, receipt]));
  const read = meter(async (m, p) => {
    const value = await rpc(m, p);
    if (m === 'eth_getBlockReceipts') assert.deepEqual(value, to.transactions.map(hash => byHash.get(hash)));
    return value;
  }, candidate);
  await extend(read, binding, from, to);
  const a = summarize(reference.waves), b = summarize(candidate.waves);
  assert.equal(b.methods.eth_getBlockReceipts, 1);
  assert.ok(b.cu < a.cu);
  t.diagnostic(`single ${a.rpc}/${a.cu} vs adapter incl prefix recheck ${b.rpc}/${b.cu} RPC/tCU`);
  for (const fault of ['partial', '429']) {
    await assert.rejects(extend(async (m, p) => {
      assert.notEqual(m, 'eth_getTransactionReceipt', 'unexpected fallback');
      if (m !== 'eth_getBlockReceipts') return rpc(m, p);
      if (fault === '429') throw Object.assign(new Error('HTTP 429'), { status: 429 });
      return (await rpc(m, p)).slice(1);
    }, binding, from, to), fault === '429' ? /HTTP 429/ : /BLOCK_RECEIPT_COUNT/);
  }
  assert.ok(await rpc('evm_revert', [snapshot]));
  await rpc('anvil_mine', ['0x1']);
  const replacement = await header(rpc, 'latest');
  assert.equal(replacement.number, to.number);
  assert.notEqual(replacement.hash, to.hash);
  await assert.rejects(extend(rpc, binding, anchor(to), replacement), /PREFIX_REORG/);
});
