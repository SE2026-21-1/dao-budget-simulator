# TV3 — Approved UI implementation

PR [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), branch `feature/tv3-etherscan-ui-redesign` → `Dev`. No merge or production deployment.

Fetched before implementation:
- PR69 HEAD: `67d87c4af4c15e238619648a7c9943678e4424c0`.
- Dev: `cdc4a313392e3694f67bec87d051c46772a733ea`.

## Preview and screenshots

Local production-build preview: http://127.0.0.1:4184/ (requires this workstation's running preview service).

Actual Chromium `Chrome/157.0.8103.78` captures, isolated profile, browser zoom 100%, DPR 1, CSS zoom 1 and visual viewport scale 1. No DOM state substitution or screenshot retouching. Mobile is browser viewport emulation, not a physical-device test.

| Viewport | Actual website |
| --- | --- |
| 1366×768 | [Screenshot](actual-1366x768.png) |
| 1440×900 | [Screenshot](actual-1440x900.png) |
| 1920×1080 | [Screenshot](actual-1920x1080.png) |
| 390×844 | [Screenshot](actual-390x844.png) |

[1440px full page](actual-1440-full.png) · [390px full page](actual-390-full.png)

![Approved reference alongside actual 1440px website](comparison-1440.png)

The comparison scales only the reference image to 1440px wide; the actual capture is unscaled. Original approved image: [reference](approved-reference.png).

## Visual implementation and remaining differences

- White icon navigation, emerald active state, original project logo, black DAO / emerald Budget / lighter black Simulator. Future Simulator and API Docs are non-interactive “Sắp có” labels, not fake routes. Create remains reachable through its existing route, overview CTA and mobile navigation.
- Emerald Treasury hero, adjoining three KPI columns, five recent proposals, right-side health and snapshot cards. Narrow screens stack Treasury before proposals and metadata; tables scroll inside their own wrapper.
- Inter Variable is self-hosted, including Vietnamese NFC/NFD and `≈`. Chromium CDP confirmed actual Inter Variable rendering on brand, title, description, Treasury balance, proposal title and health heading. Font binary glyph audit found no missing Vietnamese or approximation glyphs; axes `wght` 100–900, `opsz` 14–32. Source: https://github.com/rsms/inter/blob/master/docs/font-files/InterVariable.woff2 ; bundled SIL OFL license alongside font.
- Intentional difference: visible fixture/transaction-disabled banner adds vertical space above the overview. Health retains its explanatory warning and truthful existing statuses rather than copying mockup wallet/network values. Existing health row names/status values remain partly English.
- Intentional difference: no “Cập nhật” column; no suitable proposal update timestamp is exposed by the existing source. Recipient, proposal IDs, balances, block/hash/revision and data source come from existing loaders, not the approved image. Hash is shortened visually, with its full value accessible.
- Intentional difference: official existing logo, actual fixture revision/hash and source label differ from the image. No fake Chain 31337 selector, health-detail route or copy control was added.
- The mockup's decorative Treasury texture is not reproduced. Minor icon shapes, borders and card heights differ; this is not a pixel-identical claim. At 1440px, main summary is 1017×252px; sidebar width 296px. At 1920px, content is centered within the 1680px container.
- At 1366×768 the lower proposal rows and snapshot require scrolling. At mobile 390px, typography stays readable rather than scaling the desktop dashboard down. Existing detailed Treasury/deposit/history and persistent wallet surfaces remain below the overview; the full-page captures include them.
- Health height is observed only for presentation spacing so runtime warnings do not overlap the snapshot card.

## Non-regression verification

After the final frontend edit:

| Check | Result |
| --- | --- |
| `npm run lint` | PASS; 8 existing warnings in unchanged `chain/wallet.tsx` |
| `node node_modules/typescript/bin/tsc -b` | PASS |
| `npm run build` | PASS; existing >500kB bundle warning |
| Scoped Vitest regression command below | 6 files, 66 tests PASS |
| axe WCAG 2 A/AA + 2.1 AA checks on rendered surfaces | 14 surface/viewport combinations, 0 violations |
| Responsive checks | No page horizontal overflow; mobile menu Enter/Escape/focus PASS |
| Browser runtime/network | 0 uncaught exceptions, 0 external requests |
| Fixture permissions | Deposit remains disabled at all four viewport sizes |

Regression command:

```sh
npm test -- src/App.test.tsx src/components/TreasurySection.test.tsx src/components/WalletPanel.test.tsx src/pages/ProposalDetailPage.test.tsx src/data/api.summary-boundary.test.tsx src/data/useProposalFixtures.test.tsx
```

Existing functional assertions were not edited. Coverage includes F69-TV4-01 Treasury address validation, summary boundaries, snapshot refresh/invalidation, proposal detail actions, persistent wallet state and route/menu behavior. Browser accessibility/overflow checks cover overview at four requested sizes, plus proposals, treasury, governance, create and proposal detail at 1440px and 390px. These fixture-surface checks are not a claim of exhaustive accessibility certification or live API/blockchain acceptance.

The initial standalone `npx tsc -b` hit Windows npx/UNC-path resolution; the native Node TypeScript command above passed, as did `tsc -b` inside the build script.

Logs: [lint](lint.log), [typecheck](typecheck.log), [build](build.log), [regressions](regressions.log), [visual audit](visual-audit.log), [structured metrics](visual-audit.json).

No Smart Contracts, ABI, backend/API/indexer/database, wallet/transaction logic, runtime validation, governance formulas, accounting formatters or permission conditions were edited. Existing TreasurySection including its address validation was left untouched. No Issue40/41 or blockchain campaign was run. Awaiting user screenshot acceptance before any merge or production deployment.
