# PR88 proof scheduling + deadline admission — TIMING_NO_GO

## Disposition

**B — CONSTRAINTS_NOT_FEASIBLE_WITH_CURRENT_ENVELOPE.** The bounded implementation is available for delta-only peer review, but owner-selected FUNDING2/2/2 still fails the currently proposed conservative timing envelope at later prefixes. Bootstrap has an independent history/pinned-state/inclusion gap. No provider/schedule/TTL/margin search or production GO is made.

PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/88 . Starting head `d2b3d3ae6802dc6c43fd9378ca78846d54217dc7`, same existing branch `feat/sc10-funding-latency-20261206`; base `58c179d369c1981b042305ba4b2742408510586f`. Remote/head/base and latest reviews/Issue20 were read before edits. TV1 F88 RESOLVED/APPROVE applies to d2b3d3ae; TV2 latest PR88 review remains COMMENTED/incomplete, separate from its accepted numerical/incoming accounting. This new scheduling/schema delta has no inherited approval. No applicable AGENTS.md or installed `.mjs` language server was available. No user/operating/installed checkout was overwritten; baseline was a disposable detached worktree with shared public npm dependencies only, not a new branch/PR.

[Design recorded before executor edits](DESIGN.md) · [bootstrap analysis and independent TV1 attribution](BOOTSTRAP.md) · [retained failed diagnostics](FAILURES.md). Helper is this PR88 source; deployment stays `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; app Dev is not replaced. No actual private journal/wallet/authority/RPC/sign/send/funding/bootstrap/deploy/installation/DB/merge/issue operation occurred.

## Implemented delta and invariants

- `scripts/sc10_case_execution.mjs`: bounded max4 **whole receipt-proof chains** only in the established-prefix second pass of funding main/tail and retained bootstrap proofs. Original first-pass history walk and ambiguous-tail classification remain serial. Every tx -> receipt -> canonical block/membership -> receipt reread -> K2 dependency stays serial within its identity. Inputs are cloned/frozen before await; workers never append/reorder returned prefix records. First failure stops queued proof jobs and drains complete started proof jobs before failure persistence/private capability. No retry/cache/batch/runtime tuning option.
- Explicit funding authority **V2** includes required `deadlineAdmission` format/thresholds; raw approved authority/journal hashes bind every value. Strict schema, positive bounded integer milliseconds, nonincreasing thresholds; actual remaining time must be strictly greater at claim/private/sign, after signed-identity persistence and immediately before dispatch after awaited gates. Actual expiry always applies. V1 stays an explicit legacy schema; no silent field widening. Fake thresholds are test data, not owner policy. Current wrapper remains V1 and NO_GO; no V2 producer/installation/operating policy is manufactured.
- If signing consumed the available reserve, the exact returned identity is retained before refusal; signed UNKNOWN_HOLD/no-resign/no-resend remains. Final factual canonical K2 observation after valid dispatch can still complete after expiry. Deadline admission does not abort/guarantee RPC or chain completion and does not cancel signed/broadcast transactions.
- TTL300/K2,2/2/2, bootstrap5/10/15/17, original fee/gas/reserve/cumulative accounting, source/profile/map/basis, signature/receipt/canonical/log/history/seal/fence assertions and serial writes/capabilities are unchanged. Ten preserved operational helper modules, F88 controller/tests and NO_GO policy are byte-identical to the starting approved baseline (`integrity.txt`). No bootstrap audit reader or pinned deployment module was changed.

## Source and trace root cause

Relevant starting-source symbols: [fundingCampaignProof](https://github.com/SE2026-21-1/dao-budget-simulator/blob/d2b3d3ae6802dc6c43fd9378ca78846d54217dc7/scripts/sc10_case_execution.mjs#L969-L1041), [receiptProof](https://github.com/SE2026-21-1/dao-budget-simulator/blob/d2b3d3ae6802dc6c43fd9378ca78846d54217dc7/scripts/sc10_case_execution.mjs#L176-L200), and [executeFundingSegment](https://github.com/SE2026-21-1/dao-budget-simulator/blob/d2b3d3ae6802dc6c43fd9378ca78846d54217dc7/scripts/sc10_case_execution.mjs#L1220-L1328). Exact line positions differ after this patch; symbol names and SOURCE.SHA256SUMS identify current tested bytes.

There are11 full fundingCampaignProof calls through the second/last dispatch: entry, two pre-private, four per each row. Final reconciliation is a twelfth after last dispatch. A successful receiptProof costs five awaited reads. At starting prefix p, repeated receipt proofs through last dispatch account for22p+4 chains, or20/240/460 reads at p0/2/4, before confirmation-helper/tail-absence observations. A later proof cannot reuse an earlier public preproof; persistence is an awaited boundary, not an authority refresh.

Retained prior prefix4 traces provide phase diagnostic bins (not new experiments): current starting-source mean106.48ms model has start->claim10.967s, claim->first-sign46.212s, first-sign->first-send23.639s, first-send->second-sign85.023s (includes injected60s), second-sign->last-send24.703s. They describe dependency time with zero modeled filesystem/HUMAN duration, not measured durable/signing bounds. Original serial58c is historical evidence, **not** this comparison's baseline.

## New same-input synthetic comparison

Command, Node24.15.0, exit0 (`comparison-command.txt`):

```sh
node docs/evidence/pr88-proof-deadlines/compare.mjs /tmp/pr88-timing-baseline /tmp/dao-pr88-fix /tmp/pr88-proof-comparison.json
```

Exactly six small virtual engine runs: baseline d2b3d3ae and candidate at p0/2/4, same synthetic fixture/history/latency assumptions, no public endpoint. Histories are produced by the real engine using public deterministic fake keys and memory stores, not fabricated legacy journals. Each pair asserts equal complete request multiset, retained-before history, final records and through-last counts; max outstanding<=4; two single sends with persisted identities. Raw signed transaction parameters are not retained. Source file hashes, stage/sign/send milestones and results are in `comparison.json`; candidate helperHead was still d2b3d3ae while the tested source was modified, so **content hashes**, not that precommit metadata alone, identify it.

| Original funding boundary | Logical calls through last dispatch (including2 sends), unchanged | Complete-run calls, unchanged | Baseline dependency waves | Candidate dependency waves |
|---|---:|---:|---:|---:|
| 0→2 | 1499 | 1633 | 652 | 652 |
| 2→4 | 1711 | 1872 | 918 | 843 |
| 4→6 | 2019 | 2208 | 1226 | 1061 |

Through-last readonly counts remain1497/1709/2017. These are not complete-run totals; older README wording conflated them and is preserved historically, not silently rewritten. Counts and critical path are different metrics.

The actual new virtual runs use every-call187.656344ms and injected first-row60s response delay. All engine-only last dispatches are before300s: baseline182.352/232.269/290.067s, candidate182.352/218.194/259.103s. This is a **virtual authority check with zero modeled HUMAN/fsync/KDF**, not operational TTL PASS. No frozen-clock counterfactual is used in this comparison.

Below adds the unchanged separately proposed **88s** allowances (30HUMAN +20private/sign/fsync +30safety +8poll). Mean/proxy rows are arithmetic projections from dependency waves, not additional engine runs or measured end-to-end distributions:

| Original boundary | Baseline mean106.48ms, s | Candidate mean, s | Baseline per-call187.66ms stress, s | Candidate stress, s | Baseline143.99ms proxy, s | Candidate proxy, s |
|---|---:|---:|---:|---:|---:|---:|
| 0→2 | 217.425 | 217.425 | 270.352 | 270.352 | 241.881 | 241.881 |
| 2→4 | 245.749 | 237.763 | 320.269 | **306.194** | 280.183 | 269.384 |
| 4→6 | 278.544 | 260.975 | 378.067 | **347.103** | 324.532 | **300.773** |

The implemented safe scope saves75/165 waves at p2/4, but still misses300s under stress at both, and narrowly misses at p4 under the proxy. Prefix0 gains nothing because the second-pass prefix before last dispatch contains at most one active confirmed record. Do not expand scheduling into ordinal classification or weaken proof/margins to hunt a model PASS.

## Bootstrap assessed separately

`canonicalHistory` plus final all-header recheck is2L+T RPCs for scanned blocks L and all transactions T, including unrelated receipts/logs. Confirmed H and tip pinned-state passes add substantial fixed-per-profile work; p10/pre-renounce/p12/final original source gates add additional full scans. Source-derived adapter cost at p>=5,N15 is519+4p+2L+T before those source gates. Safe windows/contract groups and missing regressions are specified in BOOTSTRAP.md, not silently implemented as a larger rewrite.

TV1's existing, attributed complete-bootstrap reconciliation observations are1818/1968/2568calls at0/10/50added nuisance transactions. Mining3blocks per nuisance tx confounds block/traffic growth; local wall4.588/5.368/5.089s is not a distribution or network bound. No experiment was rerun here. Under proposed12s blocks, three inclusion blocks+K2 per row, five-row last dispatch240s +88s allowances =328s before RPC. Bootstrap5/5/5/2 is not operationally established by funding optimization or its executor-only second-pass improvement.

## Verification commands and retained failures

Focused commands are source/tests of the changed behavior and its callers, not accepted contract/frontend/backend/deployment/full campaigns. Node24.15.0 was provisioned separately; `npm ci --ignore-scripts --no-audit --no-fund` installed public locked dependencies (initial host npm used Node22 and emitted an engine warning; verification itself uses pinned24). No production input overrides were added.

```sh
node --test --test-concurrency=1 tests/sc10-independent-reads.test.mjs tests/sc10-address-observation-order.test.mjs tests/sc10-funding-read-latency.test.mjs tests/sc10-prefix-proof-scheduling.test.mjs tests/sc10-deadline-admission.test.mjs tests/sc10-latency-measurement.test.mjs handoff/sc10-funding-222/dao-sc10-funding-222-public.test.mjs
node --test tests/sc10-bootstrap-continuation.test.mjs
node --test tests/sc10-case-execution.test.mjs
node --test tests/sc10-funding-continuation.test.mjs
```

New tests map directly to consumer-visible behavior: bounded reversed second-pass completion and ordered records; first-pass barrier; later missing/wrong/drifting receipts and reorg; fail-stop/drain before failure persistence; no new private/sign/send; exact threshold equality before claim/private/sign/after-sign/pre-dispatch; actual expiry after awaited RPC/persistence; signed identity/HOLD/no second sign; V2 raw evidence/cumulative accounting/seal roundtrip; late final factual K2. Bootstrap gets an explicit reverse-completion/barrier regression without changing audit readers. Existing tests retain prefix/accounting/seal/UNKNOWN semantics.

The first focused run was120/121PASS; an inherited real10ms receipt-timer-dependent model case failed at CONFIRMING. The unchanged isolated model case then passed1/1. First combined caller invocation was externally interrupted at60s, not PASS. An individual bootstrap file was14/15PASS; the failure was in unchanged legacy executeCaseStage FUNDING/CONFIRMING setup; its isolated unchanged case then passed1/1. All raw failures and bounded-timer diagnostic are retained with precise inference limits in FAILURES.md. No assertion or test timeout was adjusted. Final per-file caller results and automatic CI are separately reported, never used to overwrite failed invocations or added into duplicate test populations.

Individual inherited caller files subsequently completed: `tests/sc10-case-execution.test.mjs`41PASS/0FAIL/0SKIP, exit0 (`case-execution-final.txt`); `tests/sc10-funding-continuation.test.mjs`22PASS/0FAIL/0SKIP, exit0 (`funding-continuation-final.txt`). The bootstrap file's new barrier case passed in its14/15 invocation; the isolated failing inherited F85 setup case passed separately, not relabeled a single15/15 run.

The unchanged focused-file repeat was also120/121PASS, with a different CONFIRMING transient in the adapted ordering test; its isolated unchanged check passed1/1 (`failed-focused-repeat.txt`, `ordering-isolated.txt`). Do not claim either local invocation was121/121. All30 new scheduling/deadline cases passed in both invocations; bootstrap's additional new barrier case passed in its file run. F88 focused prompt/broker checks10PASS and installation15PASS, both exit0 (`f88-final.txt`, `installation-final.txt`), on byte-identical controller/test sources. Local and CI populations overlap and are not summed.

Syntax checks on executor/new and changed tests/comparison driver, launcher syntax, whitespace, packet9/9, F88 evidence9/9 and historical latency evidence17/17 were PASS/exit0 (`integrity.txt`). SOURCE.SHA256SUMS binds final code/caller/packet/documentation bytes; SHA256SUMS binds new evidence excluding itself and generated integrity verification output. The final containing commits bind their exact content. Automatic CI post-push needs its own event/associated-head/actual-checkout provenance; it is not preclaimed here.

## Remaining decisions / limits / handoff draft

**Measured:** no new live-chain/private timing. New measurements are only small virtual fake-engine runs and local focused tests. Reused public latency and TV1 local persistence/full-lifecycle/history experiments keep their original source and attribution.

**Modeled:** fixed per-call latency, first-row60s awaited-response delay,12s block/inclusion scenarios, zero memory-store durations, separately added88s allowances. Per-call empirical p95 is not an end-to-end bound. The20s private/fsync allowance is not established; no target-equivalent fake-keystore/KDF/fsync measurement is claimed. Honest same-UID Linux/fsync/rename remains a trust model, not power-loss/antirollback/complete-memory-erasure proof. A dispatched transaction may outlive expiry and UNKNOWN/unsealed/HOLD remains possible.

**Next:** independent review of this new helper/schema/scheduling delta; owner/peers' whole-path operating envelope and measured target-like private/durability bounds; explicit bootstrap proof/transport/admission feasibility before any schedule decision. No repeat accepted allocation/custody/backup request, no actual grant, installation or operational command. Keep TIMING_NO_GO; no new branch/schedule/provider/TTL to search for PASS.

Draft for dung0611 (not sent): “TV1/TV2 vui lòng review chỉ delta PR88 mới: bounded confirmed-prefix second pass với barrier/stop+drain; funding authority V2 deadline admission tại claim/private/sign/post-sign/pre-dispatch; source-bound fake timing comparison và bootstrap gap. F88 đã được TV1 nhận tại d2b3d3ae, accepted numerical/accounting và PR nền không mở lại. Kết luận B theo proposed envelope, TIMING_NO_GO giữ nguyên; đây không là spending/installation/merge authority.”
