import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { approvedEndpoint, checkRequest, diagnose, diagnosticBudget } from './helpers/sc10-operator-rpc-diagnostic.mjs';

const entry = new URL('./helpers/sc10-operator-rpc-diagnostic.mjs', import.meta.url);
const host = 'eth-sepolia.g.alchemy.com';
const marker = 'not_a_credential';
const synthetic = `https://${host}/v2/${marker}`;
const chain = 'eth_chainId', receipts = 'eth_getBlockReceipts';
const success = (result, id = 1) => Response.json({ id, jsonrpc: '2.0', result });

function child(args, env = {}) {
  return spawnSync(process.execPath, args, { encoding: 'utf8', env, timeout: 5000 });
}

test('import does not connect, fetch, prompt or load the case signer', () => {
  const run = child(['--input-type=module', '-e', `
    import { registerHooks } from 'node:module';
    import { Socket } from 'node:net';
    const forbidden = () => process.exit(91);
    Socket.prototype.connect = globalThis.fetch = process.stdin.setRawMode = forbidden;
    registerHooks({resolve(id, context, next) {
      if (id.includes('sc10_case_signers')) forbidden();
      return next(id, context);
    }});
    await import(${JSON.stringify(entry.href)});
  `]);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout + run.stderr, '');
});

test('CLI has no default action, argv override, debug mode or pipe fallback', () => {
  const flag = '--approved-tv4';
  for (const [args, env, reason] of [
    [[], {}, 'INACTIVE'], [[flag, '--data', '0xdeadbeef'], {}, 'INACTIVE'],
    [[flag], { NODE_DEBUG: 'http,https' }, 'UNSAFE_RUNTIME'], [[flag], {}, 'TTY_REQUIRED']
  ]) {
    const run = child([fileURLToPath(entry), ...args], env);
    assert.equal(run.status, 1);
    assert.deepEqual(JSON.parse(run.stdout), { status: 'INCONCLUSIVE', reason });
    assert.equal(run.stderr, '');
  }
});

test('only an exact HTTPS provider path is accepted, without URL normalization', () => {
  assert.equal(approvedEndpoint(synthetic), true);
  for (const input of [synthetic.replace('https:', 'http:'), synthetic.replace(host, `${host}.invalid`),
    synthetic.replace(host, `user@${host}`), synthetic.replace(host, `${host}:443`),
    synthetic.replace('/v2/', '/wrong/../v2/'), `${synthetic}#`, `${synthetic}?`, `${synthetic}%2f`,
    `${synthetic}/`, `${synthetic}\n`, `https://${host}/v2/`]) assert.equal(approvedEndpoint(input), false);
});

test('write methods, inherited names, arbitrary direct/initcode calls and state overrides fail closed', () => {
  for (const method of ['eth_sendRawTransaction', 'eth_sendTransaction', 'personal_sign', 'eth_estimateGas', 'constructor']) {
    assert.throws(() => checkRequest(method, []), /FORBIDDEN_METHOD/);
  }
  const getter = { to: '0xca11bde05977b3631167028862be2a173976ca11', data: '0x3408e470' };
  for (const args of [[{ ...getter, data: '0xdeadbeef' }, 'pending'], [{ data: '0xdeadbeef' }, 'pending'],
    [{ ...getter, value: '0x1' }, 'pending'], [getter, 'pending', {}]]) {
    assert.throws(() => checkRequest('eth_call', args), /FORBIDDEN_CALL/);
  }
  for (const selector of ['0x00', 'latest', { blockHash: marker }]) {
    assert.throws(() => checkRequest('eth_call', [getter, selector]), /UNSUPPORTED_SELECTOR/);
  }
});

test('a batch pays per method, 50 fits and 51 is never debited, even inside a batch', () => {
  const b = diagnosticBudget(0);
  b.debit(0, Array(49).fill(chain));
  assert.throws(() => b.debit(1021, [chain, chain]), /METHOD_LIMIT/);
  assert.throws(() => b.debit(1021, ['eth_sign']), /FORBIDDEN_METHOD/);
  assert.equal(b.debit(1021, [chain]), 50);
  assert.throws(() => b.debit(1271, [chain]), /METHOD_LIMIT/);
  assert.deepEqual(b.totals(), { methods: 50, posts: 2, cu: 250, peak10s: 250 });
});

test('dispatch gaps pay the previous wave; 2550 fits and only a full ten seconds expires debt', () => {
  for (const count of [10, 11]) {
    const b = diagnosticBudget(0);
    b.debit(0, Array(count).fill(chain));
    assert.throws(() => b.debit(249, [receipts]), /PACING/);
    b.debit(250, [receipts]);
    assert.throws(() => b.debit(2333, [receipts]), /PACING/);
    for (const at of [2334, 4418, 6502]) b.debit(at, [receipts]);
    if (count === 11) {
      assert.throws(() => b.debit(9999, [receipts]), /ROLLING_QUOTA/);
      b.debit(10000, [receipts]);
      assert.equal(b.totals().peak10s, 2500);
    } else {
      b.debit(8586, [receipts]);
      assert.equal(b.totals().peak10s, 2550);
    }
  }
});

async function firstFailure(post, reason) {
  let calls = 0, options;
  const report = await diagnose({ post(request) { calls++; options = request; return post(request); } });
  assert.equal(calls, 1);
  assert.equal(options.redirect, 'error');
  assert.deepEqual(JSON.parse(options.body), { id: 1, method: chain, params: [], jsonrpc: '2.0' });
  assert.deepEqual(report, { status: 'INCONCLUSIVE', reason, methods: 1, posts: 1, cu: 5, peak10s: 5 });
}

test('HTTP and provider failures stop on the first charge and never echo bodies, locations or exceptions', async () => {
  for (const [status, reason] of [[307, 'REDIRECT'], [429, 'RATE_LIMIT'], [503, 'HTTP_ERROR']]) {
    await firstFailure(() => new Response(synthetic, { status, headers: { location: synthetic } }), reason);
  }
  await firstFailure(() => { throw new Error(synthetic); }, 'TRANSPORT');
  for (const [code, reason] of [[429, 'RATE_LIMIT'], [-32602, 'UNSUPPORTED_SELECTOR'], [-32000, 'RPC_ERROR']]) {
    await firstFailure(() => Response.json({ id: 1, jsonrpc: '2.0', error: { code, message: synthetic } }), reason);
  }
});

test('malformed bytes, JSON, response IDs and ambiguous envelopes fail closed', async () => {
  await firstFailure(() => new Response(`{${synthetic}`), 'INVALID_JSON');
  await firstFailure(() => new Response(Uint8Array.of(34, 255, 34)), 'INVALID_JSON');
  await firstFailure(() => success(synthetic), 'WRONG_CHAIN');
  await firstFailure(() => success(null), 'INVALID_RPC');
  await firstFailure(() => success('0xaa36a7', '1'), 'INVALID_RPC');
  await firstFailure(() => Response.json({ jsonrpc: '2.0', id: 1, error: {}, result: synthetic }), 'INVALID_RPC');
  await firstFailure(() => Response.json([{ jsonrpc: '2.0', id: 1, result: synthetic }]), 'INVALID_RPC');
});

test('streaming response stops at 8 MiB + 1 before reading the rest', async () => {
  let overread = false;
  async function* stream() {
    const chunk = new Uint8Array(1024 * 1024);
    for (let i = 0; i < 8; i++) yield chunk;
    yield Uint8Array.of(0);
    overread = true;
  }
  await firstFailure(() => ({ status: 200, body: stream() }), 'RESPONSE_LIMIT');
  assert.equal(overread, false);
});

test('a stalled body is aborted at five seconds without retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  const run = firstFailure(request => {
    signal = request.signal;
    return new Response(new ReadableStream({ start(controller) {
      signal.addEventListener('abort', () => controller.error(new Error(synthetic)));
    } }));
  }, 'TIMEOUT');
  await Promise.resolve();
  t.mock.timers.tick(4999);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  await run;
  assert.equal(signal.aborted, true);
});

test('duration is exclusive both before dispatch and on receipt, including late wakeups', async () => {
  for (const wake of [59999, 60000]) {
    let time = 0;
    const starts = [];
    const report = await diagnose({ now: () => time, sleep: async ms => {
      assert.equal(ms, 250);
      time = wake;
    }, post() {
      starts.push(time);
      if (!time) return success('0xaa36a7');
      time = 60000;
      return success({}, 2);
    } });
    assert.equal(report.reason, 'DURATION');
    assert.deepEqual(starts, wake === 60000 ? [0] : [0, 59999]);
    assert.equal(report.methods, starts.length);
  }
});
