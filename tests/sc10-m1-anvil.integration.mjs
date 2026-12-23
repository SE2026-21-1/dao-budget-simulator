// Explicit offline integration: owned child only, no fork, signature or submission.
import assert from 'node:assert/strict';
import test from 'node:test';
import { rm } from 'node:fs/promises';
import { id, toBeHex, toQuantity } from 'ethers';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { estimateOffer } from '../scripts/sc10_case_execution.mjs';
import { quantity } from '../scripts/sc10_case_profile.mjs';
import { orderFor } from './helpers/sc10-b-guard.mjs';
import { createOfflineCase, freshDisposableCase } from './helpers/sc10-case-fork.mjs';

async function historical(rpc, address) {
  const tip = quantity(await rpc('eth_blockNumber'));
  const h = tip - 2n, number = toQuantity(h);
  const anchor = await rpc('eth_getBlockByNumber', [number, false]);
  assert.equal(anchor.number, number);
  assert.deepEqual(await rpc('eth_getBlockByHash', [anchor.hash, false]), anchor);
  for (const selector of [number, { blockHash: anchor.hash, requireCanonical: true }]) {
    const word = await rpc('eth_call', [{ data: '0x4360005260206000f3' }, selector]);
    assert.equal(word, toBeHex(h, 32));
  }
  // No transactions were mined: this covers only the bounded empty-result path.
  const filter = { address, fromBlock: number, toBlock: number, topics: [id('Transfer(address,address,uint256)')] };
  assert.deepEqual(await rpc('eth_getLogs', [filter]), []);
  assert.deepEqual(await rpc('eth_getBlockByNumber', [number, false]), anchor);
  assert.equal(quantity(await rpc('eth_blockNumber')), tip);
}

async function transfers(t, rpc, from, other, balance, gasPrice) {
  assert.notEqual(from, other);
  assert.equal(quantity(await rpc('eth_getBalance', [from, 'pending'])), balance);
  for (const to of [from, other]) {
    assert.equal(await rpc('eth_getCode', [to, 'pending']), '0x');
    for (const explicit of [false, true]) {
      const tx = { from, to, data: '0x', value: '0x0' };
      if (explicit) tx.gasPrice = gasPrice;
      const label = `${balance ? 'funded' : 'zero'} ${from === to ? 'self' : 'distinct'} ${explicit ? 'gasPrice' : 'omitted'}`;
      // An EOA fast path may return intrinsic gas even without fee coverage.
      // Record that distinction rather than inferring affordability from success.
      let gas;
      try { gas = await rpc('eth_estimateGas', [tx, 'pending']); }
      catch (error) {
        if (balance || !explicit) throw error;
        assert.match(error.message, /^eth_estimateGas: .*?(insufficient funds|insufficient balance|gas required exceeds allowance)/i);
        t.diagnostic(`${label}: fee coverage rejected`);
        continue;
      }
      assert.equal(quantity(gas), 21000n, label);
      t.diagnostic(`${label}: ${quantity(gas)}`);
    }
  }
}

test('M1 local Anvil: EOA controls, canonical NUMBER, bounded logs and e17 estimate-only operations', async t => {
  const node = await createOfflineCase();
  t.after(async () => {
    await node.close();
    await rm(node.directory, { recursive: true });
  });
  const { rpc, report } = node;
  assert.equal(report.endpoint, null);
  const { context } = await freshDisposableCase(node, PROFILE_TTL480);
  const { profile, accounts } = context;
  const price = BigInt(profile.policy.feeCapWei);
  const balance = BigInt(profile.policy.planningCeilingWei);
  await historical(rpc, accounts.A);
  await transfers(t, rpc, accounts.A, accounts.B, 0n, toQuantity(price));
  await rpc('anvil_setBalance', [accounts.A, toQuantity(balance)]);
  await rpc('anvil_mine', ['0x1']);
  await transfers(t, rpc, accounts.A, accounts.B, balance, toQuantity(price));

  const quote = async (op, override) => {
    let gas;
    const read = async (method, params) => {
      if (method !== 'eth_estimateGas') {
        assert.ok(method === 'eth_gasPrice' || method === 'eth_getBlockByNumber');
        return rpc(method, params);
      }
      const [tx, tag] = params;
      assert.equal(tag, 'pending');
      assert.equal(tx.gasPrice, toQuantity(price));
      assert.equal(tx.nonce, toQuantity(BigInt(op.nonce)));
      assert.equal(tx.to ?? null, op.to);
      assert.equal(tx.data, op.data);
      gas = await rpc(method, override ? [...params, override] : params);
      return gas;
    };
    assert.equal(await estimateOffer(read, context, orderFor(op), op, price), price);
    t.diagnostic(`${op.label}${override ? ' (local state override)' : ''}: ${quantity(gas)}`);
    return quantity(gas);
  };
  // Simulate each unsigned row at its planned nonce without creating a
  // signature or sending. Carry returned code only, not constructor storage.
  const overrides = {};
  let maximumDebit = 0n;
  for (const op of [...profile.funding, ...profile.bootstrap.slice(0, 5)]) {
    assert.equal(op.from, accounts.deployer);
    maximumDebit += BigInt(op.valueWei) + BigInt(op.gasLimit) * price;
    assert.ok(maximumDebit <= balance);
    overrides[op.from] = { nonce: toQuantity(BigInt(op.nonce)) };
    const estimate = await quote(op, overrides);
    if (op.to !== null) {
      assert.ok(estimate >= 21000n);
      continue;
    }
    assert.ok(estimate > 53000n);
    const runtime = await rpc('eth_call', [{ from: op.from, data: op.data }, 'pending', overrides]);
    assert.match(runtime, /^0x[0-9a-f]+$/);
    const { address } = profile.creates.find(c => c.role === op.createdRole);
    overrides[address] = { code: runtime };
  }
  // B13 delegation must execute GOV runtime rather than an empty account.
  const delegate = profile.bootstrap[12];
  assert.equal(delegate.from, accounts.A);
  assert.equal(await rpc('eth_getCode', [delegate.to, 'pending']), '0x');
  const empty = quantity(await rpc('eth_estimateGas', [{ from: delegate.from, to: delegate.to,
    data: delegate.data, value: '0x0', nonce: '0x0', gasPrice: toQuantity(price) }, 'pending']));
  assert.ok(await quote(delegate, { [delegate.to]: overrides[delegate.to] }) > empty);
  assert.equal(await rpc('eth_getCode', [delegate.to, 'pending']), '0x');
  for (const actor of [accounts.A, accounts.deployer]) {
    assert.equal(await rpc('eth_getTransactionCount', [actor, 'pending']), '0x0');
    assert.equal(quantity(await rpc('eth_getBalance', [actor, 'pending'])), balance);
  }
  assert.deepEqual(report.sends, []);
  assert.equal(report.remoteMutations, 0);
});
