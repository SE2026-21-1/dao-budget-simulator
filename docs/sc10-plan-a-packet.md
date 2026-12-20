# SC10 · Plan A — phiếu triển khai Sepolia cho Option C

**HOLD — mẫu cho case độc lập, không phải manifest, lệnh ký hay quyết định kích hoạt.** Chưa có địa chỉ, ngân sách hoặc receipt thật cho case này. Không cấp tiền khi đường bootstrap còn `TIMING_NO_GO`. Theo [ADR §12](sc10-deployment-architecture.md#12-option-c--selected-operator-route-not-live-authority-17-december), case `sc10-new-20261205t083534z` vẫn `UNKNOWN/HOLD`, `prefix=null`, `recoverability=UNCONFIRMED`: giữ nguyên hồ sơ, ví, tài sản và nghĩa vụ; không nối lịch sử hoặc chuyển số dư sang kế hoạch này.

### TX-r1 — phụ lục chỉ đọc, chưa kích hoạt

[Chính sách đã duyệt 4/4](sc10-authority-policy.md) tách 23 quyết định F/B khỏi 7 thao tác ví demo.
Không dùng kết quả timing legacy để cấp hoặc từ chối quyền cho TX-r1.
[Hồ sơ `sc10-fresh-txr1-20261219-01`](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7867318760):
TV4 operator, TV1 witness, **chỉ OPEN hồ sơ**. Trước ceremony cần quyết định
riêng của owner, bản cài/pin đã review, enrollment public key operator, clock
và allowance đã kiểm chứng, endpoint và rủi ro quan sát được chấp nhận.
Dùng [quy trình custody](sepolia-account-preparation.md) với hai thiết bị riêng,
kiểm tra restore và đối chiếu đủ 9 địa chỉ với danh sách loại trừ trước simulation.
Không gửi bí mật lên GitHub/VM. Map, simulation, budget, pin và quyền funding vẫn PENDING.
Mẫu pending Sepolia H12368561 có 112/121 giao dịch ngoài lớp chuyển đơn giản:
HOLD, không xem pending nonce hay hai mẫu là bằng chứng đủ để đi tiếp.
Không kích hoạt adapter khi chưa có bằng chứng cho endpoint, clock, allowance và pin thực.
Các lệnh legacy phía dưới **không** thực thi TX-r1. Dùng `plan` của
`sc10_deployment_coordinator_cli.mjs` với `--strategy TRANSACTION_SCOPED_PROPOSED --segment-size 2`
trên dữ liệu synthetic. So sánh digest với bản được reviewer giữ độc lập, không tự duyệt đầu ra.
Từ checkout helper sạch, đường dẫn tuyệt đối, dùng lại nhóm `common` ở dưới:

```bash
node scripts/sc10_tx_packet.mjs "${common[@]}" --plan "$PLAN" --approve-plan-sha256 "$PLAN_SHA256" \
  --approve-helper-head "$HELPER_SHA" --application-release-source "$APP_SHA" --output "$NEW_PACKET"
```

Đối chiếu e17, provenance, helper HEAD, SHA-256 policy hiện có, SHA app, profile/map,
nonce, calldata, CREATE dự đoán và trần chi từng hàng. Không cộng chuyển nội bộ hai lần.
`storageEnds` chỉ là biên lưu trữ, không cấp quyền. Không dùng packet như manifest hoặc
pin activation. Mỗi quyết định còn cần phiên duy nhất, hạn tuyệt đối, proof K2/ledger,
quote và hạn quote, thời gian dự phòng, người duyệt và xác thực độc lập. Thiếu bất kỳ
dữ liệu nào thì HOLD. Giữ claim/journal gốc sau lỗi, chỉ đối soát; không gửi lại.
Wrapper và verifier `handoff/sc10-funding-222` vẫn theo policy cũ; không chuyển packet
này vào đó. Bàn giao chỉ sau 17/17 và kiểm chứng cuối ở mục 4.
## 1. Định danh trước triển khai

| Trường | Giá trị để đối chiếu |
|---|---|
| Mạng | Sepolia `11155111`, genesis `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9`, `https://ethereum-sepolia-rpc.publicnode.com`, K = 2 block con |
| `deploymentSource` | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, checkout sạch riêng; không thay bằng Dev, SHA helper hay PR |
| Build e17 | Node 24.15.0, ethers 6.17.0, Foundry (Forge/Cast/Anvil) 1.8.5, solc `0.8.37+commit.f401782d`, Osaka, optimizer 200, metadata IPFS; forge-std `f3dae6e6ee381f25eb6a246f7da9b85c91a68219`, OpenZeppelin 5.4.0 `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0` |
| `helperSource` và policy tham chiếu §12 | `02c19b9da2c3ad238d1c51faaad681ac7a9d0ef4`; SHA-256 của [mã quy định thời hạn](../scripts/sc10_authority_policy.mjs) `1399a902840d2148ca512a83dd5b5d288523ba43a89cb8d11c0be9ec6c20d0d1`, **không** phải digest phê duyệt vận hành. [Profile V2 / funding segment V4 / bootstrap segment V2](sc10-authority-policy.md), tối đa 480 giây mỗi grant; không nâng V1/300, không TTL720, V7 STOP, F97 mở, R2-07 không thực thi. |
| Kiểm chứng đã có | [Lượt offline 17/12](evidence/tv4-option-c-local-20261217.json): app `3a6ffc8e653d160de042afb6d541899a9dfe2e48`, harness `781e366a4edd6017061a508ce65dc1218dcec673`; strict bundle → PostgreSQL 18.4, 5 role, compare equal H73, API/Chrome cùng snapshot, **0 proposal**. Không phải Sepolia, bản cài hay bằng chứng cho thay đổi #106. |
| Bindings vận hành **PENDING** | Case ID, 2 campaign ID theo stage, SHA helper được duyệt và bản cài, `operationalPolicySha256`, `applicationReleaseSource`, digest chứng cứ; SHA-256 từng file map/basis/provenance/mô phỏng/profile/plan, các grant và lịch sử. Không tự lấy pin mới từ HEAD, không dùng digest thử nghiệm để duyệt. |

## 2. Kiểm kê 30 giao dịch theo [profile](../scripts/sc10_case_profile.mjs)

Số hàng dưới đây tính từ **1 trong từng stage**; biên 2/4/6 và 5/10/15/17 là **số hàng đã xác nhận**. `n(X)` là nonce ban đầu đã đối chiếu của X, `d=n(deployer)`. Đầu vào mỗi hàng: `id, stage, role, from, to, data, valueWei, nonce, gasEstimate, gasLimit` từ profile; `operationSha256` và hàng trước từ [plan](../scripts/sc10_deployment_coordinator.mjs). Chỉ FUNDING có `valueWei > 0`.

- **F1–6:** deployer, `d…d+5`, `data=0x`, chuyển ETH lần lượt cho A, B | C, D | funding, caller để trả gas; nguồn ETH ngoài vào deployer phải có chứng từ riêng, không phải F1. `recipient` và `outsider` không gửi.
- **B1–5:** deployer, `to=null`, CREATE đúng thứ tự dưới đây. Dùng địa chỉ của vai trò tương ứng, không dùng tên chuỗi làm đối số. Dự đoán từ sender + nonce; chỉ ghi địa chỉ thật khi khớp `receipt.contractAddress`.

| Hàng / nonce | Khóa manifest → constructor theo thứ tự ABI | `abiVersion` | Địa chỉ / tx hash / creation receipt / block số + hash / K2 |
|---|---|---|---|
| B1 / d+6 | GOV → `GovernanceToken(A,B,C,D)` | `sc02-governance-token-v1` | PENDING |
| B2 / d+7 | BUD → `BudgetToken(funding)` | `oz-5.4.0-erc20` | PENDING |
| B3 / d+8 | Treasury → `Treasury(BUD,deployer)` | `sc01-itreasury-v1` | PENDING |
| B4 / d+9 | Timelock → `TimelockController(120,[],[],deployer)` | `oz-5.4.0-timelock` | PENDING |
| B5 / d+10 | Governor → `BudgetGovernor(GOV,Treasury,Timelock)` | `oz-5.4.0-governor` | PENDING |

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

## 3. Preflight, đối soát và phục hồi

1. **TV4 trước grant:** chờ quyết định nhóm cho phạm vi case tách biệt, review đúng delta và bản cài, xử lý timing/STOP liên quan và quyền riêng của chủ ví. Chỉ khi được phép, chứng kiến tạo mới, custody độc quyền và phục hồi backup; map `dao-budget-sepolia-accounts-v1`, `signerOwner=dung0611`, 9 địa chỉ khác nhau, loại cả hai bộ cũ và CREATE liên quan. Không đưa bí mật, keystore hay raw signed bytes vào packet/VM/Git.
2. **TV1 + TV4:** checkout e17 với submodule đệ quy, `npm ci`, `forge build`; helper cài theo lock riêng. [CLI](../scripts/sc10_case_cli.mjs) so 10 module e17 và provenance. So `sourceHashes` và `artifacts` theo [mốc build e17](evidence/sc10-new-case-adapter-20261205/artifact-provenance.json), không lấy map/receipt của lần cũ. Đối chiếu SHA-256 ABI đầy đủ (`JSON.stringify(abi)`), bytecode tạo và runtime; [audit](../scripts/sc10_case_bootstrap.mjs) dựng lại initcode + constructor, so code thực với artifact sau chuẩn hóa đúng vùng `immutableReferences`, lưu cả hash code thô và chuẩn hóa, kiểm getter liên kết riêng.
3. **TV4 + TV2:** [probe e17 chỉ đọc](../scripts/check_sepolia_readonly.mjs), chain/genesis, H/hash vẫn canonical ở head−2, EVM Osaka; xác nhận latest/pending nonce, balance, EOA không code, địa chỉ CREATE trống, gas estimate và giới hạn block, quote/base fee. [Preflight fork](../scripts/preflight_sepolia.mjs) không sinh đủ basis 30 hàng. Cần mô phỏng fork cô lập theo **map mới** cho cả F/B/D, lưu `basis-report.json`, `artifact-provenance.json` và wrapper `simulation-manifest.json`; `profile` chỉ tiêu thụ các file này. Không thay bằng fixture hay dùng manifest mô phỏng làm bàn giao.
4. **Kế toán ETH — PENDING:** cho mỗi hàng `limit=ceil(estimate×120/100)`; cap `500000000 wei/gas`. Với mỗi sender, `G=Σ(limit×cap)`, phân bổ `G+ceil(G/20)`; F chuyển phần thiếu so với số dư ban đầu. `totalBudgetWei` = tổng phân bổ, trần kế hoạch `50000000000000000 wei`; `fundingOutflowCapWei` = Σ F(value + limit×cap); `reserveAfterFundingWei` = hiệu hai số trên. Không cộng lại tiền phân phối vào chi phí. Mỗi biên đối chiếu giá trị chuyển, phí thực `gasUsed×effectiveGasPrice`, số dư từng bên và dự phòng đủ cho mọi hàng còn lại kể cả demo. Không đặt lại ngân sách theo segment.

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
node scripts/sc10_deployment_coordinator_cli.mjs plan "${common[@]}" --strategy EXISTING_SEGMENTS \
  --segment-size 2 --helper-source "$HELPER_SHA" --application-release-source "$APP_SHA" \
  --operational-policy-sha256 "$POLICY_SHA256" --output "$PLAN"
```

**Khi được cấp quyền riêng cho từng segment:** [funding](../scripts/sc10_funding_continuation_cli.mjs) rồi [bootstrap](../scripts/sc10_bootstrap_continuation_cli.mjs), không dùng `deploy_sepolia.mjs` trực tiếp. Mỗi lượt `reconcile` chỉ đọc → so prefix, proof, history, nonce, trạng thái và cap → grant mới đúng biên → operator quyết định `execute-segment`. Funding chỉ deployer; bootstrap sáu signer deployer, A–D, funding. Giữ chốt V4, fresh estimate, cửa sổ `createdAt ≤ now < expiresAt`, claim độc quyền, attempt/journal bền trước mở khóa, intent trước ký, hash `keccak256(signedRaw)` bền trước một lần gửi. Hết hạn không ký/gửi; tiếp tục theo dõi giao dịch đã gửi.

**Mẫu evidence mỗi hàng F/B/D — PENDING:** tx hash, sender/nonce, đích/value/calldata, receipt thành công đầy đủ, block number/hash, transactionIndex, gasUsed, effectiveGasPrice và head xác nhận. Đọc lại receipt, so tx đã ký và `canonical.transactions[index]`, kiểm head ≥ block + 2 trước bước phụ thuộc. Mất phản hồi, intent thiếu hash, pending, dưới K2, sai receipt/reorg, drift, claim chưa seal: dừng, bảo tồn claim/attempt/journal/seal và fences; chỉ đối soát, không suy ra chưa gửi, không ký/gửi lại, thay nonce hay reset. Chỉ prefix sạch đã seal, không đuôi chưa rõ và `PREFIX_K2_REVIEWABLE` mới được xét grant mới tới biên tiếp theo; không tự resume. Xem [phục hồi funding](sc10-funding-continuation.md) và [bootstrap](sc10-bootstrap-continuation.md).

## 4. Xuất và bàn giao — PENDING

Các lệnh dưới dùng `common` đã kiểm bên trên, chỉ đọc chain và ghi **đầu ra mới** tại máy giữ ledger, không dùng signer. Sau F `COMPLETE_K2` (6/6), xuất nguyên bytes; TV2 kiểm digest trước bootstrap. Sau B `COMPLETE_K2` (17/17), **trước demo** khi nonce và balance vẫn đúng prefix, TV2 kiểm `historySha256` từ dãy `{claimSha256,journalSha256}` theo thứ tự, TV1 kiểm audit trước/sau renounce và sau seed.

```bash
node scripts/sc10_funding_continuation_cli.mjs export-funding "${common[@]}" \
  --approve-helper-head "$HELPER_SHA" --campaign-id "$F_CAMPAIGN" --segment-size 2 --output "$FUNDING"
```

```bash
node scripts/sc10_bootstrap_continuation_cli.mjs export-manifest "${common[@]}" \
  --approve-helper-head "$HELPER_SHA" --campaign-id "$B_CAMPAIGN" \
  --funding-journal "$FUNDING" --approve-funding-journal-sha256 "$FUNDING_SHA256" \
  --approve-history-sha256 "$HISTORY_SHA256" --output "$BE06_BUNDLE_DIRECTORY"
```

- **TV4 → TV2:** [exporter](../scripts/sc10_manifest_export.mjs) tạo `dao-budget-sc10-manifest-export-v1`: `manifest.json` (`dao-budget-sepolia-governance-v1`, `SEPOLIA`, `DEPLOYED_K2`, 5 `contracts` có `address/deploymentBlock/transactionHash/abiVersion`, 17 tx/receipt), `proof.json`, `provenance.json`, `abi/{GOV,BUD,Treasury,Timelock,Governor}.json`. `complete.json` chốt độ dài và SHA-256 của 8 file. Giữ output lỗi, không sửa tay; duyệt digest provenance **độc lập** ngoài bundle, không lấy từ marker. Tách khỏi manifest image GHCR và hồ sơ demo.
- **TV2 — [strict BE06](be06.md#sepolia-complete-public-export-intake):** `npm run be06 -- rebuild --manifest-bundle "$BE06_BUNDLE_DIRECTORY" --bundle-provenance-sha256 "$BE06_APPROVED_PROVENANCE_SHA256" --at "$H"` chỉ khi có quyền DB/RPC. Dùng cùng cờ bundle và H cho `export` và `compare`, không `--manifest`. Linux procfs, DB đích mới trống, reference chỉ đọc; `sourceAudit.height ≤ H ≤ head−2`. Kiểm lại anchors/17 receipts trước ghi và trước chấp nhận, code và linkage theo hash H, `be06Verification=verified`, compare equal cùng H/hash. Lỗi giữ nguyên target chẩn đoán. [Indexer](cicd.md) nhận `target.deploymentId` SQL, `scanFromBlock`, K2 và bốn role scope; GOV là metadata thứ năm. API dùng **tên** `target.deploymentName`.
- **TV3 — [runtime](../deploy/frontend/README.md):** `VITE_DATA_SOURCE=live`, `VITE_CHAIN_ID=11155111`, `VITE_CHAIN_NAME=Sepolia`, `VITE_DEPLOYMENT_ID` = tên trên, `VITE_API_BASE_URL=https://api.dao-budget-simulator.xyz`. Ánh xạ `VITE_{GOV_TOKEN,BUD_TOKEN,TREASURY,TIMELOCK,GOVERNOR}_ADDRESS` theo B1…B5, lowercase, khác nhau, khác 0. Chỉ đọc thì bỏ RPC; khi được phép dùng ví, `VITE_RPC_URL` = PublicNode ở §1, `VITE_EXPLORER_URL=https://sepolia.etherscan.io`. Kiểm `/runtime-config.js`, HTTPS/CORS, chain MetaMask, `/api/health` và `/api/summary` đúng scope. Sau demo lấy H/hash K2 bao phủ cả hai kết quả, rebuild/compare lại và đối chiếu revision **trong cùng publication** worker/API/UI, không ép hai DB độc lập có cùng UUID. Chưa có nghiệm thu live hay quyền cutover.
