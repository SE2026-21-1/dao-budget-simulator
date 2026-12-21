import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { id } from 'ethers';
import { loadCheckpoint, persistCheckpoint } from '../scripts/sc10_checkpoint.mjs';
import { verifyDelta } from '../scripts/sc10_checkpoint_delta.mjs';

test('external approval rejects replacement, partial bytes and a false seal; no overwrite', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'sc10-durable-'));
  t.after(() => rm(dir, { recursive: true }));
  const file = join(dir, 'checkpoint');
  const value = { records: [{ transactionHash: id('included') }] };
  const seal = await persistCheckpoint(file, value);
  assert.deepEqual(await loadCheckpoint(file, seal), value);
  await assert.rejects(persistCheckpoint(file, {}), { code: 'EEXIST' });
  await assert.rejects(loadCheckpoint(file, '0'.repeat(64)), /CHECKPOINT_SEAL/);
  for (const raw of ['{"records":[', '{"records":[]}']) {
    await writeFile(file, raw);
    await assert.rejects(loadCheckpoint(file, seal), /CHECKPOINT_SEAL/);
  }
});

function sample(change = (_, value) => value) {
  const addresses = ['GOV', 'BUD', 'Governor', 'Treasury', 'Timelock'].map(key => id(key).slice(0, 42));
  const from = { number: '0x1', hash: id('a') }, to = { number: '0x3', hash: id('c') };
  const blocks = { '0x1': from, '0x2': { number: '0x2', hash: id('b'), parentHash: from.hash, transactions: [] },
    '0x3': { ...to, parentHash: id('b'), transactions: [id('tx')] } };
  const coords = { transactionHash: id('tx'), blockNumber: to.number, blockHash: to.hash, transactionIndex: '0x0' };
  const logs = [{ ...coords, removed: false, address: addresses[0], logIndex: '0x0', topics: [id('event')], data: '0x' }];
  const receipt = { ...coords, status: '0x1', logs };
  const rpc = async (method, [number] = []) => change(method, structuredClone({ eth_getBlockByNumber: blocks[number],
    eth_getTransactionReceipt: receipt, eth_getLogs: logs, eth_blockNumber: '0x5' }[method]));
  return { from, to, addresses, receipts: [receipt], rpc };
}

test('contiguous ancestry, empty block, slot zero and K2', async () => {
  assert.deepEqual(await verifyDelta(sample()), { blocks: '2', transactions: 1, logs: 1 });
});
for (const [name, method, alter, error] of [
  ['broken ancestry', 'eth_getBlockByNumber', b => ({ ...b, parentHash: id('fork') }), /ANCESTRY/],
  ['anchor reorg', 'eth_getBlockByNumber', b => b.number === '0x1' ? { ...b, hash: id('fork') } : b, /REORG/],
  ['duplicate transaction', 'eth_getBlockByNumber', b => ({ ...b, transactions: [id('tx')] }), /DUPLICATE/],
  ['missing receipt', 'eth_getTransactionReceipt', () => null, /DELTA_RECEIPT/],
  ['inconsistent block', 'eth_getTransactionReceipt', r => ({ ...r, blockHash: id('other') }), /DELTA_RECEIPT/],
  ['omitted event', 'eth_getLogs', () => [], /DELTA_LOGS/],
  ['receipt log loss', 'eth_getTransactionReceipt', r => ({ ...r, logs: [] }), /DELTA_IDENTITY/],
  ['lost K2', 'eth_blockNumber', () => '0x4', /DELTA_K2/],
  ['timeout', 'eth_getLogs', () => { throw new Error('RPC_TIMEOUT'); }, /RPC_TIMEOUT/],
]) test(`reject ${name}`, async () => {
  await assert.rejects(verifyDelta(sample((m, value) => m === method ? alter(value) : value)), error);
});
