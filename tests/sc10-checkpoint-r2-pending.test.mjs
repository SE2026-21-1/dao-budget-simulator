import assert from 'node:assert/strict';
import test from 'node:test';
import { Transaction, ZeroAddress, id, toQuantity } from 'ethers';
import { accounts, fixture, interfaces, wallets } from './helpers/sc10-bootstrap-synthetic.mjs';
import { syntheticActors } from './helpers/sc10-case-fork.mjs';
import { createImpactGate, fundingFrame, fundingFrameR2 } from './helpers/sc10-impact.mjs';
import { observationGate } from '../scripts/sc10_observation.mjs';

// Distinct public fixture wallets: the sponsor is never one of the protected nine.
const outside = syntheticActors().wallets;
const chainId = 11155111;
const parity = sig => ({ r: sig.r, s: sig.s, yParity: toQuantity(sig.yParity) });
async function background(type, nonce, overrides = {}) {
  const tx = Transaction.from(await outside.A.signTransaction({ type, chainId, nonce, to: outside.B.address,
    data: '0xf00dbabe', gasLimit: 100000n, maxFeePerGas: 10n, maxPriorityFeePerGas: 1n, ...overrides }));
  return { hash: tx.hash, type: toQuantity(type), chainId: toQuantity(chainId), from: tx.from, to: tx.to,
    nonce: toQuantity(nonce), gas: toQuantity(tx.gasLimit), value: toQuantity(tx.value), input: tx.data,
    maxFeePerGas: '0xa', maxPriorityFeePerGas: '0x1', accessList: tx.accessList, ...parity(tx.signature),
    ...(type === 3 && { blobVersionedHashes: tx.blobVersionedHashes, maxFeePerBlobGas: toQuantity(tx.maxFeePerBlobGas) }),
    ...(type === 4 && { authorizationList: tx.authorizationList.map(auth => ({ address: auth.address,
      nonce: toQuantity(auth.nonce), chainId: toQuantity(auth.chainId), ...parity(auth.signature) })) }) };
}
const delegate = async (signer, address) => background(4, 3, {
  authorizationList: [await signer.authorize({ address, nonce: 0, chainId })],
});
const call = await background(2, 0, { accessList: [{ address: outside.C.address, storageKeys: [id('key')] }] });
const blob = await background(3, 1, { blobVersionedHashes: ['0x01' + 'aa'.repeat(31)], maxFeePerBlobGas: 5n });
const creation = await background(2, 2, { to: null });
const delegation = await delegate(outside.C, outside.D.address);
const traffic = [call, { ...blob, blockNumber: '0x9', blockHash: null, transactionIndex: '0x1' }, creation, delegation];

function sample(prefix = 0) {
  const f = fixture(prefix), read = f.rpc, profile = f.context.profile;
  f.pending = { transactions: traffic, miner: null, withdrawals: [], gasLimit: '0x3938700', baseFeePerGas: '0x1' };
  f.rpc = async (method, params = []) => {
    const [arg] = params;
    if (method === 'eth_getBlockByNumber' && arg === 'pending') {
      assert.equal(params[1], true);
      const tip = await read(method, ['latest', false]);
      return { number: toQuantity(BigInt(tip.number) + 1n), parentHash: tip.hash, stateRoot: id('pending'), ...f.pending };
    }
    if (method === 'eth_getBlockByNumber' && arg === 'latest') return { ...await read(method, params), stateRoot: id('latest') };
    const index = profile.creates.findIndex(c => c.address === arg);
    if (index >= 0 && method === 'eth_getTransactionCount') return index < prefix ? '0x1' : '0x0';
    if (index >= 0 && method === 'eth_getBalance') return '0x0';
    if (method === 'eth_getLogs' && Array.isArray(arg.address)) return f.activeReceipts.flatMap(r => r.logs).filter(log =>
      arg.address.includes(log.address) && BigInt(log.blockNumber) >= BigInt(arg.fromBlock) && BigInt(log.blockNumber) <= BigInt(arg.toBlock));
    return read(method, params);
  };
  f.frame = previous => fundingFrameR2(f.rpc, profile, profile.bootstrap[prefix], previous);
  return f;
}

test('opt-in records complex background, null beneficiary and optional inclusion as observation limits only', async () => {
  const f = sample();
  await assert.rejects(fundingFrame(f.rpc, f.context.profile), { code: 'PENDING_UNKNOWN_BENEFICIARY' });
  const { total, unclassified, complex, optionalInclusion, missingBeneficiary } = await f.frame();
  assert.deepEqual([total, unclassified, complex, optionalInclusion, missingBeneficiary], [4, 4, 4, 4, true]);
  const proof = await createImpactGate(f.root, { r2: true })(f);
  assert.deepEqual(proof.pendingObservations.map(row => row.unclassified), [4, 4]);
  assert.equal(proof.status, 'NOT_AUTHORIZED');
  assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
});

test('legacy and access-list envelopes preserve sender authentication without claiming absence of effects', async () => {
  const f = sample();
  f.pending.transactions = [];
  for (const type of [0, 1]) {
    const tx = Transaction.from(await outside.A.signTransaction({ chainId, type, gasPrice: 1n, gasLimit: 21000n,
      nonce: type, to: outside.B.address }));
    f.pending.transactions.push({ type: toQuantity(type), chainId: toQuantity(chainId), hash: tx.hash, from: tx.from,
      to: tx.to, nonce: toQuantity(type), gasPrice: '0x1', gas: '0x5208', value: '0x0', input: '0x',
      accessList: tx.accessList, r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.networkV ?? tx.signature.yParity) });
  }
  const result = await f.frame();
  assert.equal(result.unclassified, 2);
  assert.equal(result.complex, 0);
  f.pending.transactions[0].from = outside.C.address;
  await assert.rejects(f.frame(), { code: 'PENDING_UNKNOWN_IDENTITY' });
});

for (const [code, tx] of [
  ['PENDING_DIRECT_SENDER', { ...call, from: accounts.A }],
  ['PENDING_DIRECT_TARGET', { ...blob, to: accounts.recipient }],
  ['PENDING_DIRECT_TARGET', { ...call, to: fixture(0).context.profile.creates[4].address }],
  ['PENDING_DIRECT_AUTHORIZATION', await delegate(outside.C, accounts.D)],
  ['PENDING_DIRECT_AUTHORIZATION', await delegate(wallets.D, outside.C.address)],
  ['PENDING_UNKNOWN_AUTHORIZATION', { ...delegation, authorizationList: undefined }],
  ['PENDING_UNKNOWN_IDENTITY', { ...blob, from: outside.D.address }],
  ['PENDING_UNKNOWN_IDENTITY', { ...call, input: '0x' }],
  ['PENDING_UNKNOWN', { ...call, to: undefined }],
  ['PENDING_UNKNOWN', blob.hash],
]) test(`closing frame: ${code} (${tx.hash ?? tx})`, async () => {
  const f = sample();
  f.pending.transactions = [creation];
  const previous = await f.frame();
  f.pending.transactions = [tx];
  await assert.rejects(f.frame(previous), { code });
});

test('duplicate or replaced sender nonce, stale parent, missing credits and unsafe gas/fee remain blocking', async () => {
  const f = sample();
  f.pending.transactions = [call];
  const previous = await f.frame();
  for (const [change, code] of [
    [{ transactions: [call, call] }, 'PENDING_REPLACEMENT'],
    [{ transactions: [await background(2, 0, { value: 2n })] }, 'PENDING_REPLACEMENT'],
    [{ parentHash: id('fork') }, 'PENDING_FRAME'],
    [{ withdrawals: undefined }, 'PENDING_UNKNOWN_WITHDRAWALS'],
    [{ withdrawals: [{}] }, 'PENDING_UNKNOWN_WITHDRAWALS'],
    [{ withdrawals: [{ address: accounts.B }] }, 'PENDING_DIRECT_WITHDRAWAL'],
    [{ miner: accounts.A }, 'PENDING_DIRECT_BENEFICIARY'],
    [{ beneficiary: accounts.A }, 'PENDING_DIRECT_BENEFICIARY'],
    [{ miner: outside.A.address, feeRecipient: outside.D.address }, 'PENDING_UNKNOWN_BENEFICIARY'],
    [{ miner: '0x1' }, 'PENDING_UNKNOWN_BENEFICIARY'],
    [{ gasLimit: '0x1' }, 'PENDING_FEE_OR_GAS'],
    [{ baseFeePerGas: toQuantity(500000001n) }, 'PENDING_FEE_OR_GAS'],
  ]) {
    const next = sample();
    next.pending = { ...next.pending, transactions: [], ...change };
    await assert.rejects(next.frame(previous), { code });
  }
});

test('same head still detects indirect nonce, balance, code and future CREATE changes', async () => {
  const f = sample(3), read = f.rpc, gate = createImpactGate(f.root, { r2: true });
  await gate(f);
  for (const [index, method, value, code] of [
    [0, 'eth_getTransactionCount', '0x2', 'CREATE_NONCE_DRIFT'],
    [2, 'eth_getBalance', '0x1', 'CREATE_BALANCE_DRIFT'],
    [1, 'eth_getCode', '0x', 'CHECKPOINT_CODE_DRIFT'],
    [4, 'eth_getTransactionCount', '0x1', 'CREATE_NONCE_COLLISION'],
    [3, 'eth_getCode', '0x6000', 'CHECKPOINT_CODE_DRIFT'],
    [4, 'eth_getBalance', null, 'NONCANONICAL_RPC_QUANTITY'],
  ]) {
    const address = f.context.profile.creates[index].address;
    f.rpc = async (m, params = []) => m === method && params[0] === address && params[1] === 'pending' ? value : read(m, params);
    await assert.rejects(gate(f), { code });
  }
});

test('warm e17 proof re-reads role, GOV allocation, delegation, supply/quorum and Treasury BUD at both tags', async () => {
  const f = sample(13), gate = createImpactGate(f.root, { r2: true }), read = f.rpc;
  const proof = await gate(f);
  const contracts = f.context.profile.manifestTemplate.contracts;
  const point = 1000n + BigInt(proof.tipAnchor.number) - 1n;
  f.pending.transactions = [call];
  for (const [role, method, args, drift] of [
    ['Timelock', 'hasRole', [id('EXECUTOR_ROLE'), contracts.Governor.address], false],
    ['GOV', 'balanceOf', [accounts.A], 0n],
    ['GOV', 'delegates', [accounts.A], ZeroAddress],
    ['GOV', 'getPastTotalSupply', [point], 1n],
    ['Governor', 'quorum', [point], 1n],
    ['BUD', 'balanceOf', [contracts.Treasury.address], 1n],
  ]) {
    const iface = interfaces[role], data = iface.encodeFunctionData(method, args);
    for (const [tag, code] of [['pending', 'PENDING_DEPENDENCY_DRIFT'], [toQuantity(BigInt(proof.tipAnchor.number)), 'CHECKPOINT_DEPENDENCY_DRIFT']]) {
      f.rpc = async (m, params = []) => m === 'eth_call' && params[0].to === contracts[role].address &&
        params[0].data === data && params[1] === tag ? iface.encodeFunctionResult(method, [drift]) : read(m, params);
      await assert.rejects(gate(f), { code });
    }
  }
  f.rpc = read;
  const next = await gate(f);
  assert.deepEqual(next.pendingObservations.map(row => row.unclassified), [1, 1]);
});

for (const [latest, pending, height] of [[9, 10, 8], [9, 9, 9], [8, 10, 8], [8, 9, 9]]) {
  test(`refresh mixed frame ${latest}/${pending}/${height} only across a proven extension`, async () => {
    for (const mode of ['extension', 'stale', 'wrong-parent', 'missing']) {
      const f = sample(), read = f.rpc;
      let attempts = 0;
      f.rpc = async (method, params = []) => {
        if (method === 'eth_blockNumber') return toQuantity(attempts === 1 ? height : 9);
        if (method !== 'eth_getBlockByNumber') return read(method, params);
        if (params[0] === 'pending') {
          const n = attempts === 1 ? pending : 10;
          return { ...await read(method, params), number: toQuantity(n),
            parentHash: id(mode === 'wrong-parent' ? 'fork' : `block-${n - 1}`),
            withdrawals: mode === 'missing' ? undefined : [] };
        }
        if (params[0] !== 'latest') return read(method, params);
        const n = attempts === 0 && mode !== 'stale' ? 8 : attempts === 1 && params[1] === false && !seen ? latest : 9;
        if (attempts) seen = true;
        return { ...await read(method, [toQuantity(n), false]), stateRoot: id(`root-${n}`) };
      };
      let seen = false;
      const gate = observationGate(f.rpc, () => 10, { expiresAt: new Date(10000).toISOString(),
        review: { quoteMs: 5000, signMs: 10 } }, { permits: [{ expiresAt: 5000 }] }, () => {
        attempts++;
        return f.frame();
      });
      if (mode === 'extension') {
        assert.equal((await gate('sign')).tip.hash, id('block-9'));
        assert.equal(attempts, 2);
      } else {
        await assert.rejects(gate('sign'), { code: mode === 'stale' ? 'OBSERVATION_INCONSISTENT' :
          mode === 'missing' ? 'PENDING_UNKNOWN_WITHDRAWALS' : 'PENDING_FRAME' });
        assert.equal(attempts, 1);
      }
    }
  });
}

test('a pending candidate that overtakes the parallel latest read must belong to a real extension', async () => {
  const f = sample(), read = f.rpc;
  f.pending.number = '0xa'; f.pending.parentHash = id('block-9');
  for (const [parentHash, code] of [[id('block-8'), 'CHECKPOINT_HEAD_CHANGED'], [id('orphan'), 'CHECKPOINT_ORPHANED']]) {
    let latest = 0;
    f.rpc = async (method, params = []) => {
      if (method === 'eth_getBlockByNumber' && params[0] === 'latest' && ++latest > 1)
        return { ...await read(method, ['0x9', false]), parentHash };
      return read(method, params);
    };
    await assert.rejects(f.frame(), { code });
  }
});

test('refresh signal is reserved for advancement, not contradictory headers at the same height', async () => {
  const f = sample(), read = f.rpc, previous = await f.frame();
  for (const [number, code] of [['0x9', 'CHECKPOINT_HEAD_CHANGED'], ['0x8', 'CHECKPOINT_ORPHANED']]) {
    f.rpc = async (method, params = []) => {
      if (method === 'eth_blockNumber') return number;
      if (method === 'eth_getBlockByNumber' && params[0] === 'latest') return { ...previous.tip, number, hash: id('other'), parentHash: previous.tip.hash };
      if (method === 'eth_getBlockByNumber' && params[0] === 'pending') return { ...await read(method, params), number: toQuantity(BigInt(number) + 1n), parentHash: id('other') };
      return read(method, params);
    };
    await assert.rejects(f.frame(previous), { code });
  }
});
