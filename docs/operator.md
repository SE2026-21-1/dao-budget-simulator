# SC10 — thao tác chỉ đọc

**TIMING_NO_GO.** Không dùng case đang HOLD. AC04/ATT25 thiếu chứng cứ gốc; không suy ra prefix=0, không sửa ledger. [PR #104](https://github.com/SE2026-21-1/dao-budget-simulator/pull/104) ghi nhận nhóm chọn **Option C = operator chọn từng segment hiện có**, không cấp quyền live. Đây là A trong bảng dưới, không phải C theo từng giao dịch. [R2-07, §11](sc10-deployment-architecture.md) chỉ giữ đề xuất `PROPOSED / NOT_EXECUTABLE`; không mở chiến dịch triển khai, schema authority hay đường ký tương đương. Giữ F97 OPEN, Q95 riêng và mọi STOP/HOLD.

## Cách đọc kết quả

Từ `07882ca`: `sc10:coordinate plan|observe` yêu cầu nhập lại strategy hoặc stage và kích thước segment; export nằm ở CLI bootstrap. `deploy_sepolia.mjs` dùng keystore và có thể broadcast, không phải đường quan sát. Các lệnh dưới dùng lại coordinator, không gọi script đó, không tự cấp quyền, ký, gửi, retry hay resume. Không thêm bước chạy nền.

Chạy `npm run --silent deploy:status -- --help` để xem cờ. Dùng Node ≥24, dependency khóa, chỉ dữ liệu công khai. Không truyền bí mật qua npm (npm có thể in argv). Mẫu: `npm run --silent deploy:<tên> -- <các cờ>`. Đường dẫn tuyệt đối chuẩn; `--output` luôn mới, không dùng ledger. Chung: `--profile --accounts --approve-profile-sha256 --approve-accounts-sha256 --source-root --output`; root là bản e17 sạch đã build. SHA-256 gồm 64 ký tự hex thường, commit đủ 40. Đối chiếu digest độc lập trước khi duyệt.

|Lệnh|Phạm vi và điều kiện|
|---|---|
|`deploy:preflight`|Dry-run offline kiểm profile/map/source, tạo plan `EXISTING_SEGMENTS`; thêm `--segment-size 2\|3\|6 --helper-source --application-release-source --operational-policy-sha256`. Không kiểm timing hay cấp phép.|
|`deploy:status`|Quan sát một lần: thêm `--plan --approve-plan-sha256 --approve-helper-head --campaign-id --stage FUNDING\|BOOTSTRAP`. Lấy size từ plan đã kiểm, không nhập lại.|
|`deploy:fund`|Như status, cố định FUNDING, bỏ `--stage`. Không chuyển ETH.|
|`deploy:contracts`|Như status, cố định BOOTSTRAP, bỏ `--stage`; cần prefix ≥5 K=2, vẫn dừng nếu tail HOLD. Không CREATE.|
|`deploy:bootstrap`|Cùng đầu vào contracts, báo cả prefix chưa đủ; không thay đổi roles.|
|`deploy:verify`|Cùng đầu vào contracts, cần `COMPLETE_K2` đủ 17. Vẫn `DEPLOYMENT_UNVERIFIED`: không thay kiểm chứng độc lập hay nghiệm thu.|
|`deploy:export`|Cờ chung + `--approve-helper-head --campaign-id --approve-history-sha256` và chứng cứ funding bên dưới. Chỉ `export-manifest`: kiểm lại lịch sử, source, runtime, roles và K=2; output là thư mục mới. Chỉ `complete.json` chốt manifest + 5 ABI cho BE06; không import DB.|

Mọi quan sát BOOTSTRAP và export phải thêm `--funding-journal --approve-funding-journal-sha256`. Trừ help/preflight, cần quyền đọc RPC và lịch sử tương ứng. Exit 0 = đạt đúng phạm vi lệnh, prefix reviewable không có nghĩa hoàn tất. Exit 1 = lỗi, HOLD hoặc thiếu checkpoint; xem `errorCode` trên stdout/stderr (`FAIL_STOP` của exporter dùng `error`). Giữ cả output dở, journal và seal. Timeout, pending, unknown, reorg, drift hoặc thiếu seal: dừng, đối soát riêng trên cùng identity; không resend, reset hoặc tự chọn bước kế. Không dùng hash do chính thao tác vừa tạo làm phê duyệt tự động.

## So sánh 6 funding + 17 bootstrap, không gồm demo

[Đo cục bộ trước thay đổi CLI](evidence/tv4-option-c-timing-20261217.json): tổng `candidate[].calls` = 47.889; tổng `elapsed + reconcile` = 378,32 s, một lượt synthetic, không phải thời gian Sepolia. [Mô hình độ trễ](sc10-bootstrap-continuation.md) cho B10–15: 12.087 waves × 248,054 ms + 4 × 36 s ≈ 3.142 s tới lần gửi cuối. Không đồng nhất số gọi với waves. B/C là phân tích cấu trúc, không có số đo executor. Số lượt dưới là tối thiểu nếu mỗi đoạn một lần cấp quyền và một lần đối soát, không tính sự cố.

|Cách|RPC và thời gian|Thao tác, recovery và pending|Kiểm chứng, độ phức tạp, Sepolia|
|---|---|---|---|
|A: funding 2, bootstrap 5/5/5/2|Mốc trên; CLI không giảm RPC|7 lượt; giữ attempt từng tx, đối soát prefix; pending chặn cả đoạn tiếp|Tái sử dụng proof và seal hiện tại; ít đổi nhất, NO_GO|
|B: giữ funding 2, bootstrap tối đa 2|Chưa đo; bớt chờ trong đoạn nhưng thêm 5 lần kiểm prefix|3+9=12 lượt; phạm vi cấp quyền ngắn hơn, pending vẫn phải đối soát|Phải duyệt lại boundary, format, proof và timing; không phải đổi `--segment-size` (chỉ funding). Chưa khả dụng|
|C: checkpoint từng tx|Chưa đo; không chờ tx trước trong cùng grant, vẫn đợi K=2 và kiểm lại prefix|23 lượt; cô lập grant, không giải quyết tx đã ký chưa rõ trạng thái|Phải chứng minh claim/closure từng hàng và chống replay liên đoạn; phức tạp nhất, NOT_EXECUTABLE|

**Dự thảo amendment, chưa áp dụng.** A không cần sửa R2-07. Nếu muốn thử C, đề nghị thay riêng mệnh đề cấm triển khai tại R2-07 bằng: “Cho phép đánh giá triển khai cô lập, không live, trên dữ liệu synthetic, một quyền mới cho đúng một hàng kế tiếp của prefix K=2 đã đối soát. Ràng buộc case, chain, nguồn, helper, policy, lịch sử, actor, nonce, payload, trần phí và hạn gốc; claim bền trước ký, lưu định danh trước gửi, đóng bằng proof độc lập. Không kế thừa quyền; thiếu seal, pending hoặc unknown thì HOLD, không gửi lại. Không chuyển đổi lịch sử cũ. Live vẫn NOT_EXECUTABLE.” Lý do: tách thời gian chờ inclusion khỏi grant sau, nhưng chưa biết chi phí chứng minh lại. Trước khi đổi cần quyết định nhóm và đánh giá A01/A03/A04/A07/A08 về nhu cầu, gánh nặng, người chịu trách nhiệm và bằng chứng độc lập; không thay R2-06 hay tiêu chí cùng deployment.

**Kiểm tra và rollback.** Node 24.24.0: `node --test tests/sc10-operator.test.mjs` 2/2 trong nhóm hồi quy, cả 7 lệnh trả help chỉ đọc. `node --import tsx --test tests/sc10-manifest-export.test.mjs` 10/10 trên dữ liệu synthetic, không thay acceptance. Rollback giao diện: bỏ bảy script và test operator, phục hồi coordinator CLI cùng danh sách test trước thay đổi; giữ nguyên mọi hồ sơ và output, dùng `sc10:coordinate plan|observe` và exporter gốc theo [runbook](sc10-deployment-architecture.md).
