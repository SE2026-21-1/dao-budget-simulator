# Comparable inactive installation/store observations

**Historical measurement window:10December2026, observedAt03:04:13UTC in the linked JSON.** The “uncontained”/authorization-pending and review/timing summaries below precede the03:07–03:08 operator-reported containment and later PR95 revisions. See the [time-scoped handoff](README.md) for superseding dispositions; the raw samples and original arithmetic are preserved, not regenerated as current V6 evidence.

Actual reviewed helperdd9fd14, isolated Node24.15.0/ethers6.17, approvede17artifacts and both operator-started VMs running. This closes specific measurement gaps only; **TIMING_NO_GO remains**. No production code/policy/TTL/allowance changed, no active installation, real wallet/HUMAN response or fresh authority. [Raw observations](comparable-inactive-measurements.json).

## Actual inactive installation path, not a stub

Three sequential real controller `approved_installation(candidate)` observations, then three real Node whole-child public `start(['check'], {approve: real candidate validator})` checks, each with default production imports/source/artifact validation and cleared environment. Every public result PUBLIC_SETUP_VALID_NOT_AUTHORITY. Descriptor pindd9, active path absent. No loader/source/engine/RPC mock in public check; check branch returns before transport/claim/authority/private capability.

| Sample | Real descriptor validator ms | Public check whole-child ms |
|---|---:|---:|
|0|3114.000|3714.824|
|1|1595.668|3518.529|
|2|1452.351|3514.487|

Whole child includes ANOTHER descriptor validation, Node startup/imports, checks and approved source/artifact work. Do not add descriptor+whole child as disjoint components or subtract nested measurements from the whole. Initial offline setup checks occur before TTL; repeated controller installation approvals/public verifier after grant still consume original expiry. These observations expose real second-scale costs previously unbudgeted, not evidence to treat them as free. Three samples are neither p95 nor enforceable upper bound. Physical Node hashing/Git status/source reads and scheduling contribute; no causal component split claimed.

## Actual continuation-store implementation on comparable mount

Production fixed ledger remains absent and was never opened/created. Disposable directory created under existing private installation-preparation parent, owner0700, device2054; actual production ancestor `/home/ptdung/.local/state` owner0700/device2054. Both findmnt report `/dev/sda6`,ext4,rw/relatime. This establishes same mount and directory ownership convention, not inode/layout/contention equivalence to a future retained ledger or crash/power-loss guarantee.

Used actual installed `createSyntheticFundingContinuationStore` (only root injection differs from production) and real installed funding engine, generated public deterministic test keys, fake memory RPC and three sequential original2-row ranges. All real claim/attempt/journal/seal/history filesystem operations/fsyncs ran. Three engine-produced retained segments, six synthetic in-memory sends, zero real RPC/sign/send/wallet or retained-ledger access. Complete prefix results0→2SEGMENT_K2,2→4SEGMENT_K2,4→6FUNDING_K2. Timing wrapper surrounds awaited API calls rather than substituting persistence. Fake transport observes journal only AFTER actual durable persist returns.

| Prefix | Actual wall ms | Timed store API calls during execution | Max observed call ms |
|---|---:|---:|---:|
|0→2|1315.246|25|113.678|
|2→4|1140.682|25|78.233|
|4→6|1137.293|25|45.107|

| Store method | Observations | Max observed ms |
|---|---:|---:|
|claim|3|79.951|
|readHistory|6|21.533|
|persistAttempt|36|74.082|
|persistJournal|30|113.678|
|finish/seal|3|34.490|

API count includes history+claim+finish as well as22attempt/journal writes per execution. Pregrant history calls are in allCalls but outside execution row intervals. These data do not measure the number of physical fsyncs or justify replacing selected3000ms allowance by observed max113.678. Claim/history costs are now observed, not magically included in earlier eight-write24s arithmetic. In-memory RPC and fake signing mean engine wall is NOT a real Sepolia critical-path horizon.

Initial probe failed because fake transport expected its mirrored journal but actual-store wrapper had not supplied it; CASE_OPERATION_FAILED at synthetic SUBMITTING retained as failed measurement, not production defect. Corrected mirror occurs only after real persistence, preserved fixture signed-identity assertions, reran full three-prefix probe successfully. No product code changed. All newly created disposable store directories cleaned in finally; removed throwaway harness afterward. Fixed ledger and active descriptor still absent. No recovery/archive/old installation deleted.

## Operational consequence

Keep enumerated mean513.649/p95scenario610.657 plus explicit nonoverlapping unknown U/margin; do not infer720GO from these new observations. Actual installation/controller repeated checks can consume seconds inside the authority window; unknown HUMAN/exact-review/config publication, wallet KDF equivalence, correlated RPC/timeout/inclusion tails and actual-state clearance remain. Synthetic generated-wallet calibration from prior packet is not rerun to hunt faster numbers. No blanket retry, loosened safety floor, reduced K2 or no-resend change.

PR93/94/95 exactheads unchanged; no new peer review. Current runtime accessible but backend still staleAnvil/degraded and uncontained, frontend fixture. A separate scoped containment authorization can now identify exact current services/containers from operator-start-shutdown-diagnosis.md; no authorization is inferred here. State/model/activation/spending decisions remain separate.
