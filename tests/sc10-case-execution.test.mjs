import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir, symlink, link, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { AbiCoder, Interface, Transaction, Wallet, ZeroHash, getCreateAddress, id, keccak256, toQuantity } from 'ethers';
import { CONFIG, SPECS } from '../scripts/governance_local.mjs';
import { SEPOLIA } from '../scripts/governance_sepolia.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256, validateCaseProfile } from '../scripts/sc10_case_profile.mjs';
import { executeCaseStage, reconcileCaseStage, proposeCaseStageSuffix, inspectCaseAttempt } from '../scripts/sc10_case_execution.mjs';
import { createCaseReservations, createSyntheticCaseReservations } from '../scripts/sc10_case_journal.mjs';
const encode = value => Buffer.from(JSON.stringify(value));
const cap = 500000000n, anchorHash = '0x' + 'aa'.repeat(32), blockHash = '0x' + 'bb'.repeat(32);
const coder = AbiCoder.defaultAbiCoder();

// Entirely synthetic bytecode/actors/RPC: no private files, network, deployment or real authority.
function fixture() {
  const wallets = Object.fromEntries(ROLES.map(role => [role, new Wallet(id(`SC10_EXECUTION_UNIT_PUBLIC_TEST_KEY:${role}`))]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: SOURCE, signerOwner: 'dung0611', accounts };
  const accountsBytes = encode(map), accountsSha256 = sha256(accountsBytes), caseId = 'sc10-unit-execution';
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
      from: accounts[role], to, data: data.toLowerCase(), valueWei: '0', nonce, gasEstimate: String(estimate), gasLimit: String((estimate * 120n + 99n) / 100n), createdRole };
    list.push(row); return row;
  }
  for (const role of ['A', 'B', 'C', 'D', 'funding', 'caller']) op('FUNDING', 'deployer', accounts[role], '0x').recipientRole = role;
  const constructors = [
    ['GOV', ['address', 'address', 'address', 'address'], [accounts.A, accounts.B, accounts.C, accounts.D]],
    ['BUD', ['address'], [accounts.funding]], ['Treasury', ['address', 'address'], [c.BUD, accounts.deployer]],
    ['Timelock', ['uint256', 'address[]', 'address[]', 'address'], [CONFIG.minDelay, [], [], accounts.deployer]],
    ['Governor', ['address', 'address', 'address'], [c.GOV, c.Treasury, c.Timelock]],
  ];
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
  const saved = { attempts: [], journals: [], loads: 0, signs: 0, sends: 0, rpc: [], now: f.now, quote: 100000000n, base: 50000000n, estimate: 21000n, mode: 'K2' };
  const roleOf = address => address && ROLES.find(role => f.accounts[role].toLowerCase() === address.toLowerCase());
  const rpc = async (method, params = []) => {
    saved.rpc.push(method);
    if (saved.rpc.length === 1) assert.ok(saved.attempts.at(-1)?.attemptPopulated, 'attempt must precede RPC');
    await saved.onRpc?.(method, params);
    if (method === 'eth_chainId') return toQuantity(11155111);
    if (method === 'eth_blockNumber') return toQuantity(saved.mode === 'INCLUDED' ? 12 : 14);
    if (method === 'eth_gasPrice') return toQuantity(saved.quote);
    if (method === 'eth_getCode') return '0x';
    if (method === 'eth_getBalance') return toQuantity(BigInt(balances[roleOf(params[0])] ?? '0'));
    if (method === 'eth_getTransactionCount') return toQuantity(BigInt(nonces[roleOf(params[0])] ?? '0')
      + (params[1] === 'pending' && saved.mode === 'PENDING' && [...transactions.values()].some(tx => tx.from === params[0]) ? 1n : 0n));
    if (method === 'eth_estimateGas') return toQuantity(saved.estimate);
    if (method === 'eth_getBlockByNumber') {
      if (params[0] === 'pending') return { baseFeePerGas: toQuantity(saved.base), gasLimit: '0x1c9c380' };
      if (params[0] === '0x0') return { number: '0x0', hash: SEPOLIA.genesisHash };
      if (params[0] === '0xa') return { number: '0xa', hash: saved.anchorDrift ? blockHash : anchorHash, transactions: [] };
      return { number: '0xc', hash: saved.reorg ? anchorHash : blockHash, transactions: [...transactions.keys()] };
    }
    if (method === 'eth_getTransactionByHash') return transactions.get(params[0]) ?? null;
    if (method === 'eth_getTransactionReceipt') return receipts.get(params[0]) ?? null;
    if (method === 'eth_sendRawTransaction') {
      saved.sends++;
      const tx = Transaction.from(params[0]), hashValue = tx.hash;
      assert.equal(saved.journals.at(-1).records.at(-1).transactionHash, hashValue);
      assert.equal(saved.journals.at(-1).records.at(-1).status, 'SIGNED');
      if (saved.mode === 'UNKNOWN') throw new Error('ambiguous accepted/lost response');
      const index = transactions.size, sender = roleOf(tx.from), recipient = roleOf(tx.to);
      const transaction = { hash: hashValue, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), gas: toQuantity(tx.gasLimit),
        gasPrice: toQuantity(tx.gasPrice), value: toQuantity(tx.value), chainId: toQuantity(tx.chainId), type: '0x0',
        r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.v), blockHash, blockNumber: '0xc', transactionIndex: toQuantity(index) };
      if (saved.mode === 'PENDING') {
        transactions.set(hashValue, { ...transaction, blockHash: null, blockNumber: null, transactionIndex: null });
        return hashValue;
      }
      transactions.set(hashValue, transaction);
      const receipt = { transactionHash: hashValue, from: tx.from, to: tx.to, blockHash, blockNumber: '0xc', transactionIndex: toQuantity(index),
        status: '0x1', gasUsed: '0x5208', effectiveGasPrice: toQuantity(tx.gasPrice),
        contractAddress: tx.to === null ? getCreateAddress({ from: tx.from, nonce: tx.nonce }) : null, logs: [] };
      receipts.set(hashValue, receipt);
      nonces[sender] = String(BigInt(nonces[sender]) + 1n);
      balances[sender] = String(BigInt(balances[sender]) - tx.value - 21000n * tx.gasPrice);
      if (recipient) balances[recipient] = String(BigInt(balances[recipient]) + tx.value);
      if (saved.mode === 'ACCEPTED_LOST') throw new Error('lost response after acceptance');
      return hashValue;
    }
    throw new Error(`Unexpected fixture RPC ${method}`);
  };
  const options = { ...f, rpc, clock: () => saved.now,
    reserveAttempt: async () => async value => { saved.attempts.push(structuredClone(value)); await saved.onAttempt?.(value); },
    reserveJournal: async () => { if (saved.reserveFailure) throw new Error('journal reservation failure'); return async value => {
      saved.journals.push(structuredClone(value)); await saved.onJournal?.(value);
    }; },
    loadSigner: async context => {
      saved.loads++;
      assert.equal(saved.journals.at(-1).status, 'RESERVED_BEFORE_SIGNER'); assert.equal(context.profileSha256, f.approvedProfileSha256);
      return async unsigned => { saved.signs++; await saved.onSign?.(unsigned); const { from, ...request } = unsigned; return f.wallets[roleOf(from)].signTransaction(request); };
    }, confirmationOptions: { pollMs: 1, timeoutMs: 10 } };
  const reconcile = journal => { const journalBytes = encode(journal); return reconcileCaseStage({ ...f, journalBytes, approvedJournalSha256: sha256(journalBytes), rpc }); };
  return { saved, options, reconcile, balances, nonces, transactions, receipts };
}

test('profile-driven nonzero nonces, variable values/gas and full funding K2; readonly complete never quotes', async () => {
  const f = fixture(), m = machine(f), journal = await executeCaseStage(m.options);
  assert.equal(journal.status, 'FUNDED_K2'); assert.equal(m.saved.signs, 6); assert.equal(m.saved.sends, 6);
  assert.equal(journal.records[0].unsigned.nonce, '3'); assert.notEqual(journal.records[0].unsigned.gasLimit, journal.records[1].unsigned.gasLimit);
  assert.ok(Object.isFrozen(journal.records[0].unsigned)); assert.ok(!JSON.stringify(journal).includes('serialized'));
  m.saved.quote = cap + 1n; m.saved.rpc.length = 0;
  assert.equal((await m.reconcile(journal)).status, 'COMPLETE_K2'); assert.ok(!m.saved.rpc.includes('eth_gasPrice'));
});

test('F85-TV2-01 post-loading persistence rechecks expiry and public state before private load', async t => {
  for (const boundary of ['exact-expiry', 'after-expiry', 'anchor', 'actor', 'async-gate-expiry']) {
    await t.test(boundary, async () => {
      const f = fixture(), m = machine(f); let armed = false;
      m.saved.onAttempt = async value => {
        if (value.phase !== 'LOADING_SIGNER') return;
        armed = true;
        if (boundary === 'exact-expiry') m.saved.now = f.now + 300000;
        if (boundary === 'after-expiry') m.saved.now = f.now + 300001;
        if (boundary === 'anchor') m.saved.anchorDrift = true;
        if (boundary === 'actor') m.nonces.A = '99';
      };
      m.saved.onRpc = async method => {
        if (armed && boundary === 'async-gate-expiry' && method === 'eth_getBalance') {
          await Promise.resolve(); m.saved.now = f.now + 300000;
        }
      };
      await assert.rejects(executeCaseStage(m.options));
      assert.equal(m.saved.loads, 0); assert.equal(m.saved.signs, 0); assert.equal(m.saved.sends, 0);
      const durable = m.saved.journals.at(-1);
      assert.equal(durable.status, 'FAIL_STOP'); assert.equal(durable.records.length, 0);
      assert.equal(m.saved.attempts.at(-1).canResume, false);
      const result = await m.reconcile(durable);
      assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(result.canResume, false);
      assert.equal(m.saved.loads, 0); assert.equal(m.saved.sends, 0);
    });
  }
});

test('F85-TV2-02 final authorized funding receipt crosses expiry and persists factual completion', async t => {
  for (const offset of [300000, 300001]) await t.test(String(offset), async () => {
    const f = fixture(), m = machine(f), dispatchTimes = [];
    m.saved.onRpc = async method => {
      if (method === 'eth_sendRawTransaction') dispatchTimes.push(m.saved.now);
      if (method === 'eth_getTransactionReceipt' && m.saved.sends === 6) m.saved.now = f.now + offset;
    };
    const funding = await executeCaseStage(m.options);
    assert.equal(funding.status, 'FUNDED_K2'); assert.equal(m.saved.journals.at(-1).status, 'FUNDED_K2');
    assert.equal(funding.records.length, 6); assert.ok(funding.records.every(row => row.status === 'CONFIRMED_K2'));
    assert.equal(dispatchTimes.length, 6); assert.ok(dispatchTimes.every(now => now < f.now + 300000));
    assert.equal(m.saved.loads, 1); assert.equal(m.saved.signs, 6); assert.equal(m.saved.sends, 6);
    const complete = await m.reconcile(funding);
    assert.equal(complete.status, 'COMPLETE_K2'); assert.equal(complete.canSign, false);
    assert.equal(complete.canSend, false); assert.equal(complete.canResume, false);
    const prerequisiteJournalBytes = encode(funding);
    const authority = { ...JSON.parse(f.authorityBytes), stage: 'BOOTSTRAP', sessionId: 'fresh-after-funding',
      sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: sha256(prerequisiteJournalBytes) };
    const options = { ...m.options, stage: 'BOOTSTRAP', prerequisiteJournalBytes,
      approvedPrerequisiteJournalSha256: sha256(prerequisiteJournalBytes), bootstrapAudit: async () => ({ fixtureProof: true }) };
    for (const grant of [JSON.parse(f.authorityBytes), authority]) {
      const authorityBytes = encode(grant);
      await assert.rejects(executeCaseStage({ ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) }));
      assert.equal(m.saved.loads, 1); assert.equal(m.saved.signs, 6); assert.equal(m.saved.sends, 6);
    }
    m.saved.onRpc = undefined;
    authority.createdAt = new Date(m.saved.now).toISOString();
    authority.expiresAt = new Date(m.saved.now + 300000).toISOString();
    const authorityBytes = encode(authority);
    const bootstrap = await executeCaseStage({ ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) });
    assert.equal(bootstrap.status, 'BOOTSTRAP_K2'); assert.equal(bootstrap.records.length, 17);
    assert.equal(m.saved.loads, 2); assert.equal(m.saved.signs, 23); assert.equal(m.saved.sends, 23);
    for (const hash of funding.records.map(row => row.transactionHash)) assert.ok(m.transactions.has(hash));
  });
});

test('F85 funding completion status never replaces full bootstrap prerequisite proof', async t => {
  for (const corruption of ['partial', 'pending', 'unknown', 'missing-identity', 'wrong-identity', 'K2', 'reorg', 'changed-receipt']) {
    await t.test(corruption, async () => {
      const f = fixture(), m = machine(f), funding = structuredClone(await executeCaseStage(m.options));
      const tail = funding.records.at(-1), hash = tail.transactionHash;
      if (corruption === 'partial') funding.records.pop();
      if (corruption === 'pending' || corruption === 'unknown') {
        tail.status = 'SIGNED'; delete tail.receipt; m.receipts.delete(hash);
        if (corruption === 'unknown') m.transactions.delete(hash);
        else Object.assign(m.transactions.get(hash), { blockHash: null, blockNumber: null, transactionIndex: null });
      }
      if (corruption === 'missing-identity') delete tail.transactionHash;
      if (corruption === 'wrong-identity') m.transactions.get(hash).r = ZeroHash;
      if (corruption === 'K2') m.saved.mode = 'INCLUDED';
      if (corruption === 'reorg') m.saved.reorg = true;
      if (corruption === 'changed-receipt') m.receipts.get(hash).gasUsed = '0x5209';
      const prerequisiteJournalBytes = encode(funding);
      const authorityBytes = encode({ ...JSON.parse(f.authorityBytes), stage: 'BOOTSTRAP', sessionId: 'reject-forged-completion',
        sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: sha256(prerequisiteJournalBytes) });
      await assert.rejects(executeCaseStage({ ...m.options, stage: 'BOOTSTRAP', authorityBytes,
        approvedAuthoritySha256: sha256(authorityBytes), prerequisiteJournalBytes,
        approvedPrerequisiteJournalSha256: sha256(prerequisiteJournalBytes), bootstrapAudit: async () => ({ fixtureProof: true }) }),
      { code: 'FUNDING_PREREQUISITE_NOT_COMPLETE' });
      assert.equal(m.saved.loads, 1); assert.equal(m.saved.signs, 6); assert.equal(m.saved.sends, 6);
    });
  }
});

test('F85 whole BOOTSTRAP retains terminal expiry guard after its final K2 receipt', async () => {
  const f = fixture(), m = machine(f), funding = await executeCaseStage(m.options);
  const prerequisiteJournalBytes = encode(funding);
  const authorityBytes = encode({ ...JSON.parse(f.authorityBytes), stage: 'BOOTSTRAP', sessionId: 'whole-bootstrap-terminal-expiry',
    sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: sha256(prerequisiteJournalBytes) });
  m.saved.onRpc = async method => {
    if (method === 'eth_getTransactionReceipt' && m.saved.sends === 23) m.saved.now = f.now + 300000;
  };
  const options = { ...m.options, stage: 'BOOTSTRAP', authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    prerequisiteJournalBytes, approvedPrerequisiteJournalSha256: sha256(prerequisiteJournalBytes),
    bootstrapAudit: async () => ({ fixtureProof: true }) };
  await assert.rejects(executeCaseStage(options), error => {
    assert.equal(error.code, 'AUTHORITY_EXPIRED_OR_FUTURE');
    assert.equal(error.failureEvidence.phase, 'FINAL_RECONCILIATION'); return true;
  });
  const journal = m.saved.journals.at(-1);
  assert.equal(journal.status, 'FAIL_STOP'); assert.equal(journal.records.length, 17);
  assert.ok(journal.records.every(row => row.status === 'CONFIRMED_K2'));
  const journalBytes = encode(journal);
  assert.equal((await reconcileCaseStage({ ...options, journalBytes, approvedJournalSha256: sha256(journalBytes) })).status, 'COMPLETE_K2');
  assert.equal(m.saved.loads, 2); assert.equal(m.saved.signs, 23); assert.equal(m.saved.sends, 23);
});

test('strict raw approvals and duplicate keys fail before attempt, RPC or signer', async () => {
  for (const mutate of [f => ({ authorityBytes: Buffer.concat([f.authorityBytes, Buffer.from(' ')]) }), f => {
    const authorityBytes = Buffer.from(f.authorityBytes.toString().replace('{', '{"stage":"FUNDING",'));
    return { authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
  }]) {
    const f = fixture(), m = machine(f);
    await assert.rejects(executeCaseStage({ ...m.options, ...mutate(f) }), error => {
      assert.equal(error.failureEvidence.attemptReservationAttempted, false); return true;
    });
    assert.equal(m.saved.rpc.length, 0); assert.equal(m.saved.signs, 0);
  }
});

test('attempt population failure and journal reservation failure never load signer', async () => {
  const f = fixture();
  for (const phase of ['attempt', 'journal']) {
    const m = machine(f);
    if (phase === 'attempt') m.saved.onAttempt = () => { throw new Error('disk'); }; else m.saved.reserveFailure = true;
    await assert.rejects(executeCaseStage(m.options), error => {
      assert.equal(error.failureEvidence.signerLoadAttempted, false); assert.ok(Object.isFrozen(error.failureEvidence)); return true;
    });
    assert.equal(m.saved.signs, 0); if (phase === 'attempt') assert.equal(m.saved.rpc.length, 0);
  }
});

test('expiry after journal, signature and signed persistence freezes fail-stop state with no send', async () => {
  for (const boundary of ['reserved', 'sign', 'signedPersisted']) {
    const f = fixture(), m = machine(f);
    if (boundary === 'sign') m.saved.onSign = () => { m.saved.now += 300001; };
    else m.saved.onJournal = value => { if (boundary === 'reserved' || value.records.at(-1)?.status === 'SIGNED') m.saved.now += 300001; };
    await assert.rejects(executeCaseStage(m.options), error => {
      assert.equal(error.code, 'AUTHORITY_EXPIRED_OR_FUTURE'); assert.equal(error.failureEvidence.journalPopulated, true);
      if (boundary === 'signedPersisted') assert.equal(error.failureEvidence.signedIdentityPersisted, true); return true;
    });
    assert.equal(m.saved.sends, 0); assert.equal(m.saved.journals.at(-1).status, 'FAIL_STOP');
  }
});

test('post-sign drift, fee and gas budgets fail before submission without replacements', async () => {
  for (const change of [m => { m.nonces.A = '3'; }, m => { m.saved.quote = cap + 1n; }, m => { m.saved.estimate = 1000000n; }, m => { m.saved.base = 200000000n; }]) {
    const m = machine(fixture()); m.saved.onSign = () => change(m);
    await assert.rejects(executeCaseStage(m.options)); assert.equal(m.saved.signs, 1); assert.equal(m.saved.sends, 0);
    assert.equal(m.saved.journals.at(-1).records.length, 1);
  }
});

test('raw signed identity substitution is rejected and never persisted', async () => {
  const f = fixture(), m = machine(f);
  m.options.loadSigner = async () => async unsigned => { const { from, ...request } = unsigned; return f.wallets.deployer.signTransaction({ ...request, value: request.value + 1n }); };
  await assert.rejects(executeCaseStage(m.options), { code: 'SIGNED_TRANSACTION_MISMATCH' });
  assert.equal(m.saved.sends, 0); assert.equal(m.saved.journals.at(-1).records[0].transactionHash, undefined);
});

test('unknown and accepted/lost submission are never retried; canonical partial prefix is reviewable only', async () => {
  for (const mode of ['UNKNOWN', 'ACCEPTED_LOST']) {
    const f = fixture(), m = machine(f); m.saved.mode = mode;
    await assert.rejects(executeCaseStage(m.options)); assert.equal(m.saved.sends, 1); assert.equal(m.saved.signs, 1);
    const journal = m.saved.journals.at(-1), result = await m.reconcile(journal);
    assert.equal(result.status, mode === 'UNKNOWN' ? 'SIGNED_SUBMISSION_UNKNOWN_HOLD' : 'PARTIAL_REVIEWABLE_NOT_AUTHORIZED');
    assert.equal(result.confirmedPrefix, mode === 'UNKNOWN' ? 0 : 1); assert.equal(result.canResume, false);
    assert.equal(m.saved.sends, 1);
  }
});

test('unsigned intents block suffix proposals even with unchanged nonce and a confirmed prefix', async () => {
  const f = fixture(), m = machine(f);
  m.saved.onJournal = value => { if (value.records.length === 2) throw new Error('disk after second unsigned'); };
  await assert.rejects(executeCaseStage(m.options));
  const journal = m.saved.journals.at(-1), journalBytes = encode(journal);
  const result = await m.reconcile(journal);
  assert.equal(result.status, 'SIGNING_UNKNOWN_HOLD'); assert.equal(result.confirmedPrefix, 1);
  assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(result.canResume, false);
  await assert.rejects(proposeCaseStageSuffix({ ...f, journalBytes, approvedJournalSha256: sha256(journalBytes), rpc: m.options.rpc }),
    { code: 'SUFFIX_NOT_REVIEWABLE' });
  assert.equal(m.saved.sends, 1);
});

test('clean confirmed-prefix suffix proposals bind original approvals and cannot spend', async () => {
  const f = fixture(), m = machine(f);
  m.saved.onJournal = value => { if (value.records.length === 1 && value.records[0].status === 'CONFIRMED_K2') throw new Error('stop after confirmed prefix'); };
  await assert.rejects(executeCaseStage(m.options));
  const journal = m.saved.journals.at(-1), journalBytes = encode(journal);
  assert.equal(journal.records.length, 1);
  const proposal = await proposeCaseStageSuffix({ ...f, journalBytes, approvedJournalSha256: sha256(journalBytes), rpc: m.options.rpc });
  assert.equal(proposal.status, 'PROPOSED_UNSIGNED_NOT_AUTHORIZED'); assert.equal(proposal.confirmedPrefix, 1);
  assert.equal(proposal.originalAuthoritySha256, f.approvedAuthoritySha256); assert.equal(proposal.originalJournalSha256, sha256(journalBytes));
  assert.equal(proposal.remaining.length, 5); assert.equal(proposal.canSign, false); assert.equal(proposal.canSend, false); assert.equal(proposal.canResume, false);
  assert.equal(m.saved.sends, 1);
});

test('reorg, wrong signature, nonce drift, receipt budget excess and journal gaps block readonly reconciliation', async () => {
  for (const corruption of ['reorg', 'signature', 'nonce', 'budget', 'gap']) {
    const f = fixture(), m = machine(f), journal = structuredClone(await executeCaseStage(m.options));
    if (corruption === 'reorg') m.saved.reorg = true;
    if (corruption === 'signature') m.transactions.get(journal.records[0].transactionHash).r = ZeroHash;
    if (corruption === 'nonce') m.nonces.A = '99';
    if (corruption === 'budget') m.receipts.get(journal.records[0].transactionHash).gasUsed = '0xffffff';
    if (corruption === 'gap') journal.records.splice(1, 1);
    assert.equal((await m.reconcile(journal)).status, 'BLOCKED');
  }
});

test('noncanonical RPC quantity, expired authority, and missing bootstrap prerequisite fail closed', async () => {
  const f = fixture(), m = machine(f);
  await assert.rejects(executeCaseStage({ ...m.options, rpc: async () => '0x01' }), { code: 'NONCANONICAL_RPC_QUANTITY' });
  await assert.rejects(executeCaseStage({ ...m.options, clock: () => f.now + 300000 }), { code: 'AUTHORITY_EXPIRED_OR_FUTURE' });
  await assert.rejects(executeCaseStage({ ...m.options, stage: 'DEMO' }), { code: 'INVALID_EXECUTION_STAGE' });
});

async function pathFixture() {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-case-journal-unit-'));
  const inputPaths = await Promise.all(['profile', 'accounts', 'authority'].map(async name => { const path = join(directory, name + '.json'); await writeFile(path, '{}', { mode: 0o600 }); return path; }));
  return { directory, inputPaths, ledgerDirectory: join(directory, 'ledger'), journalPath: join(directory, 'journal.json'), caseId: 'unit-ledger-case', profileSha256: '1'.repeat(64), stage: 'FUNDING', deployer: new Wallet(id('ledger-synthetic-key')).address };
}

test('durable case/stage lock survives alternate output/profile and retains populated failure metadata', async () => {
  const options = await pathFixture(), reservation = await createSyntheticCaseReservations(options), persist = await reservation.reserveAttempt();
  const value = { format: 'test', caseId: options.caseId, profileSha256: options.profileSha256, stage: options.stage, signAttempted: true };
  await persist(value);
  await assert.rejects(persist({ ...value, signAttempted: false }), { code: 'NONMONOTONIC_CASE_ATTEMPT' });
  await assert.rejects(createSyntheticCaseReservations({ ...options, journalPath: join(options.directory, 'other.json'), profileSha256: '2'.repeat(64) }), { code: 'CASE_PATH_ALREADY_EXISTS' });
  await assert.rejects(createSyntheticCaseReservations({ ...options, journalPath: join(options.directory, 'renamed.json'), caseId: 'renamed-case', profileSha256: '3'.repeat(64) }), { code: 'CASE_PATH_ALREADY_EXISTS' });
  const journal = await reservation.reserveJournal(); await journal(value);
  assert.equal(JSON.parse(await readFile(options.journalPath)).signAttempted, true); assert.equal((await lstat(options.journalPath)).mode & 0o777, 0o600);
});

test('path aliases/symlinks/overwrites reject before ledger creation; production root cannot be overridden', async () => {
  for (const kind of ['symlink', 'hardlink', 'output', 'noncanonical', 'parent']) {
    const options = await pathFixture();
    if (kind === 'symlink') { const path = join(options.directory, 'alias.json'); await symlink(options.inputPaths[0], path); options.inputPaths[0] = path; }
    if (kind === 'hardlink') { const path = join(options.directory, 'alias.json'); await link(options.inputPaths[0], path); options.inputPaths[0] = path; }
    if (kind === 'output') await writeFile(options.journalPath, 'preserve');
    if (kind === 'noncanonical') options.journalPath = options.directory + '/./journal.json';
    if (kind === 'parent') { await mkdir(join(options.directory, 'real'), { mode: 0o700 }); await symlink(join(options.directory, 'real'), join(options.directory, 'alias')); options.journalPath = join(options.directory, 'alias', 'journal.json'); }
    await assert.rejects(createSyntheticCaseReservations(options));
    await assert.rejects(lstat(options.ledgerDirectory), { code: 'ENOENT' });
  }
  assert.throws(() => createCaseReservations({ ledgerDirectory: '/tmp/not-production' }), { code: 'FIXED_CASE_LEDGER_REQUIRED' });
});

test('attempt-only inspection is proof-bound, cannot reset guard, and rejects any private capability flag', async () => {
  const f = fixture(), m = machine(f);
  m.saved.quote = cap + 1n;
  await assert.rejects(executeCaseStage(m.options));
  const attempt = m.saved.attempts.at(-1);
  const inspect = value => { const attemptBytes = encode(value); return inspectCaseAttempt({ ...f, attemptBytes, approvedAttemptSha256: sha256(attemptBytes) }); };
  const proof = inspect(attempt);
  assert.equal(proof.status, 'PRE_JOURNAL_REVIEWABLE_NOT_AUTHORIZED'); assert.equal(proof.guardMayBeReset, false);
  for (const flag of ['journalReservationAttempted', 'signerLoadAttempted', 'signAttempted', 'signedIdentityPersisted', 'submitAttempted'])
    assert.equal(inspect({ ...attempt, [flag]: true }).status, 'HOLD');
  assert.equal(inspect({ ...attempt, authoritySha256: null }).status, 'HOLD');
});

test('pending and included-not-K2 identities are readonly holds, never suffix authority', async () => {
  for (const mode of ['PENDING', 'INCLUDED']) {
    const f = fixture(), m = machine(f); m.saved.mode = mode;
    await assert.rejects(executeCaseStage(m.options));
    const journal = m.saved.journals.at(-1), result = await m.reconcile(journal);
    assert.equal(result.status, mode === 'PENDING' ? 'PENDING_HOLD' : 'INCLUDED_NOT_K2_HOLD');
    assert.equal(result.confirmedPrefix, 0); assert.equal(result.canSend, false); assert.equal(m.saved.sends, 1);
  }
});

test('17 bootstrap actions require separate authority, funding proof and prefix callbacks; no funding authority crossover', async () => {
  const f = fixture(), m = machine(f), funding = await executeCaseStage(m.options), prerequisiteJournalBytes = encode(funding);
  const authority = { ...JSON.parse(f.authorityBytes), stage: 'BOOTSTRAP', sessionId: 'bootstrap-unit', sixSignerTrust: 'CONFIRMED_BY_OWNER',
    prerequisiteJournalSha256: sha256(prerequisiteJournalBytes) };
  const authorityBytes = encode(authority), prefixes = [];
  const options = { ...m.options, stage: 'BOOTSTRAP', authorityBytes, approvedAuthoritySha256: sha256(authorityBytes),
    prerequisiteJournalBytes, approvedPrerequisiteJournalSha256: sha256(prerequisiteJournalBytes),
    bootstrapAudit: async ({ context, journal, confirmedPrefix }) => {
      assert.ok(Object.isFrozen(journal)); assert.equal(context.profileSha256, f.approvedProfileSha256);
      assert.equal(journal.records.slice(0, confirmedPrefix).length, confirmedPrefix); prefixes.push(confirmedPrefix);
      return { fixtureProof: true, confirmedPrefix };
    } };
  await assert.rejects(executeCaseStage({ ...options, authorityBytes: f.authorityBytes, approvedAuthoritySha256: f.approvedAuthoritySha256 }), { code: 'INVALID_AUTHORITY_SCHEMA' });
  await assert.rejects(executeCaseStage({ ...options, bootstrapAudit: undefined }), { code: 'BOOTSTRAP_PREREQUISITE_REQUIRED' });
  const bootstrap = await executeCaseStage(options);
  assert.equal(bootstrap.status, 'BOOTSTRAP_K2'); assert.equal(bootstrap.records.length, 17); assert.equal(m.saved.sends, 23);
  assert.equal(bootstrap.records[0].unsigned.nonce, '9'); assert.ok(prefixes.includes(10)); assert.ok(prefixes.includes(12)); assert.ok(prefixes.includes(17));
  assert.equal(bootstrap.prerequisiteJournalSha256, sha256(prerequisiteJournalBytes)); assert.equal(bootstrap.authoritySha256, sha256(authorityBytes));
});

test('post-sign failure retains signed hash and monotonic actual send flag remains false', async () => {
  const f = fixture(), m = machine(f); m.saved.onSign = () => { m.saved.now += 300001; };
  await assert.rejects(executeCaseStage(m.options), error => {
    assert.equal(error.failureEvidence.signAttempted, true); assert.equal(error.failureEvidence.signedIdentityPersisted, true);
    assert.equal(error.failureEvidence.submitAttempted, false); return true;
  });
  const journal = m.saved.journals.at(-1); assert.match(journal.records[0].transactionHash, /^0x[0-9a-f]{64}$/);
  assert.equal((await m.reconcile(journal)).status, 'SIGNED_SUBMISSION_UNKNOWN_HOLD'); assert.equal(m.saved.sends, 0);
});

test('unsigned-persistence nonce drift and attempt-write expiry never invoke signer', async () => {
  for (const boundary of ['unsigned', 'attempt']) {
    const f = fixture(), m = machine(f);
    if (boundary === 'unsigned') m.saved.onJournal = value => { if (value.records.length) m.nonces.A = '9'; };
    else m.saved.onAttempt = value => { if (value.phase === 'PRE_SIGN_PERSISTED_GATE') m.saved.now += 300000; };
    await assert.rejects(executeCaseStage(m.options), error => { assert.equal(error.failureEvidence.signAttempted, false); return true; });
    assert.equal(m.saved.signs, 0); assert.equal(m.saved.sends, 0);
  }
});

test('durable journal inode replacement cannot be overwritten by a later persistence', async () => {
  const options = await pathFixture(), reservation = await createSyntheticCaseReservations(options), attempt = await reservation.reserveAttempt();
  const value = { caseId: options.caseId, profileSha256: options.profileSha256, stage: options.stage };
  await attempt(value);
  const persist = await reservation.reserveJournal(); await persist(value);
  const alias = join(options.directory, 'hardlink-journal.json'); await link(options.journalPath, alias);
  await assert.rejects(persist(value), { code: 'CASE_JOURNAL_REPLACED_OR_ALIASED' });
  assert.deepEqual(JSON.parse(await readFile(alias)), value);
});

test('caller buffer mutations after reservation cannot alter owned profile, map or authority', async () => {
  const f = fixture(), m = machine(f); let mutated = false;
  m.saved.onAttempt = () => {
    if (!mutated) { mutated = true; f.profileBytes.fill(0); f.accountsBytes.fill(0); f.authorityBytes.fill(0); }
  };
  const journal = await executeCaseStage(m.options);
  assert.equal(journal.status, 'FUNDED_K2'); assert.equal(m.saved.sends, 6);
  assert.equal(journal.profileSha256, f.approvedProfileSha256); assert.equal(journal.authoritySha256, f.approvedAuthoritySha256);
});

test('signature computed then callback throws is a signing-unknown hold, including stale durable intent and failed failure-persistence', async () => {
  for (const failurePersistenceThrows of [false, true]) {
    const f = fixture(), m = machine(f); let signatureComputed = false;
    if (failurePersistenceThrows) {
      const reserve = m.options.reserveJournal;
      m.options.reserveJournal = async () => {
        const persist = await reserve();
        return async journal => { if (journal.status === 'FAIL_STOP') throw new Error('failure persistence unavailable'); await persist(journal); };
      };
    }
    m.options.loadSigner = async () => async unsigned => {
      const { from, ...request } = unsigned;
      const raw = await f.wallets.deployer.signTransaction(request);
      assert.equal(Transaction.from(raw).isSigned(), true); signatureComputed = true;
      throw new Error('callback lost a computed signature');
    };
    await assert.rejects(executeCaseStage(m.options), error => {
      assert.equal(error.failureEvidence.signAttempted, true); assert.equal(error.failureEvidence.signedIdentityPersisted, false);
      assert.equal(error.failureEvidence.submitAttempted, false); return true;
    });
    assert.equal(signatureComputed, true); assert.equal(m.saved.sends, 0);
    const stale = m.saved.journals.find(journal => journal.records.length === 1 && journal.records[0].status === 'AWAITING_SIGNER');
    assert.equal(stale.records[0].signAttempted, false); assert.equal(stale.failure, undefined);
    for (const journal of [m.saved.journals.at(-1), stale]) {
      assert.equal(journal.records[0].transactionHash, undefined);
      const result = await m.reconcile(journal);
      assert.equal(result.status, 'SIGNING_UNKNOWN_HOLD'); assert.equal(result.confirmedPrefix, 0);
      assert.equal(result.canSign, false); assert.equal(result.canSend, false); assert.equal(result.canResume, false);
      const journalBytes = encode(journal);
      await assert.rejects(proposeCaseStageSuffix({ ...f, journalBytes, approvedJournalSha256: sha256(journalBytes), rpc: m.options.rpc }),
        { code: 'SUFFIX_NOT_REVIEWABLE' });
    }
    assert.equal(m.saved.sends, 0);
  }
});

test('cached bootstrap state cannot hide a new head or pending-state change after signing', async () => {
  for (const change of ['head', 'pending-state']) {
    const f = fixture(), m = machine(f), funding = await executeCaseStage(m.options);
    const prerequisiteJournalBytes = encode(funding);
    const authorityBytes = encode({ ...JSON.parse(f.authorityBytes), stage: 'BOOTSTRAP', sessionId: 'cache-invalidation',
      sixSignerTrust: 'CONFIRMED_BY_OWNER', prerequisiteJournalSha256: sha256(prerequisiteJournalBytes) });
    let changed = false;
    const baseRpc = m.options.rpc;
    const rpc = async (method, params = []) => {
      const result = await baseRpc(method, params);
      if (changed && method === 'eth_getBlockByNumber' && params[0] === (change === 'head' ? 'latest' : 'pending'))
        return { ...result, ...(change === 'head' ? { hash: '0x' + '11'.repeat(32) } : { stateRoot: '0x' + '22'.repeat(32) }) };
      return result;
    };
    m.saved.onSign = () => { changed = true; };
    await assert.rejects(executeCaseStage({ ...m.options, rpc, stage: 'BOOTSTRAP', authorityBytes,
      approvedAuthoritySha256: sha256(authorityBytes), prerequisiteJournalBytes,
      approvedPrerequisiteJournalSha256: sha256(prerequisiteJournalBytes),
      bootstrapAudit: async () => { if (changed) throw new Error('Changed source state must be audited'); return {}; } }),
      error => { assert.equal(error.failureEvidence.signedIdentityPersisted, true); return true; });
    assert.equal(m.saved.sends, 6, 'No bootstrap broadcast after audit state changes');
    assert.ok(m.saved.journals.at(-1).records[0].transactionHash, 'Preserve returned signed identity');
  }
});
