# Source scope / functional non-regression

## Source selection

- Fetched current Dev before implementation: **498fcf5f15fadf38194612d89916ac519e88b59d**. Rechecked remote ref before handoff: unchanged.
- Clean isolated clone `/tmp/dao-tv3-explorer`, branch **feature/tv3-etherscan-ui-redesign**. Used a standalone clean checkout rather than a protected/personal worktree. No reset/clean/overlay of user workspaces.
- Executable UI commit: **c7e20919b12fff069a39643013c279ea6a574d80**. Final checks and screenshots correspond to these exact frontend bytes; later evidence commit adds documentation/screenshots/logs only.
- Current open PR metadata was read: PR62 What-if, PR65 Swagger and PR51 wallet-event feature were not merged into this branch. PR68 backend acceptance remains independent. Original logo-only temporary checkout is not a source dependency; latest supplied symbol used afresh.
- No applicable AGENTS.md in the clean repository. Read package scripts, routes, CSS, actual page/shared components and hooks/wallet/API tests before changes. LSP reports no configured server; import/call tracing used source inspection.

## Actual changes, not file-name-only assurance

| Category | Changed surface | Boundary |
|---|---|---|
| Design tokens/CSS | index.css replaces old layered index+swiss rules; swiss.css import/file removed | Presentation only; old sidebar/brand override dead weight removed |
| Static assets | supplied logo derivative, favicon, font license | No chain/network metadata changes |
| Font dependency | Inter5.3.0 → Roboto5.3.0 in package/lock | Only corresponding font package/lock entries; all scripts and other versions retained |
| Layout | App.tsx single navbar, mobile disclosure, persistent global WalletPanel position, footer | New local menu state/ref and DOM focus only; existing wallet callback/disabled/account branches/routes unchanged |
| Page JSX | six pages + TreasurySection | Headers, ordering of existing sections/KPI cards, table/definition markup, form wrappers/help, accessible metadata; no functional refactor |
| Shared presentation | ApiHealth/SnapshotInfo/FixtureLoadState/TransactionStatus | Semantics and warnings retained; compact status and native snapshot disclosure |
| Accessibility | full screen-reader IDs, labels/help, role on voting group, focusable transfer table wrapper | Original stored values/formatters/links unchanged |
| Tests | new App.test.tsx | Two focused consumer-visible navigation/focus/wallet-draft continuity tests; no existing assertions changed |

**Source audit**: `raw/scope-audit.log` and `raw/scope-audit.mjs.txt`. For eleven modified page/shared components, TypeScript AST comparison replaces JSX return trees and compares remaining logic against the exact baseline. Separately compares original event-handler attributes, disabled expressions, route `to` and link `href` expressions—including callback arguments. All eleven PASS. This is a scoped aid, not a proof of arbitrary program equivalence; JSX conditions/instance placement were also read manually.

**83 tracked business/config/contract/backend files are byte-identical**: all existing frontend/src/chain and frontend/src/data files, proposalTimeline, WalletPanel, ProposalActions, Vite config, runtime config, contracts, shared ABI, indexer and deployment files covered by the audit inventory. Actual commit contains frontend presentation/font/assets/new navigation tests only. No backend/scripts/DB/schema/environment/config changes.

## Preserved behavior inventory

- Routes `/`, `/proposals`, `/proposals/new`, `/treasury`, `/governance`, `/proposals/:id`, and existing not-found fallback; same destinations and route matching/end flags. One navigation list, not duplicate desktop/sidebar route trees.
- Existing hooks, API requests, filters, ordering, cursor behavior, pagination, retry policies, intervals, abort guards, snapshot H/hash/revision, recovery/publication interpretation, and all same-context joins.
- WalletProvider remains at the original top-level StrictMode boundary. No provider listeners/subscriptions added; no new connect/discover/switch calls on navigation. Header connect/discover selection and busy guard remain exact. Global WalletPanel remains mounted across route/menu changes. Existing page-local WalletPanel remains on Governance as before; no attempted session de-duplication/refactor.
- Same create validation/conversion/newRequestId/calldata/expected ID/target/value/confirmation flow; same input change handlers/review state and submit callback; same required fields, disabled expressions, wallet gating and transaction arguments.
- Same cast/queue/execute/cancel preflights, historical votes/quorum/state calculations, session leases and receipt verification. No behavior moved from chain code to CSS or bypassed.
- Same bigint/18-decimal functions, exact values and approximate markers/titles. No Number arithmetic introduced. Treasury continues to account only BUD Transfer, not double-count BudgetDisbursed. Incoming/outgoing labels come from existing transfer.direction.
- Source/status warnings remain present with their original conditions/text/actions. No fallback synthetic data on API error, no false healthy/connected/ready labels, no swapped snapshot metadata.

New menu state is UI-only. Keyboard Escape and route selection restore toggle focus; hidden mobile navigation links are not tabbable because the single nav is display:none until expanded. Header wallet/account actions are not recreated with alternate mobile logic. New App test uses a stateful wallet seam to detect visible draft resets across route/menu changes; actual provider/transaction behavior remains covered by unchanged existing mock-based suites.

## Isolation / forbidden actions

Did not access/modify Issue40 dedicated Windows/WSL checkouts, exact7526e045 executable source, private Vite/configuration digest/cache/env/state/preregistration/packets/window/allocation. Did not start lifecycle or use ports28545/3300/55432/5173, receiver42 ports18545/13300/55442, system PostgreSQL5432, any RPC endpoint, Sepolia RPC, signing or broadcast.

Owned browser-only local services: frozen baseline4181, redesigned preview4182, labeled static component gallery4183. No DB/Anvil/indexer deployment. No Netlify/domain/repository settings changed, no production deploy, no merge, no unrelated issue closure. Real source/public Etherscan/GitHub reads are not blockchain RPC operations.

Known F43-TV3-01 malformed API remediation remains untouched; API/data files are byte-identical. No speculative business fix mixed into this redesign. Existing governance configuration fields not exposed by current pages were not invented or fetched.
