import assert from 'node:assert/strict';
import test from 'node:test';
import { assertBeforeExpiry, preflightSepolia, gasLimit, validateCampaignBounds } from '../scripts/governance_sepolia.mjs';

const addresses = [
  '0x0000000000000000000000000000000000000001',
  '0x0000000000000000000000000000000000000002',
];

test('execution expiry is enforced before signing', () => {
  assert.throws(() => assertBeforeExpiry('2020-01-01T00:00:00.000Z', Date.parse('2020-01-01T00:00:00.001Z')), /AUTHORIZATION_EXPIRED/);
  assert.doesNotThrow(() => assertBeforeExpiry('2020-01-01T00:00:01.000Z', Date.parse('2020-01-01T00:00:00.999Z')));
});
test('authorized campaign accounting treats reserve as retained balance', () => {
  assert.doesNotThrow(() => validateCampaignBounds({
    fundingCap: '3830617000000000',
    coreCap: '13975562400000000',
    followupCap: '625251600000000',
    campaignCap: '18431431000000000',
    reserveWei: '20000000000000000',
    balanceWei: '40572404775000000',
  }));
  assert.throws(() => validateCampaignBounds({
    fundingCap: '3830617000000000',
    coreCap: '13975562400000000',
    followupCap: '625251600000000',
    campaignCap: '18431431000000000',
    reserveWei: '20000000000000000',
    balanceWei: '30000000000000000',
  }), /CAMPAIGN_RESERVE_UNAFFORDABLE/);
});
test('expiry fails between transaction preparation and signing', () => {
  const expiry = Date.parse('2020-01-01T00:00:01.000Z');
  assert.doesNotThrow(() => assertBeforeExpiry('2020-01-01T00:00:01.000Z', expiry - 1));
  assert.throws(() => assertBeforeExpiry('2020-01-01T00:00:01.000Z', expiry), /AUTHORIZATION_EXPIRED/);
});

test('expiry fails at the dispatch boundary without permitting resend', () => {
  const expiry = Date.parse('2020-01-01T00:00:01.000Z');
  let submitted = false;
  assert.throws(() => {
    assertBeforeExpiry('2020-01-01T00:00:01.000Z', expiry);
    submitted = true;
  }, /AUTHORIZATION_EXPIRED/);
  assert.equal(submitted, false);
});


test('read-only preflight validates signer nonce, balance, gas and reserve without sending', async () => {
  const calls = [];
  const rpc = async (method) => {
    calls.push(method);
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_getBlockByNumber') return { hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' };
    if (method === 'eth_getTransactionCount') return '0x0';
    if (method === 'eth_getBalance') return '0x100000000000000000';
    if (method === 'eth_gasPrice') return '0x1';
    if (method === 'eth_estimateGas') return '0x5208';
    throw new Error(`unexpected ${method}`);
  };
  const result = await preflightSepolia(rpc, {
    accounts: { deployer: addresses[0], funding: addresses[1] },
    maxFeePerGas: '100', maxTotalCost: '1000000',
    operations: addresses.map(from => ({ from, nonce: '0', data: '0x', value: '0x0' })),
  });
  assert.equal(result.status, 'READY_TO_BROADCAST');
  assert.equal(result.operations.length, 2);
  assert.equal(calls.includes('eth_sendRawTransaction'), false);
  assert.equal(gasLimit('0x5208'), 25200n);
});

test('preflight accepts sequential nonces and aggregates per-signer debit', async () => {
  const from = addresses[0];
  const rpc = async (method) => {
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_getBlockByNumber') return { hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' };
    if (method === 'eth_getTransactionCount') return '0x0';
    if (method === 'eth_getBalance') return '0x100';
    if (method === 'eth_gasPrice') return '0x1';
    if (method === 'eth_estimateGas') return '0x32';
    throw new Error(`unexpected ${method}`);
  };
  const result = await preflightSepolia(rpc, {
    accounts: { deployer: from }, maxFeePerGas: '1', maxTotalCost: '120',
    operations: [0, 1].map(nonce => ({ from, nonce: String(nonce), data: '0x', value: '0x0' })),
  });
  assert.deepEqual(result.operations.map(operation => operation.nonce), ['0', '1']);
  assert.equal(result.signers[from].maximumDebit, '120');
});

test('preflight rejects insufficient cumulative signer balance', async () => {
  const from = addresses[0];
  const rpc = async (method) => {
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_getBlockByNumber') return { hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' };
    if (method === 'eth_getTransactionCount') return '0x0';
    if (method === 'eth_getBalance') return '0x64';
    if (method === 'eth_gasPrice') return '0x1';
    if (method === 'eth_estimateGas') return '0x32';
    throw new Error(`unexpected ${method}`);
  };
  await assert.rejects(preflightSepolia(rpc, {
    accounts: { deployer: from }, maxFeePerGas: '1', maxTotalCost: '120',
    operations: [0, 1].map(nonce => ({ from, nonce: String(nonce), data: '0x', value: '0x0' })),
  }), /cumulative debit exceeds balance/);
});

test('preflight rejects nonce races before any broadcast path', async () => {
  const rpc = async (method, params) => {
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_getBlockByNumber') return { hash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' };
    if (method === 'eth_getTransactionCount') return params[1] === 'latest' ? '0x0' : '0x1';
    if (method === 'eth_getBalance') return '0x100000000000000000';
    if (method === 'eth_gasPrice') return '0x1';
    if (method === 'eth_estimateGas') return '0x5208';
    throw new Error(`unexpected ${method}`);
  };
  await assert.rejects(preflightSepolia(rpc, {
    accounts: { deployer: addresses[0] }, maxFeePerGas: '100', maxTotalCost: '1000000',
    operations: [{ from: addresses[0], nonce: '0', data: '0x', value: '0x0' }],
  }), /Outstanding signer transaction/);
});
