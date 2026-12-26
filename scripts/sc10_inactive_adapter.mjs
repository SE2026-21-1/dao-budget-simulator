// Offline evidence replay only. No URL, signer, activation root, transport or
// executable permit is installed or returned. Direct's null trust pin stands.
import assert from 'node:assert/strict';
import { canonicalBootstrap } from './sc10_canonical_getters.mjs';
import { estimateOffer } from './sc10_case_execution.mjs';
import { quantity, uint, validateCaseProfile } from './sc10_case_profile.mjs';
import { mapProofReads } from './sc10_independent_reads.mjs';
import { directMargin, verifyActivePermits } from './sc10_transaction_permit.mjs';
import { verifyStageEvidence } from './sc10_tx_activation.mjs';
import { bindOperator } from './sc10_tx_direct.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

const inactive = Object.freeze({ status: 'HOLD', canSign: false, canSend: false, canResume: false });

async function replay({ config, root, evidence, journal, observation }) {
  const now = Date.parse(observation.observedAt);
  verifyStageEvidence(root, evidence, now);
  const order = parsePublicJson(evidence.authorityBytes);
  assert.equal(evidence.approvedReviewSha256, config.approvedReviewSha256, 'REVIEW_PIN');
  assert.equal(journal.authoritySha256, evidence.approvedAuthoritySha256, 'INVENTORY_PIN');
  assert.equal(journal.chainId, '11155111');
  assert.match(journal.claimSha256, /^[a-f0-9]{64}$/);
  for (const key of ['caseId', 'stage', 'fromPrefix', 'toPrefix', 'profileSha256', 'accountsSha256', 'prefixProofSha256'])
    assert.equal(journal[key], order[key], 'JOURNAL_SCOPE');
  const snapshot = structuredClone(journal);
  const row = snapshot.records.at(-1), approval = snapshot.permits.at(-1);
  assert.ok(snapshot.status !== 'FAIL_STOP' && row?.status === 'AWAITING_SIGNER' && row.signAttempted === false &&
    !Object.hasOwn(row, 'transactionHash') && !Object.hasOwn(row, 'receipt'), 'UNRESOLVED_TAIL');
  verifyActivePermits(order, snapshot);
  directMargin(order, observation, 'load', approval);
  const context = validateCaseProfile(config.input);
  const prefix = order.fromPrefix + snapshot.records.length - 1;
  // Reconstruct the exact challenge, never prompt or mint a new decision.
  const operator = bindOperator(config, ({ challenge }) => {
    assert.deepEqual({ ...challenge, signature: approval.signature }, approval, 'DECISION_DRIFT');
    return approval.signature;
  });
  await operator.decide({ order, transaction: row, prefix, intent: approval.intent, requestedAt: approval.issuedAt,
    quotedAt: approval.quotedAt, claimSha256: snapshot.claimSha256 });
  const price = uint(row.unsigned.gasPriceWei);
  assert.ok(price > 0n, 'INVALID_PRICE');
  return { context, order, prefix, approval, price, snapshot };
}

export async function reviewInactiveDecision(input) {
  const { order, prefix, approval } = await replay(input);
  return { ...inactive, stage: order.stage, prefix, intent: approval.intent, expiresAt: approval.expiresAt };
}

// A conservative #148 model for an offline transcript. One exclusive account,
// no concurrent spend outside this sequence. Count attempts before the read;
// never wait/retry to fit a quote. This is not provider-arrival qualification.
const costs = { eth_chainId: 5, eth_blockNumber: 10, eth_getBlockByNumber: 20, eth_getBlockByHash: 20, eth_getBalance: 20,
  eth_getTransactionCount: 20, eth_getCode: 20, eth_getTransactionByHash: 20, eth_getTransactionReceipt: 20,
  eth_call: 26, eth_gasPrice: 20, eth_estimateGas: 20, eth_getLogs: 60 };
const accounts = new WeakSet();
export function accountBudget(now) {
  let last = now(), credit = 0, used = 0, attempts = 0, cu = 0;
  const ready = last + 12500, recent = [];
  let peak = 0;
  function refresh() {
    const at = now();
    assert.ok(Number.isFinite(at) && at >= last && at >= ready, 'ACCOUNT_QUARANTINE');
    credit = Math.min(2400, credit + (at - last) * 0.24);
    last = at;
    while (recent.length && recent[0].at + 10500 <= at) used -= recent.shift().cost;
    return at;
  }
  return Object.freeze({
    debit(method, reserveDispatch = false, ceiling = 2400, responseDebt = 0) {
      const cost = method === 'eth_sendRawTransaction' ? 50 : costs[method];
      assert.ok(Number.isInteger(cost), 'UNKNOWN_CHARGE');
      const at = refresh(), debt = Math.max(used, responseDebt);
      const required = cost + (reserveDispatch ? 50 : 0);
      assert.ok(debt + required <= Math.min(2400, ceiling) && credit >= required, 'ACCOUNT_QUOTA');
      recent.push({ at, cost });
      used += cost;
      credit -= cost;
      attempts++;
      cu += cost;
      peak = Math.max(debt + cost, peak);
      return cost;
    },
    reserve(remaining, responseDebt = 0) {
      refresh();
      assert.ok(Number.isSafeInteger(remaining) && remaining > 0 && Math.max(used, responseDebt) + remaining <= 2400 &&
        credit >= remaining, 'DISPATCH_RESERVE');
    },
    peak: () => peak,
    totals: () => ({ attempts, cu }),
  });
}

export function inactiveAccount(read, now) {
  const budget = accountBudget(now);
  const account = Object.freeze({
    async rpc(method, params = []) {
      assert.ok(Object.hasOwn(costs, method), 'READ_ONLY');
      budget.debit(method);
      return read(method, params);
    },
    totals: budget.totals,
  });
  accounts.add(account);
  return account;
}

// Rehearse both boundaries without signing between them. The prefix is the
// complete bootstrap history, not just this inventory's storage segment.
export async function rehearseInactiveBootstrap(input, { account, sourceRoot, history, clock }) {
  assert.ok(accounts.has(account), 'ACCOUNT_REQUIRED');
  const observedAt = Date.parse(input.observation.observedAt);
  const records = structuredClone(history);
  const { context, order, prefix, approval, price, snapshot } = await replay(input);
  assert.equal(order.stage, 'BOOTSTRAP');
  assert.equal(records.length, prefix, 'UNRESOLVED_TAIL');
  assert.deepEqual(records.slice(order.fromPrefix), snapshot.records.slice(0, -1), 'PREFIX_DRIFT');
  const { rpc } = account, { profile } = context, op = profile.bootstrap[prefix];
  const gate = await canonicalBootstrap({ context, journal: { ...snapshot, records }, confirmedPrefix: prefix, root: sourceRoot, rpc });
  const balances = new Map();
  async function pending(height) {
    await estimateOffer(rpc, context, order, op, price);
    await mapProofReads(Object.entries(gate.proof.actorNonces), async ([role, { address, expected }]) => {
      for (const tag of [height, 'pending']) {
        assert.equal(await rpc('eth_getCode', [address, tag]), '0x', 'ACTOR_CODE');
        assert.equal(quantity(await rpc('eth_getTransactionCount', [address, tag])), uint(expected), 'ACTOR_NONCE');
        const balance = quantity(await rpc('eth_getBalance', [address, tag]));
        if (!balances.has(role)) balances.set(role, balance);
        assert.equal(balance, balances.get(role), 'ACTOR_BALANCE');
        if (role === op.role) assert.ok(balance >= uint(op.gasLimit) * price + uint(op.valueWei), 'ACTOR_FUNDS');
      }
    });
  }
  const start = clock();
  assert.ok(Date.parse(start.observedAt) >= observedAt, 'CLOCK_ROLLBACK');
  directMargin(order, start, 'load', approval);
  const preSign = await gate.boundary('PRE_SIGN', pending);
  const sign = clock();
  directMargin(order, sign, 'sign', approval, Date.parse(sign.observedAt) - Date.parse(start.observedAt));
  const preDispatch = await gate.boundary('PRE_DISPATCH', pending);
  const end = clock();
  assert.ok(Date.parse(end.observedAt) >= Date.parse(sign.observedAt), 'CLOCK_ROLLBACK');
  directMargin(order, end, 'dispatch', approval);
  return { ...inactive, anchor: gate.proof.tipAnchor, getterCount: gate.getterCount, preSign, preDispatch, ...account.totals() };
}
