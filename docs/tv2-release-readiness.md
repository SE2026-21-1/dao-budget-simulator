# TV2 — Release readiness and handover

Original audit: 2026-12-08. Historical snapshot: 2026-12-09. **Updated live Sepolia status: 2026-12-25 / 2026-12-26.** Owner: `daongocuong` / TV2.

---

## Current Sepolia Live Status (2026-12-25 / 2026-12-26)

Actual Sepolia (`11155111`) deployment completed `17/17 DEPLOYED_K2` via the official Foundry route (retired Option B; historical `e17ef61a...` pin preserved for legacy SC10 v1 compatibility only).

### 1. Distinct Source, Exporter & Backend Identities (No Conflation)
| Role | Commit SHA | Verification / Evidence |
|---|---|---|
| `journalSourceCommit` (rows 1–10 original deployment) | `86a0a5df064179aee4303b188f9e3c0960798b74` | Preserved unmodified in journal `f7675832...` |
| `sourceCommit` (audited deployment source, `--root`) | `b5df5ae6f4cac414bb559b9352dd7e16f55b6d47` | Dev-push CI PASS (`51758951346`, `51758951357`); TV2 Live Recovery Technical PASS with 3 recorded procedural exceptions ([Issue #20 `#8072030174`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8072030174)) |
| `exporterSourceCommit` (PR #175 merged exporter) | `08652202685a1920dc57d1e35c3dbdc3b6af65d3` | TV2 APPROVED ([PR #175](https://github.com/SE2026-21-1/dao-budget-simulator/pull/175#pullrequestreview-6509424766)); Dev-push CI PASS (`51823191461`, `51823191220`) |
| `be06ExecutionBackendSha` (PR #176 merged Foundry BE06 intake) | `955eb1df354329cc56762c42ef8d67a20a5d0463` | TV4 APPROVED & merged; Dev-push CI PASS (`51824168849`, `51824168682`); used for live Strict BE06 with explicit `--exporter-source-commit 08652202...` |
| OpenStack backend release candidate (PR #177 merged pins) | `4eb4db92a4ea86d044bf2a9f02188fb66eb8d21c` | TV2 APPROVED ([PR #177](https://github.com/SE2026-21-1/dao-budget-simulator/pull/177#pullrequestreview-6509495655)); Dev-push CI PASS (`51825419851`, `51825419837`) |
| Compose indexer healthcheck fix (PR #178) | `97c6d39a8b6fbb35045ad789582b30b0432bc7e1` | TV2 APPROVED ([PR #178](https://github.com/SE2026-21-1/dao-budget-simulator/pull/178#pullrequestreview-6509749355)); CI PASS (`51830640351`, `51830640342`); awaiting merge into `Dev` |

### 2. Official Foundry Manifest & Live Strict BE06 / BE05 Evidence (`H = 12411211`, `K = 2`)
- **Official TV4 Foundry manifest handoff:** [Issue #20 `#8072842837`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8072842837) — [`manifest.json`](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/96b2a667392728b945233468c0b1451a8c13e457/docs/evidence/sc10-sepolia-17of17-20261225/manifest.json) (`301,155 bytes`, SHA-256 `32983c4b6d42c07252d3b5c6af57e2a8cb5a5c4a9a8bd7c34fb33aa82f903248`), independently approved `provenance.json` SHA-256 `5c8c1b28101bf7726653fd064299e7ddd37f8f74f54a38c03dced78cdd92b081` (matched byte-for-byte), K2 audit `12411117` / tip `12411149`.
- **Live Strict BE06 Acceptance — PASS:** [Issue #20 `#8073690062`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8073690062), [Issue #44 `#8073690538`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8073690538), and sanitized artifact bundle in [`docs/evidence/be06-live-sepolia-H12411211-20261225/`](evidence/be06-live-sepolia-H12411211-20261225/):
  - Pinned canonical snapshot: **`H = 12411211`**, `blockHash = 0xd174f38ad42f0d745a239d0801f08708a3e46bc10674ddd5cfcbe07a975e9e15` (`K = 2`, head `12411213`, timestamp `1798221648`).
  - Independent `dao_reference` (`12407160..12411211`, 9/9 batches) vs empty-target `dao_rebuild_new`: **`result = rebuilt`**, **`result = equal`**, **`mismatches = 0`**, **`chainCrossCheck: reference = PASS, rebuild = PASS`**, **`be06Verification = verified`**, `roles = 5`, `rawDecodeComplete = true`, `treasuryBalance = 10000000000000000000000` (`10,000 BUD`).
  - Serving & OpenStack pins: `CHAIN_ID = 11155111`, SQL `deploymentId = 1`, **`deploymentName` (`DEPLOYMENT_ID` / `VITE_DEPLOYMENT_ID`) = `be06-11010f2f6806b85d4f761513`**, `fromBlock = 12407160`, `schemaFingerprint = 492264513f659f1519ef4022e4b126b94ae537e22acd56a070c13d859e1fbbfb`, `migrationSetFingerprint = 610bfb5f26eee799dcc81347c4da84fc02515b6a9800880688511982e445a8d3`, custom dump [`dao-sepolia-rebuilt-H12411211.dump`](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/3b36587893f06baf84fa3724ef5b3ff857431ba5/docs/evidence/be06-live-sepolia-H12411211-20261225/dao-sepolia-rebuilt-H12411211.dump) (`280,923 bytes`, SHA-256 `54e2bdd72f5e910790adefcfa2cc167b1b582f88bf228aa0a12b925a54a17f02`, `pg_restore --exit-on-error --single-transaction --no-owner --no-acl` into fresh empty DB **PASS** with identical `schemaFingerprint`).
- **Live BE05 Six-GET API Verification (against rebuilt `dao_rebuild_new`, pinned `asOfBlock=12411211` / `asOfBlockHash=0xd174f38a...` / `snapshotRevision=783a3292-cb20-465a-9676-1781b6090c0f`):** [`api-6get-verification.json`](evidence/be06-live-sepolia-H12411211-20261225/api-6get-verification.json) (SHA-256 `461d69947ff7e4e9db8529fc60071d1d323a2d88a515f097a24295ee4275c5ca`):
  1. `GET /api/health` → `200`, `database: up`, `publication: ready`, `recoveryStatus: ready`, `projectionStatus: current`, `publicationBlock: 12411211`, `rawDecodeComplete: true` (`0` decode issues).
  2. `GET /api/summary` (pinned) → `200`, `treasury.balance: 10000000000000000000000` (`10,000 BUD`), `recentActivity: 1` (`0x5076183a...`, block `12410868`).
  3. `GET /api/proposals` (pinned) → `200`, `data: []`, `totalCount: 0`.
  4. `GET /api/proposals/1` (pinned, pre-demo 0 proposals) → `404 PROPOSAL_NOT_FOUND` preserving pinned `asOfBlock`/`asOfBlockHash`/`snapshotRevision`.
  5. `GET /api/proposals/1/votes` (pinned, pre-demo 0 proposals) → `404 PROPOSAL_NOT_FOUND` preserving pinned `asOfBlock`/`asOfBlockHash`/`snapshotRevision`.
  6. `GET /api/treasury/transfers?direction=in` (pinned) → `200`, `totalCount: 1`, canonical `10,000 BUD` transfer `0x5076183a...` at block `12410868`.
  - Negative check: mismatched `asOfBlockHash` → `409 SNAPSHOT_INVALIDATED` (fail-closed).

### 3. Remaining OpenStack, Demo & Release Gates (Still OPEN / HOLD)
- **OpenStack Sepolia activation (TV4):** production public API is still on Anvil `31337` and `fe-preview` is still `fixture-preview`; awaits merge of `#178` (plus `#139`/`#174`), TV4 receipt confirmation of `H12411211` artifacts, production cutover approval, and live public Sepolia API + CORS verification.
- **Live Sepolia TC01 / TC02 demo & post-demo BE06 check (TV1 + TV4/TV3 + TV2):** TC01 (`A+B` 700 For → queue/execute `1,000 BUD`, Treasury `9,000 BUD`) and TC02 (`D` 100 For → `Defeated`, no spend) on the live Sepolia deployment remain pending; after TC01/TC02 mine at K2, TV2 will verify the live public API and run a covering-`H` BE06 check per TV1's Issue #44 assignment (`#8073073079`).
- **Final `Dev -> main` release promotion (PR #52):** remains Draft/HOLD until OpenStack live verification, TC01/TC02 demo evidence, clean-clone verification, 49-ID evidence map, final report/slides/video, independent reviews, and final-SHA mandatory CI all pass per Requirements §10.

---

## Historical Snapshot — 2026-12-09 (Retained for Audit Provenance)

> **Historical note:** The baseline references below (`970ef0e`, `6447755`, `e17ef61a...` as active pin, `#62/#73` pending, Sepolia absent, `TIMING_NO_GO`) reflect the **2026-12-09 snapshot** prior to the 2026-12-24/25 Foundry Sepolia deployment (`17/17 DEPLOYED_K2`) and PRs `#175–#178`. They are retained unchanged for historical continuity and do not describe current Sepolia status.

Original application baseline (2026-12-08): Dev `970ef0e845c711487c26a76ced88f8f3eaa8c52b`, tree `7ee0de644e924211dfae759278565cac4a87534c`.
Audited Dev at 2026-12-09 snapshot: `64477556074863d5122dfe76452fbc1b6ba17849`, tree `3aede00fa9424fb0fd051baa971762f03a51303a`; main at that snapshot was `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`.
Dev advanced through documentation/evidence merges PR84 (`fe3ee9a`), PR77 (`939de2d`), PR79 (`94100c3`) and PR82 (`6447755`). The diff from `970ef0e` to `6447755` contained no product, dependency, migration or workflow paths. This source comparison was not selected-release acceptance.
Legacy SC10 v1 deployment source pin `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` remains preserved as a separate legacy compatibility pin (retired Option B).

### Decision state as of 2026-12-09 snapshot

- PR78 merged. PR69/70 are closed/merged by integration ancestry. TV2 [APPROVED PR88 at `9939d52a`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88#pullrequestreview-6256870275), [PR75 at `a54c7129`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75#pullrequestreview-6256975061) and [PR90 at `e21284ed`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/90#pullrequestreview-6257043926), each in its recorded technical/documentation scope. TV2 [COMMENTED on PR91 at `c012aa9`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91#pullrequestreview-6256827981) and [PR92 at `6bb6905`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/92#pullrequestreview-6256914265) with scoped acceptance, not whole-PR approval. Reviewer-owned unresolved findings and release gates remained separate. None of those reviews granted actual Sepolia execution authority.
- PR51 is superseded and closed without merge; preserve its historical evidence/attribution.
- PR52 remains Open/Draft. PR62 and PR73 remained Open/Draft at the Dec 9 snapshot (deferred under Option C Core MVP scope).
- At the Dec 9 snapshot, TV1, TV2 and TV3 supported Option C (Core MVP first, defer What-if SDK/UI) while awaiting full group/SHA confirmation (`OPTION C — PROPOSED / PENDING GROUP CONFIRMATION` as of 2026-12-09).
- At the Dec 9 snapshot, `TIMING_NO_GO` and historical C0 `NOT_ELIGIBLE/HOLD/BLOCKED` applied to the pre-Foundry Option B path (subsequently retired at `#8030595018` / `#8037561553`).

Later on 2026-12-09, TV2 [APPROVED the PR88 clock/timing delta at `dd9fd14a`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88#pullrequestreview-6263827560), after the `9939d52a` approval cited above.

---

## BE01–BE10 TV2 status

“Historical accepted” is limited to its recorded source, run, deployment and receiver. Live Sepolia (`11155111`, `H = 12411211`) status is tracked separately alongside remaining OpenStack/demo/release gates.

| Work | Source/runbook | Historical state (2026-12-08/09) | Current Sepolia live state / remaining action (2026-12-25/26) |
|---|---|---|---|
| BE01 schema/API fixture | `database/migrations/001_initial.sql`, `database/queries/`; [BE01 checklist](be01-checklist.md) | Historical schema/constraints and fixtures accepted in BE01 scope. | **PASS on `955eb1df`/`4eb4db92`:** CI green; live `dao_rebuild_new` schema fingerprint `49226451...` & `migrationSetFingerprint` `610bfb5f...` verified via `pg_dump`/`pg_restore`. |
| BE02 reader/decoder/raw storage | `indexer/reader.ts`, `decoder.ts`, `storage.ts`; [indexer guide](indexer.md) | Synthetic RPC/PostgreSQL evidence retained. | **PASS on live Sepolia `H = 12411211`:** `12407160..12411211` (9/9 batches), `decodeComplete = true`, `unknownTopics = 0`, `decodeErrors = 0`. |
| BE03 checkpoint/idempotency | `indexer/syncer.ts`, `worker.ts`; [BE03](be03.md) | Historical raw/checkpoint/restart tests accepted in cited scope. | **PASS on `955eb1df`/`4eb4db92`:** CI green; OpenStack live continuous worker activation pending TV4 cutover. |
| BE04 projections/publication | `indexer/projection/`; [BE04 checklist](be04-checklist.md) | Historical projection/database evidence retained. | **PASS on live Sepolia `H = 12411211`:** published `asOfBlock = 12411211` / `hash = 0xd174f38a...` / `revision = 783a3292...`, `treasury.balance = 10,000 BUD` (`transfers = 1`, no double-count). |
| BE05 read API/cursors | `indexer/api/`; [API guide](api.md) | Historical API tests/lifecycle evidence retained. | **PASS locally against rebuilt `dao_rebuild_new`:** all 6 GET endpoints verified at pinned `H = 12411211` + `409 SNAPSHOT_INVALIDATED` negative check. Public OpenStack endpoint verification pending TV4 activation. |
| BE06 rebuild/compare | `indexer/be06/`; [BE06](be06.md) | #42 accepted historical H24 rebuild/compare for source `4cba99a…`. | **LIVE STRICT BE06 PASS (`H = 12411211`):** official Foundry manifest (`32983c4b...`), approved provenance (`5c8c1b28...`), `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, `be06Verification = verified`. Post-demo covering-`H` check pending TC01/TC02. |
| BE07 reorg/recovery | `indexer/recovery.ts`, migration 005; [BE07](be07.md) | Historical recovery acceptance retained. | **PASS on `955eb1df`/`4eb4db92`:** CI green; TV4 rehearsal verified restart/kill recovery; OpenStack production runtime pending cutover. |
| BE08 performance/freshness | [BE08](be08.md), QA runbooks | Historical measurements remain tied to population, machine and source. | **PASS in CI (`be08-release-gate`) on `955eb1df`/`4eb4db92`/`97c6d39a`:** NFR02/03 claims remain bound to recorded workload/provider/source; live public freshness pending OpenStack worker. |
| BE09 integration/receiver | [QA07](qa07-e2e.md), Issues #19/#40/#41 | Closed/accepted in explicit historical local/receiver scope and limitations. | **PARTIAL / PENDING DEMO:** TV3 handed `VITE_DEPLOYMENT_ID = be06-11010f2f6806b85d4f761513`; live Sepolia UI/API + TC01/TC02 E2E acceptance pending OpenStack activation and demo execution. |
| BE10 handover | [indexer](indexer.md), [API](api.md), [BE06](be06.md), [BE07](be07.md), [BE08](be08.md), [QA07](qa07-e2e.md) | #42 closed; BE10 accepted with TV4 signoff for historical source/run. | **UPDATED:** live `H = 12411211` dump, reports, schema fingerprint, 6 GET API verification, and SHA-256 digests published in `docs/evidence/be06-live-sepolia-H12411211-20261225/`; awaiting TV4 receipt confirmation & OpenStack cutover. |

---

## Requirements traceability (All 49 Original IDs Retained)

Requirements baseline remains `docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md` (49 original IDs intact): **FR01–FR16** (16), **BR01–BR07** (7), **NFR01–NFR08** (8), **TC01–TC14** (14), **INV01–INV04** (4).

| Requirement | Implementation/test surface | Evidence scope and remaining release gap |
|---|---|---|
| FR01–FR03, FR05–FR08, FR10, FR12 | Contracts (`GOV`, `BUD`, `Treasury`, `Timelock`, `Governor`), Foundry suite, live Sepolia `17/17 DEPLOYED_K2` | Deployed & verified on Sepolia (`#8072030174`, `#8072842837`); live TC01/TC02 execution evidence pending on Sepolia. |
| FR04 list/detail/pagination | API projection/query, cursors; API tests | Live rebuilt `dao_rebuild_new` verified at `H = 12411211` (`proposals`, `proposals/:id`, `proposals/:id/votes`, `transfers` with pinned `asOfBlock`/`asOfBlockHash`); post-demo non-empty proposal pagination pending TC01/TC02 & public API. |
| FR09 Treasury ledger | BE04 projections and ledger tests | Verified on live Sepolia `H = 12411211`: `10,000 BUD` transfer (`0x5076183a...`, block `12410868`) counted once (`totalIn = balance = 10000e18`, `totalOut = 0`); post-TC01 `BudgetDisbursed` + `Transfer` no-double-count pending live TC01. |
| FR11 dashboard consistency | Frontend read model and QA07 | TV3 handed `be06-11010f2f6806b85d4f761513`; live Sepolia UI/API same-H/hash/revision & visual acceptance pending OpenStack activation. |
| FR13 ingestion/raw/dedup | BE02/03 reader, decoder, storage | **PASS on live Sepolia `H = 12411211`:** raw sync `12407160..12411211`, `decodeComplete = true`, `0` unknown topics / decode errors. |
| FR14 checkpoint/restart/reorg | BE03/07 worker, recovery, migration 005 | CI PASS (`955eb1df`, `4eb4db92`, `97c6d39a`); TV4 rehearsal verified restart/kill recovery; OpenStack production runtime pending cutover. |
| FR15 rebuild | BE06 isolated target/normalized compare | **LIVE STRICT BE06 PASS (`H = 12411211`):** `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, `be06Verification = verified`; post-demo covering-`H` check pending TC01/TC02. |
| FR16 read API | BE05 API and OpenAPI | **6/6 GET endpoints PASS locally against rebuilt `dao_rebuild_new`** at pinned `H = 12411211` / `revision = 783a3292...` (`api-6get-verification.json`); live public OpenStack probe + CORS pending TV4 activation. |
| BR01–BR07, INV01–INV04 | Contracts, roles, quorum/delay/threshold, Foundry fuzz/invariants | Verified on Sepolia `17/17` (`Timelock` sole Treasury admin/spender, `Governor` sole Timelock proposer/executor/canceller, deployer 0 roles, `A..D` self-delegated `400/300/200/100 GOV`, `10,000 BUD` seeded) + CI Foundry suite; live TC01/TC02 execution pending. |
| NFR01, NFR06, NFR08 | Security, custody, usability, auditability | Encrypted custody, read-only BE06 intake, no RPC secrets in frontend/API/dumps; final usability/demo review pending TV3 + live stack. |
| NFR02 p95 <1s workload | BE08 benchmark harness | CI `be08-release-gate` PASS on `955eb1df`/`4eb4db92`/`97c6d39a`; reuse only matching 100-proposal/1,000-vote/10-client/60s evidence with machine/source details. |
| NFR03 freshness ≤30s | worker/publication timing | TV4 rehearsal observed `synced` (0-block lag) on `dao-demo-01`; production OpenStack freshness pending cutover. |
| NFR04 recovery/atomicity | BE03/04/07 | Verified in CI (`955eb1df`/`4eb4db92`) and TV4 rehearsal; OpenStack production cutover pending. |
| NFR05 reproducibility | lockfiles, README, CI | Clean-clone reproduction on final selected SHA remains a release gate (TV4 cross-machine verification per Issue #44 `#8073073079`). |
| NFR07 tests/CI | workflows and negative tests | Mandatory Dev-push CI green on `08652202`, `955eb1df`, `4eb4db92`, and PR #178 `97c6d39a`; final selected-SHA CI required before PR #52. |
| TC01–TC10, TC13–TC14 | Governance lifecycle, attack/negative/UI E2E | Historical local/CI tests retained; live Sepolia TC01 (`1,000 BUD` Executed) & TC02 (`Defeated`) execution + covering-`H` API/UI/BE06 check pending authorized demo. |
| TC11 restart/reorg | BE03/07 tests | Historical + CI (`955eb1df`/`4eb4db92`) PASS; TV4 rehearsal restart/kill PASS. |
| TC12 same-H rebuild | BE06 | **LIVE STRICT BE06 PASS (`H = 12411211`, `0xd174f38a...`, `mismatches = 0`)**; never combine differing H/hash/revision. |

Deferring PR62/73 does not defer core governance, BR05/TC09 insufficient-funds → top-up → retry, or any required indexer/API requirement. What-if hypothetical ordering/comparison/export and pinned live Treasury reader remain deferred under Core MVP scope (Option C).

---

## Historical evidence index

- #19: wallet/form/governance handoff; accepted with documented historical limitation.
- #40/#41: actual receiver lifecycle and local receipt→worker→API→UI scope accepted for cited sources.
- #42: BE10 accepted; historical BE06 H24 rebuild and separate API-only restart H22 are different evidence.
- #43: SC06 accepted for referenced artifacts/ABI/config.
- #20: historical pre-Foundry status superseded on 2026-12-25 by actual Sepolia `17/17 DEPLOYED_K2` (`#8071737067`), TV2 Live Recovery Technical PASS with recorded exceptions (`#8072030174`), official Foundry manifest (`#8072842837`), and TV2 Live Strict BE06 PASS (`#8073690062`).
- PR78/Dev CI: exact historical application merge SHA/tree and Dev-push runs are recorded in [Issue44 packet](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7441538135). Later Dev documentation merges do not relabel those tests as a new application campaign.

## Historical Public API and backend handoff — 09/12/2026

[TV2's read-only public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7551558270) observed HTTP 530 with Cloudflare body `error code: 1033` for public API health/summary and read-only RPC; Netlify's static frontend returned 200. Its served bundle configured API host `api.dao-budget-simulator.xyz`, chain 31337 and deployment name `dao-demo-anvil`, but the deployed backend SHA and actual serving manifest were not verified. A Cloudflare edge response is neither API health JSON 503 nor proof of a PostgreSQL/publication defect.

[PR92's backend packet](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6bb690512fb7d8250d3ccc59b0605d4c5fc2db4c/docs/evidence/tv4-continuation-20261209/backend-readiness.vi.md) recorded backend VM SHUTOFF at its sampled time, host MemAvailable about 1.3 GiB versus a 2 GiB backend flavor plus overhead, Docker `restart: unless-stopped`, an unreviewed backend workflow trust-pin mismatch and no privileged offline autostart inventory.

**Later read-only continuation (09/12/2026, 15:48–15:52 UTC):** [TV2's new public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7556979267) received HTTP 200 JSON for scoped health/summary/proposals/transfers at Anvil-labelled chain 31337, H19/hash `0x25aaef1a0a1f9811aeb0bef2a6f9fb211214b515d0c676545628a4cfd7d43585`/revision `f6a85b70-b30d-4b15-9432-f7a364b71915`. Health was **degraded** with publication ready but indexer lagging; public RPC `eth_chainId` returned HTTP 502 twice. [TV4's later VM inventory](https://github.com/SE2026-21-1/dao-budget-simulator/blob/565f24c3d28394b61007be07922ad6596332bb12/docs/evidence/tv4-continuation-20261209/current-readiness.md) recorded backend **RUNNING** at its sampled time, while Anvil/indexer were exited. As of 2026-12-25 (`#8073692586`), public production API still serves Anvil `31337` and `fe-preview` serves `fixture-preview` until OpenStack Sepolia cutover is authorized and executed.

Once TV4 activates the authorized OpenStack Sepolia backend (`4eb4db92` + `#178`), TV2 will verify the live public Sepolia API endpoints (`/api/health`, `/api/summary`, `/api/proposals`, `/api/proposals/:id`, `/api/proposals/:id/votes`, `/api/treasury/transfers`), CORS, same `H`/hash/revision, and covering-`H` BE06 reconciliation after TC01/TC02.

Do not call SQL H58 a publication at H52. Every same-H claim must retain chain/deployment/manifest, H, block hash and publication revision. Do not reopen #19/#40–43 absent regression. Do not treat historical browser evidence as current receiver acceptance.

---

## Selected-SHA checklist (Updated from 2026-12-09 Snapshot)

- [x] Record Core MVP first (Option C) scope and retire legacy Option B (`#8030595018`, `#8037561553`, `#8073073079`).
- [x] Verify clean checkout SHA/tree, lockfiles, and official Foundry `17/17 DEPLOYED_K2` manifest (`32983c4b...`) with separate `journalSourceCommit` (`86a0a5df...`), `sourceCommit` (`b5df5ae6...`), `exporterSourceCommit` (`08652202...`), and backend SHAs (`955eb1df...` / `4eb4db92...`), while keeping legacy `e17ef61a...` compatibility pin intact.
- [x] For separately authorized Sepolia: bind actual `17/17` manifest/hash, chain `11155111`, 5 contract addresses/creation data, canonical receipts, and final role audit (`#8072030174`, `#8072842837`).
- [x] Run live Strict BE06 into a fresh isolated empty target (`dao_rebuild_new`) vs independent `dao_reference` at exact canonical `H = 12411211` (`0xd174f38a...`, `K = 2`): `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, `be06Verification = verified`; export and test-restore `dao-sepolia-rebuilt-H12411211.dump` (`54e2bdd7...`, `schemaFingerprint = 49226451...`).
- [x] Check API health/publication and all 6 GET endpoints at common `H = 12411211` / `hash` / `snapshotRevision = 783a3292...` locally against rebuilt DB (including `asOfBlock`/`asOfBlockHash` pinning and `409 SNAPSHOT_INVALIDATED` negative check).
- [ ] TV4 receipt confirmation of `H12411211` dump/reports, merge of `#178` (`#139`/`#174`), authorized OpenStack Sepolia cutover, and TV2 live public API + CORS probe.
- [ ] Capture live Sepolia TC01 (`1,000 BUD` Executed) + TC02 (`Defeated`) receipts at K2, reconcile UI/API to same snapshot, and run covering-`H` BE06 check per TV1 `#8073073079`.
- [ ] Clean-clone reproduction on final selected SHA with pinned toolchain/lockfiles (TV4 cross-machine verification) and full 49-ID evidence map.
- [ ] Verify all final evidence hashes; obtain independent review and HUMAN visual/demo acceptance; complete report, slides, rehearsal, video, and final group decision.
- [ ] Only then may maintainer/group consider PR #52 (`Dev -> main`) under repository policy; this checklist grants no promotion or operational authority.

Runbook commands are in linked docs; no new script or endpoint is introduced here.

## Roles and ownership (per Issue #44 `#8073073079`)

- **TV1 (`nvdungmim`):** contracts, governance, invariants/security, deployment metadata, final synthesis & 49-ID traceability.
- **TV2 (`daongocuong`):** indexer/PostgreSQL/BE06/BE05 API, Live Strict BE06 (`H = 12411211`), 6 GET API verification, dump/report handoff, post-cutover live public API & covering-`H` TC01/TC02 reconciliation.
- **TV3 (`LangXiTrum2005`):** core frontend/wallet/governance UI (`VITE_DEPLOYMENT_ID = be06-11010f2f6806b85d4f761513`), API consistency, responsive/keyboard checks, and visual/demo acceptance.
- **TV4 (`dung0611`):** integration/release evidence, OpenStack backend activation (`#177`/`#178`), clean-clone verification on second machine, and release checklist.
- **Group:** final selected-SHA decision, report/slides review, rehearsal/video, and PR #52 release acceptance.

## TV2 report and defense outline

Report: describe the RPC→reader/decoder→raw PostgreSQL/checkpoint→projection/publication→read API→frontend chain; deployment-scoped identity, idempotency, transaction boundaries, K/reorg publication gating, BE06 same-H/hash compare (`H = 12411211`), API cursor/snapshot (`asOfBlock`/`asOfBlockHash`/`snapshotRevision`), and Treasury no-double-count rule. Attribute each result to its actual source/run/H/hash (keeping `86a0a5df`, `b5df5ae6`, `08652202`, `955eb1df`, and `4eb4db92` distinct). Historical BE01–10/#19/#40–43 acceptance remains distinct from live Sepolia acceptance. NFR02/03 numbers retain workload/provider/machine/source. Link contributions through Git history; do not estimate.

Slides: (1) TV2 scope/requirements, (2) architecture/data flow, (3) schema/raw data/idempotency, (4) checkpoint/K/reorg, (5) projection/Treasury ledger, (6) API snapshots/asOfBlock, (7) live Sepolia Strict BE06 (`H = 12411211`) & 6 GET API evidence, (8) release gates and limitations.

Defense prompts: why retain raw logs; how dedup/idempotency works; what checkpoint does and does not prove; how recovery fences publication; how same-H rebuild is compared; what `asOfBlock`/`snapshotRevision` means; how Treasury events avoid double-counting; why 3+ SHAs are kept distinct (`journalSourceCommit` vs `sourceCommit` vs `exporterSourceCommit` vs backend `HEAD`); why Live Strict BE06 PASS is separate from OpenStack activation and PR #52 promotion.

Remaining release blockers: TV4 receipt confirmation of `H = 12411211` artifacts & authorized OpenStack Sepolia activation (`#178`), live Sepolia TC01/TC02 execution & covering-`H` API/UI/BE06 reconciliation, cross-machine clean-clone reproduction on final selected SHA, and final report/demo/group release approval for PR #52.
