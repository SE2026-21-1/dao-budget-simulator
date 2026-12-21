# SC10 · Plan A — phiếu triển khai Sepolia cho Option C

**HOLD — phiếu chuẩn bị, không phải manifest hay quyền cấp tiền, ký, gửi, deploy hoặc release.** [Hồ sơ `sc10-fresh-txr1-20261219-01`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7867318760): TV4 `dung0611` vận hành; TV1 `nvdungmim` chứng kiến. Đã hoàn tất ceremony. Không tạo lại ví. Dự toán ở §3 **không phải số tiền cần chuyển**.

Theo [ADR §12](sc10-deployment-architecture.md#12-option-c--selected-operator-route-not-live-authority-17-december), case `sc10-new-20261205t083534z` vẫn `UNKNOWN/HOLD`, `prefix=null`, `recoverability=UNCONFIRMED`. Giữ nguyên ví, tài sản, nghĩa vụ và ledger cũ. Không chuyển số dư, nối lịch sử hay dùng quyền cũ. `TIMING_NO_GO` thuộc đường legacy, không phải kết quả đo TX-r1.

[TX-r1 và A08-r2 Direct](sc10-authority-policy.md): 6 F + 17 B cần **23 quyết định riêng từng giao dịch**, không có grant chung. 7 D do người dùng xác nhận riêng. Việc duyệt policy hay source không kích hoạt vận hành. [Các chốt của TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7872338852) áp dụng trước khi dùng hồ sơ thật.

### Quyền và thứ tự phụ thuộc

| Mốc | Căn cứ, bằng chứng cần có trước khi qua mốc | Quyết định / đối chiếu |
|---|---|---|
| 1. Tạo offline | [OPEN không phải clearance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7864792711). [#106](sepolia-account-preparation.md): đúng SHA đã review, máy offline, hai thiết bị mã hóa độc lập, kênh phục hồi, TV1 tại TTY, quyền WALLET CEREMONY riêng cho liên kết hồ sơ ↔ UUID. Không đòi map hay allowance trước khi sinh ví. | TV4 owner, TV1 witness |
| 2. Công khai map | Đã đối chiếu 9/9 bản restore, hai ID và digest độc lập, loại trừ lịch sử, duplicate và CREATE. Duyệt riêng người nhận và phạm vi chia sẻ map/calldata, kể cả gửi đến RPC. | TV4 + TV1 |
| 3. Nhận vốn | §3: hai frame trên map được phép, route đã được chấp nhận, #109 mô phỏng 30 hàng, pin packet, nguồn/giá/cap/dự phòng và quyền nhận ETH riêng. Đây chưa phải quyền gửi sáu F. | TV4 owner + TV2 accounting, TV1 kiểm route |
| 4. Ký/gửi F | [TX-r1](sc10-authority-policy.md): bản cài, enrollment, clock, allowance đã kiểm, vốn ngoài K2, activation và quyền chi; từng hàng có proof, quote, approval, claim, journal gốc. | TV4 + nhóm duyệt activation, TV2 đối soát |
| 5. Deploy B | §2–4: F 6/6 K2, export khớp ledger gốc, quyền B riêng; lặp mốc 4 từng hàng B, kiểm dependency/code/role và K2 trước hàng sau. | TV4 + TV1 + TV2 |
| 6. Activate FE/BE | [Runbook](cicd.md): B 17/17 K2, role cuối, manifest + 5 ABI, strict BE06, rebuild DB mới, runtime cùng deployment/H/hash/revision, HTTPS và rollback đã thử, quyền cutover. | TV2 + TV3 + TV4, owner hạ tầng |
| 7. Nghiệm thu | [Yêu cầu gốc](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md): demo Sepolia thật với 7 xác nhận ví riêng, Executed một lần, Defeated không chi; QA và bàn giao bằng chứng, không thay bằng rehearsal. | TV1–TV4 / người nghiệm thu |

Gỡ điều kiện vòng trong checklist nháp #120, không giảm điều kiện activation.
Trong khi chuẩn bị máy có thể review source, kiểm route công khai và staging.
Sau mốc 2 có thể chạy simulation và chuẩn bị pin song song. Phép đo dùng
predecessor thật chỉ làm khi predecessor đã tồn tại hợp lệ; không cấp vốn,
ký hoặc tạo predecessor chỉ để lấy số đo.

## 1. Định danh trước triển khai

| Trường | Giá trị để đối chiếu |
|---|---|
| Mạng | Sepolia `11155111`, genesis `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9`, `https://ethereum-sepolia-rpc.publicnode.com`, K = 2 block con |
| `deploymentSource` | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, checkout sạch riêng; không thay bằng Dev, SHA helper hay PR |
| Build e17 | Node 24.15.0, ethers 6.17.0, Foundry (Forge/Cast/Anvil) 1.8.5, solc `0.8.37+commit.f401782d`, Osaka, optimizer 200, metadata IPFS; forge-std `f3dae6e6ee381f25eb6a246f7da9b85c91a68219`, OpenZeppelin 5.4.0 `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0` |
| Hồ sơ → `caseId` | [Đối chiếu độc lập và quyền đo PublicNode](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7881091923): `sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d`. Dùng đúng `caseId` và pin SHA-256 nguyên bytes `recovered/accounts.json` giữ riêng cho simulation, profile, plan, ledger và payload. Không truyền tên hồ sơ thay UUID, không thêm trường vào map. |
| Kiểm chứng đã có | [Lượt offline 17/12](evidence/tv4-option-c-local-20261217.json): app `3a6ffc8e653d160de042afb6d541899a9dfe2e48`, harness `781e366a4edd6017061a508ce65dc1218dcec673`; strict bundle → PostgreSQL 18.4, 5 role, compare equal H73, API/Chrome cùng snapshot, **0 proposal**. Không phải Sepolia, bản cài hay bằng chứng cho thay đổi #106. |
| Bindings vận hành **PENDING** | Hai campaign ID F/B; `helperSource`, `applicationReleaseSource`, SHA-256 [mã policy](../scripts/sc10_authority_policy.mjs) cho `operationalPolicySha256` của plan; revision Direct, digest wrapper/bản cài, enrollment và pin operator, route, clock, quote/allowance. SHA-256 map/basis/provenance/manifest mô phỏng/profile/plan/packet và lịch sử. Không tự duyệt pin từ HEAD hoặc dùng digest mã thay quyết định vận hành. |

## 2. Kiểm kê 30 giao dịch theo [profile](../scripts/sc10_case_profile.mjs)

Số hàng tính từ **1 trong từng stage**. [Packet TX-r1](../scripts/sc10_tx_packet.mjs) có `inventory` F1–6, B1–17 và `separateWalletActions` D1–7. `storageEnds` F 2/4/6, B 3/5/8/10/13/15/17 chỉ là biên lưu trữ sau khi xác nhận, không phải biên cấp quyền. `n(X)` là nonce ban đầu đã đối chiếu của X, `d=n(deployer)`. Đầu vào mỗi hàng: `id, stage, role, from, to, data, valueWei, nonce, gasEstimate, gasLimit` từ profile; `operationSha256` và hàng trước từ [plan](../scripts/sc10_deployment_coordinator.mjs). Chỉ FUNDING có `valueWei > 0`.

- **F1–6:** deployer, `d…d+5`, `data=0x`, chuyển ETH lần lượt cho A, B | C, D | funding, caller để trả gas; nguồn ETH ngoài vào deployer phải có chứng từ riêng, không phải F1. `recipient` và `outsider` không gửi.
- **B1–5:** deployer, `to=null`, CREATE đúng thứ tự dưới đây. Dùng địa chỉ của vai trò tương ứng, không dùng tên chuỗi làm đối số. Dự đoán từ sender + nonce; chỉ ghi địa chỉ thật khi khớp `receipt.contractAddress`.

| Hàng / nonce | Khóa manifest → constructor theo thứ tự ABI | `abiVersion` | CREATE dự đoán / thực / tx hash / receipt / block số + hash / K2 |
|---|---|---|---|
| B1 / d+6 | GOV → `GovernanceToken(A,B,C,D)` | `sc02-governance-token-v1` | PENDING |
| B2 / d+7 | BUD → `BudgetToken(funding)` | `oz-5.4.0-erc20` | PENDING |
| B3 / d+8 | Treasury → `Treasury(BUD,deployer)` | `sc01-itreasury-v1` | PENDING |
| B4 / d+9 | Timelock → `TimelockController(120,[],[],deployer)` | `oz-5.4.0-timelock` | PENDING |
| B5 / d+10 | Governor → `BudgetGovernor(GOV,Treasury,Timelock)` | `oz-5.4.0-governor` | PENDING |

**Đối chiếu B1–5 (TV1).** `profile.creates` phải trùng 5 địa chỉ `getCreateAddress({from: deployer, nonce: d+6+i})`, `i=0…4`, theo thứ tự trên và trùng biên bản ceremony. Không dùng địa chỉ của fork. [Provenance e17](evidence/sc10-new-case-adapter-20261205/artifact-provenance.json) chỉ là mốc build, SHA-256 file `db0807805ee4746bf040c55cc114788201f77937d7227b28b23b4d285b8bc773`. Mỗi `artifacts[role].path` trỏ tới `out/<Tên>.sol/<Tên>.json` trong checkout e17. Dùng ABI đầy đủ, không thay bằng interface rút gọn của UI. [Loader e17](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L95-L156) băm `JSON.stringify(abi)` và **chuỗi hex có `0x`** của `bytecode.object` và `deployedBytecode.object`, không phải bytes giải mã.

```bash
# Xem đủ 5 bộ digest tham chiếu; không dùng map, ngân sách hay receipt của hồ sơ cũ.
jq -r '.artifacts | to_entries[] | [.key, .value.path, .value.abiSha256,
  .value.creationBytecodeSha256, .value.runtimeBytecodeSha256] | @tsv' \
  docs/evidence/sc10-new-case-adapter-20261205/artifact-provenance.json
```

Initcode = creation bytecode nối ABI-encode đối số B1–5 (Timelock: `uint256,address[],address[],address`). So nguyên `data`, không chỉ prefix. Sau CREATE, kiểm code tại block chuẩn, lưu hash thô và hash sau chuẩn hóa **chỉ** `immutableReferences`. Kiểm getter riêng: Treasury → BUD, Governor → GOV/Treasury/Timelock, delay và clock. Hash runtime của artifact không thay cho hash code thật (**PENDING**).

- **B6–10:** deployer `d+11…d+15`; Treasury `grantRole` SPENDER_ROLE rồi DEFAULT_ADMIN_ROLE cho Timelock; Timelock `grantRole` PROPOSER_ROLE, EXECUTOR_ROLE, CANCELLER_ROLE lần lượt cho Governor. Audit e17 ở prefix 10, kiểm lại trước renounce; block B10 + 2 phải **nhỏ hơn** block B11.
- **B11–15:** deployer `d+16,d+17` gọi `renounceRole(DEFAULT_ADMIN_ROLE,deployer)` trên Treasury rồi Timelock. B11 đơn lẻ chưa là trạng thái cuối. Audit final sau B12. A, B, C lần lượt tự `GOV.delegate` tại `n(X)`.
- **B16–17:** D tự delegate tại `n(D)`; kiểm lại trước seed. `funding` tại `n(funding)` gọi `BUD.transfer(Treasury,10000 × 10^18)`. Audit cuối: **PENDING**. Treasury chỉ Timelock giữ admin/spender; Timelock tự quản trị, chỉ Governor giữ proposer/executor/canceller. Không executor mở tại địa chỉ 0, không quyền dư của deployer, không operation bootstrap. Đối chiếu lịch sử grant/revoke, role admin, `hasRole`, liên kết, clock và số dư ở H xác nhận lẫn tip.
- **D1–5 (DEMO, quyền riêng):** A propose rồi A và B vote For; caller queue rồi execute trên Governor. Nonce A `n(A)+1,+2`, B `n(B)+1`, caller `n(caller),n(caller)+1`. **D6–7:** D propose khác rồi vote For tại `n(D)+1,+2`. Không tính cuộc gọi nội bộ Timelock/Treasury là giao dịch mới.

**Kết quả cần đối chiếu — PENDING:** timestamp, delay 60 s, period 300 s, timelock 120 s; chờ trạng thái và ETA thật. 1.000 GOV, A/B/C/D = 400/300/200/100 tự ủy quyền, threshold 50, quorum 20% = 200. A+B = 700 → Executed; D = 100 → Defeated, không queue/chi. BUD 18 decimals: mint 20.000 cho funding, sau seed còn 10.000; kịch bản chi 1.000 cho recipient, Treasury `10.000 − 1.000 = 9.000`. Tính dòng tiền từ `Transfer` một lần, ghép `BudgetDisbursed` và `Treasury.paidRequests(requestId)`; lưu raw description, descriptionHash, requestId, proposalId, operationId/ETA nếu có, tọa độ log và balances cùng H/hash.

**Trước khi chốt profile demo:** TV3/TV1 đối chiếu calldata. [Form](../frontend/src/pages/CreateProposalPage.tsx) tạo [requestId ngẫu nhiên](../frontend/src/chain/transactions.ts), còn profile yêu cầu `id(description + ' | requestId')` với description chứa caseId, accountsSha256 và source. Không coi việc nhập lại cùng nội dung là tái tạo cùng giao dịch. Cần thống nhất đường tạo đúng hai payload trước khi phê duyệt; CLI continuation không thực thi DEMO. Không ký thêm giao dịch để sửa lệch.

**Đề xuất TV1/TV3:** D1/D6 dùng dữ liệu đã duyệt trong profile qua ví người vận hành có thể đối chiếu calldata; không sửa RNG của sản phẩm hoặc cho phép ghi đè ID trong form. Giữ JSON FR03 đúng cấu trúc UI. Các bước còn lại có thể qua UI chỉ khi khớp từng hàng và có quyền demo riêng. Tách evidence tạo proposal bằng form khỏi hai lần tạo bằng payload được duyệt. Nếu chưa có đường ký được phép, dừng ở đối chiếu offline. Không dùng ví cá nhân hoặc đưa secret vào trình duyệt để thử.

Mẫu **offline** sinh hai cặp description/requestId trước mô phỏng, không ký, không gọi RPC. `CASE_ID` và `ACCOUNTS_SHA256` lấy từ biên bản mới; dùng nguyên chuỗi cho basis và đối chiếu lại trong `profile.demo[0]` và `[5]`. Đích Treasury, recipient và số tiền 1.000 BUD như trên. `validate` bên dưới kiểm các ID dẫn xuất và bảy calldata nhưng không thay việc kiểm số tiền theo TC01.

```bash
node --input-type=module - "$CASE_ID" "$ACCOUNTS_SHA256" <<'JS'
import assert from 'node:assert/strict';
import { id } from 'ethers';
import { SOURCE } from './scripts/sc10_case_profile.mjs';
const [, , caseId, digest] = process.argv;
assert.match(caseId, /^[a-z][a-z0-9-]{5,79}$/);
assert.match(digest, /^[0-9a-f]{64}$/);
for (const title of ['TC01: Chi ngân sách', 'TC02: Kiểm tra quorum']) {
  const body = `${caseId} | source=${SOURCE} | map=${digest}`;
  const description = JSON.stringify({ version: 1, title, body });
  console.log(JSON.stringify({ description, requestId: id(description + ' | requestId') }));
}
JS
```

### Chuẩn bị và đối chiếu D1/D6 offline

[`sc10_demo_payload.mjs`](../scripts/sc10_demo_payload.mjs) đọc nguyên bytes của
profile/map đã duyệt, không tạo requestId mới. D1 lấy `profile.demo[0]` (A propose),
D6 lấy `[5]` (D propose): outer target Governor, value 0; inner target Treasury,
value 0, `disburse(requestId, recipient, 1000 × 10^18)`.
Giữ nguyên UTF-8 description FR03; `descriptionHash = keccak256(description)`,
`requestId = keccak256(description + ' | requestId')`, proposalId theo
`Governor.hashProposal(targets, values, calldatas, descriptionHash)`.
Hai proposal có identity riêng. Nonce/gas lấy từ profile, không lấy runtime mới.

Từ root repo, dùng đường dẫn absolute canonical local (parent không symlink,
không writable bởi người khác, trừ sticky `/tmp`) và **hai digest đã được duyệt
độc lập**, không tự lấy digest của file hiện tại làm approval:

```bash
node scripts/sc10_demo_payload.mjs prepare \
  --profile "$PROFILE" --approve-profile-sha256 "$APPROVED_PROFILE_SHA256" \
  --accounts "$ACCOUNTS" --approve-accounts-sha256 "$APPROVED_ACCOUNTS_SHA256" \
  --action D1 --output "$NEW_D1_TRANSACTION" --review-output "$NEW_D1_REVIEW"
node scripts/sc10_demo_payload.mjs verify \
  --profile "$PROFILE" --approve-profile-sha256 "$APPROVED_PROFILE_SHA256" \
  --accounts "$ACCOUNTS" --approve-accounts-sha256 "$APPROVED_ACCOUNTS_SHA256" \
  --action D1 --transaction "$WALLET_UNSIGNED_EXPORT" --output "$NEW_D1_VERIFICATION"
```

Lặp với `--action D6` và file mới. `prepare` xuất unsigned JSON bảy field
`chainId/from/to/value/data/nonce/gas`, không phải JSON-RPC request. Chỉ đối chiếu
hoặc nhập vào màn hình chuẩn bị **chưa ký** của ví operator được TV1/TV4 cho phép;
không dán vào provider console hoặc API gửi. Xuất lại đúng bảy field để `verify`;
sai target, value, calldata, chain, signer, nonce hoặc gas đều bị từ chối.
File đầu ra được tạo mới, không ghi đè; review chứa địa chỉ/map và endpoint từ
profile, giữ local theo quy định hồ sơ, không đăng lên GitHub.

Tool không có RPC, ví, khóa, ký hay gửi. Match offline **không** chứng minh nonce,
gas, phí, balance, eligibility hoặc trạng thái on-chain hiện tại và không cấp
quyền demo. Sau B17 K2 vẫn phải đối chiếu manifest/code/roles, chain/account của
ví, nonce latest/pending, simulation/estimate, fee cap và từng intent với con người.
Nếu ví chưa được duyệt hoặc không preview/export được exact calldata, chỉ dùng
kết quả offline; TV1/TV4 chốt đường ví/quyền demo riêng trước ký.
Không sửa profile/policy, RNG form hay thêm quyền operator vào frontend.
Đây là readiness cho demo **sau deployment**, không là gate mới cho B1–B17.

## 3. Preflight, đối soát và phục hồi

### Phân bổ Sepolia ETH — chờ TV2 đối soát, không cấp quyền

[Bảng từng giao dịch và từng sender của case mới](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7883057088)
thay dự toán synthetic. Chỉ tính lượt exact sau khi revert snapshot, không
cộng lượt sizing. Từng hàng `limit=ceil(estimate×120/100)`. Từng sender
`G=Σ(limit×500000000)` wei, dự phòng `ceil(G/20)` ngoài padding gas.
`deployer` trả cả sáu phí F. Gốc F là chuyển nội bộ, không cộng lại vào
`totalBudgetWei`. `reserveAfterFundingWei` còn bao gồm chi phí bootstrap
của deployer, không phải riêng dự phòng. Đối soát từng receipt theo
`gasUsed×effectiveGasPrice` và giữ đủ cho phần còn lại kể cả demo.

Trần kế hoạch 0,05 ETH. Nguồn ETH, phí lấy vốn, số dư khả dụng, mức cần
nạp và quyền nhận vốn vẫn PENDING. Chỉ sau quyền riêng mới được nhận ETH
vào deployer, lưu chứng từ và đối soát K2 trước F1. Không dùng tài sản cũ.

### Kiểm chứng simulation và lập packet sau ceremony

1. **TV4 + TV1:** chỉ sau quyền ceremony, kiểm custody, restore, liên kết UUID ở §1, map `dao-budget-sepolia-accounts-v1`, `signerOwner=dung0611`. Chín ví và năm CREATE khác nhau, khác 0, loại cả hai bộ cũ và CREATE liên quan. Không đưa bí mật, keystore, log riêng hay raw signed bytes vào packet/VM/Git.
2. **TV1 + TV4:** checkout e17 với submodule đệ quy, `npm ci`, `forge build`; helper cài theo lock riêng. [CLI](../scripts/sc10_case_cli.mjs) so 10 module e17 và provenance. Đối chiếu `sourceHashes` và `artifacts` như §2. Không thay build hoặc cấp quyền dựa vào mẫu.
3. **TV4 + TV2:** [probe e17 chỉ đọc](../scripts/check_sepolia_readonly.mjs), chain/genesis, H/hash canonical ở head−2, Osaka, giới hạn block, quote/base fee. Trước và sau mô phỏng, yêu cầu 9+5 có nonce và balance 0, code `0x` tại H/latest/pending. Quan sát hai tag bằng nhau không chứng minh RPC phân biệt chúng. Xác minh route, pending và hai khung quan sát theo policy; thiếu chứng cứ thì HOLD.
4. **Chỉ khi được phép chia sẻ map công khai và calldata với PublicNode**, trên helper đã review, dùng [#109](../tests/helpers/sc10-fork-basis.mjs), không dùng riêng `preflight_sepolia.mjs`. `E17` là đường dẫn tuyệt đối đến checkout sạch đã build, `ANVIL` là đường dẫn binary đã pin. Chỉ node con được thay đổi trạng thái. Không dùng private store làm đầu vào.

```bash
(
  set -eu
  umask 077
  unset SC10_OPTION_C_LOCAL
  SC10_CASE_SOURCE_ROOT="$E17" SC10_CASE_ANVIL="$ANVIL" SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1 \
    node tests/helpers/sc10-fork-basis.mjs --fork-public-map --case-id "$CASE_ID" \
    --accounts "$ACCOUNTS" --approve-accounts-sha256 "$ACCOUNTS_SHA256"
)
```

Chỉ nhận `SIMULATION_ONLY_NOT_AUTHORIZED` đủ 30 hàng. Giữ thư mục kết quả ngoài vùng tạm, bảo vệ JSONL. Đối chiếu độc lập ba file mới: `BASIS` = `basis-report.json`, `BUILD_PROVENANCE` = `artifact-provenance.json`, `SIMULATION` = `simulation-manifest.json`. Tính lại nonce, CREATE, ID/calldata, estimate, limit, quote, dự phòng từng ví, F1–6, tổng và trần **theo map mới**; TV2 và owner kiểm số trước bất kỳ quyền chi nào. Estimate với override trạng thái/thời gian không phải quote hiện tại. Sai khác, thiếu file hoặc vượt trần: HOLD. Receipt fork không dùng cho BE06.

**Mẫu Bash offline** từ helper đã chọn, sau khi có đầu vào công khai trên và SHA được đối chiếu độc lập. Dùng đường dẫn tuyệt đối, không symlink, output chưa tồn tại ngoài ledger. `PLAN` chỉ để review, không tạo quyền.

```bash
set -eu
test "$(git rev-parse HEAD)" = "$HELPER_SHA" && git diff --quiet HEAD -- || exit 1
base=(--accounts "$ACCOUNTS" --approve-accounts-sha256 "$ACCOUNTS_SHA256" --source-root "$E17")
node scripts/sc10_case_cli.mjs profile "${base[@]}" --case-id "$CASE_ID" \
  --basis "$BASIS" --approve-basis-sha256 "$BASIS_SHA256" \
  --provenance "$BUILD_PROVENANCE" --approve-provenance-sha256 "$BUILD_PROVENANCE_SHA256" \
  --manifest "$SIMULATION" --approve-manifest-sha256 "$SIMULATION_SHA256" --output "$PROFILE"
# Dừng để kiểm độc lập profile mới; chỉ tiếp phần dưới khi có PROFILE_SHA256 đã duyệt.
```

```bash
set -eu
common=(--accounts "$ACCOUNTS" --approve-accounts-sha256 "$ACCOUNTS_SHA256" --source-root "$E17"
        --profile "$PROFILE" --approve-profile-sha256 "$PROFILE_SHA256")
node scripts/sc10_case_cli.mjs validate "${common[@]}"
node scripts/sc10_deployment_coordinator_cli.mjs plan "${common[@]}" --strategy TRANSACTION_SCOPED_PROPOSED \
  --segment-size 2 --helper-source "$HELPER_SHA" --application-release-source "$APP_SHA" \
  --operational-policy-sha256 "$POLICY_SHA256" --output "$PLAN"
```

Chỉ sau khi reviewer độc lập đối chiếu plan và giữ `PLAN_SHA256`:

```bash
node scripts/sc10_tx_packet.mjs "${common[@]}" --plan "$PLAN" --approve-plan-sha256 "$PLAN_SHA256" \
  --approve-helper-head "$HELPER_SHA" --application-release-source "$APP_SHA" --output "$NEW_PACKET"
```

`TX_R1_REVIEW_ONLY` không phải pin activation, manifest hoặc quyền ký. So từng `maximumDebitWei = valueWei + gasLimit×cap`, signer, nonce, calldata, CREATE và liên kết hàng trước. Không đưa packet vào `handoff/sc10-funding-222`, `execute-segment` legacy hay chạy thẳng `deploy_sepolia.mjs`.

### Adapter Direct — chưa kích hoạt

[D-ACT1 đã đủ 4/4 cho mô hình](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7890467567), **chưa xác thực khóa hoặc kích hoạt**. [Wrapper](../scripts/sc10_tx_direct.mjs) và executor đều khóa: [trust root](../scripts/sc10_tx_activation.mjs) rỗng, không lấy từ CLI, môi trường hoặc hồ sơ.

**Chỉ con người TV1 nvdungmim** trên máy offline tin cậy, TTY riêng không ghi hình/log, ngoài Git và CI. Dùng thư mục mới trên thiết bị mã hóa, không đồng bộ; nhập passphrase mới trực tiếp vào OpenSSL, không qua biến hoặc đối số. Không dùng ví Ethereum hay khóa operator TV4. Chạy một lần, dừng nếu thư mục đã có:

```bash
(
  set -eu
  umask 077
  mkdir -m 700 "$OFFLINE_VOLUME/sc10-tv1"
  cd "$OFFLINE_VOLUME/sc10-tv1"
  openssl genpkey -algorithm ED25519 -aes-256-cbc -out delegate.pem
  openssl pkey -in delegate.pem -pubout -outform DER -out delegate.der
  sha256sum delegate.der
)
```

Chỉ chuyển `delegate.der` qua kênh riêng. TV2 và TV4 tự tính `sha256sum` và `node scripts/sc10_tx_delegate.mjs fingerprint --spki "$DER"` (đường dẫn tuyệt đối). Đối chiếu trực tiếp toàn bộ 64 hex với TV1 qua kênh độc lập, issuer, dossier, UUID, digest map đã chứng kiến và khác SPKI enrollment TV4. `UNAUTHENTICATED` không xác minh con người. Sau xác nhận nhóm mới review PR pin riêng, trước khi freeze một helper/installation, plan/packet và review cho F1–B17. Không công bố hồ sơ, khóa hoặc grant. Mất/nghi lộ: cách ly, giữ ledger và đối soát tail, không tự đổi root.

**Chỉ sau pin và quyền vận hành riêng**, từng inventory hiện tại, không ký trước. F: TV2 kiểm nguồn/phí, receipt canonical K2 và reserve; prerequisite là JSON `status=EXTERNAL_INTAKE_RECONCILED_K2`, `chainId="11155111"`, `caseId`, `accountsSha256`, `profileSha256`, `reconciliationSha256` của bằng chứng đã đối soát. B: chỉ sau F6 COMPLETE_K2, dùng exact export đã khớp ledger gốc và replay. Không coi chữ ký là bằng chứng RPC. Từ checkout đã kiểm, dùng đường dẫn tuyệt đối ngoài repo, output mới, pin lấy độc lập:

```bash
args=(--inventory "$INVENTORY" --approve-inventory-sha256 "$INVENTORY_SHA256"
  --stage "$STAGE" --prerequisite "$EVIDENCE" --approve-prerequisite-sha256 "$EVIDENCE_SHA256"
  --approve-review-sha256 "$REVIEW_SHA256")
node scripts/sc10_tx_delegate.mjs prepare "${args[@]}" --output "$MESSAGE"
```

Kiểm lại bytes, stage, prefix, phiên, helper, review và prerequisite trước khi con người ký riêng bằng OpenSSL Ed25519 `pkeyutl -sign -rawin` trên đúng file MESSAGE, không thêm newline. Chỉ mang chữ ký nhị phân 64 byte trở lại. `node scripts/sc10_tx_delegate.mjs assemble "${args[@]}" --signature "$SIG" --output "$GRANT"` xác minh lại trước khi ghi `--activation`. Cả hai lệnh từ chối khi chưa pin. Không thay 23 quyết định TV4, không DEMO, không gia hạn khi recovery.

Các lệnh sau chỉ kiểm tra công khai, không dùng khóa ví. Từ checkout sạch, `HELPER_SHA` và `APP_SHA` là hai commit đã chọn độc lập; không lấy HEAD để tự duyệt. Không dùng build từ PR như bản cài đã duyệt.

```bash
node scripts/sc10_tx_direct.mjs installation --approve-helper-head "$HELPER_SHA" --application-release-source "$APP_SHA"
node scripts/sc10_tx_direct.mjs verify-enrollment --enrollment "$ENROLLMENT" --approve-enrollment-sha256 "$ENROLLMENT_SHA256"
```

- **Enrollment PENDING**: chỉ sau quyền riêng. TV1 xác thực TV4 và đưa challenge mới (32 byte hex thường), chứng kiến proof bằng khóa phê duyệt Ed25519 riêng, không phải khóa ví. File công khai chỉ có `dossier, operator, witness, publicKey, challenge, signature`; `publicKey` là SPKI DER hex thường. Chữ ký hex thường trên UTF-8 của `JSON.stringify(["SC10/TX-r1/ENROLL",dossier,"dung0611","nvdungmim",publicKey,challenge])`. Giữ SHA-256 nguyên file độc lập; self-sign không xác thực danh tính. Không đưa khóa bí mật vào wrapper.
- **Review PENDING**: so tree, e17, application, helper, policy, wrapper, impact, lock, runtime và endpoint; giữ `installationSha256` ngoài máy chạy. Review JSON có `publicKey, enrollmentSha256, installationSha256, packetSha256, approvedTipWei, quoteMs, loadMs, signMs, dispatchMs`. Pin SHA-256 của `JSON.stringify(review)` UTF-8 đúng thứ tự, không newline. Không đặt mặc định thời gian hoặc tip. Kiểm NTP, lệch đồng hồ và thời gian thật với người duyệt; mẫu mô phỏng không dùng làm allowance.
- **Ứng viên giá Direct F/B — chưa kích hoạt**: `approvedTipWei` là số nguyên dương wei/gas, phải duyệt riêng trong review mới. Chào giá type 0 `max(eth_gasPrice, ceil(9 × pendingBaseFee / 8) + approvedTipWei)`; vượt 500.000.000 wei/gas thì HOLD, không cắt về trần. Sau quyết định giữ giá gốc, kiểm lại trần thị trường và tip thực `price − pendingBaseFee` cả sau estimate. Thiếu tip hoặc hết hạn thì dừng, không tự đổi giá, ký lại hoặc gửi lại. Tip không bảo đảm inclusion. Không đổi gas limit, reserve, profile hoặc lịch sử.
- **Route PENDING**: trước nhận ETH, từ helper đã đối chiếu, chạy `node tests/helpers/sc10-r2-probe.mjs --publicnode --case-id "$CASE_ID" --accounts "$ACCOUNTS" --approve-accounts-sha256 "$ACCOUNTS_SHA256"`. Yêu cầu hai frame theo quyết định bên dưới. Lệnh này không ước lượng thời gian ký. Khi có trạng thái tiền nhiệm K2 và quyền đo riêng, đo từ trước fee RPC qua quyết định, fsync, revalidation và tới ngay trước transport. F1/B16 trong harness **đếm từ 0** (`funding.1`, `bootstrap.16`), tương ứng F2/B17 trong bảng trên.
- **Intake**: `reconcile`, `inventory`, `export-funding`, `seal-checkpoint`, `export-checkpoint` dùng `common`, hai pin commit, enrollment và digest như trên, `--stage FUNDING|BOOTSTRAP`, `--plan`, `--approve-plan-sha256`, `--review`, `--approve-review-sha256`, `--output` mới. Bootstrap thêm `--funding-journal` và `--approve-funding-journal-sha256`, phải trùng cả ledger F gốc. `inventory` thêm `--session` công khai với ID `sessionId` mới, `createdAt`/`expiresAt` ISO UTC tuyệt đối, `custodyExclusiveUse` và `backup` (B thêm `sixSignerTrust`) chỉ ghi `CONFIRMED_BY_OWNER` sau xác nhận. Checkpoint thêm `--approve-history-sha256`, export thêm `--checkpoint` và `--approve-checkpoint-sha256`. Hai campaign là `direct-funding-<caseId>` và `direct-bootstrap-<caseId>`.
- **Private entry khóa**: mỗi hàng chỉ đọc keystore của đúng role theo config #106, một anonymous pipe riêng FD `3 + offset` trong segment, kể cả recovery. Chỉ nhập chữ ký phê duyệt rời trên TTY sau khi so thông điệp và intent; không nhập mật khẩu ở prompt đó. Không truyền bí mật bằng tham số, file công khai hoặc biến môi trường.

### Pending code — policy 4/4, chưa kích hoạt

[Quyết định và ba phiếu độc lập](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7882982815)
chỉ áp dụng cho [UUID và map đã đối chiếu](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7881091923).
`OBSERVED_NOT_AUTHORIZED` là kết quả đo route, không cấp quyền nhận vốn.

[Execution API](https://ethereum.github.io/execution-apis/api/methods/eth_getCode/)
và [Cast](https://getfoundry.sh/cast/reference/code/) cho chọn tag. [Geth](https://github.com/ethereum/go-ethereum/blob/master/eth/api_backend.go#L243-L272)
lấy state từ pending block; không chứng minh [gateway PublicNode](https://ethereum.publicnode.com/)
định tuyến từng method như Geth. Nếu `getCode` âm thầm dùng latest thì có
thể bỏ sót code mới hoặc delegation trước khi ký. Yêu cầu phân biệt tag
thuộc [D3](sc10-authority-policy.md#d3-a08-r2--phạm-vi-direct-trên-sepolia-không-activation)
và [kiểm route](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7872338852),
không phải tiêu chí gốc buộc quan sát CREATE/7702. Hai loại này là cách
tìm **mẫu đổi code**, không phải cách duy nhất. Đổi endpoint cần pin và
kiểm lại, không suy từ tên nhà cung cấp.

- **Ngoài phạm vi quyết định:** probe giữ `HOLD` nếu không thấy `getCode(pending)` khác
  latest đúng địa chỉ và identity có thể giải thích. Không có mẫu hoặc hai
  tag bằng nhau = **UNPROVEN**, không phải UNSUPPORTED. Nếu có mẫu thì giữ
  hash, dự đoán địa chỉ từ sender/nonce hoặc authority, H/parent, so code
  trước/sau và đối chiếu receipt, index, block hash canonical và K2 khi có;
  không đồng nhất inclusion của giao dịch nền với việc deploy case.
- **Đã duyệt, chỉ testnet, không có cờ bypass:** thay
  riêng yêu cầu phải bắt gặp đổi code nền trước nhận vốn bằng hai frame
  ổn định trên map thật với pending child, nonce/balance phân biệt, code
  `0x` đủ 9+5 tại H−2/latest/pending và kiểm chéo `eth_call` cùng lượt
  thực thi `NUMBER` + `EXTCODEHASH` của 14 địa chỉ và [đối chứng có code](https://eips.ethereum.org/EIPS/eip-4788).
  Phải đúng số block từng tag, hash đối chứng khớp code canonical, toàn bộ
  địa chỉ mới trống. Không đổi kết luận về khả năng phân biệt riêng của
  `getCode`; một RPC vẫn có thể trả header mới trên state cũ, che thay đổi
  thoáng qua hoặc không thấy giao dịch riêng tư.
- Giữ mọi đọc `getCode`, collision/nonce/balance, authorization, estimate,
  simulation, receipt/log/K2 và audit độc lập. Trước load, ký và dispatch
  ở cả hai stage Direct, kiểm chéo **theo prefix**: actor và slot chưa tạo
  trống; slot đã tạo khớp Keccak-256 runtime canonical đã xác minh độc lập.
  Probe chỉ cho baseline trước funding. Cần review và pin mới trước activation.
  Thiếu, mâu thuẫn, hash lạ, drift hoặc reorg: HOLD. Không tự đổi policy.

### Clock và dry-run không gửi

**Ứng viên Direct riêng dossier này — chưa kích hoạt.** Xem
[policy](sc10-authority-policy.md#simplified-testnet-clock--prepared-execution--ứng-viên-chưa-kích-hoạt).
Kiểm đồng bộ hệ điều hành khi mở phiên. Sau audit, simulation, K2, kiểm ngân sách
và xem trước ý định, lấy ba mẫu NTS mỗi nguồn PTB và Netnod với Chrony 4.5 `-Q`
không chỉnh giờ, PID/socket riêng. `node scripts/sc10_nts.mjs` chỉ chẩn đoán,
không cấp phép; Direct dùng `/usr/sbin/chronyd`, không nhận report hoặc binary
từ caller. Phải kiểm pin Chrony, Python 3, helper và review trước vận hành.
Hai khoảng phải giao nhau và bao ngoài nằm trong ±500 ms; mẫu cuối từng nguồn
không quá 15 giây tại q. Không thay bằng SNTP, HTTP Date hoặc timestamp block.
Sau q kiểm estimate và đúng giá, đối chiếu chain/case/claim/prefix, người gửi,
nonce, đích hoặc CREATE, data, value, gas, tổng tối đa và cutoff trước quyết định.
Màn hình chuẩn bị không phải ủy quyền. Giữ 23 quyết định và 7 xác nhận demo.
Chưa duyệt allowance người/KDF/ghi bền hoặc quyền nhận vốn. Lệnh timing unsigned
bên dưới chỉ đo đường đọc, không thay acceptance no-send hoặc admission.

**Clock cũ — giữ cho các case khác:**

`node scripts/sc10_clock_preflight.mjs` đọc D-Bus systemd-timesyncd, không
chỉnh giờ. Lưu UTC, server, tuổi mẫu, offset, jitter, RTT và khoảng cách gốc.
`sampleUncertaintyUs = RTT/2 + rootDelay/2 + rootDispersion` là ước lượng
của **mẫu trước hiệu chỉnh**, không phải sai số hiện tại. `NTPSynchronized=yes`
và exit 0 không đủ. TV4 + TV1 phải đối chiếu nguồn UTC độc lập, duyệt độ
tuổi tối đa, biên drift và sai số đo/hiệu chỉnh. Tính biên E từ trị tuyệt
đối offset + bất định mẫu + drift theo tuổi + bất định hiệu chỉnh, bao cả
sai số nguồn đối chiếu. Trước từng thao tác, `now−E` không sớm hơn lúc
mở, `now+E+chi phí còn lại` phải nhỏ hơn hạn sớm nhất của session, approval
và `quotedAt−E_quote+quoteMs`. Không có biên, mẫu cũ, clock nhảy hoặc
không đủ dư địa: HOLD. Direct yêu cầu biên bao phủ từ trước quote,
tính cả sai số ở hai đầu và giữ dư địa trước ký lớn hơn chi phí hai
gate quan sát cộng allowance dispatch. Chưa có đối chiếu UTC và biên
được duyệt cho máy thật: wrapper vẫn khóa; không nhập biên qua CLI.

Lệnh dưới chỉ sau quyền đọc case, với mảng `common` ở trên, review tham số
thử độc lập và đúng inventory của prefix K2. `STAGE` là FUNDING hoặc
BOOTSTRAP. Không gửi chữ ký, không thay đổi ledger:

```bash
(
  set -eu
  extra=()
  if [[ $STAGE == BOOTSTRAP ]]; then
    extra=(--funding-journal "$FUNDING_JOURNAL" --approve-funding-journal-sha256 "$FUNDING_JOURNAL_SHA256")
  fi
  node scripts/sc10_tx_direct.mjs timing "${common[@]}" "${extra[@]}" \
    --approve-helper-head "$HELPER_SHA" --application-release-source "$APP_SHA" \
    --enrollment "$ENROLLMENT" --approve-enrollment-sha256 "$ENROLLMENT_SHA256" \
    --stage "$STAGE" --plan "$PLAN" --approve-plan-sha256 "$PLAN_SHA256" \
    --review "$REVIEW" --approve-review-sha256 "$REVIEW_SHA256" \
    --inventory "$INVENTORY" --approve-inventory-sha256 "$INVENTORY_SHA256" \
    --simulate-approval-ms "$SIMULATED_MS" --timing-only READ_ONLY_NO_SEND
)
```

Chỉ đầu segment đã seal: prefix đếm từ 0 F 0/2/4, B 0/3/5/8/10/13/15.
F0 cần vốn deployer đã đối soát; F1/B16 giữa segment chỉ có evidence Anvil,
không dựng predecessor hoặc mở claim để đo. Đo từ trước fee RPC, gồm estimate,
retry, delay mô phỏng, fsync mẫu unsigned tạm và bốn lượt kiểm lại. Không
đo người thật, KDF, ghi journal/claim thật, ký, truy vấn signed tail hoặc
transport. Không dùng làm allowance. Chỉ chốt floor và quote khi có chi phí
từng bước thực tế và biên sai số đã duyệt; không gia hạn quote khi retry.

### Kiểm tra từng giao dịch và dừng

- **F/B — PENDING:** chỉ sau kích hoạt và quyền riêng, đối chiếu ledger gốc, claim độc quyền, prefix K2, audit, estimate, cap và quote mới. Mỗi quyết định TX-r1 gắn đúng intent, phiên, operator và hạn tuyệt đối. Ghi bền attempt, journal và quyết định trước mở khóa; kiểm lại clock, quote, thời gian còn đủ và trạng thái trước load/ký/gửi. Lưu `keccak256(signedRaw)` bền trước một lần gửi. Hết hạn không ký/gửi.
- **Evidence F/B/D — PENDING:** tx hash, sender/nonce, đích/value/calldata, receipt thành công đầy đủ, logs, block number/hash, transactionIndex, gasUsed, effectiveGasPrice và head xác nhận. Đọc lại receipt, so tx đã ký và `canonical.transactions[index]`, kiểm ancestry và head ≥ block + 2 trước bước phụ thuộc. Direct chỉ dùng checkpoint đã kiểm trong cùng prefix, so log suffix của 5 contract và trạng thái mới nhất/pending. Giữ kiểm đầy đủ khi khởi đầu, cuối segment và export; K2 không phải finality.
- **HOLD:** mất phản hồi, ký chưa rõ hash, pending, dưới K2, drift, reorg, thiếu ledger hoặc sai proof: giữ claim/attempt/journal/seal và fences; chỉ đối soát. Không suy ra chưa gửi từ nonce, không ký/gửi lại, thay nonce, reset hay tự resume. Chỉ xét khôi phục tường minh theo [policy](sc10-authority-policy.md) khi claim gốc còn hạn và replay chứng minh ABORT bền trước capability, kiểm lại prefix K2 và kế toán, giữ lịch sử abort và yêu cầu quyết định mới. Không hồi sinh quyền cũ.
- **Rollback:** dừng adapter và bàn giao, giữ nguyên chứng cứ, TV1 kiểm trạng thái/quyền, TV2 đối soát ledger/chi phí. Không thể tự hoàn tác CREATE, renounce hoặc chuyển tiền đã xác nhận. Nếu publication lỗi, giữ bản phục vụ đã kiểm; rollback ứng dụng theo [runbook](plan-a-infra.md) cần quyền riêng, không đổi lịch sử chain.

## 4. Xuất và bàn giao — PENDING

Chỉ đọc chain và ghi **đầu ra mới** tại máy giữ ledger, không dùng signer. Sau F `COMPLETE_K2` (6/6), xuất nguyên bytes bằng chứng funding; TV2 kiểm digest trước bootstrap. Funding hoàn tất không cấp quyền B. Sau B `COMPLETE_K2` (17/17), **trước demo** khi nonce và balance vẫn đúng prefix, TV2 kiểm `historySha256` từ dãy `{claimSha256,journalSha256}` theo thứ tự; TV1 kiểm [audit e17](../scripts/sc10_case_bootstrap.mjs) trước/sau renounce và sau seed. Export phải dùng đúng ledger, campaign, helper, lịch lưu TX-r1 và digest đã duyệt; không dùng CLI bootstrap mặc định theo lịch legacy để diễn giải lại lịch sử.

- **TV4 → TV2:** [exporter](../scripts/sc10_manifest_export.mjs) tạo `dao-budget-sc10-manifest-export-v1`: `manifest.json` (`dao-budget-sepolia-governance-v1`, `SEPOLIA`, `DEPLOYED_K2`, `scanFromBlock` = block B1, 5 `contracts` có `address/deploymentBlock/transactionHash/abiVersion`, 17 tx/receipt), `proof.json`, `provenance.json`, `abi/{GOV,BUD,Treasury,Timelock,Governor}.json`. `complete.json` chốt độ dài và SHA-256 của 8 file. Giữ output lỗi, không sửa tay; duyệt digest provenance **độc lập** ngoài bundle, không lấy từ marker. Tách khỏi manifest image GHCR và hồ sơ demo.
- **TV2 — [strict BE06](be06.md#sepolia-complete-public-export-intake):** `npm run be06 -- rebuild --manifest-bundle "$BE06_BUNDLE_DIRECTORY" --bundle-provenance-sha256 "$BE06_APPROVED_PROVENANCE_SHA256" --at "$H"` chỉ khi có quyền DB/RPC. Dùng cùng cờ bundle và H cho `export` và `compare`, không `--manifest`. Linux procfs, DB đích mới trống, reference chỉ đọc; `sourceAudit.height ≤ H ≤ head−2`. Kiểm lại anchors/17 receipts trước ghi và trước chấp nhận, code và linkage theo hash H, `be06Verification=verified`, compare equal cùng H/hash. Lỗi giữ nguyên target chẩn đoán. [Indexer](cicd.md) nhận `target.deploymentId` SQL, `scanFromBlock`, K2 và bốn role scope; GOV là metadata thứ năm. API dùng **tên** `target.deploymentName`.
- **TV3 — [runtime](../deploy/frontend/README.md):** `VITE_DATA_SOURCE=live`, `VITE_CHAIN_ID=11155111`, `VITE_CHAIN_NAME=Sepolia`, `VITE_DEPLOYMENT_ID` = tên trên, `VITE_API_BASE_URL=https://api.dao-budget-simulator.xyz`. Ánh xạ `VITE_{GOV_TOKEN,BUD_TOKEN,TREASURY,TIMELOCK,GOVERNOR}_ADDRESS` theo B1…B5, lowercase, khác nhau, khác 0. Chỉ đọc thì bỏ RPC; khi được phép dùng ví, `VITE_RPC_URL` = PublicNode ở §1, `VITE_EXPLORER_URL=https://sepolia.etherscan.io`. Kiểm `/runtime-config.js`, HTTPS/CORS, chain MetaMask, `/api/health` và `/api/summary` đúng scope. Sau demo lấy H/hash K2 bao phủ cả hai kết quả, rebuild/compare lại và đối chiếu revision **trong cùng publication** worker/API/UI, không ép hai DB độc lập có cùng UUID. Chưa có nghiệm thu live hay quyền cutover.
