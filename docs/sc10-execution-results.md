# Đo execution SC10 Option C — 17/12/2026

**Kết luận: TIMING_NO_GO ở 100–250 ms trên mô hình đã chọn.** Không thể dùng so sánh reconciliation cũ để suy ra execution. Xem [phân tích và ADR đề xuất](sc10-execution-decision.md). Không dùng kết quả local làm quyền ký hoặc dự báo xác suất Sepolia.

- Gốc `07882ca370254e0f1da7a6aa395cd0825653ef9d`, HEAD #106 trước sửa `6c559451de3922e7d5489860c382b3e9a6799420`. `optimized` là helper của bản này, nhận diện bằng SHA-256 trong [dữ liệu](evidence/sc10-execution-20261217.json). Không chạm #107. [Số gốc](evidence/tv4-option-c-timing-20261217.json) là một lượt trước đây, không dùng thay lượt chạy lại.
- Chạy từ checkout từng revision, cùng file [đo](../tests/helpers/sc10-execution-profile.mjs) chép vào `tests/helpers/` nếu bản cũ chưa có. `npm ci --ignore-scripts` theo lock. Node 24.15.0, Anvil 1.8.5, checkout `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` sạch với submodule và artifact. `SC10_CASE_SOURCE_ROOT` là đường dẫn tuyệt đối checkout đó. Không bật `SC10_CASE_FORK_ALLOW_RPC_READ_ONLY`.

```bash
SC10_OPTION_C_LOCAL=1 SC10_CASE_ANVIL="$(command -v anvil)" \
  node tests/helpers/sc10-execution-profile.mjs
```

Cùng basis, tài khoản test xác định, V2/480, funding V4, bootstrap V2, 2/2/2 và 5/5/5/2. So digest 23 operation và policy giữa các lượt. Case ID chứa PID, grant timestamp, inode, block hash và digest phụ thuộc chúng khác nhau theo thiết kế; không copy một grant/journal sang node khác. Anvil mới `--no-mining`, genesis fixture, không fork, firewall chỉ loopback, signer test và journal thật trong `/tmp`, kiểm tra ownership, manual mine 1+2; không lấy dữ liệu ví hoặc RPC ngoài. Không dùng mạng giả chậm để cố hoàn tất khi grant đã hết hạn. Không chạy demo/export trong phút đo. `run.grant()` gồm đối soát chuẩn bị, nằm ngoài execute giống #106. Không dùng `options.clock` giả trước mỗi execute.

Đo `performance.now()` và `process.cpuUsage()` của Node (user+system, không gồm CPU Anvil/Git, có thể vượt wall); máy dùng chung, có tải cạnh tranh, CPU/time gồm instrumentation. Hook phạm vi tiến trình chỉ thêm timer quanh helper và nạp fixture `campaign` hiện có, không thay module e17. Một wave mới mở khi RPC đầu wave trước đã trả về. Vì các worker chồng lấn, số wave dao động; không ép bằng số gốc, không phải DAG chính xác tại mọi latency. Các bảng chính lấy **3 lượt mỗi bản**, trung vị riêng từng đại lượng. Lượt bổ sung 4 để đo TTL chính xác từ `expiresAt` thay vì lấy 480 s từ lúc vào execute. Các lượt có `clock=elapsed` dùng 480000 − wallMs, `clock=grant` dùng expiresAt − Date.now() (bao gồm lượt optimized 3); chỉ khác cách ghi cột cuối, không thay engine clock. Không dùng xấp xỉ elapsed để cho phép hành động. Xem dữ liệu theo gate bên dưới. Không dùng thời gian host để suy ra tốc độ mạng.

## 1. Đầu execute → bắt đầu dispatch cuối

Waves là trung vị theo segment. Các cột giây là mô hình như #106: `waves × RTT + 36 s × (số hàng − 1)`, chỉ một slot inclusion và hai descendants. TTL 480 s từng grant, không phải tổng campaign. Chưa tính CPU, signer, fsync, churn, đợi thêm block, poll/retry hay margin. Dưới TTL **không** phải GO.

|Segment|Gốc #106|07882ca|6c55945|Sau|Giảm so chạy lại|Giảm so gốc|25 ms (s)|50 ms (s)|100 ms (s)|250 ms (s)|
|---|---|---|---|---|---|---|---|---|---|---|
|F0-2|652|645|642|633|1.9%|2.9%|51.825|67.65|99.3|194.25|
|F2-4|844|831|831|827|0.5%|2.0%|56.675|77.35|118.7|242.75|
|F4-6|1066|1045|1051|1045|0.0%|2.0%|62.125|88.25|140.5|297.25|
|B0-5|4601|4591|2963|2634|42.6%|42.8%|209.85|275.7|407.4|802.5|
|B5-10|7259|7238|4186|3518|51.4%|51.5%|231.95|319.9|495.8|1023.5|
|B10-15|12087|12050|8823|6450|46.5%|46.6%|305.25|466.5|789.0|1756.5|
|B15-17|7084|7074|5423|3897|44.9%|45.0%|133.425|230.85|425.7|1010.25|

## 2. Tổng bảy segment

Tổng các trung vị từng segment. `dispatch` tính cả logical call gửi cuối, trước HTTP của nó; `execution` **đã gồm** dispatch, chờ K2 cuối, final proof, ghi và seal. `reconcile` đo sau khi executor trả về, không cộng hai lần dispatch. `execution + reconcile` là tổng phần đo; không tính cấp grant mới.

|Bản|Mốc|RPC|HTTP|Waves|CPU s|Wall s|
|---|---|---|---|---|---|---|
|07882ca|dispatch|41677.0|40804.0|33474.0|118.625|189.325|
|07882ca|execution|47889.0|47039.0|38876.0|141.259|227.353|
|07882ca|reconcile|6310.0|6233.0|5505.0|22.942|34.083|
|6c55945|dispatch|41677.0|40804.0|23919.0|110.428|153.283|
|6c55945|execution|47889.0|47039.0|27604.0|133.666|188.273|
|6c55945|reconcile|6310.0|6233.0|3786.0|21.06|27.917|
|optimized|dispatch|41677.0|40804.0|19004.0|124.307|231.334|
|optimized|execution|47889.0|47039.0|21919.0|149.565|274.137|
|optimized|reconcile|6310.0|6233.0|3002.0|25.228|49.648|

Giảm 43,6% execution waves so với chạy lại baseline, 20,6% so với HEAD cũ. Số RPC và HTTP không giảm; chênh lệch nhỏ của funding là nhiễu lập lịch, không phải tối ưu funding. **Không chứng minh tăng tốc local**: wall execution tăng 227,353 → 274,137 s trên máy chia sẻ. Riêng B10–15: 6.450 waves ở 50 ms cộng 144 s đã là 466,5 s, chỉ còn 13,5 s cho toàn bộ CPU, I/O và phần khác. Không có bằng chứng GO kể cả khi bảng dự toán dưới TTL. B* vẫn vượt 480 s ở 100 ms, C* vẫn vượt ở 250 ms. Cần giảm cả hai phần: replay lịch sử và cửa sổ live của source audit.

## 3. Từng pha thực đo

CPU và wall theo ms. HTTP = số fetch thực tới Anvil trong pha, gồm lệnh mine và kiểm tra node của harness; genesis fixture không fetch. Không suy ra HTTP production hoặc lợi ích batching của CLI từ đây.

|Bản|Segment|dispatch rpc|dispatch http|dispatch waves|dispatch cpuMs|dispatch wallMs|execution rpc|execution http|execution waves|execution cpuMs|execution wallMs|reconcile rpc|reconcile http|reconcile waves|reconcile cpuMs|reconcile wallMs|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|07882ca|F0-2|1499|1489|645|3732.727|4176.959|1633|1635|701|4224.798|4759.345|143|141|66|422.524|490.23|
|07882ca|F2-4|1711|1690|831|3808.208|4797.152|1872|1862|904|4447.975|6217.402|171|167|81|413.61|536.102|
|07882ca|F4-6|2019|1976|1045|4560.574|6704.185|2208|2174|1142|5305.569|7907.807|199|193|107|562.713|647.786|
|07882ca|B0-5|5632|5448|4591|17101.778|26349.279|6390|6209|5238|20148.884|32476.498|779|768|669|2590.924|3437.077|
|07882ca|B5-10|8702|8495|7238|22545.208|36424.632|9971|9763|8376|27594.906|45382.078|1290|1275|1160|5131.862|7866.708|
|07882ca|B10-15|13956|13699|12050|43728.5|76033.192|15774|15512|13714|49689.033|84459.317|1839|1820|1689|7006.532|11021.455|
|07882ca|B15-17|8158|8007|7074|23148.004|34839.423|10041|9884|8801|29847.625|46150.642|1889|1869|1733|6814.075|10083.353|
|6c55945|F0-2|1499|1489|642|3774.521|3957.243|1633|1635|698|4245.175|4473.904|143|141|65|379.007|357.41|
|6c55945|F2-4|1711|1690|831|3601.585|4080.052|1872|1862|905|4277.937|5717.609|171|167|84|434.185|501.453|
|6c55945|F4-6|2019|1976|1051|4314.274|5846.759|2208|2174|1145|5041.656|6940.262|199|193|107|613.717|894.377|
|6c55945|B0-5|5632|5448|2963|15094.367|17327.033|6390|6209|3214|17598.51|20277.16|779|768|273|2501.51|2689.046|
|6c55945|B5-10|8702|8495|4186|20849.904|27745.133|9971|9763|4906|25254.151|33233.995|1290|1275|740|4204.064|5637.86|
|6c55945|B10-15|13956|13699|8823|38190.72|53776.347|15774|15512|10043|45412.738|65599.066|1839|1820|1241|6264.632|8318.307|
|6c55945|B15-17|8158|8007|5423|24602.885|40550.759|10041|9884|6693|31835.411|52030.625|1889|1869|1276|6663.256|9518.236|
|optimized|F0-2|1499|1489|633|4241.234|6578.344|1633|1635|689|4819.715|7400.291|143|141|64|425.145|421.983|
|optimized|F2-4|1711|1690|827|3874.475|4766.642|1872|1862|902|4512.994|5825.361|171|167|82|462.816|599.252|
|optimized|F4-6|2019|1976|1045|4719.456|6840.062|2208|2174|1137|5464.831|8036.724|199|193|107|617.028|694.752|
|optimized|B0-5|5632|5448|2634|17752.767|35091.32|6390|6209|2888|20771.085|40476.383|779|768|274|2633.714|4657.316|
|optimized|B5-10|8702|8495|3518|22642.017|41606.45|9971|9763|4083|27910.394|51610.695|1290|1275|583|5504.117|13020.14|
|optimized|B10-15|13956|13699|6450|45552.726|90854.227|15774|15512|7364|53348.533|104584.077|1839|1820|928|7644.14|15157.307|
|optimized|B15-17|8158|8007|3897|25524.364|45596.591|10041|9884|4856|32737.924|56203.779|1889|1869|964|7940.668|15097.346|

## 4. B10–15 đến dispatch cuối: call graph

07882ca chạy lại → sau. Thời gian inclusive cộng theo lần gọi, chồng lấn giữa hàm cha/con và worker; không cộng các hàng thành wall. Waves gán cho stack mở wave. Không có trace theo hàm của chính lượt 12.087 lịch sử. Số của lượt chạy lại không được gán ngược cho lượt đó.

|Function|Lần|RPC|Waves|Thời gian s|Nguyên nhân lặp / tối ưu|
|---|---|---|---|---|---|
|campaignProof|23 → 23|13777 → 13777|11871 → 6271|70.484 → 84.322|3 + 4m, bao gồm các proof con; không xóa gate|
|executionAudit|22 → 22|6589 → 6589|6185 → 2976|47.238 → 60.985|So stateKey tại từng gate; giữ|
|auditBootstrapPrefix|6 → 6|7566 → 7566|7113 → 3365|56.522 → 69.6|Bao gồm preclaim và cache miss; tách static|
|fundingPrerequisite|23 → 23|1955 → 1955|1495 → 1173|4.221 → 4.728|6 funding mỗi proof; parse riêng 1 lần sau admission|
|fundingCampaignProof|23 → 23|1955 → 1955|1495 → 1173|3.854 → 4.715|Con của prerequisite, không cộng trùng|
|chainGate|275 → 275|1100 → 1100|1100 → 1100|1.781 → 2.359|Chain, genesis, anchor, K2; chưa gộp|
|receiptProof|776 → 776|3880 → 3880|2456 → 1451|17.453 → 27.026|Hai lượt, kiểm lại receipt mỗi lượt; gom theo seal K2|
|reobservePrefix|46 → 156|2040 → 3800|616 → 1371|3.621 → 8.549|Bao gồm receiptProof trong pool, không cộng trùng|
|actors|23 → 23|1242 → 1242|1242 → 394|2.713 → 2.536|9 actor, latest/pending theo thứ tự; giữ|
|signedReceipt|70 → 70|210 → 210|210 → 59|2.172 → 10.038|Identity trong adapter; không cache|
|canonicalHistory|6 → 6|280 → 280|280 → 280|0.567 → 0.969|L+T; chưa tính lượt đọc lại L header|
|observeActors|12 → 12|648 → 648|207 → 207|1.095 → 1.345|Hai lượt quanh audit; giữ|
|observeState|12 → 12|2364 → 2364|2352 → 345|8.792 → 8.418|H và tip; dùng chung ABI, không dùng chung giá trị|
|checkSepoliaRoles|9 → 9|3682 → 3682|3682 → 2298|36.922 → 48.943|e17 H và tip, gồm quét riêng; gom từng hàng hasRole|
|campaignAccounting|23 → 23|0 → 0|0 → 0|0.01 → 0.015|Offline, quá nhỏ để bỏ|
|fundingAccounting|23 → 23|0 → 0|0 → 0|0.01 → 0.016|Offline, giữ nguyên|
|fee|5 → 5|10 → 10|10 → 10|0.033 → 0.038|Chốt động|
|estimate|20 → 20|40 → 40|40 → 40|0.17 → 0.222|Chốt động|
|claim|1 → 1|0 → 0|0 → 0|0.097 → 0.097|Một claim độc quyền|
|persistJournal|19 → 19|0 → 0|0 → 0|1.782 → 2.588|fsync thực; giữ|
|persistAttempt|20 → 20|0 → 0|0 → 0|1.799 → 2.404|fsync thực; giữ|

## 5. Tách thành phần theo prefix đến dispatch cuối

`History` chỉ hàm adapter. Quét lồng e17 nằm trong e17, không đo tách CPU/timer bên trong source ghim. Journal gồm persistJournal + persistAttempt, chưa tính claim và finish. Số 0 là không gọi. Dữ liệu chi tiết có cả pha completion và reconciliation.

|Bản|Segment|e17 ms|History ms|Receipt proof ms|Signed receipt ms|Accounting ms|Journal ms|Actor ms|Chain gates ms|
|---|---|---|---|---|---|---|---|---|---|
|07882ca|F0-2|0|0|84.5|0|9.3|964.6|1869.4|73.8|
|07882ca|F2-4|0|0|992.6|0|7.4|1333.1|1532.7|217.2|
|07882ca|F4-6|0|0|2540.4|0|7.1|1668.1|1788.9|488.9|
|07882ca|B0-5|0|107.6|8000.6|423.8|27.6|2864.9|4324.6|1582.5|
|07882ca|B5-10|0|389.0|12422.5|1645.7|28.7|4017.3|3897.5|1688.9|
|07882ca|B10-15|36922.1|567.2|17453.2|2172.0|25.7|3580.6|3981.3|1780.8|
|07882ca|B15-17|18632.5|304.5|9308.5|1056.4|10.1|939.0|1696.5|761.9|
|6c55945|F0-2|0|0|61.2|0|8.1|824.8|1748.2|66.6|
|6c55945|F2-4|0|0|942.6|0|11.4|765.1|1515.3|202.1|
|6c55945|F4-6|0|0|2244.2|0|7.3|1148.4|1710.3|449.4|
|6c55945|B0-5|0|69.0|5396.0|858.6|24.1|1647.0|2455.5|1172.9|
|6c55945|B5-10|0|373.9|10364.4|4995.9|23.3|2740.2|2757.5|1520.1|
|6c55945|B10-15|26592.8|457.8|13414.4|6645.2|23.4|1855.3|2710.7|1547.6|
|6c55945|B15-17|22452.7|336.2|10594.5|4272.9|14.5|1627.5|1908.1|989.5|
|optimized|F0-2|0|0|96.0|0|10.9|1650.8|2799.1|137.0|
|optimized|F2-4|0|0|985.9|0|8.8|1208.9|1628.2|230.8|
|optimized|F4-6|0|0|2334.9|0|6.2|1450.4|1892.1|449.9|
|optimized|B0-5|0|138.5|13337.9|1034.4|38.1|4701.6|5096.2|2513.4|
|optimized|B5-10|0|578.5|19785.9|7338.2|28.7|5295.9|4127.6|2386.3|
|optimized|B10-15|48942.8|969.3|27025.5|10037.6|27.0|4992.4|3880.8|2358.5|
|optimized|B15-17|25835.4|419.6|15211.9|6041.2|14.8|1740.7|1742.3|1085.1|

## 6. Độ nhạy kiến trúc, không phải executor mới

A = kết quả helper mới, đủ kiểm tra. B* = kịch bản giả định **rất thuận lợi** nếu có chứng cứ lịch sử gộp: từ A trừ waves `receiptProof` và `chainGate`, cộng lại 4 waves cho từng anchor của grant đang chạy (g−1 lần) và giả định 2 waves/proof để đối chiếu checkpoint và delta, g = số campaignProof. Giữ nguyên e17 và các kiểm tra khác. Đây là phép thử độ nhạy, không có bằng chứng 2 waves là đủ, không phải thiết kế khả thi đã chứng minh.

C* = thời gian **grant đắt nhất** theo từng nhóm, không phải thời gian cả segment. Lấy waves tới dispatch đầu; với các hàng sau lấy waves đến `private` đầu đoạn + chênh lệch giữa hai dispatch liên tiếp, rồi lấy max. Không tính 36 s trong grant; thực tế K=2 vẫn phải đợi giữa các grant. Chênh lệch còn gồm xử lý sau gửi trước, còn setup đầu đoạn có thể rẻ hơn setup prefix sau: proxy, không phải cận. Không có authority/claim/closure mới. Giả sử 23 lượt duyệt thay 7; không chứng minh liveness, cơ sở chấp nhận độc lập hoặc chi phí vận hành. R2-07 NOT_EXECUTABLE. Funding hiện hữu không đổi trong A/B; C* không dùng V4 làm schema một hàng.

|Segment|PA|Waves|25 ms (s)|50 ms (s)|100 ms (s)|250 ms (s)|
|---|---|---|---|---|---|---|
|B0-5|A|2634|209.85|275.7|407.4|802.5|
|B0-5|B*|1176|173.4|202.8|261.6|438.0|
|B0-5|C*|880|22.0|44.0|88.0|220.0|
|B5-10|A|3518|231.95|319.9|495.8|1023.5|
|B5-10|B*|1561|183.025|222.05|300.1|534.25|
|B5-10|C*|1267|31.675|63.35|126.7|316.75|
|B10-15|A|6450|305.25|466.5|789.0|1756.5|
|B10-15|B*|4034|244.85|345.7|547.4|1152.5|
|B10-15|C*|2508|62.7|125.4|250.8|627.0|
|B15-17|A|3897|133.425|230.85|425.7|1010.25|
|B15-17|B*|2509|98.725|161.45|286.9|663.25|
|B15-17|C*|3296|82.4|164.8|329.6|824.0|

### Dư so với floor (s)

Trung vị của giá trị nhỏ nhất trong mỗi segment sau tối ưu, trên các chốt claim, private, sign, signed, dispatch. Funding dùng [floor V4](sc10-authority-policy.md) và `required` từng hàng từ evidence cũ. Bootstrap chỉ so với hạn 480 s. Cùng giả định RTT như bảng 1, chưa có wrapper entry/password hay CPU; số âm là vượt. Cột cuối là lượt 4 local riêng (không chèn trễ).

|Segment|25 ms|50 ms|100 ms|250 ms|Còn lại local khi dispatch cuối (s)|
|---|---|---|---|---|---|
|F0-2|178.1|176.2|172.4|153.78|476.562|
|F2-4|178.32|176.65|173.3|120.39|475.671|
|F4-6|177.8|172.8|150.1|80.28|476.159|
|B0-5|270.15|204.3|72.6|-322.5|460.299|
|B5-10|248.05|160.1|-15.8|-543.5|458.205|
|B10-15|174.75|13.5|-309.0|-1276.5|425.552|
|B15-17|346.57|249.15|54.3|-530.25|451.897|

## 7. Kiểm tra ngưỡng độc lập với nhiễu máy

B10–15 có 4 lần chờ inclusion + K=2 trước dispatch cuối, giả sử đều 36 s. Còn 336 s, tương ứng **dưới 3.360 / 1.344 waves** ở 100 / 250 ms, chưa tính các chi phí khác. Ngay trong điều kiện thuận lợi, với mọi lượt RPC từ provider tốn ít nhất một RTT và tuần tự theo đúng code hiện tại:

- 23 proof × (24 waves cho 3 anchor funding kiểm hai lượt + 20 cho 5 anchor cuối + 15 cho 3 nhóm funding + 20 cho 2 nhóm bootstrap 5 hàng + 10 và 15 cho hai pass toàn prefix) + 22 × 4 cho anchor grant = **2.480**. Mỗi worker xử lý tuần tự 5 RPC/identity, tối đa 4 worker. Preclaim serial còn đắt hơn. Không trừ genesis vì endpoint thật phải đọc genesis mỗi lần, khác genesis fixture miễn phí trên Anvil.
- 9 lượt e17 độc lập × tối thiểu (28 + 30 block, 10 + 10 receipt lịch sử, 2 × 5 × 4 đọc CREATE) = **1.062** khác. Chưa tính một getter nào. Các đoạn trên không chồng nhau. Tổng ít nhất **3.542** lượt chờ trong mô hình này; với 144 s chờ chain là **498,2 s / 1.029,5 s**. Đây là cận có điều kiện, không phải phát biểu rằng mọi mạng có median 100 ms đều có min 100 ms. Với tải thật còn nhiều receipt ngoài DAO. Cũng không được xem một slot 12 s là giới hạn cứng của Sepolia.
- Tại prefix 12, một cache miss có cả historical và final: riêng 2 × 118 lượt chờ đã tốn ≥23,6/59 s ở 100/250 ms giữa hai lần kiểm stateKey. Cho dù giảm số lượt cấp quyền, tip/pending vẫn có thể đổi và làm HOLD trước lần ký đầu. Đổi TTL hoặc chỉ bỏ thời gian chờ inclusion không chữa được cửa sổ này.

## 8. Khả năng phục hồi và giới hạn

359 đạt, 0 lỗi, 0 bỏ qua. Chạy regression `node --import tsx --test --test-concurrency=1 tests/sc10-{bootstrap-continuation,bootstrap-continuation-ledger,case-bootstrap,case-execution,independent-reads,prefix-proof-scheduling,funding-continuation,funding-continuation-ledger,manifest-export,deployment-coordinator,deadline-admission,funding-remaining-path}.test.mjs`. Kiểm tra drift tại pass thứ hai sau claim, đổi tip/pending, reorg, timeout, mất response sau nhận, signed unknown, seal/hash/journal sai, expiry và restart. Thử riêng SIGKILL sau `persistAttempt` synthetic: tiến trình mới đọc và claim lại đều `BOOTSTRAP_CONTINUATION_HOLD`. Chèn delay thật 25/50/100/250 ms vào từng RPC fixture prefix 0, thay hash tip khi đọc lại: cả bốn từ chối `Tip anchor reorganized`. Không nhận là đã chạy cả 23 giao dịch với delay thật ở mỗi mức. Không đổi TTL, R2-07, e17, K=2 hay bằng chứng cũ. Rollback code bằng revert commit helper; giữ dữ liệu đo, không dùng helper khác để tiếp tục case cũ.
