import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { readIndexedState, verifyRestart } from '../../scripts/sc10_local_rehearsal.mjs';
import { loadBe06ManifestBundle, parseBe06Manifest } from '../../indexer/be06/manifest.ts';
import { compareDatabases, exportNormalizedDatabase } from '../../indexer/be06/compare.ts';
import { assertDifferentDatabases, assertEmptyDatabase, rebuildDatabase } from '../../indexer/be06/rebuild.ts';
import { readFile } from 'node:fs/promises';
import { scopeHash } from '../../indexer/scope.ts';
import { fixture as bundleFixture, SOURCE, hash, ChainRpc, addresses, BASE_TIME } from '../helpers/be06-bundle-synthetic.ts';
import { createApiServer } from '../../indexer/api/server.ts';

const { Pool } = pg;
const H = 10n;
const blockHash = (n) => `0x${BigInt(n).toString(16).padStart(64, '0')}`;

function sourceManifest() {
  return {
    format: 'dao-budget-be06-manifest-v1', sourceCommit: '1234567890abcdef1234567890abcdef12345678',
    chainId: '31337', scanFromBlock: '1', confirmations: 2, batchSize: '5',
    contracts: [
      { role: 'governor', address: addresses.governor, deploymentBlock: '1', abiVersion: 'oz-5.4.0-governor' },
      { role: 'timelock', address: addresses.timelock, deploymentBlock: '1', abiVersion: 'oz-5.4.0-timelock' },
      { role: 'treasury', address: addresses.treasury, deploymentBlock: '1', abiVersion: 'sc01-itreasury-v1' },
      { role: 'budget_token', address: addresses.budget_token, deploymentBlock: '1', abiVersion: 'oz-5.4.0-erc20' },
    { role: 'governance_token', address: addresses.gov, deploymentBlock: '1', abiVersion: 'sc02-governance-token-v1' },
    ],
  };
}


let referencePool;
let targetPool;
let manifest;
let rpc;
let refDeploymentId;

function databaseUrl(name) {
  const raw = process.env[name];
  assert.ok(raw, `Set ${name} to a disposable PostgreSQL database.`);
  const url = new URL(raw);
  assert.equal(url.protocol, 'postgresql:');
  assert.equal(url.hostname, '127.0.0.1');
  return url;
}

async function migrate(pool) {
  for (const file of ['001_initial.sql', '002_be03.sql', '003_be04.sql', '004_be05_api.sql']) {
    await pool.query(await readFile(new URL(`../../database/migrations/${file}`, import.meta.url), 'utf8'));
  }
}

async function seedReference() {
  await referencePool.query(`INSERT INTO deployments(chain_id,deployment_name,deployment_block,abi_version,governance_config,confirmation_depth)
    VALUES (31338,'internal-id-offset',1,'test','{}',2)`);
  const governance = {
    proposalThreshold: '50', quorumNumerator: '20', quorumDenominator: '100', votingDelay: '60',
    votingPeriod: '300', minDelay: '120', clockMode: 'mode=timestamp', govSupply: '2000', budSupply: '2000', treasurySeed: 'ignore-me',
  };
  const inserted = await referencePool.query(`INSERT INTO deployments(chain_id,deployment_name,deployment_block,abi_version,governance_config,confirmation_depth,created_at)
    VALUES (31337,'reference-deployment',1,'test',$1::jsonb,2,'2000-01-01T00:00:00Z') RETURNING deployment_id::text,snapshot_revision::text`,
  [JSON.stringify(governance)]);
  refDeploymentId = inserted.rows[0].deployment_id;
  const config = { ...manifest.config, deploymentId: refDeploymentId };
  for (const contract of config.contracts) {
    await referencePool.query(`INSERT INTO deployment_contracts
      (deployment_id,chain_id,contract_role,contract_address,deployment_block,abi_version)
      VALUES ($1,31337,$2,$3,$4,$5)`, [refDeploymentId, contract.role, contract.address, '1', contract.abiVersion]);
  }
  for (let n = 1n; n <= H; n += 1n) {
    await referencePool.query(`INSERT INTO indexed_blocks(deployment_id,block_number,block_hash,parent_hash,block_timestamp)
      VALUES ($1,$2,$3,$4,$5)`, [refDeploymentId, n.toString(), blockHash(n), blockHash(n - 1n), (BASE_TIME + n).toString()]);
  }
  const scope = scopeHash(config);
  await referencePool.query(`INSERT INTO checkpoints(deployment_id,block_number,block_hash,observed_head_block,confirmation_depth,source_scope,sync_status)
    VALUES ($1,$2,$3,12,2,$4,'ready')`, [refDeploymentId, H.toString(), blockHash(H), scope]);
  await referencePool.query(`INSERT INTO projection_checkpoints(deployment_id,block_number,block_hash,source_scope,snapshot_revision,ignored_ancillary_events,published_at)
    VALUES ($1,$2,$3,$4,$5,0,'2000-01-01T00:00:00Z')`,
  [refDeploymentId, H.toString(), blockHash(H), scope, inserted.rows[0].snapshot_revision]);
}
// Observe/inject through real sessions; no SQL result or transaction is simulated.
function observedTarget(beforeQuery, afterQuery = async () => {}) {
  return {
    query: targetPool.query.bind(targetPool),
    async connect() {
      const client = await targetPool.connect();
      return {
        async query(sql, values) {
          await beforeQuery(client, sql, values);
          const result = await client.query(sql, values);
          await afterQuery(client, sql, values);
          return result;
        },
        release: client.release.bind(client),
      };
    },
  };
}

function gate() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

async function assertApiReadiness(chainId, deploymentName, ready) {
  // Independent pools and HTTP servers reobserve durable DB state on restart;
  // no cached CLI result or in-memory acceptance flag is shared.
  for (let restart = 0; restart < 2; restart++) {
    const apiPool = new Pool({ connectionString: databaseUrl('BE06_TEST_TARGET_DATABASE_URL').href, max: 2 });
    const api = createApiServer({ pool: apiPool, cursorSecret: 'synthetic-be06-api-test-only-01234567890123456789' });
    try {
      await new Promise((resolve, reject) => {
        api.once('error', reject);
        api.listen(0, '127.0.0.1', resolve);
      });
      const base = `http://127.0.0.1:${api.address().port}/api`;
      const params = new URLSearchParams({ chainId, deploymentId: deploymentName });
      const health = await fetch(`${base}/health?${params}`);
      const healthBody = await health.json();
      assert.equal(health.status, ready ? 200 : 503, JSON.stringify(healthBody));
      assert.equal(healthBody.data.database, 'up');
      assert.equal(healthBody.data.publication, ready ? 'ready' : 'not_ready');
      const summary = await fetch(`${base}/summary?${params}`);
      const summaryBody = await summary.json();
      assert.equal(summary.status, ready ? 200 : 503, JSON.stringify(summaryBody));
      if (!ready) assert.equal(summaryBody.error.code, 'DATA_NOT_READY');
    } finally {
      if (api.listening) await new Promise(resolve => api.close(resolve));
      await apiPool.end();
    }
  }
}

before(async () => {
  assert.equal(process.env.BE06_TEST_ISOLATED, '1', 'Use two newly created BE06 test databases only.');
  referencePool = new Pool({ connectionString: databaseUrl('BE06_TEST_REFERENCE_DATABASE_URL').href, max: 5 });
  targetPool = new Pool({ connectionString: databaseUrl('BE06_TEST_TARGET_DATABASE_URL').href, max: 5 });
  await assertDifferentDatabases(referencePool, targetPool);
  for (const pool of [referencePool, targetPool]) {
    const objects = await pool.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public'`);
    assert.equal(objects.rows[0].n, 0, 'Both BE06 test databases must start empty.');
  }
  await migrate(referencePool);
  manifest = parseBe06Manifest(sourceManifest(), 'http://127.0.0.1:8545', H.toString());
  rpc = new ChainRpc();
  await seedReference();
});

after(async () => {
  await Promise.all([referencePool?.end(), targetPool?.end()]);
});

test('restart rejects a changed indexed block despite identical successful publication and row counts', async () => {
  const publication = async () => {
    const api = createApiServer({ pool: referencePool, cursorSecret: 'synthetic-be06-api-test-only-01234567890123456789' });
    try {
      await new Promise((resolve, reject) => {
        api.once('error', reject);
        api.listen(0, '127.0.0.1', resolve);
      });
      const response = await fetch(`http://127.0.0.1:${api.address().port}/api/summary?chainId=31337&deploymentId=reference-deployment`);
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      return body.context;
    } finally {
      if (api.listening) await new Promise(resolve => api.close(resolve));
    }
  };
  // The comparison fixture seeds four ingestion sources. HTTP also needs
  // the fifth serving role, which is not part of the ingestion scope.
  await referencePool.query(`INSERT INTO deployment_contracts
    (deployment_id,chain_id,contract_role,contract_address,deployment_block,abi_version)
    VALUES ($1,31337,'governance_token',$2,1,'sc02-governance-token-v1')`, [refDeploymentId, addresses.gov]);
  const setTimestamp = timestamp => referencePool.query(
    'UPDATE indexed_blocks SET block_timestamp=$2 WHERE deployment_id=$1 AND block_number=1',
    [refDeploymentId, timestamp.toString()]);
  try {
    const context = await publication();
    const before = await readIndexedState(referencePool);
    await setTimestamp(BASE_TIME + 2n);
    const recovered = await publication();
    const after = await readIndexedState(referencePool);
    assert.equal(after.indexed_blocks.rows, before.indexed_blocks.rows);
    assert.throws(() => verifyRestart(context, recovered, before, after), /changed indexed state: indexed_blocks/);
  } finally {
    await setTimestamp(BASE_TIME + 1n);
    await referencePool.query("DELETE FROM deployment_contracts WHERE deployment_id=$1 AND contract_role='governance_token'", [refDeploymentId]);
  }
});

test('BE06 PostgreSQL aborts partial registration and deferred COMMIT failures without changing existing metadata', async () => {
  const existing = (await referencePool.query(`SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id`)).rows;
  const existingContracts = (await referencePool.query(`SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role`)).rows;
  for (const at of ['deployment', ...manifest.config.contracts.map((contract) => contract.role), 'governance_token', 'COMMIT']) {
    const failing = observedTarget(async () => {}, async (client, sql) => {
      if (sql !== 'BEGIN') return;
      // Install the fault in the same transaction, so its DDL rolls back too.
      const condition = at === 'deployment' || at === 'COMMIT' ? 'TRUE' : `NEW.contract_role = '${at}'`;
      await client.query(`CREATE FUNCTION be06_reject_metadata() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF ${condition} THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='injected metadata failure'; END IF;
          RETURN NEW;
        END $$`);
      const trigger = at === 'COMMIT'
        ? 'CREATE CONSTRAINT TRIGGER be06_reject AFTER INSERT ON deployments DEFERRABLE INITIALLY DEFERRED'
        : `CREATE TRIGGER be06_reject BEFORE INSERT ON ${at === 'deployment' ? 'deployments' : 'deployment_contracts'}`;
      await client.query(`${trigger} FOR EACH ROW EXECUTE FUNCTION be06_reject_metadata()`);
    });
    try {
      await assert.rejects(rebuildDatabase({ manifest, atBlock: H.toString(), rpc, referencePool, targetPool: failing }),
        (error) => error.code === '23514' && error.message === 'injected metadata failure', at);
      const rows = await targetPool.query(`SELECT
        (SELECT count(*)::int FROM deployments) AS deployments,
        (SELECT count(*)::int FROM deployment_contracts) AS contracts,
        (SELECT count(*)::int FROM indexed_blocks) AS blocks,
        (SELECT count(*)::int FROM checkpoints) AS checkpoints`);
      assert.deepEqual(rows.rows[0], { deployments: 0, contracts: 0, blocks: 0, checkpoints: 0 }, at);
      assert.deepEqual((await referencePool.query(`SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id`)).rows,
        existing, at);
      assert.deepEqual((await referencePool.query(`SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role`)).rows,
        existingContracts, at);
    } finally {
      // This target is explicitly disposable and asserted empty by the suite hook.
      await targetPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    }
  }
});

test('BE06 PostgreSQL rebuilds an immutable verified bundle through five-role metadata and four-source pinned-H publication', async t => {
  // Same explicitly disposable/different loopback databases as the other cases.
  // The public bundle and RPC below are SYNTHETIC, not a Sepolia deployment.
  const f = await bundleFixture(t);
  f.manifest.deploymentName = 'SYNTHETIC-bundle-serving-not-a-numeric-id';
  const approved = await f.publish();
  const at = 20n;
  const verified = await loadBe06ManifestBundle(f.directory, approved, 'http://127.0.0.1:8545', at.toString(), '999');
  const contracts = f.manifest.contracts;
  const chain = f.chainRpc();
  const referenceBefore = (await referencePool.query('SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id')).rows;
  const referenceContractsBefore = (await referencePool.query('SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role')).rows;
  await assertEmptyDatabase(targetPool);
  try {
    const lateChain = f.chainRpc();
    let receiptReads = 0;
    const lateDrift = { async call(method, params) {
      const result = await lateChain.call(method, params);
      // First17 approved receipts pass before writes; receipt1 disappears at
      // the final acceptance pass, after sync/projection have committed.
      if (method === 'eth_getTransactionReceipt' && ++receiptReads > 17) {
        await assertApiReadiness('11155111', f.manifest.deploymentName, false);
        return null;
      }
      return result;
    } };
    await assert.rejects(rebuildDatabase({ manifest: verified, atBlock: at.toString(), rpc: lateDrift, referencePool, targetPool }),
      error => error.code === 'BE06_BUNDLE_CHAIN_MISMATCH');
    const diagnostic = await targetPool.query(`SELECT
      (SELECT count(*)::int FROM deployment_contracts) AS contracts,
      (SELECT block_number::text FROM projection_checkpoints) AS publication_block`);
    assert.deepEqual(diagnostic.rows, [{ contracts: 5, publication_block: '20' }],
      'late chain drift must fail acceptance without silently resetting committed diagnostic state');
    assert.equal((await targetPool.query("SELECT governance_config->>'be06Verification' AS status FROM deployments")).rows[0].status, 'pending');
    await assertApiReadiness('11155111', f.manifest.deploymentName, false);
    await targetPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    const built = await rebuildDatabase({ manifest: verified, atBlock: at.toString(), rpc: chain, referencePool, targetPool });
    const targetId = built.target.deploymentId;
    assert.match(targetId, /^[1-9][0-9]*$/);
    assert.notEqual(targetId, verified.config.deploymentId, 'the new SQL id must replace the immutable source id for sync/publication');
    assert.equal(built.target.deploymentName, f.manifest.deploymentName);
    assert.equal((await targetPool.query("SELECT governance_config->>'be06Verification' AS status FROM deployments WHERE deployment_id=$1", [targetId])).rows[0].status, 'verified');
    await assertApiReadiness('11155111', built.target.deploymentName, true);
    // Pre-remediation BE06 diagnostic metadata must not become ready merely
    // because the acceptance marker is absent or replaced with an unknown value.
    await targetPool.query("UPDATE deployments SET governance_config=governance_config-'be06Verification' WHERE deployment_id=$1", [targetId]);
    await assertApiReadiness('11155111', built.target.deploymentName, false);
    await targetPool.query(`UPDATE deployments SET governance_config=jsonb_set(governance_config,'{be06Verification}','"failed"'::jsonb) WHERE deployment_id=$1`, [targetId]);
    await assertApiReadiness('11155111', built.target.deploymentName, false);
    await targetPool.query(`UPDATE deployments SET governance_config=jsonb_set(governance_config,'{be06Verification}','"verified"'::jsonb) WHERE deployment_id=$1`, [targetId]);
    const deployment = await targetPool.query(`SELECT chain_id::text,deployment_name,deployment_block::text,
      governance_config->>'sourceCommit' AS source_commit, governance_config->>'governanceToken' AS gov_address
      FROM deployments WHERE deployment_id=$1`, [targetId]);
    assert.deepEqual(deployment.rows, [{
      chain_id: '11155111', deployment_name: f.manifest.deploymentName, deployment_block: '2',
      source_commit: SOURCE, gov_address: verified.governanceToken.address,
    }]);
    const registered = await targetPool.query(`SELECT contract_role,contract_address,deployment_block::text,abi_version
      FROM deployment_contracts WHERE deployment_id=$1 ORDER BY contract_role`, [targetId]);
    assert.deepEqual(registered.rows, [
      ...verified.config.contracts.map(contract => ({
        contract_role: contract.role, contract_address: contract.address,
        deployment_block: contract.deploymentBlock.toString(), abi_version: contract.abiVersion,
      })),
      { contract_role: 'governance_token', contract_address: verified.governanceToken.address,
        deployment_block: '1', abi_version: 'sc02-governance-token-v1' },
    ].sort((a, b) => a.contract_role.localeCompare(b.contract_role)));
    const targetScope = scopeHash({ ...verified.config, deploymentId: targetId });
    const checkpoints = await targetPool.query(`SELECT c.block_number::text AS raw_block,c.block_hash AS raw_hash,
      c.source_scope AS raw_scope,p.block_number::text AS publication_block,p.block_hash AS publication_hash,
      p.source_scope AS publication_scope,p.snapshot_revision::text AS publication_revision,d.snapshot_revision::text AS deployment_revision
      FROM checkpoints c JOIN projection_checkpoints p USING(deployment_id) JOIN deployments d USING(deployment_id)
      WHERE c.deployment_id=$1`, [targetId]);
    assert.equal(checkpoints.rows.length, 1);
    const checkpoint = checkpoints.rows[0];
    assert.deepEqual({
      rawBlock: checkpoint.raw_block, rawHash: checkpoint.raw_hash, rawScope: checkpoint.raw_scope,
      publicationBlock: checkpoint.publication_block, publicationHash: checkpoint.publication_hash,
      publicationScope: checkpoint.publication_scope,
    }, { rawBlock: '20', rawHash: blockHash(at), rawScope: targetScope,
      publicationBlock: '20', publicationHash: blockHash(at), publicationScope: targetScope });
    assert.equal(checkpoint.publication_revision, checkpoint.deployment_revision);
    assert.deepEqual(built.rawCheckpoint, { block: '20', hash: blockHash(at) });
    assert.equal(built.projection.context.asOfBlock, '20');
    assert.equal(built.projection.context.asOfBlockHash, blockHash(at));
    assert.deepEqual(built.manifest, { format: 'dao-budget-sepolia-governance-v1',
      sha256: hash(f.files.get('manifest.json')), sourceCommit: SOURCE });
    const normalized = await exportNormalizedDatabase(targetPool, verified.config, at.toString());
    assert.equal(normalized.context.chainId, '11155111');
    assert.equal(normalized.context.atBlock, '20');
    assert.equal(normalized.context.blockHash, blockHash(at));
    assert.deepEqual(normalized.context.scope, built.scope);
    assert.deepEqual(built.scope.contracts.map(contract => contract.role).sort(),
      ['budget_token', 'governor', 'timelock', 'treasury']);
    const logAddresses = [...new Set(chain.calls.filter(call => call.method === 'eth_getLogs')
      .map(call => call.params[0].address))].sort();
    assert.deepEqual(logAddresses, verified.config.contracts.map(contract => contract.address).sort());
    assert.equal(logAddresses.includes(verified.governanceToken.address), false, 'GOV serving registration must not extend raw ingestion');
    const headers = await targetPool.query('SELECT block_number::text,block_hash FROM indexed_blocks WHERE deployment_id=$1 ORDER BY indexed_blocks.block_number', [targetId]);
    assert.deepEqual(headers.rows, Array.from({ length: 19 }, (_, index) => ({
      block_number: String(index + 2), block_hash: blockHash(index + 2),
    })), 'the canonical raw prefix starts at raw deployment minimum2, not GOV1');
    assert.equal(verified.config.deploymentId, '999', 'sync must not mutate the frozen source configuration');
    assert.equal(verified.governanceToken.address, contracts.GOV.address);
    assert.deepEqual((await referencePool.query('SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id')).rows, referenceBefore);
    assert.deepEqual((await referencePool.query('SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role')).rows, referenceContractsBefore);
  } finally {
    // Suite hook established fresh, isolated and distinct databases. Leave the
    // target empty for the existing independent rebuild/concurrency case.
    await targetPool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  }
});

test('BE06 rebuilds a fresh DB exactly at H, exports/compares read-only, and rejects unsafe scopes', async () => {
  // K=2 is enforced before the first target write; a failed confirmation check leaves it empty.
  rpc.head = 11n;
  await assert.rejects(rebuildDatabase({ manifest, atBlock: H.toString(), rpc, referencePool, targetPool }),
    (error) => error.code === 'BE06_BLOCK_UNCONFIRMED');
  await assertEmptyDatabase(targetPool);

  rpc.head = 12n;
  rpc.governanceToken = addresses.governor;
  await assert.rejects(rebuildDatabase({ manifest, atBlock: H.toString(), rpc, referencePool, targetPool }),
    (error) => error.code === 'BE06_CONTRACT_LINK_MISMATCH');
  await assertEmptyDatabase(targetPool);
  rpc.governanceToken = addresses.gov;

  rpc.head = 12n;
  const paused = gate();
  const resume = gate();
  let registration;
  let metadataPid;
  const observed = observedTarget(async (client, sql, values) => {
    if (sql.includes('INSERT INTO deployments')) {
      registration = { sql, values };
      metadataPid = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    }
    if (sql.includes('INSERT INTO deployment_contracts') && values[2] === 'governance_token') {
      paused.resolve();
      await resume.promise;
    }
  });
  const building = rebuildDatabase({ manifest, atBlock: H.toString(), rpc, referencePool, targetPool: observed });
  // A failed build must release the observer instead of hanging the test.
  building.catch((error) => { paused.resolve(error); });
  const earlyFailure = await paused.promise;
  if (earlyFailure) throw earlyFailure;
  const writer = await targetPool.connect();
  let built;
  try {
    const visible = await targetPool.query(`SELECT
      (SELECT count(*)::int FROM deployments) AS deployments,
      (SELECT count(*)::int FROM deployment_contracts) AS contracts`);
    assert.deepEqual(visible.rows[0], { deployments: 0, contracts: 0 }, 'readers cannot see the pending deployment or four raw roles');
    const writerPid = (await writer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await writer.query('BEGIN');
    await writer.query("SET LOCAL statement_timeout = '5s'");
    const competing = writer.query(registration.sql, registration.values).then(
      () => ({ code: 'unexpected-success' }),
      (error) => error,
    );
    // Wait for an observed PostgreSQL row/transaction lock, not a timing guess.
    const deadline = Date.now() + 3_000;
    let blockers = [];
    do {
      blockers = (await targetPool.query('SELECT pg_blocking_pids($1) AS pids', [writerPid])).rows[0].pids;
    } while (!blockers.includes(metadataPid) && Date.now() < deadline);
    assert.ok(blockers.includes(metadataPid), 'a competing registration waits for the uncommitted identity');
    resume.resolve();
    const conflict = await competing;
    await writer.query('ROLLBACK');
    assert.equal(conflict.code, '23505', 'the losing writer cannot replace or duplicate the committed metadata');
    built = await building;
  } finally {
    resume.resolve();
    await writer.query('ROLLBACK');
    writer.release();
    await building;
  }
  await assertApiReadiness('31337', built.target.deploymentName, true);
  assert.equal(built.rawCheckpoint.block, H.toString());
  assert.equal(built.rawCheckpoint.hash, blockHash(H));
  assert.equal(built.projection.context.asOfBlock, H.toString());
  assert.equal(built.projection.context.asOfBlockHash, blockHash(H));
  assert.equal(built.decodeWarnings.complete, true);
  const registered = await targetPool.query(`SELECT contract_role,contract_address,deployment_block::text,abi_version
    FROM deployment_contracts WHERE deployment_id=$1 ORDER BY contract_role`, [built.target.deploymentId]);
  assert.deepEqual(registered.rows, [
    ...manifest.config.contracts.map((contract) => ({
      contract_role: contract.role, contract_address: contract.address,
      deployment_block: contract.deploymentBlock.toString(), abi_version: contract.abiVersion,
    })),
    { contract_role: 'governance_token', contract_address: manifest.governanceToken.address,
      deployment_block: manifest.governanceToken.deploymentBlock.toString(), abi_version: manifest.governanceToken.abiVersion },
  ].sort((a, b) => a.contract_role.localeCompare(b.contract_role)));
  assert.equal(built.scope.contracts.length, 4, 'serving GOV metadata is not a raw ingestion source');
  assert.equal((await referencePool.query(`SELECT count(*)::int AS n FROM deployment_contracts WHERE deployment_id=$1`,
    [refDeploymentId])).rows[0].n, 4, 'the historical four-role reference is not backfilled or rewritten');
  assert.equal((await targetPool.query('SELECT count(*)::int AS n FROM indexed_blocks WHERE block_number>10')).rows[0].n, 0);

  const reference = await exportNormalizedDatabase(referencePool, manifest.config, H.toString());
  const rebuilt = await exportNormalizedDatabase(targetPool, manifest.config, H.toString());
  assert.notEqual(refDeploymentId, built.target.deploymentId);
  assert.deepEqual(reference, rebuilt, 'different deployment IDs, revisions, and ingest/publication times normalize away');
  assert.equal('deploymentId' in reference.context, false);
  assert.equal('snapshotRevision' in reference.context, false);
  assert.deepEqual(reference.governanceConfig, {
    proposalThreshold: '50', quorumNumerator: '20', quorumDenominator: '100', votingDelay: '60',
    votingPeriod: '300', minDelay: '120', clockMode: 'mode=timestamp', govSupply: '2000', budSupply: '2000',
  });

  const equal = await compareDatabases({ referencePool, rebuildPool: targetPool, config: manifest.config,
    atBlock: H.toString(), rpc });
  assert.equal(equal.result, 'equal');
  assert.deepEqual(equal.mismatches, []);
  assert.equal(equal.chainCrossCheck.reference, 'PASS');
  assert.equal(equal.chainCrossCheck.rebuild, 'PASS');

  // Data corruption is reported with exact normalized field values, not hidden by the rebuild.
  await targetPool.query(`UPDATE deployments SET governance_config=jsonb_set(governance_config,'{govSupply}','"999"') WHERE deployment_id=$1`,
    [built.target.deploymentId]);
  const changed = await compareDatabases({ referencePool, rebuildPool: targetPool, config: manifest.config,
    atBlock: H.toString(), rpc });
  assert.equal(changed.result, 'mismatch');
  assert.ok(changed.mismatches.some((item) => item.path === 'governanceConfig.govSupply'
    && item.reference === '2000' && item.rebuild === '999'));
  await targetPool.query(`UPDATE deployments SET governance_config=jsonb_set(governance_config,'{govSupply}','"2000"') WHERE deployment_id=$1`,
    [built.target.deploymentId]);

  const wrongH = await compareDatabases({ referencePool, rebuildPool: targetPool, config: manifest.config,
    atBlock: '9', rpc });
  assert.equal(wrongH.result, 'mismatch');
  assert.ok(wrongH.mismatches.some((item) => item.path === 'reference'
    && item.rebuild.code === 'BE06_REFERENCE_H_MISMATCH'));

  // A different configured scope cannot be mistaken for the reference deployment.
  await targetPool.query(`UPDATE deployment_contracts SET contract_address=$2 WHERE deployment_id=$1 AND contract_role='treasury'`,
    [built.target.deploymentId, '0x6666666666666666666666666666666666666666']);
  const wrongScope = await compareDatabases({ referencePool, rebuildPool: targetPool, config: manifest.config,
    atBlock: H.toString(), rpc });
  assert.equal(wrongScope.result, 'mismatch');
  assert.ok(wrongScope.mismatches.some((item) => item.path === 'rebuild' && item.rebuild.code === 'BE06_SCOPE_MISMATCH'));

  await assert.rejects(rebuildDatabase({ manifest, atBlock: H.toString(), rpc,
    referencePool: targetPool, targetPool }), (error) => error.code === 'BE06_DATABASE_COLLISION');
  await targetPool.query('CREATE TABLE be06_nonempty_guard(id integer)');
  const preserved = (await targetPool.query(`SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id`)).rows;
  const preservedContracts = (await targetPool.query(`SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role`)).rows;
  await assert.rejects(rebuildDatabase({ manifest, atBlock: H.toString(), rpc, referencePool, targetPool }),
    (error) => error.code === 'BE06_TARGET_NOT_EMPTY');
  assert.equal((await targetPool.query("SELECT to_regclass('public.be06_nonempty_guard') IS NOT NULL AS kept")).rows[0].kept, true);
  assert.deepEqual((await targetPool.query(`SELECT row_to_json(d) AS metadata FROM deployments d ORDER BY deployment_id`)).rows,
    preserved, 'refusing an existing target must preserve its deployment metadata');
  assert.deepEqual((await targetPool.query(`SELECT * FROM deployment_contracts ORDER BY deployment_id,contract_role`)).rows,
    preservedContracts, 'refusing an existing target must not backfill or replace any role');
});
