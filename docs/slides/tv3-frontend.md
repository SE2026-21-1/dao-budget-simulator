---
title: "TV3 — Frontend DAO Budget Simulator"
lang: vi
---

Bộ 10 slide · **8:25** · LangXiTrum2005 · Mốc đối chiếu mã nguồn: Dev `b5df5ae6f4cac414bb559b9352dd7e16f55b6d47`. Ảnh và kết quả kiểm thử giữ nguyên phạm vi của từng lượt thu bằng chứng; không đồng nhất với bản release.

## Slide 1 — TV3: Từ dữ liệu DAO đến thao tác người dùng

- **Đọc:** React + TypeScript + Vite; xem công khai không cần ví.
- **Ghi:** TV3 chuẩn bị thao tác, người dùng ký trong ví, hợp đồng quyết định.
- **Mô phỏng:** What-if chạy riêng trong trình duyệt bằng SDK TV1.

```mermaid
flowchart LR
    C["Hợp đồng DAO"] --> I["Indexer + PostgreSQL (TV2)"]
    I --> A["API chỉ đọc"]
    A --> F["Giao diện React (TV3)"]
    F -->|Yêu cầu ký| W["Ví EVM của người dùng"]
    W -->|Giao dịch| C
    F -->|Tính cục bộ| S["SDK What-if (TV1)"]
```

**Speaker notes (0:40):** Em phụ trách phần giao diện của DAO Budget Simulator: biến dữ liệu ngân quỹ, đề xuất và biểu quyết thành màn hình có thể kiểm tra, đồng thời đưa các thao tác quản trị vào luồng ký ví. Đi theo mũi tên trên: hợp đồng phát sự kiện, indexer của TV2 dựng dữ liệu đọc và giao diện trình bày lại. Theo chiều ngược lại, frontend không gửi lệnh qua API để chi tiền. Người dùng xác nhận trong ví, rồi hợp đồng kiểm điều kiện. What-if là nhánh riêng: nhập giả định và tính ngay tại trình duyệt, không đi qua hai luồng đó.

**Nguồn:** [Kiến trúc và các route frontend](../../frontend/README.md#route-và-tính-nhất-quán) · [App.tsx](../../frontend/src/App.tsx) · [Đặc tả nhóm](../requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md).

---

## Slide 2 — Tổng quan: Số liệu đi kèm nguồn gốc

- KPI, hoạt động Transfer BUD gần đây và phân bố đủ bảy trạng thái Governor.
- Cùng một phiên bản công bố: **block H / hash / revision**.
- Nhãn môi trường mạng tách biệt với nhãn nguồn **Fixture / API**.

![Màn Tổng quan trên Chromium, React với dữ liệu fixture](../evidence/tv3-proposals-layout-20261202/overview-1366x768.png)

*Ảnh giao diện React trên Chromium, 1366 × 768, dữ liệu fixture; không phải số dư Sepolia.*

**Speaker notes (0:45):** Trên màn Tổng quan, em chỉ vào vùng chỉ số tài chính trước, rồi sang danh sách hoạt động và khối trạng thái hệ thống. Số dư, dòng tiền gần đây và biểu đồ trạng thái đều phải đọc theo cùng bản công bố, chứ không ghép một số liệu mới với một số liệu cũ. Hoạt động là các lần chuyển BUD đã được đối chiếu, không suy ra từ thứ tự tạo đề xuất. Mốc H là block dữ liệu đã công bố, có hash và revision đi cùng. Ảnh minh họa ở đây dùng fixture; ở chế độ API, nhãn API cũng chưa cho biết đó là Sepolia hay Anvil.

**Nguồn:** [PR #69 đã vào Dev](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) · [FR11 — PR #113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) · [Hồ sơ bố cục và ảnh](../evidence/tv3-proposals-layout-20261202/REPORT.md).

---

## Slide 3 — Đề xuất: Đọc vòng đời, kiểm tra trước khi ký

- Danh sách tìm theo ID, lọc trạng thái; chi tiết có phiếu, quorum và timeline.
- Tách **snapshot biểu quyết**, **hạn bỏ phiếu** và **H công bố**.
- Tạo theo hai bước: nhập → xem lại; chỉ báo thành công khi khớp `ProposalCreated`.

![Chi tiết đề xuất trên Chromium với timeline, fixture](../evidence/tv3-proposals-layout-20261202/detail-1366x768.png)

*Ảnh React/Chromium, 1366 × 768, fixture; ảnh bố cục lưu trước bản sửa FR04, không dùng để chứng minh FR04.*

**Speaker notes (0:55):** Từ danh sách, em tìm theo Proposal ID rồi mở chi tiết. Có ba mốc dễ nhầm: snapshot chốt trọng số biểu quyết; hạn bỏ phiếu là cuối kỳ; còn H ghi backend đã công bố đến block nào. Tán thành cộng phiếu trắng dùng để xét quorum, đạt quorum chưa có nghĩa là đề xuất thắng. Ready là operation của Timelock đã tới thời điểm thực thi, đề xuất vẫn là Queued. Khi tạo khoản chi, em nhập nội dung, người nhận và số tiền rồi xem lại trước khi ký. Ngưỡng tạo được kiểm trực tiếp từ Governor theo `clock() - 1`; dự chi vượt số dư chỉ cảnh báo, vì đề xuất không giữ chỗ ngân sách. Hợp đồng mới là nơi quyết định giao dịch có hợp lệ hay không.

**Nguồn:** [FR04 — PR #113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) · [Chi tiết đề xuất](../../frontend/src/pages/ProposalDetailPage.tsx) · [Form tạo đề xuất](../../frontend/src/pages/CreateProposalPage.tsx).

---

## Slide 4 — Ví: Quyền ký gắn với tài khoản và mạng

- Kết nối chủ động, chọn ví EIP-1193; không bật hộp quyền khi mở trang.
- Đổi ví/tài khoản/mạng thu hồi quyền ký cũ; ngắt phiên không hủy giao dịch đã gửi.
- **QA07/#19, MetaMask thật:** A → B → A, giữ nháp và Request ID; B thiếu quyền bị chặn.

![Bản nháp tài khoản A trong phiên QA07 có MetaMask thật trên Anvil](../evidence/tv3-issue19-live-20261128/A-draft.png)

*Ảnh lịch sử của QA07, sản phẩm `e17ef61`, Anvil `31337`, MetaMask 13.58.0; đây là ảnh lúc A xem lại, không phải ảnh B bị chặn.*

**Speaker notes (0:50):** Em tách bản nháp đang nhập khỏi quyền ký. Người dùng có thể giữ nội dung trên màn hình, nhưng sau khi ví đổi tài khoản, app không dùng lại điều kiện ký của tài khoản trước. Trong lượt QA07 này, tài khoản A có 400 GOV quyền biểu quyết, B có 0. Sau khi đổi tài khoản mà website được cấp quyền sang B, bấm gửi thì giao diện báo không đủ voting power; quay về A vẫn thấy cùng nội dung và Request ID. Trace của đúng provider ghi không gửi trong đoạn 52–77, không khẳng định cả phiên không gửi. Đây là MetaMask thật trên Anvil, khác với adapter của ca trình duyệt hai đề xuất.

**Nguồn:** [Hồ sơ MetaMask cùng phiên](../evidence/tv3-issue19-live-20261128/README.md) · [Ảnh B sau khi bị chặn](../evidence/tv3-issue19-live-20261128/B-blocked.webp) · [PR #64 đã hợp nhất](https://github.com/SE2026-21-1/dao-budget-simulator/pull/64) · [Kết luận #19](https://github.com/SE2026-21-1/dao-budget-simulator/issues/19#issuecomment-7240299717).

---

## Slide 5 — Quản trị và Ngân quỹ: GOV khác BUD

- **Quản trị:** số dư GOV, voting power và tự ủy quyền; không chuyển token khi ủy quyền.
- **Ngân quỹ:** số dư, biểu đồ bậc thang, lịch sử và nạp BUD khi đủ điều kiện.
- **Chi BUD:** Governor → Timelock → Treasury; lọc lịch sử không làm đổi KPI.

![Màn Ngân quỹ hiển thị địa chỉ, chỉ số và biểu đồ bậc thang trên fixture](../evidence/tv3-treasury-reference-20261202/treasury-1366x768.png)

*Ảnh React/Chromium, 1366 × 768, fixture; giao dịch nạp trong chế độ này bị khóa.*

**Speaker notes (0:50):** Hai token có hai nhiệm vụ. GOV dùng để tính quyền biểu quyết, nên số dư GOV và voting power có thể khác nhau. Tự ủy quyền kích hoạt quyền biểu quyết, không chuyển GOV sang ví khác. BUD mới là tài sản mô phỏng của Ngân quỹ. Trên ảnh, biểu đồ đi theo các Transfer đã đối chiếu và tính bằng số nguyên, không lấy phần đang lọc trong bảng để tính lại tổng. Nạp là chuyển BUD vào Treasury; chi ra thì không có nút chuyển trực tiếp thay cho quản trị. Đề xuất phải đạt điều kiện, được xếp lịch, chờ Timelock rồi mới thực thi qua Governor.

**Nguồn:** [Quản trị](../../frontend/src/pages/GovernancePage.tsx) · [Ngân quỹ và đo trên Chromium](../evidence/tv3-treasury-reference-20261202/REPORT.md) · [Quyền và vòng đời hợp đồng](../requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md#3-phân-quyền-và-vòng-đời-đề-xuất).

---

## Slide 6 — What-if: So sánh kế hoạch, không chi tiền

- `/what-if` đã vào Dev qua **#73**; dùng trực tiếp SDK TV1, không chép engine.
- Nhập số dư, đề xuất và bước theo thứ tự: thử chi, nạp giả định, thử lại.
- Xem kết quả từng bước và so sánh kế hoạch; không API, RPC, ví hoặc giao dịch.

```mermaid
flowchart LR
    I["Dữ liệu do người dùng giả định"] --> P["Kế hoạch A và B"]
    P --> S["SDK TV1: tính BUD bằng bigint"]
    S --> T["Diễn biến từng bước, số dư cuối và chênh lệch"]
```

**Speaker notes (0:45):** What-if cho phép đặt hai thứ tự giải ngân cạnh nhau để xem cùng một số dư ban đầu sẽ cho ra kết quả khác nhau thế nào. Người lập kịch bản tự nhập đề xuất, điều kiện được thực thi, bước nạp giả định và bước thử lại. Giao diện chuyển BUD sang đơn vị nguyên nhỏ nhất để không mất phần lẻ rồi giao phép tính cho SDK TV1. Nếu một bước báo thiếu quỹ, đó là kết quả của mô hình, không phải receipt bị revert. Màn này không tự đọc snapshot chain, không dự đoán phiếu, quorum hay ETA, và không giữ chỗ BUD thật.

**Nguồn:** [PR #73 đã hợp nhất](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73) · [WhatIfPage](../../frontend/src/pages/WhatIfPage.tsx) · [Mô hình và giới hạn SDK TV1](../what-if-budget.md).

---

## Slide 7 — API và chain: Hai nguồn trả lời hai câu hỏi

- **API:** đã công bố gì? Ghim H/hash, đối chiếu revision và chain/deployment.
- **RPC:** ví/hợp đồng có đủ điều kiện và giao dịch gốc có khớp receipt không?
- `/api-docs` đọc OpenAPI đóng gói; mở được không có nghĩa backend sẵn sàng.

![Tài liệu API ngoại tuyến trong ứng dụng, bản chụp Chromium](../evidence/tv4-pr69-final-review-20261203/browser-final/docs-offline-1366-expanded.png)

*Ảnh Chromium với trang tài liệu ngoại tuyến, 1366 × 768; không gọi API sống.*

**Speaker notes (0:55):** Khi tải chi tiết đề xuất, không lấy một Summary ở block cũ rồi ghép với Transfer mới nhất. Frontend dùng H và hash của bản công bố để ghim các truy vấn liên quan, sau đó đối chiếu cả revision và định danh triển khai. RPC có nhiệm vụ khác: kiểm đúng mạng, địa chỉ và liên kết hợp đồng, điều kiện hành động và receipt. Có receipt hợp lệ vẫn có thể chưa thấy đề xuất trên giao diện vì worker chưa công bố bản mới. Ảnh là trang tài liệu API từ đúng đặc tả OpenAPI đóng gói; xem trang này không gọi endpoint nên không phải bài kiểm tra kết nối hay số liệu backend.

**Nguồn:** [Bộ đọc và kiểm snapshot](../../frontend/src/data/api.ts) · [OpenAPI nguồn](../../indexer/api/openapi.json) · [Metadata ảnh và kiểm trình duyệt](../evidence/tv4-pr69-final-review-20261203/browser-final/browser.json).

---

## Slide 8 — Lỗi và an toàn: Có hash thì không gửi lại mù

- Fixture, sai mạng hoặc phiên ghi mất hiệu lực: không ký; API `409/503` không rơi về fixture.
- Sau hash, timeout/RPC lỗi nghĩa là **chưa xác định**, không khẳng định thất bại.
- Kiểm tra lại receipt chỉ đọc; xác minh đúng thao tác rồi mới báo kết quả.

```mermaid
flowchart LR
    A["Chuẩn bị và xác nhận trong ví"] -->|Từ chối trước hash| B["Báo từ chối, giữ bản nháp"]
    A -->|Đã có hash| H["Chờ receipt"]
    H -->|Chưa xác minh được| U["Giữ hash, khóa gửi tiếp"]
    U -->|Chỉ đọc lại| H
    H -->|Receipt khớp| R["Báo thành công hoặc revert theo receipt"]
```

**Speaker notes (0:50):** Em phân biệt người dùng từ chối trong ví trước khi có hash với việc app không đọc được receipt sau khi đã có hash. Ở trường hợp sau, mạng có thể vẫn đang xử lý giao dịch. Nếu báo thất bại rồi cho gửi lại, người dùng có thể tạo thao tác trùng. Vì vậy giao diện giữ hash, khóa gửi tiếp khi kết quả chưa rõ và chỉ đọc lại receipt của thao tác gốc. Thành công còn phải khớp hợp đồng và calldata hoặc sự kiện theo thao tác. Nếu snapshot bị vô hiệu bởi 409 hoặc 503, phiên ghi cũng bị thu hồi cho đến khi tải lại dữ liệu canonical thành công.

**Nguồn:** [FR12 — PR #115 đã hợp nhất](https://github.com/SE2026-21-1/dao-budget-simulator/pull/115) · [Controller giao dịch](../../frontend/src/chain/useTransaction.ts) · [Quy tắc xác minh receipt và an toàn](../../frontend/README.md#route-và-tính-nhất-quán).

---

## Slide 9 — Kiểm thử: Đọc đúng phạm vi của từng kết quả

| Bằng chứng đã ghi nhận | Chứng minh trong phạm vi nào? |
| --- | --- |
| PR #139: 763 lượt test hẹp PASS, 1 live opt-in SKIP | Frontend và caller; không phải toàn bộ suite hay live |
| WebKit + adapter EIP-1193, Anvil `31337`, worker/API thật | Luồng hai đề xuất qua UI, đối chiếu dữ liệu cùng H53 |
| QA07/#19: MetaMask thật trên Anvil `31337` | Đổi tài khoản, giữ bản nháp, chặn gửi trong đoạn trace |
| #138: E tuần tự, `11155111` tổng hợp | Lượt mô phỏng riêng; không phải Sepolia, không chứng minh FR03 importer |

```mermaid
flowchart LR
    R["Regression: guard và lỗi"] --> D["Phạm vi bằng chứng"]
    A["Anvil + adapter: luồng hai đề xuất"] --> D
    M["Anvil + MetaMask: biên ký của ví thật"] --> D
    S["E tuần tự: dữ liệu tổng hợp"] --> D
```

**Speaker notes (0:55):** Các dòng này không cộng dồn thành một kết quả nghiệm thu. Lượt kiểm hẹp của PR #139 có 763 PASS qua hai lần gọi và một ca live chủ động bỏ qua; lint và build đạt nhưng vẫn có cảnh báo đã ghi. Ca WebKit dùng tài khoản Anvil mở khóa qua adapter nên có giao dịch local thật, nhưng không thao tác MetaMask. QA07/#19 có extension thật, song kết luận không gửi chỉ áp dụng cho đoạn trace đã nghiệm thu; nguyên nhân 503 lịch sử vẫn chưa rõ. Còn lượt E tổng hợp dùng deployment riêng, với mô tả văn bản thuần bị importer FR03 từ chối đúng. #139 vẫn mở, HEAD `6296e0bf842ff8e31d33bdb52f53a39dd099b26e`, chờ TV2.

**Nguồn:** [PR #139 (đang mở)](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) · [Hồ sơ PR #139 tại HEAD lưu bằng chứng](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/evidence/tv3-e-sequential-20261221/README.md) · [QA07](../qa07-e2e.md) · [Nghiệm thu #19](https://github.com/SE2026-21-1/dao-budget-simulator/issues/19#issuecomment-7240299717).

---

## Slide 10 — Demo và kết luận: Có kết quả local, Sepolia còn HOLD

- **Anvil đã ghi nhận:** 700 GOV For → Executed, chi 1.000 BUD, Treasury còn 9.000; 100 GOV For → Defeated, không chi thêm.
- **Sepolia #20:** funding 6/6, triển khai 10/17 K2; map đã xác thực, lock còn được giữ, audit/preflight chưa đạt.
- **#44:** chờ bundle thật, Strict BE06 và xác nhận runtime frontend trước cutover.

```mermaid
flowchart LR
    F["Tiến độ Foundry: 10/17 K2"] --> A["Audit, preflight và phần triển khai còn lại"]
    A --> E["Manifest, receipt và 5 ABI thật"]
    E --> B["Strict BE06 và API cùng H/hash"]
    B --> U["Xác nhận runtime frontend trước cutover"]
```

**Speaker notes (1:00):** Em kết bằng hai kết quả đã lưu trên Anvil. Đề xuất thứ nhất có A400 và B300 tán thành, được xếp lịch và thực thi sau ETA: Treasury từ 10.000 còn 9.000 BUD, người nhận có 1.000. Đề xuất thứ hai có D100 tán thành, không đủ quorum nên Defeated và không phát sinh khoản chi thứ hai. API và RPC được đối chiếu tại cùng H53; đây là hồ sơ local, không phải demo Sepolia đang chạy. Trên Sepolia, mới ghi nhận funding 6/6 và 10/17 giao dịch triển khai đạt K2. Map đã xác thực nhưng tiến trình giám sát vẫn đang mở file lock; audit và preflight chưa xong. Sai khác 7–6 mục `testnetScripts` là vấn đề ở bước xuất manifest sau 17/17, không phải kết luận rằng giao dịch đã thất bại. Gói FR03 của #130 là chuẩn bị ngoại tuyến; chưa có bộ triển khai thật hoàn chỉnh cho Strict BE06 để chuyển frontend sang Sepolia.

**Nguồn:** [Ca trình duyệt Anvil và đối chiếu H53](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/evidence/tv3-e-sequential-20261221/README.md) · [#20: mốc 10/17 và audit/preflight](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068539549) · [#20: map và lock](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068725553) · [Ghi chú bộ xuất Foundry](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8065850881) · [#44: Strict BE06](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8037790104) · [PR #130 đã hợp nhất](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130).
