# TV1 — Independent architecture and configuration evaluation

**DAO Budget Simulator · 06/12/2026 · Đề xuất tổng thể cho TV4, không phải review riêng PR88.**

## 1. Executive summary

**Kết luận: lifecycle khả thi về chuyển trạng thái trong môi trường cô lập; chưa đủ căn cứ cho phép deployment Sepolia thực tế. FUNDING vẫn NO_GO; BOOTSTRAP và GOVERNANCE DEMO có blocker độc lập.**

Đã thực thi **6 funding + 17 bootstrap + 7 governance transactions** bằng tài khoản/khóa test công khai trên Anvil do lượt thử tự sở hữu. Funding và bootstrap chạy engine thực cùng journal fsync và source-role audits thật; governance dùng calldata của cùng profile, receipt thật và tăng thời gian local. Kết quả: A+B=700 For, proposal Executed, recipient nhận 1.000 BUD, Treasury còn 9.000 BUD; D=100 For, proposal thứ hai Defeated. Không dùng mock receipt/state để tạo PASS.

| Giai đoạn đo độc lập | Transactions | Wall time local | Logical RPC calls tại adapter |
|---|---:|---:|---:|
| Funding | 6 | 27,587 s | 2.761 |
| Bootstrap | 17 | 114,992 s | 20.876 |
| Governance demo | 7 | 6,742 s | 69 |

**Không chuyển ba số thời gian này thành dự báo Sepolia.** Mining được tăng tốc, base fee local giảm nhanh và hai proposal được time-warp. Riêng các khoảng governance đã đặc tả là 60/300/120 giây; profile demo tuần tự phải trải qua hai cửa sổ proposal, khoảng 840 giây clock-governance trước khi cộng/trừ phần chồng lấp với inclusion. Bootstrap17 chờ K2 từng hàng: với giả định 12s/block, một inclusion block mỗi hàng, last dispatch đã là **576s**, vượt authority300s ngay cả khi RPC và signer miễn phí.

Các phát hiện kiến trúc có bằng chứng, không gán thành finding PR cần sửa ngay:

1. **Khối lượng proof, không phải thiếu tiền, là nút thắt chính.** Bootstrap có 9.372 `eth_call` và 2.991 block reads. Một complete-bootstrap reconciliation riêng đã cần 1.818 calls; thêm unrelated traffic vẫn tăng việc kiểm chứng dù case không gửi thêm giao dịch.
2. **Durability có chi phí đáng kể:** callbacks persist attempt+journal mất 15,956s ở funding và 43,858s ở bootstrap trên máy đo. Password/KDF/human review chưa được đo; không được coi allowance20s hiện đề xuất là upper bound.
3. **Funding-only concurrency không giải quyết cả tuyến.** Max4 independent singleton reads hữu ích; proof/source audits, confirmation waits, private boundary và downstream handoff vẫn riêng.
4. **Có gap bàn giao thật:** continuation proof chưa là actual deployment manifest cho BE06; rebuild đăng ký4 raw roles còn API cần5, gồm `governance_token`; profile có DEMO nhưng adapter không có DEMO execution.
5. **Giữ envelope đã nhận, đánh giá lại lịch/transport theo toàn tuyến.** Không tăng TTL, giảm K/gas padding/reserve/margin, không unlock sớm, không resend/reset guard để biến NO_GO thành GO.

Đề xuất thống nhất ở §7: serial mutations + bounded dependency-aware readonly proof + phase-bound grants + public/private separation; giữ funding2/2/2 đã chọn; **không nhận bootstrap5/5/5/2 là operational-ready**. Một phương án bootstrap nhỏ hơn được nêu rõ là thay đổi policy cần duyệt riêng, không cấu hình đang được cài đặt.

## 2. Căn cứ, yêu cầu bắt buộc và trạng thái hiện hành

### 2.1 Đã đọc và provenance

Đã đọc requirements gốc, phân công TV1/SC10, toàn bộ body/comments/reviews thu được của [Issue20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20), [Issue44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44), [PR80](https://github.com/SE2026-21-1/dao-budget-simulator/pull/80), [PR83](https://github.com/SE2026-21-1/dao-budget-simulator/pull/83), [PR85](https://github.com/SE2026-21-1/dao-budget-simulator/pull/85), [PR86](https://github.com/SE2026-21-1/dao-budget-simulator/pull/86), [PR87](https://github.com/SE2026-21-1/dao-budget-simulator/pull/87), [PR88](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88). JSON public nguyên văn nằm trong [evidence/public](../evidence/tv1-architecture-evaluation-20261206/public/).

| Đối tượng | Identity được sử dụng | Ý nghĩa |
|---|---|---|
| Deployment contracts/source | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` — D | Preparation pin giữ nguyên; không đổi sang helper/app SHA |
| Candidate helper đọc/chạy | `af404140284290a35d4bdcca6edc6fd64ad28107` — C | Snapshot PR88; dùng để đánh giá toàn tuyến, không cấp approval/cutover |
| PR80 / PR83 | `732d335f…` / `a0ec963e…` | Legacy funding/headroom/pre-journal scope; historical HOLD không được tái sử dụng |
| PR85 / PR86 / PR87 | `ba411afc…` / `1f504d61…` / `58c179d3…` | Case adapter / bootstrap continuation / funding continuation; approval chỉ đúng scope/SHA đã ghi |
| Actual NEW profile / map / basis | `8c15c49b…` / `9a4fa262…` / `a73c1616…` | Public immutable planning inputs; khác synthetic profile của phép thử |
| App integration theo Issue44 | Dev `970ef0e845c711487c26a76ced88f8f3eaa8c52b` | PR78 integration và owner-reported visual PASS đã xong; chưa là selected-release/SC10 PASS |

Full hashes, source lines, phân loại từng quyết định và đối chiếu C=D=profile của10 deployment modules: [policy audit độc lập](../evidence/tv1-architecture-evaluation-20261206/policy-audit.md). Bản đồ consumer/source và citations pin SHA: [handoff/architecture audit](../evidence/tv1-architecture-evaluation-20261206/handoff-architecture.md).

### 2.2 Requirement không đồng nghĩa mọi policy hiện có

- **Bắt buộc:** toàn FR/BR/NFR; kiểm chi đúng quyền/đúng một lần; Governor→Timelock→Treasury; snapshot/delegation/quorum; BUD accounting; local và một EVM testnet; receipt/event reconstruction; reorg/rebuild; same-H dữ liệu; API không giữ khóa; reproducibility và không commit secret. Nguồn: [requirements gốc](../requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), BR01–07, FR13–16, NFR01–08.
- **SC10 gốc:** review deployment, sửa lỗi nghiệm thu, chốt ABI/version, link PR/commit/transactions và testnet đúng contract đã test. **Không yêu cầu nguyên bản phải có funding helper, TTL300, cap0,5gwei hay campaign continuation.** Nguồn: [TV1/SC10](../requirements/TV1_Cong_viec_Smart_Contracts.md#sc10-chốt-contract-cho-testnet-và-bài-nộp).
- Requirement nói số demo là cấu hình đề xuất khi bắt đầu, nhưng nay đã pin source/profile; **lượt đánh giá này giữ nguyên** GOV1.000, phân bổ400/300/200/100, BUD20.000/seed10.000, threshold50, quorum20%, timestamp clock, delay60/voting300/timelock120.
- K cấu hình được ở indexer, demo mặc định2 theo FR14. Hard K2 ở campaign, TTL300, fee/gas/reserve/fences/no-resend là safety policies đã phát sinh; không được tự bỏ chỉ vì không nằm nguyên văn đề bài.
- NFR04 yêu cầu read-indexer retry/backoff; không suy thành quyền retry signing/broadcast trong executor.

### 2.3 Không mở lại acceptance đã có

[TV2 đã ACCEPT numerical allocation/reserve/incoming accounting](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7451736166): allocation **0,040572133875 ETH**, gồm monetary reserve **0,001932006375 ETH**; funding gross cap **0,0028875138 ETH**. [Owner đã chọn funding2/2/2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7455377024). Backup/custody/exclusive-use đã confirmed, không yêu cầu tạo/backup lại ví.

Incoming0,08 ETH là retained public observation, không phải fresh balance hay spending grant; phần inventory dư không mở rộng allowance. Phí incoming do external sender trả, ngoài30 operations, không trừ lần nữa hoặc dùng để nâng outgoing cap. **Historical case vẫn NOT_ELIGIBLE/HOLD, UNKNOWN exposure không bằng0 và không là credit.** Không đọc real journal/wallet để làm đánh giá này.

[Evidence PR88 mới nhất](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7458272598) vẫn **TIMING_NO_GO**. CI xanh và scoped approvals cũ không tự approve delta mới hoặc cấp installation/private/spending authority. Những tài liệu cũ còn ghi accounting/backup/integration pending phải đọc với current disposition, không tái mở các quyết định đã nhận.

## 3. Benchmark độc lập và raw evidence

### 3.1 Phương pháp và ranh giới cô lập

- Node24.15.0; Anvil1.8.5; Linux/WSL2, i5-8265U,8 logical CPUs, RAM khoảng6,1GiB. Thông số/hashes: [environment.txt](../evidence/tv1-architecture-evaluation-20261206/environment.txt).
- Clone source D **disposable**, submodules recursive đúng pin; dùng năm artifact sẵn có và chạy unchanged `loadProject`: compiler0.8.37, Osaka, optimizer200, source/ABI/metadata/dependency hashes PASS. Không rebuild/repin operating checkout.
- Fork H**12282733**, hash `0x8bed2a3770e4312f819f2133bca02e8fcf581617c97559af20376d90e8817d07`. Upstream PublicNode qua readonly allowlist; Anvil chỉ bind127.0.0.1, `--accounts 0`, manual mining, hardfork `amsterdam`; PID/executable/socket/instance/anchor ownership được harness kiểm trước mutations. **Không có real wallet/key input.**
- Các fake keys được suy từ chuỗi public test-only trong harness; khác mọi actor thực. Deployer giả được set0,05 ETH **chỉ local**. Synthetic estimates dùng recorded source bounds ×1,05 +1024 trước padding20%; synthetic allocation **0,0426201006 ETH**, **không phải** thay allocation thực0,040572133875 ETH.
- Funding/bootstrap chạy unchanged `executeCaseStage`, `createSyntheticCaseReservations` và `auditCaseBootstrapPrefix` với source audits D, không stub. Đây là full-stage engine path, **không phải measured production2/2/2 hoặc retained-bootstrap campaign**. Các claims giả chỉ nằm trong temporary test stores.
- Governance7 chạy transport synthetic riêng với profile calldata, pending estimates, fake signatures và genuine K2 receipts; không giả adapter đã có production DEMO implementation. Governance receipt/events xác nhận60/300/120 và trọng số400/300/100.
- Snapshot/revert chỉ áp dụng chain/store thử nghiệm do lượt này sở hữu. Không reset guard/authority/campaign vận hành, không tạo actual-case300s packet.

Raw: [experiment.mjs](../evidence/tv1-architecture-evaluation-20261206/experiment.mjs), [results.json](../evidence/tv1-architecture-evaluation-20261206/results.json), [summary.json](../evidence/tv1-architecture-evaluation-20261206/summary.json), [funding journal](../evidence/tv1-architecture-evaluation-20261206/funding-journal.json), [bootstrap journal](../evidence/tv1-architecture-evaluation-20261206/bootstrap-journal.json), [owned fork logs](../evidence/tv1-architecture-evaluation-20261206/owned-fork/).

### 3.2 RPC và thành phần overhead

Ba phase có tổng **23.706 logical calls** tại adapter, gồm6 local time-control calls ở demo. Không phải23.706 requests tới public endpoint: fork phục vụ phần lớn reads local. Toàn campaign có **901 readonly upstream requests**, **0 upstream mutations**; internal OS/ownership/mining checks của harness nằm ngoài counters phase. 82 local sends =30 lifecycle +50 unrelated traffic +2 fault-path accepted sends; không phải82 deployment operations.

| Chi phí đo | Funding | Bootstrap | Diễn giải |
|---|---:|---:|---|
| Journal writes | 26 | 70 | Chưa cộng số attempt writes |
| Attempt+journal persistence wall | 15,956s | 43,858s | Await các durable callbacks; không phải benchmark thuần một syscall fsync |
| Tỷ lệ persistence / phase wall | 57,84% | 38,14% | Quan sát một lượt trên filesystem/máy này |
| Fake-key signing wall | 0,014s | 0,075s | Không có encrypted keystore/KDF/password/human input |
| `eth_call` | 0 | 9.372 | Bootstrap state/linkage/role/source audits |
| Block reads | 135 | 2.991 | Canonical, pending/admission và history proofs |
| Receipt reads | 36 | 1.105 | Có nhiều lần re-observation |
| Code/nonce/balance reads | 2.437 | 6.416 | Nhiều public/private/sign/send gates |

`rpcMs` trong raw là tổng thời gian các awaited RPC callbacks, có concurrency nên **không cộng nó với persistence để dựng tổng wall**. Có thêm CPU/ABI/source hashing/submodule/Git validation/receipt recovery chưa micro-profile riêng. Filesystem persistence là dữ liệu đo thật, không được bỏ khỏi timing budget; không suy máy operator có cùng latency.

### 3.3 Gas và fee biến động

| Phase | Gas thực tiêu thụ local | Tổng synthetic gasLimit | Fee nếu mọi gas thực trả0,5gwei — mô hình |
|---|---:|---:|---:|
| Funding6 | 1.227.600 | 1.575.252 | 0,0006138 ETH |
| Bootstrap17 | 60.824.429 | 77.296.593 | 0,0304122145 ETH |
| Demo7 | 1.792.193 | 2.309.299 | 0,0008960965 ETH |
| Tổng | 63.844.222 | 81.181.144 | 0,031922111 ETH |

Mọi receipt gasUsed≤signed gasLimit. Funding mới-account tiêu204.600gas/tx trong hardfork mô phỏng này; **không hardcode21.000**. Governor CREATE tiêu29.204.627gas, synthetic limit37.092.592; actual-profile estimate29.437.589/limit35.325.107 vẫn là bộ riêng. Không kết luận declared gas>2^24 tự động invalid: recorded evidence phân biệt execution dimension và total declared gas; **mempool admission/inclusion thực vẫn chưa được chứng minh**.

Fee actual local tổng khoảng0,000001308275736 ETH thấp nhân tạo do base fee bị đặt1.000.000wei rồi giảm qua block rỗng; đây **không là ngân sách Sepolia**. Giữ cùng gasUsed, mô hình0,1gwei cần0,0063844222 ETH;1gwei cần0,063844222 ETH, vượt cả outgoing cap và planning ceiling hiện có. Không dùng mô hình1gwei làm đề xuất chi.

| Local pending base fee | Quote quan sát | Funding `max(quote,ceil(base×9/8))` | Gate0,5gwei |
|---|---:|---:|---|
| 100.000.000wei | 100.000.000 | 112.500.000 | PASS |
| 444.444.444wei | 444.444.444 | 500.000.000 | PASS đúng biên |
| 444.444.445wei | 444.444.445 | 500.000.001 | REJECT |
| 500.000.001wei | 500.000.001 | 562.500.002 | REJECT |

Đã inject base-fee spike **sau fake signature**: engine trả `FEE_CAP_EXCEEDED`, sends0, retained signed identity→UNKNOWN_HOLD. Gas-estimate spike sau ký cũng sends0/`GAS_HEADROOM_EXCEEDED`. Headroom12,5% chỉ buffer giá theo pending base hiện tại, không bảo đảm nhiều block chờ; bootstrap chọn quote/cap, **không cùng headroom formula**.

### 3.4 Chi phí history khi số giao dịch tăng

Sau complete bootstrap, chạy đúng reconciliation một lần ở mỗi mức unrelated traffic; không thay17 case records:

| Unrelated transactions local | Calls/proof | Block reads | Receipt reads | Wall local | RPC-only model100ms/call |
|---|---:|---:|---:|---:|---:|
| 0 | 1.818 | 370 | 205 | 4,588s | 181,8s |
| 10 | 1.968 | 490 | 235 | 5,368s | 196,8s |
| 50 | 2.568 | 970 | 355 | 5,089s | 256,8s |

Mỗi nuisance transaction trong harness được mine cùng2 descendants: workload này tăng **3blocks/tx**, nên slope đo là15calls/tx =12block reads+3receipt reads. **Không ngoại suy15calls cho mọi public tx**: blocks và transactions tăng đồng thời; không phải thí nghiệm tách độc lập hai trục. Source traversal có chi phí theo cả B và T, không chỉ17 operations của case.

Wall không tăng đơn điệu ở n=50; n=1/sample, warm caches/host I/O jitter, không đủ để fit latency distribution. Request count tăng chính xác; ở stress mọi call187,656ms, RPC-only model tương ứng341,159/369,308/481,901s. Đây là **mô hình giả định serial**, không percentile end-to-end hay dự báo; chưa cộng unlock/human/fsync/mining. Không cần chạy lịch sử public khổng lồ để thấy rủi ro này.

### 3.5 Latency, rate limit, timeout, network và ambiguity

Micro-benchmark24 identical logical reads,4 disjoint fake addresses, giữ thứ tự từng address:

| Injected delay/call | Serial wall | Bounded4 wall | Logical calls |
|---|---:|---:|---:|
| 0ms | 75,58ms | 23,60ms | 24 mỗi cách |
| 5ms | 222,59ms | 63,11ms | 24 mỗi cách |
| 20ms | 615,53ms | 164,62ms | 24 mỗi cách |

Nó chứng minh giảm critical path của nhóm độc lập trong phép thử nhỏ, **không chứng minh Sepolia max4 luôn nhanh hơn/không bị429**. Khi worker đầu fail,4 reads đã started đều settled, queued work dừng; không retry/cache/batch fallback.

| Ca lỗi thực nghiệm | Kết quả quan sát | Ý nghĩa recovery |
|---|---|---|
| Journal reservation fault | loads/signs/sends0; HOLD | Attempt có thật; không journal không đủ phép reset |
| Hết hạn trong LOADING_SIGNER persistence | loads/signs/sends0; unsigned prefix0 reviewable | Post-persistence gate chặn private callback; không tự cấp grant |
| Sign callback tạo chữ ký rồi throw | signs1/sends0; SIGNING_UNKNOWN_HOLD | Không có returned hash không chứng minh chưa ký |
| Expiry/gas/fee shock sau ký | signs1/sends0; signed UNKNOWN_HOLD | Không bump/resend để chữa |
| Inject429 hoặc reset tại initial public gate | loads/signs/sends0; pre-journal reviewable, reset=false | Không đi vào private; reviewable không là execution authority |
| Disconnect trước local acceptance | signs1/sends0; signed UNKNOWN_HOLD | Giữ hash, không suy no-submit từ RPC absence |
| Mất response sau acceptance | sends1; fresh proof prefix1 K2 | Untouched suffix chỉ reviewable; không resend |
| Che receipt tới timeout60ms | sends1; fresh proof prefix1 K2 | Timeout không hủy transaction đã vào chain |
| Genuine local reorg xóa bootstrap | BLOCKED/ANCHOR_NOT_CANONICAL | Không thay receipt/anchor để tiếp tục |

Raw12 fault/reorg scenarios ở `results.json`. Timeout/rate-limit injections trong engine là callback faults, không nhận là đo public-network error rate.

**Bổ sung qua surface thật, chạy riêng trong vài giây:**

- [pending.mjs / pending-results.json](../evidence/tv1-architecture-evaluation-20261206/pending-results.json): một transaction thật trên owned un-forked Anvil31337, no mining→pending/receipt timeout; mine1→included nhưng K2 timeout; thêm2 descendants→canonical K2; hung receipt RPC→bounded timeout; revert snapshot→receipt biến mất. **Chỉ một send**, không resend. Đây là confirmation helper coverage, không giả đã chạy campaign pending recovery.
- [rpc-faults.mjs / rpc-fault-results.json](../evidence/tv1-architecture-evaluation-20261206/rpc-fault-results.json): loopback HTTP thật qua existing indexer `HttpRpc`;429 hai lần→success lần3 với Retry-After1s được ghi nhận; hung HTTP và socket reset fail sau2 attempts. Backoff sleep được ghi thay vì chờ, nên đây là retry-policy/transport test, **không elapsed1s backoff measurement**. Không endpoint nào forward write tới chain.

### 3.6 Phép thử không thành công được giữ nguyên

Run1 bị tool deadline120s dừng khi chưa hoàn tất bootstrap; nó có thêm diagnostic prefix proofs bên trong timed stage. Không gán PASS, không dùng thời gian partial làm benchmark. [Diagnostics/run-1](../evidence/tv1-architecture-evaluation-20261206/diagnostics/run-1/) giữ partial journal/upstream/local mutation logs. Run2 bỏ các diagnostic proofs thêm vào đường đo, **không bỏ engine safety proof**, hoàn tất exit0. Không process Anvil của lượt thử còn chạy sau cleanup đã kiểm.

## 4. Configuration audit tổng thể

**KEEP** = giữ cấu hình/boundary này, không phải operational GO hoặc chứng minh tối ưu toàn cục. **REVIEW_REQUIRED** = tính phù hợp/thay đổi còn cần quyết định riêng; hiện trạng vẫn giữ nguyên, không tự áp dụng proposal. Nguồn D/C và line-level citations đầy đủ ở hai audit appendices; các ký hiệu E dưới đây tham chiếu §3.

| Cấu hình | Giá trị hiện tại; nguồn/mục đích | Bắt buộc? | Kết quả/độ phù hợp | Đề xuất và rủi ro |
|---|---|---|---|---|
| Governance params/clock/roles | GOV1000,400/300/200/100; BUD20000/seed10000; threshold50; quorum20%; timestamp;60/300/120; final role graph. D `governance_local`, contracts | BR/safety bắt buộc; số demo đã chốt | Source audits và7 demo E1 PASS | **KEEP**. Không đổi để vừa authority TTL |
| Authority TTL | max300s, now<expires, profile/execution:19–41 | Added safety policy, không phải voting period/NFR API TTL | E fault exactexpiry chặn; full17 last-send576s ngay mô hình1block | **REVIEW_REQUIRED** độ phù hợp với granularity. Giữ300, chia quyền/lịch thay vì nới ngầm |
| Fee ceiling | 500000000wei/gas=0,5gwei; profile/policy | Added budget policy đã nhận | E fee đúng biên; không có inclusion guarantee | **KEEP** numerical cap. Availability dưới cap là gate NO_GO riêng; thay cap cần rebudget/approval |
| Funding fee headroom | max(quote,ceil(base×9/8)); type0 frozen price. C execution:125–131, PR83 | Added owner-accepted price policy | E base444444444 vừa cap, +1wei reject; post-sign spike HOLD | **KEEP**. Buffer không mua inclusion nhiều block; không replacement |
| Bootstrap fee headroom | D quote≤cap; C còn quote≥base; không native12,5% | Added implementation policy; limitation đã được nêu | Bootstrap E PASS trong fee giảm nhân tạo, chưa spike availability/inclusion trên Sepolia | **REVIEW_REQUIRED** suitability/consistency toàn stage. Không tự áp funding formula; current accepted limitation không bị đổi nhãn thành unresolved finding |
| Gas padding | ceil(estimate×120/100); D gasLimit/C profile | Added policy20% gas units | Tất cả30 local receipts dưới synthetic limits; fresh pending estimate gate thật | **KEEP**. Không hạ để tiết kiệm; recorded limits không thay fresh admission |
| Governor CREATE | Actual profile limit35325107; source/compiler artifact-bound | Estimate/admission bắt buộc, con số context-specific | E gasUsed29204627, fork admission PASS | **REVIEW_REQUIRED** actual RPC/txpool admission và inclusion; declared vs execution cap khác nhau |
| Monetary reserve |5% padded capped fee theo sender, tổng1932006375000000wei | Added policy, numerical acceptance đã có | Không thiếu local funds; synthetic profile có reserve riêng | **KEEP**. Không bao inclusion hoặc nới gas/fee ceiling; không xin duyệt lại số học |
| Allocation/ceiling |40572133875000000wei/0,05ETH; raw actual profile | Added accepted budget envelope | Synthetic actual gas×cap≈0,031922111ETH chỉ minh họa cùng source | **KEEP**. Không dùng savings hoặc incoming0,08 để tăng allowance |
| Funding cap/reserved remainder | Gross2887513800000000; reserveAfterFunding37684620075000000wei | Added cumulative accounting | E all6 exact source operations; actual profile arithmetic riêng | **KEEP**. ReserveAfterFunding không phải5% reserve hay live balance; không count prefund principal hai lần |
| RPC provider | PublicNode pinned endpoint/chain11155111/genesis; D SEPOLIA | Một testnet bắt buộc; provider là policy | E901 upstream reads/0mutations; only small local latency test; public timing trước còn NO_GO | **REVIEW_REQUIRED** bounded latency/quota/archive/history capacity. Không failover/override identity tự động |
| Read concurrency | Fixed4 singleton workers, disjoint address groups, same-address order; C independent_reads | Added candidate optimization | E24calls nhanh hơn; error drain4/4; bootstrap còn20.876 calls | **REVIEW_REQUIRED** rollout và mở rộng dependency graph riêng. Không mặc định4 tối ưu mọi endpoint; không tăng writes in-flight |
| Confirmation depth |2 descendants, canonical receipt reread/membership; D waitConfirmed | FR14 mặc định2, campaign hardK2 là policy | Genuine pending/included/K2/reorg E PASS | **KEEP**. Không consensus finality, không hạ để fit300 |
| Funding schedule | Owner chọn2/2/2; boundaries2/4/6; C continuation | Added chosen operating policy | E full6 whole-stage PASS, **không** chứng nhận segmented production timing; retained prior later-prefix models vượt300 | **KEEP** selection; execution vẫn NO_GO đến khi đủ whole-schedule evidence |
| Bootstrap schedule | Proposed5/5/5/2, boundaries5/10/15/17; C continuation | Added proposal, chưa owner actual selection | Full17 E PASS local;5rows last-send240s ở3 inclusion blocks, +88s allowances đã quá300 trước RPC | **REVIEW_REQUIRED**; cost-aware smaller candidate §7, không dùng row-count làm time bound |
| Governance schedule |7 rows: A propose,A/B vote,caller queue/execute,D propose/vote; profile | Executed+Defeated testnet bắt buộc;7 là bounded demo plan | E state/money/events PASS, time warp; adapter không execute DEMO | **REVIEW_REQUIRED** production path và authority riêng qua các clock windows; không1grant cho toàn demo |
| Polling | Receipt4000ms e17; worker1000ms, K2; E dùng1–2ms | Added implementation defaults | E confirms logic, không đo poll4s wall thực | **REVIEW_REQUIRED** quantified jitter/request budget. Giữ defaults hiện tại; không busy-poll để cứu TTL |
| RPC/receipt timeouts | Script RPC15s; e17 receipt300s rồi K2 deadline riêng; indexer5s/request,max4attempts,250→2000ms jitter/backoff | Bounded failure/retry đọc cần thiết; số là policy | E short receipt/hungHTTP/reset PASS; hai timeout receipt/K2 không là một end-to-end deadline | **REVIEW_REQUIRED** remaining-authority budgeting và truthful total wait. Không kill signer/giả clock; timeout không resend |
| Journal/fences | Durable attempt+journal trước private; intent trước sign; signed hash trước send; fixed actor/case store | Correct capability/accounting boundary; cơ chế cụ thể added | E persistence cost lớn, failures/no retry giữ đúng boundary | **KEEP** semantics. Đo/optimize filesystem công việc tương đương, không bỏ fsync; trusted sameUID/host, không anti-rollback |
| Recovery policy | Clean sealed stableK2 prefix+NEW exact grant; signed/unknown/pending/unsealed/reorg HOLD | Added safety policy; FR14 indexer recovery là phạm vi khác | E lost response reviewable; unknown/reorg HOLD; replay execution không thêm sign/send | **KEEP** fail-closed/no-resend. Hardcrash/power-cut chưa đo, có thể kẹt hợp lệ; không hứa tự phục hồi |
| Signer boundary | Funding1deployer; bootstrap6signers trong một process; FD-only lazy load | API không giữ key bắt buộc;6-in-process là policy/trust choice | Fake signing không đo private KDF/FD/HUMAN real path | **KEEP** stage separation; bootstrap execution trust acknowledgement riêng. Không suy backup acceptance là quyền mở6signers |
| Wrapper/installation | External exact reviewed helper+Node hash; full authority/typedSHA/durable public record; NO_GO mặc định | Added PR88 candidate boundary | Chỉ đọc prior evidence, không chạy HUMAN thật | **REVIEW_REQUIRED** delta-specific acceptance, không kế thừa PR87 approval; không là spending authority |
| API snapshot/reorg config | API TTL900s, worker reorgWindow128/K2/poll1000; C config | Same-H/reorg handling bắt buộc, số là defaults | Source/consumer audit; không runtime DB/API trong lượt này | **KEEP** defaults ở scope hiện có; actual runtime phải ghi riêng. Không nhầm TTL900 với authority300 |

## 5. Root cause analysis

### RC1 — Mismatched time domains

Funding proof/authority TTL, receipt timeout, K2 waits, proposal snapshot/deadline/ETA và API snapshot TTL là năm cơ chế khác nhau. Nới timeout chờ receipt không gia hạn authority; expiry không hủy signed/broadcast tx. Whole17 hoặc cả demo không thể bị ép vào một300s grant bằng accelerated mining.

Mô hình12s/block, b inclusion blocks/row: **last dispatch `(n−1)×(b+2)×12`**, complete K2 `n×(b+2)×12`. Tại n5,b3: last-send240s; thêm proposed30s HUMAN +20s unlock/sign/fsync +30s margin +8s poll =328s **chưa có RPC**. Đây là bất tương thích lịch với assumptions hiện dùng, không finding mới trong smart contract.

### RC2 — Proof amplification và public-chain growth

Funding gate lặp actor/CREATE reads quanh durable/private/sign/send. Bootstrap còn audit constructor/runtime, role/delegation/seed/history và source gates trước renounce/seed. `sc10_case_bootstrap.mjs:85–121,393–427` scan mọi header/receipt trong range; `checkSepoliaRoles` lại audit confirmedH và tip. Receipts unrelated vẫn phải đọc theo assurance hiện tại. Prefix proof không có constant cost; pause lâu giữa segments có thể làm audit range lớn hơn.

Không chữa bằng cache receipt/skip re-observation hoặc tin riêng `eth_getLogs`: đó là đổi assurance chống omitted history/reorg. Có thể parallelize **observations độc lập nhưng giữ đầy đủ semantics**, cần thiết kế/review riêng.

### RC3 — Safety durability là một phần critical path

Engine được thiết kế fail-stop sau uncertainty, không availability-first. Post-sign network/fee/gas fault có thể để signed UNKNOWN dù sends quan sát0; đây là hệ quả giữ offline-signature risk trung thực. Fsync/trusted-host checks cũng nằm trong đường private. Các proposal chỉ tính RPC+mining và allowance20s cho tất cả private work chưa được chứng minh bởi đo này.

### RC4 — Artifact/consumer contracts chưa khép kín

`FUNDED_K2`/`BOOTSTRAP_K2`/`COMPLETE_K2` không cùng schema `DEPLOYED_K2`; DB raw config4roles khác serving metadata5roles; application release manifest khác deployment manifest; frontend nhận public runtime config chứ không trực tiếp đọc journal. Tối ưu funding không tự tạo các sản phẩm bàn giao đó.

## 6. So sánh phương án kiến trúc

| Phương án | Lợi ích | Chi phí/rủi ro | Đánh giá |
|---|---|---|---|
| A. Whole-stage, mọi reads/writes serial | Ít grants, causal order dễ giải thích | Full17 không fit300; proof amplification, partial/UNKNOWN exposure | Không chọn vận hành thực theo envelope này |
| B. Chỉ funding bounded4 | E nhỏ chứng minh giảm critical path, không tăng signed in-flight | Không xử lý bootstrap source/history/fsync/demo/handoff; mean-fit không whole-schedule GO | Thành phần hữu ích, không giải pháp tổng thể |
| C. Serial writes + dependency-aware bounded reads + phase grants | Giữ1signed send tại một thời điểm, riêng authority từng phase, cumulative history/accounting | Nhiều grants/proofs/human steps; cần time-bound theo prefix và public history | **Kiến trúc đề xuất**, có acceptance blockers §8 |
| D. Dedicated low-latency archive/full RPC hoặc verified local replica cho read proofs | Có thể giảm request RTT/quota uncertainty và giữ history availability | Chi phí vận hành, freshness/trust/endpoint/profile rebinding; không xóa số reads hay K2 | Ưu tiên đánh giá nếu C trên public provider không đủ budget; không tự failover/đổi endpoint |
| E. Chỉ dài TTL, giảmK/margin, batch signing/pipeline sends, skip/cache proofs | Có thể làm model đẹp hơn | Đổi safety/custody/nonce/reorg exposure và authority semantics | **Không chọn** trong phạm vi này; mọi thay đổi phải thiết kế/duyệt safety riêng |

Tách public preparation khỏi private execution nên được giữ. Precompute ABI/calldata/source bindings và review policy trước grant có ích; **public preproof không là lease/certificate cho phép bỏ fresh gates sau grant/claim**. Remote/hardware signer có thể là kiến trúc khác, nhưng không có measured/accepted implementation ở đây; không đề xuất đổi custody chỉ để chữa latency.

## 7. Đề xuất thống nhất cho TV4

### 7.1 Baseline quyết định

1. **Giữ nguyên contracts/governance/source D và accepted numerical envelope:**300s/K2/no-resend,0,5gwei, funding12,5%, gas20%, money5%, cumulative caps; giữ historical HOLD và mọi evidence/fences. KEEP không chứng minh mọi con số tối ưu; nó tránh thay safety policy chỉ để đạt timing.
2. **Funding:** giữ owner-selected2/2/2. Chỉ coi candidate bounded4 là optimization readonly cần review riêng; không install/repin từ báo cáo. Retained public models vẫn có stress prefix2/4 vượt300 và warm proxy prefix4≈324,53s; actual private/history timing chưa biết. Giữ NO_GO.
3. **Bootstrap:** không operational-accept5/5/5/2 chỉ vì delta đã technical-reviewed. Phải dùng workload/proof-aware schedule, không đếm17 rows như chi phí đồng đều. **Candidate để owner/peer xem xét riêng:** boundaries `[1,2,3,4,5,7,9,10,12,14,15,17]`; mỗi CREATE singleton, các đoạn còn lại tối đa2rows, giữ5/10/15/17 và original pre-renounce/pre-seed gates. Đây là **proposal thay policy/source schedule, chưa implement/chạy/duyệt**, không được dùng với engine hiện tại. Đánh đổi12grants thay4: tổng thời gian/HUMAN/proof tăng, nhưng giảm per-grant inclusion exposure. Nếu fresh proof đã vượt time budget, chia nhỏ tiếp không giải quyết được; phải xử lý RPC/proof critical path hoặc tiếp tục NO_GO.
4. **Proof/transport:** áp dụng cùng nguyên tắc bounded singleton max4 theo dependency graph cho cả bootstrap/public history khi được review; giữ ordered results, canonical membership, repeated receipt observations, confirmed/tip state và stop+drain. Mục tiêu là giảm critical path, **không giảm số fact phải chứng minh**. Thẩm định endpoint có archive/EIP1898, quota và consistency phù hợp; endpoint/provider/profile changes cần approval riêng.
5. **Durability:** đo actual target filesystem và fake-keystore KDF/human path trước grant. Giữ actual attempt/journal trước private, signed identity trước broadcast, exclusive fences/seals. Không nâng crypto CPU microseconds thành kết luận unlock nhanh.
6. **Demo và handoff là deliverables cùng design:** đặc tả reviewed source-bound DEMO execution theo từng clock window, readonly actual-manifest assembly/export và TV2 serving registration5roles. Không dùng local runner/SQL31337 hoặc gắn nhãn synthetic manifest là actual.

### 7.2 Admission budget đề xuất — không thay authority hiện hành

Với allowances30+20+30+8=88s **chỉ là proposed/unmeasured**, b3 và block12s:

| Số rows/grant | Wait tới last dispatch | RPC/extra work còn lại trước300s sau88s allowances |
|---|---:|---:|
| 1 | 0s | 212s |
| 2 | 60s | 152s |
| 3 | 120s | 92s |
| 5 | 240s | −28s |

Đây là screening model, không grant hoặc guarantee. Cần budget tất cả **fresh** public proof sau authority, post-persistence gates, per-sign/send gates, polling, local durability/private và margin. Một bootstrap complete-proof1818calls ở100ms đã≈181,8s: việc giảm segment size không mặc nhiên cứu late prefixes. Ưu tiên thiết kế để một fault trước sign dừng sạch, không cố đạt rồi tạo UNKNOWN tail.

Nếu muốn **30s safety margin thực ở mỗi send**, engine phải có reviewed guard tương ứng. Wrapper entry floor/ACK không tạo được guard sau password delivery; source hiện chỉ enforce actual expiry. Không monkeypatch clock/kill/pause signer để giả hook. Không thực hiện thay đổi này trong lượt đánh giá.

## 8. Acceptance criteria và blockers trước deployment thực

| Gate / owner | Điều kiện đóng cụ thể | Hiện trạng |
|---|---|---|
| A. Whole-lifecycle design / TV4+TV1+TV2 | Một matrix exact source/helper/profile/map, fee/gas/reserve, schedule cả3stages, time budgets mọi prefix và failure/HOLD transitions; prior approvals giữ đúng scope | Báo cáo này cung cấp evaluation; chưa là approval/cutover |
| B. Timing/NO_GO / owner+TV4 | Source-exact dependency/critical-path count; measured fake-keystore/HUMAN/fsync bounds trên target-like host; bounded RPC latency/quota/history scenarios; đủ last-send margin cho mọi boundary, không chỉ prefix0; explicit uncertainty/partial-HOLD acceptance | **BLOCKED**, hiện NO_GO;12s block/1–3 inclusion chỉ assumptions |
| C. Funding authority / owner | Fresh full readonly actual-store proof được cấp scope, history/claim/journal/attempt/seal bindings; funding grant riêng từng2rows, raw authority/hash/expiry/caps; no unresolved tail | Không tạo/đọc actual store/grant trong lượt này |
| D. Bootstrap / owner+TV4+TV1 | Owner chọn reviewed feasible schedule; six-signer execution acknowledgement; fresh proof all6 funding và prefix; CREATE admission, full audit trước renounce, final roles/delegation/seed; riêng authority mỗi segment | Full17 local source audits PASS; actual schedule/admission/authority chưa đóng |
| E. Actual deployment handoff / TV4+TV1 | Readonly reviewed assembly/export từ actual retained bytes+fresh proof:5addresses/creation blocks/txHashes, compiler+ABI/provenance/hash, raw map/profile/helper/source,17 canonical K2 receipts; final role audit H/hash +tip recheck; `mode=SEPOLIA,status=DEPLOYED_K2` chỉ sau proof, không rewrite history | Continuation CLI chỉ reconcile/execute-segment; exporter/procedure actual chưa chứng minh |
| F. Demo / TV4+TV1+TV3 | Reviewed human/wallet/CLI path, budget/nonce/source/authority riêng; actual real-time Executed700For/1000BUD/treasury9000 và Defeated100For; preserve description/proposal/request/operation/tx links |7local operations PASS, không thay actual Sepolia. Core thiếu-quỹ→top-up→retry và applicable negatives vẫn cần evidence đúng scope |
| G. Registration / TV2 | Đúng chain/name và numeric SQLdeployment_id;5 serving rows:governor,timelock,treasury,budget_token,governance_token với ABI/deploymentBlock actual. Raw config vẫn4roles; deployments/raw start dùng min **bốn raw** blocks, GOV earlier riêng; không hạ serving gate | BE06 tạo4raw rows; API sẽ503 nếu thiếu GOV. Existing local pattern không phải production registration |
| H. Same-H backend / TV2+TV1 | H/hash actual audit output gồm demo; reference publication đúngH; targetDB khác/rỗng+migrations; independent rebuild H≤head−2; checkpoint/publication/hash và normalized exports equal/0mismatch; BUD Transfer ledger không double count | Không chạy DB/API mới trong lượt này; historical acceptance giữ nguyên |
| I. Frontend / TV3+TV2 | Public runtime config API/RPC/chain/deployment_name/5addresses khớp packet; live chain data; summary/details/history cùngH/hash/revision; wrong-network/not-ready/reorg không write; wallet/receipt/visual viewport+keyboard evidence đúng selected runtime | Không browser mới trong lượt này. Prior owner visual PASS không relabel thành new Sepolia PASS |
| J. Release / owner+nhóm | Chọn scope/OptionC và exact app releaseSHA/image digests/migrations/runtime mapping đến D/helper; dependency-risk disposition; selected-runtime/clean-clone/demo/report/slides/video acceptance theo Issue44 | PR78 integration hoàn tất, **không RELEASE PASS** |

BE06 parser schema check không thay actual source-role audit. API readiness cần5roles nhưng raw scanner chỉ4 là chủ ý, không phải mất GOV logs. Frontend tip linkage/receipt success không thay K2/source/history proof. D audit tự chọn head−2: downstream phải dùng **H/hash thực audit xuất**, không chỉ đặt cùng block number hoặc dùng latest của mỗi bên. BootstrapH và post-demoH là hai packet khác nhau nếu có.

## 9. Giới hạn, rủi ro và quyết định cần owner phê duyệt

### Đã đo, chưa đo và không được suy diễn

- **Đã đo:** full30 local transactions/gas/receipts/state/events; logical RPC theo phase; persistence/signing callbacks;3history workloads; short latency/error-drain;12engine fault/reorg cases;5genuine confirmation/pending cases;3loopback HTTP retry/timeout/reset cases.
- **Mô hình:** fee sensitivity; serial fixed-RTT history cost;12s block và1–3 inclusion blocks; per-grant remaining budget; retained PR88 full-engine synthetic prefix models. [Prior-evidence](../evidence/tv1-architecture-evaluation-20261206/prior-evidence/) được giữ nhãn **evidence trước đây, không phải đo mới TV1**.
- **Chưa kiểm chứng:** actual Sepolia transaction admission/inclusion/skip blocks, actual retained prefix2/4, private signer/KDF/human timings, provider QoS/long-term error distribution, real-time full bootstrap/demo, production exporter/registration/rebuild/API/browser same-H, hard power-loss/antirollback/host compromise. Một sample không cho p95/p99 operating guarantee.
- Actual-profile estimates được giữ nguyên; synthetic safety headroom/keys/case/calldata khác. Không đổi estimate/budget thực bằng số gas rẻ hơn local.
- Filesystem trust là honest Linux fsync/rename và trusted sameUID; JS không bảo đảm xóa hết secret memory. Unsealed hardcrash có thể HOLD dù chain đã thành công; không sửa missing telemetry bằng inferred journal.

### Quyết định riêng, không tự tái xin acceptance đã có

1. Owner/TV4: whole-schedule feasibility/margin/HOLD-risk decision, bootstrap schedule (nếu đổi boundaries cần technical/safety review mới), six-signer **execution** acknowledgement và demo execution path. Không hỏi lại backup/custody/exclusive-use hoặc numerical allocation đã nhận.
2. Owner/peers: candidate helper/wrapper/FD/installation boundaries mới; provider/rebinding/proof concurrency scope nếu lựa chọn; mọi optional per-send margin hook hoặc fee-formula change. Báo cáo không self-approve PR88.
3. TV4/TV1/TV2: owner implementation/procedure của readonly actual-manifest exporter và reviewed5-role registration; exact serving/reference/target database scope trước DB writes thật.
4. Nhóm: selected app release SHA/scope/dependency risks và final evidence packet, riêng deployment pin D. Không merge/repin/release từ kết quả này.

**Không có production source/config change, real wallet/key access, real signing/broadcast, faucet request, live grant, guard/authority reset, merge, repin hoặc PR triển khai trong lượt này.** Public RPC dùng readonly để dựng fork và một bounded chainId reachability probe; mọi transaction signatures và mutations đều ở owned disposable local chain.

## 10. Tái lập và kiểm tra deliverable

[Evidence README](../evidence/tv1-architecture-evaluation-20261206/README.md) ghi commands, inputs và provenance; [SHA256SUMS](../evidence/tv1-architecture-evaluation-20261206/SHA256SUMS) ràng buộc báo cáo/raw artifacts. Giữ failure diagnostics, không thay bằng PASS snapshot.

Các checks đã chạy: full `experiment.mjs` run2 exit0; `pending.mjs`5cases PASS; `node --import tsx rpc-faults.mjs`3cases PASS; readonly `verify.mjs` xác nhận30receipts/gas bounds,700/100votes,60/300/120 từ actual local events, fault dispositions/history/drain/fee boundaries và0upstream mutations. Không chạy lại full contract/frontend/backend accepted suites vì không sửa production source và không có claim tái nghiệm thu chúng.
