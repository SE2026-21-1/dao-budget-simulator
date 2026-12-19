// Offline bootstrap only. campaignProof independently checks the fixed ledger,
// funding, signed rows, actor state and reserves. No caller-supplied checkpoint.
import assert from 'node:assert/strict';
import { Transaction, id, isHexString, toQuantity } from 'ethers';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';
import { CaseError, quantity, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { verifyDelta } from '../../scripts/sc10_checkpoint_delta.mjs';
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

async function frame(rpc, profile, next, protectedAddresses, previous) {
  const [tip, pending, height] = await Promise.all([header(rpc, 'latest'),
    rpc('eth_getBlockByNumber', ['pending', true]), rpc('eth_blockNumber')]);
  check(isHexString(tip?.hash, 32) && tip.number === height && isHexString(tip.stateRoot, 32) &&
    Array.isArray(tip.transactions) && tip.transactions.every(hash => isHexString(hash, 32)), 'CHECKPOINT_HEAD');
  check(pending?.parentHash === tip.hash && quantity(pending.number) === quantity(height) + 1n &&
    isHexString(pending.stateRoot, 32) && Array.isArray(pending.transactions), 'PENDING_FRAME');
  if (next) check(quantity(pending.baseFeePerGas) <= BigInt(profile.policy.feeCapWei) &&
    quantity(pending.gasLimit) >= BigInt(next.gasLimit), 'PENDING_FEE_OR_GAS');
  // A candidate can credit ETH even when no transaction targets the account.
  if (pending.transactions.length) {
    check(isHexString(pending.miner, 20), 'PENDING_UNKNOWN_BENEFICIARY');
    check(!protectedAddresses.has(lower(pending.miner)), 'PENDING_DIRECT_BENEFICIARY');
  }
  check(Array.isArray(pending.withdrawals), 'PENDING_UNKNOWN_WITHDRAWALS');
  for (const row of pending.withdrawals) {
    check(isHexString(row?.address, 20), 'PENDING_UNKNOWN_WITHDRAWALS');
    check(!protectedAddresses.has(lower(row.address)), 'PENDING_DIRECT_WITHDRAWAL');
  }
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

async function audit(request, tip) {
  // Retain the exact getters validated by e17, not a second hand-maintained
  // role/dependency list. Only the timestamp clock itself advances in pending.
  const calls = new Map();
  const rpc = async (method, params = []) => {
    const result = await request.rpc(method, params);
    if (method === 'eth_call' && params[1] === tip.number) {
      const { to, data } = params[0];
      const key = `${lower(to)}:${data}`;
      check(!calls.has(key) || calls.get(key).expected === result, 'CHECKPOINT_GETTER_DRIFT');
      calls.set(key, { to, data, expected: result });
    }
    return result;
  };
  const proof = await auditCaseBootstrapPrefix({ ...request, rpc });
  check(proof.tipAnchor.number === String(quantity(tip.number)) && proof.tipAnchor.hash === tip.hash &&
    (!request.confirmedPrefix || calls.size), 'CHECKPOINT_AUDIT_HEAD');
  return { proof, calls: [...calls.values()] };
}

async function dependencies(rpc, tip, { proof, calls }, freshAudit) {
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
      if (!actual) check(quantity(await rpc('eth_getTransactionCount', [predicted, tag])) === 0n, 'CREATE_NONCE_COLLISION');
      check(quantity(await rpc('eth_getBalance', [predicted, tag])) === 0n, 'CREATE_BALANCE_DRIFT');
    }
  }, 5);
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
  await verifyDelta({ rpc, from, to: anchor, addresses, receipts });
}

/** One closure per grant. Reuse only an immutable e17 baseline at an identical
 * prefix and canonical tip; never reuse pending data or skip live observations. */
export function createImpactGate(root) {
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
    const { tip, senders } = await frame(rpc, profile, next, protectedAddresses);
    if (baseline && baseline.tip.hash !== tip.hash) {
      check(quantity(tip.number) > quantity(baseline.tip.number) &&
        (await header(rpc, baseline.tip.number))?.hash === baseline.tip.hash, 'CHECKPOINT_ORPHANED');
    }
    const fresh = baseline?.identity !== identity || baseline.tip.hash !== tip.hash;
    if (!fresh) assert.deepEqual(tip, baseline.tip, 'CHECKPOINT_HEAD_DRIFT');
    const observation = fresh ? await audit(request, tip) : baseline;
    await canonical(request, observation.proof, tip, addresses);
    await dependencies(rpc, tip, observation, fresh);
    const end = await frame(rpc, profile, next, protectedAddresses, senders);
    assert.deepEqual(end.tip, tip, 'CHECKPOINT_HEAD_CHANGED');
    if (fresh) baseline = { ...observation, identity, tip };
    return observation.proof;
  };
}

/** Uncached public/boundary pass. Evidence only, never authority. */
export async function impactGate({ context, journal, rpc, confirmedPrefix, root }) {
  return createImpactGate(root)({ context, journal, rpc, confirmedPrefix });
}
