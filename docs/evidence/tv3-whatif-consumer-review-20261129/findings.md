# Findings and integration gates

## F62-TV3-01 — P2 — direct source consumer does not pass frontend TypeScript configuration

- Exact reviewed SHA: `d4a0fb563e66be951760167a6f62b246821dc17c`.
- Locations: `frontend/tsconfig.app.json` compilerOptions.erasableSyntaxOnly; `simulator/validation.ts:10–15` ScenarioValidationError constructor at line 11; `simulator/snapshot.ts:46–51` SnapshotReadError constructor at line 47.
- Expected: importing supported engine and pinned adapter into the present frontend must pass its TypeScript configuration before production integration acceptance.
- Actual: both exported error classes use TypeScript constructor parameter properties. The app enables erasableSyntaxOnly, which rejects these non-erasable declarations. A minimal importer with exactly these two module entries and the existing app options emits four TS1294 errors, exit 2. Existing app build still passes because there is no production simulator import.
- Reproduction: copy `raw/frontend-import.ts.txt` to `frontend/.tv3-import.ts` and `raw/frontend-tsconfig.json.txt` to `frontend/.tv3-tsconfig.json`; after isolated root/frontend npm ci, run from frontend: `node node_modules/typescript/bin/tsc -p .tv3-tsconfig.json`. Keep compiler options unchanged. Remove only these temporary probe files afterward. Exact source/output in raw directory.
- Consumer impact: a direct source-import implementation cannot pass the current frontend type/build gate. Raw Vite transform is not a substitute: separate Vite probe succeeds, while typecheck fails.
- Minimal suggested fix: TV1 may replace parameter properties with explicit typed class fields and equivalent constructor assignments; alternatively TV1/TV3 may define a separately compiled ESM/declaration package boundary. Preserve error class/code/path/field contracts and do not turn off the frontend check globally. No code is patched in this review.
- Owner: TV1 `@nvdungmim` for module syntax/package contract; TV3 `@LangXiTrum2005` for chosen consumer boundary.
- Disposition: **blocking direct-source frontend integration acceptance**, non-blocking core engine semantics review. PR62 acceptance remains PARTIAL, not a claim of a deployed frontend defect or incorrect Treasury model. Source changes require a new exact-SHA scoped recheck.
- Classification: **unsupported integration / reproducible compiler compatibility gap**, not toolchain setup failure. Node24.15.0/npm11.12.1 and lockfile-installed frontend TypeScript6.0.2 were used.

## Integration gaps — not fabricated product vulnerabilities

No production frontend What-if engine/adapter consumer exists at reviewed source. Therefore What-if loading/error/empty UI, pin/freshness display, authoritative-cache isolation in a real simulation flow, stale response handling, plan editing, bounded result rendering and no-wallet simulation UX are **NOT IMPLEMENTED**, not passing production tests. Existing frontend safety patterns and pure engine labels do not close these gates. TV3 owns implementation after scope agreement; TV2 owns transport/API context coordination. See integration-plan.md.

Adapter intentionally does not take deploymentId, confirmation depth, finality or maximum age. Those are required trusted caller policy/context, not missing fields to add to PinnedScenarioRequest by assertion. No production caller currently enforces them. Historical SC06 fixture metadata and artifact SHA256 do not satisfy runtime keccak/live deployment policy.

## Live gate

**LIVE RPC ACCEPTANCE — SKIP / AUTHORIZED INPUTS PENDING.**

Owner-approved current endpoint/instance/deployment, independent patched Treasury/BUD runtime keccak, exact H/hash and numeric confirmation/finality/max-staleness policy have not been authorized/provided for this task. No RPC probe, Sepolia query, deployment, seed, wallet campaign, signing or transaction was performed. Synthetic protocol fixtures do not verify actual provider/archive capability. Keep PR62 Draft; no approval/merge/promotion inferred from CI or this report.

## F43-TV3-01 — P2 — malformed API proposal reaches render as success and crashes list

- Exact reviewed SHA: `d4a0fb563e66be951760167a6f62b246821dc17c`; same frontend bytes on current Dev `498fcf5f15fadf38194612d89916ac519e88b59d` and accepted SC06 source `227a0c9b4967ca5c78ca609600fa8e2845891418`. This is pre-existing, not introduced by PR62.
- Locations: `frontend/src/data/api.ts:161–166` loadProposals validates only proposalId/amount/state; `frontend/src/pages/ProposalListPage.tsx:10,18–20,67–70` assumes proposer/recipient/text/deadline have valid runtime types.
- Expected: malformed upstream proposal is rejected at the API boundary into the existing load error state, not accepted as a successful collection that throws during list rendering.
- Actual: a correctly scoped single-page response with `proposer:null` passes loadProposals and throws `TypeError: Cannot read properties of null (reading 'slice')` when actual ProposalListPage renders. With `deadline:"not-an-integer"`, loader succeeds then render throws `SyntaxError: Cannot convert not-an-integer to a BigInt`.
- Reproduction: copy `raw/malformed-review.test.tsx.txt` to `frontend/src/data/tv3-malformed-review.test.tsx` in the exact source worktree; run `npm test -- src/data/tv3-malformed-review.test.tsx` from frontend. Actual loader uses synthetic fetch; actual ProposalListPage renders via React server renderer/MemoryRouter; hook is mocked only to supply the loader's accepted collection. Both expected-not-to-crash assertions FAIL, command exit 1. No endpoint was contacted. This is render-path reproduction, not browser visual proof.
- Consumer impact: malformed/untrusted API data can break the proposal list rather than show controlled error/retry. No demonstrated signing bypass, asset loss or failure with valid backend responses.
- Minimal suggested fix: validate every consumed proposal field/type/range before returning collection/detail success; share the runtime schema with detail loading. Add focused malformed-field regression cases. An error boundary may contain unrelated render errors but is not a replacement for boundary validation; do not silently coerce bad fields to plausible on-chain data.
- Owner: TV3 `@LangXiTrum2005` (frontend boundary), coordinate API contract with TV2 `@daongocuong`.
- Disposition: blocking a claim of complete malformed-data/error-state handling; non-blocking PR62 pure-core semantics and previously accepted SC06 ABI/config correspondence. No request to repeat/reopen the completed SC06 campaign; fix in a separate frontend change.
- Classification: **product finding**, two fresh reproducible FAILs retained in `raw/malformed-consumer.log`, not a harness/environment/authorization failure.

## No new SC06 source change request

Issue43 is already closed after group acceptance and Project metadata confirmation on 29/11. This review does not reopen it, request repeat TV1/TV2 campaigns, or transfer PR21 approvals to unrelated sources. Current integrated bytes and actual consumer evidence must remain the stated scope; SC06 acceptance does not accept PR62 production integration.
