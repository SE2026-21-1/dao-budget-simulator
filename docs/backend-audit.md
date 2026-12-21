# PR-C — Backend và cấu hình

Mốc đối chiếu: `07882ca` (#106). Phạm vi: backend, không phải phép đo SC10 hay phê duyệt Sepolia.

## Luồng và quyết định

- **KEEP:** `deploy/compose.sepolia.yml` kế thừa `compose.yml`, chỉ chạy `postgres → indexer → api`. PostgreSQL 18 có volume riêng; chỉ API mở `127.0.0.1:3001`. Giữ log `local` 3 × 10 MB/service, restart `unless-stopped`, healthcheck và giới hạn dừng. Không thêm service, migration hay index. Compose gốc và Anvil vẫn có người dùng cho smoke/demo, không phải hai production bổ sung.
- **KEEP:** manifest release khóa digest API/indexer và bộ migration. Bundle BE06 chỉ được nhận khi khớp SHA-256 do bên độc lập duyệt, ABI, receipt, block canonical và K=2. Đối chiếu lại metadata đã xác minh trong DB, GOV, checkpoint ≥ H, chain `11155111`, tên deployment và bốn nguồn raw; GOV không kéo lùi block đầu. Không dùng manifest release thay bằng chứng on-chain, không tự migrate/reset DB.
- **SIMPLIFY:** local dùng `indexer/config/local.json`, test dùng fixture riêng (không triển khai `example.json`). Sepolia đọc `/run/dao/indexer.json`, `RPC_URL` HTTPS phía worker ưu tiên hơn JSON. `deploymentId` số trong JSON là khóa SQL, `DEPLOYMENT_ID` công khai là tên. CORS theo Compose; API không cần RPC hay signer. TTL mặc định 900 s chỉ do server đặt. Giữ xác minh cấu hình độc lập với bundle, không tin JSON chỉ vì được mount read-only.
- **MERGE / REMOVE:** dùng chung phép tính block đầu và client HTTP cho preflight, bỏ `fetch` riêng. Vẫn kiểm tra chain và bytecode `latest` độc lập, timeout 5 s, một lần gọi mỗi yêu cầu; nay từ chối cả sai phiên bản/ID JSON-RPC. Giữ retry có giới hạn cho RPC đọc của worker, không mở rộng sang giao dịch. Đọc K ngay trên dòng deployment đang khóa `FOR SHARE`.
- **MERGE:** trang và chi tiết kiểm tra cùng điều kiện hash/revision/scope, expiry, recovery trong transaction đọc; bộ lọc đếm dùng chung với phân trang trước khi thêm điều kiện cursor. Không sao chép cả mảng kết quả để bỏ dòng dư. PK `(deployment_id, block_number)` và miền số nguyên bảo đảm đủ mọi block khi đếm đúng độ dài đoạn raw. Kiểm tra H nằm trong đoạn đó và khớp hash riêng, không cần đếm lại đoạn đến H. Còn một lượt tuyến tính, không cache qua request/reorg.
- **KEEP:** pool worker tối đa 1, API 10; worker hủy HTTP/backoff khi dừng, API đóng server rồi pool. Giữ advisory lock, rewind/replay, `rebuild_required`, heartbeat canonical 30 s và kiểm tra publication. Chưa có bằng chứng để tăng pool hay thay chính sách retry. **ARCHIVE:** không có ứng viên đủ căn cứ; giữ evidence và đường rebuild.

## Đo và hồi quy

Node 22.23.3, PostgreSQL 18.4 tạm trên loopback, migration 001–005. Dùng metadata mẫu bổ sung GOV và governance hợp lệ, 10.000 header liên tục (100…10099), raw = publication = 10099, head = 10101, K=2, `VACUUM ANALYZE indexed_blocks`. Lấy SQL và tham số thực từ `/api/health` (HTTP 200 cả hai lần), `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` cùng DB, bỏ một lượt làm ấm rồi lấy trung vị 21 lượt. Đếm riêng câu lệnh `verifyMetadata(..., true)`.

| Chỉ số | Trước | Sau | Tỷ lệ cải thiện |
|---|---:|---:|---:|
| Index Only Scan đọc đủ 10.000 dòng | 2 | 1 | 50% |
| Shared hit blocks của truy vấn | 274 | 143 | 47,8% |
| Execution Time SQL trung vị | 13,213 ms | 7,518 ms | 43,1% |
| Câu SQL kiểm tra metadata strict | 3 | 2 | 33,3% |
| Service Sepolia | 3 | 3 | 0% |

- `node --import tsx --test tests/api/server.test.mjs` với DB `tv4_be05_*` mới, cô lập: 7/7, gồm lỗ header trước/sau H, cursor, lag, reorg, revision và recovery. Không dùng DB hiện hành.
- `node --import tsx --test tests/indexer/config.test.ts tests/indexer/be07.test.ts tests/indexer/be06-bundle.test.ts deploy/operations.test.mjs`: lần đầu 42/43; hủy theo đồng hồ 30 ms có thể xảy ra trước request. Đổi hai kiểm thử hủy sang tín hiệu thực (backoff/đã nhận request), chạy lại riêng hai ca: 2/2. Không coi đây là một lượt chạy lại cả nhóm.
- `tsc -p tsconfig.build.json` với đầu ra tạm, `node --check deploy/preflight.mjs`, `docker compose --env-file /dev/null -f deploy/compose.sepolia.yml config --services` với biến mẫu: thành công. Thử `runtimeConfig` đã biên dịch với PostgreSQL tạm và HTTP loopback: 1 chain + 5 bytecode, từ chối sai ID, HTTP 503 không retry, K lệch dừng trước RPC.

Số đo chỉ cho truy vấn và dữ liệu trên; không suy ra độ trễ HTTP toàn tuyến, RAM/RSS, tải đồng thời hoặc thời gian Sepolia. Docker daemon không cho phép truy cập; không chạy container, VM, RPC thật hay bản phát hành. Không chứng nhận BE06 live.

**Rollback:** hoàn nguyên riêng nhóm PR-C, hoặc đưa cặp image API/indexer đã xác minh trước đó về cùng manifest tương thích bộ migration, chạy lại preflight, kiểm tra heartbeat và publication trước khi mở lưu lượng. Không sửa volume, dữ liệu, bundle hoặc khóa cursor.
