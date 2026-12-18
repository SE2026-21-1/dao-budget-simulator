# SC10 bounded bootstrap continuation — review candidate

**13/12/2026 disposition:** PR86/87 reviewed integration is now in Dev c597d1e89;
base/Draft decisions below remain historical. [Canonical architecture draft](sc10-deployment-architecture.md)
keeps all17 original rows, pre/post-renounce/source-role audits, BUD seed,
delegation and funding-proof boundaries. Read-only planning/export integration
does not supply a one-row executor, new bootstrap authority or automatic next
segment. **PROPOSED / NOT_EXECUTABLE**, F97 OPEN/V7 STOP, D4 UNKNOWN/HOLD/prefix=null,
TIMING_NO_GO and separate Q95 intended-path compatibility remain. PR95/97 candidate
TTL720 is not activated/imported as Dev policy; no source repin, legacy raw-byte
migration, actual bootstrap/deployment acceptance or new timing result.

**Governance attribution14/12/2026:** [PR100-R2-20261214 decision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
and governing/assurance registry §6/§10 record authorized TV4 ACCEPT of Decision-v1
exact `2071073d677f06711879ce3ed28a5f7ec4c1d37f`, established D3/D4 authority and
completed individual dispositions. The group separately accepted the R2
requirements at `78f93b4` on 16 December;
one-row policy stays PROPOSED / NOT_EXECUTABLE.
TV4 current nine-wallet management, own-generated-evidence duty and project
residual-risk decision authority are already ACK. Historical-record custody/
coverage is UNKNOWN; no concrete exposure ACCEPT, continuity or operational
clearance is implied. Old pending-allocation/custody/schedule statements below
retain their dated historical scope, not current repeat-ACK requests. Additional
PR100 assurance feasibility is not demonstrated; ATT25 current-case verdict and
all STOP/HOLDs remain, without a universal product-impossibility conclusion.

**Current PR88 policy delta:** owner-selected target TTL480 is implemented through profile-v2/bootstrap-authority-v2 (whole-stage case-authority-v2). Legacy TTL300 formats and historical timing analysis below remain unchanged. No accepted profile/helper/campaign or funding prerequisite is migrated;5/5/5/2 remains separately unproven. See [authority policy](sc10-authority-policy.md) and [TTL480 evidence](evidence/pr88-ttl480/README.md). TIMING_NO_GO remains.

Base PR85 HEAD `70e61db62ea616657dda5e55dddbabe5f9757ace`; deployment source remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`. This follow-up is development/synthetic-test authority only. Owner has not selected a real execution schedule or granted signing/funding/bootstrap authority. TV1 review6203761035 was COMMENTED/CONDITIONAL for the unchanged review-only boundary, not operational approval; do not request review again for that unchanged scope. TV2 planning7432416538 remains conditional, not new-case accounting/execution acceptance.

Case `sc10-new-20261205t083534z`, original immutable profile/map/basis/30operation population stay unchanged. Accounts digest `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`. Old historical case remains NOT_ELIGIBLE/HOLD; all its guards, artifacts, authority, cap and UNKNOWN exposure remain untouched. No old money/exposure credit.

## Exact seventeen-row source schedule

`governance_sepolia.mjs` at e17 lines199–224 establishes this ordering. Constructor arguments/calldata come from the full immutable profile validated against source/artifact ABI; boundaries do not replace, splice or regenerate that profile. Nonces below remain conditional on six successful prefunds0..5 and the unchanged public initial nonce measurements; fresh proof is mandatory.

|Global step|Operation|Signer|Nonce|Segment/end|Required resulting state|
|---:|---|---|---:|---|---|
|1|CREATE GOV|deployer|6|1/5|Correct runtime, allocations, roles/config|
|2|CREATE BUD|deployer|7|1/5|Correct runtime, funding supply|
|3|CREATE Treasury|deployer|8|1/5|BUD linkage; bootstrap admin|
|4|CREATE Timelock|deployer|9|1/5|Delay and bootstrap role graph|
|5|CREATE Governor|deployer|10|1/5|GOV+Timelock linkage, quorum/config/clock and creation history|
|6|Treasury.grantRole SPENDER_ROLE → Timelock|deployer|11|2/10|Only intended spender change|
|7|Treasury.grantRole DEFAULT_ADMIN_ROLE → Timelock|deployer|12|2/10|Timelock plus still-present bootstrap admin|
|8|Timelock.grantRole PROPOSER_ROLE → Governor|deployer|13|2/10|Exact role membership/history|
|9|Timelock.grantRole EXECUTOR_ROLE → Governor|deployer|14|2/10|Exact role membership/history|
|10|Timelock.grantRole CANCELLER_ROLE → Governor|deployer|15|2/10|Complete original pre-renounce bootstrap audit|
|11|Treasury.renounceRole DEFAULT_ADMIN_ROLE|deployer|16|3/15|Treasury bootstrap admin removed; fresh pre-renounce source audit before send|
|12|Timelock.renounceRole DEFAULT_ADMIN_ROLE|deployer|17|3/15|Both bootstrap admins removed; original final-role/pre-funding audit|
|13|GOV.delegate A → A|A|0|3/15|Exact voting delegation/checkpoint|
|14|GOV.delegate B → B|B|0|3/15|Exact voting delegation/checkpoint|
|15|GOV.delegate C → C|C|0|3/15|A/B/C delegated; D explicitly not yet delegated|
|16|GOV.delegate D → D|D|0|4/17|All four delegated; fresh source role/config audit before seed|
|17|BUD.transfer treasurySeed → Treasury|funding|0|4/17|Exact token seed and original final source audit|

No native value is sent by these17rows. Treasury seed is BUD, not ETH prefunding. Five creations, five grants, two renounces, four delegations and one seed remain17operations: deployer12sends and A/B/C/D/funding one each. Caller has no bootstrap send; its seven-demo allocation remains reserved.

At every entry and successful boundary: prove all six signed prefund receipts/K2 against original funded baseline; all retained bootstrap signatures, exact calldata/value/nonce/gas/price identities and canonical receipt membership/K2; reobserve complete prefix; actor latest/pending nonce/balance/code; conditional CREATE addresses and runtime/internal linkage; exact prefix-dependent roles/history/delegations/seed. Full e17 bootstrap audit is required at prefix10 and repeated immediately before renounce; final-role audit at prefix12, before seed and at completion. Segment1 ends before grants (partial role graph must be represented honestly), segment2 ends before irreversible renounce, segment3 leaves D delegation+seed explicitly pending. These boundaries fit the actual ordering without omitting an audit. They do not grant future authority.

## Fresh authority and immutable campaign

New format `dao-budget-sc10-bootstrap-segment-authority-v1` binds campaign ID, case/map/profile/source/helper, full original budget/caps, exact funding-journal digest, previous append-only history digest, fresh independently reconciled prefix-proof digest, from/to prefix, raw authority hash and canonical anchor. Every grant expires in at most300s; K2 remains two descendants. The next target is the first boundary among5/10/15/17 greater than the proven prefix. A clean handled expiry at prefix2 may be reviewed for a NEW explicit grant2→5, not replay0→5 or automatic resume.

The fixed per-user campaign root is indexed by chain+deployer. The first campaign claims the original BOOTSTRAP case+actor fences, so old whole-stage CLI and new segment CLI cannot run side by side. New campaign/profile/case/output choices do not remove those fences. Each ordinal is claimed exclusively against exact predecessor history; concurrent or duplicate claims cannot both proceed. Full immutable binding is checked again before private capability. Do not delete or reset locks, change output directories, recreate a campaign or restore ledger snapshots to bypass a HOLD.

The new CLI supplies production fixed-root store functions, the same reviewed source/private/RPC boundaries and no ledger override, synthetic switch, authority generator, reset, automatic successor or replacement command. `--help` is safe; no HUMAN transaction command is provided here before new delta review and separate authority. Source e17 entrypoint itself still has no continuation protocol; this adapter is separate, not a claim pinned source acquired recovery.

## Durable phases and honest recovery

|Observed retained state|Disposition|Permitted next preparation|
|---|---|---|
|New ordinal exclusively claimed, no actual journal or no seal (hard stop)|HOLD|Keep claims/files unchanged; separate reviewed disposition required; absence of journal is not no-sign proof|
|Real journal and sanitized handled failure sealed, every attempted operation K2, no tail|PREFIX_K2_REVIEWABLE|Reconcile all original history and obtain NEW exact grant to next boundary; no automatic resume|
|Signer invoked but no returned/persisted hash|SIGNING_UNKNOWN_HOLD|No successor; missing hash/nonce0 cannot exclude offline signatures|
|Known signed hash, no receipt/unknown submission|SIGNED_SUBMISSION_UNKNOWN_HOLD|Readonly exact-hash observations; no re-sign/resend/replacement|
|Pending or included belowK2|HOLD|Readonly reconciliation only; no next ordinal authority|
|Lost send response but exact retained signed identity later has canonicalK2|Prefix reviewable only after full proof|No resend; new authority only for untouched suffix, old actual fees preserved|
|Reorg, changed stored receipt, wrong code/role/nonce/balance/profile/authority|HOLD/BLOCKED|Investigate retained evidence; do not silently replace receipts or choose a new plan|
|All17K2 and source final audit|COMPLETE_K2|Public manifest/receipt handoff preparation only, not demo/DB/API or release acceptance|

Attempt/intent exists before private/sign capability; exact signed identity persists before single broadcast. Journals and seals fsync actual bytes, not caller-provided replacements. Unsealed crash is intentionally HOLD; this candidate does not fabricate closure to claim all crash cases are recoverable. Persistence assumes honest Linux filesystem fsync/rename and trusted same-UID host; it is not anti-rollback storage, hardware-attested telemetry or power-cut proof. JS memory erasure is not guaranteed. Process-kill simulations and injected I/O failures must be labeled separately from actual power-loss testing.

## Original accounting remains cumulative

The same immutable30rows cover6native prefunds+17bootstrap+7demo. Six principals plus funder-paid gas count as external funder outflow once; subsequent bootstrap/demo sender gas spends those already-prefunded allocations, not a second funding principal charge. Reconcile gasUsed×effectiveGasPrice from every retained exact signed receipt and reserve all untouched original rows at their full padded gas×cap. No new segment receives a new0.05ETH allowance, resets prior consumption, changes values/nonces/gas limits or spends demo reserves. Governor gas35325107 retains20%padding; block/admission gates and each new pending-state estimate remain mandatory.

N1 producer planning proposal remains0.040572133875ETH total, including independent5%reserve beyond20%gas padding, cap500000000wei/gas, below0.05planning ceiling. This is not accepted budget, available funds or authority. No new estimate/budget is asserted by segmented fake-actor tests. Fee selection for BOOTSTRAP follows e17 gasPrice/cap semantics, not funding12.5%floor. Signed price cannot change later.

## Option C — decision requested, not authority (17 December)

Read with [ADR §§6,11,12](sc10-deployment-architecture.md), [ATT21/22](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885)
and [ATT25](https://github.com/SE2026-21-1/dao-budget-simulator/blob/83934ba87ccefbb8e10d69da329c021961b79d22/docs/evidence/tv4-ttl720-20261210/architecture-acceptance-20261213T125856Z-7a957afa/decision.vi.md).
Option C is selected. No new vote on that choice. **Proposed assurance scope,
not adopted:** keep AC04 on `sc10-new-20261205t083534z` UNKNOWN/HOLD,
prefix=null, recoverability UNCONFIRMED; preserve every original, obligation
and the 0.08 ETH. No reuse, retrospective PASS, reset or history inferred
from chain state. Authorize assessment of a separate deployment **only**
from witnessed fresh generation, excluding both previous actor sets and
their conditional CREATEs, with [offline recovery](sepolia-account-preparation.md),
continuous exclusive custody and independent retained observations of case,
map, backups, access, signing attempts, claims, seals and reconciliation.
If evidence is missing, stop that case; don't start another to bypass it.

TV4 can prepare tooling, document custody and decide quantified D3/D4
residual risk within recorded authority. Changing the coverage of AC04
needs an explicit group requirements decision; the custodian alone controls
wallet access. Neither grants execution. Independent security/contract
verification covers signer boundaries, original lifetime, receipts and
roles; independent accounting/data verification covers timing, ledger,
budget and strict BE06. Product acceptance still needs actual Sepolia,
same-deployment UI and MetaMask. V7 STOP/F97 open on the old path; don't
use that path. Q95 is separate, not inherited clearance. No TTL720,
R2-07 executor or change to authority formats.

**Measurement.** [Public samples and local segment results](evidence/tv4-option-c-timing-20261217.json).
Dev `00deb8c79e7e2ebf59219bb8a2c35f988e54edca`, e17 deployment, Node
24.15.0/Anvil 1.8.5. Reference helper `02c19b9da2c3ad238d1c51faaad681ac7a9d0ef4`;
candidate code hashes in evidence, **not** a replacement pin. Policy source
SHA-256 `1399a902840d2148ca512a83dd5b5d288523ba43a89cb8d11c0be9ec6c20d0d1`.
No approved fresh profile or authority digest. Used the #103 offline
`createOfflineCase`/`buildSyntheticCase` V2 fixture and funding V4/bootstrap
V2 campaign helpers, deleted the injected clock before each execute,
timed RPC, signer, journal writes and separate reconciliation with
`performance.now()`. One run per version, synthetic signers, concurrent
machine load, accelerated inclusion and K2. Not wall-time production claims.
`sign`/`send` pairs are [elapsed ms, waves]; a wave starts with an RPC
starting after the first call of the preceding wave finished. Counts
depend on overlap. Journal and receipt times sum calls, not critical path.

|Segment|Candidate local execute + reconcile (s)|Waves through last send, before → candidate|Scenario to last send (s)|
|---|---:|---:|---:|
|F 0–2|10.03 + 0.52|652 → 652|197.7|
|F 2–4|9.91 + 0.68|848 → 844|245.4|
|F 4–6|14.13 + 1.43|1061 → 1066|300.4|
|B 0–5|49.04 + 5.88|5028 → 4601|1285.3|
|B 5–10|61.66 + 22.00|7683 → 7259|1944.6|
|B 10–15|140.76 + 8.00|12496 → 12087|3142.2|
|B 15–17|42.57 + 11.72|7301 → 7084|1793.2|

Sensitivity only: waves × 0.248054 s (serial actor median) + 36 s per
preceding row (one inclusion slot and two descendants). Not a bound or
percentile; no human/unlock cost, rate limits, retries, extra polling or
state churn modeled. PublicNode/Thirdweb agreed H through H+2; 11 receipt
lookups matched blocks, 12 gaps included one 24 s gap. No live inclusion
or signing time measured. Funding V4 keeps 300/240 s claim/private floors,
first-sign remaining 254.475/269.112/284.500 s, second sign 120 s and last
dispatch 30 s. At 310.5 ms/wave (mixed read median), F4–6 first dispatch
has 480 − 659 × 0.3105 − 238.470 = 36.9105 s slack before other costs.
Not qualified. No funding while downstream is infeasible.

**TIMING_NO_GO:** all four bootstrap scenarios exceed 480 s. Even before
lifetime, `executionAudit` requires the same latest and pending state key
across an audit. Two actor passes alone (108 calls) took 30.409 s serial,
10.513 s with four disjoint-address workers; tip changed in both samples.
Not a full live audit. Keep both passes, pinned/latest/pending order per
actor, receipt rechecks, state gate and original lifetime. First try a
low-latency operator location with the approved endpoint. B10–15 needs
under (480 − 144)/12087 = 27.8 ms/wave even in this simplified model;
also prove complete audits against moving pending state. If unavailable,
request a **specific endpoint/profile change** only after testing an
equivalent low-latency Sepolia RPC with historical reads, pending fidelity,
canonical cross-checks and trusted transport; bind source and review the
changed endpoint, never silently substitute it. If churn still prevents
proof, a change to snapshot semantics requires separate assurance review,
not dropping drift checks. Expiry forbids new capabilities, not inclusion
of prior submissions. Preserve ambiguous, signed or unsealed tails, stop
dependents, reconcile read-only, no automatic resend or successor.

Budget reference only: at 500,000,000 wei cap, 77,280,255 padded gas
including seven separate demo operations costs 0.0386401275 ETH; with 5%
reserve 0.040572133875, below 0.05. The six transfers redistribute this
budget, not extra cost. Only the **new deployer** would receive external
Sepolia ETH, after a new map, chain checks and case-specific fork simulation.
No destination exists yet. Recompute before authorizing any transfer.

## Timing assessment, not inclusion guarantee

|Segment|Rows|Inclusion+K2 at one12s block per inclusion|300s remaining before overhead|
|---|---:|---:|---:|
|0→5|5|180s|120s|
|5→10|5|180s|120s|
|10→15|5|180s|120s|
|15→17|2|72s|228s|

This is an assumption, not a network promise. Five operations with one extra inclusion block each already take240s, leaving60s for fresh grant confirmation, six-signers unlock, canonical/source proof, repeated RPC estimates, fsync and transport. Two extra inclusion blocks each consume300s before any overhead. Initial prefix proof before authority creation can reduce review time but must be revalidated after the authority/claim; its RPC work is not zero. A large Governor CREATE may fail admission or wait despite padded-call PASS. Any signed/broadcast transaction accepted before expiry can remain pending or become included after expiry; expiry never cancels it.

Accelerated Anvil mining only verifies state/identity transitions and fail-stop mechanics. It must not be cited as real-time Sepolia300s acceptance. Owner/TV1/TV2 still choose the real schedule and conservative operational overhead assumptions. If measurements show insufficient room, propose smaller reviewed boundaries instead of lengthening TTL or weakening K2. The candidate5/5/5/2 schedule remains a proposal, not owner selection or spending authority.

## Remaining HUMAN/peer decisions

Review only this continuation delta: TV1 durable successor claims, trusted-host/six-signer capability, unknown-tail/crash semantics and no-resend; TV2 original-budget accounting, exact prefix/journal/authority bindings, all17source rows and timing assumptions. Do not re-request unchanged PR85 secret-boundary acceptance. Independent funder/funds evidence, explicit numerical budget/reserve acceptance, six-signer execution acknowledgement, actual schedule selection and each exact fresh stage/segment spending authority remain separate. New wallets/backup/custody/exclusive-use already confirmed; do not ask to recreate them.

### Verification cost without weakening source proofs

The engine memoizes only deterministic signature recovery for an identical unsigned identity, expected hash and exact r/s/v tuple within one execution/proof call. Each observation still checks all RPC transaction fields, receipt stability, canonical block membership and K2; changed signatures or identity require fresh recovery and fail if mismatched. No transaction/receipt/canonical/actor observation is cached. The existing execution-only source-state audit cache remains keyed by the complete confirmed prefix plus canonical/pending state; public reconciliation does not cache source audits. This removes repeated pure cryptographic work, not a gate or an RPC observation.

### PR85 F85-TV2-01/02 prerequisite remediation

The parent adapter now rechecks its public gate and expiry after awaited LOADING_SIGNER persistence, before any private callback. Fully dispatched funding can factually persist the existing FUNDED_K2 terminal status after authority expiry only after complete signed-identity/canonical-stable-receipt/K2 reconciliation. This does not revive spending authority or create an extra terminal status, journal rewrite/finalizer command or historical-case recovery.

Continuation still requires its own NEW exact authority and freshly proves every retained funding receipt/identity/K2, initial allocation and full bootstrap prefix. A terminal string alone is insufficient; partial/pending/unknown/missing or wrong identity/receipt drift/reorg/below-K2 prerequisites remain blocked without signer load. Whole-stage BOOTSTRAP's existing terminal-expiry behavior is unchanged; this continuation's independently reviewed readonly segment-finalization semantics are unchanged.

New consumer regressions use fake journals/clocks/RPC and an owned fake-key fork. They model all six funding dispatches before expiry and late observation of the sixth receipt, then no authority versus a NEW prefix-bound authority. They do not read or repair any real journal, resume old funding, mint a live packet or certify wall-clock Sepolia inclusion. Original PR85/PR86 accepted evidence remains historical at its recorded SHA; only the changed parent boundary and new prerequisite cases require re-review.

## PR88 whole-path timing follow-up

The new executor-only confirmed-prefix second-pass scheduling also applies to retained bootstrap campaigns, after the original serial first-pass/tail classification barrier. Per-identity receipt observations, source audits, state replay and all bootstrap boundaries remain unchanged. The funding V2 deadline contract is not inherited by bootstrap.

Bootstrap remains a separate timing gap: adapter canonical history reads every block and every transaction receipt, including unrelated traffic, then rereads every scanned header. Its history component is2L+T requests for L scanned blocks and T transactions, before original pinned confirmed/tip/historical source scans. Pinned-state validation is independent additional work. No history truncation, eth_getLogs-only shortcut, new cross-gate cache or pinned deployment-module change is made. [PR88 design/evidence](evidence/pr88-proof-deadlines/DESIGN.md) records safe scheduling opportunities and why this round does not claim bootstrap5/5/5/2 operational readiness. TIMING_NO_GO remains; schedule, six-signer execution and fresh authority remain separate decisions.
