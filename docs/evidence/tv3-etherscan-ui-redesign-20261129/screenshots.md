# Before / after visual evidence

All48 files are actual captured/decoded screenshots, optimized to WebP (about3.6MiB total), not mockup drawings. Same1000px viewport height and identical existing BE01 fixture context for paired pages. Before: frozen baseline build498fcf5; after: final frontendc7e2091. See verification.md for fixture/tooling limitations.

## Full pages

| Route | Before1366 | After1366 | Before390 | After390 |
|---|---|---|---|---|
| Overview | [before](screenshots/before-overview-1366.webp) | [after](screenshots/after-overview-1366.webp) | [before](screenshots/before-overview-390.webp) | [after](screenshots/after-overview-390.webp) |
| Proposals | [before](screenshots/before-proposals-1366.webp) | [after](screenshots/after-proposals-1366.webp) | [before](screenshots/before-proposals-390.webp) | [after](screenshots/after-proposals-390.webp) |
| Detail | [before](screenshots/before-detail-1366.webp) | [after](screenshots/after-detail-1366.webp) | [before](screenshots/before-detail-390.webp) | [after](screenshots/after-detail-390.webp) |
| Create | [before](screenshots/before-create-1366.webp) | [after](screenshots/after-create-1366.webp) | [before](screenshots/before-create-390.webp) | [after](screenshots/after-create-390.webp) |
| Treasury | [before](screenshots/before-treasury-1366.webp) | [after](screenshots/after-treasury-1366.webp) | [before](screenshots/before-treasury-390.webp) | [after](screenshots/after-treasury-390.webp) |
| Governance | [before](screenshots/before-governance-1366.webp) | [after](screenshots/after-governance-1366.webp) | [before](screenshots/before-governance-390.webp) | [after](screenshots/after-governance-390.webp) |

Detail route: `/proposals/32591545501524741886300998079617704300347801580532258275547383289645120742286`, actual first fixture row. Same source H/hash/revision, not a shortened proposal-label route.

## States and controls

| State / evidence | Before1366 | After1366 | Before390 | After390 |
|---|---|---|---|---|
| Loading — labeled actual-component fixture | [before](screenshots/before-loading-1366.webp) | [after](screenshots/after-loading-1366.webp) | [before](screenshots/before-loading-390.webp) | [after](screenshots/after-loading-390.webp) |
| Error — labeled actual-component fixture | [before](screenshots/before-error-1366.webp) | [after](screenshots/after-error-1366.webp) | [before](screenshots/before-error-390.webp) | [after](screenshots/after-error-390.webp) |
| Metadata — labeled actual-component fixture | [before](screenshots/before-metadata-1366.webp) | [after](screenshots/after-metadata-1366.webp) | [before](screenshots/before-metadata-390.webp) | [after](screenshots/after-metadata-390.webp) |
| Empty — actual list filter yields no match | [before](screenshots/before-empty-filter-1366.webp) | [after](screenshots/after-empty-filter-1366.webp) | [before](screenshots/before-empty-filter-390.webp) | [after](screenshots/after-empty-filter-390.webp) |
| Connected — read-only injected wallet mock | [before](screenshots/before-wallet-mock-connected-1366.webp) | [after](screenshots/after-wallet-mock-connected-1366.webp) | [before](screenshots/before-wallet-mock-connected-390.webp) | [after](screenshots/after-wallet-mock-connected-390.webp) |

Disconnected presentation appears in the regular six-route captures; no duplicate screenshot needed. Source banners remain explicit synthetic/fixture, including connected-wallet screenshots. Connected mock does not make chain data live or authorize actions.

- Mobile navigation: [before sidebar](screenshots/before-mobile-navigation-390.webp), [after open single-menu disclosure](screenshots/after-mobile-navigation-390.webp).
- Actual application snapshot details expanded by keyboard: [after1366](screenshots/after-snapshot-expanded-1366.webp).
- Supplied logo rendered24/32/48px: [size fixture](screenshots/logo-sizes.webp).

Responsive observations for390/768/1024/1366/1440/1920: raw/responsive.json. Automated accessibility observations and incomplete/manual flags: raw/accessibility.json. Native menu/table/snapshot keyboard behavior: raw/keyboard.json and raw/metadata-favicon.json. This packet does not imply live-provider or production visual acceptance.
