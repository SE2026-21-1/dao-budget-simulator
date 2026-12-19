// Owned offline Anvil only. A matching chain ID is not evidence of Sepolia deployment.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import { isAncillaryTopic } from '../../indexer/ancillary-abi.ts';
import { createApiServer } from '../../indexer/api/server.ts';
import { compareDatabases } from '../../indexer/be06/compare.ts';
import { loadBe06ManifestBundle, verifyBe06ManifestChain } from '../../indexer/be06/manifest.ts';
import { rebuildDatabase } from '../../indexer/be06/rebuild.ts';
import { readHeader } from '../../indexer/reader.ts';
import { HttpRpc, quantity } from '../../indexer/rpc.ts';
import { formatBUD } from '../../frontend/src/data/formatBUD.ts';
import { assertRenderedSnapshot } from '../../scripts/qa07_snapshot.mjs';
import { createRehearsalDatabases, readIndexedState, verifyFrontendHandoff, verifyRestart } from '../../scripts/sc10_local_rehearsal.mjs';
import { createSmokeLifecycle } from '../../scripts/smoke_lifecycle.mjs';

const application = fileURLToPath(new URL('../../', import.meta.url));
const host = '127.0.0.1';

async function until(child, label, ready) {
  const deadline = Date.now() + 15_000;
  do {
    assert.ok(child.pid && child.exitCode === null && child.signalCode === null, `${label} exited`);
    if (await ready()) return;
    await sleep(50);
  } while (Date.now() < deadline);
  throw new Error(`Timeout waiting for ${label}`);
}

async function stopWorker(worker) {
  const closed = once(worker, 'close', { signal: AbortSignal.timeout(5000) });
  assert.ok(worker.kill('SIGTERM'));
  assert.deepEqual(await closed, [0, null]);
}

async function checkBrowser({ browserModule, chromeBin, env, uiOrigin, apiBase, summary }) {
  const { chromium } = await import(pathToFileURL(browserModule).href);
  const browser = await chromium.launch({ executablePath: chromeBin, headless: true, env,
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    page.setDefaultTimeout(15_000);
    await page.route('**/*', route => {
      const origin = new URL(route.request().url()).origin;
      return origin === uiOrigin || origin === apiBase ? route.continue() : route.abort();
    });
    await page.goto(`${uiOrigin}/treasury`);
    const address = await page.locator('.treasury-address-line code').innerText();
    assert.equal(address.toLowerCase(), summary.data.treasury.address.toLowerCase());
    const snapshot = page.locator('.snapshot-info');
    const scope = await snapshot.locator('.snapshot-info__summary').textContent();
    const source = snapshot.locator('.snapshot-info__source');
    assert.equal(await source.innerText(), 'API');
    const rendered = {
      chainId: scope.match(/Chain ID: ([0-9]+) ·/)?.[1], deploymentId: await source.getAttribute('title'),
      asOfBlock: await snapshot.locator('.snapshot-info__block').innerText(),
      asOfBlockHash: await snapshot.locator('code').nth(0).innerText(),
      snapshotRevision: await snapshot.locator('code').nth(1).innerText(),
    };
    for (const key of ['chainId', 'deploymentId', 'asOfBlock']) assert.equal(rendered[key], summary.context[key]);
    assertRenderedSnapshot(rendered, summary.context);
    await page.locator('.treasury-stat--balance .token-amount').focus();
    const balance = await page.locator('.token-amount-popover__value').innerText();
    assert.equal(balance, formatBUD(summary.data.treasury.balance));
    return { chrome: browser.version(), page: '/treasury', rendered, address, balance };
  } finally { await browser.close(); }
}

async function checkDemoSql(pool, manifest, chain, demo) {
  const rows = async sql => (await pool.query(sql)).rows;
  const { config, governanceToken } = manifest;
  const { proposals, transactions, accounts } = demo;
  const unit = 10n ** 18n;
  const metadata = await rows(`SELECT chain_id, confirmation_depth, governance_config FROM deployments`);
  assert.deepEqual(metadata, [{ chain_id: '11155111', confirmation_depth: 2, governance_config: {
    ...chain.governanceConfig, sourceCommit: manifest.sourceCommit, manifestFormat: manifest.format,
    governanceToken: chain.governanceToken, budAddress: chain.links.budgetToken, be06Verification: 'verified',
  } }]);
  const contracts = await rows(`SELECT contract_role, contract_address, deployment_block, abi_version
    FROM deployment_contracts ORDER BY contract_role`);
  const expected = [...config.contracts, { ...governanceToken, role: 'governance_token' }]
    .map(c => ({ contract_role: c.role, contract_address: c.address, deployment_block: String(c.deploymentBlock), abi_version: c.abiVersion }))
    .sort((a, b) => a.contract_role.localeCompare(b.contract_role));
  assert.deepEqual(contracts, expected);
  const roles = new Map(config.contracts.map(c => [c.address, c.role]));
  const logs = demo.receipts.flatMap(r => r.logs.filter(log => roles.has(log.address)));
  const raw = await rows(`SELECT contract_role, decode_status, rpc_log FROM raw_events ORDER BY block_number, transaction_index, log_index`);
  assert.equal(raw.length, logs.length);
  let businessEvents = 0;
  for (const [i, log] of logs.entries()) {
    const role = roles.get(log.address);
    assert.equal(raw[i].contract_role, role);
    assert.equal(raw[i].decode_status, 'decoded');
    for (const field of ['address', 'blockHash', 'transactionHash', 'logIndex', 'topics', 'data']) {
      assert.deepEqual(raw[i].rpc_log[field], log[field]);
    }
    if (!isAncillaryTopic(role, log.topics[0])) businessEvents++;
  }
  assert.deepEqual(await rows(`SELECT block_number, block_hash, ignored_ancillary_events FROM projection_checkpoints`),
    [{ block_number: demo.atBlock, block_hash: chain.blockHash, ignored_ancillary_events: raw.length - businessEvents }]);
  const states = await rows(`SELECT p.proposal_id, p.request_id, p.proposer, s.state, s.for_votes, s.against_votes,
    s.abstain_votes, e.transaction_hash FROM proposals p JOIN proposal_states s USING (deployment_id, proposal_id)
    JOIN raw_events e ON e.raw_event_id=p.created_event_id ORDER BY e.block_number`);
  assert.deepEqual(states, proposals);
  const votes = await rows(`SELECT v.proposal_id, v.voter, v.support, v.weight, e.transaction_hash
    FROM votes v JOIN raw_events e ON e.raw_event_id=v.source_event_id ORDER BY e.block_number`);
  assert.deepEqual(votes, [[0, 'A', 400n, 1], [0, 'B', 300n, 2], [1, 'D', 100n, 6]].map(([p, role, weight, i]) => ({
    proposal_id: proposals[p].proposal_id, voter: accounts[role].toLowerCase(), support: 1,
    weight: String(weight * unit), transaction_hash: transactions[i].hash,
  })));
  const treasury = await rows('SELECT total_in, total_out, balance FROM treasury_totals');
  assert.deepEqual(treasury, [{ total_in: String(10000n * unit), total_out: String(1000n * unit), balance: String(9000n * unit) }]);
  assert.equal(treasury[0].balance, chain.treasuryBalance);
  const disbursements = await rows(`SELECT d.proposal_id, d.request_id, d.recipient, d.amount, e.transaction_hash
    FROM disbursements d JOIN raw_events e ON e.raw_event_id=d.source_event_id
    JOIN transfers t ON t.transfer_id=d.transfer_id AND t.from_address=d.treasury_address
      AND t.to_address=d.recipient AND t.amount=d.amount
    JOIN operations o ON o.operation_id=d.operation_id AND o.proposal_id=d.proposal_id
    JOIN raw_events executed ON executed.raw_event_id=o.executed_event_id AND executed.transaction_hash=e.transaction_hash`);
  assert.deepEqual(disbursements, [{ proposal_id: proposals[0].proposal_id, request_id: proposals[0].request_id,
    recipient: accounts.recipient.toLowerCase(), amount: String(1000n * unit), transaction_hash: transactions[4].hash }]);
  return { metadata: metadata[0], contracts, rawEvents: raw.length, businessEvents, proposals: states, votes,
    treasury: treasury[0], disbursements };
}

export async function checkIntake({ bundle, provenanceSha256, rpcUrl, postgresBin, browserModule, chromeBin, root, demo }) {
  for (const path of [bundle, postgresBin, browserModule, chromeBin, root]) assert.ok(isAbsolute(path));
  assert.match(rpcUrl, /^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/?$/, 'Only the owned loopback RPC is allowed');
  assert.notEqual(process.getuid(), 0, 'Use an unprivileged account for the private PostgreSQL cluster');
  const rpc = new HttpRpc(rpcUrl);
  const head = quantity(await rpc.call('eth_blockNumber', []), 'head');
  const atBlock = String(head - 2n);
  const manifest = await loadBe06ManifestBundle(bundle, provenanceSha256, rpcUrl, atBlock);
  const { config } = manifest;
  assert.equal(config.chainId, 11155111n);
  assert.equal(config.confirmations, 2);
  const env = { PATH: process.env.PATH, LANG: 'C.UTF-8' };
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', env }).trim(), manifest.sourceCommit);
  await verifyBe06ManifestChain(manifest, rpc);
  const { hash } = await readHeader(rpc, BigInt(atBlock));
  const postgres = join(postgresBin, 'postgres');
  const version = execFileSync(postgres, ['--version'], { encoding: 'utf8', env }).trim();
  assert.match(version, /\b18\.4\b/);

  const lifecycle = createSmokeLifecycle();
  const cleanup = new AsyncDisposableStack();
  cleanup.defer(lifecycle.dispose);
  cleanup.defer(lifecycle.cleanup);
  cleanup.defer(lifecycle.stopChildren);
  const start = (cmd, args, extra = {}) => lifecycle.spawn(cmd, args, {
    cwd: application, env: { ...env, ...extra }, stdio: ['ignore', 'ignore', 'inherit'],
  });
  try {
    const directory = await lifecycle.temporaryDirectory(join(tmpdir(), 'sc10-intake-'));
    env.HOME = directory;
    const data = join(directory, 'pg');
    const cluster = `sc10_${randomBytes(16).toString('hex')}`;
    execFileSync(join(postgresBin, 'initdb'), ['-D', data, '-U', 'sc10_test', '--auth=trust', '--no-locale', '--encoding=UTF8'], { env });
    const server = start(postgres, ['-D', data, '-h', '', '-k', directory, '-p', '5432', '-c', `cluster_name=${cluster}`, '-c', 'log_min_messages=warning']);
    const databaseUrl = name => `postgresql://sc10_test@${encodeURIComponent(directory)}:5432/${name}`;
    const pool = name => {
      const db = new pg.Pool({ connectionString: databaseUrl(name), max: 5, connectionTimeoutMillis: 1000 });
      cleanup.defer(() => db.end());
      return db;
    };
    const admin = pool('postgres');
    let client;
    await until(server, 'private PostgreSQL', async () => {
      try { client = await admin.connect(); return true; }
      catch (error) {
        if (['ENOENT', 'ECONNREFUSED', '57P03'].includes(error.code)) return false;
        throw error;
      }
    });
    try { await createRehearsalDatabases(client, cluster); } finally { client.release(); }
    const referencePool = pool('sc10_reference'), rebuildPool = pool('sc10_rebuild');
    const reference = await rebuildDatabase({ manifest, atBlock, rpc, referencePool: rebuildPool, targetPool: referencePool });
    assert.equal(reference.blockHash, hash);
    const rebuilt = await rebuildDatabase({ manifest, atBlock, rpc, referencePool, targetPool: rebuildPool });
    assert.equal(rebuilt.blockHash, hash);
    const comparison = await compareDatabases({ referencePool, rebuildPool, config, atBlock, rpc });
    assert.deepEqual(comparison.mismatches, []);
    assert.equal(comparison.result, 'equal');
    assert.equal(comparison.chainCrossCheck.hash, hash);
    assert.equal(comparison.chainCrossCheck.treasuryBalance, reference.chainMetadata.treasuryBalance);
    let sql;
    if (demo) {
      assert.equal(atBlock, demo.atBlock);
      const [primary, independent] = await Promise.all([referencePool, rebuildPool].map(pool =>
        checkDemoSql(pool, manifest, reference.chainMetadata, demo)));
      assert.deepEqual(primary, independent);
      sql = { databases: ['sc10_reference', 'sc10_rebuild'], result: 'equal', ...primary };
    }

    const reservation = createServer().listen(0, host);
    await once(reservation, 'listening');
    const port = reservation.address().port;
    await reservation[Symbol.asyncDispose]();
    const uiOrigin = `http://${host}:${port}`;
    const api = createApiServer({ pool: referencePool, cursorSecret: randomBytes(32).toString('hex'), corsOrigins: uiOrigin, snapshotTtlSeconds: 900 });
    api.listen(0, host);
    await once(api, 'listening');
    cleanup.defer(async () => { api.closeAllConnections(); await api[Symbol.asyncDispose](); });
    const apiBase = `http://${host}:${api.address().port}`;
    const get = async (path, pin = {}) => {
      const query = new URLSearchParams({ chainId: reference.scope.chainId, deploymentId: reference.target.deploymentName, ...pin });
      const response = await fetch(`${apiBase}/api/${path}?${query}`, { headers: { Origin: uiOrigin }, redirect: 'error', signal: AbortSignal.timeout(3000) });
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('access-control-allow-origin'), uiOrigin);
      return response.json();
    };
    const workerConfig = join(directory, 'worker.json');
    await writeFile(workerConfig, JSON.stringify({ ...config, deploymentId: reference.target.deploymentId,
      toBlock: 'latest', pollIntervalMs: 250 }, (_, value) => typeof value === 'bigint' ? String(value) : value));
    const heartbeat = async () => (await referencePool.query(
      'SELECT indexer_state FROM deployments WHERE deployment_id=$1', [reference.target.deploymentId])).rows[0].indexer_state;
    const publish = async () => {
      const previous = await heartbeat();
      const worker = lifecycle.spawn(process.execPath, ['--import', 'tsx', 'indexer/cli.ts', '--config', workerConfig, '--worker'], {
        cwd: application, env: { ...env, DATABASE_URL: databaseUrl('sc10_reference') }, stdio: ['ignore', 'pipe', 'inherit'],
      });
      // A heartbeat can precede projection. Require the actual CLI publication on each start.
      const lines = createInterface({ input: worker.stdout });
      let firstLine;
      lines.once('line', line => { firstLine = line; });
      await until(worker, 'CLI worker publication', () => firstLine !== undefined);
      const publication = JSON.parse(firstLine);
      assert.equal(publication.type, 'worker_publication', publication.code);
      assert.deepEqual(publication.context, reference.projection.context);
      const current = await heartbeat();
      for (const field of ['lastCheckedAt', 'lastPublishedAt']) {
        assert.ok(Date.parse(current[field]) > Date.parse(previous[field]), `No worker progress: ${field}`);
      }
      const health = await get('health');
      const summary = await get('summary', { asOfBlock: atBlock, asOfBlockHash: hash });
      for (const response of [health, summary]) assert.equal(response.context.sync.confirmations, '2');
      const identity = verifyFrontendHandoff(reference, health, summary);
      assert.equal(summary.data.treasury.balance, reference.chainMetadata.treasuryBalance);
      return { worker, identity, health, summary };
    };
    const first = await publish();
    await stopWorker(first.worker);
    const before = await readIndexedState(referencePool);
    const { identity, health, summary, worker } = await publish();
    cleanup.defer(() => stopWorker(worker));
    const restart = verifyRestart(first.summary.context, summary.context, before, await readIndexedState(referencePool));

    // Do not let a developer's .env override or supplement this isolated live-API run.
    const files = await readdir(join(application, 'frontend'));
    for (const name of ['.env', '.env.local', '.env.development', '.env.development.local']) assert.ok(!files.includes(name), `Refusing frontend/${name}`);
    const vite = start(process.execPath, ['frontend/node_modules/vite/bin/vite.js', 'frontend', '--host', host, '--port', String(port), '--strictPort'], {
      ...identity, VITE_DATA_SOURCE: 'live', VITE_API_BASE_URL: apiBase, VITE_RPC_URL: rpcUrl,
      VITE_CHAIN_NAME: 'Owned offline Anvil (not Sepolia)', DAO_VITE_CACHE_DIR: join(directory, 'vite'),
    });
    await until(vite, 'Vite', async () => {
      try { return (await fetch(uiOrigin, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(2000) })).ok; }
      catch (error) { if (error.cause?.code === 'ECONNREFUSED') return false; throw error; }
    });
    const frontend = await checkBrowser({ browserModule, chromeBin, env, uiOrigin, apiBase, summary });
    assert.equal(worker.exitCode, null);
    assert.equal(worker.signalCode, null);
    assert.equal((await readHeader(rpc, BigInt(atBlock))).hash, hash);
    assert.equal(quantity(await rpc.call('eth_blockNumber', []), 'final head'), head);
    return {
      classification: 'OWNED_OFFLINE_ANVIL_ONLY_NOT_SEPOLIA_ACCEPTANCE',
      ...(sql && { sql }),
      strictBundle: { ...reference.manifest, provenanceSha256, confirmations: reference.confirmations, chainRevalidated: true },
      postgres: { version, transport: 'private Unix socket', rawEvents: before.raw_events.rows, contracts: before.deployment_contracts.rows },
      sameH: { result: comparison.result, ...comparison.chainCrossCheck },
      workerRestart: { newHeartbeat: true, indexedStateUnchanged: restart.indexedStateUnchanged },
      api: { health: health.data.status, sync: summary.context.sync.status, links: reference.chainMetadata.links,
        deploymentId: summary.context.deploymentId, asOfBlock: summary.context.asOfBlock, asOfBlockHash: summary.context.asOfBlockHash,
        chainId: summary.context.chainId, snapshotRevision: summary.context.snapshotRevision, treasuryBalance: summary.data.treasury.balance },
      frontend,
    };
  } finally { await cleanup.disposeAsync(); }
}
