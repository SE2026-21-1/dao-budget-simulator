# TV2 — Release readiness and handover

Original audit: 2026-12-08. Historical snapshot: 2026-12-09. **Updated live Sepolia post-demo status: 2026-12-25 / 2026-12-26.** Owner: `daongocuong` / TV2.

---

## Current Sepolia Live & Post-Demo Status (2026-12-25 / 2026-12-26)

Actual Sepolia (`11155111`) deployment completed `17/17 DEPLOYED_K2` via the official Foundry route (retired Option B; historical `e17ef61a...` pin preserved for legacy SC10 v1 compatibility only). Authorized live Sepolia demo completed `7/7` transactions (`TC01 Executed`, `TC02 Defeated`) within the owner authorization window (`#8075083508`, `#8076535084`).

### 1. Distinct Source, Exporter, Backend & Runtime Identities (No Conflation)
| Role | Commit SHA | Verification / Evidence |
|---|---|---|
| `journalSourceCommit` (rows 1–10 original deployment) | `86a0a5df064179aee4303b188f9e3c0960798b74` | Preserved unmodified in journal `f7675832...` |
| `sourceCommit` (audited deployment source, `--root`) | `b5df5ae6f4cac414bb559b9352dd7e16f55b6d47` | Dev-push CI PASS (`51758951346`, `51758951357`); TV2 Live Recovery Technical PASS with 3 recorded procedural exceptions ([Issue #20 `#8072030174`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8072030174)) |
| `exporterSourceCommit` (PR #175 merged exporter) | `08652202685a1920dc57d1e35c3dbdc3b6af65d3` | TV2 APPROVED ([PR #175](https://github.com/SE2026-21-1/dao-budget-simulator/pull/175#pullrequestreview-6509424766)); Dev-push CI PASS (`51823191461`, `51823191220`) |
| `be06ExecutionBackendSha` (PR #176 baseline H12411211) | `955eb1df354329cc56762c42ef8d67a20a5d0463` | TV4 APPROVED & merged; Dev-push CI PASS (`51824168849`, `51824168682`); used for baseline Strict BE06 `H = 12411211` |
| OpenStack backend release pins (PR #177 merged) | `4eb4db92a4ea86d044bf2a9f02188fb66eb8d21c` | TV2 APPROVED ([PR #177](https://github.com/SE2026-21-1/dao-budget-simulator/pull/177#pullrequestreview-6509495655)); Dev-push CI PASS (`51825419851`, `51825419837`) |
| **Live deployed OpenStack backend (PR #178 merged)** | `61575e1685bce3b85ad11c90c092639a30b7b867` (PR commit `97c6d39a...`) | **DEPLOYED LIVE** on `dao-demo-01` — TV2 APPROVED ([PR #178](https://github.com/SE2026-21-1/dao-budget-simulator/pull/178#pullrequestreview-6509749355)); Dev-push CI 11/11 PASS ([`51832027520`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51832027520)); `api` `sha256:5879a60d...`, `indexer` `sha256:0f96317e...` ([Issue #44 `#8074811647`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8074811647)) |
| **Live deployed Frontend & post-demo BE06 execution SHA (PR #179 merged)** | `9717165fa012a2afdabfb985ea80c5cf6efde095` (PR commit `a13c010d...`) | **DEPLOYED LIVE** on `fe-preview` & apex (`run 805`, `sha256:1ef98c72...`, `#8075324306`, `#8075988943`); Dev-push CI 11/11 PASS ([`51836294617`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51836294617)); used to execute post-demo Strict BE06 `H = 12412093` |
| Frontend wording polish (PR #180 merged) | `4a68d29c68d2...` | Merged into `Dev`; Dev-push CI PASS (`51851422288`) |
| **Live deployed OpenStack backend + PR #181 concurrency fix** | `6fcfc19e633f5d93599beed48902d118b424c4e0` (PR commit `172324fff9e305d02a079b2165c8b48af3731260`) | **DEPLOYED LIVE & P0-C ACCEPTED** — TV2 APPROVED ([`#6510517586`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/181#pullrequestreview-6510517586)), TV1 APPROVED ([`#6510535817`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/181#pullrequestreview-6510535817)), Dev-push publish CI 11/11 PASS ([`51852880386`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51852880386)); rolled out at `22:29 UTC` (`api@sha256:9d38b30c...`, `indexer@sha256:afffa85a...`, `#8078110235`); TV2 P0-C **PASS** (`1,013/1,013` HTTP `200 OK`, `0` `503 DATA_NOT_READY`, `p95 = 235.5ms`, `H = 12412514..12412521`). |

### 2. Baseline Strict BE06 (`H = 12411211`, Preserved Unmodified) & Operational Serving Pins
- **Official TV4 Foundry manifest handoff:** [Issue #20 `#8072842837`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8072842837) — [`manifest.json`](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/96b2a667392728b945233468c0b1451a8c13e457/docs/evidence/sc10-sepolia-17of17-20261225/manifest.json) (`301,155 bytes`, SHA-256 `32983c4b6d42c07252d3b5c6af57e2a8cb5a5c4a9a8bd7c34fb33aa82f903248`), independently approved `provenance.json` SHA-256 `5c8c1b28101bf7726653fd064299e7ddd37f8f74f54a38c03dced78cdd92b081`, K2 audit `12411117` / tip `12411149`.
- **Accepted Baseline Strict BE06 (`H = 12411211`, `K = 2`) — PASS (immutable, never re-run):** [Issue #20 `#8073690062`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8073690062), [Issue #44 `#8073690538`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8073690538), and preserved evidence in [`docs/evidence/be06-live-sepolia-H12411211-20261225/`](evidence/be06-live-sepolia-H12411211-20261225/) (all 9 baseline files & `SHA256SUMS.txt` untouched):
  - `H = 12411211`, `blockHash = 0xd174f38ad42f0d745a239d0801f08708a3e46bc10674ddd5cfcbe07a975e9e15`: `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, `be06Verification = verified`, `treasuryBalance = 10,000 BUD`.
  - **Operational OpenStack serving pins vs historical raw ingestion start (strictly separate per TV1 `#6509870136`):**
    - **Runtime OpenStack `indexer.json` serving pin:** **`fromBlock = 12407157`** (`scanFromBlock` in the official Foundry manifest — `GOV` deployment block; enforced by [`indexer/be06/manifest.ts:211-219`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/61575e1685bce3b85ad11c90c092639a30b7b867/indexer/be06/manifest.ts#L211-L219) and [`deploy/preflight.mjs:37`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/61575e1685bce3b85ad11c90c092639a30b7b867/deploy/preflight.mjs#L37)).
    - **Historical 4-role raw ingestion start (baseline `H = 12411211` `dao_reference` only):** **`12407160`** (`BUD` deployment block; preserved in historical baseline evidence, not used as runtime `indexer.json` `fromBlock`).
    - Serving & dump pins: `CHAIN_ID = 11155111`, SQL `deploymentId = 1`, `DEPLOYMENT_ID` / `VITE_DEPLOYMENT_ID = be06-11010f2f6806b85d4f761513`, `schemaFingerprint = 492264513f659f1519ef4022e4b126b94ae537e22acd56a070c13d859e1fbbfb`, `migrationSetFingerprint = 610bfb5f26eee799dcc81347c4da84fc02515b6a9800880688511982e445a8d3`, custom dump `dao-sepolia-rebuilt-H12411211.dump` (`54e2bdd7...`, restored live by TV4 `#8074226793`).
- **Pre-Demo Public Sepolia API Acceptance (`H = 12411689` / `H = 12411698`) — PASS:** [Issue #44 `#8074963795`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8074963795), [`public-sepolia-api-acceptance.json`](evidence/be06-live-sepolia-H12411211-20261225/public-sepolia-api-acceptance.json) (SHA-256 `39d98fffff934952419015bc5b50b7ef48ce9fe5f48aba42f02712204d5657b8`).

### 3. Live Frontend–Backend Integration & Post-Demo Strict BE06 Acceptance (`H = 12412093`, `K = 2`) — PASS
All post-demo & P0-C sanitized artifacts and verified digests are stored in [`docs/evidence/be06-postdemo-sepolia-H12412093-20261226/`](evidence/be06-postdemo-sepolia-H12412093-20261226/) (`SHA256SUMS.txt` verified `7/7 OK`):

- **Independent Frontend–Backend Integration Acceptance — PASS ([Issue #44 `#8075847106`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8075847106)):**
  - [`fe-sepolia-integration-acceptance.json`](evidence/be06-postdemo-sepolia-H12412093-20261226/fe-sepolia-integration-acceptance.json) (SHA-256 `75ff6e2c3c723989e6a04922bb3ab8ea004834cd6d67cfc1d2225803df6085bd`): verified `https://fe-preview.dao-budget-simulator.xyz` in real browser (`9717165f`, run 805, `11155111 / be06-11010f2f6806b85d4f761513`, exact 5 contracts, 0 console errors, 0 failed API requests, reload + fresh tab persistence, dual-RPC verified live progression `H = 12411912 → 12411917`), and verified apex `https://dao-budget-simulator.xyz` on Cloudflare edge serving byte-for-byte identical `9717165f` release. Confirmed independently by TV3 ([`#8075854995`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8075854995)) and TV4 ([`#8075988943`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8075988943)).
- **Independent Post-Demo 7/7 Canonical Receipts, On-Chain EIP-1898 State (`H = 12412093`) & Live Public API (`H = 12412234`) — PASS:**
  - [`postdemo-chain-and-public-api-H12412093.json`](evidence/be06-postdemo-sepolia-H12412093-20261226/postdemo-chain-and-public-api-H12412093.json) (SHA-256 `35dc444794acde7599f0d3c8057c0a47f42b6b396b2a7d879dfc41d82557b55b`):
    - Verified all `7/7` demo transactions from TV4 ([`#8076535084`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8076535084), commit `cd3d369a...`) on two independent Sepolia RPCs: all sent to `Governor` with `value = 0`, status `0x1`, canonical `K >= 144`, exact cumulative fee `89,795,141,312,202 wei` (`<= 10^15 wei` cap).
    - EIP-1898 on-chain verification at exact covering **`H = 12412093` (`0x93d30eac1ab8bdfb1cc63b468716d4d7b64301d7dbe2c5006e614aa9776ddad2`)**:
      - **TC01** (`proposalId 76862766...718227`): `state = 7 (Executed)`, `forVotes = 700e18` (`A=400`, `B=300`), `against = 0`, `abstain = 0`, **`paidRequests(tc01) = true`**, single `1,000 BUD` disbursement (`0xe73f7e07...`, block `12412061`).
      - **TC02** (`proposalId 36891853...451197`): `state = 3 (Defeated)`, `forVotes = 100e18` (`D=100 < quorum 200`), `against = 0`, `abstain = 0`, **`paidRequests(tc02) = false`**, zero queue/execute/disbursement.
      - **BUD Balances:** `Treasury = 9,000 BUD` (`9000000000000000000000`), `Recipient (0xB069...7e0a) = 1,000 BUD` (`1000000000000000000000`).
    - Live public API `https://api.dao-budget-simulator.xyz` pinned at `H = 12412234` (dual-RPC canonical match PASS): all 6 GET endpoints `200`, `proposalCounts = { total: 2, Executed: 1, Defeated: 1 }`, `Treasury = { totalIn: 10000e18, totalOut: 1000e18, balance: 9000e18 }`, `outboundTransfers = 1` (zero double-counting), consistent with TV3 UI snapshots (`#8075854995`).
- **Strict BE06 Post-Demo Rebuild & Compare at Covering `H = 12412093` (`K = 2`) — PASS:**
  - Executed on `Dev` `9717165f` against two fresh isolated PostgreSQL 18.7 databases (`dao_postdemo_reference` vs empty `dao_postdemo_rebuild`, leaving baseline `H = 12411211` databases untouched) with official bundle (`32983c4b...`), approved provenance (`5c8c1b28...`), and runtime `fromBlock = 12407157`:
    - [`be06-rebuild-H12412093.json`](evidence/be06-postdemo-sepolia-H12412093-20261226/be06-rebuild-H12412093.json) (SHA-256 `27f824ffde0d8c8c222c72fb32fd6e3ac1bac57cfc6d555c5734be37ca118446`): **`result = rebuilt`**, `deploymentName = be06-11010f2f6806b85d4f761513`, `counts = { proposals: 2, votes: 3, operations: 1, transfers: 2, disbursements: 1 }`, `treasury = { totalIn: 10000e18, totalOut: 1000e18, balance: 9000e18 }`, `decodeWarnings = { complete: true, unknownTopics: 0, decodeErrors: 0 }`.
    - [`be06-compare-H12412093.json`](evidence/be06-postdemo-sepolia-H12412093-20261226/be06-compare-H12412093.json) (SHA-256 `53d1d704af2ba5d02eb5c8b0bb0069b4c32c843fc14f8c87bab5a455cccfe13d`) & [`be06-compare-H12412093.md`](evidence/be06-postdemo-sepolia-H12412093-20261226/be06-compare-H12412093.md) (SHA-256 `59d62cfa645b8b8c4ecccff3bdc003ac95d682a8da4fc0085415ca8bdc73f777`): **`result = equal`**, **`mismatches = 0`**, **`chainCrossCheck = { reference: PASS, rebuild: PASS, proposals: 2, operations: 1, treasuryBalance: 9000000000000000000000 }`**.
- **Transient `503 DATA_NOT_READY` Investigation & PR #181 Resolution:**
  - Root cause confirmed as PostgreSQL `REPEATABLE READ` serialization failure (`SQLSTATE 40001`, `could not serialize access due to concurrent delete`) on `DELETE FROM api_read_snapshots WHERE expires_at<=clock_timestamp()` when concurrent readers raced expired snapshot cleanup (`40/1,056` = `3.8%` in TV4's pre-fix production probe).
  - Resolved in **PR #181** (`172324ff`, merged at `6fcfc19e`): retries `23505`/`40001` with bounded `retries = 5` (failing closed with `503 DATA_NOT_READY` after 6 attempts while keeping all BE07 recovery gates intact). Verified by TV2 on PostgreSQL 18.7 (`9/9` official tests + `pool.max = 1` / `50/50` burst waves + bounded persistent-`40001` probe) and formally **APPROVED (Implementation Accepted)** at [`#6510517586`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/181#pullrequestreview-6510517586); merged into `Dev` at `6fcfc19e` with Dev-push CI PASS (`51852887012`). Rolled out live at `22:29 UTC` (`api@sha256:9d38b30c...`, `indexer@sha256:afffa85a...`, Dev-push publish CI `51852880386` 11/11 PASS, `#8078110235`) and **P0-C Live API Acceptance PASS** ([`pr181-p0c-live-api-acceptance.json`](evidence/be06-postdemo-sepolia-H12412093-20261226/pr181-p0c-live-api-acceptance.json), SHA-256 `6beaf946b5065015c00ded01884df613d3af0a59ac9bbffc00c2d93b4cf6814e`; [`pr181-p0c-live-api-acceptance.md`](evidence/be06-postdemo-sepolia-H12412093-20261226/pr181-p0c-live-api-acceptance.md), SHA-256 `36c1328e401d61c968125e35657d689ebfcb94bbb23063eb58b94d7fbb13145c`): pinned 6/6 GETs + dual-RPC K2 at `H = 12412514` PASS, cursor/wrong-hash/CORS/anti-Anvil PASS, and 8 concurrent readers over 90s (`22:40:45–22:42:16 UTC`) returned **`1,013/1,013` HTTP `200 OK`**, **`0` `503 DATA_NOT_READY`**, `0` timeouts, `0` data inconsistencies, `p95 = 235.5ms`, spanning 8 blocks (`12412514..12412521`), with post-load health `ok / synced / ready`.

### 4. Remaining Release Gates (Explicit Distinction — Still OPEN / HOLD)
- **PR #181 (`6fcfc19e`) Live Deploy & P0-C Acceptance — COMPLETE (PASS):** TV4 rolled out `6fcfc19e` (`#8078110235`) and TV2 P0-C passed `1,013/1,013` HTTP `200 OK` (`0` `503 DATA_NOT_READY`, `p95 = 235.5ms`); **TV2 Final Technical Acceptance is PASS** (optional TV4 PostgreSQL server-log cross-check for `22:40:45–22:42:16 UTC` noted on Issue #44).
- **Cloudflare `Always Use HTTPS` Redirect (Owner):** `http://dao-budget-simulator.xyz` currently returns `200` instead of redirecting to `https://` (`#8075854995`, `#8075988943`).
- **Owner Decision on Demo Video (`#8077550454`):** Group will conduct a **live demo to the instructor**; a separate recorded demo video is **no longer a release or submission gate**.
- **Cross-Machine Clean-Clone & Final `Dev -> main` Release Promotion (PR #52 — Draft/HOLD):** awaits owner `Always Use HTTPS` redirect, clean-clone reproduction on final selected SHA (TV4), final 49-ID evidence map / report / slides, independent reviews, and final-SHA mandatory CI per Requirements §10.

---

## Historical Snapshot — 2026-12-09 (Retained for Audit Provenance)

> **Historical note:** The baseline references below (`970ef0e`, `6447755`, `e17ef61a...` as active pin, `#62/#73` pending, Sepolia absent, `TIMING_NO_GO`) reflect the **2026-12-09 snapshot** prior to the 2026-12-24/25 Foundry Sepolia deployment (`17/17 DEPLOYED_K2`), `7/7` live demo, and PRs `#175–#181`. They are retained unchanged for historical continuity and do not describe current Sepolia status.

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

“Historical accepted” is limited to its recorded source, run, deployment and receiver. Live Sepolia (`11155111`, baseline `H = 12411211`, post-demo covering `H = 12412093`, live API `H = 12412234`) status is tracked separately alongside remaining release gates.

| Work | Source/runbook | Historical state (2026-12-08/09) | Current Sepolia live & post-demo state (2026-12-25/26) |
|---|---|---|---|
| BE01 schema/API fixture | `database/migrations/001_initial.sql`, `database/queries/`; [BE01 checklist](be01-checklist.md) | Historical schema/constraints and fixtures accepted in BE01 scope. | **PASS (`61575e16` / `9717165f` / `6fcfc19e`):** CI green; `schemaFingerprint = 49226451...` & `migrationSetFingerprint = 610bfb5f...` verified on live `dao-demo-01` and post-demo `dao_postdemo_rebuild`. |
| BE02 reader/decoder/raw storage | `indexer/reader.ts`, `decoder.ts`, `storage.ts`; [indexer guide](indexer.md) | Synthetic RPC/PostgreSQL evidence retained. | **PASS through post-demo `H = 12412093`:** 10/10 batches (`fromBlock = 12407157`), `decodeComplete = true`, `unknownTopics = 0`, `decodeErrors = 0`, `ignoredAncillaryEvents = 16`. |
| BE03 checkpoint/idempotency | `indexer/syncer.ts`, `worker.ts`; [BE03](be03.md) | Historical raw/checkpoint/restart tests accepted in cited scope. | **PASS live (`61575e16`):** continuous worker on `dao-demo-01` indexed all 7/7 demo txs cleanly through `H = 12412234+` with 0 worker errors/restarts. |
| BE04 projections/publication | `indexer/projection/`; [BE04 checklist](be04-checklist.md) | Historical projection/database evidence retained. | **PASS through post-demo `H = 12412093`:** `proposals = 2` (`1 Executed`, `1 Defeated`), `votes = 3`, `operations = 1`, `transfers = 2`, `disbursements = 1`, `Treasury = 9,000 BUD` (single `1,000 BUD` outflow, zero double-count). |
| BE05 read API/cursors | `indexer/api/`; [API guide](api.md) | Historical API tests/lifecycle evidence retained. | **PASS live (`H = 12411689` pre-demo & `H = 12412234` post-demo) + PR #181 merged (`6fcfc19e`):** all 6 GETs, CORS, and anti-Anvil verified PASS; PR #181 (`6fcfc19e`, `api@sha256:9d38b30c...`) deployed live & **P0-C PASS** (`1,013/1,013` HTTP `200 OK`, `0` `503 DATA_NOT_READY`, `p95 = 235.5ms`, cursor/CORS/fail-closed PASS, `H = 12412514..12412521`). |
| BE06 rebuild/compare | `indexer/be06/`; [BE06](be06.md) | #42 accepted historical H24 rebuild/compare for source `4cba99a…`. | **LIVE STRICT BE06 PASS — BASELINE `H = 12411211` AND POST-DEMO `H = 12412093`:** both `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck: reference = PASS, rebuild = PASS`, `Treasury = 9,000 BUD` at `H = 12412093`. |
| BE07 reorg/recovery | `indexer/recovery.ts`, migration 005; [BE07](be07.md) | Historical recovery acceptance retained. | **PASS (`61575e16` / `6fcfc19e`):** CI green, BE07 recovery/replaying/rebuild_required gates re-verified in PR #181 (`9/9` PG 18.7), live `/api/health` reports `recoveryStatus = ready`. |
| BE08 performance/freshness | [BE08](be08.md), QA runbooks | Historical measurements remain tied to population, machine and source. | **PASS in CI (`be08-release-gate`) on `61575e16` / `9717165f` / `6fcfc19e`:** live public API freshness observed `7..12s` (`<= 30s`). NFR02/03 claims remain bound to recorded workload/provider/source. |
| BE09 integration/receiver | [QA07](qa07-e2e.md), Issues #19/#40/#41 | Closed/accepted in explicit historical local/receiver scope and limitations. | **PASS (`#8075847106`, `#8075854995`, `#8075988943`, `#8076535084`):** live `fe-preview` + apex (`9717165f`) + public API + 7/7 Sepolia TC01/TC02 chain–DB–API–UI verified consistent. |
| BE10 handover | [indexer](indexer.md), [API](api.md), [BE06](be06.md), [BE07](be07.md), [BE08](be08.md), [QA07](qa07-e2e.md) | #42 closed; BE10 accepted with TV4 signoff for historical source/run. | **COMPLETE:** baseline `H = 12411211` bundle (`be06-live-sepolia-H12411211-20261225/`) and post-demo `H = 12412093` bundle (`be06-postdemo-sepolia-H12412093-20261226/`) published with verified `SHA256SUMS.txt`. |

---

## Requirements traceability (All 49 Original IDs Retained)

Requirements baseline remains `docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md` (49 original IDs intact): **FR01–FR16** (16), **BR01–BR07** (7), **NFR01–NFR08** (8), **TC01–TC14** (14), **INV01–INV04** (4).

| Requirement | Implementation/test surface | Evidence scope and remaining release gap |
|---|---|---|
| FR01–FR03, FR05–FR08, FR10, FR12 | Contracts (`GOV`, `BUD`, `Treasury`, `Timelock`, `Governor`), Foundry suite, live Sepolia `17/17` + `7/7` demo | **PASS on live Sepolia:** `17/17 DEPLOYED_K2` (`#8072030174`, `#8072842837`) + `7/7` live TC01 (`Executed`, `700 For`, `1,000 BUD`) & TC02 (`Defeated`, `100 For`, `0 BUD`) verified on dual RPCs (`#8076535084`, `postdemo-chain-and-public-api-H12412093.json`). |
| FR04 list/detail/pagination | API projection/query, cursors; API tests | **PASS live post-demo (`H = 12412234`):** populated `/api/proposals` (`2`), `/api/proposals/:id`, `/api/proposals/:id/votes` (`2` for TC01, `1` for TC02), and `/api/treasury/transfers` (`2`) verified pinned to same `H`/hash/revision. |
| FR09 Treasury ledger | BE04 projections and ledger tests | **PASS live post-demo (`H = 12412093` & `H = 12412234`):** `totalIn = 10,000 BUD`, `totalOut = 1,000 BUD` (single `BudgetDisbursed` + `Transfer` log `#831`, no double-count), `balance = 9,000 BUD`, matching EIP-1898 `BUD.balanceOf(Treasury)`. |
| FR11 dashboard consistency | Frontend read model and QA07 | **PASS live (`#8075847106`, `#8075854995`):** `fe-preview` and apex (`9717165f`) verified consistent with public API & chain (`11155111 / be06-11010f2f6806b85d4f761513`, exact 5 contracts, `9,000 BUD` post-demo). |
| FR13 ingestion/raw/dedup | BE02/03 reader, decoder, storage | **PASS through `H = 12412093`:** 10/10 batches (`scanFromBlock = 12407157`), `decodeComplete = true`, `0` unknown topics / decode errors. |
| FR14 checkpoint/restart/reorg | BE03/07 worker, recovery, migration 005 | **PASS live (`61575e16`) & CI (`6fcfc19e`):** live `recoveryStatus = ready`, 0 worker errors/restarts, BE07 gates intact. |
| FR15 rebuild | BE06 isolated target/normalized compare | **LIVE STRICT BE06 PASS — BASELINE `H = 12411211` & POST-DEMO `H = 12412093`:** `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`. |
| FR16 read API | BE05 API and OpenAPI | **PASS live (pre-demo `H = 12411689`, post-demo `H = 12412234`) + PR #181 (`6fcfc19e`):** 6/6 GETs, CORS, anti-Anvil PASS; PR #181 (`6fcfc19e`) deployed live & **P0-C PASS** (`1,013/1,013` `200 OK`, `0` `503 DATA_NOT_READY`). |
| BR01–BR07, INV01–INV04 | Contracts, roles, quorum/delay/threshold, Foundry fuzz/invariants | **PASS on live Sepolia:** `17/17` role audit + `7/7` live TC01/TC02 (`paidRequests` TC01 `true` / TC02 `false`, `700 >= 200` Executed, `100 < 200` Defeated, single `1,000 BUD` spend) + CI Foundry suite. |
| NFR01, NFR06, NFR08 | Security, custody, usability, auditability | Encrypted custody, read-only BE06 intake, no secrets/RPC URLs in FE/API/evidence; owner `Always Use HTTPS` redirect remains open (`#8075988943`). |
| NFR02 p95 <1s workload | BE08 benchmark harness | CI `be08-release-gate` PASS on `61575e16` / `9717165f` / `6fcfc19e`; reuse only matching 100-proposal/1,000-vote/10-client/60s evidence with machine/source details. |
| NFR03 freshness ≤30s | worker/publication timing | Live public `https://api.dao-budget-simulator.xyz` observed `lagSeconds = 7..12s` (`<= 30s`), `synced` (`lagBlocks = 0`) at `H = 12411698`. |
| NFR04 recovery/atomicity | BE03/04/07 | Verified in CI (`61575e16`, `6fcfc19e`), TV4 restore/rehearsal (`#8074226793`), and live OpenStack production runtime. |
| NFR05 reproducibility | lockfiles, README, CI | Clean-clone reproduction on final selected SHA remains a release gate (TV4 cross-machine verification per Issue #44 `#8073073079`). |
| NFR07 tests/CI | workflows and negative tests | Mandatory Dev-push CI green on `08652202`, `955eb1df`, `4eb4db92`, `61575e16` (`#178`), `9717165f` (`#179`), `4a68d29c` (`#180`), and `6fcfc19e` (`#181`); final selected-SHA CI required before PR #52. |
| TC01–TC10, TC13–TC14 | Governance lifecycle, attack/negative/UI E2E | **PASS on live Sepolia (`TC01 Executed 1,000 BUD` + `TC02 Defeated`, `#8076535084`, `#8075854995`, `postdemo-chain-and-public-api-H12412093.json`)** + historical/CI negative & attack suites retained. |
| TC11 restart/reorg | BE03/07 tests | Historical + CI (`61575e16`, `6fcfc19e`) PASS; TV4 rehearsal restart/kill PASS. |
| TC12 same-H rebuild | BE06 | **LIVE STRICT BE06 PASS (`H = 12411211` AND post-demo `H = 12412093`, `mismatches = 0`, `chainCrossCheck PASS`)**; never combine differing H/hash/revision. |

Deferring PR62/73 does not defer core governance, BR05/TC09 insufficient-funds → top-up → retry, or any required indexer/API requirement. What-if hypothetical ordering/comparison/export and pinned live Treasury reader remain deferred under Core MVP scope (Option C).

---

## Historical evidence index

- #19: wallet/form/governance handoff; accepted with documented historical limitation.
- #40/#41: actual receiver lifecycle and local receipt→worker→API→UI scope accepted for cited sources.
- #42: BE10 accepted; historical BE06 H24 rebuild and separate API-only restart H22 are different evidence.
- #43: SC06 accepted for referenced artifacts/ABI/config.
- #20: historical pre-Foundry status superseded on 2026-12-25 by actual Sepolia `17/17 DEPLOYED_K2` (`#8071737067`), TV2 Live Recovery Technical PASS with recorded exceptions (`#8072030174`), official Foundry manifest (`#8072842837`), and TV2 Live Strict BE06 PASS (`#8073690062`).
- PR78/Dev CI: exact historical application merge SHA/tree and Dev-push runs are recorded in [Issue44 packet](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7441538135). Later Dev documentation merges do not relabel those tests as a new application campaign.

## Historical Public API and backend handoff — 09/12/2026 (Superseded by 2026-12-25/26 Sepolia Cutover & Post-Demo Verification)

[TV2's read-only public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7551558270) observed HTTP 530 with Cloudflare body `error code: 1033` for public API health/summary and read-only RPC; Netlify's static frontend returned 200. Its served bundle configured API host `api.dao-budget-simulator.xyz`, chain 31337 and deployment name `dao-demo-anvil`, but the deployed backend SHA and actual serving manifest were not verified. A Cloudflare edge response is neither API health JSON 503 nor proof of a PostgreSQL/publication defect.

[PR92's backend packet](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6bb690512fb7d8250d3ccc59b0605d4c5fc2db4c/docs/evidence/tv4-continuation-20261209/backend-readiness.vi.md) recorded backend VM SHUTOFF at its sampled time, host MemAvailable about 1.3 GiB versus a 2 GiB backend flavor plus overhead, Docker `restart: unless-stopped`, an unreviewed backend workflow trust-pin mismatch and no privileged offline autostart inventory.

**Later read-only continuation (09/12/2026, 15:48–15:52 UTC):** [TV2's new public probe](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7556979267) received HTTP 200 JSON for scoped health/summary/proposals/transfers at Anvil-labelled chain 31337, H19/hash `0x25aaef1a0a1f9811aeb0bef2a6f9fb211214b515d0c676545628a4cfd7d43585`/revision `f6a85b70-b30d-4b15-9432-f7a364b71915`. Health was **degraded** with publication ready but indexer lagging; public RPC `eth_chainId` returned HTTP 502 twice. [TV4's later VM inventory](https://github.com/SE2026-21-1/dao-budget-simulator/blob/565f24c3d28394b61007be07922ad6596332bb12/docs/evidence/tv4-continuation-20261209/current-readiness.md) recorded backend **RUNNING** at its sampled time, while Anvil/indexer were exited.

**Superseded on 2026-12-25/26 (`#8074226793`, `#8074811647`, `#8074963795`, `#8075847106`, `#8076535084`):** OpenStack `dao-demo-01` serves live Sepolia (`61575e16`, runtime `fromBlock = 12407157`), `fe-preview` and apex `dao-budget-simulator.xyz` serve live Sepolia (`9717165f`), `7/7` TC01/TC02 demo transactions completed within authorization, and TV2 verified Strict BE06 covering `H = 12412093` (`equal`, `mismatches = 0`, `chainCrossCheck PASS`) plus live public API (`H = 12412234`). PR #181 (`6fcfc19e`, `api@sha256:9d38b30c...`) was deployed live (`#8078110235`) and passed TV2 P0-C live acceptance (`1,013/1,013` HTTP `200 OK`, `0` `503 DATA_NOT_READY`, `p95 = 235.5ms`, `H = 12412514..12412521`).

Do not call SQL H58 a publication at H52. Every same-H claim must retain chain/deployment/manifest, H, block hash and publication revision. Do not reopen #19/#40–43 absent regression. Do not treat historical browser evidence as current receiver acceptance.

---

## Selected-SHA checklist (Updated through Post-Demo Covering `H = 12412093`)

- [x] Record Core MVP first (Option C) scope and retire legacy Option B (`#8030595018`, `#8037561553`, `#8073073079`).
- [x] Verify clean checkout SHA/tree, lockfiles, and official Foundry `17/17 DEPLOYED_K2` manifest (`32983c4b...`) with separate `journalSourceCommit` (`86a0a5df...`), `sourceCommit` (`b5df5ae6...`), `exporterSourceCommit` (`08652202...`), and backend/FE SHAs (`955eb1df...` / `4eb4db92...` / `61575e16...` / `9717165f...` / `6fcfc19e...`), while keeping legacy `e17ef61a...` compatibility pin intact.
- [x] Bind actual `17/17` Sepolia manifest/hash, chain `11155111`, 5 contract addresses/creation data, canonical receipts, and final role audit (`#8072030174`, `#8072842837`).
- [x] Run baseline live Strict BE06 (`H = 12411211`, `0xd174f38a...`, `K = 2`): `rebuilt`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, `be06Verification = verified`; export and test-restore `dao-sepolia-rebuilt-H12411211.dump` (`54e2bdd7...`, `schemaFingerprint = 49226451...`).
- [x] Merge `#178` (`61575e16`) and `#179` (`9717165f`); confirm TV4 receipt/restore with runtime `fromBlock = 12407157` (`#8074226793`); complete Cloudflare API cutover (`#8074811647`) and TV2 public Sepolia API + CORS + anti-Anvil acceptance (`#8074963795`, `public-sepolia-api-acceptance.json`).
- [x] Deploy & verify live Sepolia frontend (`fe-preview.dao-budget-simulator.xyz` and `dao-budget-simulator.xyz`, `9717165f`) pinned to `11155111 / be06-11010f2f6806b85d4f761513` with zero Anvil/fixture fallback (`#8075847106`, `#8075854995`, `#8075988943`, `fe-sepolia-integration-acceptance.json`).
- [x] Execute owner-authorized `7/7` live Sepolia TC01 (`1,000 BUD` Executed) + TC02 (`Defeated`) to `K = 2` (`#8075083508`, `#8076535084`), reconcile chain–DB–API–UI (`postdemo-chain-and-public-api-H12412093.json`), and pass Strict BE06 at covering `H = 12412093` (`0x93d30eac...`, `equal`, `mismatches = 0`, `chainCrossCheck PASS`, preserving baseline `H = 12411211`).
- [x] Review & accept PR #181 (`172324ff`, TV2 APPROVE `#6510517586`) bounding concurrent snapshot-cleanup `40001` retries; merged into `Dev` at `6fcfc19e` with Dev-push CI PASS (`51852887012`).
- [x] Deploy PR #181 (`6fcfc19e`, `api@sha256:9d38b30c...`) on `dao-demo-01` (`#8078110235`) and pass TV2 P0-C live API + 90s 8-reader concurrency acceptance (`1,013/1,013` HTTP `200 OK`, `0` `503 DATA_NOT_READY`, `pr181-p0c-live-api-acceptance.json`).
- [ ] Enable Cloudflare `Always Use HTTPS` redirect on apex (Owner).
- [ ] Clean-clone reproduction on final selected SHA with pinned toolchain/lockfiles (TV4 cross-machine verification) and full 49-ID evidence map.
- [ ] Complete final report, slides, live-demo rehearsal (separate video removed per owner decision `#8077550454`), independent reviews, and final group decision.
- [ ] Only then may maintainer/group consider PR #52 (`Dev -> main`) under repository policy; this checklist grants no promotion or operational authority.

Runbook commands are in linked docs; no new script or endpoint is introduced here.

## Roles and ownership (per Issue #44 `#8073073079`, `#8074533506`, `#8077550454`)

- **TV1 (`nvdungmim`):** contracts, governance, invariants/security, deployment metadata, final synthesis & 49-ID traceability.
- **TV2 (`daongocuong`):** indexer/PostgreSQL/BE06/BE05 API, Live Strict BE06 (`H = 12411211` baseline & `H = 12412093` post-demo), public API & FE–BE integration acceptance, PR #181 review & P0-C post-deploy verification.
- **TV3 (`LangXiTrum2005`):** core frontend/wallet/governance UI (`VITE_DEPLOYMENT_ID = be06-11010f2f6806b85d4f761513`), live FE UI/API acceptance, responsive/keyboard checks, and live demo presentation prep.
- **TV4 (`dung0611`):** integration/release evidence, OpenStack backend/FE deployment (`61575e16`, `9717165f`, PR #181 `6fcfc19e` rollout), authorized `7/7` TC01/TC02 execution (`#8076535084`), clean-clone verification on second machine, and release checklist.
- **Group:** final selected-SHA decision, report/slides review, live demo rehearsal, and PR #52 release acceptance.

## TV2 report and defense outline

Report: describe the RPC→reader/decoder→raw PostgreSQL/checkpoint→projection/publication→read API→frontend chain; deployment-scoped identity, idempotency, transaction boundaries, K/reorg publication gating, BE06 same-H/hash compare (baseline `H = 12411211` and post-demo `H = 12412093`), runtime `scanFromBlock = 12407157` vs historical baseline 4-role raw start `12407160`, API cursor/snapshot (`asOfBlock`/`asOfBlockHash`/`snapshotRevision`), concurrent snapshot-cleanup `40001` bounded retry (PR #181), and Treasury no-double-count rule (`10,000 → 9,000 BUD`). Attribute each result to its actual source/run/H/hash (keeping `86a0a5df`, `b5df5ae6`, `08652202`, `955eb1df`, `4eb4db92`, `61575e16`, `9717165f`, and `6fcfc19e` distinct). Historical BE01–10/#19/#40–43 acceptance remains distinct from live Sepolia acceptance. NFR02/03 numbers retain workload/provider/machine/source. Link contributions through Git history; do not estimate.

Slides: (1) TV2 scope/requirements, (2) architecture/data flow, (3) schema/raw data/idempotency, (4) checkpoint/K/reorg, (5) projection/Treasury ledger, (6) API snapshots/asOfBlock & PR #181 concurrency fix, (7) live Sepolia Strict BE06 (`H = 12411211` baseline + `H = 12412093` post-demo TC01/TC02) & public API/FE evidence, (8) release gates and limitations.

Defense prompts: why retain raw logs; how dedup/idempotency works; what checkpoint does and does not prove; how recovery fences publication; how same-H rebuild is compared; why runtime `fromBlock = 12407157` (`scanFromBlock`) differs from historical baseline 4-role raw start `12407160`; what `asOfBlock`/`snapshotRevision` means; why `REPEATABLE READ` snapshot cleanup caused SQLSTATE `40001` and how PR #181 bounds retries without weakening BE07; how Treasury events avoid double-counting; why multiple SHAs are kept distinct; why backend/data acceptance is separate from final PR #52 release promotion.

Remaining release blockers (zero backend/indexer/DB/API technical blockers): owner `Always Use HTTPS` redirect on apex, cross-machine clean-clone reproduction on final selected SHA (TV4), TV1 final delta review on PR #89, and final report/slides/live-demo group release approval for PR #52 (separate demo video removed per `#8077550454`).
