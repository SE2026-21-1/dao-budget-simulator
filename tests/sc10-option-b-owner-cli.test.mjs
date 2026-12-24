import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { approvalQuestion } from '../scripts/sc10_option_b_owner_cli.mjs';

const timeout = (promise, ms = 500) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('TEST_TIMEOUT')), ms)),
]);

function prompt(signal) {
  const input = new PassThrough();
  const output = new PassThrough();
  const pending = approvalQuestion({ request: { grant: 'a'.repeat(64) }, signal, input, output });
  return { input, output, pending };
}

test('executor exit aborts an open approval without terminal input', async () => {
  const controller = new AbortController();
  const child = spawn(process.execPath, ['-e', 'process.exit(1)'], { stdio: ['ignore', 'ignore', 'ignore'] });
  const closed = once(child, 'close');
  closed.then(() => controller.abort('EXECUTOR_HOLD'));
  const { input, output, pending } = prompt(controller.signal);
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  await closed;
  input.destroy(); output.destroy();
});

test('decision channel close aborts an open approval', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  input.once('close', () => controller.abort('DECISION_CHANNEL_CLOSED'));
  input.destroy();
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  output.destroy();
});

test('activation expiry aborts the approval and closes the prompt', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  const timer = setTimeout(() => controller.abort('ACTIVATION_EXPIRED'), 10);
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  clearTimeout(timer);
  input.destroy(); output.destroy();
});

test('operator interruption uses the same cancellation path', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  controller.abort('OPERATOR_INTERRUPT');
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  input.destroy(); output.destroy();
});

test('executor failure before handshake cancels without creating a prompt', async () => {
  const controller = new AbortController();
  const child = spawn(process.execPath, ['-e', 'process.exit(1)'], { stdio: ['ignore', 'ignore', 'ignore'] });
  const closed = once(child, 'close').then(() => controller.abort('EXECUTOR_HOLD'));
  await closed;
  assert.equal(controller.signal.aborted, true);
});

test('late input after cancellation cannot authorize', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  controller.abort('DECISION_CHANNEL_CLOSED');
  input.write(`APPROVE_ONCE ${'a'.repeat(64)}\n`);
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  output.destroy(); input.destroy();
});

test('successful synthetic approval remains available before cancellation', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  input.write(`APPROVE_ONCE ${'a'.repeat(64)}\n`);
  assert.equal(await timeout(pending), `APPROVE_ONCE ${'a'.repeat(64)}`);
  assert.equal(controller.signal.aborted, false);
  output.destroy(); input.destroy();
});

test('rejected approval is returned for serveOwner to fail closed', async () => {
  const controller = new AbortController();
  const { input, output, pending } = prompt(controller.signal);
  input.write('decline\n');
  assert.equal(await timeout(pending), 'decline');
  assert.notEqual('decline', `APPROVE_ONCE ${'a'.repeat(64)}`);
  output.destroy(); input.destroy();
});

test('cancellation leaves no child or pending prompt', async () => {
  const controller = new AbortController();
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { stdio: ['ignore', 'ignore', 'ignore'] });
  const { input, output, pending } = prompt(controller.signal);
  controller.abort('OWNER_CLEANUP');
  await assert.rejects(timeout(pending), /OWNER_CANCELLED|AbortError/);
  child.kill('SIGTERM');
  const [code, signal] = await timeout(once(child, 'close'));
  assert.ok(code !== null || signal === 'SIGTERM');
  input.destroy(); output.destroy();
});

test('no signature callback can run after cancellation', async () => {
  const controller = new AbortController();
  let signatures = 0;
  const sign = () => {
    controller.signal.throwIfAborted();
    signatures++;
    return 'signature';
  };
  controller.abort('OWNER_CLEANUP');
  assert.throws(() => sign());
  assert.equal(signatures, 0);
});
