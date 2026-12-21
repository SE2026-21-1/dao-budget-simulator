import assert from 'node:assert/strict';
import { Transaction, getAddress, id, isHexString, toBeHex, toQuantity } from 'ethers';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { createTipDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
import { quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { mapProofReads } from '../../scripts/sc10_independent_reads.mjs';
import { SOURCE_ROOT } from './sc10-case-fork.mjs';

export const digest = value => sha256(JSON.stringify(value));
export const header = (rpc, tag) => rpc('eth_getBlockByNumber', [tag, false]);
export const anchor = ({ number, hash }) => ({ number, hash });
export const confirmed = ledger => ledger.entries.filter(entry => entry.phase === 'CONFIRMED');

export function transaction(op, price) {
  return { type: 0, chainId: 11155111, nonce: Number(op.nonce), to: op.to, data: op.data,
    gasPrice: BigInt(price), gasLimit: BigInt(op.gasLimit), value: BigInt(op.valueWei) };
}

// Replay debits exactly; prefunding is a transfer, not a second fee. Preserve
// each sender's original 5% reserve and all remaining demo gas at the cap.
export function accounting(profile, records) {
  const balances = { ...profile.initialBalancesWei }, nonces = { ...profile.initialNonces };
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  for (const role of Object.keys(balances)) {
    balances[role] = BigInt(balances[role]);
    nonces[role] = BigInt(nonces[role]);
  }
  for (const [index, { receipt }] of records.entries()) {
    const op = plan[index];
    assert.equal(nonces[op.role]++, BigInt(op.nonce));
    balances[op.role] -= quantity(receipt.gasUsed) * quantity(receipt.effectiveGasPrice) + BigInt(op.valueWei);
    if (op.recipientRole) balances[op.recipientRole] += BigInt(op.valueWei);
  }
  for (const [role, value] of Object.entries(balances)) {
    if (profile.funding.slice(records.length).some(op => op.recipientRole === role)) continue;
    let original = 0n, remaining = 0n;
    for (const [i, op] of plan.entries()) if (op.role === role) {
      const fee = BigInt(op.gasLimit) * BigInt(profile.policy.feeCapWei);
      original += fee;
      if (i >= records.length) remaining += fee + BigInt(op.valueWei);
    }
    assert.ok(value >= remaining + (original + 19n) / 20n, `RESERVE:${role}`);
  }
  return { balances, nonces };
}

export async function actors(rpc, accounts, expected, roles, tag) {
  await Promise.all(roles.map(async role => {
    const args = [accounts[role], tag];
    const [code, nonce, balance] = await Promise.all(['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].map(m => rpc(m, args)));
    assert.equal(code, '0x', `EOA:${role}`);
    assert.equal(quantity(nonce), expected.nonces[role], `NONCE:${role}`);
    assert.equal(quantity(balance), expected.balances[role], `BALANCE:${role}`);
  }));
}

// One scan only. At 20 tCU/receipt versus 500/block, select the cheaper
// transport from the header already fetched by the scanner. Never retry via
// the other method. Both paths still pass through #129's complete slot checks.
function receiptReads(read) {
  const slots = new Map();
  async function rpc(method, params = []) {
    const value = await read(method, params);
    if (method === 'eth_getBlockByNumber' && params[0] === value?.number && params[1] === false)
      slots.set(value.number, value.transactions);
    return value;
  }
  async function offlineBlockRpc(method, [number]) {
    assert.equal(method, 'eth_getBlockReceipts');
    const hashes = slots.get(number);
    slots.delete(number);
    assert.ok(Array.isArray(hashes), 'MISSING_BLOCK_SCOPE');
    if (hashes.length > 25) return read(method, [number]);
    return mapProofReads(hashes, hash => read('eth_getTransactionReceipt', [hash]));
  }
  return { rpc, offlineBlockRpc };
}

// Reuse the repository's full slot/receipt scanner, not just eth_getLogs.
export async function extend(rpc, binding, from, to, receipts = []) {
  const span = quantity(to.number) - quantity(from.number);
  assert.ok(span >= 0n && span <= 16n, 'ANCESTRY_LIMIT');
  assert.deepEqual(anchor(await header(rpc, from.number)), from, 'PREFIX_REORG');
  if (!span) {
    assert.deepEqual(anchor(to), from, 'HEAD_MISMATCH');
    assert.equal(receipts.length, 0, 'MISSING_INCLUSION');
    return;
  }
  const scan = receiptReads(rpc);
  await createTipDelta(scan)({ rpc: scan.rpc, binding, addresses: binding.addresses, from, to, receipts });
}

async function inclusion(rpc, op, hash, price) {
  const [tx, r] = await Promise.all([rpc('eth_getTransactionByHash', [hash]), rpc('eth_getTransactionReceipt', [hash])]);
  assert.ok(tx && r, 'MISSING_RECEIPT_RECONCILE');
  const expected = Transaction.from(transaction(op, price));
  const observed = Transaction.from({ type: Number(quantity(tx.type)), chainId: quantity(tx.chainId), to: tx.to,
    nonce: Number(quantity(tx.nonce)), data: tx.input, gasPrice: quantity(tx.gasPrice), gasLimit: quantity(tx.gas),
    value: quantity(tx.value), signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } });
  assert.equal(observed.unsignedHash, expected.unsignedHash, 'WRONG_INTENT');
  assert.equal(observed.from, op.from);
  assert.equal(observed.hash, hash);
  assert.equal(tx.hash, hash);
  assert.equal(r.transactionHash, hash);
  for (const row of [tx, r]) {
    assert.equal(getAddress(row.from), op.from);
    assert.equal(row.to === null ? null : getAddress(row.to), op.to);
  }
  for (const key of ['blockHash', 'blockNumber', 'transactionIndex']) assert.equal(tx[key], r[key]);
  assert.equal(r.status, '0x1');
  assert.ok(quantity(r.gasUsed) > 0n && quantity(r.gasUsed) <= BigInt(op.gasLimit));
  assert.equal(quantity(r.effectiveGasPrice), BigInt(price));
  if (!op.createdRole) assert.equal(r.contractAddress, null);
  if (op.stage === 'FUNDING') {
    // Amsterdam emits a native transfer from the system address, not BUD.
    assert.equal(r.logs.length, 1);
    const [log] = r.logs;
    assert.equal(log.address, '0xfffffffffffffffffffffffffffffffffffffffe');
    assert.deepEqual(log.topics, [id('Transfer(address,address,uint256)'), toBeHex(op.from, 32), toBeHex(op.to, 32)]);
    assert.equal(log.data, toBeHex(BigInt(op.valueWei), 32));
  }
  return r;
}

export async function reconcile({ rpc, plan, binding, state, context }, ledger) {
  const records = confirmed(ledger), index = records.length, op = plan[index];
  const signed = ledger.entries.at(-1), approval = ledger.entries.at(-2);
  assert.equal(signed.phase, 'SIGNED');
  assert.equal(signed.index, index);
  assert.equal(approval.intentSha256, digest(approval.intent));
  const { transactionHash } = signed, { price } = approval.intent;
  const receipt = await inclusion(rpc, op, transactionHash, price);
  const tip = await header(rpc, 'latest');
  const previous = records.at(-1)?.anchor ?? binding.start;
  assert.ok(quantity(receipt.blockNumber) > quantity(previous.number), 'PREFIX_ORDER');
  await extend(rpc, { ...binding, ledger: ledger.seal, prefix: index }, previous, tip, [receipt]);
  const hashes = { ...records.at(-1)?.hashes };
  if (index >= 6) {
    const runtime = await state.after(rpc, index - 5, receipt, receipt.blockNumber, hashes);
    if (op.createdRole) { assert.ok(isHexString(runtime, 32)); hashes[op.createdRole] = runtime; }
  }
  const expected = accounting(context.profile, [...records, { receipt }]);
  await actors(rpc, context.accounts, expected, [op.role, op.recipientRole].filter(Boolean), tip.number);
  assert.deepEqual(await rpc('eth_getTransactionReceipt', [transactionHash]), receipt, 'RECEIPT_DRIFT');
  assert.deepEqual(anchor(await header(rpc, tip.number)), anchor(tip), 'REORG');
  await ledger.append({ index, phase: 'CONFIRMED', transactionHash, receipt, anchor: anchor(tip), hashes,
    operationId: op.id, unsigned: { from: op.from, to: op.to, data: op.data, nonce: op.nonce,
      valueWei: op.valueWei, gasLimit: op.gasLimit, gasPriceWei: price } });
}

export async function audit({ context, binding, rpc, plan }, ledger) {
  const records = confirmed(ledger), { profile, accounts, profileSha256, accountsSha256 } = context;
  assert.equal(ledger.entries.length, records.length * 3, 'UNRESOLVED_TAIL');
  const tip = await header(rpc, 'latest');
  let previous = binding.start;
  for (const [index, record] of records.entries()) {
    const receipt = await inclusion(rpc, plan[index], record.transactionHash, record.unsigned.gasPriceWei);
    assert.deepEqual(receipt, record.receipt, 'COLD_RECEIPT_DRIFT');
    await extend(rpc, { ...binding, ledger: ledger.seal, prefix: index }, previous, record.anchor, [receipt]);
    previous = record.anchor;
  }
  await extend(rpc, { ...binding, ledger: ledger.seal, prefix: records.length }, previous, tip);
  const expected = accounting(profile, records);
  for (const tag of [tip.number, 'pending']) {
    await actors(rpc, accounts, expected, Object.keys(accounts), tag);
    if (records.length <= 6) for (const address of binding.addresses) {
      for (const method of ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'])
        assert.equal(await rpc(method, [address, tag]), method === 'eth_getCode' ? '0x' : '0x0', 'EARLY_CREATE');
    }
  }
  // The bootstrap auditor requires the deployer's six native transfers.
  if (records.length < 6) {
    assert.deepEqual(anchor(await header(rpc, 'latest')), anchor(tip), 'AUDIT_HEAD_DRIFT');
    return { stage: 'FUNDING', confirmedPrefix: records.length, tip: anchor(tip), ledger: ledger.seal };
  }
  const bootstrap = records.slice(6).map(record => ({ ...record, status: 'CONFIRMED_K2' }));
  const scan = receiptReads(rpc);
  const proof = await auditCaseBootstrapPrefix({ context, root: SOURCE_ROOT, rpc: scan.rpc, confirmedPrefix: bootstrap.length,
    journal: { stage: 'BOOTSTRAP', profileSha256, accountsSha256, caseId: profile.caseId, records: bootstrap } }, scan);
  assert.deepEqual(Object.fromEntries(Object.entries(proof.identities).map(([key, v]) => [key, v.runtimeKeccak256])), records.at(-1)?.hashes ?? {});
  // A long cold audit may span several blocks. Never relabel the original
  // proof as current: connect both observations and verify every later slot.
  const audited = { number: toQuantity(BigInt(proof.tipAnchor.number)), hash: proof.tipAnchor.hash };
  const scope = { ...binding, ledger: ledger.seal, prefix: records.length };
  await extend(rpc, scope, anchor(tip), audited);
  const close = anchor(await header(rpc, 'latest'));
  await extend(rpc, scope, audited, close);
  for (const tag of [close.number, 'pending']) await actors(rpc, accounts, expected, Object.keys(accounts), tag);
  assert.deepEqual(anchor(await header(rpc, 'latest')), close, 'AUDIT_HEAD_DRIFT');
  return { ...proof, canonicalClose: close };
}
