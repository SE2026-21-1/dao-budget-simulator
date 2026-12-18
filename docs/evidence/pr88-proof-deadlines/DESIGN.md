# PR88 proof scheduling and deadline admission design

## Provenance and authority

Design recorded before executor edits. Starting PR88 HEAD `d2b3d3ae6802dc6c43fd9378ca78846d54217dc7`, branch `feat/sc10-funding-latency-20261206`, base `58c179d369c1981b042305ba4b2742408510586f`. Clean dedicated checkout, no applicable AGENTS.md. GitHub latest review: TV1 formally approved F88 remediation on exact starting HEAD; TV2 latest PR88 disposition is COMMENTED / not independently verified, not APPROVE. Issue20 separately records accepted allocation/incoming accounting and owner-selected FUNDING2/2/2. Those are not timing/spending grants. Historical F88 evidence is not rewritten to change its then-current review status.

Helper source is this PR88 tree; deployment source remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`. App Dev tree, frontend/backend and installed/operating helper are not replaced. TIMING_NO_GO stays. No wallet/private store/live authority/RPC/actual sign/send or accepted campaign is used.

## Root causes / distinct clocks

`fundingCampaignProof` rebuilds the full retained history at each fresh engine gate. It validates every sealed entry and first-observes each record in ordinal order; it then re-observes the entire established prefix. Each receipt proof is transaction -> receipt -> canonical block membership -> identical receipt reread -> current K2 height. Prefix2/4 therefore add two receipt proof passes plus per-grant anchors, repeatedly across preclaim, post-persistence, pre-private, pre-sign and post-sign/pre-send gates. Actor/CREATE independent reads already use max4 by address; they are not the only critical path.

Existing retained models, not new measurements, use proposed 30s HUMAN +20s private/sign/fsync +30s safety +8s polling. None establishes a target-host upper bound, especially six bootstrap KDFs. Empirical per-call p95 is only a stress assumption, not end-to-end p95.

Authority expires at its original absolute createdAt/expiresAt (at most300s). Transport singleton timeout bounds an individual awaited attempt, not the whole gate. Receipt timeout/polling bounds observation, not transaction cancellation. K2 requires two observed descendants and offers no wall-clock inclusion guarantee. Final factual receipt/proof completion may follow expiry only after all actual dispatches were valid; no new sign/send follows expiry.

## Dependency / ordering contract

| Work | Decision | Reason / barrier |
|---|---|---|
| Retained claims/journals/attempts/seals and first receipt classification | Keep ordinal and record serial | Prefix growth and UNKNOWN/PENDING/tail classification depend on predecessor; never flatten history |
| Within each receipt proof | Keep tx -> receipt -> header membership -> receipt reread -> K2 serial | Preserve existing temporal validation and every RPC/assertion |
| Established confirmed-prefix re-observation | Fixed max4 whole receipt-proof workers; original ordered prefix retained | Each immutable expected signed identity is independently revalidated; do not mutate prefix while workers run |
| First pass -> whole-prefix re-observation | Strict await barrier | No re-observation starts until all first-pass history classification and active-prefix shape checks finish |
| Failure in re-observation | Stop queued proof jobs; drain started proof jobs before throw | No durable failure persistence or private callback while RPC proof work remains in flight |
| Actor/CREATE reads | Keep existing max4 address groups | Preserve same-address method/latest/pending order; no caching/retry/batch |
| Funding tail proof | Same bounded re-observation only for its already-classified confirmed prefix | Ambiguous tail remains serial/classified; never enters workers as confirmed |
| Bootstrap executor prefix re-observation | Same established-prefix helper after original first-pass barrier | Does not change canonicalHistory, pinned-state audit, bootstrap boundaries or source gates |
| Bootstrap canonicalHistory and pinned-state reads | Assess separately; no audit-reader rewrite in this round | Parent-chain, global log coordinates, unrelated receipts, state replay and pinned e17 source audit require their own phase-aware design |
| Writes and capabilities | Entirely serial | Claim -> actual attempt+journal -> post-persist fresh gate -> private; unsigned intent -> sign; signed identity -> post-sign fresh gate -> single send |

The worker helper snapshots and freezes proof jobs synchronously before its first await. At most4 jobs are started. Whole proof jobs already started are drained (including their internal dependent RPCs); no new queued proof job starts after first failure. Workers never append/reorder the serially constructed prefix; all K2 checks finish before accounting/actor/final-anchor work. No RPC observations are cached and no scheduling flag is introduced.

## Deadline contract (not an operating policy)

Add explicit `dao-budget-sc10-funding-segment-authority-v2` with required exact `deadlineAdmission` object: format `dao-budget-sc10-deadline-admission-v1`, integer milliseconds `beforeClaimMs`, `beforePrivateMs`, `beforeSignMs`, `beforeDispatchMs`. All strictly positive, <=300000, monotonically nonincreasing in that order. They are bound by the already-approved exact raw authority digest and journal raw bytes, not CLI/environment overrides. No production numerical value is selected here. V1 schema/semantics remain explicit legacy acceptance; no silent extra fields or conversion.

Admission first checks actual expiry/future time, then requires remaining time strictly greater than the selected threshold. Check immediately before claim, after all awaited work immediately before private load, after intent/persisted fresh gate/estimate immediately before sign, after signed identity persistence and fresh gate, and finally after awaited submission gate/estimate immediately before dispatch. If time is insufficient after signing, retain SIGNED hash/identity and failure/HOLD; no re-sign/resend. Never reject a returned signature before its identity can be retained merely to claim no-sign. Observing submitted receipts and final factual proof does not acquire a new margin window.

The current wrapper/producer stays V1 and NO_GO before ACK/grant/private input; no V2 producer or accepted installation/policy is manufactured. V2 is an explicit engine/CLI intake contract for independent review and fake fixtures, not a runnable production recommendation. Bootstrap deadline schema/admission remains a documented separate gap; no automatic cross-stage policy inheritance.

## Planned files and invariants

Implementation scope note: the directly affected existing `tests/sc10-bootstrap-continuation.test.mjs` also receives a single bootstrap second-pass barrier/reverse-completion regression, using its existing synthetic campaign fixture. No bootstrap audit-reader or source module change is needed.

- `scripts/sc10_case_execution.mjs`: internal bounded confirmed-prefix helper; use only existing second-pass loops (funding main/tail and bootstrap campaign); explicit funding V2 validation/admission. No return-format changes.
- `tests/sc10-prefix-proof-scheduling.test.mjs`: reversed completion/ordered output, barrier, later drift/reorg, fail-stop/drain before persistence and zero new private/sign/send.
- `tests/sc10-deadline-admission.test.mjs`: exact V1/V2 schemas, invalid policy, actual expiry during awaits/persistence, insufficient thresholds at each boundary, signed-HOLD/no resend and raw bundle roundtrip.
- `tests/sc10-funding-read-latency.test.mjs`: adjust only an existing assertion if it incorrectly requires serial second-pass interleaving; preserve all per-identity order checks/observations.
- `.github/workflows/sc10-funding-latency.yml`: include new directly affected regression files and paths.
- Evidence here: design, source-bound same-input baseline/candidate model, bootstrap analysis, raw commands/results/failures and checksums. No historical evidence edits. Update user-facing continuation documentation/packet checksums only if its documented contract changes.

Keep TTL300/K2, six funding/global nonces/2/2/2, bootstrap5/10/15/17, fee/gas/reserve/cumulative caps, exact source/profile/map/basis, canonical identity/signature/log/receipt/stability checks, claim/history/seal/fixed actor fences, intent-before-sign and identity-before-send, honest signed/UNKNOWN/pending/unsealed HOLD, one-send/no-successor. No deployment module changes.

## Acceptance mapping / stopping rule

| Changed behavior | Inherited checks | New regression |
|---|---|---|
| Bounded second-pass scheduling | funding continuation, bootstrap continuation, case execution, read pool/address order and public producer callers | reverse completion, exact per-hash sequence, global barrier, later drift/reorg, drain before failure persistence |
| Deadline V2 intake/admission | existing expiry/durable/private/signed-tail/accounting/seal/bundle tests | malformed/mutated schema, exact margin boundary, awaited RPC/persistence expiry, no private/sign/send, persisted signed-HOLD/no second sign |
| Unchanged wrapper/secret boundary | F88 source/checksum binding; Python suite if packet/controller changes | no new secret path |
| Timing comparison | existing virtual scheduler/measurement regression | identical synthetic inputs/history and latency assumptions at every funding boundary; equal logical observations, reduced dependency critical path; frozen counterfactual never TTL PASS |
| Bootstrap audit unchanged | existing bootstrap reader tests/source review | no new history-reader assertions needed unless audit source changes; document full range/traffic scaling and pinned-state gap |

Run focused files of changed code and actual callers, not contract/frontend/backend/deployment/full campaigns. Compare only prefix0/2/4 with a small retained-scenario subset, no full54-case benchmark. Preserve failed diagnostics; no lowering assertions, increasing timeouts or margin hunting. Stop after this bounded implementation and comparison: A IMPLEMENTATION_READY_FOR_PEER_REVIEW only for proven changed behavior, or B CONSTRAINTS_NOT_FEASIBLE_WITH_CURRENT_ENVELOPE if unchanged schedules/proof/overhead still exceed the 300s envelope. Either retains TIMING_NO_GO until independent review and separate operational decisions. No new branch/schedule/provider/TTL search.
