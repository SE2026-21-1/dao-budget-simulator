import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { loadBe06ManifestBundle } from '../../indexer/be06/manifest.ts';
import { compareDatabases } from '../../indexer/be06/compare.ts';
import { assertDifferentDatabases, assertEmptyDatabase, rebuildDatabase } from '../../indexer/be06/rebuild.ts';
import { sync } from '../../indexer/syncer.ts';
import { PostgresStorage } from '../../indexer/storage.ts';
import { project } from '../../indexer/projection/projector.ts';
import { createApiServer } from '../../indexer/api/server.ts';
import { FOUNDRY_SOURCE, packagedFoundryFixture } from '../helpers/be06-foundry-synthetic.ts';

const { Pool } = pg;

function dbUrl(name) {
  const raw = process.env[name];
  assert.ok(raw, `Set ${name} to an isolated disposable PostgreSQL database.`);
  const parsed = new URL(raw);
  assert.equal(parsed.protocol, 'postgresql:');
  assert.equal(parsed.hostname, '127.0.0.1');
  return parsed.href;
}

async function migrate(pool) {
  for (const file of ['001_initial.sql', '002_be03.sql', '003_be04.sql', '004_be05_api.sql']) {
    await pool.query(await readFile(new URL(`../../database/migrations/${file}`, import.meta.url), 'utf8'));
  }
}

let referencePool;
let targetPool;

before(async () => {
  assert.equal(process.env.BE06_TEST_ISOLATED, '1', 'Use two newly created BE06 test databases only.');
  referencePool = new Pool({ connectionString: dbUrl('BE06_TEST_REFERENCE_DATABASE_URL'), max: 4 });
  targetPool = new Pool({ connectionString: dbUrl('BE06_TEST_TARGET_DATABASE_URL'), max: 4 });
  await assertDifferentDatabases(referencePool, targetPool);
  await assertEmptyDatabase(referencePool);
  await assertEmptyDatabase(targetPool);
});

after(async () => {
  await Promise.all([referencePool?.end(), targetPool?.end()]);
});

test('Foundry DEPLOYED_K2 bundle rebuilds cleanly into empty target, compares equal with independent reference, and rejects DB collision/nonempty target', async t => {
  const f = await packagedFoundryFixture(t, FOUNDRY_SOURCE);
  const atBlock = '20';
  const manifest = await loadBe06ManifestBundle(
    f.bundleDir,
    f.summary.packagedProvenanceSha256,
    'http://127.0.0.1:8545',
    atBlock,
    '1',
    FOUNDRY_SOURCE,
  );
  const rpc = f.chainRpc(20n);

  // 1. Database collision rejected before any target writes
  await assert.rejects(
    rebuildDatabase({ manifest, atBlock, rpc, referencePool, targetPool: referencePool }),
    { code: 'BE06_DATABASE_COLLISION' },
  );

  // 2. Independently populate referencePool through BE01-BE04 migrations + sync + project at H=20
  await migrate(referencePool);
  const govCfg = {
    proposalThreshold: '50', quorumNumerator: '20', quorumDenominator: '100',
    votingDelay: '60', votingPeriod: '300', minDelay: '120',
    clockMode: 'mode=timestamp', govSupply: '2000', budSupply: '2000',
    sourceCommit: FOUNDRY_SOURCE,
    manifestFormat: 'dao-budget-sepolia-governance-v1',
  };
  const dep = await referencePool.query(
    `INSERT INTO deployments(chain_id, deployment_name, deployment_block, abi_version, governance_config, confirmation_depth)
     VALUES (11155111, 'sepolia-foundry-ref', 2, 'foundry-ref', $1::jsonb, 2)
     RETURNING deployment_id::text`,
    [JSON.stringify(govCfg)],
  );
  const refDepId = dep.rows[0].deployment_id;
  for (const c of manifest.config.contracts) {
    await referencePool.query(
      `INSERT INTO deployment_contracts(deployment_id, chain_id, contract_role, contract_address, deployment_block, abi_version)
       VALUES ($1, 11155111, $2, $3, $4, $5)`,
      [refDepId, c.role, c.address, c.deploymentBlock.toString(), c.abiVersion],
    );
  }
  await referencePool.query(
    `INSERT INTO deployment_contracts(deployment_id, chain_id, contract_role, contract_address, deployment_block, abi_version)
     VALUES ($1, 11155111, 'governance_token', $2, $3, $4)`,
    [refDepId, manifest.governanceToken.address, manifest.governanceToken.deploymentBlock.toString(), manifest.governanceToken.abiVersion],
  );
  const refConfig = { ...manifest.config, deploymentId: refDepId, toBlock: 20n };
  await sync(refConfig, rpc, new PostgresStorage(referencePool));
  await project(refConfig, rpc, referencePool);

  // 3. Rebuild into completely empty targetPool via Strict BE06
  const report = await rebuildDatabase({ manifest, atBlock, rpc, referencePool, targetPool });
  assert.equal(report.result, 'rebuilt');
  assert.equal(report.manifest.sourceCommit, FOUNDRY_SOURCE);
  assert.equal(report.manifest.sha256, f.summary.manifestSha256);
  assert.equal(report.requestedBlock, '20');
  assert.equal(report.confirmations, 2);

  // Verify persisted metadata has exact 5 roles + be06Verification='verified' + exact sourceCommit
  const verifiedRow = await targetPool.query(
    `SELECT d.governance_config->>'be06Verification' AS ver,
            d.governance_config->>'sourceCommit' AS src,
            d.governance_config->>'manifestFormat' AS fmt,
            (SELECT count(*)::int FROM deployment_contracts c WHERE c.deployment_id=d.deployment_id) AS role_count
     FROM deployments d WHERE d.deployment_id=$1`,
    [report.target.deploymentId],
  );
  assert.equal(verifiedRow.rows[0].ver, 'verified');
  assert.equal(verifiedRow.rows[0].src, FOUNDRY_SOURCE);
  assert.equal(verifiedRow.rows[0].fmt, 'dao-budget-sepolia-governance-v1');
  assert.equal(verifiedRow.rows[0].role_count, 5);

  // 4. Compare referencePool vs rebuilt targetPool at exact same H=20
  const compared = await compareDatabases({
    referencePool,
    rebuildPool: targetPool,
    config: manifest.config,
    atBlock,
    rpc,
  });
  assert.equal(compared.result, 'equal');
  assert.equal(compared.mismatches.length, 0);
  assert.equal(compared.chainCrossCheck.reference, 'PASS');
  assert.equal(compared.chainCrossCheck.rebuild, 'PASS');

  // 5. Re-running rebuild into now-nonempty targetPool MUST fail closed with BE06_TARGET_NOT_EMPTY
  await assert.rejects(
    rebuildDatabase({ manifest, atBlock, rpc, referencePool, targetPool }),
    { code: 'BE06_TARGET_NOT_EMPTY' },
  );

  // 6. Verify HTTP API readiness directly against rebuilt targetPool
  const api = createApiServer({ pool: targetPool, cursorSecret: 'synthetic-foundry-be06-api-test-0123456789012345' });
  try {
    await new Promise((resolve, reject) => {
      api.once('error', reject);
      api.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${api.address().port}/api`;
    const params = new URLSearchParams({ chainId: '11155111', deploymentId: report.target.deploymentName });
    const health = await (await fetch(`${base}/health?${params}`)).json();
    assert.equal(health.data.database, 'up');
    assert.equal(health.data.publication, 'ready');
  } finally {
    if (api.listening) await new Promise(resolve => api.close(resolve));
  }
});
