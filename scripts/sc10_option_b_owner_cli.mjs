#!/usr/bin/env node
// Owner-side process. Only the reviewed row protocol crosses fd4; fd3 belongs to the executor.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { once } from 'node:events';
import { lstatSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { flags, readPublic } from './sc10_case_cli.mjs';
import { readCasePrivateFile } from './sc10_case_signers.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { admission, inventory, rowAuthority, verifyInstallation } from './sc10_option_b_authority.mjs';
import { operationalClock } from './sc10_option_b_clock.mjs';
import { serveOwner } from './sc10_option_b_owner.mjs';
import { operatorKey } from './sc10_tx_operator.mjs';
import { steps } from '../tests/helpers/sc10-b-ledger.mjs';

const usage = 'inspect | execute --directory DIR --source-root E17 --inventory-sha256 HASH --provider-file FILE --count N --seal HASH --signer-config FILE --owner-key ENCRYPTED_PKCS8_PEM (executor password on anonymous fd3; owner decisions on private TTY)';
const executorFlags = ['--directory', '--source-root', '--inventory-sha256', '--provider-file', '--count', '--seal', '--signer-config'];
const abortError = () => Object.assign(new Error('OWNER_CANCELLED'), { code: 'OWNER_CANCELLED' });

export function approvalQuestion({ request, signal, input = process.stdin, output = process.stderr }) {
  if (signal.aborted) throw abortError();
  const tty = createInterface({ input, output, terminal: true });
  let cancel;
  const stop = new Promise((_, reject) => {
    cancel = () => reject(abortError());
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
  });
  const question = tty.question('Enter APPROVE_ONCE and the displayed grant, or decline: ', { signal });
  return Promise.race([question, stop]).then(answer => {
    if (signal.aborted) throw abortError();
    return answer;
  }).finally(() => {
    signal.removeEventListener('abort', cancel);
    tty.close();
  });
}

async function ownerKey(path, expected) {
  const pem = await readCasePrivateFile(path);
  let secret;
  try {
    assert.ok(pem.subarray(0, 37).toString('ascii').startsWith('-----BEGIN ENCRYPTED PRIVATE KEY-----'), 'ENCRYPTED_OWNER_KEY_REQUIRED');
    // systemd prompts on the controlling TTY. No agent, cached password, env or argv credential.
    secret = execFileSync('/usr/bin/systemd-ask-password', ['--timeout=60', 'Detached reviewer key passphrase:'],
      { stdio: ['inherit', 'pipe', 'inherit'], env: { LC_ALL: 'C' }, maxBuffer: 4097 });
    assert.ok(secret.length > 1 && secret.at(-1) === 10, 'OWNER_PASSWORD_REQUIRED');
    const key = createPrivateKey({ key: pem, passphrase: secret.subarray(0, -1) });
    assert.ok(createPublicKey(key).equals(expected), 'OWNER_ENROLLMENT_MISMATCH');
    return key;
  } finally { pem.fill(0); secret?.fill(0); }
}

export async function runOwnerLifecycle({ child, stream, trust, binding, plan, index, previous, installation, activation, now, checkAuthority, key,
  input = process.stdin, output = process.stderr }) {
  const lifecycle = new AbortController();
  let finalSignatureDelivered = false;
  let childExited = false;
  let killTimer;
  const stop = reason => {
    if (!lifecycle.signal.aborted) lifecycle.abort(reason);
    stream.destroy();
    if (!childExited) {
      child.kill('SIGTERM');
      clearTimeout(killTimer);
      killTimer = setTimeout(() => { if (!childExited) child.kill('SIGKILL'); }, 2000);
    }
  };
  const onInterrupt = () => stop('OPERATOR_INTERRUPT');
  process.once('SIGINT', onInterrupt);
  const childTask = new Promise((resolve, reject) => {
    child.once('error', error => { stop('EXECUTOR_ERROR'); reject(error); });
    child.once('exit', (code, signal) => {
      childExited = true;
      clearTimeout(killTimer);
      if (code === 0) resolve({ code, signal });
      else { stop('EXECUTOR_HOLD'); reject(Object.assign(new Error('EXECUTOR_HOLD'), { code: 'EXECUTOR_HOLD' })); }
    });
  });
  stream.once('error', () => { if (!finalSignatureDelivered) stop('DECISION_CHANNEL_ERROR'); });
  stream.once('close', () => { if (!finalSignatureDelivered) stop('DECISION_CHANNEL_CLOSED'); });
  const deadline = Math.max(0, activation.expiresAt - now());
  const deadlineTimer = setTimeout(() => stop('ACTIVATION_EXPIRED'), deadline);
  const approvalDelivered = () => {
    finalSignatureDelivered = true;
    clearTimeout(deadlineTimer);
  };
  const ownerTask = serveOwner(stream, { trust, binding, plan, index, previous, installation, activation, now, checkAuthority,
    async approve(request) {
      lifecycle.signal.throwIfAborted();
      console.error(JSON.stringify({ request, activationExpiresAt: activation.expiresAt }, null, 2));
      const answer = await approvalQuestion({ request, signal: lifecycle.signal, input, output });
      lifecycle.signal.throwIfAborted();
      return answer;
    },
    sign(bytes) {
      lifecycle.signal.throwIfAborted();
      return sign(null, bytes, key).toString('hex');
    },
    approvalDelivered,
    signal: lifecycle.signal,
  }).catch(error => { stop(error.code ?? 'OWNER_HOLD'); throw error; });
  try {
    await Promise.all([ownerTask, childTask]);
    return { status: 'EXECUTOR_COMPLETED', index };
  } finally {
    clearTimeout(deadlineTimer);
    stop('OWNER_CLEANUP');
    const settled = Promise.allSettled([ownerTask, childTask]);
    await Promise.race([settled, new Promise(resolve => setTimeout(resolve, 2000))]);
    stream.destroy();
    process.removeListener('SIGINT', onInterrupt);
  }
}

export async function main([command = 'inspect', ...args]) {
  if (command === 'inspect' || command === '--help') return { status: 'HOLD', canSign: false, canSend: false, usage };
  assert.equal(command, 'execute', 'UNKNOWN_COMMAND');
  const trust = admission('execute'); // Never take trust from the packet, flags or environment.
  const a = flags(args, [...executorFlags, '--owner-key']);
  const directory = a['--directory'], previous = a['--seal'];
  const count = Number(a['--count']), index = count / steps.length;
  assert.ok(String(count) === a['--count'] && Number.isInteger(index) && index >= 0 && index < 30, 'CONFIRMED_PREFIX_REQUIRED');
  assert.match(previous, /^[a-f0-9]{64}$/, 'PREVIOUS_SEAL');
  assert.ok(process.stdin.isTTY && process.stderr.isTTY, 'PRIVATE_TTY_REQUIRED');
  assert.match(readlinkSync('/proc/self/fd/3'), /^pipe:\[\d+\]$/, 'ANONYMOUS_PASSWORD_PIPE_REQUIRED');
  const { binding, plan } = await inventory(directory, a['--source-root'], a['--inventory-sha256']);
  const read = async name => parsePublicJson(await readPublic(join(directory, name)));
  const installation = await read('installation.json'), activation = await read(`activation-${index}.json`);
  verifyInstallation(trust, binding, installation.signature);
  const authorized = rowAuthority(trust.issuerPublicKey, binding, index, previous, activation);
  const now = operationalClock();
  function checkAuthority() {
    assert.ok(!lstatSync(join(directory, 'REVOKED'), { throwIfNoEntry: false }), 'REVOKED');
    authorized(now(), binding.review.loadMs + 500);
  }
  checkAuthority();
  const key = await ownerKey(a['--owner-key'], operatorKey(binding.review));
  checkAuthority();
  const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/sc10_option_b_cli.mjs', 'execute',
    ...executorFlags.flatMap(flag => [flag, a[flag]])], { cwd: new URL('../', import.meta.url),
    stdio: ['ignore', 'inherit', 'inherit', 3, 'pipe'], env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' } });
  return runOwnerLifecycle({ child, stream: child.stdio[4], trust, binding, plan, index, previous,
    installation, activation, now, checkAuthority, key });
}

if (import.meta.main) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)))); }
  catch (error) { console.error(JSON.stringify({ status: 'HOLD', code: /^[A-Z][A-Z0-9_]{2,64}$/.test(error.message) ? error.message : 'OWNER_OPERATION_FAILED', resend: false })); process.exitCode = 1; }
}
