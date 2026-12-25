# TV3 — Báo cáo kỹ thuật frontend DAO Budget Simulator

**LangXiTrum2005 · Nhóm 4.** Mốc đối chiếu: [Dev `b5df5ae`](https://github.com/SE2026-21-1/dao-budget-simulator/commit/b5df5ae6f4cac414bb559b9352dd7e16f55b6d47). Tài liệu dùng cùng [slide](../slides/tv3-frontend.md), [kịch bản demo](../demo/tv3-frontend-demo.md) và [câu hỏi bảo vệ](tv3-defense-qa.md). Đây là báo cáo nguồn và evidence kỹ thuật, không phải biên bản nghiệm thu Sepolia.

## 1. Công việc và đóng góp cá nhân

Theo [yêu cầu nhóm](../requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), TV3 sở hữu giao diện ví, voting power, tạo/tra cứu đề xuất, Dashboard và phản hồi giao dịch (FR01–FR04, FR11–FR12); phối hợp TV1 về ABI và thao tác vote/cancel/queue/execute, TV2 về API/indexer, TV4 về CI, môi trường và evidence. TV3 không sở hữu quyền giải ngân, dữ liệu kế toán gốc hay hạ tầng triển khai.

| Thay đổi tiêu biểu | Nguồn tích hợp |
|---|---|
| Đối chiếu tài khoản/provider và phiên MetaMask QA07 cục bộ | [#64](https://github.com/SE2026-21-1/dao-budget-simulator/pull/64) → `f15f192` |
| Thiết kế UI explorer, Dashboard/Proposal/Treasury, trạng thái hệ thống, số tiền và responsive | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) → `7d691fc` |
| Giao diện What-if dùng SDK; tích hợp API Docs và cURL theo runtime base | [#73](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73) → `38eaeb7`; [#78](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78) → `970ef0e` |
| Hoàn thiện snapshot biểu quyết và hoạt động/cảnh báo testnet; phân biệt giao dịch chưa rõ kết quả sau hash | [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) → `30114b4`; [#115](https://github.com/SE2026-21-1/dao-budget-simulator/pull/115) → `25fc0b5` |
| Chuẩn bị/đối chiếu D1/D6 offline, chặn cấu hình cutover không hợp lệ | [#130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130) → `a612c02` |
| Test tương thích ABI, readiness, chứng cứ browser và checklist Foundry/BE06 | [#139](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) **OPEN** tại `6296e0b`; TV1/TV4 approve ở `d737d8d`, yêu cầu review TV2 còn mở. Không tính vào Dev. |

## 2. Kiến trúc và hai đường dữ liệu

React dựng các trang và trạng thái tương tác; TypeScript mô hình hóa dữ liệu/phase và kiểm tra kiểu khi build; Vite phục vụ local và tạo bundle tĩnh. [App](../../frontend/src/App.tsx) định tuyến `/`, `/proposals`, `/proposals/new`, `/proposals/:id`, `/treasury`, `/governance`, `/what-if`, `/api-docs`. Lớp [data](../../frontend/src/data/api.ts) đọc API/fixture theo cấu hình và kiểm tra dữ liệu nhận được; lớp [chain](../../frontend/src/chain/transactions.ts) dùng viem để đọc RPC, mã hóa calldata, kiểm receipt; [wallet](../../frontend/src/chain/wallet.tsx) giữ phiên provider/tài khoản/mạng. Build container yêu cầu runtime được cấu hình, không lấy fixture mặc định làm dữ liệu triển khai.

```mermaid
flowchart LR
  C[Blockchain: GOV, Governor, Timelock, Treasury, BUD]
  C -->|Logs và trạng thái canonical| I[Indexer: ingest và projection]
  I --> P[(PostgreSQL)]
  P --> A[API HTTP chỉ đọc]
  A -->|Publication và dữ liệu cùng scope| F[React / TypeScript / Vite]
  F -->|Đề nghị thao tác| W[Ví EIP-1193]
  W -->|Người dùng xác nhận và gửi| C
  F -->|Đọc chain, kiểm receipt| R[RPC]
  R --- C
```

**Đọc:** indexer dựng lại event và publish; API trả `chainId`, `deploymentId`, block **H**, block hash và `snapshotRevision`. UI giữ phạm vi deployment và snapshot khi nối danh sách/trang/chi tiết/lịch sử, không cộng từ hai publication khác nhau. Tên deployment API/FE phải khớp cấu hình; không dùng khóa SQL của indexer làm tên API. Snapshot bị vô hiệu hoặc API lỗi cần tải publication hợp lệ; dữ liệu cũ nếu hiển thị phải có nhãn, không hạ cấp ngầm sang fixture. Xem [API](../api.md), [indexer](../indexer.md) và [BE06](../be06.md).

**Ghi:** UI kiểm account/chain, API scope, trạng thái snapshot và cấu hình năm hợp đồng; RPC xác minh chain, sự hiện diện bytecode và liên kết Governor–Treasury/GOV/Timelock, Treasury–BUD. Đây không phải audit runtime hash/role. Ví là nơi người dùng xác nhận; API, indexer và UI không giữ khóa. Hợp đồng quyết định hiệu lực. Receipt và publication là hai mốc khác nhau: receipt có thể đã thành công trong khi worker chưa publish dữ liệu mới.

## 3. Chức năng và quyết định triển khai

### Dashboard, danh sách và chi tiết

Dashboard hiển thị BUD hiện có, tổng nhận/chi, phân bổ trạng thái, hoạt động gần đây và sức khỏe API/DB/indexer/publication khi có dữ liệu. Danh sách có lọc trạng thái, tìm proposal ID, phân trang 20 mục. Chi tiết giải thích người tạo, recipient, khoản chi, snapshot/deadline, ba nhóm phiếu, quorum, lịch sử phiếu nếu nguồn cung cấp, operation/ETA và tx. ID vắng, dữ liệu lỗi và nguồn không có lịch sử phiếu là các trạng thái khác nhau.

![Dashboard React trên Chromium, dữ liệu fixture BE01](../evidence/tv3-amounts-20261202/dashboard-desktop.png)

*Ảnh historical fixture, không phải Dashboard Sepolia; nhãn và dữ liệu ghi đã bị khóa.*

![Chi tiết proposal Active trên React desktop, fixture](../evidence/pr69-proposal-detail/proposal-active-1440x900.png)

*Ảnh minh họa bố cục/phiếu/quorum; fixture không chứng minh hành động on-chain. [Ảnh mobile 390px](../evidence/pr69-proposal-detail/proposal-active-390x844.png).*

### Tạo proposal và FR03

Form kiểm tiêu đề 5–120, mô tả 20–2.000 ký tự, recipient hợp lệ khác zero/Treasury và số BUD dương có tối đa 18 chữ số thập phân. `newRequestId()` lấy 32 byte từ `crypto.getRandomValues`; BUD được đổi sang `bigint` base units. Tạo đúng một action `Treasury.disburse(requestId, recipient, amount)` với native `value=0`, rồi gọi Governor. `description` là JSON `{version:1,title,body}`; băm chính byte UTF-8 gốc và dùng `keccak256(abi.encode(targets, values, calldatas, descriptionHash))` để đối chiếu `proposalId`. Khi queue/execute phải dùng lại action và hash gốc, kiểm kê decoded fields, không dựng lại description từ phần text hiển thị. [Mã và guard](../../frontend/src/chain/transactions.ts) · [Packet D1/D6](../sc10-plan-a-packet.md).

D1 (A) và D6 (D) offline đối chiếu byte và ID đã pin; không gọi RPC và không thay cho ordinary form, quyền ký hay điều kiện ví thực tế. Prototype #138 mô tả plain text không đạt FR03, khác với ca browser 31337 đã dùng form thật.

### Ví, delegation và governance

Dữ liệu công khai không cần ví. [Wallet providers](../../frontend/src/chain/walletProviders.ts) hỗ trợ discovery EIP-6963 và fallback injected provider; đổi mạng qua ví, không gửi trên sai chain. Đổi account/chain hoặc ngắt kết nối làm phiên cũ không còn hợp lệ. Governance hiển thị số dư GOV, delegate và voting power hiện tại; self-delegate tạo checkpoint quyền, không chuyển GOV. Khi tạo proposal đọc `getVotes(account, clock−1)` và threshold; khi vote dùng quyền tại **snapshot của proposal**, không dùng số dư hay quyền hiện tại. Cùng timestamp snapshot còn Pending; sau snapshot mới Active theo [quy tắc hợp đồng](../contracts.md).

Vote For/Against/Abstain khi Active; quorum của demo tính For+Abstain và chiến thắng còn cần For>Against. Creator chỉ cancel khi Pending. Succeeded mới queue qua Governor; chờ ETA rồi execute qua Governor. `Ready` là trạng thái operation Timelock, proposal vẫn `Queued` trước execute. UI không thực thi tự động và quyền cuối nằm ở hợp đồng. [ProposalActions](../../frontend/src/components/ProposalActions.tsx) · [governanceActions](../../frontend/src/chain/governanceActions.ts).

### Treasury, What-if và API Docs

Treasury trình bày số dư BUD, tổng nhận/chi và lịch sử; nạp là transfer **BUD** vào Treasury qua ví, không phải gửi ETH. Chi thật đến từ `Timelock → Treasury.disburse`, kiểm role, request chưa được trả và đủ quỹ. Việc queue không trừ quỹ. Revert không được tính là khoản chi; so sánh ledger phải cùng block canonical. Dùng số nguyên base units; làm tròn trên màn hình là trình bày, giá trị chính xác vẫn xem/sao chép được. [Treasury](../../frontend/src/pages/TreasuryPage.tsx) · [evidence số tiền](../evidence/tv3-amounts-20261202/REPORT.md).

What-if cho phép thử thứ tự chi, nạp giả định, thiếu quỹ/retry và ngân sách còn lại; frontend dùng [SDK](../what-if-budget.md), không gửi giao dịch, giữ quỹ hay suy ra proposal chắc chắn đủ điều kiện. Adapter snapshot chỉ đọc được mô tả riêng trong [What-if snapshots](../what-if-budget-snapshots.md). API Docs lấy schema từ OpenAPI của indexer, mô tả sáu endpoint chỉ đọc, scope, query và response; hỗ trợ sao chép URL/cURL. Với base tương đối `/backend` của container, cURL dùng origin frontend đã kiểm tra còn URL trình duyệt giữ tương đối; không suy ra OpenStack có proxy này. [Evidence API Docs](../evidence/f78-tv3-01-curl-origin-20261205/REPORT.md).

![Ảnh React API Docs trong bài kiểm tra container, không phải public API](../evidence/f78-tv3-01-curl-origin-20261205/api-docs-1366x900.png)

### Phản hồi giao dịch, lỗi và khả năng sử dụng

[Transaction hook](../../frontend/src/chain/useTransaction.ts) và [trạng thái UI](../../frontend/src/components/TransactionStatus.tsx) tách chờ ký, submitted, confirming, success, wallet rejected, reverted, replaced, unresolved và lỗi trước khi có hash. Không báo success trước receipt hợp lệ; action có thể còn yêu cầu event/identity khớp. Timeout/RPC hỏng sau hash giữ hash và cho kiểm tra lại, không ngầm gửi lại. Fee bump chỉ được nối flow nếu danh tính hành động khớp; hủy/thay ý định không được báo thành công. Form giữ nội dung khi người dùng từ chối. Description render dưới dạng text; ngăn trộn snapshot và chain là lớp phòng ngừa, không thay kiểm tra hợp đồng.

UI tiếng Việt có nhãn trường, focus/điều hướng bàn phím, `role=status`/`aria-live` cho trạng thái giao dịch, các trạng thái tải/rỗng/lỗi; bảng mobile giữ semantics, giá trị dài vẫn xem được. [Audit React 390px/1366px](../evidence/tv3-proposals-layout-20261202/REPORT.md) có kiểm geometry, table roles, copy ID và pagination. Đây là bằng chứng theo màn/hành vi, không phải chứng nhận WCAG toàn hệ thống.

## 4. Ma trận yêu cầu → chức năng → bằng chứng

Trạng thái bên dưới chỉ áp dụng phạm vi được ghi: **nguồn** = implementation đã xác minh trên Dev; **fixture** = dữ liệu tổng hợp, không có giao dịch; **local** = chain/quy trình cô lập có bằng chứng; mọi hàng chưa phải nghiệm thu Sepolia. Các test được liên kết để chỉ rõ assertion, không phải tuyên bố chạy mới trong PR tài liệu.

| FR | Chức năng TV3 | PR | Test/evidence | Trạng thái frontend |
|---|---|---|---|---|
| FR01 | Đọc công khai, connect/chọn network, chặn sai mạng | [#64](https://github.com/SE2026-21-1/dao-budget-simulator/pull/64), [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) | [Wallet test](../../frontend/src/chain/wallet.test.tsx), [QA07](../qa07-e2e.md) | Nguồn/test ví local lịch sử; không suy rộng mọi ví/mạng |
| FR02 | GOV, delegate, power hiện tại/tại S; self-delegate | [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) | [Governance test](../../frontend/src/pages/GovernancePage.test.tsx), [proposal eligibility](../../frontend/src/chain/proposalEligibility.test.ts) | Nguồn/test; ca browser **dùng** A/B/D đã có power, không phải evidence demo self-delegate |
| FR03 | Form, bytes32, calldata/UTF-8/proposalId và D1/D6 offline | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130) | [Form test](../../frontend/src/pages/CreateProposalPage.test.tsx), [D1/D6 test](../../tests/sc10-demo-payload.test.mjs), [E browser](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/evidence/tv3-e-sequential-20261221/README.md#frontend-regression-và-browserapi-integration) | Nguồn; form local, D1/D6 offline riêng |
| FR04 | 20/trang, lọc/tìm ID, nội dung và snapshot chi tiết | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) | [List test](../../frontend/src/pages/ProposalListPage.test.tsx), [20/20/5 fixture browser](../evidence/tv3-proposals-layout-20261202/REPORT.md) | 45 mục fixture PASS; không thay ca 45 proposal thật |
| FR05 | Vote For/Against/Abstain và power tại S | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) | [Actions test](../../frontend/src/components/ProposalActions.test.tsx), [local browser #139](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) | Local For; các nhánh còn lại không được nhận là đã thao tác trong ca đó |
| FR06 | Ba nhóm phiếu, quorum và kết quả | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) | [Governor tests](../../tests/unit/BudgetGovernor.t.sol), [detail test](../../frontend/src/pages/ProposalDetailPage.test.tsx) | Nguồn/test; local 700 For và 100 For là hai ca được capture |
| FR07 | Queue qua Governor, operation/ETA | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) | [Actions test](../../frontend/src/components/ProposalActions.test.tsx), [QA07](../qa07-e2e.md) | Local queue thành công; Defeated không có nút trong ca #139 |
| FR08 | Execute sau ETA, receipt và số dư | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#115](https://github.com/SE2026-21-1/dao-budget-simulator/pull/115) | [Timelock test](../../tests/integration/TimelockGovernance.t.sol), [local 1.000 BUD](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) | Local payout một lần; không phải receipt Sepolia |
| FR09 | Treasury và transfer BUD nạp; đối chiếu luồng tiền | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) | [Treasury UI test](../../frontend/src/components/TreasurySection.test.tsx), [QA07 thiếu quỹ/nạp/retry](../qa07-e2e.md) | Kịch bản QA07 riêng; không trộn với ca chi 1.000 BUD |
| FR10 | Creator cancel khi Pending, lưu lịch sử | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69) | [Actions test](../../frontend/src/components/ProposalActions.test.tsx), [Governor tests](../../tests/unit/BudgetGovernor.t.sol) | Nguồn/test; không có thao tác cancel trong browser #139 |
| FR11 | Dashboard, tổng chi, status/activity, cảnh báo testnet | [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113) | [Dashboard test](../../frontend/src/pages/DashboardPage.test.tsx), [hình và audit số tiền](../evidence/tv3-amounts-20261202/REPORT.md), [local reconciliation #139](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) | Fixture UI và local đối soát H53 riêng biệt |
| FR12 | Phases, an toàn khi chưa rõ kết quả, giữ form/hash | [#115](https://github.com/SE2026-21-1/dao-budget-simulator/pull/115) | [Transaction hook test](../../frontend/src/chain/useTransaction.test.tsx), [receipt test](../../frontend/src/chain/transactions.test.ts), [QA07](../qa07-e2e.md) | Nguồn/regression; popup thật chỉ khi evidence extension ghi rõ |

## 5. Phạm vi kiểm chứng, khó khăn và việc còn lại

| Evidence đã đối chiếu | Đọc đúng phạm vi |
|---|---|
| [Dev-push TV4 CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51758951346) và [Foundry fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51758951357) | PASS trên `b5df5ae`, gồm frontend lint/build, Foundry, BE và container; không phải phê duyệt phát hành hoặc Sepolia. |
| [PR #139 TV4 CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51800435923) và [fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51800435802) | PASS trên `6296e0b`, 10 job validation và publish skipped; không phải Dev-push, không thay peer review. |
| [PR #139 evidence archive](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/evidence/tv3-e-sequential-20261221/browser-evidence-final.tar.gz) | Kiểm SHA-256 `605e97ef4d368bd4e72386fba1d93fdce1cb02d17c9a2a7202afd30e829ef5ca`; JSON, 2 PNG và DOM/manifest lưu riêng trong archive. Browser WebKit + EIP-1193 adapter local, PostgreSQL/API/worker thật, ứng dụng `a612c02`; Executed 700 For, Defeated 100 For, Treasury 9.000/recipient 1.000 cùng H53. Không MetaMask, không deployment synthetic #138. |
| [QA07](../qa07-e2e.md) · [FR04 browser fixture](../evidence/tv3-proposals-layout-20261202/REPORT.md) · [API Docs browser](../evidence/f78-tv3-01-curl-origin-20261205/REPORT.md) | QA07 có packet extension thật **local lịch sử**, tách run adapter và ca #139. Browser fixture chứng minh bố cục/pagination, không xác minh ledger. API Docs có 52 focused tests và ảnh/cURL trên môi trường kiểm tra riêng. |

Khó khăn chính là nhất quán giữa receipt và publish, bảo toàn ID/hàm băm với Unicode, và quyền ví thay đổi trong lúc bất đồng bộ. Cách xử lý tương ứng: pin snapshot và refresh rõ ràng; giữ byte gốc và kiểm ABI trước gửi; khóa thao tác theo phiên/wallet scope và recheck receipt sau hash. Giao diện có thể giải thích lỗi nhưng không chữa RPC, onboarding ví, thiếu thanh khoản, role sai hay reorg. Không dùng độ mới hiển thị thay canonical verification, hoặc dùng ảnh fixture như kết quả nghiệm thu.

**Sepolia: HOLD.** Theo [#20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068539549), TV4 báo 6/6 funding, 10/17 deployment K2, chưa full audit/preflight; [mốc mới nhất](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068725553) xác nhận source map đã validate nhưng lock còn được giữ. TV1/TV4 cần 17/17 receipts K2, audit cuối và manifest/năm ABI thật; [Foundry exporter có mismatch hậu triển khai](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8065850881), standalone output không thay bundle strict. [TV2 chờ Strict BE06 cùng H](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8037790104); [cập nhật cuối #44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8040068778) không đưa receipt/manifest hoàn tất. Sau bàn giao, TV3 đối chiếu deployment name, H/hash/revision, ABI và FR03/D1/D6; chỉ chuẩn bị runtime công khai offline trước khi có điều phối và quyền riêng cho smoke/cutover. Không ghi PASS Sepolia từ test, CI, screenshot, ký thử hoặc fixture.
