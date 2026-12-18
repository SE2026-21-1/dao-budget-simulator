# SC10 — chi phí đối soát Option C

**TIMING_NO_GO.** Đo riêng `reconcileFundingCampaign` và `reconcileBootstrapCampaign` sau mỗi segment, không đo thời gian tới lần gửi cuối. Không lấy tỷ lệ này nhân với [số liệu #106](evidence/tv4-option-c-timing-20261217.json): #106 đo execution qua nhiều gate, có signer, ghi journal, inclusion tăng tốc. Đến lần gửi cuối F: 652/844/1066; B: 4601/7259/12087/7084 waves. Tổng execution 47.889 RPC; 294,02 s riêng bootstrap, chưa cộng reconcile. Chưa có phép đo mới cho toàn tuyến đó.

## Phép đo có thể lặp

Node 24.24.0, dependency theo lock, `SC10_SOURCE_ROOT` trỏ tới checkout sạch `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` đã build với submodule đúng pin. Chạy `node tests/helpers/sc10-profile.mjs` tại bản sửa và cùng file đo chép vào bản gốc `07882ca`. Fixture funding tạo lịch sử bằng khóa test công khai trong bộ nhớ trước phép đo. BOOTSTRAP dùng `campaignFixture` với funding prerequisite nguyên stage. Không đọc ví, không tới RPC thật. So sánh SHA-256 JSON proof và đa tập `[method,params]` sắp xếp, giữ số lần lặp. **7/7 cặp trùng cả hai digest.** Không chứng minh mọi thứ tự lỗi tương đương.

[JSON](evidence/sc10-reconcile-20261217.json) ghi một lần các trường trùng nhau. `byTransaction` theo thứ tự hash xuất hiện đầu tiên, chỉ tx/receipt theo hash; `repeats` là lần thứ hai trở đi của cùng request, kể cả quan sát bắt buộc. `modules` quy theo frame script có tên gần nhất, có thể quy về wrapper. `sourceAudits` là số lần kiểm nguồn gốc; mỗi B có thêm một lần quét `canonicalHistory`. `waveStarts` là method mở đợt POST trên đường chờ với cùng thời gian phục vụ giả lập (một lượt event loop), không phải critical path đo trên Internet. Trả batch đảo thứ tự. `localMs` gồm chi phí JS, stack, git, đọc artifact và tải máy. Một lượt, không phải p95.

|Prefix cuối|RPC cả hai|POST sau (trước = RPC)|Waves trước → sau|Giảm|
|---|---:|---:|---:|---:|
|F2|143|143|66 → 66|0%|
|F4|171|171|84 → 84|0%|
|F6|199|199|107 → 107|0%|
|B5|720|392|631 → 238|62,3%|
|B10|1231|903|1122 → 702|37,4%|
|B15|1780|1452|1651 → 1204|27,1%|
|B17|1830|1502|1696 → 1240|26,9%|

Tổng 7 lần: 5.357 → 3.641 waves (−32,0%), 6.074 → 4.762 POST (−21,6%). B riêng: 5.100 → 3.384 waves (−33,6%); wall local 27,193 → 35,089 s, **chậm hơn 29,0%** trong mẫu. Không kết luận tăng tốc wall time. B15 riêng có 292 lượt đọc block lặp, 166 receipt lặp và 264 `eth_call` lặp. Cùng tham số không có nghĩa cùng nghĩa vụ kiểm tra.

|RTT|B15 chỉ RPC, mô hình trước → sau|8 getter, đo delay trước → sau|
|---|---:|---:|
|25 ms|41,275 → 30,100 s|228 → 28 ms|
|50 ms|82,55 → 60,20 s|409 → 53 ms|
|100 ms|165,10 → 120,40 s|807 → 101 ms|
|250 ms|412,75 → 301,00 s|2015 → 252 ms|

Mô hình = waves × RTT. Cột cuối: Node 24.24.0, 8 `eth_call` khác data tại `0x10`, transport `readonlyRpc`, fetch loopback giả lập `setTimeout(RTT)` mỗi POST, 8 tuần tự so với một batch trả ngược, kiểm tra đúng thứ tự. Không cộng chờ mạng giả vào đo local. Không chứng minh endpoint chấp nhận batch, tốc độ chain, pending ổn định hay Q95.

## Nút thắt và giới hạn thay đổi

- `gate → campaignProof → fundingPrerequisite → receiptProof` phân loại tuần tự trước khi `reobservePrefix` kiểm lại, rồi actor, audit và kiểm lại anchor. Gọi nhiều lần quanh mỗi ký/gửi. Chi phí tăng theo tổng độ dài prefix, có thể bậc hai theo số hàng. Không chạy trước qua UNKNOWN/PENDING. Gộp lịch đọc actor của funding và bootstrap theo địa chỉ, giữ thứ tự latest/pending và hai lượt riêng.
- `auditBootstrapPrefix → signedReceipt → canonicalHistory → observeState(H), observeState(tip) → checkSepoliaRoles → recheck`. Quét `2L+T` cho L block và T receipt, kể cả giao dịch không liên quan. Tối đa 4 worker cho bằng chứng độc lập, giữ tối đa 16 receipt mỗi cửa sổ quét; replay log theo index. Matrix role × candidate và token gom tối đa 8 getter cùng lượt; chỉ `eth_call` tại số block cụ thể mới gộp POST và trùng identity trong lượt. Sai ID, lỗi, thiếu kết quả, ngắt mạng: dừng, không retry. Không gộp receipt, header, pending, latest hoặc send.
- Đọc bằng số block, đối chiếu hash H và tip đầu/cuối; **không phải EIP-1898**. Trạng thái execution chỉ tái dùng khi prefix, profile, records, tip và pending key nguyên vẹn theo logic cũ. Không thay checkpoint journal/claim/seal, không thêm cache qua gate. Không thể suy tính đầy đủ log từ hash cuối hoặc `eth_getLogs`. Không rút ngắn replay nếu chưa có bằng chứng tương đương.
- Từ prefix 10 có audit nguồn e17, từ 12 có cả historical và final. Ở B15 sau thay đổi còn 1.204 waves; riêng lượt `governance_local` được quy 434 RPC, chưa kể historical qua adapter. Mục tiêu 80% cần ≤330 waves, 90–95% cần ≤165/82. Không sửa module e17 ghim bởi source/provenance, không tái dùng kết quả giữa các lượt độc lập. Cần đánh giá riêng source pin và đo execution trên fork được phép trước khi xét lại timing; không tăng TTL.

**Hồi quy và rollback:** chạy `node --import tsx --test tests/sc10-{case-bootstrap,case-execution,bootstrap-continuation,bootstrap-continuation-ledger,funding-continuation,funding-continuation-ledger,independent-reads,prefix-proof-scheduling,manifest-export,deadline-admission,funding-remaining-path}.test.mjs`. Quay lại commit cha PR-A cho cả transport và scheduler, không sửa hồ sơ hay dùng helper khác tiếp tục một case đang HOLD. Giữ JSON so sánh. Không cấp quyền live từ benchmark.
