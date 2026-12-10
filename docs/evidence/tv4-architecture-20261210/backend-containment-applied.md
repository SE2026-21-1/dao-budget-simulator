# Backend narrow containment — authorized and applied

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

## Actual verification after final mutation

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

**CONTAINMENT_APPLIED / VERIFIED in this narrow scope**, not full backend production acceptance or full Docker containment. StaleAPI remains explicitly Anvil-labelled and cannot serve as Sepolia. Old exited pre-Compose containers unchanged. Future compose/CD recreation could recreate restart policies; timer disabled but broad manual deployment/start remains separately gated.

FundingTIMING_NO_GO/stateUNKNOWN/active installation absent still hold. Actual inactive helper validation, comparable timing observations and review gates remain separate. PR93/94/95 unchanged/no peer approvals. Backend workflow guard remains fail-closed, no DNS/CD enrollment/main promotion.
