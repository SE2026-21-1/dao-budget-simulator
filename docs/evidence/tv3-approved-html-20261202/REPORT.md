# TV3 — Approved HTML/CSS integration

## Review surfaces

- Actual React website: http://localhost:4184/
- Side-by-side gallery: http://localhost:4185/comparison.html (prototype left, React right).
- Raw measurements: [geometry.json](geometry.json); live interactions: [browser-regressions.json](browser-regressions.json).
- [1366 comparison](comparison-1366.png), [1440 comparison](comparison-1440.png), [1650 comparison](comparison-1650.png), [1920 comparison](comparison-1920.png), [390 comparison](comparison-390.png).

## Source and scope

Fetched PR69 HEAD `3e2ed2989a1af0b4ef09a6b5459d4e21f259c905` and Dev `cdc4a313392e3694f67bec87d051c46772a733ea`. Continued from PR69 without rebasing, rewriting history, merging Dev, merging the PR, or deploying production.

Approved source: `/mnt/c/Users/Thuc/Downloads/dao-dashboard-prototype.html`, SHA-256 `b629e031a5d06a5635435ab72f67131ce594850f446332afb92e297755848c5e`. Original file unchanged. Its CSS declarations and all four responsive breakpoints are reused directly. React-specific selectors retain routes, semantic markup, persistent wallet panels, refresh and health interactions. Conflicting predecessor shell/sidebar CSS was removed.

Self-hosted Inter Variable and its license are unchanged. Font SHA-256: `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3`; license SHA-256: `262481e844521b326f5ecd053e59b98c8b2da78c8ee1bdbb6e8174305e54935a`. Original logo asset retained. TV4 snapshot remediation `85a360b6` and font remediation `6cc726b1` remain ancestors.

## Computed CSS and geometry

Both surfaces rendered sequentially in the same Chromium 157.0.8103.78 tab, DPR 1, visual viewport scale 1 (100%). The original prototype does not load a font file; only its font environment was normalized by loading the exact existing Inter font through FontFace. No reference layout or content was changed. React uses real existing fixture loaders, not copied prototype values.

Measured 19 corresponding DOM nodes and 14 computed properties per node per viewport: font family/size/weight, line height, letter spacing, padding, gap, foreground/background, gradient, radius, border color and shadow. Raw x/y/width/height are retained in JSON.

| Viewport | Shell width Δ | Hero/KPI/table/status/snapshot width & height Δ | Vertical position Δ | Horizontal position Δ | Page overflow |
|---|---:|---:|---:|---:|---|
| 1366×768 | 0px | 0px | 0px | 0px | None |
| 1440×900 | 0px | 0px | 0px | 0px | None |
| 1650×928 | 0px | 0px | 0px | 0px | None |
| 1920×1080 | 0px | 0px | 0px | −7.5px | None |
| 390×844 | 0px | 0px | 0px | 0px | None |

Navigation width/height match at all sizes; desktop nav x differs by −0.344px relative to its shell (subpixel intrinsic sizing of interactive markup). At 1920px, the whole React shell is 7.5px left of the reference because retained functional Treasury/wallet content requires a 15px vertical scrollbar, while the reference fits without one. Shell and card widths remain identical; no padding compensation or viewport-specific redesign was added.

Computed properties match at the sampled nodes except the two “Sắp có” badges: the approved `#667085` on `#eef1f4` gives 4.38:1 contrast at 11px. React uses the existing approved secondary token `#475467` for accessibility. Their border-color computed value follows currentColor, but border width is zero. No geometry or typography changed for this correction.

## Necessary functional differences

- Real navigation, wallet discovery/connection, permissions and transaction-disabled conditions remain functional; prototype buttons are inert.
- “Chi tiết” opens a real native health disclosure; configured API mode retains the retry handler. Health values are not optimistic defaults.
- Snapshot source reflects context; H label, full canonical hash and revision remain. The first two `.snapshot-info code` values are still full hash then revision. Visual hash abbreviation does not replace consumer data.
- Full proposal IDs remain in route URLs and accessible DOM; abbreviated labels and BigInt-based exact/approximate formatting are preserved.
- Existing Treasury validation/deposit/history and persistent wallet functionality remain below the approved dashboard. This increases document height, not dashboard card dimensions. Footer describes the actual application rather than claiming it is a disconnected static prototype.
- Mobile navbar scrolls as approved; existing keyboard menu/Escape behavior remains available. Recent proposals provide a named, keyboard-focusable horizontal scroll region.
- Loading/error/empty and refresh notices still use existing hooks. No backend, contract, ABI, wallet transaction or lifecycle code was changed.

## Verification after the last code edit

- `npm run lint`: pass, 0 errors; 8 existing warnings in unchanged `src/chain/wallet.tsx`.
- `./node_modules/.bin/tsc -b --pretty false`: pass. The first `npx` attempt invoked Windows CMD and could not resolve tsc; the native local binary completed successfully.
- `npm run build`: pass. Existing >500kB bundle warning remains.
- `npm test -- src/App.test.tsx src/components/SnapshotInfo.test.tsx src/components/TreasurySection.test.tsx src/components/WalletPanel.test.tsx src/pages/ProposalDetailPage.test.tsx src/data/useProposalFixtures.test.tsx src/data/api.summary-boundary.test.tsx`: **7 files, 67 tests passed**. Includes precision/summary boundary, invalid Treasury address, stale snapshot, refresh, full snapshot DOM contract, wallet lifetime and permission behavior.
- Chromium responsive audit: all five viewport sizes, no document horizontal overflow; computed geometry as above.
- axe-core WCAG 2 A/AA and 2.1 A/AA rules: **0 detected violations at all five sizes**. Automated contrast checks retain incomplete results (8 nodes desktop, 45 mobile, including gradient/overflow cases); this is not a claim of full WCAG certification.
- Real browser keyboard/interaction smoke: skip link reaches main; mobile table can receive focus and scroll; health details opens; snapshot refresh preserves canonical publication; all five full proposal IDs match their route URLs; create route opens while fixture submission stays disabled.
- No blockchain/lifecycle campaign rerun. No production merge or deployment.

Logs: [lint](lint.txt), [typecheck](typecheck.txt), [build](build.txt), [component tests](component-tests.txt).
