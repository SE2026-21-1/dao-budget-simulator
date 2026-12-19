# SC10 — Đường triển khai Sepolia theo Plan A

## Amendment TV4 r1 · chỉ dành cho case mới

**PROPOSAL ONLY · NOT OPERATIONALLY ACTIVATED · NO LIVE SIGNING · NO LIVE BROADCAST · NO FUNDING AUTHORITY.**
Các mục 1–6 bên dưới là cơ sở lịch sử, không phải lệnh vận hành. [Plan A 4/4](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7834429441) giữ Option C; không bỏ phiếu lại, không kích hoạt Route B đổi RPC. Các chữ A/B/C dưới đây chỉ so sánh **authorization**.

### D1 — kết thúc nghiên cứu, không sửa kết quả

[Đặc tả §§2–10](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md) và [ADR dòng 499–511,555](sc10-deployment-architecture.md) phân biệt:

|Loại|Căn cứ và quyết định|
|---|---|
|A · sản phẩm|Giữ FR01–16, BR01–07, NFR01–08, TC01–14, INV01–04. Voting delay 60 s, period 300 s, Timelock 120 s theo cấu hình demo e17; **không** sửa governance. NFR02: API p95 <1 s với 100 proposal/1.000 vote, 10 client/60 s; NFR03: xử lý trong 30 s sau đủ K khi RPC bình thường. Không cái nào quy định thời hạn ký.|
|B · an toàn|Quyền giới hạn theo case, actor, intent, ngân sách, nonce và giờ tuyệt đối; admission, journal, đối soát, K2 và dừng khi không rõ. A04: hết quyền không chứng minh signer, RPC đã dừng hay giao dịch không thể được đưa vào block; theo dõi đến khi xác định được tác động.|
|C · assurance|A03 **exhaustive timing qualification → ADVANCED ENGINEERING ASSURANCE; DEFERRED / NO FURTHER BROAD QUALIFICATION; EVIDENCE PRESERVED**. Như A02, dừng điều tra lặp lại, không suy ra PASS. Chỉ xác nhận physical drain A04 trong giới hạn quan sát.|
|D · cơ chế|[PR88, TTL720 PR95/97 inactive](sc10-authority-policy.md), [wire dòng 3–16](../scripts/sc10_authority_policy.mjs), [engine 23–27,78,545–592,772–842](../scripts/sc10_case_execution.mjs), [funding V4](../scripts/sc10_funding_budget.mjs) và §2: 480 là **trần**, không phải thời lượng bắt buộc. Full prefix và digest pending toàn mạng là cách thực hiện A08, không phải rubric. Chỉ thay bằng D2/D3 sau phê duyệt.|

[Trace #112 cdc73cd](https://github.com/SE2026-21-1/dao-budget-simulator/pull/112#issuecomment-7844248689) và [kiểm tra TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7844613501): B10–15 đến lần gửi cuối, 13.956→956 RPC logic, 6.450→115 nhóm đọc (−98,22%, không phải RTT). 109 + 4×36 + 115×0,113 = 265,995 s; 109 + 4×90 + 115×0,180 = 489,7 s, thiếu 9,7 s **trước** chi phí chưa biết. Không ngoại suy Anvil sang block dày, TLS, I/O, người vận hành hoặc rate limit. Legacy **TIMING_NO_GO**; nếu thay thế được duyệt thì **inactive for new deployment**, không đòi legacy PASS. Quyết định đường mới độc lập, không kế thừa GO.

### D2 — chọn A, thay phạm vi grant, không tăng trần

|Phương án (cùng 49 yêu cầu)|Chi phí, RPC, vận hành và review|
|---|---|
|**A · 3+2**|4→7 grant bootstrap, thêm 3 lần duyệt, mở/đóng ledger và đối soát K2. Tối đa 2 thay vì 4 lần chờ trước dispatch cuối: bớt 180 s **chờ** ở 90 s/lần, không phải thời gian toàn chiến dịch. Tái dùng engine và proof, ít thay đổi nhất; phải giới hạn rủi ro khi dừng giữa cấu hình.|
|B · stage|Funding → deploy → role → handoff → delegate → seed → audit chỉ đọc. Nếu một grant mỗi stage ghi, vẫn có nhóm 5 CREATE, nhiều signer, phải đổi binding và recovery theo stage; không xử lý được chờ dài.|
|C · từng tx|17 quyền bootstrap, phạm vi nhỏ nhất, không đợi hàng trước trong grant nhưng 17 lần claim/đối soát, thêm chi phí người và RPC. Cần mở R2-07 và executor; không chọn, NOT_EXECUTABLE.|

Không có ETA thực đo cho ba cách. Với A, chỉ case mới: `[0,3),[3,5),[5,8),[8,10),[10,13),[13,15),[15,17)`. Giữ audit trước renounce ở 10, kiểm cả hai lần renounce, delegation và seed cuối. B3 còn thiếu hai contract, B8 thiếu role, B13 mới A delegate: khóa bàn giao, không coi là hoàn tất. Giữ funding 2/2/2 và toàn bộ floor V4 §2; demo quyền riêng.

Thay yêu cầu hoàn thành segment 5 hàng trong một cửa sổ bằng **expiry tuyệt đối riêng** từng grant, `0 < expiresAt − createdAt ≤ 480 s`, chọn theo phần việc và dư địa thực tế, không mặc định cấp đủ trần. Trước claim, private, ký và dispatch kiểm clock chống lùi, hạn gốc và floor áp dụng; không đủ dư địa thì không bắt đầu/không gửi. Sau expiry chỉ quan sát, K2, ghi nhận và đối soát. Không cắt, gia hạn, reset hay chuyển grant cũ. Khóa session dùng một lần, exact chain/genesis, case/campaign, source/helper/policy/map/profile, ledger history và prefix proof, từng sender/nonce/to/calldata/value/gas/fee, reserve từng signer và tổng cap. Intent trước ký, xác minh chữ ký/hash và lưu bền trước gửi. Chỉ cấp grant kế tiếp khi tiền nhiệm đóng K2, đối soát mới và chủ ví xác nhận riêng.

### D3 — A08 và D4 — tích hợp source, không cấp quyền

- Trước: `stateKey` buộc cả pending root và danh sách tx không đổi. Sau (đề xuất): [#110–111](sc10-checkpoint-proposal.md) + [#112](https://github.com/SE2026-21-1/dao-budget-simulator/pull/112) chỉ tái dùng sự kiện bất biến đã neo độc lập. Mỗi gate kiểm lại chain, H/hash, ancestry, delta liên tục, slot/receipt/log đầy đủ và K2; đọc mới latest/pending cho actors, CREATE, code, role, số dư, reserve, nonce, phí và dependency. Kẹp hai mẫu pending đầy đủ cùng parent/head trước ký và gửi. Dừng nếu signer cạnh tranh, đích liên quan, replacement, hiệu ứng gián tiếp chưa phân loại, thiếu dữ liệu, timeout hay lệch head. Chỉ bỏ qua churn đã phân loại ngoài phạm vi. Mẫu RPC không nguyên tử, không thấy mọi pool/ủy quyền/call nội bộ; nonce đơn lẻ không đủ. TV4 phải chấp nhận rõ giới hạn quan sát sau review TV1/TV2 hoặc giữ HOLD.
- [Dry run](../tests/sc10-checkpoint.test.mjs) dùng pin độc lập giả lập, lịch 7 grant, kiểm replay, TTL, ledger và thay đổi mẫu thứ hai. Không tạo wire mới; không chứng minh atomic claim hay phát hiện mọi tác động gián tiếp. #112 seal/export chỉ đọc sau bootstrap; không phải verifier giữa các hàng. Giữ exporter chuẩn kiểm lại ledger, e17, final roles, 17 receipt và strict BE06; không nhập checkpoint thẳng vào API.
- D4 chỉ tích hợp delta thử nghiệm sau review và CI. Trước activation TV4 phải đồng bộ **phiên bản mới riêng** giữa engine, [journal dòng 155/319/358](../scripts/sc10_case_journal.mjs), wrapper, verifier, exporter và pin; wrapper `handoff/sc10-funding-222` còn ghim case cũ, không dùng. Chứng minh đường cụ thể trên fixture cô lập, dư địa từng gate và khả năng đọc delta trên RPC đã ghim; không cần khảo sát mọi latency. TV1 review quyền/role/reorg; TV2 accounting/ledger/BE06; TV3 giao diện; nhóm quyết định đúng revision, TV4 quyết định rủi ro, owner cấp quyền riêng. Không migration raw bytes. Rollback trước claim: bỏ candidate, không bật legacy. Sau claim/crash/reorg: vô hiệu checkpoint, giữ mọi fence/ledger/pin, đối soát read-only từ nguồn gốc; tail không rõ HOLD, không resend.

### Runbook sau duyệt — [packet](sc10-plan-a-packet.md) và [hạ tầng](plan-a-infra.md)

Đã có mẫu public map, ABI/constructor, inventory 6+17+7, simulation #109 và quy trình phục hồi; **mọi bước thật bên dưới còn PENDING**. Case cũ UNKNOWN/HOLD, prefix=null, recoverability UNCONFIRMED; không dùng lại signer, địa chỉ kể cả CREATE, tiền, grant hoặc ledger.

1. Duyệt policy, implementation, wrapper/pin và rủi ro đúng bản.
2. Duyệt riêng case độc lập.
3. Ceremony ví mới với witness từ đầu.
4. Xác minh backup và restore.
5. Chốt map công khai, loại trừ lịch sử.
6. Mô phỏng lại 30 hàng với map mới.
7. Kiểm budget từng ví, cap và reserve.
8. Duyệt từng grant đúng lúc, không cấp trước cả chuỗi.
9. Funding 6 hàng, export sau K2.
10. Deploy 5 contract e17 và hoàn tất đủ 17 hàng.
11. Kiểm runtime, role handoff, K2, Treasury 10.000 BUD.
12. Xuất manifest + ABI, kiểm provenance độc lập.
13. TV2 bật backend riêng dao-demo-01 sau strict BE06.
14. Rebuild PostgreSQL độc lập, so cùng H/hash và sức khỏe API.
15. TV3 bật runtime dao-demo-fe-01 đúng deployment, Nginx/Tunnel HTTPS dao-budget-simulator.xyz.
16. Kiểm MetaMask, payload D1/D6 và quyền demo riêng.
17. Chứng minh Executed 1.000, Defeated không chi, còn 9.000 BUD; đối soát lại DB/API/UI cùng H.
18. Nghiệm thu Sepolia thật cùng deployment, clean clone, 49 ID và deliverable.
19. Chỉ release #52 khi đủ acceptance và rollback đúng mạng.

## Cơ sở trước amendment

**Đề xuất để review, chưa kích hoạt.** Giữ Option C: người vận hành chọn từng đoạn, dùng executor hiện có. **Ưu tiên B: chỉ cho phép ghim một RPC gần máy vận hành nếu RPC cố định không đáp ứng.** Giữ lịch 2/2/2 + 5/5/5/2. Nếu dùng được chính RPC đã ghim thì không cần sửa policy (A). Không chọn script phát trực tiếp (C). **Chưa có endpoint nào được chứng minh đủ cho đường chạy này: TIMING_NO_GO, không ký/gửi.**

Phạm vi: [Dev `00deb8c`](https://github.com/SE2026-21-1/dao-budget-simulator/tree/00deb8c79e7e2ebf59219bb8a2c35f988e54edca) → `943a866` ([#104](https://github.com/SE2026-21-1/dao-budget-simulator/pull/104) chỉ đổi tài liệu) và [mã timing #106 `44a2915`](https://github.com/SE2026-21-1/dao-budget-simulator/tree/44a2915444a873e42610287b4cac875196cd6673); đây là mốc đối chiếu, **không** chọn một trong hai làm bản cài. [R2 §§6,10–12](sc10-deployment-architecture.md), [TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7811764887) và [TV2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7812579819) phân biệt tiêu chí học thuật và quyền vận hành. D4 case cũ `UNKNOWN/HOLD`, `prefix=null`, recoverability `UNCONFIRMED`; không dùng lại tài sản, actor, lịch sử hoặc quyền. Chỉ xem xét case độc lập sau quyết định tách riêng. F97 OPEN / ACTIVATION_BLOCKER, V7 STOP, TTL720 inactive, Q95 riêng, R2-07 `PROPOSED / NOT_EXECUTABLE`; hoãn #107, incremental amendment, executor từng giao dịch và nghiên cứu timing mở rộng. Không mở lại #103.

## 1. Việc nào bắt buộc, ai quyết định?

[Đặc tả gốc §§1–7, TC01/02/12/14](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md) yêu cầu DAO đúng quyền, bỏ phiếu đúng snapshot, giải ngân qua timelock, lịch sử kiểm chứng được và rebuild. Giữ nguyên các yêu cầu, cả NFR02 (API) và NFR03 (đồng bộ sau K); **không cái nào quy định TTL cấp quyền deploy hay số lượt RPC**. Nhóm chọn Sepolia `11155111`, source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, K=2 và [profile 30 giao dịch](../scripts/sc10_case_profile.mjs). Đây là số hàng phải giữ với cấu hình này, không phải cận dưới của mọi DAO. Khoảng `[a,b)` tính từ 0, kết thúc khi chứng minh đủ b hàng.

|Đoạn|Giao dịch theo thứ tự và điều kiện sang bước sau|
|---|---|
|F0→2, 2→4, 4→6|Deployer chuyển ETH trả gas cho A/B, C/D, funding/caller. Đây là cách cấp gas của nhóm, không phải BUD. Sáu receipt K2 và `export-funding` khớp digest mới đủ làm đầu vào, không cấp quyền bootstrap.|
|B0→5|5 CREATE: GOV, BUD, Treasury, Timelock, Governor. Nonce deployer sau 6 prefund; địa chỉ dự kiến không thay receipt, runtime, liên kết và tham số constructor.|
|B5→10|Treasury cấp spender và admin cho Timelock; Timelock cấp proposer, executor, canceller cho Governor. Audit đầy đủ trước khi từ bỏ quyền.|
|B10→15|**5 lần gửi**: deployer từ bỏ admin Treasury rồi Timelock; A, B, C tự delegate. Prefix 11 còn một admin bootstrap, không phải final. Từ 12 kiểm cả biên trước renounce và quyền cuối.|
|B15→17|D tự delegate; kiểm quyền trước khi funding chuyển 10.000 BUD vào Treasury. Đủ 17 K2, audit cuối, số dư, journal/seal rồi mới xuất manifest.|
|Demo, quyền riêng|A propose → A/B For (700) → caller queue → caller execute 1.000 BUD → D propose → D For (100, Defeated). 7 giao dịch, không có tx để “đánh dấu Defeated”. Đợi clock thật: snapshot +60 s từ propose, vote khi Active, kết quả sau deadline (+300 s từ snapshot), execute từ ETA (≥120 s từ queue). Không lấy grant F/B cho demo.|

Xem [packet, preflight, recovery và bàn giao](sc10-plan-a-packet.md). TV4/operator chuẩn bị và đối chiếu; chủ ví quyết định custody, ngân sách, grant và thao tác riêng tư; TV1 kiểm source/quyền/bảo mật; TV2 đối chiếu kế toán và [strict BE06](be06.md); TV3 kiểm ví/UI cùng deployment. Không đưa khóa hay signer lên VM ứng dụng.

## 2. Đồng hồ, thứ tự và chi phí đọc

**Một grant cho một đoạn, không phải một grant cho cả chiến dịch hoặc mỗi gate.** [Wire](../scripts/sc10_authority_policy.mjs), [policy](sc10-authority-policy.md) và [engine](../scripts/sc10_case_execution.mjs) quy định profile V2, funding V4 và bootstrap V2: `maxAgeSeconds=480`, `0 < expiresAt − createdAt ≤ 480 s`, `createdAt ≤ now < expiresAt`. Bắt đầu từ `createdAt` trong bytes được duyệt, không phải khi mở CLI, claim hay mở ví. Đúng expiry cũng từ chối. Trong lần chạy, lấy max(wall mới, wall lúc vào + elapsed monotonic); phát hiện wall lùi thì dừng. Không gia hạn grant ngắn, khởi động lại đồng hồ, đổi V1/300 cũ sang 480 hay dùng thời gian chờ receipt làm TTL.

1. **Trước grant:** có thể chuẩn bị checkout/toolchain, build và đối chiếu ABI, constructor, profile/map, calldata, chi phí trần, kế hoạch `EXISTING_SEGMENTS`, nơi nhận evidence. Người vận hành có thể kiểm song song các đầu vào độc lập và đối soát read-only trong phạm vi cho phép. Chọn đúng lịch, prefix, anchor, history và digest trước khi duyệt. Không nạp signer trước. Mọi lần khởi động, kiểm lại source/helper, chờ người duyệt, nhập mật khẩu hoặc I/O **sau** `createdAt` đều tiêu hạn; preflight không thay kiểm tra mới trong executor.
2. **Trong hạn:** kiểm quyền → proof công khai → claim độc quyền đúng history → ghi attempt và journal → kiểm lại sau lưu, trước private callback. [Loader](../scripts/sc10_case_signers.mjs) chỉ nhận password qua pipe FD3, funding chỉ deployer, bootstrap đúng sáu signer. Mỗi hàng: proof và fee/estimate → ghi intent → kiểm lại sau lưu → ký, so identity chính xác → lưu hash đã ký → kiểm lại sau lưu và ngay trước `eth_sendRawTransaction` **một lần**. Mọi lần vào private/sign/dispatch phải còn hạn. Nếu ký trả về muộn vẫn phải giữ identity, không được gửi. Không sửa nonce, giá, calldata hay ký bù.
3. **Funding có thêm điều kiện:** wrapper entry còn >400 s, consumer password ≥300 s theo policy (không phải chốt tự có trong CLI). Engine V4 đòi còn **>300 / >240 / >120 / >30 s** khi claim / private / sign / signed và dispatch, đồng thời vượt [ngân sách đường còn lại](../scripts/sc10_funding_budget.mjs) tại sign/signed/dispatch. Lần ký đầu cần >254,475 / 269,112 / 284,500 s tương ứng ba đoạn. Bootstrap V2 kiểm expiry, không có cùng floor V4. Không dùng CLI trực tiếp để bỏ wrapper hay đổi phiên bản.
4. **Sau mỗi lần gửi:** [waitConfirmed](../scripts/governance_sepolia.mjs) đợi receipt thành công, block chứa đúng hash/index và 2 block con, đọc lại receipt. Poll mặc định 4 s; timeout mặc định 300 s cho chờ receipt, rồi có deadline riêng cho K2. Không bảo đảm inclusion hay finality. Nếu còn hàng trong grant thì chờ này và proof kế tiếp phải để lại đủ hạn cho hành động tiếp theo. Sau dispatch cuối, receipt/K2, đối soát cuối, ghi và seal sự kiện thực tế, `reconcile` riêng và export có thể sau expiry (R2-06). Không suy từ timeout rằng mạng đã dừng hoặc chữ ký vô hiệu.
5. **Qua đoạn:** chỉ xét grant mới khi `PREFIX_K2_REVIEWABLE`, không tail mơ hồ, hồ sơ đã seal, proof/anchor/digest và mọi điều kiện còn đúng. Chỉ suffix chưa đụng tới đến biên gốc nếu thực sự dừng sạch; không cố tạo expiry để chia đoạn. Mất phản hồi: tra đúng hash, không gửi lại. Thiếu hash sau intent, pending, chưa K2, reorg, sai identity hoặc chưa seal: HOLD/BLOCKED, bảo toàn hồ sơ và theo dõi ảnh hưởng. `COMPLETE_K2` của từng stage không phải nghiệm thu. Xem [funding](sc10-funding-continuation.md) và [bootstrap](sc10-bootstrap-continuation.md).

### Đọc bắt buộc trong luồng hiện tại, không phải số lượt do giảng viên yêu cầu

|Bằng chứng và RPC|Lặp vì sao; phần có thể chạy song song|
|---|---|
|`eth_chainId`, `eth_getBlockByNumber` (genesis, anchor, H, tip, pending), `eth_blockNumber`|Giữ chain/genesis, hash canonical và K2 ở mỗi biên; reorg có thể xảy ra giữa các lượt. H = head − 2 cho audit hiện thời. `latest`/`pending` đọc song song để lập khóa trạng thái, không thay nhau.|
|`eth_getCode`, `eth_getTransactionCount`, `eth_getBalance`|Đối chiếu 9 actor latest/pending, nonce và số dư dự kiến trừ value + phí thật; funding kiểm cả 5 đích CREATE trống và số dư neo deployer. Adapter kiểm nonce/code tại H/latest/pending hai lần. Song song giữa địa chỉ, đúng thứ tự trong từng địa chỉ.|
|`eth_getTransactionByHash` → `eth_getTransactionReceipt` → block → receipt lần nữa → head|Một `receiptProof` K2 thành công có 5 đọc: chữ ký, sender, nonce, chain, data, value, gas, price, trạng thái, địa chỉ tạo, index/hash, ổn định và độ sâu. Phân loại lịch sử/tail trước; kiểm lại toàn prefix sau đó, không bỏ qua UNKNOWN. Hash vừa ký phải chưa xuất hiện trước dispatch.|
|`eth_call`, `eth_getLogs`, code, header và receipt lịch sử|[Adapter](../scripts/sc10_case_bootstrap.mjs) và [audit e17](../scripts/governance_local.mjs) kiểm runtime, liên kết, clock/quorum, role admin/holder, lịch sử grant/revoke/operation, delegation và token tại H và tip. Quét từ CREATE đầu: L block + T receipt **kể cả tx ngoài DAO**; adapter đọc lại L header. `getLogs` lọc không tự phát hiện log bị bỏ. Replay theo thứ tự; không chia sẻ giá trị giữa H/tip hay hai verifier.|
|`eth_gasPrice`, `eth_estimateGas`, block pending|Giá, base fee, gas limit và padding 20% ở trạng thái mới. Không cố định bằng quote preflight. Không phát song song các hàng khác nonce, kể cả khác signer: kế toán, dependency và prefix K2 vẫn tuần tự. Reconcile không chọn lại giá.|

**Dev khác #106:** Dev dùng POST đơn, đã có đọc song song cho funding và lượt kiểm lại prefix. [Delta #106](https://github.com/SE2026-21-1/dao-budget-simulator/compare/00deb8c79e7e2ebf59219bb8a2c35f988e54edca...44a2915444a873e42610287b4cac875196cd6673) mở rộng sang actor bootstrap, proof độc lập và các hàng đã seal K2 sau preclaim (tối đa 4 worker), cửa sổ 16 receipt lịch sử, tối đa 8 getter độc lập. CLI chỉ gom POST cho `eth_call` cùng lượt ở block đánh số, đối chiếu id; không gom latest/pending, receipt hay gửi. Tái dùng bản parse funding riêng trong grant và ABI trong audit, không dùng cache để vượt restart. Không bỏ hàng, lượt kiểm lại, journal hoặc chốt quyền.

## 3. Vì sao vẫn không kịp?

[Số liệu execution #106](https://github.com/SE2026-21-1/dao-budget-simulator/blob/44a2915444a873e42610287b4cac875196cd6673/docs/sc10-execution-results.md) và [JSON gốc](https://github.com/SE2026-21-1/dao-budget-simulator/blob/44a2915444a873e42610287b4cac875196cd6673/docs/evidence/sc10-execution-20261217.json): `optimized` đo `465653c`, từ đó đến `44a2915` chỉ thêm tài liệu, dữ liệu và helper đo. Baseline `07882ca` đã khác Dev ở lịch đọc actor; **không gán số đo cho Dev**. Anvil local, mine thủ công, trung vị riêng 3 lượt, không phải Sepolia. Một wave là đợt chờ RPC chồng lấn, không phải một request. Không lấy kết quả giảm thời gian đối soát để suy ra execution.

- Đến dispatch cuối B10→15: `campaignProof` **3 + 4×5 = 23** (preclaim, reserved, trước loader và bốn chốt mỗi hàng). Mỗi lần kiểm lại funding, prefix, anchor, accounting, actor. Có 776 `receiptProof` (3.880 RPC), 275 `chainGate` (1.100 RPC), 5 lần chọn giá và 20 estimate. `executionAudit` gọi 22 lần, nhưng trên chain tĩnh chỉ 5 cache miss cộng preclaim: prefix 10,10,11,12,13,14. Gồm 6 audit bootstrap và 3 final e17, **không phải 23 full audit**. Tổng 13.956 RPC đến dispatch; waves 12.050 → 6.450, không giảm tổng RPC.
- `stateKey` gồm prefix/profile/records, tip (number/hash/root/tx) và pending (number/parent/root/tx). Đổi giữa các gate làm mất cache; đổi **trong** audit thì `BOOTSTRAP_AUDIT_STATE_CHANGED`. Từ prefix 12, riêng hai audit e17 khi cache miss đã có ít nhất 2×118 lượt chờ tuần tự theo fixture (§7 số liệu): 23,6 s tại 100 ms, 11,8 s tại 50 ms **chưa có getter/CPU/traffic khác**. Tip có thể tiến sau một slot khoảng 12 s; pending có thể đổi sớm hơn. Thêm TTL hay tách đoạn không chữa được cửa sổ này.
- Mô hình tới **bắt đầu dispatch cuối**: `W × RTT + 36 × (m−1) + R` giây, một slot inclusion và hai slot K2 mỗi hàng trước. `R` là phần chưa tính, không chồng lấn: từ tạo grant đến entry, CPU/I/O, HUMAN, signer, polling, trễ inclusion ngoài giả định, traffic và các lượt phát sinh. Với 480 s trọn vẹn, B10→15 cần `RTT < (336−R)/6450` giây. Nếu tạm bỏ R: <52,1 ms; minh họa R=60 s: <42,8 ms, **không** phải margin được duyệt. 100 ms → **789 s**; 50 ms → **466,5 s**, chỉ còn **13,5 s**; 25 ms → 305,25 s, còn 174,75 s. B5→10 cũng đã 495,8 s tại 100 ms. Không suy GO từ RTT trung bình hay từ việc số dương.
- Local B10→15: wall đến dispatch 90,854 s (CPU Node 45,553 s; ghi 19 journal + 20 attempt tổng 4,992 s), execution gồm K2 cuối và seal 104,584 s; đối soát ngoài executor thêm 15,157 s. Bảy đoạn: execution 47.889 RPC, 21.919 waves, wall 274,137 s; reconcile riêng 6.310 RPC, 49,648 s. Không cộng dispatch hay timer con lần nữa, không lấy wall local làm R.
- [Quan sát 09/12](evidence/tv4-timing-resolution-20261209/README.md): Node startup 61,551–89,423 ms; loader thử 1/6 signer 218–273 / 1.055–1.141 ms; [một lần ký giả lập](evidence/tv4-timing-resolution-20261209/fake-loader-calibration.json) 12,875 ms. PublicNode 43 đọc khác loại mean 267,345 ms, p95 380,276 ms, không phải RTT hiện tại hay bound. Mô hình funding riêng dùng 187,657 ms/wave, HUMAN 30 s, loader 20 s, 1 s/ký, 8 ghi trước ký ×3 s và 60+8 s cho inclusion/K2/poll giữa hàng; tại kịch bản mean cũ F4→6 thiếu 2,013 s ngay lần ký đầu. Không thay giả định bằng 36 s của mô hình #106. Chi phí ví thật, người vận hành, churn và confirmation thực tế chưa xác định.

**Kiểm tra ngắn RPC cố định của TV4 lúc 06:11:53 UTC ngày 18/12/2026.** Từ máy làm việc, Node 24.15.0 `fetch` POST tuần tự đến `SEPOLIA.rpc` (PublicNode): HTTP 200, `eth_chainId = 0xaa36a7` trong 317 ms; năm `eth_blockNumber` đều trả `0xbc9d3f`, lần lượt 184, 124, 102, 111, 105 ms. Ngay mẫu đọc block nhanh nhất cũng cao hơn 52,1 ms trong phép tính trên. Đây là lý do không chọn A trên kết nối đã quan sát, **không** phải cận dưới RTT, benchmark đường proof, xác nhận genesis/pending hay bằng chứng đủ quyền vận hành.

Để quyết định có thể chỉ đổi sang RPC miễn phí khác từ máy này không,
06:14:14–16 UTC cùng ngày kiểm tra ba [URL công khai](https://chainid.network/chains.json)
không credential, không redirect, không gửi map hoặc dữ liệu ví. Cùng Node/fetch,
chainId và genesis khớp, sau đó ba lượt `eth_blockNumber` tuần tự mỗi nơi:

|Host|chainId / genesis (ms)|Ba lượt đọc (ms)|
|---|---|---|
|sepolia.drpc.org|328 / 320|85, 86, 88|
|sepolia.gateway.tenderly.co|422 / 425|484, 312, 251|
|rpc.sepolia.ethpandaops.io|531 / 1245|249, 275, 261|

Không chọn ba URL này: chưa thấy mẫu nào dưới ngưỡng ngay cả khi bỏ R.
**Điều kiện vật lý cho B:** TV4 cần xác định một endpoint Sepolia đã đồng
bộ gần máy operator (ví dụ node sẵn có trên LAN tin cậy qua HTTPS, không
đưa signer lên node), có khả năng phục vụ lịch sử, pending và tải thực.
Chưa có endpoint như vậy được xác minh. Không thuê hay dựng thêm hạ tầng
chỉ dựa trên bảng này. Nếu không có đường gần, không coi phê duyệt thay
pin là đủ, cũng không tiếp tục thử ngẫu nhiên endpoint.

## 4. So sánh trong Option C

Các chữ A/B/C dưới đây **không** phải B*/C* giả định trong báo cáo đo. Số thay đổi đếm theo quyết định cần sửa, không phải số dòng code.

|Tiêu chí|A — giữ nguyên|B — đổi pin vận chuyển RPC|C — Foundry + script trực tiếp|
|---|---|---|---|
|Đáp ứng và tái sử dụng|Giữ 30 hàng, toàn bộ policy, exporter và BE06|Như A, không đổi contract/FE/BE|Dùng được 5 contract, constructor, role audit; không đủ giao thức Option C|
|Thay đổi và việc còn lại|0 sửa policy; review/cài đúng helper, chuẩn bị offline, xác minh đường cố định|1 ngoại lệ pin, review helper/profile và đường nhận kết quả; chưa có endpoint được chọn|Ít nhất phải bổ sung grant, claim/ledger, proof funding và export tương thích; trùng executor|
|Phụ thuộc RPC, thời gian|PublicNode ghim cứng; B10→15 789 s ở 100 ms, 466,5 s ở 50 ms trước R|Cùng W theo giả định; 305,25 s ở 25 ms trước R, không phải dự báo|Vẫn tuần tự K2/role/estimate: 16×36 = 576 s chỉ để chờ giữa 17 hàng trước gửi cuối nếu chạy liền; không có phép đo tương đương|
|Rủi ro và an toàn|Expiry, pending đổi, partial HOLD; giữ custody và fail-stop|Thêm rủi ro provider thiếu/sai dữ liệu hoặc rate limit; giữ mọi kiểm tra và quyền như A|[Script](../scripts/deploy_sepolia.mjs) có kiểm chain/source/cap và journal nhưng không thực thi grant segment, fence, lịch sử và bundle như A; không được chạy để đi vòng|
|Duyệt và khả thi|Không có chứng cứ đủ. Chỉ cân nhắc vị trí mạng gần provider khi chính máy vận hành và custody được duyệt; không chuyển ví lên VM/cloud|Ưu tiên đưa ra review vì tác động trực tiếp cả hai nút thắt mà không bỏ proof. Cần quyết định bên dưới và đủ điều kiện vận hành như A|Không chọn: cần thay policy và làm lại nhiều phần hơn; không được duyệt|

### Amendment B — PROPOSED / INACTIVE, chỉ cho case mới

**Cũ:** `sc10_case_profile.mjs` đòi `profile.endpoint === ENDPOINT === SEPOLIA.rpc` (PublicNode); `manifestTemplate.network` phải đúng toàn bộ `SEPOLIA`. `sc10_case_cli.mjs` tạo cả transport đọc và thực thi từ hằng này. Không có cờ chọn provider. Đổi URL trong profile, môi trường hoặc script e17 không phải cách chuyển hợp lệ.

**Đề nghị thay đúng ràng buộc transport:** “Với **một case mới độc lập**, cho phép một URL HTTPS Sepolia công khai không chứa credential, gần máy operator, được ghi cố định trong bản helper duyệt riêng và khớp chính xác `profile.endpoint` trong bytes được duyệt của case đó. Dùng cùng pin cho preflight, reconcile, execution và export; cấm override tùy ý, redirect, fallback, đổi giữa campaign và retry gửi. Không sửa `SEPOLIA`, network template, script hash hoặc provenance e17; ghi rõ trong evidence pin mạng tham chiếu e17 và endpoint vận chuyển thực tế. Nếu không chứng minh được sự phân biệt này tương thích với verifier, wrapper và strict BE06 thì không áp dụng. Không thay cách đọc lịch sử bằng checkpoint.”

- Không sửa profile/grant/ledger đã có. Policy, helper SHA, profile digest, authority, kế hoạch và cài đặt mới phải khớp; kiểm tra chain/genesis, canonical K2, hai lượt proof, nonce/role/code/fee/cap/reserve, tính đúng chữ ký, journal, expiry/floor và recovery giữ nguyên. Không tính một health check thành khả năng chịu tải. A03 chỉ xét đường dự định, không yêu cầu nghiên cứu thêm mọi RTT; vẫn phải giải trình chi phí chưa biết, khả năng dừng, tác động chưa rõ và thời gian còn lại ở các chốt. Không có evidence cho cả funding, bootstrap và `stateKey` ổn định thì vẫn NO_GO.
- Đề nghị nhóm quyết định phạm vi trên đúng revision, TV1 review bảo mật và binding, TV2 kiểm accounting và tương thích intake, TV4 chịu trách nhiệm chọn đường và quyết định **riêng** về residual risk; chủ ví/operator phê duyệt từng grant sau khi đủ điều kiện. Giảng viên xác nhận nếu thay cam kết nghiệm thu. Không suy approval từ merge, không áp dụng khi còn blocker. Chưa đổi code vận hành, pin hoặc policy.

**Dự phòng chỉ khi vướng tổng thời gian B10→15 nhưng audit riêng đã đứng vững:** xem xét riêng thêm đúng biên **12** sau hai renounce: `[5,10,15,17] → [5,10,12,15,17]` cho case mới, không đổi funding. `[10,12)` kết thúc sau hai K2 và audit final; `[12,15)` chỉ được xét sau seal, đối soát toàn bộ và grant độc lập. Không reset grant cũ, tự cấp quyền, sửa dữ liệu cũ hay bật một hàng/grant. Phải sửa đồng bộ `SEGMENT_ENDS`, [descriptor ledger](../scripts/sc10_case_journal.mjs), [coordinator](../scripts/sc10_deployment_coordinator.mjs) và fixtures trên phiên bản được duyệt riêng; quyền duyệt như B. **Không hợp lệ với code hiện tại.**

Căn cứ giới hạn: JSON #106, trial 1–3 `optimized` B10→15, dispatch thứ 2 ở 2.721/2.737/2.713 waves, cuối 6.447/6.458/6.450. Proxy nửa đầu `2721×RTT + 36 s`; chênh lệch từng cặp có trung vị 3.726 waves, proxy nửa sau `3726×RTT + 72 s` **chưa biết** chi phí thay phần xử lý sau gửi thứ 2 bằng startup, preclaim, private và lịch sử mới ở prefix 12. Ở 100 ms đã là 308,1 và 444,6 s trước điều chỉnh và R, B5→10 vẫn vượt. Không dùng cách tách này để tuyên bố xử lý được mạng chậm, hoặc nếu `stateKey` đổi trong audit. Không tự động chuyển sang C.

## 5. Kiểm thử review, không phải lệnh triển khai

Node 24.15.0, dependency theo lock. Chạy tại gốc checkout cần review, offline. Hai lệnh đầu dùng fixture tổng hợp; lệnh cuối chỉ áp dụng cho #106 có batch. Không chạy benchmark hay tạo ví vận hành.

```bash
node --test --test-name-pattern='post-sign budget refusal|final factual K2 may be late|production monotonic elapsed' tests/sc10-funding-remaining-path.test.mjs
node --test --test-name-pattern='expiry cleanly|expiry before/after|accepted/lost|source audit changing pending|retained receipt drift' tests/sc10-bootstrap-continuation.test.mjs
node --test --test-name-pattern='numbered calls|batch missing|batch wrong-id' tests/sc10-independent-reads.test.mjs
```

Oracle: từ chối ký/gửi mới sau ngưỡng, giữ hash khi đã ký, sau mất phản hồi chỉ K2 thật mới nâng prefix; đổi pending/reorg không được mở signer tiếp; batch thiếu/sai id không retry. Bootstrap fixture kiểm logic phiên bản cũ, không dùng thay bằng chứng V2/480. Đối chiếu tương thích V2/480 với [bước Offline Option C](../.github/workflows/sc10-deployment-architecture.yml) khi thay helper; không gán kết quả local cho Sepolia.

**Ca kiểm tra pin và biên chạy được trên bản hiện tại** (không gọi RPC, không ký). Khi review B, đối chiếu `pin` với đúng URL công khai đề nghị trên revision thử nghiệm cách ly, không lấy giá trị kỳ vọng từ helper. Chỉ đổi `ends` nếu review riêng phương án 12. Đây là đầu vào kiểm thử, không phải cờ cấu hình vận hành.

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { fundingFixture, encode } from './tests/helpers/sc10-funding-synthetic.mjs';
import { PROFILE_TTL480 } from './scripts/sc10_authority_policy.mjs';
import { validateCaseProfile, sha256 } from './scripts/sc10_case_profile.mjs';
import { buildDeploymentPlan } from './scripts/sc10_deployment_coordinator.mjs';
const pin = 'https://ethereum-sepolia-rpc.publicnode.com';
const ends = [5, 10, 15, 17];
const { options, profile } = fundingFixture(2, PROFILE_TTL480);
assert.equal(validateCaseProfile(options).profile.endpoint, pin);
assert.equal(profile.manifestTemplate.network.rpc, 'https://ethereum-sepolia-rpc.publicnode.com');
const plan = buildDeploymentPlan({ ...options, helperSource: options.helperSha,
  applicationReleaseSource: '9'.repeat(40), operationalPolicySha256: '8'.repeat(64) });
assert.deepEqual(plan.reviewBoundaries, { FUNDING: [2,4,6], BOOTSTRAP: ends });
assert.deepEqual([plan.canSign, plan.canSend, plan.canResume], [false,false,false]);
for (const endpoint of ['https://other.invalid', pin + '?override=1']) {
  const profileBytes = encode({ ...profile, endpoint });
  assert.throws(() => validateCaseProfile({ ...options, profileBytes,
    approvedProfileSha256: sha256(profileBytes) }), /INVALID_CASE_PROFILE/);
}
JS
```

Trên bản thay đổi, còn phải chứng minh đường thực dùng pin đó (cả POST đơn/batch), không fallback khi lỗi, từ chối sai chain/genesis và giữ digest cũ nguyên nghĩa. Nếu xét biên 12, dùng fixture continuation với K2 ở 10/11/12: từ chối grant nhảy 10→15 hoặc 11→15 trên lịch mới, không claim khi chưa seal 12, không có lần gửi thứ ba trong 10→12, đối soát và cấp riêng 12→15, đủ 17 hàng mới xuất. Đối chiếu bản cũ vẫn từ chối 10→12. Đây là tiêu chí kiểm thử delta, **chưa phải kết quả PASS**.
