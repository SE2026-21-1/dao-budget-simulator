#!/usr/bin/env node
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer, Socket } from 'node:net';
import { once } from 'node:events';
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { flags, readPublic } from './sc10_case_cli.mjs';
import { readCasePrivateFile } from './sc10_case_signers.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { waitConfirmed } from './governance_sepolia.mjs';
import { loadProject } from './governance_local.mjs';
import { operationalClock } from './sc10_option_b_clock.mjs';
import { admission, inventory, verifyInstallation, rowAuthority } from './sc10_option_b_authority.mjs';
import { campaignMessage, campaignReviewer, verifyCampaign } from './sc10_option_b_campaign_authority.mjs';
import { openProvider, transport } from './sc10_option_b_provider.mjs';
import { executeRow } from './sc10_option_b.mjs';
import { estimateOffer } from './sc10_case_execution.mjs';
import { fences, reopen, verifyAnchor, verifyLineage } from './sc10_option_b_campaign.mjs';
import { orderFor } from '../tests/helpers/sc10-b-guard.mjs';
import { historicalGetters } from './sc10_canonical_getters.mjs';
import { digest, ledger, operationalCustody, operationalReviewer, steps } from '../tests/helpers/sc10-b-ledger.mjs';

const SAFE_ERROR_PREFIXES = Object.freeze([
  'F1_', 'ACCOUNT_', 'PROVIDER_', 'INTAKE_', 'CASE_', 'CLOCK_', 'CHAIN_',
  'NONCE_', 'BALANCE_', 'FEE_', 'GAS_', 'RESERVE_', 'JOURNAL_',
  'INSTALLATION_', 'INVENTORY_', 'OPTION_B_', 'CAMPAIGN_', 'K2_', 'REORG_', 'HEAD_',
  'READ_', 'INVALID_', 'UNSUPPORTED_', 'RPC_', 'HISTORICAL_', 'RESPONSE_', 'TRANSPORT_',
]);
const STAGE_CATEGORIES = Object.freeze({
  admission: 'ADMISSION',
  inventory: 'INVENTORY',
  clock: 'CLOCK',
  'provider-init': 'PROVIDER_INITIALIZATION',
  'provider-quarantine': 'PROVIDER_QUARANTINE',
  'chain-anchor': 'CHAIN_BINDING',
  'journal-fences': 'JOURNAL',
  'journal-reopen': 'JOURNAL',
  'row-binding': 'TRANSACTION_BINDING',
  'provider-quote': 'PROVIDER_RPC',
  'reopen-rpc': 'PROVIDER_RPC',
  gas: 'GAS_ESTIMATION',
  balance: 'BALANCE_RESERVE',
  'clock-final': 'CLOCK',
});
const safeCode = value => typeof value === 'string' && SAFE_ERROR_PREFIXES.some(prefix => value.startsWith(prefix))
  ? value.slice(0, 80) : null;
export function sanitizedPreflightError(error, stage = 'unknown') {
  const status = Number.isInteger(error?.status) ? error.status : null;
  const code = status === 429 ? 'PROVIDER_HTTP_429'
    : error?.name === 'AbortError' || ['ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT'].includes(error?.code)
      ? 'PROVIDER_TIMEOUT' : safeCode(error?.code) ?? safeCode(error?.message) ?? 'OPERATION_FAILED';
  return { status: 'HOLD', code, category: STAGE_CATEGORIES[stage] ?? 'OPERATION', stage, resend: false };
}

const usage = `node --import tsx scripts/sc10_option_b_cli.mjs inspect | rehearse | validate | prepare | reconcile | preflight-f1 | execute | execute-funding-campaign | execute-m3m4 | prepare-funding-campaign | prepare-m3m4-campaign | export
rehearse: isolated disposable Anvil only (SC10_CASE_SOURCE_ROOT, SC10_CASE_ANVIL).
validate: --directory DIR --source-root E17 --inventory-sha256 HASH (public files only).
prepare-funding-campaign / prepare-m3m4-campaign: offline only; writes the exact issuer message, never signs or sends.
Other commands require separately installed trust, the validate arguments and --provider-file PATH.
prepare reserves both fixed fences once. For subsequent calls supply --count N --seal HASH retained independently.
execute: one row only; --signer-config PATH, anonymous password fd3 and detached TV4 decision socket fd4.
execute-funding-campaign: one bounded campaign authorization for the exact remaining M2 funding rows; --signer-config PATH and --campaign-authorization PATH.
execute-m3m4: one bounded campaign authorization for the exact 17 M3/M4 rows; --signer-config PATH and --campaign-authorization PATH.
No command installs authority or substitutes a caller-selected public key.`;

function rehearsal() {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1',
    'tests/sc10-b-operational.integration.mjs', 'tests/sc10-b-sessions.integration.mjs'], {
    cwd: join(import.meta.dirname, '..'), stdio: 'inherit', env: { PATH: process.env.PATH,
      SC10_CASE_SOURCE_ROOT: process.env.SC10_CASE_SOURCE_ROOT, SC10_CASE_ANVIL: process.env.SC10_CASE_ANVIL,
      SC10_OPTION_C_LOCAL: '1' },
  });
  assert.equal(result.status, 0, 'REHEARSAL_FAILED');
  return { status: 'OWNED_ANVIL_ONLY', realTransactionAuthority: false };
}

// Public signature requests only. The detached TV4 agent must authorize the
// reviewed row and its dependent quote, not expose its Ed25519 key to TV1.
export function decisionChannel(socket) {
  const replies = createInterface({ input: socket, crlfDelay: Infinity })[Symbol.asyncIterator]();
  let issued = -1;
  const attest = async bytes => {
    assert.ok(issued >= 0 && ++issued <= 2, 'DECISION_REPLAY');
    socket.setTimeout(15000, () => socket.destroy());
    socket.write(JSON.stringify({ ordinal: issued, messageBase64: bytes.toString('base64') }) + '\n');
    const { done, value } = await replies.next();
    socket.setTimeout(0);
    assert.ok(!done && /^[a-f0-9]{128}$/.test(value), 'DETACHED_SIGNATURE_REQUIRED');
    return value;
  };
  attest.approve = async request => {
    assert.equal(issued, -1, 'DECISION_REPLAY');
    issued = 0;
    socket.write(JSON.stringify({ ordinal: 0, request }) + '\n');
    const { done, value } = await replies.next();
    assert.ok(!done && value === `APPROVE_ONCE ${request.grant}`, 'REVIEW_REQUIRED');
    return value;
  };
  return attest;
}

function milestone(index) {
  if (index < 6) return 'M2_FUNDING';
  if (index < 11) return 'M3_CREATION';
  if (index < 23) return 'M4_BOOTSTRAP';
  return 'M5_DEMO';
}

async function ownerRow(state, io, root, signerConfig, campaign = undefined) {
  const { directory, disk, index, binding, original, plan } = state;
  const { now } = io;
  const activation = campaign ? campaign.activation : parsePublicJson(await readPublic(join(directory, `activation-${index}.json`)));
  const authorized = campaign ? campaign.checkAuthority : rowAuthority(root.issuerPublicKey, binding, index, disk.pin().seal, activation);
  const socket = campaign ? undefined : new Socket({ fd: 4, readable: true, writable: true });
  const attest = campaign ? undefined : decisionChannel(socket);
  try {
    const { decide } = campaign ? {} : operationalReviewer(plan, now, binding.review, attest);
    const prepareSigner = operationalCustody(original, signerConfig, binding, plan);
    function checkAuthority(margin = 0) {
      assert.ok(!lstatSync(join(directory, 'REVOKED'), { throwIfNoEntry: false }), 'REVOKED');
      const at = now();
      if (!campaign) assert.ok(at - 500 >= activation.createdAt, 'ACTIVATION_NOT_YET_VALID');
      authorized(margin + 500);
    }
    const result = await executeRow(state, { ...io, now, campaign, decide, prepareSigner, checkAuthority,
      approve: attest?.approve,
      activate(openedAt) { authorized(openedAt); return activation; },
      drain: () => io.align(now), waitForK2: hash => waitConfirmed(io.rpc, hash),
      checkpoint(pin, phase) { console.error(JSON.stringify({ phase, pin })); },
    });
    return { status: 'CONFIRMED_K2', milestone: milestone(index), index, pin: disk.pin(), transactionHash: result.record.transactionHash,
      timing: result.timing, peak: io.budget.peak(), ...io.budget.totals(), gate: result.gate };
  } finally { socket?.destroy(); }
}

async function executeM3M4(state, io, root, signerConfig, authorization) {
  const { binding, plan } = state;
  const campaign = campaignReviewer(binding, plan, authorization, io.now);
  let current = state;
  assert.equal(current.index, 6, 'M3_M4_PREFIX_REQUIRED');
  while (current.index < 23) {
    const result = await ownerRow(current, { ...io, campaign }, root, signerConfig, campaign);
    current.gate = result.gate;
    current.index = result.index + 1;
  }
  return { status: 'M3_M4_CONFIRMED_K2', rows: current.records.length - 6, pin: current.disk.pin(), gate: current.gate };
}

async function executeFundingCampaign(state, io, root, signerConfig, authorization) {
  const { binding, plan } = state;
  const campaign = campaignReviewer(binding, plan, authorization, io.now);
  let current = state;
  assert.equal(current.index, authorization.fromPrefix, 'M2_FUNDING_PREFIX_MISMATCH');
  while (current.index < authorization.toPrefix) {
    const result = await ownerRow(current, { ...io, campaign }, root, signerConfig, campaign);
    current.gate = result.gate;
    current.index = result.index + 1;
  }
  return { status: 'M2_FUNDING_CONFIRMED_K2', rows: current.records.length - authorization.fromPrefix,
    fromPrefix: authorization.fromPrefix, toPrefix: authorization.toPrefix, pin: current.disk.pin(), gate: current.gate };
}

// Linux abstract sockets are kernel-released on process death. This prevents
// concurrent local executors without equating lock release with tail clearance.
export async function exclusive(run) {
  assert.equal(process.platform, 'linux');
  const lock = createServer(socket => socket.destroy());
  lock.listen('\0dao-budget-sc10-option-b-11155111');
  await once(lock, 'listening');
  try { return await run(); }
  finally { lock.close(); }
}

export async function main([command = 'inspect', ...args]) {
  if (command === 'inspect' || command === '--help') return { status: 'HOLD', canSign: false, canSend: false, usage };
  if (command === 'rehearse') {
    assert.equal(args.length, 0);
    return rehearsal();
  }
  if (['prepare-funding-campaign', 'prepare-m3m4-campaign'].includes(command)) {
    const required = ['--directory', '--source-root', '--inventory-sha256', '--created-at', '--expires-at', '--message'];
    const a = flags(args, command === 'prepare-funding-campaign' ? [...required, '--from-prefix', '--to-prefix'] : required);
    const campaign = await inventory(a['--directory'], a['--source-root'], a['--inventory-sha256']);
    const scope = command === 'prepare-funding-campaign' ? 'M2_FUNDING' : 'M3_M4';
    const createdAt = Number(a['--created-at']), expiresAt = Number(a['--expires-at']);
    const authorization = { format: 'sc10-option-b-campaign-v1', scope, createdAt, expiresAt,
      ...(scope === 'M2_FUNDING' ? { fromPrefix: Number(a['--from-prefix']), toPrefix: Number(a['--to-prefix']) } : {}) };
    const message = campaignMessage(campaign.binding, campaign.plan, authorization);
    await writeFile(a['--message'], message, { flag: 'wx', mode: 0o600 });
    return { status: 'CAMPAIGN_MESSAGE_READY', scope, fromPrefix: authorization.fromPrefix ?? 6,
      toPrefix: authorization.toPrefix ?? 23, message: a['--message'], bytes: message.length };
  }
  const offline = command === 'validate';
  const admissionCommand = command === 'preflight-f1' ? 'reconcile'
    : ['execute-m3m4', 'execute-funding-campaign'].includes(command) ? 'execute' : command;
  const trust = offline ? undefined : admission(admissionCommand);
  const campaignCommand = ['execute-m3m4', 'execute-funding-campaign'].includes(command);
  const a = flags(args, ['--directory', '--source-root', '--inventory-sha256', ...(offline ? [] : ['--provider-file']),
    ...(offline || command === 'prepare' ? [] : ['--count', '--seal']),
    ...(['execute', 'execute-m3m4', 'execute-funding-campaign'].includes(command) ? ['--signer-config'] : []),
    ...(campaignCommand ? ['--campaign-authorization'] : [])]);
  const campaign = await inventory(a['--directory'], a['--source-root'], a['--inventory-sha256']);
  const { directory, binding, plan } = campaign;
  if (offline) return { status: 'VALIDATED_NOT_AUTHORIZED', rows: plan.length, campaignId: binding.campaignId };
  const grant = parsePublicJson(await readPublic(join(directory, 'installation.json')));
  verifyInstallation(trust, binding, grant.signature);
  if (campaignCommand) {
    assert.ok(a['--campaign-authorization'], 'CAMPAIGN_AUTHORIZATION_REQUIRED');
    campaign.authorization = verifyCampaign(trust.issuerPublicKey, binding, plan,
      parsePublicJson(await readPublic(a['--campaign-authorization'])));
    assert.equal(campaign.authorization.scope, command === 'execute-funding-campaign' ? 'M2_FUNDING' : 'M3_M4',
      'CAMPAIGN_SCOPE');
  }
  return exclusive(() => operate(command, campaign, trust, a));
}

async function readF1Prefix(campaign, pin, issuerPublicKey) {
  const disk = await ledger(campaign.directory, campaign.binding, campaign.plan, pin);
  const entries = await disk.read();
  verifyLineage(entries, campaign.binding, issuerPublicKey, campaign.plan);
  assert.equal(entries.length, 0, 'F1_PREFIX_NONZERO');
  return { disk, entries };
}
async function openEmptyFundingState(campaign, pin, issuerPublicKey) {
  const prefix = await readF1Prefix(campaign, pin, issuerPublicKey);
  return {
    state: { ...campaign, index: 0, disk: prefix.disk, records: [], history: historicalGetters() },
    checkEffect() {},
  };
}

async function preflightF1(campaign, trust, a, provider) {
  const count = Number(a['--count']);
  assert.equal(count, 0, 'F1_PREFIX_REQUIRED');
  assert.match(a['--seal'], /^[a-f0-9]{64}$/, 'F1_SEAL_REQUIRED');
  const stage = { value: 'admission' };
  const run = async (name, action) => {
    stage.value = name;
    try { return await action(); }
    catch (error) { error.sc10Stage ??= name; throw error; }
  };
  const clock = operationalClock();
  await run('clock', () => clock());
  await run('provider-quarantine', () => provider.drain());
  await run('chain-anchor', () => verifyAnchor(campaign, provider.rpc, false));
  await run('journal-fences', () => fences(campaign, false));
  const pin = { count, seal: a['--seal'] };
  const prefix = await run('journal-reopen', () => readF1Prefix(campaign, pin, trust.issuerPublicKey));
  assert.equal(prefix.entries.length, 0, 'F1_PREFIX_NONZERO');
  const operation = campaign.plan[0];
  assert.equal(operation.stage, 'FUNDING', 'F1_STAGE');
  assert.equal(operation.nonce, '0', 'F1_NONCE');
  await run('row-binding', async () => {
    const [senderCode, recipientCode, latestNonce, pendingNonce] = await Promise.all([
      provider.rpc('eth_getCode', [operation.from, 'latest']),
      provider.rpc('eth_getCode', [operation.to, 'latest']),
      provider.rpc('eth_getTransactionCount', [operation.from, 'latest']),
      provider.rpc('eth_getTransactionCount', [operation.from, 'pending']),
    ]);
    assert.equal(senderCode, '0x', 'SENDER_CODE_DRIFT');
    assert.equal(recipientCode, '0x', 'RECIPIENT_CODE_DRIFT');
    assert.equal(BigInt(latestNonce), BigInt(operation.nonce), 'F1_NONCE');
    assert.equal(BigInt(pendingNonce), BigInt(operation.nonce), 'F1_PENDING_NONCE');
  });
  await run('provider-quote', () => provider.readyForQuote());
  const observations = [];
  const rpc = async (method, params = []) => {
    const value = await provider.rpc(method, params);
    if (['eth_gasPrice', 'eth_getBlockByNumber', 'eth_estimateGas'].includes(method))
      observations.push({ method, params, result: method === 'eth_estimateGas' ? String(BigInt(value))
        : method === 'eth_getBlockByNumber' ? { baseFeePerGas: value?.baseFeePerGas ?? null, gasLimit: value?.gasLimit ?? null } : String(BigInt(value)) });
    return value;
  };
  const price = await run('gas', () => estimateOffer(rpc, campaign.context,
    orderFor(operation, campaign.binding.review), operation));
  const pending = observations.filter(row => row.method === 'eth_getBlockByNumber').at(-1);
  const estimate = observations.find(row => row.method === 'eth_estimateGas');
  assert.ok(estimate && pending, 'F1_ESTIMATE_MISSING');
  const paddedGas = (BigInt(estimate.result) * 120n + 99n) / 100n;
  assert.ok(paddedGas <= BigInt(operation.gasLimit), 'F1_GAS_HEADROOM');
  const balance = BigInt(await run('balance', () => rpc('eth_getBalance', [operation.from, 'latest'])));
  const maximumDebit = BigInt(operation.valueWei) + BigInt(operation.gasLimit) * BigInt(price);
  assert.ok(balance >= maximumDebit, 'F1_BALANCE_RESERVE');
  await run('clock-final', () => clock());
  return {
    status: 'F1_PREFLIGHT_PASS',
    signerLoaded: false,
    broadcast: false,
    row: { index: 0, stage: operation.stage, from: operation.from, to: operation.to, nonce: operation.nonce,
      valueWei: operation.valueWei, data: operation.data, gasLimit: operation.gasLimit },
    gas: { estimate: estimate.result, padded: String(paddedGas), price: String(price),
      baseFee: pending.result?.baseFeePerGas ?? null, feeCap: campaign.context.profile.policy.feeCapWei,
      maximumDebit: String(maximumDebit), balance: String(balance) },
    pin,
    provider: provider.budget.totals(),
  };
}

async function operate(command, campaign, trust, a) {
  const { directory } = campaign;
  const endpoint = (await readCasePrivateFile(a['--provider-file'])).toString('utf8').trim();
  const provider = await openProvider(directory, transport(trust.providerOrigin, endpoint));
  try {
    if (command === 'preflight-f1') return await preflightF1(campaign, trust, a, provider);
    return await session(command, campaign, trust, a, provider, operationalClock);
  } finally { await provider.close(); }
}

// Only the disposable fixture can exercise the operator pipeline without an
// installed issuer. It cannot select an endpoint, install a key or export.
export async function rehearseRow(campaign, trust, pin, provider, now) {
  const { directory, original, binding, plan } = campaign;
  assert.equal(original.profile.caseId, `sc10-synthetic-owned-fork-${original.accounts.deployer.slice(2).toLowerCase()}`);
  assert.ok(original.profile.demo.every(op => op.from === original.accounts[op.role]));
  assert.equal(binding.review.packetSha256, digest(plan));
  assert.equal(binding.pins.providerOrigin, 'https://owned.invalid');
  assert.ok(binding.synthetic && binding.localGenesis && binding.realTransactionAuthority === false);
  const grant = parsePublicJson(await readPublic(join(directory, 'installation.json')));
  verifyInstallation(trust, binding, grant.signature);
  const stage = plan[pin.count / steps.length]?.stage;
  return exclusive(() => session(stage ? 'execute' : 'reconcile', campaign, trust, {
    '--count': pin.count, '--seal': pin.seal, '--signer-config': join(directory, `synthetic-${stage}.json`),
  }, provider, () => now, true));
}

async function session(command, campaign, trust, a, provider, clock, disposable = false) {
  const { directory, binding, plan, root, original } = campaign;
  await provider.drain();
  const emptyFundingStart = ['execute', 'execute-funding-campaign'].includes(command) && Number(a['--count']) === 0;
  await verifyAnchor(campaign, provider.rpc, !emptyFundingStart);
  if (!disposable) await fences(campaign, command === 'prepare');
  if (command === 'prepare') {
    const disk = await ledger(directory, binding, plan);
    return { status: 'RESERVED', pin: disk.pin() };
  }
  const pin = { count: Number(a['--count']), seal: a['--seal'] };
  campaign.source = await loadProject(root);
  let lastNow = Date.now();
  const monotonicNow = () => {
    const at = Date.now();
    assert.ok(at >= lastNow, 'CLOCK_ROLLBACK');
    lastNow = at;
    return at;
  };
  const mark = (index, stage) => console.error(`${index}: ${stage}`);
  const io = { ...provider, now: Date.now, mark, local(index, stage, run) { mark(index, stage); return run(); } };
  const result = emptyFundingStart
    ? await openEmptyFundingState(campaign, pin, trust.issuerPublicKey)
    : await reopen(campaign, pin, trust.issuerPublicKey, io, command === 'reconcile');
  if (result.status) return result;
  const { state, checkEffect } = result;
  if (command === 'reconcile') return { status: 'VERIFIED_PREFIX', rows: state.index, pin };
  if (command === 'export') {
    assert.equal(state.index, 23, 'SETUP_REQUIRED');
    const { exportDeployment } = await import('./sc10_option_b_export.mjs');
    return exportDeployment({ directory, context: original, source: campaign.source, records: state.records,
      proof: state.gate.proof, seal: pin.seal, rpc: provider.rpc });
  }
  if (command === 'execute-funding-campaign') {
    assert.ok(trust.milestones.includes('M2_FUNDING'), 'M2_FUNDING_NOT_AUTHORIZED');
    return executeFundingCampaign(state, { ...io, now: monotonicNow, checkEffect }, root, a['--signer-config'],
      campaign.authorization);
  }
  if (command === 'execute-m3m4') {
    assert.ok(trust.milestones.includes('M3_CREATION') && trust.milestones.includes('M4_BOOTSTRAP'),
      'M3_M4_NOT_AUTHORIZED');
    return executeM3M4(state, { ...io, now: monotonicNow, checkEffect }, root, a['--signer-config'], campaign.authorization);
  }
  assert.equal(command, 'execute');
  assert.ok(trust.milestones.includes(milestone(state.index)), 'MILESTONE_NOT_AUTHORIZED');
  return ownerRow(state, { ...io, now: clock(), checkEffect }, root, a['--signer-config']);
}

if (import.meta.main) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)))); }
  catch (error) {
    console.error(JSON.stringify(sanitizedPreflightError(error, error?.sc10Stage ?? 'cli')));
    process.exitCode = 1;
  }
}
