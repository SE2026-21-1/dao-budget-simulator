import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ContractFactory, Interface, Transaction, Wallet, ZeroAddress, ZeroHash, getCreateAddress, id, toQuantity } from 'ethers';
import { auditCaseBootstrapPrefix } from '../scripts/sc10_case_bootstrap.mjs';
import { SOURCE, sha256 } from '../scripts/sc10_case_profile.mjs';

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
async function blocked(f, pattern) {
  await assert.rejects(auditCaseBootstrapPrefix(f), error => error.code === 'BOOTSTRAP_AUDIT_BLOCKED'
    && error.failureEvidence.status === 'BLOCKED' && !error.failureEvidence.canSign
    && (!pattern || pattern.test(error.failureEvidence.reason)), pattern?.source);
}
const wrap = (f, alter) => { const rpc = f.rpc; f.rpc = async (method, params = []) => alter(method, params, await rpc(method, params)); };

for (let prefix = 0; prefix <= 17; prefix++) {
  test(`prefix ${prefix} proves only its source stage, never suffix authority`, async () => {
    const f = fixture(prefix), proof = await auditCaseBootstrapPrefix(f);
    assert.equal(proof.status, 'NOT_AUTHORIZED');
    assert.equal(proof.confirmedPrefix, prefix);
    assert.equal(proof.remaining.length, 17 - prefix);
    assert.equal(proof.createIdentities.filter(item => item.actual !== null).length, Math.min(prefix, 5));
    assert.deepEqual(proof.tokenState.delegated, voters.slice(0, Math.max(0, Math.min(prefix - 12, 4))));
    assert.equal(proof.tokenState.seeded, prefix === 17);
    assert.ok(Object.isFrozen(proof) && Object.isFrozen(proof.remaining));
    assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
    assert.equal(proof.sourceAudits.length, prefix < 10 ? 0 : prefix < 12 ? 1 : 2);
    if (prefix >= 10) assert.equal(proof.sourceAudits[0].stage, 'bootstrap');
    if (prefix >= 12) assert.equal(proof.sourceAudits[1].stage, 'final');
    assert.ok(f.calls.every(([method]) => method.startsWith('eth_get') || ['eth_call', 'eth_chainId', 'eth_blockNumber'].includes(method)));
  });
}

test('the second actor pass rejects a late ownership change even when other actors finish first', async () => {
  const f = fixture(0);
  let passes = 0;
  wrap(f, async (method, params, result) => {
    if (method === 'eth_getCode' && params[0] === accounts.A && params[1] === 'pending') {
      await new Promise(resolve => setImmediate(resolve));
      if (++passes === 2) return '0x6000';
    }
    return result;
  });
  await blocked(f, /actor acquired code/);
  assert.equal(passes, 2);
});

test('all constructor and subsequent call data are checked even at prefix zero', async () => {
  for (const index of [0, 1, 2, 3, 4, 5, 10, 16]) {
    const f = fixture(0);
    f.context.profile.bootstrap[index].data += '00';
    await blocked(f, /source\/arguments|call data/i);
  }
});

test('wrong predicted or actual CREATE identities and signed deployment input fail closed', async () => {
  const predicted = fixture(0); predicted.context.profile.creates[0].address = accounts.outsider;
  await blocked(predicted, /predicted CREATE/);
  const actual = fixture(1); actual.activeReceipts[0].contractAddress = accounts.outsider;
  actual.journal.records[0].receipt.contractAddress = accounts.outsider;
  await blocked(actual, /actual CREATE/);
  const signed = fixture(1); signed.transactions[signed.journal.records[0].transactionHash].input += '00';
  await blocked(signed, /Signed calldata/);
});

test('unexpected code, runtime edits, internal links, and actor nonce/code drift block', async () => {
  for (const kind of ['early-code', 'runtime', 'link', 'nonce', 'actor-code', 'pending-code']) {
    const f = fixture(kind === 'early-code' ? 0 : 5);
    wrap(f, (method, params, result) => {
      if (method === 'eth_getCode' && lower(params[0]) === lower(f.context.profile.creates[kind === 'pending-code' ? 4 : 0].address)) {
        if (kind === 'early-code') return '0x6000';
        if (kind === 'runtime') return `0x00${result.slice(4)}`;
        if (kind === 'pending-code' && params[1] === 'pending') return '0x6000';
      }
      if (kind === 'nonce' && method === 'eth_getTransactionCount' && params[1] === 'pending') return toQuantity(BigInt(result) + 1n);
      if (kind === 'actor-code' && method === 'eth_getCode' && lower(params[0]) === lower(accounts.recipient)) return '0x6000';
      if (kind === 'link' && method === 'eth_call' && lower(params[0].to) === lower(f.context.profile.creates[2].address)
        && interfaces.Treasury.parseTransaction({ data: params[0].data }).name === 'budgetToken') return interfaces.Treasury.encodeFunctionResult('budgetToken', [accounts.outsider]);
      return result;
    });
    await blocked(f, /unexpected code|runtime identity|internal link|nonce drift|acquired code|pending code/);
  }
});

test('immutable normalization does not mask a changed linked-contract getter', async () => {
  const f = fixture(3), treasury = f.context.profile.creates[2].address;
  wrap(f, (method, params, result) => {
    if (method === 'eth_getCode' && lower(params[0]) === lower(treasury)) {
      const bytes = Buffer.from(result.slice(2), 'hex');
      for (const ranges of Object.values(artifacts.Treasury.deployedBytecode.immutableReferences)) for (const range of ranges) bytes.fill(0xaa, range.start, range.start + range.length);
      return `0x${bytes.toString('hex')}`;
    }
    return result;
  });
  assert.equal((await auditCaseBootstrapPrefix(f)).confirmedPrefix, 3);
  wrap(f, (method, params, result) => method === 'eth_call' && lower(params[0].to) === lower(treasury)
    && interfaces.Treasury.parseTransaction({ data: params[0].data }).name === 'budgetToken'
    ? interfaces.Treasury.encodeFunctionResult('budgetToken', [accounts.outsider]) : result);
  await blocked(f, /internal link/);
});

test('extra grant, premature renounce, missing grant and filtered-history omission block', async () => {
  for (const kind of ['extra-grant', 'renounce', 'missing-grant', 'log-omission']) {
    const f = fixture(10);
    if (kind === 'log-omission') wrap(f, (method, params, result) => method === 'eth_getLogs' ? [] : result);
    else {
      const receipt = f.activeReceipts[6];
      if (kind === 'missing-grant') receipt.logs = [];
      else {
        const encoded = interfaces.Treasury.encodeEventLog(interfaces.Treasury.getEvent(kind === 'renounce' ? 'RoleRevoked' : 'RoleGranted'),
          [ZeroHash, kind === 'renounce' ? accounts.deployer : accounts.outsider, accounts.deployer]);
        receipt.logs.push({ ...receipt.logs[0], ...encoded, logIndex: '0x1' });
      }
      f.journal.records[6].receipt = structuredClone(receipt);
    }
    await blocked(f, /grant\/renounce|Role history|holder|history/);
  }
});

test('receipt, signature, canonical membership, journal gaps and confirmation drift block', async () => {
  for (const kind of ['receipt-drift', 'signature', 'membership', 'gap', 'not-k2', 'wrong-block']) {
    const f = fixture(2);
    if (kind === 'receipt-drift') f.journal.records[0].receipt.gasUsed = '0x10001';
    if (kind === 'signature') f.transactions[f.journal.records[0].transactionHash].r = id('bad-signature');
    if (kind === 'gap') f.journal.records[0].operationId = 'not-the-first-operation';
    if (kind === 'not-k2') wrap(f, (method, params, result) => method === 'eth_blockNumber' ? '0xd' : result);
    if (kind === 'membership') wrap(f, (method, params, result) => method === 'eth_getBlockByNumber' && params[0] === '0xa' ? { ...result, transactions: [id('not-the-signed-transaction')] } : result);
    if (kind === 'wrong-block') f.transactions[f.journal.records[0].transactionHash].blockHash = id('wrong-block');
    await blocked(f);
  }
});

test('delegation/seed current state and complete transfer history are stage exact', async () => {
  for (const [prefix, kind] of [[12, 'delegation'], [16, 'seed'], [17, 'seed'], [5, 'transfer-history']]) {
    const f = fixture(prefix);
    wrap(f, (method, params, result) => {
      if (method !== 'eth_call') return result;
      const key = keys.find(key => lower(f.context.profile.manifestTemplate.contracts[key].address) === lower(params[0].to));
      const parsed = interfaces[key].parseTransaction({ data: params[0].data });
      if (kind === 'delegation' && parsed.name === 'delegates') return interfaces[key].encodeFunctionResult(parsed.fragment, [accounts.A]);
      if (kind === 'seed' && key === 'BUD' && parsed.name === 'balanceOf') return interfaces[key].encodeFunctionResult(parsed.fragment, [42n]);
      return result;
    });
    if (kind === 'transfer-history') {
      f.activeReceipts[0].logs[0].data = interfaces.GOV.encodeEventLog(interfaces.GOV.getEvent('Transfer'), [ZeroAddress, accounts.A, 1n]).data;
      f.journal.records[0].receipt = structuredClone(f.activeReceipts[0]);
    }
    await blocked(f, /Delegation stage|seed stage|transfer history/);
  }
});

test('a missing K=2 source bootstrap boundary before renounce is not a skipped successful gate', async () => {
  const f = fixture(11);
  // Shift the fifth grant to immediately before the renounce, preserving its identity elsewhere.
  const receipt = f.activeReceipts[9], oldHash = receipt.transactionHash;
  receipt.blockNumber = '0x27'; receipt.blockHash = id('block-39');
  for (const log of receipt.logs) { log.blockNumber = receipt.blockNumber; log.blockHash = receipt.blockHash; }
  Object.assign(f.transactions[oldHash], { blockNumber: receipt.blockNumber, blockHash: receipt.blockHash });
  f.journal.records[9].receipt = structuredClone(receipt);
  await blocked(f, /bootstrap audit boundary/);
});

test('reobserved receipts and canonical anchors fail closed on a reorg mid-audit', async () => {
  for (const kind of ['receipt', 'anchor']) {
    const f = fixture(3), counts = new Map();
    wrap(f, (method, params, result) => {
      const key = `${method}:${params[0]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (kind === 'receipt' && method === 'eth_getTransactionReceipt' && params[0] === f.activeReceipts[0].transactionHash && counts.get(key) >= 3)
        return { ...result, blockHash: id('reorg') };
      if (kind === 'anchor' && method === 'eth_getBlockByNumber' && params[0] === '0x10' && counts.get(key) >= 3)
        return { ...result, hash: id('reorg') };
      return result;
    });
    await blocked(f, /changed|reorganiz|Noncanonical/);
  }
});

test('source/artifact/config approval mismatch is blocked, never an audit skip', async () => {
  for (const kind of ['source', 'artifact', 'config', 'root']) {
    const f = fixture(0);
    if (kind === 'source') f.context.profile.manifestTemplate.sourceCommit = '0'.repeat(40);
    if (kind === 'artifact') f.context.profile.manifestTemplate.provenance.artifacts.GOV.sha256 = '0'.repeat(64);
    if (kind === 'config') f.context.profile.manifestTemplate.config.minDelay = '0';
    if (kind === 'root') f.root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
    await blocked(f);
  }
});

test('durable signed pre-send tail cannot become a reviewable remaining-operation proposal', async () => {
  const f = fixture(0), tail = structuredClone(base.records[0]);
  tail.status = 'SIGNED'; delete tail.receipt; f.journal.records.push(tail);
  const proof = await auditCaseBootstrapPrefix(f);
  assert.equal(proof.signedTail, true);
  assert.equal(proof.remainingProposalBlocked, true);
  assert.deepEqual(proof.remaining, []);
  assert.equal(proof.canSign || proof.canSend || proof.canResume, false);
  wrap(f, (method, params, result) => method === 'eth_getTransactionByHash' && params[0] === tail.transactionHash ? base.transactions[tail.transactionHash] : result);
  await blocked(f, /tail is present/);
});

test('creation-time quorum uses the initialized historical checkpoint, never a permissive zero fallback', async () => {
  const initial = fixture(5);
  const proof = await auditCaseBootstrapPrefix(initial);
  assert.equal(proof.confirmedPrefix, 5);
  const later = fixture(6);
  wrap(later, (method, params, result) => method === 'eth_call' && lower(params[0].to) === lower(later.context.profile.creates[4].address)
    && interfaces.Governor.parseTransaction({ data: params[0].data }).name === 'quorum'
    ? interfaces.Governor.encodeFunctionResult('quorum', [0]) : result);
  await blocked(later, /historical quorum/);
});
