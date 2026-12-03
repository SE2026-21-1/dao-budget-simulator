# Scoped official follow-up — authorized publication text

Review event: **COMMENT**, not whole-PR APPROVE. Target PR73 commit `293eedeb2fda1e3bbc09ba6219332a9564c9ee01`. Prepared before submission; actual review URL will be recorded on the evidence PR after GitHub accepts it.

---

## TV1 independent remediation review — two findings accepted, scoped

Re-reviewed original findings from [review6165470276](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73#pullrequestreview-6165470276) against exact remediation HEAD **293eedeb2fda1e3bbc09ba6219332a9564c9ee01**, direct child of reviewed614b09550a4057ff16f562df89ed5f7dd641777f. Dev **89a3f790c7d4995e51ca459bd3cc5f6c2e555a10**. Delta exactly3files: CI workflow, WhatIfPage implementation and page tests. All8SDK source files and both package manifests/locks remain unchanged.

### F73-TV1-01 — RESOLVED

Locked root `npm ci` now precedes frontend install/lint/build. Independent clean root+frontend installs, actual SDK-source ethers6.17.0 resolution, frontend typecheck, lint and production build pass. No shim, ts-ignore, copied SDK or validation/compiler relaxation.

Actual CI source attribution corrects reversed push/PR labels in the remediation status comment:

- **Push47130354191/job144338031390**, actual checkout293eede: root install→frontend install→lint→`tsc -b && vite build`, success.
- **PR47130374064/job144338097143**, actual checkout**c156163327d6288ae3e805fcba15b28a143196c3**, parents89a3f79+293eede: same ordered gates, success.

All6requested workflows were independently confirmed completed/success and relevant job logs/checkout provenance read. Frontend CI runs lint/typecheck/build, **not Vitest**; no669frontend-tests-in-CI claim. Existing warning/audit limitations retained. Netlify success was not used as replacement evidence.

### F73-TV1-02 — RESOLVED, scoped to original generated-name finding

Exact original preset→Add→delete-first→Add→Run now yields **B trước / Kế hoạch3 / Kế hoạch4**,3valid comparison variants. Current-state allocator skips occupied names without rewriting user-entered names. Plan/step/proposal identities survive edits/deletions/promotion; mutations invalidate results; manual duplicates still rejected by actual SDK.

Independent local checks: **35focused existing tests PASS**. Additional adversarial A–L coverage: **53tests,52PASS/1FAIL**, with the inherited batching observation below retained transparently. No full669frontend/146SDK/historical A–H/differential rerun locally.

### Additional inherited boundary observation — separate from these fixes

At15plans,3Add.click events inside one React `act` batch create18unique plans; SDK correctly rejects `alternatives · LIMIT_EXCEEDED`, without stale comparison. Missing updater count guard: `frontend/src/pages/WhatIfPage.tsx:25–32`; rendered-count disable:line90. Old reviewed line81 has the same pattern. Not introduced by this remediation; distinct physical-click reproduction is not established. Native browser sequential adds stop at16 and run16variants successfully. Keep for separate hard-limit interaction disposition if required; no product patch or new remediation prerequisite imposed by this focused review.

**Separate disposition: TV1-REMEDIATION-BATCHED-LIMIT — P3 / Low; inherited, NON-BLOCKING for closing the two original findings, not fixed/resolved.** Impact: an over-limit local draft cannot run until extra plans are deleted; SDK fails closed. No payment/arithmetic corruption, live-chain action, authorization bypass or exfiltration observed. TV3 can disposition optional current-count hardening separately; physical-click reproducibility remains unestablished. No production change is included.

### Actual browser/download proof and boundaries

Actual local production build bound to293eede, **WebKit** (Chromium launch failed twice), desktop1366px/mobile390px. Original sequence, manual duplicate rejection, rename/add, rapid native adds, baseline changes, invalidation and max-count behavior observed. No document overflow or uncaught page errors. No wallet/liveRPC/transaction activity.

Real browser-downloaded JSON was read in full and deep-compared against actual SDK `stringifySimulation` output. A=`800.123456789012345678BUD` preserves all18decimals; signed disbursed delta=`-400123456789012345678`base units. Complete equality PASS; not a mock callback/button/filename-only check.

**Remediation accepted only for F73-TV1-01 and F73-TV1-02.** This is not whole-PR73 approval, SDK PR62 self-approval, upstream PR69/70 integration acceptance, human visual acceptance, release authority or live Sepolia acceptance. Independent peer/integration/group release gates remain. What-if is not silently added to core release.

@LangXiTrum2005 @daongocuong: scoped remediation coordination. The user authorized publishing the evidence, this COMMENT and resolution of only F73-TV1-01/F73-TV1-02. No blanket PR approval, merge, deployment/signing/funding authority or resolution of the separate batch-limit observation is implied.
