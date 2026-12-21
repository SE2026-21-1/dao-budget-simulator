import assert from 'node:assert/strict';
import test from 'node:test';
import { inventory, measure, schedule } from './helpers/sc10-academic-budget.mjs';

const rows = inventory();
test('renounce and seed cannot lose the handover or pending zero-executor checks at a later gate', () => {
  for (const id of ['B11', 'B12', 'B17']) {
    const waves = schedule(rows.find(row => row.id === id));
    for (const gate of ['load', 'sign', 'signed', 'dispatch']) {
      const reads = waves.filter(w => w.gate === gate).flatMap(w => w.reads);
      for (const tag of ['H', 'pending']) {
        for (const predicate of ['Timelock.EXECUTOR.zero', 'Treasury.SPENDER.Timelock', 'Timelock.ADMIN.Timelock',
          'Treasury.ADMIN.Timelock', 'Timelock.PROPOSER.Governor', 'Timelock.CANCELLER.Governor',
          ...(id === 'B17' ? ['BUD.balanceOf.funding', 'BUD.balanceOf.Treasury'] : [])])
          assert.ok(reads.some(([m, key, block]) => m === 'call' && key === predicate && block === tag), `${id} ${gate} ${predicate} ${tag}`);
      }
    }
  }
});

test('fresh nonce belongs to the actual signer and CREATE collision checks include pending', () => {
  for (const [id, signer] of [['F6', 'deployer'], ['B5', 'deployer'], ['B16', 'D'], ['B17', 'funding']]) {
    const waves = schedule(rows.find(row => row.id === id));
    const pending = waves.flatMap(w => w.reads).filter(([m,, tag]) => m === 'getTransactionCount' && tag === 'pending');
    assert.equal(pending.filter(([, account]) => account === signer).length, 4);
    if (id === 'B5') assert.equal(pending.filter(([, account]) => account === 'Governor').length, 4);
  }
});

test('paced bursts fit a rolling window even at low RTT, including across gates', () => {
  assert.equal(rows.length, 23);
  for (const row of rows) for (const rtt of [1, 113, 211]) {
    const waves = schedule(row, rtt);
    const peak = Math.max(...waves.map(({ start }) => waves.reduce((sum, w) =>
      sum + (w.start >= start && w.start < start + 10000 ? w.cu : 0), 0)));
    assert.equal(measure(row, rtt).peak10s, peak);
    assert.ok(peak <= 3000);
    assert.ok(waves.every(w => w.reads.length <= 4));
  }
});
