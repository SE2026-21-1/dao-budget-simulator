import assert from 'node:assert/strict';

// Candidate-only extension: approved e17 transport bytes remain immutable.
// No retries, redirects, credentials, batching, fallback or alternate endpoint.
export function createSharedDeadlineTransport(url) {
  const parsed = new URL(url);
  assert.ok(['http:', 'https:'].includes(parsed.protocol), 'RPC must use HTTP(S)');
  assert.ok(!parsed.username && !parsed.password, 'RPC URL must not contain credentials');
  let nextId = 0;
  return async (method, params = [], { signal } = {}) => {
    const requestId = ++nextId;
    const response = await fetch(parsed, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
      body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
      signal: signal === undefined ? AbortSignal.timeout(15000)
        : AbortSignal.any([AbortSignal.timeout(15000), signal]),
    });
    assert.ok(response.ok, 'RPC HTTP response failed');
    const payload = await response.json();
    assert.equal(payload.jsonrpc, '2.0', 'invalid JSON-RPC response');
    assert.equal(payload.id, requestId, 'mismatched JSON-RPC id');
    assert.ok(!payload.error, 'RPC error response');
    assert.ok(Object.hasOwn(payload, 'result'), 'missing RPC result');
    return payload.result;
  };
}
