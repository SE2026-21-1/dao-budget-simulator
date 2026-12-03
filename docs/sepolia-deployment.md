# Sepolia — chuẩn bị chung và điều kiện triển khai

## TV4 — chuẩn bị hiện hành 03/12/2026

Latest read-only candidate: [refresh02](evidence/sc10-half-gwei-20261203/refresh-02/refresh-report.json),
17:15UTC/H12264299, quote46wei/pending43, same0.05ETH/nonce0/0 and unchanged
0.0386399175ETH budget. Exact packet deadline/hash and remaining human gates
in [addendum](evidence/sc10-half-gwei-20261203/README.md); no live authority.


### Addendum hiện hành — phương án0.5gwei trong0.05ETH, chưa authority

[Packet0.5gwei riêng](evidence/sc10-half-gwei-20261203/README.md) giữ sourcee17,
mapchecksum và toàn bộ77279835padded gas/+20% từngtx. Tổng reserve
0.0386399175ETH gồm6native fees0.00074661; không cộng trùng funding values
0.002038753ETH. Proposed deployer gross funding outflow0.002785363ETH,
own12tx reserve0.0358545545, remainder lower bound0.0113600825ETH.
Không cần topup theo phép tính này; chưa actual campaign funding hoặc quyền chi.

Fresh read-only16:26:26–16:27:08UTC03/12/H12264091/hash
`0x73445c2c380571fc3c5e73258bfcacfe562165c224826989c4251562052eaf0a`:
deployer0.05ETH,8balances0,9nonce0/0/code0x. Quote53wei/pending basefee52
fits500000000wei cap tại snapshot.6native estimates vẫn207391/+20%248870;
Governor29437589/+20%35325107/padded call PASS bằng explicit hypothetical
prestate tại H mới, không actual deployment/mempool/inclusion proof.

Prefunds0–5 ⇒ CREATE6–10 giữ conditional addresses của full-fork packet.
Reuse17+7audit/evidence; không rerun toàn campaign. Quote expiry16:32:07.753UTC
đã hết; exact fresh packet/hash/deadline cần review lại trước mọi human signing.
[Lệnh human chưa chạy](evidence/sc10-half-gwei-20261203/human-commands.md)
phân biệt helper funding mới với deployment sourcee17. New helper review,
explicit authority, off-machine backup/exclusive-use vẫnPENDING; local backup
chỉ human-reportedBACKUP_VERIFIED. #20 OPEN/BLOCKED, backend manifest fields pending.
Các section1gwei/first-GOV/public-readiness dưới đây giữ snapshots lịch sử,
không thay cap đề xuất mới hoặc tự cấp authority.


### Hiện hành — full owned-fork gas/funding preparation

[Full simulation/current human review packet](evidence/sc10-full-fork-budget-20261203/README.md)
đã chạy17bootstrap và7demo trên fork riêng, không triển khai Sepolia. Sourcee17,
mapSHA256edfcd6e5…9c87d giữ nguyên. Fork H12263874/hash
`0xabf4b2da7bf95fa9421096bc7141cf2017ea58f5cf8b47de8bb5e0d5662d2834`;
fresh real observation15:39:11UTC/H12263891 vẫn deployer0.05ETH,9nonce0/0.
Remote hypothetical state/time estimates và padded calls được tách khỏi local
receipts, real balances và funding giả lập; proxy không forward remote mutations.

Unchanged role/history/receipt K2+tip gates PASS. Executed700For/quorum200,
chi1000BUD/Treasury9000; Defeated100For<200 bằng local time travel, không real-time
Sepolia acceptance. Anvil1.8.5 transfer estimator21000 không được dùng làm budget;
remote207391/+20%248870. Failed fee-oracle run giữ nguyên; cap/source guards không
nới. Fork/process/socket identity đã verify và chỉ owned resources được cleanup.

**Đề xuất**, chưa authority: cap1gwei;24campaign gas reserve0.075786615ETH,
6native-funding fees0.00149322ETH, tổng0.077279835ETH. Proposed deployer funder
cần cap-reserve topup0.027279835ETH so với0.05; tại quote245wei/gas cùng gas
chỉ là arithmetic0.000000018933559575ETH, không future price guarantee.
6prefunds nonce0–5 trước bootstrap làm CREATE đổi thành6–10, không giữ0–4.
Các addresses/proposals/unsigned funding amounts đầy đủ trong packet để human review;
không actual manifest/backend addresses hoặc actual native transfers.

Quote15:39:11UTC TTL5phút đã hết; phải refresh trước funding/signing và khi drift.
Local backup BACKUP_VERIFIED human-reported, off-machine/exclusive-use PENDING.
#20 OPEN/BLOCKED; chưa ký/fund/deploy/broadcast/repin hoặc thay hệ thống đang chạy.
Các phần10:06/09:29 bên dưới là snapshots trước grant simulation mới.


### Hiện hành — faucet confirmed và estimate GOV đầu tiên

Grant mới của human chỉ mở thêm transaction/receipt reads, `eth_gasPrice` và
**đúng một GOV constructor estimate**, không mở các estimate/fork/override khác.
[Current bounded preflight/raw evidence](evidence/sc10-first-gov-preflight-20261203/README.md):
03/12/2026 10:06:48.828–51.989UTC, H12262425/hash
`0x6d1980f9ad4674ae9db354f4acb76fdb5bc792b3f0a2289d162e348a0ac5ef13`,
canonical recheck PASS. Faucet tx `0x7cea0781cdd089cd47311e5b3519190ee2d22999c4ece294c80cc9f5642bef44`
SUCCESS/block12262380,47descendants tại capturedtip12262427; deployer balance
50000000000000000wei, latest/pending nonce0/0.

GOV9860byte initcode/artifact/sourcee17 và actors khớp packet: estimate11866345gas,
+20%14239614gas; quote **146wei/gas**, padded cost2078983644wei
(0.000000002078983644ETH). Chỉ constructor đầu tiên được cover ở quote này;
không final fee cap, admission proof, actual gas spent hoặc budget toàn12tx/campaign.
16remaining bootstrap unsigned drafts +7demo plans chỉ encode offline; estimates,
public proposal context/lifecycle và per-sender requirements còn UNKNOWN/pending.

Local backup **BACKUP_VERIFIED human-reported**; off-machine backup và exclusive-use
PENDING riêng. Không backup/private/signer inspection, ký/chuyển ETH/deploy/
broadcast/repin hoặc server action. #20 vẫn OPEN/BLOCKED. Những snapshot public
readiness09:29 bên dưới giữ lịch sử; không thay current preflight này.


### Cập nhật sau human validation và actual public map

Human báo offline normalization/export/validation PASS, exit0; custodian đã chọn
**dung0611**. Agent chỉ đọc public accounts.json được chỉ định và xác minh độc lập
raw SHA256 **edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d**,
schema/chain11155111/sourcee17 và9distinct nonzero checksum-valid addresses.
Không đọc private directory/keystore/config/password hoặc gọi signer loader.

[Current public packet, raw RPC và giới hạn](evidence/sc10-public-readiness-20261203/README.md):
conditional chain/balance/latest-pending nonce grant đã áp dụng;32method calls
qua đúng PublicNode,09:29:17.849–19.377UTC ngày03/12. H12262266/hash
`0xbbaf6f2d842ad6371da47f058856470480843da969d8236b5b69ebcc14c62364`,
canonical recheck PASS. Cả9balances/latest/pending nonces measured0 trong giới
hạn ghi nhận; không UNKNOWN và không là bảo đảm tương lai/global mempool.

Backup/exclusive-use **PENDING**; human unlock PASS không tự xác nhận chúng.
Native ETH preparation do dung0611 phụ trách, actual faucet/funder/source UNKNOWN.
[Instantiated custody](evidence/sc10-public-readiness-20261203/custody.json) /
[native funding](evidence/sc10-public-readiness-20261203/native-funding.json) bind
actual digest; generic templates giữ nguyên. Gas17bootstrap+7demo theo sender
và request constructor/fee chỉ **chuẩn bị review, NOT AUTHORIZED/NOT RUN**.
Không chạy lại tạo ví/init/normalization/export chỉ để tạo evidence mới.

Backendad92 `npm run build` exit0; VM dao-demo-01 nay running lúc09:38:21UTC.
SSH bị chặn bởi strict host-key trust, không bypass/đọc private SSH files hoặc
thực thi remote command. Không đổi Anvil/DB/volume/tunnel/domain. Registration
chỉ thêm accounts digest; contract addresses/startBlock/name/DBid/publicationH
vẫn pending, không dùng actor addresses hoặc observationH thay deployment.
**#20 OPEN/BLOCKED**, chưa ký/chuyển ETH/deploy/broadcast/repin.

### Các bước chuẩn bị trước public map — giữ để tham chiếu

Các nhận định MISSING/UNKNOWN/chưa RPC hoặc server shut-off bên dưới là snapshot
trước packet mới ở trên, không thay kết quả hiện hành và không yêu cầu tạo lại ví.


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

### Public readiness hiện hành — UNKNOWN, không measured0

Ngày03/12 rà public tracked docs/templates và complete issue inputs #6/#7/#16/#20/#44,
PR52/62 cùng GitHub searches `accounts.json`/`funder`: chưa actual packet trong searchedscope.
[TV2 latest7337159922](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7337159922)
và [trusted-terminal handoff7255907561](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7255907561)
giữ cùng kết luận. Không truy cập secret files hoặc tự tạo/decrypt ví thật.

| Public input | Giá trị hiện tại | Human handoff |
|---|---|---|
| `accounts.json`:9distinct nonzero A/B/C/D/funding/deployer/caller/recipient/outsider + raw-file SHA256 | UNKNOWN / actual file MISSING | dung0611+human custodian theo exact reviewed01fe9d0guide§§2–4; chỉ trả publicJSON và checksumpublicfile sau local validation |
|6bootstrap custodians, safe backup/exclusive-use/unlock/address-validation readiness từng role | UNKNOWN | Từng custodian xác nhận public; không keystore/privatepath/password/key/seed/rawsignedtx |
| Caller custodian/backup/exclusive-use/signingpath/nativegas readiness riêng | UNKNOWN | Caller custodian, không dùng bootstrap6status thay caller |
| NativeETH publicfunder hoặc faucet/source, responsiblehuman/readiness/per-senderplan | UNKNOWN | TV2/nhóm trưởng+funder/operator; BUDfunding≠nativeETHfunder |
| Balances/Hhash/latest-pendingnonces/actual-mapestimates/finalfeebudget | UNKNOWN | Chưa map nên không RPC. Conditionalgrant chỉ chain/balance/nonce sau validmap; estimate/funding/signing/broadcast grants riêng |

Owner/operator **dung0611** và preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**
đã confirmed, không appoint/repin theo Devad92/toolkit/docsHEAD. Human partialfailure: STOP,
giữ encryptedoutputs, không overwrite/rerun/resend. Planning0.12ETH/1gwei/17bootstrap+7demo
không fundedproof; nativefunding transfers và per-senderdeficits chưa chốt.

PR72mergead92/DevpushCI46851625749+fallback46851625494SUCCESS chỉ **SYNTHETIC importer**
compatibility; actual manifest→registration→PostgreSQL→API chưa accepted. BE06 đăng ký4rawindexedroles;
API còn governance_token metadata/registration. Không dùng fixture/Anvil addresses thay map,
không testnetsend/fund/deploy/repin. [Current report/criteria/handoff](report/tv4-qa-devops.md).

### Chuẩn bị tự động đã thực hiện trên máy ký/deploy

Máy `ptdung`, Linux x86_64/kernel7.0.0-44-generic, filesystem ext4; không
`/mnt/c`/NTFS/shared mount. Checkout ban đầu giữ nguyên, không có tracked edits.
Node24.15.0/npm11.12.1 qua `nvm use`; helper `verify-versions.sh` xác nhận đúng
forge/cast/anvil1.8.5, không cần cài lại hoặc đổi pin.

| Checkout đã chuẩn bị | Exact source | Chức năng |
|---|---|---|
| `$HOME/dao-sc10-toolkit-01fe9d0` | `01fe9d0d652d02417d87eb871cbd24d0a35eda5a` | Locked install và hai CLI `--help`; không chạy init/export/unlock |
| `$HOME/dao-sc10-deploy-e17ef61` | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` | Locked install, recursive pinned submodules, contract artifact build |
| `$HOME/dao-sc10-backend-ad92d11` | `ad92d11dab8c137830a6d78a47d94e4c8db861f1` | Source backend hiện hành/PR72, install và CLI help; không là deployment pin |

Exact toolkit guide đã đọc đầy đủ. Hai tên private-set chuẩn20261128/20261203 chỉ
được kiểm tra **tồn tại hay không**, đều chưa tồn tại; không tạo/đọc private layout.
Nếu người dùng thấy bộ có sẵn sau đó: STOP, custodian tự đối chiếu, không
overwrite/xóa. [Các lệnh human-only §§2–3](sepolia-account-preparation.md#2-reserve-layout-và-tự-tạo-9-encrypted-keystores)
vẫn chỉ custodian chạy tại terminal riêng. Chỉ gửi public accounts.json/raw SHA256,
[custody/caller readiness](examples/sepolia-custody.template.json) và
[native ETH source/per-sender readiness](examples/sepolia-native-eth.template.json);
hai readiness templates không phải input của loader.

Build production artifacts thực chạy tại exact e17:

```bash
cd "$HOME/dao-sc10-deploy-e17ef61"
nvm use
forge build --locked --threads 1 \
  contracts/GovernanceToken.sol contracts/BudgetToken.sol contracts/Treasury.sol \
  contracts/BudgetGovernor.sol contracts/ITreasury.sol
python3 scripts/check.py
```

Exit0, compiler0.8.37+commit.f401782d/Osaka/optimizer200. `loadProject` chỉ đọc
source/artifacts, xác nhận metadata/source closure và full shared ABI của cả năm
contract;10 module toolkit khớp deployment source bằng bytes, không gọi loader.
Runtime template chưa patch immutable **không** là deployed runtime. Lần
`forge build` toàn checkout trước đó vượt wrapper180s khi compile84files, không
nhận PASS; build56production/dependency files hoàn tất6.91s, không đổi compiler,
optimizer/EVM, assertions hoặc guard. Không chạy campaign/test/deployment entrypoint.
[Raw commands/exits và artifact hashes](evidence/tv4-sepolia-preparation-20261203/README.md).

### Máy backend khác máy ký/deploy

[Handoff Sepolia ứng dụng](be06.md#sepolia-issue20--chuẩn-bị-ứng-dụng-không-chạy-deployment)
giải thích importer4rawroles, metadata5roles gồm governance_token và DB identity
thực trả về. [Indexer pending config](examples/sepolia-indexer.template.json),
[API env pending](examples/sepolia-api.template.env) và
[registration pending](examples/sepolia-registration.pending.json) cố ý chưa
runnable; không dùng Anvil address/startBlock/deploymentId hoặc fake `DEPLOYED_K2`.

Lần kiểm tra server hiện hữu chỉ đọc: libvirt xác nhận đúng UUID của
`dao-demo-01` đang **shut off**, SSH agent-only/strict-host-key tới endpoint lab
timeout, exit255. Không mở private key file, không start/stop/restart trong lượt
chuẩn bị này, không sửa demo Anvil/DB/volume/tunnel/domain. Quyền vào backend,
database mới cô lập và actual Sepolia manifest vẫn PENDING; local preparation
không phụ thuộc truy cập server và không chứng nhận PostgreSQL/runtime đã sẵn sàng.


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

Owner/operator đã được TV4 `@dung0611` nhận, TV2 `@daongocuong` phối hợp packet;
**không mặc định TV1/TV2/TV4 đang giữ signer**. Mỗi mục cần người xác nhận + evidence công khai,
hoặc ghi chưa có + người xử lý; giữ yêu cầu #20 hiện có, không tạo request trùng:

- [x] Owner/operator nhận trách nhiệm và chọn source preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**;
      đây không phải final broadcast approval; compiler/artifact/ABI phải cùng checkout.
- [ ] Public `accounts.json`: chín địa chỉ khác nhau, nonzero A/B/C/D/funding/deployer/caller/recipient/outsider và raw-file SHA256.
- [ ] Custodian **từng signer** A/B/C/D/funding/deployer xác nhận safe backup,
      exclusive-use và unlock/address-validation readiness; caller custody/signing-path/native-gas readiness riêng.
- [ ] Native SepoliaETH public funder address hoặc faucet/source, responsiblehuman/readiness,
      per-sender funding plan; không lấy BUD `funding` làm nativeETHfunder.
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
đã nhận. Deployment/nghiệm thu #20 vẫn **BLOCKED**: owner checklist chưa đủ,
actual manifest/constructor/runtime/final roles/bootstrap history và real-time
Executed + Defeated chưa có. Không có broadcast hoặc rehearsal mới trong cập nhật docs.
SSH/OpenStack ngoài scope: không provision VM/apply Terraform hoặc sửa hạ tầng chung.

