import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Wallet, ZeroAddress, ZeroHash, id, toQuantity } from 'ethers';
import { submitSignedTransaction } from '../scripts/governance_sepolia.mjs';
import { emptySuccessor } from '../scripts/sc10_canonical_getters.mjs';
import { accountBudget } from '../scripts/sc10_inactive_adapter.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { custody, ledger, reviewer } from './helpers/sc10-b-ledger.mjs';
import { history, reconcile } from './helpers/sc10-b-recovery.mjs';
import { guard } from './helpers/sc10-b-guard.mjs';

for (const fault of ['before signing', 'during signing', 'after signing', 'after persistence', 'lost ACK', 'timeout', 'wrong hash']) {
  test(`cold HOLD: ${fault}`, async t => {
    const root = await mkdtemp(join(tmpdir(), 'sc10-b-fault-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const wallet = Wallet.createRandom(), { profile } = fundingFixture();
    const plan = [{ ...profile.funding[0], from: wallet.address }];
    const now = () => 100000;
    const { review, decide } = reviewer(plan, now);
    const binding = { review, createdAt: new Date(now()).toISOString(), expiresAt: 160000, cap: '500000000' };
    const disk = await ledger(root, binding, plan);
    const initial = disk.pin();
    const approve = () => decide(binding, 0, initial.seal, '100000000', now(), ({ grant }) => `APPROVE_ONCE ${grant}`);
    const claim = await approve();
    const modified = structuredClone(claim);
    modified.row.op.nonce = '2';
    await assert.rejects(disk.append('CLAIMED', modified, now()), /CLAIM_SCOPE/);
    await disk.append('CLAIMED', claim, now());
    await assert.rejects(approve(), /DUPLICATE_CLAIM/);
    let sent = 0;
    const signer = { address: wallet.address, async signTransaction(tx) {
      const bytes = await wallet.signTransaction(tx);
      if (fault === 'during signing') throw new Error('INTERRUPTED');
      return bytes;
    } };
    const sign = custody({ deployer: signer }, binding, plan);
    if (fault === 'during signing') await assert.rejects(sign(disk, 0, now), /INTERRUPTED/);
    else if (fault !== 'before signing') {
      const { transactionHash, raw } = await sign(disk, 0, now);
      if (fault !== 'after signing') await disk.append('SIGNED', { transactionHash }, now());
      if (['lost ACK', 'timeout', 'wrong hash'].includes(fault)) {
        await assert.rejects(submitSignedTransaction(async () => {
          sent++;
          assert.equal((await disk.current()).phase, 'DISPATCHING');
          if (fault === 'wrong hash') return ZeroHash;
          throw new Error(fault);
        }, raw, async hash => {
          assert.equal(hash, transactionHash);
          await disk.append('DISPATCHING', { transactionHash }, now());
        }), /lost ACK|timeout|mismatch/);
        await assert.rejects(reconcile(async method => {
          assert.equal(method, 'eth_getTransactionReceipt'); return null;
        }, plan[0], claim.row.price, transactionHash), /UNKNOWN_TAIL/);
        assert.equal(sent, 1);
      }
    }
    const reopened = await ledger(root, binding, plan, disk.pin());
    const entries = await reopened.read();
    assert.throws(() => history(entries, plan, binding), /AMBIGUOUS_TAIL/);
    await assert.rejects(custody({ deployer: wallet }, binding, plan)(reopened, 0, now), /CLAIM_NOT_LIVE/);
    await assert.rejects(reopened.append('SIGNED', {}, now()), /AMBIGUOUS_TAIL/);
    await assert.rejects((await ledger(root, binding, plan, initial)).read(), /STALE_OR_AMBIGUOUS_TAIL/);
    await assert.rejects((await ledger(root, { ...binding, cap: '1' }, plan, disk.pin())).read(), /CLAIM_SCOPE|INVENTORY|FEE_CAP/);
  });
}

test('rolling budget cannot spend the dispatch reserve; drain on restart', () => {
  let now = 0;
  const account = accountBudget(() => now);
  now = 12500;
  for (let i = 0; i < 117; i++) account.debit('eth_getCode', true);
  assert.throws(() => account.debit('eth_getCode', true), /QUOTA/);
  account.debit('eth_sendRawTransaction');
  assert.equal(account.peak(), 2390);
  now += 10499;
  assert.throws(() => account.debit('eth_getCode'), /QUOTA/);
  now += 2001;
  account.debit('eth_getCode');
});

for (const number of [10, 12]) test(`funding H=10, pending H+1 ROOT_ZERO, provider pending NUMBER=${number}`, async () => {
  const { accounts, profile } = fundingFixture();
  let conflict, pendingCalls = 0;
  const block = n => ({ number: toQuantity(n), hash: id(String(n)), parentHash: id(String(n - 1)),
    miner: ZeroAddress, withdrawals: [], stateRoot: n === 11 ? ZeroHash : id('root'), transactions: [],
    baseFeePerGas: '0x1', gasLimit: '0x3938700' });
  const rpc = async (method, [arg, tag] = []) => {
    const role = Object.keys(accounts).find(key => accounts[key] === arg);
    switch (method) {
      case 'eth_getBlockByNumber': return block(arg === 'pending' ? 11 : arg === 'latest' ? 10 : Number(arg));
      case 'eth_blockNumber': return '0xa';
      case 'eth_chainId': return toQuantity(11155111);
      case 'eth_gasPrice': return '0x2';
      case 'eth_estimateGas': return '0x5208';
      case 'eth_getCode': return '0x';
      case 'eth_getBalance': return toQuantity(BigInt(profile.initialBalancesWei[role] ?? 0));
      case 'eth_getTransactionCount': return conflict && tag === 'pending' && role === 'deployer' ? '0xff'
        : toQuantity(BigInt(profile.initialNonces[role] ?? 0));
      case 'eth_call': assert.equal(tag, 'pending'); pendingCalls++; return toQuantity(number);
      default: throw new Error(method);
    }
  };
  const { admit, boundary } = await guard({ accounts, profile }, profile.funding, [], rpc);
  await admit(100000000n);
  await boundary('PRE_SIGN');
  conflict = true;
  await assert.rejects(boundary('PRE_DISPATCH'), /NONCE_DRIFT/);
  assert.equal(pendingCalls, 0);
});

test('unsigned re-admission proves every child and refuses busy, credited, orphaned or distant suffixes', async () => {
  const tip = { number: '0xa', hash: id('tip'), timestamp: '0x10' };
  const child = { number: '0xb', hash: id('child'), timestamp: '0x11', parentHash: tip.hash, transactions: [], withdrawals: [] };
  const run = (block, anchor = tip) => emptySuccessor(async (_, [tag]) => tag === tip.number ? anchor : block, tip);
  assert.deepEqual(await run(child), child);
  await assert.rejects(run(child, { ...tip, hash: id('other') }), /GETTER_REORG/);
  await assert.rejects(run({ ...child, parentHash: ZeroHash }), /GETTER_ANCESTRY/);
  await assert.rejects(run({ ...child, transactions: [id('indirect')] }), /GETTER_BUSY_SUFFIX/);
  await assert.rejects(run({ ...child, withdrawals: [{ address: ZeroAddress }] }), /GETTER_WITHDRAWAL/);
  await assert.rejects(run({ ...child, number: '0x2b' }), /GETTER_SUFFIX/);
});
