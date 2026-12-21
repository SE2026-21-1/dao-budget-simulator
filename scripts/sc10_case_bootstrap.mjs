import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ContractFactory, Interface, Transaction, ZeroAddress, ZeroHash, getAddress, getCreateAddress, id, isHexString, keccak256, toQuantity } from 'ethers';
import { CaseError, SOURCE, sha256, quantity } from './sc10_case_profile.mjs';
import { reconcileBootstrapCampaign } from './sc10_case_execution.mjs';
import { mapProofReads, readBootstrapActors, readOfflineBlockReceipts } from './sc10_independent_reads.mjs';
import { copyPublicJsonBytes } from './sepolia_public_json.mjs';

const keys = ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'];
const voters = ['A', 'B', 'C', 'D'];
const allocations = [400n, 300n, 200n, 100n].map(n => n * 10n ** 18n);
const lower = value => getAddress(value).toLowerCase();
const sameAddress = (a, b) => a === null || b === null ? a === b : lower(a) === lower(b);
const q = value => { quantity(value); return BigInt(value); };
const hash = value => { assert.match(value, /^0x[0-9a-f]{64}$/i, 'Missing canonical hash'); return value.toLowerCase(); };
const freeze = value => {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
};
const fingerprint = log => {
  assert.equal(log.removed, false, 'Removed audit log');
  assert.ok(Array.isArray(log.topics) && log.topics.length <= 4, 'Invalid history log topic count');
  return [lower(log.address), q(log.blockNumber).toString(), hash(log.blockHash), hash(log.transactionHash),
    q(log.transactionIndex).toString(), q(log.logIndex).toString(), log.topics.map(hash), log.data.toLowerCase()];
};
const normalized = (code, references) => {
  assert.match(code, /^0x(?:[0-9a-f]{2})+$/i, 'Invalid deployed runtime');
  const bytes = Buffer.from(code.slice(2), 'hex');
  for (const ranges of Object.values(references ?? {})) for (const { start, length } of ranges) {
    assert.ok(Number.isSafeInteger(start) && Number.isSafeInteger(length) && start >= 0 && length > 0 && start + length <= bytes.length,
      'Invalid compiler immutable range');
    bytes.fill(0, start, start + length);
  }
  return bytes.toString('hex');
};

function receiptIdentity(receipt) {
  assert.ok(receipt && Array.isArray(receipt.logs), 'Missing receipt/logs');
  assert.equal(q(receipt.status), 1n, 'Reverted bootstrap operation');
  return { transactionHash: hash(receipt.transactionHash), blockHash: hash(receipt.blockHash),
    blockNumber: q(receipt.blockNumber).toString(), transactionIndex: q(receipt.transactionIndex).toString(),
    contractAddress: receipt.contractAddress === null ? null : lower(receipt.contractAddress),
    gasUsed: q(receipt.gasUsed).toString(), logs: receipt.logs.map(fingerprint) };
}

async function signedReceipt(rpc, operation, record, height, feeCapWei) {
  assert.ok(record && record.operationId === operation.id, 'Missing/misaligned confirmed journal record');
  assert.ok(['CONFIRMED_K2', 'SIGNED', 'SUBMITTED'].includes(record.status), 'Prefix record has no signed identity');
  const u = record.unsigned;
  assert.ok(u, 'Missing durable unsigned identity');
  for (const field of ['nonce', 'gasLimit', 'valueWei']) assert.equal(u[field], operation[field], `Journal ${field} differs`);
  assert.equal(lower(u.from), lower(operation.from), 'Journal sender differs');
  assert.ok(sameAddress(u.to, operation.to), 'Journal destination differs');
  assert.equal(u.data, operation.data, 'Journal calldata differs');
  assert.match(u.gasPriceWei, /^(0|[1-9][0-9]*)$/, 'Missing signed gas price');
  assert.ok(BigInt(u.gasPriceWei) > 0n && BigInt(u.gasPriceWei) <= BigInt(feeCapWei), 'Signed fee exceeds case policy');
  const transactionHash = hash(record.transactionHash);
  const tx = await rpc('eth_getTransactionByHash', [transactionHash]);
  assert.ok(tx, 'Missing signed transaction');
  assert.equal(hash(tx.hash), transactionHash, 'RPC transaction hash differs');
  assert.equal(lower(tx.from), lower(operation.from), 'Signed sender differs');
  assert.ok(sameAddress(tx.to, operation.to), 'Signed destination differs');
  assert.equal(tx.input.toLowerCase(), operation.data, 'Signed calldata differs');
  for (const [field, expected] of [['nonce', operation.nonce], ['value', operation.valueWei],
    ['gas', operation.gasLimit], ['gasPrice', u.gasPriceWei], ['chainId', '11155111'], ['type', '0']]) {
    assert.equal(q(tx[field]), BigInt(expected), `Signed ${field} differs`);
  }
  const decoded = Transaction.from({ type: 0, chainId: q(tx.chainId), nonce: Number(q(tx.nonce)),
    gasLimit: q(tx.gas), gasPrice: q(tx.gasPrice), to: tx.to, value: q(tx.value), data: tx.input,
    signature: { r: tx.r, s: tx.s, v: q(tx.v) } });
  assert.equal(decoded.hash, transactionHash, 'Signed identity is not cryptographically linked');
  assert.equal(lower(decoded.from), lower(operation.from), 'Recovered signer differs');
  const receipt = await rpc('eth_getTransactionReceipt', [transactionHash]);
  receiptIdentity(receipt);
  assert.deepEqual(receipt, record.receipt, 'Persisted receipt drift');
  assert.equal(hash(receipt.transactionHash), transactionHash, 'Receipt transaction differs');
  assert.equal(hash(tx.blockHash), hash(receipt.blockHash), 'Transaction/receipt block differs');
  assert.equal(q(tx.blockNumber), q(receipt.blockNumber), 'Transaction/receipt height differs');
  assert.equal(q(tx.transactionIndex), q(receipt.transactionIndex), 'Transaction/receipt index differs');
  assert.ok(q(receipt.blockNumber) <= height, 'Receipt does not have K=2 descendants');
  const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]);
  assert.equal(hash(block.hash), hash(receipt.blockHash), 'Noncanonical bootstrap receipt');
  assert.equal(q(block.number), q(receipt.blockNumber), 'Canonical block height differs');
  assert.equal(hash(block.transactions[Number(q(receipt.transactionIndex))]), transactionHash, 'Missing canonical transaction membership');
  return receipt;
}

async function canonicalHistory(rpc, from, to, addresses, confirmed, offlineBlockRpc) {
  const logs = [], headers = [];
  const seen = offlineBlockRpc === undefined ? undefined : new Set();
  let parent;
  for (let number = from; number <= to; number++) {
    const block = await rpc('eth_getBlockByNumber', [toQuantity(number), false]);
    assert.equal(q(block.number), number, 'Wrong canonical history height');
    hash(block.hash);
    if (parent) assert.equal(hash(block.parentHash), parent, 'Noncontiguous history');
    parent = hash(block.hash);
    headers.push({ number: number.toString(), hash: parent });
    assert.ok(Array.isArray(block.transactions), 'Missing canonical history transactions');
    let nextLog = 0n;
    if (seen) {
      const receipts = await readOfflineBlockReceipts(offlineBlockRpc, block);
      for (const [index, receipt] of receipts.entries()) {
        const tx = hash(block.transactions[index]);
        assert.ok(!seen.has(tx), 'Duplicate canonical transaction');
        seen.add(tx);
        inspectReceipt(receipt, tx, index);
        if (confirmed.has(tx)) assert.deepEqual(receipt, confirmed.get(tx), 'Block receipt differs from signed receipt');
      }
    } else for (let start = 0; start < block.transactions.length; start += 16) {
      // Default: bound retained receipt bodies as well as in-flight requests.
      const hashes = block.transactions.slice(start, start + 16).map(hash);
      const receipts = await mapProofReads(hashes, tx => rpc('eth_getTransactionReceipt', [tx]));
      for (const [offset, receipt] of receipts.entries()) {
        inspectReceipt(receipt, hashes[offset], start + offset);
      }
    }
    function inspectReceipt(receipt, transactionHash, index) {
      assert.ok(receipt && Array.isArray(receipt.logs), 'Missing canonical history receipt');
      assert.equal(hash(receipt.transactionHash), transactionHash, 'Wrong canonical history receipt');
      assert.equal(hash(receipt.blockHash), parent, 'Noncanonical history receipt');
      assert.equal(q(receipt.blockNumber), number, 'Wrong history receipt height');
      assert.equal(q(receipt.transactionIndex), BigInt(index), 'Wrong history receipt index');
      assert.ok(q(receipt.status) === 0n || q(receipt.status) === 1n, 'Invalid receipt status');
      if (q(receipt.status) === 0n) assert.equal(receipt.logs.length, 0, 'Reverted receipt has committed logs');
      for (const log of receipt.logs) {
        fingerprint(log);
        if (seen) assert.ok(isHexString(log.data, true), 'Invalid history log encoding');
        assert.equal(hash(log.blockHash), parent, 'Noncanonical history log');
        assert.equal(q(log.blockNumber), number, 'Wrong history log height');
        assert.equal(hash(log.transactionHash), transactionHash, 'Wrong history log transaction');
        assert.equal(q(log.transactionIndex), BigInt(index), 'Wrong history log transaction index');
        assert.equal(q(log.logIndex), nextLog++, 'Missing/duplicate canonical log coordinate');
        if (addresses.has(lower(log.address))) {
          assert.ok(confirmed.has(transactionHash), 'Unexpected contract event outside planned prefix');
          logs.push(log);
        }
      }
    }
  }
  if (seen) for (const tx of confirmed.keys()) assert.ok(seen.has(tx), 'Missing signed transaction in history');
  return { logs, headers };
}

function expectedRoleEvents(profile, prefix) {
  const a = profile.manifestTemplate.accounts, c = Object.fromEntries(profile.creates.map(item => [item.role, item.address]));
  const expected = { Treasury: [], Timelock: [] };
  const add = (key, index, event, role, account) => {
    if (prefix > index) expected[key].push({ index, event, role, account: lower(account), sender: lower(a.deployer) });
  };
  add('Treasury', 2, 'RoleGranted', ZeroHash, a.deployer);
  add('Timelock', 3, 'RoleGranted', ZeroHash, c.Timelock);
  add('Timelock', 3, 'RoleGranted', ZeroHash, a.deployer);
  add('Treasury', 5, 'RoleGranted', id('SPENDER_ROLE'), c.Timelock);
  add('Treasury', 6, 'RoleGranted', ZeroHash, c.Timelock);
  for (const [index, role] of [[7, 'PROPOSER_ROLE'], [8, 'EXECUTOR_ROLE'], [9, 'CANCELLER_ROLE']])
    add('Timelock', index, 'RoleGranted', id(role), c.Governor);
  add('Treasury', 10, 'RoleRevoked', ZeroHash, a.deployer);
  add('Timelock', 11, 'RoleRevoked', ZeroHash, a.deployer);
  return expected;
}

// e17 reads hasRole for a fixed set, starting with address(0), after replaying
// the role logs. Fetch only that row together. Each answer is consumed once;
// any intervening request, different height/role/contract or new pass ends it.
function sourceRoleReads(rpc, manifest, interfaces, candidates) {
  const targets = new Map(['Treasury', 'Timelock'].map(key => [manifest.contracts[key].address, interfaces[key]]));
  let row;
  return async (method, params = []) => {
    const [call, height] = params;
    const iface = method === 'eth_call' && targets.get(call?.to);
    if (!iface || !/^0x[0-9a-f]+$/.test(height) || !call.data.startsWith(iface.getFunction('hasRole').selector)) {
      row = undefined;
      return rpc(method, params);
    }
    const identity = JSON.stringify(params);
    if (row?.has(identity)) {
      const value = row.get(identity);
      row.delete(identity);
      return value;
    }
    row = undefined;
    const [role, account] = iface.decodeFunctionData('hasRole', call.data);
    if (account !== ZeroAddress) return rpc(method, params);
    const requests = candidates.map(address => [{ ...call, data: iface.encodeFunctionData('hasRole', [role, address]) }, height]);
    assert.equal(JSON.stringify(requests[0]), identity, 'Unexpected source role request');
    const results = await mapProofReads(requests, request => rpc(method, request), 8);
    row = new Map();
    for (let i = 1; i < requests.length; i++) row.set(JSON.stringify(requests[i]), results[i]);
    return results[0];
  };
}

async function observeState({ rpc, profile, artifacts, config, prefix, block, receipts, history, interfaces, candidates }) {
  const H = block.number, addresses = Object.fromEntries(profile.creates.map(item => [item.role, item.address]));
  const call = async (key, method, args = []) => interfaces[key].decodeFunctionResult(method,
    await rpc('eth_call', [{ to: addresses[key], data: interfaces[key].encodeFunctionData(method, args) }, H]))[0];
  const identities = {}, roles = {}, accounts = profile.manifestTemplate.accounts;
  const codes = await mapProofReads(keys, key => rpc('eth_getCode', [addresses[key], H]));
  for (const [index, key] of keys.entries()) {
    const code = codes[index];
    if (index >= prefix) { assert.equal(code, '0x', `${key}: unexpected code before CREATE`); continue; }
    assert.equal(normalized(code, artifacts[key].deployedBytecode.immutableReferences),
      normalized(artifacts[key].deployedBytecode.object, artifacts[key].deployedBytecode.immutableReferences), `${key}: runtime identity differs`);
    // EXTCODEHASH commits to the full canonical runtime, including immutable values.
    identities[key] = { address: addresses[key], runtimeSha256: sha256(code), runtimeKeccak256: keccak256(code),
      normalizedRuntimeSha256: sha256(normalized(code, artifacts[key].deployedBytecode.immutableReferences)) };
  }
  // One plan per anchored observation; never share values with the other pass.
  const checks = [];
  const expect = (key, method, args, expected, message, normalize = value => value) => {
    checks.push(async () => assert.equal(normalize(await call(key, method, args)), expected, message));
  };
  for (const [key, method, expected] of [['Treasury', 'budgetToken', addresses.BUD], ['Governor', 'token', addresses.GOV],
    ['Governor', 'treasury', addresses.Treasury], ['Governor', 'timelock', addresses.Timelock]])
    if (identities[key]) expect(key, method, [], lower(expected), `${key}.${method}: wrong internal link`, lower);
  for (const [key, method, expected] of [['GOV', 'name', 'Governance Token'], ['GOV', 'symbol', 'GOV'],
    ['BUD', 'name', 'Budget Token'], ['BUD', 'symbol', 'BUD'], ['Governor', 'name', 'BudgetGovernor'],
    ['GOV', 'CLOCK_MODE', config.clockMode], ['Governor', 'CLOCK_MODE', config.clockMode]])
    if (identities[key]) expect(key, method, [], expected, `${key}.${method}: configuration differs`);
  for (const [key, method, expected] of [['GOV', 'decimals', '18'], ['BUD', 'decimals', '18'],
    ['GOV', 'totalSupply', config.govSupply], ['BUD', 'totalSupply', config.budSupply],
    ['Governor', 'proposalThreshold', config.proposalThreshold], ['Governor', 'votingDelay', config.votingDelay],
    ['Governor', 'votingPeriod', config.votingPeriod], ['Governor', 'quorumNumerator()', config.quorumNumerator],
    ['Governor', 'quorumDenominator', config.quorumDenominator], ['Timelock', 'getMinDelay', config.minDelay]])
    if (identities[key]) expect(key, method, [], expected, `${key}.${method}: configuration differs`, String);
  for (const key of ['GOV', 'Governor']) if (identities[key])
    expect(key, 'clock', [], q(block.timestamp), `${key}: clock is not timestamp based`);
  if (identities.Governor) {
    const point = q(block.timestamp) - 1n;
    const [tokenCreation, governorCreation] = await Promise.all([rpc('eth_getBlockByNumber', [receipts[0].blockNumber, false]), rpc('eth_getBlockByNumber', [receipts[4].blockNumber, false])]);
    assert.equal(hash(tokenCreation.hash), hash(receipts[0].blockHash), 'Token creation checkpoint reorganized');
    assert.equal(hash(governorCreation.hash), hash(receipts[4].blockHash), 'Governor creation checkpoint reorganized');
    const expectedSupply = point < q(tokenCreation.timestamp) ? 0n : BigInt(config.govSupply);
    const expectedNumerator = point < q(governorCreation.timestamp) ? 0n : BigInt(config.quorumNumerator);
    expect('GOV', 'getPastTotalSupply', [point], expectedSupply, 'Wrong historical token supply');
    expect('Governor', 'quorumNumerator(uint256)', [point], expectedNumerator, 'Wrong historical quorum numerator');
    const expectedQuorum = expectedSupply * expectedNumerator / BigInt(config.quorumDenominator);
    expect('Governor', 'quorum', [point], expectedQuorum, 'Wrong historical quorum');
  }
  const roleEvents = expectedRoleEvents(profile, prefix);
  for (const key of ['Treasury', 'Timelock']) if (identities[key]) {
    const iface = interfaces[key];
    const roleNames = key === 'Treasury' ? ['SPENDER_ROLE'] : ['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE'];
    const known = [ZeroHash, ...roleNames.map(id)];
    expect(key, 'DEFAULT_ADMIN_ROLE', [], ZeroHash, 'Wrong default admin role');
    for (const name of roleNames) expect(key, name, [], id(name), 'Wrong source role identifier');
    const topics = ['RoleGranted', 'RoleRevoked', 'RoleAdminChanged'].map(name => iface.getEvent(name).topicHash);
    const replay = history.logs.filter(log => lower(log.address) === lower(addresses[key]) && topics.includes(log.topics[0]));
    const filtered = await rpc('eth_getLogs', [{ address: addresses[key], fromBlock: receipts[keys.indexOf(key)].blockNumber,
      toBlock: H, topics: [topics] }]);
    assert.ok(Array.isArray(filtered), 'Missing role history');
    filtered.sort((a, b) => q(a.blockNumber) < q(b.blockNumber) ? -1 : q(a.blockNumber) > q(b.blockNumber) ? 1 :
      q(a.logIndex) < q(b.logIndex) ? -1 : q(a.logIndex) > q(b.logIndex) ? 1 : 0);
    assert.deepEqual(filtered.map(fingerprint), replay.map(fingerprint), 'Role history omitted or contradicted canonical receipts');
    const actual = replay.map(log => {
      const event = iface.parseLog(log);
      const encoded = iface.encodeEventLog(event.fragment, event.args);
      assert.deepEqual(log.topics, encoded.topics, 'Noncanonical role topics');
      assert.equal(log.data.toLowerCase(), encoded.data.toLowerCase(), 'Noncanonical role data');
      return { index: receipts.findIndex(receipt => hash(receipt.transactionHash) === hash(log.transactionHash)),
        event: event.name, role: event.args.role, account: lower(event.args.account), sender: lower(event.args.sender) };
    });
    assert.deepEqual(actual, roleEvents[key], `${key}: unexpected grant/renounce/admin history`);
    const holders = Object.fromEntries(known.map(role => [role, new Set()]));
    for (const event of actual) {
      if (event.event === 'RoleGranted') holders[event.role].add(event.account);
      else holders[event.role].delete(event.account);
    }
    for (const role of known) {
      expect(key, 'getRoleAdmin', [role], ZeroHash, 'Wrong role administrator');
      for (const candidate of candidates) expect(key, 'hasRole', [role, candidate], holders[role].has(candidate), 'Current holder differs from exact replay');
    }
    roles[key] = { events: actual, holders: Object.fromEntries(known.map(role => [role, [...holders[role]].sort()])) };
  }
  const tokenState = { delegated: [], seeded: prefix === 17 };
  if (identities.GOV) {
    for (const [index, name] of voters.entries()) {
      const delegated = prefix > 12 + index;
      expect('GOV', 'balanceOf', [accounts[name]], allocations[index], 'GOV source allocation drift');
      expect('GOV', 'delegates', [accounts[name]], lower(delegated ? accounts[name] : ZeroAddress), 'Delegation stage drift', lower);
      expect('GOV', 'getVotes', [accounts[name]], delegated ? allocations[index] : 0n, 'Voting power stage drift');
      if (delegated) tokenState.delegated.push(name);
    }
    for (const candidate of candidates.filter(address => !voters.some(name => lower(accounts[name]) === address))) {
      expect('GOV', 'balanceOf', [candidate], 0n, 'Unexpected GOV balance');
      expect('GOV', 'delegates', [candidate], lower(ZeroAddress), 'Unexpected delegate', lower);
      expect('GOV', 'getVotes', [candidate], 0n, 'Unexpected votes');
    }
    const iface = interfaces.GOV;
    const delegateLogs = history.logs.filter(log => lower(log.address) === lower(addresses.GOV) && log.topics[0] === iface.getEvent('DelegateChanged').topicHash);
    assert.deepEqual(delegateLogs.map(log => {
      const event = iface.parseLog(log);
      return [lower(event.args.delegator), lower(event.args.fromDelegate), lower(event.args.toDelegate), hash(log.transactionHash)];
    }), tokenState.delegated.map(name => [lower(accounts[name]), lower(ZeroAddress), lower(accounts[name]), hash(receipts[12 + voters.indexOf(name)].transactionHash)]), 'Delegation history drift');
  }
  if (identities.BUD) for (const candidate of candidates) {
    const amount = candidate === lower(accounts.funding) ? BigInt(config.budSupply) - (prefix === 17 ? BigInt(config.treasurySeed) : 0n)
      : candidate === lower(addresses.Treasury) && prefix === 17 ? BigInt(config.treasurySeed) : 0n;
    expect('BUD', 'balanceOf', [candidate], amount, 'BUD seed stage/balance drift');
  }
  await mapProofReads(checks, check => check(), 8);
  for (const key of ['GOV', 'BUD']) if (identities[key]) {
    const iface = interfaces[key], events = history.logs.filter(log => lower(log.address) === lower(addresses[key]) && log.topics[0] === iface.getEvent('Transfer').topicHash);
    const expected = key === 'GOV' ? voters.map((name, index) => [lower(ZeroAddress), lower(accounts[name]), String(allocations[index]), hash(receipts[0].transactionHash)])
      : [[lower(ZeroAddress), lower(accounts.funding), config.budSupply, hash(receipts[1].transactionHash)],
        ...(prefix === 17 ? [[lower(accounts.funding), lower(addresses.Treasury), config.treasurySeed, hash(receipts[16].transactionHash)]] : [])];
    assert.deepEqual(events.map(log => {
      const event = iface.parseLog(log);
      return [lower(event.args.from), lower(event.args.to), String(event.args.value), hash(log.transactionHash)];
    }), expected, `${key}: unexpected token transfer history`);
  }
  return { identities, roles, tokenState };
}

/** Read-only proof, never an execution/replay or suffix authorization. All failures fail closed. */
export async function auditCaseBootstrapPrefix(options, { offlineBlockRpc } = {}) {
  return auditBootstrapPrefix(options, false, offlineBlockRpc);
}

async function auditBootstrapPrefix({ context, journal, rpc, root, confirmedPrefix }, collectDeployment = false, offlineBlockRpc) {
  try {
    assert.ok(Number.isInteger(confirmedPrefix) && confirmedPrefix >= 0 && confirmedPrefix <= 17, 'Invalid bootstrap prefix');
    assert.ok(isAbsolute(root), 'Exact pinned source root is required');
    // Own every mutable input before the first await.
    const { profile, accounts, profileSha256, accountsSha256 } = structuredClone(context);
    const snapshot = structuredClone(journal);
    assert.equal(profile.deploymentSource, SOURCE, 'Wrong deployment source');
    assert.equal(profile.bootstrap.length, 17, 'Wrong source bootstrap plan');
    assert.equal(snapshot.stage, 'BOOTSTRAP', 'Wrong journal stage');
    assert.equal(snapshot.profileSha256, profileSha256, 'Journal profile binding differs');
    assert.equal(snapshot.accountsSha256, accountsSha256, 'Journal account binding differs');
    assert.equal(snapshot.caseId, profile.caseId, 'Journal case binding differs');
    assert.deepEqual(profile.manifestTemplate.accounts, accounts.accounts ?? accounts, 'Profile account map differs');
    assert.ok(Array.isArray(snapshot.records), 'Missing durable bootstrap records');
    assert.ok(snapshot.records.length >= confirmedPrefix && snapshot.records.length <= 17, 'Missing/extra journal records');
    if (collectDeployment) {
      assert.equal(confirmedPrefix, 17, 'Actual manifest requires all seventeen completed operations');
      assert.equal(snapshot.records.length, 17, 'Actual manifest cannot include an unconfirmed tail');
      assert.ok(snapshot.records.every(record => record.status === 'CONFIRMED_K2' && record.receipt && record.transactionHash),
        'Actual manifest requires completed canonical receipts, not signed intent');
    }
    const signedTail = snapshot.records.slice(confirmedPrefix).some(record => Boolean(record.transactionHash));
    for (const [index, record] of snapshot.records.entries()) {
      assert.equal(record.operationId, profile.bootstrap[index].id, 'Journal gap/reordering');
      if (index >= confirmedPrefix) {
        assert.equal(index, confirmedPrefix, 'More than one unconfirmed tail record');
        assert.ok(['AWAITING_SIGNER', 'SIGNED', 'SUBMITTED'].includes(record.status) && !record.receipt, 'Invalid unconfirmed tail');
        const operation = profile.bootstrap[index], u = record.unsigned;
        assert.ok(u && sameAddress(u.from, operation.from) && sameAddress(u.to, operation.to)
          && u.data === operation.data && u.valueWei === operation.valueWei && u.nonce === operation.nonce
          && u.gasLimit === operation.gasLimit, 'Unconfirmed tail identity differs');
        if (record.transactionHash) {
          hash(record.transactionHash);
          assert.equal(await rpc('eth_getTransactionByHash', [record.transactionHash]), null, 'Unconfirmed tail is present on chain');
          assert.equal(await rpc('eth_getTransactionReceipt', [record.transactionHash]), null, 'Unconfirmed tail has a receipt');
        } else assert.equal(record.status, 'AWAITING_SIGNER', 'Signed tail has no durable hash');
      }
    }
    const manifest = structuredClone(profile.manifestTemplate);
    for (const [path, expected] of Object.entries(manifest.provenance.sourceHashes)) {
      assert.ok(!path.startsWith('/') && !path.split('/').includes('..'), 'Source path escapes root');
      assert.equal(sha256(await readFile(join(root, path))), expected, 'Pinned source file drift');
    }
    for (const [path, expected] of Object.entries(manifest.testnetScripts)) {
      assert.ok(path.startsWith('scripts/') && !path.split('/').includes('..'), 'Script path escapes root');
      assert.equal(sha256(await readFile(join(root, path))), expected, 'Pinned testnet script drift');
    }
    const { loadProject, CONFIG, SPECS, constructorArgs } = await import(pathToFileURL(join(root, 'scripts/governance_local.mjs')).href);
    const { checkSepoliaRoles, SEPOLIA } = await import(pathToFileURL(join(root, 'scripts/governance_sepolia.mjs')).href);
    const { artifacts, provenance } = await loadProject(root);
    assert.equal(provenance.sourceCommit, SOURCE, 'Source root is not exact e17');
    assert.deepEqual(manifest.provenance, provenance, 'Pinned source/artifact identity differs');
    assert.equal(manifest.sourceCommit, SOURCE, 'Manifest source differs');
    assert.deepEqual(manifest.config, CONFIG, 'Declared initial source config differs');
    assert.deepEqual(manifest.network, SEPOLIA, 'Manifest network policy differs');
    assert.equal(manifest.chainId, SEPOLIA.chainId, 'Manifest chain differs');
    assert.equal(manifest.format, SEPOLIA.format, 'Manifest format differs');
    assert.equal(manifest.confirmations, '2', 'Manifest confirmation policy differs');
    assert.equal(q(await rpc('eth_chainId')), 11155111n, 'Wrong chain');
    assert.equal(hash((await rpc('eth_getBlockByNumber', ['0x0', false])).hash), SEPOLIA.genesisHash, 'Wrong genesis');
    const tipHeight = q(await rpc('eth_blockNumber'));
    assert.ok(tipHeight >= 2n, 'Insufficient confirmation history');
    const height = tipHeight - 2n, H = toQuantity(height), tip = toQuantity(tipHeight);
    const anchor = await rpc('eth_getBlockByNumber', [H, false]), tipAnchor = await rpc('eth_getBlockByNumber', [tip, false]);
    assert.equal(q(anchor.number), height, 'Wrong confirmed anchor');
    assert.equal(q(tipAnchor.number), tipHeight, 'Wrong tip anchor');
    hash(anchor.hash); hash(tipAnchor.hash);
    const receipts = await mapProofReads(snapshot.records.slice(0, confirmedPrefix), (record, index) =>
      signedReceipt(rpc, profile.bootstrap[index], record, height, profile.policy.feeCapWei));
    for (let index = 1; index < receipts.length; index++) {
      const receipt = receipts[index];
      assert.ok(q(receipt.blockNumber) > q(receipts[index - 1].blockNumber)
        || (q(receipt.blockNumber) === q(receipts[index - 1].blockNumber) && q(receipt.transactionIndex) > q(receipts[index - 1].transactionIndex)), 'Bootstrap receipt order drift');
    }
    const createIdentities = [];
    assert.deepEqual(profile.creates.map(item => item.role), keys, 'Wrong CREATE order');
    manifest.contracts = {};
    for (const [index, creation] of profile.creates.entries()) {
      const operation = profile.bootstrap[index];
      assert.equal(operation.createdRole, creation.role, 'Wrong created role');
      assert.equal(operation.to, null, 'Expected CREATE operation');
      assert.equal(operation.nonce, String(BigInt(profile.initialNonces.deployer) + 6n + BigInt(index)), 'Wrong source CREATE nonce');
      assert.equal(creation.nonce, operation.nonce, 'CREATE nonce binding differs');
      const predicted = getCreateAddress({ from: manifest.accounts.deployer, nonce: BigInt(creation.nonce) });
      assert.equal(lower(creation.address), lower(predicted), 'Wrong predicted CREATE identity');
      // Constructors use earlier CREATE identities, even when those contracts do not exist yet.
      manifest.contracts[creation.role] = { address: index < confirmedPrefix ? getAddress(receipts[index].contractAddress) : creation.address,
        abiVersion: SPECS[creation.role].abiVersion };
      const expected = await new ContractFactory(artifacts[creation.role].abi, artifacts[creation.role].bytecode.object)
        .getDeployTransaction(...constructorArgs(creation.role, manifest));
      assert.equal(operation.data, expected.data.toLowerCase(), 'Creation source/arguments differ');
      if (index < confirmedPrefix) {
        assert.equal(lower(receipts[index].contractAddress), lower(predicted), 'Wrong actual CREATE identity');
        manifest.contracts[creation.role].deploymentBlock = q(receipts[index].blockNumber).toString();
        manifest.contracts[creation.role].transactionHash = hash(receipts[index].transactionHash);
      }
      createIdentities.push({ role: creation.role, nonce: creation.nonce, predicted, actual: index < confirmedPrefix ? getAddress(receipts[index].contractAddress) : null });
    }
    const interfaces = Object.fromEntries(Object.entries(artifacts).map(([key, artifact]) => [key, new Interface(artifact.abi)]));
    const calls = [
      ['Treasury', 'grantRole', [id('SPENDER_ROLE'), manifest.contracts.Timelock.address], 'deployer'],
      ['Treasury', 'grantRole', [ZeroHash, manifest.contracts.Timelock.address], 'deployer'],
      ...['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE'].map(role =>
        ['Timelock', 'grantRole', [id(role), manifest.contracts.Governor.address], 'deployer']),
      ['Treasury', 'renounceRole', [ZeroHash, manifest.accounts.deployer], 'deployer'],
      ['Timelock', 'renounceRole', [ZeroHash, manifest.accounts.deployer], 'deployer'],
      ...voters.map(role => ['GOV', 'delegate', [manifest.accounts[role]], role]),
      ['BUD', 'transfer', [manifest.contracts.Treasury.address, CONFIG.treasurySeed], 'funding'],
    ];
    const nextNonces = { ...profile.initialNonces, deployer: String(BigInt(profile.initialNonces.deployer) + 6n) };
    for (const [index, operation] of profile.bootstrap.entries()) {
      assert.equal(operation.stage, 'BOOTSTRAP', 'Operation stage differs');
      assert.equal(operation.valueWei, '0', 'Bootstrap carries native value');
      assert.equal(operation.nonce, nextNonces[operation.role], 'Bootstrap actor nonce sequence differs');
      nextNonces[operation.role] = String(BigInt(nextNonces[operation.role]) + 1n);
      assert.equal(lower(operation.from), lower(manifest.accounts[operation.role]), 'Operation actor differs');
      if (index < 5) assert.equal(operation.role, 'deployer', 'CREATE sender differs');
      else {
        const [key, method, args, role] = calls[index - 5];
        assert.equal(operation.role, role, 'Source call actor differs');
        assert.equal(operation.createdRole, null, 'Source call is not CREATE');
        assert.equal(lower(operation.to), lower(manifest.contracts[key].address), 'Source call target differs');
        assert.equal(operation.data, interfaces[key].encodeFunctionData(method, args).toLowerCase(), 'Source call data differs');
      }
    }
    const actors = Object.entries(manifest.accounts);
    const addressesByRole = actors.map(([, address]) => address);
    const observeActors = async () => {
      const result = {};
      const observations = await readBootstrapActors(rpc, addressesByRole, H);
      for (const [index, [role, address]] of actors.entries()) {
        const expected = BigInt(profile.initialNonces[role]) + (role === 'deployer' ? 6n : 0n)
          + BigInt(profile.bootstrap.slice(0, confirmedPrefix).filter(operation => operation.role === role).length);
        const offset = index * 6;
        const confirmed = observations[offset], latest = observations[offset + 1], pending = observations[offset + 2];
        for (const nonce of [confirmed, latest, pending]) assert.equal(q(nonce), expected, `${role}: actor nonce drift`);
        for (let i = 3; i < 6; i++) assert.equal(observations[offset + i], '0x', `${role}: actor acquired code`);
        result[role] = { address, confirmed, latest, pending, expected: expected.toString() };
      }
      return result;
    };
    const actorNonces = await observeActors();
    const addresses = new Set(profile.creates.map(item => lower(item.address)));
    const history = confirmedPrefix ? await canonicalHistory(rpc, q(receipts[0].blockNumber), tipHeight, addresses,
      new Map(receipts.map(receipt => [hash(receipt.transactionHash), receipt])), offlineBlockRpc) : { logs: [], headers: [] };
    const confirmedHistory = { ...history, logs: history.logs.filter(log => q(log.blockNumber) <= height) };
    const candidates = [...new Set([ZeroAddress, ...addressesByRole, ...addresses].map(lower))];
    const stateInputs = { rpc, profile, artifacts, config: CONFIG, prefix: confirmedPrefix, receipts, interfaces, candidates };
    const confirmedState = await observeState({ ...stateInputs, block: anchor, history: confirmedHistory });
    const tipState = await observeState({ ...stateInputs, block: tipAnchor, history });
    assert.deepEqual(confirmedState, tipState, 'Confirmed/tip bootstrap state differs');
    for (const [index, creation] of profile.creates.entries()) assert.equal(
      await rpc('eth_getCode', [creation.address, 'pending']), await rpc('eth_getCode', [creation.address, tip]),
      `${keys[index]}: pending code drift`);
    manifest.transactions = snapshot.records.slice(0, confirmedPrefix).map((record, index) => ({
      label: profile.bootstrap[index].label, transactionHash: record.transactionHash, status: 'CONFIRMED_K2', transaction: record.unsigned }));
    manifest.receipts = receipts.map((receipt, index) => ({ ...receipt, label: profile.bootstrap[index].label }));
    if (confirmedPrefix) manifest.scanFromBlock = q(receipts[0].blockNumber).toString();
    const sourceAudits = [];
    const sourceReads = transport => sourceRoleReads(transport, manifest, interfaces, candidates);
    if (confirmedPrefix >= 10) {
      if (confirmedPrefix === 10) sourceAudits.push(await checkSepoliaRoles(sourceReads(rpc), manifest, { root, stage: 'bootstrap' }));
      else {
        // Re-establish the full original gate at the irreversible boundary, never
        // reinterpret a transitional one-renounce state as a successful final audit.
        const boundary = q(receipts[9].blockNumber) + 2n;
        assert.ok(boundary < q(receipts[10].blockNumber), 'No K=2 bootstrap audit boundary before renounce');
        const historical = async (method, params = []) => {
          if (method === 'eth_blockNumber') return toQuantity(boundary);
          return rpc(method, params);
        };
        sourceAudits.push(await checkSepoliaRoles(sourceReads(historical), manifest, { root, stage: 'bootstrap' }));
      }
    }
    if (confirmedPrefix >= 12) sourceAudits.push(await checkSepoliaRoles(sourceReads(rpc), manifest, { root, stage: 'final' }));
    // Reobserve every receipt and every scanned header, not merely the end anchor.
    await mapProofReads(receipts, async receipt => assert.deepEqual(
      await rpc('eth_getTransactionReceipt', [receipt.transactionHash]), receipt, 'Receipt changed during prefix audit'));
    await mapProofReads(history.headers, async header => assert.equal(
      hash((await rpc('eth_getBlockByNumber', [toQuantity(BigInt(header.number)), false])).hash), header.hash, 'Canonical history changed during audit'));
    assert.deepEqual(await observeActors(), actorNonces, 'Actors changed during audit');
    assert.equal(hash((await rpc('eth_getBlockByNumber', [H, false])).hash), hash(anchor.hash), 'Confirmed anchor reorganized');
    assert.equal(hash((await rpc('eth_getBlockByNumber', [tip, false])).hash), hash(tipAnchor.hash), 'Tip anchor reorganized');
    const proof = freeze({ status: 'NOT_AUTHORIZED', canSign: false, canSend: false, canResume: false,
      caseId: profile.caseId, profileSha256, accountsSha256, sourceCommit: SOURCE, confirmedPrefix,
      signedTail, remainingProposalBlocked: signedTail,
      anchor: { number: height.toString(), hash: hash(anchor.hash) }, tipAnchor: { number: tipHeight.toString(), hash: hash(tipAnchor.hash) },
      createIdentities, actorNonces, ...confirmedState, sourceAudits,
      sourceAuditApplicability: confirmedPrefix < 10 ? 'PREFIX_BEFORE_FULL_SOURCE_BOOTSTRAP_GATE' : confirmedPrefix === 11 ? 'TRANSITIONAL_EXACT_REPLAY_AND_HISTORICAL_BOOTSTRAP_GATE' : 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED',
      confirmedOperationIds: profile.bootstrap.slice(0, confirmedPrefix).map(operation => operation.id),
      receiptLinks: receipts.map((receipt, index) => ({ operationId: profile.bootstrap[index].id,
        transactionHash: hash(receipt.transactionHash), signer: profile.bootstrap[index].from,
        nonce: profile.bootstrap[index].nonce, blockNumber: q(receipt.blockNumber).toString(),
        blockHash: hash(receipt.blockHash), transactionIndex: q(receipt.transactionIndex).toString(),
        contractAddress: receipt.contractAddress, k2: true })),
      remaining: signedTail ? [] : profile.bootstrap.slice(confirmedPrefix) });
    if (!collectDeployment) return proof;
    // These are the very objects just audited against D, not a second loader or
    // a template relabeled as a deployment. Terminal status belongs to campaign
    // reconciliation below, after the funding and retained-history gates pass.
    assert.equal(manifest.mode, 'SEPOLIA', 'Wrong manifest mode');
    manifest.preRenounceRoleCheck = sourceAudits[0];
    manifest.roleCheck = sourceAudits.at(-1);
    assert.equal(manifest.roleCheck.stage, 'final', 'Missing final source audit');
    const finalHeight = toQuantity(BigInt(manifest.roleCheck.height));
    const finalTip = toQuantity(BigInt(manifest.roleCheck.tipCheck.height));
    const finalAnchor = await rpc('eth_getBlockByNumber', [finalHeight, false]);
    const finalTipAnchor = await rpc('eth_getBlockByNumber', [finalTip, false]);
    assert.equal(hash(finalAnchor.hash), hash(manifest.roleCheck.blockHash), 'Final source audit anchor reorganized');
    assert.equal(hash(finalTipAnchor.hash), hash(manifest.roleCheck.tipCheck.blockHash), 'Final source tip anchor reorganized');
    manifest.roleCheck = { ...manifest.roleCheck,
      anchorRecheck: { height: manifest.roleCheck.height, blockHash: hash(finalAnchor.hash) },
      tipAnchorRecheck: { height: manifest.roleCheck.tipCheck.height, blockHash: hash(finalTipAnchor.hash) } };
    const abis = Object.fromEntries(keys.map(key => {
      assert.equal(sha256(JSON.stringify(artifacts[key].abi)), provenance.artifacts[key].abiSha256, `${key}: compiler ABI digest differs`);
      return [key, artifacts[key].abi];
    }));
    return freeze({ proof, manifest, abis });
  } catch (cause) {
    const error = new CaseError('BOOTSTRAP_AUDIT_BLOCKED');
    error.cause = cause;
    error.failureEvidence = freeze({ status: 'BLOCKED', code: 'BOOTSTRAP_AUDIT_BLOCKED', reason: cause.message,
      canSign: false, canSend: false, canResume: false });
    throw error;
  }
}

/** Fresh complete campaign proof and source assembly; no authority/sign/send input. */
export async function exportCaseBootstrapManifest(options) {
  const own = {
    profileBytes: copyPublicJsonBytes(options.profileBytes), accountsBytes: copyPublicJsonBytes(options.accountsBytes),
    fundingJournalBytes: copyPublicJsonBytes(options.fundingJournalBytes),
    approvedProfileSha256: options.approvedProfileSha256, approvedAccountsSha256: options.approvedAccountsSha256,
    approvedFundingJournalSha256: options.approvedFundingJournalSha256,
    helperSha: options.helperSha, campaignId: options.campaignId, schedule: options.schedule,
    approvedReviewSha256: options.approvedReviewSha256,
  };
  const root = options.root, approvedHistorySha256 = options.approvedHistorySha256, transport = options.rpc;
  assert.match(approvedHistorySha256, /^[0-9a-f]{64}$/, 'Exact approved retained history is required');
  const readHistory = options.store.readHistory.bind(options.store);
  const snapshotHistory = entries => entries.map(entry => ({ ...structuredClone(entry), journalBytes: Buffer.from(entry.journalBytes) }));
  const history = snapshotHistory(await readHistory());
  const historySha256 = sha256(JSON.stringify(history.map(({ claimSha256, journalSha256 }) => ({ claimSha256, journalSha256 }))));
  assert.equal(historySha256, approvedHistorySha256, 'Retained history approval differs');
  const readMethods = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBlockByHash',
    'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBalance', 'eth_getTransactionCount',
    'eth_getCode', 'eth_getStorageAt', 'eth_getLogs', 'eth_call']);
  const rpc = (method, params = []) => {
    assert.ok(readMethods.has(method), 'Manifest export is strictly read-only');
    return transport(method, params);
  };
  let assembly;
  const result = await reconcileBootstrapCampaign({ ...own, rpc,
    store: { readHistory: async () => history,
      claim: () => { throw new CaseError('MANIFEST_EXPORT_HAS_NO_AUTHORITY'); } },
    bootstrapAudit: async value => {
      assembly = await auditBootstrapPrefix({ ...value, root }, true);
      return assembly.proof;
    } });
  assert.equal(result.status, 'COMPLETE_K2', `Bootstrap export refused: ${result.errorCode ?? result.status}`);
  assert.equal(result.confirmedPrefix, 17, 'Incomplete bootstrap');
  assert.equal(result.historySha256, approvedHistorySha256, 'Reconciled history differs');
  assert.ok(assembly && !assembly.proof.signedTail && assembly.proof.remaining.length === 0, 'Unresolved bootstrap tail');
  assert.deepEqual(snapshotHistory(await readHistory()), history, 'Retained history changed during export');
  const bindings = { caseId: assembly.proof.caseId, campaignId: own.campaignId,
    profileSha256: own.approvedProfileSha256, accountsSha256: own.approvedAccountsSha256,
    fundingJournalSha256: own.approvedFundingJournalSha256, historySha256,
    helperSha: own.helperSha, sourceCommit: SOURCE, prefixProofSha256: result.prefixProofSha256 };
  const manifest = { ...assembly.manifest, status: 'DEPLOYED_K2', exportProvenance: bindings };
  return freeze({ manifest, abis: assembly.abis, reconciliation: result, bindings });
}
