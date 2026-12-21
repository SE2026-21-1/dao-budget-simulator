import assert from 'node:assert/strict';
import test from 'node:test';
import { id, toBeHex } from 'ethers';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { createTipDelta } from '../scripts/sc10_checkpoint_delta.mjs';
import { createImpactGate } from './helpers/sc10-impact.mjs';
import { receiptChain } from './helpers/sc10-receipt-chain.mjs';

function sample(span = 3, density = 2) {
  const { f, delta } = receiptChain(span, density), read = f.rpc;
  const batches = [], singles = [], headers = [];
  f.rpc = async (method, params = []) => {
    const [tag] = params;
    if (method === 'eth_getTransactionReceipt') singles.push(tag);
    if (method === 'eth_getBlockByNumber') headers.push(tag);
    assert.notEqual(method, 'eth_getBlockReceipts', 'used default transport for offline method');
    return read(method, params);
  };
  const offlineBlockRpc = async (method, params) => {
    assert.equal(method, 'eth_getBlockReceipts');
    const [tag] = params;
    batches.push(tag);
    return read(method, params);
  };
  return { f, delta, batches, singles, headers, offlineBlockRpc };
}

function event(row, address = toBeHex(999, 20)) {
  const { status, logs, ...slot } = row;
  return { ...slot, address, removed: false, logIndex: '0x0', topics: [id('event')], data: '0x' };
}

test('cold block audit matches default proof and preserves signed receipt and intermediate header rechecks', async () => {
  const { f, batches, singles, headers, offlineBlockRpc } = sample(5, 17);
  const proof = await auditCaseBootstrapPrefix(f);
  assert.equal(singles.length, 5 * 17 + 3);
  const originalHeaders = headers.splice(0);
  singles.length = 0;
  assert.deepEqual(await auditCaseBootstrapPrefix(f, { offlineBlockRpc }), proof);
  assert.deepEqual(singles, Array(2).fill(f.journal.records[0].transactionHash));
  assert.deepEqual(headers, originalHeaders);
  assert.deepEqual(batches, ['0xa', '0xb', '0xc', '0xd', '0xe']);
  assert.equal(proof.status, 'NOT_AUTHORIZED');
});

test('Direct prepare uses the injected scan once, not again for the anchored audit; failed preparation cannot seed reuse', async () => {
  const { f, batches, singles, offlineBlockRpc } = sample(18, 2);
  let fault = true;
  const gate = createImpactGate(f.root, { r2: true, direct: true, offlineBlockRpc: async (method, params) => {
    const batch = await offlineBlockRpc(method, params);
    if (fault && params[0] === '0x1b') batch.pop();
    return batch;
  } });
  await assert.rejects(gate.prepare(f), /BLOCK_RECEIPT_COUNT/);
  assert.deepEqual(singles, []);
  batches.length = 0;
  fault = false;
  await gate.prepare(f);
  assert.equal(new Set(batches).size, 18);
  assert.equal(batches.length, 18);
  assert.deepEqual(singles, Array(3).fill(f.journal.records[0].transactionHash));
  const plain = sample(18, 2);
  await createImpactGate(plain.f.root, { r2: true, direct: true }).prepare(plain.f);
  assert.equal(plain.singles.filter(tx => tx !== f.journal.records[0].transactionHash).length, 36);
});

for (const [name, change, failure] of [
  ['missing array', () => null, /BLOCK_RECEIPT_COUNT/],
  ['partial', rows => rows.slice(1), /BLOCK_RECEIPT_COUNT/],
  ['extra', rows => [...rows, rows[0]], /BLOCK_RECEIPT_COUNT/],
  ['null slot', rows => [null, rows[1]], /Missing canonical history receipt|DELTA_RECEIPT/],
  ['reordered', rows => rows.reverse(), /Wrong canonical history receipt|DELTA_RECEIPT/],
  ['duplicate', rows => [rows[0], rows[0]], /Wrong canonical history receipt|DELTA_RECEIPT/],
  ['wrong block', rows => [{ ...rows[0], blockHash: id('fork') }, rows[1]], /Noncanonical history receipt|DELTA_RECEIPT/],
  ['wrong height', rows => [{ ...rows[0], blockNumber: '0x1' }, rows[1]], /Wrong history receipt height|DELTA_RECEIPT/],
  ['wrong index', rows => [{ ...rows[0], transactionIndex: '0x1' }, rows[1]], /Wrong history receipt index|DELTA_RECEIPT/],
  ['bad status', rows => [{ ...rows[0], status: '0x2' }, rows[1]], /Invalid receipt status|DELTA_STATUS/],
  ['reverted log', rows => [{ ...rows[0], status: '0x0', logs: [event(rows[0])] }, rows[1]], /Reverted receipt|DELTA_STATUS/],
  ['hidden protected log', (rows, addr) => [rows[0], { ...rows[1], logs: [event(rows[1], addr)] }], /Unexpected contract event|UNEXPECTED_DELTA/],
  ['duplicate unrelated log index', rows => rows.map(r => ({ ...r, logs: [event(r)] })), /canonical log coordinate|DELTA_LOG_INDEX/],
  ['removed log', rows => [{ ...rows[0], logs: [{ ...event(rows[0]), removed: true }] }, rows[1]], /Removed audit log|DELTA_LOG_IDENTITY/],
  ['unrelated LOG5', rows => [{ ...rows[0], logs: [{ ...event(rows[0]), topics: Array(5).fill(id('event')) }] }, rows[1]],
    /Invalid history log topic count|DELTA_LOG_ENCODING/],
  ['bad data', rows => [{ ...rows[0], logs: [{ ...event(rows[0]), data: '0x1' }] }, rows[1]], /Invalid history log encoding|DELTA_LOG_ENCODING/],
  ['unsupported', () => { throw new Error('METHOD_NOT_FOUND'); }, /METHOD_NOT_FOUND/],
  ['rate limit', () => { throw new Error('HTTP 429'); }, /HTTP 429/],
]) test(`both scanners reject ${name} in unrelated receipts without retry or fallback`, async () => {
  const { f, delta, batches, singles, offlineBlockRpc } = sample();
  const options = { offlineBlockRpc: async (method, params) => {
    const rows = await offlineBlockRpc(method, params);
    return params[0] === '0xb' ? change(rows, f.context.profile.creates[0].address) : rows;
  } };
  await assert.rejects(createTipDelta(options)(delta()), failure);
  assert.deepEqual(singles, []);
  await assert.rejects(auditCaseBootstrapPrefix(f, options), e => e.code === 'BOOTSTRAP_AUDIT_BLOCKED' && failure.test(e.cause.message));
  assert.deepEqual(singles, [f.journal.records[0].transactionHash]);
  assert.equal(batches.filter(tag => tag === '0xb').length, 2);
});

test('even a validly encoded planned row must match the persisted receipt', async () => {
  const { f, delta, offlineBlockRpc } = sample(3, 0);
  const options = { offlineBlockRpc: async (...args) => {
    const rows = await offlineBlockRpc(...args);
    if (rows.length) rows[0].gasUsed = '0x42';
    return rows;
  } };
  await assert.rejects(createTipDelta(options)(delta()), /DELTA_IDENTITY/);
  await assert.rejects(auditCaseBootstrapPrefix(f, options), e => /differs from signed/.test(e.cause.message));
});

test('orphaned intermediate cold header and changed delta end anchor fail on recheck', async () => {
  for (const cold of [true, false]) {
    const { f, delta, offlineBlockRpc } = sample(5, 0), read = f.rpc;
    let reads = 0;
    f.rpc = async (method, params = []) => {
      const result = await read(method, params);
      if (method === 'eth_getBlockByNumber' && params[0] === (cold ? '0xb' : '0xe') && ++reads === 2) result.hash = id('fork');
      return result;
    };
    if (cold) await assert.rejects(auditCaseBootstrapPrefix(f, { offlineBlockRpc }), e => /Canonical history changed/.test(e.cause.message));
    else await assert.rejects(createTipDelta({ offlineBlockRpc })(delta()), /DELTA_REORG/);
  }
});

test('a failed suffix poisons the cursor; a later full replay still checks eth_getLogs agreement', async () => {
  const { f, delta, batches, offlineBlockRpc } = sample(4, 1), read = f.rpc;
  let fail = true;
  const verify = createTipDelta({ offlineBlockRpc: (method, params) => fail && params[0] === '0xd' ? [] : offlineBlockRpc(method, params) });
  await verify(delta(3));
  await assert.rejects(verify(delta()), /BLOCK_RECEIPT_COUNT/);
  fail = false;
  batches.length = 0;
  f.rpc = (method, params) => method === 'eth_getLogs' ? [] : read(method, params);
  await assert.rejects(verify(delta()), /DELTA_LOGS/);
  assert.deepEqual(batches, ['0xa', '0xb', '0xc', '0xd']);
});
