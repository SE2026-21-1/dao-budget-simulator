# TV4 — SC10 timing correction và readiness, 09/12/2026

**IMPLEMENTED / TESTED / PUSHED; operational TIMING_NO_GO.** Runtime/model code `cca70ce59c83874a080185448410d8a6d2411aa8`, parent clock fix `949d396bcf012fd84839e7aafaa6be51a82646ab`, structural harness correction `c3a6560a82434109bc0a3c6359481fa04ed42d48`, nền `9939d52a769cbd912557655a1676e1c8dfe18573`. Tiếp tục PR88, không tạo execution campaign/authority mới. TV1/TV2 đã approve đúng9939d52a; approval không chuyển sang delta mới. Deployment source giữ `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.

## 1. Root cause và remediation

1. Lỗi completion-only reserve đã được9939d52a sửa trước đợt này: `requiredFundingRemaining()` phải bảo vệ **từng future capability**, không chỉ last dispatch+30s. Không yêu cầu review lại phạm vi đã accepted.
2. **Lỗi clock còn tồn tại tại9939d52a:** `executeCaseStage`, `executeBootstrapSegment`, `executeFundingSegment` dùng wall clock trực tiếp. Wall lùi nhưng vẫn nằm giữa createdAt/expiresAt có thể tăng remaining; wall đứng yên bỏ mất elapsed. `executionClock()` mới lấy max(wall mới, wall lúc vào + monotonic elapsed) cho production và fail-stop khi thấy wall lùi. Synthetic clock explicit vẫn chạy theo timeline riêng nhưng không được lùi. Original expiry, raw bytes/hash, TTL, nonce, K2 và no-resend không đổi.
3. **Planning availability thiếu24s:** DESIGN cũ nêu remaining375.017/360.192/343.303s nhưng chưa tính tám durable calls trước chữ ký đầu tại giả định3000ms/call. Model `guarded` mới chạy engineV4/480 thực, fake RPC/wallet/store, tính tất cả writes ngay từ entry. Không trừ các writes này lần nữa trong suffix budget tại sign.
4. **RPC sample hiện tại không khớp selected stress quantum:**43 calls read-only mới có mean267.345ms, empirical p95380.276ms, max527.786ms; selected quantum vẫn187.657ms. Đây là heterogeneous sample, không phải distribution của full-prefix proof hoặc upper bound. Mean sensitivity làm4→6 fail trước ký; p95 sensitivity có thể để0→2 partial/HOLD. Không thay TTL/budget/provider/floors để ép PASS.

Clock regression định lượng: khi wall đứng yên và monotonic elapsed480000ms, code cũ vẫn thấy480000ms remaining; code mới thấy0 và từ chối đúng expiry. Khi elapsed225525ms, remaining đúng254475ms, equality của prefix0 reserve bị từ chối trước ký. Các test rollback private/sign/signed/dispatch/next-sign giữ zero additional dispatch; signed identity vẫn được giữ để HOLD, không resend.

## 2. Critical path đúng phạm vi

TTL480s áp dụng cho **một authority của một funding segment**, không phải TTL mới cho mỗi gate hay một TTL chung có thể reset cho sáu transfers. Prefix hợp lệ0→2/2→4/4→6; fresh explicit clean suffix1→2/3→4/5→6 giữ original boundary. Không có funding6→8. Bootstrap có authority/schedule riêng.

| Thành phần | Phạm vi / phân loại |
|---|---|
| HUMAN30s + loader20s | REVIEW assumptions một lần trước sign; chưa phải upper bound hoặc real-wallet measurement |
| 8 pre-sign durable calls ×3s |24s trước sign, đã tiêu original TTL; không cộng lại vào remaining suffix |
| Pre-sign RPC waves |293/372/462 theo prefix0/2/4; actual-source virtual dependency waves, không lấy logical requests chia concurrency |
| Sign1→dispatch1 RPC waves |112/156/192 |
| Dispatch1→sign2 fresh proof waves |125/159/205; không thay bằng checkpoint proof stale |
| Sign2→dispatch2 RPC waves |122/156/202 |
| Sign/local durability còn lại |1s/sign,3 durable calls/row ×3s; 4 inter-row durable calls ×3s |
| First receipt inclusion+K2 / polling |60s+8s REVIEW assumptions; không phải Sepolia guarantee |
| Capability reserves |claim>300s; private>240s; sign>120s; signed/dispatch>30s; future floors được propagate |
| Last receipt/K2/final whole-session proof |Vẫn bắt buộc; có thể factually hoàn tất sau last dispatch/expiry, không cấp thêm sign/send. Không cộng vào dispatch-authority horizon |
| Static preparation |Có thể validate artifact/toolchain/map trước authority; fresh chain/nonce/fee/receipt/actor proofs vẫn chạy đúng gate, không cache chain state |

Tất cả số dưới đây là **seconds trong virtual model**, không phải live remaining time. “Available” tại đúng first-sign boundary; raw required budget vẫn giữ selected187.657ms, không repin theo sample mới.

| Prefix | Required | Available187.657 | Slack187.657 | Available267.345 sensitivity | Slack267.345 |
|---|---:|---:|---:|---:|---:|
|0→2|254.475|351.016|96.541|327.668|73.193|
|2→4|269.112|336.192|67.080|306.548|37.436|
|4→6|284.500|319.302|34.802|282.487|−2.013|

Planning correction giảm available/slack **24.000s mỗi prefix** so với bảng375.017/360.192/343.303s cũ; không phải speedup. `requiredFundingRemaining` không bị hạ. First signed gates236.966/247.475/259.485s; first dispatch223.458/229.838/238.470s. Final second dispatch vẫn>30s.

Với cùng latency cho cả pre-path lẫn future-path, first→next-sign floor cần whole-grant horizon `284000 + [530,687,859]×latencyMs` milliseconds (HUMAN30s + loader20s +15writes×3s +sign1s +K2/poll68s +future sign120s). Tại mean267.345ms, prefix4 horizon513.649s vượt480s **33.649s**; không được dùng current raw budget187.657ms như bound cho quantum này. Đây là sensitivity, không phải chứng minh live policy bất khả thi trên mọi môi trường.

## 3. Measurement và giới hạn

- `sepolia-readonly.json`: owner-authorized read-only,2026-12-09T14:58:02–06Z; endpoint PublicNode, chain/genesis đúng, canonical anchor12302897/hash được đọc lại.43calls, concurrency tối đa4, không retry/broadcast. Mean267.345/p95380.276/max527.786ms là observations, **không hard bounds**.
- `fake-loader-calibration.json`: actual loader import/validation/KDF/auto-fed anonymousFD3 với generated public-fake wallets, N16384/r8/p1;3samples mỗi1/6signers. Funding loader218.415–272.517ms; six-signer1055.210–1140.191ms. Whole child bao gồm generation/loader/sign/scratch/cleanup: các component overlap, không cộng lại. Đây không phải HUMAN wait, real-wallet KDF hoặc installation equivalence.
- `durable-store.json`: actual continuation-store claim/attempt/journal/seal/fsync implementation trên disposable `/tmp`, không actual fixed ledger. Ba segment full engine có wall670.949/714.584/876.377ms; max observed journal/attempt21.697/28.503/47.393ms.22writes+claim+seal mỗi segment. Actual filesystem ext4. Không phải production-store upper bound; không giảm approved3000ms allowance theo observed max.
- `local-components.json`: actual approved e17 source loader/provenance545.773ms;5/5artifact byte/ABI/compiler/source identities khớp pinned profile. Warm artifact reads0.397–1.474ms, SHA2560.400–1.387ms; clean-environment Node startup61.551–89.423ms;3observed scheduling delays0.345–0.498ms. Không compile hoặc đổi approved source; observations không phải bounds hay installation validation.
- `public-transport-components.txt`: one HTTPS GET301 transport sample, DNS29.117ms, connect cumulative86.279ms, TLS cumulative220.440ms, first byte532.961ms. Không cộng các cumulative phases vào nhau hoặc dùng thay measured JSON-RPC paths.
- Snapshot chain không phải packet. Không tạo fresh authority/packet trong lúc chờ review. Không unlock/read/export real keystore, password, private key hoặc raw signed payload.

`guarded` CLI để reproduce current-source model, không mạng thật:

```sh
node scripts/sc10_measure_funding_latency.mjs guarded --latency-ms 187.657 --output /tmp/sc10-guarded-selected-new.json
node scripts/sc10_measure_funding_latency.mjs guarded --latency-ms 267.3447759302325 --output /tmp/sc10-guarded-mean-new.json
node scripts/sc10_measure_funding_latency.mjs guarded --latency-ms 380.276402 --output /tmp/sc10-guarded-p95-new.json
```

Không có benchmark loop săn sample nhanh nhất. Existing transport sample không chứng minh inclusion/retry/receipt upper bound. Synthetic receipt timeout là watchdog cho fake immediateK2, không đổi production authority/receipt policy. Real watchdog được test riêng.

## 4. Verification đã quan sát

Node24.15.0, isolated locked `npm ci --ignore-scripts --no-audit --no-fund`; umask077. Không chạy production builds trên host. Các invocation không cộng thành một campaign count:

| Scoped verification trên final runtime bytes | PASS | FAIL |
|---|---:|---:|
| Remaining-path, equality/below/above, rollback/stalled wall, signed-HOLD/no-resend |106|0|
| Deadline, awaited RPC/sign/journal expiry, future reserve |56|0|
| Case-stage execution callers |41|0|
| Bootstrap continuation (3 disjoint partitions, toàn bộ15tests) |15|0|
| Funding continuation (2 disjoint partitions, toàn bộ22tests) |22|0|
| Existing/new measurement and fake-loader safety callers |11|0|
| TTL480 version/history/raw binding callers |53|0|
| Funding / bootstrap actual disposable-ledger regressions |20 / 18|0|
| Independent reads / address order / prefix scheduling |7 / 2 / 7|0|
| Actual producer/offline packet callers |35|0|
| Read-scheduling callers + independent real receipt watchdogs |68 + 4|0|
| HUMAN/PTY/FD/controller |66|0|
| Installation schema/fail-closed tests, not active installation |17|0|
| Profile / signer / readiness-binding / readiness-profile |8 / 5 / 7 / 4|0|

Không xóa/giảm test/assertion để xanh. Các invocation đầu bị ngắt120s/55s/50s/40s được giữ như incomplete, không PASS. Một run remaining-path ban đầu103PASS/1FAIL tại CONFIRMING với10ms fake watchdog trong điều kiện host scheduling; log giữ nguyên. Final106-case serial invocation PASS. Một positive read-scheduling case cũng vượt10ms host watchdog; c3a6560 chỉ áp dụng convention structural-watchdog đã có cho đúng source-order test đó, giữ real setImmediate, authority clock và mọi assertion. Final68read-scheduling+4independent real-watchdog PASS. Isolated bootstrap accepted/lost case PASS;3partitions giữ đủ15bootstrap cases và2partitions giữ đủ22funding cases. Không nới production timeout; full bootstrap-audit suite local40s bị ngắt, không gọi là PASS.

Các log/integrity trong thư mục này ghi đúng scope. Model reports giữ actual generation HEADcca70ce và execution SHA256; harness/document commits sau đó không đổi runtime bytes. Core checks chạy sau final runtime edit;72-case scheduling/watchdog check chạy sau final test-only harness edit. CI mới phải đọc theo actual final PR HEAD, không lấy success9939d52a làm success cho candidate. Local fork/live deployment không được suy từ unit/synthetic PASS.

## 5. Funding/installation/authority hiện tại

Public map SHA256 `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`:9roles,9unique addresses, chain11155111, signerOwner dung0611. Historical offline compatibility/backup evidence giữ nguyên scope, không retest ví thật.

Read-only mới: deployer0.08ETH;8roles còn lại0; latest/pending nonces đều0, khớp profile, không thấy pending nonce drift tại snapshot. Quote175240wei dưới fee cap500000000wei. Deployer đủ public total-budget40572133875000000wei. Không suy nonce0 thành proof chưa từng ký.

Funding recipients A/B/C/D/funding/caller; principal tổng2140903800000000wei; gas248870/row, funding gross cap2887513800000000wei; reserveAfterFunding37684620075000000wei. Không tăng cap hoặc thay allocation. Recipient/outsider không thuộc sáu transfer này.

Authorized metadata-only state inspection: fixed ledger `~/.local/state/dao-budget-simulator/sc10-case-attempts` không tồn tại tại sampled path; active installation descriptor không tồn tại; inactive V3 descriptor còn helper15dc4305. Không đọc private wallets/raw signed payload, không tạo ledger/campaign, không reset/adopt history. Absence không chứng minh không có historical/removed/alternate attempts: **UNKNOWN/HOLD_METADATA_INSPECTED**, không “empty/first-use PASS”. Lazy signer configuration directory theo controller cũng không có; không suy rằng chín keystore ở mọi vị trí đều thiếu.

- `SYNTHETIC_TIMING_PASS`: chỉ selected187.657ms full-grant scenario.
- `MEASURED_TIMING_FEASIBLE`: **NOT ESTABLISHED**; fresh mean sensitivity fails4→6, real comparable path chưa đo.
- `INSTALLATION_VERIFIED`: **NO** cho candidate mới; active descriptor absent, inactive pin cũ.
- `AUTHORITY_NOT_GRANTED`: chỉ scoped read-only đã được cấp. Funding/sign/broadcast/deploy/bootstrap/cutover không được cấp.
- `LIVE_EXECUTION_NOT_VERIFIED`: không transaction thật nào được tạo/gửi.

## 6. Reviewer/operator disposition nhỏ nhất

Review chỉ9939d52a→candidate: clock anchoring/rollback, full-grant accounting, measurement isolation/overlap labels và regressions. Không reopen accepted custody/numerical/source/K2 scope hoặc tự resolve reviewer findings.

Không có lý do hợp lệ để hạ gate từ284.500s xuống282.487s hay reset TTL. Nếu yêu cầu thay model/policy: cần evidence comparable của actual installation, HUMAN/real-KDF metadata và production-equivalent persistence tails trước khi chọn version/bounds mới. Mean-consistent prefix4 cần thêm33.649s trong scenario nêu trên; hoặc giảm thật tương ứng ở critical path. Synthetic max47.393ms/call không đủ làm bound; với các giả định khác cố định,15durable calls phải có selected allowance<756.723ms/call mới đóng arithmetic gap này. Đây là **review proposal**, chưa chọn/triển khai cap/model/TTL/schedule mới.

Fresh per-prefix authority, explicit clean canonical checkpoint và fail-stop/no-resend hiện đã tồn tại; không tạo fresh campaign hoặc tự split0→1 để né policy. Bootstrap five-row proof/role audits, six-signer execution và real deployment manifest vẫn là gates riêng. Khi reviewer/risk/state/installation gate đủ mới được xin authority cho một exact fresh packet; hiện chưa xin spending authority.

Operational continuation, PR/review inventory, backend workflow diff và domain preparation: [PR92 pinned current-readiness](https://github.com/SE2026-21-1/dao-budget-simulator/blob/565f24c3d28394b61007be07922ad6596332bb12/docs/evidence/tv4-continuation-20261209/current-readiness.md).
