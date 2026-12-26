import assert from 'node:assert/strict';
import test from 'node:test';
import { ZeroAddress, ZeroHash, concat, id, toBeHex, toQuantity } from 'ethers';
import { canonicalBootstrap } from '../scripts/sc10_canonical_getters.mjs';
import { inactiveAccount, rehearseInactiveBootstrap } from '../scripts/sc10_inactive_adapter.mjs';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';
import { bindOperator } from '../scripts/sc10_tx_direct.mjs';
import { requestPermit } from '../scripts/sc10_transaction_permit.mjs';
import { campaignFixture, fixture } from './helpers/sc10-bootstrap-synthetic.mjs';
import { activationFixture, caseId, setup } from './helpers/sc10-direct-synthetic.mjs';
import { encode } from './helpers/sc10-funding-synthetic.mjs';

const word = n => toBeHex(n, 32);
// Decode the framed STATICCALL targets and inputs independently, then ask the
// e17 fixture for each result. No pending contract response exists here.
async function framed(read, data, tag, tip, fault) {
  const words = [word(fault === 'height' ? 1 : tag), fault === 'parent' ? ZeroHash : tip.parentHash];
  const calls = data.matchAll(/((?:7f[\da-f]{64}61....52)+)61008061....61(....)600073([\da-f]{40})5afa/gi);
  for (const [, stores, length, target] of calls) {
    const bytes = [...stores.matchAll(/7f(.{64})61....52/g)].map(m => m[1]).join('');
    const call = { to: '0x' + target, data: '0x' + bytes.slice(0, parseInt(length, 16) * 2) };
    const value = await read('eth_call', [call, tag]);
    words.push(word(fault === 'revert' ? 0 : 1), word(fault === 'size' ? 129 : (value.length - 2) / 2),
      (fault === 'value' ? '0xff' : value).padEnd(258, '0'));
  }
  return fault === 'length' ? '0x' : concat(words);
}

function sample(f) {
  const read = f.rpc, prefix = f.confirmedPrefix, profile = f.context.profile;
  const state = { frames: 0, estimates: 0, candidates: 0 };
  const rpc = async (method, params = []) => {
    const [arg, tag] = params;
    const advanced = state.fault === 'advance' && state.frames > 0;
    if (advanced && method === 'eth_blockNumber') return toQuantity(BigInt(await read(method)) + 1n);
    if (method === 'eth_getBlockByNumber') {
      if (arg === 'pending') {
        const tip = await rpc(method, ['latest', false]);
        if (tag) state.candidates++;
        return { number: toQuantity(BigInt(tip.number) + 1n), parentHash: tip.hash, stateRoot: ZeroHash,
          withdrawals: state.fault === 'withdrawal' ? undefined : [], miner: ZeroAddress, transactions: [],
          baseFeePerGas: '0x1', gasLimit: '0x3938700' };
      }
      const block = advanced && arg === 'latest'
        ? await read(method, [await rpc('eth_blockNumber'), false]) : await read(method, params);
      if (state.fault === 'reorg' && state.frames && arg !== 'latest') block.hash = id('other');
      return { ...block, stateRoot: id(block.hash) };
    }
    if (method === 'eth_call') {
      assert.match(tag, /^0x[0-9a-f]+$/);
      if (!arg.to) {
        state.frames++;
        const tip = await read('eth_getBlockByNumber', ['latest', false]);
        assert.equal(tag, tip.number);
        return framed(read, arg.data, tag, tip, state.fault);
      }
    }
    const index = profile.creates.findIndex(c => c.address === arg);
    if (method === 'eth_getTransactionCount' && index >= 0) return index < prefix ? '0x1' : '0x0';
    if (method === 'eth_getBalance') return index >= 0 ? '0x0' : state.fault === 'balance' && tag === 'pending' ? '0x0' : '0x1000000000000';
    if (method === 'eth_gasPrice') return '0x2';
    if (method === 'eth_estimateGas') {
      assert.equal(tag, 'pending');
      assert.equal(arg.gasPrice, '0x5f5e100');
      state.estimates++;
      return '0x5208';
    }
    return read(method, params);
  };
  return { ...f, rpc, state };
}

for (const prefix of [0, 5, 10, 11, 12, 16, 17]) test(`B: e17 prefix ${prefix}, two fresh numbered closes`, async () => {
  const f = sample(fixture(prefix)), gate = await canonicalBootstrap(f);
  assert.equal(gate.proof.receiptLinks.length, prefix);
  assert.equal(gate.proof.canSign, false);
  const check = async height => assert.equal(BigInt(height), BigInt(gate.proof.tipAnchor.number));
  await gate.boundary('PRE_SIGN', check);
  const first = f.state.frames;
  assert.equal(first > 0, prefix > 0);
  await gate.boundary('PRE_DISPATCH', check);
  assert.equal(f.state.frames, first * 2);
  assert.equal(f.state.candidates, 4);
  await assert.rejects(gate.boundary('PRE_DISPATCH', check), /SEQUENCE/);
});

for (const delta of [0n, 2n]) test(`B: pending H+1 ROOT_ZERO with divergent eth_call NUMBER H+${delta}`, async () => {
  const f = sample(fixture(10));
  const tip = await f.rpc('eth_getBlockByNumber', ['latest', false]);
  let pendingCalls = 0;
  const rpc = async (method, params = []) => {
    if (method === 'eth_call' && params[1] === 'pending') {
      pendingCalls++;
      return word(BigInt(tip.number) + delta);
    }
    return f.rpc(method, params);
  };
  const gate = await canonicalBootstrap({ ...f, rpc });
  for (const phase of ['PRE_SIGN', 'PRE_DISPATCH'])
    await gate.boundary(phase, height => assert.equal(height, tip.number));
  assert.equal(pendingCalls, 0);
  assert.ok(f.state.frames > 0);
});

for (const [fault, error] of Object.entries({ height: /GETTER_HEIGHT/, parent: /GETTER_PARENT/, length: /FRAME_LENGTH/,
  revert: /GETTER_REVERT/, size: /RETURN_SIZE/, value: /GETTER_VALUE/, reorg: /GETTER_REORG/,
  advance: /HEAD_CHANGED/, withdrawal: /UNKNOWN_WITHDRAWALS/ })) test(`B: dispatch HOLD on ${fault}`, async () => {
  const f = sample(fixture(1)), gate = await canonicalBootstrap(f);
  const check = async height => assert.equal(height, '0xc');
  await gate.boundary('PRE_SIGN', check);
  f.state.frames = 0;
  f.state.fault = fault;
  await assert.rejects(gate.boundary('PRE_DISPATCH', check), error);
  await assert.rejects(gate.boundary('PRE_DISPATCH', check), /SEQUENCE/);
});

test('B: unconfirmed tail stops before any read', async () => {
  const f = fixture(1);
  f.journal.records.push({ status: 'SUBMITTED' });
  await assert.rejects(canonicalBootstrap(f), /UNRESOLVED_TAIL/);
  assert.deepEqual(f.calls, []);
});

test('account: quarantine, charged failures, rolling limit, rollback and no writes', async () => {
  let t = 0, reads = 0;
  const a = inactiveAccount(async () => { if (++reads === 1) throw new Error('timeout'); }, () => t);
  const read = () => a.rpc('eth_getLogs');
  t = 12499;
  await assert.rejects(read(), /QUARANTINE/);
  t++;
  await assert.rejects(a.rpc('eth_sendRawTransaction'), /READ_ONLY/);
  await assert.rejects(read(), /timeout/);
  for (let i = 1; i < 40; i++) await read();
  t += 10499;
  await assert.rejects(read(), /QUOTA/);
  assert.deepEqual(a.totals(), { attempts: 40, cu: 2400 });
  t++;
  await read();
  t--;
  await assert.rejects(read(), /QUARANTINE/);
  assert.equal(reads, 41);
});

test('offline adapter: witnessed B6 decision → e17 K2 prefix → two pending estimates, no capability', async () => {
  const { options, f } = await campaignFixture(5, undefined, caseId);
  const direct = setup(options, 240000), { root, issue } = activationFixture(direct);
  const { config, context } = direct;
  const dependency = encode({ status: 'COMPLETE_K2', stage: 'FUNDING', chainId: '11155111', confirmations: '2', caseId,
    helperSha: config.pins.helper, profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
    format: 'dao-budget-sc10-funding-campaign-evidence-v1', deploymentSource: SOURCE, segmentSize: 2,
    campaignId: `direct-funding-${caseId}`, historySha256: sha256('history'), prefixProofSha256: sha256('proof'),
    history: [0, 2, 4].map(fromPrefix => ({ claim: { fromPrefix, toPrefix: fromPrefix + 2 } })) });
  const order = { ...direct.make('BOOTSTRAP', 5), fundingJournalSha256: sha256(dependency) };
  const evidence = issue(order, dependency), { decide } = bindOperator(config, direct.ask);
  const { id: operationId, from, to, data, nonce, valueWei, gasLimit } = context.profile.bootstrap[5];
  const journal = { ...order, chainId: '11155111', claimSha256: sha256('B6'), authoritySha256: evidence.approvedAuthoritySha256,
    aborts: [], permits: [], records: [{ operationId, status: 'AWAITING_SIGNER', signAttempted: false,
      unsigned: { from, to, data, nonce, valueWei, gasLimit, gasPriceWei: '100000000' } }] };
  let approval;
  await assert.rejects(requestPermit(order, journal, async request => (approval = await decide(request)),
    () => 1100, 1020), /CLOCK_BOUND_REQUIRED/);
  journal.permits.push(approval);
  // One virtual timeline for quota and authority. Fixed H is not a latency claim.
  const s = sample(f);
  let t = -11390;
  const clock = () => ({ observedAt: new Date(t).toISOString(), status: 'MEASURED_NOT_AUTHORIZED',
    currentErrorBoundUs: 1001, coverageFromMs: 1010 });
  const account = inactiveAccount((...args) => { t += 150; return s.rpc(...args); }, () => t);
  t += 12500;
  const run = () => rehearseInactiveBootstrap({ config, root, evidence, journal, observation: clock() },
    { account, sourceRoot: f.root, history: f.journal.records, clock });
  const report = await run();
  assert.equal(report.status, 'HOLD');
  assert.equal(report.canSign || report.canSend || report.canResume, false);
  assert.equal(report.anchor.number, '24');
  assert.equal(s.state.estimates, 2);
  s.state.fault = 'balance';
  await assert.rejects(run(), /ACTOR_BALANCE/);
});
