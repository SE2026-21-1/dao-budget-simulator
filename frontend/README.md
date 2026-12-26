# DAO Budget Simulator — frontend

Giao diện React/TypeScript/Vite đọc fixture BE01 hoặc API live theo deployment,
kèm giao dịch ví EVM và kiểm tra receipt. Fixture không phải bằng chứng E2E on-chain.

Nhánh What-if là bản nháp phụ thuộc SDK TV1/PR62, chưa phải xác nhận sẵn sàng
production hoặc chấp thuận đọc dữ liệu chain trực tiếp.

## Chạy local

Dùng Node.js **24.15.0** và npm đi kèm. Từ thư mục gốc repository:

```sh
npm ci --omit=dev --ignore-scripts
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Mặc định không cần PostgreSQL/RPC/ví: `VITE_API_BASE_URL` trống chọn fixture
ở `../fixtures/api/`. `VITE_DATA_SOURCE=fixture` bỏ qua cả cấu hình deployment cũ.
Chỉ trong Vite dev, `?fixture=error` mô phỏng lỗi tải fixture để kiểm tra nút thử lại.
Lệnh cài ở root cung cấp `ethers` cho mã nguồn SDK nằm ngoài `frontend/`;
chỉ cài dependency frontend là chưa đủ cho What-if.

Để đọc API thật, tạo `frontend/.env.local` theo `.env.example`, điền
`VITE_API_BASE_URL`, `VITE_CHAIN_ID`, `VITE_DEPLOYMENT_ID` từ deployment đã đăng ký
trong PostgreSQL. API base không chứa hậu tố `/api`; server phải cho phép origin
Vite chính xác qua `API_CORS_ORIGINS`. Khởi động lại Vite sau khi đổi cấu hình.

Muốn gửi giao dịch, thêm RPC và đủ năm địa chỉ Governor, Timelock, Treasury,
GOV, BUD từ **cùng manifest**. Trang không hỏi quyền ví khi mount; người dùng
chọn/kết nối ví, chuyển mạng và ký trong tiện ích ví. Không đưa khóa riêng vào
cấu hình frontend. Với chain local mới do người chạy sở hữu, helper
`node scripts/deploy_local.mjs --rpc http://127.0.0.1:8545 --output <manifest.json>`
ở gốc repo kiểm tra bootstrap/role trước khi bỏ quyền admin và cấp vốn Treasury;
cần artifacts `forge build`, dependency submodule recursive đúng revision và Anvil
unforked chain 31337 còn rỗng. Manifest này chưa tự đăng ký metadata API/indexer.

### Handoff Sepolia trước cutover

Không thay fixture bằng địa chỉ giả. Sau B17 K2, nhận bundle exporter có
`complete.json`, manifest, proof/provenance và **năm ABI** GOV/BUD/Treasury/
Timelock/Governor; đối chiếu digest, creation receipts/deployment blocks, runtime
code identity (chuẩn hóa đúng immutable references) và final-role audit theo
pipeline hiện có. TV2 nhập manifest vào DB mới, strict BE06 và xuất API snapshot
canonical cùng H/hash/revision trước khi duyệt runtime frontend.

Runtime public lấy chain ID `11155111`, deployment ID, năm địa chỉ **khác nhau,
không zero**, RPC và API endpoint từ cùng handoff được duyệt. Không có mặc định
localhost/Anvil ở chế độ live. Explorer dùng `https://sepolia.etherscan.io` khi
được cấu hình. ABI frontend hiện dùng Governor/Treasury đầy đủ và token subset;
không cần import ABI Timelock không dùng, nhưng phải đối chiếu đủ năm ABI trong
bundle với compiler/source đã pin, không tự thay ABI từ mạng.

`verifyDeployment()` kiểm chain ID, code không rỗng của năm contract và liên kết
Governor/Treasury/token/Timelock; **không** tự chứng thực runtime hash hay rebuild
BE06 trong browser. Hai bằng chứng này vẫn thuộc exporter/audit và TV2 trước
cutover. Ví có thể dùng RPC khác public client nhưng phải cùng chain/account/
deployment; receipt và intent vẫn được đối chiếu, lỗi API không fallback fixture.
CD kiểm exact Git blob của `chain/config.ts`: source thay đổi cần review/re-pin
agent riêng, không tự cập nhật pin hoặc đổi cấu hình trên máy vận hành.

## Route và tính nhất quán

| Route | Hành vi |
| --- | --- |
| `/` | Tổng quan và hoạt động ở snapshot đang đọc. |
| `/proposals` | Danh sách, lọc state, tìm Proposal ID thập phân canonical. |
| `/proposals/:id` | Chi tiết, phiếu và vote/queue/execute/cancel khi đủ điều kiện. |
| `/proposals/new` | Tạo đề xuất Treasury với kiểm tra deployment và receipt. |
| `/treasury` | Số dư/dòng tiền cùng snapshot và chuyển BUD khi có ví hợp lệ. |
| `/governance` | GOV balance, quyền biểu quyết và ủy quyền. |
| `/what-if` | Mô phỏng ngân quỹ giả định cục bộ bằng SDK TV1, không API/RPC/ký ví. |
| `/api-docs` | Tài liệu API chỉ đọc từ đặc tả OpenAPI đi kèm frontend. |

Tổng quan giữ KPI, hoạt động Transfer BUD gần đây từ `Summary.recentActivity` và
phân bố đủ bảy trạng thái Governor tại cùng H/hash/revision. Không suy diễn hoạt
động từ thứ tự tạo đề xuất; Ready thuộc Queued. Lịch sử ngân quỹ được đối chiếu
để kiểm tra số dư. Voting snapshot luôn hiện riêng với deadline và publication H
trên trang chi tiết. Nhãn mạng trên thanh điều hướng tách khỏi nguồn fixture/API trong
Thông tin snapshot; nhãn API không chứng minh dữ liệu đến từ Sepolia.
Biểu đồ biến động ngân sách, nạp BUD, địa chỉ Treasury và lịch sử dòng tiền có
phân trang nằm tại `/treasury`.

API Docs dùng duy nhất `indexer/api/openapi.json`, có thể xem ngoại tuyến sau
khi tải frontend và tải xuống đặc tả OpenAPI JSON. Trang không gọi endpoint
API, không chạy thử request và không yêu cầu kết nối ví; trạng thái sẵn sàng
của backend chưa được xác minh. Backend vẫn phục vụ Swagger tại `/docs/`
(`/docs` chuyển hướng đến đó) và đặc tả tại `/openapi.json` khi có kết nối.

### What-if và hợp đồng nguồn SDK

What-if nhập trực tiếp từ `simulator/index.ts` của repository; không có bản sao
engine hoặc package SDK npm riêng. SDK dùng `ethers` từ dependency root, Vite
bundle cùng nguồn này cho trình duyệt. Giữ nguyên compiler guards TypeScript.
Consumer contract tham chiếu:
`docs/evidence/tv1-pr62-remediation-review-20261201/consumer-contract.md`
tại commit `6a9cad`.

Số dư, đề xuất, trạng thái Request ID đã trả và điều kiện thực thi là giả định
người dùng cung cấp; thứ tự, top-up và retry là các bước tường minh. SDK quyết
định toàn bộ kết quả từng bước, tổng hợp đề xuất và chênh lệch so sánh. Thất bại
từng lần thử khác với đề xuất chưa từng thành công; không suy ra quyền thực thi
Governor, Timelock hoặc giao dịch thật từ kết quả này.

Đầu vào BUD là chuỗi thập phân chính xác, chuyển bằng `parseBUD` sang bigint
18 chữ số thập phân. Không dùng Number cho số tiền. `formatBUD` chỉ nhận uint256
không âm; tổng tích lũy có thể vượt uint256 và delta có dấu được hiển thị chính
xác riêng. JSON SDK dùng chuỗi số nguyên base unit, không phải số BUD thập phân.
Trang không gọi API/RPC, không kết nối ví và không thay đổi blockchain; thông
báo ví toàn cục vẫn được giữ khi người dùng chuyển từ route giao dịch.

Editor hiển thị tối đa năm đề xuất và năm bước mỗi kế hoạch trên một trang.
Selector tìm theo Proposal ID, phân trang năm lựa chọn và giữ tham chiếu đang chọn
hoặc đã xóa. Đổi trang không cắt dữ liệu: mô phỏng và export vẫn dùng toàn bộ kịch bản.
Các biến thể `/what-if/` và `/WHAT-IF` dùng cùng cảnh báo offline như `/what-if`.

Adapter `simulator/snapshot.ts` là opt-in riêng, không được route này gọi.
Đọc pinned-chain cần endpoint/deployment được cho phép, runtime hash tin cậy
độc lập, chính sách xác nhận/độ cũ và xử lý timeout/abort; không tự chuyển sang
latest hoặc fixture khi lỗi. Chấp thuận production/live vẫn thuộc nhóm phụ trách.

Chỉ Tổng quan có sidebar Trạng thái hệ thống. Các route khác dùng toàn bộ chiều
rộng shell; form tạo đề xuất được căn giữa, giới hạn 960px. Snapshot có hai kiểu
hiển thị rõ ràng: `sidebar` trên Tổng quan, `wide` với bốn nhóm nhãn/giá trị trên
danh sách, chi tiết và ngân quỹ (hai cột trên màn hình hẹp). Hash canonical,
revision, block và chain/deployment vẫn đầy đủ trong DOM cho consumer QA07.

Danh sách có sáu cột; ID nằm dưới tiêu đề và nút sao chép dùng chuỗi ID đầy đủ.
Hạn bỏ phiếu dùng UTC+7 như trang chi tiết. Timestamp ngoài miền ngày của trình
duyệt hiển thị “Chưa xác định”, giữ Unix seconds đầy đủ trong thuộc tính title.
Trên điện thoại, mỗi hàng chuyển thành thẻ có đủ trường; tìm kiếm, lọc và phân
trang vẫn dùng toàn bộ tập dữ liệu đã xác thực, 20 đề xuất mỗi trang.

Chi tiết đề xuất hiển thị tiêu đề đầy đủ, ID/địa chỉ/hash rút gọn có sao chép
giá trị canonical. Timeline năm bước dùng trạng thái Governor; giờ xếp hàng
lấy từ operation.queuedAt, thời gian hiển thị UTC+7. Ready chỉ là trạng thái
Timelock. Quorum tại snapshot dùng Tán thành + Phiếu trắng, không phải kết quả
thông qua; phần trăm có thể vượt 100%. Lịch sử dùng phiếu đã đối chiếu cùng
snapshot, 10 dòng/trang, chuyển thành thẻ trên điện thoại. Fixture không có
lịch sử từng người bỏ phiếu và không tạo liên kết explorer.

Tạo đề xuất gồm nhập liệu và xem lại trước khi ký. Ngưỡng/votes dùng để kết
luận quyền được đọc trực tiếp từ Governor tại `clock() - 1`; ngưỡng Summary chỉ
là thông số tham khảo khi chưa có kết quả RPC. Refresh giữ bản nháp và Request ID,
nhưng thu hồi xác nhận cũ. Số tiền vượt ngân quỹ chỉ cảnh báo, không chặn tạo
đề xuất. Ký luôn kiểm tra lại quyền và chỉ báo thành công sau ProposalCreated
khớp Governor/payload. Bốn trường và Request ID được giữ khi điều hướng nội bộ
hoặc từ chối ký, tách theo tài khoản, ví, mạng và deployment; quyền xem lại/ký
không được khôi phục. Sửa nội dung sau bước xem lại tạo Request ID mới.
Receipt được đối soát vào yêu cầu gốc kể cả khi đã rời trang; quay lại vẫn có
Proposal ID/link và tải lại Summary. **Tạo đề xuất mới** xóa draft/kết quả đã
hoàn tất để nhập yêu cầu khác; nút bị khóa khi còn pending/chưa rõ kết quả.
Không cam kết giữ bản nháp hoặc lịch sử giao dịch qua reload/đóng tab.

Ngân quỹ dùng các card độc lập: snapshot ngang, địa chỉ/các chỉ số tài chính,
biểu đồ bậc thang theo block, nạp BUD và lịch sử sáu cột. Có thể sao chép đầy đủ
địa chỉ Treasury/hash; liên kết explorer chỉ xuất hiện với dữ liệu chain.
Lọc hướng và phân trang 10 Transfer chỉ tác động lịch sử, không đổi KPI/biểu đồ.
Biểu đồ dựng bằng BigInt từ toàn bộ lịch sử đã đối chiếu, hỗ trợ chọn mốc bằng
chuột, chạm hoặc bàn phím; các mốc số dư không được gán hash giao dịch giả.

Loader kiểm tra chain/deployment, H/hash/revision, tính đầy đủ của phân trang và
không trùng ID. Số tiền và ID giữ dạng chuỗi/BigInt, không làm mất wei.
Fixture không cho phép ký. Phản hồi API 409/503 thu hồi phiên ghi ngay cả khi body
là HTML/rỗng, kể cả giao dịch đang chờ kiểm tra RPC; chỉ một lần tải canonical
thành công mới cấp lại phiên.
Đổi ví/tài khoản/mạng thu hồi phiên ký cũ; sự kiện lặp cùng tài khoản/mạng không
xóa GOV reads hợp lệ. Receipt phải khớp contract, calldata/event và kết quả on-chain.
Nạp BUD và self-delegate chỉ báo thành công khi receipt khớp token/tài khoản đã
gửi và có Transfer đúng người nhận/số tiền hoặc DelegateChanged đúng delegatee;
hash đã mined nhưng thiếu/sai sự kiện vẫn được giữ ở trạng thái chưa xác định.

FR12: sau khi có hash, lỗi RPC/timeout không chứng minh giao dịch thất bại.
Giao diện giữ hash và liên kết explorer (nếu được cấu hình), chặn gửi tiếp khi
chưa rõ kết quả. Nút **Kiểm tra lại receipt** chỉ đọc lại receipt và xác minh
thao tác gốc, không ký/gửi lại. Chỉ receipt revert mới báo revert; từ chối ký
trước hash được phân biệt với lỗi RPC. Receipt thành công và đúng thao tác
không đồng nghĩa Backend đã đồng bộ: tải dữ liệu mới nhất để kiểm tra số dư
và lịch sử. Bản nháp/Request ID được giữ theo phiên hiện tại; không bảo đảm
khôi phục giao dịch khi reload hoặc đóng trang.

Popup số tiền mở bằng chuyển động chuột/bút trên giá trị, focus bàn phím hoặc
nhấn/chạm có chủ đích. Escape đóng popup và trả focus từ nút sao chép về giá trị;
portal biến mất dưới con trỏ đứng yên không tự mở giá trị bên cạnh.

### Menu tài khoản và ngắt kết nối

Nút địa chỉ trên thanh điều hướng mở menu tài khoản: sao chép địa chỉ đầy đủ,
đến Quản trị để quản lý ví, hướng dẫn đổi tài khoản trong tiện ích, hoặc ngắt
kết nối. Menu không tự hỏi quyền ví. Bảng ví chỉ nằm trong phần Quản trị, không
lặp lại GOV balance hoặc quyền biểu quyết. Lỗi và thông báo ví nằm cạnh nút tài
khoản trên mọi route.

Controller self-delegate (`useTransaction`) nằm ở App, phía trên Routes, và được
truyền xuống Quản trị/bảng ví. Chuyển route chỉ tháo giao diện bảng ví, không tạo
lại phiên ví hay controller: yêu cầu ký, hash, receipt và chặn gửi trùng vẫn được
giữ; quay lại Quản trị thấy trạng thái mới nhất.

Ngắt kết nối thu hồi ngay phiên ký của ứng dụng và xóa dữ liệu tài khoản.
Một tùy chọn cục bộ không chứa địa chỉ ghi nhớ lựa chọn này qua lần tải lại;
chỉ kết nối chủ động thành công mới cho phép tự cập nhật tài khoản trở lại.
Nếu trình duyệt chặn lưu trữ, giao diện báo không bảo đảm ghi nhớ qua lần tải lại.
Với provider MetaMask, ứng dụng thử thu hồi quyền `eth_accounts` của chính website
bằng `wallet_revokePermissions`, rồi kiểm tra `wallet_getPermissions`.
Provider không hỗ trợ, từ chối hoặc không xác minh được kết quả vẫn giữ phiên
ứng dụng đã ngắt; người dùng cần kiểm tra/xóa quyền website trong tiện ích ví.
Không khóa ví hoặc ngắt quyền của website khác.

Ngắt phiên ứng dụng không hủy yêu cầu ký đã chuyển tới ví và không hủy giao dịch
đã broadcast. Bảng ví vẫn giữ hash và tiếp tục chờ/xác minh receipt; hãy kiểm tra
yêu cầu ký còn chờ trong tiện ích ví.

## Triển khai và kiểm tra

[Pull CD OpenStack](../deploy/frontend/README.md) dùng artifact do GitHub Actions
build với `VITE_CONTAINER_RUNTIME=1`. Agent tạo `/runtime-config.js` trước khi
chuyển release. `index.html` nạp `globalThis.__DAO_PUBLIC_CONFIG__` trước khi
module chạy; thiếu cấu hình thì dừng, không tự chuyển sang fixture. Nginx phục
vụ file tĩnh và fallback route UI về `index.html`. Chế độ live gọi thẳng
`https://api.dao-budget-simulator.xyz`; `/backend` chỉ thuộc bài kiểm tra
container riêng. `public/runtime-config.js` là file rỗng về chức năng cho Vite
local; không đặt secret hoặc cấu hình production vào đó.

Build Docker từ context gốc repository bằng `deploy/Dockerfile.frontend`.
Build stage cài dependency production root và dependency frontend, dùng cùng
nguồn `simulator/*.ts` cùng ABI phụ thuộc từ `shared/abi/`; `.dockerignore`
chỉ cho phép closure này, không gửi cấu hình runtime hoặc bí mật vào build.
Không cần build SDK riêng hay sao chép SDK vào frontend.

```sh
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

Regression số tiền chạy Chromium thật trên fixture, không cần ví/RPC/DB:

```sh
# Dùng cùng browser driver ngoài repository như QA07, không đổi lockfile.
QA07_PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
  node scripts/check_token_amount_browser.mjs --output /tmp/amount-browser-new
```

Chạy từ root với Node 24.15.0 sau `npm --prefix frontend ci`; thư mục output phải
chưa tồn tại. `QA07_CHROME_BIN` chọn Chrome nếu không ở `/usr/bin/google-chrome`.
Bao phủ Copy → Escape dưới con trỏ cùng tọa độ tại 390/1366px, hover mở lại,
focus/Tab, click ngoài, chạm và clipboard. Clipboard thành công được đọc lại từ
trình duyệt; nhánh từ chối được mock rõ ràng, không phải kiểm quyền clipboard OS.

Các regression bao phủ API/snapshot, phiên ví, repeated/stale wallet events,
preflight/receipt và runtime config. Test live trong `src/data/api.live.test.ts`
chỉ chạy khi có đủ biến `BE05_LIVE_*` trỏ đến môi trường thật. Unit test và build
không chứng minh browser/extension-wallet hoặc deployment E2E; báo kết quả smoke
thật riêng, không coi dữ liệu fixture là receipt chain.
