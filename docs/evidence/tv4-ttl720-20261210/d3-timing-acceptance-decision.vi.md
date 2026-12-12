# D3 — timing accounting và TV4 final decision disposition

Ngày accounting/disposition: 12/12/2026. **BLOCKED_BY_MULTIPLE_GATES / TIMING_NO_GO.** Existing accounting is public-evidence/ offline arithmetic, not source review, timing-policy activation or operational authority. §4.1 adds explicitly independent host/disposable-IO/public-read-only-RPC measurements requested on12/12; they are not SC10/V7 benchmarks, application qualification or current installation verification. No V7 code, wallets, private history or retained store was read/executed; no installation/runtime configuration changed.

**TV4_DECISION_RECORDED — 12/12/2026.** §7 records TV4's product-requirement disposition, not group approval or operational acceptance. **INDEPENDENT_REVIEW_ACCEPTED** applies only within the documented scope: [TV1 accounting ACCEPT](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7645581585) and [TV2 D3 A/C CONDITIONAL ACCEPT, B/D DEFER](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7647257176); their qualifications are not changed by TV4. **GROUP_APPROVAL_PENDING / TECHNICAL_GATE_BLOCKED / OPERATIONAL_HOLD.** No repeated audit, measurement, implementation or request to re-review unchanged accounting/evidence accompanies this disposition.

## 1. Immutable evidence và version attribution

- **H — V6 events/U/all-prefix:** [280706b9, shared-deadline-candidate-all-prefix.json](https://github.com/SE2026-21-1/dao-budget-simulator/blob/280706b9e23259a920cdf9988f68d5847545bd3b/docs/evidence/tv4-ttl720-20261210/shared-deadline-candidate-all-prefix.json), attributed code `6352c3f992e61968061d500ec6181c87dcc371e0`.
- **U — prior nonoverlap inputs:** [280706b9, ttl720-nonoverlap-envelope-current.json](https://github.com/SE2026-21-1/dao-budget-simulator/blob/280706b9e23259a920cdf9988f68d5847545bd3b/docs/evidence/tv4-ttl720-20261210/ttl720-nonoverlap-envelope-current.json). Despite its filename, its remainder rows are the earlier horizon/U revision, not final V6.
- **C — separate execute-CLI common observation:** [280706b9, shared-deadline-engine-cli-common-cost.json](https://github.com/SE2026-21-1/dao-budget-simulator/blob/280706b9e23259a920cdf9988f68d5847545bd3b/docs/evidence/tv4-ttl720-20261210/shared-deadline-engine-cli-common-cost.json).
- **O — earlier operational observations:** [45256a30, current-operational-envelope.vi.md](https://github.com/SE2026-21-1/dao-budget-simulator/blob/45256a30b30477ca9be798ba20fd25c0668f41d0/docs/evidence/tv4-ttl720-20261210/current-operational-envelope.vi.md).
- **K — accepted single-deployer observation:** [280706b9, real-newcase-deployer-kdf-measurement.json](https://github.com/SE2026-21-1/dao-budget-simulator/blob/280706b9e23259a920cdf9988f68d5847545bd3b/docs/evidence/tv4-ttl720-20261210/real-newcase-deployer-kdf-measurement.json).
- **L — historical public read latency:** [6352c3f, sepolia-readonly.json](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6352c3f992e61968061d500ec6181c87dcc371e0/docs/evidence/tv4-timing-resolution-20261209/sepolia-readonly.json); selected mean/p95 quantum also appears in adjacent guarded-observed-mean/p95 reports.
- **A — architecture snapshot:** [6352c3f, shared-deadline-architecture-candidate.md](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6352c3f992e61968061d500ec6181c87dcc371e0/docs/evidence/tv4-ttl720-20261210/shared-deadline-architecture-candidate.md). This file exists at the PR95 code revision, **not** at the operations revision280706b9. Its U23.004702s statement is historical and superseded for current accounting by H/C.
- **Independent dispositions:** [TV1 PR95 review6294068970](https://github.com/SE2026-21-1/dao-budget-simulator/pull/95#pullrequestreview-6294068970), [TV2 review6298207150](https://github.com/SE2026-21-1/dao-budget-simulator/pull/95#pullrequestreview-6298207150).
- **Later deadline blocker:** [F97-TV4-01](https://github.com/SE2026-21-1/dao-budget-simulator/pull/97#issuecomment-7625662952), [TV2 intake7643049440](https://github.com/SE2026-21-1/dao-budget-simulator/pull/97#issuecomment-7643049440), [TV1 intake7643454726](https://github.com/SE2026-21-1/dao-budget-simulator/pull/97#issuecomment-7643454726).

### Corrections, not reopened source findings

1. The older architecture/raw-reserve documents and TV1's historical calculation use U23.004702s. TV2 explicitly acknowledges C's additional4.273084s and the current U27.277786s. The larger older slack is **not** current slack. This addresses the published unnumbered TV2 P3 documentation-freshness request; reviewer acceptance is still theirs.
2. Repair the operations document's architecture attribution to A's actual immutable commit and distinguish U from H. Do not silently edit original observations/JSON or label a missing same-revision file verified.
3. Precisely name H as an **authority-lifetime admission horizon**, not measured execution duration, final receipt/seal completion, or a statistically established whole-path p95. This clarifies the endpoint without changing the model.

## 2. Verified arithmetic and all-prefix envelope

|Parameter|Verified value / status|Source|
|---|---|---|
|Candidate TTL|720s; inactive candidate, not activation|H, PR95 reviews|
|Worst conditional admission horizon|611.037705720s, prefix4→6, **second-sign gate**|H events; offline recomputation|
|Identified U|27.27778640899487s, observed/planning mixture|U components + C; H total|
|Identified total|638.31549212899487s|Offline sum, not measured runtime|
|Remainder before R/margin|81.68450787100513s|720 minus identified total|
|Residual R|UNKNOWN; all H qualifiedOperationalSlackMs remain null|H/U|

Extra digits express reproducible accounting, not timing confidence. Rounded to six decimals, the user baseline638.315492s and81.684508s is correct. Decimal recomputation differs from serialized binary-float row fields only at roundoff level; no material arithmetic defect was found.

For each published capability event, use:

`event horizon(ms) = 30000 HUMAN + loader(20000 except private gate) + rpcWaves × q + durableCalls × 3000 + signatures × 1000 + interRowWaits × 68000 + max(minimumFloorMs, remainingPathMs)`.

Take the maximum with the published entry requirement `30000 + 400000 = 430000ms`. The floor is a remaining-time requirement, not another elapsed task. HUMAN30/loader20, next-sign120/dispatch30, correction24 and raw remaining-path admission are unchanged.

|Start→end|Mean-quantum H(s)|P95-quantum H(s)|Slack margin30 before R(s)|Slack margin60 before R(s)|P95 limiting gate|
|---|---:|---:|---:|---:|---|
|0→2|430.000000|485.926769|176.795444|146.795444|second sign|
|1→2|430.000000|430.000000|232.722214|202.722214|entry|
|2→4|467.933206|545.630165|117.092049|87.092049|second sign|
|3→4|430.000000|445.731035|216.991178|186.991178|private|
|4→6|513.916507|611.037706|51.684508|21.684508|second sign|
|5→6|435.154397|471.970107|190.752107|160.752107|private|

Every slack still subtracts R. Odd starts are verified partial suffixes, not permission for automatic resume. There is no6→8 implementation row. The final V6 proof wave adds0.380276402s at the worst gate over the previous610.657429318s scenario; C adds4.273084010998s to U. Thus old56.337868/26.337868s remainders shrink by4.653360412998s, not a changed safety floor.

### What the worst horizon actually contains

At prefix4→6 second sign: `860 × 0.380276402 + 30 + 20 + 15 × 3 + 1 + 68 + 120 = 611.037705720s`. The15 durable calls already include the eight pre-sign calls/24s correction. Neither another24s nor another120s belongs in U/R.

The modeled final-dispatch elapsed is577.853538924s; adding its30s reserve gives607.853538924s, below the second-sign horizon. **Do not append another68s to611.037706s** and call that completion: it is a maximum of elapsed-plus-reserve gates, not a last-dispatch timestamp. Final receipt/canonical/K2/history/seal/drain needs a dependency allocation against already reserved intervals before any completion-by-expiry claim.

### Conditional sensitivity, not a tail bound

L contains43 public read-only request observations: mean267.344775930ms, selected empirical p95380.276402ms, observed maximum527.786134ms. Using a per-request statistic as a uniform dependency-wave quantum does not establish a wave-maximum or whole-path percentile, especially with parallel/correlated latency.

From the same counters, prefix4→6's limiting gate switches from second-sign to final-dispatch at q396.039604ms. With **R=0 only as a sensitivity assumption**, the global positive-slack q thresholds are431.941821ms for margin30 and403.693233ms for margin60; unknown positive residual cost lowers those thresholds. These are algebraic break-even points, not new policy or acceptable latency bounds.

If every wave is assigned the one observed maximum, the stress admission horizon becomes764.508874s, already above720s before U/margin. This deliberately uniform stress is **not** an observed joint path, probability estimate, worst-case bound, or assumption that every request is cold. It shows why positive p95-quantum slack does not qualify a safety margin. Cold/warm, wave maxima, correlation and inclusion tails remain uncharacterized by those43 samples.

## 3. Accounting ledger: observations versus allowances

Sources H/U/C/O/K/L/A are the immutable items above. “Accepted” below means published measurement/model scope, not operational acceptance.

|Component|Published value/type|Scope/evidence|Charged where|Uncertainty / reviewer disposition|
|---|---|---|---|---|
|HUMAN|30s planning; rehearsal27.621405s observed|Exact-review rehearsal, O|H; not U again|Not a guaranteed response bound; excess/fail-stop risk unresolved|
|Loader/password/KDF|20s planning; loader5.492376965s, password5.277102458s, KDF0.190020822s observed|One NEW-deployer unlock-only, K; no repeat|Password/KDF nested in loader inside H|Accepted single observation, not nine-wallet/production tail; residual25.253685ms is a subtraction, not a new phase|
|Static selection/readiness|S6.572813979s; diagnostic pre-child readiness14.389539656s|K/O|Selection before window; neither automatically added to U/R|No fresh-authority extension or automatic HUMAN deduction; diagnostic readiness needs phase mapping before reuse|
|Durable APIs|3s/API planning; first-sign8calls=24s; second-sign15calls=45s; final-dispatch18calls=54s|H; same-FS disposable max113.678ms in O|H already charges every modeled call|Observed store tail is not production upper bound; do not replace3s with sample maximum|
|Signing|1s/sign planning|H/U; no real-sign benchmark|H|Native work/drain beyond allowance unquantified; no new benchmark requested|
|RPC waves|Mean/p95 inputs above;43 observed calls|L, H counters|H; R only deviation/unmodeled work|No whole-session percentile/guaranteed bound established|
|Inter-row inclusion/K2/poll|68s planning per inter-row wait|H/U|H; zero inter-row wait for one-row suffixes|Not final-row completion; inclusion/reorg delays unbounded by this scenario|
|Postgrant composite|16.988485647s observed|f3c80 inactive/check-only composite, U|U once|Not positive real authority/proof parsing, not final installed environment; nested child validator counted once|
|Separate execute-CLI common|4.273084011s observed|6352 public common/source/artifact/helper check, C|U once, formerly omitted into R|Includes that invocation's startup/cleanup; not all controller/cleanup phases|
|Publication|0.016216751s observed total|Four disposable65,633-byte non-authority files, U|U once|Same device does not establish variable packet/config/fsync tail equivalence|
|History read + claim|3s +3s selected planning allowances|U|U6s; not pre-sign24s again|Observed21.533/79.951ms elsewhere are not bounds; excess remains unknown|
|Configured timeouts|RPC15s/request; hidden input20s; legacy receipt300s then K2300s|U/A/reviews|Parameters, not extra serial cost|V6 shares original expiry; logical scheduling/abort is not physical termination or safe resend proof|

U uses whole composite16.988485647s, not whole composite plus its four nested components16.988332027s. The0.153620ms wrapper difference is already counted. `U = 16.988485646998015 + 0.01621675099886488 + 3 + 3 + 4.273084010997991` seconds. The20s hidden-password timeout does **not** establish a20s total-loader bound: initialization/KDF/disposal and scheduling are separate from prompt waiting, though already nested in observed loader time.

## 4. Residual R: precise missing evidence and endpoint separation

R is not one measured constant or a sum of independent percentile tails. This ledger assigns each excess to one class; a future observation must declare start/end, authority-window position, invocation identity and nested/exclusive relation before being charged. Do not net unknown tails against favorable observations.

|R class / meaning|Data already available|Required source / provider|Acquisition method and conditions|Evaluation criterion|Actual feasibility / STOP boundary|
|---|---|---|---|---|---|
|R1 variable payload parsing/presentation not covered by check-only substitution|U check-only composite; no positive-payload phase trace|Public sanitized phase-boundary trace and payload size/shape for intended reviewed source; permitted maintainer, allocation review by TV2|Only after permitted scope and representative public inputs exist: attributable exclusive phase intervals with invocation/nesting/window labels; no wallet/payload secrets|Every omitted interval assigned once, nested work excluded; match actual intended input class and source|Not collectible here: required route is STOPPED and no admissible intended-route trace supplied. Generic parsing speed would not fill the coverage gap. A permitted-source trace with acknowledged provider would change feasibility.|
|R2 startup/controller/cleanup/abort and environment representativity|C4.273084011s already in U; new independent CPU/scheduling/resource observations below|Exact final helper/controller/toolchain and intended environment trace from permitted maintainer; TV1/TV2 source/equivalence acceptance|Independent host work-unit and sleep overshoot measured now. Actual process/phase/exclusive cleanup intervals require permitted intended-source observation, not surrogate engine startup|Separate measured common invocation from other intervals; document installation/runtime/load equivalence and physical completion, not logical timer alone|Host baseline acquired; actual controller/startup/abort attribution NOT acquired because V7/source route remains STOPPED. No surrogate completion or bound is inferred.|
|R3 variable publication/config filesystem work outside sampled fixed writes|U four fixed-size disposable writes; new4KiB/64KiB create→file-fsync→rename→directory-fsync samples below|Nonsecret intended file-size/count/permission/FS/mount workload metadata, acknowledged storage/environment owner; no private ledger content|Disposable-only size/count matrix on an independently verified equivalent device/FS/runtime; sample whole interval and keep cleanup separate|Match workload and store identity/permissions; avoid overlap with R4/R5; observations are not durability upper bounds|Generic local samples acquired; temp/output device IDs match, production equivalence explicitly false. Missing intended size distribution and store-equivalence evidence prevent mapping samples into R.|
|R4 history read/claim excess above existing3s+3s allowance|Old bounded observations and planning allowance; no representative history-size distribution|Sanitized public history-size/file-count/claim-workload description and permitted reader timing; store owner, TV2 classification|Only on disposable public fixtures or separately permitted source/store, with cache condition, sizes, exclusive history/claim intervals and failure outcomes identified|Charge only excess/unmodeled work, not whole3s+3s again; match actual history/claim workload|No known representative public workload/trace supplied; private retained stores are not opened and STOPPED reader is not run. Need admissible workload plus permitted reader scope/provider.|
|R5 durable-write excess/correlated scheduling beyond modeled3s/API|H already charges8/15/18calls; new generic fsync samples and PSI/VM deltas below|Intended durable API phase distribution and equivalent disposable store under declared load; durability maintainer/risk owners|Generic fsync sampled now, no stress/load injection. Intended API tail study only in permitted independent scope with write identity and correlated load captured|Do not replace3s by observed max; do not add full generic IO or scheduling again. A finite physical bound cannot be established by these samples|Partial environmental evidence acquired; actual API/store/tail equivalence absent. Larger samples alone cannot prove a deterministic OS/fsync bound; risk acceptance remains separate.|
|R6 HUMAN/loader/sign excess above30/20/1s allowances|Accepted one-deployer KDF nested in loader; completed HUMAN rehearsal retained|Already accepted data remain valid; any future relevant phase excess needs permitted maintainer/operator evidence, not another wallet request|No new interaction, KDF or signing benchmark. Distinguish prompt wait, full loader, native disposal and HUMAN delays; no fixed-response assumption|No double-count nested KDF/password; no finite human-response guarantee from an observation; fail-stop/outcome acceptance remains necessary|No repeated wallet/HUMAN measurement authorized or requested. Actual signing/loader route is STOPPED; existing sample cannot establish tails. Future permitted evidence and product risk criteria, not repetition by default, would change assessment.|
|R7 RPC wave/cold-warm/correlation/abort excess versus modeled q|Historical43calls plus30new public read-only calls:6cold/24reused, no errors, distributions below|Public endpoint provenance exists; actual dependency-wave/abort trace and transport/environment equivalence need permitted maintainer/transport reviewer|Fixed eth_chainId/eth_blockNumber requests, TLS verified, serial/no retries, two-second socket timeout and25s between-attempt experiment deadline; no execution path imported|Record failures and cold/reused conditions; connection setup is nested. These methods/client/serial samples do not establish wave maxima, actual retry/abort behavior or whole-path p95|Independent network/RPC data acquired. Actual wave/cancellation/physical drain remains unavailable without permitted intended-source trace. No retry/backoff budget invented.|
|R8 inclusion/K2/canonical/reorg deviation beyond68s inter-row allowance|Existing model and public point observations; new blockNumber samples are read latency only|Actual independently admissible receipt/canonical/finality observation trace for relevant workload; chain/evidence and risk owners|Only admissible preexisting public traces or separately permitted read-only observation of identified public transactions, never creation/signing of a transaction for this experiment|Separate RPC time into R7; no transfer of unrelated transaction inclusion to intended-route guarantee. Future block inclusion/finality has no deterministic bound from samples|No new relevant public receipt trace/identity supplied and no live execution allowed. Reading current heights cannot produce the missing causal inclusion evidence. An admissible public trace could improve empirical coverage, not guarantee completion.|
|Completion/recovery tail — separate endpoint, not a blanket extra R cost|H is admission horizon; final receipt/K2/history/seal/drain not allocated as a completion ledger|Group acceptance of proposed Safe-to-attempt/incomplete-outcome requirements, plus permitted intended-route finalization allocation/provider|No new path design or test here; later accepted evidence must map final intervals against already reserved time before claiming additional cost|No extra whole68s/floor appended; incomplete is not success, timer cancellation is not physical termination; no F97/continuity waiver|Blocked by group/outcome acceptance and STOPPED source. Environmental samples cannot close this endpoint/correctness gap.|

OS suspension/kernel IO/GC/native blocking/power-loss can affect several classes. Do not add a full “scheduling tail” to each class and again globally; a coverage ledger must identify the actual interval. No finite physical bound follows from benchmarks or configured logical timeouts. R relevant before capability admission and post-capability drain/reconciliation exposure must not be silently conflated.

### 4.1 New independent environmental evidence — 12/12/2026

**Measured once, exit0:** [raw samples and conditions](independent-system-observations-20261212.json), reproducible [bounded collector](independent-system-observations.py). SHA256 raw `a5f30022ecdd55abce6d9fe2db43f02c3208ea1227104423c1749a8e23984932`; collector `6e6367fb7f91ee0521647c6644f139bd344b38d1ecb308a2a27ee380e13f0c9a`. UTC09:07:17.593524–09:07:22.070128, measured monotonic window4.473423s, Python3.12.3/Linux7.0.0-44-generic/4logicalCPUs. Same host as this repository, not a verified production installation. No SC10 module, authority, wallet, retained store or controller was imported/read/executed.

|Independent work / interval|n|Mean ms|Median ms|p95 ms|p99 ms|Max ms|
|---|---:|---:|---:|---:|---:|---:|
|CPU work-unit: SHA256 fixed1MiB zeros|16|7.541579|7.800833|8.662876|8.662876|8.662876|
|Scheduling overshoot beyond requested5ms sleep|100|0.167391|0.090096|0.201007|1.868730|3.123371|
|Disposable4KiB persistence interval|8|3.155590|2.958786|4.809417|4.809417|4.809417|
|Disposable64KiB persistence interval|8|3.838438|3.246796|7.889464|7.889464|7.889464|
|Cold DNS/TCP/TLS setup — nested in next row|6|82.036238|74.882196|124.098418|124.098418|124.098418|
|Cold complete public RPC call including setup|6|211.780985|211.214483|252.990358|252.990358|252.990358|
|Reused-connection complete public RPC call|24|98.648364|96.102615|116.909436|131.209338|131.209338|

Endpoint `https://ethereum-sepolia-rpc.publicnode.com` is the already published L endpoint.30serial read-only calls alternate eth_chainId/eth_blockNumber; chainId samples equal11155111;30OK/0ERROR, no retry. This is network/request timing, not a funding packet, account reconciliation, receipt/canonical/K2 or production transport test. Cold setup is contained in cold elapsed; do not add them. Two-second socket timeouts and the25s deadline checked between attempts are configured safeguards, **not** a whole-call DNS/kernel/termination bound.

Temporary directory0700/files0600 were newly created and deleted;16persistence intervals include create/chmod/write/file-fsync/close/rename/directory-fsync, excluding unlink cleanup.4KiB/64KiB are declared generic sizes, not observed production packet sizes. Temp and evidence-output st_dev=2054; no production mount/ledger identity was read or verified. No cache flush, stress, swap change or load isolation was performed.

Resource raw before/after and30intermediate snapshots are retained: aggregate CPU busy54.355401%, IO-wait3.077816%; MemAvailable1,551,164→1,589,488KiB; swap-used8,650,772→8,650,644KiB. VM deltas: swap-in30pages, swap-out0, major-fault24, pgpgin168/pgpgout1944KiB, oom_kill counterΔ0 **only during this interval**. CPU PSI some avg10 rose7.18→10.02; IO some3.84→4.04/full2.48→2.32; memory PSI totals unchanged. Background contention/page faults were present; this short sample proves neither stable capacity nor long-term absence of OOM/stalls. No additional heavy workload was launched.

All quantiles use nearest rank and successes only; errors remain explicit in raw records. At n6/8/16/24, p95/p99 often equal the observed maximum; those are descriptive, not statistically qualified tails or bounds. No numeric total R is derived, no old q/U/H is replaced, and no new benchmark is added again to already charged CPU/RPC/IO/HUMAN allowances. Data acquisition for generic environment/cold-warm request behavior is **DONE**; application phase coverage, representativity, correlated tails and safe incomplete-outcome acceptance remain distinct requirements.


## 5. Root-cause and acceptance matrix

These A–H categories follow the D3 request; they are not new finding IDs or a count of every subtest.

|Root cause|Before → D3 result|Acceptance status|Required action / owner|
|---|---|---|---|
|A Accounting inconsistency/attribution|Stale U/current filename and missing same-revision architecture reference → corrected version map, arithmetic, event endpoint and immutable links; earlier operations summary explicitly superseded|TV4 D3-A ACCEPT scoped accounting; TV1 ACCEPT and TV2 CONDITIONAL ACCEPT in published scopes, not completed-path certification|No repeat accounting review; retain reviewer qualifications and historical evidence|
|B Missing measurements/coverage|Positive payload/controller/environment and residual phase coverage missing → exact R ledger identified, no invented numbers|UNKNOWN|Authorized maintainers supply scoped public phase coverage; no new operation granted here|
|C Unresolved uncertainty|Conditional q/planning mixed with physical/network tails → explicitly separated; R and completion tail still unknown|UNKNOWN|Risk owners choose an admissible bounded-capability risk model or reject readiness; samples cannot prove finite OS/inclusion bound|
|D Margin decision|30/60 conditional arithmetic retained; TV4 selects qualification policy, not a numeric margin|D3-B RECORDED; both30/60 remain UNQUALIFIED|Group/risk owners must approve qualification and residual/exposure criteria before operation; no unknown=zero or p95=bound|
|E Deadline correctness|F97-TV4-01 OPEN/ACTIVATION_BLOCKER at published7e2; no accepted final remediation|FAIL for affected activation route; D3 implementation/test NOT_RUN|Official permitted continuation + implementer; independent exact-source lifetime regression/finding disposition; no V7 work here|
|F Independent review|TV1/TV2 scoped D3 accounting/governance assessments received; final route/V7 and operational risk remain unaccepted|INDEPENDENT_REVIEW_ACCEPTED within cited scope only; final-source acceptance blocked|Do not repeat assessed evidence; later permitted final-source acceptance remains separate|
|G Group policy/scope decision|TV4 selects Safe-to-attempt as proposed product-requirement direction; no720s completion guarantee|TV4_DECISION_RECORDED / GROUP_APPROVAL_PENDING|Group approval and independently accepted definition of incomplete outcomes required; no outcome mislabeled success or waiver of F97/continuity|
|H Operational authorization/equivalence|Only prepared/inactive compatibility published, no final active verification/activation authority|NOT AUTHORIZED / NOT VERIFIED|Exact reviewed installation/environment verification and separate later grants; no activation/execution here|

One root category (A, conditional accounting/documentation) has independently executable remediation here; B–H are not falsely closed. Continuity remains a **separate** UNKNOWN/HOLD prerequisite, prefix=null. Incoming receipt gap stays closed; neither timing nor margin can prove no prior offline signing. No new history investigation or memory attestation is requested.

## 6. TTL720 and V7 dependence

|Dimension|Published disposition|
|---|---|
|Candidate/technical evaluation|TTL720/profileV3/authorityV6 engine at6352 is implemented and synthetically evaluated; production480 and historical V5 remain separate|
|Independent acceptance|TV1/TV2 approve6352 inactive technical scope and conditional-model arithmetic; no operational margin/R/TTL policy acceptance|
|Installed|Inactive/source-artifact compatibility observations only:10 frozen modules/5 artifact bindings in their stated scope; not final active-route VERIFIED installation|
|Activated|No activation established by public evidence; no new runtime probe performed|
|PR97/V7|Published7e2 is affected by F97; preserved unpublished V7 has no final exact-source acceptance. Neither old greenCI nor this packet fixes it|

D3 arithmetic, version attribution, nonoverlap, sensitivity and policy questions remain valid without V7 completion. No conclusion about correct original-lifetime propagation across all operational phases, accepted final-controller/authority/installation compatibility or safe activation follows. The required property is accepted original-lifetime correctness; **V7 is not uniquely mandated by a published group decision**, and no alternative implementation/fallback is created here. The affected route cannot activate while F97 is open.

TV1/TV2 subsequently acknowledged **review intake** (links above), not final implementation ownership, remediation or activation acceptance. Keep F97 OPEN; numeric severity remains unassigned, ACTIVATION_BLOCKER is its published classification. Q95-TV1-01 funding→bootstrap/profile compatibility remains a distinct intended-path prerequisite, not an arithmetic cost or a fake six-signer requirement for isolated funding-only analysis. Closing either finding does not close the other.

## 7. Recorded TV4 decisions — not group approval or operational acceptance

These are the final TV4 dispositions requested on12/12/2026, not another options/audit packet. Existing §2–§4 calculations and source-bound observations remain unchanged.

|Decision|TV4 disposition|Boundary and outstanding acceptance|
|---|---|---|
|**D3-A**|**ACCEPT scoped accounting**|Candidate TTL720s inactive; worst modeled p95-quantum admission horizon611.037706s, U27.277786s, total638.315492s, conditional budget81.684508s before R/margin; R UNKNOWN. “P95” is the empirical input to a modeled horizon, not an end-to-end percentile or hard bound. Preserve historical figures; U23.004702s is superseded for current accounting, not rewritten.|
|**D3-B**|**Margin qualification policy selected**|Neither30s nor60s is qualified or arbitrarily selected. Unknown costs are not zero; observed p95/maxima are not upper bounds. No TTL/safety-floor change. GROUP_APPROVAL_PENDING for the product/risk qualification requirements; numerical margin qualification remains unmet. TIMING_NO_GO remains.|
|**D3-C**|**Mandatory prerequisite retained**|F97-TV4-01 OPEN/ACTIVATION_BLOCKER; D2/V7 STOPPED. No substitute implementation, authority-lifetime/execution-gate change or restricted tests. Independent final-source correctness acceptance and separate Q95 intended-path compatibility remain prerequisites; neither is granted here.|
|**D3-D**|**Safe-to-attempt selected as TV4's proposed product-requirement direction**|Not guaranteed completion in720s. Correctness/safety remain mandatory. Incomplete outcomes must be defined and independently accepted before operation; incomplete is not success and does not bypass F97 or continuity. GROUP_APPROVAL_PENDING for this direction, its success/incomplete endpoint and risk ownership. No new execution path is designed, implemented or activated.|

The [existing operational summary](current-operational-envelope.vi.md) now explicitly labels its older U/horizon/slack table historical/superseded. Existing source measurements, raw JSON and immutable evidence are retained; no repeated KDF/RPC/store/history campaign is requested.

**Disposition classes:** TV4_DECISION_RECORDED for A–D; INDEPENDENT_REVIEW_ACCEPTED only for the cited scoped accounting/evidence governance assessments, with TV2 conditions retained; GROUP_APPROVAL_PENDING for product requirements, margin qualification policy/risk and release decisions; TECHNICAL_GATE_BLOCKED for missing correctness/final-route/installation acceptance; OPERATIONAL_HOLD remains. This records the product direction without choosing a numeric margin, presuming R=0, granting continuation or equating intent with an accepted execution mechanism.

TV1/TV2 are asked only to identify a needed change to these recorded dispositions or a point requiring group acceptance. Do not request another review of unchanged accounting/continuity evidence. Any later operational evaluation still requires admissible R/tail and incomplete-outcome treatment, appropriate independent correctness/compatibility acceptance, installation verification, continuity clearance and separate authority. All such operational gates remain unmet here.

## 8. Verification scope and final disposition

Verification uses immutable public JSON and Decimal arithmetic, never the analyzer/controller or execution engine: six-prefix mean/p95 event maxima, reserve-max identity, U sum and twelve margin remainders. Documentation checks validate local links, immutable Git object path existence, JSON syntax and whitespace. No runtime regression/benchmark/installed environment verification is claimed. Historical failed tests remain failed.

**Final: TV4_DECISION_RECORDED / GROUP_APPROVAL_PENDING / TECHNICAL_GATE_BLOCKED / OPERATIONAL_HOLD.** Scoped conditional accounting is accepted by TV4; independent reviewer dispositions remain as published, not operational certification. R, incomplete-outcome/finalization acceptance, qualified margin/risk criteria, F97/final-source correctness and installation remain blockers. Do not repeat the completed accounting audit. TIMING_NO_GO, continuity UNKNOWN/HOLD, prefix=null, TTL720inactive, OPERATOR STOP, V7STOPPED and LIVE_EXECUTION_NOT_VERIFIED remain unchanged.
