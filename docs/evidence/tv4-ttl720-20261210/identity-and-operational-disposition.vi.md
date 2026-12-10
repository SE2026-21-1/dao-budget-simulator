# SC10 — identity mismatch và operational prerequisites

**Operational TIMING_NO_GO vẫn HOLD; không funding authority.** Diagnostic99739f1 authorization đã sử dụng đúng một lần và fail-stop trước password: KEYSTORE_ADDRESS_MISMATCH, phaseKEYSTORE, childexit1. Không retry. Không đọc lại keystore/config/archive/backup hoặc giữ unlocked signer trong điều tra này.

## Root cause và giới hạn bằng chứng

- Current case `sc10-new-20261205t083534z`, public map raw SHA256 `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`, expected deployer `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`.
- Historical public map raw SHA256 `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`, deployer `0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569`. Normalizerc2735ea historical `docs/examples/sepolia-normalization.expected.json` chứa đúng9historical actors, không phải NEWcase. Hai map không trùng actor nào dù sourcee17/owner/chain giống nhau. Normalization không đổi key/address.
- Current controller, actual worker map path, profile480 và profile720 đều bind map mới; tất cả funding rows gửi từ NEWdeployer. Không có bằng chứng implementation chọn nhầm expected deployer. Guard từ chối đúng một encryptedstore có metadata address khác expected address, chưa chạy KDF/FD3password consumer.
- Nếu operator chọn historical normalized20261203 như mô tả, đó là sai bộ ví. Sanitized failure không chứa actual metadata address hoặc selected private path; không khẳng định đã độc lập đọc/định danh file đó, không suy membership chỉ từ tên thư mục.
- NEW-set provenance độc lập: archived session01a23975, turns41–43 (05/12), HUMAN báo NEW_WALLET_PREPARATION_EXIT=0 và NEW_PUBLIC_MAP_PUBLISHED_OFFLINE_NOT_FUNDED_NOT_AUTHORIZED; explicit custody/exclusive-use của9NEWactors sau đó. Public case-status ghi toolkit01fe9d0, normalizerc2735ea, offlinecompatibilityPASS, bothmaphashes/disjointPASS và backup provenance. Không yêu cầu tạo ví/backup lại.
- Chỉ đọc source `/home/ptdung/dao-sc10-create-new-wallets.sh`, không chạy script: layout NEWcase được tính từ case label; raw và normalized tách biệt; normalizer dùng expected-map.json tạo từ9public addresses mới, không dùng historical example. Correct local normalized/bootstrap/deployer path có thể được operator xác định từ case label trong source, không cần mở backup hoặc tạo thêm keys. Không kiểm tồn tại/quyền/nội dung private path trong lượt này.

## Implementation remediation

PR95 head `66c249c9a6af7cc1b2c907fd47419e7b4f9d1d2c`, normal-pushed, TV1/TV2 exact-head review requested bằng REST API/readback. Runner trước đây hỏi generic “deployer keystore”; nay kiểm raw hashes/profile case/map/owner/source/chain, hiển thị exact public identity và yêu cầu `UNLOCK ONLY <expectedDeployer>` trước local path. Sai historical confirmation từ chối trước selection/config/broker. Child tiếp tục độc lập kiểm toàn bộ address/KDF/private guards. Không thay keystore/map/retained state; không nới validation. Thành công mới kèm public case/map/deployer/helper identity để tránh nhập nhằng measurement.

Final source checks sau edit:7identity/rehearsal methods PASS;11actual parent/broker/FD3/PTY methods PASS, gồm17negative variants trong một method, không cộng trùng. Fullparent fake KDF195.379ms/loader218.992ms, không phải realKDF hay bound. Wrongcase/map/owner/tamperedmap/profile và historical confirmation bị chặn; positive fullparent hidden input/decrypt/disposal/childreaping/no-network/no-sign/no-broadcast vẫn PASS. Synthetic parametersN1024/r8/p1 không chứng nhận format/KDF của realwallet.

## Bốn operational prerequisites — không tự clear HOLD

|Prerequisite|Đã thực hiện|Blocker còn lại|
|Timing|Candidate profileV3/authorityV5/timingpolicyV5/installationV4 TTL720, static-selection separation; HUMAN rehearsal hoàn tất; RPC/store/postgrant measurements tái sử dụng|RealNEWdeployer KDF chưa đo; S/HUMAN observations không là bounds; U và risk margin cần disposition|
|Actual state|Incoming receipt haiSUCCESS/canonical membership/K2 tại observation; historical receipt-null gap đã đóng|Owner lịch sử UNKNOWN; không có retained continuity/first-use proof; fullfresh actor/nonce/code/cap/reserve proof còn thiếu|
|Installation|Actual standalone clean helper66c249c và sourcee17/Node pin; inactive diagnostic validation/publicidentityPASS; inactiveTTL720V4descriptor validation và sharedpubliccorecheckPASS|Peer review/current timingpolicy approval và riêng activation grant chưa có; active descriptor absent; không ghi INSTALLATION_VERIFIED|
|Funding handoff|Exact bindings/caps/reserve/security invariants được giữ; không tạo stale packet|Các prerequisite trên và fresh spending grant chưa đạt; NOT_AUTHORIZED|

Inactive helper66c249c prepared riêng; old99739/helperdd9/15dc cùng descriptors được bảo toàn. Diagnostic descriptor được repin ở scope inactive,99739descriptor archived; không publish active funding descriptor. Public-core probe đầu dùng sai exported name của candidate wrapper (harness failure); corrected probe dùng sharedstart với actual real approved720descriptor, PASS. Không bypass production activation guard hoặc claim fixed-active wrapper đã hoạt động.

## Timing envelope TTL720

Giữ next-sign120s/dispatch30s/correction24s, eight durable API calls, entry400/private300, original expiry/monotonic rollback fail-stop, signed identity/receipt/canonical/K2/nonces/grosscap/reserve/exclusive-use/no-resend. Default production480 chưa đổi.

|Range|Required mean scenario(s)|Required p95 scenario(s)|720 mean slack(s)|720 p95 slack before U(s)|
|---|---:|---:|---:|---:|
|0→2|430.000|485.546|290.000|234.454|
|1→2|430.000|430.000|290.000|290.000|
|2→4|467.666|545.250|252.334|174.750|
|3→4|430.000|445.731|290.000|274.269|
|4→6|513.649|610.657|206.351|109.343|
|5→6|435.154|478.616|284.846|241.384|

Không có6→8 trong6fundingrows. Earlier3prefix là even untouched schedule; starts1/3/5 chỉ sau verified approved partial checkpoint, không tự tạo one-row execution schedule.

Measured fakeHUMAN static selectionS=7.883825s và exact synthetic review27.621405s; không giả định lặp lại hoặc tự cộng S vào slack vì30s aggregate chưa phân bổ component. Existing postgrant3standalonevalidators +1wholechild sensitivity7.872–13.057s, wholechild đã chứa một validator, không cộng lặp. Nếu toàn bộ cost này chưa nằm trong traced path, p95-worst4→6 còn conditional96.286–101.471s trước các phần U khác; đó không phải GO, composite bound hoặc fixed reserve. Giữ full unknown cost ngoài overlap rõ ràng; không dùng observed max làm hard bound.

RPC15s abort/request, bounded independent concurrency≤4, no mutation retry/failover. Receipt300s rồi riêngK2loop300s không là300s total; correlated timeouts/missed inclusion có thể vượt720. Deadline checks sau awaits và trước sign/send giữ fail-stop; authority không được reset và không automatic resume/resend. Store same-device ext4 observed113.678ms max giữ3000ms allowance; fsync/powerloss/tail không được chứng minh bound. Controller/config publication/nonoverlap overhead + selected safety margin U vẫn phải disposition, không giả định0. HUMAN không phản hồi đúng hạn thì stop, không cố bảo đảm completion.

## Phạm vi cần cấp tiếp, không thực hiện bằng quyền cũ

1. Owner xác định existing NEWcase deployer từ provenance/local case label; nếu không có thì scoped custody/recovery investigation, không tạo ví hoặc đọc/decrypt backup tự động.
2. Sau green exactCI/inactivepin và contextual confirmation, nếu operator muốn đo KDF: một fresh exact66c249c unlock-only grant, chỉ NEWdeployer, không retry/sign/network/broadcast; previous99739grant đã tiêu thụ, không tái sử dụng. Không hứa pass hoặc nới guard.
3. Retained historyUNKNOWN không sửa bằng nonce0/empty paths; cần owner disposition về removed/restored/alternate attempts/offline signed identities và quiescence. Nếu không thể xác nhận, reviewer-approved recovery policy/evidence route riêng, không waiver/reset/adopt.
4. Exact policy/helper review, risk disposition rồi riêng activation; vẫn không spending grant. Chỉ sau tất cả gates mới tạo fresh exact funding packet, không ngay bây giờ.
