# Kiểm tra hệ thống đang chạy — 26/12/2026

Chỉ đọc, từ Internet, khoảng 22:59 UTC ngày 25/12 (05:59 ngày 26/12 giờ Việt Nam).
Giao diện `544f02dc`, backend `6fcfc19e`, Sepolia `11155111`.

| Kiểm tra | Kết quả |
|---|---|
| Trang chính: release, runtime, route, cache, header, HTTPS, `www` | [23/23](main.txt) |
| Bản xem trước | [20/20](preview.txt) |
| API: health, CORS, dữ liệu, phân trang, lỗi | [21/21](api.txt) |
| 10 trang × 2 cỡ màn hình (1366, 390) | [20 lượt](ui.json): 0 lỗi JavaScript, không tràn ngang |
| TC01, TC02 đối chiếu hai RPC | [đạt](tc-demo/verification.txt), [nhật ký 7 giao dịch](tc-demo/journal.json) |

Ảnh và script của demo: [commit `cd3d369a`](https://github.com/SE2026-21-1/dao-budget-simulator/tree/cd3d369a472b7043bece1a1bfc70e835faee4a58/docs/evidence/tc-demo-20261225/live).
