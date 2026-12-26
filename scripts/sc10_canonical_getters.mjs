// Only the pinned bootstrap audit chooses calls and arguments.
import assert from 'node:assert/strict';
import { Interface, getCreateAddress, isHexString, toBeHex } from 'ethers';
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
// Only the allowlisted caller-independent getters above can use this path.
async function readFrame(rpc, tip, calls) {
  assert.ok(calls.length <= 192, 'GETTER_FRAME_WIDTH');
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
  return calls.map((_, i) => {
    const start = 64 + stride * i;
    assert.equal(BigInt(`0x${word(start)}`), 1n, 'GETTER_REVERT');
    const size = Number(BigInt(`0x${word(start + 32)}`));
    assert.ok(size > 0 && size <= output, 'GETTER_RETURN_SIZE');
    const offset = 2 + 2 * (start + 64);
    return `0x${value.slice(offset, offset + size * 2)}`;
  });
}

async function checkFrame(rpc, tip, calls) {
  const values = await readFrame(rpc, tip, calls);
  calls.forEach(({ expected }, i) => {
    assert.equal(values[i].length, expected.length, 'GETTER_RETURN_SIZE');
    assert.equal(values[i], expected, 'GETTER_VALUE');
  });
}

// One cache per owned campaign. Re-pin on every audit. Never cache mutable
// reads, headers, pending observations, or either signing boundary.
export function historicalGetters() {
  const cache = new Map();
  let hits = 0, frames = 0;
  function open(rpc) {
    const blocks = new Map(), queues = new Map();
    async function fetch(tag) {
      const tip = await rpc('eth_getBlockByNumber', [tag, false]);
      assert.ok(tip.number === tag && isHexString(tip.hash, 32), 'GETTER_HISTORY');
      const retained = cache.get(tag);
      if (retained && retained.hash !== tip.hash) {
        cache.clear();
        throw new Error('GETTER_REORG');
      }
      const block = retained ?? { hash: tip.hash, values: new Map() };
      blocks.set(tag, tip);
      cache.set(tag, block);
      return block;
    }
    async function flush(tag, queue) {
      queues.delete(tag);
      try {
        const block = blocks.has(tag) ? cache.get(tag) : await fetch(tag);
        const missing = new Map();
        for (const item of queue) {
          if (block.values.has(item.key) || missing.has(item.key)) hits++;
          else missing.set(item.key, item);
        }
        const calls = [...missing.values()];
        for (let i = 0; i < calls.length; i += 192) {
          const batch = calls.slice(i, i + 192);
          frames++;
          const results = await readFrame(rpc, blocks.get(tag), batch);
          batch.forEach(({ key }, j) => block.values.set(key, results[j]));
        }
        for (const item of queue) item.resolve(block.values.get(item.key));
      } catch (error) {
        cache.clear();
        for (const item of queue) item.reject(error);
      }
    }
    return {
      get(to, data, tag) {
        return new Promise((resolve, reject) => {
          if (!queues.has(tag)) {
            const queue = [];
            queues.set(tag, queue);
            queueMicrotask(() => flush(tag, queue));
          }
          queues.get(tag).push({ to, data, key: `${to}:${data}`, resolve, reject });
        });
      },
      async close() {
        for (const [tag, tip] of blocks) {
          if ((await rpc('eth_getBlockByNumber', [tag, false]))?.hash !== tip.hash) {
            cache.clear();
            throw new Error('GETTER_REORG');
          }
        }
      },
    };
  }
  return { open, stats: () => ({ hits, frames }) };
}

// A header alone does not prove an arbitrary intervening block harmless.
// Without a protected scope only empty blocks are admissible. With a scope
// use Direct's bounded log delta followed by fresh state and pending guards.
export async function emptySuccessor(rpc, tip, profile) {
  const first = quantity(tip.number) + 1n;
  const protectedAccounts = profile && new Set([...Object.values(profile.manifestTemplate.accounts),
    ...profile.creates.map(c => c.address)].map(address => address.toLowerCase()));
  const head = await rpc('eth_getBlockByNumber', ['latest', false]);
  const count = quantity(head.number) - quantity(tip.number);
  assert.ok(count >= 0n && count <= (profile ? 128n : 32n), 'GETTER_SUFFIX');
  assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'GETTER_REORG');
  for (let n = 0n; n < count; n++) {
    const number = `0x${(quantity(tip.number) + 1n).toString(16)}`;
    const child = await rpc('eth_getBlockByNumber', [number, false]);
    assert.ok(child.number === number && child.parentHash === tip.hash && isHexString(child.hash, 32)
      && quantity(child.timestamp) > quantity(tip.timestamp), 'GETTER_ANCESTRY');
    if (!profile) assert.deepEqual(child.transactions, [], 'GETTER_BUSY_SUFFIX');
    else assert.ok(Array.isArray(child.transactions) && child.transactions.every(hash => isHexString(hash, 32)), 'GETTER_BODY');
    if (!profile) assert.deepEqual(child.withdrawals, [], 'GETTER_WITHDRAWAL');
    else assert.ok(Array.isArray(child.withdrawals) && child.withdrawals.every(w =>
      isHexString(w.address, 20) && !protectedAccounts.has(w.address.toLowerCase())), 'GETTER_WITHDRAWAL');
    tip = child;
  }
  assert.deepEqual(head, tip, 'GETTER_REORG');
  if (profile && count) {
    const address = profile.creates.map(c => c.address);
    assert.equal(address.length, 5);
    const logs = await rpc('eth_getLogs', [{ address, fromBlock: `0x${first.toString(16)}`, toBlock: head.number }]);
    assert.deepEqual(logs, [], 'UNEXPECTED_DELTA');
  }
  return head;
}

// R2 authenticates each signed envelope and its position in this observation
// is significant. Keep the entire header (including fork-specific fields)
// and withdrawals: even a stable, nonzero stateRoot alone is insufficient.
export function pendingFrames(rpc, profile) {
  let baseline;
  return async (previous, compact) => {
    if (previous) assert.equal(compact, baseline !== undefined, 'PENDING_MODE_CHANGED');
    if (!compact) return fundingFrameR2(rpc, profile, undefined, previous);
    let pending;
    async function capture(method, params) {
      const result = await rpc(method, params);
      if (method === 'eth_getBlockByNumber' && params[0] === 'pending' && params[1] === true) pending = result;
      return result;
    }
    const frame = await fundingFrameR2(capture, profile, undefined, previous);
    const { transactions, ...header } = pending;
    assert.ok(isHexString(header.miner, 20) && isHexString(header.mixHash, 32) &&
      isHexString(header.parentBeaconBlockRoot, 32), 'PENDING_EXECUTION_INPUTS');
    for (const key of ['timestamp', 'baseFeePerGas', 'blobGasUsed', 'excessBlobGas']) quantity(header[key]);
    assert.ok(quantity(header.gasUsed) <= quantity(header.gasLimit), 'PENDING_EXECUTION_INPUTS');
    for (const row of header.withdrawals) {
      quantity(row.index);
      quantity(row.validatorIndex);
      quantity(row.amount);
    }
    header.transactions = transactions.map(tx => tx.hash);
    if (previous) assert.deepEqual(header, baseline, 'PENDING_EXECUTION_DRIFT');
    else baseline = structuredClone(header);
    return frame;
  };
}

// A successful audit supplies expected values, K2 receipt history and runtime
// identities. Never learn a baseline from an arbitrary caller-provided read set.
export async function canonicalBootstrap({ context, journal, confirmedPrefix, root, rpc, history }) {
  context = structuredClone(context);
  journal = structuredClone(journal);
  assert.equal(journal.records.length, confirmedPrefix, 'UNRESOLVED_TAIL');
  const { profile } = context;
  const targets = new Map(profile.creates.map(({ role, address }) => [address.toLowerCase(), policies[role]]));
  let tip = structuredClone(await rpc('eth_getBlockByNumber', ['latest', false]));
  quantity(tip.number);
  assert.ok(isHexString(tip.hash, 32) && isHexString(tip.parentHash, 32), 'GETTER_HEAD');
  const calls = new Map();
  const historical = history?.open(rpc);
  async function audited(method, params = []) {
    if (historical && method === 'eth_blockNumber') return tip.number;
    if (method !== 'eth_call') return rpc(method, params);
    const [{ to, data }, tag] = params;
    quantity(tag);
    assert.deepEqual(params, [{ to, data }, tag], 'GETTER_SCOPE');
    const iface = targets.get(to.toLowerCase()), fn = iface?.getFunction(data.slice(0, 10));
    assert.ok(fn && iface.encodeFunctionData(fn, iface.decodeFunctionData(fn, data)) === data, 'GETTER_DENIED');
    const expected = historical ? await historical.get(to, data, tag) : await rpc(method, params);
    assert.equal(iface.encodeFunctionResult(fn, iface.decodeFunctionResult(fn, expected)), expected, 'GETTER_ENCODING');
    if (tag === tip.number) {
      const key = `${to.toLowerCase()}:${data}`;
      if (calls.has(key)) assert.equal(calls.get(key).expected, expected, 'GETTER_DRIFT');
      else calls.set(key, { to, data, expected });
    }
    return expected;
  }
  const proof = await auditCaseBootstrapPrefix({ context, journal, confirmedPrefix, root, rpc: audited });
  await historical?.close();
  if (historical) assert.deepEqual(await rpc('eth_getBlockByNumber', [tip.number, false]), tip, 'GETTER_REORG');
  assert.deepEqual(proof.tipAnchor, { number: String(quantity(tip.number)), hash: tip.hash }, 'GETTER_AUDIT_HEAD');
  assert.ok(!confirmedPrefix || calls.size, 'GETTER_EMPTY');
  const rows = [...calls.values()];
  let previous, prepared = false;
  const observe = pendingFrames(rpc, profile);
  let next = 'PRE_SIGN';
  // Re-admit only before signing; re-evaluate every expected getter at H.
  async function admitEmptySuffix() {
    assert.equal(next, 'PRE_SIGN', 'GETTER_SEQUENCE');
    next = null;
    const head = await emptySuccessor(rpc, tip, historical ? profile : undefined);
    const count = quantity(head.number) - quantity(tip.number);
    tip = head;
    if (count) for (const row of rows) {
      const iface = targets.get(row.to.toLowerCase());
      const fn = iface.getFunction(row.data.slice(0, 10));
      if (fn.name === 'clock') row.expected = iface.encodeFunctionResult(fn, [quantity(tip.timestamp)]);
      // K2 puts the original lookback after deployment. Keep the original
      // expected supply and quorum, not values learned from a new head.
      if (['getPastTotalSupply', 'quorumNumerator', 'quorum'].includes(fn.name) && fn.inputs.length)
        row.data = iface.encodeFunctionData(fn, [quantity(tip.timestamp) - 1n]);
    }
    next = 'PRE_SIGN';
    return Number(count);
  }
  async function destinations(tags, target) {
    await mapProofReads(profile.creates, async ({ role, address }) => {
      for (const tag of tags) {
        const full = tag !== 'pending' || !target || address === target;
        const identity = proof.identities[role];
        if (full) {
          const code = await rpc('eth_getCode', [address, tag]);
          assert.ok(identity ? sha256(code) === identity.runtimeSha256 : code === '0x', 'GETTER_CODE_DRIFT');
        }
        assert.equal(quantity(await rpc('eth_getTransactionCount', [address, tag])), identity ? 1n : 0n, 'CREATE_NONCE');
        if (full) assert.equal(quantity(await rpc('eth_getBalance', [address, tag])), 0n, 'CREATE_BALANCE');
      }
    }, profile.creates.length);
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
  async function boundary(phase, checkPending, beforeClose, { compact = false } = {}) {
    assert.ok(next && phase === next, 'GETTER_SEQUENCE');
    next = null;
    const open = await observe(previous, compact);
    assert.deepEqual(open.tip, tip, 'GETTER_HEAD_DRIFT');
    let target;
    if (compact && phase === 'PRE_DISPATCH') {
      const op = profile.bootstrap[confirmedPrefix];
      target = op.to ?? getCreateAddress({ from: op.from, nonce: op.nonce });
      assert.ok(profile.creates.some(c => c.address === target), 'GETTER_TARGET');
    }
    // Disjoint accounts and a read-only numbered frame. Drain all started
    // reads on failure; never overlap either R2 close or journal publication.
    const width = prepared ? 192 : 24;
    await mapProofReads([
      () => checkPending(tip.number),
      () => destinations(prepared ? ['pending'] : [tip.number, 'pending'], target),
      async () => {
        for (let i = 0; i < rows.length; i += width) await checkFrame(rpc, tip, rows.slice(i, i + width));
      },
    ], read => read());
    if (beforeClose) await beforeClose();
    const close = await observe(open, compact);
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
