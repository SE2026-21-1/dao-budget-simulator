# TV1 — PR73 focused independent remediation review

## Disposition

| Finding | Independent disposition |
|---|---|
| F73-TV1-01 — SDK dependency closure | **RESOLVED** at `293eedeb2fda1e3bbc09ba6219332a9564c9ee01`. Clean locked installs, actual SDK dependency resolution, local frontend typecheck/build, and actual push/PR frontend logs corroborate the fix. |
| F73-TV1-02 — generated duplicate plan names | **RESOLVED** at the same HEAD, scoped to generated-name allocation, original reproduction and name/identity/result invariants. Exact original sequence now creates `B trước / Kế hoạch 3 / Kế hoạch 4` and runs. Manual duplicate validation remains strict. |

**Remediation accepted only for these two findings.** This is not whole-PR73 approval, self-approval of SDK PR62, upstream PR69/70 acceptance, human visual acceptance, release authority, or live Sepolia acceptance. PR73 was OPEN/Draft at verification. This packet publishes the completed local review; the user separately authorized documentation commit/push/PR, a scoped COMMENT and resolution of only these two original threads.

An additional inherited synthetic-batch limit issue is recorded below rather than hidden behind a PASS total. It does not reproduce the original name collision and does not demonstrate an introduced remediation regression.

## Source provenance and isolation

- Previous reviewed HEAD: `614b09550a4057ff16f562df89ed5f7dd641777f`.
- Remediation and final observed PR73 HEAD: `293eedeb2fda1e3bbc09ba6219332a9564c9ee01`.
- Fetched/current Dev: `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`.
- Publication base was fetched again and remains Dev89a3f790; PR73 remains293eede. No verification results are attributed to a new source. Original local evidence packet and TV1 working tree are preserved; publication changes are documentation/byte-preservation metadata only. Tests are not rerun for publication.
- One direct-child remediation commit, parent614b095, exactly three files: `.github/workflows/ci.yml`, `frontend/src/pages/WhatIfPage.tsx`, `frontend/src/pages/WhatIfPage.test.tsx`;69 insertions/1 deletion. No additional HEAD delta observed.
- Original [review6165470276](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73#pullrequestreview-6165470276), inline findings4781369874/4781369886 and TV3 comments7382183739/7382194204 read. Reuse original PR74 evidence now in reviewed Dev; no historical campaign recreation.
- Isolated source: `/tmp/tv1-pr73-remediation-293eede`. Before installs: root/frontend and parent `/tmp/node_modules` absent; root/frontend `.env` absent. Worktree wrapper timed out during setup; independently verified122tracked frontend/SDK/manifests/workflow file contents against immutable remediation Git blobs before accepting the build binding. This is not a claim that the interrupted wrapper returned cleanly.
- Original TV1 branch remains `feature/tv1-sc06`. Original SC10 report SHA256 remains `6914d3508bd8ceccf3d5c52e58f47226c64bc0ebf1a9e7d23ac53b7692bca3cb`. No changes to product, existing tests, SDK, contract, deployment source or original worktree. Temporary independent test removed from source checkout after capture; evidence copy retained.

## F73-TV1-01 — actual remediation and execution

Workflow lines355–372 install locked root SDK closure with `npm ci`, then locked frontend dependencies, lint, `npm run build --prefix frontend`. Actual Bash runner uses `-e -o pipefail`; tee does not turn a failing installation into success. Build remains `tsc -b && vite build`.

Both root/frontend package manifests and lockfiles are byte-identical old→new; both locks are version3. Root declares ethers6.17.0; `simulator/validation.ts` imports ethers. Actual `createRequire` resolution from that SDK source resolves `/tmp/tv1-pr73-remediation-293eede/node_modules/ethers/lib.commonjs/index.js`, version6.17.0. No ts-ignore, compiler relaxation, shim, copied engine or validation relaxation in remediation.

Actual local commands, Node24.15.0/npm11.12.1:

| Command | Result |
|---|---|
| `npm ci` | exit0,48packages installed, no inherited node_modules |
| `npm ci --prefix frontend` | exit0,94packages installed, after root install |
| SDK-source createRequire resolution | ethers6.17.0 in root node_modules |
| `frontend/node_modules/.bin/tsc -b frontend` | exit0 |
| `npm run lint --prefix frontend` | exit0,8inherited wallet warnings |
| `npm run build --prefix frontend` | exit0,716modules, existing >500kB warning |
| `npm test -- src/pages/WhatIfPage.test.tsx src/data/whatIf.test.ts src/components/WhatIfResults.test.tsx` from frontend | **35PASS**,3files, exit0 |

No frontend-only known failure rerun, full frontend suite,146SDK suite, historical A–H campaign or Treasury differential rerun locally. TV3's669local frontend count is not an independent local result here and is not CI execution evidence.

## Actual GitHub Actions — event labels corrected

All six requested existing workflows independently observed completed/success; metadata head SHA is293eede for each. **TV3's comment reverses the TV4 and fallback push/PR labels.** Use actual event and checkout, not author labels or Netlify success.

Actual merge checkout: `c156163327d6288ae3e805fcba15b28a143196c3`, ordered parents Dev89a3f79 + remediation293eede. Metadata head_sha293eede is not the PR actual checkout. Some run pull_requests.base.sha metadata retains olderad92; commit parents/log checkout establish tested integration source.

| Workflow / actual event | Run / relevant job | Actual checkout | Executed scope |
|---|---|---|---|
| TV4 push | [47130354191/144338031390](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47130354191/job/144338031390) |293eede | Root install→frontend install→lint→tsc-b/Vite, success |
| TV4 pull_request | [47130374064/144338097143](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47130374064/job/144338097143) |c156163 | Same ordered frontend gates, success |
| Simulator pull_request |47130374047/jobs144338095672,144338095310 |c156163 | Existing CI install/typecheck/build;146tests/0fail; differential10Node tests/0fail, not10independent campaigns |
| SC10 offline pull_request |47130373884/job144338096393 |c156163 | Fetch immutable e17 source, install,3syntax checks,22offline tests/0fail; fetching FETCH_HEAD did not replace merge checkout |
| Fallback pull_request |47130374070/job144338095666 |c156163 | Python2tests OK, actual anonymous OCI fallback/version verification,191contract tests/0fail, SC01ABI agreement |
| Fallback push |47130353708/job144338029776 |293eede | Same forced-fallback gates success |

Frontend workflow does **not** run Vitest or browser acceptance. Typecheck/build are phases of the same `tsc -b && vite build` step, not separate CI jobs. No669frontend-tests-in-CI claim. Six workflow conclusions do not mean every optional job executed; publish skip/forced-fallback primary skips retain their conditions. Raw job logs and exact line anchors in `ci-continuity/disposition.txt`, `ci-anchors.txt`, `additional-ci-anchors.txt`. Logs were read, not rerun. Attestation payload/artifact contents were not independently inspected. Existing install audit warnings/lint warnings/bundle warnings are not silently repaired.

## F73-TV1-02 — implementation and independent cases

`WhatIfPage.tsx:25–32`: allocate stable internal key once per add event, evaluate current plans inside functional state updater, use exact current names Set and advance candidate `Kế hoạch N` until unused. Existing manual values are not rewritten. Display names do not become plan/step/proposal keys. `update` clears comparison/error; SDK comparison name/limit validation unchanged.

Four added TV3 regressions were read and executed in the35focused local tests above. Additional independent tests use actual React consumer and SDK, not a copied naming algorithm.

| User case | Independent observation |
|---|---|
| A Original order/Add/delete-first/Add/Run | PASS; unique B trước/Kế hoạch3/Kế hoạch4;3variants, actual baseline400paid/600remaining |
| B Manual next generated name occupied | PASS; skip consecutive occupied names, keep manual values unchanged |
| C Rename then add | PASS; skip occupied name or reuse renamed-away default without retargeting |
| D Rapid adds | PASS for5same-act additions below limit: unique names/IDs and real7variant result; native browser sequential rapid additions also unique |
| E Delete first/middle/last then add | PASS; survivor names, plan nodes, execution references unchanged |
| F Repeated delete/add cycles | PASS;5cycles, manual survivor and step/reference stability |
| G Manual duplicates | PASS; user values retained, actual SDK rejects alternatives name with INVALID_SHAPE; no comparison |
| H Name/whitespace contract | Exact case-sensitive, no Unicode normalization; internal whitespace/zero-width preserved. Empty/leading-trailing trim-whitespace/over128UTF-16 reject. Native text input strips LF; direct SDK raw LF rejection tested separately |
| I Stable identity | PASS; plan/name/step/select/proposal DOM nodes and execution references stable across rename/add/delete/reorder/promotion |
| J Result invalidation | PASS;22mutation cases clear previous comparison; valid re-run recomputes, preset replaces/runs; failed import distinction preserved |
| K Maximum comparisons | Sequential16accepted/Add disabled; delete/add recovers; SDK rejects17. **Synthetic same-act boundary failure below** |
| L Baseline deletion/replacement | PASS; successor promotion, explicit baseline promotion flips signed delta, zero plans rejected, complete delete/readd works |

Independent adversarial file: **53tests:52PASS/1FAIL, exit1**. Do not describe this run as all-green. Initial harness selector mismatch is preserved separately; it selected an unrelated empty GovernanceAddress status rather than `.what-if-empty[role=status]`. Corrected selector retained the behavioral assertions, with no product/timeout changes.

### Additional inherited limit observation — not a new remediation regression

Minimal synthetic reproduction: create15plans→run→within one React `act`, invoke Add.click three times→Run. Actual18unique plans; SDK rejects `alternatives · LIMIT_EXCEEDED`, no stale comparison rendered. Source `WhatIfPage.tsx:25–32` lacks count guard inside updater; line90 disables by rendered count only. Old HEAD line81 has the same unconditional-append/rendered-disable pattern. Thus inherited by source comparison, not introduced by name remediation; old runtime was not rerun.

Native WebKit sequential Add actions stop at16; Add disabled and16variant comparison succeeds. Distinct physical-click batching failure **not established**. No financial corruption or validation bypass: SDK limit remains enforced. Potential minimal future hardening is a current-state comparison-count check inside updater, owned by TV3; no patch performed and no new work imposed as a condition for closing these two findings. If broader hard-limit interaction acceptance is required, retain this observation for separate disposition.

Separate disposition **TV1-REMEDIATION-BATCHED-LIMIT — P3 / Low, inherited robustness observation; NON-BLOCKING for the two original finding closures**. Impact is limited to an over-limit local comparison draft becoming unrunnable until extra plans are deleted; SDK validation fails closed. No duplicate payment, arithmetic corruption, chain action, authorization bypass or data exfiltration was observed. Reproduction is synthetic same-batch only, not established for distinct physical clicks. TV3 may disposition optional updater-count hardening separately; this observation is not marked fixed/resolved and no production edit is authorized or performed here.

## Actual browser and actual downloaded JSON

Exact locally built293eede source, Vite production preview `http://127.0.0.1:4176/what-if`; no mutable Netlify preview attribution. Managed Chromium launch failed twice (no DevTools/CDP endpoint), so actual verification used **WebKit**, UA `AppleWebKit/605.1.15 Version/60.5 Safari/605.1.15`. Do not relabel as Chromium.

Observed browser actions: original sequence at desktop and mobile; manual duplicate INVALID_SHAPE; rename/add collision skipsKế hoạch3→4; native rapid adds unique names/IDs; baseline promotion/deletion; mutation invalidation; sequential maximum16. Desktop1366px/mobile390px had document scrollWidth=clientWidth, including fractional results; full-page screenshots retained. No uncaught page errors. Network capture contains only6local document/assets/runtime/font/image GETs, no consumer fetch/XHR/liveRPC/wallet activity in this fixture/no-wallet environment. This does not prove configured inherited WalletProvider can never read RPC; original PR74 boundary remains.

Actual download from the real UI button:4727bytes saved as `browser-fractional-comparison.json`, not mocked URL/callback. ProposalA=`800.123456789012345678 BUD`, B400, balance1000; baseline A-first versus B-first. Complete parsed downloaded object deep-equals `JSON.parse(stringifySimulation(compareScenarios(...)))` using actual source SDK and actual consumer input conversion.

- Exact base-unit paid amount `800123456789012345678`.
- Signed disbursed delta `-400123456789012345678`; final-balance delta `400123456789012345678`.
- UI displays `-400.123456789012345678 BUD` and `+400.123456789012345678 BUD` without rounding.

Equality stdout: `browser-json-equality.log`. Download/screenshot/observations files are local evidence; no human visual signoff or cross-browser certification claimed.

## SDK/security continuity and retained gates

All eight files `index/types/engine/validation/formatting/scenarios/comparison/snapshot.ts` have identical Git blobs across PR62`0dde7d3935fb761854de9a5d6df98ebc7a8fba17`, old614b095 and remediation293eede. Locks and consumer conversion/result/formatting modules unchanged. Reuse original PR74 source-bound financial BigInt/uint256, strict duplicate-name validation, Treasury request uniqueness, failure atomicity, explicit retry, signed comparison deltas, JSON serialization and offline boundary evidence. Current browser download independently rechecks fractional/signed serialization; no claim to have rerun all unchanged semantics campaigns.

During the completed independent verification there were no Smart Contract/ABI/SDK/deployment edits, secrets, live RPC, real wallet, signing, broadcast/deploy, commit/push/GitHub approval/merge. Publication is separately authorized only for this evidence, a scoped COMMENT and the two original thread resolutions; no blanket approval or merge. PR62/73 independent peer/integration gates, upstream PR69/70 dispositions, group release selection and live Sepolia acceptance remain separate. What-if is not silently included in core release.

## Evidence map

- `ci-continuity/`: exact diff/blob/lock provenance, relevant raw job logs/line anchors. Raw public GitHub API captures are consolidated in `github-api-records.json`, indexed by original filename with original raw text/SHA256; older filename references in investigator notes refer to those records, not missing evidence.
- `local-source-binding.json`:122actual local source files match remediation blobs; isolation limits.
- Root/frontend install, typecheck, lint, build logs; `focused-consumer-tests.log`:35local tests.
- `adversarial-review-results.json`, preserved test, raw JSON/log including inherited failure and initial harness failure.
- `browser-observations.json`, screenshots, real downloaded JSON and complete equality log.
- `GITHUB-REVIEW.md`: scoped finding-level COMMENT text prepared for authorized submission; the actual review URL is recorded on the evidence PR, not claimed before submission.
- `SHA256SUMS`: complete packet inventory; no historical PR74 packet copied.

No historical evidence copied into this packet; original PR74 evidence referenced by source/review links. No aggregation of local tests, CI tests, historical campaigns or assertions into a new total.
