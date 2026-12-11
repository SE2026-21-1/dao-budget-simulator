import test from 'node:test';
import assert from 'node:assert/strict';
import { executionDeadlineRpc } from '../scripts/sc10_case_cli.mjs';
import { createSharedDeadlineTransport } from '../scripts/sc10_execution_transport.mjs';
import { main } from '../scripts/sc10_funding_continuation_cli.mjs';
import { fundingFixture, encode } from './helpers/sc10-funding-synthetic.mjs';
import { PROFILE_TTL720 } from '../scripts/sc10_authority_policy.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { executeFundingSharedDeadlineSegment } from '../scripts/sc10_case_execution.mjs';

for (const [name, transport] of [['candidate transport', () => createSharedDeadlineTransport('https://example.invalid/')], ['execution allowlist', executionDeadlineRpc]]) {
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

  test(`${name}: no-signal candidate caller still validates exact JSON-RPC identity`, async t => {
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
  await assert.rejects(executionDeadlineRpc()('eth_sendRawTransaction', ['SYNTHETIC_NOT_A_TRANSACTION'], { signal: controller.signal }), /SUBMISSION_OUTCOME_UNKNOWN/);
  assert.deepEqual(methods, ['eth_sendRawTransaction']);
});

test('execution allowlist rejects forbidden method before any fetch even with deadline signal', async t => {
  let requests = 0; t.mock.method(globalThis, 'fetch', async () => { requests++; });
  assert.throws(() => executionDeadlineRpc()('personal_unlockAccount', [], { signal: new AbortController().signal }), { code: 'EXECUTION_METHOD_DENIED' });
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

for (const malformed of ['batch', 'missing-result', 'provider-error', 'wrong-version']) {
  test(`candidate rejects ${malformed} response without retry or error payload leakage`, async t => {
    let requests = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requests++;
      const { id } = JSON.parse(options.body);
      const response = { jsonrpc: '2.0', id, result: '0xaa36a7' };
      if (malformed === 'missing-result') delete response.result;
      if (malformed === 'wrong-version') response.jsonrpc = '1.0';
      if (malformed === 'provider-error') response.error = { message: 'PRIVATE_SENTINEL_UNTRUSTED_PROVIDER_TEXT' };
      return { ok: true, json: async () => malformed === 'batch' ? [response] : response };
    });
    await assert.rejects(createSharedDeadlineTransport('https://example.invalid/')('eth_chainId'), error => !error.message.includes('PRIVATE_SENTINEL'));
    assert.equal(requests, 1);
  });
}

test('shared engine uses the actual isolated CLI transport end to end with fake provider only', async t => {
  const fixture = fundingFixture(2, PROFILE_TTL720);
  const grant = await fixture.grant();
  const authority = JSON.parse(grant.authorityBytes);
  authority.format = 'dao-budget-sc10-funding-segment-authority-v6';
  authority.sharedDeadline = { format: 'dao-budget-sc10-shared-absolute-deadline-v1', expiresAt: authority.expiresAt };
  const bytes = encode(authority);
  let submissions = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(options.signal.aborted, false);
    if (request.method === 'eth_sendRawTransaction') submissions++;
    const result = await grant.rpc(request.method, request.params);
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id: request.id, result }) };
  });
  const result = await executeFundingSharedDeadlineSegment({ ...grant, authorityBytes: bytes,
    approvedAuthoritySha256: sha256(bytes), rpc: executionDeadlineRpc() });
  assert.equal(result.status, 'SEGMENT_K2');
  assert.equal(result.confirmedPrefix, 2);
  assert.equal(submissions, 2);
  assert.equal(fixture.saved.signs, 2);
});
