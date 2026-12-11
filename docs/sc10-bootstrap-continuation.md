# SC10 bounded bootstrap continuation — review candidate

**Current PR88 policy delta:** owner-selected target TTL480 is implemented through profile-v2/bootstrap-authority-v2 (whole-stage case-authority-v2). Legacy TTL300 formats and historical timing analysis below remain unchanged. No accepted profile/helper/campaign or funding prerequisite is migrated;5/5/5/2 remains separately unproven. See [authority policy](sc10-authority-policy.md) and [TTL480 evidence](evidence/pr88-ttl480/README.md). TIMING_NO_GO remains.

## Inactive TTL720 compatibility candidate

The separately reviewable bootstrap720 candidate adds one explicit wire version,
not a new authority producer or active configuration:

|Approved profile|Bootstrap segment authority|Maximum original lifetime|
|---|---|---:|
|`dao-budget-sc10-case-profile-v1`|`dao-budget-sc10-bootstrap-segment-authority-v1`|300s|
|`dao-budget-sc10-case-profile-v2`|`dao-budget-sc10-bootstrap-segment-authority-v2`|480s|
|`dao-budget-sc10-case-profile-v3`|`dao-budget-sc10-bootstrap-segment-authority-v3`|720s, inactive candidate|

Each authority version accepts only its paired profile and exact policy lifetime.
V3 retains the V2 field schema, including the original `createdAt`, `expiresAt`
and `maxAgeSeconds`; it does not add deadline-policy fields or rewrite raw grants.
Historical300/480 semantics and retained histories remain unchanged. Whole-stage
case-authority-v3 is not introduced.

This is **historical bootstrap TTL admission with a separately approved720s wire
version**, not the funding V6 shared-deadline executor. Bootstrap does not inherit
V6's shared absolute RPC/receipt/K2 deadline, cancellation or remaining-path
budget. Existing before/after-await expiry and monotonic rollback gates still
apply. A factual final K2 receipt may be reconciled after the grant expires; it
does not renew authority or authorize another signature/send. Bootstrap timing
and5/5/5/2 feasibility remain separate unproven risks.

Actual complete funding V5 or V6 evidence can be consumed under the **same
original profile-v3 bytes and approved hash** through bootstrap0→5→10→15→17 and
read-only manifest export. There is no switch to profile-v2, funding fabrication,
history migration, refreshed expiry or implicit successor. Retained raw funding
and bootstrap grants keep their original lifetime and byte hashes.

The focused `bootstrap720` cases in `tests/sc10-manifest-export.test.mjs` exercise
both actual synthetic funding executors, all four bootstrap boundaries and the
real manifest exporter with the original e17 source/runtime/role/five-ABI gates.
They also reject incompatible profiles, policy/raw-hash drift, expiry, rollback
and invalid retained authority histories. Synthetic RPC, fake keys and in-memory
leases prove only this compatibility path, not real-chain execution, production
ledger durability or operational timing. Existing retained-ledger/source/caller
and historical TTL regressions remain required alongside these cases.

No bootstrap authority producer, active configuration, wallet unlock, live
funding/sign/send, installation, deployment or activation is supplied or
authorized. Independent review and explicit fresh authority remain separate;
**TIMING_NO_GO remains**. The case/account/nonces and timing tables below describe
their original historical population, not a migrated profile or720s acceptance.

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

Historical format `dao-budget-sc10-bootstrap-segment-authority-v1` binds campaign ID, case/map/profile/source/helper, full original budget/caps, exact funding-journal digest, previous append-only history digest, fresh independently reconciled prefix-proof digest, from/to prefix, raw authority hash and canonical anchor. V1 grants expire in at most300s; V2/V3 have only the paired maximum lifetimes listed above, never extensions of an existing grant. K2 remains two descendants. The next target is the first boundary among5/10/15/17 greater than the proven prefix. A clean handled expiry at prefix2 may be reviewed for a NEW explicit grant2→5, not replay0→5 or automatic resume.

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

### Read-only actual manifest export

`sc10_bootstrap_continuation_cli.mjs export-manifest` uses the same immutable
profile/accounts/source/funding/helper/campaign flags as `reconcile`, plus
`--approve-history-sha256` (the explicitly approved retained history digest from
reconciliation) and `--output` (an absolute **new directory**). It takes no fresh
funding/spending authority, signer configuration or password. No signing, sending,
history/journal mutation, migration or operational installation is performed.

Only actual complete seventeen-operation receipt reconciliation can produce the
Sepolia `DEPLOYED_K2` manifest. Export freshly repeats the complete campaign,
funding/accounting, exact e17 compiler/source/runtime/roles and canonicalK2 gates,
including final receipt/header rereads. Partial, signed/unknown/pending tails,
unsealed history, mismatched approvals and reorgs refuse without a bundle.

The bundle contains `manifest.json`, five full compiler `abi/<key>.json` files,
`proof.json`, `provenance.json` and `complete.json`. Accept it **only** if the
completion marker exists and every listed byte digest matches; the marker is an
exclusive atomic link of a fully synced file, followed by directory fsync.
Existing output paths/symlinks refuse. A failed write may leave partial output or
an uncertain completion: preserve the new directory, inspect the marker/digests
and never overwrite it or assume that an error removed an already linked marker.
The manifest retains original source provenance, all seventeen labeled records,
actual creation coordinates and the final source audit H/hash/tipCheck separately
from the adapter anchor. This is not DB registration, serving/demo/release
acceptance; synthetic fixtures are never evidence of a real deployment.

#### Export implementation readiness and Draft exit

PR94 is an **implementation review candidate**, not evidence that a live export
exists. Synthetic protocol/owned-fork bundles prove only the tested exporter path;
they do not establish the real case reached all17K2, grant execution authority or
remove TIMING_NO_GO. No actual deployed bundle, live signing, wallet unlock,
broadcast, DB registration or production activation is claimed by this change.

Before asking to leave Draft, attach results at the exact candidate SHA for the
focused manifest/source/retained-history tests and the owned-fork completion +
post-reorg export refusal. The owned-fork job must run (not skip) with explicit
read-only upstream permission, deterministic fake actors and an owned local
Anvil; record actual checkout SHA separately from the PR head. Existing full
continuation fork tests are CI evidence, not a request to run an expensive fork
locally or weaken canonical/source gates to make timing fit.

Independent review must accept this delta: TV1 checks no signer/authority path,
fixed retained-history read boundary, new-output-only durability and fail-stop
behavior; TV2 checks approved e17 source/five complete compiler ABI identities,
chain/genesis/CREATE/receipt/canonicalK2 proofs, unchanged cumulative funding
accounting and complete manifest coordinates/labels/final audit provenance.
The author account `dung0611` cannot supply its own approval. Required independent
approval/checks and the parent's integration decision remain pending; do not
mark ready or merge on the strength of synthetic PASS alone.

Suggested reviewer request:

> Please review only PR94's read-only complete-bootstrap manifest export at the
> exact candidate SHA and attached check SHAs. TV1: retained-history immutability,
> no private/sign/send capability, exclusive synced bundle/commit-marker and
> failure preservation. TV2: exact approved e17 source + all five full ABI
> digests, signed receipt/canonicalK2/CREATE identity, funding reconciliation,
> complete source manifest and separate adapter/source audit anchors. Please
> state approval or remaining findings explicitly. This request is not live
> execution/export acceptance, TTL/schedule approval, DB/demo/release acceptance
> or permission to activate production.

For a later authorized **read-only actual export**, independently reconcile the
real retained campaign and approve its exact history digest alongside the
unchanged profile/accounts/funding/helper bindings. Use the exporter only from
the exact clean approved helper checkout against the approved clean e17 source
with its original artifacts, with a canonical absolute new output directory.
No authority, signer-config, password, ledger override or recovery flag belongs
in this command. Preserve any refused/partial directory; never reset history.
At handoff, verify `complete.json` has status `COMPLETE`, its provenance digest
matches the exact `provenance.json` bytes, and its output table covers
`manifest.json`, `proof.json`, `provenance.json` and exactly
`abi/{GOV,BUD,Treasury,Timelock,Governor}.json`, with matching byte counts/digests.
Check each ABI digest against the manifest's approved artifact provenance,
manifest status `DEPLOYED_K2`, all17 labeled transactions/receipts, actual five
creation coordinates, bindings and both final source-audit anchor rechecks.
Acceptance is for that observed bundle only, never a future canonicality promise
or an implicit downstream registration/serving approval.

Attempt/intent exists before private/sign capability; exact signed identity persists before single broadcast. Journals and seals fsync actual bytes, not caller-provided replacements. Unsealed crash is intentionally HOLD; this candidate does not fabricate closure to claim all crash cases are recoverable. Persistence assumes honest Linux filesystem fsync/rename and trusted same-UID host; it is not anti-rollback storage, hardware-attested telemetry or power-cut proof. JS memory erasure is not guaranteed. Process-kill simulations and injected I/O failures must be labeled separately from actual power-loss testing.

## Original accounting remains cumulative

The same immutable30rows cover6native prefunds+17bootstrap+7demo. Six principals plus funder-paid gas count as external funder outflow once; subsequent bootstrap/demo sender gas spends those already-prefunded allocations, not a second funding principal charge. Reconcile gasUsed×effectiveGasPrice from every retained exact signed receipt and reserve all untouched original rows at their full padded gas×cap. No new segment receives a new0.05ETH allowance, resets prior consumption, changes values/nonces/gas limits or spends demo reserves. Governor gas35325107 retains20%padding; block/admission gates and each new pending-state estimate remain mandatory.

N1 producer planning proposal remains0.040572133875ETH total, including independent5%reserve beyond20%gas padding, cap500000000wei/gas, below0.05planning ceiling. This is not accepted budget, available funds or authority. No new estimate/budget is asserted by segmented fake-actor tests. Fee selection for BOOTSTRAP follows e17 gasPrice/cap semantics, not funding12.5%floor. Signed price cannot change later.

## Historical TTL300 timing assessment, not inclusion guarantee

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
