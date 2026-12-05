# TV4 — full executable PR69 review and remediation

## Request, source and authority

[TV3 request7367264558](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69#issuecomment-7367264558) asks for the entire actual Dev-to-final executable delta, not merely API Docs/CSS. The exact request is retained in [review-request.json](review-request.json).

- Actual Dev: `ad92d11dab8c137830a6d78a47d94e4c8db861f1`.
- Requested frozen feature: `b1f9076e6f573061a7d1ea656eec0205a2f48caf`.
- API/scalar fix: `c92c6685ab1befe3d5be07756f290c06ea45e35c`.
- Route-owner signing lease fix: `1aa7197a73a916bea4721d92588f61a795fb3e6f`.
- Clipboard feedback fix: `41f6c129bbd8d8888613c44b8acbddfa4b0abb43`.
- List/title/deadline fix and documentation: `8776dd060dbc5aa4366586bec4b437fa9ad86ea3`.

The joined checks ran with baseline HEADb1 plus these authored working-tree changes before committing them. Browser reports retain that baseline and exact checked source hashes, not a false claim that unmodifiedb1 passed the new regressions. Later evidence publication changes no runtime bytes. Existing concurrent TV3 history is retained; no PR62/70/73 import, rebase/squash/force, Dev/main merge or production/testnet action.

**This is technical TV4 review/remediation, not self-approval, human visual acceptance or a replacement for external peer disposition.** TV4 already authored earlier Treasury/canonical-DOM/title/Escape fixes; those and the new fixes cannot receive independent peer approval from the same assistant.

## Full executable coverage and concrete findings

Read current source and the actual Dev→b1 patch across wallet/provider/session/controller, write eligibility/preflight/receipt, API/snapshot/recovery/reconciliation, exact financial values/Treasury/chart, Overview/Governance, Proposal List/Detail/Create and API Docs/App/routing/build closure. Detailed review/caller paths: [wallet](wallet-review.md), [data/Treasury/governance](data-review.md), [proposal consumers](proposal-review.md).

| Finding | Consumer-visible failure at reviewed source | Remediation |
|---|---|---|
| F69-FINAL-01 | Regex coercion accepts JSON numeric Transfer amount/vote weight after precision is already lost | Require canonical string event amounts/weights/IDs and exact string positions before BigInt; preserve unbounded cumulative Treasury totals |
| F69-FINAL-02 | Object revision/health display fields can reach React children and crash rather than expose recovery | Validate publication identity and present health display scalars; preserve valid unavailable503 envelope/missing publication; real native Treasury/health recovery regressions |
| F69-FINAL-03 | Owner route unmount leaves published signing lease live, allowing old asynchronous preflight to continue toward a wallet send | Separate unmount-only lease abort+clear; ordinary refresh cleanup unchanged; actual wallet-session/sendGovernor tests hold deployment RPC or wallet-chain check, unmount owner, release response and assert no eth_sendTransaction |
| F69-FINAL-04 | Clipboard completion for an old amount or dismissed dialog can claim the current amount was copied | Feedback belongs to exact amount object/latest request; value change, supersession, dismissal and unmount invalidate completion; full canonical copy unchanged |
| F69-FINAL-05 | Schema-valid uint256 deadline renders Invalid Date; host timezone differs from explicit Detail UTC+7 | Reuse shared bounded proposalTime; unsupported date is Chưa xác định, exact raw timestamp retained in title |
| F69-FINAL-06 | Whitespace-only API title creates an unnamed list navigation link | Match Detail's trim-aware fallback while preserving nonempty original text and full canonical Proposal ID |

Some boundary/lifetime defects predate PR69; this review does not misattribute their introduction. They remain relevant to final executable consumer acceptance. No contract, raw amount/calldata/receipt acceptance, spending/finality/confirmation policy or backend implementation changed. Already-dispatched wallet/chain operations cannot be canceled. Only self-delegation has App-level route-stable controller state; route-local governance/Treasury controllers and document reload do not gain global transaction persistence from the lease fix.

### API Docs/App/build inspection

API Docs imports the single authoritative `indexer/api/openapi.json`. All six GET operations derive parameters/responses/schema/examples/status codes from it. Local refs reject unsafe prototype/external paths, terminate cycles and bound traversal. Examples encode query scope and shell-quote cURL; credentials/query/fragment/control-containing bases are rejected without echoing the unsafe URL. Copy feedback is value/request-bound. Download uses the full JSON offline, cleans anchors/object URLs and labels examples as examples, not real responses. Swagger is an explicit backend `/docs/` link, not a readiness claim or Try-it-out implementation.

App adds only the docs route/navigation/read-only notice; it does not add another signing controller or move the provider below Routes. Docker's source closure includes `COPY indexer/api/openapi.json` at the import's expected path. Container image build was not run in this review; the candidate's host TypeScript/Vite build and emitted SPA redirect were checked. Global existing wallet/provider behavior is covered separately, not represented as a Docs-specific new wallet request.

### Current PR70 relationship

At **b1**, PR69 already contains complete `isProposal` traversal and malformed proposer/deadline operation regressions. The older54b statement that PR69 lacks that boundary is historical, not current. This does not integrate PR70 or satisfy its missing TV3 peer disposition. Future reconciliation must retain one stronger <=78-digit `isUint256`, current summary/governance/operation/new event guards, PR70 consumer regressions and current wrapping CSS; do not reuse a combined tree based on old5147 as if it includedb1 or these fixes.

TV2's later [scoped comment6164809886](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69#pullrequestreview-6164809886) independently resolves the **prior Escape finding atb1** after628/1 and real Chromium159 regression. It explicitly leaves the whole executable delta review open. The unchanged Escape mechanism is not presented as still awaiting the same old remediation; the new clipboard-feedback change remains new TV4-authored scope requiring peer disposition.

## Actual joined verification after all source edits

Linux x86_64, locked frontend install and checks on Node24.15.0/npm10.9.9. Real local Chromium157.0.8103.38/Playwright1.58.2; no real wallet/provider/RPC/SQL/backend chain campaign.

| Check | Result / exit | Raw evidence |
|---|---|---|
| `npm --prefix frontend test -- --maxWorkers=1` | 674PASS /1 opt-in live SKIP,35passed files/1skipped; exit0 | [full suite](final-frontend-tests.txt) |
| `npm --prefix frontend run lint` | exit0,8 existing wallet warnings | [lint](final-frontend-lint.txt) |
| `node frontend/node_modules/typescript/bin/tsc -b frontend --pretty false` | exit0 | [types](final-frontend-types.txt), [exit ledger](final-exits.txt) |
| `npm --prefix frontend run build` | exit0,existing large-chunk warning | [build](final-frontend-build.txt) |
| `cmp frontend/public/_redirects frontend/dist/_redirects` | exit0 | [exit ledger](final-exits.txt) |
| Owned fixture/synthetic-HTTP browser review | PASS/exit0 | [report](browser-verified/browser.json), [exit](verified-browser-exit.txt) |
| `scripts/check_token_amount_browser.mjs` with external Playwright driver | PASS/exit0 | [report](amount-browser-verified/browser.json), [exit](verified-amount-exit.txt) |

Browser Docs checks offline/configured×390/1366 (collapsed and expanded): six endpoints, active route/no sidebar, no horizontal document overflow, actual custom Inter font, canonical URL/cURL clipboard readback, **actual denied clipboard permission**, complete JSON download while network-offline and deep equality to authoritative source, direct reload200 and zero fetch/XHR requests. Separate synthetic HTTP tests reject object revision/numeric Transfer/object health scalars, recover through actual Thử lại/Tải dữ liệu mới nhất/Kiểm tra lại controls, then verify full-ID whitespace fallback and max-uint256 deadline without Invalid Date. No DOM/application-state mutation or scripted fake success was used. Synthetic HTTP context is deliberately shaped as the API's `dataKind=chain` wire contract; it remains fixture-derived mock evidence, not actual chain data.

The persistent amount regression independently passes390/1366 Copy→Escape same-coordinate native hit-testing, focus return, deliberate motion reopen, Enter/Tab/Shift+Tab, outside dismissal, exact clipboard readback and touch. Its rejection branch is explicitly mocked, unlike the Docs browser-permission rejection. Headless same-position hit-test behavior and limits remain as documented in the previous packet.

### Failures retained, not relabelled PASS

Initial concurrent frontend/browser wrapper commands reached their180s **command** deadlines. They did not produce full successful exit ledgers; no PASS is inferred from those incomplete commands. A narrow94-test diagnostic passed; the final full suite was then run sequentially with one worker and passed without changing assertions or test timeouts. Diagnostic/full runs overlap and are not additive case totals.

The first Docs browser run passed its four Docs configurations but its recovery harness incorrectly returned synthetic `dataKind` to an API consumer that correctly requires `chain`. The second failed a strict selector because Treasury has two native refresh buttons. The final harness supplies the explicitly mocked API wire context, scopes the native Treasury error action and opens health's real disclosure before recheck. No product assertion/timeout/error condition was weakened. [Initial output](browser-command.txt), [second output](final-browser-command.txt) and their JSON records remain; final PASS is [verified-browser-command.txt](verified-browser-command.txt). The throwaway executable is removed after proof; [browser driver snapshot](browser-driver.mjs.txt) is retained for reproduction.

## Remaining authority gates

External TV2 disposition is required for the full current executable delta and these TV4-authored remediation commits; TV3/assigned human owner visual acceptance remains separate from machine screenshots. No blanket APPROVE, dismissal or merge is issued. PR70 stays independently gated by TV3/current-base integration; PR73 remains a dependent What-if Draft outside this feature freeze. Existing #6/#7/#16 partial criteria, #20 public-account/custody/native-funder inputs and #44 selected-source/release decisions are not replaced by this technical review. No accepted campaign was rerun or historical raw evidence modified.
