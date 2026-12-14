# Sepolia — chuẩn bị chung và điều kiện triển khai

## Hiện hành 13/12/2026 — architecture draft, không execution authority

[Canonical SC10 ADR/draft r1](sc10-deployment-architecture.md) cập nhật A Contract
Release Readiness / B actual Sepolia Deployment Verification / C End-to-End
Acceptance, năm identity và runbook. PR80/85/86/87 đã MERGED vào Dev
`c597d1e89a7e965a2145a4616d80ea722df82d3c`; các trạng thái Draft/phụ thuộc cũ
bên dưới là lịch sử. Deployment source vẫn e17ef61, chain11155111/K2 và
60/300/120s/final roles không đổi. Không dùng helper/app/docs SHA thay deployment pin.

Thay đổi architecture chỉ public read-only plan/preflight/coordinator và reviewed
exporter/BE06 compatibility. One-transaction policy **PROPOSED / NOT_EXECUTABLE**;
chưa có executor/authority format mới, signing/send path hay activation.
**F97 OPEN/ACTIVATION_BLOCKER, D2/V7 OPERATOR STOP, TIMING_NO_GO,
D4 UNKNOWN/HOLD/prefix=null, recoverability UNCONFIRMED, TTL720 inactive** giữ nguyên.
PR95 candidate720 và PR97 compatibility không nằm trong base Dev. PR99 peer approval
riêng không là adoption hoặc continuity clearance; authorized Decision-v1 ACCEPT
đã được ghi nhận sau đó, như đối chiếu bên dưới.

**Governance supersession 14/12/2026:** [canonical record7649222885](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885)
ghi nhận TV4 D3/D4 decision authority, authorized ACCEPT
[Decision-v1 exact2071073](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/continuity-proof-current.md#65-output-5--single-formal-group-decision-proposal-sc10-d4-ar-01decision-v1)
và completed individual dispositions. ATT22 tiếp tục ghi nhận TV4 current
nine-wallet manager, own-generated-evidence provision/preservation duty và project
residual-risk decision authority. Các yêu cầu đặt tên/ACK lại những scope đó trong
record có ngày cũ được superseded, không sửa lại disposition lịch sử. Historical
logs/attempts/backups custody, availability và full coverage vẫn UNKNOWN; không
gán reviewer thành custodian hoặc biến risk authority thành ACCEPT từng exposure.
Xem [PR100-R2-20261214 decision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
và governing/assurance registry §6/§10: PR100 là **PROPOSED — TV4 proposes ACCEPT**,
one-row policy giữ PROPOSED / NOT_EXECUTABLE; còn chờ separate authorized
exact-revision disposition. Accepted Decision-v1 không tự adopt delta này.

[ATT25 exact83934ba](https://github.com/SE2026-21-1/dao-budget-simulator/blob/83934ba87ccefbb8e10d69da329c021961b79d22/docs/evidence/tv4-ttl720-20261210/architecture-acceptance-20261213T125856Z-7a957afa/decision.vi.md)
giữ DESIGN_NOT_FEASIBLE cho current case/unchanged mandatory criteria (AC04);
revised PR100 requirements là FEASIBILITY_NOT_DEMONSTRATED, không là proof
DAO/Ethereum/Sepolia intrinsically impossible. No new admissible original coverage
hoặc concrete locator đã được xác lập; forward code/current custody không tạo past facts.

Các checklist public map/custody/allocation/incoming/KDF ở section có ngày cũ
giữ đúng observation; không yêu cầu lặp lại scope đã accepted. Thiếu hiện hành là
permitted final-path correctness/compatibility, admissible continuity, qualified
timing/outcome evidence và disposition của exposure cụ thể khi proposal đủ điều kiện,
exact installation và separate fresh operational grants, rồi actual manifest/roles/
real-time Executed+Defeated/same-H application và selected-release human acceptance.
Không còn blanket pending Decision-v1 authority/adoption, wallet-manager,
own-evidence-provider hoặc risk-authority naming request.
Hướng dẫn transaction lịch sử dưới đây **không được chạy** từ preparation/ADR này.
Không có new RPC/wallet/signing/broadcast hoặc testnet result trong cập nhật tài liệu.

## SC10 native funding — historical PR80 technical baseline

This section records the implementation reviewed at PR80 `732d335f`, not
current operational readiness or execution authority. TIMING_NO_GO and
continuity UNKNOWN/HOLD remain; integration grants no new operational action.

[Reviewed human runbook](sc10-native-funding-human.md) separates new helper review/CI
from immutable deployment preparatione17ef61. Cap0.5gwei, original gross native
outflow2785363000000000wei and6nonce0–5 scenario remain proposals, not authority.
TTL300s may stop a batch between canonicalK2 receipts; use the explicit
[reconciliation/remainder workflow](sc10-native-funding-reconciliation.md), never
blind rerun, automatic resume or resend. Public packet refresh is on demand
immediately before a separately approved human run; old snapshots are expired.
Off-machine backup/exclusive-use remainPENDING. Historical snapshots below do
not supersede this source/authority distinction or establish actual funding.


## TV4 — chuẩn bị hiện hành 29/11/2026

PR67 đã được peer review TV4 và merge commit vào Dev tại
`498fcf5f15fadf38194612d89916ac519e88b59d`; toolkit source
`01fe9d0d652d02417d87eb871cbd24d0a35eda5a` giữ riêng với deployment pin e17ef61.
[Guide trusted-terminal đã review](https://github.com/SE2026-21-1/dao-budget-simulator/blob/01fe9d0d652d02417d87eb871cbd24d0a35eda5a/docs/sepolia-account-preparation.md)
có đầy đủ init → cast hidden prompts → public export → password-pipe FD3/4 validation.
Agent không thực hiện các bước tạo/decrypt ví thật. Chỉ người dùng/custodian chạy
trên Linux/WSL Linux filesystem riêng, không chat/CI/recording, không `/mnt/c`.

Để lấy đúng toolkit, trước khi nhập secrets, dùng checkout mới ngoài checkout đang sửa:

```bash
git fetch origin 01fe9d0d652d02417d87eb871cbd24d0a35eda5a e17ef61a8a51518005c38b0808cdc06fe7a68bbf
git worktree add --detach "$HOME/dao-sc10-toolkit-20261129" 01fe9d0d652d02417d87eb871cbd24d0a35eda5a
cd "$HOME/dao-sc10-toolkit-20261129"
nvm use
npm ci
node scripts/prepare_sepolia_accounts.mjs --help
```

Sau đó người dùng trực tiếp theo §2–4 của guide; không chạy deployment từ toolkit checkout.
Chỉ bàn giao `accounts.json` public, custodian/exclusive-use/backup của6signers,
bootstrap validation và caller readiness riêng; không gửi password/keystore/key/seed.
Native SepoliaETH funder vẫn UNKNOWN. Chưa có map nên balances/nonces/actual-map gas
đều UNKNOWN, không measured0. Quyền có điều kiện chỉ cho chain/balances/latest-pending
nonces qua approved PublicNode khi map hợp lệ; estimates/funding/signing/broadcast cần
scope authorization tương ứng. Planning0,12ETH/1gwei không là đủ tiền.
[Handoff terminal và dữ liệu public tối thiểu](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20).

## Cập nhật phối hợp SC09 — 28/11/2026

[TV4 dung0611 đã nhận deployment owner và operator, xác nhận source preparation](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7240590072)
**e17ef61a8a51518005c38b0808cdc06fe7a68bbf**. Không tự đổi pin triển khai theo Dev,
documentation HEAD, PR67 hoặc toolkit merge.
Security đã accepted trong phạm vi source không đổi, không yêu cầu review lại.

Owner acceptance không là signer custody hoặc funded status. Chưa public map9,
6custodian/exclusive-use/signing confirmations, caller signing path, native ETH
funder/balances/nonce/actual-map estimates. Envelope0,12ETH (0,10bootstrap +0,02demo)
và cap1gwei là planning, chưa final budget. **Chưa ký, chuyển ETH hoặc broadcast
authorization**; cần explicit approval riêng của user và owner gắn final packet.
Xem [SC09 source/data review](reviews/sc09-backend-data-review.md). Không chạy lại
accepted campaign, đổi scripts hoặc mở rộng Issue19/40 trong cập nhật tài liệu này.

## Trạng thái TV4 ngày 26/11/2026 — ghi nhận lịch sử

Mạng đã chốt tại #20: Sepolia, chainId **11155111**, RPC public
`https://ethereum-sepolia-rpc.publicnode.com`, **K=2**. Lượt này không được cấp
quyền broadcast và không gửi giao dịch. Bỏ rollout SSH trong #60/#56 là bỏ đường
triển khai server ứng dụng, **không** bỏ triển khai smart contract lên Sepolia.

Dev `6766e5ee2d8c466542687cbeb09677c4d11e5463` chưa có các helper remote. Candidate
TV4 tái tạo riêng sáu file chung deploy/check-roles/signing/preflight/CLI/test từ
source đã review `94d5367c8d60326b9b9f7de09265be531743f3b8`, không nhập ancestry,
file hoặc nội dung personal/individual/VT-063/VT-064 của #21/#55.
Hash/provenance và tests local mới được ghi riêng; approval lịch sử không tự
thành approval candidate mới. Guard local loopback/unforked31337 giữ nguyên.

**Review security đã hoàn tất:** [TV1 APPROVED b186844](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6037012460)
cho signing/submission/receipt/journal/roles trong scope đã review; không yêu cầu
review lại bytes không đổi. Submission identity Medium được sửa tại
`033e63d3d70408ee87563e8dc809f67fbde67c72`: tính `keccak256(signedRaw)` tại máy ký,
fsync identity trước send và đối chiếu response trước K2.
[Ma trận, lệnh và giới hạn](evidence/tv4-20261124-submission-identity.md)
tách khỏi [receipt-binding trước đó](evidence/tv4-20261123-sepolia-receipt-fix.json).
Approval kỹ thuật không chọn revision triển khai, không cấp quyền broadcast và
không nghiệm thu manifest/roles của deployment chưa tồn tại.


## Kiểm tra không cần signer

Node **24.15.0**, Foundry **1.8.5**, Solidity **0.8.37**, Osaka, optimizer 200,
dependency đệ quy và lockfile của checkout:

```bash
nvm use
npm ci
git submodule update --init --recursive
forge build
mkdir -p reports
node scripts/check_sepolia_readonly.mjs --output reports/sepolia-readonly-new.json
```

Output phải mới. Script chỉ gọi chainId, blockNumber, getBlockByNumber và eth_call;
không có khóa, ký, impersonation hoặc giao dịch. Kiểm artifacts với source/compiler/
dependency pins, probe CLZ(1) tại head−2 rồi đọc lại hash và chainId.
`READ_ONLY_PREFLIGHT_PASS` chỉ là năng lực RPC/Osaka và provenance local, **không**
là deployment/testnet PASS hay đủ gas budget. Không dùng địa chỉ Anvil cho Sepolia.

## Đường remote chung đã chuẩn bị

- `governance_sepolia.mjs`: network/genesis cố định; map public gắn full SHA;
  sáu encrypted keystores khớp sender, password từ FD>=3, không nhận raw key;
  estimate hiện hành +20% gas headroom, block gas/fee/cumulative-budget/balance
  và pending/latest/expected nonce gates cho **mỗi** transaction.
- `sepolia_cli.mjs`: từ chối output cũ, journal fsync/atomic rename trước/sau send.
  `SIGNED` giữ hash tính từ signed bytes trước broadcast; khi response mất/sai,
  trạng thái này **không chứng minh chưa gửi**. Đối chiếu hash/sender/nonce/chain
  với custodian; không tự resend/resume, không lưu raw signed bytes hoặc secret.
- `deploy_sepolia.mjs`: explicit chain/source approval, từ chối tracked source
  dirty, grant→audit→renounce→audit→delegate→audit→fund→audit; K2 canonical receipt.
- `check_roles_sepolia.mjs`: read-only source/constructor/runtime/ABI/admin/history
  và operation audit tại confirmed H và tip, không bỏ qua khoảng K2.
- `preflight_sepolia.mjs --accounts - --output <new-report>`: optional synthetic
  read-only remote estimate + **owned disposable fork**, không signer/broadcast.
  Fork và state overrides không phải bằng chứng deployment testnet.
- `node --test tests/smoke/sepolia.test.mjs`: role-map/network/K2/nonce/signing/
  journal và fail-closed bootstrap trên chain **synthetic**, không gọi là Sepolia PASS.

Chuỗi identity: **signed raw bytes → keccak256 → journal SIGNED → broadcast
response cùng hash → SUBMITTED → hai canonical receipt reads → CONFIRMED_K2**.
Hash response hợp lệ khác hoa/thường được chuẩn hóa về lowercase; hash sai
đối tượng/sai độ dài/null hoặc response mất đều dừng, không dùng response đó để
chọn receipt. Đây là transaction hash, không phải descriptionHash/proposalId;
không normalize lại description, không đổi hash contract/frontend/backend.

Gate K2 tiếp tục yêu cầu hai receipt cùng transaction hash, block number/hash/index
khớp và `canonical.transactions[index]` đúng identity. Mismatch receipt giữ
`SUBMITTED`; mismatch/mất response broadcast giữ `SIGNED` cùng hash local.
Manifest chuyển `FAIL_STOP_NO_AUTOMATIC_RETRY`, không ghi receipt funding/K2.
Hai regression tách biệt giữ actual funding ở head với **0 descendants**:
receipt delegation bị thay và response submission delegation bị thay.
K/nonce/gas/role/source guards không bị nới.


Sau khi toàn checklist bên dưới được owner xác nhận công khai và báo TV1 trước broadcast,
operator giữ file ngoài Git, mode0600: public accounts map
(`format=dao-budget-sepolia-accounts-v1`, `chainId=11155111`,
`approvedSourceCommit`, `signerOwner`, chín `accounts`) và sáu keystore entries
A/B/C/D/funding/deployer, mỗi entry có `path` và inherited `passwordFd>=3`.
Không đặt password trong argv/env. Chỉ tại terminal owner được cấp quyền:

```bash
node scripts/deploy_sepolia.mjs \
  --accounts "$ACCOUNTS" --keystores "$KEYSTORES" --output "$NEW_MANIFEST" \
  --approve-chain 11155111 --approve-source "$APPROVED_SHA" \
  --max-fee-wei "$APPROVED_FEE_CAP" --max-total-cost-wei "$APPROVED_TOTAL_BUDGET"
node scripts/check_roles_sepolia.mjs --manifest "$NEW_MANIFEST"
```

Không chạy hai deploy process hoặc dùng signer cho giao dịch khác trong campaign.
Không retry journal lỗi: đối chiếu sender/nonce/chain/receipt với custodian trước.
Partial renounce không có general recovery guarantee; có thể phải redeploy.

## Checklist công khai trước khi gửi (#20)

**Checklist lịch sử 26/11/2026, không là current request:** các ô map/custody/
funds chưa tick bên dưới giữ observation lúc đó, không phủ nhận accepted scope
hoặc current duty ACK đã đối chiếu ở đầu tài liệu. Dùng governing matrix §6 và
claim-specific current gaps, không gửi lại checklist này để xin ACK trùng.

Owner/operator đã được TV4 `@dung0611` nhận, TV2 `@daongocuong` phối hợp packet;
**không mặc định TV1/TV2/TV4 đang giữ signer**. Mỗi mục cần người xác nhận + evidence công khai,
hoặc ghi chưa có + người xử lý; giữ yêu cầu #20 hiện có, không tạo request trùng:

- [x] Owner/operator nhận trách nhiệm và chọn source preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**;
      đây không phải final broadcast approval; compiler/artifact/ABI phải cùng checkout.
- [ ] Chín địa chỉ public khác nhau: A/B/C/D/funding/deployer/caller/recipient/outsider.
- [ ] Tên custodian **riêng từng signer** A/B/C/D/funding/deployer; xác nhận
      custody an toàn và exclusive-use trong lượt deployment.
- [x] Đường remote chung đã triển khai và review: signer bảo vệ, chainId guard,
      receipt canonical K2, journal bền vững, nonce pending/latest/expected,
      dừng và reconcile khi send mơ hồ; không tự resend.
- [ ] Native balances tại H/hash, estimates theo map thật và headroom; gas limit,
      fee cap từng transaction và tổng native budget **bằng số, có đơn vị**;
      người nạp gas và xác nhận đủ tiền cho từng signer.
- [ ] Explicit broadcast authorization riêng của user **và** owner gắn đúng full SHA/map,
      Sepolia11155111/PublicNode/K2, numerical fee cap/budget và phạm vi campaign.

Không yêu cầu hoặc công khai private key, seed, keystore, password, token hay
RPC secret. Quyền xử lý repository không phải quyền tiêu gas của signer.
TV1 `@nvdungmim` review remote path và role audit; TV4 giữ nghiệm thu/evidence.

## Bằng chứng sau khi được cấp quyền và triển khai

Giữ một manifest public: SHA, chain/genesis, năm địa chỉ và creation block/txHash,
compiler/ABI/runtime hashes, K2, cấu hình và public actor map. Audit constructors,
links, runtime, role-admin graph và toàn bộ grant/revoke/renounce/operation history
**trước renounce**, trước funding và sau seed. Final authority: Timelock giữ
Treasury admin/spender; Governor giữ proposer/executor/canceller; Timelock self-admin.
Không có operation bootstrap tồn đọng hoặc executor zero mở.

Trên cùng deployment, chứng minh một proposal **Executed** (A+B=700 For, chi
1000 BUD, Treasury còn 9000 BUD) và một **Defeated** (ví dụ D=100 For, thiếu quorum).
Chờ voting delay/period/timelock bằng thời gian thật; warp/fork/local receipt không
thay thế. Nối requestId/proposalId/operationId với receipts/events/balances cùng
H/hash, rồi worker/API/UI.

## Kết luận

Probe không signer và helper remote chung đã chuẩn bị; security review đúng scope
đã nhận. Deployment/nghiệm thu #20 vẫn **BLOCKED** bởi các technical/evidence/operational
gates hiện hành ở đầu tài liệu, không bởi blanket owner/manager ACK thiếu.
Actual manifest/constructor/runtime/final roles/bootstrap history và real-time
Executed + Defeated chưa có. Không có broadcast hoặc rehearsal mới trong cập nhật docs.
SSH/OpenStack ngoài scope: không provision VM/apply Terraform hoặc sửa hạ tầng chung.

