// Proposal only. Pure decisions and read-only observations, no signer or transport.
import assert from 'node:assert/strict';
import { getAddress, id, isHexString, toQuantity, ZeroAddress, ZeroHash } from 'ethers';
import { SEPOLIA } from '../../scripts/governance_sepolia.mjs';
import { SOURCE, quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { freshAccountCheck } from '../../scripts/prepare_fresh_sepolia_accounts.mjs';
import { requiredFundingRemaining, selectedFundingBudget } from '../../scripts/sc10_funding_budget.mjs';
import { mapProofReads } from '../../scripts/sc10_independent_reads.mjs';

export const digest = object => sha256(JSON.stringify(object));
const unit = 10n ** 18n;
export function bind(binding, approved) {
  assert.equal(binding.source, SOURCE, 'SOURCE');
  assert.equal(binding.endpoint, SEPOLIA.rpc, 'ENDPOINT');
  assert.equal(binding.caseId, 'sc10-synthetic-basis', 'CASE');
  freshAccountCheck()(binding.accounts);
  assert.equal(digest(binding), approved, 'BINDING');
}

// Seal is held separately by the test driver. A disk hash beside its file is not trust.
export function recover(journal, seal, prefix) {
  assert.ok(journal && digest(journal) === seal, 'JOURNAL');
  assert.equal(journal.records.length, prefix, 'DEPENDENCY');
  for (const record of journal.records) {
    assert.equal(record.status, 'CONFIRMED_K2', 'TAIL_HOLD');
    assert.ok(record.receipt?.transactionHash === record.transactionHash && isHexString(record.transactionHash, 32), 'JOURNAL');
  }
  return 'REVIEW_ONLY';
}

export function floor(from, index, phase) {
  if (from >= 6) return 0;
  if (phase === 'entry') return 400000;
  if (phase === 'password') return 299999; // inclusive 300 s on the integer millisecond clock
  if (phase === 'claim') return 300000;
  if (phase === 'private') return 240000;
  return requiredFundingRemaining({ fromPrefix: from, toPrefix: from + 2,
    remainingPathBudget: selectedFundingBudget(from, from + 2),
    deadlineAdmission: { beforeSignMs: 120000, beforeDispatchMs: 30000 } }, index, { phase });
}
export function permit(grant, binding, index, phase, now) {
  assert.ok(grant.binding === binding && grant.start <= index && index < grant.end, 'SCOPE');
  assert.ok(now >= grant.created && grant.expires <= grant.created + 480000 &&
    grant.expires - now > floor(grant.start, index, phase), 'EXPIRY');
}

export function verifyReceipt(op, hash, tx, receipt, block, tip, again, price) {
  assert.ok(receipt && tx && isHexString(hash, 32), 'UNKNOWN_TAIL');
  assert.equal(receipt.status, '0x1', 'REVERT');
  const height = quantity(receipt.blockNumber);
  const index = quantity(receipt.transactionIndex);
  assert.ok(isHexString(receipt.blockHash, 32), 'BLOCK_HASH');
  assert.ok(receipt.transactionHash === hash && tx.hash === hash && tx.blockHash === receipt.blockHash &&
    tx.blockNumber === receipt.blockNumber && tx.transactionIndex === receipt.transactionIndex, 'IDENTITY');
  assert.ok(getAddress(tx.from) === op.from && getAddress(receipt.from) === op.from &&
    (tx.to && getAddress(tx.to)) === op.to && (receipt.to && getAddress(receipt.to)) === op.to &&
    tx.input === op.data && BigInt(tx.nonce) === BigInt(op.nonce) && BigInt(tx.value) === BigInt(op.valueWei) &&
    BigInt(tx.gas) === BigInt(op.gasLimit) && BigInt(tx.gasPrice) === price && BigInt(tx.chainId) === 11155111n, 'PAYLOAD');
  assert.ok(BigInt(receipt.gasUsed) <= BigInt(op.gasLimit) && BigInt(receipt.effectiveGasPrice) === price, 'GAS');
  assert.ok(block?.hash === receipt.blockHash && block.number === receipt.blockNumber &&
    Array.isArray(block.transactions) && index < BigInt(block.transactions.length) &&
    block.transactions[Number(index)] === hash && quantity(tip) >= height + 2n, 'CANONICAL_K2');
  assert.deepEqual(again, receipt, 'RECEIPT_DRIFT');
  return BigInt(receipt.gasUsed) * price;
}

export function checkCheckpoint(cp, canonical) {
  const height = quantity(cp.number);
  assert.ok(isHexString(cp.hash, 32) && canonical?.number === cp.number && canonical.hash === cp.hash, 'CHECKPOINT_REORG');
  return height;
}

export function checkHead(cp, canonical, head, pending, actors, contracts) {
  const height = checkCheckpoint(cp, canonical);
  const tip = quantity(head.number);
  assert.ok(isHexString(head.hash, 32) && tip >= height + 2n &&
    pending.parentHash === head.hash && quantity(pending.number) === tip + 1n, 'STALE_HEAD');
  // Full pending transactions where available. No assertion that provider sees every pool.
  for (const tx of pending.transactions) {
    assert.ok(isHexString(tx.hash, 32) && typeof tx.from === 'string', 'UNKNOWN_PENDING');
    assert.ok(!actors.has(getAddress(tx.from)), 'COMPETING_SIGNER');
    if (tx.to !== null) assert.ok(!contracts.has(getAddress(tx.to)) && !actors.has(getAddress(tx.to)), 'PENDING_TARGET');
  }
}

export function spending(op, balance, spent, limit, price) {
  const worst = BigInt(op.gasLimit) * price + BigInt(op.valueWei);
  assert.ok(balance >= worst && spent + worst <= limit, 'BUDGET');
}

// Each array is one observation barrier, split into bounded groups without sharing results across gates.
export async function group(reads, width = 8) {
  const results = [];
  for (let i = 0; i < reads.length; i += width)
    results.push(...await mapProofReads(reads.slice(i, i + width), read => read(), width));
  return results;
}

// Only the expected transition is derived offline. Both snapshots are read anew.
export function rolePlan(b, c, a) {
  const checks = [];
  const role = (key, name, holder, expected) => checks.push([key, 'hasRole', [name ? id(name) : ZeroHash, holder], expected]);
  if (b >= 3) {
    role('Treasury', null, a.deployer, b < 11);
    role('Treasury', null, c.Timelock, b >= 7);
    role('Treasury', 'SPENDER_ROLE', c.Timelock, b >= 6);
    checks.push(['Treasury', 'budgetToken', [], c.BUD]);
  }
  if (b >= 4) {
    role('Timelock', null, a.deployer, b < 12);
    role('Timelock', null, c.Timelock, true);
    role('Timelock', 'EXECUTOR_ROLE', ZeroAddress, false);
    for (const [i, name] of ['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE'].entries())
      role('Timelock', name, c.Governor, b >= 8 + i);
    checks.push(['Timelock', 'getMinDelay', [], 120n]);
  }
  if (b >= 5) checks.push(['Governor', 'token', [], c.GOV], ['Governor', 'timelock', [], c.Timelock],
    ['Governor', 'treasury', [], c.Treasury]);
  if (b >= 1) for (const [i, name] of ['A', 'B', 'C', 'D'].entries()) {
    checks.push(['GOV', 'delegates', [a[name]], b >= 13 + i ? a[name] : ZeroAddress]);
    checks.push(['GOV', 'balanceOf', [a[name]], BigInt(400 - i * 100) * unit]);
  }
  if (b >= 2) checks.push(['BUD', 'balanceOf', [c.Treasury], b < 17 ? 0n : b < 22 ? 10000n * unit : 9000n * unit],
    ['BUD', 'balanceOf', [a.funding], (b < 17 ? 20000n : 10000n) * unit]);
  return checks;
}

export function checkObservation(kind, actual, expected) {
  assert.equal(actual, expected, kind);
}

export async function observe({ rpc, cp, index, op, accounts, contracts, code, balances, nonces, call, price, all }) {
  const headAt = (tag, full = false) => rpc('eth_getBlockByNumber', [tag, full]);
  const actors = new Set(Object.values(accounts)), targets = new Set(Object.values(contracts));
  const frame = async () => {
    const [chain, genesis, canonical, head, pending] = await group([
      () => rpc('eth_chainId'), () => headAt('0x0'), () => headAt(cp.number), () => headAt('latest'), () => headAt('pending', true),
    ]);
    assert.equal(BigInt(chain), 11155111n, 'CHAIN');
    assert.equal(genesis.hash, SEPOLIA.genesisHash, 'GENESIS');
    checkHead(cp, canonical, head, pending, actors, targets);
    assert.ok(BigInt(pending.baseFeePerGas) <= price && BigInt(op.gasLimit) <= BigInt(pending.gasLimit), 'FEE');
    return head;
  };
  const head = await frame();
  // Only a previously verified row may emit DAO logs during bootstrap.
  const reads = [];
  if (index < 23 && BigInt(head.number) > BigInt(cp.number)) reads.push(async () => {
    const logs = await rpc('eth_getLogs', [{ fromBlock: toQuantity(BigInt(cp.number) + 1n), toBlock: head.number, address: [...targets] }]);
    assert.deepEqual(logs, [], 'UNEXPECTED_DELTA');
  });
  const b = index - 6;
  const dependencies = all ? Object.keys(accounts) : [op.role, ...(op.recipientRole ? [op.recipientRole] : [])];
  for (const tag of [head.number, 'pending']) {
    for (const role of dependencies) {
      const address = accounts[role];
      reads.push(async () => checkObservation('NONCE', BigInt(await rpc('eth_getTransactionCount', [address, tag])), nonces[role]),
        async () => checkObservation('BALANCE', BigInt(await rpc('eth_getBalance', [address, tag])), balances[role]),
        async () => checkObservation('ACTOR_CODE', await rpc('eth_getCode', [address, tag]), '0x'));
    }
    for (const [i, [key, address]] of Object.entries(contracts).entries()) {
      reads.push(async () => checkObservation('CODE', sha256(await rpc('eth_getCode', [address, tag])), i < b ? code[key] : sha256('0x')));
      if (i >= b) reads.push(async () => checkObservation('CREATE_COLLISION', BigInt(await rpc('eth_getTransactionCount', [address, tag])), 0n));
    }
    for (const [key, method, args, expected] of rolePlan(b, contracts, accounts))
      reads.push(async () => checkObservation(`${key}.${method}`, await call(key, method, args, tag), expected));
  }
  reads.push(async () => {
    const estimate = await rpc('eth_estimateGas', [{ from: op.from, ...(op.to ? { to: op.to } : {}),
      data: op.data, value: toQuantity(op.valueWei) }, 'pending']);
    assert.ok(BigInt(estimate) > 0n && (BigInt(estimate) * 120n + 99n) / 100n <= BigInt(op.gasLimit), 'ESTIMATE');
  });
  await group(reads, 16);
  const end = await frame();
  assert.ok(head.hash === end.hash && head.number === end.number, 'HEAD_CHANGED_IN_LIVE_GATE');
  return end;
}
