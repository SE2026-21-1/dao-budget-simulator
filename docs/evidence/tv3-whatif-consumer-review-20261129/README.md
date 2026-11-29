# TV3 — independent SC06 / What-if consumer integration review

Date: 29/11/2026. Reviewer: `@LangXiTrum2005` (TV3). Evidence-only branch; no production changes, no merge into Dev, no PR62 author-branch edit.

## Separate dispositions

**TV3 SC06 CONSUMER REVIEW ACCEPTED — SCOPED TO EXACT REVIEWED SOURCE**

Scope is the accepted SC06 ABI/config/encoding consumer correspondence and exact unchanged integrated bytes, NOT all frontend robustness, current runtime, wallet/testnet, receiver or PR62 acceptance. Issue43 was already **CLOSED/completed** at collection; TV1 final group acceptance and Project reload confirmation were posted at [7250598353](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43#issuecomment-7250598353), following [TV4 technical acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43#issuecomment-7249785717). Do not reopen obsolete PR21/TV1/TV2/TV3 campaign gates. New pre-existing malformed API/render finding F43-TV3-01 is separately documented; it does not invalidate matched Solidity ABI/config or relabel historical SC06 evidence.

**TV3 WHAT-IF CONSUMER REVIEW PARTIAL — INTEGRATION/LIVE GATES REMAIN**

Pure engine/adapter interface review is favorable within documented assumptions, but direct-source frontend TypeScript compatibility fails (F62-TV3-01), production What-if frontend consumer is **NOT IMPLEMENTED**, and live prerequisites are pending. This is a GitHub COMMENT disposition, not whole-PR approval or request to promote Draft. Core 'executed' means hypothetical modeled payment, never actual Governor Executed or execution authority.

**LIVE RPC ACCEPTANCE — SKIP / AUTHORIZED INPUTS PENDING**

## Exact source and current GitHub state

| Reference | Exact observed value | Meaning |
|---|---|---|
| [PR62 HEAD](https://github.com/SE2026-21-1/dao-budget-simulator/tree/d4a0fb563e66be951760167a6f62b246821dc17c) | `d4a0fb563e66be951760167a6f62b246821dc17c` | open, Draft; actual reviewed/check source |
| PR62 base | `d63842ae50dc9a29a42529ce7cd08ca7c569759e` | base is ancestor of HEAD; merge base with current Dev also this SHA |
| Current Dev | `498fcf5f15fadf38194612d89916ac519e88b59d` | differs from initial user handoff f15f192; neither current Dev nor PR62 HEAD is ancestor of the other |
| Accepted clean SC06 source | `227a0c9b4967ca5c78ca609600fa8e2845891418` | full relevant contracts/sharedABI/frontend/provenance object equality checked, not inferred approval transfer |
| Current historical PR21 head | `d1ddc0b67ecff7faebcf1d0b83fb823bcbc37886` | closed, unmerged; NOT used as current Dev source |
| Issue43 | closed at `2026-11-29T04:21:16Z` | final group acceptance already completed; no issue state change performed here |
| Evidence branch base | `498fcf5f15fadf38194612d89916ac519e88b59d` | separate `evidence/tv3-whatif-consumer-review-20261129`; contains reports/raw evidence only |

PR62 changes 28 files: eight simulator TS modules, simulator tests/differential harness, simulator workflow, root package/TS includes and docs/README. No frontend/contracts/shared ABI change. Full diff and relevant source/tests read. Current PR62 reviews/comments/inline and Issue43/PR21 history were retrieved; PR58 accepted TV1/TV2/TV3 history read as detailed in sc06-consumer.md. At collection PR62 has one TV4 COMMENT review (6096047429), no inline comments, bot preview plus TV4 delta comments. Historical CI/test observations remain attributed, not fresh executions.

Relevant trees `contracts/`, `shared/abi/`, `frontend/src/`, frontend runtime config, SC06 checker/provenance/version verifier and canonical archive are identical at accepted227a0c9, PR62 HEAD and currentDev498fcf5. See [exact object IDs and trace](sc06-consumer.md). This establishes source continuity for the specified bytes, not blanket whole-commit approval. Simulator itself is not on Dev yet.

## Review matrix

`P` below means exact PR62 SHA `d4a0fb563e66be951760167a6f62b246821dc17c`; `D` means Dev `498fcf5f15fadf38194612d89916ac519e88b59d`. Relevant SC06/frontend sources are identical at both. PASS always includes the stated boundary, never unimplemented/live behavior.

| Scope | Result | Exact source | Evidence | Limitation |
|---|---|---|---|---|
| SC06 ABI consumer | PASS | P/D `frontend/src/chain/transactions.ts:2–10,105–165`, `governanceActions.ts:36–149`; shared/abi; contracts | Full local Governor/Treasury ABI byte identity with shared, token/Timelock subset signatures traced; create/state/snapshot/deadline/cast/historical power/queue/execute/cancel/IDs/events mapped; focused tests | No fresh Solidity compile or SC0632; known token/Timelock-specific diagnostic fallback documented |
| SC06 configuration consumer | PASS | P/D `chain/config.ts:8–48`, `transactions.ts:23–62`, `data/api.ts:81–99,239–255`; deployment/export/preflight scripts | fail-closed signing, all five identities/API chain+deployment+pin, fixture distinction, manifest provenance review; config tests | Trusted runtime configuration, not browser runtime-keccak/light-client proof; local no-API fixture default not live acceptance |
| What-if input/output interface | PASS | P `simulator/types.ts:1–116`, `validation.ts:63–113`, `index.ts:1–7` | actual required/optional fields, strict shapes, opaque proposal IDs, zero/shared request IDs; new harness | NOT Governor eligibility/quorum/ETA/operation simulator |
| Frontend module/bundler compatibility | PARTIAL | P `validation.ts:11`, `snapshot.ts:47`; frontend tsconfig.app.json | direct-import tsc FAIL TS1294; raw Vite library transform PASS; current no-import app build PASS | F62-TV3-01 blocks direct-source consumer; Docker/package closure also needs deliberate integration |
| Numeric precision | PASS | P `formatting.ts:4–47`, engine.ts | exact 18-decimal bigint/base-unit decimal-string roundtrip >MAX_SAFE_INTEGER and UINT256_MAX; signed delta serialization | Source wrapper needs explicit bigint serializer; signed/unbounded cash-flow display differs from uint256 amount formatter; no What-if UI yet |
| Treasury simulation semantics | PASS | P `engine.ts:6–57`, Treasury.sol:29–43 | new A–G consumer harness: sufficient/insufficient/shared/zero/top-up/retry/order/overflow/prepaid | Synthetic hypothetical transitions only; cumulative flows may exceed uint256, per-step balance may not; no reservation/governance proof |
| Snapshot binding | PARTIAL | P `snapshot.ts:76–88,123–165` | exact H/hash, two canonical anchors, all code/state blockHash/requireCanonical; independent expected keccak contract | Adapter validates supplied identity; deploymentId/finality/confirmations/max-age remain caller policy, not implemented frontend/live proof |
| Paid-request scope | PASS | P `snapshot.ts:85–88,157–165` | supplied-proposals-only + queried distinct zero/shared request IDs; adapter→engine probe | Not global paid history; new request scope needs reread; actual prior paid amounts not provided |
| Adapter failure behavior | PASS | P `snapshot.ts:69–75,89–121,139–147` | wrong chain/runtime, sanitized provider failure, abort and whole-read timeout new offline probes; source no partial/latest fallback | Synthetic transport only; cannot forcibly cancel arbitrary injected transport; generic RPC_READ_FAILED may not distinguish unsupported/archive cause |
| Hypothetical/actual separation | PARTIAL | P `types.ts:8–14,76–90`, engine result.kind; existing frontend action path | core/source labels explicit, no frontend production import or cache write from simulation | No production What-if UI/cache isolation test; must not call execute on simulation success |
| Async context safety | PARTIAL | P/D `useProposalFixtures.ts:24–55`, wallet.tsx generation/session guards; P snapshot copy-before-await | existing adjacent stale/lease regressions; adapter input copy/deadline/abort reviewed | What-if consumer request key/generation/order-change guards NOT IMPLEMENTED; no claim of canceling arbitrary transport |
| UX/error handling | PARTIAL | P/D actual load/error/stale/empty components, `api.ts:161–166`, ProposalListPage.tsx:10,67–70 | 85 established frontend tests PASS; new malformed API→actual list render probe **2 FAIL** | F43-TV3-01 pre-existing P2; What-if UX/error states NOT IMPLEMENTED; no browser visual acceptance |
| Frontend production integration status | NOT IMPLEMENTED | P/D App.tsx routes, pages/hooks/import graph; P README/docs handoff | No mounted What-if route/panel/hook, core/adapter importer, runtime policy bridge or result state | Core module + preview/green CI ≠ delivered frontend feature |
| Performance/input limits | PARTIAL | P validation.ts:4–5, formatting.ts:6, comparison.ts | exact 1000 proposals/10000 steps/10000 paid/16 plans/2M characters; oversize input rejection probe | No What-if rendering/recomputation consumer to measure; paging/debounce suggested, no evidence requiring Worker |
| Frontend trust boundaries | PARTIAL | P core/adapter; P/D existing transaction/API paths | Pure engine, adapter four read methods, existing tx gates independent | No What-if UI signing/cache separation flow implemented; pre-existing malformed-data issue is availability, not demonstrated signing bypass |
| Live RPC acceptance | NOT CHECKED | P adapter documented boundary | **SKIP / AUTHORIZED INPUTS PENDING** | No endpoint/probe/deploy/seed/transaction; mock protocol tests are not provider verification |
| Remaining dependencies | PARTIAL | P docs/what-if-budget-snapshots.md + integration-plan.md | owners/gates mapped below | No release/ready/merge acceptance inferred |

## Findings and actual checks

- **F62-TV3-01 / P2:** direct source import fails the current frontend compiler because error-class constructor parameter properties violate erasableSyntaxOnly. TV1+TV3; blocks direct-source frontend integration, not engine correctness.
- **F43-TV3-01 / P2:** pre-existing API boundary accepts `proposer:null` or invalid deadline; actual proposal list render throws. TV3 with TV2 contract coordination; blocks complete malformed-data/error UX claim, not SC06 ABI/config acceptance or PR62 core semantics. Separate frontend fix; no production code changed here.

Full locations, expected/actual, reproduction, impact, fix, owner and blocking disposition: [findings.md](findings.md).

Fresh checks: new offline harness **8 PASS/0 FAIL/0 SKIP**; seven targeted existing frontend files **85 PASS**; lint/build exit0 (warnings retained); raw Vite import transform exit0; direct-import TypeScript **exit2**; targeted malformed API/render reproduction **2 FAIL / exit1**. These are separate scopes, not a combined campaign total. No test assertions/timeouts were weakened. Commands, exact limitations and raw outputs: [verification.md](verification.md), [raw/check-results.txt](raw/check-results.txt).

## Integration architecture and remaining owners

1. TV1/TV3 resolve module syntax/package/declaration/dependency/Docker copy closure; current frontend-only container does not copy simulator/shared Treasury+BUD ABIs or install root ethers. A successful two-install worktree Vite probe does not prove that deployment artifact can contain a consumer.
2. TV1/deployment owner + TV2 supply approved current read-only endpoint/instance/deployment, independently trusted patched runtime keccak, exact H/hash and numeric confirmation/finality/staleness policies. Do not reuse artifact SHA256 or archived Issue40/receiver42 endpoints.
3. TV3 implements a distinct read-only What-if caller/view with exact amounts, preserved pin/paid scope/assumptions, limits, safe loading/error/stale UX and stale-response identity guards; never rewrite authoritative caches or transaction permission. No wallet signing needed for simulation.
4. TV3 adds targeted actual consumer component/context tests and browser proof after implementation; TV2 coordinates trusted context/transport; TV4 runs the separately authorized bounded live EIP-1898/archive check only after owners supply prerequisites.

Exact derived wire types, serialization/cumulative-delta rules, input/plan edits, no-reservation UX and minimal acceptance plan: [integration-plan.md](integration-plan.md). No production implementation is silently added to PR62. No Issue40 lifecycle, private source/config/control/cache/environment/preregistration/evidence/window/allocations were touched. Exact protected executable source `7526e045753707599e98d08d69f1b64380027291` was not changed or run.

## Evidence integrity and limits

Raw API snapshots and check logs are public-source/synthetic only; no credentials/env dumps. SHA256SUMS inventories delivered files except itself; it is integrity metadata, not Ethereum runtime identity, blockchain proof or a cryptographic reviewer signature. Reports/raw packet are published on a separate evidence branch and linked by immutable commit SHA in GitHub comments. No PR62 Draft change, approval, merge or Issue43 state transition is performed. Final publication URLs are reported by the posting command, not invented in advance.
