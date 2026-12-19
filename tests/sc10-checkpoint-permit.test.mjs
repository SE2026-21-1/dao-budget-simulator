import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderFormat, requestPermit, verifyPermits } from '../scripts/sc10_transaction_permit.mjs';

const order = { format: orderFormat, owner: 'synthetic', createdAt: new Date(1).toISOString(),
  expiresAt: new Date(999999).toISOString(), fromPrefix: 0, toPrefix: 1 };
const decide = ({ intent }) => ({ decision: 'APPROVE_ONCE', operator: order.owner, issuedAt: 10, expiresAt: 30, intent });
const ledger = () => ({ permits: [], chainId: '11155111', claimSha256: 'a'.repeat(64), authoritySha256: 'b'.repeat(64),
  fromPrefix: 0, prefixProofSha256: 'c'.repeat(64), records: [{ operationId: 'funding.0', status: 'AWAITING_SIGNER',
    unsigned: { from: 'deployer', nonce: '0', data: '0x', valueWei: '20', gasLimit: '21000', gasPriceWei: '1' } }] });

test('no approval, wrong operator, outside inventory or pre-approved: refuse', async () => {
  for (const delta of [{ decision: 'NO' }, { operator: 'other' }, { issuedAt: 9 }, { issuedAt: 11 }, { expiresAt: 1000000 }]) {
    const journal = ledger();
    await assert.rejects(requestPermit(order, journal, input => ({ ...decide(input), ...delta }), () => 10), /PERMIT_/);
    assert.deepEqual(journal.permits, []);
  }
});

test('absolute deadline applies at sign and transport, no reapproval of claimed row', async () => {
  for (const phase of ['sign', 'dispatch']) {
    let now = 10;
    const journal = ledger();
    const use = await requestPermit(order, journal, decide, () => now);
    use('load');
    if (phase === 'dispatch') use('sign');
    now = 30;
    assert.throws(() => use(phase), /PERMIT_EXPIRED/);
    await assert.rejects(requestPermit(order, journal, decide, () => now), /ALREADY_USED/);
  }
});

test('one exact sign and dispatch; restart verifies K2 evidence, never restores rights', async () => {
  const journal = ledger();
  const use = await requestPermit(order, journal, decide, () => 10);
  assert.throws(() => use('dispatch'), /ALREADY_USED/);
  use('load');
  use('sign');
  assert.throws(() => use('sign'), /ALREADY_USED/);
  use('dispatch');
  assert.throws(() => use('dispatch'), /ALREADY_USED/);
  assert.throws(() => verifyPermits(order, journal), /HOLD/);
  journal.records[0].status = 'CONFIRMED_K2';
  verifyPermits(order, structuredClone(journal));
  for (const key of Object.keys(journal.records[0].unsigned)) {
    const copy = structuredClone(journal);
    copy.records[0].unsigned[key] += '1';
    assert.throws(() => verifyPermits(order, copy), /NOT_APPROVED/);
  }
  const other = ledger();
  other.claimSha256 = 'd'.repeat(64);
  await assert.rejects(requestPermit(order, other, () => journal.permits[0], () => 10), /NOT_APPROVED/);
});
