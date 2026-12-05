import { Transaction, toQuantity } from 'ethers';
import { SOURCE, ROLES, CaseError, sha256, quantity, uint, validateCaseProfile } from './sc10_case_profile.mjs';
import { copyPublicJsonBytes, parsePublicJson } from './sepolia_public_json.mjs';
import { SEPOLIA, submitSignedTransaction, waitConfirmed } from './governance_sepolia.mjs';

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
function validateAuthority(context, bytes, digest, stage, helperSha, prerequisiteDigest) {
  const authority = parsePublicJson(approved(bytes, digest, 'AUTHORITY_SHA_MISMATCH'));
  keys(authority, ['format', 'caseId', 'profileSha256', 'accountsSha256', 'deploymentSource', 'helperSha', 'owner', 'stage',
    'sessionId', 'createdAt', 'expiresAt', 'maxAgeSeconds', 'feeCapWei', 'fundingOutflowCapWei', 'totalBudgetWei', 'anchor',
    'custodyExclusiveUse', 'backup', ...(stage === 'BOOTSTRAP' ? ['sixSignerTrust'] : []), 'prerequisiteJournalSha256'], 'INVALID_AUTHORITY_SCHEMA');
  const { profile } = context;
  check(authority.format === 'dao-budget-sc10-case-authority-v1' && authority.caseId === profile.caseId
    && authority.profileSha256 === context.profileSha256 && authority.accountsSha256 === context.accountsSha256
    && authority.deploymentSource === SOURCE && authority.owner === profile.owner && authority.stage === stage
    && /^[0-9a-f]{40,64}$/.test(helperSha) && authority.helperSha === helperSha
    && typeof authority.sessionId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(authority.sessionId)
    && authority.feeCapWei === profile.policy.feeCapWei && authority.fundingOutflowCapWei === profile.fundingOutflowCapWei
    && authority.totalBudgetWei === profile.totalBudgetWei && authority.custodyExclusiveUse === 'CONFIRMED_BY_OWNER'
    && authority.backup === 'CONFIRMED_BY_OWNER' && (stage !== 'BOOTSTRAP' || (authority.sixSignerTrust === 'CONFIRMED_BY_OWNER' && hash(prerequisiteDigest)))
    && authority.prerequisiteJournalSha256 === (stage === 'BOOTSTRAP' ? prerequisiteDigest : null), 'AUTHORITY_BINDING_MISMATCH');
  check(authority.maxAgeSeconds === 300 && iso(authority.expiresAt) > iso(authority.createdAt)
    && iso(authority.expiresAt) - iso(authority.createdAt) <= 300000, 'INVALID_AUTHORITY_TIME');
  keys(authority.anchor, ['number', 'hash'], 'INVALID_AUTHORITY_ANCHOR'); uint(authority.anchor.number);
  check(/^0x[0-9a-fA-F]{64}$/.test(authority.anchor.hash), 'INVALID_AUTHORITY_ANCHOR');
  return freeze(authority);
}
function unexpired(authority, clock) { const now = clock(); check(Number.isFinite(now) && now >= iso(authority.createdAt)
  && now < iso(authority.expiresAt) && now - iso(authority.createdAt) <= 300000, 'AUTHORITY_EXPIRED_OR_FUTURE'); }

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
async function actors(rpc, context, stage, prefix, journal, { pendingRecord = false, initial = false } = {}) {
  const nonces = expectedNonces(context, stage, prefix), balances = {}, expected = journal?.initialBalancesWei ? expectedBalances(context, journal, prefix) : null;
  for (const role of ROLES) {
    const account = context.accounts[role];
    check(await rpc('eth_getCode', [account, 'latest']) === '0x' && await rpc('eth_getCode', [account, 'pending']) === '0x', 'ACTOR_CODE_DRIFT');
    const latest = quantity(await rpc('eth_getTransactionCount', [account, 'latest']));
    const pending = quantity(await rpc('eth_getTransactionCount', [account, 'pending']));
    const pendingDelta = pendingRecord && stageOperations(context, stage)[prefix]?.role === role ? 1n : 0n;
    check(latest === nonces[role] && pending === nonces[role] + pendingDelta, 'ACTOR_NONCE_DRIFT');
    const balance = quantity(await rpc('eth_getBalance', [account, 'latest']));
    const pendingBalance = quantity(await rpc('eth_getBalance', [account, 'pending']));
    if (!pendingRecord) check(balance === pendingBalance, 'PENDING_BALANCE_DRIFT');
    if (expected && !initial) check(balance === expected[role], 'ACTOR_BALANCE_DRIFT');
    if (initial && stage === 'FUNDING' && role !== 'deployer') check(balance === uint(context.profile.initialBalancesWei[role]), 'INITIAL_ACTOR_BALANCE_DRIFT');
    balances[role] = String(balance);
    const remaining = stageOperations(context, stage).slice(prefix).filter(op => op.role === role)
      .reduce((sum, op) => sum + uint(op.valueWei) + uint(op.gasLimit) * uint(context.profile.policy.feeCapWei), 0n);
    if (!pendingRecord) check(balance >= remaining + (stage === 'FUNDING' && role === 'deployer' ? uint(context.profile.reserveAfterFundingWei) : 0n), 'INSUFFICIENT_PRESERVED_RESERVE');
  }
  if (stage === 'FUNDING') for (const creation of context.profile.creates) for (const tag of ['latest', 'pending']) {
    check(await rpc('eth_getCode', [creation.address, tag]) === '0x'
      && quantity(await rpc('eth_getTransactionCount', [creation.address, tag])) === 0n
      && quantity(await rpc('eth_getBalance', [creation.address, tag])) === 0n, 'CREATE_ADDRESS_COLLISION');
  }
  return balances;
}
async function fee(rpc, context, stage) {
  const quote = quantity(await rpc('eth_gasPrice')), block = await rpc('eth_getBlockByNumber', ['pending', false]);
  const base = quantity(block?.baseFeePerGas), floor = (base * 9n + 7n) / 8n;
  const price = stage === 'FUNDING' && floor > quote ? floor : quote;
  check(price > 0n && price <= uint(context.profile.policy.feeCapWei), 'FEE_CAP_EXCEEDED');
  check(stage !== 'BOOTSTRAP' || quote >= base, 'SIGNED_PRICE_BELOW_BASE_FEE');
  return price;
}
async function estimate(rpc, context, operation, price) {
  const tx = { from: operation.from, ...(operation.to === null ? {} : { to: operation.to }), data: operation.data,
    value: toQuantity(uint(operation.valueWei)), nonce: toQuantity(uint(operation.nonce)), gasPrice: toQuantity(price) };
  const estimate = quantity(await rpc('eth_estimateGas', [tx, 'pending']));
  const policy = context.profile.policy;
  check(estimate > 0n && (estimate * BigInt(policy.gasPaddingNumerator) + BigInt(policy.gasPaddingDenominator) - 1n)
    / BigInt(policy.gasPaddingDenominator) <= uint(operation.gasLimit), 'GAS_HEADROOM_EXCEEDED');
  const block = await rpc('eth_getBlockByNumber', ['pending', false]);
  check(quantity(block?.gasLimit) >= uint(operation.gasLimit), 'BLOCK_GAS_LIMIT_EXCEEDED');
  check(quantity(block?.baseFeePerGas) <= price, 'SIGNED_PRICE_BELOW_BASE_FEE');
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
function rpcIdentity(tx, record, hashValue) {
  const unsigned = record.unsigned;
  check(tx && same(tx.hash, hashValue) && quantity(tx.chainId) === 11155111n && quantity(tx.type) === 0n
    && same(tx.from, unsigned.from) && (unsigned.to === null ? tx.to === null : same(tx.to, unsigned.to))
    && tx.input === unsigned.data && quantity(tx.value) === uint(unsigned.valueWei)
    && quantity(tx.nonce) === uint(unsigned.nonce) && quantity(tx.gas) === uint(unsigned.gasLimit)
    && quantity(tx.gasPrice) === uint(unsigned.gasPriceWei), 'RPC_TRANSACTION_IDENTITY_MISMATCH');
  let decoded;
  try {
    decoded = Transaction.from({ ...unsignedTransaction(unsigned), signature: { r: tx.r, s: tx.s, v: quantity(tx.v) } });
  } catch { throw new CaseError('RPC_TRANSACTION_SIGNATURE_MISMATCH'); }
  check(same(decoded.hash, hashValue) && same(decoded.from, unsigned.from), 'RPC_TRANSACTION_SIGNATURE_MISMATCH');
}
async function receiptProof(rpc, record, operation) {
  const hashValue = record.transactionHash;
  const tx = await rpc('eth_getTransactionByHash', [hashValue]);
  const receipt = await rpc('eth_getTransactionReceipt', [hashValue]);
  check(!record.receipt || receipt, 'JOURNAL_RECEIPT_MISSING');
  check(record.status !== 'CONFIRMED_K2' || record.receipt, 'CONFIRMED_RECEIPT_REQUIRED');
  if (!tx && !receipt) return { state: 'UNKNOWN' };
  rpcIdentity(tx, record, hashValue);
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
  const { stage, helperSha, reserveAttempt, reserveJournal, loadSigner, clock = Date.now, bootstrapAudit, confirmationOptions } = options;
  let context, authority, journal, persistAttempt, persistJournal;
  const flags = { attemptReservationAttempted: false, attemptPopulated: false, publicRpcAttempted: false,
    journalReservationAttempted: false, journalPopulated: false, signerLoadAttempted: false, signAttempted: false,
    signedIdentityPersisted: false, submitAttempted: false, signCapabilityEntered: false, submitCapabilityEntered: false };
  let phase = 'VALIDATING', authorityDigest = null;
  try {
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
      check(parsePublicJson(prerequisiteBytes).status === 'FUNDED_K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
      const prerequisite = await reconcileCaseStage({ ...options, stage: 'FUNDING', journalBytes: prerequisiteBytes,
        approvedJournalSha256: options.approvedPrerequisiteJournalSha256, rpc });
      check(prerequisite.status === 'COMPLETE_K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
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
      const prerequisite = parsePublicJson(approved(journal.prerequisiteJournalRaw, journal.prerequisiteJournalSha256, 'PREREQUISITE_JOURNAL_SHA_MISMATCH'));
      binding(context, 'FUNDING', prerequisite);
      check(prerequisite.status === 'FUNDED_K2' && prerequisite.records.length === context.profile.funding.length, 'FUNDING_PREREQUISITE_NOT_COMPLETE');
      for (const [index, operation] of context.profile.funding.entries()) {
        const record = prerequisite.records[index];
        check(record.operationId === operation.id && record.status === 'CONFIRMED_K2', 'INVALID_FUNDING_PREREQUISITE');
        check(JSON.stringify(record.unsigned) === JSON.stringify(unsignedRecord(operation, uint(record.unsigned.gasPriceWei)))
          && uint(record.unsigned.gasPriceWei) <= uint(context.profile.policy.feeCapWei), 'INVALID_FUNDING_PREREQUISITE');
        check((await receiptProof(rpc, record, operation)).state === 'K2', 'FUNDING_PREREQUISITE_NOT_COMPLETE');
      }
      const funded = expectedBalances(context, prerequisite, prerequisite.records.length);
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
