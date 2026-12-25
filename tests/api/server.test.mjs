import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { AbiCoder, id, keccak256, toUtf8Bytes } from 'ethers';
import { createApiServer } from '../../indexer/api/server.ts';
import { responseValidator } from './contract.mjs';

const { Pool } = pg;
const secret = 'be05-local-test-secret-012345678901234567890123456789';
const chain = '31337';
const deploymentName = 'be05-http-integration';
const scopeParams = { chainId: chain, deploymentId: deploymentName };
const treasury = '0x1111111111111111111111111111111111111111';
const governor = '0x2222222222222222222222222222222222222222';
const timelock = '0x3333333333333333333333333333333333333333';
const bud = '0x4444444444444444444444444444444444444444';
const gov = '0x5555555555555555555555555555555555555555';
const zeroHash = `0x${'0'.repeat(64)}`;
const hash = (n) => `0x${BigInt(n).toString(16).padStart(64, '0')}`;
const recipient = (n) => `0x${BigInt(n).toString(16).padStart(40, '0')}`;
const largeWeight = '12345678901234567890123456789012345678901234567890';
const largeAmount = '1000000000000000000000000000000000000000000000000000000000000';
let pool;
let server;
let base;
let deploymentId;
let snapshotRevision;
let oldProposalCursor;
let proposalIds = [];
let businessBefore;
let validateResponse;
const coder = AbiCoder.defaultAbiCoder();

function databaseUrl() {
  assert.equal(process.env.BE05_TEST_ISOLATED, '1', 'Set BE05_TEST_ISOLATED=1 for a new disposable database only.');
  let url;
  try { url = new URL(process.env.BE05_TEST_DATABASE_URL); } catch { throw new Error('BE05_TEST_DATABASE_URL must be an explicit isolated PostgreSQL URL.'); }
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['127.0.0.1', '[::1]'].includes(url.hostname), 'PostgreSQL must be loopback.');
  assert.match(url.pathname, /^\/tv4_be05_[a-z0-9_]+$/, 'Database must be a newly created tv4_be05_* database.');
  assert.ok(url.username && !url.search && !url.hash);
  return url.href;
}

async function rawEvent({ role, address, txIndex, logIndex, eventName, payload = {}, status = 'decoded', topics = [zeroHash], data = '0x' }) {
  const result = await pool.query(`INSERT INTO raw_events
      (deployment_id,chain_id,contract_role,contract_address,block_number,block_hash,transaction_hash,transaction_index,log_index,
       topics,data,removed,event_name,decoded_payload,rpc_log,decode_status,decode_error_code)
      VALUES ($1,$2,$3,$4,3,$5,$6,$7,$8,$9::evm_hash32[],$10,false,$11,$12::jsonb,'{}'::jsonb,$13,$14)
    RETURNING raw_event_id::text`, [deploymentId, chain, role, address, hash(3), hash(10_000 + txIndex), String(txIndex), String(logIndex),
    topics, data, status === 'decoded' ? eventName : null, status === 'decoded' ? JSON.stringify(payload) : null,
    status, status === 'unknown_topic' ? 'UNKNOWN_TOPIC' : null]);
  return result.rows[0].raw_event_id;
}

async function seed() {
  const dbName = (await pool.query('SELECT current_database() AS name')).rows[0].name;
  assert.match(dbName, /^tv4_be05_[a-z0-9_]+$/);
  const owner = await pool.query(`SELECT pg_get_userbyid(datdba)=current_user AS owned FROM pg_database WHERE datname=current_database()`);
  assert.equal(owner.rows[0].owned, true, 'Test database must be owned by the connecting role.');
  const objects = await pool.query(`SELECT
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public')::int AS relations,
    (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public')::int AS types`);
  assert.deepEqual(objects.rows[0], { relations: 0, types: 0 }, 'Refusing a nonempty database.');
  for (const migration of ['001_initial.sql', '002_be03.sql', '003_be04.sql', '004_be05_api.sql', '005_be07.sql']) {
    await pool.query(await readFile(new URL(`../../database/migrations/${migration}`, import.meta.url), 'utf8'));
  }
  const governance = { proposalThreshold: '50000000000000000000', govSupply: '1000000000000000000000',
    quorumNumerator: '20', quorumDenominator: '100', votingDelay: '60', votingPeriod: '300', minDelay: '120', clockMode: 'mode=timestamp' };
  const dep = await pool.query(`INSERT INTO deployments(chain_id,deployment_name,deployment_block,abi_version,governance_config,confirmation_depth)
      VALUES ($1,$2,1,'be05-test-v1',$3::jsonb,0) RETURNING deployment_id::text,snapshot_revision::text`,
    [chain, deploymentName, JSON.stringify(governance)]);
  deploymentId = dep.rows[0].deployment_id;
  snapshotRevision = dep.rows[0].snapshot_revision;
  await pool.query(`UPDATE deployments SET indexer_state=jsonb_build_object('phase','ready','lastCheckedAt',clock_timestamp(),'head','3','confirmed','3') WHERE deployment_id=$1`,[deploymentId]);
  const contracts = [
    ['governor', governor, 'oz-5.4.0-governor'], ['timelock', timelock, 'oz-5.4.0-timelock'],
    ['treasury', treasury, 'sc01-itreasury-v1'], ['budget_token', bud, 'oz-5.4.0-erc20'],
    ['governance_token', gov, 'sc02-governance-token-v1'],
  ];
  for (const [role, address, abi] of contracts) await pool.query(`INSERT INTO deployment_contracts
      (deployment_id,chain_id,contract_role,contract_address,deployment_block,abi_version) VALUES ($1,$2,$3,$4,1,$5)`,
    [deploymentId, chain, role, address, abi]);
  for (let n = 1; n <= 3; n++) await pool.query(`INSERT INTO indexed_blocks
      (deployment_id,block_number,block_hash,parent_hash,block_timestamp) VALUES ($1,$2,$3,$4,$5)`,
    [deploymentId, String(n), hash(n), hash(n - 1), String(1098 + n)]);

  for (let i = 1; i <= 45; i++) {
    const txIndex = i;
    const description = i === 1 ? '  {"version":1,"title":"<script>✓ </script>","body":"body  text"} \n' :
      `{"version":1,"title":"Proposal ${i}","body":"Synthetic proposal body ${i}."}`;
    const descriptionHash = keccak256(toUtf8Bytes(description));
    const proposalId = BigInt(keccak256(coder.encode(['address[]','uint256[]','bytes[]','bytes32'],
      [[treasury], ['0'], ['0x1234'], descriptionHash]))).toString();
    proposalIds.push(proposalId);
    const created = await rawEvent({ role: 'governor', address: governor, txIndex, logIndex: i,
      eventName: 'ProposalCreated', payload: { proposalId: String(i) } });
    await pool.query(`INSERT INTO proposals
        (deployment_id,proposal_id,request_id,proposer,treasury_address,recipient,amount,description_bytes,description,description_hash,
         targets,native_values,calldatas,snapshot,deadline,created_event_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,ARRAY[$5::evm_address],ARRAY[0::numeric]::evm_uint256[],ARRAY['0x1234'::evm_hex_data],$11,$12,$13)`,
    [deploymentId, proposalId, zeroHash, recipient(100 + i), treasury, recipient(500 + i), largeAmount,
      Buffer.from(description), description, descriptionHash, i === 1 ? '1100' : '1101', '1400', created]);
    const state = i === 1 ? 'Active' : 'Pending';
    await pool.query(`INSERT INTO proposal_states(deployment_id,proposal_id,state,against_votes,for_votes,abstain_votes,quorum,operation_status)
      VALUES ($1,$2,$3,0,$4,0,$5,NULL)`, [deploymentId, proposalId, state, i === 1 ? largeWeight : '0', i === 1 ? '100000000000000000' : null]);
  }
  const voteEvent = await rawEvent({ role: 'governor', address: governor, txIndex: 1000, logIndex: 1000,
    eventName: 'VoteCastWithParams', payload: { proposalId: '1', support: '1' } });
  await pool.query(`INSERT INTO votes(deployment_id,proposal_id,voter,support,weight,reason,params,source_event_id)
    VALUES ($1,$2,$3,1,$4,$5,'0x1234',$6)`, [deploymentId, proposalIds[0], recipient(900), largeWeight, 'lý do nguyên văn', voteEvent]);
  for (const [i, support, weight] of [[1, 0, '7'], [2, 2, '13']]) {
    const eventId = await rawEvent({ role: 'governor', address: governor, txIndex: 1000 + i, logIndex: 1000 + i,
      eventName: 'VoteCast', payload: { proposalId: proposalIds[0], support: String(support) } });
    await pool.query(`INSERT INTO votes(deployment_id,proposal_id,voter,support,weight,reason,params,source_event_id)
      VALUES ($1,$2,$3,$4,$5,'','0x',$6)`, [deploymentId, proposalIds[0], recipient(900 + i), support, weight, eventId]);
  }
  await pool.query('UPDATE proposal_states SET against_votes=7,abstain_votes=13 WHERE deployment_id=$1 AND proposal_id=$2',
    [deploymentId, proposalIds[0]]);

  const transfers = [
    { from: recipient(700), to: treasury, amount: '1000000000000000000000' },
    { from: treasury, to: recipient(701), amount: '100000000000000000000' },
    { from: treasury, to: treasury, amount: '200000000000000000000' },
    { from: recipient(702), to: treasury, amount: '0' },
  ];
  for (let i = 0; i < transfers.length; i++) {
    const item = transfers[i];
    const eventId = await rawEvent({ role: 'budget_token', address: bud, txIndex: 3000 + i, logIndex: 3000 + i,
      eventName: 'Transfer', payload: { from: item.from, to: item.to, value: item.amount } });
    await pool.query(`INSERT INTO transfers(transfer_id,deployment_id,token_address,treasury_address,from_address,to_address,amount,source_event_id)
      OVERRIDING SYSTEM VALUE VALUES ($1,$2,$3,$4,$5,$6,$7,$1)`, [eventId, deploymentId, bud, treasury, item.from, item.to, item.amount]);
  }
  const unrelatedEvent = await rawEvent({ role: 'budget_token', address: bud, txIndex: 3999, logIndex: 3999,
    eventName: 'Transfer', payload: { from: recipient(777), to: recipient(778), value: largeAmount } });
  assert.ok(unrelatedEvent, 'Raw ingestion may retain a BUD transfer unrelated to Treasury without projecting it as treasury flow.');
  const roleGranted = id('RoleGranted(bytes32,address,address)');
  await rawEvent({ role: 'treasury', address: treasury, txIndex: 4000, logIndex: 4000, eventName: null,
    status: 'unknown_topic', topics: [roleGranted, hash(77), hash(88), hash(99)], data: '0x' });

  const scopeHash = hash(333);
  await pool.query(`INSERT INTO checkpoints(deployment_id,block_number,block_hash,observed_head_block,confirmation_depth,source_scope,sync_status)
    VALUES ($1,3,$2,3,0,$3,'ready')`, [deploymentId, hash(3), scopeHash]);
  await pool.query(`INSERT INTO projection_checkpoints(deployment_id,block_number,block_hash,source_scope,snapshot_revision,ignored_ancillary_events)
    VALUES ($1,3,$2,$3,$4,1)`, [deploymentId, hash(3), scopeHash, snapshotRevision]);
}

function apiUrl(path, params = {}) {
  const search = new URLSearchParams({ ...scopeParams, ...params });
  return `${base}${path}?${search}`;
}
async function get(path, params = {}) {
  const url = new URL(apiUrl(path, params));
  const response = await fetch(url);
  const body = await response.json();
  const contractPath = url.pathname.replace(/^\/api\/proposals\/[^/]+/, '/api/proposals/{id}');
  validateResponse(contractPath, response.status, body);
  return { status: response.status, body };
}

before(async () => {
  pool = new Pool({ connectionString: databaseUrl(), max: 10, connectionTimeoutMillis: 2000,
    statement_timeout: 5000, query_timeout: 6000, application_name: 'be05-http-test' });
  await seed();
  businessBefore = {};
  for (const table of ['deployment_contracts','indexed_blocks','raw_events','proposals','proposal_states','votes','operations','transfers','disbursements','checkpoints','projection_checkpoints'])
    businessBefore[table] = (await pool.query(`SELECT to_jsonb(t) AS row FROM ${table} t WHERE deployment_id=$1 ORDER BY to_jsonb(t)::text`, [deploymentId])).rows;
  server = createApiServer({ pool, cursorSecret: secret, snapshotTtlSeconds: 900 });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
  const contract = await fetch(new URL('/openapi.json', base));
  assert.equal(contract.status, 200);
  validateResponse = await responseValidator(await contract.json());
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await pool?.end();
});

test('six endpoints, exact data types, validation, and financial semantics', async () => {
  const health = await get('/health');
  assert.equal(health.status, 200, JSON.stringify(health.body));
  assert.equal(health.body.data.database, 'up');
  assert.equal(health.body.data.publication, 'ready');
  assert.equal(health.body.data.rawDecodeComplete, false);
  assert.equal(health.body.data.rawDecodeIssues.unknownTopics, 1);
  assert.equal(health.body.data.ignoredAncillaryEvents, 1);

  const summary = await get('/summary');
  assert.equal(summary.status, 200, JSON.stringify(summary.body));
  assert.equal(summary.body.context.dataKind, 'chain');
  assert.equal(summary.body.context.asOfBlock, '3');
  assert.match(summary.body.context.sync.lagSeconds, /^(0|[1-9][0-9]*)$/, 'Freshness is a nonnegative decimal-string measurement.');
  assert.equal(summary.body.data.treasury.totalIn, '1000000000000000000000');
  assert.equal(summary.body.data.treasury.totalOut, '100000000000000000000');
  assert.equal(summary.body.data.treasury.balance, '900000000000000000000');
  assert.equal(summary.body.data.proposalCounts.total, 45);
  assert.equal(summary.body.data.recentActivity.length, 4);
  assert.equal(summary.body.data.recentActivity.find((x) => x.direction === 'self').amount, '200000000000000000000');

  const detail = await get(`/proposals/${proposalIds[0]}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.amount, largeAmount);
  assert.equal(detail.body.data.description, '  {"version":1,"title":"<script>✓ </script>","body":"body  text"} \n');
  assert.equal(detail.body.data.descriptionHash, keccak256(toUtf8Bytes(detail.body.data.description)));
  assert.equal(detail.body.data.title, '<script>✓ </script>');
  assert.equal(detail.body.data.votes.for, largeWeight);
  assert.equal(detail.body.data.votes.quorum, '100000000000000000');
  assert.equal((await get(`/proposals/${proposalIds[1]}`)).body.data.votes.quorum, null);

  const votePages = [await get(`/proposals/${proposalIds[0]}/votes`, { limit: '1' })];
  while (votePages.at(-1).body.pagination.nextCursor)
    votePages.push(await get(`/proposals/${proposalIds[0]}/votes`, { limit: '1', cursor: votePages.at(-1).body.pagination.nextCursor }));
  assert.ok(votePages.every((x) => x.status === 200));
  const allVotes = votePages.flatMap((x) => x.body.data);
  assert.equal(allVotes.length, 3);
  assert.ok(allVotes.every((x) => x.proposalId === proposalIds[0]));
  assert.equal(new Set(allVotes.map((x) => x.voter)).size, 3);
  assert.ok(votePages.every((x) => x.body.pagination.totalCount === 3));
  const summed = [0n, 0n, 0n];
  for (const vote of allVotes) summed[vote.support] += BigInt(vote.weight);
  assert.deepEqual(summed.map(String), [detail.body.data.votes.against, detail.body.data.votes.for, detail.body.data.votes.abstain]);
  assert.ok(allVotes.some((x) => x.weight === largeWeight && x.reason === 'lý do nguyên văn'));
  assert.ok(allVotes.every((x) => x.params === undefined));
  assert.equal((await get(`/proposals/${proposalIds[1]}/votes`, { limit: '1', cursor: votePages[0].body.pagination.nextCursor })).body.error.code,
    'CURSOR_CONTEXT_MISMATCH');
  const storedParams = await pool.query('SELECT params::text FROM votes WHERE deployment_id=$1 AND proposal_id=$2 AND voter=$3',
    [deploymentId, proposalIds[0], recipient(900)]);
  assert.equal(storedParams.rows[0].params, '0x1234', 'VoteCastWithParams remains available in PostgreSQL.');
  const noVotes = await get(`/proposals/${proposalIds[1]}/votes`);
  assert.equal(noVotes.status, 200);
  assert.deepEqual(noVotes.body.data, []);
  const transfers = await get('/treasury/transfers');
  assert.equal(transfers.status, 200);
  assert.equal(transfers.body.pagination.totalCount, 4);
  assert.ok(transfers.body.data.every((x) => x.from === treasury || x.to === treasury), 'Transfers unrelated to Treasury must not be published.');
  assert.ok(transfers.body.data.some((x) => x.amount === '0'));
  assert.ok(transfers.body.data.every((x) => x.proposalId === null && x.requestId === null));
  const out = await get('/treasury/transfers', { direction: 'out' });
  assert.equal(out.body.pagination.totalCount, 1);
  assert.equal(out.body.data[0].amount, '100000000000000000000');
  const transferPage1 = await get('/treasury/transfers', { limit: '2' });
  const transferPage2 = await get('/treasury/transfers', { limit: '2', cursor: transferPage1.body.pagination.nextCursor });
  assert.equal(transferPage1.body.pagination.totalCount, 4);
  assert.equal(transferPage2.body.pagination.totalCount, 4);
  assert.equal(transferPage1.body.data.length + transferPage2.body.data.length, 4);

  const malformed = await get('/proposals/01');
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.error.code, 'INVALID_PROPOSAL_ID');
  const overflow = await get('/proposals/115792089237316195423570985008687907853269984665640564039457584007913129639936');
  assert.equal(overflow.status, 400);
  const absent = await get('/proposals/999');
  assert.equal(absent.status, 404);
  assert.equal(absent.body.error.code, 'PROPOSAL_NOT_FOUND');
  assert.equal((await get('/proposals/999/votes')).status, 404);
  const emptyList = await get('/proposals', { proposalId: '999' });
  assert.equal(emptyList.status, 200);
  assert.deepEqual(emptyList.body.data, []);
  assert.equal(emptyList.body.pagination.totalCount, 0);
  assert.equal((await get('/proposals?state=Failed')).body.error.code, 'INVALID_ARGUMENT');
  assert.equal((await get('/proposals?state=')).body.error.code, 'INVALID_ARGUMENT');
  assert.equal((await get('/summary?chainId=31337&chainId=31337&deploymentId=be05-http-integration')).status, 400);
  assert.equal((await get('/summary', { unsupported: '1' })).status, 400);
  await pool.query("UPDATE deployment_contracts SET abi_version='unverified' WHERE deployment_id=$1 AND contract_role='governance_token'", [deploymentId]);
  const metadataHealth = await get('/health');
  assert.equal(metadataHealth.status, 503);
  assert.equal(metadataHealth.body.data.database, 'up');
  assert.equal(metadataHealth.body.data.publication, 'not_ready');
  const metadataSummary = await get('/summary');
  assert.equal(metadataSummary.status, 503);
  assert.equal(metadataSummary.body.error.code, 'DATA_NOT_READY');
  await pool.query("UPDATE deployment_contracts SET abi_version='sc02-governance-token-v1' WHERE deployment_id=$1 AND contract_role='governance_token'", [deploymentId]);
  await pool.query("UPDATE deployment_contracts SET deployment_block=4 WHERE deployment_id=$1 AND contract_role='governance_token'", [deploymentId]);
  const futureMetadataHealth = await get('/health');
  assert.equal(futureMetadataHealth.status, 503);
  assert.equal(futureMetadataHealth.body.data.publication, 'not_ready');
  assert.equal((await get('/summary')).body.error.code, 'DATA_NOT_READY');
  await pool.query("UPDATE deployment_contracts SET deployment_block=1 WHERE deployment_id=$1 AND contract_role='governance_token'", [deploymentId]);
  for (const [table, expected] of Object.entries(businessBefore)) {
    const actual = (await pool.query(`SELECT to_jsonb(t) AS row FROM ${table} t WHERE deployment_id=$1 ORDER BY to_jsonb(t)::text`, [deploymentId])).rows;
    assert.deepEqual(actual, expected, `GET requests must not modify BE02–BE04 table ${table}.`);
  }
});

test('verified heartbeat crosses the stale boundary and recovers without changing fixed-H data or cursors', async (t) => {
  const original = (await pool.query('SELECT updated_at::text FROM checkpoints WHERE deployment_id=$1', [deploymentId])).rows[0].updated_at;
  const state = (await pool.query('SELECT indexer_state FROM deployments WHERE deployment_id=$1', [deploymentId])).rows[0].indexer_state;
  const now = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now });
  try {
    await pool.query(`UPDATE deployments SET indexer_state=jsonb_set(indexer_state,'{lastCheckedAt}',
      to_jsonb(to_timestamp($2::numeric/1000)),true) WHERE deployment_id=$1`, [deploymentId, String(now)]);
    const summary = await get('/summary');
    const first = await get('/proposals', { limit: '20' });
    assert.equal(summary.body.context.sync.status, 'synced');
    assert.equal(summary.body.context.sync.lagSeconds, '0');
    t.mock.timers.tick(30_000);
    const boundary = await get('/health');
    assert.equal(boundary.body.context.sync.status, 'synced');
    assert.equal(boundary.body.context.sync.lagSeconds, '30');
    t.mock.timers.tick(1);
    const stale = await get('/health');
    assert.equal(stale.status, 200, 'Paused verified data remains readable, with an explicit warning.');
    assert.equal(stale.body.context.sync.status, 'lagging');
    assert.equal(stale.body.data.indexer, 'lagging');
    assert.equal(stale.body.data.status, 'degraded');
    assert.equal(stale.body.context.sync.lagBlocks, '0');
    t.mock.timers.tick(999);
    const pinned = await get('/summary', { asOfBlock: '3', asOfBlockHash: hash(3) });
    assert.equal(pinned.body.context.sync.status, 'lagging');
    assert.equal(pinned.body.context.sync.lagSeconds, '31');
    assert.deepEqual(pinned.body.data, summary.body.data);
    const next = await get('/proposals', { limit: '20', cursor: first.body.pagination.nextCursor });
    assert.equal(next.status, 200);
    assert.equal(next.body.context.asOfBlock, '3');
    assert.equal(next.body.context.sync.status, 'lagging');
    assert.equal(next.body.data.length, 20);
    await pool.query(`UPDATE deployments SET indexer_state=jsonb_set(indexer_state,'{lastCheckedAt}',
      to_jsonb(to_timestamp($2::numeric/1000)),true) WHERE deployment_id=$1`, [deploymentId, String(Date.now())]);
    const recovered = await get('/health');
    assert.equal(recovered.body.context.sync.status, 'synced');
    assert.equal(recovered.body.data.indexer, 'synced');
    assert.equal(recovered.body.context.sync.lagSeconds, '0');

    // A stale SQL checkpoint timestamp is not a successful RPC observation.
    await pool.query("UPDATE checkpoints SET updated_at=clock_timestamp()-interval '1 day' WHERE deployment_id=$1", [deploymentId]);
    const independent = await get('/health');
    assert.equal(independent.body.context.sync.status, 'synced');
    assert.equal(independent.body.context.sync.lagSeconds, '0');
  } finally {
    t.mock.timers.reset();
    await pool.query('UPDATE checkpoints SET observed_head_block=3,updated_at=$2::timestamptz WHERE deployment_id=$1', [deploymentId, original]);
    await pool.query('UPDATE deployments SET indexer_state=$2::jsonb WHERE deployment_id=$1', [deploymentId, JSON.stringify(state)]);
  }
});

test('BE07 requires an RPC verification timestamp, not a fresh checkpoint', async () => {
  const original = (await pool.query('SELECT indexer_state,updated_at FROM deployments JOIN checkpoints USING (deployment_id) WHERE deployment_id=$1',
    [deploymentId])).rows[0];
  try {
    await pool.query("UPDATE checkpoints SET updated_at=clock_timestamp()-interval '31 seconds' WHERE deployment_id=$1", [deploymentId]);
    await pool.query(`UPDATE deployments SET indexer_state=indexer_state || jsonb_build_object('lastCheckedAt',clock_timestamp())
      WHERE deployment_id=$1`, [deploymentId]);
    const verified = await get('/health');
    assert.equal(verified.status, 200);
    assert.equal(verified.body.context.sync.status, 'synced');
    assert.ok(BigInt(verified.body.context.sync.lagSeconds) < 30n);
    await pool.query(`UPDATE deployments SET indexer_state=indexer_state || '{"lastCheckedAt":null}'::jsonb WHERE deployment_id=$1`,
      [deploymentId]);
    await pool.query('UPDATE checkpoints SET updated_at=clock_timestamp() WHERE deployment_id=$1', [deploymentId]);
    const unverified = await get('/health');
    assert.equal(unverified.status, 200);
    assert.equal(unverified.body.data.status, 'degraded');
    assert.equal(unverified.body.context.sync.status, 'lagging');
    assert.equal(unverified.body.context.sync.lagSeconds, null);
    assert.equal(unverified.body.context.sync.lastRpcCheckAt, null);
  } finally {
    await pool.query('UPDATE deployments SET indexer_state=$2::jsonb WHERE deployment_id=$1', [deploymentId, JSON.stringify(original.indexer_state)]);
    await pool.query('UPDATE checkpoints SET updated_at=$2 WHERE deployment_id=$1', [deploymentId, original.updated_at]);
  }
});

test('numeric keyset pages are complete, filters bind cursors, and old H survives publication progress', async () => {
  const first = await get('/proposals', { limit: '20' });
  assert.equal(first.status, 200);
  assert.equal(first.body.pagination.totalCount, 45);
  assert.equal(first.body.data.length, 20);
  assert.ok(first.body.pagination.nextCursor);
  oldProposalCursor = first.body.pagination.nextCursor;
  const firstIds = first.body.data.map((x) => x.proposalId);
  assert.equal(new Set(firstIds).size, 20);
  assert.deepEqual(firstIds, proposalIds.slice().reverse().slice(0, 20));
  const [cursorPayload, cursorSignature] = first.body.pagination.nextCursor.split('.');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  // SHA256's 43rd base64url character has two unused bits. An alias decodes to
  // identical signature bytes, but must not bypass the canonical cursor boundary.
  const aliasSignature = cursorSignature.slice(0, -1) + alphabet[alphabet.indexOf(cursorSignature.at(-1)) ^ 1];
  assert.deepEqual(Buffer.from(aliasSignature, 'base64url'), Buffer.from(cursorSignature, 'base64url'));
  const alias = await get('/proposals', { limit: '20', cursor: `${cursorPayload}.${aliasSignature}` });
  assert.equal(alias.status, 400);
  assert.equal(alias.body.error.code, 'INVALID_CURSOR');
  const changedSignature = (cursorSignature.startsWith('A') ? 'B' : 'A') + cursorSignature.slice(1);
  assert.equal((await get('/proposals', { limit: '20', cursor: `${cursorPayload}.${changedSignature}` })).body.error.code, 'INVALID_CURSOR');
  assert.equal((await get('/proposals', { limit: '10', cursor: first.body.pagination.nextCursor })).body.error.code, 'CURSOR_CONTEXT_MISMATCH');
  assert.equal((await get('/proposals', { state: 'Pending', limit: '20', cursor: first.body.pagination.nextCursor })).body.error.code, 'CURSOR_CONTEXT_MISMATCH');
  assert.equal((await get('/treasury/transfers', { limit: '20', cursor: first.body.pagination.nextCursor })).body.error.code, 'CURSOR_CONTEXT_MISMATCH');
  const wrongScope = await fetch(`${base}/proposals?${new URLSearchParams({ chainId: '31337', deploymentId: 'other', limit: '20', cursor: first.body.pagination.nextCursor })}`);
  assert.equal((await wrongScope.json()).error.code, 'CURSOR_CONTEXT_MISMATCH');

  const pending1 = await get('/proposals', { state: 'Pending', limit: '20' });
  assert.equal(pending1.body.pagination.totalCount, 44);
  assert.equal(pending1.body.data.length, 20);
  const pending2 = await get('/proposals', { state: 'Pending', limit: '20', cursor: pending1.body.pagination.nextCursor });
  assert.equal(pending2.body.data.length, 20);
  assert.equal(pending2.body.pagination.totalCount, 44);

  const h3 = hash(3);
  await pool.query('INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp) VALUES ($1,4,$2,$3,1102)', [deploymentId, hash(4), hash(3)]);
  await pool.query(`UPDATE checkpoints SET block_number=4,block_hash=$2,observed_head_block=4,updated_at=clock_timestamp() WHERE deployment_id=$1`, [deploymentId, hash(4)]);
  const rawAhead = await get('/summary');
  assert.equal(rawAhead.body.context.asOfBlock, '3');
  assert.equal(rawAhead.body.context.asOfBlockHash, h3);
  assert.equal(rawAhead.body.context.sync.indexedBlock, '4');
  const lagging = await get('/health');
  assert.equal(lagging.status, 200);
  assert.equal(lagging.body.data.status, 'degraded');
  assert.equal(lagging.body.data.indexer, 'lagging');
  assert.equal(lagging.body.data.projectionStatus, 'lagging');
  assert.equal(lagging.body.data.projectionLagBlocks, '1');

  await pool.query(`UPDATE projection_checkpoints SET block_number=4,block_hash=$2 WHERE deployment_id=$1`, [deploymentId, hash(4)]);

  const secondCursor = first.body.pagination.nextCursor;
  const page2 = await get('/proposals', { limit: '20', cursor: secondCursor });
  assert.equal(page2.status, 200, JSON.stringify(page2.body));
  assert.equal(page2.body.context.asOfBlock, '3');
  assert.equal(page2.body.data.length, 20);
  assert.deepEqual(page2.body.data.map((x) => x.proposalId), proposalIds.slice().reverse().slice(20, 40));
  const page3 = await get('/proposals', { limit: '20', cursor: page2.body.pagination.nextCursor });
  assert.equal(page3.body.data.length, 5);
  assert.equal(page3.body.pagination.nextCursor, null);
  const allIds = [...firstIds, ...page2.body.data.map((x) => x.proposalId), ...page3.body.data.map((x) => x.proposalId)];
  assert.equal(new Set(allIds).size, 45);
  assert.equal(page2.body.pagination.totalCount, 45);

  const writer = await pool.connect();
  await writer.query('BEGIN');
  try {
    await writer.query('INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp) VALUES ($1,5,$2,$3,1103)', [deploymentId, hash(5), hash(4)]);
    await writer.query(`UPDATE checkpoints SET block_number=5,block_hash=$2,observed_head_block=5,updated_at=clock_timestamp() WHERE deployment_id=$1`, [deploymentId, hash(5)]);
    await writer.query(`UPDATE proposal_states SET state='Canceled' WHERE deployment_id=$1 AND proposal_id=$2`, [deploymentId, proposalIds[44]]);
    await writer.query(`UPDATE projection_checkpoints SET block_number=5,block_hash=$2 WHERE deployment_id=$1`, [deploymentId, hash(5)]);
    const concurrentRead = await get('/summary');
    assert.equal(concurrentRead.status, 200);
    assert.equal(concurrentRead.body.context.asOfBlock, '4');
    assert.equal(concurrentRead.body.data.proposalCounts.byState.Pending, 44);
  } finally { await writer.query('COMMIT'); writer.release(); }
  const latest = await get('/summary');
  assert.equal(latest.body.context.asOfBlock, '5');
  assert.equal(latest.body.data.proposalCounts.byState.Canceled, 1);
  const oldPage = await get('/proposals', { limit: '20', cursor: secondCursor });
  assert.equal(oldPage.status, 200);
  assert.equal(oldPage.body.context.asOfBlock, '3');
  assert.equal(oldPage.body.data.length, 20);
  const pinned = await get('/summary', { asOfBlock: '3', asOfBlockHash: h3 });
  assert.equal(pinned.body.context.asOfBlock, '3');

  await pool.query('DELETE FROM api_read_snapshots WHERE deployment_id=$1 AND block_number=5', [deploymentId]);
  const futureEvent = await rawEvent({ role: 'budget_token', address: bud, txIndex: 5000, logIndex: 5000,
    eventName: 'Transfer', payload: { from: recipient(777), to: treasury, value: largeAmount } });
  try {
    await pool.query('INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp) VALUES ($1,6,$2,$3,1104)',
      [deploymentId, hash(6), hash(5)]);
    await pool.query('UPDATE raw_events SET block_number=6,block_hash=$2 WHERE deployment_id=$1 AND raw_event_id=$3',
      [deploymentId, hash(6), futureEvent]);
    await pool.query(`INSERT INTO transfers(transfer_id,deployment_id,token_address,treasury_address,from_address,to_address,amount,source_event_id)
      OVERRIDING SYSTEM VALUE VALUES ($1,$2,$3,$4,$5,$6,$7,$1)`,
      [futureEvent, deploymentId, bud, treasury, recipient(777), treasury, largeAmount]);
    const futureProjectionRow = await get('/summary');
    assert.equal(futureProjectionRow.status, 503);
    assert.equal(futureProjectionRow.body.error.code, 'DATA_NOT_READY');
    assert.equal(futureProjectionRow.body.error.details.reason, 'PROJECTION_AFTER_H');
  } finally {
    await pool.query('DELETE FROM transfers WHERE deployment_id=$1 AND source_event_id=$2', [deploymentId, futureEvent]);
    await pool.query('DELETE FROM raw_events WHERE deployment_id=$1 AND raw_event_id=$2', [deploymentId, futureEvent]);
    await pool.query('DELETE FROM indexed_blocks WHERE deployment_id=$1 AND block_number=6', [deploymentId]);
  }
});

test('readers blocked behind the cleanup of an expired snapshot are served, not refused', async () => {
  assert.equal((await get('/summary')).status, 200);
  await pool.query('UPDATE api_read_snapshots SET expires_at=clock_timestamp() WHERE deployment_id=$1 AND block_number=5', [deploymentId]);
  const paths = ['/summary', '/proposals', '/treasury/transfers'];
  const cleaner = await pool.connect();
  try {
    await cleaner.query('BEGIN');
    assert.equal((await cleaner.query('DELETE FROM api_read_snapshots WHERE expires_at<=clock_timestamp()')).rowCount, 1);
    const readers = Promise.all(paths.map((path) => get(path)));
    let blocked = 0;
    for (let attempt = 0; attempt < 200 && blocked < paths.length; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      blocked = (await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'`)).rows[0].n;
    }
    assert.equal(blocked, paths.length);
    await cleaner.query('COMMIT');
    for (const reader of await readers) {
      assert.equal(reader.status, 200, JSON.stringify(reader.body));
      assert.equal(reader.body.context.asOfBlock, '5');
    }
  } finally { cleaner.release(); }
});

test('a snapshot conflict that never clears ends in DATA_NOT_READY', async () => {
  await pool.query(`CREATE FUNCTION always_conflict() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'conflict' USING ERRCODE='40001'; END $$`);
  try {
    await pool.query('CREATE TRIGGER always_conflict BEFORE DELETE ON api_read_snapshots FOR EACH STATEMENT EXECUTE FUNCTION always_conflict()');
    const refused = await get('/summary');
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error.code, 'DATA_NOT_READY');
  } finally { await pool.query('DROP FUNCTION always_conflict() CASCADE'); }
  assert.equal((await get('/summary')).status, 200);
});

test('BE07 gates every data endpoint and cached cursor in recovering/replaying/rebuild_required phases',async()=>{
  const initial=await get('/proposals',{limit:'1'});assert.equal(initial.status,200);
  const cursor=initial.body.pagination.nextCursor;assert.ok(cursor);
  const saved=(await pool.query('SELECT indexer_state FROM deployments WHERE deployment_id=$1',[deploymentId])).rows[0].indexer_state;
  try{
    for(const phase of ['recovering','replaying','rebuild_required']){
      await pool.query(`UPDATE deployments SET indexer_state=indexer_state || jsonb_build_object('phase',$2::text) WHERE deployment_id=$1`,[deploymentId,phase]);
      for(const path of ['/summary','/proposals',`/proposals/${proposalIds[0]}`,`/proposals/${proposalIds[0]}/votes`,'/treasury/transfers']){
        const denied=await get(path);assert.equal(denied.status,503,`${phase} ${path}`);assert.equal(denied.body.error.code,'DATA_NOT_READY');
      }
      const cached=await get('/proposals',{limit:'1',cursor});assert.equal(cached.status,409);assert.equal(cached.body.error.code,'SNAPSHOT_INVALIDATED');
      const health=await get('/health');assert.equal(health.status,503);assert.equal(health.body.data.recoveryStatus,phase);
    }
  }finally{await pool.query('UPDATE deployments SET indexer_state=$2::jsonb WHERE deployment_id=$1',[deploymentId,JSON.stringify(saved)]);}
});

test('filter totals, snapshot errors, unavailable publication, rebuild health, and database failure', async () => {
  const active = await get('/proposals', { state: 'Active', proposalId: proposalIds[0] });
  assert.equal(active.status, 200);
  assert.equal(active.body.pagination.totalCount, 1);
  const future = await get('/summary', { asOfBlock: '6', asOfBlockHash: hash(6) });
  assert.equal(future.status, 503);
  assert.equal(future.body.error.code, 'DATA_NOT_READY');
  const wrongCurrentHash = await get('/summary', { asOfBlock: '5', asOfBlockHash: hash(99) });
  assert.equal(wrongCurrentHash.status, 409, JSON.stringify(wrongCurrentHash.body));
  assert.equal(wrongCurrentHash.body.error.code, 'SNAPSHOT_INVALIDATED');
  const missingHistory = await get('/summary', { asOfBlock: '2', asOfBlockHash: hash(2) });
  assert.equal(missingHistory.status, 409);
  assert.equal(missingHistory.body.error.code, 'SNAPSHOT_UNAVAILABLE');
  const reorgedHistory = await get('/summary', { asOfBlock: '2', asOfBlockHash: hash(99) });
  assert.equal(reorgedHistory.status, 409);
  assert.equal(reorgedHistory.body.error.code, 'SNAPSHOT_INVALIDATED');
  const newRevision = (await pool.query('UPDATE deployments SET snapshot_revision=gen_random_uuid() WHERE deployment_id=$1 RETURNING snapshot_revision::text', [deploymentId])).rows[0].snapshot_revision;
  await pool.query('UPDATE projection_checkpoints SET snapshot_revision=$2 WHERE deployment_id=$1', [deploymentId, newRevision]);
  const invalidated = await get('/proposals', { limit: '20', cursor: oldProposalCursor });
  assert.equal(invalidated.status, 409);
  assert.equal(invalidated.body.error.code, 'SNAPSHOT_INVALIDATED');
  const h = await pool.query(`SELECT block_number::text,block_hash,observed_head_block::text FROM checkpoints WHERE deployment_id=$1`, [deploymentId]);
  await pool.query(`UPDATE checkpoints SET sync_status='rebuild_required' WHERE deployment_id=$1`, [deploymentId]);
  const rebuild = await get('/health');
  assert.equal(rebuild.status, 503);
  assert.equal(rebuild.body.data.publication, 'not_ready');
  await pool.query(`UPDATE checkpoints SET sync_status='ready' WHERE deployment_id=$1`, [deploymentId]);
  assert.equal((await get('/health')).status, 200);

  const unavailablePool = new Pool({ host: '127.0.0.1', port: 1, user: 'be05', database: 'missing', connectionTimeoutMillis: 300, max: 1 });
  const unavailableServer = createApiServer({ pool: unavailablePool, cursorSecret: secret });
  await new Promise((resolve, reject) => { unavailableServer.once('error', reject); unavailableServer.listen(0, '127.0.0.1', resolve); });
  const down = await fetch(`http://127.0.0.1:${unavailableServer.address().port}/api/health?${new URLSearchParams(scopeParams)}`);
  assert.equal(down.status, 503);
  assert.equal((await down.json()).data.database, 'down');
  await new Promise((resolve) => unavailableServer.close(resolve));
  await unavailablePool.end();

  const canonicalCursor = await get('/proposals', { limit: '20' });
  assert.equal(canonicalCursor.status, 200);
  const rawRows = await pool.connect();
  try {
    await rawRows.query('BEGIN');
    await rawRows.query('UPDATE projection_checkpoints SET block_number=4,block_hash=$2 WHERE deployment_id=$1', [deploymentId, hash(4)]);
    await rawRows.query('UPDATE checkpoints SET block_number=4,block_hash=$2,observed_head_block=4 WHERE deployment_id=$1', [deploymentId, hash(4)]);
    await rawRows.query('DELETE FROM indexed_blocks WHERE deployment_id=$1 AND block_number=5', [deploymentId]);
    await rawRows.query('COMMIT');
  } catch (error) { await rawRows.query('ROLLBACK'); throw error; }
  finally { rawRows.release(); }
  const reorgedCursor = await get('/proposals', { limit: '20', cursor: canonicalCursor.body.pagination.nextCursor });
  assert.equal(reorgedCursor.status, 409);
  assert.equal(reorgedCursor.body.error.code, 'SNAPSHOT_INVALIDATED');

  await pool.query('DELETE FROM projection_checkpoints WHERE deployment_id=$1', [deploymentId]);
  const noPublication = await get('/summary');
  assert.equal(noPublication.status, 503);
  assert.equal(noPublication.body.error.code, 'DATA_NOT_READY');
  assert.equal((await get('/health')).status, 503);
  assert.equal(h.rows[0].block_number, '5');
});

test('BE05 on migrations 001–004 derives freshness from checkpoint and retained headers', async () => {
  await pool.query('CREATE SCHEMA be05_legacy');
  const legacy = new Pool({ connectionString: databaseUrl(), options: '-c search_path=be05_legacy', max: 3 });
  let api;
  try {
    for (const migration of ['001_initial.sql', '002_be03.sql', '003_be04.sql', '004_be05_api.sql'])
      await legacy.query(await readFile(new URL(`../../database/migrations/${migration}`, import.meta.url), 'utf8'));
    const governance = { proposalThreshold: '0', govSupply: '1000', quorumNumerator: '20', quorumDenominator: '100',
      votingDelay: '60', votingPeriod: '300', minDelay: '120', clockMode: 'mode=timestamp' };
    const { rows: [dep] } = await legacy.query(`INSERT INTO deployments(chain_id,deployment_name,deployment_block,abi_version,governance_config,confirmation_depth)
      VALUES (31337,'be05-legacy',1,'be05-test-v1',$1::jsonb,0) RETURNING deployment_id,snapshot_revision`,
    [JSON.stringify(governance)]);
    const d = dep.deployment_id;
    for (const [role, address, abi] of [
      ['governor', governor, 'oz-5.4.0-governor'], ['timelock', timelock, 'oz-5.4.0-timelock'],
      ['treasury', treasury, 'sc01-itreasury-v1'], ['budget_token', bud, 'oz-5.4.0-erc20'],
      ['governance_token', gov, 'sc02-governance-token-v1'],
    ]) await legacy.query(`INSERT INTO deployment_contracts(deployment_id,chain_id,contract_role,contract_address,deployment_block,abi_version)
      VALUES ($1,31337,$2,$3,1,$4)`, [d, role, address, abi]);
    for (let h = 1; h <= 3; h++) await legacy.query(`INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp)
      VALUES ($1,$2,$3,$4,$5)`, [d, h, hash(h), hash(h - 1), 1000 + h]);
    api = createApiServer({ pool: legacy, cursorSecret: secret });
    await new Promise((resolve, reject) => { api.once('error', reject); api.listen(0, '127.0.0.1', resolve); });
    const endpoint = `http://127.0.0.1:${api.address().port}/api/health?chainId=31337&deploymentId=be05-legacy`;
    const health = async () => {
      const response = await fetch(endpoint);
      return { status: response.status, body: await response.json() };
    };
    const empty = await health();
    assert.equal(empty.status, 503);
    assert.equal(empty.body.context.sync.indexedBlock, null);
    assert.equal(empty.body.context.sync.lagSeconds, null);
    await legacy.query(`INSERT INTO checkpoints(deployment_id,block_number,block_hash,observed_head_block,confirmation_depth,source_scope,sync_status)
      VALUES ($1,3,$2,3,0,$3,'ready')`, [d, hash(3), hash(333)]);
    await legacy.query(`INSERT INTO projection_checkpoints(deployment_id,block_number,block_hash,source_scope,snapshot_revision,ignored_ancillary_events)
      VALUES ($1,3,$2,$3,$4,0)`, [d, hash(3), hash(333), dep.snapshot_revision]);
    const fresh = await health();
    assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
    assert.equal(fresh.body.context.sync.status, 'synced');
    assert.equal(fresh.body.context.sync.lagSeconds, '0');
    assert.equal(fresh.body.context.sync.lagBlocks, '0');
    await legacy.query("UPDATE checkpoints SET updated_at=clock_timestamp()-interval '31 seconds' WHERE deployment_id=$1", [d]);
    const stale = await health();
    assert.equal(stale.status, 200);
    assert.equal(stale.body.data.status, 'degraded');
    assert.equal(stale.body.context.sync.status, 'lagging');
    assert.equal(stale.body.context.sync.lagBlocks, '0');
    assert.ok(BigInt(stale.body.context.sync.lagSeconds) >= 31n);
    await legacy.query('UPDATE checkpoints SET updated_at=clock_timestamp() WHERE deployment_id=$1', [d]);
    assert.equal((await health()).body.context.sync.status, 'synced');
    await legacy.query(`INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp)
      VALUES ($1,4,$2,$3,1044)`, [d, hash(4), hash(3)]);
    await legacy.query('UPDATE checkpoints SET observed_head_block=4 WHERE deployment_id=$1', [d]);
    const chainDelay = await health();
    assert.equal(chainDelay.body.context.sync.status, 'lagging');
    assert.equal(chainDelay.body.context.sync.lagSeconds, '41');
    assert.equal(chainDelay.body.context.sync.lagBlocks, '1');
    await legacy.query('UPDATE checkpoints SET observed_head_block=3,updated_at=clock_timestamp() WHERE deployment_id=$1', [d]);
    assert.equal((await health()).body.context.sync.status, 'synced');
  } finally {
    if (api?.listening) await new Promise((resolve) => api.close(resolve));
    await legacy.end();
  }
});
