# Đối chiếu log PostgreSQL với P0-C

`dao-demo-01`, project `dao-sepolia`, bản `6fcfc19e`. Cửa sổ **2026-12-25 22:40:45–22:42:16 UTC** (05:40:45–05:42:16 ICT). Chỉ đọc; không restart, không đổi cấu hình, không tạo tải mới.

## Kết quả trong cửa sổ

| Mục | Số lần | Căn cứ |
|---|---|---|
| `40001` serialization_failure | **2** | `could not serialize access due to concurrent delete`, tại `DELETE FROM api_read_snapshots`, 22:41:50.034 |
| `23505` unique_violation | **7** | `INSERT INTO api_read_snapshots`, block 12412517, 12412518, 12412520, 12412521 |
| `40P01` deadlock | 0 | Log và `pg_stat_database.deadlocks` |
| `53300` hết kết nối, `57014`/`55P03` hủy hoặc khóa, lỗi kết nối, lỗi tài nguyên | 0 | Log |
| Lỗi indexer, container restart | 0 | Log indexer, trạng thái container |
| Lỗi tunnel tới API | 0 | Lần cuối là 22:29:24, lúc nâng cấp |

Log giữ liên tục từ 19:02:02 đến 22:52:14 UTC, nên số 0 là quan sát thật, không phải do mất log.

## Kết luận

Đúng tranh chấp gây lỗi 503 trước đây (`40001`) đã xảy ra trên hệ thống thật và được thử lại thành công: TV2 nhận 1.013/1.013 HTTP 200. Một yêu cầu chỉ trả 503 sau 6 lần xung đột liên tiếp. Trong bất kỳ khoảng 376,8 ms nào (yêu cầu chậm nhất của TV2) chỉ có tối đa 3 xung đột tính trên mọi phiên, nên không yêu cầu nào có thể đã dùng hết lượt thử.

## Giới hạn quan sát

- PostgreSQL không in SQLSTATE ở mức log hiện tại (`log_error_verbosity=default`). Mã được suy ra từ thông báo lỗi; mỗi thông báo ứng với đúng một mã hoặc nhóm mã.
- API không ghi log từng yêu cầu, lần thử lại hay mức dùng pool. Số 503 lấy từ phía TV2. Lấy kết nối quá hạn mất ít nhất 3.000 ms, trong khi yêu cầu chậm nhất là 376,8 ms, nên suy ra không có lần nào.
- Trạng thái pool đọc lúc 22:57 UTC là hiện tại, không phải lịch sử: 1 phiên API (tối đa 10), 1 phiên indexer, 0 khóa chờ.

## Chạy lại

```bash
docker logs -t dao-sepolia-postgres-1 2>&1 | python3 correlate.py 2026-12-25T22:40:45Z 2026-12-25T22:42:16Z 376.8
```

Log gốc không đưa lên GitHub. Số liệu đầy đủ: [result.json](result.json).
