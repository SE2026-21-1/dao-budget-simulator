import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPairSync, sign } from 'node:crypto';
import { decisionBytes } from '../scripts/sc10_tx_operator.mjs';
import { orderFormat, requestPermit, verifyPermits } from '../scripts/sc10_transaction_permit.mjs';

const order = { format: orderFormat, owner: 'synthetic', createdAt: new Date(1).toISOString(),
  expiresAt: new Date(999999).toISOString(), fromPrefix: 0, toPrefix: 1 };
const decide = ({ intent }) => ({ decision: 'APPROVE_ONCE', operator: order.owner, issuedAt: 10, expiresAt: 30, intent });
const ledger = () => ({ permits: [], chainId: '11155111', claimSha256: 'a'.repeat(64), authoritySha256: 'b'.repeat(64),
  fromPrefix: 0, prefixProofSha256: 'c'.repeat(64), records: [{ operationId: 'funding.0', status: 'AWAITING_SIGNER',
    unsigned: { from: 'deployer', nonce: '0', data: '0x', valueWei: '20', gasLimit: '21000', gasPriceWei: '1' } }] });

test('detached decision binds quote, signer and cutoff through cold replay; all three floors enforced', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const review = { publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('hex'),
    packetSha256: 'f'.repeat(64), quoteMs: 25, loadMs: 15, signMs: 8, dispatchMs: 3 };
  const signed = { ...order, review };
  const approve = input => {
    const decision = { ...decide(input), quotedAt: input.quotedAt };
    return { ...decision, signature: sign(null, decisionBytes(decision), privateKey).toString('hex') };
  };
  await assert.rejects(requestPermit(signed, ledger(), approve, () => 10, 4), /QUOTE_OR_ALLOWANCE/);
  await assert.rejects(requestPermit(signed, ledger(), input => ({ ...approve(input), signature: '0'.repeat(128) }),
    () => 10, 5), /OPERATOR_SIGNATURE/);
  for (const phase of ['load', 'sign', 'dispatch']) {
    let now = 10;
    const use = await requestPermit(signed, ledger(), approve, () => now, 5);
    if (phase !== 'load') use('load');
    if (phase === 'dispatch') use('sign');
    now = 31 - review[`${phase}Ms`];
    assert.throws(() => use(phase), /INSUFFICIENT_OPERATOR_MARGIN/);
  }
  const journal = ledger();
  await requestPermit(signed, journal, approve, () => 10, 5);
  journal.records[0].status = 'CONFIRMED_K2';
  verifyPermits(signed, structuredClone(journal));
  const altered = structuredClone(journal);
  altered.permits[0].expiresAt--;
  assert.throws(() => verifyPermits(signed, altered), /OPERATOR_SIGNATURE/);
});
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
