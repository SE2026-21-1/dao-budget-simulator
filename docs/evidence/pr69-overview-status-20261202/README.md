# PR #69 — concise Overview and complete proposal distribution

Starting source: `eccad3855e6480c43a76f2d705a5060cc5f11143`.
Fetched the target branch before implementation. The only commit after reference `c62328f45657f5254f05f86d0907572667131f1a` was the wallet dropdown/persistent disconnect feature; it was inspected and preserved. TV4's earlier full proposal-title wrapping and all accepted evidence remain unchanged.

## Architecture and data

- New pure `ProposalStatusDistribution` receives the complete validated proposal collection and its context, not the five recent rows. It counts each proposal once, displays exactly seven Governor states including zeros, formats counts/percentages with `vi-VN`, and draws SVG arcs using exact counts and cumulative offsets. Empty collections render a neutral ring/zero total without colored segments or division by zero. `operation.status=Ready` remains part of Queued.
- `DashboardContent` now performs one existing `loadTreasurySnapshot(context, signal)` read. The same reconciled summary feeds the unchanged green Treasury/KPI area and the same transfer collection feeds the budget trend. This removes the former duplicated summary fetch. Aborted/previous-context results are not displayed after a new snapshot arrives. No API or snapshot-validation code changed.
- New pure `TreasuryTrend` owns the existing unchanged `balancePath` reconstruction and SVG. Its standalone variant provides the Overview card, `/treasury` link and rounding annotation; embedded mode retains the Treasury page's original chart presentation. BigInt balance arithmetic, Transfer-only accounting and formatting remain unchanged. Zero transfers produce a truthful standalone empty state, not an invented history.
- Overview no longer renders `TreasurySection`: no contract-address details, redundant balance cards, deposit input/button, history or pagination are mounted there. Treasury still renders the full management section, with its original deposit/signing/receipt guards and history implementation.
- Explicit grid rows now place recent proposals → distribution → trend. Existing desktop status/snapshot placement is retained; mobile places those system cards after the summary cards. Scoped reference CSS resets inherited generic table decoration only inside the distribution legend. Navbar, logo, wallet dropdown, typography, colors and existing responsive boundaries remain intact.
- Persistent global WalletPanel remains exactly one instance across Overview → Treasury navigation.

## Product/test files

Modified:
- `frontend/src/pages/DashboardPage.tsx`
- `frontend/src/components/TreasurySection.tsx`
- `frontend/src/components/TreasurySection.test.tsx`
- `frontend/src/approved-dashboard.css`
- `frontend/README.md`

Created:
- `frontend/src/components/ProposalStatusDistribution.tsx`
- `frontend/src/components/ProposalStatusDistribution.test.tsx`
- `frontend/src/components/TreasuryTrend.tsx`
- `frontend/src/components/TreasuryTrend.test.tsx`
- `frontend/src/pages/DashboardPage.test.tsx`

Existing deposit lifecycle tests formerly mounted on Dashboard were migrated to the real Treasury page, retaining their confirmed hash, input retention, receipt matching, 409/503 invalidation, canonical recovery and no-stale-send assertions. No wallet lifecycle, transaction guards, financial formatter, backend, contracts, ABI, deployment or snapshot validation changed. No dependencies added.

## Final verification after the last code edit

| Command | Actual result |
| --- | --- |
| `npm --prefix frontend test` | 284 passed; 1 pre-existing environment-gated live test skipped; 21 test files passed, 1 skipped |
| `npm --prefix frontend run lint` | Exit 0; 8 existing wallet-module warnings, no new dashboard warnings |
| `npm run typecheck` | Exit 0 |
| `npm --prefix frontend run build` | Exit 0, including frontend `tsc -b`; existing >500kB chunk warning |

Raw outputs are `frontend-tests.txt`, `frontend-lint.txt`, `typecheck.txt`, `frontend-build.txt`.

New regressions cover BE01 total45 and exact counts/percentages/arcs, zero states/empty input, refresh/repeated render, Ready-as-Queued, Vietnamese grouped counts, exact trend points/order/self-transfer/large BigInt arithmetic, Overview composition and absent detailed controls, same persistent wallet instance, Treasury navigation/history/pagination, loading/error/invalidated/lagging presentation and new-context financial loading. Existing accounting/API/receipt/snapshot/wallet tests ran in the full frontend suite.

## Actual React Chromium verification

Fresh owned profile `/tmp/pr69-dashboard-chromium-profile-20261202`, Chromium 157, actual Vite React frontend, BE01 synthetic fixture. No provider injection, live wallet, signing, RPC or live backend campaign. This is UI/fixture evidence, not blockchain acceptance.

`browser.json` records:
- Both pages at all five requested viewports, zero document overflow, one WalletPanel.
- Overview: green summary/KPIs, five recent proposals, all seven states totaling45, distribution directly below recent rows and trend below distribution; no deposit/history/address/redundant statistics controls.
- Mobile chart stacked above its legend; desktop chart/legend side by side. Status/snapshot cards do not overlap. New card matches the supplied static design reference; the actual application was not replaced by its HTML.
- Treasury: contract address, accounting summary, trend, deposit controls and complete fixture history retained. Real browser pagination visits 10/10/9 rows across three pages and returns to page2; final Next is disabled. Fixture deposit is correctly disabled.
- Original WalletPanel DOM instance survives Overview → Treasury link navigation.
- Chromium `CSS.getPlatformFontsForNode` confirms custom `Inter Variable` / `InterVariable`, not merely a computed font-family name.
- No page or console errors observed during the matrix; browser error capture also returned no entries.

Full-page PNG content width excludes Chromium's scrollbar; the recorded browser viewports are exactly the requested dimensions.

| Browser viewport | Complete Overview | Complete Treasury |
| --- | --- | --- |
| 1366 × 768 | [PNG](overview-1366x768.png) | [PNG](treasury-1366x768.png) |
| 1440 × 900 | [PNG](overview-1440x900.png) | [PNG](treasury-1440x900.png) |
| 1650 × 928 | [PNG](overview-1650x928.png) | [PNG](treasury-1650x928.png) |
| 1920 × 1080 | [PNG](overview-1920x1080.png) | [PNG](treasury-1920x1080.png) |
| 390 × 844 | [PNG](overview-390x844.png) | [PNG](treasury-390x844.png) |

## Limits and review

The environment-gated live API test remains skipped without its required live configuration. Live deposits/MetaMask/blockchain behavior were not rerun; their unchanged guards are covered by deterministic regressions, not a new live claim. No production deployment, Sepolia broadcast, approval or merge. PR #69 remains open for human visual acceptance and independent review.
