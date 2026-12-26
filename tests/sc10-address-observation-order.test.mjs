import test from 'node:test';
import assert from 'node:assert/strict';
import { readIndependent } from '../scripts/sc10_independent_reads.mjs';

const turn = () => new Promise(resolve => setImmediate(resolve));
test('latest/pending observations of the same address cannot overlap, including case aliases', async () => {
  const calls = [], release = [], active = new Set();
  const input = ['0xAa', '0xBb', '0xCc', '0xDd', '0xEe'].flatMap(address => [
    ['eth_getCode', [address, 'latest']], ['eth_getCode', [address.toLowerCase(), 'pending']],
    ['eth_getBalance', [address, 'latest']], ['eth_getBalance', [address, 'pending']],
  ]);
  let peak = 0;
  const pending = readIndependent(async (method, params) => {
    const address = params[0].toLowerCase();
    assert(!active.has(address), 'a later observation overtook its earlier observation');
    active.add(address); peak = Math.max(peak, active.size); calls.push([method, [...params]]);
    await new Promise(resolve => release.push(() => { active.delete(address); resolve(); }));
    return `${method}:${params.join(':')}`;
  }, input);
  assert.equal(calls.length, 4);
  while (calls.length < input.length || release.length) {
    const current = release.splice(0); for (const finish of current.reverse()) finish();
    await turn();
  }
  const results = await pending;
  assert.equal(peak, 4); assert.equal(active.size, 0);
  assert.deepEqual(results, input.map(([method, params]) => `${method}:${params.join(':')}`));
  for (const address of ['0xaa', '0xbb', '0xcc', '0xdd', '0xee']) {
    assert.deepEqual(calls.filter(([, params]) => params[0].toLowerCase() === address),
      input.filter(([, params]) => params[0].toLowerCase() === address));
  }
});

test('failure drains started observations without dispatching a later observation of any address', async () => {
  let rejectFirst; const releases = [], calls = [];
  const input = ['a','b','c','d','e'].flatMap(address => [
    ['eth_getCode', [address, 'latest']], ['eth_getCode', [address, 'pending']],
  ]);
  const failure = new Error('SYNTHETIC_TIMEOUT');
  const pending = readIndependent((method, params) => {
    calls.push([method, [...params]]);
    return new Promise((resolve, reject) => {
      if (params[0] === 'a') rejectFirst = reject;
      else releases.push(resolve);
    });
  }, input);
  let settled = false; const observed = pending.catch(error => { settled = true; assert.equal(error, failure); });
  rejectFirst(failure); await turn(); assert.equal(settled, false);
  releases.forEach(resolve => resolve('0x')); await observed;
  assert.equal(settled, true); assert.equal(calls.length, 4);
  assert(calls.every(([, params]) => params[1] === 'latest'));
});
