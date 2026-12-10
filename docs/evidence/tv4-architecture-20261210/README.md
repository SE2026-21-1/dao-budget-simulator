# TV4 current operational handoff — 10 December 2026

**TIMING_NO_GO remains; executable remediation is PUSHED, not operational GO.** [Architecture candidate PR95](https://github.com/SE2026-21-1/dao-budget-simulator/pull/95), exacte22de32699f85c4fe121460296d123c1f85e3bc9, preserves PR88dd9fd14 unchanged and its TV1/TV2 approvals. Candidate separates static local keystore-path selection from the fresh authority window; no pre-unlock/private-config/authority change. All six funding starts and conditional480/600/720/900 horizons are emitted by actual synthetic-engine traces. Omitted production costs/margins stay unknown. Full comparison, trust boundaries and independent reviewer decisions are in [the exact proposal](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e22de32699f85c4fe121460296d123c1f85e3bc9/docs/evidence/tv4-architecture-20261210/README.md).

## Read-only state / installation / infrastructure

[Current actual observations, risk disposition and rollback-ready procedures](runtime-installation.md), [JSON](runtime-readonly.json), [inactive exact-reviewed-helper candidate](installation-dd9fd14.candidate.json), [offline installation checks](installation-offline-checks.json).

- Both libvirt VMs now SHUTOFF, SSH unreachable, public frontend/API530/1033; no start/stop/reboot attempted. Earlier RUNNING/API200 is historical. Host sample1.59GiB available RAM,3.57GiB swap used,9.49GiB free disk;0QEMU. Kolla/Docker/OOM visibility incomplete; no no-OOM claim.
- Active descriptor absent, old inactive15dc preserved. Prepared evidence-only exactdd9fd14 candidate; helper target absent.17installation schema tests,11profile/binding tests, actual public CLI PROFILE_VALID_NOT_AUTHORITY and5/5artifact hashes pass againste17. **INSTALLATION_VERIFIED=NO**. No installation activation authority or quiescent/history clearance.
- Incoming receipt null twice; exact old transaction is in matching canonical block12279768. This does not imply unsent/failed/resend. Historical successful receipt remains historical; current receipt-success unavailable. Current0.08ETH and nine actor nonces0/0 do not prove first-use. Missing ledger/fences remain UNKNOWN/HOLD; some current actor-code RPCs failed. No fresh packet produced.
- Same-mount store/real-wallet unlock/HUMAN rehearsal unavailable within current permission. Synthetic N16384/r8/p1 calibration is not real-wallet verification. No retained journal writes, wallet unlocks or production-store benchmark.
- Backend containment remains HOLD/NOT AUTHORIZED. Exact current container inventory cannot be read with guests off. Historical narrow candidates: dao-demo-cd.timer, dao-demo-rpc.service and exact exited Anvil/indexer IDs; preserve PostgreSQL/data/API/tunnels. No workflow-guard bypass. New safe offline inventory/startup needs separate scoped approval.
- Frontend installed remediated agent/policy migration cannot run with guest off or without installation permission. Preserve disabled CD timer and fixture/read-only; never use old downloader for a new release. Human visual acceptance remains operator-owned.

## Implementation delivery

| PR | Exact source / result | Gate |
|---|---|---|
|88|dd9fd14, TV1+TV2 exact technical APPROVED;0open threads; associated CI green|Draft; timing/state/install/owner decisions separate; base87 notDev|
|95|e22de326, new candidate PUSHED;66HUMAN+43producer/candidate+17installation tests PASS,11handoff hashes match|Draft;TV1/TV2 requested; no production TTL/installation change|
|93|80cb72ad6865cf5a2595805d0f82dc8162b9a7ef PUSHED; preserve original registration failure/discard uncertain rollback session; requested atomicity/concurrency cases|Final typecheck+11unit PASS. Actual isolated PostgreSQL16.2 with fsync/synchronous_commit/full_page_writes ON2DB PASS on unchanged production/DB-test bytes. First3522643 CI failed new-test TS2532, corrected80cb; new-head CI/review pending. No serving DB change|
|94|7cdba93c8153fac659983e958417cb8dfbcded5c PUSHED; compare full receipt reobservation; chain/CREATE/K2/late-drift rejection, fork export/reorg assertions|35focused PASS+1fork-permission guard PASS locally; actual new fork assertions await automatic CI. Implementation ready for independent review, not live-export readiness|
|91|c012aa91 TV1APPROVED; both reviewer-owned findings now resolved by reviewer;TV2 scoped COMMENT|Remaining requestedTV3 review not substituted; no merge or installed migration|
|92|This packet updates actual changed observations; historical evidence untouched|Independent review pending; no operational mutation|
|89|7c5dc37 independent TV4 exact-head APPROVE after reviewing two factual dated paragraphs versus previously approvede2cf882|Draft/group scope not selected; docs approval not release|
|90|e21284ed TV2exactAPPROVE;TV3 request still outstanding|No blanket merge|
|75/80/81/76|75a54 exactTV1/TV2 approvals butDraft;80current732 approvals ate844 are historical;81exact3619TV4approval butDraft;76Netlify failures/owner gate remain|No blanket approval or failed-check bypass|
|52/62/73|main-promotion and optional What-if scope still Draft/group-owned|No promote main, no group scope decision fabricated|

No PR merged in this continuation, so **no new actual Dev merge SHA/CI exists**. Dev remains64477556074863d5122dfe76452fbc1b6ba17849; mainad8c6cf17cced35c8ced5d6fcc5178b3f65892e4 at refresh. No force push, ancestry rewrite, deletion, runtime install, VM action, DNS/CD timer change or main promotion. A stale transient git credential-helper path caused initial normal-push failure; per-command current gh credential helper fixed pushes without global auth/config changes. Initial failed push/CI is not a PASS.

## Sepolia preparation and end-to-end dependencies

Reuse existing approvede17 source and manifest schema, not a second configuration convention:5creates GOV/BUD/Treasury/Timelock/Governor, approved constructor links/roles/nonce/gas policy,17bootstrap operations/final role audit andK2. No actual five deployment addresses/receipts/manifest exist. PR94 exporter must consume actual complete retained history; templates/predictions cannot satisfy it. PR93 preparation registers5serving roles atomically while preserving4raw-ingest scope.

After separately authorized deployment: export verified manifest+fiveABIs; use distinct Sepolia chain11155111/deployment/database scope and migration fingerprint, not staleAnvil31337. Verify raw canonicalK2/checkpoint, recovery/publicationH/hash/revision, six readAPI endpoints/CORS and same-Hfrontend. Only then build explicitly live frontend and test wallet/network/transaction guards, E2E/recovery and visual acceptance. Do not create placeholder addresses, seed fake live data, start old indexer or reset existingPG. Backend trusted-workflow acceptance, CD enrollment, DNS cutover, release/main remain separate permissions.

## Required reviewer/operator decisions

1. TV1/TV2 review only PR95new controller/preparation/model delta; do not reopen accepted PR88custody/allocation/source merely to repeat tests. Choose an explicit nonoverlapping measurement/margin/HOLD-risk envelope before any timing GO.720 is only a fallback proposal, not accepted because513.649<720.
2. Resolve missing fixed-store continuity/quiescence and current proof failures under scoped read-only state disposition. Null incoming receipt alone is not permission to retry; current unknown outgoing history is an independent HOLD.
3. Installation owner may authorize new inactive exactdd9 preparation/real validator and separately authorize active publication once state/model gates allow. Candidate references absent target and cannot be installed silently. New PR95helper requires its own review/pin if selected.
4. Real-wallet unlock-only benchmark, if actually needed, needs separate no-sign/no-broadcast scope; HUMAN controlled rehearsal needs operator interaction. No guaranteed fixed human deadline assumed.
5. Infrastructure owner supplies safe privileged offline guest inventory and specific containment/startup decisions; no VM boot implied by this request. Guest shutdown reason unproved.
6. Review PR93/94new heads; implementation exporter acceptance does not require live manifest. After exact CI/review gates, consider Ready/merge independently of actual deployment authority.
7. Funding/bootstrap requires its own exact fresh grant only after timing, state, installed helper, wallets, fees/outflow/reserve and required reviews all pass. None granted in this continuation. DNS/CD/main never implied.

Issues6/7/16/20/44 remain open: historical/fixture results do not close full-system gates. Project board token lacks project scope; no token expansion attempted. Netlify failures require owner-approved migration/acceptance policy retaining required checks, not simply ignoring them.
