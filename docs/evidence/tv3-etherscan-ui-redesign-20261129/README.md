# TV3 — Etherscan-inspired explorer UI redesign — 29/11/2026

Reviewer/implementer: `@LangXiTrum2005`. UI-only branch **feature/tv3-etherscan-ui-redesign**, target **Dev**. No self-merge or production deploy.

- Exact fetched baseline: **498fcf5f15fadf38194612d89916ac519e88b59d**.
- Exact executable frontend commit: **c7e20919b12fff069a39643013c279ea6a574d80**.
- Evidence is a following docs-only commit on the same branch; frontend bytes remain those tested at c7e2091. GitHub PR/evidence publication SHA is recorded in the PR body and final handoff after sealing.
- Source inspection and public design reference: [Sepolia Etherscan](https://sepolia.etherscan.io/). Not copied branding, not a dependency, not a chain/RPC query or promise of Sepolia configuration.

## Implemented scope

| Area | Delivered presentation | Preserved boundary |
|---|---|---|
| Typography/design system | Self-hosted Roboto Latin+Vietnamese; neutral/emerald/blue semantic palette, compact24px headings,14px body, tabular values, thin borders | No CDN, telemetry or functional UI library |
| Identity | Latest supplied symbol, proportional optimized PNG, real-text wordmark; Vite favicon replaced; license included | No redrawn/foreign logo; network/deployment metadata unchanged |
| Global layout | One top navbar, responsive accessible disclosure,1440px centered content; sidebar nav removed | All existing routes/create CTA available; global WalletPanel unconditional lifetime retained |
| System/source status | Compact six-entry strip + original visible warnings, compact source banner | Same polling/timeout/refresh/status/source interpretation; no optimistic defaults |
| Overview | Treasury KPI first, same four KPIs, recent proposals before existing charts | Exact calculations/order of proposals/formatters/queries; no invented trends or locked funds |
| Proposals/detail | Explorer tables, state badges, key-value metadata, accessible full IDs/addresses/hash | Same filtering/pagination/snapshot/action/state calculations |
| Treasury | Actual address, compact flow metrics, existing trend, semantic transfer table and directional text | Transfer-only accounting; same deposit handlers, values and pagination |
| Governance/create | Definition metrics, grouped form fields/help, focus/disabled presentation | Existing available voting/delegation data only; same labels, requirements, validation, calldata/signing gates |
| Wallet | Noncrowded connect/account button; persistent full account/network/GOV/delegation panel | No provider/session/event/signing behavior changes; no connection side effect on routing |
| Loading/error/empty | Consistent actual component presentation and clear alerts | Same error text/roles/retry actions, no fallback data or hidden transaction errors |

[Design system](design-system.md) · [exact source/boundary audit](source-scope.md) · [commands/results/failure history](verification.md) · [48 before/after screenshots](screenshots.md).

## Fresh results

| Gate | Result |
|---|---|
| Baseline frontend suite | 127 PASS /0 FAIL /1 existing live SKIP |
| Final frontend suite | **129 PASS /0 FAIL /1 existing live SKIP**; unchanged existing tests +2 navigation/lifetime regressions |
| Frontend lint | **PASS /exit0**,8 pre-existing wallet warnings retained |
| Frontend TypeScript `tsc -b` | **PASS /exit0** |
| Production build | **PASS /exit0**, pre-existing >500kB main-bundle warning retained |
| Functional source comparison | **PASS**:11 modified-component logic/handler/disabled/route comparisons;83 critical tracked files byte-identical |
| Responsive smoke | **PASS**:6 routes×6 widths, no document/wallet overflow; connected mock390 also fits |
| Actual keyboard | **PASS**: menu Enter/Tab/Escape/refocus, route selection/refocus, table focus, snapshot disclosure |
| Automated accessibility | **0 reported violations in12 final axe route/viewport scans**; incomplete contrast checks remain, not blanket WCAG certification |
| Color-token check | Nine selected normal-text pairs meet4.5:1; minimum4.51 |
| Favicon/font/logo | Actual PNG200, Roboto readiness/computed family, supplied logo24/32/48 fixture inspected |
| Live API/wallet/testnet | **NOT RUN**; no authorized inputs or actual signing, not needed for this presentation change |

These are separate scopes, not an aggregated campaign total. Raw failed/intermediate attempts are retained and classified; final source passes all executable frontend gates. Existing assertions/security guards are not weakened. See verification.md for exact tools and limits.

## Visual/functional disposition and limitations

**Implemented and locally verified for scoped peer review**, not approved for production deployment by this packet alone. User-visible changes are presentation; the new menu's state/ref/focus handling is local UI behavior. No What-if production feature added, F43-TV3-01 API remediation mixed in, or PR51/62/65/SC10/lifecycle work imported.

- All ordinary route screenshots use existing synthetic fixture-v2 at H9000. They are not on-chain proof or the live site's current data. Loading/error sheets use actual components with explicitly labeled offline props; connected wallet uses approved read-only mock, not MetaMask. Empty is a real no-match filter.
- Browser checks ran in local WebKit. No full browser/assistive-technology certification; peer manual review remains, especially contrast over clipped cells/gradient-based existing charts. Captured actual controls/statuses and source-token contrast supplement the automated incomplete checks.
- Governance page preserves existing available wallet/voting/delegation data. It does not invent global parameters or add API calls merely to fill a design concept.
- Persistent global wallet is now after route content, not a sidebar. All controls remain available; same top-level provider and component lifetime retained. Existing page-local Governance wallet remains as before.
- Eight existing wallet lint warnings and large main JS warning intentionally outside this UI-only change. No new Web Worker, backend tuning, source validation or functional fix.
- The local screenshot shim initially failed to persist requested paths; mismatch was reported, and all delivered screenshot bytes were explicitly persisted/decoded against frozen baseline/final builds. No missing-file screenshot acceptance claimed.

## Before merge

1. Independent TV3/design peer review of the linked desktop/mobile route/state screenshots and accessibility incomplete/manual checks.
2. TV2/TV4 review of source boundary/pinned metadata/unchanged wallet and proposal-action regressions; no rerun of accepted backend/SC06/lifecycle campaigns requested.
3. Review final PR diff, then merge only through the team's approval workflow. Production deployment remains a separate explicitly authorized operation.

No Issue40/41 lifecycle or receiver42 access; no protected/candidate ports used; no contracts/sharedABI/backend/indexer/DB/API logic/config/env changes; no wallet/RPC/signing/broadcast, repository/Netlify/domain settings change, merge or unrelated issue closure.

SHA256SUMS covers every delivered payload except itself; hashes are evidence integrity only, not Ethereum runtime hashes or consensus proof. Historical evidence packets remain untouched.
