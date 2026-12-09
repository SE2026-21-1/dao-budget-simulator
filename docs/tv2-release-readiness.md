# TV2 — Release readiness and handover

Original audit: 2026-12-08. Updated status: 2026-12-09. Owner: daongocuong / TV2.
Original application baseline: Dev `970ef0e845c711487c26a76ced88f8f3eaa8c52b`, tree `7ee0de644e924211dfae759278565cac4a87534c`.
Current audited Dev: `64477556074863d5122dfe76452fbc1b6ba17849`, tree `3aede00fa9424fb0fd051baa971762f03a51303a`; main remains `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`.
Dev advanced through documentation/evidence merges PR84 (`fe3ee9a`), PR77 (`939de2d`), PR79 (`94100c3`) and PR82 (`6447755`). The diff from `970ef0e` to `6447755` contains no product, dependency, migration or workflow paths. This source comparison is not selected-release acceptance.
Deployment source pin `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` is separate and unchanged.

## Current decision state

- PR78 merged. PR69/70 are closed/merged by integration ancestry. TV2 [APPROVED PR88 at `9939d52a`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88#pullrequestreview-6256870275), [PR75 at `a54c7129`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75#pullrequestreview-6256975061) and [PR90 at `e21284ed`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/90#pullrequestreview-6257043926), each in its recorded technical/documentation scope. TV2 [COMMENTED on PR91 at `c012aa9`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91#pullrequestreview-6256827981) and [PR92 at `6bb6905`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/92#pullrequestreview-6256914265) with scoped acceptance, not whole-PR approval. Reviewer-owned unresolved findings and release gates remain separate. None of these reviews grants actual Sepolia execution authority.
- PR51 is superseded and closed without merge; preserve its historical evidence/attribution.
- PR52 remains Open/Draft. PR62 and PR73 remain Open/Draft.
- TV1, TV2 and TV3 support Option C (Core MVP first, defer What-if SDK/UI). Latest Issue44 review found no explicit TV4 final-scope confirmation, dependency-risk choice, selected SHA or full owner/timeline decision.
- **OPTION C — PROPOSED / PENDING GROUP CONFIRMATION.**
- Current Dev SHA/tree above is an available integration baseline for group review, not the selected release SHA, final acceptance or deployment pin. Historical application evidence remains bound to `970ef0e` or its actual earlier source.
- `TIMING_NO_GO` remains. Issue20 actual Sepolia is an independent gate; historical C0 remains NOT_ELIGIBLE/HOLD/BLOCKED.

Later TV2 [APPROVED the PR88 clock/timing delta at `dd9fd14a`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88#pullrequestreview-6263827560), after the `9939d52a` approval cited above. This remains a technical review of exact bytes; current RPC/inclusion/HUMAN/production-store timing, installation and spending authority are still unaccepted.

## BE01–BE10 TV2 status

“Historical accepted” is limited to its recorded source, run, deployment and receiver. It does not transfer to a selected release SHA without source/evidence continuity.

| Work | Source/runbook | Historical state | Selected-release state / next action |
|---|---|---|---|
| BE01 schema/API fixture | `database/migrations/001_initial.sql`, `database/queries/`; [BE01 checklist](be01-checklist.md) | Historical schema/constraints and fixtures accepted in BE01 scope. | PARTIAL: trace schema/API contract to selected SHA; no selected SHA yet. |
| BE02 reader/decoder/raw storage | `indexer/reader.ts`, `decoder.ts`, `storage.ts`; [indexer guide](indexer.md) | Synthetic RPC/PostgreSQL evidence retained. | PARTIAL: actual manifest/ABI/receipts remain deployment-specific. |
| BE03 checkpoint/idempotency | `indexer/syncer.ts`, `worker.ts`; [BE03](be03.md) | Historical raw/checkpoint/restart tests accepted in cited scope. | PARTIAL: selected-source continuity only; rerun on relevant regression. |
| BE04 projections/publication | `indexer/projection/`; [BE04 checklist](be04-checklist.md) | Historical projection/database evidence retained. | PARTIAL: prove publication at common H/hash/revision on selected deployment. |
| BE05 read API/cursors | `indexer/api/`; [API guide](api.md) | Historical API tests/lifecycle evidence retained. | PARTIAL: health/publication and six GET responses at one H/hash/revision. |
| BE06 rebuild/compare | `indexer/be06/`; [BE06](be06.md) | #42 accepted historical H24 rebuild/compare for source `4cba99a…`. | PARTIAL: reuse; rerun only if required by selected SHA or regression. Target DB stays isolated. |
| BE07 reorg/recovery | `indexer/recovery.ts`, migration 005; [BE07](be07.md) | Historical recovery acceptance retained. | PARTIAL: selected-source continuity/recovery gate; no campaign rerun without reason. |
| BE08 performance/freshness | [BE08](be08.md), QA runbooks | Historical measurements remain tied to population, machine and source. | PARTIAL: NFR02/03 claims need matching workload/provider/source; do not transfer measurements blindly. |
| BE09 integration/receiver | [QA07](qa07-e2e.md), Issues #19/#40/#41 | Closed/accepted in explicit historical local/receiver scope and limitations. | PARTIAL/BLOCKED: actual Sepolia and selected-release runtime remain separate. |
| BE10 handover | [indexer](indexer.md), [API](api.md), [BE06](be06.md), [BE07](be07.md), [BE08](be08.md), [QA07](qa07-e2e.md) | #42 closed; BE10 accepted with TV4 signoff for historical source/run. | PARTIAL: this page crosswalks release readiness; original runbooks remain authoritative. |

## Requirements traceability

Requirements baseline remains `docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md`: FR01–FR16, BR01–BR07, NFR01–NFR08, TC01–TC14, INV01–INV04.

| Requirement | Implementation/test surface | Evidence scope and release gap |
|---|---|---|
| FR04 list/detail/pagination | API projection/query, cursors; API tests | Historical fixtures accepted; selected deployment/API snapshot pending. |
| FR09 Treasury ledger | BE04 projections and ledger tests | Ensure token Transfer and Treasury event are not counted twice; selected H/hash pending. |
| FR11 dashboard consistency | Frontend read model and QA07 | Historical local UI evidence; selected-source API/UI same-H and visual acceptance pending. |
| FR13 ingestion/raw/dedup | BE02/03 reader, decoder, storage | Historical raw/DB evidence; actual manifest scope remains separate. |
| FR14 checkpoint/restart/reorg | BE03/07 worker, recovery, migration 005 | Historical tests accepted; selected-source continuity only. |
| FR15 rebuild | BE06 isolated target/normalized compare | #42 H24 historical acceptance; selected source is not implied. |
| FR16 read API | BE05 API and OpenAPI | Historical API tests; selected deployment health, six GETs and snapshot identity pending. |
| NFR02 p95 <1s workload | BE08 benchmark harness | Reuse only matching 100-proposal/1,000-vote/10-client/60s evidence with machine/source details. |
| NFR03 freshness ≤30s | worker/publication timing | Historical/provider-specific only; selected runtime not proven. |
| NFR04 recovery/atomicity | BE03/04/07 | Fault/recovery evidence is source-bound; selected delta review needed. |
| NFR05 reproducibility | lockfiles, README, CI | Clean clone from selected SHA remains a gate. |
| NFR07 tests/CI | workflows and negative tests | Exact selected-SHA CI required. |
| TC11 restart/reorg | BE03/07 tests | Reuse historical acceptance; rerun only for relevant regression/criterion. |
| TC12 same-H rebuild | BE06 | Historical H24 accepted; never combine differing H/hash/revision. |

Deferring PR62/73 does not defer core governance, BR05/TC09 insufficient-funds → top-up → retry, or any required indexer/API requirement. What-if hypothetical ordering/comparison/export and pinned live Treasury reader remain deferred only if Option C is confirmed.

## Historical evidence index

- #19: wallet/form/governance handoff; accepted with documented historical limitation.
- #40/#41: actual receiver lifecycle and local receipt→worker→API→UI scope accepted for cited sources.
- #42: BE10 accepted; historical BE06 H24 rebuild and separate API-only restart H22 are different evidence.
- #43: SC06 accepted for referenced artifacts/ABI/config.
- #20: actual Sepolia acceptance remains separately pending; no inference from local/synthetic.
- PR78/Dev CI: exact application merge SHA/tree and Dev-push runs are recorded in [Issue44 packet](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7441538135). Later Dev documentation merges do not relabel those tests as a new application campaign.

## Public API and backend handoff — 09/12/2026

[TV2's read-only public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7551558270) observed HTTP 530 with Cloudflare body `error code: 1033` for public API health/summary and read-only RPC; Netlify's static frontend returned 200. Its served bundle configures API host `api.dao-budget-simulator.xyz`, chain 31337 and deployment name `dao-demo-anvil`, but the deployed backend SHA and actual serving manifest were not verified. A Cloudflare edge response is neither API health JSON 503 nor proof of a PostgreSQL/publication defect.

[PR92's backend packet](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6bb690512fb7d8250d3ccc59b0605d4c5fc2db4c/docs/evidence/tv4-continuation-20261209/backend-readiness.vi.md) recorded backend VM SHUTOFF at its sampled time, host MemAvailable about 1.3 GiB versus a 2 GiB backend flavor plus overhead, Docker `restart: unless-stopped`, an unreviewed backend workflow trust-pin mismatch and no privileged offline autostart inventory. This is a time-bound operator packet, not a current VM read or permission to boot. Keep operational **NO_GO** until the designated infrastructure owner supplies safe offline containment/resource evidence and separate authorization. Do not start the VM or containers to make health green.

**Later read-only continuation (09/12/2026, 15:48–15:52 UTC):** [TV2's new public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7556979267) received HTTP 200 JSON for scoped health/summary/proposals/transfers at Anvil-labelled chain 31337, H19/hash `0x25aaef1a0a1f9811aeb0bef2a6f9fb211214b515d0c676545628a4cfd7d43585`/revision `f6a85b70-b30d-4b15-9432-f7a364b71915`. Health is **degraded** with publication ready but indexer lagging; public RPC `eth_chainId` returned HTTP 502 twice. [TV4's later VM inventory](https://github.com/SE2026-21-1/dao-budget-simulator/blob/565f24c3d28394b61007be07922ad6596332bb12/docs/evidence/tv4-continuation-20261209/current-readiness.md) records backend **RUNNING** at its sampled time, while Anvil/indexer were exited. The earlier 530/SHUTOFF observations above remain historical, not current diagnoses. Public API source/image SHA, live RPC chain/hash, actual five-role manifest and SQL scope are still unverified; this Anvil snapshot is stale and does not satisfy Sepolia or selected-release readiness. Backend containment and workflow trust-pin remain separate operational gates.

Once a valid actual deployment packet and permitted backend runtime exist, TV2 can compare the image/release SHA and migration fingerprint, the same database and chain/deployment name in worker/API/frontend, four raw ingestion roles plus the fifth `governance_token` serving registration, raw/projection source scope, K, canonical header prefix, recovery phase, H/hash/revision, and six API responses with CORS. The [API readiness contract](api.md) returns JSON 200 for a usable publication (possibly `degraded`) or JSON 503 when it is unavailable; publication status requires direct checks at the actual instance. Local/fixture/archived manifests cannot fill that packet.

Do not call SQL H58 a publication at H52. Every same-H claim must retain chain/deployment/manifest, H, block hash and publication revision. Do not reopen #19/#40–43 absent regression. Do not treat historical browser evidence as current receiver acceptance.

## Selected-SHA checklist

After group selects a SHA/tree and gives separate authority for any actual testnet work:

- [ ] Record Option C and dependency-risk decision (D1 with exact conditions or D2 remediation); assign owners/timeline. No inferred group approval.
- [ ] Verify clean checkout SHA/tree, ancestry, lockfiles and artifact/manifest digests; retain independent e17 deployment pin.
- [ ] Trace FR/BR/NFR/TC/INV to selected source/tests/evidence, including BR05/TC09.
- [ ] Apply only missing migrations to the designated DB; register verified deployment/contracts. Keep serving DB distinct from BE06 target.
- [ ] For separately authorized Sepolia: bind raw actual manifest/hash, chain/deployment/map/source, five contract addresses/creation data, receipts and final role audit. Prediction/synthetic data is not actual evidence.
- [ ] Start indexer from earliest required deployment block; verify raw checkpoint, K, projection and publication/recovery state.
- [ ] Check API health/publication and six GET endpoints at common H/hash/revision, including `asOfBlock`; reconcile UI to same snapshot.
- [ ] Capture actual Executed + Defeated and insufficient-funds/top-up/retry receipts where authorized.
- [ ] Run BE07/BE06 only if selected-release criteria or relevant source change requires it. For BE06 use a fresh isolated target and identical canonical H/hash.
- [ ] Clean-clone reproduction with pinned toolchain/lockfiles; record command, exit, machine and skips.
- [ ] Verify evidence hashes; obtain independent review and HUMAN visual/demo acceptance. Complete report, slides, rehearsal, video and final group decision.
- [ ] Only then may maintainer/group consider PR52 under repository policy; this checklist grants no promotion authority.

Runbook commands are in linked docs; no new script or endpoint is introduced here.

## Proposed roles (not accepted assignments)

- TV1: contracts, governance, invariants/security and deployment metadata.
- TV2: indexer/PostgreSQL/API, same-H/hash/revision evidence and BE09/10 traceability.
- TV3: core frontend/wallet/governance UI, API consistency and visual/demo acceptance.
- TV4: integration/release evidence, clean clone, dependency-risk coordination and release checklist.
- Group: scope/SHA selection, report/slides review, rehearsal/video and final acceptance.

TV2 can maintain traceability and perform selected-SHA backend verification after selection. TV2 does not select Option C/D1/D2, authorize deployment/funding, or claim selected-release PASS now.

## TV2 report and defense outline

Report: describe the RPC→reader/decoder→raw PostgreSQL/checkpoint→projection/publication→read API→frontend chain; deployment-scoped identity, idempotency, transaction boundaries, K/reorg publication gating, BE06 same-H/hash compare, API cursor/snapshot and Treasury no-double-count rule. Attribute each result to its actual source/run/H/hash. Historical BE01–10/#19/#40–43 acceptance is not selected-release acceptance. NFR02/03 numbers must retain workload/provider/machine/source. Current Dev is only a proposed baseline; actual Sepolia, selected-SHA same-H and final group release decision remain pending. Link contributions through Git history; do not estimate.

Slides: (1) TV2 scope/requirements, (2) architecture/data flow, (3) schema/raw data/idempotency, (4) checkpoint/K/reorg, (5) projection/Treasury ledger, (6) API snapshots/asOfBlock, (7) historical acceptance map, (8) release gates and limitations.

Defense prompts: why retain raw logs; how dedup/idempotency works; what checkpoint does and does not prove; how recovery fences publication; how same-H rebuild is compared; what asOfBlock/revision means; how Treasury events avoid double-counting; why local PASS is not Sepolia acceptance; whether Dev is selected; why PR88 approval does not authorize operation.

Current blockers: group confirmation of Option C, D1/D2 risk choice, selected SHA, actual Sepolia authorization/manifest/receipts, selected-release same-H/backend/frontend and clean-clone evidence, and final report/demo/release decision. `TIMING_NO_GO` is unchanged.
