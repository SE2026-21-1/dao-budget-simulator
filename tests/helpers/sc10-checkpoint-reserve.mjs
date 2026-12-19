import assert from 'node:assert/strict';

// The offline replay seeds only the deployer, with exactly the approved budget.
// Funding moves that budget between actors; only the fee consumes an allocation.
export function checkReserves({ profile, index, balances, nonces, spent }) {
  const { funding, bootstrap, demo, initialNonces } = profile;
  assert.ok(Number.isInteger(index) && index >= 0 && index <= funding.length + bootstrap.length + demo.length, 'PREFIX');
  const cap = BigInt(profile.policy.feeCapWei), budget = BigInt(profile.totalBudgetWei);
  const ledger = {};
  for (const role in initialNonces) {
    ledger[role] = { nonce: BigInt(initialNonces[role]), allocation: 0n, remaining: 0n, received: 0n, pending: 0n };
  }
  let position = 0, distributed = 0n, pendingFunding = 0n, pendingTransfers = 0n;
  for (const stage of [funding, bootstrap, demo]) {
    for (const op of stage) {
      const sender = ledger[op.role], gas = BigInt(op.gasLimit) * cap, value = BigInt(op.valueWei);
      sender.allocation += gas;
      if (position++ < index) {
        sender.nonce++;
        if (stage === funding) {
          distributed += value;
          ledger[op.recipientRole].received += value;
        }
      } else {
        sender.remaining += gas;
        if (stage === funding) {
          pendingFunding += gas + value;
          pendingTransfers += value;
          ledger[op.recipientRole].pending += value;
        } else {
          sender.remaining += value;
        }
      }
    }
  }
  assert.equal(balances.deployer + spent, budget, 'DEPLOYER_SPEND');
  if (index <= funding.length) {
    assert.ok(spent + pendingFunding <= BigInt(profile.fundingOutflowCapWei), 'FUNDING_OUTFLOW_CAP_EXCEEDED');
  }
  for (const role in ledger) {
    const { nonce, allocation, remaining, received, pending } = ledger[role];
    assert.equal(nonces[role], nonce, `NONCE ${role}`);
    const buffer = (allocation + 19n) / 20n;
    const deployer = role === 'deployer';
    const used = deployer ? spent - distributed : received - balances[role];
    assert.ok(used >= 0n && used + remaining <= allocation, `SENDER_ALLOCATION_EXCEEDED ${role}`);
    if (deployer) {
      assert.ok(spent + pendingTransfers + remaining + buffer <= budget, 'TOTAL_BUDGET_EXCEEDED');
    } else {
      assert.ok(balances[role] + pending >= remaining + buffer, `INSUFFICIENT_PRESERVED_RESERVE ${role}`);
    }
  }
}
