# PR69 — canonical snapshot DOM consumer regression

## Source and finding

- Frontend fix and regression source: `85a360b6c5136a8714a3ceeba57f96b76d692974`.
- Parent under review: `32f7455f2bd43427452d606e8a110d4d5b39a97e`; Dev baseline: `cdc4a313392e3694f67bec87d051c46772a733ea`.
- **F69-TV4-SNAPSHOT / P2:** the parent inserts block H as the first `.snapshot-info code`, combines abbreviated and full hash text in the second, and moves revision to the third. Existing [QA07 extraction](../../../scripts/check_qa07_e2e.mjs#L307) and [PR70 QA05 extraction](https://github.com/SE2026-21-1/dao-budget-simulator/blob/8cf0b596282715a65dd0a968cf7f5507e551eb05/scripts/qa05_zero_reverse_pipeline.mjs#L55) consume canonical hash/revision at indices 0/1. This source-level mismatch breaks publication identity acceptance; it is not a newly executed failing blockchain campaign.
- Fix keeps H outside `code`, separates canonical full hash from its abbreviated presentation, and preserves revision and visual typography. No consumer assertion, threshold, timeout, retry, API or transaction permission changes.
- The new component regression verifies canonical identity before and after refresh, including decimal H beyond JavaScript's safe integer range.

## Actual local verification

Tests ran on the modified parent worktree before the fix commit. [Captured source hashes](tested-files.sha256) bind those exact bytes to the named fix, rather than relabelling the original HEAD in [environment.txt](environment.txt).

Execution host: Linux `7.0.0-43-generic` x86_64, Node `v24.15.0`, npm `11.12.1`; frontend lock unchanged. Existing locked dependencies were reused, not reported as a fresh install. Commands ran from `frontend/` on 2026-11-30 05:10:09–05:10:46 UTC.

| Actual command / surface | Result | Exit |
| --- | --- | --- |
| `npm test -- src/components/SnapshotInfo.test.tsx src/pages/ProposalDetailPage.test.tsx src/App.test.tsx` | 23 PASS, 3 files; [raw log](focused.log) | 0 |
| `npm run lint` | PASS; eight existing wallet warnings retained; [raw log](lint.log) | 0 |
| `VITE_API_BASE_URL= VITE_RPC_URL= npm run build` | TypeScript and Vite 8.3.4 PASS; existing large-chunk warning retained; [raw log](build.log) | 0 |
| Actual production browser DOM → unchanged `assertRenderedSnapshot` in a Node v24.15.0 child | Four overview/detail cases at 1440/390px; full H/hash/revision/deployment match, no page overflow, page errors or external HTTP requests; [assertions](browser-assertions.log), [capture](browser-dom.json) | 0 |

[Recorded command exits](exit-codes.txt). Browser: managed headless Chrome `157.0.8103.38`, device scale factor 1; own production preview `127.0.0.1:4206`. Browser capture completed at 05:13:36 UTC. Extraction used the existing `.snapshot-info code` indices 0/1, not a replacement selector. The child imported the unchanged `scripts/qa07_snapshot.mjs` and asserted the captured values against the committed fixture context.

Actual screenshots: [overview desktop](overview-1440.png), [overview mobile](overview-390.png), [detail desktop](detail-1440.png), [detail mobile](detail-390.png). Fixture warning, disabled transactions and unconfigured/unknown backend health remain explicit. The owned browser tab and preview were stopped after capture; port 4206 had no listener at 05:16:46 UTC.

## Boundaries

These are local production-build **synthetic fixture** surfaces, not live API, wallet, chain, receiver or testnet acceptance. No Issue40/41 lifecycle, QA05 chain campaign or historical 188 PASS/10 N/A campaign was rerun or added to these counts. The producer's earlier 66 tests/14 visual surfaces are historical, not new TV4 execution. Its missing explicit exit/source capture and mutable upstream font URL remain evidence limitations; its sealed files are unchanged.

No independent human screenshot acceptance, peer remediation approval or complete current-HEAD CI is claimed here. The PR69 requested-changes review is not dismissed by its author. PR52 remains Draft and release gates remain separate.

## Revalidate this packet

From this packet directory, verify all payloads with `sha256sum -c CHECKSUMS.sha256`. Then use the pinned source and unchanged helper:

```sh
node --input-type=module - <<'NODE'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { assertRenderedSnapshot } from '../../../scripts/qa07_snapshot.mjs';
const source = '85a360b6c5136a8714a3ceeba57f96b76d692974';
for (const line of fs.readFileSync('tested-files.sha256', 'utf8').trim().split('\n')) {
  const [, expected, relative] = /^(\w{64})  (.+)$/.exec(line);
  const bytes = execFileSync('git', ['show', `${source}:${posix.normalize(`frontend/${relative}`)}`]);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
}
const p = JSON.parse(fs.readFileSync('browser-dom.json', 'utf8'));
for (const c of p.cases) {
  assertRenderedSnapshot(c, p.context);
  assert.equal(c.asOfBlock, p.context.asOfBlock);
  assert.equal(c.hashTitle, p.context.asOfBlockHash);
  assert.equal(c.deploymentId, p.context.deploymentId);
  assert.equal(c.pageOverflow, false);
}
assert.deepEqual(p.pageErrors, []);
assert.deepEqual(p.externalRequests, []);
console.log('PASS: five pinned source hashes and four captured canonical DOM publications');
NODE
```

The payload inventory excludes only itself. Execution status for this revalidation is recorded in the PR discussion, not fabricated inside a self-referential raw log.
