# QA10 — Dựng lại dự án từ clone sạch

**Đạt 28/28 bước** tại commit `faa6f82afc24f4b2fcf3a7a00e0f7aa38cf1e56f`, 26/12/2026.
[Lần chạy](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51864025604) · [từng bước, mã thoát, thời gian](result.json) · [phiên bản công cụ](toolchain.txt) · [kết quả E2E](end-to-end.json).

| Mục | Giá trị |
|---|---|
| Máy | Máy ảo GitHub mới tạo, Ubuntu 24.04, 4 CPU; không dùng cache, không có mã nguồn hay cấu hình của nhóm |
| Mã nguồn | `git clone` từ GitHub và submodule đệ quy, chuyển đến đúng commit |
| Công cụ | Foundry 1.8.5, Node 24.15.0, Python 3.12, PostgreSQL 18.4, Chrome, Playwright 1.56.1 |
| Thời gian | 246 giây, chưa tính cài công cụ |
| Test | 193 contract, 1.027 frontend (1 bỏ qua vì cần API ngoài), cùng các bộ indexer, API, simulator |
| E2E | Trình duyệt tạo đề xuất, vote, queue, execute thiếu tiền, nạp thêm, execute thành công; quỹ và người nhận khớp chain, SQL, API, UI |
| Sau khi chạy | Không file nào trong repo bị đổi |

## Lần chạy đầu không đạt

[Lần 1](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51861253956) tại `b8b4fe32`: 27/28, dừng ở E2E.
Script còn theo giao diện ngày 17/12: chờ bản nháp giữ nguyên khi đổi mạng và nhãn lỗi cũ khi từ chối ký.
Sửa script theo giao diện hiện tại, không bỏ kiểm tra nào và thêm kiểm tra khôi phục bản nháp.
[Lần 2](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51862518731) tại `3b891012`: 28/28.

Bước thủ công trước đây không có trong tài liệu: cài PostgreSQL 18.4 và Playwright cho E2E. README nay đã ghi.

## Giới hạn

- Đây là máy độc lập, nhưng do CI chạy. Nếu nhóm muốn một thành viên tự chạy trên máy cá nhân, dùng cùng lệnh.
- Ví trong E2E là ví giả lập trên Anvil, không phải MetaMask.
- Cần chạy lại trên SHA phát hành: Actions → *QA10 clean clone* → Run workflow, hoặc `bash scripts/qa10_clean_clone.sh THƯ_MỤC_MỚI SHA`.
