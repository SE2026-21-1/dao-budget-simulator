import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { appendFile, mkdir, mkdtemp, readFile, readdir, readlink, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL,fileURLToPath } from 'node:url';
import { AbiCoder, ContractFactory, Interface, Transaction, Wallet, ZeroHash, getCreateAddress, id, keccak256, toQuantity } from 'ethers';
import { SOURCE, ENDPOINT, sha256, validateCaseProfile, buildCaseProfile } from '../../scripts/sc10_case_profile.mjs';
export const SOURCE_ROOT = process.env.SC10_CASE_SOURCE_ROOT ?? '/home/ptdung/dao-sc10-deploy-e17ef61';
export const PUBLIC_BASIS = fileURLToPath(new URL('../../docs/evidence/sc10-new-case-adapter-20261205/basis-report.json',import.meta.url));
export const ALLOW_RPC_ENV = 'SC10_CASE_FORK_ALLOW_RPC_READ_ONLY';
const ROLES = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'];
const CAP = 500000000n;
const CEILING = 50000000000000000n;
const READS = new Set(['web3_clientVersion', 'net_version', 'eth_chainId', 'eth_blockNumber',
  'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_getBalance', 'eth_getTransactionCount', 'eth_getCode',
  'eth_getStorageAt', 'eth_getProof', 'eth_getLogs', 'eth_getTransactionByHash', 'eth_getTransactionReceipt',
  'eth_getBlockReceipts', 'eth_gasPrice', 'eth_call', 'eth_estimateGas', 'eth_getUncleByBlockHashAndIndex',
  'eth_getUncleByBlockNumberAndIndex']);
const MUTATIONS = new Set(['anvil_setBalance', 'anvil_mine', 'anvil_setNextBlockBaseFeePerGas',
  'anvil_setBlockTimestampInterval', 'evm_mine', 'evm_snapshot', 'evm_revert', 'eth_sendRawTransaction']);
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const pause = ms => new Promise(done => setTimeout(done, ms));
const padded = value => (BigInt(value) * 120n + 99n) / 100n;

async function listen(server) {
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  return server.address().port;
}
async function closeServer(server) {
  if (!server?.listening) return;
  server.closeAllConnections?.();
  await new Promise((done, reject) => server.close(error => error ? reject(error) : done()));
}
async function freePort() {
  const reservation = createTcpServer();
  const port = await listen(reservation);
  await closeServer(reservation);
  return port;
}
async function exchange(endpoint, method, params = []) {
  const request = { jsonrpc: '2.0', id: 1, method, params };
  const response = await fetch(endpoint, { method: 'POST', redirect: 'error',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(request), signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, `${method}: HTTP failure`);
  const payload = await response.json();
  assert.equal(payload.id, request.id);
  assert.equal(payload.jsonrpc, '2.0');
  if (payload.error) throw new Error(`${method}: ${JSON.stringify(payload.error)}`);
  assert.ok(Object.hasOwn(payload, 'result'));
  return payload.result;
}

/** No process/network activity occurs on import. Explicit test-only read permission is mandatory. */
export async function createOwnedCaseFork({ allowRPCReadOnly = false } = {}) {
  assert.equal(allowRPCReadOnly, true, 'Explicit test option allowRPCReadOnly required');
  assert.equal(process.env[ALLOW_RPC_ENV], '1', `Set ${ALLOW_RPC_ENV}=1 for this scoped harness only`);
  return ownedNode(false);
}

export async function createOfflineCase() {
  assert.equal(process.env.SC10_OPTION_C_LOCAL, '1');
  assert.notEqual(process.env[ALLOW_RPC_ENV], '1', 'Do not mix local and fork runs');
  return ownedNode(true);
}

// Impersonation is confined to a dedicated disposable node. Never add these
// methods to the signed journal harness or to the upstream read allowlist.
export async function createBasisNode(offline) {
  assert.equal(process.env[ALLOW_RPC_ENV] === '1', !offline);
  assert.equal(process.env.SC10_OPTION_C_LOCAL === '1', offline);
  return ownedNode(offline, true);
}

async function ownedNode(offline, basis = false) {
  assert.equal(process.versions.node, '24.15.0', 'Pinned Node24.15.0 required');
  const anvil = await realpath(process.env.SC10_CASE_ANVIL ?? '/home/ptdung/.foundry/bin/anvil');
  assert.match(execFileSync(anvil, ['--version'], { encoding: 'utf8' }), /anvil Version: 1\.8\.5(?:[-+\s]|$)/);
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: SOURCE_ROOT, encoding: 'utf8' }).trim(), SOURCE);
  const directory = await mkdtemp(join(tmpdir(), 'sc10-case-fork-evidence-'));
  await mkdir(join(directory, 'anvil'), { mode: 0o700 });
  const report = { classification: 'SYNTHETIC_ACTORS_OWNED_FORK_ONLY_NOT_REAL_CASE_AUTHORITY',
    source: SOURCE, node: process.versions.node, anvil, endpoint: ENDPOINT, remoteMutations: 0,
    rejectedRemoteMethods: [], localMutations: 0, sends: [], scenarios: [], evidenceDirectory: directory };
  const record = (name, value) => appendFile(join(directory, `${name}.jsonl`), JSON.stringify(value) + '\n');
  let child, proxy, endpoint, instance, anchor, genesis, startTicks;
  let scenario = 'setup';
  let admitSigned = () => { throw new Error('SIGNED_TRANSPORT_NOT_BOUND_TO_DURABLE_JOURNAL'); };
  const raw = (method, params = []) => exchange(endpoint, method, params);
  const remote = async (method, params = []) => {
    assert.equal(offline, false, 'Offline rehearsal has no upstream');
    assert.ok(READS.has(method), `REMOTE_READONLY_FIREWALL:${method}`);
    assert.ok(!/^(eth_send|anvil_|evm_|personal_|wallet_|miner_)/.test(method));
    const value = await exchange(ENDPOINT, method, params);
    await record('upstream-readonly', { method, params, result: value });
    return value;
  };
  async function socketProof() {
    assert.ok(child?.pid && child.exitCode === null && child.signalCode === null, 'OWNED_CHILD_NOT_ALIVE');
    const prefix = `/proc/${child.pid}`;
    const stat = await readFile(`${prefix}/stat`, 'utf8');
    assert.equal(stat.slice(stat.lastIndexOf(') ') + 2).split(' ')[19], startTicks, 'PID_REUSED');
    assert.equal(await realpath(`${prefix}/exe`), anvil, 'OWNED_EXECUTABLE_CHANGED');
    assert.equal(await realpath(`${prefix}/cwd`), join(directory, 'anvil'), 'OWNED_DATA_DIRECTORY_CHANGED');
    const cmdline = (await readFile(`${prefix}/cmdline`, 'utf8')).split('\0').filter(Boolean);
    assert.deepEqual(cmdline.slice(1), report.args, 'OWNED_COMMAND_CHANGED');
    const port = new URL(endpoint).port;
    const expected = '0100007F:' + Number(port).toString(16).toUpperCase().padStart(4, '0');
    const rows = (await readFile('/proc/net/tcp', 'utf8')).trim().split('\n').slice(1).map(row => row.trim().split(/\s+/));
    const matches = rows.filter(row => row[1] === expected && row[3] === '0A');
    assert.equal(matches.length, 1, 'EXACT_LOOPBACK_LISTENER_REQUIRED');
    const inode = matches[0][9];
    let owned = false;
    for (const fd of await readdir(`${prefix}/fd`)) {
      try { if (await readlink(`${prefix}/fd/${fd}`) === `socket:[${inode}]`) owned = true; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    assert.equal(owned, true, 'LISTENER_NOT_OWNED_BY_CHILD');
    return { pid: child.pid, startTicks, inode, endpoint, executable: anvil };
  }
  async function verifyOwned() {
    const os = await socketProof();
    const metadata = await raw('anvil_metadata');
    assert.equal(metadata.instanceId, instance, 'ANVIL_INSTANCE_CHANGED');
    if (offline) assert.ok(!metadata.forkedNetwork);
    else assert.equal(BigInt(metadata.forkedNetwork?.forkBlockNumber), BigInt(anchor.number), 'FORK_ANCHOR_CHANGED');
    assert.equal(BigInt(await raw('eth_chainId')), 11155111n);
    if (anchor) assert.equal((await raw('eth_getBlockByNumber', [anchor.number, false])).hash, anchor.hash, 'ANCHOR_CHANGED');
    return { os, metadata };
  }
  const rpc = async (method, params = []) => {
    if (method === 'eth_getBlockByNumber' && params[0] === '0x0') return structuredClone(genesis);
    if (MUTATIONS.has(method)) {
      const ownership = await verifyOwned();
      let signed;
      if (method === 'eth_sendRawTransaction') {
        signed = Transaction.from(params[0]);
        assert.equal(signed.chainId, 11155111n);
        assert.equal(signed.type, 0);
        assert.ok(signed.signature && signed.from);
        await admitSigned(signed);
        assert.ok(!report.sends.some(value => value.scenario === scenario && value.hash === signed.hash), 'DUPLICATE_SEND');
      }
      const result = await raw(method, params);
      report.localMutations++;
      if (signed) report.sends.push({ scenario, hash: signed.hash, from: signed.from, nonce: signed.nonce });
      await record('owned-mutations', { scenario, method,
        params: signed ? [{ transactionHash: signed.hash, rawBytesNotRetained: true }] : params, result, ownership });
      if (signed) {
        // Manual mining makes inclusion deterministic; an accepted hash is not a receipt.
        assert.equal(await raw('eth_getTransactionReceipt', [signed.hash]), null,
          'MANUAL_FORK_TRANSACTION_MUST_BE_PENDING_BEFORE_INCLUSION');
        await rpc('anvil_mine', ['0x1']);
        const included = await raw('eth_getTransactionReceipt', [signed.hash]);
        assert.equal(included?.transactionHash, signed.hash, 'REAL_LOCAL_INCLUSION_REQUIRED');
        assert.match(included?.blockHash ?? '', /^0x[0-9a-fA-F]{64}$/, 'REAL_LOCAL_INCLUSION_BLOCK_REQUIRED');
        // Only descendants of that genuinely included transaction count toward K2.
        await rpc('anvil_mine', ['0x2']);
      }
      return result;
    }
    assert.ok(READS.has(method) || method === 'anvil_metadata', `LOCAL_METHOD_DENIED:${method}`);
    return raw(method, params);
  };
  const close = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await Promise.race([new Promise(done => child.once('exit', done)), pause(3000)]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        await new Promise(done => child.once('exit', done));
      }
    }
    await closeServer(proxy);
    await writeFile(join(directory, 'report.json'), encode(report));
  };
  try {
    const genesisHash = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
    if (offline) {
      // Replay only the public Sepolia genesis header for the network guards.
      // All nonzero blocks, transactions, storage and receipts come from this child.
      genesis = { hash: genesisHash, number: '0x0', timestamp: '0x6159af19', parentHash: ZeroHash, transactions: [] };
      report.classification = 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET';
      report.endpoint = null;
    } else {
      assert.equal(BigInt(await remote('eth_chainId')), 11155111n);
      genesis = await remote('eth_getBlockByNumber', ['0x0', false]);
      assert.equal(genesis.hash, genesisHash);
      const tip = BigInt(await remote('eth_blockNumber'));
      anchor = await remote('eth_getBlockByNumber', [toQuantity(tip - 2n), false]);
    }
    const cache = new Map();
    proxy = createServer(async (request, response) => {
      try {
        assert.equal(request.method, 'POST');
        let body = '';
        for await (const chunk of request) { body += chunk; assert.ok(body.length <= 4 * 1024 * 1024); }
        const payload = JSON.parse(body);
        const answer = async value => {
          if (!READS.has(value.method)) {
            report.rejectedRemoteMethods.push(value.method);
            return { jsonrpc: '2.0', id: value.id, error: { code: -32601, message: 'READ_ONLY_UPSTREAM_FIREWALL' } };
          }
          assert.ok(!/^(eth_send|anvil_|evm_|personal_|wallet_|miner_)/.test(value.method));
          if (offline) {
            const byHash = value.method === 'eth_getBlockByHash' && value.params[0] === genesisHash;
            return { jsonrpc: '2.0', id: value.id, result: byHash ? genesis : await rpc(value.method, value.params) };
          }
          const key = JSON.stringify([value.method, value.params ?? []]);
          if (!cache.has(key)) cache.set(key, remote(value.method, value.params ?? []));
          try { return { jsonrpc: '2.0', id: value.id, result: await cache.get(key) }; }
          catch (error) { cache.delete(key); return { jsonrpc: '2.0', id: value.id, error: { code: -32000, message: error.message } }; }
        };
        const result = Array.isArray(payload) ? await Promise.all(payload.map(answer)) : await answer(payload);
        response.writeHead(200, { 'content-type': 'application/json' }); response.end(JSON.stringify(result));
      } catch (error) { response.writeHead(400); response.end(JSON.stringify({ error: error.message })); }
    });
    const proxyPort = await listen(proxy);
    const upstream = `http://127.0.0.1:${proxyPort}`;
    const port = await freePort(); endpoint = `http://127.0.0.1:${port}`;
    report.args = ['--host', '127.0.0.1', '--port', String(port), '--accounts', '0', '--chain-id', '11155111',
      ...(offline ? [] : ['--fork-url', upstream, '--fork-block-number', String(BigInt(anchor.number)), '--no-fork-node-info']),
      '--hardfork', 'amsterdam', '--gas-limit', offline ? '60000000' : String(BigInt(anchor.gasLimit)),
      '--gas-price', '500000000', '--disable-min-priority-fee', '--no-mining', '--no-bal', '--silent'];
    report.anchor = anchor; report.localEndpoint = endpoint; report.firewallEndpoint = upstream;
    child = spawn(anvil, report.args, { cwd: join(directory, 'anvil'),
      env: { PATH: process.env.PATH, HOME: join(directory, 'anvil'), XDG_CACHE_HOME: join(directory, 'anvil', 'cache') },
      stdio: ['ignore', 'pipe', 'pipe'] });
    let childError;
    child.once('error', error => { childError = error; });
    child.stdout.on('data', bytes => { void appendFile(join(directory, 'anvil.log'), bytes); });
    child.stderr.on('data', bytes => { void appendFile(join(directory, 'anvil.log'), bytes); });
    const deadline = Date.now() + 60000;
    while (true) {
      if (childError) throw childError;
      assert.equal(child.exitCode, null, 'ANVIL_EXITED_DURING_STARTUP');
      assert.ok(Date.now() < deadline, 'ANVIL_STARTUP_TIMEOUT');
      try { if (BigInt(await raw('eth_chainId')) === 11155111n) break; } catch {}
      await pause(100);
    }
    startTicks = (await readFile(`/proc/${child.pid}/stat`, 'utf8')).split(') ')[1].split(' ')[19];
    const metadata = await raw('anvil_metadata'); instance = metadata.instanceId; assert.ok(instance);
    if (offline) report.anchor = anchor = await raw('eth_getBlockByNumber', ['0x0', false]);
    report.initialOwnership = await verifyOwned();
    await rpc('anvil_setBlockTimestampInterval', [1]);
    // Explicit local fee environment; the operational RPC continues to observe the real oracle.
    await rpc('anvil_setNextBlockBaseFeePerGas', ['0xf4240']);
    await rpc('anvil_mine', ['0x3']);
    report.syntheticFeeEnvironment = { nextBlockBaseFeeWei: '1000000',
      classification: 'OWNED_FORK_ONLY_EXPLICIT_LOCAL_BASE_FEE_CONFIGURATION', oracleResponses: 'UNMODIFIED_ANVIL_RPC' };
    if (basis) {
      report.classification = 'UNSIGNED_LOCAL_IMPERSONATION_ONLY_NOT_TESTNET';
      const local = async (method, params = []) => {
        assert.ok(['anvil_impersonateAccount', 'eth_sendTransaction', 'anvil_dumpState', 'evm_setNextBlockTimestamp'].includes(method));
        const ownership = await verifyOwned();
        const result = await raw(method, params);
        if (method !== 'anvil_dumpState') {
          report.localMutations++;
          await record('owned-mutations', { method, params, result, ownership });
        }
        return result;
      };
      return { directory, rpc, local, anchor, remote, close };
    }
    return { directory, rpc, report, anchor, verifyOwned, close,
      beginScenario(name, admission) { scenario = name; admitSigned = admission; report.scenarios.push(name); },
      snapshot: () => rpc('evm_snapshot'), revert: snapshot => rpc('evm_revert', [snapshot]),
      async assertFirewallRejects(method) {
        await assert.rejects(exchange(upstream, method, []), /READ_ONLY_UPSTREAM_FIREWALL/);
        assert.equal(report.rejectedRemoteMethods.at(-1), method);
      },
      save: (name, value) => writeFile(join(directory, name), encode(value), { flag: 'wx', mode: 0o600 }) };
  } catch (error) { report.failure = error.message; await close(); throw error; }
}

/** Known public deterministic test keys, unrelated to every actual N1 actor. */
export function syntheticActors() {
  const wallets = Object.fromEntries(ROLES.map(role => [role, new Wallet(id(`SC10_CASE_FORK_PUBLIC_TEST_KEY_ONLY:${role}`))]));
  return { wallets, accounts: Object.fromEntries(ROLES.map(role => [role, wallets[role].address])) };
}

export async function loadPinnedCaseSource() {
  const local = await import(pathToFileURL(join(SOURCE_ROOT, 'scripts/governance_local.mjs')));
  const sepolia = await import(pathToFileURL(join(SOURCE_ROOT, 'scripts/governance_sepolia.mjs')));
  const loaded = await local.loadProject(SOURCE_ROOT);
  assert.equal(loaded.provenance.sourceCommit, SOURCE);
  return { ...local, ...sepolia, ...loaded };
}

/** ABI/source-generated synthetic fixture; recorded estimates are conservative inputs, not N1 proofs. */
export async function buildSyntheticCase(fork, profileFormat = 'dao-budget-sc10-case-profile-v1') {
  return buildCase(fork, profileFormat, syntheticActors(), false);
}

// No caller-supplied wallet, account map or key material.
export async function freshDisposableCase(fork, profileFormat) {
  const wallets = Object.fromEntries(ROLES.map(role => [role, Wallet.createRandom()]));
  const accounts = Object.fromEntries(ROLES.map(role => [role, wallets[role].address]));
  return buildCase(fork, profileFormat, { wallets, accounts }, true);
}

async function buildCase(fork, profileFormat, { accounts, wallets }, fresh) {
  const source = await loadPinnedCaseSource();
  const recordedBytes = await readFile(PUBLIC_BASIS);
  const recorded = JSON.parse(recordedBytes);
  assert.equal(recorded.sourceCommit, SOURCE);
  assert.equal(recorded.steps.length, 30);
  const caseId = `sc10-synthetic-owned-fork-${fresh ? accounts.deployer.slice(2).toLowerCase() : process.pid}`;
  const roleMap = { format: 'dao-budget-sepolia-accounts-v1', chainId: '11155111',
    approvedSourceCommit: SOURCE, signerOwner: 'dung0611', accounts };
  const accountsBytes = encode(roleMap);
  const initialNonces = {};
  const measurements = [];
  for (const role of ROLES) {
    const address = accounts[role];
    const latest = await fork.rpc('eth_getTransactionCount', [address, 'latest']);
    const pending = await fork.rpc('eth_getTransactionCount', [address, 'pending']);
    assert.equal(latest, '0x0', `Synthetic actor is not fresh: ${role}`);
    assert.equal(pending, latest);
    assert.equal(await fork.rpc('eth_getCode', [address, 'latest']), '0x');
    assert.equal(await fork.rpc('eth_getBalance', [address, 'latest']), '0x0');
    initialNonces[role] = '0';
    measurements.push({ role, address, latestNonce: '0', pendingNonce: '0',
      balanceWei: role === 'deployer' ? String(CEILING) : '0', code: '0x' });
  }
  await fork.rpc('anvil_setBalance', [accounts.deployer, toQuantity(CEILING)]);
  await fork.rpc('anvil_mine',['0x3']);
  const contracts = Object.fromEntries(Object.keys(source.SPECS).map((key, index) => [key, {
    address: getCreateAddress({ from: accounts.deployer, nonce: 6 + index }), abiVersion: source.SPECS[key].abiVersion,
  }]));
  for (const { address } of Object.values(contracts)) {
    assert.equal(await fork.rpc('eth_getCode', [address, 'latest']), '0x', 'Synthetic CREATE collision');
    assert.equal(await fork.rpc('eth_getTransactionCount', [address, 'latest']), '0x0', 'Synthetic CREATE nonce collision');
  }
  const testnetScripts = {};
  for (const name of ['governance_sepolia.mjs', 'deploy_sepolia.mjs', 'check_roles_sepolia.mjs',
    'preflight_sepolia.mjs', 'sepolia_cli.mjs', 'smoke_lifecycle.mjs']) {
    testnetScripts[`scripts/${name}`] = sha256(await readFile(join(SOURCE_ROOT, 'scripts', name)));
  }
  const manifest = { format: source.SEPOLIA.format, chainId: '11155111', network: { ...source.SEPOLIA },
    sourceCommit: SOURCE, provenance: source.provenance, testnetScripts, roleMap, accounts, confirmations: '2',
    config: { ...source.CONFIG }, contracts, receipts: [], transactions: [], mode: 'DISPOSABLE_FORK_NOT_TESTNET', status: 'IN_PROGRESS' };
  const interfaces = Object.fromEntries(Object.entries(source.artifacts).map(([key, artifact]) => [key, new Interface(artifact.abi)]));
  const bootstrap = [];
  const nonces = { ...initialNonces, deployer: '6' };
  function operation(label, role, to, data) {
    const nonce = nonces[role]; nonces[role] = String(BigInt(nonce) + 1n);
    return { label, request: { from: accounts[role], ...(to ? { to } : {}), data: data.toLowerCase(), value: '0x0' },
      localTransaction: { nonce: toQuantity(BigInt(nonce)) } };
  }
  for (const [key, artifact] of Object.entries(source.artifacts)) {
    const tx = await new ContractFactory(artifact.abi, artifact.bytecode.object)
      .getDeployTransaction(...source.constructorArgs(key, manifest));
    bootstrap.push(operation(`deploy ${key}`, 'deployer', null, tx.data));
  }
  const call = (key, method, args, role = 'deployer') => operation(`${key}.${method}`, role,
    contracts[key].address, interfaces[key].encodeFunctionData(method, args));
  bootstrap.push(call('Treasury', 'grantRole', [id('SPENDER_ROLE'), contracts.Timelock.address]));
  bootstrap.push(call('Treasury', 'grantRole', [ZeroHash, contracts.Timelock.address]));
  for (const name of ['PROPOSER_ROLE', 'EXECUTOR_ROLE', 'CANCELLER_ROLE']) {
    bootstrap.push(call('Timelock', 'grantRole', [id(name), contracts.Governor.address]));
  }
  bootstrap.push(call('Treasury', 'renounceRole', [ZeroHash, accounts.deployer]));
  bootstrap.push(call('Timelock', 'renounceRole', [ZeroHash, accounts.deployer]));
  for (const role of ['A', 'B', 'C', 'D']) bootstrap.push(call('GOV', 'delegate', [accounts[role]], role));
  bootstrap.push(call('BUD', 'transfer', [contracts.Treasury.address, source.CONFIG.treasurySeed], 'funding'));
  assert.equal(bootstrap.length, 17);
  const candidate = kind => {
    const body = `${caseId} | ${kind} | source=${SOURCE} | map=${sha256(accountsBytes)} | SYNTHETIC_ONLY`;
    const description = fresh ? JSON.stringify({ version: 1, title: `Synthetic ${kind} proposal`, body }) : body;
    const requestId = id(`${description} | requestId`);
    const targets = [contracts.Treasury.address], values = ['0'];
    const calldatas = [interfaces.Treasury.encodeFunctionData('disburse',
      [requestId, accounts.recipient, BigInt(source.CONFIG.treasurySeed) / 10n])];
    const descriptionHash = id(description);
    const proposalId = BigInt(keccak256(AbiCoder.defaultAbiCoder().encode(
      ['address[]', 'uint256[]', 'bytes[]', 'bytes32'], [targets, values, calldatas, descriptionHash]))).toString();
    return { description, targets, values, calldatas, descriptionHash, proposalId };
  };
  const executed = candidate('Executed'), defeated = candidate('Defeated');
  const demo = [
    call('Governor', 'propose', [executed.targets, executed.values, executed.calldatas, executed.description], 'A'),
    call('Governor', 'castVote', [executed.proposalId, 1], 'A'),
    call('Governor', 'castVote', [executed.proposalId, 1], 'B'),
    call('Governor', 'queue', [executed.targets, executed.values, executed.calldatas, executed.descriptionHash], 'caller'),
    call('Governor', 'execute', [executed.targets, executed.values, executed.calldatas, executed.descriptionHash], 'caller'),
    call('Governor', 'propose', [defeated.targets, defeated.values, defeated.calldatas, defeated.description], 'D'),
    call('Governor', 'castVote', [defeated.proposalId, 1], 'D'),
  ];
  // The recorded public run bounds the same real source operations. Fresh calldata varies;
  // add explicit synthetic headroom, then let genuine pending-state estimates gate every send.
  const estimates = recorded.steps.map(row => (BigInt(row.remoteEstimate) * 105n + 99n) / 100n + 1024n);
  const costs = ROLES.map(role => {
    const own = [...bootstrap, ...demo].reduce((sum, row, index) =>
      row.request.from === accounts[role] ? sum + padded(estimates[index + 6]) * CAP : sum, 0n);
    return { role, address: accounts[role], gasRequiredWei: String(own), additionalFivePercentReserveWei: String((own + 19n) / 20n),
      totalSenderAllocationWei: String(own + (own + 19n) / 20n), realBalanceWei: '0',
      ownGasDeficitWei: String(own + (own + 19n) / 20n) };
  });
  const recipientRoles = ['A', 'B', 'C', 'D', 'funding', 'caller'];
  const funding = recipientRoles.map((role, index) => ({ label: `native prefund ${role}`,
    request: { from: accounts.deployer, to: accounts[role], data: '0x',
      value: toQuantity(BigInt(costs.find(row => row.role === role).ownGasDeficitWei)) },
    localTransaction: { nonce: toQuantity(index) } }));
  const steps = [...funding, ...bootstrap, ...demo].map((row, index) => ({
    ...row, index: index + 1, category: index < 6 ? 'EXACT_NEW_PREFUND' : index < 23 ? 'BOOTSTRAP' : 'DEMO',
    remoteEstimate: String(estimates[index]), paddedGas: String(padded(estimates[index])),
    estimateSource: 'SYNTHETIC_RECORDED_SOURCE_ESTIMATE_UPPER_BOUND_NOT_N1_MEASUREMENT',
  }));
  const fundingFee = steps.slice(0, 6).reduce((sum, row) => sum + BigInt(row.paddedGas) * CAP, 0n);
  const transferValue = funding.reduce((sum, row) => sum + BigInt(row.request.value), 0n);
  const deployerOwn = BigInt(costs.find(row => row.role === 'deployer').gasRequiredWei);
  const deployerReserve = (deployerOwn + fundingFee + 19n) / 20n;
  const gross = deployerOwn + fundingFee + transferValue + deployerReserve;
  assert.ok(gross <= CEILING, 'Synthetic conservative allocation exceeds policy ceiling');
  const fundingTransfers = funding.map((row, index) => ({ role: recipientRoles[index], to: row.request.to,
    valueWei: String(BigInt(row.request.value)), plannedDeployerNonce: String(index),
    gasEstimate: steps[index].remoteEstimate, paddedGas: steps[index].paddedGas }));
  const basis = { format: 'dao-budget-new-case-owned-fork-budget-v1',
    status: 'FULL_DISPOSABLE_FORK_SIMULATION_COMPLETE_NOT_ACTUAL_TESTNET_ACCEPTANCE',
    classification: 'PREPARATION_SIMULATION_NOT_ACTUAL_SEPOLIA_DEPLOYMENT', caseId,
    sourceCommit: SOURCE, accountsFileSha256: sha256(accountsBytes), steps, contracts,
    syntheticFixture: { publicKnownTestKeysOnly: !fresh, actualN1Measurements: false, recordedBasisSha256: sha256(recordedBytes) },
    realTransactionAuthority: false,
    remoteBefore: { measurements }, budget: { senders: costs, fundingTransfers,
      feeCapProposalWei: String(CAP), deployerAdditionalReserveWei: String(deployerReserve),
      deployerTransferValueWei: String(transferValue), deployerGrossNeedWei: String(gross),
      fundingGasFeeWei: String(fundingFee), planningCeilingWei: String(CEILING) } };
  manifest.transactions=steps.slice(6,23).map(row=>({label:row.label,estimate:row.remoteEstimate,gasLimit:row.paddedGas,transaction:{...row.request,nonce:row.localTransaction.nonce}}));
  const basisBytes = encode(basis), provenanceBytes = encode(source.provenance);
  const manifestBytes = encode({ classification: 'OWNED_FORK_ONLY_NOT_ACTUAL_SEPOLIA_MANIFEST', manifest });
  const profile = buildCaseProfile({ profileFormat, caseId, accountsBytes, basisBytes, provenanceBytes, manifestBytes,
    approvedAccountsSha256: sha256(accountsBytes), approvedBasisSha256: sha256(basisBytes),
    approvedProvenanceSha256: sha256(provenanceBytes), approvedManifestSha256: sha256(manifestBytes) });
  const profileBytes = encode(profile);
  const approval = { profileBytes, accountsBytes, approvedProfileSha256: sha256(profileBytes),
    approvedAccountsSha256: sha256(accountsBytes) };
  const context = validateCaseProfile(approval);
  await fork.save('synthetic-accounts.json', roleMap);
  await fork.save('synthetic-basis.json', basis);
  await fork.save('synthetic-profile.json', profile);
  await fork.save('artifact-provenance.json', source.provenance);
  return { source, wallets, accounts, context, approval, profile, encode };
}
