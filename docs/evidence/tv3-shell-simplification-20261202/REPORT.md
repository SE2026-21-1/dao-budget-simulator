# PR69 shell simplification verification

Starting remote HEAD: `5b14d45e7f4bcd11e03eb6a5bf677583ce28f2fa` (fetched before editing).
Branch: `feature/tv3-etherscan-ui-redesign`. Final SHA is the commit containing this report.
Preview: https://deploy-preview-69--dao-budget-simulator.netlify.app/

## Changes and lifecycle

Overview no longer contains the budget trend, its heading, description, link, or chart placeholders. Treasury still uses the reusable `TreasuryTrend`; its unused standalone Overview presentation was removed. Financial rounding disclosure is attached to the green financial summary. Mobile system/snapshot rows now immediately follow proposal distribution.

Overview deliberately retains `loadTreasurySnapshot` and the full paginated Transfer request: the existing loader reconciles incoming/outgoing totals and recent activity against the summary at the pinned snapshot. Removing that request would remove an accounting guarantee. Overview no longer stores the returned transfers. Summary/address validation, financial rules, fixture provenance and write restrictions are unchanged.

Wallet management now occupies the existing Governance card at `/governance#wallet-panel`, with one GOV balance/voting-power display, discovery/provider selection, network recovery, delegation and disconnect. There is no shared bottom wallet panel. Existing dropdown account-copy, switching guidance and management navigation remain. The same hash target is focusable and the existing route effect scrolls/focuses it. Errors and disconnect notices are announced beside the navbar account control on every route.

The architectural change is narrowly reviewable in `App.tsx`, `chain/useTransaction.ts`, `GovernancePage.tsx`, `WalletPanel.tsx` and the route regression in `App.test.tsx`: `AppContent`, above `Routes`, now owns the delegation `useTransaction` instance and passes its concrete `TransactionController` to Governance. Only the controls unmount. The existing running ref, phase, hash, receipt wait and outcome verification stay mounted; the hook's runtime algorithm and wallet/session/signing guards are unchanged. Deferred signing and receipt regressions navigate away and back, reject duplicate clicks, resolve signing and receipt off-route, then assert the retained verified completion/hash. This preserves route-navigation lifetime, not browser-reload persistence of a transaction controller.

The navbar/footer no longer expose “Fixture BE01”. The simulation warning remains explicit; internal fixture IDs, `dataKind`, snapshot provenance, API configuration and fixture signing restrictions are untouched. Real configured network information is retained.

## Verification

- Full frontend `npm test`: 21 files passed, 1 live file skipped; 289 tests passed, 1 skipped (live API/RPC environment not configured).
- `npm run lint`: passed; 8 existing warnings in unchanged `chain/wallet.tsx`.
- `./node_modules/.bin/tsc -b --pretty false`: passed. Initial `npx tsc` incorrectly selected Windows tooling under WSL; native invocation succeeded.
- `npm run build`: passed; existing bundle-size warning remains. Lint, native TypeScript and production build were rerun after the final CSS disclosure contrast adjustment.
- Chromium against the actual local production React build: all 15 route/viewport combinations captured below. In every combination, document scroll width equaled client width; no shared wallet panel; one wallet panel on Governance only; trend on Treasury only; no Fixture BE01 badge; footer immediately follows the route grid (0px external gap).
- Mobile navbar links reached Treasury and Governance. Treasury pagination changed `1 / 3` → `2 / 3` → `1 / 3`. Fixture deposit remained disabled. Direct Governance hash navigation focused `wallet-panel`; one metric group and one wallet panel. No uncaught browser exceptions observed.
- Regression coverage retains multi-provider selection, wrong-network recovery, permission revocation/verification, persistent intentional disconnect, provider subscription/account-request guards, Treasury deposit/receipt/history/pagination, snapshot/financial validation and fixture write restrictions.

## Screenshots

Full-page PNG captures; scrollbar gutters may reduce image width while CSS viewport dimensions remain as specified.

| Viewport | Overview | Governance | Treasury |
| --- | --- | --- | --- |
| 1366 × 768 | [PNG](overview-1366x768.png) | [PNG](governance-1366x768.png) | [PNG](treasury-1366x768.png) |
| 1440 × 900 | [PNG](overview-1440x900.png) | [PNG](governance-1440x900.png) | [PNG](treasury-1440x900.png) |
| 1650 × 928 | [PNG](overview-1650x928.png) | [PNG](governance-1650x928.png) | [PNG](treasury-1650x928.png) |
| 1920 × 1080 | [PNG](overview-1920x1080.png) | [PNG](governance-1920x1080.png) | [PNG](treasury-1920x1080.png) |
| 390 × 844 | [PNG](overview-390x844.png) | [PNG](governance-390x844.png) | [PNG](treasury-390x844.png) |

## Scope and limitations

Changed source: frontend README; App and its tests; approved-dashboard/index styles; transaction controller type; TreasuryTrend and tests; WalletPanel and tests; DashboardPage and tests; GovernancePage. Added this report and 15 screenshots in a new evidence directory; existing accepted evidence was not changed.

No contracts, ABI, backend, database, deployment configuration or financial calculation changes. Browser inspection used explicit synthetic fixture mode without an installed wallet extension; real extension signing/revocation and live chain E2E were not exercised. Wallet behaviors and receipt lifetime were verified by deterministic regression tests, not represented as real blockchain transactions. No production deployment, merge or self-approval.
