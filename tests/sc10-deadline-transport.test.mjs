import test from 'node:test';
import assert from 'node:assert/strict';
import { createRpc } from '../scripts/governance_local.mjs';
import { executionRpc } from '../scripts/sc10_case_cli.mjs';
import { main } from '../scripts/sc10_funding_continuation_cli.mjs';

for (const [name, transport] of [['raw transport', () => createRpc('https://example.invalid/')], ['execution allowlist', executionRpc]]) {
  test(`${name}: same caller deadline aborts pending read and never retries`, async t => {
    const controller = new AbortController(); let requests = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests++;
      assert.equal(options.redirect, 'error');
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
        controller.abort(new Error('SC10_TEST_DEADLINE'));
      });
    });
    await assert.rejects(transport()('eth_chainId', [], { signal: controller.signal }), /SC10_TEST_DEADLINE/);
    assert.equal(requests, 1);
  });

  test(`${name}: abort during response body does not return late success`, async t => {
    const controller = new AbortController(); let requests = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests++;
      return { ok: true, json: () => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
        controller.abort(new Error('SC10_BODY_DEADLINE'));
      }) };
    });
    await assert.rejects(transport()('eth_chainId', [], { signal: controller.signal }), /SC10_BODY_DEADLINE/);
    assert.equal(requests, 1);
  });

  test(`${name}: historical no-signal caller still validates exact JSON-RPC identity`, async t => {
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const request = JSON.parse(options.body);
      assert.equal(options.signal.aborted, false);
      return { ok: true, json: async () => ({ jsonrpc: '2.0', id: request.id + 1, result: '0xaa36a7' }) };
    });
    await assert.rejects(transport()('eth_chainId'), /mismatched JSON-RPC id/);
  });
}

test('deadline cancellation of a dispatch remains one attempted submission, never a resend', async t => {
  const controller = new AbortController(); const methods = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    methods.push(JSON.parse(options.body).method);
    return new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      controller.abort(new Error('SUBMISSION_OUTCOME_UNKNOWN'));
    });
  });
  await assert.rejects(executionRpc()('eth_sendRawTransaction', ['SYNTHETIC_NOT_A_TRANSACTION'], { signal: controller.signal }), /SUBMISSION_OUTCOME_UNKNOWN/);
  assert.deepEqual(methods, ['eth_sendRawTransaction']);
});

test('execution allowlist rejects forbidden method before any fetch even with deadline signal', async t => {
  let requests = 0; t.mock.method(globalThis, 'fetch', async () => { requests++; });
  assert.throws(() => executionRpc()('personal_unlockAccount', [], { signal: new AbortController().signal }), { code: 'EXECUTION_METHOD_DENIED' });
  assert.equal(requests, 0);
});

test('separate deadline CLI fails closed on missing exact public grant before network or private access', async t => {
  let requests = 0; const reports = [];
  t.mock.method(globalThis, 'fetch', async () => { requests++; });
  t.mock.method(console, 'error', line => reports.push(JSON.parse(line)));
  assert.equal(await main(['execute-deadline-segment']), 1);
  assert.equal(requests, 0);
  assert.equal(reports[0].status, 'FAIL_STOP');
  assert.equal(reports[0].failureEvidence, null);
});
