# DAO Budget Simulator — kiến trúc và vận hành

**Đích production duy nhất: hai VM OpenStack và Ethereum Sepolia. Chưa mở live.** [Điều kiện SC10](sepolia-deployment.md) vẫn HOLD; [R2 §11](sc10-deployment-architecture.md) không cấp quyền giao dịch. Đây là bản đồ hiện hành, không thay [yêu cầu](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), [ma trận kiểm thử](test-plan.md), quyết định nhóm hay hồ sơ gốc trong `docs/evidence/`.

```mermaid
flowchart LR
  Browser[Trình duyệt React + TypeScript] -->|HTTPS| CF[Cloudflare]
  CF -->|Tunnel FE| FE[dao-demo-fe-01: Nginx + runtime]
  CF -->|Tunnel API| API
  subgraph dao-demo-01: Docker Compose
    API[API chỉ đọc] --> DB[(PostgreSQL)]
    Worker[Indexer] -->|checkpoint và publication| DB
  end
  Worker -->|RPC riêng| Chain[Sepolia 11155111]
  Browser --> Wallet[Ví người dùng]
  Wallet --> Chain
  Operator[Operator: hồ sơ SC10] -->|đối soát| Chain
  Operator -->|bundle có bằng chứng| Verify[BE06 rebuild và compare]
  Verify -->|dump đã kiểm tra vào DB mới| DB
```

- **Giao dịch:** GOV ủy quyền và xác định quyền biểu quyết. Governor kiểm tra đề xuất chi, snapshot, phiếu và quorum; đề xuất thành công mới được queue. Sau delay, Timelock có `SPENDER_ROLE` gọi Treasury để chuyển BUD, chống dùng lại request ID. Ví xác nhận từng giao dịch; API và worker không giữ khóa. Receipt chưa đạt K=2 không chứng minh trạng thái đã công bố.
- **Đọc:** worker kiểm tra chain và lịch sử canonical, lưu raw, dựng projection rồi công bố nguyên tử. API và các trang UI phải thống nhất deployment, H/hash/revision. Nếu lệch, dừng ghi, tải lại toàn bộ snapshot; không ghép trang cũ hoặc thay bằng fixture. Reorg: theo [BE07](be07.md), không sửa tay checkpoint.
- **Cấu hình:** nguồn gốc on-chain là manifest đã kiểm tra + 5 ABI và provenance; không phải manifest image. Sinh cấu hình worker từ report BE06 (4 nguồn raw, GOV phục vụ metadata), `fromBlock` theo `scanFromBlock` hoặc block sớm nhất của 4 nguồn. Phân biệt ID SQL và tên deployment công khai. `RPC_URL` riêng chỉ cho worker. Runtime FE công khai dùng cùng chain, tên, địa chỉ, API URL và RPC ví công khai; CORS whitelist origin thực. Không đưa secret vào Git, `VITE_*`, argv hay bằng chứng. Release dùng SHA Dev, workflow đã duyệt, digest image, checksum ZIP và migration đúng bản.

## Chạy local và test

Node theo `.nvmrc`, Foundry theo [README](../README.md), submodule đúng pin. Chạy `npm ci`, `npm ci --prefix frontend`, `forge build`. Khởi động Anvil mới, không fork: `anvil --host 127.0.0.1 --chain-id 31337 --hardfork osaka --silent`. Trong terminal khác:

```bash
node scripts/deploy_local.mjs --rpc http://127.0.0.1:8545 --output /tmp/dao-local-manifest.json
node scripts/check_roles.mjs --rpc http://127.0.0.1:8545 --manifest /tmp/dao-local-manifest.json
```

Dùng đường dẫn mới cho mỗi lần. Tạo DB local riêng theo [indexer](indexer.md), migration và metadata khớp manifest. Đặt `DATABASE_URL`, `RPC_URL` loopback, `API_CURSOR_SECRET` riêng; `npm run indexer -- --config indexer/config/local.json --sync-project`, rồi `npm run api`. Chạy `npm run dev --prefix frontend -- --host 127.0.0.1` với [cấu hình local](../frontend/README.md); không có API thì chỉ xem fixture. Test dùng DB cô lập, Anvil riêng hoặc fixture synthetic, không tái dùng env production.

## Sepolia: từng lần dừng có kiểm tra

1. [Operator](operator.md): kiểm tra offline map công khai, profile, pin e17, helper, policy, release và digest độc lập. Một plan cho một campaign; lịch sử claim/attempt/journal/seal là nguồn trạng thái, không phải file status. **Dừng hiện tại:** timing, F97, bằng chứng lịch sử D4, xác nhận độc lập và quyền từng đoạn chưa đủ. Không tạo lại ví, không suy prefix rỗng, không dùng grant cũ.
2. Chỉ sau khi được phép riêng: Option C là operator chọn segment có sẵn. Kế hoạch đã diễn tập: funding 2/2/2, bootstrap 5/5/5/2. Đối soát trước mỗi đoạn và sau gián đoạn. Năm CREATE → cấp role → gỡ admin → delegate → seed. Mọi `deploy:*` đều chỉ đọc chain hoặc lập hồ sơ; không có nút ký/gửi. `verify` không thay nghiệm thu. Export hoàn chỉnh mới dùng [BE06](be06.md) tại H, rebuild vào DB trống và compare độc lập.
3. [Runbook phát hành](cicd.md): chọn release push Dev đã kiểm chứng, restore dump đã thử vào volume mới, preflight `deploy/compose.sepolia.yml`, kiểm tra worker, API health và summary cùng snapshot. FE Nginx dùng artifact OpenStack được duyệt và runtime live khớp API. Kiểm tra tunnel, CORS, ví, Executed/Defeated, rebuild và rollback trước khi xin chuyển route. Không dùng Netlify cho production đích, không ngắt hosting hiện có.
4. **Sự cố:** timeout, pending, mất response, journal dở, hash/nonce lệch → giữ bằng chứng, HOLD, đối soát chỉ đọc; không gửi lại. 1033 kiểm tra connector và DNS theo UTC; 502 kiểm tra origin/listener, không mở RPC Anvil. Khi rollback, FE quay về `previous` live đã xác minh; BE dùng digest tương thích hoặc restore backup vào volume khác. Không rollback blockchain bằng cách xóa DB. [Chi tiết và tài nguyên](delivery-audit.md).

## Phạm vi review và baseline

Mốc `07882ca` (#106) trên `Dev 00deb8c`. #100 coordinator/export, #101 FE, #102 BE, #103 rehearsal đã tích hợp. #104 ghi lựa chọn, #105 keyboard đang review riêng. #97 inactive, không phát triển TTL720/V7. Giữ nguyên FR01–16, BR01–07, NFR01–08, TC01–14, INV01–04. Không suy ra đã test đủ từ số test pass.

|Module|Dòng ở mốc gốc|Quyết định|
|---|---:|---|
|Contracts|255|KEEP 5 file, Timelock từ OpenZeppelin|
|Scripts|15.407|SIMPLIFY [RPC](sc10-rpc.md) và CLI, KEEP journal, signer, policy, exporter|
|Indexer/API + SQL|5.037 + 737|MERGE client và điều kiện đọc; REMOVE lượt đếm thừa, [đo SQL](backend-audit.md)|
|Frontend src|14.185|MERGE [phân trang](frontend-audit.md); KEEP TV3 và runtime|
|Deploy|3.468|KEEP hai VM, 3 service BE; ARCHIVE về mặt sử dụng: Anvil demo/hosting cũ, không xóa|
|Workflow|1.270|MERGE phần setup, KEEP 12 workflow và gate [CI](delivery-audit.md)|
|Tests|21.829|MERGE fixture bootstrap trùng; KEEP evidence và test drift|

Đếm `wc -l` tệp tracked `.mjs/.ts/.tsx/.sol/.sql/.yml/.css/.sh/.py/.ps1` trong từng thư mục, không tính thư viện. 87 file scripts theo bộ lọc, trong đó 34 đường dẫn khớp `deploy|fund|boot|sepolia|sc10` (gồm helper). 30 file cấu hình `.toml/.yml/.yaml/*config*.json/*.env.example` ngoài lib/docs/tests/fixtures; thêm 2 action YAML, không thêm cấu hình runtime. Rollback theo commit từng nhóm: gỡ phần CI trước CLI nếu cần, không xóa evidence. Thay đổi helper đòi đánh giá lại pin, không tiếp tục bằng identity khác.
