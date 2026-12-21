import assert from 'node:assert/strict';
import test from 'node:test';
import { Transaction, ZeroAddress, id, toQuantity } from 'ethers';
import { accounts, fixture, interfaces } from './helpers/sc10-bootstrap-synthetic.mjs';
import { syntheticActors } from './helpers/sc10-case-fork.mjs';
import { createImpactGate, fundingFrameR2, impactGate } from './helpers/sc10-impact.mjs';

// Separate public test actors, not the nine in the bootstrap fixture.
const { wallets } = syntheticActors();
async function unrelated(type, value) {
  const fees = type === 2 ? { maxFeePerGas: 10n, maxPriorityFeePerGas: 1n } : { gasPrice: 10n };
  const tx = Transaction.from(await wallets.A.signTransaction({ chainId: 11155111, type, nonce: 0,
    to: wallets.B.address, gasLimit: 21000n, value, ...fees }));
  return { hash: tx.hash, from: tx.from, to: tx.to, type: toQuantity(tx.type), chainId: toQuantity(tx.chainId),
    gas: toQuantity(tx.gasLimit), value: toQuantity(tx.value), nonce: toQuantity(tx.nonce), input: tx.data,
    ...(type === 2 ? { accessList: [], maxPriorityFeePerGas: toQuantity(tx.maxPriorityFeePerGas),
      maxFeePerGas: toQuantity(tx.maxFeePerGas) } : { gasPrice: toQuantity(tx.gasPrice) }),
    r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.networkV ?? tx.signature.yParity),
    blockHash: null, blockNumber: null, transactionIndex: null };
}
const payment = await unrelated(0, 1n), replacement = await unrelated(2, 2n);

// Extend the exact e17 read fixture with candidate blocks and address-array log filters.
function observation(prefix, pending = () => []) {
  const f = fixture(prefix), read = f.rpc;
  let frame = 0;
  f.rpc = async (method, params = []) => {
    const [arg, tag] = params;
    if (method === 'eth_getBlockByNumber' && arg === 'pending') {
      assert.equal(tag, true);
      const tip = await read(method, ['latest', false]);
      return { number: toQuantity(BigInt(tip.number) + 1n), parentHash: tip.hash, stateRoot: id(`pending-${frame}`),
        miner: ZeroAddress, withdrawals: [], gasLimit: '0x3938700', baseFeePerGas: '0x1', transactions: pending(frame++, f) };
    }
    if (method === 'eth_getBlockByNumber' && arg === 'latest')
      return { ...await read(method, params), stateRoot: id('tip') };
    const create = f.context.profile.creates.findIndex(c => c.address === arg);
    if (create >= 0 && method === 'eth_getTransactionCount') return create < prefix ? '0x1' : '0x0';
    if (create >= 0 && method === 'eth_getBalance') return '0x0';
    if (method === 'eth_getLogs' && Array.isArray(arg.address))
      return f.activeReceipts.flatMap(r => r.logs).filter(log => arg.address.includes(log.address) &&
        BigInt(log.blockNumber) >= BigInt(arg.fromBlock) && BigInt(log.blockNumber) <= BigInt(arg.toBlock));
    return read(method, params);
  };
  return f;
}
function alter(f, change) {
  const read = f.rpc;
  f.rpc = async (method, params = []) => change(method, params, await read(method, params));
}

test('full e17 proof accepts changing unrelated EOA traffic and pending roots, not authority', async () => {
  for (const tx of [payment, replacement]) {
    const proof = await impactGate(observation(3, i => i ? [tx] : []));
    assert.equal(proof.confirmedPrefix, 3);
    assert.equal(proof.status, 'NOT_AUTHORIZED');
    assert.equal(proof.canSend || proof.canSign || proof.canResume, false);
  }
});

for (const [name, change, error] of [
  ['actor replacement', () => ({ from: accounts.A }), /DIRECT_SENDER/],
  ['payment into actor', () => ({ to: accounts.recipient }), /DIRECT_TARGET/],
  ['future CREATE target', f => ({ to: f.context.profile.creates[4].address }), /DIRECT_TARGET/],
  ['contract creation', () => ({ to: null }), /INDIRECT_CREATE/],
  ['authorization list', () => ({ authorizationList: [{ address: accounts.A }] }), /INDIRECT_AUTHORIZATION/],
  ['delegated authorization type', () => ({ type: '0x4' }), /INDIRECT_AUTHORIZATION/],
  ['calldata', () => ({ input: '0x1234' }), /INDIRECT_CALL/],
  ['precompile', () => ({ to: '0x0000000000000000000000000000000000000001' }), /INDIRECT_CALL/],
  ['opaque transaction type', () => ({ type: '0x7e' }), /PENDING_UNKNOWN/],
  ['forged RPC sender', () => ({ from: wallets.D.address }), /UNKNOWN_IDENTITY/],
  ['omitted destination', () => ({ to: undefined }), /PENDING_UNKNOWN/],
]) test(`pending impact HOLD: ${name}`, () => assert.rejects(impactGate(observation(0,
  (_, f) => [{ ...payment, ...change(f) }])), error));

test('fixed-head R2 retains sender/nonce history across gaps without freezing candidate counts', async () => {
  for (const frames of [[[], [payment], [replacement], [replacement]],
    [[payment], [], [], [replacement]], [[], [payment], [], [replacement]]]) {
    const f = observation(0, i => frames[i]);
    const read = previous => fundingFrameR2(f.rpc, f.context.profile, undefined, previous);
    let previous;
    for (const transactions of frames) {
      if (transactions[0] === replacement) {
        await assert.rejects(read(previous), { code: 'PENDING_REPLACEMENT' });
        break;
      }
      previous = await read(previous);
      assert.equal(previous.total, transactions.length);
    }
  }
});

test('a visible replacement, partial candidate or newly competing signer at the closing frame stops the gate', async () => {
  await assert.rejects(impactGate(observation(0, i => [i ? replacement : payment])), /PENDING_REPLACEMENT/);
  await assert.rejects(impactGate(observation(0, i => i ? [payment.hash] : [])), /PENDING_UNKNOWN/);
  await assert.rejects(impactGate(observation(0, i => i ? [{ ...payment, from: accounts.deployer }] : [])), /DIRECT_SENDER/);
});

test('empty pending blocks require explicit withdrawal coverage at entry and close', async () => {
  assert.equal((await impactGate(observation(0))).status, 'NOT_AUTHORIZED');
  for (const sample of [1, 2]) {
    for (const withdrawals of [undefined, null, [{ address: accounts.A }]]) {
      const f = observation(0);
      let seen = 0;
      alter(f, (method, [tag], block) => {
        if (method === 'eth_getBlockByNumber' && tag === 'pending' && ++seen === sample) {
          if (withdrawals === undefined) delete block.withdrawals;
          else block.withdrawals = withdrawals;
        }
        return block;
      });
      await assert.rejects(impactGate(f), withdrawals ? /PENDING_DIRECT_WITHDRAWAL/ : /PENDING_UNKNOWN_WITHDRAWALS/);
      assert.equal(seen, sample);
    }
  }
});

test('a fee recipient or withdrawal into an actor is relevant even without a direct transfer', async () => {
  for (const credit of [{ miner: accounts.deployer }, { withdrawals: [{ address: accounts.A }] }]) {
    const f = observation(0, () => [payment]);
    alter(f, (m, [tag], block) => m === 'eth_getBlockByNumber' && tag === 'pending' ? { ...block, ...credit } : block);
    await assert.rejects(impactGate(f), /PENDING_DIRECT_(BENEFICIARY|WITHDRAWAL)/);
  }
});

test('a no-calldata transfer to a delegated or code-bearing endpoint is not unrelated', async () => {
  for (const tag of ['pending', 'latest']) {
    const f = observation(0, () => [payment]);
    alter(f, (m, [address, height], value) => m === 'eth_getCode' && address === payment.to.toLowerCase() &&
      (tag === 'pending' ? height === tag : height !== 'pending') ? '0xef0100' : value);
    await assert.rejects(impactGate(f), /INDIRECT_CODE/);
  }
});

test('same header and journal still require fresh pending role, delegation and balance calls', async () => {
  for (const [prefix, key, method, args, changed] of [
    [8, 'Timelock', 'hasRole', f => [id('EXECUTOR_ROLE'), f.context.profile.creates[4].address], true],
    [13, 'GOV', 'delegates', () => [accounts.A], ZeroAddress],
    [3, 'BUD', 'balanceOf', f => [f.context.profile.creates[2].address], 1n],
  ]) {
    const f = observation(prefix), gate = createImpactGate(f.root);
    await gate(f);
    const iface = interfaces[key], data = iface.encodeFunctionData(method, args(f));
    alter(f, (m, [call, tag], value) => m === 'eth_call' && tag === 'pending' && call.data === data &&
      call.to === f.context.profile.manifestTemplate.contracts[key].address ? iface.encodeFunctionResult(method, [changed]) : value);
    await assert.rejects(gate(f), /PENDING_DEPENDENCY_DRIFT/);
  }
});

test('pre-renounce audit does not let an unchanged head hide a later role contradiction or receipt drift', async () => {
  const f = observation(10), gate = createImpactGate(f.root);
  const proof = await gate(f);
  assert.equal(proof.sourceAudits[0].stage, 'bootstrap');
  const role = interfaces.Timelock.encodeFunctionData('hasRole', [id('EXECUTOR_ROLE'), ZeroAddress]);
  alter(f, (m, [call, tag], value) => m === 'eth_call' && tag !== 'pending' && call.data === role
    ? interfaces.Timelock.encodeFunctionResult('hasRole', [true]) : value);
  await assert.rejects(gate(f), /CHECKPOINT_DEPENDENCY_DRIFT/);
  f.activeReceipts[1].gasUsed = '0x1';
  await assert.rejects(gate(f), /DELTA_IDENTITY/);
});

test('K2 needs an intact child link; an orphaned checkpoint or stale pending parent cannot pass', async () => {
  for (const [tag, error] of [['0x7', /CHECKPOINT_ANCESTRY/], ['pending', /PENDING_FRAME/]]) {
    const f = observation(0);
    alter(f, (m, [number], block) => m === 'eth_getBlockByNumber' && number === tag ? { ...block, parentHash: id('fork') } : block);
    await assert.rejects(impactGate(f), error);
  }
  const f = observation(3), gate = createImpactGate(f.root);
  const { anchor } = await gate(f);
  alter(f, (m, [number], value) => m === 'eth_getBlockByNumber' && number === toQuantity(BigInt(anchor.number))
    ? { ...value, hash: id('orphan') } : value);
  await assert.rejects(gate(f), /CHECKPOINT_ANCESTRY/);
});

test('a future CREATE cannot already have a pending nonce or balance', async () => {
  for (const method of ['eth_getTransactionCount', 'eth_getBalance']) {
    const f = observation(3);
    alter(f, (m, [address, tag], value) => m === method && tag === 'pending' && address === f.context.profile.creates[4].address ? '0x1' : value);
    await assert.rejects(impactGate(f), /CREATE_(NONCE_COLLISION|BALANCE_DRIFT)/);
  }
});

test('the canonical checkpoint input never incorporates an unresolved tail', async () => {
  const f = observation(3);
  f.journal.records.push({ status: 'SIGNED', transactionHash: payment.hash });
  await assert.rejects(impactGate(f), /CHECKPOINT_TAIL_HOLD/);
});
