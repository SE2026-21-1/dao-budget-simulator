# D3 — timing accounting và TV4 final decision disposition

Ngày audit: 12/12/2026. **BLOCKED_BY_MULTIPLE_GATES / TIMING_NO_GO.** Đây là một packet phân tích public evidence và số học offline, không phải timing policy, source review, measurement mới hoặc quyền vận hành. Không đọc/sửa/chạy V7, không benchmark, ví, private history, live RPC hoặc installation. Các observations cũ không được trình bày thành current runtime verification.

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

|R class|Known evidence / excluded double count|Missing requirement|Independently resolvable now?|Owner / acceptance condition|
|---|---|---|---|---|
|R1 variable local parsing/presentation|Check-only composite exists; actual positive packet/proof parsing explicitly not exercised|Public phase coverage for actual payload/validation/presentation, excluding already charged RPC/common work|No number from current sources|Authorized maintainer publishes attributable phase coverage; TV2 validates allocation|
|R2 representativity/startup/deadline CPU|Additional common invocation moved into U once; old f3 composite differs from final route|Final intended environment/helper/controller equivalence and omitted process/abort overhead; no second charge for measured invocation|Can classify, not bound|Maintainer evidence + TV1/TV2 review; V7-dependent portion stays stopped|
|R3 variable publication/local filesystem|Four fixed-size disposable writes counted|Production packet/config sizes and mkdir/chmod/private-directory/physical IO not represented by sample|No bound|Authorized evidence owner; nonoverlap with R4/R5 required|
|R4 physical history/claim excess|Each already has3s allowance|Excess and coverage for selected store/history size; cannot add whole read/claim again|No bound|Store/evidence owner; selected allowance is not timeout|
|R5 modeled durable-write excess|3s/API already in H, eight-call correction retained|Tail/correlated fsync/scheduling beyond those per-API allowances|No finite physical bound proved|Durability maintainer + risk owners; no allowance reduction from observations|
|R6 HUMAN/loader/sign excess|30/20/1s nominal; KDF nested and already accepted|Excess beyond planning, prompt versus full-loader boundary and fail-stop outcome|No number; no wallet benchmark requested|Operator risk owner + maintainers; no assumed fixed human response|
|R7 RPC/abort deviation|Wave q already in H;15s request timeout; configured automatic retries0|Cold/warm/wave-max/correlation/abort-scheduling excess versus selected q; do not invent retry/backoff budget|No joint bound|Transport/evidence reviewer; later authorized public evidence only if genuinely needed|
|R8 block/inclusion/canonical deviation|First-row68s wait already in H; RPC deviations belong R7|Inclusion/K2/reorg waiting excess excluding RPC time charged elsewhere|No deterministic inclusion/finality bound|Chain/risk reviewers; explicit ambiguity/partial-HOLD disposition|
|Completion/recovery tail — separate endpoint|Final receipt/K2, history/seal and physical drain are not a final-completion ledger in H|Allocate against reserved intervals; identify truly additional cost before claiming completed/sealed by expiry|Not numerically supplied; do not append another full68s or floor|Maintainer + timing/risk reviewers; endpoint decision first|

OS suspension/kernel IO/GC/native blocking/power-loss can affect several classes. Do not add a full “scheduling tail” to each class and again globally; a coverage ledger must identify the actual interval. No finite physical bound follows from benchmarks or configured logical timeouts. R relevant before capability admission and post-capability drain/reconciliation exposure must not be silently conflated.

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
