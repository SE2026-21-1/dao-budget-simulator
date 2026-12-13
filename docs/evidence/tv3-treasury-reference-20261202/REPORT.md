# PR69 Treasury reference implementation

Starting fetched remote HEAD: `914db73047d7deacd32399d04b7ed798e6e2e0b4`.
Reference supplied in task: `379bd871fff3b701c8ac221974f40c6cfbe05374`.
The intervening commit, `914db73` (proposal/snapshot layout), was inspected and preserved. Final SHA is the commit containing this report. Branch: `feature/tv3-etherscan-ui-redesign`.

## Reference and component structure

Read both Windows Downloads files: `pr69-treasury-preview.html` and `pr69-treasury.css`. The prototype embeds the same stylesheet rather than linking the companion file. Its card composition, emerald primary KPI, horizontal snapshot, step chart, compact deposit, six-column history and mobile cards were used as the design reference. Prototype navbar, global CSS and hardcoded data were not copied into the application.

`TreasuryPage` now renders “Ngân quỹ” with refresh in the heading, shared wide SnapshotInfo, and `TreasurySection`. The section is a layout container, not an oversized panel: summary/address/KPI card, separate TreasuryTrend card, deposit card and history card. The existing application footer follows. Treasury is full-width; Overview retains its system sidebar. Actual logo, Inter, navbar, shell limits/margins, fixture warning and missing-deployment notice remain.

`TreasurySection` retains the existing reconciled `loadTreasurySnapshot` path. There are no filter-driven API requests. Its deposit controller remains mounted through snapshot refresh/load errors; transaction status stays in the deposit card. The deposit function, session creation, deployment verification, calldata/amount parsing and receipt outcome checks are unchanged. Disabled explanations expose the existing prerequisite failures. Synthetic data still cannot transact.

The summary displays the full verified Treasury address and awaited copy feedback. The three balanced KPIs retain TokenAmount and exact-value popovers; financial rounding disclosure remains. History uses six columns with 24/10/18/12/18/18 percent widths: hash, block, sender, direction, recipient, amount. Hashes show both ends and copy the complete original. Full values remain accessible. Treasury labels require a case-insensitive match to the verified address. Proposal links only use existing non-null relationships; explorer links additionally require chain data and the existing chain-aware transactionUrl result.

Filtering is table-local. Ten rows per page, reset on filter changes; a new snapshot context resets the history view. Refresh of the same imported fixture publication retains its existing filter/page/selection, consistent with the prior identity-based behavior. No global wallet footer or Overview Treasury controls were reintroduced.

## Exact financial reconstruction

`treasuryTrendData.ts` is the independently reviewable pure chart model:

1. Parse amounts, blocks, transaction indices and log indices as BigInt.
2. Sort a non-mutating mapped collection ascending by `(blockNumber, transactionIndex, logIndex)`, using comparisons rather than Number differences.
3. Calculate the complete net flow; starting balance is the verified final balance minus that net.
4. Apply each canonical transfer forward. Incoming adds, outgoing subtracts, self and zero-value events retain their metadata without changing balance.
5. Reject negative reconstructed balances or transfers beyond the snapshot as controlled chart errors; assert final reconstruction equals the verified summary.
6. Add separate starting-balance and final-snapshot points, never fabricated transaction hashes. The starting point is immediately before the first transfer block where possible; block zero is handled without a negative block.

SVG paths use only horizontal then vertical segments at actual block positions, never interpolated index spacing. Same-block transfers remain distinct, ordered points: range/keyboard selection shows transactionIndex/logIndex and the balance after that specific event. Pointer selection at a tied block selects its last canonical Transfer, i.e. end-of-block transfer state. The snapshot remains separately keyboard-selectable even at that same block.

All financial arithmetic stays BigInt. Only clamped dimensionless ratios are converted to Number for geometry; slider indices and measured SVG dimensions are ordinary UI numbers. Dynamic bounds/ticks come from actual data. Constant balances get a one-base-unit axis margin. Large baselines with tiny changes use a delta axis with exact accessible baseline, so one-wei differences near uint256 maximum remain distinct. Large block IDs use an exact baseline plus offsets. Tick titles, canonical values and TokenAmount popovers retain exact quantities even when visual tick labels are compact.

`TreasuryTrend` owns only selection/size UI state. Publication identity scopes selection, preventing an old selected index from leaking into a refreshed snapshot while preserving selection for equivalent props. ResizeObserver is cleaned up and does not introduce polling. Pointer, touch and native range keyboard selection are supported.

## Provenance and safety

Shared `SnapshotInfo variant="wide"` is unchanged: four metadata groups, four desktop/two mobile columns and approximately 6px label/value gaps. Full canonical hash and revision remain in the first two `.snapshot-info code` nodes; exact block and chain/deployment identity remain accessible. No snapshot validator, formatter, API implementation, fixture, contract, ABI, database, governance rule, wallet session/signing logic or deployment configuration changed. Existing accepted evidence directories were not edited.

## Verification after final source edit

| Check | Observed result |
| --- | --- |
| Complete frontend `npm test` | 23 files passed, 1 live file skipped; 371 tests passed, 1 skipped |
| `npm run lint` | Passed; only 8 existing warnings in unchanged wallet.tsx |
| `./node_modules/.bin/tsc -b --pretty false` | Passed |
| `npm run build` | Passed; existing bundle-size warning |

Focused coverage includes canonical tuple ordering, exact start/final balances, same-block events, self/zero transfers, empty/constant/one-wei/uint256 values, dynamic axes and actual block spacing; selected metadata and keyboard/pointer/touch behavior; full asynchronous address/hash copies and stale/rejected operations; accurate sender/recipient labels and links; filters, 29-item 10/10/9 pagination and filter isolation; context refresh/invalidation and existing deposit/receipt/session/provenance guards. Obsolete polyline/panel assertions were updated; receipt/security assertions retained.

## Chromium measurements and interactions

Actual React production build, not screenshots of the prototype. [Raw measurements and interaction evidence](measurements.json).

| CSS viewport | Wrapper client / scroll | Table client / scroll | SVG size | Document overflow |
| --- | --- | --- | --- | --- |
| 1366 × 768 | 1251 / 1251 | 1251 / 1251 | 1253 × 280 | None |
| 1440 × 900 | 1301 / 1301 | 1301 / 1301 | 1303 × 280 | None |
| 1650 × 928 | 1486 / 1486 | 1486 / 1486 | 1488 × 280 | None |
| 1920 × 1080 | 1486 / 1486 | 1486 / 1486 | 1488 × 280 | None |
| 1024 × 768 | 909 / 909 | 909 / 909 | 911 × 280 | None |
| 390 × 844 | 315 / 315 | 315 / 315 | 315 × 210 | None |

All six headers and cell controls fit their columns; amount header and every amount cell compute to right alignment, including mobile. Chart axis label bounds fit the SVG at every size. Desktop KPI cards have equal heights; mobile KPIs stack. Deposit input remains compact (334px client width on tested desktop sizes, 191px mobile). Snapshot gaps measured 6px throughout. No system sidebar or global wallet panel appeared on Treasury.

Chrome CDP confirms custom **Inter Variable / InterVariable** in both financial KPI text and SVG labels, rather than relying only on font-family declarations. The actual page was visually compared with the reference: same independent card order, spacing/radius treatment, emerald/neutral KPI balance, step/area/crosshair/chart selection, compact deposit and responsive transaction cards. Shared application warnings and existing TokenAmount typography intentionally remain.

Real UI actions verified:

- Keyboard Home selects starting block 8895 with zero balance; ArrowRight selects the first real transfer at 8896; End selects snapshot 9000 with exact `10635124999999999999998` base units and no hash.
- Native mouse movement selects the first transfer; native Chromium touchscreen tap selects the self-transfer at 8999, preserving its 0.5 BUD metadata and unchanged Treasury balance.
- Address/hash copy controls report success after the actual clipboard write. Exact payloads and rejection/pending behavior are independently asserted in regression tests.
- Pagination renders 10/10/9 rows and 29 unique hashes. Direction counts: 7 outgoing, 1 self, 21 incoming. Filter changes leave KPI strings, full chart path and selected chart point unchanged.
- Same-publication refresh retained filter `in`, page `2 / 3` and selected starting point, without false new-snapshot claims. New-context reset/invalidation is covered by focused regression tests.
- Real proposal relationship navigation reaches its original detail route. Returning to Overview retains one system sidebar and no budget trend/deposit/global wallet panel.
- Final production navigation/refresh checks recorded zero new browser errors and zero error-level console entries.

### Controlled edge inputs

A separate local Vite session used intercepted, explicitly synthetic test API responses, not real blockchain data. At all six sizes, a near-uint256 balance differing by one wei, same-block transactions and approximately 10^50 block numbers retained finite paths and no document/table overflow. Distinct exact delta ticks and full canonical baseline remained available. Large block metadata wrapping was verified. Empty history at block zero rendered zero rows, a constant balance line and a snapshot with no hash. The controlled service was stopped; no transactions were sent.

## Actual React screenshots

| Viewport | Treasury |
| --- | --- |
| 1366 × 768 | [PNG](treasury-1366x768.png) |
| 1440 × 900 | [PNG](treasury-1440x900.png) |
| 1650 × 928 | [PNG](treasury-1650x928.png) |
| 1920 × 1080 | [PNG](treasury-1920x1080.png) |
| 1024 × 768 | [PNG](treasury-1024x768.png) |
| 390 × 844 | [PNG](treasury-390x844.png) |

Interactions: [Desktop pointer](chart-pointer-desktop.png) · [Mobile touch](chart-touch-mobile.png).
Controlled synthetic edge inputs: [Desktop](extreme-1366x768.png) · [Mobile](extreme-390x844.png) · [Empty mobile](empty-mobile.png).

## Modified files and limitations

- `frontend/README.md`
- `frontend/src/approved-dashboard.css`, `frontend/src/index.css`
- `frontend/src/pages/TreasuryPage.tsx`, `frontend/src/pages/DashboardPage.test.tsx`
- `frontend/src/components/TreasurySection.tsx`, `TreasurySection.test.tsx`
- `frontend/src/components/TreasuryTrend.tsx`, `TreasuryTrend.test.tsx`
- New `frontend/src/components/treasuryTrendData.ts`, `treasuryTrendData.test.ts`
- `frontend/src/data/api.summary-boundary.test.tsx` (removed obsolete old-panel heading assertion; error/recovery/address assertions retained)
- New evidence directory: this report, measurements and 11 actual React screenshots.

Netlify preview: https://deploy-preview-69--dao-budget-simulator.netlify.app/

Live API/RPC test skipped because its environment was not configured. Real wallet-extension/live-chain signing was not exercised; regression receipt verification is not represented as real E2E blockchain evidence. Previous preview checks found direct deep-link HTTP requests returning Netlify 404 while SPA navigation from the root worked; deployment settings remain explicitly outside this task. PR remains open for human visual acceptance and independent technical review. No force push, self-approval, merge or production deployment.
