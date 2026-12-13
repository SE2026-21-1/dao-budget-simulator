# PR69 final executable proposal review

## Source and scope

Static review completed against the actual `ad92d11dab8c137830a6d78a47d94e4c8db861f1 → b1f9076e6f573061a7d1ea656eec0205a2f48caf` patch and current worktree source in `/tmp/dao-tv4-pr69-final-review`. Also read the actual Create/Detail delta from `54b7941cc45db2461da4d6e80917682f8ca05b2d → b1f9076e6f573061a7d1ea656eec0205a2f48caf`; this was not a CSS-only or historical-evidence review.

Owned coverage: full CreateProposalPage, ProposalDetailPage, ProposalListPage, proposalTime, proposalTimeline, ProposalVoteHistory, and their existing tests (including ProposalDetailPresentation). Context inspected: App routing, ProposalActions, useTransaction, walletSession, transactions, proposals schema, useProposalFixtures and API snapshot/reconciliation logic. Context files were not edited.

## Concrete findings and edits

1. **Deadline presentation accepted uint256 values outside Date's supported range and used a different timezone from Detail.** Original `ProposalListPage.tsx:104,113` converted an arbitrary schema-valid deadline via `Number(BigInt(...))` and host-local Date formatting. A max-uint256 deadline rendered `Invalid Date`; ordinary deadlines could disagree with Detail's explicit UTC+7 contract. Fixed at current `frontend/src/pages/ProposalListPage.tsx:8,113` by reusing the existing bounded `proposalTime`, keeping the complete original decimal deadline in `td.title`. No second formatter or widened API added.
   - Regression: `frontend/src/pages/ProposalListPage.test.tsx:170–185` asserts epoch and ordinary deadlines in explicit UTC+7 plus max-uint256 `Chưa xác định` with the exact raw title. These assertions fail on the old source: it lacks the explicit zone suffix, and the oversized deadline renders Invalid Date.
2. **Whitespace-only API titles produced an unnamed list navigation link.** Original `ProposalListPage.tsx:107` used truthiness while Detail uses trim-aware fallback. Fixed at the same current line to retain nonempty raw titles unchanged and otherwise show the complete decimal Proposal ID.
   - Regression: `frontend/src/pages/ProposalListPage.test.tsx:99–110` now parameterizes null, empty and whitespace-only titles, retaining exact ID link/clipboard assertions. The whitespace case fails on old source.

Changed repository files only:
- `frontend/src/pages/ProposalListPage.tsx`
- `frontend/src/pages/ProposalListPage.test.tsx`

No other owned source required churn. Last owned source edit is complete. No commit or push performed.

## Executable review observations

- Create `:28,51–96,102–123`: wallet identity prevents A→B→A review/eligibility reuse; summary load has one owned abort controller, retained summary keeps its context, refresh synchronously revokes signing, and stale eligibility/clipboard completions are ignored.
- Create `:74–85,128–166`: snapshot readiness, deployment identity and all configured contract addresses gate checkpoint eligibility; submit revalidates raw fields, requires the explicit signing submitter, uses a synchronous duplicate lock, captures account/signal, invokes assertWritable and final assertCanPropose, and rechecks abort before send. `wallet.tsx:330–351` checks captured session identity and snapshot abort again at provider request. Existing tests cover ABA, refresh during preflight, duplicate submit, rejection retry, receipt target/emitter/ID mismatch and exact one-wei calldata.
- Create `:98–101,141–156,199–202,222,267`: raw amount remains BigInt, original title/body and request ID feed exact calldata/description-derived ID; only verified matching Governor ProposalCreated confirms submitted ID. Confirmed ID persists through editing/refresh and prevents repeat send. Input Enter is prevented while explicit keyboard button activation is retained. Block-number durations are not mislabeled seconds.
- Detail `:24–46,66–72,143,147`: one detail snapshot effect aborts superseded work; current verification requires both snapshot key and lease identity. Retained detail retains its original context/signal, remains route-ID scoped, and does not mount a second transaction controller during canonical refresh. Existing lifecycle tests cover child/list 409/503, same-H new lease, initial failure, route change, in-flight receipt retention and superseded preflight.
- Detail `:73–92,117,130–155`: quorum participation is For+Abstain, all arithmetic is BigInt until bounded percentage geometry; zero/unknown quorum and zero vote totals are explicit. Explorer links require matching chain/deployment context. ETA uses operation.eta; queuedAt remains timeline-only.
- `proposalTimeline.ts:10–24`: Governor state controls milestone progression; no local-clock/ETA inference changes Queued into Executed. Canonical cancellation/defeat stay terminal, queue timestamp comes from queuedAt, including zero.
- `proposalTime.ts:2–8`: null/unsupported Date range use unknown; bounded canonical unsigned seconds convert safely and format UTC+7.
- `ProposalVoteHistory.tsx:10–32`: ten-row pagination, exact string block numbers, full voter/hash copy controls, raw vote weights, reason text and distinct fixture/loading/error/verified-empty states; Detail keys history by proposal/revision. Existing tests cover pagination, one wei and unknown history.

These are static code observations, not claims of runtime acceptance or approval of the whole PR.

## Verification and handoff limits

No tests, lint, typecheck, build or browser checks run, as instructed; parent owns the final integrated checks. LSP definition requests reported no installed TypeScript language server, so unavailable code intelligence was not treated as verification. No live chain, wallet signing, production/testnet, key/account changes or integration with PR62/70/73 was performed.

Parent notified of the exact documentation follow-through: `frontend/README.md:64` currently promises separate host-timezone date/time lines; update it to the shared bounded UTC+7 deadline contract (raw decimal remains in title), consistent with existing `:69–70`. README is parent-owned and untouched here.

No remaining concrete blocker found in this owned slice after the two minimal fixes. Genuine independent TV2 acceptance remains required for these new fixes and the overall executable PR; this report is not blanket APPROVE.
