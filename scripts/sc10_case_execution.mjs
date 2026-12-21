import { performance } from 'node:perf_hooks';
import { orderFormat, directFormat, directMargin, isInventory, requestPermit, verifyPermits, verifyActivePermits } from './sc10_transaction_permit.mjs';
import { hostClockObservation } from './sc10_clock_preflight.mjs';
import { createPreparedClock, preparedCase } from './sc10_prepared_clock.mjs';
import { freshCase, operatorKey, reviewedTip } from './sc10_tx_operator.mjs';
import { requireActivation } from './sc10_tx_activation.mjs';
import { isDirectStore } from './sc10_case_journal.mjs';
import { observationGate } from './sc10_observation.mjs';
import { bounded, nextBootstrap } from './sc10_bootstrap_schedule.mjs';
import { Transaction, toQuantity } from 'ethers';
import { SOURCE, ROLES, CaseError, sha256, quantity, uint, validateCaseProfile } from './sc10_case_profile.mjs';
import { copyPublicJsonBytes, parsePublicJson } from './sepolia_public_json.mjs';
import { SEPOLIA, submitSignedTransaction, waitConfirmed } from './governance_sepolia.mjs';
import { mapProofReads, readIndependent } from './sc10_independent_reads.mjs';
import { authorityLifetimeSeconds, profileLifetimeSeconds, PROFILE_TTL300, PROFILE_TTL480 } from './sc10_authority_policy.mjs';
import { validateFundingBudget, requiredFundingRemaining } from './sc10_funding_budget.mjs';

const check = (yes, code) => { if (!yes) throw new CaseError(code); };
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const clone = value => structuredClone(value);
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
function keys(value, fields, code) { check(value && typeof value === 'object' && !Array.isArray(value)
  && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...fields].sort()), code); }
function safe(error) { return error instanceof CaseError ? error : new CaseError(
  ['DUPLICATE_PUBLIC_JSON_KEY', 'INVALID_PUBLIC_JSON'].includes(error?.code) ? error.code : 'CASE_OPERATION_FAILED'); }
function approved(bytes, digest, code) { const own = copyPublicJsonBytes(bytes); check(hash(digest) && sha256(own) === digest, code); return own; }
function iso(value) { check(typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value, 'INVALID_AUTHORITY_TIME'); return Date.parse(value); }
function stageOperations(context, stage) { check(stage === 'FUNDING' || stage === 'BOOTSTRAP', 'INVALID_EXECUTION_STAGE'); return context.profile[stage.toLowerCase()]; }
function checkOperatorPin(authority, options) {
  if (authority.review !== undefined || options.approvedReviewSha256 !== undefined)
    check(isInventory(authority) && authority.review && sha256(JSON.stringify(authority.review)) === options.approvedReviewSha256,
      'OPERATOR_PIN_MISMATCH');
}
function checkRoute(authority, own, store) {
  checkOperatorPin(authority, own);
  const direct = authority.format === directFormat;
  if (direct) {
    requireActivation(own);
    check(isDirectStore(store) && own.clock === undefined, 'FIXED_CASE_LEDGER_REQUIRED');
    if (authority.caseId !== preparedCase) directMargin(authority, hostClockObservation());
  } else if (own.schedule) {
    check(!freshCase(authority.caseId) && !isDirectStore(store), 'OFFLINE_SCHEDULE_ONLY');
  }
  return direct;
}

function sameRoute(entry, authority) {
  const previous = parsePublicJson(entry.journal.authorityRaw);
  return isInventory(authority) ? previous.format === authority.format : !isInventory(previous);
}

function authorityTime(context, authority) {
  if (authority.format === directFormat) {
    check(freshCase(authority.caseId) && authority.campaignId === `direct-${authority.stage.toLowerCase()}-${authority.caseId}`
      && authority.owner === 'dung0611' && authority.review?.enrollmentSha256 && context.profile.format === PROFILE_TTL480
      && iso(authority.createdAt) < iso(authority.expiresAt), 'INVALID_DIRECT_INVENTORY');
    operatorKey(authority.review);
    return;
  }
  if (authority.format === orderFormat) {
    check(/^sc10-synthetic-owned-fork-\d+$/.test(authority.caseId) && authority.campaignId.startsWith('synthetic-tx-')
      && context.profile.format === PROFILE_TTL480 && iso(authority.createdAt) < iso(authority.expiresAt), 'INVALID_OFFLINE_INVENTORY');
    return;
  }
  const age = authorityLifetimeSeconds(authority.format);
  check(age !== undefined && profileLifetimeSeconds(context.profile.format) === age
    && context.profile.policy.ttlSeconds === age, 'AUTHORITY_BINDING_MISMATCH');
  const duration = iso(authority.expiresAt) - iso(authority.createdAt);
  check(authority.maxAgeSeconds === age && duration > 0 && duration <= age * 1000, 'INVALID_AUTHORITY_TIME');
}
function validateAuthority(context, bytes, digest, stage, helperSha, prerequisiteDigest) {
  const authority = parsePublicJson(approved(bytes, digest, 'AUTHORITY_SHA_MISMATCH'));
  keys(authority, ['format', 'caseId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha', 'owner', 'stage',
    'sessionId', 'createdAt', 'expiresAt', 'maxAgeSeconds', 'feeCapWei', 'fundingOutflowCapWei', 'totalBudgetWei', 'anchor',
    'custodyExclusiveUse', 'backup', ...(stage === 'BOOTSTRAP' ? ['sixSignerTrust'] : []), 'prerequisiteJournalSha256'], 'INVALID_AUTHORITY_SCHEMA');
  const { profile } = context;
  check(['dao-budget-sc10-case-authority-v1', 'dao-budget-sc10-case-authority-v2'].includes(authority.format) && authority.caseId === profile.caseId
    && authority.profileSha256 === context.profileSha256 && authority.accountsSha256 === context.accountsSha256
    && authority.deploymentSource === SOURCE && authority.owner === profile.owner && authority.stage === stage
    && /^[0-9a-f]{40,64}$/.test(helperSha) && authority.helperSha === helperSha
    && typeof authority.sessionId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(authority.sessionId)
    && authority.feeCapWei === profile.policy.feeCapWei && authority.fundingOutflowCapWei === profile.fundingOutflowCapWei
    && authority.totalBudgetWei === profile.totalBudgetWei && authority.custodyExclusiveUse === 'CONFIRMED_BY_OWNER'
    && authority.backup === 'CONFIRMED_BY_OWNER' && (stage !== 'BOOTSTRAP' || (authority.sixSignerTrust === 'CONFIRMED_BY_OWNER' && hash(prerequisiteDigest)))
    && authority.prerequisiteJournalSha256 === (stage === 'BOOTSTRAP' ? prerequisiteDigest : null), 'AUTHORITY_BINDING_MISMATCH');
  authorityTime(context, authority);
  keys(authority.anchor, ['number', 'hash'], 'INVALID_AUTHORITY_ANCHOR'); uint(authority.anchor.number);
  check(/^0x[0-9a-fA-F]{64}$/.test(authority.anchor.hash), 'INVALID_AUTHORITY_ANCHOR');
  return freeze(authority);
}
function unexpired(authority, clock) { const now = clock(); check(Number.isFinite(now) && now >= iso(authority.createdAt)
  && now < iso(authority.expiresAt) && (isInventory(authority) ||
    now - iso(authority.createdAt) < authorityLifetimeSeconds(authority.format) * 1000),
  'AUTHORITY_EXPIRED_OR_FUTURE'); }

// A wall-clock correction must not renew a capability's original deadline.
// Explicit test clocks retain their virtual timeline, but cannot run backwards.
function executionClock(wallClock) {
  const wall = wallClock ?? Date.now, origin = wall(), started = performance.now();
  let previous = origin;
  return () => {
    const now = wall();
    check(Number.isFinite(now) && now >= previous, 'AUTHORITY_CLOCK_ROLLBACK');
    previous = now;
    return wallClock == null ? Math.max(now, origin + performance.now() - started) : now;
  };
}

const DEADLINE_FIELDS = ['beforeClaimMs', 'beforePrivateMs', 'beforeSignMs', 'beforeDispatchMs'];
function deadlinePolicy(value) {
  keys(value, ['format', ...DEADLINE_FIELDS], 'INVALID_DEADLINE_ADMISSION');
  check(value.format === 'dao-budget-sc10-deadline-admission-v1'
    && DEADLINE_FIELDS.every((field, index) => Number.isSafeInteger(value[field]) && value[field] > 0
      && value[field] <= 300000 && (!index || value[field] <= value[DEADLINE_FIELDS[index - 1]])),
  'INVALID_DEADLINE_ADMISSION');
}
function admit(authority, clock, boundary) {
  const now = clock();
  unexpired(authority, () => now);
  if (authority.deadlineAdmission)
    check(iso(authority.expiresAt) - now > authority.deadlineAdmission[boundary], 'INSUFFICIENT_AUTHORITY_MARGIN');
}
function admitFunding(authority, clock, index, phase = 'sign') {
  if (authority.format !== 'dao-budget-sc10-funding-segment-authority-v4')
    return admit(authority, clock, phase === 'sign' ? 'beforeSignMs' : 'beforeDispatchMs');
  const now = clock();
  unexpired(authority, () => now);
  const remaining = iso(authority.expiresAt) - now;
  check(remaining > authority.deadlineAdmission[phase === 'sign' ? 'beforeSignMs' : 'beforeDispatchMs'],
    'INSUFFICIENT_AUTHORITY_MARGIN');
  check(remaining > requiredFundingRemaining(authority, index, { phase }), 'INSUFFICIENT_FUNDING_REMAINING_PATH');
}

// The historical receipt helpers consume BigInt themselves: validate their inputs first, too.
function checkedRpc(rpc) {
  check(typeof rpc === 'function', 'RPC_REQUIRED');
  return async (method, params = []) => {
    const result = await rpc(method, params);
    if (['eth_chainId', 'eth_blockNumber', 'eth_getBalance', 'eth_getTransactionCount', 'eth_gasPrice', 'eth_estimateGas'].includes(method)) quantity(result);
    if (result && ['eth_getBlockByNumber', 'eth_getTransactionReceipt', 'eth_getTransactionByHash'].includes(method)) {
      const fields = method === 'eth_getBlockByNumber' ? ['number', 'baseFeePerGas', 'gasLimit', 'timestamp']
        : method === 'eth_getTransactionReceipt' ? ['status', 'blockNumber', 'transactionIndex', 'gasUsed', 'effectiveGasPrice', 'cumulativeGasUsed']
          : ['nonce', 'gas', 'gasPrice', 'value', 'chainId', 'type', 'blockNumber', 'transactionIndex'];
      for (const field of fields) if (result[field] !== undefined && result[field] !== null) quantity(result[field]);
    }
    return result;
  };
}
async function chainGate(rpc, anchor) {
  check(quantity(await rpc('eth_chainId')) === 11155111n, 'WRONG_CHAIN');
  const genesis = await rpc('eth_getBlockByNumber', ['0x0', false]);
  check(same(genesis?.hash, SEPOLIA.genesisHash), 'WRONG_GENESIS');
  const block = await rpc('eth_getBlockByNumber', [toQuantity(uint(anchor.number)), false]);
  check(same(block?.hash, anchor.hash) && quantity(block.number) === uint(anchor.number), 'ANCHOR_NOT_CANONICAL');
  check(quantity(await rpc('eth_blockNumber')) >= uint(anchor.number) + 2n, 'ANCHOR_NOT_K2');
}
function expectedNonces(context, stage, prefix) {
  const values = Object.fromEntries(ROLES.map(role => [role, uint(context.profile.initialNonces[role])]));
  const done = [...(stage === 'BOOTSTRAP' ? context.profile.funding : []), ...stageOperations(context, stage).slice(0, prefix)];
  for (const operation of done) values[operation.role]++;
  return values;
}
function expectedBalances(context, journal, prefix) {
  const balances = Object.fromEntries(ROLES.map(role => [role, uint(journal.initialBalancesWei[role])]));
  const operations = stageOperations(context, journal.stage);
  for (let i = 0; i < prefix; i++) {
    const operation = operations[i], receipt = journal.records[i].receipt;
    balances[operation.role] -= uint(operation.valueWei) + quantity(receipt.gasUsed) * quantity(receipt.effectiveGasPrice);
    if (operation.recipientRole) balances[operation.recipientRole] += uint(operation.valueWei);
  }
  return balances;
}
function stageBudget(context, stage) {
  const cap = uint(context.profile.policy.feeCapWei);
  const operations = stageOperations(context, stage);
  const cost = operations.reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * cap, 0n);
  check(cost <= uint(stage === 'FUNDING' ? context.profile.fundingOutflowCapWei : context.profile.totalBudgetWei), 'STAGE_BUDGET_EXCEEDED');
  check(uint(context.profile.fundingOutflowCapWei) + uint(context.profile.reserveAfterFundingWei) <= uint(context.profile.totalBudgetWei), 'TOTAL_BUDGET_EXCEEDED');
  return cost;
}
async function emptyCreations(rpc, context) {
  const observations = await readIndependent(rpc, context.profile.creates.flatMap(creation =>
    ['latest', 'pending'].flatMap(tag => ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance']
      .map(method => [method, [creation.address, tag]]))));
  for (let i = 0; i < observations.length; i += 3) {
    check(observations[i] === '0x' && quantity(observations[i + 1]) === 0n
      && quantity(observations[i + 2]) === 0n, 'CREATE_ADDRESS_COLLISION');
  }
}
async function actors(rpc, context, stage, prefix, journal, { pendingRecord = false, initial = false, overlapCreates = false } = {}) {
  const nonces = expectedNonces(context, stage, prefix), balances = {}, expected = journal?.initialBalancesWei ? expectedBalances(context, journal, prefix) : null;
  const readActors = () => readIndependent(rpc, ROLES.flatMap(role =>
    ['eth_getCode', 'eth_getTransactionCount', 'eth_getBalance'].flatMap(method =>
      ['latest', 'pending'].map(tag => [method, [context.accounts[role], tag]]))));
  // Only within one admitted funding observation: disjoint address groups,
  // four workers each. Drain both groups before leaving the enclosing frame.
  const observations = overlapCreates
    ? (await mapProofReads([readActors, () => emptyCreations(rpc, context)], run => run()))[0]
    : await readActors();
  for (const [index, role] of ROLES.entries()) {
    const offset = index * 6;
    check(observations[offset] === '0x' && observations[offset + 1] === '0x', 'ACTOR_CODE_DRIFT');
    const latest = quantity(observations[offset + 2]);
    const pending = quantity(observations[offset + 3]);
    const pendingDelta = pendingRecord && stageOperations(context, stage)[prefix]?.role === role ? 1n : 0n;
    check(latest === nonces[role] && pending === nonces[role] + pendingDelta, 'ACTOR_NONCE_DRIFT');
    const balance = quantity(observations[offset + 4]);
    const pendingBalance = quantity(observations[offset + 5]);
    if (!pendingRecord) check(balance === pendingBalance, 'PENDING_BALANCE_DRIFT');
    if (expected && !initial) check(balance === expected[role], 'ACTOR_BALANCE_DRIFT');
    if (initial && stage === 'FUNDING' && role !== 'deployer') check(balance === uint(context.profile.initialBalancesWei[role]), 'INITIAL_ACTOR_BALANCE_DRIFT');
    balances[role] = String(balance);
    const remaining = stageOperations(context, stage).slice(prefix).filter(op => op.role === role)
      .reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * uint(context.profile.policy.feeCapWei), 0n);
    if (!pendingRecord) check(balance >= remaining + (stage === 'FUNDING' && role === 'deployer' ? uint(context.profile.reserveAfterFundingWei) : 0n), 'INSUFFICIENT_PRESERVED_RESERVE');
  }
  if (stage === 'FUNDING' && !overlapCreates) await emptyCreations(rpc, context);
  return balances;
}
// A type-0 offer has one price, not an independently adjustable priority fee.
export function directGasPrice(review, suggestion, base, cap, fixed) {
  const tip = reviewedTip(review);
  const floor = (9n * base + 7n) / 8n + tip;
  const offer = suggestion > floor ? suggestion : floor;
  check(offer <= cap && (fixed === undefined || fixed <= cap), 'FEE_CAP_EXCEEDED');
  if (fixed === undefined) return offer;
  check(fixed >= base + tip, 'SIGNED_PRICE_BELOW_REVIEWED_TIP');
  return fixed;
}

async function fee(rpc, context, stage, order, fixed) {
  const quote = quantity(await rpc('eth_gasPrice')), block = await rpc('eth_getBlockByNumber', ['pending', false]);
  const base = quantity(block?.baseFeePerGas);
  if (order?.format === directFormat)
    return directGasPrice(order.review, quote, base, uint(context.profile.policy.feeCapWei), fixed);
  const floor = (base * 9n + 7n) / 8n;
  const price = stage === 'FUNDING' && floor > quote ? floor : quote;
  check(price > 0n && price <= uint(context.profile.policy.feeCapWei), 'FEE_CAP_EXCEEDED');
  check(stage !== 'BOOTSTRAP' || quote >= base, 'SIGNED_PRICE_BELOW_BASE_FEE');
  return price;
}
async function estimate(rpc, context, operation, price, order) {
  const tx = { from: operation.from, ...(operation.to === null ? {} : { to: operation.to }), data: operation.data,
    value: toQuantity(uint(operation.valueWei)), nonce: toQuantity(uint(operation.nonce)), gasPrice: toQuantity(price) };
  const estimate = quantity(await rpc('eth_estimateGas', [tx, 'pending']));
  const policy = context.profile.policy;
  check(estimate > 0n && (estimate * BigInt(policy.gasPaddingNumerator) + BigInt(policy.gasPaddingDenominator) - 1n)
    / BigInt(policy.gasPaddingDenominator) <= uint(operation.gasLimit), 'GAS_HEADROOM_EXCEEDED');
  const block = await rpc('eth_getBlockByNumber', ['pending', false]);
  check(quantity(block?.gasLimit) >= uint(operation.gasLimit), 'BLOCK_GAS_LIMIT_EXCEEDED');
  const base = quantity(block?.baseFeePerGas);
  check(base <= price, 'SIGNED_PRICE_BELOW_BASE_FEE');
  if (order?.format === directFormat)
    directGasPrice(order.review, 0n, base, uint(policy.feeCapWei), price);
}
export async function estimateOffer(rpc, context, order, operation, fixed, pinOffer) {
  const market = await fee(rpc, context, order.stage, order, fixed);
  pinOffer?.(market);
  if (operation) await estimate(rpc, context, operation, fixed ?? market, order);
  return market;
}

function unsignedRecord(operation, price) { return { from: operation.from, to: operation.to, data: operation.data,
  valueWei: operation.valueWei, nonce: operation.nonce, gasLimit: operation.gasLimit, gasPriceWei: String(price) }; }
function unsignedTransaction(record) {
  check(uint(record.nonce) <= BigInt(Number.MAX_SAFE_INTEGER), 'NONCE_NOT_REPRESENTABLE');
  return Object.freeze({ type: 0, chainId: 11155111n, from: record.from, to: record.to, data: record.data,
    value: uint(record.valueWei), nonce: Number(record.nonce), gasLimit: uint(record.gasLimit), gasPrice: uint(record.gasPriceWei) });
}
function signedIdentity(raw, unsigned) {
  let tx; try { tx = Transaction.from(raw); } catch { throw new CaseError('SIGNED_TRANSACTION_MISMATCH'); }
  check(tx.isSigned() && tx.type === 0 && tx.chainId === unsigned.chainId && same(tx.from, unsigned.from)
    && (unsigned.to === null ? tx.to === null : same(tx.to, unsigned.to)) && tx.data === unsigned.data
    && tx.value === unsigned.value && tx.nonce === unsigned.nonce && tx.gasLimit === unsigned.gasLimit
    && tx.gasPrice === unsigned.gasPrice, 'SIGNED_TRANSACTION_MISMATCH');
}
function rpcIdentity(tx, record, hashValue, verifiedSignatures) {
  const unsigned = record.unsigned;
  check(tx && same(tx.hash, hashValue) && quantity(tx.chainId) === 11155111n && quantity(tx.type) === 0n
    && same(tx.from, unsigned.from) && (unsigned.to === null ? tx.to === null : same(tx.to, unsigned.to))
    && tx.input === unsigned.data && quantity(tx.value) === uint(unsigned.valueWei)
    && quantity(tx.nonce) === uint(unsigned.nonce) && quantity(tx.gas) === uint(unsigned.gasLimit)
    && quantity(tx.gasPrice) === uint(unsigned.gasPriceWei), 'RPC_TRANSACTION_IDENTITY_MISMATCH');
  // Only memoize the pure signature recovery for identical signed bytes/identity.
  // Every caller still re-reads and validates transaction, receipt, block membership and K2.
  const signatureKey = verifiedSignatures && JSON.stringify([unsigned, hashValue, tx.r, tx.s, tx.v]);
  if (verifiedSignatures?.has(signatureKey)) return;
  let decoded;
  try {
    decoded = Transaction.from({ ...unsignedTransaction(unsigned), signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } });
  } catch { throw new CaseError('RPC_TRANSACTION_SIGNATURE_MISMATCH'); }
  check(same(decoded.hash, hashValue) && same(decoded.from, unsigned.from), 'RPC_TRANSACTION_SIGNATURE_MISMATCH');
  verifiedSignatures?.add(signatureKey);
}
async function receiptProof(rpc, record, operation, verifiedSignatures) {
  const hashValue = record.transactionHash;
  const tx = await rpc('eth_getTransactionByHash', [hashValue]);
  const receipt = await rpc('eth_getTransactionReceipt', [hashValue]);
  check(!record.receipt || receipt, 'JOURNAL_RECEIPT_MISSING');
  check(record.status !== 'CONFIRMED_K2' || record.receipt, 'CONFIRMED_RECEIPT_REQUIRED');
  if (!tx && !receipt) return { state: 'UNKNOWN' };
  rpcIdentity(tx, record, hashValue, verifiedSignatures);
  if (!receipt) { check(tx.blockHash === null && tx.blockNumber === null, 'MISSING_INCLUDED_RECEIPT'); return { state: 'PENDING' }; }
  check(same(receipt.transactionHash, hashValue) && same(receipt.from, operation.from)
    && (operation.to === null ? receipt.to === null : same(receipt.to, operation.to))
    && quantity(receipt.status) === 1n && quantity(receipt.gasUsed) <= uint(operation.gasLimit)
    && quantity(receipt.effectiveGasPrice) === uint(record.unsigned.gasPriceWei), 'INVALID_RECEIPT');
  if (operation.createdRole) check(same(receipt.contractAddress, operation.createdAddress), 'CREATE_RECEIPT_MISMATCH');
  const number = quantity(receipt.blockNumber), index = quantity(receipt.transactionIndex);
  const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]);
  check(same(block?.hash, receipt.blockHash) && quantity(block.number) === number
    && Array.isArray(block.transactions) && index < BigInt(block.transactions.length)
    && same(block.transactions[Number(index)], hashValue) && same(tx.blockHash, receipt.blockHash)
    && quantity(tx.blockNumber) === number && quantity(tx.transactionIndex) === index, 'RECEIPT_NOT_CANONICAL');
  const again = await rpc('eth_getTransactionReceipt', [hashValue]);
  check(again && JSON.stringify(again) === JSON.stringify(receipt), 'RECEIPT_REOBSERVATION_DRIFT');
  if (record.receipt) check(JSON.stringify(record.receipt) === JSON.stringify(receipt), 'JOURNAL_RECEIPT_DRIFT');
  return { state: quantity(await rpc('eth_blockNumber')) >= number + 2n ? 'K2' : 'INCLUDED', receipt };
}

// Only an already-classified confirmed prefix enters this second pass. The
// serial history walk and its UNKNOWN/PENDING/tail decisions remain the barrier.
async function reobservePrefix(rpc, records, operationFor, verifiedSignatures) {
  const jobs = freeze(records.map((record, index) =>
    ({ record: clone(record), operation: clone(operationFor(record, index)) })));
  await mapProofReads(jobs, async ({ record, operation }) => {
    check((await receiptProof(rpc, record, operation, verifiedSignatures)).state === 'K2', 'PREFIX_REOBSERVATION_DRIFT');
  });
}
function binding(context, stage, journal) {
  check(journal?.format === 'dao-budget-sc10-case-journal-v1' && journal.caseId === context.profile.caseId
    && journal.stage === stage && journal.profileSha256 === context.profileSha256 && journal.accountsSha256 === context.accountsSha256
    && journal.deploymentSource === SOURCE && journal.chainId === '11155111' && journal.confirmations === '2'
    && hash(journal.authoritySha256) && /^[0-9a-f]{40,64}$/.test(journal.helperSha) && Array.isArray(journal.records), 'JOURNAL_BINDING_MISMATCH');
  validateAuthority(context, journal.authorityRaw, journal.authoritySha256, stage, journal.helperSha, journal.prerequisiteJournalSha256);
  keys(journal.initialBalancesWei, ROLES, 'INVALID_INITIAL_BALANCES');
  for (const role of ROLES) uint(journal.initialBalancesWei[role]);
  if (stage === 'FUNDING') for (const role of ROLES) if (role !== 'deployer')
    check(journal.initialBalancesWei[role] === context.profile.initialBalancesWei[role], 'INITIAL_BALANCE_BINDING_MISMATCH');
}

async function unknownActorProof(rpc, context, journal, prefix) {
  const operation = stageOperations(context, journal.stage)[prefix], record = journal.records[prefix];
  const nonces = expectedNonces(context, journal.stage, prefix), balances = expectedBalances(context, journal, prefix), observations = {};
  for (const role of ROLES) {
    const account = context.accounts[role], sender = role === operation.role, recipient = role === operation.recipientRole;
    const minimum = sender ? balances[role] - uint(operation.valueWei) - uint(operation.gasLimit) * uint(record.unsigned.gasPriceWei) : balances[role];
    const maximum = recipient ? balances[role] + uint(operation.valueWei) : balances[role];
    const latest = quantity(await rpc('eth_getTransactionCount', [account, 'latest']));
    const pending = quantity(await rpc('eth_getTransactionCount', [account, 'pending']));
    check(latest >= nonces[role] && latest <= nonces[role] + (sender ? 1n : 0n)
      && pending >= latest && pending <= nonces[role] + (sender ? 1n : 0n), 'ACTOR_NONCE_DRIFT');
    const balance = quantity(await rpc('eth_getBalance', [account, 'latest']));
    const pendingBalance = quantity(await rpc('eth_getBalance', [account, 'pending']));
    check(balance >= minimum && balance <= maximum && pendingBalance >= minimum && pendingBalance <= maximum, 'ACTOR_BALANCE_DRIFT');
    check(await rpc('eth_getCode', [account, 'latest']) === '0x' && await rpc('eth_getCode', [account, 'pending']) === '0x', 'ACTOR_CODE_DRIFT');
    observations[role] = { latestNonce: String(latest), pendingNonce: String(pending), balanceWei: String(balance), pendingBalanceWei: String(pendingBalance) };
  }
  return observations;
}
async function audit(bootstrapAudit, context, journal, rpc, prefix) {
  check(typeof bootstrapAudit === 'function', 'BOOTSTRAP_AUDIT_REQUIRED');
  return bootstrapAudit({ context, journal: freeze(clone(journal)), rpc, confirmedPrefix: prefix });
}

export async function executeCaseStage(options) {
  const { stage, helperSha, reserveAttempt, reserveJournal, loadSigner, bootstrapAudit, confirmationOptions } = options;
  let context, authority, journal, persistAttempt, persistJournal;
  const flags = { attemptReservationAttempted: false, attemptPopulated: false, publicRpcAttempted: false,
    journalReservationAttempted: false, journalPopulated: false, signerLoadAttempted: false, signAttempted: false,
    signedIdentityPersisted: false, submitAttempted: false, signCapabilityEntered: false, submitCapabilityEntered: false };
  let phase = 'VALIDATING', authorityDigest = null;
  try {
    const clock = executionClock(options.clock);
    // Own every approval-bearing byte before the first await, including the prerequisite.
    const profileBytes = copyPublicJsonBytes(options.profileBytes), accountsBytes = copyPublicJsonBytes(options.accountsBytes);
    const authorityBytes = copyPublicJsonBytes(options.authorityBytes);
    const prerequisiteBytes = options.prerequisiteJournalBytes === undefined ? undefined : copyPublicJsonBytes(options.prerequisiteJournalBytes);
    options = { ...options, profileBytes, accountsBytes, authorityBytes, prerequisiteJournalBytes: prerequisiteBytes };
    context = validateCaseProfile({ ...options, profileBytes, accountsBytes });
    stageOperations(context, stage); stageBudget(context, stage);
    authorityDigest = sha256(authorityBytes);
    authority = validateAuthority(context, authorityBytes, options.approvedAuthoritySha256, stage, helperSha, options.approvedPrerequisiteJournalSha256);
    unexpired(authority, clock);
    if (stage === 'BOOTSTRAP') check(typeof bootstrapAudit === 'function' && prerequisiteBytes !== undefined, 'BOOTSTRAP_PREREQUISITE_REQUIRED');
    check(typeof reserveAttempt === 'function' && typeof reserveJournal === 'function', 'DURABLE_RESERVATIONS_REQUIRED');
    phase = 'RESERVING_ATTEMPT'; flags.attemptReservationAttempted = true;
    persistAttempt = await reserveAttempt(); check(typeof persistAttempt === 'function', 'ATTEMPT_PERSISTENCE_REQUIRED');
    const attempt = () => freeze({ format: 'dao-budget-sc10-case-attempt-v1', caseId: context.profile.caseId, stage,
      profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, authoritySha256: authorityDigest,
      helperSha, deploymentSource: SOURCE, chainId: '11155111', deployer: context.accounts.deployer, phase, ...flags });
    await persistAttempt(attempt()); flags.attemptPopulated = true; await persistAttempt(attempt());
    const rpc = checkedRpc(options.rpc);
    phase = 'PUBLIC_GATE'; flags.publicRpcAttempted = true; await persistAttempt(attempt());
    await chainGate(rpc, authority.anchor);
    let initialBalancesWei;
    if (stage === 'BOOTSTRAP') {
      const prerequisite = await fundingPrerequisite(options, context, prerequisiteBytes,
        options.approvedPrerequisiteJournalSha256, rpc, true);
      initialBalancesWei = prerequisite.proof.balancesWei;
    } else {
      initialBalancesWei = await actors(rpc, context, stage, 0, null, { initial: true });
      check(quantity(await rpc('eth_getBalance', [context.accounts.deployer, toQuantity(uint(authority.anchor.number))]))
        === uint(initialBalancesWei.deployer), 'ANCHORED_DEPLOYER_BALANCE_DRIFT');
    }
    journal = { format: 'dao-budget-sc10-case-journal-v1', caseId: context.profile.caseId, stage,
      profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, authoritySha256: authorityDigest,
      authorityRaw: authorityBytes.toString('utf8'), helperSha, deploymentSource: SOURCE, chainId: '11155111', confirmations: '2',
      prerequisiteJournalSha256: authority.prerequisiteJournalSha256,
      ...(prerequisiteBytes ? { prerequisiteJournalRaw: prerequisiteBytes.toString('utf8') } : {}),
      initialBalancesWei, records: [], receipts: [], status: 'RESERVED_BEFORE_SIGNER' };
    // A canonical block's state is immutable. Reuse only the execution-state audit
    // for an identical confirmed prefix/head/pending state, never reconciliation.
    let auditedStateKey;
    const bootstrapStateKey = async prefix => {
      const [tip, pending] = await Promise.all([rpc('eth_getBlockByNumber', ['latest', false]), rpc('eth_getBlockByNumber', ['pending', false])]);
      check(/^0x[0-9a-f]{64}$/i.test(tip?.hash), 'INVALID_BOOTSTRAP_HEAD');
      return sha256(JSON.stringify({ prefix, profile: context.profileSha256,
        confirmedRecords: journal.records.slice(0, prefix),
        tip: [tip.number, tip.hash, tip.stateRoot, tip.transactions],
        pending: [pending.number, pending.parentHash, pending.stateRoot, pending.transactions] }));
    };
    const bootstrapGate = async prefix => {
      const tail = journal.records[prefix];
      if (tail) {
        const operation = context.profile.bootstrap[prefix];
        check(journal.records.length === prefix + 1 && tail.operationId === operation.id
          && ['AWAITING_SIGNER', 'SIGNED'].includes(tail.status)
          && JSON.stringify(tail.unsigned) === JSON.stringify(unsignedRecord(operation, uint(tail.unsigned.gasPriceWei))), 'BOOTSTRAP_INTENT_DRIFT');
        if (tail.transactionHash) {
          const [transaction, receipt] = await Promise.all([rpc('eth_getTransactionByHash', [tail.transactionHash]), rpc('eth_getTransactionReceipt', [tail.transactionHash])]);
          check(transaction === null && receipt === null, 'BOOTSTRAP_SIGNED_TAIL_OBSERVED');
        }
      }
      const key = await bootstrapStateKey(prefix);
      if (key !== auditedStateKey) {
        await audit(bootstrapAudit, context, journal, rpc, prefix);
        check(await bootstrapStateKey(prefix) === key, 'BOOTSTRAP_AUDIT_STATE_CHANGED');
        auditedStateKey = key;
      }
    };
    const gate = async prefix => {
      unexpired(authority, clock); await chainGate(rpc, authority.anchor);
      await actors(rpc, context, stage, prefix, journal);
      if (stage === 'BOOTSTRAP') await bootstrapGate(prefix);
      const price = await fee(rpc, context, stage); unexpired(authority, clock); return price;
    };
    const initialPrice = await gate(0);
    // Dependent bootstrap calls cannot be estimated until their CREATE/grant prerequisites exist.
    if (stage === 'FUNDING') for (const operation of context.profile.funding) await estimate(rpc, context, operation, initialPrice);
    unexpired(authority, clock);
    phase = 'RESERVING_JOURNAL'; flags.journalReservationAttempted = true; await persistAttempt(attempt());
    persistJournal = await reserveJournal(); check(typeof persistJournal === 'function', 'JOURNAL_PERSISTENCE_REQUIRED');
    await persistJournal(freeze(clone(journal))); flags.journalPopulated = true; await persistAttempt(attempt());
    phase = 'RESERVED_GATE'; await gate(0);
    phase = 'LOADING_SIGNER'; flags.signerLoadAttempted = true; await persistAttempt(attempt());
    check(typeof loadSigner === 'function', 'SIGNER_REQUIRED');
    // The durable attempt write can cross expiry or public-state changes.
    await gate(0); unexpired(authority, clock);
    const signer = await loadSigner(freeze({ ...context, stage, authority, journal: clone(journal) }));
    unexpired(authority, clock);
    check(typeof signer === 'function', 'SIGNER_REQUIRED');
    for (const [index, operation] of stageOperations(context, stage).entries()) {
      phase = 'PRE_SIGN_GATE'; const price = await gate(index); await estimate(rpc, context, operation, price);
      const unsigned = unsignedRecord(operation, price), transaction = unsignedTransaction(unsigned);
      const record = { operationId: operation.id, status: 'AWAITING_SIGNER', unsigned, signAttempted: false };
      journal.records.push(record); await persistJournal(freeze(clone(journal)));
      unexpired(authority, clock); phase = 'PRE_SIGN_PERSISTED_GATE'; flags.signCapabilityEntered = true; await persistAttempt(attempt());
      await gate(index); await estimate(rpc, context, operation, price); unexpired(authority, clock);
      phase = 'SIGNING'; flags.signAttempted = true; record.signAttempted = true;
      let raw = await signer(transaction); signedIdentity(raw, transaction);
      const hashValue = await submitSignedTransaction(async (method, params) => {
        check(method === 'eth_sendRawTransaction', 'UNEXPECTED_SUBMISSION_METHOD');
        phase = 'SUBMISSION_GATE'; flags.submitCapabilityEntered = true; await persistAttempt(attempt());
        // The attempt write itself is an asynchronous boundary: gate once more after it.
        await gate(index); await estimate(rpc, context, operation, price); unexpired(authority, clock);
        phase = 'SUBMITTING'; flags.submitAttempted = true;
        return rpc(method, params);
      }, raw, async expectedHash => {
        record.transactionHash = expectedHash; record.status = 'SIGNED';
        await persistJournal(freeze(clone(journal))); flags.signedIdentityPersisted = true;
        phase = 'SIGNED_PERSISTED_GATE'; await persistAttempt(attempt());
        await gate(index); await estimate(rpc, context, operation, price); unexpired(authority, clock);
      });
      raw = undefined;
      record.status = 'SUBMITTED'; await persistJournal(freeze(clone(journal)));
      phase = 'CONFIRMING'; record.receipt = await waitConfirmed(rpc, hashValue, confirmationOptions);
      const creation = operation.createdRole && context.profile.creates.find(item => item.role === operation.createdRole);
      if (creation) check(same(record.receipt.contractAddress, creation.address), 'CREATE_RECEIPT_MISMATCH');
      record.status = 'CONFIRMED_K2'; journal.receipts.push(record.receipt); await persistJournal(freeze(clone(journal)));
    }
    phase = 'FINAL_RECONCILIATION';
    const result = await reconcileCaseStage({ ...options, rpc, journalBytes: Buffer.from(JSON.stringify(journal)),
      approvedJournalSha256: sha256(Buffer.from(JSON.stringify(journal))) });
    check(result.status === 'COMPLETE_K2', 'FINAL_RECONCILIATION_FAILED');
    // Funding completion is factual, not a new spending capability.
    if (stage === 'BOOTSTRAP') unexpired(authority, clock);
    journal.status = stage === 'FUNDING' ? 'FUNDED_K2' : 'BOOTSTRAP_K2'; await persistJournal(freeze(clone(journal)));
    phase = 'COMPLETE'; await persistAttempt(attempt()); return freeze(clone(journal));
  } catch (error) {
    const failure = safe(error);
    failure.failureEvidence = freeze({ format: 'dao-budget-sc10-case-failure-v1', phase, errorCode: failure.code,
      caseId: context?.profile.caseId ?? null, stage, deploymentSource: SOURCE, chainId: '11155111', deployer: context?.accounts.deployer ?? null,
      profileSha256: context?.profileSha256 ?? null, accountsSha256: context?.accountsSha256 ?? null,
      authoritySha256: authorityDigest, helperSha: /^[0-9a-f]{40,64}$/.test(helperSha) ? helperSha : null,
      ...flags, canSign: false, canSend: false, canResume: false });
    if (persistAttempt) try { await persistAttempt(failure.failureEvidence); } catch { /* Preserve previous durable capability flags. */ }
    if (persistJournal && journal) { journal.status = 'FAIL_STOP'; journal.failure = failure.failureEvidence;
      try { await persistJournal(freeze(clone(journal))); } catch { /* Last signed identity remains authoritative. */ } }
    throw failure;
  }
}

export async function reconcileCaseStage(options) {
  let context, journal;
  const { stage, bootstrapAudit } = options;
  const hold = (status, confirmedPrefix, proof = {}, errorCode) => freeze({ status, confirmedPrefix,
    remaining: context && ['FUNDING', 'BOOTSTRAP'].includes(stage) ? stageOperations(context, stage).slice(confirmedPrefix) : [],
    canSign: false, canSend: false, canResume: false, proof, ...(errorCode ? { errorCode } : {}) });
  try {
    context = validateCaseProfile(options); stageOperations(context, stage); stageBudget(context, stage);
    journal = parsePublicJson(approved(options.journalBytes, options.approvedJournalSha256, 'JOURNAL_SHA_MISMATCH'));
    binding(context, stage, journal);
    if (stage === 'BOOTSTRAP') check(typeof bootstrapAudit === 'function', 'BOOTSTRAP_AUDIT_REQUIRED');
    const rpc = checkedRpc(options.rpc), authority = parsePublicJson(journal.authorityRaw);
    await chainGate(rpc, authority.anchor);
    if (stage === 'BOOTSTRAP') {
      const prerequisite = await fundingPrerequisite(options, context, journal.prerequisiteJournalRaw,
        journal.prerequisiteJournalSha256, rpc, false);
      const funded = Object.fromEntries(Object.entries(prerequisite.proof.balancesWei).map(([role, value]) => [role, uint(value)]));
      for (const role of ROLES) check(funded[role] === uint(journal.initialBalancesWei[role]), 'FUNDING_BASELINE_MISMATCH');
    }
    const operations = stageOperations(context, stage); check(journal.records.length <= operations.length, 'EXTRA_JOURNAL_RECORDS');
    let prefix = 0, tailState = null;
    for (const [index, record] of journal.records.entries()) {
      const operation = operations[index];
      check(record.operationId === operation.id && ['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status), 'INVALID_JOURNAL_RECORD');
      keys(record.unsigned, ['from', 'to', 'data', 'valueWei', 'nonce', 'gasLimit', 'gasPriceWei'], 'INVALID_UNSIGNED_RECORD');
      const price = uint(record.unsigned.gasPriceWei);
      check(price > 0n && price <= uint(context.profile.policy.feeCapWei)
        && JSON.stringify(record.unsigned) === JSON.stringify(unsignedRecord(operation, price)), 'JOURNAL_UNSIGNED_MISMATCH');
      if (!record.transactionHash) {
        check(record.status === 'AWAITING_SIGNER' && index === journal.records.length - 1 && !record.receipt, 'UNSIGNED_JOURNAL_GAP');
        // An absent returned hash cannot prove that a signer never produced an offline signature.
        tailState = 'SIGNING_UNKNOWN'; continue;
      }
      check(/^0x[0-9a-f]{64}$/.test(record.transactionHash) && !tailState, 'JOURNAL_PREFIX_GAP');
      const creation = operation.createdRole && context.profile.creates.find(item => item.role === operation.createdRole);
      const observed = await receiptProof(rpc, record, { ...operation, ...(creation ? { createdAddress: creation.address } : {}) });
      if (observed.state === 'K2') { check(prefix === index, 'JOURNAL_PREFIX_GAP'); record.receipt = observed.receipt; record.status = 'CONFIRMED_K2'; prefix++; }
      else { check(index === journal.records.length - 1, 'JOURNAL_PREFIX_GAP'); if (observed.receipt) record.receipt = observed.receipt; tailState = observed.state; }
    }
    // Reobserve the entire confirmed prefix after inspecting its tail (not merely each receipt in isolation).
    for (let index = 0; index < prefix; index++) {
      const operation = operations[index], creation = operation.createdRole && context.profile.creates.find(item => item.role === operation.createdRole);
      check((await receiptProof(rpc, journal.records[index], { ...operation, ...(creation ? { createdAddress: creation.address } : {}) })).state === 'K2', 'PREFIX_REOBSERVATION_DRIFT');
    }
    if (tailState === 'UNKNOWN' || tailState === 'SIGNING_UNKNOWN') {
      const actorObservations = await unknownActorProof(rpc, context, journal, prefix);
      if (stage === 'BOOTSTRAP') await audit(bootstrapAudit, context, journal, rpc, prefix);
      return hold(tailState === 'SIGNING_UNKNOWN' ? 'SIGNING_UNKNOWN_HOLD' : 'SIGNED_SUBMISSION_UNKNOWN_HOLD',
        prefix, { signedIdentityKnown: Boolean(journal.records[prefix]?.transactionHash), actorObservations });
    }
    if (tailState === 'INCLUDED') {
      const balancesWei = await actors(rpc, context, stage, prefix + 1, journal);
      return hold('INCLUDED_NOT_K2_HOLD', prefix, { balancesWei });
    }
    const balancesWei = await actors(rpc, context, stage, prefix, journal, { pendingRecord: tailState === 'PENDING' });
    const bootstrapProof = stage === 'BOOTSTRAP' ? await audit(bootstrapAudit, context, journal, rpc, prefix) : undefined;
    await chainGate(rpc, authority.anchor);
    const proof = { profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, journalSha256: options.approvedJournalSha256,
      authoritySha256: journal.authoritySha256, deploymentSource: SOURCE, balancesWei, ...(bootstrapProof ? { bootstrapProof } : {}) };
    if (tailState === 'PENDING') return hold('PENDING_HOLD', prefix, proof);
    return hold(prefix === operations.length ? 'COMPLETE_K2' : 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED', prefix, proof);
  } catch (error) { return hold('BLOCKED', 0, {}, safe(error).code); }
}

/** A review artifact only. It deliberately cannot be consumed as an execution authority. */
export async function proposeCaseStageSuffix(options) {
  const authorityBytes = approved(options.authorityBytes, options.approvedAuthoritySha256, 'AUTHORITY_SHA_MISMATCH');
  const result = await reconcileCaseStage(options);
  check(result.status === 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED' && result.remaining.length > 0, 'SUFFIX_NOT_REVIEWABLE');
  const journal = parsePublicJson(approved(options.journalBytes, options.approvedJournalSha256, 'JOURNAL_SHA_MISMATCH'));
  check(journal.authoritySha256 === sha256(authorityBytes), 'ORIGINAL_AUTHORITY_MISMATCH');
  check(journal.records.length === result.confirmedPrefix, 'UNCONFIRMED_INTENT_NOT_REVIEWABLE');
  return freeze({ format: 'dao-budget-sc10-case-suffix-proposal-v1', status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED',
    stage: options.stage, profileSha256: result.proof.profileSha256, accountsSha256: result.proof.accountsSha256,
    originalAuthoritySha256: sha256(authorityBytes), originalJournalSha256: options.approvedJournalSha256,
    confirmedPrefix: result.confirmedPrefix, remaining: result.remaining, canSign: false, canSend: false, canResume: false });
}

/** Inspect a durable failure without pretending a missing execution journal is proof. */
export function inspectCaseAttempt(options) {
  try {
    const context = validateCaseProfile(options);
    stageOperations(context, options.stage);
    const attempt = parsePublicJson(approved(options.attemptBytes, options.approvedAttemptSha256, 'ATTEMPT_SHA_MISMATCH'));
    check(['dao-budget-sc10-case-attempt-v1', 'dao-budget-sc10-case-failure-v1'].includes(attempt.format)
      && attempt.caseId === context.profile.caseId && attempt.profileSha256 === context.profileSha256
      && attempt.accountsSha256 === context.accountsSha256 && attempt.stage === options.stage
      && attempt.deploymentSource === SOURCE && attempt.chainId === '11155111' && attempt.deployer === context.accounts.deployer
      && hash(attempt.authoritySha256) && /^[0-9a-f]{40,64}$/.test(attempt.helperSha)
      && attempt.attemptReservationAttempted === true && attempt.attemptPopulated === true
      && typeof attempt.publicRpcAttempted === 'boolean'
      && ['PUBLIC_GATE', 'RESERVING_JOURNAL'].includes(attempt.phase), 'ATTEMPT_NOT_REVIEWABLE');
    const flags = ['journalReservationAttempted', 'journalPopulated', 'signerLoadAttempted', 'signAttempted',
      'signedIdentityPersisted', 'submitAttempted', 'signCapabilityEntered', 'submitCapabilityEntered'];
    check(flags.every(flag => attempt[flag] === false), 'PRIVATE_CAPABILITY_NOT_EXCLUDED');
    return freeze({ status: 'PRE_JOURNAL_REVIEWABLE_NOT_AUTHORIZED', attemptSha256: options.approvedAttemptSha256,
      profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, authoritySha256: attempt.authoritySha256,
      canSign: false, canSend: false, canResume: false, guardMayBeReset: false });
  } catch (error) {
    return freeze({ status: 'HOLD', errorCode: safe(error).code, canSign: false, canSend: false, canResume: false, guardMayBeReset: false });
  }
}

const segmentHistorySha = history => sha256(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const segmentProofSha = (context, fundingJournalSha256, records, initialBalancesWei) => sha256(JSON.stringify({
  profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, fundingJournalSha256, records, initialBalancesWei }));
function segmentInputs(options) {
  const own = { ...options, profileBytes: copyPublicJsonBytes(options.profileBytes), accountsBytes: copyPublicJsonBytes(options.accountsBytes),
    fundingJournalBytes: approved(options.fundingJournalBytes, options.approvedFundingJournalSha256, 'FUNDING_JOURNAL_SHA_MISMATCH') };
  if (options.authorityBytes !== undefined) own.authorityBytes = copyPublicJsonBytes(options.authorityBytes);
  const context = validateCaseProfile(own);
  stageBudget(context, 'FUNDING'); stageBudget(context, 'BOOTSTRAP');
  check(typeof own.campaignId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(own.campaignId)
    && typeof own.helperSha === 'string' && /^[0-9a-f]{40,64}$/.test(own.helperSha), 'INVALID_CAMPAIGN_BINDING');
  check(own.store && typeof own.store.readHistory === 'function' && typeof own.store.claim === 'function', 'CONTINUATION_STORE_REQUIRED');
  check(typeof own.bootstrapAudit === 'function', 'BOOTSTRAP_AUDIT_REQUIRED');
  if (own.schedule !== undefined) check(own.schedule === bounded && context.profile.format === PROFILE_TTL480
    && ((/^sc10-synthetic-owned-fork-\d+$/.test(context.profile.caseId) && own.campaignId.startsWith('synthetic-'))
      || (freshCase(context.profile.caseId) && own.campaignId === `direct-bootstrap-${context.profile.caseId}` && hash(own.approvedReviewSha256))),
  'OFFLINE_SCHEDULE_ONLY');
  return { own, context };
}
function campaignBinding(context, options) {
  return { caseId: context.profile.caseId, campaignId: options.campaignId, profileSha256: context.profileSha256,
    accountsSha256: context.accountsSha256, deploymentSource: SOURCE, helperSha: options.helperSha,
    ...(options.schedule ? { scheduleVersion: options.schedule.version } : {}),
    deployer: context.accounts.deployer, fundingJournalSha256: options.approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
}
function checkCampaignBinding(value, context, options) {
  for (const [key, expected] of Object.entries(campaignBinding(context, options)))
    check(value?.[key] === expected, 'CAMPAIGN_BINDING_MISMATCH');
}
function segmentRange(from, to, schedule) {
  check(Number.isInteger(from) && from >= 0 && from < 17 && Number.isInteger(to)
    && to === nextBootstrap(from, schedule), 'INVALID_SEGMENT_RANGE');
}
function segmentAuthority(context, options, bytes, digest) {
  const authority = parsePublicJson(approved(bytes, digest, 'AUTHORITY_SHA_MISMATCH'));
  const inventory = isInventory(authority);
  if (inventory) check(options.schedule === bounded, 'OFFLINE_SCHEDULE_ONLY');
  keys(authority, ['format', 'caseId', 'campaignId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha',
    ...(inventory && authority.review ? ['review'] : []),
    'owner', 'stage', 'sessionId', 'createdAt', 'expiresAt', ...(inventory ? [] : ['maxAgeSeconds']), 'feeCapWei', 'fundingOutflowCapWei',
    'totalBudgetWei', 'anchor', 'custodyExclusiveUse', 'backup', 'sixSignerTrust', 'fundingJournalSha256',
    'fromPrefix', 'toPrefix', 'historySha256', 'prefixProofSha256', ...(options.schedule ? ['scheduleVersion'] : [])], 'INVALID_SEGMENT_AUTHORITY_SCHEMA');
  for (const [key, expected] of Object.entries(campaignBinding(context, options))) {
    if (!['deployer', 'chainId'].includes(key)) check(authority[key] === expected, 'AUTHORITY_BINDING_MISMATCH');
  }
  check((inventory || ['dao-budget-sc10-bootstrap-segment-authority-v1', 'dao-budget-sc10-bootstrap-segment-authority-v2'].includes(authority.format))
    && authority.owner === context.profile.owner
    && typeof authority.sessionId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(authority.sessionId)
    && authority.feeCapWei === context.profile.policy.feeCapWei
    && authority.fundingOutflowCapWei === context.profile.fundingOutflowCapWei && authority.totalBudgetWei === context.profile.totalBudgetWei
    && authority.custodyExclusiveUse === 'CONFIRMED_BY_OWNER' && authority.backup === 'CONFIRMED_BY_OWNER'
    && authority.sixSignerTrust === 'CONFIRMED_BY_OWNER' && hash(authority.historySha256) && hash(authority.prefixProofSha256), 'AUTHORITY_BINDING_MISMATCH');
  authorityTime(context, authority);
  keys(authority.anchor, ['number', 'hash'], 'INVALID_AUTHORITY_ANCHOR'); uint(authority.anchor.number);
  check(/^0x[0-9a-fA-F]{64}$/.test(authority.anchor.hash), 'INVALID_AUTHORITY_ANCHOR');
  segmentRange(authority.fromPrefix, authority.toPrefix, options.schedule);
  return freeze(authority);
}
function checkedSegmentRecord(context, record, index) {
  const operation = context.profile.bootstrap[index];
  check(operation && record?.operationId === operation.id
    && ['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status), 'INVALID_JOURNAL_RECORD');
  keys(record.unsigned, ['from', 'to', 'data', 'valueWei', 'nonce', 'gasLimit', 'gasPriceWei'], 'INVALID_UNSIGNED_RECORD');
  const price = uint(record.unsigned.gasPriceWei);
  check(price > 0n && price <= uint(context.profile.policy.feeCapWei)
    && JSON.stringify(record.unsigned) === JSON.stringify(unsignedRecord(operation, price)), 'JOURNAL_UNSIGNED_MISMATCH');
  return { ...operation, ...(operation.createdRole
    ? { createdAddress: context.profile.creates.find(item => item.role === operation.createdRole).address } : {}) };
}
function segmentAggregate(context, initialBalancesWei, records) {
  return { format: 'dao-budget-sc10-bootstrap-campaign-proof-v1', caseId: context.profile.caseId, stage: 'BOOTSTRAP',
    profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, initialBalancesWei, records };
}
function campaignAccounting(context, funding, aggregate, prefix) {
  const { profile } = context, cap = uint(profile.policy.feeCapWei);
  const actual = record => quantity(record.receipt.gasUsed) * quantity(record.receipt.effectiveGasPrice);
  const fundingOutflow = funding.records.reduce((sum, record, i) => sum + uint(profile.funding[i].valueWei) + actual(record), 0n);
  check(fundingOutflow <= uint(profile.fundingOutflowCapWei), 'FUNDING_OUTFLOW_CAP_EXCEEDED');
  const balances = expectedBalances(context, aggregate, prefix), spentWei = {}, remainingReserveWei = {};
  for (const role of ROLES) {
    const all = [...profile.funding, ...profile.bootstrap, ...profile.demo].filter(op => op.role === role);
    // Prefunding is an internal allocation, not a second charge when its recipient uses it.
    const gasAllocation = all.reduce((sum, op) => sum + uint(op.gasLimit) * cap, 0n);
    const buffer = (gasAllocation + 19n) / 20n;
    const spent = funding.records.reduce((sum, record, i) => sum + (profile.funding[i].role === role ? actual(record) : 0n), 0n)
      + aggregate.records.slice(0, prefix).reduce((sum, record, i) => sum + (profile.bootstrap[i].role === role ? actual(record) + uint(profile.bootstrap[i].valueWei) : 0n), 0n);
    const remaining = [...profile.bootstrap.slice(prefix), ...profile.demo].filter(op => op.role === role)
      .reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * cap, 0n);
    check(spent + remaining + buffer <= gasAllocation + buffer, 'SENDER_ALLOCATION_EXCEEDED');
    check(balances[role] >= remaining + buffer, 'INSUFFICIENT_PRESERVED_RESERVE');
    spentWei[role] = String(spent); remainingReserveWei[role] = String(remaining + buffer);
  }
  const deployerRetained = uint(spentWei.deployer) - funding.records.reduce((sum, record) => sum + actual(record), 0n)
    + uint(remainingReserveWei.deployer);
  check(fundingOutflow + deployerRetained <= uint(profile.totalBudgetWei), 'TOTAL_BUDGET_EXCEEDED');
  return { fundingOutflowWei: String(fundingOutflow), spentWei, remainingReserveWei };
}
function retainSession(sessions, authority) {
  if (!isInventory(authority)) return;
  const pin = authority.review ? sha256(JSON.stringify(authority.review)) : null;
  if (sessions.size === 0) sessions.reviewPin = pin;
  check(sessions.reviewPin === pin, 'OPERATOR_PIN_MISMATCH');
  check(!sessions.has(authority.sessionId), 'SESSION_ALREADY_USED');
  sessions.add(authority.sessionId);
}

async function campaignProof(options, context, history, activeRecords = [], verifiedSignatures = new Set(), admitted, sessions = new Set()) {
  const rpc = checkedRpc(options.rpc);
  const prerequisite = await fundingPrerequisite(options, context, options.fundingJournalBytes,
    options.approvedFundingJournalSha256, rpc, false, verifiedSignatures, admitted, sessions);
  const funding = prerequisite.aggregate;
  const initialBalancesWei = prerequisite.proof.balancesWei;
  const records = [], anchors = [];
  for (const [ordinal, entry] of history.entries()) {
    const { claim, seal } = entry;
    checkCampaignBinding(claim, context, options); checkCampaignBinding(seal, context, options);
    check(claim.format === 'dao-budget-sc10-bootstrap-segment-claim-v1'
      && seal.format === 'dao-budget-sc10-bootstrap-segment-seal-v1'
      && claim.ordinal === ordinal && seal.ordinal === ordinal
      && hash(entry.claimSha256) && sha256(JSON.stringify(claim) + '\n') === entry.claimSha256
      && seal.claimSha256 === entry.claimSha256
      && hash(entry.journalSha256) && sha256(entry.journalBytes) === entry.journalSha256
      && seal.journalSha256 === entry.journalSha256, 'SEGMENT_SEAL_BINDING_MISMATCH');
    segmentRange(claim.fromPrefix, claim.toPrefix, options.schedule);
    if (options.schedule) check(entry.journal.status !== 'FAIL_STOP' && entry.journal.records?.every(isConfirmed), 'BOUNDED_TAIL_HOLD');
    check(claim.fromPrefix === records.length && claim.historySha256 === segmentHistorySha(history.slice(0, ordinal)), 'SEGMENT_HISTORY_GAP');
    const journal = entry.journal;
    checkCampaignBinding(journal, context, options);
    check(journal.format === 'dao-budget-sc10-bootstrap-segment-journal-v1' && journal.confirmations === '2'
      && journal.ordinal === ordinal && journal.claimSha256 === entry.claimSha256 && Array.isArray(journal.records)
      && ['SEGMENT_K2', 'BOOTSTRAP_K2', 'FAIL_STOP'].includes(journal.status), 'INVALID_SEGMENT_JOURNAL');
    for (const key of ['fromPrefix', 'toPrefix', 'historySha256', 'authoritySha256', 'prefixProofSha256'])
      check(journal[key] === claim[key], 'SEGMENT_CLAIM_BINDING_MISMATCH');
    const authority = segmentAuthority(context, options, journal.authorityRaw, journal.authoritySha256);
    if (authority.format === directFormat || (options.schedule && freshCase(context.profile.caseId))) {
      check(authority.format === directFormat && options.schedule === bounded, 'MIXED_AUTHORITY');
      checkOperatorPin(authority, options);
    }
    retainSession(sessions, authority);
    verifyPermits(authority, journal);
    for (const key of ['fromPrefix', 'toPrefix', 'historySha256', 'prefixProofSha256'])
      check(authority[key] === claim[key], 'SEGMENT_AUTHORITY_BINDING_MISMATCH');
    check(JSON.stringify(journal.initialBalancesWei) === JSON.stringify(initialBalancesWei), 'FUNDING_BASELINE_MISMATCH');
    check(journal.prefixProofSha256 === segmentProofSha(context, options.approvedFundingJournalSha256, records, initialBalancesWei), 'PREFIX_PROOF_MISMATCH');
    check(journal.records.length <= claim.toPrefix - claim.fromPrefix, 'EXTRA_SEGMENT_RECORDS');
    if (journal.status !== 'FAIL_STOP') check(journal.records.length === claim.toPrefix - claim.fromPrefix
      && journal.status === (claim.toPrefix === 17 ? 'BOOTSTRAP_K2' : 'SEGMENT_K2'), 'SEGMENT_BOUNDARY_MISMATCH');
    anchors.push(authority.anchor);
    // Only after serial preclaim classification, on that same owned history.
    // A sealed K2 row has an exact receipt: reobservePrefix compares every byte
    // before we append it. A failed segment/tail always uses serial classification.
    if (admitted && journal.status === 'SEGMENT_K2' && journal.records.every(isConfirmed)) {
      const start = records.length;
      await reobservePrefix(rpc, journal.records, (record, i) => checkedSegmentRecord(context, record, start + i), verifiedSignatures);
      records.push(...journal.records);
      continue;
    }
    // No previous ambiguous intent can be discarded to manufacture the next prefix.
    for (const record of journal.records) {
      const operation = checkedSegmentRecord(context, record, records.length);
      if (!record.transactionHash) return { status: 'SIGNING_UNKNOWN_HOLD', confirmedPrefix: records.length, records: [...records, record], initialBalancesWei };
      check(/^0x[0-9a-f]{64}$/.test(record.transactionHash), 'INVALID_TRANSACTION_HASH');
      const observed = await receiptProof(rpc, record, operation, verifiedSignatures);
      if (observed.state !== 'K2') return { status: observed.state === 'UNKNOWN' ? 'SIGNED_SUBMISSION_UNKNOWN_HOLD'
        : observed.state === 'PENDING' ? 'PENDING_HOLD' : 'INCLUDED_NOT_K2_HOLD', confirmedPrefix: records.length, records: [...records, record], initialBalancesWei };
      records.push({ ...record, status: 'CONFIRMED_K2', receipt: observed.receipt });
    }
  }
  for (const record of activeRecords) {
    checkedSegmentRecord(context, record, records.length);
    check(record.status === 'CONFIRMED_K2' && record.receipt && record.transactionHash, 'ACTIVE_PREFIX_NOT_K2');
    records.push(clone(record));
  }
  const aggregate = segmentAggregate(context, initialBalancesWei, records);
  // Reobserve every retained signed identity after the entire history has been inspected.
  await reobservePrefix(rpc, records, (record, index) => checkedSegmentRecord(context, record, index), verifiedSignatures);
  const accounting = campaignAccounting(context, funding, aggregate, records.length);
  const balancesWei = await actors(rpc, context, 'BOOTSTRAP', records.length, aggregate);
  const bootstrapProof = await audit(options.bootstrapAudit, context, aggregate, rpc, records.length);
  for (const anchor of anchors) await chainGate(rpc, anchor);
  for (const anchor of prerequisite.anchors) await chainGate(rpc, anchor);
  return { status: records.length === 17 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE', confirmedPrefix: records.length, records,
    initialBalancesWei, prefixProofSha256: segmentProofSha(context, options.approvedFundingJournalSha256, records, initialBalancesWei),
    proof: { balancesWei, accounting, bootstrapProof } };
}
function segmentClock(own, authority) {
  let clock;
  if (authority.format === directFormat && authority.caseId === preparedCase) {
    check(own.store.r2 && authority.accountsSha256 === '75e53db2d6aaa023d47493cb92e61404dc444859c9d7db18cd33b0b653197d8b',
      'INVALID_DIRECT_INVENTORY');
    clock = createPreparedClock();
  } else if (authority.format === orderFormat && own.store.r2 && own.preparedClock) {
    // Synthetic route only. No caller clock, sample or binary override on Direct.
    clock = own.preparedClock;
  } else return executionClock(own.clock);
  check(typeof own.prepareScreen === 'function', 'PREPARED_SCREEN_REQUIRED');
  clock.start(authority);
  return clock;
}

function transactionGate(own, rpc, clock, authority, journal, context, observe) {
  // Phase labels belong to observationGate, never to the quote callback.
  if (!own.store.r2) return () => observe();
  let quotedAt, preparing = false;
  const beginQuote = () => {
    if (quotedAt === undefined) {
      quotedAt = clock.quote ? clock.quote() : Math.floor(clock());
      own.onQuoteStart?.(quotedAt);
    }
    return quotedAt;
  };
  const gate = observationGate(rpc, clock, authority, journal, async read => {
    const proof = await observe(clock.prepare && !preparing ? undefined : beginQuote, read);
    if (clock.prepare && !preparing) return proof;
    if (proof.price !== undefined) return proof;
    if (proof.confirmedPrefix !== authority.fromPrefix + journal.records.length) return;
    const operation = stageOperations(context, authority.stage)[proof.confirmedPrefix];
    beginQuote();
    const price = await estimateOffer(read, context, authority, operation, undefined, clock.pinOffer);
    return { price, quotedAt };
  }, () => quotedAt);
  return async phase => {
    preparing = phase === 'quote';
    if (preparing) {
      phase = undefined;
      if (clock.prepare) {
        const operation = stageOperations(context, authority.stage)[authority.fromPrefix + journal.records.length];
        await clock.prepare(journal, operation, own.prepareScreen);
      }
    }
    if (!clock.prepare || !phase) quotedAt = undefined;
    const started = clock();
    const result = await gate(phase);
    if (clock.margin) {
      if (phase) clock.margin(journal, phase, journal.permits.at(-1), started);
      else if (preparing) clock.margin(journal, 'load', { quotedAt, expiresAt: Date.parse(authority.expiresAt) });
      if (phase === 'sign') return started;
    } else if (authority.format === directFormat && phase !== 'sign') {
      const observation = hostClockObservation();
      if (phase) directMargin(authority, observation, phase, journal.permits.at(-1), undefined, clock());
      else if (quotedAt !== undefined) directMargin(authority, observation, 'load',
        { quotedAt, expiresAt: Date.parse(authority.expiresAt) });
      else directMargin(authority, observation);
    } else if (phase === 'sign') {
      // Two more public gates surround signed persistence and submission.
      // Decline before signing if even the observed gate cost won't fit.
      const now = clock();
      check(journal.permits.at(-1).expiresAt - now >= 2 * (now - started) + authority.review.dispatchMs,
        'INSUFFICIENT_OPERATOR_MARGIN');
      // Recompute through the final clock read inside the Direct sign permit.
      if (authority.format === directFormat) return started;
    }
    return result;
  };
}

async function stopBeforeCapability(lease, journal, failure) {
  try {
    await lease.abortBeforeCapability(journal.fromPrefix + journal.records.filter(isConfirmed).length);
    failure.recovery = 'NEW_DECISION_REQUIRED';
  } catch { failure.recovery = 'HOLD'; }
  throw failure;
}

async function recoverAttempt(own, authority, flags) {
  check(!own.store.r2 || (isInventory(authority) && authority.review && own.schedule === bounded &&
    (authority.format === directFormat || process.env.SC10_OPTION_C_LOCAL === '1')), 'OFFLINE_SCHEDULE_ONLY');
  if (!own.recoverBeforeCapability) return;
  check(own.store.r2 === true, 'RECOVERY_NOT_SUPPORTED');
  const restored = await own.store.recoverBeforeCapability();
  const { journal, lease, attempt } = restored;
  check(journal.authoritySha256 === sha256(own.authorityBytes) && journal.authorityRaw === own.authorityBytes.toString('utf8')
    && journal.claimSha256 === lease.claimSha256 && journal.fromPrefix === authority.fromPrefix &&
    journal.toPrefix === authority.toPrefix && journal.records.length < authority.toPrefix - authority.fromPrefix &&
    journal.records.every(isConfirmed) && journal.status !== 'FAIL_STOP', 'RECOVERY_BINDING');
  verifyActivePermits(authority, journal);
  for (const key of Object.keys(flags)) flags[key] = attempt[key];
  return restored;
}

async function ownedSegmentHistory(store, recovered) {
  const history = recovered?.history ?? await store.readHistory();
  check(Array.isArray(history), 'INVALID_CAMPAIGN_HISTORY');
  return history.map(entry => {
    const journalBytes = copyPublicJsonBytes(entry.journalBytes);
    return { claim: clone(entry.claim), claimSha256: entry.claimSha256, journalBytes,
      journal: freeze(parsePublicJson(journalBytes)), journalSha256: entry.journalSha256, seal: clone(entry.seal) };
  });
}

/** Read-only: a proven prefix is reviewable, never a signature or continuation grant. */
export async function reconcileBootstrapCampaign(options) {
  try {
    const { own, context } = segmentInputs(options), history = await ownedSegmentHistory(own.store);
    const result = await campaignProof(own, context, history);
    return freeze({ ...result, historySha256: segmentHistorySha(history), canSign: false, canSend: false, canResume: false });
  } catch (error) {
    return freeze({ status: 'BLOCKED', confirmedPrefix: 0, errorCode: safe(error).code, canSign: false, canSend: false, canResume: false });
  }
}

async function boundedObservation(own, context, rpc, fundingRows, records, initialBalancesWei, verifiedSignatures) {
  const aggregate = segmentAggregate(context, initialBalancesWei, records);
  const rows = async () => {
    await reobservePrefix(rpc, fundingRows, (row, i) => fundingRecord(context, row, i), verifiedSignatures);
    await reobservePrefix(rpc, records, (row, i) => checkedSegmentRecord(context, row, i), verifiedSignatures);
    campaignAccounting(context, { records: fundingRows }, aggregate, records.length);
  };
  const checks = [rows, () => actors(rpc, context, 'BOOTSTRAP', records.length, aggregate),
    () => audit(own.impactAudit, context, aggregate, rpc, records.length)];
  const [, , impact] = await mapProofReads(checks, run => run(), own.store.r2 ? 3 : 1);
  if (own.store.r2) check(impact?.codeFrame === 'MATCH', 'CHECKPOINT_CODE_FRAME_MISSING');
  return { status: 'PREFIX_K2_REVIEWABLE', confirmedPrefix: records.length,
    prefixProofSha256: segmentProofSha(context, own.approvedFundingJournalSha256, records, initialBalancesWei) };
}
/** One exact newly authorized boundary. Never retries, resumes, resets or invokes its successor. */
export async function executeBootstrapSegment(options) {
  let own, context, authority, lease, journal, phase = 'VALIDATING', authoritySha256 = null;
  const flags = { attemptReservationAttempted: false, attemptPopulated: false, publicRpcAttempted: false,
    journalReservationAttempted: false, journalPopulated: false, signerLoadAttempted: false, signAttempted: false,
    signedIdentityPersisted: false, submitAttempted: false, signCapabilityEntered: false, submitCapabilityEntered: false };
  let attempt;
  try {
    ({ own, context } = segmentInputs(options));
    authoritySha256 = sha256(own.authorityBytes);
    authority = segmentAuthority(context, own, own.authorityBytes, own.approvedAuthoritySha256);
    const inventory = isInventory(authority);
    const direct = checkRoute(authority, own, options.store);
    if (inventory) check(typeof own.decide === 'function', 'OPERATOR_DECISION_REQUIRED');
    if (own.schedule) check((direct || process.env.SC10_OPTION_C_LOCAL === '1') && typeof own.impactAudit === 'function'
      && own.store.schedule === bounded, 'OFFLINE_SCHEDULE_ONLY');
    const clock = segmentClock(own, authority);
    unexpired(authority, clock);
    const recovered = await recoverAttempt(own, authority, flags);
    const history = await ownedSegmentHistory(own.store, recovered), historySha256 = segmentHistorySha(history);
    if (own.schedule) check(history.every(entry => sameRoute(entry, authority)),
      'MIXED_AUTHORITY');
    if (own.schedule && !inventory) check(!history.some(entry => parsePublicJson(entry.journal.authorityRaw).sessionId === authority.sessionId),
      'SESSION_ALREADY_USED');
    const verifiedSignatures = new Set();
    check(authority.historySha256 === historySha256, 'HISTORY_SHA_MISMATCH');
    // Public proof cannot itself confer authority; claim compares the same retained history atomically.
    phase = 'PUBLIC_GATE'; flags.publicRpcAttempted = true;
    const sessions = new Set();
    retainSession(sessions, authority);
    const active = recovered?.journal.records ?? [];
    const predecessor = await campaignProof(own, context, history, active, verifiedSignatures, undefined, sessions);
    if (active.length) predecessor.records.splice(-active.length);
    check(predecessor.status === 'PREFIX_K2_REVIEWABLE' && predecessor.records.length === authority.fromPrefix
      && segmentProofSha(context, own.approvedFundingJournalSha256, predecessor.records, predecessor.initialBalancesWei)
        === authority.prefixProofSha256, 'PREFIX_NOT_AUTHORIZED');
    unexpired(authority, clock);
    phase = 'RESERVING_ATTEMPT'; flags.attemptReservationAttempted = true;
    lease = recovered?.lease ?? await own.store.claim({ fromPrefix: authority.fromPrefix, toPrefix: authority.toPrefix, historySha256,
      authoritySha256, prefixProofSha256: authority.prefixProofSha256 });
    check(lease && Number.isInteger(lease.ordinal) && lease.ordinal === history.length && hash(lease.claimSha256)
      && ['persistAttempt', 'persistJournal', 'finish'].every(key => typeof lease[key] === 'function'), 'INVALID_SEGMENT_LEASE');
    attempt = () => freeze({ format: 'dao-budget-sc10-case-attempt-v1', ...campaignBinding(context, own),
      authoritySha256, ordinal: lease.ordinal, claimSha256: lease.claimSha256, phase, ...flags });
    await lease.persistAttempt(attempt()); flags.attemptPopulated = true; await lease.persistAttempt(attempt());
    journal = recovered ? clone(recovered.journal) : { format: 'dao-budget-sc10-bootstrap-segment-journal-v1', ...campaignBinding(context, own), confirmations: '2',
      ...(inventory ? { permits: [] } : {}), ...(own.store.r2 ? { aborts: [] } : {}),
      ordinal: lease.ordinal, claimSha256: lease.claimSha256, authorityRaw: own.authorityBytes.toString('utf8'), authoritySha256,
      historySha256, prefixProofSha256: authority.prefixProofSha256, fromPrefix: authority.fromPrefix, toPrefix: authority.toPrefix,
      initialBalancesWei: predecessor.initialBalancesWei, records: [], status: 'RESERVED_BEFORE_SIGNER' };
    phase = 'RESERVING_JOURNAL'; flags.journalReservationAttempted = true; await lease.persistAttempt(attempt());
    await lease.persistJournal(freeze(clone(journal))); flags.journalPopulated = true; await lease.persistAttempt(attempt());
    // Private to this grant. Never accept a checkpoint from options or persist it.
    const funding = freeze(parsePublicJson(own.fundingJournalBytes));
    const admitted = { funding, history: funding.format === 'dao-budget-sc10-funding-campaign-evidence-v1'
      ? funding.history.map(retainedFundingEntry) : undefined };
    // Only after full serial classification and atomic claim. The retained rows
    // are immutable inputs, not cached RPC observations. Never admit a failed tail.
    let fundingRows;
    if (own.schedule) {
      check(funding.helperSha === own.helperSha && funding.segmentSize === 2 && admitted.history?.length === 3,
        'BOUNDED_FUNDING_BINDING');
      check(admitted.history.every(entry => sameRoute(entry, authority)),
        'MIXED_AUTHORITY');
      fundingRows = admitted.history.flatMap(entry => entry.journal.records);
      check(fundingRows.length === 6 && fundingRows.every(isConfirmed), 'BOUNDED_FUNDING_HOLD');
    }
    const rpc = checkedRpc(own.rpc);
    // Match the legacy execution optimization: canonical state is immutable, but
    // never cache receipt/actor reconciliation or a public campaign proof.
    let auditedKey, auditedProof;
    const executionAudit = async request => {
      const stateKey = async () => {
        const [tip, pending] = await Promise.all([rpc('eth_getBlockByNumber', ['latest', false]), rpc('eth_getBlockByNumber', ['pending', false])]);
        check(/^0x[0-9a-f]{64}$/i.test(tip?.hash), 'INVALID_BOOTSTRAP_HEAD');
        return sha256(JSON.stringify({ prefix: request.confirmedPrefix, profile: context.profileSha256, records: request.journal.records,
          tip: [tip.number, tip.hash, tip.stateRoot, tip.transactions],
          pending: [pending.number, pending.parentHash, pending.stateRoot, pending.transactions] }));
      };
      const key = await stateKey();
      if (key !== auditedKey) {
        const proof = await own.bootstrapAudit(request);
        check(await stateKey() === key, 'BOOTSTRAP_AUDIT_STATE_CHANGED');
        auditedKey = key; auditedProof = proof;
      }
      return auditedProof;
    };
    const boundedProof = (confirmed, rpc) => boundedObservation(own, context, rpc, fundingRows,
      predecessor.records.concat(confirmed), predecessor.initialBalancesWei, verifiedSignatures);
    const observe = async (_beginQuote, rpc = checkedRpc(own.rpc)) => {
      unexpired(authority, clock); await chainGate(rpc, authority.anchor);
      const confirmed = journal.records.filter(record => record.status === 'CONFIRMED_K2');
      const proof = own.schedule ? await boundedProof(confirmed, rpc)
        : await campaignProof({ ...own, bootstrapAudit: executionAudit }, context, history, confirmed, verifiedSignatures, admitted);
      check(['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(proof.status)
        && proof.confirmedPrefix === authority.fromPrefix + confirmed.length, 'PREFIX_REOBSERVATION_DRIFT');
      if (!confirmed.length) check(proof.prefixProofSha256 === authority.prefixProofSha256, 'PREFIX_PROOF_MISMATCH');
      const tail = journal.records[confirmed.length];
      if (tail) {
        if (own.store.r2) {
          const fixed = uint(tail.unsigned.gasPriceWei);
          await estimateOffer(rpc, context, authority, context.profile.bootstrap[proof.confirmedPrefix], fixed);
        }
        checkedSegmentRecord(context, tail, proof.confirmedPrefix);
        check(journal.records.length === confirmed.length + 1 && ['AWAITING_SIGNER', 'SIGNED'].includes(tail.status)
          && !tail.receipt, 'BOOTSTRAP_INTENT_DRIFT');
        if (tail.transactionHash) check(await rpc('eth_getTransactionByHash', [tail.transactionHash]) === null
          && await rpc('eth_getTransactionReceipt', [tail.transactionHash]) === null, 'BOOTSTRAP_SIGNED_TAIL_OBSERVED');
      }
      unexpired(authority, clock);
      return proof;
    };
    const critical = transactionGate(own, rpc, clock, authority, journal, context, observe);
    const gate = async phase => {
      if (own.store.r2 && (!phase || phase === 'quote')) {
        const records = predecessor.records.concat(journal.records.filter(isConfirmed));
        const aggregate = segmentAggregate(context, predecessor.initialBalancesWei, records);
        await audit(own.impactAudit.prepare, context, aggregate, (...args) => {
          unexpired(authority, clock);
          return rpc(...args);
        }, records.length);
      }
      return critical(phase);
    };
    phase = 'RESERVED_GATE'; await gate(); unexpired(authority, clock);
    phase = 'LOADING_SIGNER'; if (!own.store.r2) flags.signerLoadAttempted = true; await lease.persistAttempt(attempt());
    // Persistence is an asynchronous boundary, so recheck before entering the private callback.
    await gate(); unexpired(authority, clock); check(typeof own.loadSigner === 'function', 'SIGNER_REQUIRED');
    const load = () => own.loadSigner(freeze({ ...context, stage: 'BOOTSTRAP', authority, journal: clone(journal) }));
    const sharedSigner = inventory ? undefined : await load();
    unexpired(authority, clock);
    if (!inventory) check(typeof sharedSigner === 'function', 'SIGNER_REQUIRED');
    for (let index = authority.fromPrefix + journal.records.length; index < authority.toPrefix; index++) {
      const operation = context.profile.bootstrap[index];
      phase = 'PRE_SIGN_GATE'; const quote = await gate(own.store.r2 ? 'quote' : undefined);
      const quotedAt = authority.review ? quote.quotedAt ?? Math.floor(clock()) : undefined;
      const price = quote.price ?? await fee(rpc, context, 'BOOTSTRAP');
      if (!own.store.r2) await estimate(rpc, context, operation, price);
      unexpired(authority, clock);
      const unsigned = unsignedRecord(operation, price), transaction = unsignedTransaction(unsigned);
      const record = { operationId: operation.id, status: 'AWAITING_SIGNER', unsigned, signAttempted: false };
      journal.records.push(record);
      const permit = inventory ? await requestPermit(authority, journal, own.decide, clock, quotedAt) : null;
      await lease.persistJournal(freeze(clone(journal)));
      // Operator approval and fsync may both outlive the earlier public observation.
      if (permit) await gate('load');
      unexpired(authority, clock);
      if (own.store.r2) {
        await lease.acquireCapability(index);
        flags.signerLoadAttempted = true;
        await lease.persistAttempt(attempt());
        unexpired(authority, clock);
      }
      permit?.('load');
      const signer = inventory ? await load() : sharedSigner;
      phase = 'PRE_SIGN_PERSISTED_GATE'; flags.signCapabilityEntered = true; await lease.persistAttempt(attempt());
      const signGateStart = await gate('sign');
      if (!own.store.r2) await estimate(rpc, context, operation, price);
      unexpired(authority, clock);
      permit?.('sign', signGateStart);
      phase = 'SIGNING'; flags.signAttempted = true; record.signAttempted = true;
      let raw = await signer(transaction); signedIdentity(raw, transaction);
      const hashValue = await submitSignedTransaction(async (method, params) => {
        check(method === 'eth_sendRawTransaction', 'UNEXPECTED_SUBMISSION_METHOD');
        phase = 'SUBMISSION_GATE'; flags.submitCapabilityEntered = true; await lease.persistAttempt(attempt());
        await gate('dispatch'); if (!own.store.r2) await estimate(rpc, context, operation, price); unexpired(authority, clock);
        permit?.('dispatch');
        phase = 'SUBMITTING'; flags.submitAttempted = true; return rpc(method, params);
      }, raw, async expectedHash => {
        record.transactionHash = expectedHash; record.status = 'SIGNED'; await lease.persistJournal(freeze(clone(journal)));
        flags.signedIdentityPersisted = true; phase = 'SIGNED_PERSISTED_GATE'; await lease.persistAttempt(attempt());
        await gate('dispatch'); if (!own.store.r2) await estimate(rpc, context, operation, price); unexpired(authority, clock);
      });
      raw = undefined;
      record.status = 'SUBMITTED'; await lease.persistJournal(freeze(clone(journal)));
      phase = 'CONFIRMING'; record.receipt = await waitConfirmed(rpc, hashValue, own.confirmationOptions);
      record.status = 'CONFIRMED_K2'; await lease.persistJournal(freeze(clone(journal)));
    }
    phase = 'FINAL_RECONCILIATION';
    // Reconciliation never chooses a fee, and a mined K2 result remains evidence after grant expiry.
    const final = await campaignProof(own, context, history, journal.records, verifiedSignatures);
    check(final.confirmedPrefix === authority.toPrefix && ['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(final.status), 'FINAL_RECONCILIATION_FAILED');
    await chainGate(rpc, authority.anchor);
    journal.status = authority.toPrefix === 17 ? 'BOOTSTRAP_K2' : 'SEGMENT_K2'; await lease.persistJournal(freeze(clone(journal)));
    phase = 'COMPLETE'; await lease.persistAttempt(attempt()); await lease.finish();
    return freeze({ ...clone(journal), confirmedPrefix: authority.toPrefix });
  } catch (error) {
    const failure = safe(error);
    failure.failureEvidence = freeze({ format: 'dao-budget-sc10-case-failure-v1', ...(context && own ? campaignBinding(context, own) : {}),
      ...(own?.store.r2 && lease ? { ordinal: lease.ordinal, claimSha256: lease.claimSha256 } : {}),
      authoritySha256, phase, errorCode: failure.code, ...flags, canSign: false, canSend: false, canResume: false });
    if (own?.store.r2 && lease && journal && flags.journalPopulated &&
      ['RESERVED_GATE', 'LOADING_SIGNER', 'PRE_SIGN_GATE'].includes(phase)) {
      return stopBeforeCapability(lease, journal, failure);
    }
    if (lease && attempt) {
      try { await lease.persistAttempt(failure.failureEvidence); } catch { /* Preserve the last durable capability evidence. */ }
      if (journal && flags.journalPopulated) {
        journal.status = 'FAIL_STOP'; journal.failure = failure.failureEvidence;
        try { await lease.persistJournal(freeze(clone(journal))); await lease.finish(); }
        catch { /* An unsealed claim remains an explicit non-resumable HOLD. */ }
      }
    }
    throw failure;
  }
}

const FUNDING_BINDING_KEYS = ['caseId', 'campaignId', 'profileSha256', 'accountsSha256', 'deploymentSource',
  'helperSha', 'deployer', 'segmentSize', 'stage', 'chainId'];
const FUNDING_FLAGS = ['attemptReservationAttempted', 'attemptPopulated', 'publicRpcAttempted', 'journalReservationAttempted',
  'journalPopulated', 'signerLoadAttempted', 'signAttempted', 'signedIdentityPersisted', 'submitAttempted',
  'signCapabilityEntered', 'submitCapabilityEntered'];
const FUNDING_RANGE_KEYS = ['fromPrefix', 'toPrefix', 'historySha256', 'authoritySha256', 'prefixProofSha256'];
function fundingCapabilityConsistency(attempt, records) {
  const any = key => records.some(record => Boolean(record[key]));
  if (!records.length) check(['RESERVING_JOURNAL', 'RESERVED_GATE', 'LOADING_SIGNER', 'PRE_SIGN_GATE'].includes(attempt.phase),
    'FUNDING_ATTEMPT_RECORD_ORDER_MISMATCH');
  check(!attempt.signCapabilityEntered || (attempt.signerLoadAttempted && records.length > 0), 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  check(!attempt.signAttempted || (attempt.signCapabilityEntered && records.length > 0), 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  check(!attempt.signedIdentityPersisted || (attempt.signAttempted && any('transactionHash')), 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  check(!attempt.submitCapabilityEntered || (attempt.signedIdentityPersisted && any('transactionHash')), 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  check(!attempt.submitAttempted || attempt.submitCapabilityEntered, 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  check(!records.length || attempt.signerLoadAttempted, 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  for (let index = 0; index < records.length - 1; index++) check(records[index].status === 'CONFIRMED_K2'
    && records[index].receipt && records[index].transactionHash, 'FUNDING_ATTEMPT_RECORD_ORDER_MISMATCH');
}
function fundingBinding(context, options) {
  return { caseId: context.profile.caseId, campaignId: options.campaignId, profileSha256: context.profileSha256,
    accountsSha256: context.accountsSha256, deploymentSource: SOURCE, helperSha: options.helperSha,
    deployer: context.accounts.deployer, segmentSize: options.segmentSize, stage: 'FUNDING', chainId: '11155111' };
}
function fundingBindingCheck(value, context, options) {
  for (const [key, expected] of Object.entries(fundingBinding(context, options)))
    check(value?.[key] === expected, 'FUNDING_CAMPAIGN_BINDING_MISMATCH');
}
function fundingRange(from, to, size) {
  check([2, 3, 6].includes(size) && Number.isInteger(from) && from >= 0 && from < 6
    && to === Math.min(6, (Math.floor(from / size) + 1) * size), 'INVALID_FUNDING_SEGMENT_RANGE');
}
function fundingInputs(options) {
  const own = { ...options, profileBytes: copyPublicJsonBytes(options.profileBytes), accountsBytes: copyPublicJsonBytes(options.accountsBytes) };
  if (options.authorityBytes !== undefined) own.authorityBytes = copyPublicJsonBytes(options.authorityBytes);
  const context = validateCaseProfile(own);
  stageBudget(context, 'FUNDING'); stageBudget(context, 'BOOTSTRAP');
  check(typeof own.campaignId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(own.campaignId)
    && typeof own.helperSha === 'string' && /^[0-9a-f]{40,64}$/.test(own.helperSha)
    && [2, 3, 6].includes(own.segmentSize), 'INVALID_FUNDING_CAMPAIGN_BINDING');
  check(own.store && typeof own.store.readHistory === 'function' && typeof own.store.claim === 'function', 'CONTINUATION_STORE_REQUIRED');
  own.store = Object.freeze({ readHistory: own.store.readHistory.bind(own.store), claim: own.store.claim.bind(own.store),
    r2: own.store.r2, recoverBeforeCapability: own.store.recoverBeforeCapability?.bind(own.store) });
  if (own.confirmationOptions !== undefined) own.confirmationOptions = freeze(clone(own.confirmationOptions));
  return { own, context };
}
function fundingAuthority(context, options, bytes, digest) {
  const authority = parsePublicJson(approved(bytes, digest, 'AUTHORITY_SHA_MISMATCH'));
  const inventory = isInventory(authority);
  if (inventory) check(options.segmentSize === 2, 'OFFLINE_SCHEDULE_ONLY');
  const version2 = authority.format === 'dao-budget-sc10-funding-segment-authority-v2';
  const version3 = authority.format === 'dao-budget-sc10-funding-segment-authority-v3';
  const version4 = authority.format === 'dao-budget-sc10-funding-segment-authority-v4';
  const hasDeadline = version2 || version4 || (version3 && Object.hasOwn(authority, 'deadlineAdmission'));
  keys(authority, ['format', ...(hasDeadline ? ['deadlineAdmission'] : []), ...(version4 ? ['remainingPathBudget'] : []),
    ...FUNDING_BINDING_KEYS.filter(key => !['deployer', 'chainId'].includes(key)),
    ...(inventory && authority.review ? ['review'] : []),
    'owner', 'sessionId', 'createdAt', 'expiresAt', ...(inventory ? [] : ['maxAgeSeconds']), 'feeCapWei', 'fundingOutflowCapWei',
    'totalBudgetWei', 'anchor', 'custodyExclusiveUse', 'backup', ...FUNDING_RANGE_KEYS.filter(key => key !== 'authoritySha256')],
  'INVALID_FUNDING_SEGMENT_AUTHORITY_SCHEMA');
  const binding = fundingBinding(context, options);
  for (const key of FUNDING_BINDING_KEYS.filter(key => !['deployer', 'chainId'].includes(key)))
    check(authority[key] === binding[key], 'AUTHORITY_BINDING_MISMATCH');
  check((inventory || version2 || version3 || version4 || authority.format === 'dao-budget-sc10-funding-segment-authority-v1') && authority.owner === context.profile.owner
    && typeof authority.sessionId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(authority.sessionId)
    && authority.feeCapWei === context.profile.policy.feeCapWei
    && authority.fundingOutflowCapWei === context.profile.fundingOutflowCapWei
    && authority.totalBudgetWei === context.profile.totalBudgetWei && authority.custodyExclusiveUse === 'CONFIRMED_BY_OWNER'
    && authority.backup === 'CONFIRMED_BY_OWNER' && hash(authority.historySha256) && hash(authority.prefixProofSha256),
  'AUTHORITY_BINDING_MISMATCH');
  authorityTime(context, authority);
  if (hasDeadline) deadlinePolicy(authority.deadlineAdmission);
  keys(authority.anchor, ['number', 'hash'], 'INVALID_AUTHORITY_ANCHOR'); uint(authority.anchor.number);
  check(/^0x[0-9a-fA-F]{64}$/.test(authority.anchor.hash), 'INVALID_AUTHORITY_ANCHOR');
  fundingRange(authority.fromPrefix, authority.toPrefix, options.segmentSize);
  if (version4) {
    check(options.segmentSize === 2, 'INVALID_FUNDING_SEGMENT_RANGE');
    check(authority.deadlineAdmission.beforeClaimMs === 300000 && authority.deadlineAdmission.beforePrivateMs === 240000
      && authority.deadlineAdmission.beforeSignMs === 120000 && authority.deadlineAdmission.beforeDispatchMs === 30000,
    'INVALID_DEADLINE_ADMISSION');
    validateFundingBudget(authority.remainingPathBudget, authority.fromPrefix, authority.toPrefix);
  }
  return freeze(authority);
}
function fundingRecord(context, record, index) {
  const operation = context.profile.funding[index];
  check(operation && record?.operationId === operation.id
    && ['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status), 'INVALID_JOURNAL_RECORD');
  keys(record, ['operationId', 'status', 'unsigned', 'signAttempted', ...(record.transactionHash !== undefined ? ['transactionHash'] : []),
    ...(record.receipt !== undefined ? ['receipt'] : [])], 'INVALID_FUNDING_RECORD_SCHEMA');
  check(typeof record.signAttempted === 'boolean', 'INVALID_FUNDING_RECORD_SCHEMA');
  keys(record.unsigned, ['from', 'to', 'data', 'valueWei', 'nonce', 'gasLimit', 'gasPriceWei'], 'INVALID_UNSIGNED_RECORD');
  const price = uint(record.unsigned.gasPriceWei);
  check(price > 0n && price <= uint(context.profile.policy.feeCapWei)
    && JSON.stringify(record.unsigned) === JSON.stringify(unsignedRecord(operation, price)), 'JOURNAL_UNSIGNED_MISMATCH');
  if (!record.transactionHash) check(record.status === 'AWAITING_SIGNER' && !record.receipt, 'UNSIGNED_JOURNAL_GAP');
  else check(/^0x[0-9a-f]{64}$/.test(record.transactionHash) && record.signAttempted
    && record.status !== 'AWAITING_SIGNER', 'INVALID_TRANSACTION_HASH');
  if (record.receipt !== undefined) publicFundingReceipt(record.receipt);
  return operation;
}
function fundingAggregate(context, initialBalancesWei, records) {
  return { format: 'dao-budget-sc10-funding-campaign-proof-v1', stage: 'FUNDING', caseId: context.profile.caseId,
    profileSha256: context.profileSha256, accountsSha256: context.accountsSha256, initialBalancesWei, records };
}
const fundingProofSha = (context, options, records, initialBalancesWei) => sha256(JSON.stringify({
  ...fundingBinding(context, options), records, initialBalancesWei }));
function fundingAccounting(context, aggregate, prefix) {
  const { profile } = context, cap = uint(profile.policy.feeCapWei), balances = expectedBalances(context, aggregate, prefix);
  const actualFee = record => quantity(record.receipt.gasUsed) * quantity(record.receipt.effectiveGasPrice);
  const fundingOutflow = aggregate.records.slice(0, prefix).reduce((sum, record, i) =>
    sum + uint(profile.funding[i].valueWei) + actualFee(record), 0n);
  const futureOutflow = profile.funding.slice(prefix).reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * cap, 0n);
  check(fundingOutflow + futureOutflow <= uint(profile.fundingOutflowCapWei), 'FUNDING_OUTFLOW_CAP_EXCEEDED');
  check(fundingOutflow + futureOutflow + uint(profile.reserveAfterFundingWei) <= uint(profile.totalBudgetWei), 'TOTAL_BUDGET_EXCEEDED');
  const spentWei = {}, remainingReserveWei = {};
  for (const role of ROLES) {
    const all = [...profile.funding, ...profile.bootstrap, ...profile.demo].filter(op => op.role === role);
    const allocation = all.reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * cap, 0n);
    const gas = all.reduce((sum, op) => sum + uint(op.gasLimit) * cap, 0n), buffer = (gas + 19n) / 20n;
    const spent = aggregate.records.slice(0, prefix).reduce((sum, record, i) => sum
      + (profile.funding[i].role === role ? uint(profile.funding[i].valueWei) + actualFee(record) : 0n), 0n);
    const remaining = [...profile.funding.slice(prefix), ...profile.bootstrap, ...profile.demo].filter(op => op.role === role)
      .reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * cap, 0n);
    check(spent + remaining <= allocation, 'SENDER_ALLOCATION_EXCEEDED');
    // An actor not funded yet has its allocation retained in the deployer's remaining outflow.
    const incoming = profile.funding.slice(prefix).filter(op => op.recipientRole === role)
      .reduce((sum, op) => sum + uint(op.valueWei), 0n);
    check(balances[role] + incoming >= remaining + buffer, 'INSUFFICIENT_PRESERVED_RESERVE');
    spentWei[role] = String(spent); remainingReserveWei[role] = String(remaining + buffer);
  }
  return { fundingOutflowWei: String(fundingOutflow), remainingFundingOutflowWei: String(futureOutflow), spentWei, remainingReserveWei };
}
function fundingHistoryEntry(entry) {
  const journalBytes = copyPublicJsonBytes(entry.journalBytes), attemptBytes = copyPublicJsonBytes(entry.attemptBytes);
  return { claim: clone(entry.claim), claimSha256: entry.claimSha256, seal: clone(entry.seal),
    journalBytes, journalSha256: entry.journalSha256, journal: parsePublicJson(journalBytes),
    attemptBytes, attemptSha256: entry.attemptSha256, attempt: parsePublicJson(attemptBytes) };
}
async function ownedFundingHistory(store, recovered) {
  const history = recovered?.history ?? await store.readHistory(); check(Array.isArray(history), 'INVALID_CAMPAIGN_HISTORY');
  return history.map(fundingHistoryEntry);
}
function fundingAttempt(entry, context, options) {
  const { attempt, journal, claim, seal } = entry;
  fundingCapabilityConsistency(attempt, journal.records);
  fundingBindingCheck(attempt, context, options);
  keys(attempt, ['format', ...FUNDING_BINDING_KEYS, 'authoritySha256', 'ordinal', 'claimSha256', 'phase', ...FUNDING_FLAGS,
    ...(attempt.format === 'dao-budget-sc10-case-failure-v1' ? ['errorCode', 'canSign', 'canSend', 'canResume'] : [])],
  'INVALID_FUNDING_ATTEMPT_SCHEMA');
  check(['dao-budget-sc10-case-attempt-v1', 'dao-budget-sc10-case-failure-v1'].includes(attempt.format)
    && attempt.authoritySha256 === claim.authoritySha256 && attempt.ordinal === claim.ordinal
    && attempt.claimSha256 === entry.claimSha256 && typeof attempt.phase === 'string'
    && FUNDING_FLAGS.every(key => typeof attempt[key] === 'boolean')
    && attempt.attemptReservationAttempted && attempt.attemptPopulated && attempt.publicRpcAttempted
    && attempt.journalReservationAttempted && attempt.journalPopulated, 'FUNDING_ATTEMPT_BINDING_MISMATCH');
  check(hash(entry.attemptSha256) && sha256(entry.attemptBytes) === entry.attemptSha256
    && seal.attemptSha256 === entry.attemptSha256, 'FUNDING_ATTEMPT_SHA_MISMATCH');
  if (attempt.format === 'dao-budget-sc10-case-failure-v1') check(attempt.canSign === false && attempt.canSend === false
    && attempt.canResume === false && typeof attempt.errorCode === 'string', 'INVALID_FUNDING_ATTEMPT_SCHEMA');
  if (journal.status !== 'FAIL_STOP') check(attempt.format === 'dao-budget-sc10-case-attempt-v1'
    && attempt.phase === 'COMPLETE', 'FUNDING_ATTEMPT_NOT_COMPLETE');
  if (journal.failure !== undefined) check(JSON.stringify(journal.failure) === JSON.stringify(attempt), 'FUNDING_FAILURE_ATTEMPT_MISMATCH');
  for (const record of journal.records) {
    if (record.signAttempted) check(attempt.signerLoadAttempted && attempt.signCapabilityEntered && attempt.signAttempted, 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
    if (record.transactionHash) check(attempt.signedIdentityPersisted, 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
    if (['SUBMITTED', 'CONFIRMED_K2'].includes(record.status)) check(attempt.submitCapabilityEntered && attempt.submitAttempted, 'FUNDING_ATTEMPT_CAPABILITY_MISMATCH');
  }
}
function fundingRetainedShape(entry) {
  const { claim, seal, journal } = entry;
  check(Number.isSafeInteger(claim.ordinal) && claim.ordinal >= 0 && seal.ordinal === claim.ordinal && journal.ordinal === claim.ordinal
    && FUNDING_RANGE_KEYS.filter(key => !['fromPrefix', 'toPrefix'].includes(key)).every(key => hash(claim[key]))
    && hash(journal.authoritySha256) && hash(journal.historySha256) && hash(journal.prefixProofSha256)
    && typeof journal.authorityRaw === 'string' && Array.isArray(journal.records), 'INVALID_FUNDING_RETAINED_SCHEMA');
  fundingRange(claim.fromPrefix, claim.toPrefix, claim.segmentSize);
  for (const key of FUNDING_RANGE_KEYS) check(journal[key] === claim[key], 'SEGMENT_CLAIM_BINDING_MISMATCH');
  keys(claim, ['format', ...FUNDING_BINDING_KEYS, 'ordinal', ...FUNDING_RANGE_KEYS, 'directoryIdentity', 'fileIdentity'], 'INVALID_FUNDING_CLAIM_SCHEMA');
  keys(seal, ['format', ...FUNDING_BINDING_KEYS, 'ordinal', 'claimSha256', 'journalSha256', 'attemptSha256',
    'claimIdentity', 'journalIdentity', 'attemptIdentity', 'directoryIdentity', 'fileIdentity'], 'INVALID_FUNDING_SEAL_SCHEMA');
  keys(journal, ['format', ...FUNDING_BINDING_KEYS, 'confirmations', 'ordinal', 'claimSha256', 'authorityRaw', 'authoritySha256',
    'historySha256', 'prefixProofSha256', 'fromPrefix', 'toPrefix', 'initialBalancesWei', 'records', 'status',
    ...(isInventory(parsePublicJson(journal.authorityRaw)) ? ['permits', ...(journal.aborts ? ['aborts'] : [])] : []),
    ...(journal.failure !== undefined ? ['failure'] : [])], 'INVALID_FUNDING_JOURNAL_SCHEMA');
  const identity = value => typeof value === 'string' && /^\d+:\d+$/.test(value);
  check(['directoryIdentity', 'fileIdentity'].every(key => identity(claim[key]))
    && ['claimIdentity', 'journalIdentity', 'attemptIdentity', 'directoryIdentity', 'fileIdentity'].every(key => identity(seal[key]))
    && seal.claimIdentity === claim.fileIdentity && seal.directoryIdentity === claim.directoryIdentity, 'FUNDING_SEAL_IDENTITY_MISMATCH');
}
const isConfirmed = record => record.status === 'CONFIRMED_K2' && record.transactionHash && record.receipt;
async function fundingCampaignProof(options, context, history, activeRecords = [], verifiedSignatures = new Set(), currentState = true, baseline, admitted, sessions = new Set(), insideObservation = false) {
  const rpc = checkedRpc(options.rpc), records = [], anchors = [];
  // The r2 observation already checked chain/genesis and has an admitted K2
  // prefix. Its actor pass includes both CREATE tags. Cold/tail paths stay full.
  if (!history.length && !insideObservation) {
    check(quantity(await rpc('eth_chainId')) === 11155111n, 'WRONG_CHAIN');
    check(same((await rpc('eth_getBlockByNumber', ['0x0', false]))?.hash, SEPOLIA.genesisHash), 'WRONG_GENESIS');
  }
  if (currentState && !insideObservation) await emptyCreations(rpc, context);
  let initialBalancesWei = baseline;
  for (const [ordinal, entry] of history.entries()) {
    const { claim, seal, journal } = entry;
    fundingRetainedShape(entry);
    for (const value of [claim, seal, journal]) fundingBindingCheck(value, context, options);
    check(claim.format === 'dao-budget-sc10-funding-segment-claim-v1' && seal.format === 'dao-budget-sc10-funding-segment-seal-v1'
      && claim.ordinal === ordinal && seal.ordinal === ordinal && journal.ordinal === ordinal
      && sha256(JSON.stringify(claim) + '\n') === entry.claimSha256 && seal.claimSha256 === entry.claimSha256
      && sha256(entry.journalBytes) === entry.journalSha256 && seal.journalSha256 === entry.journalSha256
      && journal.claimSha256 === entry.claimSha256, 'SEGMENT_SEAL_BINDING_MISMATCH');
    fundingRange(claim.fromPrefix, claim.toPrefix, options.segmentSize);
    check(claim.fromPrefix === records.length && claim.historySha256 === segmentHistorySha(history.slice(0, ordinal)), 'SEGMENT_HISTORY_GAP');
    check(journal.format === 'dao-budget-sc10-funding-segment-journal-v1' && journal.confirmations === '2'
      && Array.isArray(journal.records) && ['SEGMENT_K2', 'FUNDING_K2', 'FAIL_STOP'].includes(journal.status), 'INVALID_SEGMENT_JOURNAL');
    for (const key of FUNDING_RANGE_KEYS) check(journal[key] === claim[key], 'SEGMENT_CLAIM_BINDING_MISMATCH');
    const authority = fundingAuthority(context, options, journal.authorityRaw, journal.authoritySha256);
    if (authority.format === directFormat || (options.schedule && freshCase(context.profile.caseId))) {
      check(authority.format === directFormat && options.schedule === bounded, 'MIXED_AUTHORITY');
      checkOperatorPin(authority, options);
    }
    retainSession(sessions, authority);
    verifyPermits(authority, journal);
    for (const key of FUNDING_RANGE_KEYS.filter(key => key !== 'authoritySha256'))
      check(authority[key] === claim[key], 'SEGMENT_AUTHORITY_BINDING_MISMATCH');
    fundingAttempt(entry, context, options);
    keys(journal.initialBalancesWei, ROLES, 'INVALID_INITIAL_BALANCES');
    for (const role of ROLES) {
      uint(journal.initialBalancesWei[role]);
      if (role !== 'deployer') check(journal.initialBalancesWei[role] === context.profile.initialBalancesWei[role], 'INITIAL_BALANCE_BINDING_MISMATCH');
    }
    initialBalancesWei ??= journal.initialBalancesWei;
    check(JSON.stringify(journal.initialBalancesWei) === JSON.stringify(initialBalancesWei), 'FUNDING_BASELINE_MISMATCH');
    check(claim.prefixProofSha256 === fundingProofSha(context, options, records, initialBalancesWei), 'PREFIX_PROOF_MISMATCH');
    check(journal.records.length <= claim.toPrefix - claim.fromPrefix, 'EXTRA_SEGMENT_RECORDS');
    if (journal.status !== 'FAIL_STOP') check(journal.records.length === claim.toPrefix - claim.fromPrefix
      && journal.status === (claim.toPrefix === 6 ? 'FUNDING_K2' : 'SEGMENT_K2'), 'SEGMENT_BOUNDARY_MISMATCH');
    anchors.push(authority.anchor); await chainGate(rpc, authority.anchor);
    if (ordinal === 0) check(quantity(await rpc('eth_getBalance', [context.accounts.deployer, toQuantity(uint(authority.anchor.number))]))
      === uint(initialBalancesWei.deployer), 'ANCHORED_DEPLOYER_BALANCE_DRIFT');
    // The r2 frame follows full predecessor admission. Parallelize only
    // sealed rows in this pass; the independent aggregate pass below stays.
    if ((admitted || insideObservation) && journal.status !== 'FAIL_STOP' && journal.records.every(isConfirmed)) {
      const start = records.length;
      await reobservePrefix(rpc, journal.records, (record, i) => fundingRecord(context, record, start + i), verifiedSignatures);
      records.push(...journal.records);
      continue;
    }
    for (const [localIndex, record] of journal.records.entries()) {
      const operation = fundingRecord(context, record, records.length);
      if (!record.transactionHash) {
        check(ordinal === history.length - 1 && localIndex === journal.records.length - 1 && !activeRecords.length, 'JOURNAL_PREFIX_GAP');
        return fundingTailProof('SIGNING_UNKNOWN_HOLD', context, options, rpc, records, record, initialBalancesWei, verifiedSignatures);
      }
      const observed = await receiptProof(rpc, record, operation, verifiedSignatures);
      if (observed.state !== 'K2') {
        check(ordinal === history.length - 1 && localIndex === journal.records.length - 1 && !activeRecords.length, 'JOURNAL_PREFIX_GAP');
        return fundingTailProof(observed.state === 'UNKNOWN' ? 'SIGNED_SUBMISSION_UNKNOWN_HOLD'
          : observed.state === 'PENDING' ? 'PENDING_HOLD' : 'INCLUDED_NOT_K2_HOLD',
        context, options, rpc, records, { ...record, ...(observed.receipt ? { receipt: observed.receipt } : {}) }, initialBalancesWei, verifiedSignatures);
      }
      publicFundingReceipt(observed.receipt);
      records.push({ ...record, status: 'CONFIRMED_K2', receipt: observed.receipt });
    }
  }
  if (!initialBalancesWei) initialBalancesWei = await actors(rpc, context, 'FUNDING', 0, null, { initial: true });
  for (const record of activeRecords) {
    fundingRecord(context, record, records.length);
    check(record.status === 'CONFIRMED_K2' && record.receipt && record.transactionHash, 'ACTIVE_PREFIX_NOT_K2');
    records.push(clone(record));
  }
  const aggregate = fundingAggregate(context, initialBalancesWei, records);
  await reobservePrefix(rpc, records, (record, index) => fundingRecord(context, record, index), verifiedSignatures);
  const accounting = fundingAccounting(context, aggregate, records.length);
  const balancesWei = currentState ? await actors(rpc, context, 'FUNDING', records.length, aggregate, { overlapCreates: insideObservation })
    : Object.fromEntries(Object.entries(expectedBalances(context, aggregate, records.length)).map(([role, value]) => [role, String(value)]));
  for (const anchor of anchors) await chainGate(rpc, anchor);
  return { status: records.length === 6 ? 'COMPLETE_K2' : 'PREFIX_K2_REVIEWABLE', confirmedPrefix: records.length, records,
    initialBalancesWei, prefixProofSha256: fundingProofSha(context, options, records, initialBalancesWei),
    proof: { balancesWei, accounting }, aggregate, anchors };
}
async function fundingTailProof(status, context, options, rpc, records, tail, initialBalancesWei, verifiedSignatures) {
  const aggregate = fundingAggregate(context, initialBalancesWei, [...records, tail]);
  await reobservePrefix(rpc, records, (record, index) => fundingRecord(context, record, index), verifiedSignatures);
  const accounting = fundingAccounting(context, aggregate, records.length);
  const proof = { accounting };
  if (['SIGNING_UNKNOWN_HOLD', 'SIGNED_SUBMISSION_UNKNOWN_HOLD'].includes(status))
    proof.actorObservations = await unknownActorProof(rpc, context, aggregate, records.length);
  else proof.balancesWei = await actors(rpc, context, 'FUNDING', records.length + (status === 'INCLUDED_NOT_K2_HOLD' ? 1 : 0),
    aggregate, { pendingRecord: status === 'PENDING_HOLD' });
  return { status, confirmedPrefix: records.length, records: [...records, tail], initialBalancesWei,
    prefixProofSha256: fundingProofSha(context, options, records, initialBalancesWei), proof };
}
function fundingBundle(context, options, history, proof) {
  return { format: 'dao-budget-sc10-funding-campaign-evidence-v1', ...fundingBinding(context, options), confirmations: '2',
    status: 'COMPLETE_K2', historySha256: segmentHistorySha(history), prefixProofSha256: proof.prefixProofSha256,
    history: history.map(entry => ({ claim: clone(entry.claim), claimSha256: entry.claimSha256,
      journalRaw: entry.journalBytes.toString('utf8'), journalSha256: entry.journalSha256,
      attemptRaw: entry.attemptBytes.toString('utf8'), attemptSha256: entry.attemptSha256, seal: clone(entry.seal) })) };
}
function publicFundingReceipt(receipt) {
  const allowed = ['transactionHash', 'transactionIndex', 'blockHash', 'blockNumber', 'from', 'to', 'cumulativeGasUsed', 'gasUsed',
    'contractAddress', 'logs', 'logsBloom', 'status', 'effectiveGasPrice', 'type', 'root', 'blobGasUsed', 'blobGasPrice', 'blockTimestamp'];
  check(receipt && typeof receipt === 'object' && !Array.isArray(receipt)
    && Object.keys(receipt).every(key => allowed.includes(key)), 'INVALID_FUNDING_PUBLIC_RECEIPT');
  for (const [key, value] of Object.entries(receipt)) {
    if (key === 'logs') {
      check(Array.isArray(value), 'INVALID_FUNDING_PUBLIC_RECEIPT');
      // Protocol-native transfer events can appear even for empty-code recipients.
      // Preserve canonical receipt data; never infer native credit from a log.
      for (const log of value) {
        keys(log, ['address', 'topics', 'data', 'blockNumber', 'transactionHash', 'transactionIndex', 'blockHash',
          'logIndex', 'removed', ...(log?.blockTimestamp !== undefined ? ['blockTimestamp'] : [])], 'INVALID_FUNDING_PUBLIC_LOG');
        check(typeof log.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(log.address)
          && Array.isArray(log.topics) && log.topics.length <= 4 && log.topics.every(topic => typeof topic === 'string' && /^0x[0-9a-fA-F]{64}$/.test(topic))
          && typeof log.data === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(log.data)
          && log.removed === false && same(log.transactionHash, receipt.transactionHash)
          && same(log.blockHash, receipt.blockHash)
          && quantity(log.blockNumber) === quantity(receipt.blockNumber)
          && quantity(log.transactionIndex) === quantity(receipt.transactionIndex), 'INVALID_FUNDING_PUBLIC_LOG');
        quantity(log.logIndex);
        if (log.blockTimestamp !== undefined) quantity(log.blockTimestamp);
      }
    } else if (key === 'blockTimestamp') {
      if (typeof value === 'number') check(Number.isSafeInteger(value) && value >= 0, 'INVALID_FUNDING_PUBLIC_RECEIPT');
      else quantity(value);
    } else check(value === null || (typeof value === 'string' && /^0x[0-9a-fA-F]*$/.test(value)), 'INVALID_FUNDING_PUBLIC_RECEIPT');
  }
}
/** Exact-byte public export/intake validation, never a chain proof or authority. */
export function copyFundingCampaignEvidenceBytes(bytes) {
  const own = copyPublicJsonBytes(bytes), bundle = parsePublicJson(own);
  keys(bundle, ['format', ...FUNDING_BINDING_KEYS, 'confirmations', 'status', 'historySha256', 'prefixProofSha256', 'history'],
    'INVALID_FUNDING_EVIDENCE_SCHEMA');
  check(bundle.format === 'dao-budget-sc10-funding-campaign-evidence-v1' && bundle.status === 'COMPLETE_K2'
    && bundle.stage === 'FUNDING' && bundle.chainId === '11155111' && bundle.confirmations === '2'
    && [2, 3, 6].includes(bundle.segmentSize) && hash(bundle.historySha256) && hash(bundle.prefixProofSha256)
    && ['caseId', 'campaignId'].every(key => typeof bundle[key] === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(bundle[key]))
    && ['profileSha256', 'accountsSha256'].every(key => hash(bundle[key])) && bundle.deploymentSource === SOURCE
    && typeof bundle.helperSha === 'string' && /^[0-9a-f]{40,64}$/.test(bundle.helperSha)
    && typeof bundle.deployer === 'string' && /^0x[0-9a-fA-F]{40}$/.test(bundle.deployer)
    && Array.isArray(bundle.history) && bundle.history.length > 0, 'INVALID_FUNDING_EVIDENCE_SCHEMA');
  // Structural checking uses the public profile bindings only; chain/profile acceptance is separate.
  let prefix = 0; const operationIds = new Set(), sessions = new Set();
  const history = bundle.history.map((entry, prefixOrdinal) => {
    keys(entry, ['claim', 'claimSha256', 'journalRaw', 'journalSha256', 'attemptRaw', 'attemptSha256', 'seal'], 'INVALID_FUNDING_EVIDENCE_ENTRY');
    check(typeof entry.journalRaw === 'string' && typeof entry.attemptRaw === 'string', 'INVALID_FUNDING_EVIDENCE_ENTRY');
    const retained = fundingHistoryEntry({ ...entry, journalBytes: entry.journalRaw, attemptBytes: entry.attemptRaw });
    fundingRetainedShape(retained);
    const { claim, seal, journal, attempt } = retained;
    for (const value of [claim, seal, journal, attempt]) for (const key of FUNDING_BINDING_KEYS)
      check(value[key] === bundle[key], 'FUNDING_CAMPAIGN_BINDING_MISMATCH');
    check(hash(entry.claimSha256) && sha256(JSON.stringify(claim) + '\n') === entry.claimSha256
      && hash(entry.journalSha256) && sha256(retained.journalBytes) === entry.journalSha256
      && hash(entry.attemptSha256) && sha256(retained.attemptBytes) === entry.attemptSha256
      && seal.claimSha256 === entry.claimSha256 && seal.journalSha256 === entry.journalSha256
      && seal.attemptSha256 === entry.attemptSha256, 'SEGMENT_SEAL_BINDING_MISMATCH');
    check(claim.format === 'dao-budget-sc10-funding-segment-claim-v1'
      && seal.format === 'dao-budget-sc10-funding-segment-seal-v1'
      && journal.format === 'dao-budget-sc10-funding-segment-journal-v1'
      && ['SEGMENT_K2', 'FUNDING_K2', 'FAIL_STOP'].includes(journal.status) && journal.confirmations === '2'
      && Array.isArray(journal.records), 'INVALID_FUNDING_EVIDENCE_ENTRY');
    keys(attempt, ['format', ...FUNDING_BINDING_KEYS, 'authoritySha256', 'ordinal', 'claimSha256', 'phase', ...FUNDING_FLAGS,
      ...(attempt.format === 'dao-budget-sc10-case-failure-v1' ? ['errorCode', 'canSign', 'canSend', 'canResume'] : [])], 'INVALID_FUNDING_ATTEMPT_SCHEMA');
    check(['dao-budget-sc10-case-attempt-v1', 'dao-budget-sc10-case-failure-v1'].includes(attempt.format)
      && FUNDING_FLAGS.every(key => typeof attempt[key] === 'boolean') && typeof attempt.phase === 'string'
      && /^[A-Z_]{1,64}$/.test(attempt.phase) && hash(attempt.authoritySha256) && hash(attempt.claimSha256), 'INVALID_FUNDING_ATTEMPT_SCHEMA');
    if (attempt.errorCode !== undefined) check(typeof attempt.errorCode === 'string' && /^[A-Z0-9_]{1,128}$/.test(attempt.errorCode)
      && attempt.canSign === false && attempt.canSend === false && attempt.canResume === false, 'INVALID_FUNDING_ATTEMPT_SCHEMA');
    if (journal.failure !== undefined) check(JSON.stringify(journal.failure) === JSON.stringify(attempt), 'FUNDING_FAILURE_ATTEMPT_MISMATCH');
    const authority = parsePublicJson(journal.authorityRaw);
    const age = authorityLifetimeSeconds(authority.format);
    const context = { profile: { format: age === 480 || isInventory(authority) ? PROFILE_TTL480 : PROFILE_TTL300,
      caseId: bundle.caseId, owner: authority.owner, policy: { feeCapWei: authority.feeCapWei, ttlSeconds: age },
      fundingOutflowCapWei: authority.fundingOutflowCapWei, totalBudgetWei: authority.totalBudgetWei },
      profileSha256: bundle.profileSha256, accountsSha256: bundle.accountsSha256, accounts: { deployer: bundle.deployer } };
    check(typeof authority.owner === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(authority.owner), 'INVALID_FUNDING_EVIDENCE_AUTHORITY');
    for (const key of ['feeCapWei', 'fundingOutflowCapWei', 'totalBudgetWei']) uint(authority[key]);
    const grant = fundingAuthority(context, bundle, journal.authorityRaw, journal.authoritySha256);
    retainSession(sessions, grant);
    verifyPermits(grant, journal);
    for (const key of FUNDING_RANGE_KEYS.filter(key => key !== 'authoritySha256'))
      check(grant[key] === claim[key], 'SEGMENT_AUTHORITY_BINDING_MISMATCH');
    fundingAttempt(retained, context, bundle);
    check(claim.ordinal === prefixOrdinal && claim.fromPrefix === prefix
      && claim.historySha256 === segmentHistorySha(bundle.history.slice(0, prefixOrdinal)), 'SEGMENT_HISTORY_GAP');
    check(journal.records.length <= claim.toPrefix - claim.fromPrefix
      && (journal.status === 'FAIL_STOP' || (journal.records.length === claim.toPrefix - claim.fromPrefix
        && journal.status === (claim.toPrefix === 6 ? 'FUNDING_K2' : 'SEGMENT_K2'))), 'SEGMENT_BOUNDARY_MISMATCH');
    keys(journal.initialBalancesWei, ROLES, 'INVALID_INITIAL_BALANCES');
    for (const value of Object.values(journal.initialBalancesWei)) uint(value);
    for (const record of journal.records) {
      keys(record, ['operationId', 'status', 'unsigned', 'signAttempted', ...(record.transactionHash !== undefined ? ['transactionHash'] : []),
        ...(record.receipt !== undefined ? ['receipt'] : [])], 'INVALID_FUNDING_RECORD_SCHEMA');
      check(typeof record.operationId === 'string' && record.operationId.length <= 100
        && ['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED', 'CONFIRMED_K2'].includes(record.status)
        && typeof record.signAttempted === 'boolean', 'INVALID_FUNDING_RECORD_SCHEMA');
      check(!operationIds.has(record.operationId) && record.transactionHash && record.signAttempted, 'FUNDING_EVIDENCE_PREFIX_GAP');
      operationIds.add(record.operationId); prefix++;
      keys(record.unsigned, ['from', 'to', 'data', 'valueWei', 'nonce', 'gasLimit', 'gasPriceWei'], 'INVALID_UNSIGNED_RECORD');
      check(['from', 'to'].every(key => typeof record.unsigned[key] === 'string' && /^0x[0-9a-fA-F]{40}$/.test(record.unsigned[key]))
        && record.unsigned.data === '0x', 'INVALID_UNSIGNED_RECORD');
      for (const key of ['valueWei', 'nonce', 'gasLimit', 'gasPriceWei']) uint(record.unsigned[key]);
      if (record.transactionHash !== undefined) check(/^0x[0-9a-f]{64}$/.test(record.transactionHash), 'INVALID_TRANSACTION_HASH');
      if (record.receipt !== undefined) publicFundingReceipt(record.receipt);
    }
    return retained;
  });
  check(segmentHistorySha(history) === bundle.historySha256, 'HISTORY_SHA_MISMATCH');
  check(prefix === 6, 'FUNDING_PREREQUISITE_NOT_COMPLETE');
  return own;
}
function retainedFundingEntry(entry) {
  return fundingHistoryEntry({ ...entry, journalBytes: entry.journalRaw, attemptBytes: entry.attemptRaw });
}
async function fundingPrerequisite(options, context, bytes, digest, rpc, currentState, verifiedSignatures = new Set(), admitted, sessions) {
  const own = admitted ? bytes : copyPublicJsonBytes(bytes);
  const value = admitted ? admitted.funding : parsePublicJson(own);
  if (options.schedule && freshCase(context.profile.caseId))
    check(value.format === 'dao-budget-sc10-funding-campaign-evidence-v1' && value.helperSha === options.helperSha
      && value.campaignId === `direct-funding-${context.profile.caseId}`, 'BOUNDED_FUNDING_BINDING');
  if (value.format === 'dao-budget-sc10-funding-campaign-evidence-v1') {
    if (value.campaignId?.startsWith('synthetic-tx-')) check(options.schedule === bounded, 'OFFLINE_SCHEDULE_ONLY');
    if (!admitted) {
      approved(own, digest, 'PREREQUISITE_JOURNAL_SHA_MISMATCH');
      copyFundingCampaignEvidenceBytes(own);
    }
    const fundingOptions = { ...options, rpc, campaignId: value.campaignId, helperSha: value.helperSha, segmentSize: value.segmentSize };
    fundingBindingCheck(value, context, fundingOptions);
    const history = admitted?.history ?? value.history.map(retainedFundingEntry);
    const result = await fundingCampaignProof(fundingOptions, context, history, [], verifiedSignatures, currentState, undefined, admitted, sessions);
    check(result.status === 'COMPLETE_K2' && result.confirmedPrefix === 6 && result.prefixProofSha256 === value.prefixProofSha256,
      'FUNDING_PREREQUISITE_NOT_COMPLETE');
    return result;
  }
  if (currentState) {
    check(value.status === 'FUNDED_K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
    const result = await reconcileCaseStage({ ...options, stage: 'FUNDING', journalBytes: own, approvedJournalSha256: digest, rpc });
    check(result.status === 'COMPLETE_K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
    return { ...result, aggregate: value, anchors: [parsePublicJson(value.authorityRaw).anchor] };
  }
  approved(own, digest, 'PREREQUISITE_JOURNAL_SHA_MISMATCH');
  binding(context, 'FUNDING', value);
  check(value.status === 'FUNDED_K2' && value.records.length === 6, 'FUNDING_PREREQUISITE_NOT_COMPLETE');
  const anchor = parsePublicJson(value.authorityRaw).anchor; await chainGate(rpc, anchor);
  for (const [index, operation] of context.profile.funding.entries()) {
    const record = value.records[index];
    check(record.operationId === operation.id && record.status === 'CONFIRMED_K2', 'INVALID_FUNDING_PREREQUISITE');
    keys(record.unsigned, ['from', 'to', 'data', 'valueWei', 'nonce', 'gasLimit', 'gasPriceWei'], 'INVALID_UNSIGNED_RECORD');
    const price = uint(record.unsigned.gasPriceWei);
    check(price > 0n && price <= uint(context.profile.policy.feeCapWei)
      && JSON.stringify(record.unsigned) === JSON.stringify(unsignedRecord(operation, price)), 'INVALID_FUNDING_PREREQUISITE');
    check(/^0x[0-9a-f]{64}$/.test(record.transactionHash)
      && (await receiptProof(rpc, record, operation, verifiedSignatures)).state === 'K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
  }
  const balancesWei = Object.fromEntries(Object.entries(expectedBalances(context, value, 6)).map(([role, balance]) => [role, String(balance)]));
  return { status: 'COMPLETE_K2', aggregate: value, anchors: [anchor], proof: { balancesWei } };
}
/** Retained proof is read-only and never a continuation grant. */
export async function reconcileFundingCampaign(options) {
  try {
    const { own, context } = fundingInputs(options), history = await ownedFundingHistory(own.store);
    const { aggregate, anchors, ...result } = await fundingCampaignProof(own, context, history);
    return freeze({ ...result, historySha256: segmentHistorySha(history),
      ...(result.status === 'COMPLETE_K2' ? { fundingEvidence: fundingBundle(context, own, history, result) } : {}),
      canSign: false, canSend: false, canResume: false });
  } catch (error) {
    return freeze({ status: 'BLOCKED', confirmedPrefix: 0, errorCode: safe(error).code, canSign: false, canSend: false, canResume: false });
  }
}

async function openFundingFrame(own, read, profile, operation) {
  const frame = await own.pendingFrame(read, profile, operation);
  if (own.store.r2) check(frame?.codeFrame === 'MATCH', 'CHECKPOINT_CODE_FRAME_MISSING');
  return frame;
}

// Public reads only. No claim, recovery, permit, signed identity or transport capability.
// Keep the first fee timestamp across retries AND subsequent unsigned reobservations.
export async function prepareTimingObservation(options, beginQuote) {
  const bootstrap = options.stage === 'BOOTSTRAP';
  const { own, context } = (bootstrap ? segmentInputs : fundingInputs)(options);
  const order = (bootstrap ? segmentAuthority : fundingAuthority)(context, own, own.authorityBytes, own.approvedAuthoritySha256);
  check(order.format === directFormat && order.stage === options.stage && own.schedule === bounded &&
    freshCase(context.profile.caseId) && isDirectStore(options.store) && hash(own.approvedReviewSha256), 'INVALID_DIRECT_INVENTORY');
  checkOperatorPin(order, own);
  const clock = executionClock(), rpc = checkedRpc(own.rpc);
  unexpired(order, clock);
  const history = await (bootstrap ? ownedSegmentHistory : ownedFundingHistory)(own.store);
  check(segmentHistorySha(history) === order.historySha256 && history.every(entry =>
    sameRoute(entry, order) && entry.journal.status === 'SEGMENT_K2'), 'TIMING_HISTORY_HOLD');
  const sessions = new Set(), verified = new Set();
  retainSession(sessions, order);
  await chainGate(rpc, order.anchor);
  const predecessor = bootstrap ? await campaignProof(own, context, history, [], verified, undefined, sessions)
    : await fundingCampaignProof(own, context, history, [], verified, true, undefined, undefined, sessions);
  const requirePrefix = proof => check(proof.status === 'PREFIX_K2_REVIEWABLE' &&
    proof.confirmedPrefix === order.fromPrefix && proof.prefixProofSha256 === order.prefixProofSha256, 'PREFIX_NOT_AUTHORIZED');
  requirePrefix(predecessor);
  const { initialBalancesWei, records } = predecessor;
  const operation = stageOperations(context, order.stage)[order.fromPrefix];
  let fundingRows;
  if (bootstrap) {
    const funding = parsePublicJson(own.fundingJournalBytes);
    check(funding.helperSha === own.helperSha && funding.segmentSize === 2 && funding.history?.length === 3,
      'BOUNDED_FUNDING_BINDING');
    const entries = funding.history.map(retainedFundingEntry);
    fundingRows = entries.flatMap(entry => entry.journal.records);
    check(entries.every(entry => sameRoute(entry, order)) && fundingRows.length === 6 && fundingRows.every(isConfirmed),
      'BOUNDED_FUNDING_HOLD');
    await audit(own.impactAudit.prepare, context, segmentAggregate(context, initialBalancesWei, records), rpc, records.length);
  } else if (!history.length) {
    check(quantity(await rpc('eth_getBalance', [context.accounts.deployer, toQuantity(uint(order.anchor.number))]))
      === uint(initialBalancesWei.deployer), 'ANCHORED_DEPLOYER_BALANCE_DRIFT');
  }
  let quotedAt, price;
  const gate = observationGate(rpc, clock, order, { permits: [] }, async read => {
    await chainGate(read, order.anchor);
    const frame = !bootstrap && await openFundingFrame(own, read, context.profile, operation);
    if (bootstrap) requirePrefix(await boundedObservation(own, context, read, fundingRows, records, initialBalancesWei, verified));
    if (quotedAt === undefined) {
      quotedAt = Math.floor(clock());
      beginQuote();
    }
    const market = await estimateOffer(read, context, order, operation, price);
    if (!bootstrap) {
      requirePrefix(await fundingCampaignProof({ ...own, rpc: read }, context, history, [], verified, true,
        initialBalancesWei, undefined, undefined, true));
      await own.pendingFrame(read, context.profile, operation, frame);
    }
    return market;
  }, () => quotedAt);
  return { order, clock, async quote() {
    price = await gate();
    return { quotedAt, operationId: operation.id, unsigned: unsignedRecord(operation, price) };
  }, refresh: gate };
}

/** Execute exactly one fresh funding boundary. No adoption, retry, resend or successor. */
export async function executeFundingSegment(options) {
  let own, context, authority, lease, journal, attempt, authoritySha256 = null, phase = 'VALIDATING', sealingAttempted = false;
  const flags = Object.fromEntries(FUNDING_FLAGS.map(key => [key, false]));
  try {
    ({ own, context } = fundingInputs(options));
    authoritySha256 = sha256(own.authorityBytes);
    authority = fundingAuthority(context, own, own.authorityBytes, own.approvedAuthoritySha256);
    const inventory = isInventory(authority);
    const direct = checkRoute(authority, own, options.store);
    if (inventory) check((direct || process.env.SC10_OPTION_C_LOCAL === '1') && own.schedule === bounded &&
      typeof own.decide === 'function' && typeof own.pendingFrame === 'function', 'OFFLINE_SCHEDULE_ONLY');
    // Historical V3 evidence may omit admission, but a new execution must
    // carry the owner's explicit raw-approved policy. Never supply defaults.
    check(authority.format !== 'dao-budget-sc10-funding-segment-authority-v3'
      || Object.hasOwn(authority, 'deadlineAdmission'), 'DEADLINE_ADMISSION_REQUIRED');
    const clock = segmentClock(own, authority); unexpired(authority, clock);
    const recovered = await recoverAttempt(own, authority, flags);
    const history = await ownedFundingHistory(own.store, recovered), historySha256 = segmentHistorySha(history), verifiedSignatures = new Set();
    if (own.schedule) check(history.every(entry => sameRoute(entry, authority)),
      'MIXED_AUTHORITY');
    check(authority.historySha256 === historySha256, 'HISTORY_SHA_MISMATCH');
    phase = 'PUBLIC_GATE'; flags.publicRpcAttempted = true;
    await chainGate(checkedRpc(own.rpc), authority.anchor);
    const sessions = new Set();
    retainSession(sessions, authority);
    const active = recovered?.journal.records ?? [];
    const predecessor = await fundingCampaignProof(own, context, history, active, verifiedSignatures, true,
      recovered?.journal.initialBalancesWei, undefined, sessions);
    if (active.length) predecessor.records.splice(-active.length);
    check(predecessor.status === 'PREFIX_K2_REVIEWABLE' && predecessor.records.length === authority.fromPrefix
      && fundingProofSha(context, own, predecessor.records, predecessor.initialBalancesWei) === authority.prefixProofSha256,
    'PREFIX_NOT_AUTHORIZED');
    if (!history.length) check(quantity(await checkedRpc(own.rpc)('eth_getBalance',
      [context.accounts.deployer, toQuantity(uint(authority.anchor.number))])) === uint(predecessor.initialBalancesWei.deployer),
    'ANCHORED_DEPLOYER_BALANCE_DRIFT');
    admit(authority, clock, 'beforeClaimMs');
    phase = 'RESERVING_ATTEMPT'; flags.attemptReservationAttempted = true;
    lease = recovered?.lease ?? await own.store.claim({ fromPrefix: authority.fromPrefix, toPrefix: authority.toPrefix, historySha256,
      authoritySha256, prefixProofSha256: authority.prefixProofSha256 });
    check(lease && lease.ordinal === history.length && hash(lease.claimSha256)
      && ['persistAttempt', 'persistJournal', 'finish'].every(key => typeof lease[key] === 'function'), 'INVALID_SEGMENT_LEASE');
    attempt = () => freeze({ format: 'dao-budget-sc10-case-attempt-v1', ...fundingBinding(context, own),
      authoritySha256, ordinal: lease.ordinal, claimSha256: lease.claimSha256, phase, ...flags });
    await lease.persistAttempt(attempt()); flags.attemptPopulated = true; await lease.persistAttempt(attempt());
    journal = recovered ? clone(recovered.journal) : { format: 'dao-budget-sc10-funding-segment-journal-v1', ...fundingBinding(context, own), confirmations: '2',
      ...(inventory ? { permits: [] } : {}), ...(own.store.r2 ? { aborts: [] } : {}),
      ordinal: lease.ordinal, claimSha256: lease.claimSha256, authorityRaw: own.authorityBytes.toString('utf8'), authoritySha256,
      historySha256, prefixProofSha256: authority.prefixProofSha256, fromPrefix: authority.fromPrefix, toPrefix: authority.toPrefix,
      initialBalancesWei: predecessor.initialBalancesWei, records: [], status: 'RESERVED_BEFORE_SIGNER' };
    phase = 'RESERVING_JOURNAL'; flags.journalReservationAttempted = true; await lease.persistAttempt(attempt());
    await lease.persistJournal(freeze(clone(journal))); flags.journalPopulated = true; await lease.persistAttempt(attempt());
    const rpc = checkedRpc(own.rpc);
    const observe = async (beginQuote, read = rpc) => {
      unexpired(authority, clock); await chainGate(read, authority.anchor);
      const confirmed = journal.records.filter(record => record.status === 'CONFIRMED_K2');
      const nextOperation = context.profile.funding[authority.fromPrefix + confirmed.length];
      const frame = inventory && await openFundingFrame(own, read, context.profile, nextOperation);
      // Recheck the market cap every time. Prepared retries retain q and the
      // first offer, including when the initial estimate did not complete.
      const tail = journal.records[confirmed.length];
      const verify = () => fundingCampaignProof({ ...own, rpc: read }, context, history, confirmed, verifiedSignatures, true,
        predecessor.initialBalancesWei, undefined, undefined, own.store.r2 === true);
      const prepared = clock.prepare && await verify();
      const quotedAt = beginQuote?.();
      let price;
      if (!clock.prepare || beginQuote || tail) {
        const fixed = tail ? uint(tail.unsigned.gasPriceWei) : undefined;
        price = await estimateOffer(read, context, authority, nextOperation, fixed, beginQuote && clock.pinOffer);
      }
      const proof = prepared || await verify();
      check(['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(proof.status)
        && proof.confirmedPrefix === authority.fromPrefix + confirmed.length, 'PREFIX_REOBSERVATION_DRIFT');
      if (!confirmed.length) check(proof.prefixProofSha256 === authority.prefixProofSha256, 'PREFIX_PROOF_MISMATCH');
      if (tail) {
        fundingRecord(context, tail, proof.confirmedPrefix);
        check(journal.records.length === confirmed.length + 1 && ['AWAITING_SIGNER', 'SIGNED'].includes(tail.status)
          && !tail.receipt, 'FUNDING_INTENT_DRIFT');
        if (tail.transactionHash) check(await read('eth_getTransactionByHash', [tail.transactionHash]) === null
          && await read('eth_getTransactionReceipt', [tail.transactionHash]) === null, 'FUNDING_SIGNED_TAIL_OBSERVED');
      }
      if (inventory) await own.pendingFrame(read, context.profile, nextOperation, frame);
      unexpired(authority, clock);
      return beginQuote ? { ...proof, price, quotedAt } : proof;
    };
    const gate = transactionGate(own, rpc, clock, authority, journal, context, observe);
    phase = 'RESERVED_GATE'; await gate(); unexpired(authority, clock);
    phase = 'LOADING_SIGNER'; if (!own.store.r2) flags.signerLoadAttempted = true; await lease.persistAttempt(attempt());
    await gate(); admit(authority, clock, 'beforePrivateMs'); check(typeof own.loadSigner === 'function', 'SIGNER_REQUIRED');
    const load = () => own.loadSigner(freeze({ ...context, stage: 'FUNDING', authority, journal: clone(journal) }));
    const sharedSigner = inventory ? undefined : await load();
    unexpired(authority, clock);
    if (!inventory) check(typeof sharedSigner === 'function', 'SIGNER_REQUIRED');
    for (let index = authority.fromPrefix + journal.records.length; index < authority.toPrefix; index++) {
      const operation = context.profile.funding[index];
      phase = 'PRE_SIGN_GATE'; const quote = await gate(own.store.r2 ? 'quote' : undefined);
      const quotedAt = authority.review ? quote.quotedAt ?? Math.floor(clock()) : undefined;
      const price = quote.price ?? await fee(rpc, context, 'FUNDING');
      if (!own.store.r2) await estimate(rpc, context, operation, price);
      unexpired(authority, clock);
      const unsigned = unsignedRecord(operation, price), transaction = unsignedTransaction(unsigned);
      const record = { operationId: operation.id, status: 'AWAITING_SIGNER', unsigned, signAttempted: false };
      journal.records.push(record);
      const permit = inventory ? await requestPermit(authority, journal, own.decide, clock, quotedAt) : null;
      await lease.persistJournal(freeze(clone(journal)));
      // Operator approval and fsync may both outlive the earlier public observation.
      if (permit) await gate('load');
      unexpired(authority, clock);
      if (own.store.r2) {
        await lease.acquireCapability(index);
        flags.signerLoadAttempted = true;
        await lease.persistAttempt(attempt());
        unexpired(authority, clock);
      }
      permit?.('load');
      const signer = inventory ? await load() : sharedSigner;
      phase = 'PRE_SIGN_PERSISTED_GATE'; flags.signCapabilityEntered = true; await lease.persistAttempt(attempt());
      const signGateStart = await gate('sign');
      if (!own.store.r2) await estimate(rpc, context, operation, price);
      admitFunding(authority, clock, index);
      permit?.('sign', signGateStart);
      phase = 'SIGNING'; flags.signAttempted = true; record.signAttempted = true;
      let raw = await signer(transaction); signedIdentity(raw, transaction);
      const hashValue = await submitSignedTransaction(async (method, params) => {
        check(method === 'eth_sendRawTransaction', 'UNEXPECTED_SUBMISSION_METHOD');
        phase = 'SUBMISSION_GATE'; flags.submitCapabilityEntered = true; await lease.persistAttempt(attempt());
        await gate('dispatch'); if (!own.store.r2) await estimate(rpc, context, operation, price); admitFunding(authority, clock, index, 'dispatch');
        permit?.('dispatch');
        phase = 'SUBMITTING'; flags.submitAttempted = true; return rpc(method, params);
      }, raw, async expectedHash => {
        record.transactionHash = expectedHash; record.status = 'SIGNED'; await lease.persistJournal(freeze(clone(journal)));
        flags.signedIdentityPersisted = true; phase = 'SIGNED_PERSISTED_GATE'; await lease.persistAttempt(attempt());
        await gate('dispatch'); if (!own.store.r2) await estimate(rpc, context, operation, price); admitFunding(authority, clock, index, 'signed');
      });
      raw = undefined;
      record.status = 'SUBMITTED'; await lease.persistJournal(freeze(clone(journal)));
      phase = 'CONFIRMING'; record.receipt = await waitConfirmed(rpc, hashValue, own.confirmationOptions);
      record.status = 'CONFIRMED_K2'; await lease.persistJournal(freeze(clone(journal)));
    }
    phase = 'FINAL_RECONCILIATION';
    const final = await fundingCampaignProof(own, context, history, journal.records, verifiedSignatures, true, predecessor.initialBalancesWei);
    check(final.confirmedPrefix === authority.toPrefix && ['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(final.status), 'FINAL_RECONCILIATION_FAILED');
    await chainGate(rpc, authority.anchor);
    journal.status = authority.toPrefix === 6 ? 'FUNDING_K2' : 'SEGMENT_K2'; await lease.persistJournal(freeze(clone(journal)));
    phase = 'COMPLETE'; await lease.persistAttempt(attempt()); sealingAttempted = true; await lease.finish();
    return freeze({ ...clone(journal), confirmedPrefix: authority.toPrefix });
  } catch (error) {
    const failure = safe(error);
    const evidence = () => freeze({ format: 'dao-budget-sc10-case-failure-v1', ...(context && own ? fundingBinding(context, own) : {}),
      authoritySha256, ...(lease ? { ordinal: lease.ordinal, claimSha256: lease.claimSha256 } : {}),
      phase, errorCode: failure.code, ...flags, canSign: false, canSend: false, canResume: false });
    failure.failureEvidence = evidence();
    if (own?.store.r2 && lease && journal && flags.journalPopulated &&
      ['RESERVED_GATE', 'LOADING_SIGNER', 'PRE_SIGN_GATE'].includes(phase)) {
      return stopBeforeCapability(lease, journal, failure);
    }
    if (lease && attempt && !sealingAttempted) {
      try { await lease.persistAttempt(failure.failureEvidence); } catch { /* Retain the journal identity even if this attempt write fails. */ }
      if (journal && flags.journalPopulated) {
        journal.status = 'FAIL_STOP'; journal.failure = failure.failureEvidence;
        try {
          await lease.persistJournal(freeze(clone(journal)));
          // A failed SIGNED write may have lost only its acknowledgement. If
          // recovery retains that identity, its final attempt must say so too.
          if (!flags.signedIdentityPersisted && journal.records.some(record => record.transactionHash)) {
            flags.signedIdentityPersisted = true; failure.failureEvidence = evidence();
            journal.failure = failure.failureEvidence; await lease.persistJournal(freeze(clone(journal)));
          }
          await lease.persistAttempt(failure.failureEvidence);
          sealingAttempted = true; await lease.finish();
        } catch { /* Incomplete failure evidence stays an unsealed HOLD; never retry sealing. */ }
      }
    }
    throw failure;
  }
}
