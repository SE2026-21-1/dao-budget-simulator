import assert from 'node:assert/strict';
import test from 'node:test';
import { toQuantity } from 'ethers';
import { estimateOffer } from '../scripts/sc10_case_execution.mjs';
import { orderFor } from './helpers/sc10-b-guard.mjs';
import { request } from './helpers/sc10-b-ledger.mjs';
import { campaignFixture } from './helpers/sc10-bootstrap-synthetic.mjs';

// Reviewed e17 initcode + constructor arguments and ABI calls, synthetic gas
// budgets. An accepted quote here is not evidence of successful EVM execution.
const { profile } = await campaignFixture(0);
const funding = profile.funding[0], create = profile.bootstrap[0], grant = profile.bootstrap[5];
const cap = BigInt(profile.policy.feeCapWei), review = { approvedTipWei: 7 };
const blockLimit = 60_000_000;
const header = (gas = blockLimit, base = 100_000_000) => ({ gasLimit: toQuantity(gas), baseFeePerGas: toQuantity(base) });

// Same fixed-price callback as the Option B quote and pending rechecks. Test
// the actual payload against the unsigned row, not M1's zero-value self-call.
async function prepare(op, { estimate = toQuantity(BigInt(op.gasEstimate)), open = header(), close = open,
  suggestion = 125_000_000n, fixed = cap } = {}, error, reads = 4) {
  const unsigned = request(op, String(fixed));
  const tx = { from: op.from, data: unsigned.data, value: toQuantity(unsigned.value),
    nonce: toQuantity(unsigned.nonce), gasPrice: toQuantity(unsigned.gasPrice) };
  if (unsigned.to !== null) tx.to = unsigned.to;
  const transcript = [
    ['eth_gasPrice', [], toQuantity(suggestion)],
    ['eth_getBlockByNumber', ['pending', false], open],
    ['eth_estimateGas', [tx, 'pending'], estimate],
    ['eth_getBlockByNumber', ['pending', false], close],
  ];
  let count = 0;
  async function rpc(method, params = []) {
    const [expected, args, result] = transcript[count++];
    assert.equal(method, expected);
    assert.deepEqual(params, args);
    return result;
  }
  const price = estimateOffer(rpc, { profile }, orderFor(op, review), op, fixed);
  if (error) await assert.rejects(price, { code: error });
  else assert.equal(await price, fixed);
  assert.equal(count, reads);
  assert.deepEqual(request(op, String(fixed)), unsigned, 'estimate must not rewrite the approved transaction');
}

// The consumed M1 sample required [21000, opening pending limit]. Neither
// bound describes the padded headroom of an individual reviewed transaction.
for (const gas of [0, 1, 12_000, 20_999, 21_000, 21_001]) {
  test(`B: estimate ${gas} on value transfer, CREATE, grantRole and propose`, async () => {
    const result = { estimate: toQuantity(gas) };
    for (const op of [funding, create, grant, profile.demo[0]]) {
      if (gas === 0 || (op === funding && gas === 21_001)) {
        await prepare(op, result, 'GAS_HEADROOM_EXCEEDED', 3);
      } else await prepare(op, result);
    }
  });
}

test('B: even estimates just below or equal to the pending limit can exceed the row budget', async () => {
  for (const gas of [blockLimit - 1, blockLimit, blockLimit + 1, (1n << 256n) - 1n, 1n << 256n]) {
    await prepare(create, { estimate: toQuantity(gas) }, 'GAS_HEADROOM_EXCEEDED', 3);
  }
});

test('B: malformed estimates stop before the closing header, not as gas overruns', async () => {
  for (const estimate of [null, 21000, '', '21000', '0x', '0X5208', '0x05208', '0xABCD', '0x-1', '0x520g']) {
    await prepare(funding, { estimate }, 'NONCANONICAL_RPC_QUANTITY', 3);
  }
});

test('B: provider padding consumes headroom; the full 20% is still required, rounded up', async () => {
  await prepare(funding, { estimate: toQuantity(25_200) }, 'GAS_HEADROOM_EXCEEDED', 3);
  await prepare(grant, { estimate: toQuantity(25_200) });
  const padded = { ...funding, gasEstimate: '21001', gasLimit: '25202' };
  await prepare(padded, { estimate: toQuantity(21_001) });
  // 21002 * 1.2 = 25202.4, so truncation would incorrectly admit the row.
  await prepare(padded, { estimate: toQuantity(21_002) }, 'GAS_HEADROOM_EXCEEDED', 3);
});

test('B: the closing pending block must fit the approved limit, not just the raw estimate', async () => {
  for (const limit of [21_000, 25_199]) {
    await prepare(funding, { close: header(limit) }, 'BLOCK_GAS_LIMIT_EXCEEDED');
  }
  await prepare(funding, { close: header(25_200) });
  await prepare(funding, { close: header(25_201) });
  // Unlike the original M1 range check, the opening limit does not bind the estimate.
  await prepare(grant, { open: header(25_200), estimate: toQuantity(25_201), close: header() });
  await prepare(grant, { close: header(25_200), estimate: toQuantity(25_201) }, 'BLOCK_GAS_LIMIT_EXCEEDED');
});

test('B: fixed row price survives different suggestions but not a fee cap breach', async () => {
  for (const suggestion of [0n, cap - 1n, cap]) await prepare(create, { suggestion });
  await prepare(create, { suggestion: cap + 1n }, 'FEE_CAP_EXCEEDED', 2);
  await prepare(create, { fixed: cap + 1n }, 'FEE_CAP_EXCEEDED', 2);
});

test('B: pending base fee plus reviewed headroom can invalidate a quote on either side of estimation', async () => {
  // ceil(9 * base / 8) + 7 reaches the cap exactly, then exceeds it by one wei.
  const edge = header(blockLimit, 444_444_438), over = header(blockLimit, 444_444_439);
  await prepare(grant, { open: edge, close: header() });
  await prepare(grant, { close: edge });
  await prepare(grant, { open: over, close: edge }, 'FEE_CAP_EXCEEDED', 2);
  await prepare(grant, { open: edge, close: over }, 'FEE_CAP_EXCEEDED');
  await prepare(grant, { close: header(blockLimit, cap + 1n) }, 'SIGNED_PRICE_BELOW_BASE_FEE');
});
