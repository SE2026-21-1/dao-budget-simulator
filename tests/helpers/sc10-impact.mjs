// Offline bootstrap only. campaignProof independently checks the fixed ledger,
// funding, signed rows, actor state and reserves. No caller-supplied checkpoint.
import assert from 'node:assert/strict';
import { Transaction, getCreateAddress, id, isHexString, toBeHex, toQuantity, verifyAuthorization } from 'ethers';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { CaseError, quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { createTipDelta, verifyDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
import { beaconRoots, codeFrame, checkCodeFrame } from '../../scripts/sc10_code_frame.mjs';
import { mapProofReads } from '../../scripts/sc10_independent_reads.mjs';

const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const lower = value => value.toLowerCase();
const clock = id('clock()').slice(0, 10);
const header = (rpc, tag) => rpc('eth_getBlockByNumber', [tag, false]);
const digest = data => sha256(JSON.stringify(data));

// Narrow allowlist: no creation, execution budget, calldata, access, blobs or
// authorizations. Authenticate the RPC's claimed sender and transaction fields.
function transfer(tx, protectedAddresses) {
  check(isHexString(tx?.hash, 32) && isHexString(tx.from, 20), 'PENDING_UNKNOWN');
  check(!protectedAddresses.has(lower(tx.from)), 'PENDING_DIRECT_SENDER');
  check(tx.to !== null, 'PENDING_INDIRECT_CREATE');
  check(isHexString(tx.to, 20), 'PENDING_UNKNOWN');
  check(!protectedAddresses.has(lower(tx.to)), 'PENDING_DIRECT_TARGET');
  check(tx.type !== '0x4' && !('authorizationList' in tx), 'PENDING_INDIRECT_AUTHORIZATION');
  check(['0x0', '0x1', '0x2'].includes(tx.type) && typeof tx.input === 'string' &&
    !('blobVersionedHashes' in tx) && !('maxFeePerBlobGas' in tx) &&
    tx.blockHash === null && tx.blockNumber === null && tx.transactionIndex === null, 'PENDING_UNKNOWN');
  check(tx.input === '0x' && (tx.data === undefined || tx.data === tx.input) && tx.gas === '0x5208' &&
    BigInt(tx.to) > 0xffffn && (tx.type === '0x0' ? tx.accessList === undefined :
      Array.isArray(tx.accessList) && tx.accessList.length === 0), 'PENDING_INDIRECT_CALL');
  const nonce = quantity(tx.nonce), type = Number(quantity(tx.type));
  check(tx.chainId === '0xaa36a7' && nonce <= BigInt(Number.MAX_SAFE_INTEGER) &&
    isHexString(tx.r, 32) && isHexString(tx.s, 32), 'PENDING_UNKNOWN');
  const fees = type === 2 ? { maxFeePerGas: quantity(tx.maxFeePerGas), maxPriorityFeePerGas: quantity(tx.maxPriorityFeePerGas) }
    : { gasPrice: quantity(tx.gasPrice) };
  const signed = Transaction.from({ type, chainId: quantity(tx.chainId), to: tx.to, nonce: Number(nonce),
    data: tx.input, gasLimit: quantity(tx.gas), value: quantity(tx.value), ...fees,
    signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } });
  check(signed.hash === tx.hash && lower(signed.from) === lower(tx.from), 'PENDING_UNKNOWN_IDENTITY');
  return `${lower(tx.from)}:${tx.nonce}`;
}

// These are observations of one provider's candidate, never proof of absence
// from private/queued pools or of an atomic snapshot across RPC requests.
export async function fundingFrame(rpc, profile, operation, previous) {
  const addresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...profile.creates.map(c => c.address)].map(lower));
  const result = await frame(rpc, profile, operation, addresses, previous?.senders);
  if (previous) assert.deepEqual(result.tip, previous.tip, 'CHECKPOINT_HEAD_CHANGED');
  return result;
}

// EIP-7702 delegates code *at the recovered authority*, not at the signed
// address. Both are protected. Do not infer the authority from the fee payer.
function signature(row, legacy = false) {
  const v = quantity(row.v ?? row.yParity);
  if (!legacy) check(v <= 1n && (row.yParity == null || quantity(row.yParity) === v), 'PENDING_UNKNOWN_IDENTITY');
  const scalar = value => isHexString(value, 32) ? value : toBeHex(quantity(value), 32);
  return { r: scalar(row.r), s: scalar(row.s), v };
}

function authorization(row, protectedAddresses) {
  check(isHexString(row?.address, 20), 'PENDING_UNKNOWN_AUTHORIZATION');
  check(!protectedAddresses.has(lower(row.address)), 'PENDING_DIRECT_AUTHORIZATION');
  const auth = { address: row.address, chainId: quantity(row.chainId), nonce: quantity(row.nonce), signature: signature(row) };
  const authority = lower(verifyAuthorization(auth, auth.signature));
  check(!protectedAddresses.has(authority), 'PENDING_DIRECT_AUTHORIZATION');
  check(row.authority == null || lower(row.authority) === authority, 'PENDING_UNKNOWN_AUTHORIZATION');
  return auth;
}

// Authenticate only the observable transaction envelope. This is NOT a proof
// about internal calls, forced transfers, private flow, or execution order.
function candidate(tx, protectedAddresses) {
  check(isHexString(tx?.hash, 32) && isHexString(tx.from, 20), 'PENDING_UNKNOWN');
  check(!protectedAddresses.has(lower(tx.from)), 'PENDING_DIRECT_SENDER');
  const nonce = quantity(tx.nonce);
  check(tx.to === null || isHexString(tx.to, 20), 'PENDING_UNKNOWN');
  const target = tx.to ?? getCreateAddress({ from: tx.from, nonce });
  check(!protectedAddresses.has(lower(target)), 'PENDING_DIRECT_TARGET');
  const type = Number(quantity(tx.type));
  check(type <= 4 && nonce <= BigInt(Number.MAX_SAFE_INTEGER) &&
    isHexString(tx.input, true) && (tx.data === undefined || tx.data === tx.input), 'PENDING_UNKNOWN');
  check(type === 4 ? Array.isArray(tx.authorizationList) && tx.authorizationList.length > 0 :
    tx.authorizationList == null, 'PENDING_UNKNOWN_AUTHORIZATION');
  const authorizationList = tx.authorizationList?.map(row => authorization(row, protectedAddresses));
  check(type === 3 ? Array.isArray(tx.blobVersionedHashes) && tx.blobVersionedHashes.length > 0 :
    tx.blobVersionedHashes == null && tx.maxFeePerBlobGas == null, 'PENDING_UNKNOWN');
  check(type ? Array.isArray(tx.accessList) : tx.accessList == null, 'PENDING_UNKNOWN');
  const sig = signature(tx, type === 0);
  const unprotected = type === 0 && (sig.v === 27n || sig.v === 28n);
  const chainId = unprotected ? 0n : 11155111n;
  check((unprotected && tx.chainId == null) || quantity(tx.chainId) === chainId, 'PENDING_UNKNOWN_IDENTITY');
  if (type === 0 && !unprotected) check(sig.v === chainId * 2n + 35n || sig.v === chainId * 2n + 36n,
    'PENDING_UNKNOWN_IDENTITY');
  const fees = type < 2 ? { gasPrice: quantity(tx.gasPrice) } :
    { maxFeePerGas: quantity(tx.maxFeePerGas), maxPriorityFeePerGas: quantity(tx.maxPriorityFeePerGas) };
  const signed = Transaction.from({ type, chainId, to: tx.to, nonce: Number(nonce), data: tx.input,
    gasLimit: quantity(tx.gas), value: quantity(tx.value), ...fees, signature: sig, accessList: tx.accessList,
    ...(type === 3 && { blobVersionedHashes: tx.blobVersionedHashes, maxFeePerBlobGas: quantity(tx.maxFeePerBlobGas) }),
    authorizationList });
  check(signed.hash === tx.hash && lower(signed.from) === lower(tx.from), 'PENDING_UNKNOWN_IDENTITY');
  return `${lower(tx.from)}:${tx.nonce}`;
}

function classify(pending, protectedAddresses, previous, missingBeneficiary) {
  const senders = new Map();
  let complex = 0, optionalInclusion = 0;
  for (const tx of pending.transactions) {
    const key = candidate(tx, protectedAddresses);
    check(!senders.has(key) && (!previous?.has(key) || previous.get(key) === tx.hash), 'PENDING_REPLACEMENT');
    senders.set(key, tx.hash);
    if (tx.type === '0x3' || tx.type === '0x4' || tx.input !== '0x' || tx.gas !== '0x5208' ||
      tx.to === null || BigInt(tx.to) <= 0xffffn || tx.accessList?.length) complex++;
    if (tx.blockHash !== null || tx.blockNumber !== null || tx.transactionIndex !== null) optionalInclusion++;
  }
  // No transaction, even a simple transfer, is labelled proven unrelated.
  return { senders, total: senders.size, unclassified: senders.size, complex, optionalInclusion, missingBeneficiary };
}

// Only an observed advance may ask the outer engine to check ancestry and
// restart the WHOLE observation. Same-height contradictions never refresh.
async function advanced(rpc, tip, height, parentHash) {
  if (quantity(height) <= quantity(tip.number)) return;
  const next = await header(rpc, 'latest');
  check(isHexString(next?.hash, 32) && quantity(next.number) >= quantity(height), 'CHECKPOINT_HEAD_DRIFT');
  if (parentHash !== undefined) check(next.number === height && next.hash === parentHash, 'PENDING_FRAME');
  closeFrame(tip, next);
}

function checkAncestry(tip, anchor, middle) {
  const h = quantity(tip.number);
  check(anchor?.number === toQuantity(h - 2n) && middle?.number === toQuantity(h - 1n) &&
    isHexString(anchor.hash, 32) && middle.parentHash === anchor.hash && isHexString(middle.hash, 32) &&
    tip.parentHash === middle.hash, 'CHECKPOINT_ANCESTRY');
}

// The engine's actor and funding-collision passes retain both live getCode
// tags. Bootstrap dependencies also check pinned H and pending CREATE bytes.
// Add H-2 for all, literal latest for bootstrap slots, and one EVM execution
// per tag. Only the independent e17 audit supplies deployed runtime identities.
function codePlan(profile, proof) {
  const actors = Object.values(profile.manifestTemplate.accounts);
  const addresses = [...actors, ...profile.creates.map(c => c.address)];
  const expected = actors.map(() => null);
  for (const [index, { role }] of profile.creates.entries()) {
    expected.push(proof && index < proof.confirmedPrefix ? proof.identities[role].runtimeKeccak256 : null);
  }
  return { addresses, actorCount: actors.length, expected, call: Object.freeze(codeFrame(addresses)) };
}

async function checkpointCode(rpc, profile, tip, proof, plan = codePlan(profile, proof)) {
  const { addresses, actorCount, expected, call } = plan, h = quantity(tip.number);
  const tags = [toQuantity(h - 2n), 'latest', 'pending'];
  const [control, results] = await mapProofReads([
    () => rpc('eth_getCode', [beaconRoots, tip.number]),
    () => mapProofReads(tags, tag => rpc('eth_call', [call, tag])),
    () => mapProofReads(addresses, async (address, i) => {
      const slot = i - actorCount;
      const identity = slot >= 0 && proof?.identities[profile.creates[slot].role];
      const verify = code => check(identity ? sha256(code) === identity.runtimeSha256 : code === '0x',
        slot < 0 ? 'ACTOR_CODE_DRIFT' : 'CHECKPOINT_CODE_DRIFT');
      verify(await rpc('eth_getCode', [address, tags[0]]));
      if (proof && slot >= 0) verify(await rpc('eth_getCode', [address, 'latest']));
    }, addresses.length),
  ], read => read());
  const heights = [h - 2n, h, h + 1n];
  let advancedTo = h;
  for (const [index, height] of heights.entries()) {
    const value = results[index];
    const status = checkCodeFrame(value, height, control, expected);
    if (status === 'MATCH') continue;
    // A real extension may straddle live tags. Never refresh a bad hash,
    // malformed frame, stale NUMBER or contradiction at the pinned height.
    if (index && status === 'INCONSISTENT') {
      const number = BigInt(value.slice(0, 66));
      if (number > height && checkCodeFrame(value, number, control, expected) === 'MATCH') {
        const head = number - (index === 2 ? 1n : 0n);
        if (head > advancedTo) advancedTo = head;
        continue;
      }
    }
    throw new CaseError(`CHECKPOINT_CODE_FRAME_${status}`);
  }
  if (advancedTo > h) await advanced(rpc, tip, toQuantity(advancedTo));
  return 'MATCH';
}

export async function fundingFrameR2(rpc, profile, operation, previous) {
  const addresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...profile.creates.map(c => c.address)].map(lower));
  const result = await frame(rpc, profile, operation, addresses, previous?.senders, true);
  if (previous) closeFrame(previous.tip, result.tip);
  else if (operation?.stage === 'FUNDING') {
    const h = quantity(result.tip.number);
    const [anchor, middle, code] = await Promise.all([header(rpc, toQuantity(h - 2n)),
      header(rpc, toQuantity(h - 1n)), checkpointCode(rpc, profile, result.tip)]);
    checkAncestry(result.tip, anchor, middle);
    result.codeFrame = code;
  }
  return result;
}

function closeFrame(tip, end) {
  const advance = quantity(end.number) - quantity(tip.number);
  if (advance === 1n) check(end.parentHash === tip.hash, 'CHECKPOINT_ORPHANED');
  if (advance > 0n) throw new CaseError('CHECKPOINT_HEAD_CHANGED');
  check(end.hash === tip.hash && end.number === tip.number, 'CHECKPOINT_ORPHANED');
  assert.deepEqual(end, tip, 'CHECKPOINT_HEAD_DRIFT');
}

async function frame(rpc, profile, next, protectedAddresses, previous, r2 = false) {
  const [tip, pending, height] = await Promise.all([header(rpc, 'latest'),
    rpc('eth_getBlockByNumber', ['pending', true]), rpc('eth_blockNumber')]);
  check(isHexString(tip?.hash, 32) && isHexString(tip.stateRoot, 32) &&
    Array.isArray(tip.transactions) && tip.transactions.every(hash => isHexString(hash, 32)), 'CHECKPOINT_HEAD');
  check(isHexString(pending?.parentHash, 32) && isHexString(pending.stateRoot, 32) &&
    Array.isArray(pending.transactions), 'PENDING_FRAME');
  if (next) check(quantity(pending.baseFeePerGas) <= BigInt(profile.policy.feeCapWei) &&
    quantity(pending.gasLimit) >= BigInt(next.gasLimit), 'PENDING_FEE_OR_GAS');
  // A candidate can credit ETH even when no transaction targets the account.
  const beneficiary = r2 ? pending.miner ?? pending.beneficiary ?? pending.feeRecipient : pending.miner;
  if (r2 ? beneficiary != null : pending.transactions.length) {
    check(isHexString(beneficiary, 20), 'PENDING_UNKNOWN_BENEFICIARY');
    check(!protectedAddresses.has(lower(beneficiary)), 'PENDING_DIRECT_BENEFICIARY');
    if (r2) for (const alias of [pending.beneficiary, pending.feeRecipient]) {
      if (alias != null) check(isHexString(alias, 20) && lower(alias) === lower(beneficiary), 'PENDING_UNKNOWN_BENEFICIARY');
    }
  }
  check(Array.isArray(pending.withdrawals), 'PENDING_UNKNOWN_WITHDRAWALS');
  for (const row of pending.withdrawals) {
    check(isHexString(row?.address, 20), 'PENDING_UNKNOWN_WITHDRAWALS');
    check(!protectedAddresses.has(lower(row.address)), 'PENDING_DIRECT_WITHDRAWAL');
  }
  if (r2) {
    const classified = classify(pending, protectedAddresses, previous, beneficiary == null);
    const h = quantity(tip.number), observed = quantity(height), parent = quantity(pending.number) - 1n;
    if (parent === h) check(pending.parentHash === tip.hash, 'PENDING_FRAME');
    if (parent < h || observed < h) {
      check((parent === h || parent === h - 1n) && (observed === h || observed === h - 1n), 'PENDING_FRAME');
      const [old, current] = await Promise.all([header(rpc, toQuantity(h - 1n)), header(rpc, tip.number)]);
      check(old?.number === toQuantity(h - 1n) && old.hash === tip.parentHash && current?.number === tip.number &&
        current.hash === tip.hash && current.parentHash === old.hash, 'CHECKPOINT_ORPHANED');
      if (parent < h) check(pending.parentHash === old.hash, 'PENDING_FRAME');
      // Only the outer observation can establish that it actually crossed H.
      throw new CaseError('CHECKPOINT_HEAD_CHANGED');
    }
    if (parent > h) {
      check(observed <= parent, 'PENDING_FRAME');
      await advanced(rpc, tip, toQuantity(parent), pending.parentHash);
    }
    if (observed > h) await advanced(rpc, tip, height);
    return { tip, ...classified };
  }
  check(tip.number === height, 'CHECKPOINT_HEAD');
  check(pending.parentHash === tip.hash && quantity(pending.number) === quantity(height) + 1n, 'PENDING_FRAME');
  const senders = new Map(), endpoints = new Set();
  for (const tx of pending.transactions) {
    const key = transfer(tx, protectedAddresses);
    check(!senders.has(key) && (!previous?.has(key) || previous.get(key) === tx.hash), 'PENDING_REPLACEMENT');
    senders.set(key, tx.hash);
    endpoints.add(lower(tx.from)); endpoints.add(lower(tx.to));
  }
  await mapProofReads([...endpoints], async address => {
    for (const tag of [tip.number, 'pending'])
      check(await rpc('eth_getCode', [address, tag]) === '0x', 'PENDING_INDIRECT_CODE');
  }, 8);
  return { tip, senders };
}

async function audit(request, tip, r2) {
  // Retain the exact getters validated by e17, not a second hand-maintained
  // role/dependency list. Only the timestamp clock itself advances in pending.
  const calls = new Map(), confirmed = new Map();
  const anchor = toQuantity(quantity(tip.number) - 2n);
  const rpc = async (method, params = []) => {
    const result = await request.rpc(method, params);
    if (r2 && method === 'eth_blockNumber' && result !== tip.number) {
      await advanced(request.rpc, tip, result);
      throw new CaseError('CHECKPOINT_HEAD_DRIFT');
    }
    if (r2 && method === 'eth_call' && params[1] === anchor)
      confirmed.set(`${lower(params[0].to)}:${params[0].data}`, result);
    if (method === 'eth_call' && params[1] === tip.number) {
      const { to, data } = params[0];
      const key = `${lower(to)}:${data}`;
      check(!calls.has(key) || calls.get(key).expected === result, 'CHECKPOINT_GETTER_DRIFT');
      calls.set(key, { to, data, expected: result });
    }
    return result;
  };
  let proof;
  try {
    proof = await auditCaseBootstrapPrefix({ ...request, rpc });
  } catch (error) {
    if (r2 && error.cause instanceof CaseError && error.cause.code === 'CHECKPOINT_HEAD_CHANGED') throw error.cause;
    throw error;
  }
  check(proof.tipAnchor.number === String(quantity(tip.number)) && proof.tipAnchor.hash === tip.hash &&
    (!request.confirmedPrefix || calls.size), 'CHECKPOINT_AUDIT_HEAD');
  return { proof, calls: [...calls.values()], confirmed };
}

const timepoints = new Set(['getPastTotalSupply(uint256)', 'quorumNumerator(uint256)', 'quorum(uint256)']
  .map(signature => id(signature).slice(0, 10)));
const word = n => toBeHex(n, 32);

async function dependencies(rpc, tip, { proof, calls, confirmed }, freshAudit, r2, anchor) {
  const tags = anchor ? [anchor.number, tip.number, 'pending'] : freshAudit ? ['pending'] : [tip.number, 'pending'];
  const getters = () => mapProofReads(calls, async ({ to, data, expected }) => {
    for (const tag of tags) {
      if (tag === 'pending' && data === clock) continue;
      const block = tag === anchor?.number ? anchor : tip;
      const timed = r2 && timepoints.has(data.slice(0, 10));
      const input = timed ? data.slice(0, 10) + word(quantity(block.timestamp) - 1n).slice(2) : data;
      const value = await rpc('eth_call', [{ to, data: input }, tag]);
      // At the Governor CREATE block, timestamp-1 predates its first checkpoint.
      const original = timed && tag === anchor?.number && quantity(tag) === BigInt(proof.anchor.number);
      const wanted = original ? confirmed.get(`${lower(to)}:${input}`) :
        r2 && data === clock ? word(quantity(block.timestamp)) : expected;
      check(value === wanted, tag === 'pending' ? 'PENDING_DEPENDENCY_DRIFT' : 'CHECKPOINT_DEPENDENCY_DRIFT');
    }
  }, r2 ? 16 : 8);
  const creations = () => mapProofReads(proof.createIdentities, async ({ predicted, role, actual }) => {
    for (const tag of anchor ? tags : [tip.number, 'pending']) {
      const code = await rpc('eth_getCode', [predicted, tag]);
      check(actual ? sha256(code) === proof.identities[role].runtimeSha256 : code === '0x', 'CHECKPOINT_CODE_DRIFT');
      // EIP-161: these five e17 contracts start at nonce 1 and create no children.
      if (r2 || !actual) check(quantity(await rpc('eth_getTransactionCount', [predicted, tag])) === (actual ? 1n : 0n),
        actual ? 'CREATE_NONCE_DRIFT' : 'CREATE_NONCE_COLLISION');
      check(quantity(await rpc('eth_getBalance', [predicted, tag])) === 0n, 'CREATE_BALANCE_DRIFT');
    }
  }, 5);
  // Direct only: independent predicates inside the same open/close frame.
  // Preserve numbered-before-pending order and drain outstanding readers.
  await mapProofReads([getters, creations], run => run(), r2 && !anchor ? 2 : 1);
}

async function canonical({ rpc, journal }, proof, tip, addresses) {
  const number = toQuantity(BigInt(proof.anchor.number));
  const child = toQuantity(quantity(number) + 1n);
  const [anchor, middle, logs] = await Promise.all([header(rpc, number), header(rpc, child),
    rpc('eth_getLogs', [{ fromBlock: child, toBlock: tip.number, address: addresses }])]);
  check(anchor?.number === number && anchor.hash === proof.anchor.hash && middle?.number === child &&
    middle.parentHash === anchor.hash && isHexString(middle.hash, 32) && tip.parentHash === middle.hash &&
    quantity(tip.number) === quantity(child) + 1n, 'CHECKPOINT_ANCESTRY');
  assert.deepEqual(logs, [], 'UNCONFIRMED_DELTA');
  if (!journal.records.length) return;
  const receipts = journal.records.map(row => row.receipt);
  const start = toQuantity(quantity(receipts[0].blockNumber) - 1n);
  const from = await header(rpc, start);
  check(from?.number === start, 'CHECKPOINT_START');
  return verifyDelta({ rpc, from, to: anchor, addresses, receipts });
}

function scope({ context, journal, confirmedPrefix }) {
  check(journal.records.length === confirmedPrefix && journal.records.every(row =>
    row.status === 'CONFIRMED_K2' && row.transactionHash && row.transactionHash === row.receipt?.transactionHash), 'CHECKPOINT_TAIL_HOLD');
  return digest([context, journal]);
}

// Prepare once per immutable ledger prefix, not once per latest block. The
// source audit gets a fixed height; only verified historical bodies are shared.
// All current state, including pending, is observed again in the critical gate.
function incrementalImpact(root, direct) {
  let baseline;
  async function prepare(request) {
    const identity = scope(request);
    if (baseline?.identity === identity) return;
    baseline = undefined;
    const { rpc, journal, context: { profile }, confirmedPrefix } = request;
    const tip = await header(rpc, 'latest');
    const receipts = journal.records.map(row => row.receipt);
    const addresses = profile.creates.map(c => c.address);
    const binding = { caseId: profile.caseId, chainId: profile.manifestTemplate.chainId,
      source: profile.deploymentSource, policy: digest(profile.policy), prefix: confirmedPrefix, ledger: identity };
    const bodies = new Map(), blocks = new Map();
    const planned = new Set(receipts.map(row => row.transactionHash));
    const cursor = createTipDelta();
    const from = receipts.length ? await header(rpc, toQuantity(quantity(receipts[0].blockNumber) - 1n)) : tip;
    const advance = async (transport, to, collect) => {
      if (!receipts.length && to.number === from.number) {
        check(to.hash === from.hash, 'CHECKPOINT_ORPHANED');
        return;
      }
      await cursor({ rpc: transport, from, to, addresses, receipts, binding, collect });
    };
    await advance(rpc, tip, (block, receipt) => {
      blocks.set(block.number, block);
      if (!planned.has(receipt.transactionHash)) bodies.set(receipt.transactionHash, receipt);
    });
    const anchored = async (method, params = []) => {
      if (method === 'eth_blockNumber') return tip.number;
      if (method === 'eth_getTransactionReceipt' && bodies.has(params[0])) return bodies.get(params[0]);
      if (method === 'eth_getBlockByNumber' && params[1] === false && blocks.has(params[0])) return blocks.get(params[0]);
      return rpc(method, params);
    };
    const observation = await audit({ ...request, rpc: anchored, root }, tip, true);
    bodies.clear(); blocks.clear();
    check((await header(rpc, tip.number))?.hash === tip.hash, 'CHECKPOINT_ORPHANED');
    // Compute only immutable inputs before quote. The scope includes the
    // complete context and journal; no live code, pending or getter result is reused.
    const protectedAddresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...addresses].map(lower));
    const plan = direct && codePlan(profile, observation.proof);
    baseline = { ...observation, identity, tip, advance, addresses, protectedAddresses, plan, verified: tip };
  }
  const impact = async request => {
    await prepare(request);
    const { rpc, context: { profile }, confirmedPrefix } = request;
    const base = baseline;
    const { protectedAddresses } = base;
    const next = profile.bootstrap[confirmedPrefix];
    const { tip, senders, ...opening } = await frame(rpc, profile, next, protectedAddresses, undefined, true);
    const h = quantity(tip.number);
    const [anchor, middle, old] = await Promise.all([header(rpc, toQuantity(h - 2n)),
      header(rpc, toQuantity(h - 1n)), header(rpc, base.tip.number)]);
    if (h < quantity(base.tip.number) || old?.hash !== base.tip.hash || old.number !== base.tip.number) {
      baseline = undefined;
      throw new CaseError('CHECKPOINT_ORPHANED');
    }
    checkAncestry(tip, anchor, middle);
    if (tip.number === base.tip.number) assert.deepEqual(tip, base.tip, 'CHECKPOINT_HEAD_DRIFT');
    try {
      if (direct) {
        // Proposed offline trade-off: planned rows still get full receipt
        // proofs in boundedProof. Unrelated receipts wait for the deep audit.
        const prior = base.verified, distance = h - quantity(prior.number);
        check(distance >= 0n && distance <= 16n, 'OBSERVATION_HISTORY_GAP');
        if (distance === 0n) assert.deepEqual(tip, prior, 'CHECKPOINT_HEAD_DRIFT');
        else {
          const tags = Array.from({ length: Number(distance) }, (_, i) => toQuantity(quantity(prior.number) + BigInt(i)));
          const headers = await mapProofReads(tags, tag => header(rpc, tag), 8);
          check(headers[0]?.hash === prior.hash && headers.every((block, i) => block?.number === tags[i] &&
            isHexString(block.hash, 32) && block.hash === (headers[i + 1] ?? tip).parentHash), 'CHECKPOINT_ORPHANED');
          const logs = await rpc('eth_getLogs', [{ address: base.addresses,
            fromBlock: toQuantity(quantity(prior.number) + 1n), toBlock: tip.number }]);
          assert.deepEqual(logs, [], 'UNEXPECTED_DELTA');
        }
      } else await base.advance(rpc, tip);
    } catch (error) {
      baseline = undefined;
      throw error;
    }
    if (!direct) await mapProofReads(Object.values(base.proof.actorNonces), async ({ address, expected }) => {
      check(quantity(await rpc('eth_getTransactionCount', [address, anchor.number])) === BigInt(expected), 'ACTOR_NONCE_DRIFT');
      check(await rpc('eth_getCode', [address, anchor.number]) === '0x', 'ACTOR_CODE_DRIFT');
    }, 8);
    const code = direct && await checkpointCode(rpc, profile, tip, base.proof, base.plan);
    await dependencies(rpc, tip, base, false, true, direct ? undefined : anchor);
    const { tip: end, senders: _, ...closing } = await frame(rpc, profile, next, protectedAddresses, senders, true);
    closeFrame(tip, end);
    if (direct) base.verified = tip;
    return Object.freeze({ ...base.proof, ...(direct && { codeFrame: code }), observationTip: { number: tip.number, hash: tip.hash },
      pendingObservations: Object.freeze([Object.freeze(opening), Object.freeze(closing)]) });
  };
  return Object.assign(impact, { prepare });
}

/** One closure per grant. Reuse only an immutable e17 baseline at an identical
 * prefix and canonical tip; never reuse pending data or skip live observations. */
export function createImpactGate(root, { r2 = false, direct = false } = {}) {
  if (r2) return incrementalImpact(root, direct);
  let baseline;
  return async ({ context, journal, rpc, confirmedPrefix }) => {
    const identity = scope({ context, journal, confirmedPrefix });
    const request = { context, journal, rpc, confirmedPrefix, root };
    const { profile } = context;
    const addresses = profile.creates.map(c => c.address);
    const protectedAddresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...addresses].map(lower));
    const next = profile.bootstrap[confirmedPrefix];
    const { tip, senders } = await frame(rpc, profile, next, protectedAddresses);
    if (baseline && baseline.tip.hash !== tip.hash) {
      check(quantity(tip.number) > quantity(baseline.tip.number) &&
        (await header(rpc, baseline.tip.number))?.hash === baseline.tip.hash, 'CHECKPOINT_ORPHANED');
    }
    const fresh = baseline?.identity !== identity || baseline.tip.hash !== tip.hash;
    if (!fresh) assert.deepEqual(tip, baseline.tip, 'CHECKPOINT_HEAD_DRIFT');
    const observation = fresh ? await audit(request, tip, r2) : baseline;
    await canonical(request, observation.proof, tip, addresses);
    await dependencies(rpc, tip, observation, fresh, false);
    const { tip: end } = await frame(rpc, profile, next, protectedAddresses, senders);
    assert.deepEqual(end, tip, 'CHECKPOINT_HEAD_CHANGED');
    if (fresh) baseline = { ...observation, identity, tip };
    return observation.proof;
  };
}

/** Uncached public/boundary pass. Evidence only, never authority. */
export async function impactGate({ context, journal, rpc, confirmedPrefix, root }) {
  return createImpactGate(root)({ context, journal, rpc, confirmedPrefix });
}
