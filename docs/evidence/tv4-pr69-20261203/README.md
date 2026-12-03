# PR69 — TV4 remediation and review, 03/12/2026

## Source and authority

- Reviewed executable delta: `c62328f45657f5254f05f86d0907572667131f1a` → `5147e705bb982b991bda02097f78ca5cfe4e2265`, not CSS-only. See [delta-review.md](delta-review.md).
- Escape fix: `1e7646d375ce87ce408a00d3c2f1721a97389787`.
- Unit/real-browser regression and usage: `75927f71de6121e0ddf382b8e276a42dc588d8d6`.
- Non-forced Netlify SPA rewrite: `5a6d85d6450d749c63ab8877c42c6df990512d14`.
- Checks ran against the authored working-tree changes over baseline HEAD5147 before those three commits. The browser report's `source` is that baseline, **not a claim that unmodified5147 passed**. Its exact source hashes bind the checked runtime/test/runner bytes to the commits above. Later evidence publication changes no runtime bytes.
- Actual current Dev tip is `ad92d11dab8c137830a6d78a47d94e4c8db861f1`; GitHub PR metadata still reports baseCDC. Old PR synthetic merge checks are not current-Dev checks.

This is technical evidence from TV4 and its review worker, **not independent human peer approval or visual acceptance**. No contract, BigInt formatting, full-value decimal copy, transaction input/calldata or receipt semantics changed. No wallet, database, chain, testnet, deployment, Netlify settings, production or release action was performed by these checks.

## Confirmed Escape failure and remediation

TV2 [review6161865536](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69#pullrequestreview-6161865536) is ground truth. In the fixture Overview, the first amount's portal Copy button physically overlaps the second amount trigger. Copy → Escape removes the portal and returns focus to the first trigger, but boundary hit-testing can enter the newly uncovered second trigger.

[hit-test-before.json](hit-test-before.json) records actual Chromium390×844/1366×768 on exact5147, original dialog `_r_7_` → unintended `_r_8_`, with no position change. Important automation limit: this headless build did **not** emit the deferred boundary event during pure idle ([idle-before.json](idle-before.json)). The reproduction sends a same-coordinate mouse input after Escape to request native browser hit-testing, not a DOM event, injected control or application-state mutation. It is not represented as a human stationary-mouse recording.

The fix shares a post-Escape hover latch across amount triggers. Normal initial pointer-entry hover remains intact. After Escape, a boundary entry or zero-motion pointer event cannot open an amount. Actual mouse/pen motion re-arms hover; deliberate focus, Enter/Space, click and touch activation still work. No arbitrary delay or new global listener is used. The existing180ms pointer-gap bridge is unchanged.

## Actual final-source verification

Environment: Linux x86_64, Node24.15.0/npm10.9.9; real headless Chrome157.0.8103.38 via Playwright1.58.2. Frontend dependencies installed from the candidate lockfile. Browser driver installed outside the repository; no dependency/lockfile change.

| Command | Result | Evidence |
|---|---|---|
| `npm --prefix frontend test -- --maxWorkers=2` | exit0;457PASS,1 opt-in live SKIP;26 passed files,1 skipped | [tests](final-frontend-tests.txt) |
| `npm --prefix frontend run lint` | exit0;8 existing wallet warnings | [lint](final-frontend-lint.txt) |
| `node frontend/node_modules/typescript/bin/tsc -b frontend --pretty false` | exit0 | [typecheck](final-frontend-typecheck.txt), [exit ledger](final-exits.txt) |
| `npm --prefix frontend run build` | exit0;existing >500kB bundle warning | [build](final-frontend-build.txt) |
| `cmp frontend/public/_redirects frontend/dist/_redirects` | exit0;rewrite carried into publish directory | [exit ledger](final-exits.txt) |
| `QA07_PLAYWRIGHT_MODULE=/tmp/tv4-20261203-browser-driver/node_modules/playwright/index.mjs node scripts/check_token_amount_browser.mjs --output docs/evidence/tv4-pr69-20261203/browser-verified` | exit0/PASS after final runner correction | [report](browser-verified/browser.json), [exit](verified-browser-exit.txt) |

The frontend suite includes the amount's direct callers and integer/uint256/one-wei/signed/rounding, API409/503/snapshot drift, governance, wallet-provider/session, route/controller and Treasury/chart tests. It does not run the opt-in live endpoint test without authorization. These are component/mock/fixture checks, not real-wallet or chain-campaign acceptance.

Real-browser regression checks both390px and1366px: exact localized unrounded amount; canonical browser-clipboard readback `10635.124999999999999998`; Copy → Escape with all dialogs closed and focus returned under same-position native hit-testing; deliberate2px movement opens the adjacent amount; Enter, Tab to Copy, Shift+Tab return, Escape return and Tab to next amount; outside click; explicitly mocked clipboard rejection. An additional390px touch context verifies first tap open/second tap close. Screenshots [390](browser-verified/escape-390.png) and [1366](browser-verified/escape-1366.png) show the actual dismissed surface. Clipboard readback is browser clipboard evidence, not OS-wide clipboard or human visual acceptance.

### Retained failures and non-final runs

The initial verification wrapper reached its120s command deadline while the browser command was running; incomplete results are retained, not labelled final ([limit](initial-command-limit.txt)). The final runtime suite/lint/typecheck/build all passed after the post-Escape-only guard refinement.

The first completed browser run failed because its generic first-amount selector raced asynchronous Treasury reconciliation and selected the recent-table61 BUD amount instead ([report](browser-final/browser.json), [output](final-browser-command.txt)). The runner now waits for the actual Treasury hero and its adjacent inflow trigger. No product assertion, amount, timeout or clipboard condition was weakened. After this **runner-only** correction, the full browser regression passed ([output](verified-browser-command.txt)). Accordingly `BROWSER=1` in the earlier final-exits ledger is historical; `VERIFIED_BROWSER=0` is the final browser result. The passing frontend/runtime checks remain applicable because runtime/test bytes did not change during that runner correction. Runs overlap and are not additive unique test totals.

## Preview/hosting and PR70 overlap

[preview.json](preview.json) verifies that the current public preview is actually5147 through Netlify deployID6b105ea04cd471cea408cbe7 and public deployment `commit_ref`, resolving the previously recorded stale-publication limitation. Direct/reload `/proposals` and `/treasury` still return Netlify404 on that old deployment; native SPA links work. The deployment processed no redirect rules. The new non-forced `/* /index.html 200` rule is built, but its effect on a **new matching preview** must still be observed; no old alias is relabelled fixed.

PR70 remains unchanged atc4a0585 with TV2 scoped approval; genuine TV3 DTO/native recovery/full-title disposition is absent. Private integration found duplicate `isUint256` declarations despite a clean API text merge. Keep the stronger78-digit PR70 helper, both proposal/summary validation families and PR69 full-title/card CSS at actual integration. Technical combined tests do not authorize merging either PR or impersonate TV3.

Only the App-level self-delegation controller persists across client-route changes. Document reload does not restore transaction hashes/status; Treasury/proposal controllers remain route-local as before. Disconnect preference persistence is not transaction persistence. No broad reload/real-wallet guarantee is claimed.

## Remaining gates

TV2 must independently disposition this Escape remediation and the executable c623→latest wallet/provider/session/transaction, API/governance, Overview/proposals/Treasury/chart delta not covered by its prior approval. TV3/assigned owner must supply actual human visual acceptance. Preserve already resolved Treasury guard/snapshot/license scopes and sealed packets; do not request duplicate review of unchanged scope. Current candidate/base CI and fresh matching-preview route checks remain separate from these local checks. PR69 is not self-approved or merged; PR52 stays Draft and #20/#44 remain independent.
