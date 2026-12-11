# SC10 architecture/policy proposal — 10 December 2026

**Operational TIMING_NO_GO. Candidate implementation, not an authority or installation.** Reviewed helper remains `dd9fd14a23515a66446b67d84e70f1c97cc98b32`; its TV1 and TV2 exact-head technical approvals now both exist. Their approval does not cover this new delta. Deployment source remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`. Runtime policy remains V4/480, profileV2, installationV3, funding2/2/2. No production TTL, safety floor, budget, campaign, descriptor or authority semantics changed.

## Decision and executable remediation

Prefer **F with existing E**, retaining480 initially: static preparation outside the window, one independently approved authority per existing verified2-row checkpoint. The latter ALREADY EXISTS; it is not a new way to reset a grant. Do not manufacture a single-transaction campaign to bypass2/2/2. Evaluate720 only as a separately reviewed versioned policy if comparable installed-path evidence and explicit margin/HOLD-risk acceptance still cannot support480.600 does not even cover the stated p95 sensitivity;900 adds exposure without presently demonstrated necessity. None is operationally accepted.

Candidate code does two real things:

1. Controller moves only local keystore **path selection** before fresh reconciliation and READY. It does not stat/read/decrypt the keystore, write signer config, ask password, load signer, sign or send there. Private config persistence stays after exact typed authority approval and offline packet verification. Installer approval is rechecked at each boundary. Exact review, authorization/config writes and all fresh engine proofs still consume original expiry. A long path-selection wait cannot age the subsequent pregrant proof because reconciliation follows selection. Existing password timeout,400/300/240/120/30s floors, monotonic elapsed clock, rollback fail-stop, signed identity, eight pre-sign writes and no-resend remain unchanged.
2. Standalone `scripts/sc10_timing_candidates.mjs` traces the real fake-only engine for starts0–5 and produces capability constraints for480/600/720/900. No production module imports it. Its version is **sc10-timing-architecture-proposal-v1 / UNAPPROVED_NON_EXECUTABLE**. Unknown omitted costs and owner margin are explicit null; even a positive modeled slack cannot yield GO. Unsupported6→8 rejects. Existing production policy rejects longer authority lifetimes: this proposal does not teach V4 to accept them.

No measured speedup is claimed: if static selection actually takes S seconds, authority exposure decreases by S; S is unmeasured and must not be set to30s by convenience. The30s aggregate HUMAN assumption remains unchanged in the retained candidate numbers. This prevents counting unmeasured preparation savings as established slack.

## All prefixes and why the earlier report had three

Funding has exactly six transfers, to A/B/C/D/funding/caller. Recipient and outsider are not funding rows. Original2/2/2 starts are0,2,4; hence the earlier three-row report. Starts1,3,5 are separately granted **clean untouched suffixes after a verified partial checkpoint**, not scheduled clean starts. There is no funding6→8; bootstrap's17 operations are a different protocol.

The analyzer reaches odd prefixes by actually expiring an old synthetic grant after a factual synthetic K2 receipt, reconciling its retained engine-produced history and creating a NEW fake grant. It does not invent journals or reuse/extend old authority bytes.

| Fresh range | Source pre-first-sign waves | Source first→next-sign total waves from grant entry | Mean-sensitivity enumerated horizon (s) |
|---|---:|---:|---:|
|0→2|293|530|430.000|
|1→2|347|not applicable|430.000|
|2→4|372|687|467.666|
|3→4|437|not applicable|430.000|
|4→6|462|859|513.649|
|5→6|552|not applicable|435.154|

The horizons above include the400s controller entry reserve after30s HUMAN, conservative300s private-loader input reserve, and each sign/dispatch floor. They are **enumerated conditional horizons**, not complete installed-production bounds. At zero or low latency430s can dominate because entry must still have>400s. Strict equality fails; rounding is display only.

## TTL/architecture comparison

Worst original prefix4→6; seconds. Let U = unmeasured, nonoverlapping post-grant claim/history/publication/controller/CPU costs plus owner margin and any excess RPC/inclusion/KDF/store delay. U is UNKNOWN, not zero. Available horizon is original lifetime; required horizon is the maximum elapsed-to-capability plus its reserve, not merely completion cost. Positive slack below remains conditional on U and assumptions.

| Option | Mean required | p95 required | Available | Mean slack before U | p95 slack before U | Decision / review |
|---|---:|---:|---:|---:|---:|---|
|A:480 unchanged|513.649+U|610.657+U|480|−33.649|−130.657|Does not fit these scenarios; optimize real path only; timing/HOLD-risk acceptance required|
|B:600|513.649+U|610.657+U|600|86.351|−10.657|Not sufficient even under p95 scenario; new profile/authority/controller policy review|
|C:720|513.649+U|610.657+U|720|206.351|109.343|Candidate only; comparable evidence and bounded fail-stop envelope plus risk approval required|
|D:900|513.649+U|610.657+U|900|386.351|289.343|Largest stale-authority exposure; no evidence justifies selecting it now|
|E:existing fresh authority per2-row checkpoint|same per-prefix values|same per-prefix values|480 per NEW independent grant|no reduction for4→6|no reduction for4→6|Already implemented; not a timing fix by itself|
|F:static preparation separated|513.649−S+U|610.657−S+U|480|−33.649+S−U|−130.657+S−U|Path-selection candidate implemented; S unknown, not credited|
|G:E/F plus720|513.649−S+U|610.657−S+U|720|206.351+S−U|109.343+S−U|Conditional fallback proposal, NOT selected production policy|

Selected187.657ms before/after first-sign available/required/slack stays351.016/254.475/96.541,336.192/269.112/67.080,319.302/284.500/34.802s. The24s accounting correction is preserved. At observed mean267.3447759302325ms, unchanged selected raw first-sign budget makes4→6 availability282.486714s versus284.500s required:−2.013286s. Applying mean consistently to future and prior paths instead yields513.649163s whole-grant sensitivity. Those are different comparisons, not contradictory results. Synthetic selected PASS is not operational PASS.

## Critical path and trust boundaries

| Component | Inside execution authority? | Treatment / allowed movement |
|---|---|---|
|Reviewed source/artifact/toolchain/static map validation|Primarily before, revalidation remains|Existing offline check before TTL; immutable static bytes may be prepared, not chain proofs cached|
|Installation pin/ownership/cleanliness/source equality|Before and rechecked inside|Separate approval; no retained descriptor may authorize new helper bytes|
|Policy ACK, local keystore-path selection|Before|ACK not spend authority; candidate moves only path selection; unbounded human wait not a fixed reserve|
|Fresh pregrant reconciliation/checkpoint|Before grant|Not authority; engine must independently repeat current proof; no cached authorization|
|Authority/packet publication and exact typed SHA review|Inside original grant|Fresh bytes/range/expiry cannot be authorized in advance; publication and fsync not free|
|Authorization/config writes and offline verification|Inside|Observed wall and physical I/O still need comparable allowance; no overlapping metric addition|
|Durable claim/history; prejournal/attempt|Inside|Eight attempt/journal calls×3s accounted before first sign; claim/history physical writes separately UNKNOWN|
|Password input and wallet KDF|Inside|Keep consumer identity and private boundary; no pre-unlocking. Loader20s assumption, not real-wallet bound|
|Read-only fresh RPC|Inside at every reviewed gate|Existing bounded concurrency≤4/dependency pooling retained; further batching needs source/proof review|
|Signing and signed-identity persistence|Inside|1s/sign selected assumption; identity durable before late refusal, no resend|
|Dispatch|Inside, original expiry and reserve|One attempt only; dispatch reserve30s and fee/nonce/state proofs unchanged|
|First receipt/canonical/K2/poll and checkpoint|Inside before any later capability|68s selected inclusion/poll assumption, not inclusion guarantee; canonical proof cannot be moved out|
|Whole-session revalidation before second sign|Inside|All prior actors/nonces/receipts/budget/state, not just local new row|
|Last receipt/K2/final session proof|May finish after last dispatch|Cannot grant another send; requires factual canonical success, not expiry inference|

Human confirmations remain ACK, READY, exact hash and password per independently authorized attempt, plus local path selection before TTL. No automatic successor. The candidate removes no confirmation. Installation, state disposition and subsequent execution are distinct operator decisions. Human behavior has no finite guarantee; inactivity must result in refusal/HOLD, not deadline renewal. A controlled auto-fed FD/PTY rehearsal is not HUMAN acceptance.

## Common security/risk disposition for A–G

- **RPC timeout/retry:** selected wave quantum is not a bound; all-prefix horizon needs a reviewed per-await envelope and correlated outage allowance. A full20s timeout at many serial waves can exhaust even900s. Do not multiply heterogeneous empirical p95 into a worst-case guarantee. No automatic mutation retry. Cold/warm transport and all-read timeout behavior must be measured on actual installation; existing observations are heterogeneous and cannot certify connection-tail safety.
- **Durability:**3s/call selected allowance remains;47.393ms disposable max is not enforceable. Eight API calls are not eight total fsyncs. Production store ownership/mount/parent fsync/claim/lock must match and nonoverlapping tails be measured under permission; blocking fsync need not be cancellable. Delayed return still consumes authority and fails at next gate; power/process failure leaves retained HOLD.
- **KDF:**218–273ms generated funding loader /1055–1141ms six-signer measurements use generated N16384/r8/p1 wallets and overlapping component wall times. They are not actual-wallet verification. Do not read/unlock nine real wallets. Any real unlock-only rehearsal needs separate scope forbidding sign/send and retaining no unlocked capability afterward.
- **Freshness/exposure:**600/720/900 widen maximum authorization exposure25%/50%/87.5% versus480. Fresh fee/nonce/chain proofs still required immediately before capabilities; increasing TTL does not make an old packet fresh. Current480 wire formats must never be interpreted under a longer policy. A future lifetime change requires new profile and authority versions, controller allowlist, exact raw policy/hash binding, historical-byte regressions and fresh TV1/TV2/owner approval.
- **Reorg/partial recovery:** any receipt ambiguity, changed canonical block, session identity/nonce/fee drift or reserve failure stops. Last-dispatch expiry is not cancellation of a signed transaction. Preserve signed identity, claim, attempt, journal and seal. Reconcile; only separately approved untouched suffix can proceed. No double-funding, auto-resume, replacement or resend path.
- **Session caps:** new prefix authority binds same case/campaign/profile/map/source and whole-history/prefix proof; actor fences and nonce continuity remain global. Outflow cap2887513800000000wei and deployer reserve37684620075000000wei are session-wide, not reset with grant expiry. Independent grant is not a new campaign or new capital allocation.
- **Complexity/backward compatibility:**E is existing behavior; F is a small controller-order delta, V4 untouched. B–D/G require cross-cutting policy/controller/profile/install versioning. Single-transaction execution windows for clean starts are NOT supported by selected2/2/2 V4 budget; adding them would require separate schedule/history/accounting review, not merely issuing0→1 with old policy.

## Operational gates and verification scope

Current read-only actual-state/installation/runtime evidence is in the companion operations packet `docs/evidence/tv4-architecture-20261210/runtime-installation.md` on PR92's branch. Both VMs are now shut off, SSH unreachable and preview/API return530/1033; no startup attempted. Active descriptor absent, inactive pin15dc preserved. Exactdd9fd14 candidate and5/5 approved artifacts prepared/offline checked, not INSTALLATION_VERIFIED. Missing fixed ledger remains UNKNOWN, not first-use. Receipt null does not itself establish unsent/failed outgoing funding; canonical incoming membership is present but fresh receipt status unavailable. Current actor-code proof also has RPC errors.

After final source edit: run8candidate regressions and all-prefix CLI; HUMAN/controller caller suite, public producer caller suite and installation schema suite. The model report is `timing-candidates.json`; it is synthetic/not authority. No real-wallet/HUMAN/production-store/actual installation/bootstrap/live deployment acceptance is claimed. Operational GO needs comparable measurements and explicit residual-risk disposition, actual-state continuity clearance, active exact reviewed installation verification, wallet readiness, current caps/reserve and separate exact fresh funding authorization. No fresh packet while state remains HOLD.
