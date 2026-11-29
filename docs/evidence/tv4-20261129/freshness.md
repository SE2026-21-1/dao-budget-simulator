# F29 — RPC freshness không được gia hạn bởi SQL wait

**P2 correctness, fixed at 226bcb2f2eff9c99393da400040b87ce595d0f9d.** Parent source a1d574f92763e46efa1df6819f5a7569b290f8cc. Peer review/CI của bản sửa còn riêng; không gọi bản sửa đã merged hoặc full BE08 accepted.

## Evidence lỗi có sẵn, không rerun campaign

[PR52 CI46151188754](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46151188754), actual merge checkout **0788803b047510a2e1dc0e80fee5a949c248f02b**, [job140997974384](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46151188754/job/140997974384) FAIL ở rpc_outage. Không phải pushDev/f15f192 CI FAIL. Downloaded artifact15265997101 ZIP SHA256 **68a270419f9da618287a611d9f96f006e74704a1c3cf48197015c6ba53463e9d**, API digest MATCH, ZIP CRC PASS; source.patch empty; các benchmark source hashes khớp f15f192. Đây là kiểm evidence CI lịch sử mới tải, không run mới.

Raw benchmark đã ghi outage bắt đầu **13:51:44.017Z**; lastRpcCheckAt lại **13:51:47.384Z**. Sau31.250s, health và summary còn `synced`, lagSeconds27. Assertion mong `lagging` FAIL đúng; không đổi assertion. Các mẫu normal-RPC/latency PASS không biến whole benchmark thành PASS. Cleanup xuất hiện lỗi phụ `Both outage window timestamps are required` vì primary failure xảy ra trước window finalization; không dùng lỗi cleanup thay nguyên nhân đầu.

Source cho thấy `sync()` gọi last verified header → await `completeSync()` (có thể chờ SQL) → `observe()`, trong đó `new Date()` được lấy quá muộn. `observe()` cũ chỉ bảo vệ SQL wait bên trong chính nó, không bảo vệ SQL wait trước đó. Đây là cách tái hiện tối thiểu: RPC thành công tạiT, SQL completeSync chậm3.5s rồi outage; tạiT+31.250s timestamp cũ làm age27s thay31s.

## Fix và regression

Capture `verifiedAt` ngay sau final successful RPC check, trước `completeSync`; truyền timestamp qua SyncStorage.observe/PgStorage.observe. Migrate mọi direct caller; không optional compatibility shim. Giữ checkpoint equality/lock/transaction gates, K/retry/backoff/31.250s outage và30s freshness threshold.

Regression deterministic dùng Node mock Date, không sleep dài/chain/DB để fake expected result: SQL completion tiến clock3.5s, rồi real API `freshness()` tạiT+31.250s phải lagging/31. Existing DB heartbeat assertion còn giữ và thêm timestamp equality; không skip hoặc nới guard.

## Thực chạy mới sau final code edit

Linux x64, Node24.15.0, TypeScript5.9.3, locked root dependencies. LSP unavailable (typescript-language-server absent); không text-refactor khi server có sẵn.

| Command | Source | Result / exit |
|---|---|---|
| `npm run typecheck` | source bytes committed226bcb2 | PASS /0 |
| `node --import tsx --test tests/indexer/syncer.test.ts tests/indexer/be07.test.ts tests/indexer/be08-rpc-outage.test.mjs` |226bcb2|54PASS/0FAIL/0SKIP /0;5.714s |
| `node --import tsx --test tests/indexer/be07-db.test.mjs tests/api/server.test.mjs` |226bcb2|26PASS/0FAIL/0SKIP /0;17.471s |

DB run dùng **PostgreSQL16.15** private unpacked Ubuntu packages, cluster mới `/tmp/tv4-freshness-pg-77otkhnc`, kernel-selected127.0.0.1:38561/private socket, databases `be07_test` và `tv4_be05_freshness`, đúng explicit isolation env. Native initdb/start/createdb2/stop đều exit0; cluster đã stop và xóa chỉ data do lượt này tạo. Không dùng shared/system PostgreSQL hoặc receiver. PostgreSQL18.4/container vẫn phải xem new-head CI, không relabel local16 thành18.

[Focused stdout](freshness-focused.txt), [DB captured tool result](freshness-db-result.txt), [CI failure excerpt](freshness-failure-excerpt.json). DB result được phục hồi byte-exact từ archived `read proc://bg_9` result; file `freshness-db.txt` giữ failed capture của expired process row, **không phải test stdout**. Không rerun tests để tạo log thay thế. Excerpt CI được ghi rõ là trích xuất, không packet raw gốc. Không rerun100proposals/1000votes/60s campaign đã có, không dùng focused results thay benchmark/receiver/testnet acceptance. Fix cần TV2 peer disposition; tác giả không self-approve.
