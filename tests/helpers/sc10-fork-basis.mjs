// Public inputs only. Basis uses impersonation; optional second replay uses synthetic signers on a separate owned child.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Interface, getAddress, id, toBeHex, toQuantity } from 'ethers';
import { freshAccountCheck } from '../../scripts/prepare_fresh_sepolia_accounts.mjs';
import { flags, readPublic, outputNew } from '../../scripts/sc10_case_cli.mjs';
import { SOURCE, FUNDING_ORDER, ROLES, buildCaseProfile, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { parsePublicJson } from '../../scripts/sepolia_public_json.mjs';
import { createBasisNode, loadPinnedCaseSource, SOURCE_ROOT, syntheticActors } from './sc10-case-fork.mjs';

const cap = 500000000n, ceiling = 50000000000000000n, unit = 10n ** 18n;
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const [mode, ...args] = process.argv.slice(2);
const checkpoint = mode === '--offline-checkpoint';
const offline = checkpoint || mode === '--offline', synthetic = offline || mode === '--fork-synthetic';
assert.ok(synthetic || mode === '--fork-public-map', 'Choose --offline, --offline-checkpoint, --fork-synthetic or --fork-public-map');
const options = flags(args, synthetic ? [] : ['--case-id', '--accounts', '--approve-accounts-sha256']);
const caseId = synthetic ? 'sc10-synthetic-basis' : options['--case-id'];
if (!synthetic) assert.match(caseId, /^sc10-fresh-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const accountsBytes = synthetic ? encode({ format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111',
  signerOwner: 'dung0611', approvedSourceCommit: SOURCE,
  accounts: checkpoint ? syntheticActors().accounts :
    Object.fromEntries(ROLES.map(role => [role, getAddress('0x' + id(`${caseId}:${role}`).slice(-40))])) })
  : await readPublic(options['--accounts']);
const digest = sha256(accountsBytes);
if (!synthetic) assert.equal(digest, options['--approve-accounts-sha256']);
const map = parsePublicJson(accountsBytes);
assert.equal(map.signerOwner, 'dung0611');
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SOURCE_ROOT, encoding: 'utf8' }).trim(), SOURCE);
execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], { cwd: SOURCE_ROOT });
const source = await loadPinnedCaseSource();
const accounts = source.validateRoleMap(map, SOURCE);
assert.deepEqual(map.accounts, accounts);
const creates = freshAccountCheck()(accounts);
const abi = Object.fromEntries(Object.entries(source.artifacts).map(([key, a]) => [key, new Interface(a.abi)]));

// Check the same clean map before and after simulation. Never derive custody from these reads.
async function observe({ remote, rpc, anchor }) {
  const read = offline ? rpc : remote;
  const tag = offline ? 'latest' : anchor.number;
  const measurements = [];
  for (const { role, address } of [...Object.entries(accounts).map(([role, address]) => ({ role, address })), ...creates]) {
    for (const block of new Set([tag, 'latest', 'pending'])) {
      assert.equal(await read('eth_getTransactionCount', [address, block]), '0x0', `${role} nonce at ${block}`);
      assert.equal(await read('eth_getCode', [address, block]), '0x', `${role} code at ${block}`);
      assert.equal(await read('eth_getBalance', [address, block]), '0x0', `${role} not empty at ${block}`);
    }
    measurements.push({ role, address, latestNonce: '0', pendingNonce: '0', code: '0x', balanceWei: '0' });
  }
  if (!offline) {
    assert.equal((await remote('eth_getBlockByNumber', [tag, false])).hash, anchor.hash);
    assert.ok(BigInt(await remote('eth_blockNumber')) >= BigInt(tag) + 2n);
  }
  return { measurements };
}

// Project only touched public accounts, not the entire local fork or any private state.
async function overrides(local, changed) {
  let data = Buffer.from((await local('anvil_dumpState')).slice(2), 'hex');
  if (data[0] === 31 && data[1] === 139) data = gunzipSync(data);
  const dump = JSON.parse(data).accounts;
  const state = {};
  for (const address of changed) {
    const account = dump[address.toLowerCase()];
    assert.ok(account, 'Missing changed account in Anvil state');
    const storage = Object.entries(account.storage ?? {});
    state[address] = { balance: toQuantity(account.balance), nonce: toQuantity(account.nonce), code: account.code ?? '0x',
      ...(storage.length ? { stateDiff: Object.fromEntries(storage.map(([k, v]) => [toBeHex(k, 32), toBeHex(v, 32)])) } : {}) };
  }
  return state;
}

async function simulate({ rpc, local, remote, anchor }, prefunds) {
  const steps = [], changed = new Set([accounts.deployer]);
  await rpc('anvil_setBalance', [accounts.deployer, toQuantity(ceiling)]);
  for (const role of ['deployer', ...FUNDING_ORDER]) await local('anvil_impersonateAccount', [accounts[role]]);
  async function estimate(request) {
    const pending = await rpc('eth_getBlockByNumber', ['pending', false]);
    const context = { number: pending.number, time: pending.timestamp };
    const read = offline ? rpc : remote;
    const params = offline ? ['pending'] : [anchor.number, await overrides(local, changed), context];
    const gas = BigInt(await read('eth_estimateGas', [request, ...params]));
    const padded = source.gasLimit(gas);
    assert.ok(padded <= BigInt(pending.gasLimit) && padded <= BigInt(anchor.gasLimit) && padded <= 0xffffffffn);
    const output = await read('eth_call', [{ ...request, gas: toQuantity(padded), gasPrice: toQuantity(cap) }, ...params]);
    return { request, gas, padded, output, context };
  }
  async function send(label, category, quote) {
    const { request, gas, padded, output, context } = quote;
    const nonce = await rpc('eth_getTransactionCount', [request.from, 'pending']);
    assert.equal(nonce, await rpc('eth_getTransactionCount', [request.from, 'latest']));
    const hash = await local('eth_sendTransaction', [{ ...request, nonce, gas: toQuantity(padded), gasPrice: toQuantity(cap) }]);
    await rpc('anvil_mine', ['0x3', '0x1']);
    const receipt = await source.waitConfirmed(rpc, hash, { timeoutMs: 5000, pollMs: 20 });
    assert.equal(getAddress(receipt.from), request.from);
    assert.equal(receipt.to && getAddress(receipt.to), request.to ?? null);
    if (!request.to) assert.equal(await rpc('eth_getCode', [receipt.contractAddress, 'latest']), output);
    changed.add(request.from);
    changed.add(getAddress(request.to ?? receipt.contractAddress));
    steps.push({ index: steps.length + 1, category, label, request, remoteEstimate: String(gas),
      estimateSource: offline ? 'LOCAL_ONLY' : 'REMOTE_WITH_FORK_STATE_AND_TIME_OVERRIDES',
      paddedGas: String(padded), blockContextOverride: context, paddedCallSha256: sha256(output),
      localTransaction: { hash, nonce, receipt, classification: 'OWNED_ANVIL_ONLY' } });
    return hash;
  }
  for (const role of FUNDING_ORDER) {
    const request = { from: accounts.deployer, to: accounts[role], data: '0x', value: toQuantity(prefunds[role]) };
    await send(`prefund ${role}`, 'EXACT_NEW_PREFUND', await estimate(request));
  }
  let quote, latest;
  const manifest = await source.deploySepolia(async (method, params) => {
    if (method === 'eth_gasPrice') return toQuantity(cap); // local worst-case simulation only
    if (method !== 'eth_estimateGas') return rpc(method, params);
    quote = await estimate(params[0]);
    return toQuantity(quote.gas);
  }, { root: SOURCE_ROOT, roleMap: map, fork: true, maxFeePerGas: cap, maxTotalCost: ceiling,
    validUntil: new Date(Date.now() + 3600000).toISOString(),
    persist: async m => { latest = m.transactions.at(-1); },
    transmit: async tx => {
      assert.equal(tx.gasLimit, toQuantity(quote.padded));
      return send(latest.label, 'BOOTSTRAP', quote);
    } });
  const address = key => manifest.contracts[key].address;
  for (const { role, address: expected } of creates) assert.equal(address(role), expected);
  async function call(key, name, ...args) {
    const data = abi[key].encodeFunctionData(name, args);
    const result = await rpc('eth_call', [{ to: address(key), data }, 'latest']);
    return abi[key].decodeFunctionResult(name, result)[0];
  }
  const moveTo = async time => {
    const now = BigInt((await rpc('eth_getBlockByNumber', ['latest', false])).timestamp);
    assert.ok(time > now);
    await local('evm_setNextBlockTimestamp', [Number(time)]);
    await rpc('evm_mine');
    assert.ok(BigInt((await rpc('eth_getBlockByNumber', ['latest', false])).timestamp) >= time);
  };
  async function demo(role, name, ...args) {
    const data = abi.Governor.encodeFunctionData(name, args);
    await send(`${role} ${name}`, 'DEMO', await estimate({ from: accounts[role], to: address('Governor'), data, value: '0x0' }));
  }
  for (const [title, proposer] of [['TC01: Chi ngân sách', 'A'], ['TC02: Kiểm tra quorum', 'D']]) {
    const description = JSON.stringify({ version: 1, title, body: `${caseId} | source=${SOURCE} | map=${digest}` });
    const requestId = id(description + ' | requestId');
    const payment = abi.Treasury.encodeFunctionData('disburse', [requestId, accounts.recipient, 1000n * unit]);
    const action = [[address('Treasury')], [0n], [payment]];
    const args = [...action, id(description)];
    const proposal = await call('Governor', 'hashProposal', ...args);
    await demo(proposer, 'propose', ...action, description);
    await moveTo(await call('Governor', 'proposalSnapshot', proposal) + 1n);
    await demo(proposer, 'castVote', proposal, 1);
    if (proposer === 'A') await demo('B', 'castVote', proposal, 1);
    await moveTo(await call('Governor', 'proposalDeadline', proposal) + 1n);
    if (proposer === 'A') {
      assert.equal(await call('Governor', 'state', proposal), 4n);
      await demo('caller', 'queue', ...args);
      await moveTo(await call('Governor', 'proposalEta', proposal));
      await demo('caller', 'execute', ...args);
    }
    assert.equal(await call('Governor', 'state', proposal), proposer === 'A' ? 7n : 3n);
    assert.equal(await call('Treasury', 'paidRequests', requestId), proposer === 'A');
    assert.equal(await call('BUD', 'balanceOf', address('Treasury')), 9000n * unit);
    assert.equal(await call('BUD', 'balanceOf', accounts.recipient), 1000n * unit);
  }
  assert.equal(steps.length, 30);
  return { steps, manifest };
}

const node = await createBasisNode(offline);
try {
  const remoteBefore = await observe(node);
  const snapshot = await node.rpc('evm_snapshot');
  // Resolve the funding dependency without using estimates from any old case.
  const initial = Object.fromEntries(FUNDING_ORDER.map(role => [role, 2000000000000000n]));
  const trial = await simulate(node, initial);
  const exact = {};
  for (const role of FUNDING_ORDER) {
    const cost = trial.steps.filter(s => s.request.from === accounts[role]).reduce((n, s) => n + BigInt(s.paddedGas) * cap, 0n);
    exact[role] = cost + (cost + 19n) / 20n;
  }
  assert.equal(await node.rpc('evm_revert', [snapshot]), true);
  const { steps, manifest } = await simulate(node, exact);
  if (!offline) assert.deepEqual(await observe(node), remoteBefore);
  const basis = { caseId, sourceCommit: SOURCE, accountsFileSha256: digest, realTransactionAuthority: false,
    classification: 'PREPARATION_SIMULATION_NOT_ACTUAL_SEPOLIA_DEPLOYMENT',
    status: 'FULL_DISPOSABLE_FORK_SIMULATION_COMPLETE_NOT_ACTUAL_TESTNET_ACCEPTANCE',
    synthetic, offline, anchor: { number: node.anchor.number, hash: node.anchor.hash }, remoteBefore,
    simulatedDeployerBalanceWei: String(ceiling), contracts: manifest.contracts, steps };
  const basisBytes = encode(basis), provenanceBytes = encode(manifest.provenance);
  const manifestBytes = encode({ classification: 'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST', manifest });
  const profile = buildCaseProfile({ caseId, accountsBytes, basisBytes, provenanceBytes, manifestBytes,
    approvedAccountsSha256: digest, approvedBasisSha256: sha256(basisBytes),
    approvedProvenanceSha256: sha256(provenanceBytes), approvedManifestSha256: sha256(manifestBytes) });
  assert.equal(profile.policy.ttlSeconds, 480);
  assert.deepEqual(profile.funding.map(row => row.valueWei), FUNDING_ORDER.map(role => String(exact[role])));
  if (checkpoint) {
    // Compare an independent signed replay with this e17 rehearsal on identical inputs.
    const { replay } = await import('./sc10-checkpoint-replay.mjs');
    await replay({ profile, source, abi, reference: steps });
  }
  if (!synthetic) {
    await outputNew(join(node.directory, 'artifact-provenance.json'), provenanceBytes);
    await outputNew(join(node.directory, 'simulation-manifest.json'), manifestBytes);
    await outputNew(join(node.directory, 'basis-report.json'), basisBytes);
  }
  console.log(JSON.stringify({ mode, directory: node.directory, status: synthetic ? 'SYNTHETIC_ONLY' : 'SIMULATION_ONLY_NOT_AUTHORIZED',
    operations: steps.length, totalBudgetWei: profile.totalBudgetWei, fundingOutflowCapWei: profile.fundingOutflowCapWei }));
} finally { await node.close(); }
