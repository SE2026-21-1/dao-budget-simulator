# BE06 trên Sepolia: lượt chạy thử của TV4

**Không phải Strict BE06 chính thức.** TV4 chạy trước để phát hiện lỗi. TV2 là người nghiệm thu.

- Thời gian: 2026-12-25 18:10–18:37 UTC, trên VM `dao-demo-01`, hai DB PostgreSQL 18.4 tạm và riêng biệt.
- Image indexer của release `4eb4db92a4ea86d044bf2a9f02188fb66eb8d21c`, digest `sha256:c26eda82ba6bfe736bdfd77d0bdffb2205d24de083a6e570c9b64f522b4367ec`.
- Bundle: manifest `32983c4b6d42c07252d3b5c6af57e2a8cb5a5c4a9a8bd7c34fb33aa82f903248`, provenance `5c8c1b28101bf7726653fd064299e7ddd37f8f74f54a38c03dced78cdd92b081`.
- H `12411239`, hash `0x2e84e3377db4c5eb5cb9ccde4b33ca7d9d9c760cc9e5a8b25abc3fd9c070ba51`, K=2.

| Bước | Kết quả |
|---|---|
| Rebuild lần 1 | `rebuilt`, 616 giây |
| Rebuild lần 2, DB khác, cùng H | `rebuilt`, 537 giây |
| Compare | `equal`, 0 sai khác, chain cross-check PASS cả hai phía |

`deploymentName`: `be06-11010f2f6806b85d4f761513`. Giá trị này chỉ phụ thuộc chain và bốn hợp đồng, không phụ thuộc H.
Schema fingerprint trên PostgreSQL 18.4: `492264513f659f1519ef4022e4b126b94ae537e22acd56a070c13d859e1fbbfb`.

Cả hai lượt dùng cùng mã, cùng RPC và cùng máy, nên đây không phải hai nguồn dữ liệu độc lập.

## Hai điều cần biết khi chạy lại

- Không endpoint công khai miễn phí nào đủ một mình: publicnode không có state lịch sử, drpc chỉ cho `eth_getLogs` 100 block trong khi BE06 dùng mặc định 500. `rpc-split-proxy.mjs` chia hai loại truy vấn cho đúng nơi.
- `be06 rebuild` chạy từ source (`npm run be06`). Trong image release, lệnh này báo `INDEXER_FAILED` vì migrations không nằm ở `dist/database/migrations`; lượt chạy thử đã mount thư mục đó vào.

`dashboard-sepolia-rehearsal.webp`: artifact frontend của release đọc API diễn tập.
