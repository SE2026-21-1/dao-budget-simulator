# TV4 — continuation sau PR91

## Trạng thái tổng thể

**VERIFIED:** frontend reboot persistence, source/digest, swap/services, responsive fixture/read-only checks. **PUBLISHED:** PR75 finding replies và independent member PR81 COMMENT review. **TESTED:** offline SC10 và30CD agent tests. **IMPLEMENTED/PUSHED:** PR91 security remediation c012aa9 sau TV1 REQUEST_CHANGES tại1c09. **NOT MERGED:** PR91 và các PR khác chưa đủ gate. **BLOCKED:** backend normal boot/full-stack readiness và Sepolia live. Continuation branch này chỉ có evidence/runbook; source fix riêng trên PR91, không thay deployment pin hoặc authority.

PR91 ban đầu giữ HEAD1c09 để không churn review. Sau khi TV1 gửi2blocking findings, source được sửa đúng phạm vi trên PR91 thành `c012aa91567ce818c7689bbfe6f5b958310517ea`, normal-push và request fresh TV1 delta review; không reuse approval/CI cũ. Worktree/branch evidence riêng dựa Dev6447755; không chạm working tree cũ hoặc private runtime stores.

## A. GitHub: exact HEAD, feedback và merge

[Gate matrix và hành động](github-audit.vi.md), [structured snapshot](github-audit.json).

- Dev `64477556074863d5122dfe76452fbc1b6ba17849`, main `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`; fetch các requested PR refs.13PR review/thread datasets đã đọc đủ pagination.
- PR91 nhận TV1 REQUEST_CHANGES trên1c09,2unresolved threads; source remediation c012aa9 đã TESTED/PUSHED, fresh review/CI là gate mới. PR90 reviews0/unresolved0. CLEAN/CI không thay peer approval.
- PR76 có exact approvals nhưng3Netlify check failures, owner no-merge gate; các PR SC10/member khác giữ Draft. **Không PR nào đủ điều kiện merge**; không có actual Dev merge SHA/CI mới để báo.
- PR75: cả3findings F-01/02/03 đã được trả lời bằng source remediation hiện tại a54c7129 và authenticated existing CI35/35PASS. Không sửa lại source đã sửa, không claim historical packet approval hoặc tự resolve/approve. [CI evidence](pr75-remediation-ci.txt).
- Member PR81: formal independent [COMMENT6256153305](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81#pullrequestreview-6256153305) tại3619fa7, historical-publication scope;59/59inventory entries verified. Không prospective approval cho current PR80/88 hoặc spending authority.
- Related issues6/7/16/20/44 không bị đóng bằng fixture/test metadata. Project vẫn thiếu read:project; protection404/rulesets[] không được dùng để bypass review policy. Không OAuth scope change.

## B. Frontend preview sau reboot

https://fe-preview.dao-budget-simulator.xyz

| Identity | Giá trị thực sự |
|---|---|
| Serving source |`64477556074863d5122dfe76452fbc1b6ba17849`|
| Workflow/run/artifact |390525997 /48207926863 /16238857261|
| Artifact ZIP digest |`sha256:ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64`|
| Previous source |`94100c333ca7f0c134ec8e1aff20c920e3f263b2`|
| Runtime |`globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze({"VITE_DATA_SOURCE":"fixture"});`|
| Automation |CD timer disabled/inactive; credential absent; no pending transaction journal|

Fresh authenticated artifact metadata vẫn đúng Dev/run/source/digest và chưa expired, expiry23/12. Không download/deploy lại cùng release; sau xác nhận policy==last-applied pin, manual service start thực sự trả `approved pin already applied; unchanged`, xác minh private tree hashes/consistency bằng installed agent đúng SHA256, không network/token mới. [Post-boot integrity](frontend-post-reboot-integrity.txt), [pin state](frontend-pin-state.json).

[14 HTTPS checks](https-post-reboot.json) PASS sau boot mới: identity, root/index/deep links, runtime, toàn bộ JS/CSS, MIME/cache, missing assets và private paths. Status/MIME/cache/byte hashes khớp source-verified baseline ở PR91. Public HTML có existing Cloudflare analytics injection đã định danh trong baseline; không đổi Cloudflare config hoặc che mismatch bằng sửa page.

### Desktop/mobile và transaction lock

[Browser trace](browser-responsive.json), [desktop1365×768](preview-desktop.png), [mobile390×844](preview-mobile.png), [mobile valid local review](fixture-create-mobile.png).

- Root horizontal overflow0 ở cả hai viewport; thực tế trang danh sách mở được qua mobile nav link.
- Fixture banner và dòng giao dịch mô phỏng bị khóa hiển thị. Form được đi qua **UI thật**: nhập nội dung synthetic + recipient có sẵn trong BE01 fixture, xem local review; nút “Ký và tạo đề xuất” vẫn **disabled**. Không click Connect/sign/submit, không tạo proposal thật hoặc contract/deployment ID giả.
- Browser console/page errors0, failed requests0, HTTP errors0 trong responsive/local-review trace. Origins chỉ preview và static.cloudflareinsights.com; không Anvil8545, backend API domain hoặc IP backend cũ.
- Keyboard-only nav control được actual Tab focus: CSS focus-visible44×44, Space mở aria-expanded, Escape đóng và giữ focus. Pointer attempt ban đầu nhắm control clipped1px nên không accepted; không giả hamburger/pointer PASS. [DOM inspection](mobile-navigation-inspection.json) và source approved-dashboard.css171–172 xác nhận intent.
- Initial probe chờ submit button ở edit step bị timeout vì app có local-review step riêng; đã đi đúng flow thật, không sửa/ép state hoặc reveal hidden controls bằng script để làm PASS.

**HUMAN VISUAL ACCEPTANCE: PENDING / NOT PERFORMED.** Automated responsive/screenshot inspection không phải user chấp nhận thiết kế hoặc real-mobile/MetaMask E2E. Không đánh dấu thay operator/TV3.

## C. Persistence: authority mới và proof thực tế

Operator đã cấp quyền mới `authorize_one_soft_reboot`, không tái dùng quyền recovery cũ. Gửi đúng một Nova **SOFT** action cho frontend f2a0d14a, HTTP202; không hard reboot/resize hoặc backend start.

| Trước | Sau |
|---|---|
|Boot25b08aec-4abc-4b6b-918f-98ee3cbedf27|Boot546b3cdb-e683-49ed-9303-189cb0417041|
|Current/previous healthy, lock rảnh, journal absent|Hai release/pin và high-water giữ nguyên|
|Nginx/cloudflared active/enabled|Tự active sau boot, nginx-t PASS, public HTTPS PASS|
|Swapfile536870912bytes, một fstab entry, swappiness20|Swap active usable536866816bytes (trừ header4KiB), used0; swappiness20 tự áp dụng|
|CD timer disabled, token absent|Vẫn disabled/inactive và absent|

[Preflight](frontend-preflight.txt), [post-boot log](frontend-post-reboot.txt), [structured proof](persistence.json). Guest sau reboot:454MiB RAM/272MiB available, disk1,898,577,920bytes free, failed units0, OOM hiện boot0. Hai security timers vẫn enabled, update02:47UTC/upgrade03:07UTC; deployed ExecStart wrappers giữ cùng `/opt/dao-frontend/.lock`, không vô hiệu hóa cập nhật bảo mật. Không chạy actual package upgrade đồng thời chỉ để thử lock.

## D. Hai VM và backend readiness

[Full resource/containment gate](backend-readiness.vi.md), [Nova facts](nova-capacity.jsonl), [privilege gate](host-privilege-gate.txt).

Host sample cuối:1.3GiB MemAvailable, swap7.2GiB used/8.8GiB free, disk9,497,886,720bytes free; ba intervals swap-out0, swap-in4/12/40KiB/s. Nova free RAM4761MiB/free disk72GiB là scheduler/accounting view, không thay physical headroom. Backend flavor2048MiB; không chứng nhận full-stack concurrency từ trạng thái chỉ frontend hoạt động.

Backend `dao-demo-01`/instance-0000000c vẫn SHUTOFF. Source Compose có `restart: unless-stopped` cho Anvil/DB/API/indexer/tunnel và CD timer OnBoot2min; actual guest autostart state chưa đọc được khi VM tắt. Boot dockerd có thể chạm broken Anvil state **trước/ngoài** CD guard. Host sudo read-only inventory bị từ chối vì cần password; không tìm cách vượt quyền, boot/rescue hoặc mount original disk để lấy thông tin.

**Backend startup authorization: NOT REQUESTED / NOT AUTHORIZED vì safe preflight chưa pass.** Cần scoped privileged offline inventory/containment proof rồi resource budget và permission riêng cho OS-only maintenance boot; không xin blanket normal boot. User frontend reboot authorization không bao gồm backend, Docker/app hoặc live Sepolia. API HEAD riêng của operator vẫn530; đó không phải request ngầm từ frontend.

## E. SC10 Sepolia: offline thực thi, live HOLD

[Ma trận đầy đủ và remaining-path formula](sc10-audit.vi.md), [raw commands/results](sc10-offline-validation.txt), [public gates/reviews](sc10-public-gates.json).

- Helper PR88 `9939d52a769cbd912557655a1676e1c8dfe18573`: TV1 exact-head APPROVE, TV2 mới delta chỉ tới b90853f3. PR80 current732d có tree bằng reviewed PR83 nhưng approvals e844 không tự thành exact-head review.
- Contract deployment source vẫn `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; không dùng app/CD/docs SHA thay pin này.
- Current V4/480 remaining-path code và candidate profile đã chuẩn bị; không còn lấy historical pinned300/target480 contradiction làm current runtime failure. Owner timing/model/partial-HOLD-risk acceptance còn riêng; model không bảo đảm HUMAN/KDF/RPC/inclusion/reorg hoặc hoàn thành mọi attempt.
- **Funding TIMING_NO_GO / actual UNKNOWN_NOT_READ_HOLD.** Historical packet windows03/04Dec đã hết, không reuse/extend/reset. Incoming0.08ETH là observation06Dec, không current balance. Wallet/custody accepted HUMAN facts không bị yêu cầu làm lại, nhưng không phải private readiness vừa kiểm. Không mở actual private/runtime stores hoặc tạo fresh authority.
- Final-SHA inactive installation/applicability9939 chưa chứng minh; public profile validation **không** là operational install/check, cutover hoặc GO.
- Actual five-contract manifest/receipts/final roles, registered same-H backend/API/browser readiness vẫn thiếu. Không fund/sign/broadcast/deploy/bootstrap, không seed Anvil fallback.

Offline invocations mới, riêng biệt, không cộng populations: profile/bindings11PASS; selected remaining-path19PASS; exactPR80 selected prejournal15PASS; actual public CLI PROFILE_VALID_NOT_AUTHORITY; handoff inventory11/11OK. Node24.15.0/ethers6.17.0 từ existing cache/dependencies, không npm install/build hoặc known-slow/full campaign. First checksum invocation sai cwd được giữ và corrected; không biến thất bại thành PASS.

## F. PR91/CD và pin mới

PR91 **REQUEST_CHANGES** ở parent1c09; candidate c012aa9 đã bind root promotion vào protected six-field approval và đóng inherited FDs trước UID drop.30/30 agent tests, policy/legacy fail-closed, Bash/systemd PASS; [scope và raw tests](https://github.com/SE2026-21-1/dao-budget-simulator/blob/c012aa91567ce818c7689bbfe6f5b958310517ea/docs/evidence/frontend-openstack-20261209/security-remediation.md). Fresh review/CI tracked trên PR91, không tự resolve hoặc claim APPROVED. Installed agent/policy vẫn baseline, timerdisabled/tokenabsent; không chạy downloader mới để vượt pending review. Không actual Dev merge nên **không pin giả/PR artifact**, không đổi protected VM policy/trusted workflow/high-water. Backend guard e97ca24 khác current CI211ec77 giữ fail-closed. Sau đủ gates mới quan sát actual Dev merge CI/publish rồi prepare verified pin và permission tương ứng.

[Parent TV1 review](pr91-tv1-parent-review.json), [parent threads](pr91-parent-review-threads.json), [remediation state](pr91-remediation-state.json), [30-case raw local log](pr91-security-tests.txt). Historical `github-audit.json`/SC10 snapshots predate newly arrived PR91 review and remain attributed snapshots, not current zero-thread claims. This final README/matrix and remediation record supersede PR91 row from that earlier capture. [Final host resource sample](host-final-sample.json) records measured capacity, not a backend startup grant.

## G. Delivery, authority và operator handoff

- **IMPLEMENTED/PUSHED:** PR91 c012aa9 sửa TV1-91-01/02; PR75 remediation đã tồn tại, chỉ bổ sung replies/evidence. **TESTED/VERIFIED:**30agent tests + persistence/browser/HTTPS/integrity + offline SC10. **REVIEWED:** TV1 REQUEST_CHANGES parentPR91; PR81 publication COMMENT scoped, không APPROVED. **MERGED:** none. **DEPLOYED:** release cũ giữ nguyên; source fix c012aa9 NOT DEPLOYED. **BLOCKED:** fresh peer review, safe backend startup, actual-state/final-SHA install/model gates và live authority. **NOT AUTHORIZED:** hard reboot/resize, host swap/partition/volume changes, normal backend/app start, funding/sign/broadcast/contracts/bootstrap/main/DNS/Netlify/tunnel changes.
- New evidence commit/normal push/PR chỉ publish packet này; đây không là approval của PR91/SC10 hoặc app cutover. Existing project board scope thiếu; không yêu cầu gửi secrets qua chat.
- Operator cần quyết định human visual acceptance độc lập; TV1/TV2/TV3 xử lý review đúng scope. Backend cần privileged read-only offline inventory và containment authorization trước startup request. SC10 actual inspection/inactive final-SHA install/model-risk/cutover/live-stage grants tách riêng, không gộp bằng approval evidence hoặc fixture PASS.
- Frontend rollback tool/previous release vẫn có như PR91 runbook; không cần rollback app khỏe mạnh hoặc reboot thêm để hoàn tất audit này.
