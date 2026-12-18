# SC10 — kiểm chứng theo checkpoint cho Option C

**PROPOSAL ONLY · NOT OPERATIONALLY ACTIVATED · NO LIVE SIGNING · NO LIVE BROADCAST.**

## 1. Quyết định trình nhóm

Chọn B (§5), giữ 30 giao dịch và giới hạn quyền, bỏ phát lại toàn lịch sử tại từng chốt và không đòi cả mạng pending đứng yên. Chỉ thử nghiệm offline trên Dev `1dd5491` sau #109 và #108. Kết quả §8 đủ để review thiết kế, không cấp quyền hoặc thay kết luận TIMING_NO_GO của đường hiện hành.

## 2. Phạm vi nghiệm thu và kiểm soát SC10

Căn cứ: [Đặc tả v1.0](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md) (ĐT), [ma trận 49 mã](test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence), [ADR §§6,10–12](sc10-deployment-architecture.md), [policy](sc10-authority-policy.md) và [kết quả đo](sc10-execution-results.md). Phân loại dưới đây theo **mục đích**, không đổi thẩm quyền I/T/A trong ADR. A = sản phẩm bắt buộc; B = an toàn kỹ thuật; C = bảo đảm bổ sung của nhóm; D = cách làm có thể thay. C/D vẫn ràng buộc đến khi có quyết định đúng phạm vi. Đây không phải bảng kết quả PASS.

|Requirement|Nguồn|Implementation hiện tại|Nhóm|Lý do|Đề xuất xử lý|
|---|---|---|---|---|---|
|FR01–06, FR10–12, BR01–02/06, NFR06|ĐT §§2–5,7|Ví, GOV, Governor, dashboard|A|Snapshot, quorum, hủy, phản hồi đúng trạng thái|Giữ cả xem không ví, sai mạng, form tiếng Việt, bàn phím, 390/1366 px, phân trang 45 đề xuất|
|FR07–09, BR03–05/07, NFR01|ĐT §§2–5,7|Governor → Timelock → Treasury, BUD|A|Chỉ chi đúng một lần sau ETA; không dành tiền trước|Giữ ràng buộc calldata, roles, thử lại **execute nghiệp vụ** sau thiếu BUD, tính Transfer một lần; không phải gửi lại tx deploy|
|FR13–16, NFR04|ĐT §§6–7|Indexer, PostgreSQL, BE06, API chỉ đọc|A|Lịch sử phải dựng được độc lập|Giữ checkpoint sau commit, rollback/rebuild, retry đọc có backoff, DB mới không seed riêng, so state và sổ quỹ cùng H/hash, `asOfBlock`|
|NFR02–03|ĐT §7|BE07/08, cảnh báo chậm|A|Hiệu năng đọc và độ mới, không phải TTL ký|100 proposal/1.000 vote, 10 client/60 s, API p95 <1 s; event đủ K trong 30 s khi RPC bình thường|
|NFR05/07/08, TC01–14, INV01–04|ĐT §§7–10|Foundry, CI, lockfile, script kiểm role|A|Tái lập, không chi sai/lặp, vượt quyền hoặc tăng phiếu sau snapshot|Clone sạch chạy demo/test, CI build/type/test âm, không secret; ≥100×50 thao tác có execute, lưu seed/thống kê; attack TC05–08/10/14 có lệnh, trace và giải thích|
|Testnet, bàn giao|ĐT §§1,9–10; R2-01…04/08|SC10-A/B/C, QA08|A|ĐT yêu cầu EVM testnet thật; dự án chốt Sepolia và cùng deployment|Giữ 5 contract, Executed có giải ngân + Defeated, thời gian thật, đối chiếu app; README, source, test, scripts, metadata, phân công, báo cáo, slide, video, evidence SHA/tx hash. Local không thay thế|
|Đúng source/helper/network|NFR05/08; ADR T03|`verifySource`, `verifyHelper`, profile|B|Ngăn tráo bytecode, ABI, signer, chain|Giữ e17, compiler/locks, genesis, provenance và pin độc lập; không lấy HEAD thay phê duyệt|
|Authorization, preclaim|ADR R2-05; engine|Grant nguyên bytes, proof trước claim, claim độc quyền, chốt lại sau ghi|B|Không mở ký khi sai phạm vi, hết hạn hoặc tranh chấp lịch sử|Giữ grant mới từng đoạn, đồng hồ gốc và kiểm sau mỗi biên bất đồng bộ trước khi dùng quyền; proof không cấp quyền|
|Actor, nonce, CREATE, chi phí|ADR T03; profile|`actors`, `emptyCreations`, `fee`, `estimate`, accounting|B|Tránh xung đột signer/địa chỉ, vượt trần, ăn dự phòng demo|Giữ kiểm mới, custody/backup, nonce theo sender, cộng dồn phí thật và phần còn lại; ETH cấp nội bộ không tính hai lần|
|Transaction identity và receipt proof|FR12–14; engine|`signedIdentity`, `rpcIdentity`, `receiptProof`, `waitConfirmed`|B|Hash không đủ chứng minh giao dịch thành công đúng nhánh|Giữ chữ ký, toàn bộ trường đã ký, status, gas, CREATE, index/hash, kiểm lại canonicality và độ sâu|
|K xác nhận|FR14; R2-02|Indexer cấu hình được; SC10 cố định K=2|A|ĐT mặc định testnet 2; không phải finality|Giữ **hai block con**, kiểm lại khi restart, mất nhánh thì dừng và đối soát|
|Bootstrap audit|ĐT §3; ADR §1|Adapter + `checkSepoliaRoles` e17|B|Bỏ admin không thể đảo tùy ý; holder tạm hoặc operation đã hủy vẫn quan trọng|Giữ lịch sử đầy đủ trước renounce, sau bàn giao, trước seed và cuối, kiểm H lẫn tip; không chỉ đọc `hasRole` cuối|
|Journal, sealed prefix|ADR A05/A07; ledger|Claim → attempt/journal → seal, khóa case/actor|B|Phân biệt đã định ký, đã ký, gửi và đã xác nhận khi crash|Giữ intent bền trước ký, hash bền trước một lần gửi, không nối đoạn chưa seal; inode/hash không chống mọi rollback cùng quyền|
|Recovery, reconciliation|ADR A07/A08|`reconcile*Campaign`, `FAIL_STOP`, HOLD|B|Timeout, mất phản hồi, expiry không hủy hiệu lực chữ ký|Chỉ đọc theo identity; không resend/reprice/reset, không tự chạy đoạn sau. Không xác minh được ≠ prefix 0|
|TTL480, TTL720|Policy; ADR A03/A06|Profile V2, F-V4/B-V2 tối đa 480 s; 720 không hoạt động|C|Giới hạn quyền cần thiết, trị số không do ĐT quy định|Giữ `createdAt ≤ now < expiresAt`, không gia hạn, không đổi nghĩa V1/300, không kích hoạt 720/V7 hay dùng R2-07 một hàng/grant|
|V4 admission floors|Policy; `sc10_funding_budget`|F: entry >400 s, password ≥300 s; claim/private/sign/signed và gửi >300/240/120/30 s|C|Giảm đoạn dở dang, không bảo đảm hoàn tất|Giữ cả ngưỡng lớn hơn theo đường còn lại ở sign/signed/dispatch; không gán floor F cho B; đánh giá lại trên đường được duyệt|
|Historical custody continuity|Decision-v1 D4, ADR A02|Đòi hồ sơ gốc theo case/actor/khoảng thời gian|C|Nonce hay log không chứng minh chưa ký ngoài hệ thống|Giữ HOLD cũ; chỉ đề nghị phạm vi mới từ lúc chứng kiến tạo ví đến đối soát cuối, phải được duyệt riêng|
|Global deployment campaign|ADR A01/A04/A07; R2-06|30 hàng, 2 campaign F/B, demo riêng|C|Cần một định danh và ngân sách xuyên suốt, không cần một quyền bao trùm|Giữ 2/2/2 + 5/5/5/2; báo riêng đã gửi, đã xác nhận, đã seal và tác động còn mở; không đòi mạng hoàn tất trong TTL|
|Full prefix ở mọi gate|ADR A08; #106|Lặp cả funding, anchor, receipt và lịch sử B|D|Cùng bằng chứng bị tải nhiều lần sau khi đã phân loại|Thay phần lặp bằng checkpoint đã kiểm, xác nhận lại nhánh và delta; sai/thiếu bằng chứng thì dừng, kiểm toàn bộ độc lập tại mốc|
|Pending digest và `stateKey`|`executionAudit`|Khóa gồm cả tx/root pending toàn mạng|D|Lưu lượng ngoài DAO làm hỏng audit dù dependency không đổi|Đề nghị khóa bằng chứng theo block hash, kiểm mới tác động liên quan; mất bảo đảm đồng nhất toàn pending, không chứng minh vắng tx ẩn|
|Hằng case trong wrapper|Handoff F222|Controller, producer và policy cùng ghim case cũ|D|Chống lẫn hồ sơ nhưng không thể dùng cho case tách biệt|Cấu hình được duyệt ngoài checkout, cùng digest tại mọi consumer; không thay bằng cờ bỏ kiểm|

## 3. Đường gọi thực tế và chi phí kiểm chứng

### 3.1 Từ chuẩn bị đến demo

Dưới đây là các **điểm bàn giao**, không có một hàm tự chạy 30 hàng. [Coordinator](../scripts/sc10_deployment_coordinator.mjs) chỉ lập/so kế hoạch và quan sát. Đường đo là hai [executor theo đoạn](../scripts/sc10_case_execution.mjs), không phải `executeCaseStage` một stage hay `deploySepolia` trực tiếp. `[a,b)` dùng số hàng đã hoàn thành, đếm từ 0.

1. **Chuẩn bị.** [Preflight e17](../scripts/preflight_sepolia.mjs) → `requireSepolia` (chainId, genesis), `confirmedHeight` (head−2), block neo, estimate GOV, fork → `deploySepolia`, đọc lại neo; chưa tạo đủ basis. [#109](../tests/helpers/sc10-fork-basis.mjs) `observe` kiểm 9 actor + 5 CREATE (nonce/code/balance); khi fork, mỗi lượt 14×3 tag×3 đọc + block/head, trước và sau mô phỏng. `simulate` chạy thử → hoàn nguyên snapshot cục bộ → chạy đúng phân bổ; mỗi lượt 30 `eth_estimateGas` + 30 `eth_call` trong `estimate`, chỉ `eth_sendTransaction` ở Anvil. `deploySepolia` gọi audit e17 2 lần trước renounce, sau renounce, trước seed và cuối. `buildCaseProfile` → `validateCaseProfile` → `buildDeploymentPlan` xử lý offline.
2. **Mở đoạn.** `reconcileFundingCampaign`/`reconcileBootstrapCampaign` → kiểm prefix, history, anchor, grant mới. Riêng [wrapper F lịch sử](../handoff/sc10-funding-222/public-core.mjs) `publicGate` trước tạo grant: chain/head/block + 14×6 kiểm actor/CREATE + quote/pending + 2 đọc/hàng = 93 RPC cho hai hàng. Không thuộc phép đo executor. `executeFundingSegment`/`executeBootstrapSegment` → proof công khai → claim đúng history → ghi attempt/journal → `RESERVED_GATE` → ghi trước loader → kiểm lại → loader.
3. **Trong đoạn.** Mỗi hàng: `PRE_SIGN_GATE` → giá/estimate → ghi intent → `PRE_SIGN_PERSISTED_GATE` → estimate → ký, so identity → `submitSignedTransaction` lưu hash → `SIGNED_PERSISTED_GATE` → estimate → `SUBMISSION_GATE` → estimate → gửi một lần → ghi submitted → [waitConfirmed](../scripts/governance_sepolia.mjs) → ghi K2. Mỗi gate kiểm quyền, `chainGate`, proof, đuôi đang ký; F còn gọi `fee`/`estimate` ngay trong gate. Cuối đoạn proof mới + anchor → ghi kết quả → `finish` → đối soát riêng; không coi seal là grant.
4. **F0–6.** Deployer cấp ETH trả gas cho A/B, C/D, funding/caller. `fundingCampaignProof` kiểm seal và anchor từng đoạn, số dư neo đầu, phân loại từng record, `reobservePrefix`, `fundingAccounting`, `actors` và `emptyCreations`, kiểm lại anchor. F đủ 6 K2 mới `export-funding`; B dùng đúng bytes/digest qua `fundingPrerequisite` với `currentState=false` (dựng lại số dư, không dùng số dư hiện tại làm số dư cuối F).
5. **B0–10.** CREATE theo nonce deployer d+6…d+10: GOV(A,B,C,D), BUD(funding), Treasury(BUD,deployer), Timelock(120,[],[],deployer), Governor(GOV,Treasury,Timelock). Treasury cấp spender/admin cho Timelock; Timelock cấp proposer/executor/canceller cho Governor. `campaignProof` kiểm F rồi lịch sử B, các hàng K2 đang chạy, accounting, actor, [audit bootstrap](../scripts/sc10_case_bootstrap.mjs), các neo B và F.
6. **B10–17.** Bỏ admin Treasury rồi Timelock; prefix 11 chỉ là chuyển tiếp. Timelock tự quản, Governor độc quyền ba role, không mở executor cho zero. A/B/C rồi D tự delegate; funding chuyển 10.000 BUD vào Treasury. Kiểm cả role/operation, code, cấu hình, delegation và số dư; giữ 10.000 BUD còn lại ở funding.
7. **Xuất trước demo.** [exportBootstrapManifest](../scripts/sc10_manifest_export.mjs) → `exportCaseBootstrapManifest` → `reconcileBootstrapCampaign` + `auditBootstrapPrefix(…,true)` đầy đủ 17, không tail; thêm 2 `eth_getBlockByNumber` kiểm lại neo final/tip, so history trước/sau. Ghi mới manifest, proof, 5 ABI, provenance rồi `complete.json` cuối cùng. Không cấp quyền demo.
8. **Ingest.** [loadBe06ManifestBundle](../indexer/be06/manifest.ts) → `readVerifiedManifestBundle` (offline; digest provenance độc lập) → [rebuildDatabase](../indexer/be06/rebuild.ts) DB trống khác DB tham chiếu → `readChainMetadata` (code, `eth_call` tại hash H) → `sync`/`readBatch` (headers, `eth_getLogs` theo dải) → `project` → verified. `verifyBe06ManifestChain` trước ghi và trước chấp nhận: mỗi lần 2 chainId + 2 head + 17 receipt + mỗi neo 2 block theo số, 1 `eth_getBlockByHash`. Tổng ingest phụ thuộc dải, batch và dữ liệu, không nằm trong #106.
9. **Demo riêng.** #109 `demo` → `estimate` → `send` → `waitConfirmed`; `call` đọc `hashProposal`, snapshot/deadline, state, ETA, paidRequests và balance (16 getter cho hai đề xuất ngoài 7 mô phỏng `eth_call`). A propose → A/B For 700 → caller queue → execute 1.000 BUD, quỹ còn 9.000 → D propose → D For 100 < 200, Defeated, không trả. Trên Sepolia phải chờ thật 60/300/120 s, không `moveTo`; CLI F/B không gửi demo. Đối chiếu calldata/ID trước khi duyệt, không giả định form sinh ID ngẫu nhiên trùng profile. Rebuild/compare lại cùng H/hash sau demo và đối chiếu worker/API/UI cùng publication.

### 3.2 Số lời gọi từng method

[JSON #106](evidence/sc10-execution-20261217.json) `methodsBySegment`, `trials` bản `optimized` (`465653c`); SHA-256 của `case_execution`, `case_bootstrap`, `independent_reads`, `authority_policy` khớp `revisions.optimized.hashes` trên cây đối chiếu. [Bộ đo](../tests/helpers/sc10-execution-profile.mjs) chạy Anvil cô lập. Mỗi ô **D/E/R**: từ đầu execute tới lúc bắt đầu dispatch cuối (đã tính RPC gửi, chưa tính HTTP của nó) / toàn execute gồm D, K2 cuối và seal / reconcile riêng sau đó. Không cộng D vào E. Không gồm `run.grant()`, wrapper, export, BE06, demo. Method không đổi giữa các lượt; waves lấy trung vị riêng lượt 1–3.

|Method / chỉ số|F0–2|F2–4|F4–6|B0–5|B5–10|B10–15|B15–17|
|---|---|---|---|---|---|---|---|
|eth_blockNumber|16/20/6|82/92/12|148/164/18|555/584/33|808/850/46|1071/1124/57|618/679/62|
|eth_call|0/0/0|0/0/0|0/0/0|800/1176/376|2256/2896/640|4632/5536/904|2712/3604/892|
|eth_chainId|22/24/2|33/36/4|55/60/6|235/246/11|258/273/15|308/327/19|163/183/20|
|eth_estimateGas|18/18/0|18/18/0|18/18/0|20/20/0|20/20/0|20/20/0|8/8/0|
|eth_gasPrice|12/12/0|12/12/0|12/12/0|5/5/0|5/5/0|5/5/0|2/2/0|
|eth_getBalance|447/485/39|429/468/39|429/468/39|437/456/19|437/456/19|437/456/19|209/228/19|
|eth_getBlockByNumber|68/74/8|145/158/16|233/254/24|957/1039/86|1467/1673/210|2700/3060/364|1692/2087/396|
|eth_getCode|446/484/38|418/456/38|418/456/38|858/950/92|858/960/102|948/1060/112|480/592/112|
|eth_getLogs|0/0/0|0/0/0|0/0/0|6/10/4|24/34/10|78/94/16|48/64/16|
|eth_getTransactionByHash|8/10/4|52/58/8|96/106/12|336/358/27|596/643/52|946/1018/77|576/657/83|
|eth_getTransactionCount|446/484/38|418/456/38|418/456/38|738/810/72|738/810/72|738/810/72|360/432/72|
|eth_getTransactionReceipt|14/20/8|102/116/16|190/212/24|680/731/59|1230/1346/124|2068/2259/199|1288/1503/217|
|eth_sendRawTransaction|2/2/0|2/2/0|2/2/0|5/5/0|5/5/0|5/5/0|2/2/0|
|**RPC logiques**|1499/1633/143|1711/1872/171|2019/2208/199|5632/6390/779|8702/9971/1290|13956/15774/1839|8158/10041/1889|
|**HTTP locaux**|1489/1635/141|1690/1862/167|1976/2174/193|5448/6209/768|8495/9763/1275|13699/15512/1820|8007/9884/1869|
|**Waves**|633/689/64|827/902/82|1045/1137/107|2634/2888/274|3518/4083/583|6450/7364/928|3897/4856/964|

Tổng D/E/R: **41.677/47.889/6.310 RPC**, **40.804/47.039/6.233 HTTP**, **19.004/21.919/3.002 waves**. HTTP đếm `fetch` của bộ đo (genesis cục bộ không cần POST, có cả lệnh mine và kiểm tra node), không phải lưu lượng Sepolia. [CLI](../scripts/sc10_case_cli.mjs) chỉ gộp tối đa 8 `eth_call` đồng thời ở block đánh số. Wave mới mở sau khi RPC mở wave trước trả về; các worker có thể chồng lấn. Đây không phải độ dài DAG chính xác hay tổng thời gian RPC. Đường găng gồm các phụ thuộc tuần tự, chờ worker chậm nhất tại hàng rào, CPU, lưu bền, ký và chờ chain; không cộng timer cha/con hoặc cộng CPU lần nữa vào wall.

### 3.3 Tại sao đúng 6.450 waves ở B10–15?

Chọn **đúng lượt 3** (`trials[10].segments[5]`, `functions.dispatch`, `gates`): D lần lượt 1.766 → 2.713 → 3.932 → 5.187 → 6.450 waves. Ba lượt cuối đoạn là 6.447/6.458/6.450; 1.451 ở [bảng trung vị từng hàm](sc10-execution-results.md) là trung vị 1.452/1.451/1.450 của `receiptProof`, không thuộc lượt 3. Bảng sau phân bổ mỗi wave theo stack mở nó, không cộng trùng hàm lồng.

|Nhánh|RPC|Waves|Nguồn vòng lặp ở D|
|---|---:|---:|---|
|`auditBootstrapPrefix`|7.566|3.365|Preclaim + 5 lần đổi khóa ở prefix 10,11,12,13,14. `executionAudit` gọi 22 lần, không phải 22 full audit|
|`receiptProof`|3.880|1.450|23×2×(6 F + 10 B đã seal) + 4×(0+1+2+3+4) B đang chạy = 776. Mỗi K2: tx → receipt → block → receipt → head. `reobservePrefix` nằm trong phép đếm, không cộng thêm|
|`chainGate`|1.100|1.100|23×(3 neo F hai lượt + 2 neo B + 3 neo F cuối) + 22 neo grant = 275; mỗi lần chainId → genesis → block neo → head|
|`actors` ngoài audit|1.242|394|23×9 địa chỉ×(code, nonce, balance)×(latest, pending)|
|Số dư neo, `stateKey`, đuôi ký|97|70|23 `getBalance` deployer tại neo đầu F + (22+5) cặp latest/pending song song + 5×2 gate sau ký×2 đọc tx/receipt chưa xuất hiện|
|`fee`, `estimate`|50|50|5×(gasPrice + block pending) + 20×(estimateGas + block pending)|
|`waitConfirmed`|16|16|4 hàng trước × (receipt → head → block → receipt); fixture đã mine đủ, mạng thật có thể poll thêm|
|`submitSignedTransaction`|5|5|5 lần gửi, chưa đợi phản hồi cuối|
|**Tổng**|**13.956**|**6.450**|Đến dispatch cuối, chưa phải hoàn tất|

Trong audit: `signedReceipt` 70×3 RPC, `observeActors` 12×54, `canonicalHistory` 210 header + 70 receipt (kể cả giao dịch ngoài DAO nếu có), `observeState` 12×197 (H và tip), `checkSepoliaRoles` 3.682, đọc lại 70 receipt + 210 header, 6×17 đọc chain/neo/code còn lại. Prefix 10 được xét hai lần; sau 10 dựng lại biên ở block của hàng thứ 10 + 2, **trước** hàng thứ 11. Từ 12 thêm final: 6 bootstrap + 3 final = 9 lần e17, riêng 2.298 waves. Mỗi lần gọi [auditGovernanceRoles](../scripts/governance_local.mjs) ở H và tip, kiểm lại 5 CREATE, `canonicalAuditLogs`, [auditTimelockOperations](../scripts/governance_operations.mjs), logs và getters. Không dùng riêng `getLogs` làm bằng chứng không bỏ sót.

[Lịch đọc](../scripts/sc10_independent_reads.mjs): giữ thứ tự từng địa chỉ, tối đa 4 worker giữa địa chỉ hoặc proof độc lập, cửa sổ 16 receipt lịch sử, 8 getter độc lập. Preclaim phân loại tuần tự rồi mới cho gom hàng seal K2 trong B. Không song song hóa claim/intent/ký/gửi/K2 và hàng phụ thuộc. ABI, bytecode, constructor, calldata, phục hồi chữ ký cùng bytes là phần thuần offline; neo, membership, trạng thái actor/role, phí, nonce và pending là dữ liệu động. Lượt 3 D: wall 71,110 s, CPU Node 42,726 s; 19 `persistJournal` + 20 `persistAttempt` chiếm 3,118 s theo timer, chưa gồm `claim`/`finish`. Không suy ra thời gian inclusion thực hay chi phí ví thật từ đó.

### 3.4 Độ phức tạp có điều kiện

Gọi N là số hàng F+B, S số đoạn, A số actor, P chiều dài prefix kể cả prerequisite, C số checkpoint lịch sử theo đoạn đã seal, i số hàng mới K2 trong đoạn. Mỗi đoạn m hàng có `3+4m` proof tới D, thêm 1 khi kết thúc và 1 ở R. Một proof thành công đọc receipt theo `2(P−i)+i` identity, kiểm Θ(C) neo lịch sử và Θ(A) actor (số contract/role cố định). Ngoài audit, tổng RPC tỷ lệ với **Σ trên các proof (1+P+C+A)** nếu số poll bị chặn. Vì ngay lượt kiểm lại cũng duyệt 0…N−1, phần receipt là **Θ(N²)** khi tổng quát hóa lịch này; chi phí khác bị chặn trên bởi O((N+S)(A+S+1)). Không có checkpoint rút gọn lịch sử ở baseline.

Mỗi lần audit lại còn tốn O(P+A+L+T) RPC với L block từ CREATE đầu và T giao dịch trong dải, kể cả ngoài DAO, cộng theo từng lần miss/kiểm độc lập. Không có cận chỉ theo N cho T, poll hoặc wall. Với kích thước record bị chặn, riêng CPU băm `segmentHistorySha(history.slice(0,ordinal))` lặp cho C đoạn tốn Θ(C²) mỗi proof; băm `segmentProofSha`/`fundingProofSha` trên các prefix cũ tốn O(CP). Nếu mở rộng với độ dài đoạn cố định, C tăng tuyến tính thì riêng băm lịch sử qua các proof có thể **Θ(N³)**, không phải kết luận RPC bậc ba hay thời gian đo trên lịch cố định 6+17.

### 3.5 Tách case HOLD và định danh mới (yêu cầu §11)

`sc10-new-20261205t083534z`: **UNKNOWN/HOLD, prefix=null, recoverability UNCONFIRMED**. Giữ nguyên bằng chứng, nghĩa vụ, ví và tài sản; không chuyển tiền, không nối lịch sử. `BLOCKED` với giá trị 0 nội bộ không phải bằng chứng chưa ký; coordinator trả `null`. Digest rút gọn dưới đây chỉ để tra cứu, không dùng để duyệt.

|Điểm buộc hiện tại|Cách tách đề nghị, chỉ khi được phê duyệt|
|---|---|
|[Controller](../handoff/sc10-funding-222/dao-sc10-funding-222-controller.py), `public-core`, [policy V4](../handoff/sc10-funding-222/dao-sc10-funding-222-timing-policy.json) buộc case trên, hậu tố `-funding-222`, thư mục cũ, map `9a4fa262…`, basis `a73c1616…`, profile `71fb2ae7…`; V1/300 `8c15c49b…` khác V2/480|Không dùng lại wrapper này hoặc chạy CLI để né nó. Duyệt một packet ngoài checkout với ID `sc10-fresh-<UUIDv4>`, hai campaign ID mới, owner, đường dẫn chuẩn, map, basis, provenance, simulation, profile, plan và digest đầy đủ. Cả controller, producer và executor kiểm cùng bytes, từ chối lệch trước claim/private|
|`historicalDenied` trong profile chỉ chứa bộ cũ đầu tiên; [freshAccountCheck](../scripts/prepare_fresh_sepolia_accounts.mjs) loại cả hai bộ và CREATE nonce 0–4,6–10|Bắt buộc kiểm lại danh sách loại trừ tại intake, không chỉ lúc tạo. 9 actor hoàn toàn mới + 5 CREATE khác nhau, không giao với HOLD, chứng kiến custody/backup từ đầu, nguồn ETH độc lập. Không dùng số dư/nonce để suy ra lịch sử ngoài chain|
|`buildSyntheticCase` của #106 đọc `PUBLIC_BASIS` lịch sử rồi cộng headroom; template không phải manifest thật|Dùng quy trình #109 với map/anchor mới, estimate theo đúng dependency, kiểm lại cả 30 calldata/ID, gas ×120% làm tròn lên, cap 500.000.000 wei/gas, dự phòng 5% từng sender, trần 0,05 ETH. Duyệt lại số tiền và basis; không lấy fixture làm ngân sách|
|e17 cố định, `ENDPOINT=SEPOLIA.rpc` PublicNode buộc cả profile, template và transport. Descriptor V3 kiểm helper SHA ngoài repo, executable và source; `02c19b9d…` là pin tham chiếu, `1399a902…` chỉ là SHA-256 mã lifetime, không phải policy vận hành|Giữ e17 `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, 10 module và artifact/ABI. Ghim riêng helper sạch, wrapper, policy nguyên bytes, app, evidence và installation đã duyệt; không đổi endpoint ngầm. Ràng buộc digest packet vào grant, checkpoint và journal phiên bản được duyệt; không chỉnh wire cũ|
|[Ledger](../scripts/sc10_case_journal.mjs) khóa theo case+stage và chain+deployer+stage, không theo mọi signer; đổi campaign/helper không mở khóa|Giữ hàng rào toàn cục, tạo hồ sơ và ledger chiến dịch mới độc lập trong cơ chế khóa cố định, không sao chép, xóa hay đổi gốc để né khóa. Mỗi grant mới buộc đúng range, prefix/history, anchor, cap, expiry và digest F khi vào B; không nhận quyền cũ|
|ID deployment khác case ID. `dao-demo-anvil` là scope local; `IN_PROGRESS` và manifest fork không có giá trị bàn giao|Chỉ lấy bundle `DEPLOYED_K2` mới. BE06 tạo `target.deploymentId` SQL cho indexer; dùng `target.deploymentName` (mặc định `be06-` + 24 ký tự hash scope) cho API/FE cùng chain, 5 địa chỉ, ABI và deployment block. Không ép hai DB độc lập trùng ID nội bộ|

## 4. Đối chiếu với chuẩn Ethereum và các dự án triển khai DAO

Cột **SC10 hiện tại** mô tả quy tắc của [kế hoạch gốc và các vai trò](sc10-deployment-architecture.md), [tiếp nối bootstrap](sc10-bootstrap-continuation.md) và [đường thực thi đã đo](sc10-execution-results.md), không xác nhận đã chạy trên Sepolia. Cột **Có cần giữ không** là quyết định thiết kế cho phương án B, không phải quyền thực thi. Các phiên bản bên ngoài dưới đây chỉ dùng để đối chiếu, không thay phiên bản đã khóa tại `e17ef61`.

| Cơ chế | SC10 hiện tại | Dự án tham khảo | Điểm khác biệt | Có cần giữ không | Căn cứ |
|---|---|---|---|---|---|
| Phụ thuộc triển khai | 6 giao dịch cấp ETH, 17 bước bootstrap, 7 giao dịch demo; các đoạn đầu là 2/2/2 và 5/5/5/2. | Hardhat Ignition dựng đồ thị `Future`, gom các nút độc lập cùng đợt rồi chờ cả đợt. | Độc lập về đối số hàm tạo chưa đủ: hai bước có thể dùng chung signer, ngân sách hoặc phụ thuộc kiểm toán quyền. | **Giữ ranh giới và thứ tự**; chỉ gom các phép đọc độc lập cùng mốc, không song song hóa gửi. | [Hardhat 3 – execution order and batching](https://hardhat.org/ignition/docs/explanations/execution#execution-order-and-batching) |
| Thứ tự giao dịch | Bước sau cần bằng chứng bước trước thành công, đúng danh tính và đủ K2. | Forge Script `--slow` đợi giao dịch trước được xác nhận và thành công. | Cờ này không xác lập hậu điều kiện hợp đồng, độ sâu K2 theo cách đếm của SC10 hay quyền ký còn hạn. | **Giữ** kiểm tra trước bước kế; không thay bộ điều phối bằng `--broadcast`. | [Forge Script](https://www.getfoundry.sh/reference/forge/script), [bản CLI tham khảo 1.8.6-nightly](https://www.getfoundry.sh/reference/versions) |
| Nonce và địa chỉ CREATE | Ràng buộc signer, nonce, địa chỉ dự kiến; kiểm tra xung đột tại địa chỉ đích và đối chiếu sau triển khai. | Script **cục bộ** của Nouns DAO tính trước ba địa chỉ từ nonce cộng độ lệch rồi báo lỗi nếu kết quả khác. | Dự báo đúng địa chỉ không chứng minh nonce chưa bị dùng, đích chưa có code hoặc runtime đúng. Execution APIs mô tả nonce tài khoản, không nhất thiết là số giao dịch đã gửi sau Pectra. | **Giữ** kiểm tra nonce, code và danh tính giao dịch; chỉ tính trước phần tất định. | [Nouns `a971ec1` – dự báo](https://github.com/nounsDAO/nouns-monorepo/blob/a971ec1a1fbe9011c7ed3baddcf015056a1bfe59/packages/nouns-contracts/tasks/deploy-local-dao-v3.ts#L74-L94), [đối chiếu](https://github.com/nounsDAO/nouns-monorepo/blob/a971ec1a1fbe9011c7ed3baddcf015056a1bfe59/packages/nouns-contracts/tasks/deploy-local-dao-v3.ts#L249-L269), [Execution APIs `074c220` – nonce](https://github.com/ethereum/execution-apis/blob/074c220c6a19b89f5c75642c23a44e036c35a60c/src/eth/state.yaml#L113-L126) |
| Receipt và xác nhận | Đối chiếu giao dịch đã ký, receipt thành công và khối chứa nó có **hai khối kế tiếp** trên chuỗi chính. | Cast `receipt` tra theo hash, có `--confirmations`; Ignition chờ đủ xác nhận trước khi hoàn tất `Future`. | Không mặc định công cụ đếm khối chứa giao dịch giống SC10. K2 cũng không phải finality đồng thuận. | **Giữ** kiểm tra hash khối và độ sâu; dùng Cast để đối chiếu, không dùng riêng mã `status` để kết luận. | [Cast receipt](https://www.getfoundry.sh/reference/cast/receipt), [Ignition – transaction execution](https://hardhat.org/ignition/docs/explanations/execution#transaction-execution) |
| Reorg | Chứng minh lại tính chính tắc của tiền tố đã xác nhận; dừng nếu bằng chứng không còn khớp. | Execution APIs quy định receipt chỉ thuộc chuỗi chính; nếu không có trên chuỗi chính thì trả `null`. EIP-1898 cho phép yêu cầu `requireCanonical: true` khi đọc trạng thái bằng hash. | Receipt tra theo **hash giao dịch**, không nhận tùy chọn EIP-1898. Mỗi kết quả chỉ phản ánh thời điểm node trả lời. | **Giữ** đối chiếu `receipt.blockHash` với chuỗi và kiểm lại mốc trước hành động quan trọng; mất bằng chứng thì HOLD, không gửi lại. | [Execution APIs – receipt](https://github.com/ethereum/execution-apis/blob/074c220c6a19b89f5c75642c23a44e036c35a60c/src/eth/transaction.yaml#L141-L155), [EIP-1898](https://eips.ethereum.org/EIPS/eip-1898#specification) |
| Giao dịch pending | So sánh cả digest khối pending giữa các lượt kiểm toán, bên cạnh kiểm tra actor và nonce. | Ethereum JSON-RPC định nghĩa `pending` là thẻ chọn trạng thái. Tra hash có thể trả giao dịch trong pool của node hoặc `null`. Ignition có thể gửi lại với phí cao hơn khi chờ quá lâu. | Không có cam kết đóng băng pending giữa các lời gọi. `null` không chứng minh giao dịch chưa từng được gửi hay không thể xuất hiện lại. | **Bỏ điều kiện digest toàn khối bất biến**; giữ kiểm tra mới cho actor, nonce và giao dịch liên quan. Nghi thay thế, mất dấu hoặc thiếu bằng chứng thì HOLD; không tự tăng phí. | [Ethereum JSON-RPC – block parameter](https://ethereum.org/en/developers/docs/apis/json-rpc/#the-block-parameter), [Execution APIs – tra hash](https://github.com/ethereum/execution-apis/blob/074c220c6a19b89f5c75642c23a44e036c35a60c/src/eth/transaction.yaml#L1-L8), [Ignition – phí và thay thế](https://hardhat.org/ignition/docs/explanations/execution#transaction-execution) |
| Tiếp nối sau gián đoạn | Đối soát lịch sử bất biến; tiền tố đủ K2 không tự cấp quyền thực hiện phần còn lại. | Ignition ghi nhật ký trước hành động và ghi kết quả, rồi kiểm tra tương thích khi chạy lại. Forge `--resume` tiếp tục gửi, không mô phỏng lại và kỳ vọng nonce vẫn khớp. | Khôi phục trạng thái công cụ khác với chứng minh không còn giao dịch đã ký chưa rõ kết quả và có quyền mới. | **Giữ** nhật ký và đối soát chỉ đọc; chỉ xét phần chưa đụng tới với cấp quyền mới đúng phạm vi. Không xóa lịch sử, `--resume` hay tự gửi lại. | [Ignition – reconciliation](https://hardhat.org/ignition/docs/explanations/execution#previous-state-and-reconciliation), [Forge Script – resume](https://www.getfoundry.sh/reference/forge/script) |
| Xác minh trạng thái và đề xuất | Kiểm code, cấu hình, quyền, phân bổ, ủy quyền biểu quyết và dữ liệu đề xuất gốc. | OpenZeppelin Governor băm `targets`, `values`, `calldatas`, `descriptionHash` thành ID. EIP-1898 hỗ trợ ghim `eth_getCode`, `eth_call` và một số phép đọc khác vào cùng hash. | ID không gắn riêng mạng hay địa chỉ Governor. Đọc đúng một mốc không chứng minh mốc đó vẫn thuộc chuỗi chính sau này. | **Giữ** dữ liệu gốc, chain, địa chỉ và hậu điều kiện. Tái sử dụng bằng chứng tại đúng hash, không coi trạng thái cũ là trạng thái hiện hành. | [OpenZeppelin Contracts v5.4.0 – Governor](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/governance/Governor.sol#L110-L130), [EIP-1898 – phạm vi](https://eips.ethereum.org/EIPS/eip-1898#specification) |
| Bàn giao quyền | Timelock tự quản trị và độc quyền admin/spender của Treasury; chỉ Governor có quyền đề xuất, thực thi, hủy trên Timelock. Deployer từ bỏ cả hai quyền admin tạm. | OpenZeppelin TimelockController hỗ trợ admin tạm và tự quản trị. Tally cấp quyền token cho Timelock rồi thu hồi quyền của deployer. | Quyền mint token của Tally khác quyền chi của Treasury. Cấu hình executor mở cho mọi người trong hướng dẫn OpenZeppelin không phù hợp SC10. | **Giữ** kiểm toán lịch sử cấp/thu quyền và mọi thao tác từng lên lịch, kể cả đã hủy hoặc hoàn tất, trước khi từ bỏ quyền, trước nạp quỹ và khi kết thúc. | [TimelockController v5.4.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/governance/TimelockController.sol#L105-L145), [Governance 5.x](https://docs.openzeppelin.com/contracts/5.x/governance), [Tally `5ab908a` – deploy.ts](https://github.com/withtally/gov-deployer/blob/5ab908a1663ba9cd80a9a7e41c026719b74c53be/deploy/deploy.ts#L245-L269) |
| Khởi tạo Treasury | Trước demo, 20.000 BUD chia 10.000 tại Treasury và 10.000 tại tài khoản funding; tách biệt với ETH trả phí. | ERC20 của OpenZeppelin chuyển token tới địa chỉ nhận; trao quyền quản trị trong script Tally là thao tác riêng. | Chuyển quyền không chứng minh số dư. Chuyển token thành công cũng không chứng minh đúng quyền chi. | **Giữ** thứ tự bàn giao rồi mới nạp; đối chiếu sự kiện chuyển, địa chỉ token và số dư hai đầu tại mốc xác nhận. | [OpenZeppelin ERC20 v5.4.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/token/ERC20/ERC20.sol#L85-L105), [Tally – quyền token](https://github.com/withtally/gov-deployer/blob/5ab908a1663ba9cd80a9a7e41c026719b74c53be/deploy/deploy.ts#L245-L269) |
| Hồ sơ triển khai | Phân biệt nguồn hợp đồng, helper, chính sách, bản ứng dụng và bằng chứng; giữ manifest, receipt và nhật ký có thể truy nguyên. | Compound Comet lưu đầu ra `prepare` để bước `enact` dùng, tách tạo hiện vật khỏi áp dụng thay đổi. | Địa chỉ đã chuẩn bị hoặc tệp đầu ra không chứng minh bước kế đã diễn ra hay được phép. | **Giữ** bản dựng và kế hoạch bất biến tách khỏi quan sát chuỗi, chữ ký và kết quả thực tế. | [Comet `db72b0c` – prepare/enact](https://github.com/compound-finance/comet/blob/db72b0ca39118098846605479d156ce9b1736cf3/MIGRATIONS.md#L11-L42) |
| Xác minh độc lập | Bên kiểm tra phải có thể dựng lại danh tính triển khai và kiểm tra K2, runtime, quyền, số dư từ nguồn và chuỗi, không chỉ đọc trạng thái kết thúc của executor. | Comet khuyến nghị `verify` kiểm tra thay đổi trạng thái trong kịch bản và yêu cầu người khác duyệt PR. | Duyệt mã hoặc chạy kịch bản không phải kiểm toán độc lập trên chính deployment Sepolia. | **Giữ** kiểm toán cuối độc lập, không dùng checkpoint của executor làm bằng chứng duy nhất. | [Comet – verify và review](https://github.com/compound-finance/comet/blob/db72b0ca39118098846605479d156ce9b1736cf3/MIGRATIONS.md#L52-L76) |

Điểm có thể giảm là số lần dựng lại cùng một bằng chứng đã gắn với hash khối, không phải số điều kiện an toàn cần chứng minh. Không nguồn nào ở trên cấp quyền chạy live, bảo đảm quan sát toàn bộ mempool hay xác nhận một ngưỡng thời gian cho SC10.

## 5. Chọn B — checkpoint trong Option C, không phải Route B đổi RPC của #108

| Tiêu chí | A hiện hành | B checkpoint | C stage độc lập | D Foundry trực tiếp |
|---|---|---|---|---|
| Đặc tả / đúng đắn | Đủ logic; kẹt thực thi | Cùng 30 hàng, kiểm delta rồi kiểm toàn phần | Cùng logic nếu chứng minh các điểm nối | Cùng contract, chưa có đường bảo vệ tương đương |
| Signer / tài sản | Kho khóa, trần theo grant | Giữ cả hai | Thêm chuyển giao và đối chiếu cap | Cần bọc signer và budget |
| Identity / nonce / chi lặp | Claim, ledger, receipt | Giữ; chỉ 1 tail, cấm resend | Phải khóa xuyên stage | Không dùng `--resume` thay ledger |
| Reorg / recovery / kiểm toán | Phát lại lịch sử | Kiểm hash và delta, mất neo thì HOLD, phát lại khi restart | Xác minh đầu vào từng stage | Cần bổ sung K2, lịch sử role, đối soát |
| Waves / RTT / churn | 6.450 ở B10–15, không chịu churn | §8, không khóa toàn pool | Chia đoạn không sửa audit hay pending | Chưa đo; giảm chốt không chứng minh an toàn |
| Thời gian / sửa mã / tái dùng | Không sửa nhưng không có RPC đạt | Thay verifier, giữ stage và tooling | Đổi grant, wire, recovery, thêm công người | Tái dùng artifact, phải dựng lại kiểm soát |
| Vận hành / demo / bảo trì | Khó giải thích cửa sổ tĩnh | Một chứng cứ mỗi hàng, một kiểm toán mỗi mốc | Dễ giải thích chức năng nhưng thêm quyền dang dở | Demo local gọn, hai đường vận hành |
| Tiến độ / policy | NO_GO | Ứng viên duy nhất có trace mới; cần sửa A08 | Chưa có căn cứ nhanh hơn, cần sửa ranh giới | Loại: thiếu tương đương và quyền |

Cụ thể C có thể nhận map/budget → F6 → B5 (5 CREATE) → B10 (5 grant) → B12 (2 renounce) → B17 (4 delegation + seed) → audit/export chỉ đọc. Mỗi cạnh cần receipt K2, seal, đúng quyền và số dư sau cạnh trước, quyền mới giới hạn đúng inventory/chi phí, đối soát khi đứt. Chưa có quyền B10→12 hay B12→17. Không chọn C chỉ để làm nhỏ mẫu số. D chỉ tái dùng build, ABI và kiểm chứng độc lập; không dùng chế độ broadcast.

## 6. Thay khóa pending bằng kiểm tra tác động

[executionAudit](../scripts/sc10_case_execution.mjs#L771-L785) băm prefix, profile, records, `tip[number,hash,stateRoot,transactions]` và `pending[number,parentHash,stateRoot,transactions]`. Đây là digest của đối tượng JS, không phải cam kết bất biến của RPC. Giao dịch người khác làm đổi danh sách/thứ tự và root dù parent không đổi. [Quan sát](https://github.com/SE2026-21-1/dao-budget-simulator/pull/108#issuecomment-7832995290) `4071bfdd8c → a7624d43b7` trong dưới 3,1 s chỉ chứng minh digest đổi, **không** xác định nguyên nhân cụ thể hoặc chứng minh giao dịch đó vô hại. Không có giao dịch snapshot xuyên nhiều RPC. Đổi RPC không tạo bảo đảm đó.

Chỉ neo canonical (A) bỏ sót pending; chỉ xét actor (B) bỏ sót role; chỉ xét dependency (C) bỏ sót tranh nonce. Kết hợp D (hash cố định + kiểm lại canonical) và E (đọc mới confirmed và pending theo tác động):

- Giữ checkpoint H/hash có hai hậu duệ. Đọc lại canonical H, head T và pending con của T trước/sau **chốt ngắn**, không buộc T đứng yên suốt kiểm toán lịch sử. Dùng block hash canonical khi hỗ trợ; prototype dùng số + so hash hai đầu, không chống được ABA hay endpoint nói dối. Không fallback. T đổi giữa chốt → từ chối, không tự lặp nếu đã có intent. Với bản thật phải chặn tip quá cũ, lùi hoặc lệch nguồn kiểm chứng; hash nhất quán ở một RPC không đủ chứng minh độ mới.
- Kiểm code/nonce/balance signer và người nhận ETH, các CREATE (nonce/code), runtime, liên kết, delay, role, GOV/delegation, BUD, log mới, estimate, phí và trần. Toàn bộ actor đầu đoạn; trước ký và gửi kiểm lại dependency hiện hành; quét danh sách pending cho **mọi** signer và đích liên quan. Không cache mutable. Giao dịch khác ngoài tập này có thể đổi root; không coi một thay đổi root là bằng chứng xung đột. Giao dịch chung nonce, replacement, chuyển vào actor, gọi trực tiếp contract, pending thiếu chi tiết hoặc parent lệch → dừng. Không dùng nonce đơn độc.
- Không bảo đảm nhìn thấy giao dịch riêng, queued, giao dịch bị ẩn khỏi block candidate, thay thế giữa hai lần đọc, internal call qua proxy hoặc chữ ký offline. Không thể suy từ `null` rằng giao dịch đã rơi. Dựa vào custody độc quyền có witness, ledger, kiểm tra hiệu ứng trạng thái mới và đối soát độc lập. Nếu không đủ dữ liệu phân loại hoặc nghi lộ chữ ký: HOLD, kể cả khi nonce bằng nhau. So với policy cũ mất tín hiệu thay đổi toàn pool, không chỉ là tối ưu transport.

## 7. Chứng cứ và quyền

```mermaid
flowchart LR
  P[Packet đã kiểm] --> C[Checkpoint đã đối soát]
  C --> G[Grant đúng đoạn]
  G --> V[Chốt trực tiếp + delta]
  V --> J[Journal độc quyền]
  J --> R[Receipt + hai hậu duệ]
  R --> C
  C --> A[Audit độc lập đủ 17]
  A --> M[Exporter và strict BE06]
  M --> D[Demo có quyền riêng]
  D --> H[Rebuild cùng H và QA]
```

```mermaid
flowchart TD
  F[6 prefund theo nonce] --> B[CREATE GOV rồi BUD]
  B --> T[Treasury rồi Timelock rồi Governor]
  T --> X[2 grant Treasury rồi 3 grant Timelock]
  X --> Y[Audit B10 rồi bỏ admin Treasury và Timelock]
  Y --> Z[A B C rồi D delegate]
  Z --> S[Kiểm quyền rồi seed 10000 BUD]
  S --> E[Propose A rồi A B vote rồi queue rồi execute]
  E --> L[Propose D rồi D vote rồi qua deadline]
```

```mermaid
stateDiagram-v2
  Verified --> Claimed: grant và preclaim
  Claimed --> Intent: reserve bền
  Intent --> Signed: chốt ký
  Signed --> Submitted: hash bền và chốt gửi một lần
  Submitted --> Confirmed: receipt đúng và K2
  Confirmed --> Verified: kiểm delta và ghi checkpoint
  Intent --> Hold: crash hoặc sai lệch
  Signed --> Hold: hết hạn hoặc nghi lộ
  Submitted --> Hold: timeout hoặc fork
  Confirmed --> Hold: mất canonicality
  Hold --> ReviewOnly: đối soát độc lập
```

**Đầu vào đề xuất:** case mới, packet công khai theo §3.5, grant ngoài verifier. `binding = SHA256(exact packet bytes)` gồm chain/genesis, endpoint, source/helper/wrapper/policy, map, profile, ABI, basis, plan, cap, mốc và ledger. Journal giữ claim, binding, grant, prefix, prior seal, operationId, unsigned đầy đủ, trạng thái, hash đã ký, receipt, block/index, chi thực, disposition. Không ghi raw signature. Checkpoint `{binding, H, hash, prefix, journalDigest, priorSeal, perActorNonceAndBalances, spent, receiptIndex, codeHashes, roleAndLogCoverage}` gắn hồ sơ gốc và seal độc lập. Không nhận file hash tự khai. Đầu ra là prefix kiểm được và tail riêng hoặc HOLD, không phải quyền tiếp tục.

```text
once: kiểm build e17/ABI/constructor, exclusions, nonce đầu, địa chỉ CREATE, mô phỏng và cap
before grant: review full prefix đã seal, claim/history, K2, state và audit tại mốc
entry: bind byte grant + seal + checkpoint, kiểm nhánh và delta mới, toàn actor, floor; claim độc quyền
for op theo đúng range:
  kiểm precondition, cap, fee, ghi intent bền; đọc chốt mới; kiểm quyền rồi ký
  giải mã chữ ký, so toàn bộ trường, ghi hash bền; đọc lại chốt, kiểm tail chưa thấy
  kiểm quyền sát dispatch; gửi đúng một lần; timeout hoặc sai hash => HOLD
  quan sát receipt, tx, inclusion và hai hậu duệ, đọc lại receipt và canonical block
  so delta log, thứ tự, phí, nonce, code, postcondition; ghi checkpoint mới
end: đối soát độc lập, audit đủ tại mốc, seal; không cấp quyền tự động
```

Grant tính từ `createdAt`, lấy thời gian bảo thủ cả wall và monotonic, dừng khi đồng hồ lùi. Không ký/gửi ở expiry. Receipt cuối, K2, seal, audit, export và recovery chỉ đọc được phép muộn; hàng trước phải đủ K2 mới mở hàng sau. Restart: khóa khả năng ký, kiểm claim và **toàn bộ** journal/attempt với seal độc lập; phát lại tx/receipt đúng hash, index và canonicality tới H, so state hiện tại, pending và tất cả tác động. Mất neo → vô hiệu checkpoint và mọi hậu duệ; giữ bằng chứng cả hai nhánh, không hạ prefix để gửi lại. Không rõ intent/hash, revert, mismatch hoặc tail chưa đóng → HOLD và theo dõi. Chỉ prefix sạch có thể trình quyền mới đúng phần còn lại theo policy, không khởi động lại grant cũ.


## 8. Prototype và phép đo

Trên checkout PR với Node 24.15.0, Anvil 1.8.5, `npm ci --ignore-scripts`, e17 sạch có submodules và `forge build` như [workflow](../.github/workflows/sc10-deployment-architecture.yml):

```bash
set -eu
unset SC10_CASE_FORK_ALLOW_RPC_READ_ONLY
export SC10_OPTION_C_LOCAL=1 SC10_CASE_ANVIL="$(command -v anvil)"
export SC10_CASE_SOURCE_ROOT="${SC10_CASE_SOURCE_ROOT:-$HOME/dao-sc10-deploy-e17ef61}"
node --import tsx --test tests/sc10-checkpoint.test.mjs tests/sc10-case-profile.test.mjs tests/sepolia-fresh-accounts.test.mjs
node --import tsx tests/helpers/sc10-fork-basis.mjs --offline-checkpoint
```

[Driver](../tests/helpers/sc10-checkpoint-replay.mjs): #109 tính gas và chạy kịch bản trên Anvil thứ nhất. Node thứ hai độc lập, không có upstream hay đầu vào khóa; chỉ ký bằng tài khoản test xác định công khai. Genesis Sepolia là fixture. `checkpoint.json` trong thư mục đầu tiên được in chứa số RPC từng method, từng chốt, mô hình và kết quả BE. Không công bố journal thô hay chữ ký.

### 8.1 Phạm vi so sánh

Mỗi ô tới **dispatch cuối đoạn**, không phải hoàn tất. Cùng inventory F6+B17, khác dữ liệu synthetic và thuật toán. Cũ: trung vị từng đoạn §3; mới: trace offline, mỗi nhóm tối đa 8 RPC đồng thời rồi đợi cả nhóm, không JSON batch; đo số lần bắt đầu khi không còn RPC đang chạy. Không suy số socket/POST trên mạng từ waves. Không phải phép đo wall time Sepolia.

|Đoạn|RPC cũ → mới|Waves cũ → mới|Giảm waves|Cũ → mới ở 113 ms (s), cùng network + wait|Mới có dự toán (s)|TTL (s)|Dư nhỏ nhất tại gate (s)|Kịch bản|
|---|---:|---:|---:|---:|---:|---:|---:|---|
|F0–2|1499 → 277|633 → 54|91,47%|107,529 → 42,102|112,102|480|50|Còn dư|
|F2–4|1711 → 277|827 → 54|93,47%|129,451 → 42,102|112,102|480|50|Còn dư|
|F4–6|2019 → 277|1045 → 54|94,83%|154,085 → 42,102|112,102|480|50|Còn dư|
|B0–5|5632 → 686|2634 → 132|94,99%|441,642 → 158,916|267,916|480|212,084|Còn dư|
|B5–10|8702 → 932|3518 → 165|95,31%|541,534 → 162,645|271,645|480|208,355|Còn dư|
|B10–15|13956 → 932|6450 → 165|97,44%|872,850 → 162,645|271,645|480|208,355|Còn dư|
|B15–17|8158 → 443|3897 → 75|98,08%|476,361 → 44,475|114,475|480|365,525|Còn dư|

Tổng theo bảy cửa sổ: **41.677 → 3.824 RPC; 19.004 → 699 waves**. Không cộng TTL các grant. B10–15: 1 kiểm đầu + 10 chốt trực tiếp; 22 frame × 5 đọc + 11 delta logs + 38 nonce + 38 balance + 148 code + 528 getter + 11 estimate + 5 giá + 10 tail + 5 dispatch + 4 × 7 đọc sau gửi = 932. Mỗi gate đầu 18 waves, mỗi hàng 27 (giá, hai chốt 12, tail, gửi), bốn lần chứng minh K2 và delta ×3. Chỉ `checkMined` rút còn 4×5 RPC/8 waves trên đường tới dispatch cuối thay vì 3.880/1.450 ở nhánh proof; **không** xóa việc kiểm lại receipt tại ranh giới. Không cộng riêng tiết kiệm do parallel vào tiết kiệm do bỏ replay.

|Tái sử dụng|Giới hạn và chi phí|Hủy và phục hồi|
|---|---|---|
|ABI, build, metadata, inventory|Kiểm offline 1 lần theo digest, 0 RPC thay vì tính lại local; không ghi công giảm RTT|Đổi source/map/ABI → loại cả basis, không đổi grant tại chỗ|
|Receipt index, block-hash checkpoint|O(1) lookup cục bộ, mỗi frame 1 đọc canonical H thay vì tải lại P receipt; thêm log delta và receipt mới|Mất hash, log lạ, khoảng trống, sai seal → vô hiệu nhánh, full replay chỉ đọc|
|Dependency và actor|B10–15: 1 lượt đủ 9 actor và 10 lượt signer, 114 RPC nonce/code/balance thay cho 1.242 ngoài audit; vẫn đọc contract và quét pending mỗi frame|Nonce, role, code, balance, pending liên quan hoặc thiếu dữ liệu → HOLD|
|Parallel có giới hạn|Một nhóm k đọc độc lập: k RPC, ceil(k/8) waves nếu chia đầy. Không gộp hai gate, không batch pending hay dispatch|Lỗi một đọc → bỏ cả kết quả và dừng; không retry ngầm|
|Audit ở mốc|Chuyển `checkSepoliaRoles` B10, B15, B17 ra ngoài quyền, mỗi cuối đoạn kiểm lại receipt của đoạn. Không còn 6 full prefix audit trong B10–15|Phải kiểm H và tip, lịch sử role/operation trước bàn giao và seed. Sai thì không nhận grant mới|

Ngoài 7 cửa sổ còn **1.939 RPC / 294 waves** tới dispatch của 7 hàng demo, **1.573 / 1.427** ngoài các cửa sổ (gồm neo, kiểm cuối đoạn, audit e17 và đối soát demo), thêm **993 / 974** khi đọc backend. Tổng replay có backend **8.329 / 3.394**, không tính tạo basis, điều khiển node hay thao tác ngoài meter. Không có baseline đúng cùng phạm vi cho tổng này. Không suy tốc độ toàn chiến dịch từ tỷ lệ giảm của một đoạn.

### 8.2 Mô hình độ trễ, không phải cam kết

`elapsed = sum(waveMs) + completed × wait + allowance`. Giả lập 36 s cho inclusion + hai block con giữa hai giao dịch, 30 s thao tác, 20 s mở signer, 3 s mỗi snapshot journal và 1 s mỗi chữ ký; 70 s cho đoạn 2, 109 s cho đoạn 5. `minMargin = min_gate(480 − elapsed − floor)`; F áp dụng cả entry >400, password ≥300 và `requiredFundingRemaining`, không cộng reserve vào thời gian thực. Không giả định phần còn lại bằng 0: còn trừ R cho loader/claim thực, kiểm chứng nguồn, CPU, fsync, operator, TLS, dung lượng block pending, giới hạn concurrency, poll, lệch mạng và mọi kiểm bổ sung chưa phản ánh. Phải thỏa **từng** gate. PublicNode operator 113 ms là median mẫu trộn, không phải max của nhóm 8. Với B10–15 mức hòa vốn giả định `(480−144−109−R)/165` s/wave, không phải ngưỡng RPC được duyệt.

|Đoạn / giây kể cả allowance|20 ms|50 ms|100 ms|113 ms|150 ms|200 ms|250 ms|
|---|---:|---:|---:|---:|---:|---:|---:|
|Mỗi F|107,08|108,70|111,40|112,102|114,10|116,80|119,50|
|B0–5|255,64|259,60|266,20|267,916|272,80|279,40|286,00|
|B5–10 hoặc B10–15|256,30|261,25|269,50|271,645|277,75|286,00|294,25|
|B15–17|107,50|109,75|113,50|114,475|117,25|121,00|124,75|

Ở 150 ms với hệ số lặp 1/1,25/1/2/0,75: B10–15 282,7 s; nếu chờ 90 s mỗi lần → **498,7 s, thiếu 18,7 s trước R**. Dừng chứ không cấp thêm giờ. Chốt ngắn vẫn có thể gặp block mới hoặc timeout; không suy xác suất hoàn tất cả chiến dịch. Restart không có đường nhanh: đối soát riêng không tính vào TTL cũ. Giữ 60/300/120 s governance ngoài bảng; Anvil tiến thời gian không chứng minh chờ thật.

### 8.3 Kết quả và giới hạn

- [27 ca checkpoint](../tests/sc10-checkpoint.test.mjs) đánh số 01–25 + 20b/24b và 17 regression profile/custody. Đổi root và giao dịch ngoài scope liên tục, head tiến từ checkpoint → cho phép quan sát; đổi head giữa chốt, pending liên quan, nonce, replacement, receipt, revert, drop, reorg, chain, address, code, role, dependency, quỹ, budget, expiry, timeout, journal, case HOLD hoặc digest sai → từ chối. Crash là snapshot INTENT/SIGNED/SUBMITTED được đưa vào recovery, không phải kill thật hay chứng minh độ bền sau mất điện. Restart sạch chỉ REVIEW_ONLY.
- Kết quả tương ứng #109: F6+B17+D7, constructor theo profile, runtime so với `eth_call` tạo contract, K2 từng hàng, role handoff, 4 delegate, 10.000 BUD; Executed 700 For trả 1.000, Defeated 100 For, `paidRequests` true/false. [Reader BE](../tests/helpers/sc10-checkpoint-intake.mjs) kiểm 5 metadata, 4 nguồn log, 30 log, 14 event nghiệp vụ, 3 vote, 1 chi và 9.000 BUD tại H947. Chỉ so log cùng địa chỉ; log chuyển native của node vẫn nằm trong receipt gốc. Strict BE06 **phải từ chối** manifest fork và intake thiếu bundle. Không đổi nhãn thành SEPOLIA. Chưa chứng minh bundle mới được exporter chấp nhận, DB rebuild, UI hay MetaMask; giữ đường #103 độc lập.
- Prototype dùng seal trong RAM và snapshot file mới, binding synthetic tự sinh, không phải ledger chống rollback, signer người thật hoặc grant thật. Header H, prefix, binding, spent và receipt trong journal là tập con của §7. Không kiểm đầy đủ mọi holder ngoài kế hoạch trên mỗi hàng, mọi transaction trong khoảng block hoặc freshness ngoài node. Dữ liệu demo kiểm lại tại cuối, chưa có đường vận hành demo. Không thay đổi engine, wrapper, pin hay policy.

## 9. Amendment đề nghị — chưa có hiệu lực

|Hiện hành|Thay thế chỉ cho case mới được duyệt|Rủi ro và điều kiện|
|---|---|---|
|A08: full prefix tại gate, không nhận checkpoint ngoài execution|Cho dùng chứng cứ đã seal theo §7, xác minh lại canonical H + delta + trạng thái mới; full audit độc lập tại mốc và restart|Tin seal và phạm vi delta; cần chứng minh liên kết ancestry, log coverage, nguồn kiểm độc lập và khôi phục khi mất seal|
|Audit yêu cầu `stateKey` toàn pending không đổi|Chỉ bắt buộc chốt ngắn §6, giữ parent, nonce, balance, code, role, gas, identity, tail và dừng khi thiếu dữ liệu|Không tương đương snapshot toàn mạng; cần chấp thuận rủi ro pool ẩn, xác minh hỗ trợ full pending + historical, freshness và hành vi khi head đổi|
|Wrapper/policy ghim case HOLD|Binding chung mới §3.5, không migrate quyền cũ|Duyệt exact bytes riêng; không tái dùng địa chỉ, CREATE, ledger cũ làm đầu vào, tài sản, signer hay grant|

Không thay A03, TTL, floors, 2/2/2 + 5/5/5/2, endpoint, K2, giới hạn chi, no-resend, kiểm chứng cuối hay 49 ID. Đây là yêu cầu **xem xét lại** phần incremental đã đề nghị hoãn, không coi phiếu #108 là đồng ý. Giữ V7 STOP, TTL720 inactive, F97 OPEN, D4 HOLD, R2-07 NOT_EXECUTABLE và #52 Draft.

**Chuyển đổi:** nhóm biểu quyết thiết kế và amendment riêng trên đúng SHA; TV1 kiểm bảo mật/nonce/reorg, TV2 kiểm checkpoint/log/BE06, TV3 kiểm FE/demo, TV4 tổng hợp và chịu trách nhiệm khả thi. Chỉ sau quyết định mới tích hợp verifier vào helper/ledger hiện có, kiểm lại wrapper và exporter với strict bundle, kiểm crash/reorg và trace đúng transport trên bản được review. Không thay pin tự động. Cần duyệt source riêng và quyết định vận hành riêng của chủ ví/operator; nếu đổi tiêu chí nghiệm thu, hỏi giảng viên. Sau khi được phép: [packet](sc10-plan-a-packet.md), witness từ trước ceremony, backup/restore, exclusion, map và observation mới, #109 tính lại 30 hàng, duyệt chi và từng grant. Sau F và B: xác minh độc lập, exporter → BE06 → demo có quyền riêng → rebuild, so H/hash, API/UI và [hạ tầng OpenStack](plan-a-infra.md) theo [cập nhật VM](https://github.com/SE2026-21-1/dao-budget-simulator/pull/108#issuecomment-7832348950). Không cần đổi server để sửa thuật toán.

**Rollback:** trước activation, bỏ đề xuất, giữ NO_GO và tooling cũ. Sau intent/attempt, ngừng quyền mới, giữ mọi phiên bản và ledger, quan sát hash và phản ứng theo §7; không dùng bản cũ tiếp tục case mới, không đảo giao dịch đã xác nhận bằng thao tác Git.
