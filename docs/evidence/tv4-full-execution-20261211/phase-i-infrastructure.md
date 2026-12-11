# Phase I — current read-only frontend/backend audit

Observed 11 December 2026, 14:31–14:34 UTC. The current prompt authorizes read-only access; it does not authorize startup, stop/reboot, service/container changes, downloader/CD, DNS, wallet, activation or cutover. No such action was performed. No tests/builds ran.

## Provenance and boundaries

Existing routes were taken from [OpenStack inventory](../../openstack-anvil-demo.md), [operator-start evidence](../tv4-architecture-20261210/operator-start-shutdown-diagnosis.md), and [original containment locator](../tv4-architecture-20261210/backend-containment-applied.md). SSH used existing authentication, BatchMode, ConnectTimeout=5 and StrictHostKeyChecking=yes; no host-key enrollment or credential discovery. [Structured audit](infrastructure-readonly.json) retains bounded commands, selected responses, timestamps and exit codes. Samples are non-atomic; guest clocks differ slightly from observer time. No environment, credentials, private configuration or database contents were exported.

## Current observations

| Area | Read-only result |
|---|---|
| SSH | Both documented ubuntu routes reachable: backend 192.168.248.217 and frontend 192.168.248.232. Boot times remain 10 December 02:54:17 and 02:54:01 UTC respectively. This is uptime evidence, not workload/stability acceptance. |
| Public frontend | Apex HTTPS 200 from Netlify; preview release/runtime HTTPS 200 with valid default TLS verification and Cache-Control no-store. Origin and public preview identity agree: source 64477556074863d5122dfe76452fbc1b6ba17849, run 48207926863, artifact 16238857261, digest sha256:ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64. Runtime remains explicit fixture, not Sepolia live. |
| Frontend units | nginx/cloudflared enabled+active; frontend CD timer disabled+inactive, service inactive. Origin listener 80, SSH 22; tunnel metrics loopback 20241. No downloader/check/apply command executed. |
| Public backend | Health and summary HTTPS 200, exact apex CORS origin, no-store. Both agree with loopback on chain31337/deployment dao-demo-anvil/H19/hash 0x25aaef1a0a1f9811aeb0bef2a6f9fb211214b515d0c676545628a4cfd7d43585/revision f6a85b70-b30d-4b15-9432-f7a364b71915. Database up/publication ready, but degraded/indexer lagging; last canonical check 30 November. K=0, not required Sepolia K2. |
| Decode/balance | Current health reports rawDecodeComplete=true, unknownTopics=0, decodeErrors=0, ignoredAncillaryEvents=16. Summary retains 10,000 BUD. Do not carry historical 16 unknown topics forward as a current observation, or mistake successful decode for fresh chain synchronization. |
| Backend containment | CD timer and old RPC proxy inactive+disabled; CD service failed, ExecMainStatus=1. Selected log confirms the existing fail-closed CI workflow guard. Docker/socket/containerd remain active+enabled: this is narrow writer containment, not full Docker containment. |
| Exact writer containers | Anvil 2933e617… exited2/restart=no/count14; indexer 4a11dee4… exited0/restart=no/count0. Historical restart count14 is not a currently observed loop. Original full IDs match. Neither was started. |
| Preserved services/data | PostgreSQL/API running+healthy; named and quick tunnel containers running. All four retain unless-stopped. PostgreSQL volume dao-demo-postgres-data created 25 November remains mounted read-write at /var/lib/postgresql. No volume/content/DB/reset/restore/migration changes or backup dump performed. Old pre-Compose API/indexer remain exited/unmodified with unless-stopped; broad recreation/restart is still gated. |
| Backend source identity | Guest checkout HEAD d63842ae50dc9a29a42529ce7cd08ca7c569759e is not proof of running image source. API digest abb9286f…; indexer digest 976415b7…. Container revision labels were empty. Installed agent SHA256 ecc01fd3… and Compose 75b4d91b… match historical observed hashes; no trusted-workflow repin. End-to-end release-to-image-source attestation remains unverified in this audit. |
| Backend listeners | API loopback3000, named tunnel metrics loopback20242. No matching host5432/8545 listener in scoped query. Quick-tunnel metrics binds wildcard20241: not proof of public reachability, but broader-than-loopback exposure requiring separately authorized hardening review. No listener/config change made. |
| Tunnel health | Named connector HA connections=4, public API and loopback succeed. Quick connector HA connections=0; its bounded log reports Unauthorized: Tunnel not found. Quick tunnel therefore is **not a verified rollback route** despite its container running. No token/DNS/restart action authorized. Historical named counters request_errors45/total53 are cumulative, not current error rate. |
| DNS | Recursive answers: apex A75.2.60.5, www CNAME dao-budget-simulator.netlify.app, preview/API Cloudflare A addresses, NS dina/donovan.ns.cloudflare.com. Observed remaining TTLs ~298–300s/NS600s are not control-plane metadata, original configured TTL, record IDs, or proof of tunnel ingress ownership. No DNS change. |

No current 530 was observed. Earlier 530/1033 snapshots remain historical; this collection makes no unsupported diagnosis of their origin. Current quick-tunnel failure has direct connector-log/counter evidence and is distinct from the working named route.

## Original containment artifact, not a reconstructed before-state

[Selected original files](original-containment-snapshot.json) were retrieved directly from the documented root-owned directory /var/tmp/dao-tv4-containment.gMpQt9, directory mode700 and files mode600. Original snapshot_utc is 10 December 03:07:38Z; after-file mtimes end 03:07:40Z. Each of eight original files has its content, metadata and SHA256 preserved; retrieval reads exited0. Timer/proxy enabled+active before and disabled+inactive after; exact exited Anvil/indexer policies change unless-stopped to no. Result text is APPLIED_SCOPED_CONTAINMENT_NOT_SEPOLIA_READINESS.

The original files do **not** contain historical mutation command exit codes or original container exit codes, nor unit-file byte backups. Do not invent them or relabel new retrieval exit0 as an old action exit0. Current container exit2/0 and current unit ExecMainStatus are separate observations. The original artifact remains untouched on the guest. FixPR92 received this locator/provenance to avoid duplicate host reads.

## Resource budget and remaining holds

Host sample: 8,214,233,088 bytes physical RAM; MemAvailable1,557,487,616; swap used8,353,226,752 of17,179,860,992; root6,995,763,200 bytes available/93%used. Memory PSI avg10=0 but I/O some4.33/full3.00 and CPU some10.03. Two one-second current vmstat intervals show swap-out0 then7648KiB/s; do not use the first since-boot row as current rate. Two QEMU processes observed. Host sudo failed exactly `sudo: a password is required`; no bypass, private Kolla/config read or no-OOM claim.

Backend guest: MemAvailable1,477,120,000 bytes, no swap, root12,826,525,696 bytes available. Frontend: MemAvailable308,830,208, swap33,644,544 used of536,866,816, root1,907,003,392 bytes available. These are small current samples, not accepted capacity for another stack, replay, build or concurrent CI. Keep builds on CI; no extra database/rebuild/workload launch on this host without an operator-approved measured resource budget. Existing data, volumes and swap remain intact.

**Disposition:** read-only access and existing narrow containment VERIFIED at sample time; public named API works but is stale Anvil, frontend is fixture; Sepolia cutover HOLD. Real manifest/five-role ABI/source provenance, fresh K2 registration/publication, operational schema fingerprint, independent acceptance, release attestation, resource approval and separate activation/CD/DNS authority are still required. See [prepared cutover runbook](sepolia-cutover-runbook.md). No full-stack or live deployment PASS is claimed.
