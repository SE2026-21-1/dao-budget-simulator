# FUNDING2/2/2 — TTL480 with runtime admission

The funding entrypoint now uses the committed TTL480 candidate end to end. It no
longer pins a TTL300 profile while demanding TTL480, and it no longer treats a
permanent `NO_GO` flag as the only valid new policy. The selected policy is
`OWNER_REVIEW_REQUIRED`, **not automatic execution permission or a Sepolia timing
certificate**. `prepare` performs offline checks and displays the proposal; it
never creates an authority or asks for a password.

## Fixed bindings and installation

- Candidate: `docs/evidence/pr88-readiness-preparation/profile-candidate.json`,
  SHA256 `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`.
- Case: `sc10-new-20261205t083534z`; campaign:
  `sc10-new-20261205t083534z-funding-222`; original boundaries 2/4/6.
- Source: `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`. Accounts, artifacts,
  operation identities/nonces/values, gas/fee caps and cumulative reserves do not
  change. The old public handoff and all its file hashes are still checked. Its
  profile is preserved; the CLI explicitly selects the separate committed candidate.
- This entrypoint requires external installation format
  `sc10-funding-222-approved-installation-v3`, bound to this candidate, an explicitly
  reviewed clean helper HEAD, trusted Node24.15.0 bytes and a separately isolated
  sourceRoot at the same deployment commit. Helper/source Git administration must
  be standalone and trusted; V1/V2 descriptors cannot install this revision.

The runtime does not generate/apply an installation descriptor. A durable inactive
candidate is prepared separately for review, never published to the active path.
Changing helper/profile does not adopt retained history: the same fixed case and
actor fences are used, and any incompatible/missing/unsealed/UNKNOWN predecessor
continues to HOLD. Existing operator preparation/binding procedures remain relevant
for state classification; their descriptions of the old hard-coded wrapper are
historical. Never delete/reset a fence or create a different campaign to enter.

## Actual admission rules

All values below are **selected reviewable reserves**, not measured upper bounds.
They make the runtime refuse slow work rather than requiring a claim that future
RPC, KDF, fsync and inclusion delays have a proven global bound.

| Boundary | Remaining authority time |
|---|---:|
| After exact owner review/config persistence, before engine | more than 400s (offline verify) |
| Actual password consumer before/during input | at least 300s |
| Engine claim after initial fresh proof | more than 300s |
| Engine private capability after persistence/fresh proof | more than 240s |
| Each signing capability after persisted intent/fresh proof | more than max(120s, raw-bound remaining-path budget) |
| Post-sign gate and immediately before dispatch | more than max(30s, still-pending raw-bound budget) |

`public-core.mjs` embeds exact deadlines and `remainingPathBudget` in the raw
V4/480 authority. PolicyV4 displays those assumptions before ACK. Producer,
controller/offline verifier and engine reject missing/substituted budget,
deadline, prefix or operation order. V4 fixes the raw model parameters; changing
those requires a new policy version/review, not an override flag. Existing V1/V2 TTL300 and V3
TTL480 evidence remains readable with original raw bytes/hash/expiry.

First-sign floors for prefix0/2/4 are254.475/269.112/284.500s; second-sign floor
remains120s. The ledger propagates each future capability's floor in addition to
remaining proof/signing/durability, inter-row inclusion/K2/poll and final30s reserve.
After work is reached, later guards remove those completed stages, not count them
again. Final K2 after the last dispatch is excluded because it grants no new send.
See [the formula/source mapping](../../docs/evidence/pr88-remaining-path/DESIGN.md).

Authority/packet persistence consumes the same original TTL and is checked before
returning a grant. Entry is checked strictly again after local file I/O and
installation/pipe setup, immediately before engine spawn. Password-consumer
identity observation is followed by a fresh clock check before prompt/delivery;
a slow observation cannot borrow a stale300s result. Pipe setup failure closes the
owned log FD. F88 terminal restoration/flushing and borrowed-FD rules are unchanged.

The 400-second entry floor limits exact grant review and configuration persistence
to under80 seconds after creation. Static keystore-path selection now occurs
before fresh reconciliation and READY, without opening the keystore or writing
signer configuration. It has no authority TTL to extend. The 300-second password floor is deliberately stricter
than the engine's240-second private boundary. The120-second floor alone was not
enough to cover the modeled remaining two-row path; V4 now refuses before signing
when the larger raw-bound budget does not fit. These are reviewable assumptions,
not measured network/KDF/store bounds. Delays/crashes after admission can still
cause partial-HOLD. No signed transaction is retried, replaced or re-signed.

Funding models retained from earlier evidence (270.352/306.194/347.103 seconds)
remain scenarios with assumptions, not a new end-to-end measurement. Operator
smoke/calibration remains component evidence, not a full-loader/store bound.
Bootstrap timing is explicitly separate; this funding path does not grant any
bootstrap authority or certify 5/5/5/2.

## One explicit attempt

1. Validate external V3 installation before importing helper code.
2. Offline-check the original handoff, exact candidate and V4 timing/budget policy.
3. `prepare` stops after displaying `TIMING_REVIEW_REQUIRED_NOT_AUTHORITY`.
4. A human execution separately requires `ACK TIMING AND HOLD`.
   Select the local keystore path before reconciliation/READY; no file is opened,
   signer loaded or private config written by this selection. This candidate
   preparation-order change requires independent review; it is not installed.
5. Reconcile the actual fixed retained store. Complete/UNKNOWN/pending/missing/
   unsealed/reorg/binding-conflict states stop; no assumed-empty planning proof.
6. `READY FOR ONE FUNDING SEGMENT` permits preparation of one fresh exact
   authority. The human must separately type its full SHA256 to authorize it.
7. Persist the full owner-authorization record; verify exact authority, deadlines
   and remaining time offline, then persist the selected path's private configuration.
8. The engine persists attempt/journal and rechecks public state before the lazy
   FD3 consumer opens. The broker then prompts for the password with F88 cleanup.
9. Deadline/state/fee failures stop at the current boundary. A post-sign failure
   retains identity and HOLD. Late factual receipt completion grants no new send.
10. There is no automatic successor, refresh, reset, migration or bootstrap.

A manually configured legacy `NO_GO` still stops before acknowledgement/private
input. Legacy V1/V2/V3 policies cannot enable this new remaining-path producer.
Unknown or malformed policy data is refused rather than replaced with defaults.

## Focused verification

Node24.15.0 and Python3, fake input only:

```sh
node --test handoff/sc10-funding-222/dao-sc10-funding-222-public.test.mjs
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py
node --test --test-concurrency=1 tests/sc10-authority-ttl480.test.mjs tests/sc10-deadline-admission.test.mjs tests/sc10-readiness-bindings.test.mjs tests/sc10-readiness-profile.test.mjs
node --test tests/sc10-funding-remaining-path.test.mjs
```

New integration tests execute the actual producer/engine across all three
boundaries using public fake keys and in-memory RPC/store; they prove wiring and
no duplicate sends, not real-time Sepolia admission. Negative tests cover every
selected margin, signature/HOLD preservation and deadline substitution. PTY tests
retain the original cancellation/cleanup guarantees.

No real wallet, retained operational store, RPC endpoint, live authority, installed
pin, source contract or bootstrap schedule is changed by the development/test work.
The runtime delta requires independent review; earlier approvals are not transferred.

## Runtime completion follow-up

The [runtime-completion packet](../../docs/evidence/pr88-runtime-completion/README.md)
records the additional clock/policy/recovery fixes, focused regressions, all three
modeled funding paths and inactive installation preparation. Post-sign failure
sealing now requires matching durable journal/attempt evidence; recovery that
retains a signed hash records that fact, otherwise the state stays unsealed HOLD.
No recovery path signs or sends again. These changes require their own review.

## Remaining-path follow-up

[pr88-remaining-path](../../docs/evidence/pr88-remaining-path/README.md) records
the new raw-bound admission contract, before/after regressions, measured/model/
unknown separation and durable isolated candidate. Prior runtime reviews remain
scoped to their original HEAD; this delta requires independent disposition.

## Architecture candidate

`scripts/sc10_timing_candidates.mjs --output <new-file>` traces all six supported
starts0–5, including explicitly authorized clean odd suffixes, through the actual
synthetic engine. Funding6→8 does not exist. It compares480/600/720/900s without
changing the accepted V4/480 policy. Omitted post-grant costs and owner margin
remain explicit unknowns; positive conditional slack never produces operational GO.

### Inactive V6 HUMAN/controller candidate

The fixed `dao-sc10-funding-222-ttl720-v6-controller.py` and
`dao-sc10-funding-222-ttl720-v6-public.mjs` entrypoints require their own external
`sc10-funding-222-approved-installation-v5` descriptor at
`funding-222-ttl720-v6-approved-installation.json`. None is published or activated
by this change. The existing shell/480 defaults and TTL720/V5 entrypoints keep
their original versions and execution command; there is no CLI/environment
upgrade, downgrade or automatic fallback.

Timing-policyV6 emits only raw funding-authorityV6 under the unchanged profileV3
hash. Its exact `sharedDeadline` object binds the original `expiresAt`, never a
new window. The controller invokes only `execute-deadline-segment`; V5 authority,
V4 installation descriptors, extra deadline fields and reset expiries are refused
on this route. V6 cannot enter the historical `execute-segment` route.

The400s execution/300s password-consumer reserves, HUMAN30s/loader20s assumptions,
120s next-sign/30s dispatch floors and FD3/20s hidden prompt remain. V6 adds
monotonic controller checks, shared engine read/confirmation expiry and draining
of noncancellable signer/durability work; expiry cannot guarantee immediate
physical completion or justify a resend/successor. Every installed tracked
policy/entrypoint is bound by the externally approved clean helper HEAD, trusted
Node bytes and isolated original-source checks, not a runtime-selected hash.

Raw remaining-pathV1 stages remain the exact engine contract. The additional V6
canonical-confirmation RPC dependency wave is already included once in the actual
engine horizon analysis (worst-prefix p95 horizon611.03770572s); do not invent a
second wave allowance or call the raw stage model a full completion bound.
Corrected identified omittedU is27.277786s+unknownR, not a certified allowance.
Independent review, original-history continuity and timing-risk acceptance remain
mandatory; no policy artifact, synthetic test or positive conditional slack is
authority, bootstrap deadline support, operationalGO or activation.
