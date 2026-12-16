# TV4 — QA/DevOps và nghiệm thu tích hợp

**16/12/2026 — BC-03: nghiệm thu sản phẩm PARTIAL; chưa đủ điều kiện phát hành.**
[Đối chiếu nguồn, issue và hướng dẫn máy độc lập](../evidence/tv4-20261215-closeout/qa.md)
đọc cùng [ma trận duy nhất §6](../test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence)
và [phân loại yêu cầu §10](../sc10-deployment-architecture.md#10-canonical-requirement-authority-and-assurance-traceability).
49 mã là cam kết sản phẩm của nhóm, không phải 49 ca đã PASS. Phân biệt source/CI,
local hoặc mô phỏng, triển khai thật, ứng dụng trên cùng dữ liệu và nghiệm thu của người dùng/nhóm.
TV1/TV3 đã nhận phần thay đổi yêu cầu R2; TV2 ACCEPT đúng phạm vi `9265725`
trên [PR100](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100),
F100-TV2-01/02/03 đã giải quyết. [Nhóm chốt yêu cầu R2](../sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2),
không cấp quyền triển khai.

## Phương pháp và evidence đã nhận

TV1 kiểm contract, TV2 kiểm indexer/SQL/API, TV3 kiểm ví/UI. [TV4](../TV4_Cong_viec_Testing_Deployment.md)
đối chiếu độc lập kết quả sau giao dịch, kiểm quyền cuối, chống chi lặp, CI và khả năng
dựng lại dữ liệu. Mỗi kết luận gắn với phiên bản, môi trường, người thao tác và dữ liệu ban đầu.
Dùng `requestId` để kiểm một khoản chi, `proposalId` để theo dõi biểu quyết và
`operationId` để kiểm thời điểm thực thi. Cố định nguyên văn description khi tính hash.
Chỉ `Transfer` của BUD thay đổi sổ quỹ; `BudgetDisbursed` liên kết khoản chi, không ghi nợ lần hai.

- **Governance:** [L13](../evidence/sc10-architecture-20261213.json) trên Anvil 31337
  dùng script cho 17 bước bootstrap và 7 giao dịch demo. Kiểm cả hai kết quả:
  700 For → Executed, chi 1.000 BUD; 100 For → Defeated, không chi.
  Worker, API, UI chỉ đọc và DB dựng mới khớp tại H31. Không suy ra đã thao tác
  form qua ví, đã chạy sáu giao dịch funding và nhập bundle Sepolia trên cùng deployment,
  hoặc SQL bất biến qua restart chỉ vì HTTP và H/hash khớp.
- **Khôi phục:** [L15](../evidence/tv4-20261215-closeout/README.md) bổ sung
  đối chiếu SQL trước/sau từng lần khởi động lại API và worker. Số hàng và
  hash dữ liệu index đã chuẩn hóa khớp; không so cache phân trang và đồng hồ
  vận hành. DB mới dựng lại khớp H31 của chính lượt này. Không gộp với H31
  của L13; [cách kiểm độc lập](../test-plan.md#7-gói-evidence-và-điều-kiện-đóng-acceptance).
- **Chất lượng:** [BE08 native](../evidence/be08-native-performance-20261124/report.md)
  tại `7141d73` đo p95 tổng 244,665 ms, 9.830 HTTP thành công, 0 lỗi;
  thời gian công bố lớn nhất dưới tải 16.082,377 ms. Chỉ áp dụng cấu hình local đã đo.
  [Lỗi cảnh báo trễ F29](../evidence/tv4-20261129/freshness.md) thuộc lượt thử
  ngắt RPC khác; kết quả sửa lỗi không thay cho đo tải mới.
- **Con người:** [MetaMask lịch sử](../evidence/tv4-20261123-real-extension.json)
  có từ chối ký, thiếu tiền và thử lại; [form bằng bàn phím](../evidence/tv4-20261123-approved-ui.json)
  dùng adapter, không phải cùng một phiên MetaMask. CI Dev đã chạy Vitest;
  phần chưa chứng minh là tính áp dụng cho bản được chọn, không phải thiếu job frontend.

## Dữ liệu đối chứng ngày 30/11/2026

Các mục đến hết bảng ngày 30/11 và ca P2 dưới đây giữ nguyên nguồn lịch sử.
Baseline inventory `498fcf5`; Dev `cdc4a313392e3694f67bec87d051c46772a733ea` không phải release pin.
[Disposition/source/gates](../evidence/tv4-followup-20261129/acceptance.md),
[inventory 80 nhóm](../evidence/tv4-followup-20261129/qa/inventory.md),
[scope/hashes](../evidence/tv4-followup-20261129/qa/scope.json).

| Scope | Accepted/observed | Giới hạn |
|---|---|---|
| Integration/CI | PR63/64/66/67/65/68 merged; [postmerge65/68 mỗi12actualcheckoutsSUCCESS](../evidence/tv4-followup-20261129/ci/README.md), realDocker/Compose | Merge commits giữ feature history; không PR21/55/personal ancestry; CI/GHCR≠release, localDockerSKIP |
| F29 | Fix `226bcb2`, TV2 approval 6101555511; [tích hợp `4e12beb`](../evidence/tv4-followup-20261129/pr68-current-base/README.md) có 55 PASS (54 hồi quy + 1 tài liệu), riêng 26 DB/API | Không cộng lại 54 lượt trước. Giữ FAIL 46151188754; 3,367 giây chờ SQL là suy luận, không phải số đo hay lý do nới ngưỡng. |
| QA05/contract | Historical188PASS/10N/A qua3d539f1(184)+03b8696(4); [13commonobjects/source giốngCDC](../evidence/tv4-followup-20261129/qa/common-contract-continuity.json) | Không198PASS/newcampaign; source identity không runtime/artifact/API/UI equivalence; không nhập personalpayload |
| Local pipeline |6766e5e/H52 actual adapter/extension11000retry/topup2000/workerSQLAPIUI accepted; #41closed | Không thay exact1000/A+B700; SQLqueryH58≠publicationH52; không rerun |
| Receiver/handoff |#8/#9/#19/#40/#41/#42/#43closed; [actual40](../evidence/tv4-followup-20261129/issue40/README.md) |#40exec7526/packet0426 vẫndegraded/unknown16/rawfalse/Bash143≠Windows−1/Linuxwait255; historical503rootUNKNOWN |

## Bổ sung zero-request/P2-first

Old R-only: source498/tooling004, [raw](../evidence/tv4-followup-20261129/qa/zero-reverse.json), [command](../evidence/tv4-followup-20261129/qa/zero-reverse-check.txt), H29/hashd97356…fa5f, R PASS/A-U SKIP. Hash tooling cũ bind Git004, không ép script mở rộng phải có hash cũ.

New [R/A/U proof](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json), [commands/exits](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/reproduce.txt): cleanCDC/tree4a6b34fe, Node24.15/Anvil1.8.5/solc0.8.37/privatePG16.15/actualworker/API/Vite/Chrome157, owned unlocked-local adapter **NOT MetaMask**. Final-measured exit0/27.27s. H29/**fa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd**, sameSQL/API/renderedrevision; winnerreceipt1/loser0+RequestAlreadyPaid(ZeroHash)/logs0; onepayout2000; balances8000/0/2000; winnerExecutedDone/loserQueuedReadyNotDone/paidtrue. Native Execute đọcpaidtrue, đúnglỗi/no signing-send/completeobserver/nonce-blockunchanged.

Health **ok/synced/rawDecodeComplete=true/ignoredAncillary16** chỉ newCDC, không upgrade#40. OwnedAnvil/PG/worker/Chrome exit0, Vite143; cluster removed/PIDs absent. Initial failure và successful harness revisions giữ riêng, không cộngcases/campaign. Separate titleoverflow không làm payment/preflight FAIL hay responsivePASS; candidateCSS được [actualgeometry1366/390 trên static-record replay](../evidence/tv4-followup-20261129/frontend-layout/browser.json), không rerun chain.

**Bổ sung 16/12:** [T16 và rehearsal](../evidence/tv4-20261216.json) tách bốn
biến thể TC10 trên Dev khỏi kiểm restart/khôi phục PR100 và mẫu đọc Sepolia.
[Replay từng ca](../evidence/tv4-tc10-replay-20261216.json) giữ hai proposal
và một giải ngân trên cả hai DB cùng H29/hash, không phải replay testnet.
Khi demo local, chọn một biến thể, đối chiếu `receipts` → `sql` → `api` →
`ui` → `preflight`; không lấy H29 của lần khác để ghép kết quả.

## Phần còn thiếu

Checklist chốt bản nộp dưới đây cập nhật [bàn giao ngày 09/12](../tv4-checklist.md).
Chỉ đánh dấu khi có người xác nhận và đường dẫn bằng chứng đúng bản được chọn.

- [ ] **Nhóm / #44:** chốt phạm vi, SHA và tree của ứng dụng, helper, cấu hình,
  artifact frontend, digest image API/worker và bằng chứng xuất xứ CI. Phân biệt
  source contract đã duyệt `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` với các bản trên.
  Không đưa What-if vào bản nộp nếu nhóm chưa chọn.
- [ ] **TV1 + TV4:** xác nhận build/ABI/role, test âm, attack, invariant đúng source;
  đủ review và CI đúng SHA; xử lý lỗi chi sai, bỏ qua voting, delay, quyền hoặc trả trùng.
  Rà soát cấu hình, secret và rủi ro phụ thuộc trước khi công bố artifact.
- [ ] **TV4 + người vận hành / #20:** giữ STOP khi chưa qua các điều kiện
  [triển khai](../sc10-deployment-architecture.md#7-runbook-and-acceptance-handoff).
  Chỉ sau khi được phép mới dùng bằng chứng Sepolia 11155111: hash manifest, 5 contract,
  receipt tạo, code và quyền cuối, K=2, Explorer, Executed và Defeated theo thời gian thực.
- [ ] **TV2 + TV3:** đối chiếu bundle được xác minh → BE06 → worker → PostgreSQL →
  API → UI; cùng deployment, H/hash, revision công bố; rebuild DB mới bằng dữ liệu chain.
  Kiểm khôi phục, cảnh báo dữ liệu trễ, cấu hình mạng và đường rollback trước chuyển dịch vụ.
- [ ] **TV4 + thành viên độc lập / #6, #7, #16:** gắn bằng chứng còn áp dụng cho từng mã;
  chỉ bổ sung kênh thực sự thiếu. Hoàn thành clone sạch, test và demo trên máy khác,
  thao tác ví/form, giao diện, chất lượng API theo [hướng dẫn](../evidence/tv4-20261215-closeout/qa.md).
- [ ] **Bốn thành viên / #44:** đối chiếu báo cáo, slide, video, README, đóng góp,
  SHA256SUMS và hạn chế với cùng bản nộp; mỗi người diễn tập và giải thích được quyền chi.
  Nhóm xác nhận kết quả và rủi ro còn lại trước mọi đề nghị Ready PR52, merge, tag hoặc phát hành.

## Sơ đồ dùng khi trình bày

**Ai có quyền chi?** Người dùng gửi giao dịch qua Governor. Mũi tên qua
Timelock biểu diễn kiểm soát quyền, không phải tác vụ tự chạy khi hết giờ.

```mermaid
flowchart LR
  V[Ví người dùng] --> G[Governor]
  G -->|Thiếu quorum hoặc For không thắng| D[Defeated: không chi]
  G -->|Đạt và có giao dịch queue| T[Timelock]
  T -->|Đủ delay và execute qua Governor| Q[Treasury]
  Q -->|Đủ BUD và chưa trả| R[Transfer cho người nhận]
  Q -->|Thiếu tiền hoặc đã trả| X[Revert toàn bộ]
```

**Kiểm dashboard bằng gì?** So dữ liệu phục vụ với DB dựng lại độc lập và
`eth_call` tại H. Đường đọc không cấp cho API quyền ký.

```mermaid
flowchart LR
  C[Chain tại H và hash] --> W[Worker sau K xác nhận]
  W --> P[SQL đã công bố] --> A[API] --> U[UI]
  C --> B[BE06 vào DB trống] --> S[So sánh chuẩn hóa]
  P --> S
  C -->|Đọc state tại H| S
```

## Xử lý sự cố khi demo

Theo [quan sát ngày 15/12](../evidence/tv4-20261215-closeout/infra.md), apex
ở **Netlify**, FE preview là **fixture** không nối ví/API; API công khai trả
HTTP 200 nhưng là Anvil `31337/dao-demo-anvil`, H19, K0, `degraded/lagging`.
[PR101 `5b4485c`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/101)
chỉ là thay đổi trên PR, chưa chứng minh đã chuyển apex sang OpenStack.

1. Trước khi trình bày, đối chiếu nguồn, mạng, deployment, K và thời điểm
   đồng bộ. Sai mạng, không rõ bản chạy hoặc dữ liệu trễ: dừng phần trực tiếp,
   giữ ảnh lỗi đã che thông tin riêng. Không đổi sang fixture để báo thành công.
2. Nếu API và UI lệch, TV3 lưu yêu cầu và phản hồi; TV2 đối chiếu `asOfBlock`,
   hash và revision với bản công bố. Nếu block đã đổi, không kết luận sai số dư
   từ hai thời điểm khác nhau. Khi chưa rõ kết quả giao dịch, chỉ tra receipt
   và trạng thái, không gửi lại.
3. Khi vẫn chưa đủ căn cứ, TV4 chuyển sang cảnh lưu trữ có nhãn nguồn và
   nêu phần chưa đạt. [Runbook triển khai](../sc10-deployment-architecture.md#7-runbook-and-acceptance-handoff)
   áp dụng riêng; demo không cho phép chuyển dịch vụ hoặc thao tác trên Sepolia.

## Slide TV4 — nội dung và lời dẫn

### Slide 1 — Khi nào quỹ thực sự chi tiền?

- Biểu quyết thành công chưa làm giảm quỹ. Governor → Timelock → Treasury.
- Ba định danh khác nhau; một `requestId` chỉ được chi thành công một lần.
- Hình: [hai kết quả TC01 và TC02](../evidence/sc10-architecture-20261213.json).

**Lời dẫn:** “Tôi đối chiếu receipt với số dư người nhận. Đếm cả Transfer và
BudgetDisbursed là ghi nợ hai lần. Ready chỉ mô tả operation của proposal Queued.”

---

### Slide 2 — Phân biệt lỗi tạm thời với yêu cầu đã trả

- Thiếu tiền: revert, chưa paid; nạp thêm rồi thử lại đúng operation.
- Đã trả: proposal khác dùng lại request bị từ chối, kể cả khi còn đủ tiền.
- Hình: [H52 thử lại](../evidence/tv4-20261124-h52/provenance.md) và
  [H29 chống trả trùng](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json).

**Lời dẫn:** “Đây là hai thí nghiệm độc lập. Kiểm cả số dư lẫn trạng thái sau
revert. Bốn invariant dùng chung chiến dịch 100 × 50 có execute thành công;
đó là kiểm thử hữu hạn, không phải chứng minh mọi đường chạy.”

---

### Slide 3 — Dashboard có khớp với chain?

- Cố định H/hash; so sánh DB dựng mới, bản công bố của worker, API và UI.
- Tách độ trễ đọc p95 khỏi thời gian từ đủ K đến lúc giao dịch xuất hiện trên API.
- Hình: [đối chiếu rebuild](../evidence/be06-20261024/summary.md) và
  [phép đo BE08](../be08.md) với nguồn riêng.

**Lời dẫn:** “HTTP 200 không đủ nếu đọc sai deployment hay dữ liệu cũ. Tại
`7141d73`, p95 tổng khoảng 245 ms dưới 10 client. Không dùng con số local này
để mô tả tốc độ Sepolia.”

---

### Slide 4 — Điều gì còn chặn bàn giao?

- Source đã tích hợp không tương đương triển khai thật.
- Cần manifest Sepolia, giao dịch thật, dữ liệu khớp và diễn tập bản được chọn.
- Hình: [các mức nghiệm thu](../sc10-deployment-architecture.md#7-runbook-and-acceptance-handoff).

**Lời dẫn:** “Tôi giữ riêng kết quả script, trình duyệt, ví thật và người dùng.
Khi chưa xác minh được lịch sử giao dịch hoặc quyền vận hành, nhóm phải dừng;
không phát lại giao dịch để hoàn tất demo.”

## Demo/video checklist — planned, không phải đã quay

Kịch bản dựng khoảng **5 phút**, không phải thời lượng chạy chain. Dùng đoạn ghi
đã được phép hoặc bằng chứng lưu trữ, ghi rõ **nguồn, ngày, mạng, SHA, H** trên từng cảnh.
Chuyển nguồn phải đổi nhãn; không ghép hai ledger thành một. Không quay màn hình
chứa thông tin xác thực, kho ví, URL riêng hay thông báo cá nhân.

| Mốc dựng | Người trình bày và thao tác trên hình | Đối chiếu / lời dẫn |
|---|---|---|
| 00:00–00:30 | TV4 mở thông tin bản chạy, manifest và ảnh quỹ ban đầu | Hiện chain, deployment, K, 10.000 BUD; phân biệt fixture, local và Sepolia. Nếu thiếu manifest thật, ghi “chưa xác minh” ngay từ đầu. |
| 00:30–01:15 | TV3 trình bày danh sách, chi tiết, form và Treasury tại 390/1366; cho thấy focus, sai mạng và từ chối ký | Không gửi khi sai mạng; từ chối giữ draft. Chỉ gọi là thao tác ví khi có bằng chứng ví; Cancel ở popup không phải Governor.cancel. |
| 01:15–02:15 | TV1 chỉ receipt đề xuất, snapshot, tally A400+B300, queue, ETA và execute; chuyển sang đề xuất D100 | Quorum 200; sau delay mới chi 1.000, quỹ 9.000, người nhận 1.000. D100 Defeated không có payout. Ghi rõ L13 là **script local** nếu dùng cảnh lưu trữ; cắt khoảng chờ chỉ khi dựng phim. |
| 02:15–03:10 | TV4 đặt cạnh nhau receipt 0 → nạp 2.000 → receipt 1 của khoản 11.000 ở H52; chuyển nhãn sang ca H29 | Chỉ ra operation giữ nguyên khi thử lại. Ở H29 hai proposal khác nhau, cùng request, chỉ một khoản 2.000. Không dựng giao dịch trả trùng trên testnet. |
| 03:10–04:10 | TV2 mở hash block, số dư, API summary và kết quả so sánh DB mới; TV3 trình bày mất mạng/Thử lại | Dữ liệu chỉ khớp khi cùng deployment và block. Thấy lỗi thật, không đổi sang fixture. Cảnh phục hồi ngắn không phải phép đo 30 giây. |
| 04:10–05:00 | TV4 trình bày CI, invariant và chỉ mục evidence; mỗi người nêu phần phụ trách | Với bản cuối bắt buộc có Explorer, hai kết quả Sepolia và bằng chứng cùng H. Thiếu thì dừng ở video minh họa local, công khai mục chưa đạt; không gọi là video nghiệm thu. |

## Diễn tập bảo vệ BC-03

Mỗi người chọn một proposal, giải thích từ snapshot đến kết quả và ai được
chi tiền, rồi mở bằng chứng phần mình. Người khác hỏi chéo theo các câu sau:

- **TV1 — D bỏ 100 For, C bỏ 200 Abstain, không có Against thì sao?**
  Đạt: 300 tính vào quorum, 100 For > 0 Against. Nếu chỉ D bỏ phiếu thì
  thiếu quorum; nếu A bỏ 400 For, B và D bỏ 400 Against thì đủ quorum
  nhưng hòa, vẫn Defeated.
- **TV2 — Tại sao restart thành công chưa chứng minh rebuild?** Restart
  dùng lại DB cũ. Phải dựng DB trống từ chain đến cùng H/hash và so kết quả
  chuẩn hóa, bao gồm số dư và lịch sử, không chỉ đếm dòng.
- **TV3 — Nút Execute sáng có bảo đảm được trả tiền không?** Không. Ready
  chỉ cho biết operation đã đủ thời gian. Số dư và `requestId` còn có thể
  đổi trước khi giao dịch được thực thi; phải kiểm receipt và số dư sau đó.
- **TV4 — Tại sao không báo 198 ca PASS?** Hai nguồn lịch sử cho 188 PASS;
  10 trường hợp Ready(single) không thể đạt trong sơ đồ quyền cuối vì
  Governor chỉ lập lịch batch. Không cấp thêm quyền để tạo tình huống giả.

Khi diễn tập, mở lần lượt **test** (CI, seed, số lần execute thành công),
**attack** (trace từ chối và đối chứng hợp lệ), **script** (manifest, roles,
receipt) và **reconstruction** (H/hash, diff). Ghi người trình bày, người
kiểm, nguồn, kết quả và chỗ chưa giải thích được ngay trong hồ sơ bàn giao.
Đây là câu hỏi dự kiến, chưa phải biên bản bốn người đã đạt.

## Kiểm chứng tài liệu

[Checker](../evidence/tv4-followup-20261129/qa/verify_docs.py),
[kết quả](../evidence/tv4-followup-20261129/qa/verification.json) và
[stdout](../evidence/tv4-followup-20261129/qa/verification.stdout.txt) thuộc hồ sơ
29–30/11, không kiểm chứng bản báo cáo này hoặc lịch sử secret.

