import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Wallet, ZeroAddress, ZeroHash, id, toQuantity } from 'ethers';
import { submitSignedTransaction } from '../scripts/governance_sepolia.mjs';
import { emptySuccessor, historicalGetters } from '../scripts/sc10_canonical_getters.mjs';
import { accountBudget } from '../scripts/sc10_inactive_adapter.mjs';
import { fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { custody, ledger, reviewer } from './helpers/sc10-b-ledger.mjs';
import { history, reconcile } from './helpers/sc10-b-recovery.mjs';
import { guard } from './helpers/sc10-b-guard.mjs';
import { numberedRead } from './helpers/sc10-b-rpc.mjs';

for (const fault of ['before signing', 'during signing', 'after signing', 'after persistence', 'lost ACK', 'timeout', 'wrong hash']) {
  test(`cold HOLD: ${fault}`, async t => {
    const root = await mkdtemp(join(tmpdir(), 'sc10-b-fault-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const wallet = Wallet.createRandom(), { profile } = fundingFixture();
    const plan = [{ ...profile.funding[0], from: wallet.address }];
    const now = () => 100000;
    const { review, decide } = reviewer(plan, now);
    const binding = { review, createdAt: new Date(now()).toISOString(), pins: { lifetimeMs: 480000 }, cap: '500000000' };
    const disk = await ledger(root, binding, plan);
    const initial = disk.pin();
    const approve = () => decide(binding, 0, initial.seal, '100000000', ({ grant }) => `APPROVE_ONCE ${grant}`);
    const session = await approve();
    const claim = await session.quote(price => price);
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
    if (fault === 'during signing') await assert.rejects(sign(disk, 0, now, session), /INTERRUPTED/);
    else if (fault !== 'before signing') {
      const { transactionHash, raw } = await sign(disk, 0, now, session);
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
    await assert.rejects(custody({ deployer: wallet }, binding, plan)(reopened, 0, now, session), /CLAIM_NOT_LIVE/);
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
  assert.throws(() => account.reserve(2232), /DISPATCH_RESERVE/);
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

for (const fault of ['expired', 'during quote', 'revoked', 'changed price', 'late human']) {
  test(`one-row session: ${fault}`, async () => {
    let time = 100000;
    const { review, decide } = reviewer([fundingFixture().profile.funding[0]], () => time);
    const binding = { review, pins: { lifetimeMs: 480000 }, cap: '500000000' };
    const session = await decide(binding, 0, 'previous', binding.cap, ({ grant }) => {
      time += 3600000;
      return `APPROVE_ONCE ${grant}`;
    });
    assert.equal(session.openedAt, time);
    if (fault === 'expired') time += 480000;
    if (fault === 'revoked') session.revoke();
    const quote = () => session.quote(price => {
      if (fault === 'during quote') time += 480000;
      return fault === 'changed price' ? price - 1n : price;
    });
    if (fault === 'late human') {
      const claim = await quote();
      assert.equal(claim.approval.expiresAt, time + 60000);
      await assert.rejects(quote(), /QUOTE_ALREADY_USED/);
      session.revoke();
      assert.throws(() => session.authorize(claim), /REVOKED/);
    } else await assert.rejects(quote(), fault === 'changed price' ? /CHANGED_PRICE/ : /SESSION_EXPIRED_OR_REVOKED/);
  });
}

test('numbered backoff charges retries but never replays mutable calls or writes', async () => {
  let attempts = 0;
  const delays = [];
  const transport = async () => {
    if (++attempts === 1) throw Object.assign(new Error('rate'), { status: 429 });
    if (attempts !== 3) throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
    return 'header';
  };
  const invoke = (method, tag) => numberedRead(transport, method, [tag], n => delays.push(n));
  assert.equal(await invoke('eth_getBlockByNumber', '0x1'), 'header');
  assert.deepEqual(delays, [100, 200]);
  await assert.rejects(invoke('eth_getBlockByNumber', 'latest'), /timeout/);
  await assert.rejects(invoke('eth_sendRawTransaction', '0x1'), /timeout/);
  assert.equal(attempts, 5);
  await assert.rejects(invoke('eth_getBlockByNumber', '0x1'), /timeout/);
  assert.equal(attempts, 8);
});

test('Direct suffix accepts unrelated activity only with clean protected logs and withdrawals', async () => {
  const { profile } = fundingFixture();
  const tip = { number: '0x1', hash: id('one'), timestamp: '0x1' };
  const next = { number: '0x2', hash: id('two'), parentHash: tip.hash, timestamp: '0x2',
    transactions: [id('ambient')], withdrawals: [{ address: ZeroAddress }] };
  let logs = [];
  const rpc = async (method, [tag]) => {
    if (method === 'eth_getLogs') {
      assert.deepEqual(tag, { address: profile.creates.map(c => c.address), fromBlock: next.number, toBlock: next.number });
      return logs;
    }
    return tag === tip.number ? tip : next;
  };
  assert.deepEqual(await emptySuccessor(rpc, tip, profile), next);
  logs = [{ address: profile.creates[0].address }];
  await assert.rejects(emptySuccessor(rpc, tip, profile), /UNEXPECTED_DELTA/);
  logs = [];
  next.withdrawals[0].address = profile.manifestTemplate.accounts.deployer;
  await assert.rejects(emptySuccessor(rpc, tip, profile), /GETTER_WITHDRAWAL/);
});

test('historical getters deduplicate within a block and invalidate on replacement at the same height', async () => {
  const history = historicalGetters();
  let hash = id('first'), frames = 0;
  const word = n => n.toString(16).padStart(64, '0');
  const rpc = async method => {
    if (method === 'eth_getBlockByNumber') return { number: '0x2', parentHash: ZeroHash, hash };
    frames++;
    return '0x' + [2, 0, 1, 32, frames, 0, 0, 0].map(word).join('');
  };
  const read = view => view.get(ZeroAddress, '0x18160ddd', '0x2');
  const view = history.open(rpc);
  const first = '0x' + word(1);
  assert.deepEqual(await Promise.all([read(view), read(view)]), [first, first]);
  await view.close();
  const next = history.open(rpc);
  assert.equal(await read(next), first);
  hash = id('replacement');
  await assert.rejects(next.close(), /GETTER_REORG/);
  assert.equal(await read(history.open(rpc)), '0x' + word(2));
});
