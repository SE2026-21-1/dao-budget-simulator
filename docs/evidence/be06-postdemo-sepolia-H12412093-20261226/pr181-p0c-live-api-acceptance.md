# TV2 P0-C Final Live API Acceptance (Post-PR #181 Rollout `6fcfc19e`)

- **Verdict:** **PASS (TV2 Final Technical Acceptance — Live Sepolia Public API)**
- **Endpoint:** `https://api.dao-budget-simulator.xyz` (`chainId = 11155111`, `deploymentId = be06-11010f2f6806b85d4f761513`, `dataKind = "chain"`)
- **Verified UTC Window:** `2026-12-25T22:40:39.575Z` – `2026-12-25T22:42:15.834Z`
- **Deployed Release Confirmed (TV4 `#8078110235`, Dev-push Publish CI [`51852880386`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51852880386) 11/11 GREEN):**
  - Backend release SHA: `6fcfc19e633f5d93599beed48902d118b424c4e0` (rolled out `22:29 UTC`, DB not restarted, schema unchanged)
  - API image digest: `api@sha256:9d38b30cfbc3eb63b0a2fe8d015951dc22b19c152208c987ba89636348e8499c`
  - Indexer image digest: `indexer@sha256:afffa85a69b5911d1673f3d1872ebe1fa7f8689e7c178cdcddef8be890780f30`

## 1. Pinned 6/6 GET Verification & Dual-RPC Canonical K2 Cross-Check (`H = 12412514`)
- **Pinned Snapshot:** `asOfBlock = 12412514`, `asOfBlockHash = 0x00267474c014f615e22829cb3217b00133d1089d0d3a80c401cd3336f6244655`, `asOfTimestamp = 1798238400`, `snapshotRevision = 783a3292-cb20-465a-9676-1781b6090c0f`.
- **Health:** `200 OK`, `status = ok`, `database = up`, `indexer = synced`, `publication = ready`, `recoveryStatus = ready`, `lagBlocks = 0`, `lagSeconds = 2`, `confirmations = 2`, `rawDecodeComplete = true`, `unknownTopics = 0`, `decodeErrors = 0`.
- **All 6 GET Endpoints (8 calls including both TC01 & TC02 detail + votes):** all `200 OK` at identical `H`/hash/revision.
- **Dual-RPC Canonical K2 (`confirmations = 3` on both RPCs) & EIP-1898 Cross-Check:**
  - `TC01`: `Executed`, `700 For`, `paidRequests(tc01) = true`, `2` votes.
  - `TC02`: `Defeated`, `100 For`, `paidRequests(tc02) = false`, `1` vote.
  - `Treasury = 9,000 BUD` (`9000000000000000000000`), `Recipient = 1,000 BUD` (`1000000000000000000000`), `1` outbound transfer (`1,000 BUD`, zero double-counting).

## 2. Regression & Fail-Closed Checks
- **Cursor pagination (`/api/proposals?limit=1` → `nextCursor`):** page 1 (`200`, `1` item) + page 2 (`200`, `1` item), `2` distinct proposals, identical `asOfBlock`/`asOfBlockHash`/`snapshotRevision` across pages.
- **Fail-closed negative checks:** wrong `asOfBlockHash` → `409 SNAPSHOT_INVALIDATED`; missing `asOfBlockHash` → `400 INVALID_ARGUMENT`; unknown query param → `400 INVALID_ARGUMENT`; Anvil `chainId=31337` (`dao-demo-anvil` & `be06-11010f2f6806b85d4f761513`) → `404 DEPLOYMENT_NOT_FOUND`.
- **CORS:** `https://dao-budget-simulator.xyz` & `https://fe-preview.dao-budget-simulator.xyz` (`OPTIONS 204` / `GET 200`, exact ACAO); `https://other.invalid` (`OPTIONS 403` / `GET 403`, no ACAO).

## 3. Bounded Read-Only Concurrency Regression Test (PR #181)
- **Window:** `2026-12-25T22:40:45.292Z` – `2026-12-25T22:42:15.610Z` (`90.3s`, `8` concurrent readers across `/api/summary`, `/api/proposals`, `/api/treasury/transfers`; aligns with `API_SNAPSHOT_TTL_SECONDS = 900s` expiry window of pre-upgrade `~22:25–22:27 UTC` snapshots).
- **Results:**
  - **Total requests:** `1,013` (`339` `/summary`, `337` `/proposals`, `337` `/treasury/transfers`)
  - **HTTP `200 OK`:** **`1,013 / 1,013` (`100%`)**
  - **`503 DATA_NOT_READY`:** **`0`** (compared to pre-fix `40 / 1,056` = `3.8%` in PR #181)
  - **Timeouts:** **`0`**
  - **Data inconsistencies:** **`0`** (every response matched `Treasury = 9,000 BUD`, `totalIn = 10,000`, `totalOut = 1,000`, `2` proposals, `1` outbound transfer)
  - **Blocks spanned:** `8` (`12412514..12412521`), single `snapshotRevision = 783a3292-cb20-465a-9676-1781b6090c0f`
  - **Latency:** `min 118.4ms` · `p50 151.2ms` · `p95 235.5ms` · `p99 324.2ms` · `max 376.8ms`
- **Post-load health:** `200 OK`, `status = ok`, `database = up`, `indexer = synced`, `publication = ready`, `recoveryStatus = ready`, `asOfBlock = 12412521`, `0` decode issues.
- **Note on `40001` & BE07 recovery gates:** Valid BE07 recovery-gate `503 DATA_NOT_READY` remains intact (`9/9` PostgreSQL 18.7 tests in `#6510517586`, including deterministic `40001` lock-contention & bounded 6-attempt fail-closed trigger tests). `@dung0611` is invited to cross-check PostgreSQL logs on `dao-demo-01` for `SQLSTATE 40001`/`23505` and pool metrics during `22:40:45–22:42:16 UTC`.
