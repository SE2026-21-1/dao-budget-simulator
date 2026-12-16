import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createRehearsalDatabases, createRehearsalReport, finishRehearsalReport, parseRehearsalArguments, runLocalRehearsal, verifyFrontendHandoff } from '../scripts/sc10_local_rehearsal.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('rehearsal CLI rejects caller transports, wallet inputs and ambiguous options before acquiring resources', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-rehearsal-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const extra of [['--rpc', 'http://127.0.0.1:8545'], ['--database-url', 'postgresql://localhost/demo'],
    ['--private-key', 'PUBLIC_TEST_STRING_NOT_A_KEY'], ['--output', join(directory, 'second')]]) {
    const output = join(directory, 'evidence');
    const result = await new Promise(done => execFile(process.execPath,
      [join(root, 'scripts/sc10_local_rehearsal.mjs'), '--output', output, ...extra],
      { timeout: 5000 }, (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr })));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Usage:/);
    assert.deepEqual(await readdir(directory), [], 'Rejected invocation must not create evidence or start resources');
  }
});

test('rehearsal refuses preexisting evidence without changing historical bytes', async t => {
  const output = await mkdtemp(join(tmpdir(), 'sc10-rehearsal-retained-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  const bytes = Buffer.from('retained historical report\n');
  await writeFile(join(output, 'report.json'), bytes);
  await assert.rejects(runLocalRehearsal({ output }), error => error.code === 'EEXIST');
  assert.deepEqual(await readFile(join(output, 'report.json')), bytes);
  assert.deepEqual(await readdir(output), ['report.json']);
});

test('browser configuration cannot select relative executable/module or run without an owned database', () => {
  for (const args of [
    ['--output', '/tmp/new', '--postgres-bin', 'relative/bin'],
    ['--output', '/tmp/new', '--browser-module', '/tmp/playwright/index.mjs'],
    ['--output', '/tmp/new', '--browser-module', '/tmp/playwright/index.mjs', '--chrome-bin', '/usr/bin/chrome'],
    ['--output', '/tmp/new', '--postgres-bin', '/tmp/pg/bin', '--browser-module', 'relative/index.mjs', '--chrome-bin', '/usr/bin/chrome'],
  ]) assert.throws(() => parseRehearsalArguments(args));
});

test('a responsive foreign PostgreSQL session is rejected before either database is created', async () => {
  const statements = [];
  const foreign = {
    async query(sql) {
      statements.push(sql);
      return { rows: [{ cluster_name: 'sc10_other_invocation' }] };
    },
  };
  await assert.rejects(createRehearsalDatabases(foreign, 'sc10_this_invocation'), /not owned/);
  assert.deepEqual(statements, ['SHOW cluster_name']);
});

function localPublication() {
  const address = digit => `0x${digit.repeat(40)}`;
  const links = { governor: address('a'), timelock: address('b'), governanceToken: address('c'),
    treasury: address('d'), budgetToken: address('e') };
  const target = { deploymentId: '47', deploymentName: 'be06-local-rehearsal' };
  const context = { chainId: '31337', deploymentId: target.deploymentId, dataKind: 'chain',
    asOfBlock: '31', asOfBlockHash: `0x${'12'.repeat(32)}`, asOfTimestamp: '1800000901', snapshotRevision: 'local-revision' };
  const api = () => ({ ...context, deploymentId: target.deploymentName, sync: { status: 'synced' } });
  const rebuilt = { target, projection: { context }, chainMetadata: { links } };
  const health = { context: api(), data: { status: 'ok', database: 'up', indexer: 'synced', publication: 'ready',
    publicationBlock: '31', projectionStatus: 'current', projectionLagBlocks: '0', rawDecodeComplete: true } };
  const summary = { context: api(), data: {
    governance: { governor: address('A'), timelock: links.timelock, govToken: { address: links.governanceToken } },
    treasury: { address: links.treasury, token: { address: links.budgetToken } },
  } };
  return { rebuilt, health, summary };
}

test('frontend uses the registered name, not the SQL key, and all five BE06 roles at one healthy publication', () => {
  const { rebuilt, health, summary } = localPublication();
  const { links } = rebuilt.chainMetadata;
  assert.deepEqual(verifyFrontendHandoff(rebuilt, health, summary), {
    VITE_CHAIN_ID: '31337', VITE_DEPLOYMENT_ID: rebuilt.target.deploymentName,
    VITE_GOVERNOR_ADDRESS: links.governor, VITE_TIMELOCK_ADDRESS: links.timelock,
    VITE_TREASURY_ADDRESS: links.treasury, VITE_GOV_TOKEN_ADDRESS: links.governanceToken, VITE_BUD_TOKEN_ADDRESS: links.budgetToken,
  });
  for (const change of [
    { chainId: '11155111' }, { deploymentId: rebuilt.target.deploymentId }, { dataKind: 'fixture' },
    { asOfBlock: '32' }, { asOfBlockHash: `0x${'34'.repeat(32)}` }, { snapshotRevision: 'different' },
    { sync: { status: 'lagging' } },
  ]) {
    const wrong = { ...summary.context, ...change };
    assert.throws(() => verifyFrontendHandoff(rebuilt, { ...health, context: wrong }, summary), /Health differs/);
    assert.throws(() => verifyFrontendHandoff(rebuilt, health, { ...summary, context: wrong }), /Pinned summary differs/);
  }
  for (const change of [{ rawDecodeComplete: false }, { publicationBlock: '30' }, { projectionLagBlocks: '1' }, { status: 'degraded' }])
    assert.throws(() => verifyFrontendHandoff(rebuilt, { ...health, data: { ...health.data, ...change } }, summary), /not ready/);
});

test('an otherwise healthy same-H summary cannot substitute or omit a frontend role', () => {
  const { rebuilt, health, summary } = localPublication();
  const { governance, treasury } = summary.data;
  for (const [object, key] of [[governance, 'governor'], [governance, 'timelock'], [governance.govToken, 'address'],
    [treasury, 'address'], [treasury.token, 'address']]) {
    const original = object[key];
    object[key] = `0x${'f'.repeat(40)}`;
    assert.throws(() => verifyFrontendHandoff(rebuilt, health, summary), /API roles differ/);
    delete object[key];
    assert.throws(() => verifyFrontendHandoff(rebuilt, health, summary), /API roles differ/);
    object[key] = original;
  }
});

test('local successes cannot satisfy unexecuted SC10 network/funding/export acceptance', () => {
  const report = createRehearsalReport();
  for (const name of ['syntheticAccounts', 'localBootstrap17', 'rolesBeforeAfterRenounce', 'delegation', 'treasurySeed',
    'TC01', 'TC02', 'postgres', 'localBe06Intake', 'indexer', 'api', 'apiRestart', 'workerRestart',
    'frontend', 'frontendTransportFailure', 'sameHFreshDatabaseRebuild', 'rebuildRefusesNonemptyTarget']) report.steps[name] = { status: 'PASS' };
  report.cleanup.status = 'PASS';
  finishRehearsalReport(report);
  assert.equal(report.status, 'PARTIAL_NOT_ACCEPTANCE');
  assert.equal(report.liveTestnet, 'LIVE_TESTNET_NOT_VERIFIED');
  assert.equal(report.steps.sc10SixFunding.status, 'NOT_RUN');
  assert.equal(report.steps.sc10Be06BundleIntake.status, 'NOT_RUN');
  report.steps.TC02 = { status: 'FAIL', error: 'Defeated payout observed' };
  finishRehearsalReport(report);
  assert.equal(report.status, 'FAIL', 'A genuine local failure must dominate partial acceptance');
});

test('real owned local rehearsal keeps exactly17 bootstrap and7 demo transactions on one canonical deployment', {
  skip: process.env.SC10_LOCAL_REHEARSAL_TEST !== '1' ? 'Explicit SC10_LOCAL_REHEARSAL_TEST=1 and built production artifacts required; no Anvil by default' : false,
  timeout: 30000,
}, async t => {
  const parent = await mkdtemp(join(tmpdir(), 'sc10-rehearsal-chain-'));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const report = await runLocalRehearsal({ output: join(parent, 'evidence') });
  assert.equal(report.status, 'PARTIAL_NOT_ACCEPTANCE', JSON.stringify(report.steps));
  assert.equal(report.steps.localBootstrap17.status, 'PASS');
  assert.equal(report.steps.TC01.status, 'PASS');
  assert.equal(report.steps.TC02.status, 'PASS');
  assert.equal(report.manifest.receipts.length, 17);
  assert.equal(report.receipts.length, 7);
  assert.equal(report.steps.TC01.evidence.forVotes, '700000000000000000000');
  assert.equal(report.steps.TC02.evidence.forVotes, '100000000000000000000');
  assert.equal(report.steps.TC02.evidence.paid, false);
  assert.equal(report.cleanup.status, 'PASS');
  assert.equal(report.steps.sc10FundingEvidence.status, 'NOT_RUN');
  assert.equal(report.steps.postgres.status, 'NOT_RUN');
});
