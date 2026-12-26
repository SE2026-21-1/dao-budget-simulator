import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { openProvider, pacedProvider } from '../scripts/sc10_option_b_provider.mjs';

function clock() {
  let time = 0;
  return { now: () => time, advance(ms) { time += ms; } };
}

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'sc10-provider-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

async function critical(provider, now) {
  await provider.drain();
  await provider.rpc('eth_getBlockByNumber', ['latest', false]);
  await provider.align(now);
}

// B17: four header pairs, two heights and a numbered getter in addition
// to the complete pending checks and offer. Exercise the actual method prices.
async function guard(rpc) {
  for (let actor = 0; actor < 14; actor++) {
    for (const method of ['eth_getTransactionCount', 'eth_getCode', 'eth_getBalance']) await rpc(method);
  }
  for (let i = 0; i < 8; i++) await rpc('eth_getBlockByNumber', ['0x1', false]);
  await rpc('eth_blockNumber');
  await rpc('eth_blockNumber');
  await rpc('eth_call', [{}, '0x1']);
  await rpc('eth_chainId');
  await rpc('eth_gasPrice');
  await rpc('eth_estimateGas');
}

for (const children of [3, 4]) test(`full guards and ${children} children: ${children === 3 ? '2392 dispatch' : '2412 unsigned stop'}`, async () => {
  const { now, advance } = clock();
  let signs = 0, sends = 0;
  const provider = pacedProvider(async method => {
    if (method === 'eth_sendRawTransaction') sends++;
    if (method === 'eth_getBlockByNumber') return { timestamp: '0x1' };
  }, now, advance);
  await critical(provider, now);
  const { budget, rpc } = provider, start = now(), before = budget.totals().cu;
  async function attempt() {
    for (let i = 0; i < 2 + children; i++) await rpc('eth_getBlockByNumber', ['0x1', false]);
    await rpc('eth_getLogs');
    budget.reserve(2 * 1091 + 50);
    await guard(rpc);
    signs++;
    await guard(rpc);
    await provider.send('eth_sendRawTransaction', []);
  }
  if (children === 3) {
    await attempt();
    assert.equal(budget.peak(), 2392);
    assert.equal(budget.totals().cu - before, 2392);
    assert.equal(signs, 1);
    assert.equal(sends, 1);
  } else {
    await assert.rejects(attempt(), /DISPATCH_RESERVE/);
    assert.equal(budget.totals().cu - before, 180);
    assert.equal(signs, 0);
    assert.equal(sends, 0);
  }
  assert.equal(now(), start, 'no critical backpressure');
  await provider.close();
});

for (const over of [false, true]) test(over ? 'critical reads cannot consume the reserved 50' : 'exact 2400 dispatch fits', async () => {
  const { now, advance } = clock();
  const provider = pacedProvider(async () => ({ timestamp: '0x1' }), now, advance);
  await critical(provider, now);
  const start = now();
  for (let i = 0; i < 117; i++) await provider.rpc('eth_getCode');
  await provider.rpc('eth_blockNumber');
  if (over) {
    await assert.rejects(provider.rpc('eth_chainId'), /ACCOUNT_QUOTA/);
    await assert.rejects(provider.send('eth_sendRawTransaction', []), /ACCOUNT_QUARANTINE/);
    assert.equal(now(), start);
    assert.equal(provider.budget.peak(), 2350);
    return;
  }
  assert.equal(now(), start);
  await provider.send('eth_sendRawTransaction', []);
  assert.equal(provider.budget.peak(), 2400);
  await provider.rpc('eth_chainId');
  assert.equal(now(), start + 10500, 'idle ceiling applies again immediately after dispatch');
});

test('a timed-out send is charged once and cannot start a new dispatcher after restart', async t => {
  const path = await directory(t), { now, advance } = clock();
  let sends = 0;
  const provider = await openProvider(path, async method => {
    if (method !== 'eth_sendRawTransaction') return { timestamp: '0x1' };
    sends++;
    throw new DOMException('unknown delivery', 'TimeoutError');
  }, now, advance);
  await critical(provider, now);
  await assert.rejects(provider.send('eth_sendRawTransaction', []), { name: 'TimeoutError' });
  await assert.rejects(provider.send('eth_sendRawTransaction', []), /DISPATCH_DENIED/);
  assert.equal(sends, 1);
  assert.deepEqual(provider.budget.totals(), { attempts: 2, cu: 70 });
  await assert.rejects(provider.close(), /ACCOUNT_QUARANTINE/);
  const reopened = await openProvider(path, () => ({ timestamp: '0x1' }), now, advance);
  await reopened.close();
});

test('quote waits only for its four reads; preparation clears all response debt without another quarantine', async () => {
  const { now, advance } = clock();
  const provider = pacedProvider(async () => '0x1', now, advance);
  await provider.drain();
  const start = now();
  await provider.rpc('eth_getCode');
  advance(100);
  for (let i = 0; i < 30; i++) await provider.rpc('eth_getLogs');
  await provider.rpc('eth_getCode');
  await provider.rpc('eth_getBalance');
  await provider.readyForQuote();
  assert.equal(now(), start + 10500);
  await provider.rpc('eth_gasPrice');
  await provider.rpc('eth_getBlockByNumber', ['pending', false]);
  await provider.rpc('eth_estimateGas');
  await provider.rpc('eth_getBlockByNumber', ['pending', false]);
  assert.equal(now(), start + 10500);
  assert.equal(provider.budget.peak(), 1920);
  await provider.readyForPrepare();
  assert.equal(now(), start + 21000);
  await provider.readyForQuote();
  assert.equal(now(), start + 21000);
});

for (const ms of [100, 250, 500, 750, 1000, 2000]) test(`idle pacing keeps ${ms}ms response debt for another 10.5s`, async () => {
  const { now, advance } = clock();
  const reply = Promise.withResolvers();
  let dispatched = 0;
  const provider = pacedProvider(() => { dispatched = now(); return reply.promise; }, now, advance);
  await provider.drain();
  const start = now();
  const pending = Array.from({ length: 32 }, () => provider.rpc('eth_getLogs'));
  advance(ms);
  reply.resolve([]);
  await Promise.all(pending);
  advance(10499);
  await provider.rpc('eth_getBlockByHash');
  assert.equal(dispatched, start + ms + 10500);
  assert.equal(provider.budget.peak(), 1920);
  assert.deepEqual(provider.budget.totals(), { attempts: 33, cu: 1940 });
});

test('out-of-order replies free only their own debit; in-flight charges survive any elapsed time', async () => {
  const { now, advance } = clock();
  const replies = Array.from({ length: 32 }, () => Promise.withResolvers());
  const dispatch = [];
  const provider = pacedProvider(() => {
    dispatch.push(now());
    return replies[dispatch.length - 1]?.promise;
  }, now, advance);
  await provider.drain();
  const pending = replies.map(() => provider.rpc('eth_getLogs'));
  advance(30000);
  assert.throws(() => provider.budget.reserve(481), /DISPATCH_RESERVE/);
  const next = provider.rpc('eth_getLogs');
  assert.equal(dispatch.length, 32);
  await assert.rejects(provider.drain(), /ACCOUNT_BUSY/);
  replies[31].resolve();
  await next;
  assert.equal(dispatch[32], 12500 + 30000 + 10500);
  assert.throws(() => provider.budget.reserve(481), /DISPATCH_RESERVE/);
  for (const reply of replies) reply.resolve();
  await Promise.all(pending);
  const last = now();
  await provider.drain();
  assert.equal(now(), last + 12500);
});

test('exclusive close waits for the last response and quarantine, then cold restart drains afresh', async t => {
  const path = await directory(t), { now, advance } = clock();
  const reply = Promise.withResolvers();
  const open = () => openProvider(path, () => reply.promise, now, advance);
  const first = await open();
  await assert.rejects(first.rpc('eth_chainId'), /ACCOUNT_QUARANTINE/);
  await first.drain();
  const pending = first.rpc('eth_chainId');
  const closing = first.close();
  advance(20000);
  const during = await open();
  await during.close();
  reply.resolve('0xaa36a7');
  await pending;
  await closing;
  assert.equal(now(), 12500 + 20000 + 12500 + 12500);
  await assert.rejects(first.rpc('eth_chainId'), /ACCOUNT_QUARANTINE/);
  const second = await open();
  await assert.rejects(second.rpc('eth_chainId'), /ACCOUNT_QUARANTINE/);
  await second.drain();
  assert.equal(await second.rpc('eth_chainId'), '0xaa36a7');
  await second.close();
});

for (const fault of ['timeout', 'clock rollback']) test(`${fault} leaves debt across restart, with no retry`, async t => {
  const path = await directory(t), { now, advance } = clock();
  let attempts = 0;
  const open = () => openProvider(path, async () => {
    attempts++;
    if (fault === 'timeout') throw Object.assign(new Error('TIMEOUT'), { code: 'ETIMEDOUT' });
    advance(-1);
  }, now, advance);
  const provider = await open();
  await provider.drain();
  await assert.rejects(provider.rpc('eth_getBlockByNumber', ['0x1', false]), fault === 'timeout' ? /TIMEOUT/ : /ACCOUNT_CLOCK/);
  advance(86400000);
  await assert.rejects(provider.rpc('eth_chainId'), /ACCOUNT_QUARANTINE/);
  await assert.rejects(provider.close(), /ACCOUNT_QUARANTINE/);
  const next = await openProvider(path, () => ({ timestamp: '0x1' }), now, advance);
  await next.close();
  assert.equal(attempts, 1);
});

test('abrupt process exit during dispatch never releases the account for a new process', async t => {
  const path = await directory(t);
  const module = new URL('../scripts/sc10_option_b_provider.mjs', import.meta.url);
  const child = `
    const { openProvider } = await import(process.argv[1]);
    let time = 0;
    const provider = await openProvider(process.argv[2], () => process.exit(17), () => time, ms => { time += ms; });
    await provider.drain();
    await provider.rpc('eth_chainId');`;
  await assert.rejects(promisify(execFile)(process.execPath, ['--input-type=module', '-e', child, module.href, path]), { code: 17 });
  const next = await openProvider(path, () => ({ timestamp: '0x1' }));
  await next.close();
});

test('a writable or aliased campaign directory cannot own a dispatcher', async t => {
  const path = await directory(t);
  const alias = join(path, 'alias');
  await symlink(path, alias);
  await assert.rejects(openProvider(alias, assert.fail), /PROVIDER_DIRECTORY/);
  await chmod(path, 0o770);
  await assert.rejects(openProvider(path, assert.fail), /PROVIDER_DIRECTORY/);
});
