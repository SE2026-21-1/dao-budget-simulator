# Verification — source c7e20919b12fff069a39643013c279ea6a574d80

Node24.15.0, npm11.12.1; lockfile frontend TypeScript6.0.2/Vite8.3.4/Vitest4.1.12. Clean frontend install used a new `/tmp/tv3-redesign-npm-cache`, not private runtime caches. No env file copied or edited. Baseline build was frozen separately before changes for consistent screenshot comparison.

## Commands and results

Commands below run from the isolated checkout's frontend directory unless noted. Baseline runs happened before UI edits. Final runs happened after the last source/CSS edit; final documentation changes do not affect executable source.

| Check | Baseline498fcf5 | Finalc7e2091 | Evidence |
|---|---|---|---|
| `npm test` | 127 PASS /0 FAIL /1 SKIP | **129 PASS /0 FAIL /1 SKIP** | raw/baseline-tests.log, raw/final-tests.log |
| `npm run lint` | exit0, existing wallet warnings | **exit0**, same8 wallet warnings | raw/baseline-lint.log, raw/final-lint.log |
| `node node_modules/typescript/bin/tsc -b --pretty false` | covered by baseline build | **exit0** | raw/final-typecheck.log |
| `npm run build` | exit0 | **exit0** | raw/baseline-build.log, raw/final-build.log |
| `node /tmp/tv3-redesign-scope-audit.mjs` | comparison target | **exit0**, eleven JSX boundary checks and83 critical files byte-identical | raw/scope-audit.log; reproduction source retained as text |

The one existing live-API test is skipped by its unchanged enablement guard: no BE05 live endpoint/chain/deployment/RPC authorization/configuration supplied. It was not enabled or replaced with mocks to call it live PASS. No test/security/TypeScript gate disabled. Existing127 assertions/tests preserved; two new App tests cover navigation/focus and persistent wallet-draft continuity. Existing wallet/session/provider/receipt/action/permission regressions run with their existing mocks, not real signing.

Build emits local logo7.59kB, Latin Roboto43.13kB and Vietnamese Roboto14.34kB. Existing main bundle >500kB warning remains (about756kB uncompressed); no unrelated splitting/performance refactor. Eight original wallet Fast Refresh/set-state-in-effect warnings remain; not a warning-free claim.

## Actual browser / responsive / accessibility

Actual local WebKit browser, not merely build or happy-dom. Six routes × six viewport widths **390,768,1024,1366,1440,1920** (1000px height): **36 observations, no horizontal document overflow or wallet text overflow**. Roboto actual computed family/font readiness and one primary nav verified. `raw/responsive.json` is the final inventory, not an inferred claim from screenshots. Desktop1366 and mobile390 before/after captures are delivered. Main status card about95px on1366 fixture view versus the larger previous layout; mobile preserves six states and warnings instead of hiding them.

Actual keyboard interaction: Enter opens menu; Tab reaches first route; Escape closes and returns toggle focus; selecting Treasury closes/refocuses toggle; transfer-table scroll region accepts keyboard focus. `raw/keyboard.json` records these observations. The new regression suite additionally verifies a stateful wallet draft is not reset by routing/menu interaction and that routing does not invoke connect/discover.

axe-core4.14.1 run **only as an isolated audit tool**, not a runtime/dependency addition: six routes at1366 and390, WCAG2A/2AA/2.1AA tags. Final **zero reported violations in12 route/viewport scans**. `raw/accessibility.json` retains automated incomplete checks: color-contrast over gradients/clipped offscreen table cells cannot be fully resolved by this engine. Do NOT call this blanket WCAG certification. Source-token contrast separately measured in `raw/token-contrast.json`: all nine selected normal-text pairs≥4.5:1 (minimum4.51). Manual visual inspection checked the chart labels, table/status palette, focus visibility, long identifiers, source/warning text and Vietnamese glyphs. Full assistive-technology/manual audit remains peer-review work.

Full snapshot opened with keyboard: H9000, full hash/revision visible; favicon PNG returned200. Full metadata values and screenshots retained in `raw/metadata-favicon.json`. Logo24/32/48px fixture viewed; image uses object-fit:contain, not distortion.

Injected wallet screenshot mock follows existing test conventions: synthetic account0xaaaa…aaaa, eth_chainId0x7a69; records and permits only account/chain reads for these captures and rejects other methods. Final calls were exactly **eth_accounts,eth_chainId**, no signing/send. Connected before/after screenshots are visibly in fixture mode with no real deployment; NOT a wallet extension/provider acceptance campaign. `raw/wallet-mock.js.txt` + `wallet-mock.json` reproduce/classify it.

## Failure history retained, not rewritten

- First typecheck/build: two TS2322 errors from newly added nullable hash title attributes. Fixed presentation attributes to undefined when null; no transaction/hash data change. Original output in attempt1-final-typecheck.log/attempt1-final-build.log.
- First new navigation tests:2FAIL, existing127PASS. Direct test input/change dispatch did not update the mocked controlled input. Fixed only the test seam to handle the actual dispatched input event; no functional assertion weakened. Original attempt1-final-tests.log retained. Final129PASS.
- Initial axe review flagged unsupported generic-element aria-label naming as incomplete. Replaced newly added generic labels with genuine full screen-reader text and made voting chart a named group. Next mobile axe scan found nonfocusable Treasury overflow region; fixed with tabIndex/region name. Attempt1/attempt2 accessibility JSON retained. No final reported violation.
- Intermediate connected-mobile observation exposed document width590 at390 because absolute screen-reader-only text inside an unpositioned overflowing table escaped the root clip. Positioned table wrappers; final all36 contexts plus connected mock widths fit. `wallet-mock-attempt1.json` retains the original observation; final wallet-mock.json records corrected widths.
- Isolated SSR component-gallery loader initially used classic JSX without React global, twice failed React-is-not-defined. Fixed the **throwaway renderer environment**, not production components; both attempt logs retained, final gallery exit0.
- WebKit's page.screenshot({path}) shim returned success without persisting requested paths. Reported tool mismatch; repeated screenshots against the frozen baseline and final build using direct tab.screenshot artifact paths + explicit binary copy. Final48 delivered WebP files were decoded/checked, not nonexistent filename claims. A rejected WebP capture option was handled by PNG capture then loss-minimized WebP conversion. This is tool evidence handling, not a product defect. Final screenshot pair data/viewport match is preserved.

`raw/results.txt` retains chronological gate exits; repeated intermediate successful logs remain distinct and are not summed into larger test counts. `raw/final-visual.json` is an earlier intermediate visual probe; only final responsive.json/accessibility.json/wallet-mock.json are final disposition sources.

## Screenshot fixture limits

Normal routes: existing BE01 synthetic-local-v1, chain31337, H9000/hash0x9562774e9bebd3dcd93fe6e685ee9c0e39cdeed4b727854968ac5a935d189af7, revisionfixture-v2; banner explicitly says simulation. Actual full proposal ID was used for detail, not the human label42. One initial unsaved capture used short route42 and was replaced with the correct actual fixture-ID capture before delivery.

Loading/error/metadata component sheets: server-rendered **actual baseline/final components** with explicitly labeled offline props and existing error text. They show presentation, not a live outage, asynchronous fetch or proof of clicking retry. Empty: actual list search with no matching result, not injected empty backend data. Disconnected wallet is visible on normal route captures; connected uses approved synthetic injected mock. No fabricated successful blockchain activity or fake deployment parameters.

No full BE09/Issue40/41 lifecycle, backend/Foundry/security/testnet/MetaMask campaign, protected receiver42, real RPC/signing/broadcast, production deployment or settings change. No regression guarantee beyond the observed tests, source boundaries and visual contexts. Before merge: independent UI/accessibility review and TV2/TV4 check of preserved consumer boundaries; no request to rerun already accepted backend campaigns.
