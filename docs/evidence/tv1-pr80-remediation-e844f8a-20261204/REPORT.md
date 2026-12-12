# TV1 independent focused remediation review — PR80

**Reviewed HEAD:** `e844f8a644019f6182d7a3b3fca3382aa8155272`  
**Direct parent:** `624d652c9c88d2e9d1079ae354c93d60d14b9ba7`  
**Dev:** `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`  
**Deployment pin unchanged:** `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`

## Independent disposition

**F80-TV1-01 / P2: RESOLVED at this exact HEAD.** D — Canonical K2/membership changes from FAIL to **PASS for the focused remediation scope**, not blanket PR80 approval.

Actual [funding control flow:229–243](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/fund_sepolia_native.mjs#L229-L243) now invokes final read-only current-session verification before FUNDED_K2 for both full and newly authorized suffix sessions. [Verifier:145–162](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/reconcile_sepolia_native_funding.mjs#L145-L162) invokes [canonicalProof:108–141](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/reconcile_sepolia_native_funding.mjs#L108-L141) for every locally retained signed identity: approved transaction identity, receipt status/block/index, canonical block membership, two descendants, receipt reread stability, and equality to retained coordinates/cost fields. Changed, missing or inconsistent evidence prevents success and enters FAIL_STOP. No automatic resend/continuation or receipt replacement; original authorization boundaries remain unchanged apart from the separate TV2 nonce-validation delta, for which this review gives no independent disposition.

K2 means **two descendants, not consensus finality**. Sequential read observations cannot guarantee against a later reorg. The fix closes the original omitted-final-reobservation defect, not an impossible permanent canonicality guarantee.

## Focused local execution

**63 PASS / 0 FAIL / 0 SKIP**, exit0, Node v24.15.0. Both existing native test files were selected by name pattern, including all seven new F80-TV1-01 cases; approximately2.59s Node duration. Exact selector, TAP and exit retained in raw/. See TESTS.md for invocation, dependency reuse, offline enforcement and NOT RUN items.

Full batch: one-descendant reinclusion, mature reinclusion, membership mismatch, reverted/missing receipt must reject with specific errors, retain old receipts, and stop after six sends. Suffix: both insufficient-depth and mature moved receipt must reject with only nonce5 sent. Existing positive full and suffix k0/k1/k5 cases, strict identity/receipt/prefix tests, ambiguity and expiry/fresh authority cases also passed. Expected security rejection is asserted test success; no product-test failures were hidden. No new tests/campaign, historical172 suite or120 supplemental probes rerun.

Inherited kernel socket denial was active; separate parent/exec-child EPERM smoke passed. No live RPC or real private material/signing/funding/broadcast/deployment.

## Actual GitHub Actions evidence

| Run | Event and checkout | Observed result |
|---|---|---|
| [47244922871](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244922871/job/144745647686) | workflow_dispatch; trigger=expected HEAD=actual checkout e844f8a… | Both exact native selectors;188 PASS/0 FAIL/0 SKIP; job and executed steps success |
| [47244928578](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928578) | pull_request; expected HEAD e844f8a…; trigger/checkout194727fdb62295a713a68e1ba0dbe7a21cf6d33c | Both exact native selectors;188 PASS/0 FAIL/0 SKIP; job and executed steps success |
| [47244928499](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928499) | pull_request; initial checkout same synthetic merge |10 successful jobs; publish skipped; no native-funding selector |
| [47244928696](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928696) | pull_request; checkout same synthetic merge |2 installer regressions and182 Solidity tests passed; ABI gate; no native-funding selector |

Actual logs and API job/step outcomes were read, not just green run status. Five emitted native module/test hashes match locally reviewed source for both SC10 runs (`raw/ci-source-hash-match.json`). Exact log references, jobs and exits are in ci/report.md. Native-test numeric exit codes are not separately printed: **[INFERENCE] exit0 follows successful shell steps**, distinct from local directly recorded exit0. Some broader TV4 checks explicitly print exit0; no claim all broader checks print numeric exits. No supplied execution is Dev-push CI; PR targeting Dev does not prove Dev-push execution. No additional workflows were triggered.

Original exact-head GitHub execution evidence gap is **resolved for these SC10 selectors** by the dispatch checkout. Native CI parent/child global network-denial gap **remains**: fake providers/synthetic inputs are not an enforced sandbox. No fresh live preparation or operational acceptance evidence is supplied by these logs.

## Source continuity and remaining scope

A Secret boundary PASS, B Authorization/signed identity PASS, C Durable journal PASS **process-level only**, F Explicit remainder authorization PASS are carried forward only for unchanged implementation and previously tested scope. D PASS is focused as above. E TTL/ambiguous submission stays **PARTIAL**. Full justification and assertion limitations: DELTA-REVIEW.md. Six changed files and exact blob inventories/diff: PROVENANCE.md and raw/. Prior evidence is referenced via [PR81](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81), not replicated or overwritten.

Remaining limitations: deadline sample-to-dispatch interval; no absolute filesystem/power-loss durability; no global native CI network guard; trusted host/human attestations and complete journal export; no full positive human CLI/live preparation; no real wallet/funding/deployment acceptance. No prior PARTIAL or NOT RUN is upgraded without new evidence. TV2 retains independent nonce and arithmetic responsibility.

PR80 was still **Draft/open** and Issue20 **OPEN** at final read-only observation (`raw/final-pr-state.json`, `raw/final-issue20-state.json`). Security acceptance of this finding is not funding/deployment authority. Recommended next action: owner may authorize publication of the prepared focused review; separately obtain TV2 disposition and remaining human/operational conditions. Do not merge, fund or deploy solely on this report.

## Evidence and boundaries

Separate packet and detached worktree; original feature/tv1-sc06 and original evidence preserved. No production source edits, repin, unrelated PR changes, push, PR creation, review posting, thread resolution, approval or merge. GITHUB-REVIEW.md is a draft only. No blocked prior procedures were continued. SHA256SUMS covers the final packet excluding itself; scan-report.json records sensitive-content screening including archived CI logs. No secrets were read. Public CI metadata/logs may contain public usernames, addresses, endpoints and repository history; screening is not a guarantee against arbitrary unknown secret formats.
