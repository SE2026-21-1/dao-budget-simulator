# TV1 — kiểm toán độc lập yêu cầu, provenance và chính sách cấu hình

## 1. Phạm vi và kết luận

Đây là **đánh giá toàn kiến trúc/cấu hình TV1**, không phải review PR88, không lựa chọn release và không cấp quyền vận hành. Snapshot đã đọc:

- `C/` = `/tmp/tv1-architecture-eval/candidate/`, đúng candidate `af404140284290a35d4bdcca6edc6fd64ad28107`.
- `D/` = `/tmp/tv1-architecture-eval/deployment/`, preparation source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.
- Đọc toàn bộ requirements v1.0 và phân công TV1, gồm nguyên bản SC10. JSON public `/tmp/tv1-eval-public/{issue-20,issue-44,pr-80,pr-83,pr-85,pr-86,pr-87,pr-88}.json` được parse toàn bộ `body/comments/reviews`, trích xuất theo đoạn; không chỉ đọc tiêu đề, diff hay comment cuối. Phần lịch sử lồng trong body được giữ thứ tự, không coi mọi trạng thái “pending” là hiện hành.
- Lần kiểm toán này chỉ đọc source/evidence và đối chiếu SHA-256; **không chạy build/test/linter, RPC, ví, signer, private journal, funding hoặc deployment**. CI/thử nghiệm trước đây bên dưới là evidence công khai được báo cáo, không phải test do người viết chạy. Thí nghiệm lifecycle/fault độc lập do báo cáo tổng hợp của Main phụ trách; tài liệu này không điền kết quả chưa quan sát.

**Kết luận chính:** cấu hình governance và nguyên tắc an toàn phù hợp yêu cầu gốc trên source đã đọc; các con số vận hành 300s/0.5gwei/12.5%/20%/5% không đồng loạt là yêu cầu đề bài. Chúng là những lớp chính sách khác nhau, đã được lựa chọn/chấp nhận với phạm vi cụ thể. **Giữ acceptance hiện có; không yêu cầu nhận lại allocation/reserve/incoming, backup/custody hoặc unchanged campaigns.** Tuy nhiên timing FUNDING vẫn **NO_GO** trong evidence mới nhất; BOOTSTRAP schedule/six-signer execution acknowledgement và từng authority vẫn riêng. Đủ vốn hoặc CI xanh không đóng SC10.

Quy ước disposition:

- **KEEP**: giữ giá trị/boundary và acceptance hiện có; không đồng nghĩa cho phép chạy thật hoặc bảo đảm tuyệt đối.
- **REVIEW_REQUIRED**: cần quyết định/đánh giá riêng trước khi dựa vào thuộc tính đó, đổi chính sách hoặc vận hành. Không dùng nhãn này để mở lại phần đã được nhận.

## 2. Yêu cầu gốc thật sự bắt buộc

Nguồn nguyên bản: `C/docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md` (sau đây `REQ`) và `C/docs/requirements/TV1_Cong_viec_Smart_Contracts.md` (`TV1`). [Requirements public tại preparation pin](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), [TV1/SC10 nguyên bản](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/docs/requirements/TV1_Cong_viec_Smart_Contracts.md#L164-L176).

| Yêu cầu | Bắt buộc đến đâu | Đối chiếu source/chính sách | Disposition |
|---|---|---|---|
| MVP governance, Treasury, Timelock, dashboard, indexer; local và một EVM testnet | REQ:13–20; không mainnet/tiền thật | Native funding/continuation chỉ là công cụ hỗ trợ; không thay sản phẩm | KEEP |
| BR01 snapshot/delegation; BR02 For+Abstain đạt quorum và For>Against; mỗi ví một vote | REQ:50–52; hành vi bắt buộc | `C/contracts/GovernanceToken.sol:25–32`; Governor dùng Votes/CountingSimple/QuorumFraction | KEEP |
| Đúng một khoản BUD, recipient hợp lệ, amount>0; native value=0; chỉ Treasury.disburse | REQ:54–56; kiểm tra on-chain, không dựa UI | `C/contracts/BudgetGovernor.sol:63–89`; `Treasury.sol:34–43` | KEEP |
| Không reservation BUD; thiếu quỹ revert cả trạng thái, nạp thêm thử lại cùng proposal/operation | REQ:58,149–157,251; TV1:225 | `Treasury.sol:37–43`: kiểm quỹ trước paid flag; giao dịch revert nguyên tử | KEEP; không được defer cùng What-if |
| Pending cancellation chỉ creator; không đổi role/params bằng proposal | REQ:60; Governor hook chặn lời gọi ngoài disburse | Cấu hình governance không được thay qua đường đề xuất thông thường | KEEP |
| Governor→Timelock→Treasury; final role graph không deployer/privileged EOA/public executor | REQ:82–91; bảo vệ bắt buộc | `D/scripts/governance_sepolia.mjs:199–225`, audit H/tip ở :81–105 | KEEP |
| BUD Transfer là sổ dòng tiền, BudgetDisbursed nối requestId; không tính hai lần; native coin không là ngân sách BUD | REQ:153–157,183,212; TV1:229 | Native gas/capital ledger và BUD treasury ledger là hai hệ khác nhau | KEEP |
| K xác nhận cấu hình được, demo mặc định2; restart/reorg/deep-fork fail closed | REQ:185–195 | Worker K configurable; deployment Sepolia policy hard K2. Không nhầm hai phạm vi | KEEP |
| API read-only, không giữ khóa; asOfBlock; amount/uint256 chuỗi nguyên | REQ:197–212,233 | Signer helper không phải API signer; same-H/hash/revision vẫn cần end-to-end | KEEP |
| Tái lập, pinned toolchain, không private key/RPC secret, env và role-check script | REQ:218–233; TV1:201–211 | Compiler/locks/artifacts/source pins và manifest là phần nghiệm thu | KEEP |
| SC10 review deployment, sửa lỗi nghiệm thu, chốt ABI/version; link PR/commit/tx; không lỗi chi trái quyền/lặp; testnet đúng contract đã test | TV1:164–176 | **Không có yêu cầu nguyên bản phải viết native-wallet helper hoặc dùng đúng 300s/0.05ETH.** Đây là quyết định triển khai phát sinh để đạt SC10 | KEEP |
| Nghiệm thu cuối: toàn FR/NFR có evidence; một testnet Executed và một Defeated; rebuild DB; local clone sạch | REQ:303–307; TV1:205 | Fork tăng tốc, native prefund thành công hoặc manifest dự đoán không đáp ứng thay thế | REVIEW_REQUIRED cho evidence thực tế còn thiếu, không mở lại acceptance lịch sử |

REQ:22 nói rõ **các số demo là cấu hình đề xuất có thể điều chỉnh khi bắt đầu, nhưng phải cập nhật nhất quán docs/deploy/test**. Sau khi source/pin/profile đã chốt, đổi số không còn là chỉnh tùy ý trong một run. Các BR, tính đúng tiền/quyền và tiêu chí nghiệm thu không được thay bằng “policy linh hoạt”.

[Issue44 cập nhật cuối](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7441538135) xác nhận integration PR78/Dev `970ef0e845c711487c26a76ced88f8f3eaa8c52b` đã xong và HUMAN visual PASS là owner-reported, **không phải release PASS**. Option C/What-if vẫn là quyết định nhóm riêng; core thiếu-quỹ→top-up→retry không được bỏ. Không mở lại #19/#40/#41/#42/#43 đã accepted đúng scope/source. Dependency-risk/selected-release/runtime/clean-clone/report/video và actual Sepolia vẫn riêng.

## 3. Provenance: các loại pin không được nhập làm một

| Đối tượng | Pin/trạng thái đúng trong evidence hiện có | Căn cứ |
|---|---|---|
| Deployment source | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; không tự đổi theo Dev hay helper | `C/scripts/sc10_case_profile.mjs:7`; [owner/source acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7240590072) |
| Candidate đang đánh giá | `af404140284290a35d4bdcca6edc6fd64ad28107`; PR88 Draft, delta chưa peer-approved trong JSON đã cung cấp | [PR88](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88), [Issue20 mới nhất](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7458272598) |
| Helper FUNDING continuation đã nhận | PR87 `58c179d369c1981b042305ba4b2742408510586f`; TV1 và TV2 scoped APPROVED | [TV1 6209353282](https://github.com/SE2026-21-1/dao-budget-simulator/pull/87#pullrequestreview-6209353282), [TV2 6209602900](https://github.com/SE2026-21-1/dao-budget-simulator/pull/87#pullrequestreview-6209602900) |
| Adapter/BOOTSTRAP continuation | PR85 `ba411afc834f6528a5e927bce3c278b6ef758ea1`; PR86 `1f504d613c30d3f20fe96364a74251538328354e` | [PR85](https://github.com/SE2026-21-1/dao-budget-simulator/pull/85), [PR86](https://github.com/SE2026-21-1/dao-budget-simulator/pull/86): TV2 APPROVED; TV1 COMMENTED/scoped technical acceptance, không formal APPROVE toàn PR |
| Legacy helper | Operating historical helper `e844f8a644019f6182d7a3b3fca3382aa8155272`; PR83 accepted `a0ec963e0fbbdbd76bd2a611a730312aad822814` tích hợp vào nhánh PR80 `732d335f1a5b0eb8bd0fffb482dd8ce8f28d67db` | [PR80](https://github.com/SE2026-21-1/dao-budget-simulator/pull/80), [PR83](https://github.com/SE2026-21-1/dao-budget-simulator/pull/83). Merge tree giống candidate không tự tạo exact-732 review/operational repin |
| NEW case | `sc10-new-20261205t083534z`, owner dung0611 | `C/docs/sc10-case-adapter.md:5–11` |
| Public accounts raw SHA256 | `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac` | `C/docs/evidence/sc10-new-case-adapter-20261205/case-profile.json:8` |
| Actual profile raw SHA256 | `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d` | SHA-256 đọc trực tiếp file profile trong C; cùng [TV2 numerical ACCEPTED](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7451736166) |
| Basis raw SHA256 | `a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e` | `C/docs/sc10-funding-continuation.md:12` |
| Toolchain | solc `0.8.37+commit.f401782d`, Osaka, optimizer200; OZ5.4.0 `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`; forge-std1.17.0 `f3dae6e6ee381f25eb6a246f7da9b85c91a68219`; Node24.15.0/Foundry1.8.5 theo campaign | `C/foundry.toml:7–12`, `foundry.lock:2–12`; `D/scripts/governance_local.mjs:95–156`; [Issue20 preparation evidence](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7251142937) |

**Đối chiếu bytes đã thực hiện, không phải rebuild:** 10 deployment modules nêu trong profile đều có SHA256 **C = D = profile**: governance_local, governance_operations, deploy_local, check_roles, governance_sepolia, deploy_sepolia, check_roles_sepolia, preflight_sepolia, sepolia_cli, smoke_lifecycle. Năm contract/interface first-party trong sourceBindings cũng khớp hai snapshot. Cụ thể `governance_sepolia.mjs` = `8324abad84f0d2df35459f865a10049c65183fc01f93ccfd5bf12c71c3e64fe0`; `governance_local.mjs` = `1347135bf5ec891a8b8685b6f1b67f5be526683e7d8e05c15d0ffeb556e9b87c`. Điều này hỗ trợ continuity source, **không chứng minh artifact runtime live hoặc approval mọi adapter mới**.

Profile không chỉ checksum: `sc10_case_profile.mjs:27–46,49–68` kiểm constructor/ABI calldata, exact6/17/7, nonce, CREATE, source/config và allocation. Template xóa receipts/tx/deployment blocks và có status IN_PROGRESS (:60): **không phải actual Sepolia manifest**.

## 4. Bảng kiểm toán từng cấu hình và boundary

Các đường dẫn trong bảng là source ở snapshot đã chỉ rõ. Link công khai candidate: [scripts tại af404140](https://github.com/SE2026-21-1/dao-budget-simulator/tree/af404140284290a35d4bdcca6edc6fd64ad28107/scripts), [profile bất biến](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/evidence/sc10-new-case-adapter-20261205/case-profile.json).

| Cài đặt/boundary | Giá trị hiện hành / nguồn chính xác | Mục đích và tính bắt buộc | Disposition và rủi ro/giới hạn |
|---|---|---|---|
| GOV supply/phân phối | 1000 GOV; A/B/C/D=400/300/200/100; 18 decimals. `GovernanceToken.sol:15–22`; `governance_local.mjs:12–16` | Số demo đề xuất đã chốt; fixed-supply/delegation snapshot là hành vi bắt buộc | **KEEP**; đổi cần source/config/test/fixture và deployment mới nhất quán |
| BUD supply/seed | Mint một lần20000 cho funding; seed10000 vào Treasury; funding còn10000. `BudgetToken.sol:8–10`; `governance_local.mjs:12–16`; `governance_sepolia.mjs:220–225` | Mock không phí; native ETH không là BUD budget | **KEEP**; không ghi thành Treasury mint trực tiếp hay cộng native gas vào INV03 |
| Clock | ERC6372 timestamp, Governor cùng clock. `GovernanceToken.sol:25–32`; `BudgetGovernor.sol:41–60` | Đồng nhất checkpoint/clock là BR01; timestamp là cấu hình demo đã chốt | **KEEP**; UI clock không quyết quyền |
| Threshold/quorum | 50×10^18 GOV; quorum20/100, demo200 GOV. `BudgetGovernor.sol:41–45`; `governance_local.mjs:12–16` | Số demo policy; cách chốt snapshot/quorum và thắng For>Against là bắt buộc | **KEEP**; không đổi mốc/số giữa campaign |
| Voting delay/period | 60s /300s. `BudgetGovernor.sol:43`; `governance_local.mjs:14` | Thời lượng demo, không phải authority TTL | **KEEP**; testnet chờ thật, local time travel không thay nghiệm thu |
| Timelock minDelay | 120s. `governance_local.mjs:14,158–166` | Giá trị demo; queue→ETA→execute và kiểm on-chain bắt buộc | **KEEP**; không warp ở testnet |
| Treasury/final roles | Treasury admin+spender=Timelock; Timelock admin=self; proposer/executor/canceller=Governor; deployer renounce; không zero executor | REQ:82–91; `D/governance_sepolia.mjs:207–224`; source audit :81–105 | **KEEP**; bootstrap quyền cao trước renounce; history/operations cũng phải sạch, không chỉ final hasRole |
| Network | Sepolia11155111/PublicNode; genesis `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9`. `D/governance_sepolia.mjs:8–11,29–33` | Một testnet bắt buộc; chọn Sepolia/provider là policy | **KEEP**; provider-local views không atomic/global mempool |
| Confirmation deployment | K=2 **descendants**, head≥receiptBlock+2; receipt reread, canonical hash/number/index/membership. `D/governance_sepolia.mjs:35–70`; adapter `sc10_case_execution.mjs:176–200` | REQ mặc định K2 nhưng configurable ở indexer; hardK2 ở campaign là policy được nhận | **KEEP**; không consensus finality; không hạ K để fit timing |
| Receipt timeout/poll | e17 waitConfirmed timeout300000ms, poll4000ms; fork riêng30000/20. `D/governance_sepolia.mjs:41,189–195` | Timeout chờ receipt/K2, **không phải** quyền gửi300s | **KEEP**; expiry authority không hủy tx đã gửi/ký; timeout không cho resend |
| Authority TTL | maxAgeSeconds300; expires-created≤300000ms; now≥created và now<expires. `sc10_case_execution.mjs:19–41,835–857` | Chính sách authority phát sinh, không có trong requirements gốc; đã giữ trong accepted profile | **KEEP** số300; **REVIEW_REQUIRED** cho tính khả thi lịch. Không mặc định tăng TTL để chữa latency; exactexpiry invalid |
| Funding fee headroom | Legacy type0 `max(quote, ceil(pendingBaseFee×9/8))`; quote phải hợp lệ, price>0. `sc10_case_execution.mjs:125–131`; legacy policy ở [PR83](https://github.com/SE2026-21-1/dao-budget-simulator/pull/83) | 12.5% **giá**, owner accepted; riêng với20% gas/5% tiền | **KEEP**, không xin nhận lại. Giá freeze sau ký; điều kiện sau không hợp thì fail-stop, không bump/replacement. Không bảo đảm inclusion |
| Outgoing fee ceiling | 500000000wei/gas=0.5gwei; reject overflow, không clip floor. `sc10_case_profile.mjs:15,56`; execution:125–131 | Policy budget thay1gwei lịch sử; không phải requirement gốc | **KEEP**. floor vừa cap tại base444444444; base444444445 cho floor500000001 nên dừng. Giá incoming cao hơn không nâng ceiling outgoing |
| Bootstrap fee semantics | e17 lấy eth_gasPrice≤cap; adapter giữ quote/cap và thêm quote≥pendingBaseFee. `D/governance_sepolia.mjs:162–179`; `C/sc10_case_execution.mjs:125–142` | **Không** tự áp native12.5% vào BOOTSTRAP. TV1 đã nhận đây là non-blocking limitation | **KEEP**; quote stale/cap thấp có thể fail admission/chậm inclusion; thay formula cần quyết định riêng, không coi acceptance cũ thiếu |
| Gas padding | ceil(estimate×120/100). `D/governance_sepolia.mjs:140`; `sc10_case_profile.mjs:33,56`; execution:133–142 | 20% **gas units**, policy chốt, không phải reserve tiền | **KEEP**; estimate hiện tại+padding phải≤limit bất biến; không giảm để vừa vốn/TTL |
| Funding gas | Mỗi tx estimate207391→limit248870;6 tx tổng1493220. Profile:72–163 | Estimate đúng network/context; không hardcode21000 cho native transfer | **KEEP** giá trị profile; fresh estimate/admission trước gửi vẫn bắt buộc |
| Governor CREATE | Estimate29437589→limit35325107. Profile bootstrap.4 (:225–239); preflight gas/block gates | Heavy constructor/admission là vấn đề phải chứng minh riêng, không kết luận gas>2^24 tự động invalid | **KEEP** profile; **REVIEW_REQUIRED** admission/inclusion fresh. Evidence phân biệt execution dimension2^24 và declared gas2^32−1; padded-call/fork PASS không là txpool guarantee |
| Money reserve | ceil(5% padded-fee allocation từng sender); tổng1932006375000000wei. `sc10_case_profile.mjs:64–66,86`; fundingAccounting:881–906 | 5% **tiền**, được owner và TV2 nhận; không cho vượt cap/limit/budget | **KEEP**, không reopen. Reserve không bảo đảm giá thấp sẽ inclusion hoặc bù quá gasLimit |
| Total allocation/ceiling | 40572133875000000wei=0.040572133875ETH; ceiling50000000000000000wei=0.05ETH. Profile:18–22 | Allocation được nhận cho đúng30 rows; ceiling planning không là balance hoặc blanket allowance | **KEEP**;0.08ETH inventory không tăng ngân sách; mọi đổi phải separate owner/peer decision |
| Funding gross cap/reserve sau funding | Principal2140903800000000 + maximum fee746610000000000 =2887513800000000wei; reserveAfterFunding37684620075000000wei. Profile:20–22,72–163 | Gross outflow cap một lần/toàn campaign; reserve bảo vệ bootstrap/demo/phần tiền dự phòng còn lại | **KEEP**; actual gas×effective price + untouched capped suffix, không reset theo segment |
| Funding schedule | Owner chọn2/2/2; original boundaries0→2→4→6. Engine hỗ trợ sizes2/3/6; partial sạch1→2/3→4/5→6 chỉ fresh authority. execution:818–857 | Lựa chọn vận hành, không requirement. [Owner chọn lịch/public NO_GO](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7455377024) | **KEEP** selection; **REVIEW_REQUIRED** timing/overhead/HOLD acceptance trước thực thi; hiện NO_GO |
| Bootstrap schedule | 17 rows; candidate5/5/5/2, boundaries5/10/15/17; `sc10_case_execution.mjs:486,511–535`; docs bootstrap:11–37 | Phương án continuation đã technical-reviewed, **chưa actual execution selection/ack** trong latest evidence | **REVIEW_REQUIRED** schedule/overhead/six-signer execution ack; không là prerequisite funding-only |
| Funding signer | Chỉ deployer; `sc10_case_signers.mjs:35–45` | API không giữ khóa; load riêng theo stage | **KEEP**; không mở sáu ví chỉ để funding |
| Bootstrap signer | Đúng6: deployer/funding/A/B/C/D; một trusted process. Signers:8,39–45; e17:15,107–128 | Cấu hình thực thi đã technical-reviewed; owner custody/backup confirmed không tự là execution trust ack | **KEEP** implementation; **REVIEW_REQUIRED** acknowledgement riêng trước BOOTSTRAP. Không hardware/distributed custody; caller/demo riêng |
| Private paths/FD/KDF | Linux canonical ngoài checkout, reject/mnt drive, parent0700/file0600 owned/nlink1/no-follow; file≤1MiB; FD3 anonymous FIFO. Signers:11–33 | Policy/defense-in-depth, đáp ứng NFR08; same-UID trusted host | **KEEP**. Loader password≤4096bytes/30s; wrapper no-echo≤20s. Scrypt n≤1048576,r≤32,p≤16,memory≤512MiB; PBKDF2 c≤10000000. Đây là bounds intake, không chứng nhận mọi KDF mạnh/nhanh hoặc JS erase tuyệt đối |
| Durable ordering | claim→actual attempt→actual journal→post-LOADING_SIGNER gate/expiry→load; intent trước sign; hash/identity trước single broadcast. execution:1213–1321 | Tính đúng capability/unknown/no-resend cần giữ; không vì timing mà unlock trước | **KEEP**; process fsync/rename không power-cut/antirollback guarantee; hardcrash có thể HOLD |
| Fixed fences/store | OS-account home, không caller HOME: `.local/state/dao-budget-simulator/sc10-case-attempts`; case+stage và chain+deployer+stage; exclusive claims/seals. journal:10,70–142,153–195,197–473 | Chặn output/profile/case/campaign đổi tên để reset attempt/budget | **KEEP**; không xóa/rename/restore snapshot/repair lock. Host malicious sameUID/root ngoài trust model |
| Recovery/continuation | Chỉ clean exact canonical stableK2 prefix + sealed actual history + NEW authority cho untouched suffix; UNKNOWN/pending/unsealed/reorg HOLD. docs funding:22–37,61–73 | Fail-stop/no blind resend là boundary được nhận. e17 tự nó không có protocol resume; adapter riêng | **KEEP**; missing hash/nonce0/journal vắng không chứng minh no-sign. Clean handled failure khác hardcrash; không hứa tự phục hồi mọi crash |
| Completion sau expiry | Sau tất cả valid dispatches, factual readonly full K2 completion có thể persist sau TTL; không future fee/send. execution:1299–1310; adapter docs:48 | F85 findings đã sửa/accepted; tách authority với observation | **KEEP**; không cho late send, không repair journal cũ, không tự bootstrap |
| Wrapper installation | External owner-held descriptor pin reviewed helper + trusted Node24.15.0 executable SHA trước helper imports; clean checkout; no automatic current-HEAD approval. Handoff README:11–19 | New boundary của candidate, không inherited PR87 approval | **REVIEW_REQUIRED** đúng delta; default NO_GO. Descriptor/checksum/timing ACK không authority |
| Wrapper HUMAN/FD | Full exact authority + typed SHA + fsynced public owner record; lazy anonymousFD3 sau đúng live child PID/starttime/executable/pipe consumer-open; validators đóng FD. README:21–40; controller:270–415 | Policy mới ở candidate; một boundary, không successor tự động | **REVIEW_REQUIRED**; không dùng phase string làm proof, không kill/pause signer để tạo guarantee |
| Funding read scheduling | Fixed max4 workers, singleton/disjoint addresses, per-address order, snapshot-before-await, ordered results/drain. `sc10_independent_reads.mjs:1–44`; execution:90–124 | Optimization candidate, không thay K2/canonical assertions; không atomic snapshot | **REVIEW_REQUIRED** delta, không re-review numerical policy. Không retry/cache/JSON batch fallback; timing chưa đủ |
| API TTL và worker config khác | API snapshot default900s/range60–86400; worker defaultK2,reorgWindow128,poll1000ms. `.env.example:8,18–19`; `indexer/api/server.ts:675–681`; `indexer/config.ts:74–82` | TTL dữ liệu/cursor và cửa sổ phục hồi; **không phải native authority TTL hoặc timelock** | **KEEP** defaults trong scope; receiver thực phải ghi actual config. Không tăng API TTL/giảm K để che lỗi hoặc ép equality |

### Những giá trị lịch sử đã bị thay thế — không phục hồi thành blocker

1. Envelope sơ bộ0.12ETH=0.10bootstrap+0.02demo/reserve và cap1gwei là planning cũ ([TV1 readiness 28/11](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7238535741)), không funded proof hoặc yêu cầu nguyên thủy.
2. Legacy half-gwei plan tổng gas77279835, capital38639917500000000wei, principal2038753000000000 và funding gross2785363000000000 khác NEW profile. Không “đổi map hash” rồi dùng lại old allocations. NEW profile tổng gas77280255; bootstrap73595898/demo2191137 khác số cũ73595884/2190731. [NEW full simulation/basis](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7435627540).
3. Owner đã nhận12.5% price headroom/0.5gwei; PR80/83 scoped findings đã resolved; không yêu cầu reaccept policy vì PR88 thay scheduling.
4. **Owner allocation APPROVED_ONLY** [7450742031](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7450742031), sau đó **TV2 numerical/reserve/incoming ACCEPTED** [7451736166](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7451736166). Các docs/snapshot trước nói “5% reserve/TV2 accounting pending” đã superseded đúng phạm vi này. `C/docs/sc10-case-adapter.md:26,74`, `sc10-bootstrap-continuation.md:62,79`, `sc10-funding-continuation.md:12,81` vẫn mang ngôn ngữ pending cũ; đó là **drift readiness/provenance tài liệu**, không là lý do xin approval lại. Khi sử dụng runbook, phải ưu tiên disposition mới được bind đúng case/profile và không suy authority từ acceptance.
5. NEW backup local/off-machine USB/custody/exclusive-use9 actors (kể cả caller) đã confirmed; không yêu cầu tạo/backup/inspect lại. Six-signer **execution** acknowledgement BOOTSTRAP vẫn là quyết định khác.

## 5. Vốn, cap và hạch toán hiện có

### 5.1 Snapshot vốn mới nhất được giữ trong public evidence

Không có live state read ở kiểm toán này. Nói “current” ở đây nghĩa **most recently retained observation trong hồ sơ**, không phải balance bảo đảm tại thời điểm chạy.

[Incoming verification](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7450550026) và [TV2 ACCEPTED](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7451736166):

- Tx [0x3fad52d87fececb104a947f6363da81034615c106073176d3a73e001d98ded0d](https://sepolia.etherscan.io/tx/0x3fad52d87fececb104a947f6363da81034615c106073176d3a73e001d98ded0d), chain11155111, direct native transfer/type2/SUCCESS, block12279768/hash `0x8805bd919c12ec9f582d775ebbd2a13bd63e95a83af40323f33071b93bf9ab08`.
- Sender/gas payer `0x6cc9397c3b38739dacbfaa68ead5f5d77ba5f455` → NEW deployer `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`; received gross=net80000000000000000wei=0.08ETH. Canonical membership/stable reread,23 descendants cuối; K2, không consensus finality.
- gasUsed204600 × effectiveGasPrice2000998446 =409404282051600wei=0.0004094042820516ETH, **faucet sender trả**. Sender value+fee80409404282051600wei; deployer acquisition gas cho incoming này0wei.
- Observation2026-12-06T03:11:07.129969Z–03:11:18.093599Z; anchorH12279788/hash `0xfc52a845b979e7d0c7b29d9314a0da5394a94fd5add7f8ecc0a0a10c297c4371`: deployer0.08ETH; tám actor khác0; nonce H/latest/pending cả9=0/0/0; code0x.
- Latest/pending sequential/provider-local; không là no-offline-sign/global-mempool proof hoặc full outgoing preflight. Nguồn faucet dựa HUMAN context và payer khớp archived official config; không proof mật mã quyền sở hữu faucet/full ancestry.

| So sánh | Wei / ETH | Ý nghĩa |
|---|---:|---|
| Inventory snapshot | 80000000000000000 /0.08 | Tài sản đã quan sát, không quyền chi |
| Allocation accepted | 40572133875000000 /0.040572133875 | Bound đúng30operations, gồm5% reserve |
| Deficit | 0 | Không cần faucet claim thêm cho allocation tại snapshot |
| Ngoài allocation | 39427866125000000 /0.039427866125 | Không sweep/refund/spend/budget expansion được duyệt |
| Ceiling trừ allocation | 9427866125000000 /0.009427866125 | Planning headroom, không allowance mới |
| Inventory vượt ceiling | 30000000000000000 /0.03 | Không tăng ceiling hoặc authority |

Phí acquisition external được ghi **ngoài30rows**; không trừ lại từ0.08ETH, không cộng vào owner allocation và không đổi outgoing0.5gwei vì incoming effectiveprice≈2.000998446gwei.

### 5.2 Exact funding rows và reserves

Nguồn: `C/docs/evidence/sc10-new-case-adapter-20261205/case-profile.json:72–163`; all6 do deployer trả value+gas, estimate207391/gasLimit248870/maximum fee124435000000000wei mỗi row.

| Nonce | Nhận | Principal wei | Original boundary |
|---:|---|---:|---|
| 0 | A | 508490850000000 | 0→2 |
| 1 | B | 324262050000000 | 0→2 |
| 2 | C | 225274350000000 | 2→4 |
| 3 | D | 508490850000000 | 2→4 |
| 4 | funding (BUD seed sender) | 89459475000000 | 4→6 |
| 5 | caller (queue/execute demo) | 484926225000000 | 4→6 |
| Tổng | | **2140903800000000** | Principal là phân phối lại vốn |

Own gas allocation +5% reserve theo sender (không cộng prefund principal lần hai):

| Sender | Số tx toàn30rows | Padded gas | Max gas fee wei | 5% money reserve wei | Tổng gas+reserve wei |
|---|---:|---:|---:|---:|---:|
| deployer | 18 (6 funding+12 bootstrap) | 73202343 | 36601171500000000 | 1830058575000000 | 38431230075000000 |
| A | 3 | 968554 | 484277000000000 | 24213850000000 | 508490850000000 |
| B | 2 | 617642 | 308821000000000 | 15441050000000 | 324262050000000 |
| C | 1 | 429094 | 214547000000000 | 10727350000000 | 225274350000000 |
| D | 3 | 968554 | 484277000000000 | 24213850000000 | 508490850000000 |
| funding | 1 | 170399 | 85199500000000 | 4259975000000 | 89459475000000 |
| caller | 2 | 923669 | 461834500000000 | 23091725000000 | 484926225000000 |
| recipient/outsider | 0 | 0 | 0 | 0 | 0 |
| Tổng | **30** | **77280255** | **38640127500000000** | **1932006375000000** | **40572133875000000** |

Quy tắc đã accepted: actual prefix dùng value + receipt.gasUsed×effectiveGasPrice; untouched suffix giữ full gasLimit×cap; actual spend + reserved suffix ≤ original cumulative cap. Receivers tiêu gas từ allocation đã prefund, không biến principal thành chi phí mới lần nữa. ReserveAfterFunding37684620075000000 là phần vốn allocation còn bảo vệ sau worst-case gross funding, **không phải actual balance snapshot**. Balance thực dư0.08ETH không được thay các con số cap.

### 5.3 Historical case vẫn tách biệt

TV1 [C0=NO](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7431785884) và TV2 [C0=NO](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7432226850) đã chốt **NOT_ELIGIBLE/HOLD/BLOCKED**. Old guard/packet/authority/artifacts và original gross2785363000000000wei giữ nguyên. Export0byte không là valid journal; nonce0/balance không đổi/authority hết hạn không loại trừ offline signature. Error SIGNED_PRICE_BELOW_BASE_FEE có thể xảy ra pre-journal nhưng actual phase không có contemporaneous telemetry; không nâng inference thành no-sign proof.

**UNKNOWN historical exposure không phải0, không credit hoặc offset against NEW funds; combined owner exposure không được báo là đã biết.** Không reopen C0 nếu không có authentic contemporaneous evidence mới. Không xóa guard/rename locks, fake empty journal, re-sign/resend/cancel/replace/nonce-bump để vượt HOLD. Đủ0.08ETH mới không giải quyết old exposure.

## 6. Lịch, TTL và timing: điều kiện cần khác điều kiện đủ

### 6.1 Exact bootstrap architecture

Nguồn `D/scripts/governance_sepolia.mjs:199–225`, `C/docs/sc10-bootstrap-continuation.md:11–33`:

1. CREATE GOV/BUD/Treasury/Timelock/Governor, deployer nonces6–10 (chỉ conditional sau6prefunds0–5) → prefix5.
2. Grant Treasury spender/admin→Timelock và Timelock proposer/executor/canceller→Governor, deployer11–15 → prefix10; full pre-renounce audit và repeat ngay trước irreversible renounce.
3. Treasury admin renounce nonce16, Timelock admin renounce nonce17; final-role audit; A/B/C delegate nonce0 → prefix15.
4. D delegate nonce0 và funding BUD.transfer seed10000 nonce0 → prefix17; trước seed/final role/source audits.

Tổng17=5CREATE+5grant+2renounce+4delegate+1BUDseed; **native value0 toàn17**. Caller không bootstrap send, demo7 riêng. Predicted CREATE addresses không được đăng ký serving DB hay gọi actual manifest trước receipts/runtime proof. Bootstrap COMPLETE_K2 không cấp demo/API/DB/release.

### 6.2 Timing thấp nhất chưa tính overhead

Với giả định12s/block, mỗi operation chờ inclusion b block +2descendants:

- Funding n rows: last dispatch `(n−1)×(b+2)×12`, full receipt completion `n×(b+2)×12`.
- n=2,b=1/2/3: last dispatch36/48/60s; full completion72/96/120s. n=6: last dispatch180/240/300s, completion216/288/360s. **Exact300s dispatch invalid**; receipt cuối có thể factual-complete sau expiry nhưng không cứu late send.
- Whole17 bootstrap chỉ K2 đã408s, chưa inclusion; không thể gọi whole-stage300s-safe.5-row segments full K2 completion180/240/300s với b=1/2/3; còn120/60/0s cho full RPC/source audits/HUMAN/private/fsync/transport.2-row final72/96/120s. Đây không phải network promise hoặc lịch owner đã chọn.

### 6.3 Latest funding policy vẫn NO_GO

`C/handoff/sc10-funding-222/dao-sc10-funding-222-timing-policy.json:2–28,30–50` có:

- statusNO_GO; ownerScheduleSelected2/2/2; `minimumSecondsBeforeExecute=null`, `minimumSecondsBeforePrivateInput=null`.
- Proposed-only allowances:30s review/local selection +20s password/unlock/sign/fsync +30s margin +8s poll jitter;12s/block và first-row inclusion+K2=36/48/60s.
- HUMAN/private overhead chưa đo;20s allowance không upper bound; production ledger readiness UNKNOWN_NOT_READ; future actual prefix2/4 histories UNKNOWN_UNMEASURED.

[Public setup/serial measurement](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7455377024):588requests, mean106.48ms/empiricalp95187.66ms;200-call assumed-empty proofs22.12/20.65s;93-call admissions9.37/10.46s. Serial **last-send** models0→2/2→4/4→6=307.40/329.97/362.77s dưới first-row60s assumption và allowances. Đây không measured actual execution/production history.

[Latest candidate evidence](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7458272598): final-source ordered max4 proof11.134860s/200reads, completed2026-12-06T12:48:37.196Z/H12282349, canonical recheck stable; old serial reused, không simultaneous controlled A/B. Full actual-engine **synthetic** prefix0/2/4 models với first-row60s + separate88s allowances:

| Latency scenario | 0→2 | 2→4 | 4→6 |
|---|---:|---:|---:|
| Candidate mean106.48ms | 217.42s | 245.75s | 278.54s |
| Per-callp95 stress187.66ms | 270.35s | **320.27s** | **378.07s** |
| Tiny warm proxy143.99ms | 241.88s | 280.18s | **324.53s** |

Do đó **mean-fit không xóa NO_GO**. Per-callp95 không end-to-end confidence bound; inclusion/private/fsync không bounded. Source có expiry gates nhưng **không extra30s per-send safety-buffer hook**; wrapper floors khi execute/password-consumer không tạo hook đó. Không hạ margin/TTL/K2/gas/cap hoặc unlock trước durable gates để “đạt”. Không yêu cầu live grant hiện tại. Những gì còn phải review là khả thi timing toàn lịch, phần serial retained-receipt proof và mới HUMAN wiring, không numerical reserve đã accepted.

## 7. Signer/journal/recovery: lợi ích và giới hạn cần giữ trung thực

`C/scripts/sc10_case_execution.mjs:1213–1321` cho thấy exact authority/history/prefix proof được kiểm trước exclusive claim; actual durable attempt/journal trước private; sau awaited LOADING_SIGNER write chạy full gate+expiry ngay trước load. Intent được persist trước signing; exact signed sender/type0/chain/nonce/to/data/value/gas/price được kiểm; signed hash persist trước post-sign gates rồi một broadcast. Reconciliation đọc receipt/canonical identity/K2 không tự chọn gas price cho giao dịch tương lai đã xong.

| Trạng thái thực được giữ | Hành vi đúng | Không được kết luận |
|---|---|---|
| Chỉ claim/no journal/no seal hoặc crash không complete | HOLD, giữ files/fences, disposition riêng | Không journal≠no-sign; không tự refresh/mkdir chỗ mới để thử |
| Unsigned intent/sign callback entered nhưng không returned/persisted hash | SIGNING_UNKNOWN_HOLD | Không coi signature chưa tồn tại; nonce0 không đủ |
| Known signed hash nhưng RPC không tx/receipt | SIGNED_SUBMISSION_UNKNOWN_HOLD, exact-hash readonly reobserve | Không resend/re-sign/replacement |
| Pending/included<K2 | HOLD, observe | Không successor dù TTL cũ hết |
| Lost send response, retained identity rồi canonical stableK2 đầy đủ | Factual prefix reviewable sau full proof | Không replay; authority mới chỉ untouched suffix |
| Clean K2 prefix, sealed actual attempt/journal/history, no unresolved tail | Fresh exact authority cho cùng next original boundary có thể được xem xét | Không automatic resume/successor/budget reset |
| Drift/reorg/changed receipt/nonce/code/balance/roles | HOLD/BLOCKED, giữ prior evidence | Không silently replace receipts/rollback budget |
| All dispatch valid, late fullK2 final observation | Record factual completion, readonly flags false | Không quyền send sau expiry hoặc bootstrap từ status string |

Fixed OS-home ledger, per-file inode/hash, exclusive actor-stage/case fences và actual seals là defense trong trusted Linux/POSIX model. **Không chống malicious sameUID/root, filesystem rollback/restore, hidden offline signature hoặc đảm bảo power-loss trên mọi filesystem.** JS memory erase không tuyệt đối. Unsealed hardcrash có thể làm campaign bị kẹt dù chain work thành công; đây là honest HOLD, không được quảng cáo recovery toàn diện. Các giới hạn này đã đi cùng scoped acceptance, không tự trở thành finding yêu cầu chạy lại accepted campaigns.

## 8. Disposition tổng hợp dành cho báo cáo chính

**KEEP, không xin duyệt lại:** governance numbers hiện chốt; BR safety/roles/accounting; deployment sourcee17; K2/no-resend; TTL300/20%gas/12.5%native-price/0.5gwei; accepted5%reserve/allocation/incoming/per-sender cumulative cap; backup/custody/exclusive-use đã confirmed; scoped approvals PR80/83/85/86/87 trong đúng bytes/phạm vi; old C0 HOLD.

**REVIEW_REQUIRED, không tự cấp quyền:**

1. Timing FUNDING toàn0→2→4→6, conservative overhead/margin và partial/UNKNOWN/unsealed-HOLD decision; evidence hiện tại NO_GO. Chọn2/2/2 không đồng nghĩa risk acceptance.
2. Candidate scheduling/HUMAN installation/FD/authority-durability mới là delta chưa accepted; nhận xét độc lập này không phải PR approval/cutover. Không chuyển approval PR87 sangaf404140.
3. BOOTSTRAP actual schedule/overhead/no-go và six-signer execution acknowledgement riêng; mỗi segment cần fresh exact authority/full completed-funding proof. Không dùng bootstrap-only gates chặn funding-only khi funding độc lập đủ điều kiện.
4. Source-linked actual Sepolia manifest5contracts/17canonical receipts/role audits và real-time Executed+Defeated; demo/body/ABI phải đúng contract đã test. Sau đó serving registration đủ5roles gồm governance_token, numeric DB deployment identity, indexer/API/UI cùngH/hash/revision và rebuild comparison riêng. Không đăng predicted addresses hoặc synthetic31337SQL thay actual metadata.
5. Whole release còn selectedSHA/manifest, dependency-risk disposition/selected-runtime/E2E/clean-clone/report/demo/video. Issue44 integration/visual acceptance không thay SC10; không mở lại accepted issues chỉ vì những gate release khác chưa xong.

**Không có kết quả thí nghiệm mới được bịa hoặc suy từ source trong note này.** Main sẽ ghép các phép thử lifecycle/fault độc lập với các ràng buộc này; không cần và không được mutate production source/config, merge/repin, truy cập real wallets/keys, gửi live transactions hoặc reset guards để hoàn thiện đánh giá.
