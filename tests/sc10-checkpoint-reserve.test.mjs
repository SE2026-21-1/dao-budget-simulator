import assert from 'node:assert/strict';
import test from 'node:test';
import { checkReserves } from './helpers/sc10-checkpoint-reserve.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';

const { profile } = fundingFixture();
const operations = [...profile.funding, ...profile.bootstrap, ...profile.demo];
const cap = BigInt(profile.policy.feeCapWei);

function prefix(index, price = cap) {
  const nonces = {}, balances = {};
  for (const [role, nonce] of Object.entries(profile.initialNonces)) {
    nonces[role] = BigInt(nonce);
    balances[role] = 0n;
  }
  balances.deployer = BigInt(profile.totalBudgetWei);
  let spent = 0n;
  for (const op of operations.slice(0, index)) {
    const value = BigInt(op.valueWei), debit = BigInt(op.gasLimit) * price + value;
    balances[op.role] -= debit;
    if (op.recipientRole) balances[op.recipientRole] += value;
    nonces[op.role]++;
    if (op.role === 'deployer') spent += debit;
  }
  return { profile, index, nonces, balances, spent };
}

test('every prefix preserves each actor’s reserve at the cap and with gas savings', () => {
  for (let index = 0; index <= operations.length; index++) {
    const state = prefix(index);
    checkReserves(state);
    checkReserves(prefix(index, cap / 2n));
    state.nonces.caller++;
    assert.throws(() => checkReserves(state), /NONCE caller/);
  }
});

test('funding reserves include future transfers and fees, but not unrelated deployer savings', () => {
  const state = prefix(2);
  state.balances.deployer--;
  state.spent++;
  assert.throws(() => checkReserves(state), /FUNDING_OUTFLOW_CAP_EXCEEDED/);
  const saved = prefix(6, cap / 2n);
  saved.spent -= BigInt(profile.funding[0].valueWei);
  assert.throws(() => checkReserves(saved), /DEPLOYER_SPEND/);
});

test('unfunded roles cannot borrow incoming funds early or rely on balances absent from replay', () => {
  const early = prefix(1);
  early.balances.B++;
  assert.throws(() => checkReserves(early), /SENDER_ALLOCATION_EXCEEDED B/);
  const state = prefix(0);
  const funding = profile.funding.map(op => op.recipientRole === 'B' ? { ...op, valueWei: String(BigInt(op.valueWei) - 1n) } : op);
  state.profile = { ...profile, funding, initialBalancesWei: { ...profile.initialBalancesWei, B: '1' },
    fundingOutflowCapWei: String(BigInt(profile.fundingOutflowCapWei) - 1n),
    reserveAfterFundingWei: String(BigInt(profile.reserveAfterFundingWei) + 1n) };
  assert.throws(() => checkReserves(state), /INSUFFICIENT_PRESERVED_RESERVE B/);
});

test('deployer savings cannot cover another sender’s missing demo gas or final buffer', () => {
  for (const index of [23, 30]) {
    const state = prefix(index);
    state.spent--;
    state.balances.deployer++;
    state.balances.D--;
    assert.throws(() => checkReserves(state), /SENDER_ALLOCATION_EXCEEDED D/);
  }
});
