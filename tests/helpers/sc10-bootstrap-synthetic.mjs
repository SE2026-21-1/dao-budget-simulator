import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AbiCoder, ContractFactory, Interface, Transaction, Wallet, ZeroAddress, ZeroHash, concat, getCreateAddress, id, keccak256, toBeHex, toQuantity } from 'ethers';
import { beaconRoots, codeFrame } from '../../scripts/sc10_code_frame.mjs';
import { SOURCE, ENDPOINT, ROLES, sha256, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { auditCaseBootstrapPrefix } from '../../scripts/sc10_case_bootstrap.mjs';

// Public, read-only exact-source checkout; no compilation, native prefunding or RPC sends.
const root = process.env.SC10_SOURCE_ROOT ?? '/home/ptdung/dao-sc10-deploy-e17ef61';
const { loadProject, CONFIG, SPECS, constructorArgs } = await import(pathToFileURL(join(root, 'scripts/governance_local.mjs')).href);
const { SEPOLIA } = await import(pathToFileURL(join(root, 'scripts/governance_sepolia.mjs')).href);
const { artifacts, provenance } = await loadProject(root);
assert.equal(provenance.sourceCommit, SOURCE);
const keys = Object.keys(SPECS), voters = ['A', 'B', 'C', 'D'];
const roleNames = ['deployer', 'funding', 'A', 'B', 'C', 'D', 'caller', 'recipient', 'outsider'];
const wallets = Object.fromEntries(roleNames.map((role, index) => [role, new Wallet(`0x${BigInt(123 + index).toString(16).padStart(64, '0')}`)]));
const accounts = Object.fromEntries(roleNames.map(role => [role, wallets[role].address]));
const lower = value => value.toLowerCase();
const interfaces = Object.fromEntries(keys.map(key => [key, new Interface(artifacts[key].abi)]));
const allocation = [400n, 300n, 200n, 100n].map(value => value * 10n ** 18n);
const testnetScripts = {};
for (const name of ['governance_sepolia.mjs', 'deploy_sepolia.mjs', 'check_roles_sepolia.mjs', 'preflight_sepolia.mjs', 'sepolia_cli.mjs', 'smoke_lifecycle.mjs'])
  testnetScripts[`scripts/${name}`] = sha256(await readFile(join(root, 'scripts', name)));

async function basis() {
  const initialNonces = Object.fromEntries(roleNames.map((role, index) => [role, String(index + 2)]));
  const creates = keys.map((role, index) => ({ role, nonce: String(BigInt(initialNonces.deployer) + 6n + BigInt(index)),
    address: getCreateAddress({ from: accounts.deployer, nonce: BigInt(initialNonces.deployer) + 6n + BigInt(index) }) }));
  const contracts = Object.fromEntries(creates.map(item => [item.role, { address: item.address, abiVersion: SPECS[item.role].abiVersion }]));
  const roleMap = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111', approvedSourceCommit: SOURCE, signerOwner: 'synthetic-unit-fixture', accounts };
  const manifestTemplate = { format: SEPOLIA.format, chainId: '11155111', sourceCommit: SOURCE, network: { ...SEPOLIA },
    confirmations: '2', provenance, testnetScripts, accounts, roleMap, contracts, config: { ...CONFIG },
    transactions: [], receipts: [], mode: 'SEPOLIA', status: 'IN_PROGRESS' };
  const nonces = { ...initialNonces, deployer: String(BigInt(initialNonces.deployer) + 6n) }, bootstrap = [];
  function operation(key, data, role, createdRole = null) {
    const index = bootstrap.length;
    bootstrap.push({ id: `bootstrap-${index + 1}`, stage: 'BOOTSTRAP', role, recipientRole: null, label: createdRole ? `deploy ${key}` : `${key}.${interfaces[key].parseTransaction({ data }).name}`,
      from: accounts[role], to: createdRole ? null : contracts[key].address, data: data.toLowerCase(), valueWei: '0', nonce: nonces[role],
      gasEstimate: '100000', gasLimit: '120000', createdRole });
    nonces[role] = String(BigInt(nonces[role]) + 1n);
  }
  for (const key of keys) operation(key, (await new ContractFactory(artifacts[key].abi, artifacts[key].bytecode.object)
    .getDeployTransaction(...constructorArgs(key, manifestTemplate))).data, 'deployer', key);
  const call = (key, method, args, role = 'deployer') => operation(key, interfaces[key].encodeFunctionData(method, args), role);
  call('Treasury', 'grantRole', [id('SPENDER_ROLE'), contracts.Timelock.address]);
  call('Treasury', 'grantRole', [ZeroHash, contracts.Timelock.address]);
  for (const name of ['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE']) call('Timelock', 'grantRole', [id(name), contracts.Governor.address]);
  call('Treasury', 'renounceRole', [ZeroHash, accounts.deployer]);
  call('Timelock', 'renounceRole', [ZeroHash, accounts.deployer]);
  for (const name of voters) call('GOV', 'delegate', [accounts[name]], name);
  call('BUD', 'transfer', [contracts.Treasury.address, CONFIG.treasurySeed], 'funding');
  const profile = { caseId: 'synthetic-arbitrary-prefix', deploymentSource: SOURCE, initialNonces, creates, bootstrap, manifestTemplate,
    policy: { feeCapWei: '500000000' } };
  const records = [], transactions = {};
  for (const [index, op] of bootstrap.entries()) {
    const blockNumber = toQuantity(10 + index * 3), blockHash = id(`block-${10 + index * 3}`);
    const raw = await wallets[op.role].signTransaction({ type: 0, chainId: 11155111n, nonce: Number(op.nonce), to: op.to,
      data: op.data, value: 0n, gasLimit: BigInt(op.gasLimit), gasPrice: 100000000n });
    const tx = Transaction.from(raw);
    transactions[tx.hash] = { hash: tx.hash, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), value: '0x0',
      gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice), chainId: toQuantity(tx.chainId), type: '0x0',
      r: tx.signature.r, s: tx.signature.s, v: toQuantity(tx.signature.networkV), blockNumber, blockHash, transactionIndex: '0x0' };
    const receipt = { transactionHash: tx.hash, status: '0x1', blockNumber, blockHash, transactionIndex: '0x0', gasUsed: '0x10000',
      contractAddress: index < 5 ? creates[index].address : null, logs: [] };
    function event(key, name, args) {
      const encoded = interfaces[key].encodeEventLog(interfaces[key].getEvent(name), args);
      receipt.logs.push({ address: contracts[key].address, ...encoded, blockNumber, blockHash, transactionHash: tx.hash,
        transactionIndex: '0x0', logIndex: toQuantity(receipt.logs.length), removed: false });
    }
    if (index === 0) for (const [i, name] of voters.entries()) event('GOV', 'Transfer', [ZeroAddress, accounts[name], allocation[i]]);
    if (index === 1) event('BUD', 'Transfer', [ZeroAddress, accounts.funding, CONFIG.budSupply]);
    if (index === 2) event('Treasury', 'RoleGranted', [ZeroHash, accounts.deployer, accounts.deployer]);
    if (index === 3) {
      event('Timelock', 'RoleGranted', [ZeroHash, contracts.Timelock.address, accounts.deployer]);
      event('Timelock', 'RoleGranted', [ZeroHash, accounts.deployer, accounts.deployer]);
      event('Timelock', 'MinDelayChange', [0, CONFIG.minDelay]);
    }
    if (index >= 5 && index < 12) {
      const key = index < 7 || index === 10 ? 'Treasury' : 'Timelock';
      const parsed = interfaces[key].parseTransaction({ data: op.data });
      event(key, index < 10 ? 'RoleGranted' : 'RoleRevoked', [...parsed.args, accounts.deployer]);
    }
    if (index >= 12 && index < 16) {
      event('GOV', 'DelegateChanged', [accounts[voters[index - 12]], ZeroAddress, accounts[voters[index - 12]]]);
      event('GOV', 'DelegateVotesChanged', [accounts[voters[index - 12]], 0, allocation[index - 12]]);
    }
    if (index === 16) event('BUD', 'Transfer', [accounts.funding, contracts.Treasury.address, CONFIG.treasurySeed]);
    records.push({ operationId: op.id, status: 'CONFIRMED_K2', transactionHash: tx.hash, receipt,
      unsigned: { from: op.from, to: op.to, data: op.data, valueWei: op.valueWei, nonce: op.nonce, gasLimit: op.gasLimit, gasPriceWei: '100000000' } });
  }
  return { profile, records, transactions };
}
const base = await basis();

function fixture(prefix) {
  const { profile, records, transactions } = structuredClone(base);
  const context = { profile, accounts, profileSha256: 'a'.repeat(64), accountsSha256: 'b'.repeat(64) };
  const journal = { caseId: profile.caseId, stage: 'BOOTSTRAP', profileSha256: context.profileSha256,
    accountsSha256: context.accountsSha256, records: structuredClone(records.slice(0, prefix)) };
  const tip = prefix ? 12 + (prefix - 1) * 3 : 8;
  const activeReceipts = records.slice(0, prefix).map(record => record.receipt);
  const contracts = profile.manifestTemplate.contracts;
  const addresses = Object.fromEntries(keys.map(key => [key, lower(contracts[key].address)]));
  const at = tag => tag === 'latest' || tag === 'pending' ? tip : Number(BigInt(tag));
  const prefixAt = height => activeReceipts.filter(receipt => Number(BigInt(receipt.blockNumber)) <= height).length;
  const calls = [];
  const roleSnapshots = new Map();
  const rpc = async (method, params = []) => {
    calls.push([method, structuredClone(params)]);
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'eth_blockNumber') return toQuantity(tip);
    if (method === 'eth_getBlockByNumber') {
      const number = at(params[0]);
      return { number: toQuantity(number), hash: number ? id(`block-${number}`) : SEPOLIA.genesisHash,
        parentHash: number > 1 ? id(`block-${number - 1}`) : SEPOLIA.genesisHash,
        timestamp: toQuantity(1000 + number), transactions: activeReceipts.filter(receipt => Number(BigInt(receipt.blockNumber)) === number).map(receipt => receipt.transactionHash) };
    }
    if (method === 'eth_getTransactionByHash') return activeReceipts.some(receipt => receipt.transactionHash === params[0]) ? structuredClone(transactions[params[0]]) : null;
    if (method === 'eth_getTransactionReceipt') return structuredClone(activeReceipts.find(receipt => receipt.transactionHash === params[0]) ?? null);
    if (method === 'eth_getTransactionCount') {
      const role = roleNames.find(role => lower(accounts[role]) === lower(params[0]));
      assert.ok(role, 'Unit fixture only queries known actor nonces');
      return toQuantity(BigInt(profile.initialNonces[role]) + (role === 'deployer' ? 6n : 0n)
        + BigInt(profile.bootstrap.slice(0, prefixAt(at(params[1]))).filter(op => op.role === role).length));
    }
    if (method === 'eth_getCode') {
      if (params[0] === beaconRoots) return '0x6000';
      const index = keys.findIndex(key => addresses[key] === lower(params[0]));
      return index >= 0 && index < prefixAt(at(params[1])) ? artifacts[keys[index]].deployedBytecode.object : '0x';
    }
    if (method === 'eth_getLogs') {
      const filter = params[0];
      return structuredClone(activeReceipts.flatMap(receipt => receipt.logs).filter(log => lower(log.address) === lower(filter.address)
        && BigInt(log.blockNumber) >= BigInt(filter.fromBlock) && BigInt(log.blockNumber) <= BigInt(filter.toBlock)
        && (!filter.topics || filter.topics[0].includes(log.topics[0]))));
    }
    if (method === 'eth_call') {
      if (!params[0].to) {
        assert.deepEqual(params[0], codeFrame([...Object.values(accounts), ...profile.creates.map(c => c.address)]));
        const height = params[1] === 'pending' ? tip + 1 : at(params[1]);
        return concat([toBeHex(height, 32), keccak256('0x6000'), ...roleNames.map(() => keccak256('0x')),
          ...keys.map((key, i) => i < prefixAt(height) ? keccak256(artifacts[key].deployedBytecode.object) : ZeroHash)]);
      }
      const key = keys.find(key => addresses[key] === lower(params[0].to)), iface = interfaces[key];
      const parsed = iface.parseTransaction({ data: params[0].data });
      const n = prefixAt(at(params[1])), name = parsed.name;
      const args = parsed.args, candidate = args.length && typeof args[0] === 'string' ? lower(args[0]) : null;
      let value;
      if (name === 'budgetToken') value = contracts.BUD.address;
      else if (name === 'token') value = contracts.GOV.address;
      else if (name === 'treasury') value = contracts.Treasury.address;
      else if (name === 'timelock') value = contracts.Timelock.address;
      else if (name === 'name') value = key === 'GOV' ? 'Governance Token' : key === 'BUD' ? 'Budget Token' : 'BudgetGovernor';
      else if (name === 'symbol') value = key;
      else if (name === 'CLOCK_MODE') value = CONFIG.clockMode;
      else if (name === 'decimals') value = 18n;
      else if (name === 'totalSupply') value = key === 'GOV' ? CONFIG.govSupply : CONFIG.budSupply;
      else if (name === 'clock') value = 1000 + at(params[1]);
      else if (name === 'getPastTotalSupply') value = BigInt(args[0]) < 1000n + BigInt(records[0].receipt.blockNumber) ? 0n : BigInt(CONFIG.govSupply);
      else if (name === 'quorumNumerator') value = args.length && BigInt(args[0]) < 1000n + BigInt(records[4].receipt.blockNumber) ? 0n : BigInt(CONFIG.quorumNumerator);
      else if (name === 'quorum') value = BigInt(args[0]) < 1000n + BigInt(records[4].receipt.blockNumber) ? 0n : 200n * 10n ** 18n;
      else if (['proposalThreshold', 'votingDelay', 'votingPeriod', 'quorumDenominator'].includes(name)) value = CONFIG[name];
      else if (name === 'getMinDelay') value = CONFIG.minDelay;
      else if (name === 'DEFAULT_ADMIN_ROLE' || name === 'getRoleAdmin') value = ZeroHash;
      else if (name.endsWith('_ROLE')) value = id(name);
      else if (name === 'balanceOf') {
        const voter = voters.findIndex(role => lower(accounts[role]) === candidate);
        value = key === 'GOV' ? voter >= 0 ? allocation[voter] : 0n
          : candidate === lower(accounts.funding) ? BigInt(CONFIG.budSupply) - (n === 17 ? BigInt(CONFIG.treasurySeed) : 0n)
            : candidate === addresses.Treasury && n === 17 ? BigInt(CONFIG.treasurySeed) : 0n;
      } else if (name === 'delegates' || name === 'getVotes') {
        const voter = voters.findIndex(role => lower(accounts[role]) === candidate), delegated = voter >= 0 && n > 12 + voter;
        value = name === 'delegates' ? delegated ? accounts[voters[voter]] : ZeroAddress : delegated ? allocation[voter] : 0n;
      } else if (name === 'hasRole') {
        const snapshotKey = `${key}:${n}`;
        if (!roleSnapshots.has(snapshotKey)) {
          const holders = new Map();
          for (const log of activeReceipts.slice(0, n).flatMap(receipt => receipt.logs)) {
            if (lower(log.address) !== addresses[key]) continue;
            const event = iface.parseLog(log);
            if (['RoleGranted', 'RoleRevoked'].includes(event.name))
              holders.set(`${event.args.role}:${lower(event.args.account)}`, event.name === 'RoleGranted');
          }
          roleSnapshots.set(snapshotKey, holders);
        }
        value = roleSnapshots.get(snapshotKey).get(`${args[0]}:${lower(args[1])}`) ?? false;
      } else throw new Error(`Unexpected source audit getter ${key}.${name}`);
      return iface.encodeFunctionResult(parsed.fragment, [value]);
    }
    throw new Error(`Non-read-only/unimplemented RPC method ${method}`);
  };
  return { context, journal, rpc, root, confirmedPrefix: prefix, activeReceipts, transactions, calls };
}

const encode = value => Buffer.from(JSON.stringify(value));
const historyHash = history => sha256(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
const coder = AbiCoder.defaultAbiCoder();

/** Deterministic fake-RPC complete campaign, never actual Sepolia evidence. */
export async function campaignFixture(prefix = 17, alterProfile = () => {}, caseId) {
  const f = fixture(prefix), p = f.context.profile;
  if (caseId !== undefined) p.caseId = f.journal.caseId = caseId;
  p.manifestTemplate.roleMap.signerOwner = 'dung0611';
  const accountsBytes = encode(p.manifestTemplate.roleMap), accountsSha256 = sha256(accountsBytes);
  const next = { ...p.initialNonces }, funding = [], demo = [];
  const operation = (list, stage, role, to, data, recipientRole = null) => {
    const gasEstimate = stage === 'FUNDING' ? 21000n : 100000n;
    const op = { id: `${stage.toLowerCase()}.${list.length}`, stage, role, recipientRole,
      label: `SYNTHETIC NOT A REAL DEPLOYMENT ${stage} ${list.length}`, from: accounts[role], to, data: data.toLowerCase(),
      valueWei: '0', nonce: next[role], gasEstimate: String(gasEstimate), gasLimit: String(gasEstimate * 120n / 100n), createdRole: null };
    next[role] = String(BigInt(next[role]) + 1n); list.push(op); return op;
  };
  for (const role of ['A', 'B', 'C', 'D', 'funding', 'caller']) operation(funding, 'FUNDING', 'deployer', accounts[role], '0x', role);
  for (const op of p.bootstrap) next[op.role] = String(BigInt(next[op.role]) + 1n);
  const c = Object.fromEntries(p.creates.map(row => [row.role, row.address]));
  const governor = new Interface(artifacts.Governor.abi), treasury = new Interface(artifacts.Treasury.abi);
  const call = (role, method, args) => operation(demo, 'DEMO', role, c.Governor, governor.encodeFunctionData(method, args));
  function proposal(kind) {
    const description = `${p.caseId} ${accountsSha256} ${SOURCE} ${kind}`;
    const args = [[c.Treasury], ['0'], [treasury.encodeFunctionData('disburse', [id(description + ' | requestId'), accounts.recipient, 1n])], id(description)];
    const proposalId = BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], args)));
    return { description, args, proposalId };
  }
  const executed = proposal('executed'), defeated = proposal('defeated');
  call('A', 'propose', [...executed.args.slice(0, 3), executed.description]);
  call('A', 'castVote', [executed.proposalId, 1]); call('B', 'castVote', [executed.proposalId, 1]);
  call('caller', 'queue', executed.args); call('caller', 'execute', executed.args);
  call('D', 'propose', [...defeated.args.slice(0, 3), defeated.description]); call('D', 'castVote', [defeated.proposalId, 1]);
  const all = [...funding, ...p.bootstrap, ...demo], cap = 500000000n;
  const cost = role => all.filter(op => op.role === role).reduce((sum, op) => sum + BigInt(op.gasLimit) * cap, 0n);
  for (const op of funding) op.valueWei = String(cost(op.recipientRole) + (cost(op.recipientRole) + 19n) / 20n);
  const total = ROLES.reduce((sum, role) => sum + cost(role) + (cost(role) + 19n) / 20n, 0n);
  const outflow = funding.reduce((sum, op) => sum + BigInt(op.valueWei) + BigInt(op.gasLimit) * cap, 0n);
  const initialBalancesWei = Object.fromEntries(ROLES.map(role => [role, role === 'deployer' ? '50000000000000000' : '0']));
  const profile = { format: 'dao-budget-sc10-case-profile-v1', caseId: p.caseId, owner: 'dung0611', deploymentSource: SOURCE,
    chainId: '11155111', endpoint: ENDPOINT, accountsSha256, basisSha256: '1'.repeat(64), provenanceSha256: '2'.repeat(64), manifestSha256: '3'.repeat(64),
    policy: { feeCapWei: String(cap), ttlSeconds: 300, confirmations: 2, gasPaddingNumerator: 120, gasPaddingDenominator: 100, planningCeilingWei: '50000000000000000' },
    totalBudgetWei: String(total), fundingOutflowCapWei: String(outflow), reserveAfterFundingWei: String(total - outflow),
    initialNonces: p.initialNonces, initialBalancesWei, creates: p.creates, funding, bootstrap: p.bootstrap, demo, manifestTemplate: p.manifestTemplate,
    sourceBindings: { sourceHashes: p.manifestTemplate.provenance.sourceHashes, artifacts: p.manifestTemplate.provenance.artifacts, testnetScripts: p.manifestTemplate.testnetScripts } };
  alterProfile(profile);
  const profileBytes = encode(profile), approvedProfileSha256 = sha256(profileBytes);
  const input = { profileBytes, accountsBytes, approvedProfileSha256, approvedAccountsSha256: accountsSha256 };
  validateCaseProfile(input);
  const ttlSeconds = profile.policy.ttlSeconds, authorityVersion = ttlSeconds === 480 ? 2 : 1;
  const helperSha = '7'.repeat(40), campaignId = 'SYNTHETIC-NOT-REAL';
  const anchor = { number: '0', hash: SEPOLIA.genesisHash };
  const authorityBase = { caseId: profile.caseId, profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE,
    helperSha, owner: profile.owner, stage: 'FUNDING', sessionId: 'synthetic', createdAt: '2026-12-05T10:00:00.000Z',
    expiresAt: new Date(Date.parse('2026-12-05T10:00:00.000Z') + ttlSeconds * 1000).toISOString(),
    maxAgeSeconds: ttlSeconds, feeCapWei: String(cap), fundingOutflowCapWei: String(outflow), totalBudgetWei: String(total),
    anchor, custodyExclusiveUse: 'CONFIRMED_BY_OWNER', backup: 'CONFIRMED_BY_OWNER' };
  const authorityRaw = encode({ format: `dao-budget-sc10-case-authority-v${authorityVersion}`, ...authorityBase, prerequisiteJournalSha256: null }).toString();
  const balances = Object.fromEntries(ROLES.map(role => [role, BigInt(initialBalancesWei[role])])), fundingRecords = [];
  const fundingTransactions = new Map();
  for (const [i, op] of funding.entries()) {
    const tx = Transaction.from(await wallets.deployer.signTransaction({ type: 0, chainId: 11155111n, nonce: Number(op.nonce),
      to: op.to, data: op.data, value: BigInt(op.valueWei), gasLimit: BigInt(op.gasLimit), gasPrice: 100000000n }));
    const blockNumber = toQuantity(i + 1), blockHash = id(`block-${i + 1}`);
    const receipt = { transactionHash: tx.hash, from: tx.from, to: tx.to, status: '0x1', blockNumber, blockHash,
      transactionIndex: '0x0', gasUsed: '0x5208', effectiveGasPrice: '0x5f5e100', contractAddress: null, logs: [] };
    fundingTransactions.set(tx.hash, { hash: tx.hash, from: tx.from, to: tx.to, input: tx.data, nonce: toQuantity(tx.nonce), value: toQuantity(tx.value),
      gas: toQuantity(tx.gasLimit), gasPrice: toQuantity(tx.gasPrice), chainId: toQuantity(tx.chainId), type: '0x0', r: tx.signature.r, s: tx.signature.s,
      v: toQuantity(tx.signature.networkV), blockNumber, blockHash, transactionIndex: '0x0' });
    fundingRecords.push({ operationId: op.id, status: 'CONFIRMED_K2', transactionHash: tx.hash, receipt,
      unsigned: { from: op.from, to: op.to, data: op.data, valueWei: op.valueWei, nonce: op.nonce, gasLimit: op.gasLimit, gasPriceWei: '100000000' } });
    balances.deployer -= BigInt(op.valueWei) + 21000n * 100000000n; balances[op.recipientRole] += BigInt(op.valueWei);
  }
  const fundingJournalBytes = encode({ format: 'dao-budget-sc10-case-journal-v1', caseId: profile.caseId, stage: 'FUNDING',
    profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE, helperSha, chainId: '11155111', confirmations: '2',
    authorityRaw, authoritySha256: sha256(authorityRaw), prerequisiteJournalSha256: null, initialBalancesWei, records: fundingRecords, status: 'FUNDED_K2' });
  const approvedFundingJournalSha256 = sha256(fundingJournalBytes);
  const baseline = Object.fromEntries(ROLES.map(role => [role, String(balances[role])]));
  for (const [i, receipt] of f.activeReceipts.entries()) {
    Object.assign(receipt, { from: profile.bootstrap[i].from, to: profile.bootstrap[i].to, effectiveGasPrice: '0x5f5e100' });
    f.journal.records[i].receipt = structuredClone(receipt);
    balances[profile.bootstrap[i].role] -= BigInt(receipt.gasUsed) * 100000000n;
  }
  const binding = { caseId: profile.caseId, campaignId, profileSha256: approvedProfileSha256, accountsSha256, deploymentSource: SOURCE,
    helperSha, deployer: accounts.deployer, fundingJournalSha256: approvedFundingJournalSha256, stage: 'BOOTSTRAP', chainId: '11155111' };
  const history = [], records = f.journal.records;
  for (const end of [5, 10, 15, 17]) {
    const start = history.length ? history.at(-1).claim.toPrefix : 0;
    if (start >= prefix) break;
    const toPrefix = end, ordinal = history.length, historySha256 = historyHash(history);
    const prefixProofSha256 = sha256(JSON.stringify({ profileSha256: approvedProfileSha256, accountsSha256,
      fundingJournalSha256: approvedFundingJournalSha256, records: records.slice(0, start), initialBalancesWei: baseline }));
    const { stage, ...base } = authorityBase;
    const authorityRaw = encode({ format: `dao-budget-sc10-bootstrap-segment-authority-v${authorityVersion}`, ...base, stage: 'BOOTSTRAP', campaignId,
      sessionId: `segment-${ordinal}`, sixSignerTrust: 'CONFIRMED_BY_OWNER', fundingJournalSha256: approvedFundingJournalSha256,
      fromPrefix: start, toPrefix, historySha256, prefixProofSha256 }).toString();
    const claim = { format: 'dao-budget-sc10-bootstrap-segment-claim-v1', ...binding, ordinal, fromPrefix: start, toPrefix, historySha256,
      authoritySha256: sha256(authorityRaw), prefixProofSha256 };
    const claimSha256 = sha256(JSON.stringify(claim) + '\n');
    const journalBytes = encode({ format: 'dao-budget-sc10-bootstrap-segment-journal-v1', ...binding, ordinal, claimSha256,
      fromPrefix: start, toPrefix, historySha256, authoritySha256: sha256(authorityRaw), prefixProofSha256, authorityRaw,
      initialBalancesWei: baseline, confirmations: '2', records: records.slice(start, Math.min(end, prefix)),
      status: end > prefix ? 'FAIL_STOP' : end === 17 ? 'BOOTSTRAP_K2' : 'SEGMENT_K2' });
    const journalSha256 = sha256(journalBytes);
    history.push({ claim, claimSha256, journalBytes, journalSha256,
      seal: { format: 'dao-budget-sc10-bootstrap-segment-seal-v1', ...binding, ordinal, claimSha256, journalSha256 } });
  }
  const calls = [], original = f.rpc;
  const rpc = async (method, params = []) => {
    calls.push([method, params]);
    assert.ok(!['eth_sendRawTransaction', 'eth_estimateGas', 'eth_gasPrice'].includes(method), 'Export must never quote/sign/send');
    if (method === 'eth_getBalance') return toQuantity(balances[ROLES.find(role => accounts[role].toLowerCase() === params[0].toLowerCase())]);
    if (method === 'eth_getTransactionByHash' && fundingTransactions.has(params[0])) return structuredClone(fundingTransactions.get(params[0]));
    if (method === 'eth_getTransactionReceipt' && fundingTransactions.has(params[0])) return structuredClone(fundingRecords.find(record => record.transactionHash === params[0]).receipt);
    if (method === 'eth_getBlockByNumber' && BigInt(params[0]) >= 1n && BigInt(params[0]) <= 6n) {
      const block = await original(method, params); block.transactions = [fundingRecords[Number(BigInt(params[0])) - 1].transactionHash]; return block;
    }
    return original(method, params);
  };
  const store = { readHistory: async () => history.map(entry => ({ ...structuredClone(entry), journalBytes: Buffer.from(entry.journalBytes) })),
    claim: () => { throw new Error('Export cannot mutate history'); } };
  const options = { ...input, fundingJournalBytes, approvedFundingJournalSha256, campaignId, helperSha, root, rpc, store,
    approvedHistorySha256: historyHash(history), bootstrapAudit: value => auditCaseBootstrapPrefix({ ...value, root }) };
  function rewrite(index, alter) {
    const entry = history[index], journal = JSON.parse(entry.journalBytes); alter(journal);
    entry.journalBytes = encode(journal); entry.journalSha256 = sha256(entry.journalBytes); entry.seal.journalSha256 = entry.journalSha256;
    options.approvedHistorySha256 = historyHash(history);
  }
  return { options, profile, history, f, calls, rewrite };
}

export { fixture, base, root, accounts, wallets, artifacts, provenance, CONFIG, SPECS, SEPOLIA, keys, voters, interfaces, lower };
