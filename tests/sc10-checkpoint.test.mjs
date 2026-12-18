import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBootstrapRows, readBoundary } from './helpers/sc10-checkpoint-snapshot.mjs';
import { test } from 'node:test';
import { getAddress, id, toQuantity } from 'ethers';
import { bind, checkHead, digest, observe, permit, recover, rolePlan, spending, verifyReceipt } from './helpers/sc10-checkpoint.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256 } from '../scripts/sc10_case_profile.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';

const accounts = Object.fromEntries(ROLES.map(role => [role, getAddress(id(role).slice(-40))]));
const contracts = Object.fromEntries(['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'].map(k => [k, getAddress(id(k).slice(-40))]));
const binding = { source: SOURCE, endpoint: ENDPOINT, accounts, caseId: 'sc10-synthetic-basis', wrapper: digest('reviewed') };
const cp = { number: '0x10', hash: id('canonical') };
const head = { number: '0x12', hash: id('head') };
const op = { role: 'A', from: accounts.A, to: contracts.GOV, nonce: '0', valueWei: '0', gasLimit: '60000', data: '0x1234' };
const hash = id('signed');
const tx = { ...op, chainId: '0xaa36a7', hash, input: op.data, gas: '0xea60', gasPrice: '0x3', value: '0x0',
  blockHash: cp.hash, blockNumber: cp.number, transactionIndex: '0x0' };
const receipt = { from: tx.from, to: tx.to, status: '0x1', transactionHash: hash, blockHash: cp.hash,
  blockNumber: cp.number, transactionIndex: '0x0', gasUsed: '0x5208', effectiveGasPrice: '0x3' };
const mined = (r = receipt, block = cp, tip = '0x12', t = tx, again = r) =>
  verifyReceipt(op, hash, t, r, { ...block, transactions: [hash] }, tip, again, 3n);

async function snapshot(t) {
  const dir = await mkdtemp(join(tmpdir(), 'checkpoint-readback-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const checkpoint = { ...cp, prefix: 1, binding: digest(binding) };
  const journal = { binding: checkpoint.binding, records: [
    { operationId: 'bootstrap.0', transactionHash: hash, unsigned: op, status: 'CONFIRMED_K2', receipt },
  ] };
  const write = (name, value) => writeFile(join(dir, name), JSON.stringify(value));
  const saveSeal = () => write('seal-1.json', { cp: checkpoint, seal: digest(journal) });
  const saveJournal = () => write('checkpoint-5.json', journal);
  const expected = { prefix: 1, seal: digest(journal), checkpoint: digest(checkpoint) };
  const load = (block = cp) => readBoundary(dir, 5, expected, block);
  return { dir, checkpoint, journal, saveSeal, saveJournal, expected, load };
}

test('restart: missing seal, missing journal and interrupted write cannot restore a boundary', async t => {
  const s = await snapshot(t);
  await assert.rejects(s.load(), { code: 'ENOENT', path: /seal-1\.json$/ });
  await s.saveSeal();
  await assert.rejects(s.load(), { code: 'ENOENT', path: /checkpoint-5\.json$/ });
  await writeFile(join(s.dir, 'checkpoint-5.json'), '{"records":[');
  await assert.rejects(s.load(), SyntaxError);
});

test('restart: canonical readback, changed journal, paired rewrite and orphaned block', async t => {
  const s = await snapshot(t);
  await s.saveSeal();
  await s.saveJournal();
  assert.deepEqual(await s.load(), s.journal.records);
  await assert.rejects(s.load({ ...cp, hash: id('fork') }), /CHECKPOINT_REORG/);
  s.journal.records[0].status = 'SUBMITTED';
  await s.saveJournal();
  await assert.rejects(s.load(), /JOURNAL/);
  await s.saveSeal();
  await assert.rejects(s.load(), /STALE_SEAL/);
  s.expected.seal = digest(s.journal);
  await assert.rejects(s.load(), /TAIL_HOLD/);
});

test('restart: valid individual digests cannot join unrelated checkpoints and journals', async t => {
  const s = await snapshot(t);
  await s.saveJournal();
  s.checkpoint.hash = id('different block');
  await s.saveSeal();
  await assert.rejects(s.load(), /CHECKPOINT_BINDING/);
  for (const [change, error] of [[{}, /CHECKPOINT_TAIL/], [{ prefix: 2 }, /PREFIX/], [{ binding: id('other') }, /CASE_BINDING/]]) {
    Object.assign(s.checkpoint, change);
    await s.saveSeal();
    s.expected.checkpoint = digest(s.checkpoint);
    await assert.rejects(s.load(), error);
  }
});

test('bootstrap export: persisted identity, transaction and receipt must match the journal', async t => {
  const s = await snapshot(t);
  await s.saveJournal();
  await s.saveSeal();
  const records = await s.load();
  const label = 'deploy', bootstrap = [{ id: 'bootstrap.0', label }];
  const manifest = { receipts: [{ ...receipt, label }], transactions: [
    { transactionHash: hash, status: 'CONFIRMED_K2', transaction: op, label },
  ] };
  checkBootstrapRows(manifest, bootstrap, records);
  manifest.receipts[0].blockHash = id('orphan');
  assert.throws(() => checkBootstrapRows(manifest, bootstrap, records), /EXPORT_RECEIPT/);
  manifest.transactions[0].transactionHash = id('replacement');
  assert.throws(() => checkBootstrapRows(manifest, bootstrap, records), /EXPORT_TRANSACTION/);
});

// Public RPC transcript at bootstrap prefix 12. Deliberately return a different unrelated pool on every read.
function probe(change = (_, v) => v, tip = head) {
  let pool = 0;
  const state = rolePlan(12, contracts, accounts);
  const rpc = async (method, [a, tag] = []) => {
    const result = () => {
      switch (method) {
        case 'eth_chainId': return '0xaa36a7';
        case 'eth_getBlockByNumber': {
          if (a === '0x0') return { hash: SEPOLIA.genesisHash };
          if (a === cp.number) return cp;
          if (a === 'latest') return tip;
          assert.equal(a, 'pending');
          return { parentHash: tip.hash, number: toQuantity(BigInt(tip.number) + 1n), gasLimit: '0xfffff', baseFeePerGas: '0x1',
            stateRoot: id(`root${++pool}`), transactions: [{ hash: id(`external${pool}`), from: getAddress('a'.repeat(40)), to: null }] };
        }
        case 'eth_getTransactionCount': return '0x0';
        case 'eth_getBalance': return '0x100000';
        case 'eth_getCode': return a === accounts.A ? '0x' : '0x6000';
        case 'eth_estimateGas': return '0xc350';
        case 'eth_getLogs': return [];
        default: assert.fail(`unplanned call ${method}`);
      }
    };
    return change(method, structuredClone(result()), a, tag);
  };
  const call = async (key, method, args, tag) => {
    const expected = state.find(([k, m, a]) => k === key && m === method && digest(a) === digest(args))[3];
    return change(`${key}.${method}`, expected, args, tag);
  };
  return observe({ rpc, cp, index: 18, op, accounts, contracts, balances: { A: 1048576n }, nonces: { A: 0n },
    code: Object.fromEntries(Object.keys(contracts).map(k => [k, sha256('0x6000')])), price: 3n, call, all: false });
}
const alter = (method, replace) => (m, value, a, tag) => m === method ? replace(value, a, tag) : value;
const pending = fn => alter('eth_getBlockByNumber', (block, tag) => tag === 'pending' ? fn(block) : block);

test('01 unrelated pending churn and head progress since historical audit permit only the current observation', async () => {
  for (let i = 0; i < 4; i++) {
    const tip = { number: toQuantity(18 + i), hash: id(`block${i}`) };
    assert.deepEqual(await probe(undefined, tip), tip);
  }
});
test('02 only pending nonce moves', () => assert.rejects(probe(alter('eth_getTransactionCount', (v, a, tag) => tag === 'pending' ? '0x1' : v)), /NONCE/));
test('03 same nonce visible despite unchanged pending count', () => assert.rejects(probe(pending(b => ({ ...b, transactions: [tx] }))), /COMPETING_SIGNER/));
test('04 replacement: same signer and nonce, different fee and hash', () => {
  const replacement = { ...tx, hash: id('replaced'), gasPrice: '0x4' };
  assert.throws(() => mined({ ...receipt, transactionHash: replacement.hash }, cp, '0x12', replacement), /IDENTITY/);
});
test('05 receipt mismatch or mutation at K2', () => {
  assert.equal(mined(), 63000n);
  assert.throws(() => mined({ ...receipt, transactionHash: id('wrong') }), /IDENTITY/);
  assert.throws(() => mined(receipt, cp, '0x12', tx, { ...receipt, logs: [{}] }), /RECEIPT_DRIFT/);
});
const invalidQuantities = [undefined, null, 0, '', '0', '0x', '0x00', '0x01', '-0x1', '0xg'];
const invalidHashes = [undefined, null, '', '0x1234', hash.slice(2), hash + '00', '0x' + 'z'.repeat(64)];
test('05b matching malformed inclusion coordinates cannot prove slot zero', () => {
  for (const blockHash of invalidHashes)
    assert.throws(() => mined({ ...receipt, blockHash }, { ...cp, hash: blockHash }, '0x12', { ...tx, blockHash }), /BLOCK_HASH/);
  for (const value of invalidQuantities) {
    assert.throws(() => mined({ ...receipt, transactionIndex: value }, cp, '0x12', { ...tx, transactionIndex: value }), /NONCANONICAL_RPC_QUANTITY/);
    assert.throws(() => mined({ ...receipt, blockNumber: value }, { ...cp, number: value }, '0x12', { ...tx, blockNumber: value }), /NONCANONICAL_RPC_QUANTITY/);
    assert.throws(() => verifyReceipt(op, hash, tx, receipt, { ...cp, transactions: [hash] }, value, receipt, 3n),
      /NONCANONICAL_RPC_QUANTITY/);
  }
});
test('08b require an actual block slot before K2, including valid zero and nonzero indexes', () => {
  const at = (transactionIndex, transactions) => {
    const r = { ...receipt, transactionIndex };
    return verifyReceipt(op, hash, { ...tx, transactionIndex }, r, { ...cp, transactions }, '0x12', r, 3n);
  };
  assert.equal(at('0x0', [hash]), 63000n);
  assert.equal(at('0x1', [id('other'), hash]), 63000n);
  for (const list of [undefined, null, [], { 0: hash }, [id('other')]])
    assert.throws(() => at('0x0', list), /CANONICAL_K2/);
  for (const index of ['0x1', '0x20000000000001'])
    assert.throws(() => at(index, [hash]), /CANONICAL_K2/);
});
test('09b matching malformed checkpoint coordinates cannot establish canonicality', () => {
  const check = checkpoint => checkHead(checkpoint, { ...checkpoint }, head,
    { number: '0x13', parentHash: head.hash, transactions: [] }, new Set(), new Set());
  for (const value of invalidHashes) assert.throws(() => check({ ...cp, hash: value }), /CHECKPOINT_REORG/);
  for (const number of invalidQuantities) assert.throws(() => check({ ...cp, number }), /NONCANONICAL_RPC_QUANTITY/);
});
test('06 reverted receipt', () => assert.throws(() => mined({ ...receipt, status: '0x0' }), /REVERT/));
test('07 dropped or invisible is unknown, not retryable', () => assert.throws(() => mined(null, cp, '0x12', null), /UNKNOWN_TAIL/));
test('08 one descendant then fork at inclusion height', () => {
  assert.throws(() => mined(receipt, cp, '0x11'), /CANONICAL_K2/);
  assert.throws(() => mined(receipt, { ...cp, hash: id('reorg') }), /CANONICAL_K2/);
});
test('09 previously sealed checkpoint orphaned', () => assert.rejects(probe(alter('eth_getBlockByNumber', (b, tag) => tag === cp.number ? { ...b, hash: id('orphan') } : b)), /CHECKPOINT_REORG/));
test('10 wrong chain', () => assert.rejects(probe(alter('eth_chainId', () => '0x1')), /CHAIN/));
test('11 wrong target or linked contract', async () => {
  assert.throws(() => mined(receipt, cp, '0x12', { ...tx, to: contracts.BUD }), /PAYLOAD/);
  await assert.rejects(probe(alter('Governor.treasury', () => contracts.GOV)), /Governor.treasury/);
});
test('12 runtime change on pending only', () => assert.rejects(probe(alter('eth_getCode', (v, a, tag) => a === contracts.GOV && tag === 'pending' ? '0x6001' : v)), /CODE/));
test('13 admin unexpectedly retained, unexpected role delta', async () => {
  await assert.rejects(probe(alter('Treasury.hasRole', (v, args) => args[1] === accounts.deployer ? true : v)), /Treasury.hasRole/);
  await assert.rejects(probe(alter('eth_getLogs', () => [{ address: contracts.Treasury }])), /UNEXPECTED_DELTA/);
});
const journal = { binding: digest(binding), records: [{ status: 'CONFIRMED_K2', transactionHash: hash, receipt }] };
const seal = digest(journal);

// D2 dry run only. Both pins and the reconciled claim history come from the
// reviewer, never from the proposed grant. No key, transport or live wire format.
const bootstrapEnds = [3, 5, 8, 10, 13, 15, 17];
function reviewRange(grant, { approved, ledger, ledgerPin, now }) {
  bind(binding, grant.binding);
  assert.equal(digest(grant), approved, 'GRANT_PIN');
  assert.equal(digest(ledger), ledgerPin, 'LEDGER_PIN');
  assert.ok(!ledger.claims.includes(grant.session), 'USED');
  assert.equal(ledger.status, 'RECONCILED_K2', 'TAIL_HOLD');
  assert.equal(grant.history, ledgerPin, 'HISTORY');
  const ordinal = ledger.claims.length;
  const start = ordinal === 0 ? 0 : bootstrapEnds[ordinal - 1];
  assert.ok(ordinal < bootstrapEnds.length && ledger.prefix === start &&
    grant.start === start && grant.end === bootstrapEnds[ordinal], 'BOUNDARY');
  // permit uses the combined inventory, with the six funding rows first.
  const range = { ...grant, start: start + 6, end: grant.end + 6 };
  permit(range, digest(binding), range.start, 'sign', now);
  return 'REVIEW_ONLY';
}

test('D2: seven independent approvals cover exactly 17 bootstrap rows; no renewal or replay', () => {
  const ledger = { prefix: 0, claims: [], status: 'RECONCILED_K2' };
  const rows = [];
  for (const end of bootstrapEnds) {
    const start = ledger.prefix;
    const grant = { binding: digest(binding), session: `grant-${start}`, start, end,
      history: digest(ledger), created: start * 600000, expires: start * 600000 + 360000 };
    const review = (candidate, now = grant.created, ledgerPin = digest(ledger)) =>
      reviewRange(candidate, { approved: digest(candidate), ledger, ledgerPin, now });
    assert.equal(review(grant), 'REVIEW_ONLY');
    assert.throws(() => review(grant, grant.expires), /EXPIRY/);
    assert.throws(() => review({ ...grant, expires: grant.created + 480001 }), /EXPIRY/);
    assert.throws(() => review({ ...grant, end: end + 1 }), /BOUNDARY/);
    assert.throws(() => review({ ...grant, history: digest([]) }), /HISTORY/);
    assert.throws(() => review(grant, grant.created, digest([])), /LEDGER_PIN/);
    assert.throws(() => reviewRange({ ...grant, expires: grant.expires + 1 },
      { approved: digest(grant), ledger, ledgerPin: digest(ledger), now: grant.created }), /GRANT_PIN/);
    ledger.status = 'SUBMITTED';
    assert.throws(() => review(grant), /TAIL_HOLD/);
    ledger.status = 'RECONCILED_K2';
    for (let i = start; i < end; i++) rows.push(i);
    ledger.claims.push(grant.session);
    ledger.prefix = end;
    assert.throws(() => review(grant), /USED/);
  }
  assert.deepEqual(rows, Array.from({ length: 17 }, (_, i) => i));
});

test('D3: a later pending sample can invalidate an otherwise clean observation', async () => {
  for (const to of [accounts.B, contracts.Timelock]) {
    let samples = 0;
    await assert.rejects(probe(pending(block => {
      if (++samples === 2) block.transactions[0].to = to;
      return block;
    })), /PENDING_TARGET/);
  }
  for (const mismatch of [{ from: accounts.B }, { nonce: '0x1' }, { gasPrice: '0x4' }])
    assert.throws(() => mined(receipt, cp, '0x12', { ...tx, ...mismatch }), /PAYLOAD/);
});
test('14 missing dependency even if bytes match', () => assert.throws(() => recover(journal, seal, 2), /DEPENDENCY/));
test('15 treasury prematurely seeded', () => assert.rejects(probe(alter('BUD.balanceOf', (v, [a]) => a === contracts.Treasury ? 1n : v)), /BUD.balanceOf/));
test('16 cap and sender balance checked independently', async () => {
  assert.throws(() => spending(op, 180000n, 1n, 180000n, 3n), /BUDGET/);
  assert.throws(() => spending(op, 179999n, 0n, 180000n, 3n), /BUDGET/);
  await assert.rejects(probe(alter('eth_getBalance', () => '0x0')), /BALANCE/);
});
test('17 exact expiry, funding floor and wrong scope stop new capabilities', () => {
  const grant = { binding: seal, start: 16, end: 21, created: 0, expires: 480000 };
  for (const phase of ['sign', 'dispatch']) assert.throws(() => permit(grant, seal, 18, phase, 480000), /EXPIRY/);
  assert.throws(() => permit({ ...grant, start: 4, end: 6 }, seal, 4, 'sign', 195500), /EXPIRY/);
  assert.throws(() => permit(grant, seal, 21, 'sign', 1), /SCOPE/);
  const funding = { ...grant, start: 0, end: 2 };
  assert.throws(() => permit(funding, seal, 0, 'entry', 80000), /EXPIRY/);
  permit(funding, seal, 0, 'password', 180000);
  assert.throws(() => permit(funding, seal, 0, 'password', 180001), /EXPIRY/);
});
test('18 clean restart is review-only, not a grant', () => assert.equal(recover(structuredClone(journal), seal, 1), 'REVIEW_ONLY'));
for (const [n, status] of [[19, 'SIGNED'], [20, 'SUBMITTED'], ['20b', 'INTENT']]) test(`${n} crash with ${status} cannot advance`, () => {
  const copy = { ...journal, records: [...journal.records, { status, transactionHash: hash }] };
  assert.throws(() => recover(copy, digest(copy), 2), /TAIL_HOLD/);
});
test('21 timeout during a live gate propagates', () => assert.rejects(probe(alter('eth_estimateGas', () => { throw new DOMException('deadline', 'TimeoutError'); })), { name: 'TimeoutError' }));
test('22 stale head, split views and unclassifiable pending fail closed', async () => {
  await assert.rejects(probe(undefined, cp), /STALE_HEAD/);
  await assert.rejects(probe(pending(b => ({ ...b, parentHash: id('other') }))), /STALE_HEAD/);
  await assert.rejects(probe(pending(b => ({ ...b, transactions: [hash] }))), /UNKNOWN_PENDING/);
  let seen = 0;
  await assert.rejects(probe(alter('eth_getBlockByNumber', (b, tag) => {
    if (tag === 'latest') seen++;
    return seen < 2 ? b : tag === 'latest' ? { ...b, hash: id('new') } : tag === 'pending' ? { ...b, parentHash: id('new') } : b;
  })), /HEAD_CHANGED_IN_LIVE_GATE/);
});
test('23 removed or edited journal', () => {
  assert.throws(() => recover(null, seal, 1), /JOURNAL/);
  assert.throws(() => recover({ ...journal, records: [] }, seal, 1), /JOURNAL/);
  const gap = { ...journal, records: [{ status: 'SIGNED' }, ...journal.records] };
  assert.throws(() => recover(gap, digest(gap), 2), /TAIL_HOLD/);
});
test('24 even a rehashed historical case or address stays excluded', () => {
  const held = JSON.parse(readFileSync(new URL('../docs/evidence/sc10-new-case-adapter-20261205/accounts.json', import.meta.url)));
  for (const change of [{ caseId: 'sc10-new-20261205t083534z' }, { accounts: { ...accounts, B: held.accounts.A } }]) {
    const attempt = { ...binding, ...change };
    assert.throws(() => bind(attempt, digest(attempt)), /CASE|HISTORICAL_ADDRESS_OVERLAP/);
  }
});
test('24b visible pending transfer into the deployment is not unrelated churn', () =>
  assert.rejects(probe(pending(b => ({ ...b, transactions: [{ ...b.transactions[0], to: contracts.Timelock }] }))), /PENDING_TARGET/));
test('25 substituted wrapper, endpoint or source', () => {
  for (const change of [{ source: '1'.repeat(40) }, { endpoint: ENDPOINT + '/' }, { wrapper: digest('other') }])
    assert.throws(() => bind({ ...binding, ...change }, digest(binding)), /SOURCE|ENDPOINT|BINDING/);
});
