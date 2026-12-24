// Each authorized row runs in a new process. Synthetic credentials, no remote URL.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { encryptKeystoreJson, toQuantity } from 'ethers';
import { PROFILE_TTL480 } from '../scripts/sc10_authority_policy.mjs';
import { SOURCE } from '../scripts/sc10_case_profile.mjs';
import { serveOwner, signActivation, signInventory } from '../scripts/sc10_option_b_owner.mjs';
import { createOfflineCase, freshDisposableCase, SOURCE_ROOT } from './helpers/sc10-case-fork.mjs';
import { digest, ledger, steps, verifySigned } from './helpers/sc10-b-ledger.mjs';
import { authenticate, enroll } from './helpers/sc10-b-evidence.mjs';
import { governance } from './helpers/sc10-b-demo.mjs';

function authority() {
  const pair = generateKeyPairSync('ed25519');
  return { publicKey: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('hex'),
    sign: bytes => sign(null, bytes, pair.privateKey).toString('hex'), enroll: review => enroll(review, pair.privateKey) };
}

async function stores(node, wallets, context, t) {
  const { profile: { caseId, owner }, accountsSha256 } = context;
  const root = await mkdtemp(join(node.directory, 'disposable-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const roles = ['deployer', 'funding', 'A', 'B', 'C', 'D', 'caller'];
  for (const role of roles) {
    const { address, privateKey } = wallets[role];
    const bytes = await encryptKeystoreJson({ address, privateKey }, 'DISPOSABLE_ONLY', { scrypt: { N: 2, r: 8, p: 1 } });
    await writeFile(join(root, role), bytes, { mode: 0o600, flag: 'wx' });
  }
  for (const [stage, count] of Object.entries({ FUNDING: 1, BOOTSTRAP: 6, DEMO: 7 })) {
    const signers = Object.fromEntries(roles.slice(0, count).map(role => [role, { path: join(root, role) }]));
    await node.save(`synthetic-${stage}.json`, { format: 'dao-budget-sc10-case-signers-v1', caseId, owner,
      accountsSha256, deploymentSource: SOURCE, signers });
  }
}

test('detached owner, encrypted custody, full CLI cold replay across M2–M5', async t => {
  const node = await createOfflineCase();
  t.after(() => node.close());
  const { directory, rpc } = node;
  assert.equal(node.report.endpoint, null);
  t.diagnostic(directory);
  const { context, source, wallets } = await freshDisposableCase(node, PROFILE_TTL480);
  await stores(node, wallets, context, t);
  const { accounts, profile, profileSha256, accountsSha256 } = context;
  const plan = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const owner = authority(), issuer = authority();
  const review = { publicKey: owner.publicKey, packetSha256: digest(plan), quoteMs: 60000, loadMs: 20000, signMs: 13000, dispatchMs: 3000 };
  owner.enroll(review);
  const start = 3600000;
  const pins = await authenticate(context, review, Date.now() + start - 2000);
  const header = await rpc('eth_getBlockByNumber', ['latest', false]);
  const anchor = { number: String(BigInt(header.number)), hash: header.hash };
  const mine = count => rpc('anvil_mine', [toQuantity(count)]);
  await mine(2);
  const providerOrigin = 'https://owned.invalid';
  const trust = { caseId: profile.caseId, accountsSha256, issuerPublicKey: issuer.publicKey, providerOrigin,
    milestones: ['M2_FUNDING', 'M3_CREATION', 'M4_BOOTSTRAP', 'M5_DEMO'] };
  const inventory = { profileSha256, accountsSha256, providerOrigin, anchor, operator: owner.publicKey, source: SOURCE };
  const binding = { mode: 'SEPOLIA', synthetic: true, realTransactionAuthority: false, localGenesis: node.anchor.hash,
    profileSha256, accountsSha256, campaignId: `option-b-${profile.caseId}`, createdAt: pins.createdAt, anchor,
    pins: { providerOrigin, inventorySha256: digest(inventory), lifetimeMs: pins.lifetimeMs },
    review: { ...review, approvedTipWei: 1, enrollmentSha256: digest(pins.evidence.enrollment), installationSha256: digest(pins.evidence) },
    cap: profile.policy.feeCapWei, creates: profile.creates.map(c => c.address) };
  const installation = await signInventory(trust, binding, issuer.sign);
  await node.save('installation.json', installation);
  let pin = (await ledger(directory, binding, plan)).pin(), interactions = 0;
  const rows = [];
  async function run(index) {
    const op = plan[index], previous = pin.seal;
    const epoch = start + index * 600000; // all previous sessions are expired
    const now = () => Date.now() + epoch;
    let activation;
    if (op) {
      const createdAt = now() - 1000;
      activation = await signActivation(trust, binding, index, previous, { createdAt, expiresAt: createdAt + pins.lifetimeMs }, issuer.sign);
      await node.save(`activation-${index}.json`, activation);
      node.beginScenario(op.id, async tx => {
        const entry = JSON.parse(await readFile(join(directory, 'option-b-ledger', String(pin.count + 3)), 'utf8'));
        assert.equal(entry.phase, 'DISPATCHING');
        verifySigned(tx, op, binding.cap, entry.transactionHash);
      });
    }
    const child = spawn('bash', ['-c', 'exec "$@" 3< <(echo DISPOSABLE_ONLY)', 'disposable', process.execPath,
      'tests/helpers/sc10-b-row-child.mjs'], { cwd: new URL('../', import.meta.url),
      env: { PATH: process.env.PATH, SC10_OPTION_C_LOCAL: '1', SC10_CASE_SOURCE_ROOT: SOURCE_ROOT },
      stdio: ['ignore', 'ignore', 'pipe', 'ignore', 'pipe', 'ipc'] });
    let error = '', completed, pacingMs;
    child.stderr.on('data', bytes => { error = (error + bytes).slice(-2400); });
    const exit = once(child, 'close');
    child.on('message', async message => {
      if (message.completed) { ({ completed, pacingMs } = message); return; }
      const { id, method, params } = message;
      try {
        assert.ok(method.startsWith('eth_'));
        const result = await rpc(method, params);
        child.send({ id, result });
      } catch (e) { child.send({ id, error: e.code ?? 'LOCAL_RPC_FAILED' }); }
    });
    const decision = op && serveOwner(child.stdio[4], { trust, binding, plan, index, previous, installation, activation,
      now, sign: owner.sign, checkAuthority() { assert.equal(pin.seal, previous); },
      approve({ grant }) { interactions++; return `APPROVE_ONCE ${grant}`; } });
    child.send({ directory, binding, trust, pin, epoch });
    const [[code], failure] = await Promise.all([exit, decision && decision.catch(e => e)]);
    assert.equal(code, 0, `row ${index}: ${failure?.message ?? ''} ${error}`);
    if (failure) throw failure;
    if (!op) return completed;
    assert.equal(completed.status, 'CONFIRMED_K2');
    assert.equal(completed.index, index);
    assert.equal(completed.milestone, trust.milestones[index < 6 ? 0 : index < 11 ? 1 : index < 23 ? 2 : 3]);
    assert.equal(completed.pin.count, pin.count + steps.length);
    assert.ok(completed.peak <= 2400 && completed.timing.criticalCU <= 2400);
    pin = completed.pin;
    rows.push({ ...completed, pacingMs });
    const { record } = await (await ledger(directory, binding, plan, pin)).current();
    assert.equal(record.transactionHash, completed.transactionHash);
    return record;
  }
  for (let i = 0; i < 23; i++) await run(i);
  const demo = await governance({ profile, accounts, source, rpc, mine, execute: i => run(i + 23) });
  const final = await run(30);
  assert.equal(final.status, 'DEMO_VERIFIED');
  assert.deepEqual(final.demo.proposals, demo.proposals);
  assert.equal(interactions, 30);
  assert.equal(node.report.sends.length, 30);
  assert.equal(new Set(node.report.sends.map(row => row.hash)).size, 30);
  assert.equal(node.report.remoteMutations, 0);
  const summary = { scope: 'SYNTHETIC_ONLY', interactions, attempts: rows.reduce((n, row) => n + row.attempts, 0),
    cu: rows.reduce((n, row) => n + row.cu, 0), peak: Math.max(...rows.map(row => row.peak)),
    pacingMs: rows.reduce((n, row) => n + row.pacingMs, 0), treasury: demo.treasuryBUD, recipient: demo.recipientBUD };
  await node.save('cold-rows.json', { summary, rows });
  t.diagnostic(JSON.stringify(summary));
});
