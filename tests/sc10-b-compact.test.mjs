import assert from 'node:assert/strict';
import test from 'node:test';
import { Transaction, Wallet, ZeroAddress, ZeroHash, getCreateAddress, id, toQuantity } from 'ethers';
import { validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { audit, guard } from './helpers/sc10-b-guard.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';

const review = { approvedTipWei: 7 };
const methods = ['eth_getTransactionCount', 'eth_getCode', 'eth_getBalance'];
const funding = fundingFixture();
const block = n => ({ number: toQuantity(n), hash: id(String(n)), parentHash: id(String(n - 1)),
  stateRoot: id('root'), transactions: [] });

function meter(tip, read, change, override) {
  const events = [];
  let frame = 0;
  async function rpc(method, params = []) {
    const [arg, tag] = params;
    if (method === 'eth_call') assert.notEqual(tag, 'pending');
    if (method === 'eth_getBlockByNumber' && arg === 'pending') {
      const candidate = { number: toQuantity(BigInt(tip.number) + 1n), parentHash: tip.hash, stateRoot: ZeroHash,
        timestamp: '0x1234', baseFeePerGas: '0x1', gasLimit: '0x3938700', gasUsed: '0x0', miner: ZeroAddress,
        mixHash: ZeroHash, parentBeaconBlockRoot: ZeroHash, blobGasUsed: '0x0', excessBlobGas: '0x0',
        transactions: [], withdrawals: [] };
      if (tag) {
        frame++;
        change?.(candidate, frame);
      }
      return candidate;
    }
    if (tag === 'pending' && methods.includes(method)) {
      events.push([method, arg]);
      const value = override?.(method, arg, frame);
      if (value !== undefined) return value;
    }
    return read(method, params);
  }
  return { rpc, events, frames: () => frame };
}

async function prepare({ change, override, compact = true, price = 100000000n } = {}) {
  const { accounts, profile, options } = funding;
  const observed = meter(block(14), (method, params) => method === 'eth_getBlockByNumber'
    ? block(params[0] === 'latest' ? 14 : Number(params[0])) : options.rpc(method, params), change, override);
  const { admit, boundary } = await guard({ accounts, profile }, profile.funding, [], observed.rpc, undefined,
    compact ? { compact, review } : undefined);
  await admit(price);
  return { ...observed, boundary };
}

function checkReads(events, { accounts, profile }, focus) {
  const all = [...Object.values(accounts), ...profile.creates.map(c => c.address)];
  for (const method of methods) {
    const expected = method === 'eth_getTransactionCount' || !focus ? all : focus;
    const actual = events.filter(([name]) => name === method).map(([, address]) => address);
    assert.deepEqual(actual.sort(), expected.toSorted(), method);
  }
}

for (const compact of [false, true]) test(`funding: both R2 pairs, compact=${compact}`, async () => {
  const { boundary, events, frames } = await prepare({ compact });
  await boundary('PRE_SIGN');
  checkReads(events, funding);
  events.length = 0;
  const { from, to } = funding.profile.funding[0];
  await boundary('PRE_DISPATCH', () => assert.equal(frames(), 3));
  checkReads(events, funding, compact ? [from, to] : undefined);
  assert.equal(frames(), 4);
});

test('compact bootstrap: repeat the predicted CREATE account, not just the sender', async () => {
  const { campaignFixture } = await import('./helpers/sc10-bootstrap-synthetic.mjs');
  const { f, options } = await campaignFixture(0);
  const context = validateCaseProfile(options), { profile } = context;
  const { records } = JSON.parse(options.fundingJournalBytes);
  const tip = await f.rpc('eth_getBlockByNumber', ['latest', false]);
  const { rpc, events, frames } = meter(tip, async (method, params) => {
    if (method === 'eth_getBlockByNumber') return { ...await f.rpc(method, params), stateRoot: id('root') };
    if (method === 'eth_estimateGas') return '0x5208';
    if (method === 'eth_gasPrice') return '0x1';
    if (method === 'eth_getTransactionCount' || method === 'eth_getBalance') {
      if (profile.creates.some(c => c.address === params[0])) return '0x0';
      if (method === 'eth_getBalance') return options.rpc(method, params);
    }
    return f.rpc(method, params);
  });
  const gate = await audit(context, records, rpc, undefined, options.root);
  const { admit, boundary } = await guard(context, [...profile.funding, ...profile.bootstrap], records, rpc, gate,
    { compact: true, review });
  await admit(100000000n);
  events.length = 0;
  await boundary('PRE_SIGN');
  checkReads(events, context);
  events.length = 0;
  await boundary('PRE_DISPATCH');
  const { from, nonce } = profile.bootstrap[0];
  checkReads(events, context, [from, getCreateAddress({ from, nonce })]);
  assert.equal(frames(), 4);
});

test('compact: keep the reviewed tip and require complete execution inputs', async () => {
  const { boundary } = await prepare({ price: 7n });
  await assert.rejects(boundary('PRE_SIGN'), /SIGNED_PRICE_BELOW_REVIEWED_TIP/);
  for (const field of ['mixHash', 'miner', 'timestamp', 'gasUsed', 'gasLimit', 'baseFeePerGas', 'parentBeaconBlockRoot']) {
    const gate = await prepare({ change: pending => { delete pending[field]; } });
    await assert.rejects(gate.boundary('PRE_SIGN'), /PENDING_EXECUTION_INPUTS|NONCANONICAL_RPC_QUANTITY/);
  }
});

test('compact: reject execution drift on any R2 close or re-open, even with ROOT_ZERO', async () => {
  for (const [key, value] of Object.entries({ timestamp: '0x1235', baseFeePerGas: '0x2', gasLimit: '0x3938701',
    gasUsed: '0x1', miner: '0x' + '12'.repeat(20), mixHash: id('random'), parentBeaconBlockRoot: id('beacon'),
    excessBlobGas: '0x1', blobGasUsed: '0x1', stateRoot: id('state'), withdrawals: [
      { address: ZeroAddress, index: '0x0', validatorIndex: '0x1', amount: '0x1' }] })) {
    for (const at of [2, 3, 4]) {
      const { boundary } = await prepare({ change: (pending, frame) => { if (frame === at) pending[key] = value; } });
      if (at > 2) await boundary('PRE_SIGN');
      const phase = at === 2 ? 'PRE_SIGN' : 'PRE_DISPATCH';
      await assert.rejects(boundary(phase), /PENDING_EXECUTION_DRIFT/, `${key} at ${at}`);
      await assert.rejects(boundary(phase), /NOT_ADMITTED/);
    }
  }
});

test('compact: authenticated pending envelopes cannot disappear or change order', async () => {
  const transactions = await Promise.all([0, 1].map(async i => {
    const wallet = new Wallet(id(`SC10_PUBLIC_COMPACT_FIXTURE_${i}`));
    const tx = Transaction.from(await wallet.signTransaction({ type: 0, chainId: 11155111, nonce: 0,
      gasPrice: 10n, gasLimit: 21000n, to: ZeroAddress }));
    return { type: '0x0', chainId: '0xaa36a7', hash: tx.hash, from: tx.from, to: tx.to, nonce: '0x0',
      gasPrice: '0xa', gas: '0x5208', value: '0x0', input: '0x', r: tx.signature.r, s: tx.signature.s,
      v: toQuantity(tx.signature.networkV) };
  }));
  for (const changed of [transactions.toReversed(), transactions.slice(1)]) {
    const gate = await prepare({ change: (pending, frame) => {
      pending.transactions = frame === 4 ? changed : transactions;
    } });
    await gate.boundary('PRE_SIGN');
    await assert.rejects(gate.boundary('PRE_DISPATCH'), /PENDING_EXECUTION_DRIFT/);
  }
});

test('compact: non-participant nonces and both endpoints still gate dispatch', async () => {
  const { accounts, profile } = funding;
  for (const [method, address, value, reason] of [
    ['eth_getTransactionCount', accounts.outsider, '0xff', /NONCE_DRIFT/],
    ['eth_getTransactionCount', profile.creates[4].address, '0x1', /NONCE_DRIFT/],
    ['eth_getBalance', accounts.A, '0x1', /BALANCE_DRIFT/],
    ['eth_getCode', accounts.deployer, '0x60', /CODE_DRIFT/],
  ]) {
    const { boundary } = await prepare({ override: (name, arg, frame) =>
      frame === 3 && name === method && arg === address ? value : undefined });
    await boundary('PRE_SIGN');
    await assert.rejects(boundary('PRE_DISPATCH'), reason);
  }
});
