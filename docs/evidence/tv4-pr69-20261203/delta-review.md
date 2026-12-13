# PR69 independent delta review — 2026-12-03

## Scope and authority

Baseline identities are distinct: the integration owner reports current `origin/Dev` at `ad92d11dab8c137830a6d78a47d94e4c8db861f1` and the current GitHub REST PR base at `cdc4a313392e3694f67bec87d051c46772a733ea`; the reviewer independently observed `cdc4a313392e3694f67bec87d051c46772a733ea` as the PR69/PR70 merge-base. Neither PR metadata's base SHA nor that common ancestor is described here as the latest Dev branch tip. The assigned delta remains the explicit c623-to5147 range.

Reviewed `c62328f45657f5254f05f86d0907572667131f1a..5147e705bb982b991bda02097f78ca5cfe4e2265` in isolated detached checkout `/tmp/tv4-reviewdelta69`: the complete 5,867-line frontend patch, current implementations/callers, added textual evidence reports and PR70 frontend intersection. TokenAmount internals/fix belong to the integration owner and are excluded. Prior screenshots and sealed historical campaigns were not regenerated or modified; assertions in their historical reports are not fresh verification. No repository AGENTS.md or configured language server was found. No tests, builds, linters, formatter or chain operations were run by this reviewer. This is review evidence, not an approval or real-wallet certification.

After reporting the hosting finding, the integration owner explicitly assigned the minimal static-host fix in `/tmp/dao-tv4-20261203-pr69`. Only product edit by this reviewer: new `frontend/public/_redirects`; the other new files are this report and `preview.json`. Final build/check/commit/push remain the integration owner's responsibility.

## Findings and required action

### H69-01 — Existing preview deep links fail before React mounts; fix prepared

**Observed:** direct document navigation to `/proposals` and `/treasury` returns HTTP404 with Netlify's “Page not found” document. Native keyboard activation of the application's links from `/` reaches the working React Proposal List (20 rows) and Treasury (10 rows, chart). Reloading either route again gives the Netlify404. This is a static-host routing problem, not missing React routes (`frontend/src/App.tsx:113-121`) and not a stale alias.

**Identity evidence:** [public deployment metadata](https://api.netlify.com/api/v1/deploys/6b105ea04cd471cea408cbe7) reports `state=ready`, `context=deploy-preview`, `commit_ref=5147e705bb982b991bda02097f78ca5cfe4e2265`. Its ID matches the Netlify-injected root HTML ID. The current root serves `/assets/index-BzsOl917.js` and `/assets/index-Dr5rQn5O.css`; the redesigned Governance actually renders its four sections and six parameter cards. The deployment summary says **“No redirect rules processed.”** Older sealed reports describing blocked publication remain accurate historical observations but are not the current publication status. The fresh source-identity evidence resolves that historical stale-preview limitation, not the deep-link defect.

**Prepared fix:** `frontend/public/_redirects:1` contains `/* /index.html 200`. Vite's existing public-directory convention carries it into the publish directory. No `netlify.toml`, redirect file or competing repository hosting convention existed. The rule is deliberately **non-forced**: real static files such as hashed bundles, fonts, favicon, license and `/runtime-config.js` keep normal file precedence. It changes no Netlify settings, production target, credentials, account configuration or runtime API configuration. [Netlify's SPA and shadowing documentation](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/) specifies this behavior.

**Not yet verified:** this edit has not been built, locally hosted or deployed by this worker. The observed live alias remains the unfixed5147 deployment. A new preview must be checked after the parent's normal push; do not report the hosting issue as fixed on the live site yet.

Suggested local verification, **for the integration owner to run after its final build**, from repository root:

```sh
cmp frontend/public/_redirects frontend/dist/_redirects
npx netlify dev --offline --framework '#static' --dir frontend/dist --port 4189
```

In another terminal, with that static Netlify emulator running:

```sh
for route in / /proposals /treasury /governance /proposals/new; do
  curl --fail --silent --show-error "http://localhost:4189$route" | grep -q '<div id="root"></div>' || exit 1
done
curl --fail --silent --show-error http://localhost:4189/runtime-config.js | cmp - frontend/dist/runtime-config.js
asset=$(grep -oE 'src="/assets/[^"]+\.js"' frontend/dist/index.html | cut -d'"' -f2)
curl --fail --silent --show-error "http://localhost:4189$asset" | cmp - "frontend/dist$asset"
```

This command is supplied, not executed; it requires Netlify CLI availability. In the next real preview, additionally direct-navigate and reload proposals/treasury, and confirm the bundle/runtime file responses remain JavaScript rather than fallback HTML.

### I69/70-01 — Preserve both API validator families at integration

PR69 adds `isUint256` at `frontend/src/data/api.ts:251`, used by its strengthened `loadSummary` governance checks. PR70 `c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4` independently adds the same helper name near `assertProposalId`, with an additional 78-digit bound, and `assertProposal` traversal for API and fixture paths. A mechanical combination risks duplicate declarations or dropping one family when resolving the overlap. Keep **one PR70-strength helper** and both PR70 proposal validation and PR69 summary governance/address validation. No integration edit was made here.

At the reviewed standalone PR69 head, `loadProposals` still validates only ID/amount/state before `ProposalListPage` uses `.toLowerCase()`, address `.slice()` and date conversion (`frontend/src/data/api.ts:153-194`, `frontend/src/pages/ProposalListPage.tsx:42-45,107-119`). Missing or object-valued proposer/title/description/deadline can therefore escape that boundary. This is the existing defect addressed by PR70, **not newly introduced in the reviewed delta**; retain its complete fix rather than treating PR69 alone as independently hardened. Relevant pending coverage: PR70 `data/api.proposal-boundary.test.tsx` plus PR69 list/detail/governance tests.

PR70's title/detail wrapping changes also need to survive alongside PR69's scoped six-column/card layout. PR69 currently retains full wrapping list titles (`index.css:85`, `approved-dashboard.css:371`) and `detail-title h2` wrapping (`index.css:100`). Do not replace the PR69 style files wholesale with PR70's older UI versions. Neither PR needs contract/backend API-shape changes for this overlap.

### No additional substantive non-TokenAmount delta runtime defect identified

This conclusion is limited to static review and the public fixture preview observations below. It is not a full-suite result, merge approval, live wallet-extension test or blockchain acceptance claim. Route/reload persistence is intentionally distinguished below.

## Evidence-backed invariant review

### Wallet/provider/session and cleanup

- `wallet.tsx:88-109` synchronously invalidates the signer/read generation before React renders disconnect/provider changes. Signing sessions capture provider/account/chain identity; `walletSession:330-353` rechecks identity and snapshot abort before each forwarded provider request. In-flight deployment/chain checks cannot authorize a later send after invalidation.
- `connect:204-249` uses an operation ref, pending-authorization ref and session generation rather than asynchronous `busy` state for duplicate/stale guards. Only a complete current explicit connection clears the persistent opt-out. Account/chain event versions win over older request responses.
- `disconnect:251-285` immediately clears account/chain/GOV reads, persists an address-free opt-out and shares one pending revocation promise. MetaMask authorization settles before permission revocation; verification checks the returned permissions rather than asserting success from a send. Unsupported/rejected/malformed outcomes retain local disconnection and honest manual instructions.
- The provider effect `138-184` removes the exact registered accounts/chain/disconnect listeners and ignores old-provider callbacks; passive restoration checks both generation and intentional-disconnect refs. Discovery cleanup removes its announce/initialization/focus listeners (`walletProviders.ts:25-65`). Refresh generations reject stale GOV results (`wallet.tsx:186-201`).
- Existing and new deterministic tests cover synchronous signer invalidation (`chain/wallet.test.tsx:324`), reload opt-out, storage failures, delayed restoration/GOV reads, failed reconnects, pending authorization across provider switches (`:733`), revoke validation and already-dispatched results. These are mock-provider tests, not real MetaMask evidence.

### Transactions, routes, disconnect and duplicate submissions

- One delegation `useTransaction` now lives in `AppContent:27`, above Routes, and flows through Governance to `WalletPanel:11`. `useTransaction.ts:17-48` retains its synchronous running ref, submitted hash, receipt wait and intent verification. `App.test.tsx:176` explicitly covers route unmounts while signing/confirming, duplicate clicks, off-route receipt completion and retained results.
- Disconnect does not pretend to cancel an already-dispatched wallet signature or chain transaction. WalletPanel keeps the controller status even with no account; the off-route shell view reads the same controller, never another controller or WalletPanel (`App.tsx:34,95-98`). The new actual management target is focusable and route focus is explicit.
- This is **client-route lifetime**, not transaction persistence through document reload. Local-storage persistence stores only the disconnect preference. Treasury deposit and proposal action controllers remain route-local, as before; no new cross-route/reload persistence guarantee is claimed for them. Parent acceptance text must not broaden the delegation guarantee to all transactions or full reload recovery.
- Treasury receipt lifecycle tests were moved from the removed Overview deposit UI to its real Treasury caller without removing receipt, snapshot abort, intent mismatch or recovery assertions. The hook runtime algorithm is unchanged.

### Data/API/governance, malformed errors and canonical metadata

- `get` retains HTTP409/503 authority even with empty/HTML/malformed bodies (`api.ts:80-90`), producing ApiError. `useProposalFixtures.ts:34-44,54-59` synchronously revokes the write lease for those statuses; only complete canonical recovery creates a new lease. Existing `useProposalFixtures.test.tsx:65-91` exercises actual empty/HTML409/503 responses; `api.integration.test.ts:179` covers hash/revision drift, duplicate votes and missing transfers. Review found no delta bypass of these paths.
- PR69 summary governance values are required canonical uint256 strings, validated addresses and coherent quorum; API scope/hash/revision/deployment checks remain in the shared loader. Cumulative Treasury totals deliberately retain unbounded canonical unsigned-string range rather than a single uint256 cap.
- `data/governance.ts:1,6,18` distinguishes block-number/timestamp/unsupported clocks, uses BigInt for durations and exact rational/terminating-decimal quorum. Governance refresh replaces parameters/contracts/provenance together and aborts stale reads (`pages/GovernancePage.tsx:64-82`). Explorer links require matching real-chain scope and configured contracts (`:52-61`). API failure never falls back to fixtures.
- SnapshotInfo preserves canonical hash then revision in `.snapshot-info code`, exact `.snapshot-info__block`, chain/deployment text and four semantic groups in both variants. Tests preserve the existing QA07 extraction and check refresh and synchronization states. Public Treasury inspection read full fixture hash/revision directly from these DOM nodes.

### Transfer-only Treasury, chart order, precision and keyboard

- Both Overview and Treasury call the same `loadTreasurySnapshot`, retaining complete Transfer-total/recent-activity reconciliation rather than using proposal disbursement intent as money movement. New table filtering/pagination affects only visible rows; complete history still feeds chart/KPI data.
- `treasuryTrendData.ts:27-65` maps without mutating input, sorts `(block,transactionIndex,logIndex)` as BigInt, reconstructs from final minus net, preserves self/zero events, rejects negative/intermediate/future-block states and separates start/snapshot markers from real Transfers. Only bounded dimensionless chart coordinates become Number (`:69`). Same-block transfers remain individually keyboard-selectable; pointer ties prefer the final canonical Transfer (`:85`).
- `TreasuryTrend.tsx:69-89,143-145` supports Home/End/arrows/pages and native range selection. ResizeObserver cleanup and publication-scoped selection avoid stale indices. Tests cover uint256/one-wei, tied transactions, irregular blocks and bounded labels (`components/treasuryTrendData.test.ts:19`, `TreasuryTrend.test.tsx:89`).
- Actual preview keyboard Home selected block8895, zero base units and no fabricated hash; ArrowRight selected the real Transfer at8896, transactionIndex1000/logIndex0 with its full hash and exact amount. End/snapshot default preserved `10635124999999999999998` base units at9000.

### Full titles, keyboard, copying, Inter and composition

- Full fallback IDs/titles remain linked and naturally wrap; list IDs and addresses retain complete screen-reader/tooltip text and original copied strings. Date/time are separate presentations of the same timestamp, not rounded financial/ID conversion. PR70 supplies the missing untrusted proposal-shape boundary noted above.
- Menu buttons retain native activation, a disclosure group rather than fabricated menu semantics, measured portal bounds, Escape focus return and outside/route/account closure. Clipboard results are awaited and invalidated after superseding requests, route/account/context changes or unmount. Relevant coverage: `WalletAccountMenu.test.tsx:141`, ProposalListPage and TreasurySection clipboard cases.
- Overview has no duplicate deposit/history/global wallet panel; Governance has one account/metric panel and App owns one delegation controller. The system sidebar remains Overview-only, and its observer reattaches on return. Wrong-network/missing-deployment/error surfaces remain explicit.
- Live Governance CDP `CSS.getPlatformFontsForNode` returned custom `Inter Variable / InterVariable` with12 glyphs. This confirms the rendered font, not merely a computed font-family string. Existing self-hosted font and full public Inter license remain untouched.

## Fresh public-preview observations and limits

`preview.json` records source identity, public metadata, document HTTP statuses/request IDs, direct navigation versus client navigation/reload, Treasury DOM canonical values, native keyboard selections and CDP font identity. The alias is fixture/read-only with no configured live API/RPC. No provider injection, response interception, page-state modification, wallet authorization, signing, broadcast, production navigation/settings or deployment was performed. Existing mocked/historical browser evidence remains labeled as such.

Final verification requested of the integration owner: final frontend suite/build/typecheck/lint according to its assignment; preserve PR70 boundary coverage at integration; verify generated `_redirects` and non-HTML asset/runtime responses locally if Netlify emulator is available; then check source identity and direct/reload routes on the **next preview**, not the old unfixed alias. No source result here claims those unrun checks passed.
