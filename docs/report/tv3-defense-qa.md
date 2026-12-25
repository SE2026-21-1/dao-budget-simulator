# TV3 — 28 câu hỏi bảo vệ Frontend

Mốc đối chiếu mã: Dev `b5df5ae6f4cac414bb559b9352dd7e16f55b6d47`. Các kết quả dưới đây giữ nguyên phạm vi của từng nguồn; không phải lượt kiểm thử mới hay xác nhận dịch vụ đang chạy.

## Kiến trúc và tính nhất quán

### 01. Frontend quyết định gì, blockchain và backend quyết định gì?
React/Vite hiển thị và dựng calldata; ví gửi giao dịch, contract áp quy tắc và quyết định kết quả. Indexer chiếu dữ liệu chain để API phục vụ Tổng quan, Đề xuất và Ngân quỹ theo snapshot; API không ký thay ví. [App](../../frontend/src/App.tsx) · [API client](../../frontend/src/data/api.ts) · [Governor](../../contracts/BudgetGovernor.sol).

### 02. Vì sao có fixture nhưng không tự dùng khi API lỗi?
Fixture giúp xem UI không cần RPC/DB, không được ghi. Nguồn API lỗi phải hiện lỗi/chờ tải lại; fallback sẽ biến số mô phỏng thành số có vẻ thật. Nhãn “API” chỉ nói nguồn, không chứng minh Sepolia. [Cấu hình](../../frontend/src/chain/config.ts) · [Hướng dẫn frontend](../../frontend/README.md#route-và-tính-nhất-quán).

### 03. Summary, list và detail có thể ghép từ các block khác nhau không?
Không. Client lấy ngữ cảnh Summary, ghim truy vấn theo H/hash và kiểm chain/deployment, H/hash/revision khi nhận dữ liệu; kiểm đủ các trang, không trùng ID và detail khớp mục trong list. Không ghép kết quả của revision mới vào màn hình cũ. [Loader](../../frontend/src/data/api.ts) · [Kiểm thử ranh giới](../../frontend/src/data/api.proposal-boundary.test.tsx).

### 04. API trả 409/503 giữa lúc chuẩn bị gửi thì sao?
Thu hồi phiên ghi ngay cả khi phản hồi là HTML/rỗng; preflight RPC đang chạy không giúp phiên đó hợp lệ trở lại. Chỉ lần tải canonical thành công mới cấp lại phiên. Nếu đã có hash thì tiếp tục đối soát giao dịch cũ, không suy ra nó bị hủy. [API](../../frontend/src/data/api.ts) · [Loader](../../frontend/src/data/useProposalFixtures.ts) · [Wallet session](../../frontend/src/chain/wallet.tsx).

## FR03, ví và bằng chứng giao dịch

### 05. Một proposal FR03 được mã hóa ra sao?
`buildProposal` tạo `description = JSON.stringify({ version: 1, title, body })`, một `target` Treasury, `value=0` native và calldata `disburse(bytes32,address,uint256)` chứa `requestId`, người nhận và lượng BUD ở base unit. Hợp đồng tiêu tiền BUD, không chuyển ETH cho người nhận. [Mã dựng payload và vector](../../frontend/src/chain/transactions.ts#L206-L237) · [Vector SC06](../../frontend/src/chain/sc06-v1.vectors.json).

### 06. Vì sao không định dạng lại JSON hay dựng lại calldata khi queue/execute?
`descriptionHash` băm đúng bytes UTF-8 gốc; khoảng trắng/thứ tự khóa có thể đổi hash. Proposal ID là biểu diễn thập phân của hash ABI-encode `(targets,values,calldatas,descriptionHash)`. Client kiểm đúng Treasury, calldata, các trường giải ngân và ID rồi dùng payload gốc. [Đối chiếu payload](../../frontend/src/chain/transactions.ts#L180-L204) · [#130 FR03](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130).

### 07. Request ID có phải Proposal ID không? Khi nào đổi?
Không. Request ID là 32 byte ngẫu nhiên từ `crypto.getRandomValues`, dùng để chống trả trùng ở Treasury; Proposal ID nhận dạng toàn bộ payload. Draft giữ Request ID khi từ chối hoặc điều hướng nội bộ, tách theo ví/tài khoản/mạng/deployment; sửa sau bước xem lại sinh ID mới. Không cam kết giữ qua reload/đóng tab. [Draft](../../frontend/src/pages/createProposalDraft.ts) · [Form](../../frontend/src/pages/CreateProposalPage.tsx) · [Treasury](../../contracts/Treasury.sol).

### 08. Không mount quyền ví tự động thì ứng dụng kết nối bằng gì?
Nhận diện provider EIP-6963/legacy; đọc `eth_accounts` để khôi phục kết nối được cấp quyền trước đó, không bật popup xin quyền lúc mount. Yêu cầu quyền là thao tác người dùng. Đổi ví, account hoặc chain thu hồi phiên cũ; lúc gửi còn kiểm lại ngữ cảnh hiện hành. [Provider discovery](../../frontend/src/chain/walletProviders.ts) · [Wallet](../../frontend/src/chain/wallet.tsx).

### 09. Kiểm deployment trước khi ghi có thay audit không?
Không. `verifyDeployment` kiểm chain ID của RPC, bytecode không rỗng ở năm địa chỉ và liên kết Governor → Treasury/GOV/Timelock, Treasury → BUD. Nó không chứng thực runtime hash, creation receipts, role audit hay strict BE06; các việc đó thuộc handoff. [Guard](../../frontend/src/chain/transactions.ts#L58-L86) · [Handoff runtime](../../frontend/README.md#handoff-sepolia-trước-cutover).

### 10. Bấm xác nhận ví là chữ ký thông điệp hay giao dịch đã thành công?
Các thao tác quản trị/nạp/ủy quyền gửi giao dịch contract qua ví, không chỉ ký thông điệp. Duyệt popup chưa chứng minh có hash; có hash mới là đã gửi, chưa chứng minh mined. Tạo proposal chỉ báo thành công sau khi đối chiếu `ProposalCreated` từ Governor đúng ID dự kiến. [Wallet](../../frontend/src/chain/wallet.tsx) · [CreateProposalPage](../../frontend/src/pages/CreateProposalPage.tsx) · [Receipt helper](../../frontend/src/chain/transactions.ts).

### 11. Từ chối, revert và chưa rõ receipt khác nhau thế nào?
Từ chối trước hash khác receipt có `status=reverted`. Timeout/lỗi RPC hoặc receipt không đủ chứng cứ intent sau hash là chưa xác định: giữ hash, chặn gửi tiếp, “Kiểm tra lại receipt” chỉ đọc và xác minh giao dịch cũ. Fee bump chỉ được theo nếu khớp giao dịch và intent, không tin nhãn `repriced` đơn lẻ. [Bộ theo dõi](../../frontend/src/chain/useTransaction.ts) · [Kiểm receipt](../../frontend/src/chain/transactions.ts#L88-L121).

### 12. Receipt xác nhận thành công mà dashboard chưa đổi có mâu thuẫn không?
Không. Receipt xác nhận thao tác chain; worker còn phải lập chỉ mục và công bố snapshot canonical chứa thay đổi. So receipt và publication H/hash/revision riêng, tải dữ liệu mới để kiểm tra lịch sử/số dư; không dùng hash giao dịch thay block hash. [QA07](../qa07-e2e.md) · [Snapshot UI](../../frontend/src/components/SnapshotInfo.tsx).

## GOV, vòng đời và Treasury

### 13. Có số dư GOV là đủ tạo đề xuất và bỏ phiếu?
Không. GOV balance khác voting power đã delegate. Quyền tạo dùng Governor `getVotes(account, clock()-1)` so với `proposalThreshold`; quyền bỏ phiếu dùng `getPastVotes` tại snapshot của chính proposal, thêm kiểm Active và `hasVoted`. Tự ủy quyền không sửa checkpoint quá khứ. [Eligibility](../../frontend/src/chain/transactions.ts#L151-L178) · [Preflight](../../frontend/src/chain/governanceActions.ts#L45-L58) · [GOV](../../contracts/GovernanceToken.sol).

### 14. Voting snapshot, deadline và H publication có giống nhau không?
Không. Snapshot ấn định timepoint lấy voting power/quorum; deadline là mốc kết thúc bỏ phiếu; H/hash/revision chỉ phiên bản dữ liệu backend đang phục vụ. Quorum đếm For + Abstain, nhưng đủ quorum chưa chắc thắng: còn phải For > Against. [Chi tiết](../../frontend/src/pages/ProposalDetailPage.tsx) · [Quy tắc Governor](../sc04-governor.md).

### 15. `Ready` có phải trạng thái thứ tám của Governor không?
Không. Sau Pending → Active, kết quả thường là Defeated hoặc Succeeded; nhánh thành công đi tiếp Queued → Executed. UI chỉ cho proposer cancel khi Pending. `Ready` là trạng thái operation của Timelock trong Queued, không phải một nhóm proposal mới trên Tổng quan; giờ queue lấy `operation.queuedAt`, không lấy ETA. [Action guards](../../frontend/src/chain/governanceActions.ts) · [Timeline](../../frontend/src/pages/proposalTimeline.ts) · [Dashboard](../../frontend/src/pages/DashboardPage.tsx).

### 16. Đã Succeeded/Queued thì chỉ cần bấm nút là được giải ngân?
Không. Queue cần Governor có role proposer và operation chưa tồn tại. Execute cần Governor có role executor, operation Ready, ETA Timelock khớp Governor và timestamp chain đã tới, Timelock có `SPENDER_ROLE` và Request ID chưa trả. Timer giao diện không cấp quyền. [Preflight](../../frontend/src/chain/governanceActions.ts#L63-L79) · [Role matrix](../sc05-timelock-roles.md).

### 17. Execute thành công được chứng minh bằng gì ngoài `status=success`?
Cần `ProposalExecuted`, `CallExecuted` đúng operation/calldata và `BudgetDisbursed` đúng Request ID/người nhận/lượng. Tại block receipt, đọc lại Governor Executed, Timelock Done và `paidRequests=true`. Queue tương tự đối chiếu `ProposalQueued`, `CallScheduled`, `CallSalt` và ETA. [Xác minh governance receipt](../../frontend/src/chain/governanceActions.ts#L82-L140).

### 18. Nạp BUD khác gì giải ngân; thiếu tiền xử lý thế nào?
Nạp là `transfer` BUD từ ví vào Treasury; đối chiếu receipt `Transfer` đúng token, người gửi/nhận và số lượng. Giải ngân do Timelock gọi Treasury qua luồng Governor; Treasury chặn sai role, sai người nhận, amount=0, trùng Request ID và thiếu tiền. Thiếu tiền lúc tạo chỉ cảnh báo; execute revert không đánh dấu đã trả. Có thể nạp rồi thử **cùng operation** nếu guard còn đạt và receipt cũ đã xác định, không gửi lại khi còn UNKNOWN. [Treasury UI](../../frontend/src/pages/TreasuryPage.tsx) · [Receipt token](../../frontend/src/chain/transactions.ts#L133-L149) · [Treasury contract](../../contracts/Treasury.sol).

### 19. Có dùng số thực tính BUD hay lấy các trang đang hiển thị vẽ biểu đồ không?
Không. `parseBUD` giữ 18 chữ số thập phân bằng bigint; số rút gọn có thể làm tròn khi hiển thị nhưng không đổi base units hay giá trị chính xác để sao chép. Biểu đồ theo block dùng lịch sử đã đối chiếu, không lấy riêng trang/lọc đang thấy; lọc hướng và phân trang chỉ tác động bảng. [Format](../../frontend/src/data/formatBUD.ts) · [Dữ liệu biểu đồ](../../frontend/src/components/treasuryTrendData.ts) · [Treasury UI](../../frontend/src/pages/TreasuryPage.tsx).

## Mô phỏng, API Docs và giao diện

### 20. What-if có thể thay dry run on-chain hoặc dự báo quyền execute không?
Không. Route dùng trực tiếp SDK TV1 từ `simulator/index.ts`; số dư, Request ID đã trả, điều kiện thực thi, thứ tự/top-up/retry là đầu vào giả định. SDK tính từng lần thử và chênh lệch kế hoạch; UI không gọi API/RPC/ví hay reader snapshot opt-in. Một lần thử thất bại không đồng nghĩa proposal chưa từng giải ngân ở các bước sau. [Consumer](../../frontend/src/data/whatIf.ts) · [SDK](../../simulator/index.ts) · [Engine](../../simulator/engine.ts) · [#73](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73).

### 21. API Docs chạy thử backend không? Vì sao URL `curl` khác URL tương đối?
Trang render từ OpenAPI đi kèm, xuất JSON, không chạy request. URL UI có thể là `/backend/...`; `curl` cần origin HTTP(S) đầy đủ nên nối origin frontend đã kiểm hoặc dùng placeholder. Base chứa credentials/ký tự không hợp lệ không được dùng; scope mẫu được gắn nhãn, không chứng minh backend ready. [OpenAPI](../../indexer/api/openapi.json) · [Mã sinh ví dụ](../../frontend/src/data/apiDocumentation.ts#L155-L241) · [Browser/curl evidence](../evidence/f78-tv3-01-curl-origin-20261205/REPORT.md).

### 22. Frontend chống nhầm nguồn và lộ bí mật đến đâu?
Runtime chỉ nhận thông số công khai, không đặt private key/seed vào frontend hoặc video. Env, API scope, provider và public RPC phải khớp deployment; kiểm intent trước khi ghi và emitter/event sau receipt; lỗi không được đổi thành fixture “thành công”. Guard UI là phòng vệ bổ sung, không thay quyền contract, kiểm đầu vào vận hành hay audit. [Config](../../frontend/src/chain/config.ts) · [Wallet](../../frontend/src/chain/wallet.tsx) · [Treasury](../../contracts/Treasury.sol).

### 23. Responsive và accessibility có gì kiểm được ngoài ảnh?
Menu nhỏ có `aria-expanded`/`aria-controls`; popup số tiền hỗ trợ focus, chạm và Escape trả focus; bảng đề xuất/lịch sử đổi thành thẻ, vẫn giữ trường và giá trị canonical để sao chép. Snapshot wide/sidebar giữ block, hash, revision trong DOM. Browser DOM/ảnh 390–1440px là chứng cứ theo viewport, không phải chứng nhận WCAG. [App](../../frontend/src/App.tsx) · [Kiểm thử số tiền](../../frontend/src/components/TokenAmount.test.tsx) · [#69 DOM evidence](../evidence/tv4-pr69-snapshot-dom-20261130/README.md).

## Phạm vi bằng chứng và bàn giao

### 24. QA07 nào dùng MetaMask thật, và nó chứng minh chính xác điều gì?
[#64](https://github.com/SE2026-21-1/dao-budget-simulator/pull/64) giữ run `TV3-MM-boundary-20261128T100609709Z`, product `e17ef61`, Anvil 31337 unforked, MetaMask 13.58.0 xác định cùng phiên. Trace đoạn 52–77 xác nhận A→B→Submit bị chặn→A không có yêu cầu gửi, draft giữ nguyên, nonce A/B không đổi trong đoạn đó. Đây không phải full lifecycle mới, không gán version cho phiên H26, và HTTP 503 lịch sử vẫn UNKNOWN; [#19 đã đóng với giới hạn](https://github.com/SE2026-21-1/dao-budget-simulator/issues/19#issuecomment-7240299717). [Trace và hồ sơ run](../evidence/tv3-issue19-live-20261128/README.md).

### 25. Mock, browser Anvil và testnet chứng minh những lớp nào khác nhau?
Vitest/fixture và mock observer kiểm guard hoặc giao diện; adapter QA07 tự động là EIP-1193 giả lập, có fault injection, **không phải MetaMask**. Browser cục bộ trong #139 dùng adapter unlocked Anvil 31337 với worker/PG/API thật: ca 700 For đã Executed, giải ngân 1.000 BUD; ca 100 For Defeated, không có lần trả thứ hai; đối chiếu publication H53. Đó là bằng chứng lịch sử cục bộ, không phải deployment E 11155111 synthetic khác hay Sepolia. [QA07 auto](../qa07-e2e.md#phạm-vi-và-điều-kiện) · [#139 raw evidence và giới hạn](https://github.com/SE2026-21-1/dao-budget-simulator/tree/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/evidence/tv3-e-sequential-20261221).

### 26. PR đã merge, PR #139 và CI phải trình bày thế nào?
[#64](https://github.com/SE2026-21-1/dao-budget-simulator/pull/64), [#69](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69), [#73](https://github.com/SE2026-21-1/dao-budget-simulator/pull/73), [#113](https://github.com/SE2026-21-1/dao-budget-simulator/pull/113), [#115](https://github.com/SE2026-21-1/dao-budget-simulator/pull/115), [#130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130) đã merge. [#139](https://github.com/SE2026-21-1/dao-budget-simulator/pull/139) **OPEN**, head `6296e0bf842ff8e31d33bdb52f53a39dd099b26e`, chờ TV2. 763 PASS/1 optional-live SKIP là kiểm thử tập trung của hồ sơ PR, không cộng với CI thành tổng coverage. CI/preview không phải duyệt release, quyền triển khai hay xác nhận runtime đang hoạt động.

### 27. Sepolia hiện còn chặn ở đâu?
[#20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068539549) ghi funding **6/6**, deployment **10/17 K2**; [TV4 đã xác thực map mới theo exact Dev](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8068725553), nhưng lock còn do process giữ, audit vai trò và fresh preflight chưa hoàn tất. Đây là checkpoint thực, không phải manifest hoàn chỉnh hay nghiệm thu Executed/Defeated testnet. Trạng thái frontend Sepolia vẫn **HOLD**; không chuyển cấu hình theo địa chỉ tạm hoặc từ số liệu synthetic.

### 28. Gói tối thiểu để TV3 tiếp nhận runtime thật là gì?
Nhận manifest hoàn chỉnh, năm ABI, creation receipts/runtime/roles và proof/provenance khớp nguồn; Foundry standalone chưa khớp hợp đồng intake của exporter, không tự coi đó là gói hoàn chỉnh hoặc điền giả metadata. TV2 còn strict intake/BE06 và API canonical cùng H/hash/revision theo [#44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44). TV3 đối chiếu FE/BE cùng deployment, RPC/chain, smoke ví/giao diện; TV4/nhóm duyệt artifact, smoke và rollback trên OpenStack/Nginx/Cloudflare theo [checklist #139](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6296e0bf842ff8e31d33bdb52f53a39dd099b26e/docs/tv3-e-sequential-handoff.md). Không dùng Netlify preview thay nghiệm thu, không bỏ guard để cutover.
