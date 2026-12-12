# PR69 Governance reference integration

## Revision and scope

- Branch: `feature/tv3-etherscan-ui-redesign`; PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/69
- Starting HEAD: `1d4e078a6f2641f73380465459037b69677329b0`.
- Requested reference HEAD: `914db73047d7deacd32399d04b7ed798e6e2e0b4`; the subsequent Treasury redesign commit was preserved. Remote was fetched before editing and again before publication; it still matched the starting HEAD.
- Design sources: Windows Downloads `pr69-governance-preview.html` and `pr69-governance.css`. Production uses the actual React application, DAO logo, self-hosted Inter, existing routing and design tokens—not the prototype navbar, state selector or simulated wallet operations.
- Publication SHA is recorded in the PR delivery comment and final delivery message. The commit containing this report includes its screenshots and measurements.

## Components and data boundaries

`GovernancePage` renders four independent reference-styled cards: Tài khoản quản trị, Thông số quản trị DAO, Quy trình quản trị and Smart Contracts. The disconnected state has a connect action, provider discovery/retry and expandable installation guidance, without meaningless balance placeholders. Connected accounts have two equally sized, light KPI cards. Existing provider selection and network recovery remain real WalletProvider actions; disconnect remains in the existing navbar menu.

The page loads only `loadSummary`, independently of wallet connection. Its abortable, versioned request replaces parameters, contract addresses and provenance together; loading/error/retry never substitutes fixture data for a configured API failure. No Treasury history, proposal collection or additional RPC calls are needed for governance parameters. Explicit refresh requests the newest summary.

`Summary.governance` now requires and validates the existing backend fields. Governance integers are canonical uint256 strings; addresses are validated, quorum denominator must be nonzero and numerator cannot exceed denominator. Treasury cumulative totals retain their prior canonical unsigned-string range: aggregate transfer totals are not incorrectly capped to one uint256 balance. Existing Treasury reconciliation and snapshot/deployment validation remain intact.

`data/governance.ts` formats durations with BigInt. Timestamp voting delays/periods use seconds; block-number mode uses blocks; unsupported modes remain explicit raw clock units rather than fabricated seconds. Timelock delay remains seconds. Quorum is exact: terminating decimals are rendered without rounding and recurring percentages retain the exact rational expression. Token values retain `TokenAmount` and its exact-value disclosure.

The compact provenance footer includes the full canonical hash, exact revision, exact block, chain ID, deployment ID and clock mode in the DOM. Synthetic addresses are labeled as simulated and never linked to an explorer. Real API addresses receive explorer links only when the configured deployment, scope and all relevant addresses match. Shared SnapshotInfo and the existing Overview/Treasury/proposal presentations were not replaced.

`GovernanceAddress` is a small shared full-address copy control. It awaits clipboard completion, reports failures honestly and ignores obsolete asynchronous completions after address changes/unmounting. Display shortening never changes the copied value.

## Delegation lifetime and warnings

`AppContent` still owns exactly one delegation `useTransaction()` above `Routes`. Governance and WalletPanel receive that same controller. Route unmounting aborts only the page's read-only summary request—not signing, submitted hashes, receipt tracking or receipt verification. The original wallet-session-bound `sendTokenTransaction`, intent verification and post-receipt wallet refresh are unchanged. No changes were made to `wallet.tsx`, `useTransaction.ts`, `transactions.ts` or `config.ts`.

Pending signing/receipt status and failures also appear in a concise, normal-flow notification when the user leaves Governance. This is a read-only view of the same controller, not another controller or a global WalletPanel. Its management link returns focus to `#wallet-panel`; Governance shows the existing local TransactionStatus without duplication. Success is still possible only after the existing receipt verification finishes.

Global wallet errors remain visible. Disconnect notices are dismissible presentation state only: dismissal does not clear the intentional-disconnect preference, request accounts, change permissions or reconnect. Notifications participate in normal document flow rather than overlaying content. The redundant global missing-deployment paragraph is omitted on Governance, whose account card retains actionable configuration guidance. Synthetic/API/configuration, wrong-network, synchronization and transaction feedback remain distinct.

The existing navbar network label now wraps within 90px. This fixes measured overflow from a long actual configured name without truncating/fabricating the name, changing navigation, or changing responsive breakpoints.

## Modified source files

| Area | Files |
|---|---|
| Shared shell and regression | `frontend/src/App.tsx`, `frontend/src/App.test.tsx` |
| Scoped design and obsolete wallet CSS cleanup | `frontend/src/approved-dashboard.css`, `frontend/src/index.css` |
| Account and canonical copying | `frontend/src/components/WalletPanel.tsx`, `frontend/src/components/WalletPanel.test.tsx`, `frontend/src/components/GovernanceAddress.tsx` |
| Summary contract and exact presentation | `frontend/src/data/api.ts`, `frontend/src/data/api.governance.test.ts`, `frontend/src/data/governance.ts`, `frontend/src/data/governance.test.ts` |
| Governance route and regression | `frontend/src/pages/GovernancePage.tsx`, `frontend/src/pages/GovernancePage.test.tsx` |
| Required Summary metadata in existing test fixtures only | `frontend/src/components/TreasurySection.test.tsx`, `frontend/src/components/TreasuryTrend.test.tsx` |

Additional files are this report, `measurements.json` and 27 actual React screenshots in this directory. Contracts, ABI, backend, schema, deployment configuration, financial formatter, wallet/session implementations, fixtures and previously accepted evidence were not modified.

## Final automated verification

Run from `frontend`, after the final source edit:

| Command | Actual result |
|---|---|
| `npm test` | 26 files passed; **456 tests passed, 1 skipped** |
| `npm run lint` | Passed; 0 errors, 8 existing warnings in unchanged `src/chain/wallet.tsx` |
| `./node_modules/.bin/tsc -b --pretty false` | Passed |
| `npm run build` | Passed; existing large-chunk warning remains |

The skipped BE05 live test requires external API, chain, deployment and RPC environment variables. It was not substituted with a fake live acceptance run.

Regression coverage includes disconnected/connected/provider selection, canonical copying, unavailable and zero balances, no/self/other delegation, wrong-network and deployment recovery, signing and receipt verification, navigation lifetime, duplicate prevention, persistent disconnect, focus restoration, summary validation/retry/provenance, exact quorum/durations and differing clock modes. Existing Treasury, proposal, financial and wallet security tests remain in the full suite.

## Actual Chromium evidence

Browser: **Chrome/157.0.8103.78**. CDP platform-font inspection reports **Inter Variable / InterVariable, custom font loaded**. Screenshots are the built React application, not the standalone reference. There are 24 route/state/viewport cases: disconnected repository fixture plus three mocked connected states at all six requested sizes.

Mock images are explicitly named `mock-*`. They use deterministic EIP-6963 Mock Wallet A/B and local mocked API/RPC, with configured network name `Mock local governance` and deployment `mock-governance-visual`. Wallet balances/delegatees come through the actual WalletProvider read path. They are not real MetaMask or Sepolia acceptance and no blockchain broadcast occurred.

All 24 cases have `scrollWidth === clientWidth`, zero off-document controls, no Governance system sidebar and exactly 20px between section cards. Connected KPI cards have equal widths and heights; disconnected accounts render no KPI placeholders. Mobile uses two parameter columns and one contract column.

| Viewport | Document client/scroll width | Content width | Each connected KPI width | Section gap |
|---|---:|---:|---:|---:|
| 1366 × 768 | 1351 / 1351 | 1295 | 617.5 | 20 |
| 1440 × 900 | 1425 / 1425 | 1345 | 642.5 | 20 |
| 1650 × 928 | 1635 / 1635 | 1530 | 735 | 20 |
| 1920 × 1080 | 1905 / 1905 | 1530 | 735 | 20 |
| 1024 × 768 | 1009 / 1009 | 953 | 446.5 | 20 |
| 390 × 844 | 390 / 390 | 362 | 160.5 | 20 |

Detailed per-case geometry, canonical provenance, provider request/subscription counts and interaction results: [measurements.json](./measurements.json).

### Screenshots

| Viewport | Disconnected fixture | Self-delegated mock | Not delegated mock | Wrong-network mock |
|---|---|---|---|---|
| 1366 × 768 | [PNG](./governance-disconnected-1366x768.png) | [PNG](./governance-mock-self-1366x768.png) | [PNG](./governance-mock-none-1366x768.png) | [PNG](./governance-mock-wrong-1366x768.png) |
| 1440 × 900 | [PNG](./governance-disconnected-1440x900.png) | [PNG](./governance-mock-self-1440x900.png) | [PNG](./governance-mock-none-1440x900.png) | [PNG](./governance-mock-wrong-1440x900.png) |
| 1650 × 928 | [PNG](./governance-disconnected-1650x928.png) | [PNG](./governance-mock-self-1650x928.png) | [PNG](./governance-mock-none-1650x928.png) | [PNG](./governance-mock-wrong-1650x928.png) |
| 1920 × 1080 | [PNG](./governance-disconnected-1920x1080.png) | [PNG](./governance-mock-self-1920x1080.png) | [PNG](./governance-mock-none-1920x1080.png) | [PNG](./governance-mock-wrong-1920x1080.png) |
| 1024 × 768 | [PNG](./governance-disconnected-1024x768.png) | [PNG](./governance-mock-self-1024x768.png) | [PNG](./governance-mock-none-1024x768.png) | [PNG](./governance-mock-wrong-1024x768.png) |
| 390 × 844 | [PNG](./governance-disconnected-390x844.png) | [PNG](./governance-mock-self-390x844.png) | [PNG](./governance-mock-none-390x844.png) | [PNG](./governance-mock-wrong-390x844.png) |

Additional actual interaction screenshots:

- [Mobile disconnect notice](./governance-mock-disconnect-notice-390x844.png).
- [Pending signing after leaving Governance](./governance-mock-pending-offroute-1440x900.png).
- [Rejected signing while on Proposal List](./governance-mock-failed-offroute-1440x900.png).

### Browser interactions observed

- Initial connected loads made only passive `eth_accounts` and `eth_chainId` provider requests. Selected provider had one listener each for accounts, chain and disconnect; the unselected provider had none. Initial Governance API requests were summary-only; RPC calls were the existing GOV reads, not new parameter RPCs.
- Wrong-network recovery used the actual switch-network button. Summary request count remained one across recovery.
- Switching A → B changed actual displayed identity/address and GOV values, removed A's listeners, installed one set on B and did not reload summary or request account authorization.
- Account and contract copy controls reported success after native clipboard writes completed. Deferred/rejected/full-value copying is additionally covered by unit tests.
- Desktop and mobile management actions focused the actual `wallet-panel` section.
- Disconnect used the existing navbar action and supported mock permission revocation/verification. Preference stayed `1` after notice dismissal. Reload left the account disconnected with zero provider requests. Only an explicit connect click cleared the preference.
- A deferred mock signature remained pending after navigation to Proposal List, with one mock send request and no global WalletPanel. Actual mock rejection then surfaced off-route and returned to the same focused Governance failure. No receipt success was fabricated.
- Notification bottom preceded main content top, with no overlay. No console errors or page exceptions were recorded in the acceptance runs.
- Additional fixture navigation smoke preserved Overview-only sidebar/no trend/no wallet panel, Proposal List six columns and 20 visible rows, and Treasury trend/six columns/10 visible rows. At 1440px proposal wrapper/table client and scroll widths were 1343/1343; Treasury wrapper/table widths were 1301/1301.

## Preview and remaining limits

Preview alias: https://deploy-preview-69--dao-budget-simulator.netlify.app/

**Preview publication is blocked, not accepted as updated.** After normal push of implementation commit `8b0e855adec0e8879a9f708302f09cc9433bafc7`, the public Netlify deployment list still contained only the prior PR69 deployment `6b103da40d39764267a85956` at `1d4e078a6f2641f73380465459037b69677329b0`. The preview HTML still referenced the prior Treasury asset bundle. There was no Netlify status or deployment entry for the implementation SHA, despite completed GitHub checks.

The available environment has no Netlify authentication token, Netlify CLI or authenticated browser relay. Read-only Netlify API and preview checks were possible, but publishing/retrying that preview was not reachable with available credentials. The existing alias above must not be presented as the redesigned Governance preview until an authorized Netlify deployment publishes this branch. No production deployment or deployment-configuration change was attempted. See the PR delivery comment for the latest publication status.

Use the application's Quản trị navigation. The existing Netlify deep-link fallback limitation was already present; deployment configuration was deliberately not changed. Real injected-wallet, RPC/deployment and Sepolia acceptance still require human/environment review; mock evidence does not claim them. Existing wallet lint warnings and the large production-chunk warning remain outside this redesign. PR69 remains open for visual acceptance and independent technical review; no production deployment, self-approval or merge is requested.
