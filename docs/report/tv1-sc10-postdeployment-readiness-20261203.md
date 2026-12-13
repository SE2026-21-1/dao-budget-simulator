# TV1 — SC10 post-deployment readiness, 03/12/2026

**READY TO RECEIVE DEPLOYMENT EVIDENCE; SEPOLIA ACCEPTANCE BLOCKED / NOT RUN.** Đây là readiness report, không release approval. Không thay contract, ABI, governance parameters, deployment pin, PR73/PR75 hoặc evidence đã nghiệm thu. Lượt chuẩn bị không RPC, private-wallet access, ký, broadcast, deployment, push, approve hay merge. Publication được user cho phép riêng: chỉ documentation commit/push/PR targeting Dev; không approve/merge và không cấp quyền RPC/giao dịch.

## 1. Exact provenance và trạng thái hiện hành

| Nguồn | Revision / giới hạn |
|---|---|
| GitHub fetch `origin` | Dev `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`, merge PR74; đọc snapshot riêng, không checkout/merge vào working tree |
| Working tree trước lượt | `83301112c10bcc60635e7ec7180f8049f75d4ba9`, branch `feature/tv1-sc06`, status sạch; không dùng source cũ này làm deployment authority |
| Deployment preparation, KHÔNG repin | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` theo [Issue20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20); owner/operator `dung0611` |
| Latest public evidence, không phải deployment | `62af8f3e803ebf6b0d8004542748f7dd0269bc77`, [first-GOV packet](https://github.com/SE2026-21-1/dao-budget-simulator/tree/62af8f3e803ebf6b0d8004542748f7dd0269bc77/docs/evidence/sc10-first-gov-preflight-20261203) |
| Public-map predecessor | `f693e0d6b07d8e06756f53b420e248134d3b3774`, [public readiness](https://github.com/SE2026-21-1/dao-budget-simulator/tree/f693e0d6b07d8e06756f53b420e248134d3b3774/docs/evidence/sc10-public-readiness-20261203) |
| Account toolkit, không phải deployment pin | `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`; compatibility PR75 là TV4, không sửa/review lại trong lượt này |
| Toolchain tại deployment pin | Node24.15.0, Foundry1.8.5, solc0.8.37+commit.f401782d, Osaka, optimizer200; OZ5.4.0 `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`; forge-std `f3dae6e6ee381f25eb6a246f7da9b85c91a68219` |

Publication provenance: fetch trước khi publish vẫn trả Dev `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`, đúng reviewed source. Branch `docs/tv1-sc10-postdeployment-readiness` được tạo từ revision này trong isolated worktree; report local trên `feature/tv1-sc06` giữ nguyên. Các trạng thái Issue20/44 và observations dưới đây thuộc snapshot lúc chuẩn bị, không phải phép đo mới khi publish. Không gán focused checks cho source mới hoặc đưa What-if vào core release.

Đã đọc Dev, current body/comments #20 và current #44 cùng deployment/SC10 requirements, production contracts, scripts và accepted evidence. Đối chiếu Git bytes pin→Dev: `contracts/`, `shared/abi/`, `foundry.toml`, `foundry.lock`, `governance_local.mjs`, `governance_operations.mjs`, `governance_sepolia.mjs`, `deploy_sepolia.mjs`, `check_roles_sepolia.mjs`, `check_sepolia_readonly.mjs`, `preflight_sepolia.mjs`, `sepolia_cli.mjs`, `receipt.mjs`, `smoke_lifecycle.mjs` không đổi. **`package-lock.json` có đổi**: không coi toàn bộ Dev/provenance/artifacts là deployment pin. Audit phải chạy từ checkout exact e17 với recursive dependencies/artifacts của chính checkout đó.

Source authority cụ thể: `contracts/GovernanceToken.sol:15–32`, `BudgetToken.sol:9–10`, `BudgetGovernor.sol:40–85`, `Treasury.sol:24–43`; `scripts/governance_local.mjs:12–23,158–167,318–476`; `scripts/governance_sepolia.mjs:8–11,81–104,143–235`. Các path ở phần kỹ thuật là **tại pin e17**, không mặc định file trên branch local. [Browse exact pinned source](https://github.com/SE2026-21-1/dao-budget-simulator/tree/e17ef61a8a51518005c38b0808cdc06fe7a68bbf).

Latest #20 supersedes đoạn “missing public map” trong các docs lịch sử: đã có actual public map, raw SHA256 `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`, owner dung0611. Evidence bên ngoài lượt này ghi H12262425/hash `0x6d1980f9ad4674ae9db354f4acb76fdb5bc792b3f0a2289d162e348a0ac5ef13`, UTC10:06:48.828–10:06:51.989Z: deployer0.05ETH, tám account khác0wei, latest/pending nonce0/0. Chỉ first GOV constructor được estimate11866345gas, padded14239614gas, quote146wei/gas; không phải146gwei. Đây là historical bounded observation, **không đo lại ở lượt này**, không full campaign-funded proof hoặc current-state guarantee. Local backup là human-reported; off-machine backup/exclusive-use còn PENDING.

[Issue44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44) vẫn NOT RELEASE-READY; core-only/What-if defer mới là đề xuất nhóm, chưa selected release. Current Dev tiến hơn SHA trong body #44; không lấy body cũ thay Git ref vừa fetch. Không nâng accepted local/CI thành testnet acceptance.

## 2. Deployment configuration đối chiếu production

| Thành phần | Expected từ authoritative source | Nhận xét nghiệm thu |
|---|---|---|
| GOV | 1000×10^18; A/B/C/D=400/300/200/100×10^18;18decimals; timestamp clock | Constructor mint một lần; opt-in delegation, không tự delegate |
| BUD | 20000×10^18 mint cho funding;18decimals | funding không phải native ETH funder theo mặc định |
| Treasury constructor | BUD address, deployer bootstrap admin | Không tự grant spender cho deployer |
| Timelock constructor |120seconds, proposers=[], executors=[], admin=deployer | OZ tự grant admin cho Timelock; Governor được grant sau creation |
| Governor constructor | GOV, Treasury, Timelock | Không có Ownable `owner()`/ownership handoff; kiểm links và authorization graph, không gọi getter owner không tồn tại |
| Voting | delay60s; period300s; threshold50×10^18 | Threshold đọc past votes tại clock−1; delegate trong cùng timestamp chưa đủ |
| Quorum |20/100 past total supply=200×10^18 | For+Abstain≥200; For>Against; đọc tại proposal snapshot |
| Action restriction | Đúng1 Treasury.disburse(bytes32,address,uint256),100-byte calldata, native value0 | Recipient≠zero/Treasury, amount>0; không proposal thay roles/settings |
| Treasury authority cuối | DEFAULT_ADMIN_ROLE và SPENDER_ROLE chỉ Timelock | Governor/EOA/deployer không chi trực tiếp |
| Timelock authority cuối | DEFAULT_ADMIN_ROLE chỉ self; PROPOSER/EXECUTOR/CANCELLER chỉ Governor | Zero-address executor không mở; role admins là DEFAULT_ADMIN_ROLE |
| Bootstrap |5creations→5grants→full bootstrap audits→2renounces→final audit→4self-delegations→audit→seed10000BUD→audit |17tx: deployer12, A/B/C/D mỗi người1, funding1. Treasury và funding cuối bootstrap mỗi bên10000BUD |
| Network | chain string11155111; PublicNode; K=2descendants | Genesis `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9`; không consensus-finality claim |

Không thấy configuration mismatch trong scope đọc. Chưa có deployed instance để xác nhận runtime/state thực. Không đổi pinned source hoặc tham số nhằm rút ngắn demo.

## 3. Existing tools/evidence — reuse, không xây lại

| Có sẵn | Phạm vi dùng / không được suy diễn |
|---|---|
| `check_roles_sepolia.mjs --manifest <public-manifest>` | Read-only entrypoint, chỉ nhận modeSEPOLIA/statusDEPLOYED_K2. `checkSepoliaRoles` audit H=head−2 và tip, reread anchors |
| `auditGovernanceRoles` trong `governance_local.mjs` | Exact source/compiler/artifact/ABI provenance, creation input+constructor/sender/value/receipt/address, normalized runtime theo immutable references, links, supplies/decimals/clock/threshold/quorum/delays, role-admin graph/complete historical holders |
| `governance_operations.mjs` + canonical receipt replay | Bootstrap operation/history và governance-linked operations; đối chiếu getLogs với receipts để phát hiện omitted role/operation logs; không cần viết role-auditor mới |
| `deploy_sepolia.mjs`, `sepolia_cli.mjs`, `waitConfirmed` | Explicit chain/source approval, keystore-only signing path, journal SIGNED→SUBMITTED→CONFIRMED_K2, canonical receipt identity/membership; chỉ owner được ủy quyền chạy |
| `check_sepolia_readonly.mjs` | RPC/Osaka/artifact preflight; không phải deployed contract acceptance |
| `preflight_sepolia.mjs` | Có owned disposable fork, impersonation/state changes/local tx; **không chạy như một read-only quote tool** |
| `smoke_governance.mjs`, `smoke_treasury.mjs`, local deploy/check-roles; `tests/smoke/sepolia.test.mjs` | Local/synthetic evidence, không remote demo runner; không trỏ sang Sepolia hoặc rerun để tăng count |
| First-GOV packet `remaining-estimate-review.json` | Đã có17bootstrap drafts/7demo ABI plans;16remaining bootstrap estimates chưa được chạy. Reuse, không tạo lại encoder. CREATE predictions KHÔNG phải deployed addresses |
| `indexer/be06/manifest.ts`, `docs/be06.md`, existing registration/import/worker/API flow | Reuse TV2 handoff; synthetic Sepolia manifest compatibility PR72 đã có, không viết importer mới |

Accepted evidence giữ nguyên: [SC09 review](../reviews/sc09-backend-data-review.md), [SC09 verification](../evidence/sc09-20261128/verification.json), [TV1 report](tv1-smart-contracts.md), [SC06 handoff](../sc06-handoff.md), [TV4 acceptance](../evidence/tv4-20261126-acceptance.md). Security scope đã có TV1 approval [6037012460](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6037012460); local governance/SC06/same-H/attack/invariant evidence chỉ có giá trị source/scope gốc. Không rerun/re-audit các campaign đã accepted.

## 4. Remaining SC10 gaps và minimal remediation

1. **Actual deployment chưa có:** cần completed public manifest/receipts/deployed addresses và exact artifact/source binding từ TV4. Không dùng predicted addresses, Anvil receipts hoặc faucet receipt thay contract deployment.
2. **Audit không đủ để tự kết luận bootstrap thành công:** final role auditor có thể chạy trước funding; nó kiểm seed *nếu đã có* nhưng không assert final `delegates/getVotes`, final account balances hoặc receipt completeness của cả17tx. Bổ sung checklist read-only bên dưới; không sửa pinned auditor. Đây là verification gap, chưa phải contract defect.
3. **Demo packet chưa executable:** đã có7ABI plans nhưng thiếu frozen description/requestIds/actions/actual proposalIds/operationIds/lifecycle states và approved demo signing path. Hoàn thiện packet từ actual manifest; không viết remote transaction runner mới trong lượt này.
4. **Real-time Executed+Defeated và blockchain→Indexer→PG→API→UI chưa có:** mandatory acceptance sau deploy, không được thay bằng offline simulator hoặc accepted local campaign.
5. **Human/authorization gates:** per-sender budget/funding, off-machine backup/exclusive-use, caller readiness, exact campaign authorization và backend access/registration còn thiếu. First-GOV affordability không giải quyết16steps còn lại.

Nếu actual acceptance phát hiện contract/script defect: ghi exact SHA/tx/H/error, dừng dependent steps, đề xuất smallest fix + focused tests; thay source cần peer/owner disposition và **explicit repin approval**, không tự hotfix deployment.

## 5. Post-deployment acceptance checklist

### A. Read-only — phải được cấp quyền RPC riêng; CHƯA chạy

- [ ] Nhận **public** manifest + raw digest, exact full source SHA, raw accounts-map digest, five deployed addresses/creation blocks/hashes, source/compiler/dependency/ABI/artifact hashes. Không nhận keystores/private paths/raw signed bytes.
- [ ] Schema expected: format `dao-budget-sepolia-governance-v1`; chainId`11155111`; network exact SEPOLIA policy; confirmations`2`; mode`SEPOLIA`; status`DEPLOYED_K2`; sourceCommit, provenance, testnetScripts, roleMap, accounts, config, contracts, receipts, transactions, scanFromBlock, preRenounceRoleCheck, preFundingRoleCheck, roleCheck, gas. Mỗi contracts[GOV/BUD/Treasury/Timelock/Governor]: address/deploymentBlock/transactionHash/abiVersion. Partial journal/fork/failure không là completed deployment.
- [ ] Đối chiếu17expected tx labels/senders/nonce dependencies với journal/receipts; mỗi tx có status success, hash/block/index/canonical membership và≥2descendants, không record SIGNED/SUBMITTED/ambiguous còn treo. Five creation inputs đúng constructors; scanFromBlock=min creation block, không block của faucet/current head.
- [ ] Chạy existing check-roles từ **exact e17 checkout**, artifact/compiler/deps khớp manifest; lưu stdout mới, exit code, audit H/hash/tip. Lệnh tương lai: `node scripts/check_roles_sepolia.mjs --manifest "$PUBLIC_MANIFEST" > "$NEW_AUDIT_REPORT"` với output mới, không overwrite evidence. Auditor replay tất cả receipts trong deployment→H range; chạy sớm sau deployment, thống nhất bounded range/provider allowance, không gọi đó là một probe rẻ.
- [ ] Contract code khác0, identity+constructors+links đúng; normalized runtime loại đúng compiler immutable ranges và getter links đúng. Không chỉ so raw artifact runtime hash có immutable placeholders.
- [ ] Tại **cùng confirmed H/hash trước demo**, đọc GOV/BUD totalSupply/decimals; GOV balance A/B/C/D=400/300/200/100; `delegates(account)==account`; `getVotes` tương ứng. Đọc `getPastVotes(account,t)` tại t<clock sau delegation checkpoint nếu cần threshold readiness. Xác nhận bootstrap delegate receipts/events, không delegate lại vô ích.
- [ ] Treasury BUD=10000×10^18; funding BUD=10000×10^18; recipient baseline ghi thực tế; other allocations đối chiếu Transfer history nếu có tác động ngoài campaign. `paidRequests(R_exec)==false` cho request mới. Current native balances/nonces là observation riêng, không suy từ BUD.
- [ ] Governor token/treasury/timelock links, name/CLOCK_MODE/clock, votingDelay/Period/threshold/quorum; Timelock getMinDelay; role holders/admin graph đúng §2. Deployer đã mất admin; outsider/zero/Governor không có Treasury spender; không bootstrap operation tồn đọng.
- [ ] Nhận đủ pre-renounce/pre-funding audit records và lịch sử role/operations; role holders cuối không đủ. Không chạy lại deploy/renounce để “sửa” evidence thiếu.
- [ ] So manifest config với getters và exact source, không dùng manifest làm expected authority duy nhất. Lưu raw calls/results và request block anchors; reread canonical H/hash sau đo. H=head−2 chỉ depth policy, không finalized checkpoint.
- [ ] Sau demo, kiểm current balances/votes/paid flags tại publicationH mới và historical bootstrapH riêng; không áp bootstrap balances vào post-spendH.

### B. Transaction acceptance — cần explicit authorization, không tự thực hiện

Mandatory: proposal Executed (1000BUD, A+B700For), proposal Defeated (D100For<200quorum), real-time waits; public receipts/events/balance deltas và integration reconciliation. Duplicate/unauthorized/insufficient checks dùng source-bound accepted evidence + authorized deployed-state `eth_call` khi phù hợp. Reverting on-chain transactions, second duplicate proposal, top-up và retry là **optional extra gas/state scope**, cần duyệt riêng. Không coi một `eth_call` là broadcast/reverted receipt hoặc proof of a new paid proposal.

### C. Human-only / account-custody-funding

Custodians xác nhận off-machine backup và exclusive-use từng signer; caller signing path/gas readiness riêng. Người dùng xử lý faucet/login/CAPTCHA/funding và private terminal. TV4/operator nhận numerical per-sender budgets/fee cap/validity/funding plan; user **và** owner cấp final authority gắn exact source/map digest/chain/RPC/K/tx scope/native budget. Quyền cũ first-GOV estimate không cho thêm RPC hoặc giao dịch ở lượt này. Không agent nào đọc backup/keys/password/seed hoặc ký thay custodian.

## 6. End-to-end demo transaction plan

### Public accounts / dependencies

| Role | Public address từ actual-map packet | Quyền/token và transaction dependency |
|---|---|---|
| A | `0x0E0c689Ee084a070dB5159e2c0767b83e3f88b08` |400GOV; bootstrap delegate1; demo propose+vote2 |
| B | `0x68C2050c27540AA9527bfaF99284C987B1df5332` |300GOV; delegate1; vote1 |
| C | `0xF5e7EfcE7bb736c16b838cB80603751Eb84426AD` |200GOV; delegate1; không cần positive-demo tx |
| D | `0x3502b790a92bd3e2F473466a51e2D60360b7fe12` |100GOV; delegate1; Defeated propose+vote2 |
| funding | `0x3d5078911c9Ae8e547499F6e288260F8765C797F` |20000BUD initial→10000seed; optional top-up từ phần10000còn lại |
| deployer | `0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569` |12bootstrap tx; sau handoff không quyền admin/spender; không demo tx |
| caller | `0x1d00c05a2B6418cf99B728431e9EDfb405F29283` |Queue+execute2 qua Governor; không cần GOV/Timelock role, cần native ETH/custody/approved signing path |
| recipient | `0x8388AecB12F01862Df208F424f781d276927cb2F` |Nhận BUD, không cần ký để nhận |
| outsider | `0x07032517510d2287830113311dcbaC17fD0d7Fd0` |Không có quyền; không outgoing tx trong positive campaign |

Tổng baseline17bootstrap+7demo; native funding transfers/costs tính riêng. Nhu cầu mỗi sender =Σceil(estimate_i×120/100)×approved legacy gas-price cap + authorized native value/reserve; deficit=max(0,required−fresh balance). Không chia tùy ý0.12ETH/1gwei planning; không coi deployer0.05ETH là gas của A/B/C/D/funding/caller. Không cố định nonce theo packet cũ: reconcile latest/pending/exclusive-use trước từng tx, không resend khi ambiguous.

### Freeze transaction identity trước ký

Từ actual deployed configuration, freeze R_exec/R_def distinct bytes32 mới, recipient, amount và **nguyên UTF-8 description v1** theo `docs/contracts.md`/existing SC06 encoder. Không normalize whitespace/Unicode. Action: targets=[actualTreasury], values=[0], calldatas=[disburse(R,recipient,amount×10^18)]. descriptionHash=keccak256(description bytes); proposalId=Governor.hashProposal/getProposalId với đúng arrays/hash; operationId=Timelock.hashOperationBatch cùng arrays, predecessorZeroHash, salt=`bytes20(actualGovernor) XOR descriptionHash` (address bytes được right-pad lên bytes32 theo Solidity, không left-pad như uint160). Reuse ABI encoding, đối chiếu ProposalCreated/CallScheduled, không lấy txHash thay proposalId/requestId/operationId.

### Mandatory sequence

| Bước | Actor / action | Preconditions / evidence |
|---|---|---|
|1 Delegate GOV |A/B/C/D đã self-delegate trong bootstrap |Đọc delegates/current và past votes; chỉ gửi delegate nếu thực sự thiếu **và được duyệt**. Đợi clock timestamp mới sau checkpoint trước propose; không duplicate bootstrap tx |
|2 Create budget proposal |A propose R_exec/1000BUD; D propose R_def/1000BUD với description riêng |Past votes tại clock−1≥50GOV; receipt ProposalCreated, exact ids/actions, snapshot/deadline. Hai proposal không reserve Treasury |
|3 Vote |A+B castVote(P_exec,1); D castVote(P_def,1) |Active: snapshot<clock≤deadline; không vote hai lần; getPastVotes tại snapshot=400/300/100. P_exec700For,0Against; P_def100For,0Against |
|4 Queue |caller gọi Governor.queue cho P_exec |clock>deadline, stateSucceeded, quorum200 đã đạt; P_def phải Defeated và không queue; giữ nguyên arrays/descriptionHash; queue receipt/CallScheduled/ETA/operationId |
|5 Wait Timelock |Không giao dịch để tạo thời gian giả |Clock timestamp≥ETA; read isOperationReady=true; Governor vẫn Queued. Không warp/mine/fork thay real waiting |
|6 Execute |caller gọi Governor.execute, native value0 |Queued+Ready, Treasury≥1000BUD, paidRequests=false; optional authorized eth_call full execute trước ký; canonical success receipt/K2 |
|7 Verify disbursement |Read-only, cùng H/hash sau execution |Governor Executed; operationDone; paidRequests=true; Treasury10000→9000BUD; recipientΔ+1000BUD; funding10000BUD nếu không tx khác. Link ProposalExecuted/CallExecuted/BudgetDisbursed và đúng một BUD Transfer |
|8 Duplicate protection |Read-only first; optional extra transactions bên dưới |Replay executed Governor.execute phải state-revert; **chưa tự chứng minh Treasury RequestAlreadyPaid**. Authorized eth_call Treasury.disburse cùng R từ Timelock address kiểm đúng RequestAlreadyPaid; không signer/impersonation/state override, không gọi đây là actual governance tx |
|9 Insufficient / retry |Optional, separate approval |Không dùng scenario này thay mandatory Executed/Defeated. Chi tiết bên dưới |
|10 Cross-layer |TV1 chain evidence; TV2 worker/PG/API; TV3 wallet/UI; TV4 giữ packet |Cùng deployment/source/chain/ids/confirmed publicationH/hash; không sửa DB để làm khớp |

### Thời gian từ actual configuration, không từ wall-clock phỏng đoán

Với propose block timestamp T: S=T+60, D=S+300=T+360. Tại S vẫn Pending; tại S+1 mới có thể vote; tại D vẫn Active; tại D+1 mới có thể queue nếu thắng. Nếu queue timestamp Q≥D+1, ETA=Q+120. Tại ETA−1 chưa Ready, **tại ETA Ready**. Earliest theoretical execution=T+481seconds (8phút1giây), chưa tính block cadence, K2 receipt waits, operator latency, network failure. Dùng getter/events thực để quyết định, không sleep481s rồi gửi mù. Hai proposal mandatory có thể mở/vote song song; chờ deadline của từng proposal riêng. Delegation cần checkpoint timestamp cũ hơn propose; nếu đã bootstrap xong không delegate lại.

### Optional scenarios — không có quyền thực hiện trong lượt này

- **Full-path duplicate:** proposal khác description/proposalId/operationId nhưng cùng R_exec, amount1000BUD; qua voting/queue/wait bình thường rồi authorized simulation/actual execute. Treasury phải RequestAlreadyPaid; balances/paid flag không đổi; proposal mới vẫn Queued+Ready sau revert, không stateFailed. Với A+B là **5tx** nếu thực hiện cả failure:1propose+2votes+1queue+1failed execute; simulation-only không tiêu transaction nonce/gas on-chain. Không reuse baseline7plans. Actual revert có thể bị wallet estimate chặn; không bypass chỉ để có receipt nếu chưa explicit negative-tx approval.
- **Insufficient-budget:** sau baseline Treasury9000BUD, request mới R_insuff amount9001BUD, A+B vote/queue/wait. Approved eth_call full Governor.execute phải bubble InsufficientBudget(9000e18,9001e18); paidRequests vẫnfalse, proposalQueued, operationReady, không payout event/Transfer. Nếu cần actual failure receipt phải có negative-tx authorization/gas budget riêng.
- **Top-up/retry chỉ khi phê duyệt:** funding chuyển1BUD vào Treasury (9000→9001; funding10000→9999), rồi caller retry **cùng** proposal/actions/hash/operation, không propose/queue lại. Success: Treasury0, recipient cumulativeΔ10001BUD, funding9999BUD; request paid và operationDone. Một success proposal path với A+B là5tx; thêm failed execute1 và top-up1 thành7tx nếu có cả actual failure rồi retry. Fresh balance/authorization trước mỗi tx; không drain Treasury trong mandatory campaign.
- Unauthorized direct Treasury spend/Timelock schedule-execute và early execute: ưu tiên authorized eth_call, assert role/timing errors/state unchanged. Actual outsider tx cần custody/native gas/scope riêng; không mặc định outsider phải ký.

## 7. Blockchain → Indexer → PostgreSQL → API → frontend

TV4 chuyển completed manifest/public digest cho TV1/TV2/TV3. TV1 xác nhận authoritative deployed identities/config trước khi consumer cấu hình. TV2 reuse [latest Sepolia registration runbook](https://github.com/SE2026-21-1/dao-budget-simulator/blob/62af8f3e803ebf6b0d8004542748f7dd0269bc77/docs/be06.md), BE06 importer, isolated target DB/migrations001–005 và registration; không nhập CREATE predictions. Raw indexer có4roles (budget_token, treasury, timelock, governor); API metadata cần thêm governance_token thành5roles cùng verified governance_config. BE06 createMetadata chỉ insert4roles, không tự làm API sẵn sàng. Ghi actual generated numeric DBid, public deployment name, scanFromBlock, chain11155111/K2; không dùng actor map hoặc observationH làm deployment registration. Deployment manifest scanFromBlock là earliest5contracts; raw importer xác định earliest4indexed roles theo source, không sửa manifest để ép hai mốc bằng nhau. TV2/operator cần quyền application/DB/service riêng, approved public host fingerprint/access; không bypass SSH trust hoặc dùng lại shared Anvil services.

Chọn **publication H/hash thực tế** sau execution đã confirmed; worker ingest/process tới H và publication checkpoint phải trùng SQL/API. Đối chiếu chain snapshot tại H: proposal states/snapshot/deadline/votes/quorum, operationETA/ready/done, paidRequests, Treasury/funding/recipient balances; raw receipts/log coordinates, projected proposal/vote/payment/ledger records và checkpoint. Historical contract calls dùng `{blockHash:hashH,requireCanonical:true}` khi source hỗ trợ, không latest fallback. API materialize `/api/summary` với chainId và deploymentId(public name), giữ returnedH/hash/revision rồi pin **cả** `asOfBlock=H` và `asOfBlockHash=hashH` cho `/api/summary`, `/api/proposals`, `/api/proposals/:id`, `/api/proposals/:id/votes`, `/api/treasury/transfers`. `/api/health` chỉ nhận scope, không H/hash. Theo `docs/api.md:52–74,289–307`, snapshot có TTL/revision gates; không query snapshotRevision như filter hoặc refresh latest để che409/503. BUD Transfer là ledger source; BudgetDisbursed chỉ correlate, không cộng thành hai khoản1000BUD.

Existing future operator commands, **không chạy lượt này**: `node --import tsx indexer/cli.ts --config <verified-config.json> --worker`; `psql -X -v ON_ERROR_STOP=1 -v deployment_id="$DBID" "$DATABASE_URL" -f database/queries/be04_read_model.sql` (REPEATABLE READ READ ONLY); `npm run api`. Service start/registration cần authorization riêng; secrets do operator cấu hình kín, không đưa vào report. Không cần rebuild historical campaign; chỉ dùng BE06 rebuild/export/compare nếu nghiệm thu mới thực sự yêu cầu và có distinct empty target được duyệt. Frontend fixture mode (blank API URL) không phải live acceptance: cần API chain/public name, approved RPC và đủ5addresses cùng actual manifest.

TV3 dùng actual Sepolia manifest, wallet chain11155111/đúng account, exact calldata/description; xác minh pending/success/failure surfaces và API as-of context. Chụp receipt/UI cùng proposal/request/operation IDs, timestamp, actual frontend/app source/deployment URL. State theo thời gian có thể đổi không phát event, worker phải publish state đúng headerH. UI/SQL/API phải dùng cùng H; latest UI khác historical H không tự là contract bug. What-if/hypothetical export không là receipt hoặc real Treasury disbursement; PR73 ngoài scope sửa chữa của TV1.

## 8. TV1 làm ngay khi TV4 báo deploy thành công

1. Nhận public manifest/digests/17canonical receipts/source-artifact packet; kiểm completed status/schema, exact pin, account map; **không nhận secrets**.
2. Xin/nhận scope read-only postdeployment riêng gắn chain/RPC/manifest/time-window; chạy existing role auditor từ e17 và supplemental bootstrap reads §5A, lưu H/hash/tip/failure context. FAIL thì hold demo và báo owner, không sửa roles/redeploy/resend.
3. Chốt actual config/timing/amounts/IDs và packet7mandatory demo tx, account custody/native budgets/authorization; TV4+human signing, TV1 không ký.
4. Quan sát real-time Executed+Defeated; giữ canonical receipts/events/deltas; negative simulations/extra tx/top-up/retry chỉ theo grant cụ thể.
5. Bàn giao exact identities và chain expectations cho TV2/TV3, reconcile same-H worker/PG/API/UI với TV4. Ghi links commit/tx/manifest/report vào evidence hiện có, không tạo historical audit campaign mới.
6. Chỉ đề nghị SC10 acceptance khi actual contracts đúng tested source, roles sạch, no duplicate/unauthorized payouts, mandatory demo và cross-layer evidence đủ. #44 selected release/merge/promotion do nhóm và user quyết định, không tự tuyên bố.

## 9. Offline readiness và giới hạn lượt này

**Focused offline checks PASS (exit0) tại reviewed Dev89a3f790 và deployment pin e17ef61:** source continuity23files, ghi nhận package-lock divergence; delegation timestamp/S/S+1/D/D+1/ETA−1/ETA và earliest481s; GOV threshold/quorum; BUD baseline1000/9000, duplicate-unchanged, insufficient9001, top-up1/retry/conservation; existing17bootstrap/7demo drafts và sender counts/optional5–7tx; report9sections/5local links/7external links syntax-only, không whitespace/conflict markers. Đây là kết quả lượt chuẩn bị đã chạy bằng focused Python offline checks, không phải EVM execution, không chạy lại khi publish. Không rerun Foundry, differential, simulator, historical security hoặc synthetic deployment suites. Deployed duplicate/insufficient/retry và **real Sepolia acceptance vẫn BLOCKED / NOT RUN**.

Lượt này chỉ tạo report này. Không contract/source/tool patch cần thiết từ bằng chứng hiện có. Remaining blockers chủ yếu là actual deployment, authorization, complete per-sender funding/custody và cross-layer runtime evidence; không biến chúng thành task phát triển feature mới.
