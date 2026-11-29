// Node 24; run against the isolated compiled server described in review.txt.
import assert from 'node:assert/strict';
const base = process.env.TV4_BASE ?? 'http://127.0.0.1:38665';
for (const [path, status, type] of [
  ['/docs', 308, null], ['/docs/', 200, 'text/html'],
  ['/docs/swagger-ui.css', 200, 'text/css'], ['/docs/swagger-ui-bundle.js', 200, 'text/javascript'],
  ['/docs/init.js', 200, 'text/javascript'], ['/openapi.json', 200, 'application/json'],
  ['/docs/package.json', 404, 'application/json'], ['/docs/%2e%2e/package.json', 404, 'application/json'],
  ['/api/health?chainId=31337&deploymentId=tv4-synthetic-offline', 503, 'application/json'],
  ['/api/summary?chainId=31337&deploymentId=tv4-synthetic-offline&cursor=x', 400, 'application/json'],
  ['/api/proposals/1?chainId=31337&deploymentId=tv4-synthetic-offline&cursor=x', 400, 'application/json'],
]) {
  const r = await fetch(base + path, { redirect: 'manual' });
  assert.equal(r.status, status, path);
  if (type) assert.ok(r.headers.get('content-type').startsWith(type), path);
  if (status === 200) assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  console.log('PASS', status, path);
}
for (const [options, status] of [
  [{ method: 'POST' }, 405], [{ method: 'OPTIONS' }, 204],
  [{ headers: { origin: 'http://localhost:5174' } }, 403],
]) {
  const r = await fetch(base + '/docs/', options);
  assert.equal(r.status, status); console.log('PASS guard', status);
}
const spec = await (await fetch(base + '/openapi.json')).json();
assert.deepEqual(spec.servers, [{ url: '/' }]);
for (const path of ['/api/summary', '/api/proposals/{id}']) {
  assert.match(spec.paths[path].get.description, /does not accept a cursor/);
  assert.doesNotMatch(spec.paths[path].get.description, /cursor's snapshot/);
}
console.log('PASS production-only compiled contract and P3 wording');
