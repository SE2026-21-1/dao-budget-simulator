#!/usr/bin/env node
// Deliberately composes the legacy local engine, never a second SC10 executor.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as reserveServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Interface, ZeroHash, id, toQuantity } from 'ethers';
import { createRpc, deployGovernance, checkGovernanceRoles, loadProject } from './governance_local.mjs';
import { createSmokeLifecycle } from './smoke_lifecycle.mjs';
import { assertReceiptStatus, waitForReceipt } from './receipt.mjs';
import { assertRenderedSnapshot, readReconciledSnapshot } from './qa07_snapshot.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const UNIT = 10n ** 18n;
const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const names = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'];
const serialize = value => JSON.stringify(value, (_key, item) => typeof item === 'bigint' ? String(item) : item, 2) + '\n';
const pause = ms => new Promise(done => setTimeout(done, ms));
const digest = value => createHash('sha256').update(value).digest('hex');
const steps = ['sourcePin11155111', 'sc10Plan', 'sc10SixFunding', 'sc10FundingEvidence',
  'syntheticAccounts', 'localBootstrap17', 'rolesBeforeAfterRenounce', 'delegation', 'treasurySeed',
  'sc10ExportBundle', 'sc10Be06BundleIntake', 'TC01', 'TC02', 'postgres', 'localBe06Intake',
  'indexer', 'api', 'apiRestart', 'workerRestart', 'frontend', 'frontendTransportFailure',
  'sameHFreshDatabaseRebuild', 'rebuildRefusesNonemptyTarget', 'longRpcOutage'];

// One SELECT = one MVCC snapshot across the entire owned reference DB.
// API pagination caches are not indexed state. Keep all worker state except
// the heartbeat and same-H republication time; both advance on worker polls.
// Sort canonical JSON bytes, retaining duplicate rows.
const indexedRelations = ['deployments', 'deployment_contracts', 'indexed_blocks', 'raw_events',
  'checkpoints', 'projection_checkpoints', 'proposals', 'proposal_states', 'votes',
  'operations', 'transfers', 'disbursements', 'treasury_totals'];
const snapshotSql = indexedRelations.map(table => {
  const row = {
    deployments: "to_jsonb(t) #- '{indexer_state,lastCheckedAt}' #- '{indexer_state,lastPublishedAt}'",
    checkpoints: "to_jsonb(t) - 'updated_at'",
    projection_checkpoints: "to_jsonb(t) - 'published_at'",
  }[table] ?? 'to_jsonb(t)';
  return `SELECT '${table}' AS relation, count(*)::text AS rows,
    encode(sha256(convert_to(coalesce(json_agg(data ORDER BY data COLLATE "C")::text, '[]'), 'UTF8')), 'hex') AS sha256
    FROM (SELECT (${row})::text AS data FROM ${table} t) AS records`;
}).join(' UNION ALL ');

export async function readIndexedState(db) {
  const { rows } = await db.query(snapshotSql);
  return Object.fromEntries(rows.map(({ relation, ...value }) => [relation, value]));
}

export function verifyRestart(before, after, sqlBefore, sqlAfter) {
  for (const key of ['chainId', 'deploymentId', 'asOfBlock', 'asOfBlockHash', 'snapshotRevision'])
    assert.equal(after[key], before[key], `Restart changed ${key}`);
  assert.equal(after.sync.status, 'synced');
  for (const table of indexedRelations)
    assert.deepEqual(sqlAfter[table], sqlBefore[table], `Restart changed indexed state: ${table}`);
  return { recovered: after, indexedStateUnchanged: true, sqlBefore, sqlAfter };
}

// Use the serving DB's BE06 projection, not the independent comparison DB's
// revision. The projection identifies the SQL row; HTTP/Vite use its public name.
export function verifyFrontendHandoff(rebuilt, health, summary) {
  const { target, projection, chainMetadata: { links } } = rebuilt;
  assert.equal(projection.context.deploymentId, target.deploymentId, 'BE06 projection SQL deployment mismatch');
  const expected = { ...projection.context, deploymentId: target.deploymentName, dataKind: 'chain', sync: { status: 'synced' } };
  assert.partialDeepStrictEqual(health.context, expected, 'Health differs from the BE06 publication');
  assert.partialDeepStrictEqual(health.data, { status: 'ok', database: 'up', indexer: 'synced', publication: 'ready',
    publicationBlock: expected.asOfBlock, projectionStatus: 'current', projectionLagBlocks: '0', rawDecodeComplete: true },
  'API health is not ready for frontend use');
  assert.partialDeepStrictEqual(summary.context, expected, 'Pinned summary differs from the BE06 publication');
  const { governance, treasury } = summary.data;
  assert.deepEqual({
    governor: governance.governor?.toLowerCase(), timelock: governance.timelock?.toLowerCase(),
    governanceToken: governance.govToken?.address?.toLowerCase(), treasury: treasury.address?.toLowerCase(),
    budgetToken: treasury.token?.address?.toLowerCase(),
  }, links, 'API roles differ from BE06 manifest and chain linkage');
  return {
    VITE_CHAIN_ID: expected.chainId, VITE_DEPLOYMENT_ID: target.deploymentName,
    VITE_GOVERNOR_ADDRESS: links.governor, VITE_TIMELOCK_ADDRESS: links.timelock,
    VITE_GOV_TOKEN_ADDRESS: links.governanceToken, VITE_TREASURY_ADDRESS: links.treasury,
    VITE_BUD_TOKEN_ADDRESS: links.budgetToken,
  };
}

export function createRehearsalReport() {
  const report = { format: 'dao-budget-sc10-local-rehearsal-v1', status: 'RUNNING',
    classification: 'OWNED_LOCAL_31337_ONLY_NOT_SC10_OR_TESTNET_ACCEPTANCE',
    liveTestnet: 'LIVE_TESTNET_NOT_VERIFIED', startedAt: new Date().toISOString(),
    requested: { source: SOURCE, chainId: '11155111', confirmations: 2 },
    actual: { chainId: '31337', confirmations: 2 },
    capabilities: { canSign: false, canSend: false, canResume: false },
    ownership: 'Fresh spawned unforked Anvil and optional fresh native PostgreSQL; unlocked synthetic accounts only; no caller RPC/DB/wallet; no .env loading.',
    steps: Object.fromEntries(steps.map(name => [name, { status: 'NOT_RUN', reason: 'Earlier prerequisites have not completed.' }])),
    commands: [], sourceHashes: {}, receipts: [], cleanup: { status: 'NOT_RUN' } };
  const skip = (name, reason) => { report.steps[name].reason = reason; };
  skip('sourcePin11155111', 'The existing local engine requires chain31337. An unforked11155111 genesis is not Sepolia; no source/network acceptance is inferred.');
  for (const name of ['sc10Plan', 'sc10SixFunding', 'sc10FundingEvidence'])
    skip(name, 'SC10 continuation requires independently reviewed case authority and Sepolia genesis. Existing local engine starts at empty genesis and prefunded unlocked accounts; six native sends cannot be prepended without changing its contract.');
  for (const name of ['sc10ExportBundle', 'sc10Be06BundleIntake'])
    skip(name, 'No same-deployment SC10 continuation proof/export exists on this owned31337 chain. Production Sepolia bundle intake is not weakened; only legacy-local BE06 intake may run.');
  skip('longRpcOutage', 'BE07/08 >30-second freshness/outage campaign is intentionally outside this bounded rehearsal; use the existing dedicated runner.');
  return report;
}

export function finishRehearsalReport(report) {
  report.finishedAt = new Date().toISOString();
  report.status = Object.values(report.steps).some(step => step.status === 'FAIL') || report.cleanup.status === 'FAIL'
    ? 'FAIL' : Object.values(report.steps).some(step => step.status !== 'PASS') ? 'PARTIAL_NOT_ACCEPTANCE' : 'PASS';
  return report;
}

export function parseRehearsalArguments(args) {
  const usage = 'Usage: node --import tsx scripts/sc10_local_rehearsal.mjs --output <NEW-directory> [--postgres-bin <absolute-PG18.4-bin>] [--browser-module <absolute-playwright-index.mjs> --chrome-bin <absolute-Chrome>]';
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    assert.ok(['--output', '--postgres-bin', '--browser-module', '--chrome-bin'].includes(key)
      && args[i + 1] && !args[i + 1].startsWith('--') && !Object.hasOwn(options, key), usage);
    options[key] = args[i + 1];
  }
  assert.ok(options['--output'], usage);
  for (const key of ['--postgres-bin', '--browser-module', '--chrome-bin'])
    if (options[key]) assert.ok(isAbsolute(options[key]), `${key} must be absolute`);
  assert.equal(Boolean(options['--browser-module']), Boolean(options['--chrome-bin']), 'Browser module and Chrome binary must be supplied together.');
  assert.ok(!options['--browser-module'] || options['--postgres-bin'], 'Browser checks require owned PostgreSQL/API.');
  return { output: resolve(options['--output']), postgresBin: options['--postgres-bin'],
    browserModule: options['--browser-module'], chromeBin: options['--chrome-bin'] };
}

async function freePort() {
  const server = reserveServer();
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const port = server.address().port;
  await new Promise((done, reject) => server.close(error => error ? reject(error) : done()));
  return port;
}
async function closeServer(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((done, reject) => server.close(error => error ? reject(error) : done()));
}

// Keep the identity probe and both writes on one checked-out session.
export async function createRehearsalDatabases(client, clusterName) {
  const { rows } = await client.query('SHOW cluster_name');
  assert.equal(rows[0].cluster_name, clusterName, 'PostgreSQL cluster is not owned by this rehearsal');
  await client.query('CREATE DATABASE sc10_reference');
  await client.query('CREATE DATABASE sc10_rebuild');
}

export async function runLocalRehearsal({ output, postgresBin, browserModule, chromeBin }) {
  assert.ok(isAbsolute(output), 'Output must be absolute');
  // Refuse existing evidence before acquiring any process, port or database.
  await mkdir(output, { mode: 0o700 });
  const report = createRehearsalReport();
  const lifecycle = createSmokeLifecycle();
  const logs = new Map();
  const pools = [];
  let api, uiProxy, browser, activeStep, worker;
  // Do not inherit wallet, network, database, Node injection or frontend configuration.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(PG|DATABASE_URL$|RPC_URL$|NODE_OPTIONS$|VITE_|ETH_|PRIVATE_KEY$|MNEMONIC$)/.test(key)));
  const start = (label, command, args, extraEnv = {}) => {
    report.commands.push({ label, command: [command, ...args] });
    const child = lifecycle.spawn(command, args, { cwd: root, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    const log = { stdout: '', stderr: '' }; logs.set(label, log);
    child.stdout.on('data', bytes => { log.stdout += bytes; });
    child.stderr.on('data', bytes => { log.stderr += bytes; });
    child.on('error', error => { log.stderr += error.message; });
    return child;
  };
  const until = async (label, predicate, timeoutMs = 15000) => {
    const end = Date.now() + timeoutMs;
    do { lifecycle.throwIfInterrupted(); if (await predicate()) return; await pause(50); } while (Date.now() < end);
    throw new Error(`Timed out: ${label}`);
  };
  const alive = child => assert.ok(child.pid && child.exitCode === null && child.signalCode === null, 'Owned child exited or failed to start');
  const stop = async child => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, 'close'); child.kill('SIGTERM');
    let timer;
    try { await Promise.race([closed, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Owned child shutdown timeout')), 5000); })]); }
    finally { clearTimeout(timer); }
  };
  const step = async (name, run) => {
    activeStep = name;
    const result = await run();
    report.steps[name] = { status: 'PASS', evidence: result ?? null };
    activeStep = undefined;
    await writeFile(join(output, 'report.json'), serialize(report));
    return result;
  };
  const save = (name, value) => writeFile(join(output, name), serialize(value), { flag: 'wx', mode: 0o600 });
  try {
    report.runtime = { node: process.version, executable: process.execPath };
    if (Number(process.versions.node.split('.')[0]) < 24) {
      report.steps.localBootstrap17.reason = 'Node24 or newer is required. No resource was started.';
      return report;
    }
    for (const path of ['scripts/sc10_local_rehearsal.mjs', 'scripts/governance_local.mjs', 'scripts/smoke_lifecycle.mjs',
      'scripts/receipt.mjs', 'scripts/qa07_snapshot.mjs', 'indexer/be06/manifest.ts', 'indexer/be06/rebuild.ts',
      'indexer/be06/compare.ts', 'indexer/worker.ts', 'indexer/api/server.ts', 'package-lock.json', 'frontend/package-lock.json'])
      report.sourceHashes[path] = digest(await readFile(join(root, path)));
    // This is the existing provenance validator, not a replacement build/deploy engine.
    try { const loaded = await loadProject(root); report.actual.source = loaded.provenance.sourceCommit; }
    catch (error) { report.steps.localBootstrap17.reason = `Production artifacts/provenance prerequisite unavailable: ${error.message}`; return report; }
    const anvilBin = process.env.ANVIL_BIN ?? 'anvil';
    report.runtime.anvil = execFileSync(anvilBin, ['--version'], { encoding: 'utf8', env }).trim();
    const port = await freePort();
    const anvil = start('anvil', anvilBin, ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337', '--hardfork', 'osaka', '--timestamp', '1800000000', '--silent']);
    const rpcUrl = `http://127.0.0.1:${port}`;
    const rawRpc = createRpc(rpcUrl);
    await until('owned Anvil', async () => { alive(anvil); try { return await rawRpc('eth_chainId') === '0x7a69'; } catch { return false; } });
    // Verify that the spawned child, not an accidental competing listener, owns this port.
    const listener = (await readFile('/proc/net/tcp', 'utf8')).trim().split('\n').slice(1).map(row => row.trim().split(/\s+/))
      .filter(row => row[1] === `0100007F:${port.toString(16).toUpperCase().padStart(4, '0')}` && row[3] === '0A');
    assert.equal(listener.length, 1);
    const { readdir, readlink } = await import('node:fs/promises');
    const descriptors = await readdir(`/proc/${anvil.pid}/fd`);
    const sockets = await Promise.all(descriptors.map(fd => readlink(`/proc/${anvil.pid}/fd/${fd}`).catch(error => {
      if (error.code === 'ENOENT') return ''; throw error;
    })));
    assert.ok(sockets.includes(`socket:[${listener[0][9]}]`), 'RPC listener must belong to the spawned Anvil');
    const instance = (await rawRpc('anvil_metadata')).instanceId;
    const rpc = async (method, params = []) => {
      lifecycle.throwIfInterrupted(); alive(anvil);
      if (/^(eth_send|evm_|anvil_mine)/.test(method)) {
        const metadata = await rawRpc('anvil_metadata');
        assert.equal(metadata.instanceId, instance); assert.equal(metadata.forkedNetwork, null);
        assert.equal(await rawRpc('eth_chainId'), '0x7a69');
      }
      return rawRpc(method, params);
    };
    const wallets = await rpc('eth_accounts');
    const accounts = Object.fromEntries(names.map((name, index) => [name, wallets[index]]));
    await step('syntheticAccounts', async () => ({ accounts, origin: 'Fresh owned unlocked Anvil accounts; no private keys loaded', instance }));
    let manifest, abis;
    await step('localBootstrap17', async () => {
      ({ manifest, abis } = await deployGovernance(rpc, { root, accounts }));
      assert.equal(manifest.receipts.length, 17);
      assert.equal(Object.keys(manifest.contracts).length, 5);
      assert.equal(new Set(manifest.receipts.map(receipt => receipt.transactionHash)).size, 17);
      report.manifest = manifest;
      await save('local-manifest.json', manifest);
      return { transactions: 17, creates: 5, receipts: manifest.receipts, engine: 'governance_local.deployGovernance',
        scope: 'Legacy local bootstrap, NOT SC10 funding or continuation execution' };
    });
    const address = Object.fromEntries(Object.entries(manifest.contracts).map(([name, item]) => [name, item.address]));
    const abi = Object.fromEntries(Object.entries(abis).map(([name, value]) => [name, new Interface(value)]));
    const call = async (name, method, args = [], at = 'latest') => abi[name].decodeFunctionResult(method,
      await rpc('eth_call', [{ to: address[name], data: abi[name].encodeFunctionData(method, args) }, at]));
    const one = async (...args) => (await call(...args))[0];
    const at = async timestamp => { await rpc('evm_setNextBlockTimestamp', [toQuantity(timestamp)]); await rpc('evm_mine'); };
    const send = async (label, role, method, args) => {
      const hash = await rpc('eth_sendTransaction', [{ from: accounts[role], to: address.Governor,
        data: abi.Governor.encodeFunctionData(method, args), gas: toQuantity(8000000) }]);
      const receipt = await waitForReceipt(rpc, hash, { step: label, timeoutMs: 10000 });
      assertReceiptStatus(receipt, hash, label); report.receipts.push({ label, ...receipt }); return receipt;
    };
    await step('rolesBeforeAfterRenounce', async () => {
      const before = manifest.preRenounceRoleCheck, after = manifest.preFundingRoleCheck;
      for (const key of ['Treasury', 'Timelock']) {
        assert.equal(await one(key, 'hasRole', [ZeroHash, accounts.deployer], toQuantity(BigInt(before.height))), true);
        assert.equal(await one(key, 'hasRole', [ZeroHash, accounts.deployer], toQuantity(BigInt(after.height))), false);
      }
      return { before, after, final: manifest.roleCheck };
    });
    await step('delegation', async () => {
      const weights = {};
      for (const [role, weight] of [['A', 400n], ['B', 300n], ['C', 200n], ['D', 100n]]) {
        const actual = await one('GOV', 'getPastVotes', [accounts[role], manifest.delegationTimestamp]);
        assert.equal(actual, weight * UNIT); weights[role] = String(actual);
      }
      return weights;
    });
    await step('treasurySeed', async () => {
      const actual = await one('BUD', 'balanceOf', [address.Treasury]); assert.equal(actual, 10000n * UNIT);
      return { treasury: String(actual), funding: String(await one('BUD', 'balanceOf', [accounts.funding])) };
    });
    const proposal = label => {
      const description = JSON.stringify({ version: 1, title: `SC10 local ${label}`, body: 'Disposable local rehearsal, not testnet acceptance.' });
      const requestId = id(`SC10_LOCAL_REHEARSAL:${label}`), targets = [address.Treasury], values = ['0'];
      const calldatas = [abi.Treasury.encodeFunctionData('disburse', [requestId, accounts.recipient, 1000n * UNIT])];
      return { requestId, description, targets, values, calldatas, descriptionHash: id(description) };
    };
    const executed = proposal('TC01'), defeated = proposal('TC02');
    const args = p => [p.targets, p.values, p.calldatas, p.descriptionHash];
    await step('TC01', async () => {
      executed.proposalId = String(await one('Governor', 'hashProposal', args(executed)));
      await send('TC01 propose', 'A', 'propose', [...args(executed).slice(0, 3), executed.description]);
      executed.snapshot = String(await one('Governor', 'proposalSnapshot', [executed.proposalId]));
      executed.deadline = String(await one('Governor', 'proposalDeadline', [executed.proposalId]));
      await at(BigInt(executed.snapshot) + 1n);
      await send('TC01 A For400', 'A', 'castVote', [executed.proposalId, 1]);
      await send('TC01 B For300', 'B', 'castVote', [executed.proposalId, 1]);
      assert.deepEqual(Array.from(await call('Governor', 'proposalVotes', [executed.proposalId])), [0n, 700n * UNIT, 0n]);
      assert.equal(await one('Governor', 'quorum', [executed.snapshot]), 200n * UNIT);
      await at(BigInt(executed.deadline) + 1n); assert.equal(await one('Governor', 'state', [executed.proposalId]), 4n);
      await send('TC01 queue', 'caller', 'queue', args(executed));
      executed.eta = String(await one('Governor', 'proposalEta', [executed.proposalId]));
      await at(BigInt(executed.eta));
      const receipt = await send('TC01 execute1000', 'caller', 'execute', args(executed));
      assert.equal(await one('Governor', 'state', [executed.proposalId]), 7n);
      assert.equal(await one('Treasury', 'paidRequests', [executed.requestId]), true);
      assert.equal(await one('BUD', 'balanceOf', [address.Treasury]), 9000n * UNIT);
      assert.equal(await one('BUD', 'balanceOf', [accounts.recipient]), 1000n * UNIT);
      const transfers = receipt.logs.filter(log => log.address.toLowerCase() === address.BUD.toLowerCase())
        .map(log => abi.BUD.parseLog(log)).filter(event => event?.name === 'Transfer');
      const payments = receipt.logs.filter(log => log.address.toLowerCase() === address.Treasury.toLowerCase())
        .map(log => abi.Treasury.parseLog(log)).filter(event => event?.name === 'BudgetDisbursed');
      assert.equal(transfers.length, 1); assert.equal(payments.length, 1);
      assert.deepEqual(Array.from(transfers[0].args, (value, index) => index < 2 ? value.toLowerCase() : value),
        [address.Treasury.toLowerCase(), accounts.recipient.toLowerCase(), 1000n * UNIT]);
      assert.deepEqual(Array.from(payments[0].args, (value, index) => index === 1 ? value.toLowerCase() : value),
        [executed.requestId, accounts.recipient.toLowerCase(), 1000n * UNIT]);
      const scheduled = report.receipts.find(row => row.label === 'TC01 queue').logs
        .filter(log => log.address.toLowerCase() === address.Timelock.toLowerCase()).map(log => abi.Timelock.parseLog(log))
        .find(event => event?.name === 'CallScheduled');
      executed.operationId = scheduled.args.id;
      assert.equal(await one('Timelock', 'isOperationDone', [executed.operationId]), true);
      return { ...executed, forVotes: String(700n * UNIT), quorum: String(200n * UNIT),
        treasury: String(9000n * UNIT), recipient: String(1000n * UNIT), executeHash: receipt.transactionHash,
        eventAccounting: 'One Transfer and one BudgetDisbursed describe the same1000BUD payment; never summed twice' };
    });
    await step('TC02', async () => {
      defeated.proposalId = String(await one('Governor', 'hashProposal', args(defeated)));
      await send('TC02 propose', 'D', 'propose', [...args(defeated).slice(0, 3), defeated.description]);
      const snapshot = await one('Governor', 'proposalSnapshot', [defeated.proposalId]);
      const deadline = await one('Governor', 'proposalDeadline', [defeated.proposalId]);
      await at(snapshot + 1n); await send('TC02 D For100', 'D', 'castVote', [defeated.proposalId, 1]);
      await at(deadline + 1n); assert.equal(await one('Governor', 'state', [defeated.proposalId]), 3n);
      assert.deepEqual(Array.from(await call('Governor', 'proposalVotes', [defeated.proposalId])), [0n, 100n * UNIT, 0n]);
      // Read-only calls prove the forbidden actions revert; do not mine extra demo transactions.
      for (const method of ['queue', 'execute']) await assert.rejects(call('Governor', method, args(defeated)), /eth_call:/);
      assert.equal(await one('Governor', 'proposalEta', [defeated.proposalId]), 0n);
      assert.equal(await one('Treasury', 'paidRequests', [defeated.requestId]), false);
      assert.equal(await one('BUD', 'balanceOf', [address.Treasury]), 9000n * UNIT);
      assert.equal(await one('BUD', 'balanceOf', [accounts.recipient]), 1000n * UNIT);
      assert.equal(report.receipts.length, 7, 'Exactly five TC01 and two TC02 demo transactions');
      report.finalRoles = await checkGovernanceRoles(rpc, manifest, { root });
      return { ...defeated, forVotes: String(100n * UNIT), quorum: String(200n * UNIT), state: 'Defeated',
        queue: 'READ_ONLY_CALL_REVERTED_NO_TRANSACTION', execute: 'READ_ONLY_CALL_REVERTED_NO_TRANSACTION', paid: false };
    });
    const H = await rpc('eth_getBlockByNumber', ['latest', false]);
    report.finalBlock = { number: String(BigInt(H.number)), hash: H.hash };
    await rpc('anvil_mine', ['0x2', '0x0']);
    await save('demo-receipts.json', report.receipts);
    if (!postgresBin) {
      report.steps.postgres.reason = 'No --postgres-bin supplied; Docker and caller databases are not used. Native PG18.4 must be provided explicitly.';
      return report;
    }
    activeStep = 'postgres';
    const pg = (await import('pg')).default;
    const { loadBe06Manifest } = await import('../indexer/be06/manifest.ts');
    const { rebuildDatabase } = await import('../indexer/be06/rebuild.ts');
    const { compareDatabases } = await import('../indexer/be06/compare.ts');
    const { HttpRpc } = await import('../indexer/rpc.ts');
    const { createApiServer } = await import('../indexer/api/server.ts');
    const directory = await lifecycle.temporaryDirectory(join(tmpdir(), 'sc10-local-rehearsal-'));
    // All pools and worker restarts use the same private mkdtemp socket, never a reusable TCP port.
    const databaseUrl = database => `postgresql://sc10_test@${encodeURIComponent(directory)}:5432/${database}`;
    let sourcePool, targetPool;
    await step('postgres', async () => {
      assert.notEqual(process.getuid(), 0, 'Native PostgreSQL requires an unprivileged user');
      const version = execFileSync(join(postgresBin, 'postgres'), ['--version'], { encoding: 'utf8', env }).trim();
      assert.match(version, /\b18\.4\b/, 'This rehearsal pins PostgreSQL18.4');
      const init = execFileSync(join(postgresBin, 'initdb'), ['-D', join(directory, 'pg'), '-U', 'sc10_test', '--auth=trust', '--no-locale', '--encoding=UTF8'], { encoding: 'utf8', env });
      await writeFile(join(output, 'initdb.log'), init);
      const clusterName = `sc10_${randomBytes(16).toString('hex')}`;
      const postgres = start('postgres', join(postgresBin, 'postgres'), ['-D', join(directory, 'pg'),
        '-h', '', '-p', '5432', '-k', directory, '-c', `cluster_name=${clusterName}`]);
      const pool = database => {
        const p = new pg.Pool({ connectionString: databaseUrl(database), max: 5, connectionTimeoutMillis: 1000 });
        pools.push(p);
        return p;
      };
      const admin = pool('postgres');
      let client;
      await until('owned PostgreSQL', async () => {
        alive(postgres);
        try { client = await admin.connect(); return true; }
        catch (error) {
          if (['ENOENT', 'ECONNREFUSED', '57P03'].includes(error.code)) return false;
          throw error;
        }
      });
      try {
        alive(postgres);
        await createRehearsalDatabases(client, clusterName);
      } finally { client.release(); }
      sourcePool = pool('sc10_reference'); targetPool = pool('sc10_rebuild');
      return { version, ownership: 'Private Unix socket only; invocation cluster name verified before database creation; no inherited DATABASE_URL' };
    });
    let loaded, rebuilt;
    await step('localBe06Intake', async () => {
      loaded = await loadBe06Manifest(join(output, 'local-manifest.json'), rpcUrl, report.finalBlock.number);
      assert.equal(loaded.config.chainId, 31337n);
      return { format: loaded.format, sha256: loaded.manifestSha256, scope: 'REAL legacy-local BE06 loader; NOT SC10/Sepolia bundle intake' };
    });
    const transport = new HttpRpc(rpcUrl);
    await step('indexer', async () => {
      rebuilt = await rebuildDatabase({ manifest: loaded, atBlock: report.finalBlock.number, referencePool: targetPool, targetPool: sourcePool, rpc: transport });
      assert.equal(rebuilt.blockHash, H.hash);
      return rebuilt;
    });
    const configPath = join(directory, 'worker.json');
    await writeFile(configPath, serialize({ rpcUrl, chainId: '31337', deploymentId: rebuilt.target.deploymentId,
      fromBlock: String(loaded.config.fromBlock), toBlock: 'latest', batchSize: '100', confirmations: 2, reorgWindow: 128, pollIntervalMs: 100,
      contracts: loaded.config.contracts }));
    const startWorker = label => start(label, process.execPath, ['--import', 'tsx', 'indexer/cli.ts', '--config', configPath, '--worker'], { DATABASE_URL: databaseUrl('sc10_reference') });
    worker = startWorker('worker');
    const vitePort = await freePort();
    const cursorSecret = randomBytes(32).toString('hex');
    const uiOrigin = `http://127.0.0.1:${vitePort}`;
    const startApi = port => { const server = createApiServer({ pool: sourcePool, cursorSecret, corsOrigins: uiOrigin, snapshotTtlSeconds: 900 }); server.listen(port, '127.0.0.1'); return server; };
    api = startApi(0); await once(api, 'listening');
    const apiPort = api.address().port, apiBase = `http://127.0.0.1:${apiPort}`;
    const get = async (path, extra = {}) => {
      const query = new URLSearchParams({ chainId: rebuilt.scope.chainId, deploymentId: rebuilt.target.deploymentName, ...extra });
      const response = await fetch(`${apiBase}/api${path}?${query}`, { headers: { Origin: uiOrigin }, signal: AbortSignal.timeout(2000) });
      assert.equal(response.headers.get('access-control-allow-origin'), uiOrigin, 'API must allow the owned browser origin');
      return { status: response.status, body: await response.json() };
    };
    let health, summary, frontendIdentity;
    const publication = async () => {
      alive(worker);
      const current = await get('/health');
      if (current.status === 503 || current.body.context?.sync?.status === 'lagging') return false;
      assert.equal(current.status, 200);
      const { asOfBlock, asOfBlockHash } = rebuilt.projection.context;
      const pinned = await get('/summary', { asOfBlock, asOfBlockHash });
      assert.equal(pinned.status, 200);
      health = current.body;
      summary = pinned.body;
      frontendIdentity = verifyFrontendHandoff(rebuilt, health, summary);
      return true;
    };
    await step('api', async () => {
      await until('real worker heartbeat/API', publication);
      const successful = await readReconciledSnapshot(get, summary.context, executed.proposalId);
      const unsuccessful = await readReconciledSnapshot(get, summary.context, defeated.proposalId);
      assert.equal(successful.detail.body.data.state, 'Executed');
      assert.equal(successful.detail.body.data.operation.status, 'Done');
      assert.equal(unsuccessful.detail.body.data.state, 'Defeated');
      assert.equal(unsuccessful.transfers.body.data.length, 0);
      assert.equal(summary.data.treasury.balance, String(9000n * UNIT));
      const sql = (await sourcePool.query('SELECT request_id,proposal_id::text,amount::text FROM disbursements WHERE deployment_id=$1', [rebuilt.target.deploymentId])).rows;
      assert.deepEqual(sql, [{ request_id: executed.requestId, proposal_id: executed.proposalId, amount: String(1000n * UNIT) }]);
      return { health, summary, frontendIdentity, successful, unsuccessful, sql };
    });
    await step('apiRestart', async () => {
      const before = await readIndexedState(sourcePool);
      const context = summary.context;
      await closeServer(api);
      await assert.rejects(get('/summary'), { name: 'TypeError' });
      api = startApi(apiPort); await once(api, 'listening');
      assert.ok(await publication(), 'Restarted API must serve the existing healthy publication');
      return { transportFailedWhileStopped: true,
        ...verifyRestart(context, summary.context, before, await readIndexedState(sourcePool)) };
    });
    await step('workerRestart', async () => {
      await stop(worker);
      const before = await readIndexedState(sourcePool);
      const context = summary.context;
      const oldHeartbeat = (await sourcePool.query('SELECT indexer_state FROM deployments WHERE deployment_id=$1', [rebuilt.target.deploymentId])).rows[0].indexer_state.lastCheckedAt;
      worker = startWorker('worker-restarted');
      await until('restarted real CLI heartbeat', async () => {
        alive(worker);
        const state = (await sourcePool.query('SELECT indexer_state FROM deployments WHERE deployment_id=$1', [rebuilt.target.deploymentId])).rows[0].indexer_state;
        return state.lastCheckedAt && state.lastCheckedAt !== oldHeartbeat && await publication();
      });
      return { rawEvents: before.raw_events.rows, worker: 'Actual CLI stop/start; no re-deployment or new chain history',
        ...verifyRestart(context, summary.context, before, await readIndexedState(sourcePool)) };
    });
    if (browserModule) {
      let offline = false;
      uiProxy = createServer(async (req, res) => {
        if (offline) { res.destroy(); return; }
        try {
          // The transport fault proxy must not manufacture a successful CORS response.
          const upstream = await fetch(`${apiBase}${req.url}`, { headers: { Origin: req.headers.origin }, signal: AbortSignal.timeout(3000) });
          for (const name of ['content-type', 'access-control-allow-origin'])
            if (upstream.headers.has(name)) res.setHeader(name, upstream.headers.get(name));
          res.writeHead(upstream.status);
          res.end(await upstream.text());
        } catch { res.destroy(); }
      });
      uiProxy.listen(0, '127.0.0.1'); await once(uiProxy, 'listening');
      let page;
      const readRendered = async () => {
        const snapshot = page.locator('.snapshot-info');
        const scope = await snapshot.locator('.snapshot-info__summary').textContent();
        const rendered = {
          chainId: scope.match(/Chain ID: ([0-9]+) ·/)?.[1],
          deploymentId: await snapshot.locator('.snapshot-info__source').getAttribute('title'),
          asOfBlock: await snapshot.locator('.snapshot-info__block').innerText(),
          asOfBlockHash: await snapshot.locator('code').nth(0).innerText(),
          snapshotRevision: await snapshot.locator('code').nth(1).innerText(),
        };
        assert.equal(await snapshot.locator('.snapshot-info__source').innerText(), 'API');
        for (const key of ['chainId', 'deploymentId', 'asOfBlock'])
          assert.equal(rendered[key], summary.context[key], `Rendered UI ${key} differs from the publication`);
        assertRenderedSnapshot(rendered, summary.context);
        return rendered;
      };
      await step('frontend', async () => {
        await access(join(root, 'frontend/node_modules/vite/bin/vite.js'));
        const vite = start('vite', process.execPath, ['frontend/node_modules/vite/bin/vite.js', 'frontend', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
          ...frontendIdentity, VITE_DATA_SOURCE: 'live', VITE_API_BASE_URL: `http://127.0.0.1:${uiProxy.address().port}`,
          VITE_RPC_URL: rpcUrl, VITE_CHAIN_NAME: 'SC10 owned local rehearsal (NOT testnet)',
        });
        const url = uiOrigin;
        await until('Vite', async () => { alive(vite); try { return (await fetch(url)).ok; } catch { return false; } });
        const driver = await import(pathToFileURL(browserModule).href);
        browser = await driver.chromium.launch({ executablePath: chromeBin, headless: true, args: ['--no-sandbox'] });
        page = await browser.newPage({ viewport: { width: 1366, height: 900 } }); page.setDefaultTimeout(10000);
        await page.goto(`${url}/proposals/${executed.proposalId}`);
        await page.locator('.status-pill--executed').waitFor();
        const rendered = await readRendered();
        await page.screenshot({ path: join(output, 'TC01-executed.png'), fullPage: true });
        await writeFile(join(output, 'TC01-executed.txt'), await page.locator('body').innerText());
        await page.goto(`${url}/proposals/${defeated.proposalId}`);
        await page.locator('.status-pill--defeated').waitFor();
        const defeatedRendered = await readRendered();
        await page.screenshot({ path: join(output, 'TC02-defeated.png'), fullPage: true });
        const responsive = [];
        const screenshot = (surface, name) => surface.screenshot({ path: join(output, `${name}.png`), fullPage: true });
        for (const width of [390, 1366]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          await page.goto(`${url}/proposals/${executed.proposalId}`);
          await page.locator('.status-pill--executed').waitFor();
          const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
          assert(dimensions.scrollWidth <= dimensions.width, 'Live proposal must not overflow horizontally');
          responsive.push(dimensions);
          await screenshot(page, `TC01-${width}`);
          // No wallet is connected: the existing QA07 form helper correctly cannot
          // tab into disabled proposal fields. Verify this read-only surface instead.
          await page.goto(`${url}/proposals/${executed.proposalId}`);
          await page.locator('.status-pill--executed').waitFor();
          await page.keyboard.press('Tab');
          const skip = await page.evaluate(() => {
            const element = document.activeElement, style = getComputedStyle(element);
            return { href: element.getAttribute('href'), visible: element.matches(':focus-visible'),
              outline: style.outlineStyle, outlineWidth: style.outlineWidth };
          });
          assert.equal(skip.href, '#main-content');
          assert.equal(skip.visible, true); assert.notEqual(skip.outline, 'none');
          assert(parseFloat(skip.outlineWidth) > 0);
          await page.keyboard.press('Enter');
          assert.equal(await page.locator('#main-content').evaluate(element => element === document.activeElement), true);
          const navigation = page.locator('#primary-navigation a[href="/proposals"]');
          let reached = false;
          for (let tabs = 0; tabs < 80 && !reached; tabs++) {
            await page.keyboard.press('Tab');
            reached = await navigation.evaluate(element => element === document.activeElement);
          }
          assert(reached, 'Read-only proposal navigation must be keyboard reachable');
          await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
          assert.equal(await navigation.evaluate(element => element === document.activeElement && element.matches(':focus-visible')), true);
          await screenshot(page, `keyboard-${width}-navigation`);
          await page.keyboard.press('Enter'); await page.waitForURL(`${url}/proposals`);
          (report.keyboard ??= []).push({ width, status: 'PASS', skip,
            scope: 'READ_ONLY_NATIVE_NAVIGATION_NOT_CONNECTED_PROPOSAL_FORM', keys: ['Tab', 'Enter', 'Shift+Tab'] });
        }
        await page.goto(`${url}/proposals/${defeated.proposalId}`);
        await page.locator('.status-pill--defeated').waitFor();
        return { rendered, defeatedRendered, responsive, browser: browser.version(), wallet: 'No provider injected, no browser signing; rendered read-only reconciliation only' };
      });
      await step('frontendTransportFailure', async () => {
        offline = true; await page.reload();
        await page.getByRole('button', { name: 'Thử lại', exact: true }).waitFor();
        await page.screenshot({ path: join(output, 'frontend-transport-failure.png'), fullPage: true });
        offline = false; await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
        await page.locator('.status-pill--defeated').waitFor();
        return { fault: 'Owned proxy closes actual network transport; no fabricated API envelope or app-state injection', recovered: true, rendered: await readRendered() };
      });
    } else for (const name of ['frontend', 'frontendTransportFailure']) report.steps[name].reason = 'No explicit Playwright module/Chrome binary supplied; no browser acceptance claimed.';
    await step('sameHFreshDatabaseRebuild', async () => {
      const rebuild = await rebuildDatabase({ manifest: loaded, atBlock: report.finalBlock.number, referencePool: sourcePool, targetPool, rpc: transport });
      const comparison = await compareDatabases({ referencePool: sourcePool, rebuildPool: targetPool, config: loaded.config, atBlock: report.finalBlock.number, rpc: transport });
      assert.equal(comparison.result, 'equal'); assert.equal(rebuild.blockHash, H.hash);
      await save('same-H-comparison.json', comparison);
      return { rebuild, result: comparison.result, hash: H.hash };
    });
    await step('rebuildRefusesNonemptyTarget', async () => {
      await assert.rejects(rebuildDatabase({ manifest: loaded, atBlock: report.finalBlock.number, referencePool: sourcePool, targetPool, rpc: transport }), error => error.code === 'BE06_TARGET_NOT_EMPTY');
      const after = await compareDatabases({ referencePool: sourcePool, rebuildPool: targetPool, config: loaded.config, atBlock: report.finalBlock.number, rpc: transport });
      assert.equal(after.result, 'equal');
      return { rejected: 'BE06_TARGET_NOT_EMPTY', sameHDataPreserved: true };
    });
  } catch (error) {
    report.steps[activeStep ?? 'runtime'] = { status: 'FAIL', error: { name: error.name, code: error.code ?? null, message: error.message } };
  } finally {
    const failures = [];
    await browser?.close().catch(error => failures.push(error.message));
    for (const server of [uiProxy, api]) await closeServer(server).catch(error => failures.push(error.message));
    // Release worker SQL connections before stopping the owned PostgreSQL.
    if (worker) await stop(worker).catch(error => failures.push(error.message));
    for (const pool of pools) await pool.end().catch(error => failures.push(error.message));
    await lifecycle.stopChildren().catch(error => failures.push(error.message));
    await lifecycle.cleanup().catch(error => failures.push(error.message)); lifecycle.dispose();
    for (const [name, log] of logs) {
      await writeFile(join(output, `${name}.stdout.log`), log.stdout);
      await writeFile(join(output, `${name}.stderr.log`), log.stderr);
    }
    report.cleanup = failures.length ? { status: 'FAIL', errors: failures } : { status: 'PASS', scope: 'Only children and directories acquired by this invocation' };
    finishRehearsalReport(report);
    await writeFile(join(output, 'report.json'), serialize(report));
  }
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseRehearsalArguments(process.argv.slice(2));
    const report = await runLocalRehearsal(options);
    console.log(serialize({ status: report.status, report: join(options.output, 'report.json'), liveTestnet: report.liveTestnet }).trim());
    // Partial is intentionally not a successful whole-pipeline acceptance gate.
    process.exitCode = report.status === 'FAIL' ? 1 : report.status === 'PASS' ? 0 : 2;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
