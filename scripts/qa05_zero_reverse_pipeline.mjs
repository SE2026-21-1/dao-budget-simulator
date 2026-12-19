// Separate PG16.15 API/UI channel for a single TC10 payment order.
// Does not invoke or weaken the PG18.4 QA07 campaign wrapper.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as reserveServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { assertReconciledSnapshot, assertRenderedSnapshot, readReconciledSnapshot } from './qa07_snapshot.mjs';
import { installProviderObserver } from './qa07_provider_observer.mjs';

// Compare business values, not database identities, publication UUIDs or sync freshness.
function businessSnapshot(run) {
  const { snapshotRevision, sync, ...publication } = run.summary.body.context;
  const { winner, loser } = run.reconciliation;
  return {
    publication,
    sql: {
      checkpoint: run.sqlCheckpoint, proposals: run.sqlProposals, votes: run.sqlVotes,
      operations: run.sqlOperations.map(({ executed_event_id, canceled_event_id, ...operation }) =>
        ({ ...operation, executed: executed_event_id !== null, canceled: canceled_event_id !== null })),
      treasury: run.sqlTreasury, transfers: run.sqlTransfers, disbursements: run.sqlDisbursements,
    },
    api: {
      summary: run.summary.body.data, winner: winner.detail.body.data, loser: loser.detail.body.data,
      winnerTransfers: winner.transfers.body.data, loserTransfers: loser.transfers.body.data,
      treasuryTransfers: run.treasuryTransfers.body.data,
    },
  };
}

export function assertSameHeightReplay(original, replay) {
  for (const { publication, sql, api } of [original, replay]) {
    assert.deepEqual(sql.checkpoint, { h: publication.asOfBlock, hash: publication.asOfBlockHash });
    assert.equal(sql.disbursements.length, 1);
    assert.equal(sql.transfers.filter(row => row.direction === 'out').length, 1);
    assert.equal(api.winnerTransfers.length, 1);
    assert.deepEqual(api.loserTransfers, []);
    assert.deepEqual(api.treasuryTransfers.filter(row => row.direction === 'out'), api.winnerTransfers);
  }
  assert.deepEqual(replay, original);
}

export async function reconcileZeroReversePipeline({ root, output, pgBin, lifecycle, report, rpc, rpcUrl, accounts, abi, address, one, winner, loser }) {
  assert.equal(process.getuid() === 0, false, 'Use an unprivileged user');
  const directory = dirname(output);
  const { requestId, firstProposal } = report;
  const { payment, payee } = report.final;
  const winnerAmount = firstProposal === 1 ? '1.000 BUD' : '2.000 BUD';
  const loserAmount = firstProposal === 1 ? '2.000 BUD' : '1.000 BUD';
  const run = report.pipeline = { status: 'RUNNING', startedAt: new Date().toISOString(),
    scope: `QA05 ${report.scenario}: R receipts/state, A CLI worker/SQL/API, U Chrome rendering and local adapter preflight. PostgreSQL16.15; NOT MetaMask or receiver acceptance.`,
    confirmations: 2, commands: [], processes: [], sourceHashes: {}, toolingHashes: {}, screenshots: [], browserErrors: [], providerEntries: [], publicRpc: [], browserTransactions: [], apiReads: [],
    limits: ['sync health may be unknown; rawDecodeComplete=false is not complete ABI/topic coverage', 'U covers rendered payment/snapshot/preflight, NOT responsive-layout acceptance; fallback-ID title overflow is measured separately', 'No personal campaign, external wallet/signature, testnet, receiver or main promotion', 'No new browser transaction intended; browser caller is an owned unlocked Anvil adapter, NOT MetaMask'] };
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(PG|DATABASE_URL$|RPC_URL$|NODE_OPTIONS$|VITE_)/.test(key)));
  const children = [], servers = [], logs = new Map();
  let pool, replayPool, browser, browserServer;
  const sleep = ms => new Promise(done => setTimeout(done, ms));
  async function port() {
    const server = reserveServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const value = server.address().port; await new Promise(done => server.close(done)); return value;
  }
  function start(label, command, args, extraEnv = {}) {
    const commandRecord = { label, command: [command, ...args], cwd: root }; run.commands.push(commandRecord);
    const child = lifecycle.spawn(command, args, { cwd: root, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
    const log = { stdout: '', stderr: '' }; logs.set(label, log); children.push({ label, child });
    child.stdout.on('data', data => { log.stdout += data; }); child.stderr.on('data', data => { log.stderr += data; });
    child.on('error', error => { log.stderr += error.stack; }); return child;
  }
  async function until(label, predicate) {
    const end = Date.now() + 60000;
    do { lifecycle.throwIfInterrupted(); if (await predicate()) return; await sleep(100); } while (Date.now() < end);
    throw new Error(`Timed out: ${label}`);
  }
  async function listen(server) { servers.push(server); server.listen(0, '127.0.0.1'); await once(server, 'listening'); return `http://127.0.0.1:${server.address().port}`; }
  async function hashes(path) {
    for (const entry of await readdir(join(root, path), { withFileTypes: true })) {
      const name = `${path}/${entry.name}`;
      if (entry.isDirectory()) await hashes(name);
      else if (entry.isFile()) run.sourceHashes[name] = digest(await readFile(join(root, name)));
    }
  }
  async function capture(page, label, context) {
    const ui = { text: await page.locator('.snapshot-info').innerText(),
      asOfBlockHash: await page.locator('.snapshot-info code').nth(0).innerText(),
      snapshotRevision: await page.locator('.snapshot-info code').nth(1).innerText() };
    assertRenderedSnapshot(ui, context);
    assert.ok(ui.text.includes(`Block ${context.asOfBlock} ·`));
    ui.layout = await page.evaluate(() => ({
      viewport: { width: window.innerWidth, height: window.innerHeight, scrollX: window.scrollX, scrollY: window.scrollY },
      elements: ['html', 'body', '.detail-grid', '.detail-grid > .panel', '.detail-title', '.detail-title h2', '.detail-title .status-pill', '.proposal-full-id', '.snapshot-info'].flatMap(selector =>
        [...document.querySelectorAll(selector)].map(element => {
          const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
          return { selector, text: element.innerText, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth,
            clientHeight: element.clientHeight, scrollHeight: element.scrollHeight,
            rect: { x: rect.x, y: rect.y, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
            css: { overflowX: style.overflowX, overflowY: style.overflowY, whiteSpace: style.whiteSpace, overflowWrap: style.overflowWrap, wordBreak: style.wordBreak } };
        })),
    }));
    await page.screenshot({ path: join(directory, `${label}.png`), fullPage: true });
    await writeFile(join(directory, `${label}.txt`), await page.locator('body').innerText());
    await writeFile(join(directory, `${label}.html.txt`), await page.content());
    run.screenshots.push(`${label}.png`); return ui;
  }
  const deploymentName = `qa05-${report.scenario}`;
  async function indexDatabase(run, pool, databaseUrl, workerLabel) {
    const identity = (await pool.query(`SELECT current_database() AS name, oid::text AS oid,
      (SELECT count(*)::int FROM pg_tables WHERE schemaname='public') AS public_tables
      FROM pg_database WHERE datname=current_database()`)).rows[0];
    run.initialDatabase = identity;
    assert.equal(identity.public_tables, 0);
    run.migrations = [];
    for (const name of ['001_initial', '002_be03', '003_be04', '004_be05_api', '005_be07']) {
      await pool.query(await readFile(join(root, `database/migrations/${name}.sql`), 'utf8')); run.migrations.push(name);
    }
    const roleNames = { budget_token: 'BUD', treasury: 'Treasury', timelock: 'Timelock', governor: 'Governor' };
    const startBlock = Object.values(roleNames).map(name => BigInt(report.manifest.contracts[name].deploymentBlock)).reduce((a, b) => a < b ? a : b);
    const deploymentId = (await pool.query(`INSERT INTO deployments(chain_id,deployment_name,deployment_block,abi_version,governance_config)
      VALUES(31337,$1,$2,'qa05-zero-reverse',$3::jsonb) RETURNING deployment_id::text`, [deploymentName, String(startBlock), JSON.stringify(report.manifest.config)])).rows[0].deployment_id;
    run.deployment = { name: deploymentName, id: deploymentId, chainId: '31337', fromBlock: String(startBlock) };
    const contracts = Object.entries(roleNames).map(([role, name]) => ({ role, address: address[name].toLowerCase(), deploymentBlock: report.manifest.contracts[name].deploymentBlock, abiVersion: report.manifest.contracts[name].abiVersion }));
    for (const c of [...contracts, { role: 'governance_token', ...report.manifest.contracts.GOV }])
      await pool.query('INSERT INTO deployment_contracts(deployment_id,chain_id,contract_role,contract_address,deployment_block,abi_version) VALUES($1,31337,$2,$3,$4,$5)', [deploymentId, c.role, c.address.toLowerCase(), c.deploymentBlock, c.abiVersion]);
    const config = { rpcUrl, chainId: '31337', deploymentId, fromBlock: String(startBlock), toBlock: 'latest', batchSize: '100', confirmations: 2, reorgWindow: 128, pollIntervalMs: 200, contracts };
    const configPath = join(directory, `${workerLabel}-config.json`);
    await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
    const worker = start(workerLabel, process.execPath, ['--import', 'tsx', 'indexer/cli.ts', '--config', configPath, '--worker'], { DATABASE_URL: databaseUrl });
    const { createApiServer } = await import(pathToFileURL(join(root, 'indexer/api/server.ts')).href);
    const api = createApiServer({ pool, cursorSecret: randomBytes(32).toString('hex'), snapshotTtlSeconds: 900 });
    const apiBase = await listen(api);
    const get = async (path, extra = {}) => {
      const url = `${apiBase}/api${path}?${new URLSearchParams({ chainId: '31337', deploymentId: deploymentName, ...extra })}`;
      const response = await fetch(url); const result = { status: response.status, body: await response.json() };
      run.apiReads.push({ url, ...result }); return result;
    };
    let summary;
    await until('actual CLI worker final publication', async () => {
      assert.equal(worker.exitCode, null, logs.get(workerLabel).stderr);
      summary = await get('/summary');
      return summary.status === 200 && summary.body.context.asOfBlock === report.final.block && summary.body.context.asOfBlockHash === report.final.hash;
    });
    run.summary = summary;
    run.health = await get('/health');
    assert.equal(run.health.status, 200);
    for (const key of ['asOfBlock', 'asOfBlockHash', 'snapshotRevision'])
      assert.equal(run.health.body.context[key], summary.body.context[key]);
    const context = summary.body.context;
    assert.equal(context.dataKind, 'chain');
    assert.equal(context.sync.confirmations, '2');
    assert.equal(run.health.body.context.sync.confirmations, '2');
    assert.equal(summary.body.data.treasury.balance, report.final.balances.Treasury);
    assert.equal(summary.body.data.treasury.totalIn, '10000000000000000000000');
    assert.equal(summary.body.data.treasury.totalOut, payment);
    run.sqlCheckpoint = (await pool.query('SELECT block_number::text AS h,block_hash AS hash FROM projection_checkpoints WHERE deployment_id=$1', [deploymentId])).rows[0];
    assert.deepEqual(run.sqlCheckpoint, { h: context.asOfBlock, hash: context.asOfBlockHash });
    run.sqlDeployment = (await pool.query('SELECT snapshot_revision::text,confirmation_depth,indexer_state FROM deployments WHERE deployment_id=$1', [deploymentId])).rows[0];
    assert.equal(run.sqlDeployment.snapshot_revision, context.snapshotRevision); assert.equal(run.sqlDeployment.confirmation_depth, 2);
    run.reconciliation = {};
    for (const [label, proposalId, state, operation] of [['winner', report.final.winner, 'Executed', 'Done'], ['loser', report.final.loser, 'Queued', 'Ready']]) {
      const result = await readReconciledSnapshot(get, context, proposalId); run.reconciliation[label] = result;
      const detail = result.detail.body.data;
      assert.equal(detail.proposalId, proposalId); assert.equal(detail.requestId, requestId);
      assert.equal(detail.state, state); assert.equal(detail.operation.status, operation);
      assert.equal(detail.operation.operationId, label === 'winner' ? report.final.winnerOperation : report.final.loserOperation);
      assert.equal(detail.transactions.created, report.receipts[label === 'winner' ? firstProposal - 1 : 2 - firstProposal].transactionHash);
      if (label === 'winner') {
        assert.equal(detail.transactions.executed, winner.transactionHash);
        assert.equal(result.transfers.body.data.length, 1);
        const transfer = result.transfers.body.data[0];
        assert.equal(transfer.transactionHash, winner.transactionHash); assert.equal(transfer.requestId, requestId);
        assert.equal(transfer.proposalId, proposalId); assert.equal(transfer.amount, payment);
        assert.equal(transfer.to.toLowerCase(), payee.toLowerCase());
      } else { assert.ok(!detail.transactions.executed); assert.equal(result.transfers.body.data.length, 0); }
    }
    run.treasuryTransfers = await get('/treasury/transfers', run.reconciliation.winner.pin);
    assert.equal(run.treasuryTransfers.status, 200); assert.equal(run.treasuryTransfers.body.data.length, 2);
    assertReconciledSnapshot(context, run.reconciliation.winner.detail.body.context, run.treasuryTransfers.body.context);
    run.sqlProposals = (await pool.query(`SELECT p.proposal_id::text,p.request_id,p.proposer,p.recipient,p.amount::text,
      p.description,p.description_hash,p.targets,p.native_values,p.calldatas,p.snapshot::text,p.deadline::text,
      s.state,s.operation_status,s.against_votes::text,s.for_votes::text,s.abstain_votes::text,s.quorum::text
      FROM proposals p JOIN proposal_states s USING(deployment_id,proposal_id)
      WHERE p.deployment_id=$1 ORDER BY p.proposal_id`, [deploymentId])).rows;
    assert.equal(run.sqlProposals.length, 2);
    for (const proposal of run.sqlProposals) {
      const key = proposal.proposal_id === report.final.winner ? 'winner' : 'loser';
      const detail = run.reconciliation[key].detail.body.data;
      assert.equal(proposal.proposal_id, detail.proposalId);
      assert.equal(proposal.request_id, detail.requestId);
      assert.equal(proposal.state, detail.state);
      assert.equal(proposal.operation_status, detail.operation.status);
    }
    run.sqlVotes = (await pool.query(`SELECT proposal_id::text,voter,support,weight::text,reason,params
      FROM votes WHERE deployment_id=$1 ORDER BY proposal_id,voter`, [deploymentId])).rows;
    run.sqlTreasury = (await pool.query(`SELECT balance::text,total_in::text,total_out::text
      FROM treasury_totals WHERE deployment_id=$1`, [deploymentId])).rows[0];
    assert.deepEqual(run.sqlTreasury, { balance: report.final.balances.Treasury, total_in: '10000000000000000000000', total_out: payment });
    run.sqlTransfers = (await pool.query(`SELECT t.token_address,t.from_address,t.to_address,t.amount::text,
      CASE WHEN t.from_address=t.to_address THEN 'self' WHEN t.to_address=t.treasury_address THEN 'in' ELSE 'out' END AS direction,
      d.request_id,d.proposal_id::text,r.transaction_hash,r.block_hash,r.log_index::text
      FROM transfers t JOIN raw_events r ON r.deployment_id=t.deployment_id AND r.raw_event_id=t.source_event_id
      LEFT JOIN disbursements d ON d.deployment_id=t.deployment_id AND d.transfer_id=t.transfer_id
      WHERE t.deployment_id=$1 ORDER BY r.block_number,r.transaction_index,r.log_index`, [deploymentId])).rows;
    assert.equal(run.sqlTransfers.length, 2);
    run.sqlDisbursements = (await pool.query(`SELECT d.request_id,d.proposal_id::text,d.operation_id,d.recipient,d.amount::text,r.transaction_hash,r.block_hash
      FROM disbursements d JOIN raw_events r ON r.deployment_id=d.deployment_id AND r.raw_event_id=d.source_event_id WHERE d.deployment_id=$1`, [deploymentId])).rows;
    assert.deepEqual(run.sqlDisbursements, [{ request_id: requestId, proposal_id: report.final.winner, operation_id: report.final.winnerOperation,
      recipient: payee.toLowerCase(), amount: payment, transaction_hash: winner.transactionHash, block_hash: winner.blockHash }]);
    run.sqlOperations = (await pool.query(`SELECT proposal_id::text,operation_id,predecessor,salt,queued_at::text,eta::text,
      executed_event_id::text,canceled_event_id::text FROM operations WHERE deployment_id=$1 ORDER BY proposal_id`, [deploymentId])).rows;
    assert.equal(run.sqlOperations.length, 2);
    for (const row of run.sqlOperations) { assert.equal(Boolean(row.executed_event_id), row.proposal_id === report.final.winner); assert.equal(row.canceled_event_id, null); }
    run.sqlLoserLogs = (await pool.query('SELECT * FROM raw_events WHERE deployment_id=$1 AND transaction_hash=$2', [deploymentId, loser.transactionHash])).rows;
    assert.equal(run.sqlLoserLogs.length, 0);
    run.sqlWinnerLogs = (await pool.query('SELECT rpc_log FROM raw_events WHERE deployment_id=$1 AND transaction_hash=$2 ORDER BY log_index', [deploymentId, winner.transactionHash])).rows.map(row => row.rpc_log);
    assert.equal(run.sqlWinnerLogs.length, winner.logs.length);
    for (const [index, log] of winner.logs.entries()) {
      const stored = run.sqlWinnerLogs[index];
      for (const key of ['address', 'transactionHash', 'blockHash', 'data']) assert.equal(stored[key].toLowerCase(), log[key].toLowerCase());
      for (const key of ['blockNumber', 'transactionIndex', 'logIndex']) assert.equal(BigInt(stored[key]), BigInt(log[key]));
      assert.deepEqual(stored.topics, log.topics);
    }
    return { apiBase, context };
  }
  try {
    for (const path of ['contracts', 'indexer', 'database/migrations', 'frontend/src', 'frontend/public']) await hashes(path);
    for (const path of ['scripts/governance_local.mjs', 'scripts/governance_operations.mjs', 'scripts/receipt.mjs', 'scripts/smoke_lifecycle.mjs', 'scripts/qa07_snapshot.mjs', 'scripts/qa07_provider_observer.mjs', 'package-lock.json', 'frontend/package-lock.json', 'foundry.toml', 'foundry.lock'])
      run.sourceHashes[path] = digest(await readFile(join(root, path)));
    for (const name of ['check_qa05_zero_reverse.mjs', 'qa05_zero_reverse_pipeline.mjs', 'qa07_snapshot.mjs', 'qa07_provider_observer.mjs'])
      run.toolingHashes[name] = digest(await readFile(new URL(name, import.meta.url)));
    const temporary = await lifecycle.temporaryDirectory('/tmp/dao-qa05-zero-owned-'); run.ownedDirectory = temporary;
    run.postgresBinary = execFileSync(join(pgBin, 'postgres'), ['--version'], { encoding: 'utf8', env }).trim();
    assert.match(run.postgresBinary, /^postgres \(PostgreSQL\) 16\.15(?: \(.+\))?$/);
    const pgPort = await port();
    const initArgs = ['-D', join(temporary, 'pg'), '-U', 'qa05_zero_test', '--auth=trust', '--no-locale', '--encoding=UTF8'];
    const initCommand = { label: 'initdb', command: [join(pgBin, 'initdb'), ...initArgs] }; run.commands.push(initCommand);
    await writeFile(join(directory, 'initdb.log'), execFileSync(join(pgBin, 'initdb'), initArgs, { encoding: 'utf8', env }));
    initCommand.exitCode = 0;
    const postgres = start('postgres', join(pgBin, 'postgres'), ['-D', join(temporary, 'pg'), '-h', '127.0.0.1', '-p', String(pgPort), '-k', temporary]);
    const databaseBase = `postgresql://qa05_zero_test@127.0.0.1:${pgPort}`;
    const databaseUrl = `${databaseBase}/postgres`;
    const poolOptions = { max: 5, connectionTimeoutMillis: 1000 };
    pool = new pg.Pool({ connectionString: databaseUrl, ...poolOptions });
    await until('owned PostgreSQL', async () => {
      assert.equal(postgres.exitCode, null, logs.get('postgres').stderr);
      try { await pool.query('SELECT 1'); return true; } catch { return false; }
    });
    run.postgresVersion = (await pool.query('SELECT version() AS v')).rows[0].v;
    // Exactly two confirmations once, then both workers independently index the frozen chain.
    await rpc('anvil_mine', ['0x2', '0x0']);
    const { apiBase, context } = await indexDatabase(run, pool, databaseUrl, 'worker');
    const replay = run.replay = { status: 'RUNNING', apiReads: [], createDatabase: 'CREATE DATABASE qa05_replay TEMPLATE template0' };
    const canonical = async () => {
      const header = await rpc('eth_getBlockByNumber', [`0x${BigInt(report.final.block).toString(16)}`, false]);
      const anchor = { h: String(BigInt(header.number)), hash: header.hash, head: String(BigInt(await rpc('eth_blockNumber'))) };
      assert.deepEqual(anchor, { h: report.final.block, hash: report.final.hash, head: String(BigInt(report.final.block) + 2n) });
      return anchor;
    };
    replay.before = await canonical();
    await pool.query(replay.createDatabase);
    const replayUrl = `${databaseBase}/qa05_replay`;
    replayPool = new pg.Pool({ connectionString: replayUrl, ...poolOptions });
    await indexDatabase(replay, replayPool, replayUrl, 'replay-worker');
    replay.after = await canonical();
    assert.notEqual(replay.initialDatabase.oid, run.initialDatabase.oid);
    const original = businessSnapshot(run), rebuilt = businessSnapshot(replay);
    replay.comparison = { original, rebuilt, originalSha256: digest(JSON.stringify(original)), rebuiltSha256: digest(JSON.stringify(rebuilt)) };
    assertSameHeightReplay(original, rebuilt);
    replay.status = 'PASS';
    const atHash = { blockHash: context.asOfBlockHash, requireCanonical: true };
    run.pinnedState = { paid: await one('Treasury', 'paidRequests', [requestId], atHash),
      winnerState: String(await one('Governor', 'state', [report.final.winner], atHash)), loserState: String(await one('Governor', 'state', [report.final.loser], atHash)),
      winnerDone: await one('Timelock', 'isOperationDone', [report.final.winnerOperation], atHash), loserReady: await one('Timelock', 'isOperationReady', [report.final.loserOperation], atHash), loserDone: await one('Timelock', 'isOperationDone', [report.final.loserOperation], atHash), balances: {} };
    assert.equal(run.pinnedState.paid, true); assert.equal(run.pinnedState.winnerState, '7'); assert.equal(run.pinnedState.loserState, '5');
    assert.equal(run.pinnedState.winnerDone, true); assert.equal(run.pinnedState.loserReady, true); assert.equal(run.pinnedState.loserDone, false);
    for (const [name, holder] of [['Treasury', address.Treasury], ['recipient', accounts.recipient], ['recipient2', report.recipient2]]) {
      const balance = String(await one('BUD', 'balanceOf', [holder], atHash)); run.pinnedState.balances[name] = balance; assert.equal(balance, report.final.balances[name]);
    }
    const vitePort = await port();
    // Transport-only proxies: forward original request/response bytes; never manufacture API data or wallet replies.
    const uiBaseApi = await listen(createServer(async (req, res) => {
      try { const upstream = await fetch(`${apiBase}${req.url}`); res.writeHead(upstream.status, { 'content-type': 'application/json', 'access-control-allow-origin': `http://127.0.0.1:${vitePort}` }); res.end(await upstream.text()); }
      catch { res.destroy(); }
    }));
    const publicRpc = await listen(createServer(async (req, res) => {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'access-control-allow-origin': `http://127.0.0.1:${vitePort}`, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' });
        res.end(); return;
      }
      try {
        let text = ''; for await (const chunk of req) text += chunk;
        const entry = { at: new Date().toISOString(), request: JSON.parse(text) }; run.publicRpc.push(entry);
        const upstream = await fetch(rpcUrl, { method: 'POST', body: text, headers: { 'content-type': 'application/json' } });
        const body = await upstream.text(); entry.response = JSON.parse(body);
        res.writeHead(upstream.status, { 'content-type': 'application/json', 'access-control-allow-origin': `http://127.0.0.1:${vitePort}` }); res.end(body);
      } catch { res.destroy(); }
    }));
    const vite = start('vite', process.execPath, ['frontend/node_modules/vite/bin/vite.js', 'frontend', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
      VITE_API_BASE_URL: uiBaseApi, VITE_CHAIN_ID: '31337', VITE_DEPLOYMENT_ID: deploymentName, VITE_RPC_URL: publicRpc,
      VITE_CHAIN_NAME: 'QA05 owned Anvil (NOT MetaMask)', VITE_GOVERNOR_ADDRESS: address.Governor, VITE_TREASURY_ADDRESS: address.Treasury,
      VITE_GOV_TOKEN_ADDRESS: address.GOV, VITE_BUD_TOKEN_ADDRESS: address.BUD, VITE_TIMELOCK_ADDRESS: address.Timelock });
    const uiBase = `http://127.0.0.1:${vitePort}`; run.endpoints = { uiBase, apiBase, uiBaseApi, publicRpc, rpcUrl };
    await until('Vite', async () => { assert.equal(vite.exitCode, null, logs.get('vite').stderr); try { return (await fetch(uiBase)).ok; } catch { return false; } });
    const driverPath = resolve(process.env.QA07_PLAYWRIGHT_MODULE ?? 'node_modules/playwright/index.mjs');
    const driver = await import(pathToFileURL(driverPath).href);
    run.playwright = JSON.parse(await readFile(join(dirname(driverPath), 'package.json'), 'utf8')).version;
    const chromeCommand = { executablePath: process.env.QA07_CHROME_BIN ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] };
    browserServer = await driver.chromium.launchServer(chromeCommand);
    run.ownedChrome = { pid: browserServer.process().pid, launch: chromeCommand };
    browser = await driver.chromium.connect(browserServer.wsEndpoint());
    run.chrome = browser.version();
    const browserContext = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await browserContext.newPage(); page.setDefaultTimeout(30000);
    page.on('pageerror', error => run.browserErrors.push(error.message));
    await page.exposeBinding('__qa07Record', (_source, entry) => { run.providerEntries.push(entry); });
    await page.exposeBinding('qa07Rpc', async (_source, { method, params }) => {
      if (method === 'eth_sendTransaction') {
        assert.equal(params[0].from.toLowerCase(), accounts.A.toLowerCase());
        const payload = { ...params[0], gas: '0x7a1200' }; const hash = await rpc(method, [payload]);
        run.browserTransactions.push({ method, payload, transactionHash: hash }); return hash;
      }
      return rpc(method, params);
    });
    // Reviewed QA07 unlocked-local EIP-1193 adapter; this is explicitly NOT MetaMask.
    await page.addInitScript(({ account, observer, settings }) => {
      const listeners = new Map(); let chainId = '0x7a69', connected = false, reject = false;
      const emit = (event, value) => { for (const fn of listeners.get(event) ?? []) fn(value); };
      const provider = { on(event, fn) { listeners.set(event, [...(listeners.get(event) ?? []), fn]); }, removeListener(event, fn) { listeners.set(event, (listeners.get(event) ?? []).filter(f => f !== fn)); },
        async request({ method, params = [] }) {
          if (method === 'eth_chainId') return chainId;
          if (method === 'eth_accounts') return connected ? [account] : [];
          if (method === 'eth_requestAccounts') { connected = true; return [account]; }
          if (method === 'wallet_switchEthereumChain') { chainId = params[0].chainId; emit('chainChanged', chainId); return null; }
          if (method === 'wallet_getCapabilities') return {};
          if (method === 'eth_sendTransaction' && reject) { reject = false; throw Object.assign(new Error('QA07 adapter user rejected request (NOT MetaMask)'), { code: 4001 }); }
          return window.qa07Rpc({ method, params });
        } };
      window.ethereum = provider;
      window.__QA07_WALLET__ = { rejectNext() { reject = true; }, wrongNetwork() { chainId = '0x1'; emit('chainChanged', chainId); } };
      const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: 'qa07-owned-anvil', name: 'QA07 unlocked EIP-1193 adapter (NOT MetaMask)' }, provider } }));
      window.addEventListener('eip6963:requestProvider', announce);
      // Observer and adapter are installed together so ordering cannot miss the provider.
      (0, eval)(`(${observer})`)(settings);
    }, { account: accounts.A, observer: installProviderObserver.toString(), settings: { runId: deploymentName, sourceCommit: report.sourceCommit, origin: uiBase } });
    run.rendered = {};
    await page.goto(`${uiBase}/proposals/${report.final.winner}`);
    await page.locator('.status-pill--executed').waitFor();
    assert.equal(await page.locator('.proposal-amount .token-amount').innerText(), winnerAmount);
    assert.equal(await page.locator(`.proposal-overview [title="${payee}" i]`).count(), 1);
    run.rendered.winner = await capture(page, '01-winner-executed', context);
    await page.getByRole('link', { name: '← Danh sách đề xuất', exact: true }).click();
    await page.locator(`a[href="/proposals/${report.final.loser}"]`).click();
    await page.locator('.status-pill--queued').waitFor();
    assert.equal(await page.locator('.proposal-amount .token-amount').innerText(), loserAmount);
    await page.getByRole('button', { name: 'Kết nối ví', exact: true }).first().click();
    await page.getByText('Đã kết nối', { exact: true }).waitFor();
    const execute = page.getByRole('button', { name: 'Thực thi', exact: true });
    assert.equal(await execute.isEnabled(), true, 'Queued/Ready loser permits actual preflight');
    const interval = run.noSendInterval = { startedAt: new Date().toISOString(), providerStart: run.providerEntries.length, publicRpcStart: run.publicRpc.length,
      nonceBefore: await rpc('eth_getTransactionCount', [accounts.A, 'latest']), blockBefore: await rpc('eth_blockNumber'), buttonBefore: 'Execute enabled: Queued/Ready; paid check occurs in preflight' };
    await execute.click();
    await page.locator('.transaction-status--error').waitFor();
    interval.actualReason = await page.locator('.transaction-status--error').innerText();
    assert.match(interval.actualReason, /Request ID đã được Treasury thanh toán/);
    interval.finishedAt = new Date().toISOString(); interval.providerEnd = run.providerEntries.length; interval.publicRpcEnd = run.publicRpc.length;
    interval.nonceAfter = await rpc('eth_getTransactionCount', [accounts.A, 'latest']); interval.blockAfter = await rpc('eth_blockNumber');
    interval.observer = await page.evaluate(() => window.__qa07Observer.snapshot());
    assert.equal(interval.observer.observation.complete, true);
    assert.ok(interval.observer.providers.length > 0 && interval.observer.providers.every(provider => provider.installed && provider.stillWrapped));
    assert.equal(interval.nonceAfter, interval.nonceBefore); assert.equal(interval.blockAfter, interval.blockBefore);
    assert.equal(run.browserTransactions.length, 0);
    const prohibited = /^(eth_sendTransaction|eth_sendRawTransaction|eth_sign|personal_sign|eth_signTypedData.*|wallet_send.*)$/;
    assert.equal(run.providerEntries.slice(interval.providerStart, interval.providerEnd).filter(entry => prohibited.test(entry.method ?? '')).length, 0);
    const publicRequests = run.publicRpc.slice(interval.publicRpcStart, interval.publicRpcEnd).flatMap(entry => {
      const requests = Array.isArray(entry.request) ? entry.request : [entry.request];
      const responses = Array.isArray(entry.response) ? entry.response : [entry.response];
      return requests.map(request => ({ request, response: responses.find(response => response.id === request.id) }));
    });
    assert.equal(publicRequests.filter(({ request }) => prohibited.test(request.method)).length, 0);
    const paidData = abi.Treasury.encodeFunctionData('paidRequests', [requestId]);
    interval.actualPaidReads = publicRequests.filter(({ request }) => request.method === 'eth_call'
      && request.params[0].to.toLowerCase() === address.Treasury.toLowerCase()
      && request.params[0].data.toLowerCase() === paidData.toLowerCase());
    assert.ok(interval.actualPaidReads.length > 0, 'Actual browser preflight must read paidRequests(requestId)');
    for (const { response } of interval.actualPaidReads) assert.equal(abi.Treasury.decodeFunctionResult('paidRequests', response.result)[0], true);
    run.rendered.loser = await capture(page, '02-loser-paid-preflight-no-send', context);
    await page.locator('a[href="/treasury"]').first().click();
    await page.locator('.treasury-stats').waitFor();
    run.rendered.treasuryStats = await page.locator('.treasury-stats').innerText();
    assert.deepEqual(await page.locator('.treasury-stats .token-amount').allInnerTexts(),
      [firstProposal === 1 ? '9.000 BUD' : '8.000 BUD', '10.000 BUD', winnerAmount]);
    assert.equal(await page.locator('.treasury-history__list tbody tr').count(), 2);
    assert.equal(await page.locator(`.treasury-proposal-link[href="/proposals/${report.final.winner}"]`).count(), 1);
    run.rendered.treasury = await capture(page, '03-treasury', context);
    assert.deepEqual(run.browserErrors, []);
    assert.equal((await rpc('eth_getBlockByNumber', [`0x${BigInt(context.asOfBlock).toString(16)}`, false])).hash, context.asOfBlockHash);
    run.status = 'PASS'; report.status = 'PASS'; report.channels = { R: 'PASS', A: 'PASS', U: 'PASS', fullQaAcceptance: 'NOT_CLAIMED' };
  } catch (error) {
    if (run.replay?.status === 'RUNNING') run.replay.status = 'FAIL';
    run.status = 'FAIL'; run.error = error.stack; throw error;
  }
  finally {
    await browser?.close();
    await browserServer?.close();
    if (browserServer) run.ownedChrome.cleanup = { exitCode: browserServer.process().exitCode, signalCode: browserServer.process().signalCode };
    for (const server of servers.reverse()) { server.closeAllConnections(); await new Promise(done => server.close(done)); }
    await replayPool?.end();
    await pool?.end();
    await lifecycle.stopChildren();
    run.processes = children.map(({ label, child }) => ({ label, pid: child.pid, exitCode: child.exitCode, signalCode: child.signalCode }));
    for (const [label, log] of logs) for (const stream of ['stdout', 'stderr']) await writeFile(join(directory, `${label}.${stream}.log`), log[stream]);
    run.finishedAt = new Date().toISOString();
    const manifest = JSON.stringify(report.manifest, null, 2) + '\n'; run.manifestSha256 = digest(manifest);
    await writeFile(join(directory, 'manifest.json'), manifest);
  }
}
