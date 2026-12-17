import test from 'node:test';
import assert from 'node:assert/strict';
import { AbiCoder, Interface, Transaction, Wallet, ZeroHash, getCreateAddress, id, keccak256, toQuantity } from 'ethers';
import { CONFIG, SPECS } from '../scripts/governance_local.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { executeCaseStage, executeBootstrapSegment, reconcileBootstrapCampaign } from '../scripts/sc10_case_execution.mjs';

// Public deterministic synthetic keys and in-memory RPC only. These are not live authorities.
const encode = value => Buffer.from(JSON.stringify(value));
const cap = 500000000n, anchorHash = '0x' + 'aa'.repeat(32), blockHash = '0x' + 'bb'.repeat(32);
const coder = AbiCoder.defaultAbiCoder();
function fixture() {
  const wallets = Object.fromEntries(ROLES.map(role => [role, new Wallet(id(`SC10_CONTINUATION_PUBLIC_TEST_KEY:${role}`))]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: SOURCE, signerOwner: 'dung0611', accounts };
  const accountsBytes = encode(map), accountsSha256 = sha256(accountsBytes), caseId = 'sc10-unit-continuation';
  const initialNonces = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '3' : '2']));
  const initialBalancesWei = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '50000000000000000' : '0']));
  const creates = Object.keys(SPECS).map((role, i) => ({ role, address: getCreateAddress({ from: accounts.deployer, nonce: 9 + i }), nonce: String(9 + i) }));
  const c = Object.fromEntries(creates.map(item => [item.role, item.address]));
  const next = { ...initialNonces }, funding = [], bootstrap = [], demo = [];
  function op(stage, role, to, data, createdRole = null) {
    const list = stage === 'FUNDING' ? funding : stage === 'BOOTSTRAP' ? bootstrap : demo;
    const index = list.length, nonce = next[role]; next[role] = String(BigInt(nonce) + 1n);
    const estimate = 21000n + BigInt(index) * 100n;
    const row = { id: `${stage.toLowerCase()}.${index}`, stage, role, recipientRole: null, label: `fixture ${stage} ${index}`,
      from: accounts[role], to, data: data.toLowerCase(), valueWei: '0', nonce, gasEstimate: String(estimate),
      gasLimit: String((estimate * 120n + 99n) / 100n), createdRole };
    list.push(row); return row;
  }
  for (const role of ['A', 'B', 'C', 'D', 'funding', 'caller']) op('FUNDING', 'deployer', accounts[role], '0x').recipientRole = role;
  const constructors = [['GOV', ['address', 'address', 'address', 'address'], [accounts.A, accounts.B, accounts.C, accounts.D]],
    ['BUD', ['address'], [accounts.funding]], ['Treasury', ['address', 'address'], [c.BUD, accounts.deployer]],
    ['Timelock', ['uint256', 'address[]', 'address[]', 'address'], [CONFIG.minDelay, [], [], accounts.deployer]],
    ['Governor', ['address', 'address', 'address'], [c.GOV, c.Treasury, c.Timelock]]];
  for (const [role, types, args] of constructors) op('BOOTSTRAP', 'deployer', null, '0x6000' + coder.encode(types, args).slice(2), role);
  const access = new Interface(['function grantRole(bytes32,address)', 'function renounceRole(bytes32,address)']);
  const token = new Interface(['function delegate(address)', 'function transfer(address,uint256)']);
  const governor = new Interface(['function propose(address[],uint256[],bytes[],string)', 'function castVote(uint256,uint8)', 'function queue(address[],uint256[],bytes[],bytes32)', 'function execute(address[],uint256[],bytes[],bytes32)']);
  const treasury = new Interface(['function disburse(bytes32,address,uint256)']);
  const call = (role, to, abi, method, args, stage = 'BOOTSTRAP') => op(stage, role, to, abi.encodeFunctionData(method, args));
  call('deployer', c.Treasury, access, 'grantRole', [id('SPENDER_ROLE'), c.Timelock]);
  call('deployer', c.Treasury, access, 'grantRole', [ZeroHash, c.Timelock]);
  for (const role of ['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE']) call('deployer', c.Timelock, access, 'grantRole', [id(role), c.Governor]);
  call('deployer', c.Treasury, access, 'renounceRole', [ZeroHash, accounts.deployer]);
  call('deployer', c.Timelock, access, 'renounceRole', [ZeroHash, accounts.deployer]);
  for (const role of ['A', 'B', 'C', 'D']) call(role, c.GOV, token, 'delegate', [accounts[role]]);
  call('funding', c.BUD, token, 'transfer', [c.Treasury, CONFIG.treasurySeed]);
  function proposal(kind) {
    const description = `${caseId} ${accountsSha256} ${SOURCE} ${kind}`;
    const targets = [c.Treasury], values = ['0'], calldatas = [treasury.encodeFunctionData('disburse', [id(description + ' | requestId'), accounts.recipient, 1n])];
    const descriptionHash = id(description), proposalId = BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], [targets, values, calldatas, descriptionHash])));
    return { description, args: [targets, values, calldatas, descriptionHash], proposalId };
  }
  const executed = proposal('executed'), defeated = proposal('defeated');
  call('A', c.Governor, governor, 'propose', [...executed.args.slice(0, 3), executed.description], 'DEMO');
  call('A', c.Governor, governor, 'castVote', [executed.proposalId, 1], 'DEMO');
  call('B', c.Governor, governor, 'castVote', [executed.proposalId, 1], 'DEMO');
  call('caller', c.Governor, governor, 'queue', executed.args, 'DEMO');
  call('caller', c.Governor, governor, 'execute', executed.args, 'DEMO');
  call('D', c.Governor, governor, 'propose', [...defeated.args.slice(0, 3), defeated.description], 'DEMO');
  call('D', c.Governor, governor, 'castVote', [defeated.proposalId, 1], 'DEMO');
  const all = [...funding, ...bootstrap, ...demo];
  const cost = role => all.filter(row => row.role === role).reduce((sum, row) => sum + BigInt(row.gasLimit) * cap, 0n);
  for (const row of funding) row.valueWei = String(cost(row.recipientRole) + (cost(row.recipientRole) + 19n) / 20n);
  const total = ROLES.reduce((sum, role) => sum + cost(role) + (cost(role) + 19n) / 20n, 0n);
  const outflow = funding.reduce((sum, row) => sum + BigInt(row.valueWei) + BigInt(row.gasLimit) * cap, 0n);
  const artifacts = Object.fromEntries(Object.keys(SPECS).map(role => [role, { compiler: { version: '0.8.37+commit.f401782d' }, settings: { evmVersion: 'osaka', optimizer: { enabled: true, runs: 200 } }, sha256: '1'.repeat(64), abiSha256: '2'.repeat(64), creationBytecodeSha256: sha256('0x6000'), runtimeBytecodeSha256: '3'.repeat(64) }]));
  const provenance = { sourceCommit: SOURCE, sourceHashes: {}, artifacts }, testnetScripts = {};
  const manifestTemplate = { format: SEPOLIA.format, chainId: '11155111', network: SEPOLIA, sourceCommit: SOURCE, provenance, testnetScripts,
    roleMap: map, accounts, confirmations: '2', config: CONFIG, contracts: Object.fromEntries(creates.map(row => [row.role, { address: row.address, abiVersion: SPECS[row.role].abiVersion }])),
    transactions: [], receipts: [], mode: 'SEPOLIA', status: 'IN_PROGRESS' };
  const profile = { format: 'dao-budget-sc10-case-profile-v1', caseId, owner: 'dung0611', deploymentSource: SOURCE, chainId: '11155111', endpoint: ENDPOINT,
    accountsSha256, basisSha256: '4'.repeat(64), provenanceSha256: '5'.repeat(64), manifestSha256: '6'.repeat(64),
    policy: { feeCapWei: String(cap), ttlSeconds: 300, confirmations: 2, gasPaddingNumerator: 120, gasPaddingDenominator: 100, planningCeilingWei: '50000000000000000' },
    totalBudgetWei: String(total), fundingOutflowCapWei: String(outflow), reserveAfterFundingWei: String(total - outflow), initialNonces, initialBalancesWei,
    creates, funding, bootstrap, demo, manifestTemplate, sourceBindings: { sourceHashes: {}, artifacts, testnetScripts } };
  const profileBytes = encode(profile), approval = { profileBytes, accountsBytes, approvedProfileSha256: sha256(profileBytes), approvedAccountsSha256: accountsSha256 };
  validateCaseProfile(approval);
  const now = Date.parse('2026-12-05T10:00:00.000Z'), helperSha = '7'.repeat(40);
  const authority = { format: 'dao-budget-sc10-case-authority-v1', caseId, profileSha256: approval.approvedProfileSha256,
    accountsSha256, deploymentSource: SOURCE, helperSha, owner: profile.owner, stage: 'FUNDING', sessionId: 'unit-session',
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 300000).toISOString(), maxAgeSeconds: 300,
    feeCapWei: String(cap), fundingOutflowCapWei: String(outflow), totalBudgetWei: String(total), anchor: { number: '10', hash: anchorHash },
    custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: null };
  const authorityBytes = encode(authority);
  return { ...approval, profile, wallets, accounts, now, helperSha, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes), stage: 'FUNDING' };
}
function machine(f) {
  const balances = { ...f.profile.initialBalancesWei }, nonces = { ...f.profile.initialNonces }, transactions = new Map(), receipts = new Map();
  const saved = { attempts: [], journals: [], signs: 0, loads: 0, sends: 0, rpc: [], now: f.now, quote: 100000000n, mode: 'K2', audits: [] };
  const roleOf = address => address && ROLES.find(role => f.accounts[role].toLowerCase() === address.toLowerCase());
  const rpc = async (method, params = []) => {
    saved.rpc.push(method); await saved.onRpc?.(method, params);
    if (method === 'eth_chainId') return toQuantity(11155111);
    if (method === 'eth_blockNumber') return '0xe';
    if (method === 'eth_gasPrice') return toQuantity(saved.quote);
    if (method === 'eth_getCode') return '0x';
    if (method === 'eth_getBalance') return toQuantity(BigInt(balances[roleOf(params[0])] ?? '0'));
    if (method === 'eth_getTransactionCount') return toQuantity(BigInt(nonces[roleOf(params[0])] ?? '0')
      + (params[1] === 'pending' && [...transactions.values()].some(tx => tx.from.toLowerCase() === params[0].toLowerCase() && tx.blockNumber === null) ? 1n : 0n));
    if (method === 'eth_estimateGas') return '0x5208';
    if (method === 'eth_getBlockByNumber') {
      if (params[0] === 'pending') return { baseFeePerGas: '0x2faf080', gasLimit: '0x1c9c380', stateRoot: saved.pendingMarker };
      if (params[0] === '0x0') return { number: '0x0', hash: SEPOLIA.genesisHash };
      if (params[0] === '0xa') return { number: '0xa', hash: anchorHash, transactions: [] };
      if (params[0] === '0xe') return { number: '0xe', hash: '0x' + 'cc'.repeat(32), transactions: [...transactions.keys()] };
      return { number: '0xc', hash: saved.reorg ? anchorHash : blockHash, transactions: [...transactions.keys()] };
    }
    if (method === 'eth_getTransactionByHash') return transactions.get(params[0]) ?? null;
    if (method === 'eth_getTransactionReceipt') return receipts.get(params[0]) ?? null;
    if (method === 'eth_sendRawTransaction') {
      saved.sends++;
      const tx = Transaction.from(params[0]), hashValue = tx.hash;
      assert.equal(saved.journals.at(-1).records.at(-1).transactionHash, hashValue);
      assert.equal(saved.journals.at(-1).records.at(-1).status, 'SIGNED');
      if (saved.mode === 'UNKNOWN') throw new Error('unknown submission');
      const index = transactions.size, sender = roleOf(tx.from), recipient = roleOf(tx.to);
      const includedBlock = saved.mode === 'INCLUDED' ? { blockHash: '0x' + 'cc'.repeat(32), blockNumber: '0xe' } : { blockHash, blockNumber: '0xc' };
      const transaction = { hash: hashValue, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), gas: toQuantity(tx.gasLimit),
        gasPrice: toQuantity(tx.gasPrice), value: toQuantity(tx.value), chainId: toQuantity(tx.chainId), type: '0x0',
        r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.v), ...includedBlock, transactionIndex: toQuantity(index) };
      if (saved.mode === 'PENDING') {
        transactions.set(hashValue, { ...transaction, blockHash: null, blockNumber: null, transactionIndex: null }); return hashValue;
      }
      transactions.set(hashValue, transaction);
      receipts.set(hashValue, { transactionHash: hashValue, from: tx.from, to: tx.to, ...includedBlock, transactionIndex: toQuantity(index),
        status: '0x1', gasUsed: '0x5208', effectiveGasPrice: toQuantity(tx.gasPrice),
        contractAddress: tx.to === null ? getCreateAddress({ from: tx.from, nonce: tx.nonce }) : null, logs: [] });
      nonces[sender] = String(BigInt(nonces[sender]) + 1n); balances[sender] = String(BigInt(balances[sender]) - tx.value - 21000n * tx.gasPrice);
      if (recipient) balances[recipient] = String(BigInt(balances[recipient]) + tx.value);
      if (saved.mode === 'ACCEPTED_LOST') throw new Error('accepted, response lost');
      return hashValue;
    }
    throw new Error(`Unexpected fixture RPC ${method}`);
  };
  const persistAttempt = async value => { saved.attempts.push(structuredClone(value)); await saved.onAttempt?.(value); };
  const persistJournal = async value => { saved.journals.push(structuredClone(value)); await saved.onJournal?.(value); };
  const options = { ...f, rpc, clock: () => saved.now, reserveAttempt: async () => persistAttempt, reserveJournal: async () => persistJournal,
    loadSigner: async context => {
      saved.loads++; assert.equal(saved.journals.at(-1).status, 'RESERVED_BEFORE_SIGNER'); assert.equal(context.profileSha256, f.approvedProfileSha256);
      return async unsigned => { saved.signs++; await saved.onSign?.(unsigned); const { from, ...request } = unsigned; return f.wallets[roleOf(from)].signTransaction(request); };
    }, confirmationOptions: { pollMs: 1, timeoutMs: 10 } };
  return { saved, options, balances, nonces, transactions, receipts, persistAttempt, persistJournal };
}
// This engine fixture models only the documented lease API. Filesystem/inode/fence tests live with the real store.
function memoryStore(binding, m) {
  const entries = [], state = { active: false, claims: 0 };
  const digest = () => sha256(JSON.stringify(entries.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  const store = {
    async readHistory() { assert.equal(state.active, false, 'unsealed claim must HOLD'); return structuredClone(entries); },
    async claim(request) {
      assert.equal(state.active, false); assert.equal(request.historySha256, digest()); state.active = true; state.claims++;
      const ordinal = entries.length, claim = { format: 'dao-budget-sc10-bootstrap-segment-claim-v1', ...binding, ordinal, ...request };
      const claimSha256 = sha256(JSON.stringify(claim) + '\n'); let journalBytes;
      return { ordinal, claimSha256, persistAttempt: m.persistAttempt,
        async persistJournal(value) { assert.equal(state.active, true); await m.persistJournal(value); journalBytes = encode(value); },
        async finish() {
          assert.ok(journalBytes); const journalSha256 = sha256(journalBytes);
          entries.push({ claim, claimSha256, journalBytes, journalSha256,
            seal: { format: 'dao-budget-sc10-bootstrap-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256 } }); state.active = false;
        } };
    }
  };
  function rewrite(index, update) {
    const entry = entries[index], journal = JSON.parse(entry.journalBytes); update(journal, entry);
    entry.claimSha256 = sha256(JSON.stringify(entry.claim) + '\n'); journal.claimSha256 = entry.claimSha256;
    entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes);
    entry.seal.claimSha256 = entry.claimSha256; entry.seal.journalSha256 = entry.journalSha256;
  }
  return { store, entries, state, rewrite };
}
async function campaign({ expireFundingAtFinalReceipt = false } = {}) {
  const f = fixture(), m = machine(f), fundingDispatchTimes = [];
  if (expireFundingAtFinalReceipt) m.saved.onRpc = method => {
    if (method === 'eth_sendRawTransaction') fundingDispatchTimes.push(m.saved.now);
    if (method === 'eth_getTransactionReceipt' && m.saved.sends === 6) m.saved.now = f.now + 300000;
  };
  const funding = await executeCaseStage(m.options), fundingJournalBytes = encode(funding);
  m.saved.onRpc = undefined;
  const options = { ...m.options, campaignId: 'synthetic-campaign', fundingJournalBytes, approvedFundingJournalSha256: sha256(fundingJournalBytes),
    bootstrapAudit: async ({ journal, confirmedPrefix }) => {
      assert.ok(Object.isFrozen(journal)); assert.equal(journal.records.length, confirmedPrefix); m.saved.audits.push(confirmedPrefix);
      await m.saved.onAudit?.(confirmedPrefix); return { synthetic: true, confirmedPrefix };
    } };
  const binding = { caseId: f.profile.caseId, campaignId: options.campaignId, profileSha256: f.approvedProfileSha256,
    accountsSha256: f.approvedAccountsSha256, deploymentSource: SOURCE, helperSha: f.helperSha, deployer: f.accounts.deployer,
    fundingJournalSha256: options.approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
  const ledger = memoryStore(binding, m); options.store = ledger.store;
  const fundingSends = m.saved.sends, fundingSigns = m.saved.signs, fundingLoads = m.saved.loads;
  async function grant(update = {}) {
    const proof = await reconcileBootstrapCampaign(options); assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE');
    const base = JSON.parse(f.authorityBytes); delete base.prerequisiteJournalSha256;
    const authority = { ...base, format: 'dao-budget-sc10-bootstrap-segment-authority-v1', stage: 'BOOTSTRAP', campaignId: options.campaignId,
      sixSignerTrust: 'CONFIRMED_BY_OWNER', sessionId: `segment-${ledger.state.claims}`, createdAt: new Date(m.saved.now).toISOString(),
      expiresAt: new Date(m.saved.now + 300000).toISOString(), fundingJournalSha256: options.approvedFundingJournalSha256,
      fromPrefix: proof.confirmedPrefix, toPrefix: [5, 10, 15, 17].find(end => end > proof.confirmedPrefix), historySha256: proof.historySha256,
      prefixProofSha256: proof.prefixProofSha256, ...update };
    const authorityBytes = encode(authority); return { ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
  }
  return { f, m, options, ledger, grant, fundingSends, fundingSigns, fundingLoads, fundingDispatchTimes };
}

test('four fresh grants retain global operations, original budget and complete no-quote reconciliation', async () => {
  const c = await campaign(); let priorOutflow;
  for (const end of [5, 10, 15, 17]) {
    const options = await c.grant(), journal = await executeBootstrapSegment(options);
    assert.equal(journal.toPrefix, end); assert.equal(journal.records.length, end - journal.fromPrefix);
    assert.equal(journal.records[0].operationId, `bootstrap.${journal.fromPrefix}`);
    assert.equal(journal.status, end === 17 ? 'BOOTSTRAP_K2' : 'SEGMENT_K2');
    const proof = await reconcileBootstrapCampaign(c.options);
    assert.equal(proof.confirmedPrefix, end); assert.equal(proof.records.length, end);
    if (priorOutflow) assert.equal(proof.proof.accounting.fundingOutflowWei, priorOutflow);
    assert.equal(proof.proof.accounting.spentWei.deployer, String(BigInt(6 + Math.min(end, 12)) * 21000n * c.m.saved.quote));
    for (const role of ['A', 'B', 'C', 'D', 'funding']) {
      const count = c.f.profile.bootstrap.slice(0, end).filter(operation => operation.role === role).length;
      assert.equal(proof.proof.accounting.spentWei[role], String(BigInt(count) * 21000n * c.m.saved.quote));
      assert.ok(BigInt(proof.proof.accounting.remainingReserveWei[role]) > 0n);
    }
    priorOutflow = proof.proof.accounting.fundingOutflowWei;
    assert.equal(c.m.saved.sends, c.fundingSends + end, 'no automatic successor');
    await assert.rejects(executeBootstrapSegment(options), { code: 'HISTORY_SHA_MISMATCH' });
  }
  c.m.saved.rpc.length = 0; c.m.saved.quote = cap + 1n;
  const complete = await reconcileBootstrapCampaign(c.options);
  assert.equal(complete.status, 'COMPLETE_K2'); assert.equal(complete.canSign, false); assert.equal(complete.canResume, false);
  assert.equal(c.m.saved.rpc.includes('eth_gasPrice'), false); assert.equal(c.ledger.state.claims, 4);
  assert.ok(BigInt(complete.proof.accounting.remainingReserveWei.A) > 0n, 'DEMO allocation remains reserved');
});

test('expiry cleanly between operations needs a new exact grant to the same boundary', async () => {
  const c = await campaign(), first = await c.grant();
  c.m.saved.onJournal = value => { if (value.stage === 'BOOTSTRAP' && value.records.length === 2 && value.records.at(-1).status === 'CONFIRMED_K2') c.m.saved.now += 300000; };
  await assert.rejects(executeBootstrapSegment(first), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  assert.equal(c.m.saved.sends, c.fundingSends + 2); assert.equal(c.ledger.entries.length, 1);
  const proof = await reconcileBootstrapCampaign(c.options); assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 2);
  assert.equal(JSON.parse(c.ledger.entries[0].journalBytes).records.length, 2);
  c.m.saved.onJournal = undefined;
  const next = await c.grant(); assert.equal(JSON.parse(next.authorityBytes).fromPrefix, 2); assert.equal(JSON.parse(next.authorityBytes).toPrefix, 5);
  await executeBootstrapSegment(next); assert.equal(c.m.saved.sends, c.fundingSends + 5);
  assert.deepEqual(c.ledger.entries.map(entry => JSON.parse(entry.journalBytes).records.map(record => record.operationId)),
    [['bootstrap.0', 'bootstrap.1'], ['bootstrap.2', 'bootstrap.3', 'bootstrap.4']]);
});

test('expiry before/after durable intent, signature, and send gate never retries or hides ambiguity', async () => {
  for (const boundary of ['before-intent', 'after-intent', 'signature', 'signed-persistence', 'before-send', 'after-send']) {
    const c = await campaign(), options = await c.grant();
    if (boundary === 'before-intent') c.m.saved.onRpc = method => { if (method === 'eth_estimateGas') c.m.saved.now += 300000; };
    if (boundary === 'after-intent') c.m.saved.onJournal = value => { if (value.records.at(-1)?.status === 'AWAITING_SIGNER') c.m.saved.now += 300000; };
    if (boundary === 'signature') c.m.saved.onSign = () => { c.m.saved.now += 300000; };
    if (boundary === 'signed-persistence') c.m.saved.onJournal = value => { if (value.records.at(-1)?.status === 'SIGNED') c.m.saved.now += 300000; };
    if (boundary === 'before-send') c.m.saved.onAttempt = value => { if (value.phase === 'SUBMISSION_GATE') c.m.saved.now += 300000; };
    if (boundary === 'after-send') c.m.saved.onJournal = value => { if (value.records.at(-1)?.status === 'SUBMITTED') c.m.saved.now += 300000; };
    await assert.rejects(executeBootstrapSegment(options), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
    c.m.saved.onRpc = c.m.saved.onJournal = c.m.saved.onAttempt = c.m.saved.onSign = undefined;
    const proof = await reconcileBootstrapCampaign(c.options), signed = !['before-intent', 'after-intent'].includes(boundary);
    assert.equal(c.m.saved.sends, c.fundingSends + (boundary === 'after-send' ? 1 : 0));
    assert.equal(c.m.saved.signs, c.fundingSigns + (signed ? 1 : 0));
    assert.equal(proof.status, boundary === 'before-intent' || boundary === 'after-send' ? 'PREFIX_K2_REVIEWABLE'
      : boundary === 'after-intent' ? 'SIGNING_UNKNOWN_HOLD' : 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
    assert.equal(proof.confirmedPrefix, boundary === 'after-send' ? 1 : 0);
    assert.equal(c.ledger.state.claims, 1);
  }
});

test('accepted/lost response resolves only through actual K2; UNKNOWN, pending and included remain holds', async () => {
  for (const mode of ['UNKNOWN', 'PENDING', 'INCLUDED', 'ACCEPTED_LOST']) {
    const c = await campaign(), options = await c.grant(); c.m.saved.mode = mode;
    await assert.rejects(executeBootstrapSegment(options));
    const result = await reconcileBootstrapCampaign(c.options);
    assert.equal(result.status, mode === 'UNKNOWN' ? 'SIGNED_SUBMISSION_UNKNOWN_HOLD' : mode === 'PENDING' ? 'PENDING_HOLD'
      : mode === 'INCLUDED' ? 'INCLUDED_NOT_K2_HOLD' : 'PREFIX_K2_REVIEWABLE');
    assert.equal(c.m.saved.sends, c.fundingSends + 1); assert.equal(c.ledger.state.claims, 1);
    if (mode === 'ACCEPTED_LOST') {
      assert.equal(result.confirmedPrefix, 1); assert.equal(JSON.parse(c.ledger.entries[0].journalBytes).records[0].status, 'SIGNED');
      const next = await c.grant(); c.m.saved.mode = 'K2'; await executeBootstrapSegment(next);
      assert.equal(c.m.saved.sends, c.fundingSends + 5, 'lost response was not resent');
    }
  }
});

test('malformed fresh bindings fail before claims and cannot reset budgets or accept an old proof', async () => {
  for (const update of [{ fromPrefix: 1 }, { toPrefix: 10 }, { totalBudgetWei: '50000000000000000' }, { maxAgeSeconds: 301 },
    { historySha256: '0'.repeat(64) }, { prefixProofSha256: '0'.repeat(64) }, { campaignId: 'different' }, { stage: 'FUNDING' },
    { deploymentSource: '0'.repeat(40) }, { helperSha: '0'.repeat(40) }, { unknown: true }]) {
    const c = await campaign(), options = await c.grant(update);
    await assert.rejects(executeBootstrapSegment(options)); assert.equal(c.ledger.state.claims, 0);
    assert.equal(c.m.saved.loads, c.fundingLoads); assert.equal(c.m.saved.sends, c.fundingSends);
  }
  const c = await campaign(), first = await c.grant(); await executeBootstrapSegment(first);
  const next = await c.grant({ prefixProofSha256: JSON.parse(first.authorityBytes).prefixProofSha256 });
  await assert.rejects(executeBootstrapSegment(next), { code: 'PREFIX_NOT_AUTHORIZED' }); assert.equal(c.ledger.state.claims, 1);
});

test('retained receipt drift, reorg, cap excess, sender balance and nonce drift fail closed without signing', async () => {
  for (const drift of ['receipt', 'reorg', 'cap', 'nonce', 'balance', 'seal', 'funding']) {
    const c = await campaign(); await executeBootstrapSegment(await c.grant());
    const entry = c.ledger.entries[0], journal = JSON.parse(entry.journalBytes), txHash = journal.records[0].transactionHash;
    if (drift === 'receipt') c.m.receipts.set(txHash, { ...c.m.receipts.get(txHash), gasUsed: '0x5209' });
    if (drift === 'reorg') c.m.saved.reorg = true;
    if (drift === 'cap') c.ledger.rewrite(0, value => { value.records[0].unsigned.gasPriceWei = String(cap + 1n); });
    if (drift === 'nonce') c.m.nonces.A = String(BigInt(c.m.nonces.A) + 1n);
    if (drift === 'balance') c.m.balances.A = '0';
    if (drift === 'seal') entry.seal.campaignId = 'replacement';
    if (drift === 'funding') { const funding = JSON.parse(c.options.fundingJournalBytes); funding.records[0].receipt.gasUsed = '0x5209'; c.options.fundingJournalBytes = encode(funding); c.options.approvedFundingJournalSha256 = sha256(c.options.fundingJournalBytes); }
    const signs = c.m.saved.signs, sends = c.m.saved.sends, result = await reconcileBootstrapCampaign(c.options);
    assert.equal(result.status, 'BLOCKED', drift); assert.equal(result.canSign, false);
    assert.equal(c.m.saved.signs, signs); assert.equal(c.m.saved.sends, sends);
  }
});

test('admitted sealed prefix still rechecks both passes and drains before private capability', async () => {
  for (const fault of ['receipt', 'reorg', 'timeout']) {
    const c = await campaign();
    await executeBootstrapSegment(await c.grant());
    const options = await c.grant(), original = options.rpc;
    const hashes = JSON.parse(c.ledger.entries[0].journalBytes).records.map(row => row.transactionHash);
    const before = { ...c.m.saved };
    let reads = 0, active = 0, peak = 0;
    options.rpc = async (method, params = []) => {
      if (!c.ledger.state.active) return original(method, params);
      if (method === 'eth_getTransactionByHash' && hashes.includes(params[0])) {
        peak = Math.max(peak, ++active);
        try { await new Promise(resolve => setImmediate(resolve)); } finally { active--; }
      }
      const result = await original(method, params);
      if (method === 'eth_getTransactionReceipt' && params[0] === hashes[0] && ++reads === 3) {
        if (fault === 'timeout') throw new Error('RPC timeout');
        if (fault === 'receipt') return { ...result, gasUsed: '0x5209' };
        c.m.saved.reorg = true;
      }
      return result;
    };
    await assert.rejects(executeBootstrapSegment(options));
    assert.equal(peak, 4); assert.equal(active, 0); assert.ok(reads >= 3);
    for (const field of ['loads', 'signs', 'sends']) assert.equal(c.m.saved[field], before[field]);
  }
});

test('tip change during postclaim source proof refuses signer loading', async () => {
  const c = await campaign(), options = await c.grant();
  const original = options.rpc;
  let advanced = false;
  c.m.saved.onAudit = () => { advanced = c.ledger.state.active; };
  options.rpc = async (method, params = []) => {
    const result = await original(method, params);
    return advanced && method === 'eth_getBlockByNumber' && params[0] === 'latest'
      ? { ...result, number: '0xd', hash: '0x' + 'dd'.repeat(32) } : result;
  };
  await assert.rejects(executeBootstrapSegment(options), { code: 'BOOTSTRAP_AUDIT_STATE_CHANGED' });
  assert.equal(c.m.saved.loads, c.fundingLoads); assert.equal(c.m.saved.sends, c.fundingSends);
});

test('attempt or journal persistence failure cannot load signer; post-claim proof drift seals real failure', async () => {
  for (const boundary of ['attempt', 'journal', 'post-claim']) {
    const c = await campaign(), options = await c.grant();
    if (boundary === 'attempt') c.m.saved.onAttempt = () => { throw new Error('fsync failure'); };
    if (boundary === 'journal') c.m.saved.onJournal = () => { throw new Error('fsync failure'); };
    if (boundary === 'post-claim') c.m.saved.onJournal = value => { if (!value.records.length) c.m.nonces.A = '99'; };
    await assert.rejects(executeBootstrapSegment(options)); assert.equal(c.m.saved.loads, c.fundingLoads);
    assert.equal(c.m.saved.signs, c.fundingSigns); assert.equal(c.m.saved.sends, c.fundingSends);
    if (boundary === 'post-claim') assert.equal(JSON.parse(c.ledger.entries[0].journalBytes).status, 'FAIL_STOP');
    else assert.equal(c.ledger.state.active, true, 'unsealed crash is not automatically reset or resumable');
  }
});

test('approval bytes and store history are owned before asynchronous mutations', async () => {
  const c = await campaign(), options = await c.grant(); let mutated = false;
  c.m.saved.onAttempt = () => { if (!mutated) { mutated = true; options.profileBytes.fill(0); options.accountsBytes.fill(0); options.authorityBytes.fill(0); options.fundingJournalBytes.fill(0); } };
  const journal = await executeBootstrapSegment(options); assert.equal(journal.status, 'SEGMENT_K2'); assert.equal(journal.records.length, 5);
});

test('execution audit cache invalidates on pending changes and never caches public reconciliation', async () => {
  const c = await campaign(), options = await c.grant();
  c.m.saved.onSign = () => { c.m.saved.pendingMarker = '0x' + 'dd'.repeat(32); };
  c.m.saved.onAudit = () => { if (c.m.saved.signs > c.fundingSigns) throw new Error('new pending state is not approved'); };
  await assert.rejects(executeBootstrapSegment(options), { code: 'CASE_OPERATION_FAILED' });
  assert.equal(c.m.saved.sends, c.fundingSends); assert.equal(c.m.saved.signs, c.fundingSigns + 1);
  c.m.saved.onAudit = c.m.saved.onSign = undefined;
  const unknown = await reconcileBootstrapCampaign(c.options); assert.equal(unknown.status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD');
  const clean = await campaign(); await executeBootstrapSegment(await clean.grant());
  const before = clean.m.saved.audits.length;
  await reconcileBootstrapCampaign(clean.options); await reconcileBootstrapCampaign(clean.options);
  assert.equal(clean.m.saved.audits.length, before + 2);
});

test('source audit changing pending state fails before signer capability', async () => {
  const c = await campaign(), options = await c.grant();
  // The preclaim public proof is uncached; mutate only the postclaim source audit.
  c.m.saved.onAudit = () => { if (c.ledger.state.active) c.m.saved.pendingMarker = '0x' + 'ee'.repeat(32); };
  await assert.rejects(executeBootstrapSegment(options), { code: 'BOOTSTRAP_AUDIT_STATE_CHANGED' });
  assert.equal(c.m.saved.loads, c.fundingLoads); assert.equal(c.m.saved.sends, c.fundingSends);
});

test('retained store bytes, claims and seals are independently snapshotted before RPC', async () => {
  const c = await campaign(); await executeBootstrapSegment(await c.grant());
  c.options.store.readHistory = async () => c.ledger.entries;
  let mutated = false;
  c.m.saved.onRpc = () => {
    if (!mutated) {
      mutated = true; const entry = c.ledger.entries[0];
      entry.journalBytes.fill(0); entry.claim.campaignId = 'mutated'; entry.seal.campaignId = 'mutated';
    }
  };
  const proof = await reconcileBootstrapCampaign(c.options); assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(proof.confirmedPrefix, 5);
  c.m.saved.onRpc = undefined; assert.equal((await reconcileBootstrapCampaign(c.options)).status, 'BLOCKED');
});

test('pure signature reuse never accepts changed r/s/v or unsigned identity after the first proof', async () => {
  for (const boundary of ['before-private', 'after-sign']) for (const field of ['r', 's', 'v', 'nonce']) {
    const c = await campaign(), options = await c.grant();
    const hashValue = JSON.parse(c.options.fundingJournalBytes).records[0].transactionHash;
    let changed = false;
    const mutate = () => {
      if (changed) return; changed = true;
      const tx = c.m.transactions.get(hashValue);
      c.m.transactions.set(hashValue, { ...tx, [field]: field === 'v' ? (tx.v === '0x1b' ? '0x1c' : '0x1b')
        : field === 'nonce' ? toQuantity(BigInt(tx.nonce) + 1n) : '0x' + (field === 'r' ? '11' : '22').repeat(32) });
    };
    if (boundary === 'before-private') c.m.saved.onJournal = value => { if (!value.records.length) mutate(); };
    else c.m.saved.onSign = mutate;
    await assert.rejects(executeBootstrapSegment(options), { code: field === 'nonce'
      ? 'RPC_TRANSACTION_IDENTITY_MISMATCH' : 'RPC_TRANSACTION_SIGNATURE_MISMATCH' });
    assert.equal(changed, true);
    assert.equal(c.m.saved.sends, c.fundingSends, `${boundary}/${field} must never broadcast`);
    assert.equal(c.m.saved.signs, c.fundingSigns + (boundary === 'after-sign' ? 1 : 0));
    assert.equal(c.m.saved.loads, c.fundingLoads + (boundary === 'after-sign' ? 1 : 0));
  }
});

test('F85 completed funding after expiry needs fresh segment authority and full prerequisite proof', async () => {
  const c = await campaign({ expireFundingAtFinalReceipt: true });
  const funding = JSON.parse(c.options.fundingJournalBytes);
  assert.equal(funding.status, 'FUNDED_K2');
  assert.equal(funding.records.length, 6);
  assert.equal(c.m.saved.now, c.f.now + 300000);
  assert.equal(c.fundingDispatchTimes.length, 6);
  assert.ok(c.fundingDispatchTimes.every(time => time < c.f.now + 300000));
  const prefix = await reconcileBootstrapCampaign(c.options);
  assert.equal(prefix.status, 'PREFIX_K2_REVIEWABLE'); assert.equal(prefix.confirmedPrefix, 0);
  assert.equal(prefix.canSign, false); assert.equal(prefix.canSend, false);
  await assert.rejects(executeBootstrapSegment(c.options));
  await assert.rejects(executeBootstrapSegment({ ...c.options, authorityBytes: c.f.authorityBytes,
    approvedAuthoritySha256: c.f.approvedAuthoritySha256 }));
  assert.equal(c.m.saved.loads, c.fundingLoads); assert.equal(c.m.saved.signs, c.fundingSigns);
  assert.equal(c.m.saved.sends, c.fundingSends); assert.equal(c.ledger.state.claims, 0);
  const fresh = await c.grant(), authority = JSON.parse(fresh.authorityBytes);
  assert.ok(Date.parse(authority.createdAt) >= Date.parse(JSON.parse(funding.authorityRaw).expiresAt));
  const result = await executeBootstrapSegment(fresh);
  assert.equal(result.status, 'SEGMENT_K2'); assert.equal(result.fromPrefix, 0); assert.equal(result.toPrefix, 5);
  assert.equal(c.m.saved.sends, c.fundingSends + 5);
  assert.equal((await reconcileBootstrapCampaign(c.options)).confirmedPrefix, 5);
});

test('F85 expired funding status cannot bypass partial, unknown, K2, identity or canonical receipt proof', async () => {
  for (const fault of ['partial', 'pending', 'unknown', 'missing-identity', 'wrong-identity', 'below-k2', 'receipt-drift', 'reorg']) {
    const c = await campaign({ expireFundingAtFinalReceipt: true }), fresh = await c.grant();
    const funding = JSON.parse(c.options.fundingJournalBytes), last = funding.records.at(-1), hashValue = last.transactionHash;
    if (fault === 'partial') { funding.records.pop(); funding.receipts.pop(); }
    if (fault === 'missing-identity') delete last.transactionHash;
    if (fault === 'partial' || fault === 'missing-identity') {
      c.options.fundingJournalBytes = encode(funding); c.options.approvedFundingJournalSha256 = sha256(c.options.fundingJournalBytes);
      fresh.fundingJournalBytes = c.options.fundingJournalBytes; fresh.approvedFundingJournalSha256 = c.options.approvedFundingJournalSha256;
    }
    if (fault === 'pending' || fault === 'unknown') {
      c.m.receipts.delete(hashValue);
      if (fault === 'unknown') c.m.transactions.delete(hashValue);
      else c.m.transactions.set(hashValue, { ...c.m.transactions.get(hashValue), blockHash: null, blockNumber: null, transactionIndex: null });
    }
    if (fault === 'wrong-identity') c.m.transactions.set(hashValue, { ...c.m.transactions.get(hashValue), r: '0x' + '11'.repeat(32) });
    if (fault === 'below-k2') {
      const original = c.options.rpc, rpc = (method, params) => method === 'eth_blockNumber' ? Promise.resolve('0xc') : original(method, params);
      c.options.rpc = fresh.rpc = rpc;
    }
    if (fault === 'receipt-drift') c.m.receipts.set(hashValue, { ...c.m.receipts.get(hashValue), gasUsed: '0x5209' });
    if (fault === 'reorg') c.m.saved.reorg = true;
    const proof = await reconcileBootstrapCampaign(c.options);
    assert.equal(proof.status, 'BLOCKED', fault); assert.equal(proof.canSign, false); assert.equal(proof.canResume, false);
    await assert.rejects(executeBootstrapSegment(fresh), undefined, fault);
    assert.equal(c.m.saved.loads, c.fundingLoads, fault); assert.equal(c.m.saved.signs, c.fundingSigns, fault);
    assert.equal(c.m.saved.sends, c.fundingSends, fault); assert.equal(c.ledger.state.claims, 0, fault);
  }
});

test('bootstrap second-pass receipt proofs retain the whole-prefix barrier and ordered output under reverse completion', async () => {
  const c = await campaign();
  await executeBootstrapSegment(await c.grant());
  const hashes = JSON.parse(c.ledger.entries[0].journalBytes).records.map(record => record.transactionHash);
  const known = new Set(hashes), visits = new Map(), classified = new Set(), pending = [];
  const original = c.options.rpc, turn = () => new Promise(resolve => setImmediate(resolve));
  let firstHash, active = 0, peak = 0;
  const result = reconcileBootstrapCampaign({ ...c.options, rpc: async (method, params = []) => {
    if (method === 'eth_getTransactionByHash' && known.has(params[0])) {
      const visit = (visits.get(params[0]) ?? 0) + 1; visits.set(params[0], visit);
      if (visit === 1) firstHash = params[0];
      if (visit === 2) {
        assert.equal(classified.size, 5, 'bootstrap second pass crossed first-pass K2 classification');
        active++; peak = Math.max(peak, active);
        await new Promise(resolve => pending.push(resolve)); active--;
      }
    }
    const value = await original(method, params);
    if (method === 'eth_blockNumber' && firstHash) { classified.add(firstHash); firstHash = undefined; }
    return value;
  } });
  for (let turns = 0; pending.length < 4 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 4);
  for (const release of pending.splice(0).reverse()) { release(); await turn(); }
  for (let turns = 0; pending.length < 1 && turns < 1000; turns++) await turn();
  assert.equal(pending.length, 1); pending[0]();
  const proof = await result;
  assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode); assert.equal(proof.confirmedPrefix, 5);
  assert.equal(peak, 4); assert.deepEqual(proof.records.map(record => record.transactionHash), hashes);
  assert.equal(c.m.saved.sends, c.fundingSends + 5); assert.equal(proof.canSend, false);
});
