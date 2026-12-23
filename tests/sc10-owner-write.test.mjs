import assert from 'node:assert/strict';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { writeFrame } from '../scripts/sc10_option_b_owner.mjs';

function held() {
  let complete;
  const stream = new Duplex({ read() {}, write(_chunk, _encoding, callback) { complete = callback; } });
  return { stream, complete: error => complete(error) };
}

test('queued final frame is not delivered before async completion', async () => {
  const { stream, complete } = held();
  let delivered = false;
  const pending = writeFrame(stream, 'approval\n').then(() => { delivered = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(delivered, false);
  complete();
  await pending;
  assert.equal(delivered, true);
  stream.destroy();
});

test('async write error leaves delivery false', async () => {
  const { stream, complete } = held();
  stream.on('error', () => {});
  let delivered = false;
  const pending = writeFrame(stream, 'approval\n').then(() => { delivered = true; });
  complete(new Error('WRITE_FAILED'));
  await assert.rejects(pending, /WRITE_FAILED/);
  assert.equal(delivered, false);
  stream.destroy();
});

test('synchronous write exception leaves delivery false', async () => {
  const stream = new Duplex({ read() {}, write() { throw new Error('WRITE_THROW'); } });
  let delivered = false;
  const pending = writeFrame(stream, 'approval\n').then(() => { delivered = true; });
  await assert.rejects(pending, /WRITE_THROW/);
  assert.equal(delivered, false);
  stream.destroy();
});

test('abort while write is pending rejects and late callback cannot deliver', async () => {
  const { stream, complete } = held();
  const controller = new AbortController();
  let delivered = false;
  const pending = writeFrame(stream, 'approval\n', controller.signal).then(() => { delivered = true; });
  controller.abort();
  await assert.rejects(pending, /OWNER_CANCELLED/);
  complete();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(delivered, false);
  stream.destroy();
});

test('premature close rejects exactly once', async () => {
  const { stream, complete } = held();
  const pending = writeFrame(stream, 'approval\n');
  stream.destroy();
  await assert.rejects(pending, /OWNER_DISCONNECTED|Premature close/);
  complete();
});
