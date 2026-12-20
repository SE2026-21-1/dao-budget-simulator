import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Transaction, Wallet, ZeroHash, concat, id, keccak256, toBeHex, toQuantity } from 'ethers';
import { beaconRoots, codeFrame } from '../scripts/sc10_code_frame.mjs';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { bounded } from '../scripts/sc10_bootstrap_schedule.mjs';
import { executeFundingSegment } from '../scripts/sc10_case_execution.mjs';
import { createSyntheticFundingContinuationStore } from '../scripts/sc10_case_journal.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { buildDeploymentPlan } from '../scripts/sc10_deployment_coordinator.mjs';
import { orderFormat } from '../scripts/sc10_transaction_permit.mjs';
import { operatorAdapter } from '../scripts/sc10_tx_operator.mjs';
import { reviewPacket } from '../scripts/sc10_tx_packet.mjs';
import { encode, fundingFixture } from './helpers/sc10-funding-synthetic.mjs';
import { fundingFrameR2 } from './helpers/sc10-impact.mjs';

process.env.SC10_OPTION_C_LOCAL = '1';
const outside = new Wallet(id('SC10_F1_PUBLIC_BACKGROUND_FIXTURE'));
const pending = await Promise.all([2, 3].map(async (type, nonce) => {
  const blob = type === 3 ? { blobVersionedHashes: ['0x01' + 'ab'.repeat(31)], maxFeePerBlobGas: 10n } : {};
  const tx = Transaction.from(await outside.signTransaction({ type, chainId: 11155111, nonce, to: outside.address,
    gasLimit: 100000n, data: '0xf00dbabe', maxFeePerGas: 100000000n, maxPriorityFeePerGas: 1n, ...blob }));
  return { hash: tx.hash, from: tx.from, to: tx.to, nonce: toQuantity(nonce), input: tx.data,
    type: toQuantity(type), chainId: toQuantity(tx.chainId), gas: toQuantity(tx.gasLimit), value: '0x0',
    accessList: tx.accessList, maxFeePerGas: toQuantity(tx.maxFeePerGas), maxPriorityFeePerGas: '0x1',
    r: tx.signature.r, s: tx.signature.s, yParity: toQuantity(tx.signature.yParity),
    ...(type === 3 && { blobVersionedHashes: tx.blobVersionedHashes, maxFeePerBlobGas: '0xa' }) };
}));

function operator(options) {
  const pins = { helper: options.helperSha, policy: '8'.repeat(64), application: '9'.repeat(40) };
  const planBytes = encode(buildDeploymentPlan({ ...options, strategy: 'TRANSACTION_SCOPED_PROPOSED',
    helperSource: pins.helper, operationalPolicySha256: pins.policy, applicationReleaseSource: pins.application }));
  const packet = reviewPacket({ ...options, planBytes, approvedPlanSha256: sha256(planBytes) }, pins);
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const review = { publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('hex'),
    packetSha256: sha256(JSON.stringify(packet, null, 2) + '\n'), quoteMs: 60000, loadMs: 20000, signMs: 5000, dispatchMs: 1000 };
  return { review, ...operatorAdapter(packet, review, sha256(JSON.stringify(review)),
    ({ message }) => sign(null, Buffer.from(message), privateKey).toString('hex')) };
}

// One simulated wave resolves every outstanding RPC together. Real persistence,
// signing and decision CPU are measured separately, not added to virtual time.
async function model(t, waveMs = 0, offset = 0) {
  const f = fundingFixture(2, PROFILE_TTL480, { caseId: 'sc10-synthetic-owned-fork-1', campaignId: 'synthetic-tx-funding' });
  const { saved, options, binding } = f, grant = await f.grant(), op = operator(options);
  const { maxAgeSeconds, deadlineAdmission, ...inventory } = JSON.parse(grant.authorityBytes);
  const authorityBytes = encode({ ...inventory, format: orderFormat, review: op.review });
  const root = await mkdtemp(join(tmpdir(), 'sc10-r2-f1-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const inputPaths = ['profile', 'accounts', 'authority'].map(name => join(root, `${name}.json`));
  await Promise.all([grant.profileBytes, grant.accountsBytes, authorityBytes].map((bytes, i) =>
    writeFile(inputPaths[i], bytes, { mode: 0o600 })));
  const store = () => createSyntheticFundingContinuationStore({ ...binding, ledgerDirectory: join(root, 'ledger'), inputPaths, r2: true });
  const origin = saved.now, decisions = [], marks = {}, fees = [], blocks = new Map();
  const height = () => 14 + Math.floor((saved.now - origin + offset) / 12000);
  const hash = n => n === 10 ? inventory.anchor.hash : id(`block-${n}`);
  function block(n) {
    if (!blocks.has(n)) blocks.set(n, { number: toQuantity(n), hash: hash(n), parentHash: hash(n - 1),
      stateRoot: id(`state-${n}`), transactions: Array.from({ length: 100 }, (_, i) => id(`background-${n}-${i}`)) });
    return blocks.get(n);
  }
  let calls = 0, waves = 0, wave;
  const snapshot = () => ({ calls, waves, now: saved.now, head: height(), wall: performance.now() });
  const lease = inner => ({ ...inner,
    async persistJournal(value) {
      await inner.persistJournal(value);
      saved.journals.push(value);
      if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') marks.start ??= snapshot();
    },
    async persistAttempt(value) {
      await inner.persistAttempt(value);
      if (value.phase === 'SUBMISSION_GATE' && saved.sends === 1) marks.signed ??= snapshot();
    } });
  saved.onLoad = () => { if (saved.loads === 2) marks.load = snapshot(); };
  saved.onSign = () => { if (saved.signs === 2) marks.sign = snapshot(); };
  async function rpc(method, params) {
    if (saved.sends === 1 && method === 'eth_gasPrice' && decisions.length === 1) fees.push(snapshot());
    if (method === 'eth_sendRawTransaction' && saved.sends === 1) marks.dispatch = snapshot();
    calls++;
    wave ??= new Promise(resolve => setImmediate(() => { saved.now += waveMs; waves++; wave = undefined; resolve(); }));
    await wave;
    const [tag, full] = params;
    if (method === 'eth_blockNumber') return toQuantity(height());
    if (method === 'eth_getCode' && tag === beaconRoots) return '0x6000';
    if (method === 'eth_call' && !tag.to) {
      assert.deepEqual(tag, codeFrame([...Object.values(f.accounts), ...f.profile.creates.map(c => c.address)]));
      const number = full === 'pending' ? height() + 1 : full === 'latest' ? height() : Number(full);
      const result = concat([toBeHex(number, 32), keccak256('0x6000'), ...Array(14).fill(ZeroHash)]);
      return saved.onCodeFrame ? saved.onCodeFrame(result, full) : result;
    }
    if (method === 'eth_getBlockByNumber') {
      if (tag === 'latest') return block(height());
      if (tag === 'pending') return { ...await options.rpc(method, params), number: toQuantity(height() + 1),
        parentHash: hash(height()), stateRoot: id('candidate'), miner: null, withdrawals: [],
        transactions: full ? pending : pending.map(tx => tx.hash) };
      if (tag !== '0x0') return block(Number(tag));
    }
    const result = await options.rpc(method, params);
    if (method === 'eth_sendRawTransaction') {
      const included = block(height() + 1);
      const position = { blockNumber: included.number, blockHash: included.hash, transactionIndex: toQuantity(included.transactions.length) };
      included.transactions.push(result);
      Object.assign(f.transactions.get(result), position);
      Object.assign(f.receipts.get(result), position);
      saved.now += 36000; // next block inclusion plus K2
    }
    return result;
  }
  const execute = (recoverBeforeCapability = false) => {
    const disk = store();
    return executeFundingSegment({ ...grant, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
      schedule: bounded, approvedReviewSha256: op.approvedReviewSha256, pendingFrame: fundingFrameR2, rpc,
      recoverBeforeCapability, store: { ...disk, claim: async request => lease(await disk.claim(request)),
        async recoverBeforeCapability() {
          const restored = await disk.recoverBeforeCapability();
          return { ...restored, lease: lease(restored.lease) };
        } },
      decide(input) { decisions.push(input); return op.decide(input); } });
  };
  return { ...f, decisions, fees, marks, execute, snapshot, store, review: op.review,
    counts: () => [decisions.length, saved.loads, saved.signs, saved.sends] };
}

for (const waveMs of [105, 113]) for (const offset of [0, 3000, 6000, 9000])
  test(`F1 after F0 K2: 12s heads, ${waveMs}ms waves, ${offset}ms offset`, async t => {
    const f = await model(t, waveMs, offset), { marks, review } = f;
    let result;
    try { result = await f.execute(); }
    finally {
      const end = marks.dispatch ?? f.snapshot(), start = marks.start;
      if (start) {
        const quote = f.decisions[1]?.quotedAt;
        const phases = Object.fromEntries(['load', 'sign', 'signed', 'dispatch'].filter(k => marks[k]).map(k => {
          const age = marks[k].now - quote;
          return [k, { age, margin: review.quoteMs - age - review[k === 'signed' ? 'dispatchMs' : `${k}Ms`] }];
        }));
        t.diagnostic(JSON.stringify({ modelMs: end.now - start.now, rpc: end.calls - start.calls, waves: end.waves - start.waves,
          wallMs: Math.ceil(end.wall - start.wall), heads: end.head - start.head, quoteAge: end.now - quote, phases, counts: f.counts() }));
      }
    }
    assert.equal(result.status, 'SEGMENT_K2');
    assert.deepEqual(f.counts(), [2, 2, 2, 2]);
    assert.equal(result.permits[1].quotedAt, f.fees[0].now);
    assert.ok(marks.dispatch.head > marks.start.head);
    for (const phase of ['load', 'sign', 'signed', 'dispatch'])
      assert.ok(result.permits[1].expiresAt - marks[phase].now >= review[phase === 'signed' ? 'dispatchMs' : `${phase}Ms`]);
  });

for (const [boundary, counts] of [
  ['load', [2, 1, 1, 1]], ['sign', [2, 2, 1, 1]], ['signed', [2, 2, 2, 1]], ['dispatch', [2, 2, 2, 1]],
]) test(`F1 refuses fresh pending code drift at ${boundary} without entering the next capability`, async t => {
  const f = await model(t);
  f.saved.onCodeFrame = (result, tag) => {
    if (tag !== 'pending' || f.decisions.length !== 2) return result;
    const phase = f.saved.loads === 1 ? 'load' : f.saved.signs === 1 ? 'sign' : f.marks.signed ? 'dispatch' : 'signed';
    return phase === boundary ? result.slice(0, -64) + id('unexpected CREATE').slice(2) : result;
  };
  await assert.rejects(f.execute(), { code: 'CHECKPOINT_CODE_FRAME_NONEMPTY' });
  assert.deepEqual(f.counts(), counts);
  const journal = f.saved.journals.at(-1);
  assert.equal(journal.records[0].status, 'CONFIRMED_K2');
  if (counts[2] === 2) {
    assert.match(journal.records[1].transactionHash, /^0x[0-9a-f]{64}$/);
    assert.equal(journal.failure.phase, boundary === 'signed' ? 'SIGNED_PERSISTED_GATE' : 'SUBMISSION_GATE');
  }
});

test('F1 timeout after first fee: retry reprices the offer without renewing time or changing an approved estimate', async t => {
  const f = await model(t), approved = 120000000n, prices = [];
  f.saved.onRpc = (method, [tx]) => {
    if (!f.marks.start) return;
    if (method === 'eth_estimateGas' && f.fees.length === 1) {
      f.saved.now += 9000;
      f.saved.quote = approved;
      throw Object.assign(new Error('read timeout'), { code: 'ETIMEDOUT' });
    }
    if (f.decisions.length === 2) {
      f.saved.quote = 150000000n;
      if (method === 'eth_estimateGas') prices.push(tx.gasPrice);
    }
  };
  const result = await f.execute(), permit = result.permits[1];
  assert.equal(permit.quotedAt, f.fees[0].now);
  assert.equal(permit.issuedAt - permit.quotedAt, 9000);
  assert.equal(permit.expiresAt, f.fees[0].now + f.review.quoteMs);
  assert.equal(result.records[1].unsigned.gasPriceWei, String(approved));
  assert.ok(prices.length >= 4 && prices.every(price => price === toQuantity(approved)));
  assert.deepEqual(f.counts(), [2, 2, 2, 2]);
});

test('F1 retry after a slow estimate cannot extend the original load deadline', async t => {
  const f = await model(t);
  f.saved.onRpc = method => {
    if (method === 'eth_estimateGas' && f.fees.length === 1) {
      f.saved.now += f.review.quoteMs - f.review.loadMs + 1;
      throw Object.assign(new Error('read timeout'), { code: 'ETIMEDOUT' });
    }
  };
  await assert.rejects(f.execute(), { code: 'INSUFFICIENT_OPERATOR_MARGIN', recovery: 'NEW_DECISION_REQUIRED' });
  assert.deepEqual(f.counts(), [2, 1, 1, 1]);
});

test('F1 continuous head movement exhausts the load gate; cold recovery needs a fresh decision, never another F0', async t => {
  const f = await model(t);
  f.saved.onRpc = method => {
    if (method === 'eth_gasPrice' && f.decisions.length === 2) f.saved.now += 12000;
  };
  await assert.rejects(f.execute(), { code: 'OBSERVATION_BUDGET_EXHAUSTED', recovery: 'NEW_DECISION_REQUIRED' });
  assert.deepEqual(f.counts(), [2, 1, 1, 1]);
  const first = f.saved.journals.at(-1).records[0];
  f.saved.onRpc = undefined;
  const result = await f.execute(true);
  assert.equal(result.status, 'SEGMENT_K2');
  assert.deepEqual(result.records[0], first);
  assert.equal(result.aborts[0].permit.intent, f.decisions[1].intent);
  assert.notEqual(result.permits[1].intent, f.decisions[1].intent);
  assert.deepEqual(f.counts(), [3, 2, 2, 2]);
});

for (const [code, inject] of [
  ['ACTOR_NONCE_DRIFT', f => { f.nonces.deployer = '99'; }],
  ['RECEIPT_NOT_CANONICAL', f => { f.receipts.values().next().value.blockHash = id('orphan'); }],
  ['JOURNAL_RECEIPT_MISSING', f => f.receipts.clear()],
]) test(`F1 approval cannot admit drifted F0 evidence: ${code}`, async t => {
  const f = await model(t);
  f.saved.onRpc = method => { if (method === 'eth_gasPrice' && f.decisions.length === 2) inject(f); };
  await assert.rejects(f.execute(), { code });
  assert.deepEqual(f.counts(), [2, 1, 1, 1]);
  assert.equal(f.saved.journals.at(-1).records[0].status, 'CONFIRMED_K2');
});

test('F1 declines signing if two observed gate costs plus the dispatch floor no longer fit', async t => {
  const f = await model(t);
  f.saved.onRpc = method => {
    if (method === 'eth_gasPrice' && f.saved.loads === 2) {
      f.saved.now += 20000;
      f.saved.onRpc = undefined;
    }
  };
  await assert.rejects(f.execute(), { code: 'INSUFFICIENT_OPERATOR_MARGIN' });
  assert.equal(f.saved.journals.at(-1).failure.phase, 'PRE_SIGN_PERSISTED_GATE');
  assert.deepEqual(f.counts(), [2, 2, 1, 1]);
});

for (const phase of ['SIGNED_PERSISTED_GATE', 'SUBMISSION_GATE']) {
  for (const code of ['INSUFFICIENT_OPERATOR_MARGIN', 'FUNDING_SIGNED_TAIL_OBSERVED'])
    test(`F1 ${phase}: ${code} retains the signed identity without transport`, async t => {
      const f = await model(t);
      f.saved.onRpc = (method, [arg]) => {
        if (f.saved.signs !== 2 || !!f.marks.signed !== (phase === 'SUBMISSION_GATE')) return;
        if (code === 'INSUFFICIENT_OPERATOR_MARGIN') {
          if (method === 'eth_gasPrice') f.saved.now += f.review.quoteMs - f.review.dispatchMs + 1;
        } else if (arg === f.saved.journals.at(-1).records[1].transactionHash) {
          if (phase === 'SIGNED_PERSISTED_GATE' && method === 'eth_getTransactionByHash')
            f.transactions.set(arg, { hash: arg, from: f.accounts.deployer, blockNumber: null });
          if (phase === 'SUBMISSION_GATE' && method === 'eth_getTransactionReceipt')
            f.receipts.set(arg, { transactionHash: arg });
        }
      };
      await assert.rejects(f.execute(), { code });
      assert.partialDeepStrictEqual(f.saved.journals.at(-1).failure, { phase, signedIdentityPersisted: true });
      assert.match(f.saved.journals.at(-1).records[1].transactionHash, /^0x[0-9a-f]{64}$/);
      await assert.rejects(f.store().recoverBeforeCapability(), { code: 'FUNDING_CONTINUATION_HOLD' });
      assert.deepEqual(f.counts(), [2, 2, 2, 1]);
    });
}

test('F1 lost transport acknowledgement preserves both hashes and blocks recovery or resend', async t => {
  const f = await model(t);
  f.saved.onRpc = method => {
    if (method === 'eth_sendRawTransaction' && f.saved.sends === 1) f.saved.mode = 'ACCEPTED_LOST';
  };
  await assert.rejects(f.execute(), { code: 'CASE_OPERATION_FAILED' });
  assert.partialDeepStrictEqual(f.saved.journals.at(-1).failure, { phase: 'SUBMITTING', submitAttempted: true });
  assert.deepEqual(f.saved.journals.at(-1).records.map(row => row.transactionHash), [...f.transactions.keys()]);
  await assert.rejects(f.store().recoverBeforeCapability(), { code: 'FUNDING_CONTINUATION_HOLD' });
  assert.deepEqual(f.counts(), [2, 2, 2, 2]);
});
