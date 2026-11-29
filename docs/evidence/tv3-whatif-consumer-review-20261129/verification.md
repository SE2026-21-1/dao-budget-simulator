# Independent focused verification — 29/11/2026

## Environment and isolation

Source worktree `/tmp/tv3-review-20261129/source` at PR62 `d4a0fb563e66be951760167a6f62b246821dc17c`. Evidence-only worktree `/tmp/tv3-review-20261129/evidence` based on Dev `498fcf5f15fadf38194612d89916ac519e88b59d`. Node `v24.15.0`, npm `11.12.1`; installed lockfile dependencies separately with `npm ci --cache /tmp/tv3-review-20261129/npm-cache --ignore-scripts --no-audit --no-fund` at root and frontend, both exit 0. No existing private cache or environment file reused. No applicable AGENTS.md found in clone. Package scripts read before checks. LSP status: no language servers configured; source tracing used imports/text after this observation.

No Issue40 checkout, Windows control, config digest, environment, caches, preregistration, paths, packet, allocation or operation window changed. No service/port started. No RPC, PostgreSQL, Anvil, Foundry campaign, browser wallet, signing or broadcast. Review installation uses new cache only. Production source is unchanged; five temporary probe files removed after capture, preserved only as evidence text.

## Fresh commands and observed results

Each probe was checked once after its last edit. Raw stdout/stderr is retained, including compiler failure, two malformed-data render failures and warnings; no failure was deleted or recategorized as PASS.

| Working directory | Actual command | Observed result | Scope |
|---|---|---|---|
| source | `node --import tsx --test --test-reporter=tap .tv3-consumer.test.ts` | exit 0; 8 PASS / 0 FAIL / 0 SKIP | New independent consumer harness, not historical simulator suite |
| source/frontend | `npm test -- src/chain/config.test.ts src/chain/governanceActions.test.ts src/chain/transactions.test.ts src/data/api.test.ts src/data/useProposalFixtures.test.tsx src/components/TreasurySection.test.tsx src/pages/ProposalDetailPage.test.tsx` | exit 0; 7 files / 85 tests PASS | Existing SC06/config/API/actual Treasury and proposal consumer tests; NOT What-if UI tests |
| source/frontend | `npm run lint` | exit 0; 8 existing wallet warnings | 7 Fast Refresh export warnings and 1 set-state-in-effect warning; not warning-free |
| source/frontend | `npm run build` | exit 0 | Existing app tsc -b + production Vite build, 546 modules; bundle warning >500kB, main JS 753.81kB |
| source/frontend | `node node_modules/typescript/bin/tsc -p .tv3-tsconfig.json` | **exit 2 / FAIL** | Unchanged frontend compiler options plus direct engine/adapter source importer; four TS1294 errors, F62-TV3-01 |
| source/frontend | `node .tv3-bundle.mjs` | exit 0 | Isolated Vite ES library bundle of both import entries, 158 modules, 162.54kB unminified; NOT installed production frontend consumer |
| source/frontend | `npm test -- src/data/tv3-malformed-review.test.tsx` | **exit 1; 2 FAIL** | New targeted actual loader→actual React list render reproduction: null proposer and invalid deadline; F43-TV3-01, pre-existing frontend robustness issue |

Do not sum the two test counts into a product campaign: 8 synthetic engine/adapter checks and 85 existing frontend regressions have different scope and potentially overlapping assertions. No full Foundry182, SC0632, historical What-if144, BE09, MetaMask, Issue40 regression126 or security campaigns rerun. Historical TV4 144 PASS/0 FAIL/0 SKIP on 27/11 remains TV4's historical observation, not this review's fresh result.

## Harness coverage and regression mapping

Probes are reproduced by copying raw `*.txt` files to the temporary paths in the command table; consumer.test.ts.txt goes to source/.tv3-consumer.test.ts. Resolve imports relative to that source root, not the evidence directory. Root tsx transpiles the test; this is runtime consumer behavior evidence, not a separate full TypeScript harness typecheck. Frontend import probe independently runs its real compiler configuration.

| Requested regression | Result / evidence |
|---|---|
| Shared ABI/config compatibility | PASS scoped current consumer tests and static shared/frontend ABI equality; no fresh Solidity compiler/provenance campaign |
| Valid input / exact bigint / large uint256 | PASS harness A, F and strict wire group |
| A: 10000 BUD −1000 BUD | PASS exactly 9000 BUD hypothetical |
| B: insufficient funds | PASS unchanged balance/paid set, zero modeled expenditure |
| C: duplicate/zero request IDs | PASS shared request pays once, second proposal request-already-paid |
| D: top-up/retry | PASS failure excluded, top-up 900 + start100 funds one 1000 payment |
| E: explicit different orders | PASS A800/B400 from1000: AB remaining200 vs BA600, exact signed string delta |
| F: overflow | PASS invalid uint256 input rejects; intermediate top-up returns balance-overflow and preserves state (does not throw whole scenario) |
| G: already-paid | PASS previous paid request blocks; adapter reads distinct supplied zero/shared ID |
| Invalid snapshot/config / wrong chain / runtime | PASS synthetic adapter error propagation for wrong chain/runtime; existing config tests cover frontend manifest/API/wallet binding; no deploymentId field exists in adapter |
| RPC failure / abort / timeout | PASS synthetic sanitized rejection; no partial returned scenario or latest fallback. Not actual live-provider verification |
| Loading/error/empty mapping | Existing API/Treasury/proposal consumer regressions PASS; What-if component mapping NOT IMPLEMENTED |
| Stale async responses | Existing API/transaction context guards reviewed/tested in targeted files; What-if request/result context NOT IMPLEMENTED |
| Hypothetical versus actual | PASS pure result kind/source semantics, NOT IMPLEMENTED production What-if UI/cache separation |
| No unintended wallet action | Adapter calls only four read methods in synthetic fixture; core has no wallet. What-if UI flow NOT IMPLEMENTED; no MetaMask campaign claimed |
| Frontend module compatibility | PARTIAL: Vite transform PASS, direct-source frontend TypeScript FAIL; current no-import app build PASS |

The pure harness scenarios are not on-chain transactions. Empty steps preserve funds: requested/pending/succeeded/queued proposals do not reserve money. Validation limits confirmed in source, not performance-benchmarked at full limits; no current What-if UI exists to measure rendering. UI/browser visual proof for a real What-if consumer is NOT IMPLEMENTED/NOT CHECKED, not covered by happy-dom tests or a successful build.

## Logs and historical evidence

`raw/check-results.txt` records actual seven command exits. `raw/consumer.log`, `frontend-targeted.log`, `frontend-lint.log`, `frontend-build.log`, `direct-import-ts.log`, `direct-import-vite.log`, `malformed-consumer.log` retain original check output. Five probe sources are included as text for reproduction, not production code. The malformed-data probe belongs under frontend/src/data, not source root, and uses actual React server rendering with a mocked hook to supply the actual loader output. Its two expected-not-to-crash assertions fail; do not conflate these failures with the 85 passing established frontend tests.

Historical evidence read: [TV4 27/11 scoped PR62 review](https://github.com/SE2026-21-1/dao-budget-simulator/blob/24f66b6cae0f13651c622625adcc687e6d11fffd/docs/evidence/2026-11-27-pr62-tv4-review.md) and [authorized live prerequisite checklist](https://github.com/SE2026-21-1/dao-budget-simulator/blob/a265434cd2c4f3acde4b382dfd9274d581961584/docs/evidence/2026-11-27-r2-receiver-deltas.md#live-read-only-configurationacceptance-checklist--still-skip). Full PR62 changed-file list/diff (28 files), actual engine/adapter/validation/formatting/comparison/order source, tests, workflow/config and handoff docs were read; no CI status substituted for source review.
