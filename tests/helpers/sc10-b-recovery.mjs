import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Worker, parentPort, workerData } from 'node:worker_threads';
import { Transaction, getAddress, id, toBeHex, toQuantity } from 'ethers';
import { readPublic } from '../../scripts/sc10_case_cli.mjs';
import { quantity, uint, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { bounded } from '../../scripts/sc10_bootstrap_schedule.mjs';
import { segment, verifyEvidence } from './sc10-b-evidence.mjs';
import { digest, ledger, steps, verifySigned } from './sc10-b-ledger.mjs';
import { verifyReceipt } from './sc10-checkpoint.mjs';

export function unsigned(op, gasPriceWei) {
  const { from, to, data, valueWei, nonce, gasLimit } = op;
  return { from, to, data, valueWei, nonce, gasLimit, gasPriceWei };
}

// No submit or signing capability. A receipt alone is not proof of inclusion.
export async function reconcile(rpc, op, price, hash, expected) {
  const receipt = await rpc('eth_getTransactionReceipt', [hash]);
  assert.ok(receipt, 'UNKNOWN_TAIL');
  if (expected) assert.deepEqual(receipt, expected, 'RECEIPT_DRIFT');
  const height = quantity(receipt.blockNumber);
  const [tx, block, child, grandchild, tip, again] = await Promise.all([
    rpc('eth_getTransactionByHash', [hash]), rpc('eth_getBlockByNumber', [receipt.blockNumber, false]),
    rpc('eth_getBlockByNumber', [toQuantity(height + 1n), false]),
    rpc('eth_getBlockByNumber', [toQuantity(height + 2n), false]), rpc('eth_blockNumber'),
    rpc('eth_getTransactionReceipt', [hash]),
  ]);
  verifyReceipt(op, hash, tx, receipt, block, tip, again, uint(price));
  assert.ok(child?.parentHash === block.hash && grandchild?.parentHash === child.hash &&
    quantity(child.number) === height + 1n && quantity(grandchild.number) === height + 2n, 'K2_ANCESTRY');
  assert.equal(tx.type, '0x0');
  verifySigned(Transaction.from({ type: 0, chainId: quantity(tx.chainId), nonce: Number(quantity(tx.nonce)),
    gasLimit: quantity(tx.gas), gasPrice: quantity(tx.gasPrice), to: tx.to, value: quantity(tx.value), data: tx.input,
    signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } }), op, price, hash);
  if (!op.createdRole) assert.equal(receipt.contractAddress, null);
  if (op.stage === 'FUNDING') {
    // Amsterdam protocol transfer; balances are independently recomputed.
    assert.equal(receipt.logs.length, 1);
    const [log] = receipt.logs;
    assert.equal(log.address, '0xfffffffffffffffffffffffffffffffffffffffe');
    assert.deepEqual(log.topics, [id('Transfer(address,address,uint256)'), toBeHex(op.from, 32), toBeHex(op.to, 32)]);
    assert.equal(log.data, toBeHex(uint(op.valueWei), 32));
    assert.equal(log.removed, false);
    for (const key of ['blockHash', 'blockNumber', 'transactionHash', 'transactionIndex'])
      assert.equal(log[key], receipt[key]);
  }
  assert.equal((await rpc('eth_getBlockByNumber', [grandchild.number, false])).hash, grandchild.hash, 'REORG');
  return { block, record: { operationId: op.id, status: 'CONFIRMED_K2', unsigned: unsigned(op, price), transactionHash: hash, receipt } };
}

export function balances(profile, plan, records) {
  const state = Object.fromEntries(Object.entries(profile.initialBalancesWei).map(([role, value]) =>
    [role, { balance: uint(value), nonce: uint(profile.initialNonces[role]) }]));
  for (const [i, { receipt, unsigned }] of records.entries()) {
    const op = plan[i], sender = state[op.role];
    assert.equal(sender.nonce++, uint(op.nonce));
    sender.balance -= uint(op.valueWei) + quantity(receipt.gasUsed) * uint(unsigned.gasPriceWei);
    assert.ok(sender.balance >= 0n, 'INSUFFICIENT_FUNDS');
    if (op.recipientRole) state[op.recipientRole].balance += uint(op.valueWei);
    if (op.createdRole) assert.equal(getAddress(receipt.contractAddress), profile.creates[i - 6].address);
  }
  return state;
}

export function history(entries, plan, binding) {
  assert.equal(entries.length % steps.length, 0, 'AMBIGUOUS_TAIL');
  const records = [];
  for (let n = 0; n < entries.length; n += steps.length) {
    const claim = entries[n], signed = entries[n + 1], dispatch = entries[n + 2], end = entries[n + 4];
    const { approval, row } = claim, op = plan[records.length];
    assert.ok(claim.at >= approval.issuedAt && claim.at + binding.review.loadMs < approval.expiresAt &&
      signed.at + binding.review.signMs < approval.expiresAt && dispatch.at + binding.review.dispatchMs < approval.expiresAt,
    'HISTORICAL_EXPIRY');
    assert.equal(end.record.transactionHash, end.transactionHash);
    assert.equal(end.record.receipt.transactionHash, end.transactionHash);
    assert.equal(end.record.operationId, op.id);
    assert.equal(end.record.status, 'CONFIRMED_K2');
    assert.deepEqual(end.record.unsigned, unsigned(op, row.price));
    assert.equal(end.audit, digest({ record: end.record, effect: end.effect }));
    records.push(end.record);
  }
  return records;
}
export const starts = [0, 2, 4, 6, ...bounded.ends.slice(0, -1).map(n => n + 6)];
export function prefixAnchor(binding, records) {
  const last = records.at(-1)?.receipt;
  return last ? { number: String(quantity(last.blockNumber)), hash: last.blockHash } : binding.anchor;
}


// Fresh JS isolate: the reviewer retains only the independent pin and the
// custody service retains its one-use wallets. Neither is sent to this reader.
if (workerData?.kind === 'option-b-read-only') {
  const { directory, binding, pin, now } = workerData;
  const context = validateCaseProfile({ profileBytes: await readPublic(join(directory, 'synthetic-profile.json')),
    accountsBytes: await readPublic(join(directory, 'synthetic-accounts.json')),
    approvedProfileSha256: binding.profileSha256, approvedAccountsSha256: binding.accountsSha256 });
  const { profile } = context;
  verifyEvidence(context, binding.review, binding.pins, now);
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  assert.equal(digest(plan), binding.review.packetSha256);
  const disk = await ledger(directory, binding, plan, pin);
  const entries = await disk.read();
  const records = history(entries, plan, binding);
  for (const index of starts) if (index < records.length) {
    const claim = entries[index * steps.length], prefix = records.slice(0, index);
    assert.ok(claim.activation, 'MISSING_ACTIVATION');
    segment(context, binding.review, binding.pins, prefix, claim.previous, prefixAnchor(binding, prefix),
      claim.at, claim.activation);
  }
  parentPort.postMessage({ records, effect: entries.at(-1).effect });
}

export function coldRead(directory, binding, pin, now) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { kind: 'option-b-read-only', directory, binding, pin, now } });
    let result;
    worker.once('message', value => { result = value; });
    worker.once('error', reject);
    worker.once('exit', code => code || !result ? reject(new Error('COLD_READER_FAILED')) : resolve(result));
  });
}
