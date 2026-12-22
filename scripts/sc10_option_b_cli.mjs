#!/usr/bin/env node
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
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
import { telemetry } from './sc10_nts.mjs';
import { admission, inventory, verifyInstallation, rowAuthority } from './sc10_option_b_authority.mjs';
import { fences, reopen, verifyAnchor } from './sc10_option_b_campaign.mjs';
import { pacedProvider, transport } from './sc10_option_b_provider.mjs';
import { executeRow } from './sc10_option_b.mjs';
import { ledger, operationalCustody, operationalReviewer } from '../tests/helpers/sc10-b-ledger.mjs';

const usage = `node --import tsx scripts/sc10_option_b_cli.mjs inspect | rehearse | validate | prepare | reconcile | execute | export
rehearse: isolated disposable Anvil only (SC10_CASE_SOURCE_ROOT, SC10_CASE_ANVIL).
validate: --directory DIR --source-root E17 --inventory-sha256 HASH (public files only).
Other commands require separately installed trust, the validate arguments and --provider-file PATH.
prepare reserves both fixed fences once. For subsequent calls supply --count N --seal HASH retained independently.
execute: one row only; --signer-config PATH, owner TTY, anonymous password fd3 and TV4 decision socket fd4.
No command installs authority or substitutes a caller-selected public key.`;

function rehearsal() {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', 'tests/sc10-b-operational.integration.mjs'], {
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
  let issued = 0;
  return async bytes => {
    assert.ok(++issued <= 2, 'DECISION_REPLAY');
    socket.setTimeout(15000, () => socket.destroy());
    socket.write(JSON.stringify({ ordinal: issued, messageBase64: bytes.toString('base64') }) + '\n');
    const { done, value } = await replies.next();
    socket.setTimeout(0);
    assert.ok(!done && /^[a-f0-9]{128}$/.test(value), 'DETACHED_SIGNATURE_REQUIRED');
    return value;
  };
}

export function sessionClock(sample = telemetry) {
  const start = sample();
  let previous = start;
  return () => {
    const point = sample(), elapsed = point.mono - start.mono;
    assert.ok(point.synced && point.bootId === start.bootId && point.pid === start.pid &&
      point.wall >= previous.wall && point.mono >= previous.mono && point.boot >= previous.boot &&
      Math.abs(point.boot - start.boot - elapsed) <= 5 && Math.abs(point.wall - start.wall - elapsed) <= 5 + elapsed / 2000,
    'CLOCK_DISCONTINUITY');
    previous = point;
    return Math.floor(Math.max(point.wall, start.wall + elapsed));
  };
}

async function ownerRow(state, io, root, signerConfig) {
  assert.ok(process.stdin.isTTY && process.stderr.isTTY, 'OWNER_TTY_REQUIRED');
  const { directory, disk, index, binding, original, plan } = state;
  const now = sessionClock();
  const activation = parsePublicJson(await readPublic(join(directory, `activation-${index}.json`)));
  const authorized = rowAuthority(root.issuerPublicKey, binding, index, disk.pin().seal, activation);
  const socket = new Socket({ fd: 4, readable: true, writable: true });
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const { decide } = operationalReviewer(plan, now, binding.review, decisionChannel(socket));
    const prepareSigner = operationalCustody(original, signerConfig, binding, plan);
    function checkAuthority(margin = 0) {
      assert.ok(!lstatSync(join(directory, 'REVOKED'), { throwIfNoEntry: false }), 'REVOKED');
      authorized(now(), margin + 500);
    }
    const result = await executeRow(state, { ...io, now, decide, prepareSigner, checkAuthority,
      approve(request) {
        console.error(JSON.stringify(request));
        return terminal.question('Enter APPROVE_ONCE and the exact grant digest, or abort: ');
      },
      activate(openedAt) { authorized(openedAt); return activation; },
      drain: () => io.align(now), waitForK2: hash => waitConfirmed(io.rpc, hash),
      checkpoint(pin, phase) { console.error(JSON.stringify({ phase, pin })); },
    });
    return { status: 'CONFIRMED_K2', index, pin: disk.pin(), transactionHash: result.record.transactionHash,
      timing: result.timing, peak: io.budget.peak(), ...io.budget.totals() };
  } finally { terminal.close(); socket.destroy(); }
}

// Linux abstract sockets are kernel-released on process death. This prevents
// concurrent local executors without equating lock release with tail clearance.
export async function exclusive(run) {
  assert.equal(process.platform, 'linux');
  const lock = createServer(socket => socket.destroy());
  lock.listen('\\0dao-budget-sc10-option-b-11155111');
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
  assert.ok(['validate', 'prepare', 'execute', 'reconcile', 'export'].includes(command), 'UNKNOWN_COMMAND');
  const offline = command === 'validate';
  const trust = offline ? undefined : admission(command);
  const a = flags(args, ['--directory', '--source-root', '--inventory-sha256', ...(offline ? [] : ['--provider-file']),
    ...(offline || command === 'prepare' ? [] : ['--count', '--seal']), ...(command === 'execute' ? ['--signer-config'] : [])]);
  const campaign = await inventory(a['--directory'], a['--source-root'], a['--inventory-sha256']);
  const { directory, binding, plan } = campaign;
  if (offline) return { status: 'VALIDATED_NOT_AUTHORIZED', rows: plan.length, campaignId: binding.campaignId };
  const grant = parsePublicJson(await readPublic(join(directory, 'installation.json')));
  verifyInstallation(trust, binding, grant.signature);
  return exclusive(() => operate(command, campaign, trust, a));
}

async function operate(command, campaign, trust, a) {
  const { directory, binding, plan, root, original } = campaign;
  const endpoint = (await readCasePrivateFile(a['--provider-file'])).toString('utf8').trim();
  const provider = pacedProvider(transport(trust.providerOrigin, endpoint));
  await provider.drain();
  await verifyAnchor(campaign, provider.rpc);
  await fences(campaign, command === 'prepare');
  if (command === 'prepare') {
    const disk = await ledger(directory, binding, plan);
    return { status: 'RESERVED', pin: disk.pin() };
  }
  const pin = { count: Number(a['--count']), seal: a['--seal'] };
  campaign.source = await loadProject(root);
  const mark = (index, stage) => console.error(`${index}: ${stage}`);
  const io = { ...provider, now: Date.now, mark, local(index, stage, run) { mark(index, stage); return run(); } };
  const result = await reopen(campaign, pin, trust.issuerPublicKey, io, command === 'reconcile');
  if (result.status) return result;
  const { state, checkEffect } = result;
  if (command === 'reconcile') return { status: 'VERIFIED_PREFIX', rows: state.index, pin };
  if (command === 'export') {
    assert.equal(state.index, 23, 'SETUP_REQUIRED');
    const { exportDeployment } = await import('./sc10_option_b_export.mjs');
    return exportDeployment({ directory, context: original, source: campaign.source, records: state.records,
      proof: state.gate.proof, seal: pin.seal, rpc: provider.rpc });
  }
  return ownerRow(state, { ...io, checkEffect }, trust, a['--signer-config']);
}

if (import.meta.main) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)))); }
  catch (error) {
    // Never serialize an RPC error body, URL, signed transaction or signer input.
    const code = /^[A-Z][A-Z0-9_]{2,64}$/.test(error.message) ? error.message : 'OPERATION_FAILED';
    console.error(JSON.stringify({ status: 'HOLD', code, resend: false }));
    process.exitCode = 1;
  }
}
