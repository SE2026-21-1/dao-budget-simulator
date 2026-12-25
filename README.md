# DAO Budget Simulator

Mô phỏng quản lý ngân sách DAO: proposal → vote → queue → timelock → chi BUD.
Chỉ dùng local và testnet Sepolia, không dùng tiền thật.

Trạng thái 26/12/2026: hệ thống đang chạy trên Sepolia (`11155111`), hai ca demo đã nghiệm thu.

| Thành phần | Địa chỉ |
|---|---|
| Giao diện | <https://dao-budget-simulator.xyz> (bản xem trước: <https://fe-preview.dao-budget-simulator.xyz>) |
| API chỉ đọc | <https://api.dao-budget-simulator.xyz/api/health> |
| TC01 | Executed, 700 For, chi 1.000 BUD: [giao dịch chi](https://sepolia.etherscan.io/tx/0xe73f7e07017c09f91acecd805052896ad5184029668f6936adc5f3273207ce8e) |
| TC02 | Defeated, 100 For, không đủ quorum, không chi |

- [Kết quả nghiệm thu theo 49 yêu cầu](docs/test-plan.md#nghiệm-thu-hiện-hành--26122026)
- [Báo cáo TV4: kiến trúc, vận hành, bảo vệ](docs/report/tv4-qa-devops.md) và [hướng dẫn OpenStack](docs/cicd.md)
- [Readiness TV2](https://github.com/SE2026-21-1/dao-budget-simulator/pull/89), [báo cáo TV1](docs/report/tv1-smart-contracts.md), [báo cáo TV3](docs/report/tv3-frontend.md)

## Chạy trên máy mới

Cần Linux x64, Git, Node.js 24.15.0, Python 3 và Foundry 1.8.5. Cần thêm Docker cho test PostgreSQL, Google Chrome cho bài chạy trình duyệt. Không cần ví, khóa hay RPC ngoài.

```bash
git clone --branch Dev https://github.com/SE2026-21-1/dao-budget-simulator.git
cd dao-budget-simulator
git submodule update --init --recursive
npm ci && npm ci --prefix frontend
forge build
```

**Xem giao diện với dữ liệu mẫu**, không cần chain hay database:

```bash
npm run dev --prefix frontend -- --host 127.0.0.1
```

**Chạy đủ hệ thống local**: Anvil, deploy và seed, PostgreSQL 18.4, indexer, API, giao diện:

```bash
npm install --prefix /tmp/dao-tools --no-package-lock playwright@1.56.1 @embedded-postgres/linux-x64@18.4.0-beta.17
export PG_BIN=/tmp/dao-tools/node_modules/@embedded-postgres/linux-x64/native/bin
export QA07_PLAYWRIGHT_MODULE=/tmp/dao-tools/node_modules/playwright/index.mjs
node --import tsx scripts/check_qa07_e2e.mjs --postgres-bin "$PG_BIN" --output /tmp/dao-local-1 --serve
```

Lệnh in `QA07_SERVE_READY` kèm địa chỉ giao diện và API; Ctrl-C để dừng và dọn. Bỏ `--serve` thì trình duyệt tự chạy cả vòng đời proposal rồi thoát. Mỗi lần dùng một thư mục `--output` mới.

**Kiểm chứng toàn bộ từ clone sạch** (QA10, 28 bước, khoảng 5 phút trên máy 4 CPU; bản này cũng tự chạy cho mọi PR không chỉ sửa tài liệu):

```bash
bash scripts/qa10_clean_clone.sh /tmp/dao-qa10-1   # thêm SHA ở cuối để kiểm một commit cụ thể
```

[Kết quả trên máy sạch](docs/evidence/qa10-clean-clone-20261226/README.md): 28/28 bước đạt.

Khi lỗi:

- `forge build` không thấy thư viện: chạy lại `git submodule update --init --recursive`.
- Lần build đầu cần mạng để tải compiler Solidity 0.8.37.
- Lỗi quyền Docker: thêm người dùng vào nhóm `docker`, hoặc bỏ các bài PostgreSQL dùng Docker; bài E2E dùng PostgreSQL riêng, không cần Docker.
- Chrome ở chỗ khác `/usr/bin/google-chrome`: đặt `QA07_CHROME_BIN`.

## Sepolia — deployment và nghiệm thu ứng dụng

TV4 đã hoàn tất 6/6 funding và 17/17 `DEPLOYED_K2` trên chain `11155111`.
[TV2 xác nhận recovery và ghi nhận ngoại lệ](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8072030174).
Không chạy lại deployment. Backend và frontend dùng chung [manifest chính thức](docs/evidence/sc10-sepolia-17of17-20261225/manifest.json),
SHA-256 `32983c4b6d42c07252d3b5c6af57e2a8cb5a5c4a9a8bd7c34fb33aa82f903248`.
Phân biệt nguồn journal `86a0a5df`, nguồn audit `b5df5ae6`, exporter `08652202`
và SHA ứng dụng. Không dùng pin `e17ef61` của quy trình cũ cho manifest này.

`VITE_DEPLOYMENT_ID` là tên `target.deploymentName` từ BE06
(`be06-11010f2f6806b85d4f761513`), không phải ID số trong PostgreSQL.

### Phạm vi lịch sử của các quyết định SC10

[Sepolia preparation](docs/sepolia-deployment.md) không cấp quyền ví/ký/gửi.
[SC10 architecture / yêu cầu R2](docs/sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2) tách Contract
Release Readiness (A), actual Sepolia Verification (B), End-to-End Acceptance (C)
và QA08. Read-only plan/coordinator và exporter/BE06 không là executor mới:
[nhóm đã chốt yêu cầu R2](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7774090517),
trong đó transaction-scoped policy vẫn **PROPOSED / NOT_EXECUTABLE**.
[Canonical governance record](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885)
đã ghi nhận TV4 D3/D4 decision authority, ACCEPT Decision-v1 exact
`2071073d677f06711879ce3ed28a5f7ec4c1d37f` và đủ individual dispositions.
Current nine-wallet management, own-generated-evidence duty và project residual-risk
decision authority của TV4 đã ACK; không hỏi lại. Historical-record custody/coverage
vẫn UNKNOWN; risk authority không là ACCEPT từng exposure, và Decision-v1 không
tự adopt PR100. Xem [quyết định PR100-R2-20261214](docs/sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
và governing/assurance registry §6/§10; yêu cầu bổ sung PR100 vẫn
FEASIBILITY_NOT_DEMONSTRATED, không là kết luận
DAO/Sepolia bất khả thi.
Các giới hạn F97, D4, TIMING_NO_GO và TTL720 của luồng cũ không mô tả
deployment Foundry trên đây. Nghiệm thu ứng dụng và phát hành là hai bước riêng.

## Trạng thái các task TV1

**SC01–SC10 đã hoàn thành phần kỹ thuật.** Nhóm còn chốt bản phát hành ở [#44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44) và [#52](https://github.com/SE2026-21-1/dao-budget-simulator/pull/52).
SC01 đã [nghiệm thu chính thức tại PR3](https://github.com/SE2026-21-1/dao-budget-simulator/pull/3#issuecomment-7430660011);
xem [source, evidence và giới hạn nghiệm thu](docs/sc01-validation.md).

Cập nhật SC09 ngày 28/11/2026 trên reviewed Dev `f15f19252957d9ca37b424facdbb13afc8da0b05`:
[tài liệu contract](docs/contracts.md), [review dữ liệu same-H/ledger](docs/reviews/sc09-backend-data-review.md),
[phần báo cáo TV1](docs/report/tv1-smart-contracts.md), [8 slide kỹ thuật](docs/slides/tv1-smart-contracts.md).
Các mục evidence có ngày/SHA cũ bên dưới là lịch sử, không là current task disposition.

| Task | Trạng thái |
|---|---|
| SC01 — Nền tảng và chuẩn tích hợp | COMPLETED; [nghiệm thu TV1](https://github.com/SE2026-21-1/dao-budget-simulator/pull/3#issuecomment-7430660011), [source/evidence/limitations](docs/sc01-validation.md) |
| SC02 — Token và voting power | COMPLETED; đã tích hợp qua PR #10, có unit test và review TV4 |
| SC03 — Treasury và chống chi lặp | COMPLETED; đã tích hợp qua PR #11, review độc lập TV4 được ghi riêng |
| SC04 — Governor và giới hạn proposal | COMPLETED; đã merge `f57fcfd` qua PR #13, có unit/security tests |
| SC05 — Timelock và quyền sau deploy | COMPLETED phạm vi thiết kế/local handoff; final-role integration/audit đã có, không thay actual deployment/testnet acceptance |
| SC06 — ABI và dữ liệu tích hợp | COMPLETED; [Issue #43](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43) closed, giữ scoped ABI/config/encoding và consumer acceptance |
| SC07 — Hoàn thiện unit test và test biên | COMPLETED phạm vi test/mapping TV1; không đóng toàn QA04/QA05 |
| SC08 — Tích hợp local | COMPLETED phạm vi local integration đã accepted; không thay current-release/Sepolia E2E hoặc full MetaMask governance campaign |
| SC09 — Review dữ liệu và tài liệu contract | COMPLETED phạm vi documentation/data review; [TV4 approval PR66](https://github.com/SE2026-21-1/dao-budget-simulator/pull/66#pullrequestreview-6101123940) |
| SC10 — Testnet và bàn giao | Đã deploy, audit, xuất manifest; [TC01 Executed và TC02 Defeated](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8076535084); [BE06 sau demo khớp, 0 sai lệch](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8077835865) |

## Môi trường Foundry — TV4 Operation

Cấu hình, thư viện và dữ liệu tích hợp SC01 được đồng bộ từ nhánh `feature/tv1-sc01`,
commit `9a406fedfbac6c54237712a536b0700fdad9bb73`. Interface `ITreasury`, ABI chia sẻ,
fixture tổng hợp và script kiểm tra fixture được giữ làm chuẩn tích hợp.
Test selector TV1 đã được thay bằng bộ kiểm tra tương thích ABI dành cho TV4.
GOV/BUD/Treasury đã tích hợp từ `Dev` tại `1f40748`; BudgetGovernor từ `f57fcfd`; SC05 từ `21e53e1`. TimelockController dùng dependency OpenZeppelin đã khóa; deployment/testnet acceptance là gate riêng.

| Thành phần | Phiên bản |
| --- | --- |
| Foundry (`forge`, `cast`, `anvil`) | 1.8.5 |
| Solidity | 0.8.37 |
| OpenZeppelin Contracts | 5.4.0 |
| forge-std | 1.17.0 |
| EVM local | osaka |
| Optimizer | bật, 200 runs |

Dependency được khóa bằng Git submodule và `foundry.lock`. Cài Foundry 1.8.5
theo [hướng dẫn Foundry](https://getfoundry.sh/introduction/installation), rồi chạy:

```bash
git clone --branch Dev https://github.com/SE2026-21-1/dao-budget-simulator.git
cd dao-budget-simulator
git submodule update --init --recursive
forge --version
cast --version
anvil --version
forge build
forge test -vv
python3 scripts/check.py
forge fmt --check
```

Lần build đầu có mã Solidity cần mạng để tải compiler 0.8.37 nếu chưa có.
Foundry tìm contract trong `contracts/`, test trong `tests/` và thư viện trong
`lib/`. Remapping `forge-std/` và `@openzeppelin/contracts/` đã có trong
`foundry.toml`. Script kiểm tra ABI/fixture cần Python 3, không cần package bổ sung.
Bộ test `tests/unit/OperationAbiCompatibility.t.sol` gồm:

- `testFuzzDisbursementPayloadMatchesClientAbi`: đối chiếu calldata do interface
  tạo với ABI công khai cho requestId, địa chỉ nhận và số lượng được fuzz.
- `testBudgetDisbursedTopicMatchesIndexerAbi`: cố định topic0 của sự kiện
  `BudgetDisbursed` để phát hiện thay đổi làm mất tương thích với indexer.

Script Python đối chiếu ABI compiler, calldata, descriptionHash và proposalId.
Fixture là dữ liệu tổng hợp, không phải receipt on-chain. Các kiểm tra này chưa
chứng minh phân quyền Treasury, chống giải ngân lặp hay luồng DAO end-to-end.

Cấu hình `osaka` chỉ được xác minh bằng thực thi EVM local; cần kiểm tra hỗ trợ
của testnet trước khi deploy. Không commit private key hoặc RPC secret:
`.env`, `.env.*`, `out/`, `cache/` và `broadcast/` được bỏ qua; `.env.example`
được phép đưa vào Git.

## Kiểm tra tự động — TV4

Sau khi cài dependency, chạy các kiểm tra Foundry như job contracts:

```bash
FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 bash scripts/ci.sh
```

Job contracts dùng Foundry 1.8.5, Python 3.12, Node 24.15.0 và profile `ci`
(256 fuzz runs, 100 invariant runs × 50 thao tác, seed `0x20261021`), smoke Treasury
và governance thật qua PostgreSQL 18.4 cô lập, rollback/restart/raw replay cùng H.
Các job khác kiểm BE01–BE08 trên PostgreSQL 18.4, test, lint và build frontend,
build container và chạy thử Compose. E2E trình duyệt nằm ở `qa10-clean-clone.yml`.
Artifact giữ 14 ngày.

Workflow chạy khi push vào `main`, `Dev`, `feature/**` hoặc mở/cập nhật PR.
Lần đầu cần mạng để tải công cụ, compiler, dependency và image PostgreSQL.
Không cần RPC ngoài hoặc private key; Docker local cần quyền daemon hợp lệ.

CI (`ci.yml`, `be08.yml`) dùng helper chung
`.github/actions/install-foundry`, giữ Foundry **1.8.5**. Khi upstream installer
lỗi (như [BE08 run 44259413059](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44259413059)
HTTP403 tại `foundryup/releases/latest/download` trước khi chạy test), helper thử
tối đa ba lần rồi dùng image Foundry chính thức khóa digest. Fallback dùng bundle
public có chữ ký được lưu tại `.github/actions/install-foundry/foundry-1.8.5.intoto.jsonl`, xác minh đúng repo
`foundry-rs/foundry` và workflow `docker-publish.yml` trước khi trích binary.
GHCR public được đọc anonymous bằng Docker config riêng của bước fallback;
không `docker login`, không thêm PAT, `packages` hay `attestations` permissions.
Cả `forge`, `cast`, `anvil` phải có dòng đầu chính xác `Version: 1.8.5`
(có tên tool ở trước); `1.8.50` và nightly bị từ chối.
Workflow riêng `verify-foundry-fallback.yml` dùng `force-fallback: 'true'`,
bỏ qua release installer mà không phá môi trường runner, rồi chạy attestation,
extraction, kiểm phiên bản và toàn bộ `scripts/ci.sh` không sửa gate.
Job chỉ có `contents: read`, upload attestation/versions/contract log để kiểm
chứng; chưa coi việc thêm workflow là bằng chứng đã chạy CI thành công.
Fallback cần Docker và GitHub CLI trên runner; xác minh lỗi thì dừng.
Không bỏ pin/attestation, tăng quyền hay rerun mù để che lỗi; kiểm log cài đặt
trước, chỉ coi acceptance đạt khi các bước test thật đã chạy.
Bundle lấy từ endpoint attestation chính thức cho digest được pin; mỗi lần chạy
vẫn kiểm chữ ký, subject digest và signer workflow, không tin file chỉ vì nằm trong Git.
Không tải bundle qua API anonymous lúc cài đặt, tránh HTTP403 đã ghi nhận tại
[run 44673582838](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44673582838).
Khi đổi digest phải cập nhật bundle chính thức và kiểm forced-fallback CI tương ứng.

Các lệnh `npm run test:be02`, `npm run test:be03`, `npm run test:be06` dùng
`node --import tsx --test`, như BE04/BE07/BE08, thay vì IPC server của CLI
`tsx --test`. Chúng chạy được khi Unix sockets bị hạn chế nhưng TCP loopback
vẫn được phép; giữ nguyên test files, assertions và dependency
([#47](https://github.com/SE2026-21-1/dao-budget-simulator/issues/47)).

[CI bản triển khai `7a0ab33`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39539691342)
đã chạy thành công cả ba job; [metadata và log SQL](docs/evidence/tv4-ci-7a0ab33.json).
Đây không chứng minh Governor/Timelock, checkpoint/reorg/rebuild, HTTP API,
UI wallet/E2E hay NFR07 toàn hệ thống. Xem [checklist TV4](docs/tv4-checklist.md).

Các workflow trong `.github/workflows/`: `ci.yml` (contracts, backend, frontend, container và BE08),
`qa10-clean-clone.yml` (clone sạch và E2E trình duyệt), `verify-foundry-fallback.yml`, `verify-release.yml`.

## Container CI và xác minh release

[Hướng dẫn CI và GHCR](docs/cicd.md) mô tả phạm vi container còn dùng.
`deploy/compose.yml` là cấu hình chung được `deploy/compose.smoke.yml` kế thừa
để kiểm thử Anvil/PostgreSQL/API/indexer/frontend cô lập trên runner.
Workflow `verify-release.yml` chỉ xác minh release; không kết nối hoặc deploy server.
CI chỉ phát hành image GHCR sau khi toàn bộ gate trên `Dev` thành công.
GHCR, Compose CI và Sepolia (#20) được theo dõi độc lập; không coi CI là nghiệm thu
server, testnet hoặc release cuối.

[Đồng bộ PR60 với Dev896f93e](docs/evidence/tv4-20261124-pr60-dev-sync.md):
giữ ba test migration/manifest cùng release tests; source nghiệm thu mới và lịch sử
được tách theo SHA. Merge PR60 vào Dev vẫn chờ peer review và CI bản tích hợp.

## Unit test SC02

Sau khi cài dependency và toolchain ở trên, chạy riêng từng token:

```bash
forge test --match-path 'tests/unit/GovernanceToken.t.sol' -vv
forge test --match-path 'tests/unit/BudgetToken.t.sol' -vv
```

Hoặc chạy cả hai token, rồi toàn bộ test để kiểm tra cùng SC01:

```bash
forge test --match-path 'tests/unit/*Token.t.sol' -vv
forge test
```

Test GOV kiểm tra nguồn cung/phân bổ, decimals, delegation, timestamp clock và
checkpoint lịch sử. Test BUD kiểm tra nguồn cung, phân bổ demo, chuyển không phí,
approve/transferFrom và allowance. Có test âm và fuzz test cho hai token.
Constructor và trình tự phân bổ cho TV4 được mô tả trong
[tài liệu SC02](docs/sc02-tokens.md).

## Unit test SC03

```bash
forge build
forge test --match-path 'tests/unit/Treasury.t.sol' -vv
forge test -vv
python3 scripts/check.py
```

Treasury dùng AccessControl và SafeERC20; nạp bằng transfer BUD, kiểm tra số dư khi chi,
chặn requestId đã thanh toán và cho retry sau lần thất bại. Test dùng địa chỉ Timelock giả lập,
chưa chứng minh luồng Governor → Timelock → Treasury. Xem [hướng dẫn SC03](docs/sc03-treasury.md).

### Smoke độc lập TV4 và invariant Treasury-only

Cần Node 24.15.0; chạy sau build ở trên:

```bash
npm ci
node --import tsx scripts/smoke_treasury.mjs --output /tmp/sc03-local-smoke.json
FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 forge test --match-path tests/invariant/TreasuryAccounting.t.sol -vv
```

Smoke sở hữu Anvil loopback tạm, tự dừng; không nhận RPC URL/private key.
Kiểm phân quyền, chi trùng, thiếu tiền/retry và 7 Transfer/3 BudgetDisbursed
thật qua BE02. Spender EOA là thiết lập thử nghiệm, không phải Timelock.
Invariant dùng oracle lịch sử độc lập; không thay INV01–INV04 governance.
Xem [review SC03](docs/sc03-review.md) và [kết quả local](docs/evidence/tv4-local-verification-20261021.json).

## Unit test SC04

```bash
forge build
forge test --match-path 'tests/unit/BudgetGovernor.t.sol' -vv
forge test -vv
python3 scripts/check.py
```

BudgetGovernor chỉ nhận một lời gọi Treasury.disburse chuẩn ABI, dùng GOV timestamp checkpoint,
threshold 50 GOV và quorum 20%. Xem [SC04 — Governor](docs/sc04-governor.md).
Test có Timelock thật làm fixture; production roles/deploy/check-roles thuộc SC05 và TV4.

## SC05 — Timelock và quyền sau bootstrap

```bash
forge build
forge test --match-path 'tests/integration/TimelockGovernance.t.sol' -vv
FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261023 forge test -vv
python3 scripts/check.py
```

[Hướng dẫn SC05](docs/sc05-timelock-roles.md) chốt minDelay 120 giây, role matrix,
trình tự grant/revoke/renounce và audit lịch sử role. Fixture dùng năm contract thật,
bỏ mọi quyền bootstrap trước khi nạp BUD; kiểm tra queue/execute qua ví không có GOV,
biên ETA, retry thiếu quỹ và chi trùng requestId. ABI [TimelockController](shared/abi/TimelockController.json)
sinh từ compiler. Deploy/check-roles local đã có của TV4 giữ nguyên; kiểm chứng bằng Foundry
không thay audit deployment/testnet hoặc UI/API E2E.

## Deploy, audit role và demo governance local — TV4

Cần Foundry 1.8.5, Node 24.15.0 và `npm ci`; build bằng cấu hình đã khóa.
Để giữ chain chạy cho TV2/TV3, mở terminal riêng:

```bash
anvil --host 127.0.0.1 --chain-id 31337 --hardfork osaka --silent
```

Trên **Anvil mới, rỗng, không fork**, chạy:

```bash
forge build
node scripts/deploy_local.mjs --rpc http://127.0.0.1:8545 --output /tmp/dao-local-manifest.json
node scripts/check_roles.mjs --rpc http://127.0.0.1:8545 --manifest /tmp/dao-local-manifest.json
```

Script chỉ nhận RPC deploy numeric loopback, không nhận key, từ chối chain có
giao dịch và không ghi đè manifest. Deploy GOV/BUD/Treasury/Timelock/Governor
thật; bỏ admin bootstrap, audit role **trước** funding10.000 BUD, rồi delegate
400/300/200/100 GOV và mine checkpoint quá khứ. Funding wallet còn10.000 BUD.
Manifest chứa receipt, từng deployment block, hash source/compiler/ABI, commit,
scanFromBlock và chính sách K=2. K chỉ là cấu hình bàn giao, BE02 chưa tự thực thi
confirmations/checkpoint. Checker read-only cùng H, đối chiếu creation/runtime,
constructor/token links/config và toàn bộ lịch sử role với `hasRole`; exit khác0
khi sai. Manifest ràng buộc đúng source commit/build; audit lại bản cũ phải dùng
đúng checkout ghi trong manifest. Địa chỉ local không dùng làm cấu hình testnet.

Xuất bundle bàn giao từ chain **còn chạy**; thư mục đích phải chưa tồn tại:

```bash
node scripts/export_local_handoff.mjs --rpc http://127.0.0.1:8545 \
  --manifest /tmp/dao-local-manifest.json --output /tmp/dao-local-handoff
```

Bundle có manifest, role audit cùng H, ABI compiler đầy đủ cho năm contract,
`handoff.json` và `be02-contracts.json` cho bốn role BE02 hiện hỗ trợ.
Exporter read-only, kiểm source/build/roles trước xuất, không ghi đè thư mục cũ.
TV2 tạo deployment metadata trong DB đã migration rồi dùng `deployment_id`
thực được SQL trả về; bundle không bịa ID. GOV ABI được bàn giao nhưng BE02 chưa
decode GOV. Numeric loopback chỉ dùng cùng máy; thành viên máy khác tự deploy
và tạo bundle mới. Không mở RPC chứa tài khoản Anvil unlocked ra Internet.

Smoke tự sở hữu Anvil loopback tạm, không tác động chain đang chạy:

```bash
node --import tsx scripts/smoke_governance.mjs --output /tmp/sc04-local-smoke.json
FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 forge test --match-path tests/invariant/GovernanceInvariant.t.sol -vv
forge test --match-path tests/attacks/GovernanceAttacks.t.sol -vvvv
```

Smoke có nhánh F0 chi đúng1.000 BUD, lưu receipt riêng rồi revert nhánh đó trước
campaign attack; không trộn receipt đã revert vào ledger canonical cuối. Campaign
chính kiểm snapshot/deadline/ETA, final roles, quorum/cancel/payload, chi7.000,
thiếu tiền cho6.000, nạp3.000/retry cùng operation và hai proposal trùng request.
BE02 `HttpRpc/readBatch` đọc thật Governor/Timelock/Treasury/BUD; GOV giữ raw receipt,
registry BE02 chưa hỗ trợ GOV. Không có DB projection/API/UI hoặc reorg trong smoke.
Xem [bằng chứng và review SC04](docs/sc04-governor.md) và [matrix nghiệm thu](docs/test-plan.md).

### Governance → PostgreSQL, restart và raw replay

Sau `npm ci` và `forge build`, với Docker daemon có quyền hợp lệ:

```bash
bash scripts/check_governance_database.sh --output /tmp/sc04-storage-smoke.json
```

Runner sở hữu Anvil tạm, container PostgreSQL 18.4 và hai database mới; không dùng
`DATABASE_URL`/`RPC_URL` đang có, dọn container/volume khi kết thúc. Kiểm actual
HttpRpc/scanner/CLI/storage, header và raw/payload đầy đủ, ledger SQL khớp chain
cùng H; cố ý lỗi SQL giữa batch phải rollback; chạy lại qua process mới không trùng;
replay sang DB thứ hai cho cùng semantic digest. Unknown init/role topics giữ raw
và CLI trả 2 đúng hợp đồng, không che thành exit 0.

[Kết quả ngày 22/10](docs/evidence/tv4-20261022/governance-storage.json):
108 header, 61 raw log, 45 decoded, 16 unknown, 0 decode error.
Local dùng native PostgreSQL 18.4 cô lập; chưa chứng minh Docker runner mới chạy
trên máy này hoặc GitHub. Raw replay không thay projection/state rebuild FR15,
checkpoint/resume, K-confirmations, reorg hoặc UI/API E2E.

## Frontend tích hợp — TV3 và nghiệm thu TV4

Tài liệu nghiệm thu và bảo vệ TV3: [báo cáo kỹ thuật](docs/report/tv3-frontend.md),
[slide](docs/slides/tv3-frontend.md), [kịch bản demo local/Sepolia](docs/demo/tv3-frontend-demo.md)
và [câu hỏi bảo vệ](docs/report/tv3-defense-qa.md).

Cấu hình API, ví và các route ở [frontend README](frontend/README.md);
luồng E2E ở [QA07](docs/qa07-e2e.md).

Cần Node **24.15.0**. Dữ liệu lấy trực tiếp từ `fixtures/api/` của BE01, không
giữ bản sao JSON trong frontend và không gọi API giả:

```bash
npm ci --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
npm run dev --prefix frontend -- --host 127.0.0.1
# Hoặc xem bản production sau build:
npm run preview --prefix frontend -- --host 127.0.0.1
```

Không cấu hình API thì giao diện dùng dữ liệu mẫu chỉ đọc: 45 proposal, phân trang 20/20/5.
Có cấu hình live thì kết nối ví, tạo proposal, vote, queue, execute và cancel theo điều kiện
của contract; API lỗi thì báo lỗi, không quay về dữ liệu mẫu. Trong dev, `/proposals?fixture=error`
dùng để kiểm lỗi và nút thử lại. Root `npm run build` chỉ build indexer.

Bằng chứng lịch sử: [Browser evidence](docs/evidence/tv4-20261022/frontend-browser.json) ghi 11
scenario Chromium thật, bốn màn hình ở 390px/1366px, bàn phím, precision,
loading/error/retry và not-found; không thay nghiệm thu TC13 ví/giao dịch.
Xem [hướng dẫn frontend](frontend/README.md) và [checklist TV4](docs/tv4-checklist.md).


## Tài liệu và chuẩn tích hợp

- [Yêu cầu nhóm](docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md)
- [Phân công TV1](docs/requirements/TV1_Cong_viec_Smart_Contracts.md)
- [Giao tiếp contract và quyết định chờ review](docs/contracts.md)
- [SC02 — Token, constructor và phân bổ cho TV4](docs/sc02-tokens.md)
- [SC03 — Treasury, quyền và bàn giao TV4](docs/sc03-treasury.md)
- [SC04 — Governor, proposal và voting](docs/sc04-governor.md)
- [SC05 — Timelock và role bàn giao TV4](docs/sc05-timelock-roles.md)
- [ABI TimelockController](shared/abi/TimelockController.json)
- [ABI BudgetGovernor](shared/abi/BudgetGovernor.json)
- [ABI Treasury triển khai](shared/abi/Treasury.json)
- [ABI interface Treasury](shared/abi/ITreasury.json)
- [Fixture tổng hợp SC01](fixtures/sc01/disbursement-v1.json)
- [Phân công TV4](docs/TV4_Cong_viec_Testing_Deployment.md)
- [Test matrix và trạng thái nghiệm thu](docs/test-plan.md)
- [SC10 architecture — draft A/B/C, dependency matrix và runbook](docs/sc10-deployment-architecture.md)
- [Review token SC02 và smoke local](docs/sc02-review.md)
- [Review SC03 độc lập, invariant và receipt smoke](docs/sc03-review.md)
- [Tổng kết công việc TV4 và tác dụng](docs/tv4-work-summary.md)

Fixture SC01 không phải receipt hoặc bằng chứng deployment. Receipt/log thật thuộc SC06.
TV1 phụ trách contract/unit test; TV2 indexer/API; TV3 dashboard/ví;
TV4 deploy/seed/check-roles, CI và attack/invariant/E2E. Mỗi PR cần người khác review.
Không đưa private key hoặc RPC secret vào fixture, tài liệu hay Git.

## BE01 — database, API dự kiến và dữ liệu mẫu

TV3 có thể dùng [fixture API tổng hợp](fixtures/api/README.md) để dựng giao diện
trước khi có API server. Đọc [đặc tả API](docs/api.md),
[thiết kế PostgreSQL](docs/database.md) và [checklist bàn giao](docs/be01-checklist.md).
BE01 chưa triển khai indexer, HTTP server hoặc xử lý reorg thực tế.

Kiểm tra fixture với Node.js (CI pin 24.15.0; chỉ dùng thư viện chuẩn):

```powershell
node scripts/check_be01.mjs
```

Checker đọc trực tiếp JSON và tự chạy regression cho logIndex toàn block,
snapshot theo timestamp block tạo và thứ tự phát log. Metadata offline nằm ở
`fixtures/api/simulation.json`; vẫn có 45 proposal, trang 20/20/5. Dữ liệu mới
dùng revision `fixture-v2`; bỏ cursor v1. Hướng dẫn kiểm tra sinh lại xác định
và các giới hạn đối chiếu hash nằm trong README fixture.

Trên Linux/macOS có Docker, chạy cùng runner SQL với CI:

```bash
bash scripts/check_be01_database.sh
```

Runner tạo container PostgreSQL 18.4 mới, không có mạng hoặc port công khai,
mount SQL read-only, chạy migration rồi constraints với `ON_ERROR_STOP`,
và xóa đúng container/anonymous volume do nó tạo kể cả khi kiểm tra lỗi.
Log in ra terminal (CI lưu artifact). Cần quyền truy cập Docker daemon;
không đổi permission socket hoặc dùng database đang chạy để vượt lỗi môi trường.

Kiểm tra migration và ràng buộc bằng cụm PostgreSQL tạm độc lập trên Windows:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check_be01_database.ps1 -PostgresBin "C:\Program Files\PostgreSQL\18\bin"
```

Script tạo cụm mới trong thư mục tạm, tự dừng sau kiểm tra và giữ log để xem lại;
không kết nối hoặc xóa database đang có. Cách chạy SQL trên hệ điều hành khác
nằm trong tài liệu database. Schema và API vẫn chờ nhóm review.

## BE02 — RPC log reader và decoder

BE02 được tích hợp từ `4c568d6`; [PR #12](https://github.com/SE2026-21-1/dao-budget-simulator/pull/12)
được mở để TV2/TV1 review bàn giao. CLI quét dải block hữu hạn, decode 12 event
và ghi header/raw log trong transaction PostgreSQL. Chưa có projection,
HTTP API, checkpoint, K confirmations, resume/reorg rollback hoặc rebuild.
Suite BE02 dùng synthetic RPC; smoke SC03 bổ sung decode receipt Treasury/BUD
local thật, không phải nghiệm thu SC06/full DAO hoặc chain→DB→API.

Cần Node.js 24 và PostgreSQL (đã kiểm thử với 18.4):

```powershell
npm ci
npm run build
npm run typecheck
npm run test:be02
npm run test:be02:db
node scripts/check_be01.mjs
```

Test database tự tạo và dừng một cluster tạm độc lập. Nếu binaries PostgreSQL
khác vị trí mặc định, chạy:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check_be02_database.ps1 -PostgresBin "C:\Program Files\PostgreSQL\18\bin"
```

Trên Linux/macOS có Docker:

```bash
npm run test:be02:db:linux
```

Runner tạo container PostgreSQL 18.4 mới, cổng host ngẫu nhiên chỉ bind
`127.0.0.1`, không dùng `DATABASE_URL` của người gọi; host chạy test CLI/RPC
và tự xóa container/anonymous volume. Đã chạy thật trên CI; không dùng
database đang có hoặc đổi quyền socket để vượt lỗi môi trường.

Để quét RPC, chuẩn bị database đã migrate cùng metadata deployment khớp cấu hình
theo [hướng dẫn indexer](docs/indexer.md), rồi chạy:

```powershell
$env:RPC_URL = 'http://127.0.0.1:8545'
$env:DATABASE_URL = 'postgresql://be02_demo@127.0.0.1:5432/be02_demo'
npm run indexer -- --config indexer/config/local.json
```

Tạo `local.json` từ [cấu hình mẫu](indexer/config/example.json), thay địa chỉ,
deployment block, ABI version và `deploymentId` bằng metadata đã xác minh.
Địa chỉ trong mẫu là synthetic. CLI không tự nạp `.env`, không tạo deployment;
exit code `2` báo raw log đã lưu nhưng có unknown topic/decode error.
Xem [checklist BE02](docs/be02-checklist.md) để biết kết quả và phần chờ SC06.

## BE03 — checkpoint, confirmations và resume

Luồng BE03 dùng `--sync`, lưu checkpoint raw theo chain/deployment và bộ nguồn
manifest; restart tự kiểm tra hash rồi tiếp tục H+1. `confirmations` là số nguyên
JSON, mặc định `2`: chỉ nhận H ≤ head−K. Cần chạy thêm migration
`database/migrations/002_be03.sql`; giữ nguyên migration BE01.

```powershell
npm run indexer -- --config indexer/config/local.json --sync
npm run test:be03
npm run test:be03:db
```

Chạy lại lệnh `--sync` để resume. Dải BE02 không có cờ vẫn là công cụ quét hữu
hạn; không dùng nó ghi vào deployment đã có checkpoint BE03. Đọc
[quy trình migrate/start/restart và phục hồi decode](docs/be03.md),
[checklist BE03](docs/be03-checklist.md) và
[bằng chứng tích hợp mới](docs/evidence/be03-integration-20261024/report.md).
Lịch sử BLOCKED giữ trong checklist. Tích hợp raw/checkpoint PASS tại H=32,
head=34; 16 topic quản trị bootstrap ngoài ABI subset vẫn unknown, nên CLI
trả exit 2 / DECODE_INCOMPLETE, không phải decodeComplete=true.

## BE04 — proposal và sổ dòng tiền

BE04 bổ sung projection proposal/vote/operation/transfer/disbursement, đối chiếu
contract tại cùng H và công bố một snapshot nhất quán. Chạy migration
`database/migrations/003_be04.sql` sau 001/002 rồi dùng:

```bash
npm run indexer -- --config indexer/config/local.json --sync-project
# Hoặc tạo lại projection từ raw checkpoint hiện có, không quét lại log:
npm run indexer -- --config indexer/config/local.json --project
npm run test:be04
npm run test:be04:db
# Cần forge build, Anvil và Docker; tự tạo chain/DB local mới:
mkdir -p reports
npm run test:be04:live
```

H/hash/revision của bảng truy vấn lấy từ `projection_checkpoints`, có thể thấp
hơn raw checkpoint khi đối soát chưa thành công. Chỉ BUD Transfer được tính
dòng tiền; BudgetDisbursed nối đúng khoản chi và proposal thực thi. Trạng thái
được cập nhật cả ở block trống, không cần event mới. RPC phải hỗ trợ historical
`eth_call` với EIP-1898 canonical block hash.

Xem [hướng dẫn BE04](docs/be04.md), [checklist](docs/be04-checklist.md),
[SQL truy vấn](database/queries/be04_read_model.sql) và
[evidence baseline](docs/evidence/be04-20261024/report.md). Hai lỗi P2 có
regression trước/sau và live runner chính thức 10/10 phase tại
[báo cáo sửa P2](docs/evidence/be04-p2-fix-20261024/report.md).
HTTP API thuộc BE05, rebuild/compare thuộc BE06, reorg rollback/retry thuộc
BE07 và benchmark thuộc BE08.

## BE05 — HTTP API đọc

API có sáu GET endpoint theo [đặc tả API](docs/api.md). Chạy migration
`database/migrations/004_be05_api.sql` sau 001–003, cấu hình `DATABASE_URL` tới
database BE03/BE04 và đặt secret HMAC ổn định:

```bash
npm ci
export API_CURSOR_SECRET="$(openssl rand -hex 32)"
npm run api
npm run typecheck
npm run build
npm run test:api:db
```

Mặc định server chỉ bind `127.0.0.1:3000`; có thể cấu hình `API_HOST`,
`API_PORT`, `API_SNAPSHOT_TTL_SECONDS` và `API_CORS_ORIGINS`. Snapshot immutable
được lưu riêng để cursor tiếp tục đọc đúng H sau khi BE04 tiến lên; GET đầu tạo
cache chỉ đọc trong các bảng `api_read_*`, không sửa raw/projection/business tables. H lịch sử
chỉ còn phục vụ trong TTL nếu đã được API lưu. API không gọi RPC/indexer/projector
và không gửi transaction. Test database dùng container PostgreSQL 18.4 mới,
port chỉ bind loopback; wrapper từ chối dùng `DATABASE_URL` hiện có. Xem
[hướng dẫn chạy, cursor và ví dụ curl](docs/api.md#7-chạy-api-be05).

## BE06 — rebuild và compare tại H

BE06 dựng database riêng từ verified manifest + RPC ở H cụ thể, rồi compare với
publication BE04 đúng cùng H/hash; target không được là database API đang chạy.
Xem [hướng dẫn vận hành, manifest mẫu và kiểm thử live](docs/be06.md) và
[bằng chứng nghiệm thu](docs/evidence/be06-20261024/summary.md). Reorg/retry tự
động thuộc BE07, benchmark thuộc BE08.

## BE07 recovery và worker

Xem [BE07](docs/be07.md) để áp dụng migration 005, chạy worker polling và nghiệm thu reorg/RPC trên PostgreSQL/Anvil local cô lập. Native acceptance: `npm run test:be07:native`.

## Triển khai trên OpenStack/Kolla-Ansible

**Đích triển khai duy nhất của frontend là VM `dao-demo-fe-01`.** GitHub Actions
test/build theo SHA; VM kéo artifact được duyệt, kiểm digest rồi Nginx phục vụ
qua Cloudflare Tunnel hiện có. `fe-preview.dao-budget-simulator.xyz` là staging;
`https://dao-budget-simulator.xyz/` là trang chính. Cả hai đã chạy live với Sepolia từ 25/12/2026.
Hai hostname cùng origin Nginx không phải hai môi trường phát hành độc lập.

Ở chế độ live, trình duyệt gọi thẳng `https://api.dao-budget-simulator.xyz`
qua tunnel backend tới VM `dao-demo-01` (Docker Compose: API, indexer,
PostgreSQL). Không proxy qua frontend. Anvil `31337` chỉ dùng cho phát triển,
kiểm thử local và diễn tập.

- [Quyết định kiến trúc, sơ đồ và hướng dẫn chuyển domain](docs/cicd.md).
- [Runbook frontend: policy, triển khai, smoke và rollback](deploy/frontend/README.md).
- [Tunnel API và CORS](docs/stable-api-tunnel.md) · [Checklist phát hành](docs/tv4-checklist.md).
- [Cloud Kolla-Ansible](infra/kolla/README.md) · [Terraform cho VM backend demo](infra/openstack/README.md).
- [Diễn tập Anvil, backup và restore](docs/openstack-anvil-demo.md) · [Pull CD API/indexer demo](deploy/anvil-demo/cd/README.md).

## What-if Budget Simulator (offline)

Trang `/what-if` dùng SDK TypeScript tại `simulator/` để thử thứ tự giải ngân,
requestId trùng, thiếu quỹ, top-up và retry bằng `bigint`. Import/export JSON,
presets và trace là dữ liệu giả định; không chứng minh giao dịch thật sẽ thành công.
Consumer hoạt động ngoại tuyến, không gọi RPC, kết nối ví, ký hay gửi giao dịch.
Pinned/live mode không nằm trong phạm vi tích hợp.

```sh
npm ci
npm run test:simulator
```

[Thiết kế, schema và giới hạn](docs/what-if-budget.md) ·
[Ví dụ có thể chạy](docs/what-if-budget-examples.md) ·
[Snapshot adapter SDK](docs/what-if-budget-snapshots.md) ·
[Kiểm chứng bổ sung](docs/what-if-budget-verification.md).
