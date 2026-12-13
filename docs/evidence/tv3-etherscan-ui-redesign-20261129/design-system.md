# Explorer design system — implemented

Source: `c7e20919b12fff069a39643013c279ea6a574d80`, based on Dev `498fcf5f15fadf38194612d89916ac519e88b59d`. Inspiration: public [Etherscan Sepolia explorer](https://sepolia.etherscan.io/), inspected read-only. No Etherscan logo, data, service dependency or network assumption copied.

## Tokens and typography

One stylesheet, `frontend/src/index.css`, replaces the old index.css + repeated swiss.css overrides. Tailwind remains for existing utility classes. No extra component/icon framework. Public palette tokens have semantic aliases for existing component class compatibility.

| Role | Implemented |
|---|---|
| Background / surface | #F8F9FA / #FFFFFF |
| Main / secondary text | #0F172A / #64748B |
| Borders / hover | #E2E8F0 / #CBD5E1 |
| Primary / hover / soft | #047857 / #065F46 / #ECFDF5 |
| Link / hover | #0679B3 / #0369A1; link baseline darkened slightly for AA normal text |
| Success / warning / danger / info | #15803D / #A16207 / #B91C1C / #0369A1 |
| Spacing | 4, 8, 12, 16, 20, 24, 32px |
| Cards | 16–20px padding, 6–8px radius, neutral 1px border, very small shadow |
| Heading / section / body / metadata | 24px 600 / 16px 500–600 / 14px 400 / 12px 400 |
| KPIs | 26–28px 500, tabular numerals; existing approximate formatting + exact titles preserved |
| Desktop / mobile controls | 38–40px / 44px primary inputs/buttons; compact status refresh retains its narrow auxiliary treatment |

Roboto variable **5.3.0**, OFL-1.1, replaces Inter dependency. Two bundled WOFF2 subsets (Latin 43.13kB, Vietnamese 14.34kB); `font-family: "Roboto", Arial, sans-serif`. No Google Fonts/CDN/telemetry request. Public license: `frontend/public/Roboto-LICENSE.txt`. Unicode-range keeps Vietnamese diacritics in the intended face. Hashes/addresses remain monospace; balances/blocks/voting power use tabular numbers. Focus uses a distinct blue outline; reduced-motion preference disables motion.

## Supplied identity

Used the latest user-provided **1254×1254 PNG symbol**, not the earlier raster wordmark or a redrawn/foreign logo. Original SHA256: `3920a950cf16d6ae8c0b42c2e791f370521f44c81e2cd909ff5a32851a99df4e`.

Only exterior whitespace cropped. Logo derivative: 112×120, 7,599 bytes; CSS object-fit:contain preserves proportion within 40px desktop /32px mobile boxes. Favicon derivative:64×64,3,195 bytes with proportional contain padding. Both derive from the supplied image; old Vite favicon and unused LogoPrism removed. 24/32/48px size fixture is in screenshots/logo-sizes.webp. Main link accessible name is the complete project name; image has appropriate Vietnamese-project alt text. Desktop wordmark is real text: DAO700 + Budget Simulator500, one line; mobile visually abbreviates to DAO while full link name remains.

## Layout and hierarchy

- Single primary top navigation, all original destinations including create CTA; centered max-width1440px content, no duplicate sidebar. Topbar64px on full desktop; responsive disclosure below1100px prevents crowded small-desktop layouts.
- Native button with expanded/control state; Enter opens, Tab reaches links, Escape closes/refocuses toggle, selecting a route closes/refocuses toggle. Non-modal disclosure, not a focus-trapped dialog.
- Existing global WalletPanel stays **unconditionally mounted**, now a compact persistent section after route content. It is never placed inside conditional mobile markup or disclosure. Existing Governance-page WalletPanel remains, matching baseline mount semantics for that route. No provider/session/transaction logic changed.
- Configured network/source label comes from existing deployment/API selection; actual wallet chain remains available in title/panel. Wrong-network text is not recolored as success. No hardcoded Sepolia/Anvil identity added.
- Source banner retains fixture/API/configuration text. Status uses a compact semantic six-entry strip; fetch/poll/timeout/refresh/health interpretation unchanged. Every error, lag/degraded/raw-decode warning remains visible, outside collapsed content.
- Snapshot is a native keyboard-accessible details/summary: source+H+existing sync status immediately visible; full H/hash/revision on expand. Warning messages remain outside.

## Pages

Overview: existing Treasury KPI first, then total/active/executed; existing recent-proposals table before existing data-driven charts. No new queries, amounts, charts, growth or reserve semantics. Existing exact/approximate numeric presentation and 'proposed budget is not Treasury balance' disclaimer retained.

Proposals: explorer table, same filtering/order/pagination; full accessible IDs and addresses via screen-reader text, hover titles and original visible abbreviations. State badges: Active blue; Succeeded/Executed green; Pending/Queued amber; Defeated red; Canceled/Expired gray. Expired style only—no new Governor state calculation.

Detail: compact header, definition rows and key-value metadata, readable full identifiers, distinct voting/timeline/action areas. Form: existing labels/requirements/handlers with field grouping and descriptive help associations; recipient and amount stack on mobile. No new native validation rules.

Treasury: actual summary contract address; existing balance/flow/trend and deposit controls; Transfer-only history rendered as a semantic table with incoming/outgoing text badges, right-aligned amounts, same existing link configuration and pagination. The overflow wrapper is focusable for keyboard scrolling; positioned wrapper contains screen-reader-only labels rather than increasing page width.

Governance: same available GOV balance/voting power and delegation controls, semantic definition metrics. No fabricated threshold/quorum/timelock/clock values or new config/API reads to fill missing parameters. Footer uses only project/development/source information already available, no invented company/copyright.

Loading/error: actual existing component branch and retry controls, compact skeletons and clear messages; empty remains a genuinely loaded collection/filter result, never a substitute for an error.
