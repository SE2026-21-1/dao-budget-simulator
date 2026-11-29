# TV2 — Backend demo notes (29/11/2026)

## 1. Kiến trúc

RPC → raw logs/checkpoint PostgreSQL → projection/publication H/hash/revision → sáu read API → React. Ví gửi giao dịch trực tiếp tới contract; API không ký.

## 2. Các bảo đảm cần trình bày

- Deployment scope, chainId, confirmations K và manifest được kiểm tại ingestion.
- Reorg khóa publication trước rollback/replay; cursor cũ nhận 409, dữ liệu chưa sẵn sàng nhận 503.
- Same-H rebuild dùng database mới và so normalized exports, không làm thay đổi DB API đang phục vụ.
- Unknown topics vẫn hiện trong health; `degraded` không phải `healthy`.

## 3. Evidence có thể mở khi demo

- [API contract](../api.md) và [PR #65](https://github.com/SE2026-21-1/dao-budget-simulator/pull/65) cho OpenAPI/Swagger; chỉ demo `/docs` sau khi PR được tích hợp vào môi trường thực tế.
- [BE08 report](../evidence/be08-20261027/report.md): NFR02 100 proposal/1.000 vote, 10 client/60s, p95 19,450ms, 0 lỗi; NFR03 20/20 mẫu dưới 30s. Nêu đây là số đo local historical.
- [#40 TV2 acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250932473) và [TV4 independent lifecycle sign-off](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7251092240): Windows API/RPC reachability, manifest/run binding, foreground exit 143 và cleanup; group closure còn chờ.
- [#42 receiver acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42): API-only restart và rebuild là scope riêng, không thay thế #40.

## 4. Demo gate

Trước demo live phải ghi exact source SHA, deployment/manifest SHA, host, H/hash/revision và người vận hành. Không dùng historical localhost endpoint hoặc manifest làm bằng chứng cho một run mới. #20 Sepolia và #44 whole-release vẫn là gate độc lập.
