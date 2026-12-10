import assert from 'node:assert/strict';
import { AbiCoder, Interface, Transaction, Wallet, ZeroHash, getCreateAddress, id, keccak256, toQuantity } from 'ethers';
import { CONFIG, SPECS } from '../../scripts/governance_local.mjs';
import { SEPOLIA } from '../../scripts/governance_sepolia.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { reconcileFundingCampaign } from '../../scripts/sc10_case_execution.mjs';
import { profileLifetimeSeconds, PROFILE_TTL300 } from '../../scripts/sc10_authority_policy.mjs';
import { selectedFundingBudget } from '../../scripts/sc10_funding_budget.mjs';
export const encode = value => Buffer.from(JSON.stringify(value));
export const cap = 500000000n;
const anchorHash = '0x' + 'aa'.repeat(32), blockHash = '0x' + 'bb'.repeat(32), coder = AbiCoder.defaultAbiCoder();

// Public deterministic test keys; this helper has no filesystem, socket or provider access.
export function fundingFixture(segmentSize = 2, profileFormat = PROFILE_TTL300) {
  const wallets = Object.fromEntries(ROLES.map(role => [role, new Wallet(id(`SC10_FUNDING_CONTINUATION_PUBLIC_TEST_KEY:${role}`))]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  const map = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: SOURCE, signerOwner: 'dung0611', accounts };
  const accountsBytes = encode(map), accountsSha256 = sha256(accountsBytes), caseId = 'sc10-funding-unit';
  const initialNonces = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '3' : '2']));
  const initialBalancesWei = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '50000000000000000' : '0']));
  const creates = Object.keys(SPECS).map((role, i) => ({ role, address: getCreateAddress({ from: accounts.deployer, nonce: 9 + i }), nonce: String(9 + i) }));
  const c = Object.fromEntries(creates.map(row => [row.role, row.address])), next = { ...initialNonces }, funding = [], bootstrap = [], demo = [];
  function op(stage, role, to, data, createdRole = null) {
    const list = stage === 'FUNDING' ? funding : stage === 'BOOTSTRAP' ? bootstrap : demo;
    const index = list.length, nonce = next[role]; next[role] = String(BigInt(nonce) + 1n);
    const gas = 21000n + BigInt(index) * 100n;
    const row = { id: `${stage.toLowerCase()}.${index}`, stage, role, recipientRole: null, label: `synthetic ${stage} ${index}`,
      from: accounts[role], to, data: data.toLowerCase(), valueWei: '0', nonce, gasEstimate: String(gas), gasLimit: String((gas * 120n + 99n) / 100n), createdRole };
    list.push(row); return row;
  }
  for (const role of ['A', 'B', 'C', 'D', 'funding', 'caller']) op('FUNDING', 'deployer', accounts[role], '0x').recipientRole = role;
  for (const [role, types, args] of [['GOV', ['address', 'address', 'address', 'address'], [accounts.A, accounts.B, accounts.C, accounts.D]],
    ['BUD', ['address'], [accounts.funding]], ['Treasury', ['address', 'address'], [c.BUD, accounts.deployer]],
    ['Timelock', ['uint256', 'address[]', 'address[]', 'address'], [CONFIG.minDelay, [], [], accounts.deployer]],
    ['Governor', ['address', 'address', 'address'], [c.GOV, c.Treasury, c.Timelock]]]) op('BOOTSTRAP', 'deployer', null, '0x6000' + coder.encode(types, args).slice(2), role);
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
    const description = `${caseId} ${accountsSha256} ${SOURCE} ${kind}`, targets = [c.Treasury], values = ['0'];
    const calldatas = [treasury.encodeFunctionData('disburse', [id(description + ' | requestId'), accounts.recipient, 1n])];
    const args = [targets, values, calldatas, id(description)];
    return { description, args, proposalId: BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], args))) };
  }
  const executed = proposal('executed'), defeated = proposal('defeated');
  call('A', c.Governor, governor, 'propose', [...executed.args.slice(0, 3), executed.description], 'DEMO');
  call('A', c.Governor, governor, 'castVote', [executed.proposalId, 1], 'DEMO');
  call('B', c.Governor, governor, 'castVote', [executed.proposalId, 1], 'DEMO');
  call('caller', c.Governor, governor, 'queue', executed.args, 'DEMO');
  call('caller', c.Governor, governor, 'execute', executed.args, 'DEMO');
  call('D', c.Governor, governor, 'propose', [...defeated.args.slice(0, 3), defeated.description], 'DEMO');
  call('D', c.Governor, governor, 'castVote', [defeated.proposalId, 1], 'DEMO');
  const all = [...funding, ...bootstrap, ...demo], cost = role => all.filter(row => row.role === role).reduce((sum, row) => sum + BigInt(row.gasLimit) * cap, 0n);
  for (const row of funding) row.valueWei = String(cost(row.recipientRole) + (cost(row.recipientRole) + 19n) / 20n);
  const total = ROLES.reduce((sum, role) => sum + cost(role) + (cost(role) + 19n) / 20n, 0n);
  const outflow = funding.reduce((sum, row) => sum + BigInt(row.valueWei) + BigInt(row.gasLimit) * cap, 0n);
  const artifacts = Object.fromEntries(Object.keys(SPECS).map(role => [role, { compiler: { version: '0.8.37+commit.f401782d' }, settings: { evmVersion: 'osaka', optimizer: { enabled: true, runs: 200 } }, sha256: '1'.repeat(64), abiSha256: '2'.repeat(64), creationBytecodeSha256: sha256('0x6000'), runtimeBytecodeSha256: '3'.repeat(64) }]));
  const provenance = { sourceCommit: SOURCE, sourceHashes: {}, artifacts }, testnetScripts = {};
  const manifestTemplate = { format: SEPOLIA.format, chainId: '11155111', network: SEPOLIA, sourceCommit: SOURCE, provenance, testnetScripts,
    roleMap: map, accounts, confirmations: '2', config: CONFIG, contracts: Object.fromEntries(creates.map(row => [row.role, { address: row.address, abiVersion: SPECS[row.role].abiVersion }])),
    transactions: [], receipts: [], mode: 'SEPOLIA', status: 'IN_PROGRESS' };
  const ttlSeconds = profileLifetimeSeconds(profileFormat);
  const profile = { format: profileFormat, caseId, owner: 'dung0611', deploymentSource: SOURCE, chainId: '11155111', endpoint: ENDPOINT,
    accountsSha256, basisSha256: '4'.repeat(64), provenanceSha256: '5'.repeat(64), manifestSha256: '6'.repeat(64),
    policy: { feeCapWei: String(cap), ttlSeconds, confirmations: 2, gasPaddingNumerator: 120, gasPaddingDenominator: 100, planningCeilingWei: '50000000000000000' },
    totalBudgetWei: String(total), fundingOutflowCapWei: String(outflow), reserveAfterFundingWei: String(total - outflow), initialNonces, initialBalancesWei,
    creates, funding, bootstrap, demo, manifestTemplate, sourceBindings: { sourceHashes: {}, artifacts, testnetScripts } };
  const profileBytes = encode(profile), approval = { profileBytes, accountsBytes, approvedProfileSha256: sha256(profileBytes), approvedAccountsSha256: accountsSha256 };
  validateCaseProfile(approval);
  const now = Date.parse('2026-12-05T10:00:00.000Z'), helperSha = '7'.repeat(40), campaignId = 'synthetic-funding';
  const binding = { caseId, campaignId, profileSha256: approval.approvedProfileSha256, accountsSha256, deploymentSource: SOURCE,
    helperSha, deployer: accounts.deployer, segmentSize, stage: 'FUNDING', chainId: '11155111' };
  const balances = { ...initialBalancesWei }, nonces = { ...initialNonces }, transactions = new Map(), receipts = new Map();
  const saved = { attempts: [], journals: [], loads: 0, signs: 0, sends: 0, rpc: [], now, quote: 100000000n, mode: 'K2' };
  const roleOf = address => address && ROLES.find(role => accounts[role].toLowerCase() === address.toLowerCase());
  const rpc = async (method, params = []) => {
    saved.rpc.push(method); await saved.onRpc?.(method, params);
    if (method === 'eth_chainId') return toQuantity(11155111);
    if (method === 'eth_blockNumber') return '0xe';
    if (method === 'eth_gasPrice') return toQuantity(saved.quote);
    if (method === 'eth_getCode') return '0x';
    if (method === 'eth_getBalance') return toQuantity(BigInt(params[1] === '0xa' && roleOf(params[0]) === 'deployer' ? initialBalancesWei.deployer : balances[roleOf(params[0])] ?? '0'));
    if (method === 'eth_getTransactionCount') return toQuantity(BigInt(nonces[roleOf(params[0])] ?? '0')
      + (params[1] === 'pending' && [...transactions.values()].some(tx => tx.from.toLowerCase() === params[0].toLowerCase() && tx.blockNumber === null) ? 1n : 0n));
    if (method === 'eth_estimateGas') return '0x5208';
    if (method === 'eth_getBlockByNumber') {
      if (params[0] === 'pending') return { baseFeePerGas: '0x2faf080', gasLimit: '0x1c9c380' };
      if (params[0] === '0x0') return { number: '0x0', hash: SEPOLIA.genesisHash };
      if (params[0] === '0xa') return { number: '0xa', hash: anchorHash, transactions: [] };
      if (params[0] === '0xe') return { number: '0xe', hash: '0x' + 'cc'.repeat(32), transactions: [...transactions.keys()] };
      return { number: '0xc', hash: saved.reorg ? anchorHash : blockHash, transactions: [...transactions.keys()] };
    }
    if (method === 'eth_getTransactionByHash') return transactions.get(params[0]) ?? null;
    if (method === 'eth_getTransactionReceipt') return receipts.get(params[0]) ?? null;
    if (method === 'eth_sendRawTransaction') {
      saved.sends++; const tx = Transaction.from(params[0]), hashValue = tx.hash;
      assert.equal(saved.journals.at(-1).records.at(-1).transactionHash, hashValue);
      assert.equal(saved.journals.at(-1).records.at(-1).status, 'SIGNED');
      if (saved.mode === 'UNKNOWN') throw new Error('synthetic unknown submission');
      const index = transactions.size, sender = roleOf(tx.from), recipient = roleOf(tx.to);
      const included = saved.mode === 'INCLUDED' ? { blockHash: '0x' + 'cc'.repeat(32), blockNumber: '0xe' } : { blockHash, blockNumber: '0xc' };
      const transaction = { hash: hashValue, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice),
        value: toQuantity(tx.value), chainId: toQuantity(tx.chainId), type: '0x0', r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.v), ...included, transactionIndex: toQuantity(index) };
      if (saved.mode === 'PENDING') { transactions.set(hashValue, { ...transaction, blockHash: null, blockNumber: null, transactionIndex: null }); return hashValue; }
      transactions.set(hashValue, transaction);
      receipts.set(hashValue, { transactionHash: hashValue, from: tx.from, to: tx.to, ...included, transactionIndex: toQuantity(index), status: '0x1', gasUsed: '0x5208',
        effectiveGasPrice: toQuantity(tx.gasPrice), contractAddress: tx.to === null ? getCreateAddress({ from: tx.from, nonce: tx.nonce }) : null, logs: [] });
      nonces[sender] = String(BigInt(nonces[sender]) + 1n); balances[sender] = String(BigInt(balances[sender]) - tx.value - 21000n * tx.gasPrice);
      if (recipient) balances[recipient] = String(BigInt(balances[recipient]) + tx.value);
      if (saved.mode === 'ACCEPTED_LOST') throw new Error('synthetic accepted response lost');
      return hashValue;
    }
    throw new Error(`Unexpected synthetic RPC ${method}`);
  };
  const entries = [], state = { active: false, claims: 0, finishes: 0 };
  const digest = () => sha256(JSON.stringify(entries.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  const store = {
    async readHistory() { assert.equal(state.active, false, 'unsealed claim HOLD'); return structuredClone(entries); },
    async claim(request) {
      assert.equal(state.active, false); assert.equal(request.historySha256, digest()); state.active = true; state.claims++;
      await saved.onClaim?.();
      const ordinal = entries.length, directoryIdentity = `1:${100 + ordinal}`, claim = { format: 'dao-budget-sc10-funding-segment-claim-v1', ...binding,
        ordinal, ...request, directoryIdentity, fileIdentity: `1:${200 + ordinal}` };
      const claimSha256 = sha256(JSON.stringify(claim) + '\n'); let journalBytes, attemptBytes;
      return { ordinal, claimSha256,
        async persistAttempt(value) { saved.attempts.push(structuredClone(value)); await saved.onAttempt?.(value); attemptBytes = encode(value); },
        async persistJournal(value) { saved.journals.push(structuredClone(value)); await saved.onJournal?.(value); journalBytes = encode(value); },
        async finish() {
          state.finishes++; await saved.onFinish?.(); assert.ok(journalBytes && attemptBytes);
          const journalSha256 = sha256(journalBytes), attemptSha256 = sha256(attemptBytes);
          entries.push({ claim, claimSha256, journalBytes, journalSha256, attemptBytes, attemptSha256,
            seal: { format: 'dao-budget-sc10-funding-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256, attemptSha256,
              claimIdentity: claim.fileIdentity, journalIdentity: `1:${300 + ordinal}`, attemptIdentity: `1:${400 + ordinal}`, directoryIdentity, fileIdentity: `1:${500 + ordinal}` } });
          state.active = false;
        } };
    }
  };
  const options = { ...approval, helperSha, campaignId, segmentSize, store, rpc, clock: () => saved.now,
    loadSigner: async () => { saved.loads++; await saved.onLoad?.(); return async unsigned => { saved.signs++; await saved.onSign?.(unsigned); const { from, ...request } = unsigned; return wallets[roleOf(from)].signTransaction(request); }; },
    confirmationOptions: { pollMs: 1, timeoutMs: 10 } };
  async function grant(update = {}) {
    const proof = await reconcileFundingCampaign(options); assert.equal(proof.status, 'PREFIX_K2_REVIEWABLE', proof.errorCode);
    const fromPrefix = proof.confirmedPrefix, toPrefix = Math.min(6, (Math.floor(fromPrefix / segmentSize) + 1) * segmentSize);
    const authority = { format: ttlSeconds === 720 ? 'dao-budget-sc10-funding-segment-authority-v5'
      : ttlSeconds === 480 ? 'dao-budget-sc10-funding-segment-authority-v3' : 'dao-budget-sc10-funding-segment-authority-v1',
      ...(ttlSeconds === 720 ? { deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1',
        beforeClaimMs: 300000, beforePrivateMs: 240000, beforeSignMs: 120000, beforeDispatchMs: 30000 },
      remainingPathBudget: selectedFundingBudget(fromPrefix, toPrefix) } :
      // Explicit fake-only admission for new synthetic V3 executions.
      ttlSeconds === 480 ? { deadlineAdmission: { format: 'dao-budget-sc10-deadline-admission-v1',
        beforeClaimMs: 4000, beforePrivateMs: 3000, beforeSignMs: 2000, beforeDispatchMs: 1000 } } : {}),
      caseId, campaignId, profileSha256: approval.approvedProfileSha256, accountsSha256,
      deploymentSource: SOURCE, helperSha, owner: profile.owner, stage: 'FUNDING', segmentSize, sessionId: `grant-${state.claims}`,
      createdAt: new Date(saved.now).toISOString(), expiresAt: new Date(saved.now + ttlSeconds * 1000).toISOString(), maxAgeSeconds: ttlSeconds,
      feeCapWei: String(cap), fundingOutflowCapWei: String(outflow), totalBudgetWei: String(total), anchor: { number: '10', hash: anchorHash },
      custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER', fromPrefix, toPrefix, historySha256: proof.historySha256,
      prefixProofSha256: proof.prefixProofSha256, ...update };
    const authorityBytes = encode(authority); return { ...options, authorityBytes, approvedAuthoritySha256: sha256(authorityBytes) };
  }
  function rewrite(index, update) {
    const entry = entries[index], journal = JSON.parse(entry.journalBytes), attempt = JSON.parse(entry.attemptBytes);
    update(journal, attempt, entry); entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes);
    entry.attemptBytes = encode(attempt); entry.attemptSha256 = sha256(entry.attemptBytes);
    entry.seal.journalSha256 = entry.journalSha256; entry.seal.attemptSha256 = entry.attemptSha256;
  }
  return { options, profile, accounts, wallets, binding, saved, entries, state, balances, nonces, transactions, receipts, grant, rewrite };
}
