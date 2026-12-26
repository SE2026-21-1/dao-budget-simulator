# PR69 — Inter production font notice

**F69-TV4-FONT / P2, fixed in `49ce2796f839eb815881ec882f77d3a1bdbe8d7d`.** Parent: `6cc726b1ec3de6edca3e48928c6ffedcc0eb7d2a`; Dev baseline: `cdc4a313392e3694f67bec87d051c46772a733ea`.

## Finding and minimum fix

The production artifact contains `InterVariable-*.woff2` but only the old Roboto notice, not Inter's full copyright/OFL text: [actual pre-fix artifact inventory](before-ci-artifact-files.txt), [CI/artifact identity](ci-reference.json). `deploy/Dockerfile.frontend:17` copies only built `dist` into the runtime image; the Inter notice beside the source font does not reach it. Native FreeType inspection found a copyright name record and license URL/description, not the full license: [raw metadata](font-notices.json). The existing OFL condition 2 requires the copyright and license to accompany redistributed font copies.

The minimum fix adds the exact existing [Inter notice](../../../frontend/public/Inter-LICENSE.txt) to `frontend/public`, following the established public-license asset convention. The source notice and binary remain unchanged; no package, build hook, service code, font metrics or UI layout change. The small public copy is intentional distribution content, not a second licensing policy.

## Actual verification

| Command / surface | Result | Exit |
| --- | --- | --- |
| `VITE_CONTAINER_RUNTIME=1 VITE_API_BASE_URL= VITE_RPC_URL= npm run build` from `frontend/` | TypeScript and production build PASS; existing large-chunk warning retained; [raw build](build.log) | 0 |
| Node v24.15.0 assertions against unchanged `container-frontend.mjs` in the Docker `server.mjs`/`public` filesystem layout | Four actual GET/HEAD responses: license and hashed font, HTTP200, exact bytes/lengths, no HEAD bodies, nosniff; [raw response record](asset-http.json) | 0 |

[Environment](environment.txt), [captured source hashes](tested-files.sha256), [actual exits](exit-codes.txt). Build: 2026-11-30 06:21:44–06:22:05 UTC; HTTP capture: 06:22:50 UTC. Tests ran before the fix commit; the hashes bind the tested modified-parent bytes to the named fix. Execution host Linux 7.0.0-43-generic x86_64, Node v24.15.0, npm11.12.1. No fresh dependency install is claimed.

The asset check copied the real production build and unchanged server to an owned temporary directory, with synthetic public config `synthetic-font-asset-only` and an unused localhost upstream. Only the license/font GET/HEAD URLs were requested on the owned port8080; no app execution, backend or RPC request. License: 4380 bytes/SHA256 `262481e844521b326f5ecd053e59b98c8b2da78c8ee1bdbb6e8174305e54935a`; font: 352240 bytes/SHA256 `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3`. The existing server serves the text as `application/octet-stream`; no MIME contract was changed. The owned server was stopped, port8080 had no listener, and the throwaway runtime was removed.

This is **host Node asset-serving proof, not a Docker image/Compose, live deployment, wallet, testnet or lifecycle campaign**. It does not upgrade cancelled backend/Foundry/container jobs or historical tests. No original sealed evidence was edited. The earlier snapshot DOM proof remains separately pinned at [85a360b6](../tv4-pr69-snapshot-dom-20261130/README.md). Real peer and human screenshot gates remain open.

## Revalidate the sealed records

From this directory, `sha256sum -c CHECKSUMS.sha256` verifies every payload except the inventory itself. Revalidate the exact pinned source and recorded HTTP responses without starting services:

```sh
node --input-type=module - <<'NODE'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const source = '49ce2796f839eb815881ec882f77d3a1bdbe8d7d';
for (const line of fs.readFileSync('tested-files.sha256', 'utf8').trim().split('\n')) {
  const [, expected, relative] = /^(\w{64})  (.+)$/.exec(line);
  const bytes = execFileSync('git', ['show', `${source}:frontend/${relative}`]);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
}
const p = JSON.parse(fs.readFileSync('asset-http.json', 'utf8'));
for (const r of p.records) {
  const isLicense = r.path === '/Inter-LICENSE.txt';
  assert.equal(r.status, 200);
  assert.equal(Number(r.contentLength), isLicense ? p.licenseBytes : p.fontBytes);
  assert.equal(r.bodyBytes, r.method === 'HEAD' ? 0 : Number(r.contentLength));
  if (r.method === 'GET') assert.equal(r.bodySha256, isLicense ? p.licenseSha256 : p.fontSha256);
}
console.log('PASS: three pinned source hashes and four recorded font/license HTTP responses');
NODE
```

The record verifier is not another live HTTP run. Its execution status is published in the PR discussion, not inserted into historical raw logs.
