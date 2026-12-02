# PR69 proposal layout and snapshot verification

Starting remote HEAD: `379bd871fff3b701c8ac221974f40c6cfbe05374`, fetched before editing (newer than the task's reference SHA). Final source SHA is the commit containing this report. Branch: `feature/tv3-etherscan-ui-redesign`.

Approved reference: Windows Downloads `pr69-proposals-layout-preview.html`, with embedded CSS/JavaScript. This implementation uses the existing React application, actual logo, self-hosted Inter, data loaders and navigation, not the reference's static rows or placeholder logo.

## Root cause and changes

The shared system sidebar reserved a second grid column on every route. The proposal table also had seven columns, separate ID cells, nowrap cell rules and title width constraints. Combined, these consumed desktop width and pushed Status out of view. Wide snapshot cards reused sidebar-style space-between rows, separating labels from values.

- `App` renders the existing `ApiHealth` sidebar only on Overview. All other route grids have one full-width column within the unchanged shell/margins. Create Proposal is centered at a maximum 960px; detail descriptions retain a readable line length.
- The status ResizeObserver measures immediately and reconnects whenever the Overview route returns, disconnecting on exit. No new health fetch, polling or wallet subscription was introduced.
- Wrong-network warnings remain globally accessible and link to Governance wallet management. Missing deployment remains explicit outside Overview. API errors, invalidated snapshot errors, published sync warnings and transaction errors remain in relevant page/control surfaces. Create Proposal now exposes summary sync problems explicitly. No signing/eligibility/session guards changed.
- Proposal List uses the reference's six-column presentation: 30/15/15/14/15/11 percent. ID metadata/copy sits under the full wrapping linked title; full IDs and addresses remain accessible. TokenAmount remains unchanged, amounts align right, deadline date/time are separate vi-VN lines using the same timestamp/browser timezone as before. At <=540px, rows become stacked cards with all six semantic fields and explicit table roles; at intermediate widths the focusable table region can scroll locally if needed.
- The 45-item fixture is still dynamically filtered/paginated, 20 items per page; no application values are hardcoded. Clipboard feedback only reports success after writeText succeeds and ignores obsolete operations after unmount/revision changes.

## Snapshot presentation and canonical provenance

`SnapshotInfo` requires `variant="sidebar" | "wide"`. Overview uses sidebar; list, detail and Treasury use wide. Both have exactly four visible metadata groups, without duplicate Snapshot/H fields. Wide labels sit 6px above their values, with four columns on desktop and two at <=800px.

Canonical hash and revision remain unchanged in the first and second `.snapshot-info code` elements, preserving QA07 extraction. The full block remains in `.snapshot-info__block`; full chain/deployment identity is accessible in the DOM. Hash abbreviation is presentation-only, with canonical text and tooltip retained. Refresh behavior and published synchronization metadata remain intact.

Prior changes remain: no global bottom wallet panel, no Overview budget trend, no Fixture BE01 navbar badge. Delegation controller remains above routes. Overview recent-proposals and Treasury transfer-table selectors are not affected by the new list styles.

## Verification after final source edit

| Check | Result |
| --- | --- |
| Full `npm test` | 22 files passed, 1 live file skipped; 325 tests passed, 1 skipped |
| `npm run lint` | Passed; 8 existing warnings in unchanged wallet.tsx |
| `./node_modules/.bin/tsc -b --pretty false` | Passed |
| `npm run build` | Passed; existing bundle-size warning |

Regressions cover sidebar routes/observer return, non-Overview warning surfaces, both snapshot variants, exact QA07 hash/revision through refresh, one block field, chain/deployment metadata, six columns/mobile semantics, full uint256 clipboard behavior including pending/rejected/obsolete writes, full fallback title, search/state filtering, 20/20/5 pagination, TokenAmount exact popover, deadlines, loading/empty/error recovery, snapshot invalidation and existing wallet/transaction behavior.

## Chromium geometry and interactions

Actual local production React build, not the standalone HTML. Full raw measurements: [measurements.json](measurements.json).

| CSS viewport | Table wrapper client / scroll | Table client / scroll | Document overflow | Status badges |
| --- | --- | --- | --- | --- |
| 1366 × 768 | 1293 / 1293 | 1293 / 1293 | None | Contained |
| 1440 × 900 | 1343 / 1343 | 1343 / 1343 | None | Contained |
| 1650 × 928 | 1528 / 1528 | 1528 / 1528 | None | Contained |
| 1920 × 1080 | 1528 / 1528 | 1528 / 1528 | None | Contained |
| 1024 × 768 | 951 / 951 | 951 / 951 | None | Contained |
| 390 × 844 | 345 / 345 | 345 / 345 | None | Contained |

Overview, Proposal List and Proposal Detail were measured/captured at all six dimensions: no document overflow, exactly one system sidebar on Overview only, four snapshot groups, and 6px wide-snapshot label/value gaps. At mobile, accessibility inspection retained table/rowgroup/row/six-columnheader/cell semantics and full addresses/IDs.

Chrome CDP `CSS.getPlatformFontsForNode` confirms the proposal title renders with custom **Inter Variable / InterVariable** (18 glyphs), not merely a CSS fallback. Font loading checks passed throughout. Browser timezone was `Asia/Bangkok`; deadline date/time share that timezone.

Real UI interactions verified pagination 20/20/5 with 45 unique original IDs, search yielding one matching proposal, Active filtering yielding seven Active rows, actual detail navigation, and accessible clipboard failure/success feedback. The first clipboard attempt was denied under test permission configuration; after restoring browser focus/normal permissions, the actual button reported successful copy. Exact clipboard payload is asserted by regression tests; no successful copy was fabricated.

After navigating Overview → Proposal List → Overview, sidebar height and observed height both measured `322.421875px`, with an 18px snapshot gap. Additional desktop/mobile checks found no sidebar or overflow on Create, Treasury or Governance. Create form measured 960px wide and centered on desktop, 347px wide on mobile. Governance retained one wallet panel; Treasury retained its trend and controls.

### Controlled edge-input verification

A separate local Vite session used intercepted **synthetic test API responses**, without modifying fixtures/backend or sending transactions. These screenshots are test-input evidence, not real chain data. All seven Governor states, the maximum uint256 fallback ID, a long wrapping title, a maximum uint256 raw amount and a long canonical revision were rendered by the actual React component at all six dimensions. Every cell's title/amount/badge stayed inside its bounds, with no table/document overflow. The fallback title was complete, wrapping to 61–81px height; the long title wrapped naturally. TokenAmount's exact popover retained the full raw amount's decimal value. The controlled session was stopped afterward. One expected cancelled request was recorded from the development session; no uncaught JavaScript exception was observed.

## Screenshots

Full-page captures; scrollbar gutters can reduce PNG width without changing the requested CSS viewport.

| Viewport | Overview | Proposal List | Proposal Detail |
| --- | --- | --- | --- |
| 1366 × 768 | [PNG](overview-1366x768.png) | [PNG](proposals-1366x768.png) | [PNG](detail-1366x768.png) |
| 1440 × 900 | [PNG](overview-1440x900.png) | [PNG](proposals-1440x900.png) | [PNG](detail-1440x900.png) |
| 1650 × 928 | [PNG](overview-1650x928.png) | [PNG](proposals-1650x928.png) | [PNG](detail-1650x928.png) |
| 1920 × 1080 | [PNG](overview-1920x1080.png) | [PNG](proposals-1920x1080.png) | [PNG](detail-1920x1080.png) |
| 1024 × 768 | [PNG](overview-1024x768.png) | [PNG](proposals-1024x768.png) | [PNG](detail-1024x768.png) |
| 390 × 844 | [PNG](overview-390x844.png) | [PNG](proposals-390x844.png) | [PNG](detail-390x844.png) |

Controlled synthetic edge inputs: [Desktop](edge-proposals-1366x768.png) · [Mobile](edge-proposals-390x844.png).

## Modified files and limits

- `frontend/README.md`
- `frontend/src/App.tsx`, `App.test.tsx`, `approved-dashboard.css`
- `frontend/src/components/SnapshotInfo.tsx`, `SnapshotInfo.test.tsx`
- `frontend/src/pages/CreateProposalPage.tsx`, `DashboardPage.tsx`, `ProposalDetailPage.tsx`, `ProposalListPage.tsx`, `ProposalListPage.test.tsx`, `TreasuryPage.tsx`
- New evidence directory containing this report, measurements and 20 screenshots. Existing accepted evidence packets were not edited.

Preview: https://deploy-preview-69--dao-budget-simulator.netlify.app/

Live API/RPC test was skipped because its environment was not configured. No real wallet-extension/live-chain E2E is claimed. No contracts, ABI, backend, database, governance rules, accounting logic, wallet safety guards or deployment configuration were changed. No force push, self-approval, merge or production deploy.
