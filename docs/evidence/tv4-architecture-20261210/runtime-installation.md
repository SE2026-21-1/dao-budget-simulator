# Runtime and inactive installation readiness — 10 December 2026

**Historical window, not the current handoff:** this report preserves the initial10December02:04–02:08UTC snapshot and subsequent offline checks. Later inactive preparation/validation, reachable operator-started VMs, same-mount measurements and operator-reported authorized containment are routed in the [time-scoped summary](README.md). Its “current,” absent-helper and HOLD/NOT AUTHORIZED statements below apply to this earlier window, not later records.

**RUNTIME_UNAVAILABLE / INSTALLATION_NOT_VERIFIED / ACTUAL_FUNDING_UNKNOWN_HOLD.** Runtime observations below are read-only, non-atomic, approximately 02:04–02:08 UTC. Subsequently authorized exact-reviewed-helper offline checks are recorded separately below. No VM/service/container/configuration change, authority/packet creation, wallet unlocking, broadcast, production activation, retained-state write or installation selection occurred. Tests used synthetic disposable identities only; no real signing, builds or package installation ran. Prior evidence and source were not edited.

New public evidence:

- [Read-only observations](runtime-readonly.json): permitted map, path identities, JSON-RPC results, domain/resource/HTTPS observations and explicit limitations.
- [Exact inactive descriptor candidate](installation-dd9fd14.candidate.json): public preparation bytes only; **not installed or validated**, not an authority or operational packet. SHA256 `f0a00646a40a743a19b26e1ca1500b25c1715612ff0ff199811f9e0166f50de8`.
- [Focused exact-reviewed-helper results](installation-offline-checks.json): real offline CLI validation,17 synthetic installation-schema tests,11 public profile/history-binding tests and5/5 freshly hashed approved artifacts. These are not active installation validation.

## 1. Current runtime differs from the earlier running snapshot

Authorized routes were discovered from existing `tv4-continuation-20261209/current-readiness.md`, `backend-readiness.vi.md`, frontend public evidence and `docs/stable-api-tunnel.md`. No credential/token files were opened. SSH used BatchMode, a five-second connection timeout and existing host-key verification; no host-key enrollment was attempted.

| Component | Current observation | What cannot be asserted |
|---|---|---|
| Backend libvirt domain | `instance-0000000c`, UUID `b9a59903-b03e-47b4-8b87-5a62e58c909e`: **shut off**, persistent, autostart disabled, no managed save; configured 2 vCPU / 2097152 KiB | Guest service enablement, container state, source/configuration identities and shutdown reason cannot be refreshed |
| Frontend libvirt domain | `instance-0000000d`, UUID `f2a0d14a-f508-4f41-9f4f-c99b50473d0e`: **shut off**, persistent, autostart disabled, no managed save; configured 1 vCPU / 524288 KiB | Installed release/runtime bytes, nginx/cloudflared status and guest OOM history cannot be refreshed |
| Backend SSH | `ubuntu@192.168.248.217:22`: **No route to host** | No guest command executed |
| Frontend SSH | `ubuntu@192.168.248.232:22`: **No route to host** | No guest command executed |
| API HTTPS | `https://api.dao-budget-simulator.xyz/api/health?chainId=31337&deploymentId=dao-demo-anvil`: HTTP **530**, Cloudflare **1033**, 02:05:39Z | Neither current API/PG health nor fresh indexer publication is demonstrated |
| Frontend HTTPS | `https://fe-preview.dao-budget-simulator.xyz/release.json` and `/runtime-config.js`: HTTP **530**, Cloudflare **1033**, 02:07:24Z | No current fixture/live/browser acceptance or served-release identity |
| Host control plane | libvirt read-only metadata accessible; Nova/libvirt processes visible; host Docker socket **permission denied**; OpenStack CLI absent from PATH | No current Docker/Kolla container inventory or authenticated Nova service health |

`virsh dominfo` prints configured “Used memory” even for these shut-off domains; it is not resident memory. A bounded process-name inventory found **zero QEMU processes**. These observations replace neither Nova power-state verification nor an explanation of why the VMs stopped. The earlier document's two-RUNNING-VM/API200 observations remain historical, not current acceptance. Do not boot a VM or daemon merely to obtain read-only guest information.

### Last known guest state — historical only

The prior running audit recorded backend `docker.service`, `docker.socket`, `containerd.service` enabled/active; `dao-demo-cd.timer` enabled/active (two-minute interval plus 15-second jitter); `dao-demo-rpc.service` enabled/active with `Restart=on-failure`. API, PostgreSQL, named and quick tunnels ran; indexer exited0; Anvil exited2 with historical restartCount14. Eight listed containers had `unless-stopped`; the earlier summary does not retain every container ID/name. No complete current eight-container inventory is claimed.

Source Compose names are `dao-demo-postgres`, `dao-demo-anvil`, `dao-demo-indexer`, `dao-demo-api`, `dao-demo-tunnel`, `dao-demo-named-tunnel`. Source topology is not proof of every deployed container or its present identity. PostgreSQL uses external volume `dao-demo-postgres-data`; Anvil binds the operator's state directory and writes periodically. Do not start either to reconstruct missing data.

Earlier frontend evidence recorded nginx/cloudflared enabled/active and the frontend CD timer disabled/inactive; installed fixture source `64477556074863d5122dfe76452fbc1b6ba17849`, archive digest `ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64`, run48207926863/artifact16238857261. Previous94100c3 release was retained. None was reread from the stopped guest. Do not call it currently served or tested rollback.

## 2. Containment impact and rollback boundary

Owner's existing containment disposition remains **HOLD / NOT AUTHORIZED / NOT EXECUTED**. Powered-off domains do not prove guest autostart containment: libvirt autostart disabled does not disable Docker restart policies, guest timers or native writers on a later authorized boot.

For a separately authorized operator, first obtain privileged **read-only** actual guest-root inventory without starting the guest, preserving original disks/state. Do not mount original filesystems read-write, repair them, or bypass missing privileges. Capture selected nonsecret unit/drop-in/enablement, container ID/image/restart identities, and confirm no CD work is in flight before proposing changes. Never dump full container inspect/environment or tunnel unit command lines that may contain credentials.

| Proposed separately approved action | Containment effect / collateral impact | Rollback requirements |
|---|---|---|
| Disable/stop only `dao-demo-cd.timer` | Stops future scheduled CD selection; does not cancel an already running agent or stop Docker restarts | Restore exact recorded enablement only after approval and review of in-flight state; do not blindly start CD service |
| Disable/stop only `dao-demo-rpc.service` | Removes legacy RPC proxy and may affect its users; does not stop API/PG or prove every RPC route contained | Restore recorded enablement/restart configuration only after approval; verify actual listeners and consumers |
| Change restart policy to `no` for **exact currently exited** Anvil/indexer container IDs | Prevents those specific containers' automatic resurrection; does not stop another chain/indexer launcher | Restore only recorded policies on the same IDs after approval; restoration is not permission to start Anvil/indexer |
| Full Docker/socket/containerd containment | Broad scope: on a running guest can interrupt API, PG and both tunnels, not just writers; not included in the narrow proposal | Requires separate service/data-impact plan and recorded state; no generic `compose up`, PG restore, database reset or hard reboot |

Keep API/PG/tunnels and retained PostgreSQL/Anvil bytes unchanged in the narrow plan. At present even that plan cannot be safely applied because current guest identities/configuration cannot be read. Restoration of a public installation pin or service enablement cannot undo chain transactions or recover lost historical state. Future authorized maintenance startup requires its own containment/resource/startup approval; there is no startup command or approval in this report.

## 3. Actual public funding state and incoming receipt-null

Public map SHA256 remains `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`: case `sc10-new-20261205t083534z`, chain11155111, owner dung0611, nine distinct public actors. Deployment source remains **`e17ef61a8a51518005c38b0808cdc06fe7a68bbf`**. No app/Dev/helper SHA substitutes for it.

### Read-only chain snapshot

43 PublicNode calls, concurrency at most4, zero retries, 02:06:30–02:06:36Z; endpoint `https://ethereum-sepolia-rpc.publicnode.com`. No `eth_send*`, estimate, signing, faucet operation or engine reconcile was invoked. Chain11155111/genesis `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9` matched. Anchor **H12306028 / `0x1f429a4d5af0fa67714efd7e7449027fbef2ff013f0057b6e2c1be03089fae1e`** was reread unchanged.

- Deployer balance at H: **80000000000000000wei / 0.08ETH**; other eight actor balances0.
- Latest/pending nonces: **0/0 for every actor**. These are separate time-varying reads, not atomic or first-use proof and not global mempool visibility.
- Four pinned-H code queries (deployer, A, C, outsider) failed RPC envelope validation. Other five returned0x. Error bodies were not retained by the bounded collector; no complete fresh actor-code PASS is claimed.
- Incoming faucet hash `0x3fad52d87fececb104a947f6363da81034615c106073176d3a73e001d98ded0d`: receipt **null twice**, with a state-reading interval between observations. Original inclusion block12279768 still has archived hash `0x8805bd919c12ec9f582d775ebbd2a13bd63e95a83af40323f33071b93bf9ab08` and contains the exact transaction hash.

### Is incoming receipt-null a policy blocker?

**It blocks a claim of fresh receipt-success verification; it is not, by itself, a new capital/accounting policy rejection or proof of an outgoing pending attempt.** The accepted allocation/incoming fee treatment is not reopened or silently weakened. The public descriptor/profile has no incoming-receipt field. The historical incoming verification already recorded direct0.08ETH native transfer, successful stable receipt, canonical membership and23descendants; faucet sender paid409404282051600wei, not the deployer. Retain that evidence unchanged as historical.

Current null must not be relabeled SUCCESS, pending, dropped or reverted. Matching canonical block membership plus current funds do not supply a receipt status or explain provider behavior; provider retention/indexing is an unproven explanation, not a finding. This incoming hash is not one of the campaign's outgoing signed identities. Conversely, any required current receipt/canonical/continuity proof that is unavailable remains **HOLD**, and null for an actual retained outgoing identity cannot authorize retry/resign/resend. No missing proof is synthesized from balance, nonce0 or this historical receipt.

Budget remains40572133875000000wei, funding gross cap2887513800000000wei and reserve-after-funding37684620075000000wei. 0.08ETH inventory does not raise the0.05ETH planning ceiling. No new capital acquisition or transaction is requested. The candidate profile retains its original initial-balance basis; observed incoming funds are not patched into profile bytes.

### Actual retained-state metadata

At02:06:12Z, `lstat` returned **ENOENT** for:

- Fixed active descriptor `PUBLIC/funding-222-approved-installation.json`.
- Fixed ledger `/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts`.
- Derived case fence `c8d0b7ff178b9bf223c98981c5bf7f0399d53911c0459c487fd7f591261c6ccd.attempt.json`.
- Derived actor fence `37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.actor-attempt.json` and same-key `.funding-continuation` directory.
- `PUBLIC/funding-222-human-runs`.

Here `PUBLIC=/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z`. The existing public December8 decision records zero retained entries at its sampled fixed store and **UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN**. No private keystore, password, backup, signer configuration or raw signed payload was read now. Missing paths supply no continuity/removed/restored/alternate-history proof. Current confirmed prefix remains **unknown**, not0 and not first-use. No claim/fence/history was created, adopted, migrated or reset. Launcher/writer quiescence is not established by domain shutdown or these absent local paths.

## 4. Exact inactive installation candidate — no activation

Externally specified helper resolved to **`dd9fd14a23515a66446b67d84e70f1c97cc98b32`**. No moving HEAD was selected. Its controller has no diff against the inspected timing checkout controller; schema remains14-field `sc10-funding-222-approved-installation-v3`.

Existing durable preparation:

`BASE=/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000`

- Existing inactive descriptor: owner0600/nlink1, device2054/inode2405464, SHA256 `0c21f94c7516ddf3dfebced012898ac5ef0999f9c011c26c0903cba8e3cca493`; still binds **15dc430591d7ffa0c1183935eec2fa83780032e6**, as does actual `BASE/helper` HEAD. It is preserved, not repinned.
- Existing `BASE/source-e17ef61` HEAD is exact approvede17. Root/.git owner0700 metadata was observed. The subsequent exactdd9fd14 offline CLI passed public profile/map/source/module/artifact-provenance validation; all five actual artifact byte hashes separately matched unchanged approved provenance. No installation trust/immutability assertion follows.
- Existing standalone `BASE/node-v24.15.0`: owner0700, nlink1, device2054/inode2360490; freshly hashed `d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c`. Prior version binding isv24.15.0; no runtime version/validator check ran now.
- `BASE/helper-dd9fd14` was observed absent. No helper clone, dependency copy or operational preparation directory was created by this assignment.

The new evidence-only candidate changes **only** helperSha to exactdd9fd14 and root to `BASE/helper-dd9fd14` from the existing public V3 descriptor. It preserves the original sourceRoot, Node path/hash/version, case/campaign/map/basis/profile/publicRoot/deployment source. Candidate profile SHA256 was freshly read as `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`. This candidate presently references an absent helper; its evidence-worktree location is not asserted to meet controller path metadata rules. **Do not pass it off as a usable installed descriptor.**

### Inactive preparation procedure for the authorized installation owner

This is preparation, not permission to mutate active paths or existing preparation objects:

1. Preserve all existing worktrees, old descriptor/helper/source/Node/dependencies and operational histories. Select only exactdd9fd14 and approvede17. Recheck canonical ancestor ownership/modes and absence of `BASE/helper-dd9fd14`; stop on drift or appearing objects.
2. With separately scoped preparation permission, create that new helper as an owned standalone detached **local clone**, exactdd9fd14, with no shared `.git`, gitfile, alternates, hardlinks or branch movement. Do not check out or repin `BASE/helper`. No network package install or lifecycle hooks. Use the established preparation convention, restrictive umask and new-file ownership, not chmod of shared ancestors.
3. Verify its root lockfile against the documented locked dependencies before any approved byte-preserving dependency copy. Retain a deterministic inventory and internal-link review. No dependency symlink into another checkout. Preserve the ten-module equality and full approvede17 source/compiler/artifact provenance validation; no compilation or artifact substitution.
4. Exclusively create `BASE/approved-installation.dd9fd14.candidate.json` owner0600/nlink1 outside the helper from the reviewed evidence candidate's exact bytes. Fsync file/parent; record SHA256/device/inode/owner/mode and canonical ancestors. Do not overwrite the existing candidate or fixed active name.
5. After inspecting imports/side effects, run only the real controller's `approved_installation(descriptor_path=...)` in process from `BASE/helper-dd9fd14`, with the real runner and controller-derived root. Then, if separately authorized, run the established cleared-environment public-only `start(['check'], {approve: realCandidateValidator})` harness. No substituted loader/source/RPC/engine, mock input, production override, authority or operational mode. The documented `check` returns before RPC/signers/claim/engine dispatch.
6. Record exact commands/exit/stdout/stderr and metadata outside the helper, keeping it clean. Failure is HOLD, never a reason to relax gates. The exactdd9fd14 export's synthetic schema tests and real offline CLI validation ran as recorded below; actual inactive descriptor validation and public-module installation check did not run. Even successful inactive/offline checks establish neither actual-state admissibility, active installation nor spending authority.

### Publication/withdrawal remain independently gated

No candidate was placed at the fixed active path, no active pin was selected and no installation was marked verified. Parent's authenticated GitHub update establishes TV1 and TV2 **APPROVED exact PR88dd9fd14**, including TV1's qualification that omitted claim/history/publication/controller/CPU costs are not free. Technical review is no longer listed as missing for that exact helper; it does not cover the new analyzer branch or grant installation/spending authority. Publication still requires owner model/partial-HOLD-risk acceptance, current actual-state classification and explicit exact-binding installation approval plus launcher/owner-writer quiescence. Retained/signed/pending/UNKNOWN state blocks both automatic publication and automatic rollback; current state is UNKNOWN/HOLD. Parent also reports TV1 APPROVED exact PR91c012 with zero open threads; this does not authorize agent installation or VM changes.

If separately approved later, use the existing durable installation procedure: hold validated canonical directory FDs, recheck exact approved candidate bytes/device/inode, ensure destination absent and same device, use Linux `renameat2(..., RENAME_NOREPLACE)`, fsync **both directories**, and verify same inode/nlink1/hash. Never overwrite/copy/link/symlink or cross-device fallback. Only the fixed-path `installation` validator is a publication check. Failure after rename preserves evidence and HOLD, not automatic reversal. A separately approved absent-baseline withdrawal reverses exactly those names under the same preconditions; it retains descriptor evidence and restores only active-path absence, not old authority/helper/profile or transaction state. Existing old conditional scripts bind old candidate identities and must not be reused fordd9fd14 without independent exact-binding review.

## 5. Resources, OOM visibility and benchmark permission

Host sample02:04:28Z: physical RAM8214233088bytes; MemAvailable1710469120bytes (~1.59GiB); swap3838357504/17179860992bytes used (~3.57/16GiB); filesystem90% used with10194571264bytes (~9.49GiB) available. Memory PSI avg10 some0.05/full0; I/O some4.54/full2.99; CPU some9.33. Two current vmstat intervals showed swap-in20/12KiB/s and swap-out0/0; first since-boot average was not treated as current rate. This short sample with **both guests off** proves neither two-VM headroom nor latency acceptance. No full builds, Docker starts, cache-drop, swap/flavor/disk changes, pruning or application/session termination occurred.

Kolla/Nova/libvirt-related process names were visible (one truncated `/var/lib/kolla/` name RSS41096KiB), but Docker metadata access was denied. No full process arguments/environment were dumped; RSS is not private resident/PSS or reclaimable-capacity proof.

`dmesg` was denied. Accessible kernel journal matching `oom-kill|Out of memory|Killed process` since December9 UTC returned no entries. `systemd-oomd` is enabled/active/running; visible current start01:48:48Z, no victim entry in the bounded service tail. **This is not “no OOM,” no complete previous-boot/guest kernel history, and no attribution of VM shutdown to OOM.** Guest OOM/resource data remains inaccessible while SSH routes fail.

**No production disposable same-mount store benchmark ran.** Reviewed documents authorize/document earlier fake disposable `/tmp` measurements and prior preparation copies, not a new benchmark under the actual fixed production store mount. No explicit scoped permission for that production-equivalent location was found. Existing store root is absent; creating it or probing it with retained writes would violate this read-only assignment. No production benchmark scratch store, claim, journal or residue was created; separately authorized synthetic test stores were temporary and cleaned. Future separately approved measurement must use a unique disposable directory on the approved mount, known-fake inputs, bounded seconds-only workload, no real fixed store/history/identity, exact cleanup and zero retained writes; observations must not become hard latency bounds or lower the reviewed allowance.

## 6. Exact reviewed offline verification — not installation

On the parent's explicit verification assignment, exported only committed public code/fixtures from **dd9fd14a23515a66446b67d84e70f1c97cc98b32** using `git archive`, into a temporary0700 directory. The current `dao-sc10-timing` analyzer candidate branch and its new unreviewed files were not executed or selected. No worktree, branch, active descriptor or existing preparation was changed. An existing owned dependency tree was linked only into this temporary export for module resolution; this is **not** an eligible installation arrangement. Export and temporary dependency link were removed after the checks. Exact argv/stdout/stderr/exits are in `installation-offline-checks.json`.

| Command on exact reviewed export | Observed result |
|---|---|
| `/usr/bin/python3 -I -B -W error::ResourceWarning EXPORT/handoff/sc10-funding-222/installation.test.py -v` | **17 PASS,0 FAIL**, exit0;0.440s subprocess wall |
| `NODE --test --test-concurrency=1 EXPORT/tests/sc10-readiness-bindings.test.mjs EXPORT/tests/sc10-readiness-profile.test.mjs` | **11 PASS,0 FAIL/SKIP**, exit0;7.026s subprocess wall |
| `NODE EXPORT/scripts/sc10_case_cli.mjs validate --profile EXPORT/docs/evidence/pr88-readiness-preparation/profile-candidate.json --accounts PUBLIC/accounts.json --approve-profile-sha256 71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a --approve-accounts-sha256 9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac --source-root BASE/source-e17ef61` | **PROFILE_VALID_NOT_AUTHORITY**, exit0;3.145s subprocess wall |

`NODE=BASE/node-v24.15.0`. Processes used a cleared public environment, no startup hooks/package scripts, no network/RPC or signer/engine dispatch. The real CLI `validate` retained exacte17 HEAD/tracked-source, ten reviewed helper-module equality and complete loaded source/compiler/artifact-provenance checks. Synthetic installation tests cover descriptor/schema/HEAD/dirty-tree/metadata refusals; their PASS is explicitly **not** the real candidate validator passing.

Fresh actual artifact SHA256 reads from `BASE/source-e17ef61`, each matching both unchanged public `artifact-provenance.json` and existing `local-components.json`:

| Role | Approved actual artifact SHA256 |
|---|---|
|GOV|`2f0eebd4583593eca0f9009030c871b28e0355d9c7e72f6f2dfdeef2c427e083`|
|BUD|`27fa532d74e721da2dc689af19cb103f46a416d4ec8f7dc4bc813e431307744f`|
|Treasury|`53b123e412e98882ae5551a3b270af6a81cc745b4326ca06f8cddd4bd52b25a2`|
|Timelock|`02f014ea3f462fa81ac005a066cc7850ac8ec5b1781d3ab29537b99fd42681be`|
|Governor|`c6cf4b707786f414dacd59ae63b46c30787fa317b529e2e3cb4ed5a6d0a87179`|

All five original public setup input hashes also matched their existing recorded bindings. The profile tests reproduce exactly the V1→V2 format and300→480 TTL semantic changes while preserving plans, budgets, source, map, nonces, initial balance basis and provenance; history-binding tests retain HOLD/refuse rebinding for existing evidence.

The real inactive validator still requires a separately prepared canonical standalone exactdd9fd14 checkout and external matching descriptor. Calling it against the current analyzer worktree would not prove installation: new untracked files violate its clean-tree contract, and path/admin metadata also require validation. Do not fake cleanliness, substitute candidate HEAD, override `root`, suppress failures or label an export as installed. No actual validator was invoked against that branch. Production same-mount benchmark permission remains absent; none ran.
Conditional real inactive validation command, **not run**, only after the separately authorized exact preparation steps above:

```sh
/usr/bin/python3 -I -B - <<'PY'
import json, runpy
base = '/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000'
ns = runpy.run_path(base + '/helper-dd9fd14/handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')
print(json.dumps(ns['approved_installation'](
    descriptor_path=base + '/approved-installation.dd9fd14.candidate.json'), sort_keys=True))
PY
```

This uses the actual controller-derived root and real Git/Node subprocess runner, not an override or mock. The referenced standalone helper and external descriptor do not yet exist. No success is predicted; full canonical metadata, exact clean reviewed HEAD, approvede17 source, Node and every fixed binding must pass. Existing old15dc validation outputs cannot be relabeled as this command's result.


## 7. Remaining decisions and verification

- **Current runtime:** unavailable; privileged read-only actual guest containment inventory/access and separately approved maintenance-start plan are needed. No frontend/backend/chain acceptance is established.
- **Incoming receipt:** preserve historical incoming accounting; fresh receipt proof unavailable, not an invented new capital policy. Required unavailable proofs and actual continuity keep HOLD.
- **Actual funding:** UNKNOWN/HOLD; neither nonce0 nor absent ledger proves first-use. No operational authority requested or granted.
- **Installation:** exactdd9fd14 evidence candidate prepared only. Existing inactive15dc and absent-active baseline preserved; no validation/activation performed.
- **Approval:** parent verified TV1+TV2 APPROVED exact PR88dd9fd14 and TV1 APPROVED exact PR91c012, threads0 open. Preserve TV1's omitted-cost qualification. Owner model/risk/installation decisions remain separate; dung0611 cannot self-approve. No approval is inferred for the new analyzer candidate branch. Bootstrap/deployment/manifest/backend registration/live frontend/main promotion are separate gates.
- **Checks run:** bounded Git identity/diff reads, `lstat`/public hashes, libvirt metadata, SSH connection attempts, public HTTPS GETs,43 authorized public JSON-RPC reads, host resource/process/visible journal reads; subsequently17 installation-schema tests,11 readiness-profile/history-binding tests and real offline CLI validation on exactdd9fd14. **Builds/linters/formatters/full suites: none.** No real installation/activation verification or production mutation.
