# TV3 — Financial amount presentation

## Source and boundaries

Fetched PR69 HEAD `4148641961c5c0aa90472ccfc3e915c4c36e58f6` and Dev `cdc4a313392e3694f67bec87d051c46772a733ea`. Continued PR69 history without rebase or merge.

Existing BUD formatter receives decimal strings of integer base units (18 decimals); wallet GOV reads are bigint (18 decimals). API/fixture validation remains upstream and unchanged. The only approximation marker generator was `formatCompactBUD`; consumers were dashboard balance/flows/recent proposals, proposal list and Treasury totals. Treasury history previously displayed full exact amounts.

Shared formatting now uses BigInt half-up rounding to at most three fractional digits, vi-VN grouping and decimal separators, and trimmed trailing zeroes. Positive values rounding to zero display `< 0,001 SYMBOL`. Arbitrary token decimals remain supported. Exact BUD formatting delegates to the same implementation with rounding disabled.

The shared inline amount opens an interactive body-portal popover on hover, focus or touch. It displays “Giá trị chính xác”, full localized exact amount and a copy action. Clipboard output is the unrounded canonical decimal string without grouping or token symbol. Clipboard permission failure has explicit feedback. No native title tooltip or extra info icon is added.

Rounded surfaces: dashboard Treasury/flows/recent proposals, proposal list, Treasury totals/transfer history, wallet and governance voting-power summaries, proposal-action voting-power summary. Proposal financial detail and creation review/input retain full exact values; deposit input and transaction construction are unchanged. A new fractional deposit regression proves `60.999999999999999999` still sends and verifies `60999999999999999999` base units while the balance displays `61 BUD`.

No changes to raw amounts, decimals, accounting, API/calldata, transaction guards, permissions, layout CSS, navbar, logo, gradients, breakpoints, status/snapshot cards or fixture warnings. No simulator/API Docs work. One subtle rounding note appears below the overview grid.

## Formatting examples

Inputs here are human-readable token units, not base units.

| Exact input | Display |
|---|---|
| 10000 | 10.000 BUD |
| 60.999999999999999999 | 61 BUD |
| 54.125000000000000000 | 54,125 BUD |
| 10635.123789456123789456 | 10.635,124 BUD |
| 1267.250000000000000001 | 1.267,25 BUD |
| 99.9999 | 100 BUD |
| 0 | 0 BUD |
| 0.000000000000000001 | < 0,001 BUD |

The real fixture Treasury balance is **10635.124999999999999998**, so its correct rounded display is **10.635,125 BUD**, not the separate example's 10.635,124 BUD. No fixture amount was changed.

## Verification after final source edit

- `npm run lint`: pass; eight existing warnings in unchanged wallet.tsx. [Log](lint.txt).
- `./node_modules/.bin/tsc -b --pretty false`: pass. [Log](typecheck.txt).
- `npm run build`: pass; existing >500kB bundle warning. [Log](build.txt).
- Targeted Vitest: **11 files, 142 tests passed**, 2.77 seconds. [Exact command and results](tests.txt). Includes formatter, tooltip/clipboard, Treasury receipt and fractional deposit, wallet delegation, proposal actions/detail, application shell, API validation/integration, snapshot refresh and transaction arithmetic tests. No weakened accounting assertions or blockchain campaign reruns.
- Chromium 157, actual fixture-backed React website at localhost:4184, desktop 1650×928 and mobile 390×844: no approximation marker in dashboard token displays; trigger uses tabular numerals. Treasury popover is a body portal; desktop bounds x=85.5..364.75, y=342.94..453.44, fully in viewport. Hover into copy works. Native clipboard read returned `10635.124999999999999998`.
- Keyboard focus on recent-proposal amount opens exact `61,000000000000000001 BUD`; Tab reaches copy, Enter copies `61.000000000000000001`; Escape dismisses and restores focus to `61 BUD`.
- Native touchscreen tap opens mobile Treasury exact value; copy succeeds. Bounds x=38..317.25 within 390px; no document horizontal overflow. Mobile table popover bounds x=125.69..374, not clipped by its horizontally scrolling table. Proposal list shows `61 BUD`; navigating its real link shows full exact `61,000000000000000001 BUD` in financial detail.
- Managed Chromium initially lacked system libraries; isolated libraries were extracted outside the repo. Clipboard rejection feedback was observed when browser automation denied write permission; successful copy was then checked with Chromium clipboard permissions explicitly granted. No clipboard shim or page-state injection was used. Browser uncaught errors: none.

## Screenshots and preview

- [Dashboard, no approximation markers](dashboard-desktop.png)
- [Treasury exact tooltip](tooltip-treasury.png)
- [Table tooltip and keyboard copy](tooltip-table.png)
- [Mobile dashboard](dashboard-mobile.png)
- [Mobile Treasury tooltip and copy](tooltip-mobile.png)
- [Mobile table tooltip](tooltip-mobile-table.png)
- PR69 preview: https://deploy-preview-69--dao-budget-simulator.netlify.app/

No production deployment or PR merge authorized or performed.
