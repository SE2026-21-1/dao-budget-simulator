// Offline bootstrap only. campaignProof independently checks the fixed ledger,
// funding, signed rows, actor state and reserves. No caller-supplied checkpoint.
import assert from 'node:assert/strict';
import { Transaction, getCreateAddress, id, isHexString, toBeHex, toQuantity, verifyAuthorization } from 'ethers';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { CaseError, quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { createIncrementalDelta, verifyDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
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

export async function fundingFrameR2(rpc, profile, operation, previous) {
  const addresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...profile.creates.map(c => c.address)].map(lower));
  const result = await frame(rpc, profile, operation, addresses, previous?.senders, true);
  if (previous) closeFrame(previous.tip, result.tip);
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
  if (r2 && tip.number !== height) await advanced(rpc, tip, height);
  check(tip.number === height, 'CHECKPOINT_HEAD');
  if (r2 && isHexString(pending?.parentHash, 32) && quantity(pending.number) > quantity(height) + 1n)
    await advanced(rpc, tip, toQuantity(quantity(pending.number) - 1n), pending.parentHash);
  check(pending?.parentHash === tip.hash && quantity(pending.number) === quantity(height) + 1n &&
    isHexString(pending.stateRoot, 32) && Array.isArray(pending.transactions), 'PENDING_FRAME');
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
  if (r2) return { tip, ...classify(pending, protectedAddresses, previous, beneficiary == null) };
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
  const calls = new Map();
  const rpc = async (method, params = []) => {
    const result = await request.rpc(method, params);
    if (r2 && method === 'eth_blockNumber' && result !== tip.number) {
      await advanced(request.rpc, tip, result);
      throw new CaseError('CHECKPOINT_HEAD_DRIFT');
    }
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
  return { proof, calls: [...calls.values()] };
}

async function dependencies(rpc, tip, { proof, calls }, freshAudit, r2) {
  const tags = freshAudit ? ['pending'] : [tip.number, 'pending'];
  await mapProofReads(calls, async ({ to, data, expected }) => {
    for (const tag of tags) {
      if (tag === 'pending' && data === clock) continue;
      const value = await rpc('eth_call', [{ to, data }, tag]);
      check(value === expected, tag === 'pending' ? 'PENDING_DEPENDENCY_DRIFT' : 'CHECKPOINT_DEPENDENCY_DRIFT');
    }
  }, 8);
  await mapProofReads(proof.createIdentities, async ({ predicted, role, actual }) => {
    for (const tag of [tip.number, 'pending']) {
      const code = await rpc('eth_getCode', [predicted, tag]);
      check(actual ? sha256(code) === proof.identities[role].runtimeSha256 : code === '0x', 'CHECKPOINT_CODE_DRIFT');
      // EIP-161: these five e17 contracts start at nonce 1 and create no children.
      if (r2 || !actual) check(quantity(await rpc('eth_getTransactionCount', [predicted, tag])) === (actual ? 1n : 0n),
        actual ? 'CREATE_NONCE_DRIFT' : 'CREATE_NONCE_COLLISION');
      check(quantity(await rpc('eth_getBalance', [predicted, tag])) === 0n, 'CREATE_BALANCE_DRIFT');
    }
  }, 5);
}

async function canonical({ rpc, journal, context }, proof, tip, addresses, incremental, identity) {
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
  const delta = { rpc, from, to: anchor, addresses, receipts };
  if (!incremental) return verifyDelta(delta);
  const { profile } = context;
  await incremental({ ...delta, binding: { caseId: profile.caseId, chainId: profile.manifestTemplate.chainId,
    source: profile.deploymentSource, policy: digest(profile.policy), prefix: proof.confirmedPrefix, ledger: identity } });
}

/** One closure per grant. Reuse only an immutable e17 baseline at an identical
 * prefix and canonical tip; never reuse pending data or skip live observations. */
export function createImpactGate(root, { r2 = false } = {}) {
  const incremental = r2 && createIncrementalDelta();
  let baseline;
  return async ({ context, journal, rpc, confirmedPrefix }) => {
    check(journal.records.length === confirmedPrefix && journal.records.every(row =>
      row.status === 'CONFIRMED_K2' && row.transactionHash && row.transactionHash === row.receipt?.transactionHash), 'CHECKPOINT_TAIL_HOLD');
    const request = { context, journal, rpc, confirmedPrefix, root };
    const { profile } = context;
    const addresses = profile.creates.map(c => c.address);
    const protectedAddresses = new Set([...Object.values(profile.manifestTemplate.accounts), ...addresses].map(lower));
    const identity = digest([context, journal]);
    const next = profile.bootstrap[confirmedPrefix];
    const { tip, senders, ...opening } = await frame(rpc, profile, next, protectedAddresses, undefined, r2);
    if (baseline && baseline.tip.hash !== tip.hash) {
      check(quantity(tip.number) > quantity(baseline.tip.number) &&
        (await header(rpc, baseline.tip.number))?.hash === baseline.tip.hash, 'CHECKPOINT_ORPHANED');
    }
    const fresh = baseline?.identity !== identity || baseline.tip.hash !== tip.hash;
    if (!fresh) assert.deepEqual(tip, baseline.tip, 'CHECKPOINT_HEAD_DRIFT');
    const observation = fresh ? await audit(request, tip, r2) : baseline;
    await canonical(request, observation.proof, tip, addresses, incremental, identity);
    await dependencies(rpc, tip, observation, fresh, r2);
    const { tip: end, senders: _, ...closing } = await frame(rpc, profile, next, protectedAddresses, senders, r2);
    if (r2) closeFrame(tip, end);
    else assert.deepEqual(end, tip, 'CHECKPOINT_HEAD_CHANGED');
    if (fresh) baseline = { ...observation, identity, tip };
    if (!r2) return observation.proof;
    return Object.freeze({ ...observation.proof,
      pendingObservations: Object.freeze([Object.freeze(opening), Object.freeze(closing)]) });
  };
}

/** Uncached public/boundary pass. Evidence only, never authority. */
export async function impactGate({ context, journal, rpc, confirmedPrefix, root }) {
  return createImpactGate(root)({ context, journal, rpc, confirmedPrefix });
}
