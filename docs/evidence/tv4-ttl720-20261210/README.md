# SC10 TTL720 candidate — implementation acceptance, not activation

P0 ONLY. Candidate combines PR95 static preparation separation with a separately versioned720 execution path. **Production default480 remains unchanged; no active descriptor, fresh funding packet, signing, broadcast or deploy.** Exact previous PR95e22 remains historical approval target; new bytes require TV1/TV2 review.

## Versioned end-to-end implementation

| Binding | Production existing | Separate candidate |
|---|---|---|
|Profile|dao-budget-sc10-case-profile-v2 /480|dao-budget-sc10-case-profile-v3 /720|
|Funding authority|dao-budget-sc10-funding-segment-authority-v4 /480|dao-budget-sc10-funding-segment-authority-v5 /720|
|Timing policy|sc10-funding-222-timing-policy-v4|sc10-funding-222-timing-policy-v5|
|Installation descriptor|sc10-funding-222-approved-installation-v3|sc10-funding-222-approved-installation-v4|
|Fixed active path|funding-222-approved-installation.json|funding-222-ttl720-approved-installation.json|

Candidate profile SHA256 **3acb97c5c39431e8f8049970a132ab930f19c583daeaa0915b42d9bc3eb907df**, stored at `docs/evidence/pr88-readiness-preparation/profile-ttl720-candidate.json`. Only format/lifetime differ from approved480profile; case/campaign/source/map/initial accounting/funding rows/gas/fee/outflow/reserve are identical. This is not permission to reinterpret existing retained profile-bound history or start another campaign. Any old history mismatch HOLD; no migration/reset/adoption implemented.

Fixed candidate entrypoints:

```sh
python3 -I -B handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-controller.py prepare
```

The candidate controller selects only fixed720constants/profile/policy/descriptor before invoking the shared reviewed flow. No environment/CLI TTL/root/profile/ledger override. `human` remains a real execution command, NOT a rehearsal, and is NOT authorized by implementation review. Candidate public entrypoint validates candidate external descriptor before importing implementation. Current480shell/controller/public entrypoint keep480defaults and descriptorV3. Candidate descriptorV4 cannot be accepted by480controller; oldV3cannot install720controller. Engine V5requires profileV3/720; V4requires480. Existing raw authority history keeps original expiry/hash/lifetime. Case/bootstrap formats were NOT extended to720.

## Preserved security and freshness

- Original createdAt/expiresAt bound once, no reset/renewal. Monotonic elapsed clock/observed wall rollback fail-stop preserved.
- FUNDING2/2/2 unchanged. Starts1/3/5 are independently approved clean untouched suffixes after actual verified partial history, never a clean one-row schedule or6→8.
- Same raw-bound remainingPathBudget and exact300/240/120/30s engine admission floors; controller entry400s/private input300s unchanged. Eight pre-sign attempt/journal API calls×3s =24s remains charged once.
- Signed identity durable, no automatic successor/retry/resign/resend, exclusive actor/case fences, canonical receipt/index/hash binding, K2, whole-session identity/nonces/fee/outflow/deployer-reserve checks remain.
- Static local keystore-path selection happens before fresh reconciliation/READY. It opens no keystore and writes no signer config. Exact SHA review, owner authorization/config durability and repeated public/installation validation stay inside original grant. Signer unlock remains after its private gate.
-720 widens maximum authority exposure50% versus480; runtime still revalidates current nonce/chain/fees and rejects stale/mismatched state. Longer lifetime is not freshness or inclusion guarantee.

## All-prefix conditional horizon

Seconds, using the existing source-derived actual-engine fake traces. Includes400s entry floor after30s aggregate HUMAN, conservative300s private-input reserve,8/15writes and future120/30s capability floors. U is remaining nonoverlapping actual overhead plus selected safety margin; S is measured actual static selection moved outside window, presently unmeasured. Displayed figures do NOT silently set U=0/S=0 for operational acceptance.

| Fresh range | Mean required before U/S | p95 scenario required before U/S |480mean slack|480p95 slack|720mean slack|720p95 slack|
|---|---:|---:|---:|---:|---:|---:|
|0→2|430.000|485.546|50.000|−5.546|290.000|234.454|
|1→2|430.000|430.000|50.000|50.000|290.000|290.000|
|2→4|467.666|545.250|12.334|−65.250|252.334|174.750|
|3→4|430.000|445.731|50.000|34.269|290.000|274.269|
|4→6|513.649|610.657|−33.649|−130.657|206.351|109.343|
|5→6|435.154|478.616|44.846|1.384|284.846|241.384|

Mean267.3447759302325ms and p95wave380.276402ms are heterogeneous observations, not enforceable wave bounds. Operational slack additionally subtracts U and accounts for HUMAN/KDF/RPC/inclusion deviations from retained assumptions. Static selection savings are not double-counted against an aggregate30s assumption without component allocation. The raw selected187.657ms budget still enforces original first-sign254.475/269.112/284.500s for even starts; it is not repinned to a latency percentile. Longer720does not change those requirements.

## Enforceable controls and missing upper bounds

RPC per HTTP request15s abort, no automatic retry/backoff or provider failover. Bounded independent reads≤4. Authority checks after awaits and immediately before capabilities refuse exhausted windows. Receipt waiting300s then separate K2poll loop300s; these are not a300s total bound. Same-hash receipt polling is not resend. Last receipt/K2may factually finish after last authorized dispatch without granting another capability. Sustained timeout/correlated inclusion delay can still exceed720and produce partialHOLD; never claim guaranteed completion.

Actual inactive revieweddd9same-host measurements already obtained and reused, not rerun to hunt fast numbers:

- Descriptor validators1452–3114ms; real public whole-child3514–3715ms includes another validator. Do not add nested measurements.
- Actual disposable store on same ext4/device2054: maxobservedclaim79.951ms, attempt74.082ms, journal113.678ms, history21.533ms, finish34.490ms. Keep3000ms allowance; samples are not bounds. Fixed production ledger untouched.
- Postgrant source sequence has three standalone descriptor validations (before public verifier/private config/execute) plus public verifier child containing another validation and fullcheck; a component-sum sensitivity from observed min/max is roughly7.872–13.057s, NOT a measured composite bound. Exact candidate installation still must be measured after review. Config publication/history/localCPU/chain proof and owner margin are separate, not proven free.
- Generated-wallet funding loader218–273ms/six-signer1055–1141ms uses public-fakeN16384/r8/p1; not real-wallet KDF equivalence. No new six-signer campaign.

## Operator-authorized measurements and fail-stop observations

Operator explicitly granted deployer_unlock_only, authorize_fake_rehearsal and public_readonly_verification. Added isolated `scripts/sc10_unlock_only_benchmark.py` plus network/sign-denied worker. It validates real inactive revieweddd9installation, operator selects deployer local path, password only reviewed hiddenprompt/anonymousFD3, one decrypt, NEVER invokes returned signer, emits allowlisted timing JSON and child exits. No engine/RPC imports; no private output; child alarm120s, passwordprompt20s. Temporary owner-held config removed on exit; password never argv/env/file/chat. JS strings are not claimed securely zeroized; process exit destroys capability scope. This runner uses reviewed480loader bytes for KDF equivalence, not new720installation approval.

Real local commands (direct TTY, not pipe/tee):

```sh
python3 -I -B scripts/sc10_unlock_only_benchmark.py rehearsal
python3 -I -B scripts/sc10_unlock_only_benchmark.py unlock-only
```

Fake HUMAN rehearsal has no real packet/wallet/RPC/ledger. Initial operator reported failure at static selection; discovered an unnecessary60s preparation timeout, removed it because preparation is outside authority. Subsequent operator returned sanitized TimeoutError at synthetic_exact_review under60s; retain FAIL_STOP, not HUMANPASS or30s assumption. Rehearsal now uses320s candidate review budget (720minus400entry floor) only; actual publication/config overhead also consumes this budget, so320is not a human-only guarantee. Production exact review still checks actual strict remaining>400s after awaits. No retry/resume of any real authority occurred. Final automated realPTY regressions are not operator timings. Operator unlock reply was not a timing JSON; no KDF result inferred or retained from it. Real-wallet KDF/S/HUMAN/U acceptance remain unproved until valid bounded scoped results arrive.

## State/installation disposition

Separate authorized public read-only follow-up now obtained TWO equal SUCCESS incoming receipts on original block12279768/hash8805…b08, canonical index3 andK2. **RECEIPT_NULL_HOLD incoming proof gap CLOSED at observation**, earlier null cause unknown; no resend. Full evidence is `docs/evidence/tv4-ttl720-20261210/state-clearance.md` on operations branch. Incoming success does not clear outgoing-history continuity.

Fixed retained ledger/fences/public runs absent: confirmed prefixUNKNOWN, not0/first-use. Missing owner removed/restored/alternate/offline-signed history and writer-quiescence disposition remains HOLD. No fresh packet. Actual inactive revieweddd9descriptor/public checkPASS is480only; candidate720requires exact new reviewed helper, V4descriptor/profile/policy and independent inactive verification then separately authorized active publication. No active descriptor is created here. Activation request must name reviewed exactHEAD and state disposition; do not ask blanket activation while review absent.

## PR88 integration acceptance

Exactdd9 has TV1+TV2technicalAPPROVE, green CI, solethreadresolved. Operational HOLD is NOT an implementation merge blocker. PR88base is PR87, notDev. Dev integration would additionally bring46commits/300files from80→85→86→87. Missing scoped/exact prerequisite reviews: PR80current732 approvals ate844historical; TV1PR85ba411/PR861f504 dispositionsCOMMENT. Fresh prerequisite review requested; no silent base retarget or blanket approval. PR88implementation may be Ready while dependency acceptance is pending; no unreviewed stack merge or fabricated actualDevCI.

## Final focused verification

After final source edits:119Nodecases including allstarts0–5,720expiry/equality/late awaits/clockrollback/staleauthority/rawhash/profile-policy mismatch/partialK2/noresend/receipt-timeout and producer→enginecallers PASS;66existing HUMAN/FD/controller PASS;4candidatecontroller tests PASS;17installation schema tests PASS;3realPTY/privacy/rehearsal tests PASS. Separate agent selected historical101PASS population overlaps and is not added. Node24.15.0, umask077. Worker/public candidate syntax PASS. These are implementation proofs, not real-wallet/HUMAN/production timing GO. Hash inventory updated separately.

**Disposition: IMPLEMENTED/TESTED candidate720; review/activation/actual-state/real timing risk and funding authority still separate.** No unrelated infrastructure/frontend/otherPRwork in this P0session.
