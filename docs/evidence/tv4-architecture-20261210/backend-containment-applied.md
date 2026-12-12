# Historical backend narrow containment — operator-reported, 10 December 2026

**Evidence attribution: selected original states retrieved; broader verification HUMAN_REPORTED / UNVERIFIED_BY_THIS_PACKET.** The actions and03:07–03:08UTC health results below preserve the operator's contemporaneous report. A separate11December14:33:13UTC read-only InfrastructureAudit collection retrieved [eight original root-owned selected files](original-containment-snapshot.json), retaining metadata timestamp03:07:38UTC, original file timestamps/modes/UIDs, before/after timer/proxy/container states, each content SHA256 and retrieval read exits0. This corroborates the recorded selected state transitions, not every action or health assertion. **Historical mutation command and container exit codes were not recorded**; retrieval exits must not be substituted for them. `runtime-readonly.json` remains the earlier02:04–02:08 pre-containment snapshot. No containment was rerun, no fresh/current health is asserted here, and broader PG/API/tunnel/VM/HTTP verification remains HUMAN_REPORTED/unverified. See the [time-scoped handoff](README.md).

Operator selected `authorize_scoped_containment` in the explicit terminal form during this continuation. Scope: snapshot nonsecret enablement/restart identities; no CD in flight; stop/disable only dao-demo-cd.timer and dao-demo-rpc.service; set restart=no only exact exited Anvil/indexer; preserve PostgreSQL/data/API/tunnels/Docker/VMs. No installation activation, spending, source/workflow pin, DNS, frontend CD or Sepolia deployment permission.

## Preconditions and rollback evidence

Guest192.168.248.217 via verified existing SSH, sudo noninteractive. CDservice ActiveStatefailed (not active/activating); both full IDs existed, stateexited/runningfalse and restartunless-stopped:

- Anvil2933e6174d41b2663b2a9aea54b7421d48b3167c2fecf74d24f205dcae8531d1
- Indexer4a11dee4ffb0aabad3cc113fe524e348d367d05e8bd9c2cbc00c7073c43c087e

Before mutation, root-owned restrictive snapshot `/var/tmp/dao-tv4-containment.gMpQt9` records timestamp, CDservice state, unit ActiveState/SubState/UnitFileState/FragmentPath/NRestarts and exact container names/IDs/restart/maxretry/count. No unit environment, credentials, container environment or database content exported.

## Actions actually completed

1. `systemctl disable --now dao-demo-cd.timer`.
2. Recheck CDservice stillinactive/failed; fail-stop if new in-flight work. Observedfailed, proceeded.
3. `systemctl disable --now dao-demo-rpc.service`.
4. Recheck each exact container stillexited/runningfalse; `docker update --restart=no <full-ID>` on only the two above.
5. Record after-state and APPLIED_SCOPED_CONTAINMENT_NOT_SEPOLIA_READINESS in snapshot.

No stop/restart of PostgreSQL/API/tunnels/Docker, no container recreation/removal, no PG/Anvil state write, no workflow repin, no service reset-failed and no VM power action. Old dao-demo-cd.service remainsfailed from original trusted-workflow guard; deliberately not hidden/reset. No new Anvil/indexer run.

## Operator-reported verification after final mutation

Approximately03:07–03:08UTC:

| Check | Observed result |
|---|---|
|Backend timer|inactive/disabled|
|Old RPCproxyservice|inactive/disabled|
|Old8545listener|No matching listener in scoped ss query|
|Anvil|exited/restart=no|
|Indexer|exited/restart=no; historical unhealthy flag retained|
|PostgreSQL|running/healthy/restartunless-stopped|
|API|running/healthy/restartunless-stopped|
|Named/quick tunnels|both running/restartunless-stopped|
|Backend SSH|PASS; uptime13minutes|
|Frontend SSH|PASS; uptime14minutes|
|Frontend CDtimer|inactive/disabled, unchanged|
|Public APIhealth|HTTP200; databaseup; degraded/stale chain31337H19 explicitly retained|
|Public frontendruntime|HTTP200; exact fixture/read-only config retained|
|Libvirt|bothVMsRUNNING|

Actual JSON assertions checked chain31337/H19/databaseup/statusdegraded after mutation; no fake Sepolia acceptance. Docker health is container-local and not current chain readiness. A single listener check is not a complete network-route audit.

## Rollback and remaining gates

Rollback requires separate explicit approval. Restore only exact recorded timer/proxy enablement and same-IDrestartunless-stopped metadata; restoration is not permission to start Anvil/indexer/CD or overwrite DB/source. Snapshot retained on guest. No rollback executed because scoped verification passed. Units/configuration files were not edited; only enablement/runtime state/restart metadata changed.

**HUMAN_REPORTED: CONTAINMENT_APPLIED / VERIFIED at approximately03:07–03:08UTC.** The newly attached original selected before/after states corroborate only the timer/proxy disablement and exact exited Anvil/indexer restart-policy changes. Historical mutation exits and broader operational verification remain **UNVERIFIED_BY_THIS_PACKET**. This is not full backend production acceptance or full Docker containment. Reported staleAPI remains explicitly Anvil-labelled and cannot serve as Sepolia. Old exited pre-Compose containers were reported unchanged. Future compose/CD recreation could recreate restart policies; the reported disabled timer does not authorize broad manual deployment/start.

At that historical window, fundingTIMING_NO_GO/stateUNKNOWN/active installation absent still held. Actual inactive helper validation and comparable timing observations were separate. The then-recorded PR93/94/95 review state is historical; the [handoff review refresh](README.md) records later exact-source approvals without granting installation/activation/spending authority. Backend workflow guard was reported fail-closed; no DNS/CD enrollment/main promotion was reported.
