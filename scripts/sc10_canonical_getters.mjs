// Inactive Option B. Only the pinned bootstrap audit chooses calls and arguments.
import assert from 'node:assert/strict';
import { Interface, isHexString, toBeHex } from 'ethers';
import gov from '../shared/abi/GovernanceToken.json' with { type: 'json' };
import bud from '../shared/abi/BudgetToken.json' with { type: 'json' };
import treasury from '../shared/abi/Treasury.json' with { type: 'json' };
import timelock from '../shared/abi/TimelockController.json' with { type: 'json' };
import governor from '../shared/abi/BudgetGovernor.json' with { type: 'json' };
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { quantity, sha256 } from './sc10_case_profile.mjs';
import { mapProofReads } from './sc10_independent_reads.mjs';
import { fundingFrameR2 } from '../tests/helpers/sc10-impact.mjs';

const token = ['name()', 'symbol()', 'decimals()', 'totalSupply()', 'balanceOf(address)'];
const access = ['DEFAULT_ADMIN_ROLE()', 'getRoleAdmin(bytes32)', 'hasRole(bytes32,address)'];
const clock = ['CLOCK_MODE()', 'clock()'];
function policy(abi, signatures) {
  const iface = new Interface(abi);
  return new Interface(signatures.map(name => {
    const fragment = iface.getFunction(name);
    assert.ok(fragment?.constant, `GETTER_POLICY ${name}`);
    return fragment;
  }));
}
const policies = {
  GOV: policy(gov, [...token, ...clock, 'delegates(address)', 'getVotes(address)', 'getPastTotalSupply(uint256)']),
  BUD: policy(bud, token),
  Treasury: policy(treasury, [...access, 'budgetToken()', 'SPENDER_ROLE()']),
  Timelock: policy(timelock, [...access, 'getMinDelay()', 'PROPOSER_ROLE()', 'EXECUTOR_ROLE()', 'CANCELLER_ROLE()']),
  Governor: policy(governor, [...clock, 'name()', 'token()', 'treasury()', 'timelock()', 'proposalThreshold()',
    'votingDelay()', 'votingPeriod()', 'quorumNumerator()', 'quorumNumerator(uint256)', 'quorumDenominator()', 'quorum(uint256)']),
};

// #145 STATICCALL initcode, numbered only. NUMBER + BLOCKHASH(NUMBER-1)
// bind execution context, not H's own hash; re-read H separately at close.
const push = n => `61${toBeHex(n, 2).slice(2)}`;
const output = 128, stride = 64 + output;
async function checkFrame(rpc, tip, calls) {
  let data = '0x436060526001430340608052';
  for (const [i, { to, data: input }] of calls.entries()) {
    const bytes = input.slice(2), offset = 160 + i * stride;
    assert.ok(isHexString(to, 20) && [8, 72, 136].includes(bytes.length), 'GETTER_INPUT');
    for (let j = 0; j < bytes.length; j += 64)
      data += `7f${bytes.slice(j, j + 64).padEnd(64, '0')}${push(j / 2)}52`;
    data += `${push(output)}${push(offset + 64)}${push(bytes.length / 2)}600073${to.slice(2)}5afa`;
    data += `${push(offset)}523d${push(offset + 32)}52`;
  }
  const length = 64 + stride * calls.length;
  const value = await rpc('eth_call', [{ data: `${data}${push(length)}6060f3` }, tip.number]);
  assert.ok(isHexString(value, length), 'GETTER_FRAME_LENGTH');
  const word = offset => value.slice(2 + 2 * offset, 66 + 2 * offset);
  assert.equal(BigInt(`0x${word(0)}`), quantity(tip.number), 'GETTER_HEIGHT');
  assert.equal(`0x${word(32)}`, tip.parentHash, 'GETTER_PARENT');
  for (const [i, { expected }] of calls.entries()) {
    const start = 64 + stride * i;
    assert.equal(BigInt(`0x${word(start)}`), 1n, 'GETTER_REVERT');
    const size = (expected.length - 2) / 2;
    assert.ok(size > 0 && size <= output && BigInt(`0x${word(start + 32)}`) === BigInt(size), 'GETTER_RETURN_SIZE');
    const offset = 2 + 2 * (start + 64);
    assert.equal(`0x${value.slice(offset, offset + size * 2)}`, expected, 'GETTER_VALUE');
  }
}

// A header alone does not prove an arbitrary intervening block harmless.
// Only the owned, post-Merge, empty-block rehearsal uses this fast path.
export async function emptySuccessor(rpc, tip) {
  const head = await rpc('eth_getBlockByNumber', ['latest', false]);
  const count = quantity(head.number) - quantity(tip.number);
  assert.ok(count >= 0n && count <= 32n, 'GETTER_SUFFIX');
  assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'GETTER_REORG');
  for (let n = 0n; n < count; n++) {
    const number = `0x${(quantity(tip.number) + 1n).toString(16)}`;
    const child = await rpc('eth_getBlockByNumber', [number, false]);
    assert.ok(child.number === number && child.parentHash === tip.hash && isHexString(child.hash, 32)
      && quantity(child.timestamp) > quantity(tip.timestamp), 'GETTER_ANCESTRY');
    assert.deepEqual(child.transactions, [], 'GETTER_BUSY_SUFFIX');
    assert.deepEqual(child.withdrawals, [], 'GETTER_WITHDRAWAL');
    tip = child;
  }
  assert.deepEqual(head, tip, 'GETTER_REORG');
  return head;
}

// A successful audit supplies expected values, K2 receipt history and runtime
// identities. Never learn a baseline from an arbitrary caller-provided read set.
export async function canonicalBootstrap({ context, journal, confirmedPrefix, root, rpc }) {
  context = structuredClone(context);
  journal = structuredClone(journal);
  assert.equal(journal.records.length, confirmedPrefix, 'UNRESOLVED_TAIL');
  const { profile } = context;
  const targets = new Map(profile.creates.map(({ role, address }) => [address.toLowerCase(), policies[role]]));
  let tip = structuredClone(await rpc('eth_getBlockByNumber', ['latest', false]));
  quantity(tip.number);
  assert.ok(isHexString(tip.hash, 32) && isHexString(tip.parentHash, 32), 'GETTER_HEAD');
  const calls = new Map();
  async function audited(method, params = []) {
    if (method !== 'eth_call') return rpc(method, params);
    const [{ to, data }, tag] = params;
    quantity(tag);
    assert.deepEqual(params, [{ to, data }, tag], 'GETTER_SCOPE');
    const iface = targets.get(to.toLowerCase()), fn = iface?.getFunction(data.slice(0, 10));
    assert.ok(fn && iface.encodeFunctionData(fn, iface.decodeFunctionData(fn, data)) === data, 'GETTER_DENIED');
    const expected = await rpc(method, params);
    assert.equal(iface.encodeFunctionResult(fn, iface.decodeFunctionResult(fn, expected)), expected, 'GETTER_ENCODING');
    if (tag === tip.number) {
      const key = `${to.toLowerCase()}:${data}`;
      if (calls.has(key)) assert.equal(calls.get(key).expected, expected, 'GETTER_DRIFT');
      else calls.set(key, { to, data, expected });
    }
    return expected;
  }
  const proof = await auditCaseBootstrapPrefix({ context, journal, confirmedPrefix, root, rpc: audited });
  assert.deepEqual(proof.tipAnchor, { number: String(quantity(tip.number)), hash: tip.hash }, 'GETTER_AUDIT_HEAD');
  assert.ok(!confirmedPrefix || calls.size, 'GETTER_EMPTY');
  const rows = [...calls.values()];
  let previous, prepared = false;
  let next = 'PRE_SIGN';
  // Owned rehearsal only: carry the authenticated prefix across a bounded
  // empty suffix, never across a transaction, withdrawal or signed boundary.
  // A caller must still pass both fresh frames at the new numbered height.
  async function admitEmptySuffix() {
    assert.equal(next, 'PRE_SIGN', 'GETTER_SEQUENCE');
    next = null;
    const head = await emptySuccessor(rpc, tip);
    const count = quantity(head.number) - quantity(tip.number);
    tip = head;
    if (count) for (const row of rows) {
      const iface = targets.get(row.to.toLowerCase());
      const fn = iface.getFunction(row.data.slice(0, 10));
      if (fn.name === 'clock') row.expected = iface.encodeFunctionResult(fn, [quantity(tip.timestamp)]);
      // K2 already puts the original lookback after creation. An empty
      // suffix cannot change supply or the quorum numerator.
      if (['getPastTotalSupply', 'quorumNumerator', 'quorum'].includes(fn.name) && fn.inputs.length)
        row.data = iface.encodeFunctionData(fn, [quantity(tip.timestamp) - 1n]);
    }
    next = 'PRE_SIGN';
    return Number(count);
  }
  async function destinations(tags) {
    await mapProofReads(profile.creates, async ({ role, address }) => {
      for (const tag of tags) {
        const code = await rpc('eth_getCode', [address, tag]);
        const identity = proof.identities[role];
        assert.ok(identity ? sha256(code) === identity.runtimeSha256 : code === '0x', 'GETTER_CODE_DRIFT');
        assert.equal(quantity(await rpc('eth_getTransactionCount', [address, tag])), identity ? 1n : 0n, 'CREATE_NONCE');
        assert.equal(quantity(await rpc('eth_getBalance', [address, tag])), 0n, 'CREATE_BALANCE');
      }
    });
  }
  async function prepareNumbered() {
    assert.ok(!prepared && next === 'PRE_SIGN', 'GETTER_SEQUENCE');
    next = null;
    await destinations([tip.number]);
    assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'GETTER_REORG');
    prepared = true;
    next = 'PRE_SIGN';
    return tip.number;
  }
  // This is a single observation series. A failed boundary poisons the series.
  async function boundary(phase, checkPending, beforeClose) {
    assert.ok(next && phase === next, 'GETTER_SEQUENCE');
    next = null;
    const open = await fundingFrameR2(rpc, profile, undefined, previous);
    assert.deepEqual(open.tip, tip, 'GETTER_HEAD_DRIFT');
    await checkPending(tip.number);
    await destinations(prepared ? ['pending'] : [tip.number, 'pending']);
    // 96 calls use <19 KiB output, below PUSH2 offsets and the initcode
    // ceiling even at maximum input. Re-execute every getter at both gates.
    const width = prepared ? 96 : 24;
    for (let i = 0; i < rows.length; i += width) await checkFrame(rpc, tip, rows.slice(i, i + width));
    if (beforeClose) await beforeClose();
    const close = await fundingFrameR2(rpc, profile, undefined, open);
    assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'GETTER_REORG');
    assert.deepEqual(await rpc('eth_getBlockByNumber', ['latest', false]), tip, 'GETTER_HEAD_DRIFT');
    // Preserve sender/nonce identities across temporary disappearance (#145).
    for (const frame of [previous, open]) if (frame)
      for (const [key, hash] of frame.senders) {
        assert.ok(!close.senders.has(key) || close.senders.get(key) === hash, 'PENDING_REPLACEMENT');
        close.senders.set(key, hash);
      }
    previous = close;
    if (phase === 'PRE_SIGN') next = 'PRE_DISPATCH';
    return { complex: open.complex + close.complex, missingBeneficiary: open.missingBeneficiary || close.missingBeneficiary };
  }
  return { proof, getterCount: rows.length, boundary, admitEmptySuffix, prepareNumbered };
}
