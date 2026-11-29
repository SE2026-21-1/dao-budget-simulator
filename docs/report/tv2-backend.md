# TV2 — Indexer, PostgreSQL và API (bản bàn giao 29/11/2026)

**Nguồn tích hợp đã kiểm:** `Dev` tại `498fcf5f15fadf38194612d89916ac519e88b59d`. Tài liệu này là bản tổng hợp phần TV2, không thay thế nghiệm thu release. PR #68 (freshness) và PR #65 (OpenAPI/Swagger) vẫn là các nhánh chưa tích hợp tại thời điểm lập bản này. BE09 Issue #40 chạy trên source riêng `7526e045753707599e98d08d69f1b64380027291`; không gán run đó cho Dev.

## Luồng dữ liệu

RPC log và block header được kiểm chain/deployment, giải mã theo ABI, ghi raw event và checkpoint vào PostgreSQL. Worker project dữ liệu nghiệp vụ và publish snapshot H/hash/revision theo transaction; API chỉ đọc publication đã được xác minh. Reorg đặt recovery gate trước khi replay, vô hiệu cursor cũ; trường hợp vượt cửa sổ yêu cầu rebuild vào database mới. Frontend dùng API snapshot, còn giao dịch ví gọi contract trực tiếp.

| Requirement | Implementation | Test | Evidence | Source SHA | Trạng thái |
|---|---|---|---|---|---|
| BE01, FR13 | `database/migrations/001_initial.sql`, `fixtures/api/`, `scripts/check_be01.mjs` | Fixture checker và isolated SQL CI | [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766); fixture/SQL là scope riêng | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev; không phải live chain |
| BE02, FR13 | `indexer/reader.ts`, `decoder.ts`, `storage.ts` | RPC/decoder và PostgreSQL CI | [Runbook](../indexer.md), [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766) | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev |
| BE03, FR14 | `indexer/syncer.ts`, checkpoint và confirmation K | Syncer/DB regressions CI | [Runbook](../be03.md), [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766) | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev; F29 fix riêng còn pending |
| BE04, FR13–FR15 | `indexer/projection/projector.ts`, read model SQL | Projection và atomic publication CI | [Runbook](../be04.md), [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766) | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev |
| BE05, FR16 | `indexer/api/server.ts`, sáu GET, signed cursor, H/hash/revision | API DB/live CI | [API contract](../api.md), [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766) | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev |
| BE06, FR15 | `indexer/be06/`, normalized compare cùng H/hash trên DB mới | BE06 pinned-H compare CI; receiver scope riêng | [Runbook](../be06.md), [#42](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42) | Dev `498fcf5f15fadf38194612d89916ac519e88b59d`; receiver source theo #42 | Receiver #42 completed; không rebuild vào DB phục vụ |
| BE07, FR14 | `indexer/recovery.ts`, migration 005, publication gate | Reorg/recovery/DB CI | [Runbook](../be07.md), [Dev CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766) | `498fcf5f15fadf38194612d89916ac519e88b59d` | Tích hợp Dev |
| BE08, NFR02–NFR04 | `scripts/check_be08_native.mjs`, retry/backoff và benchmark | Historical local benchmark/20 freshness samples; Dev BE08 CI | [Báo cáo local](../evidence/be08-20261027/report.md): 100 proposal/1.000 vote, 10 client/60,0065s, 38.159 data requests, p95 19,450ms, 0 lỗi; 20/20 freshness samples dưới 30s | Historical run-4 base `2adcbfac24fa34da9f76673a2404ef71dd3cb804` + patch SHA-256 `50fb690274fbf543cdbbb475495a62d1fb8c11b175b6898ff89e11d2c639e140`; Dev `498fcf5f15fadf38194612d89916ac519e88b59d` | Historical local PASS; [PR #68](https://github.com/SE2026-21-1/dao-budget-simulator/pull/68) F29 fix pending integration |
| BE09, backend handoff | `scripts/be09-local.sh` tại exact source #40 | Authorized one-attempt Restoration B, Windows API/RPC, owned shutdown | [TV2 binding](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250932473), [TV4 lifecycle](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7251092240) | `7526e045753707599e98d08d69f1b64380027291` | TV2/TV4 technical accepted; group closure pending |
| BE10, receiver restart/rebuild | Runbook và exact-run receiver evidence | Scoped API-only restart/rebuild | [#42](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42) | Exact source/run theo #42; không gán Dev SHA cho receiver | Completed trong phạm vi #42 |
| OpenAPI/Swagger, FR16 docs | `indexer/api/openapi.json`, `/docs`, `/openapi.json` | Docs/schema/browser/CI | [PR #65](https://github.com/SE2026-21-1/dao-budget-simulator/pull/65) | `a9f9053926f121bacaf7979e2735ab1bcb47308e` | Pending integration |

## Số liệu và giới hạn nghiệm thu

- **NFR02:** báo cáo local BE08 ghi p95 data 19,450ms với 100 proposal, 1.000 vote, 10 client, 60,0065s và 0 lỗi. Max có spike trên 1s; tiêu chí là p95 dưới 1s, không phải mọi request dưới 1s.
- **NFR03:** cùng báo cáo có 20/20 mẫu event đủ K đến API dưới 30s; max 6.593,749ms. F29 trong [PR #68](https://github.com/SE2026-21-1/dao-budget-simulator/pull/68) cho thấy historical outage có thể báo `synced` sai do timestamp RPC lấy sau SQL wait. Không gán bản sửa chưa merge cho Dev.
- TV2 đã chạy regression mới trên exact PR #68 HEAD `9f8e63c17a62d06a5f4c43a423318ec9fc7d4969`: typecheck exit 0, 54/54 focused tests và 26/26 PostgreSQL 18.4/API tests PASS trong cluster riêng trên CuONGTUF. Đây là review local; comment/review GitHub và integration còn chờ quyết định riêng.
- **NFR04:** retry/backoff, checkpoint atomic, reorg gate và same-H rebuild có evidence local/CI; các kết quả này giữ đúng source và phạm vi từng lượt. Không suy từ CI xanh thành Sepolia hoặc release acceptance.
- API có thể trả 409 cho cursor/snapshot invalidated và 503 khi publication/recovery không đủ điều kiện. Health `degraded` với unknown ancillary topics vẫn là degraded; không đổi thành healthy.
- Issue #41 đã nghiệm thu local receipt → worker/SQL → API → UI tại publication H52. SQL query H58 là phép quan sát khác. TV4 đã sign-off actual #40 lifecycle tại comment 7251092240; group closure/dependency update của #40/#41 chưa thực hiện.

## Việc còn cần nhóm chốt

Nhóm trưởng chốt và đóng #40/#41 sau khi đối chiếu sign-off TV2/TV4; PR #68 được peer review và tích hợp nếu đạt; PR #65 được tích hợp rồi kiểm post-merge CI; #20 cần public map, custody, native funder, budget và authorization riêng trước testnet. #44 còn thiếu exact release source, manifest, report, demo, video và quyết định nhóm. Bản này không xác nhận whole-release readiness.
