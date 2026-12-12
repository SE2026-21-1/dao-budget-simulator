# TV4 — Operational continuation và acceptance gates

Snapshot09/12/2026; metadata/API không atomic. Không thay working tree đang dùng, keystore, retained state, VM/services, workflow pin, timer, runtime config, PostgreSQL, DNS hoặc main. Owner chỉ cấp thêm scoped SC10 read-only trong phiên; backend containment được chọn **HOLD**. Backend đã chạy trước audit, không do TV4 startup trong phiên này.

## GitHub và review

Dev `64477556074863d5122dfe76452fbc1b6ba17849`; main `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`. main…Dev diverged234ahead/6behind; không promote. Dev-push TV4 CI48207926863 SUCCESS. Không có branch protection/rulesets trả về không đồng nghĩa được bypass peer/authority gates.

[Exact HEAD/base/CI/reviewer/thread inventory](github-inventory-before-remediation.md) giữ snapshot trước remediation, không dùng approval9939d52a cho PR88 HEAD mới. PR91 có TV1/TV2 exact-head COMMENT, không APPROVE; hai security threads vẫn OPEN do independent hostile-worker regression verification còn thiếu.

Sau audit, TV4 đã APPROVE publication-only PR81 exact3619fa7f ([6262987108](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81#pullrequestreview-6262987108));59/59 published SHA256 entries được kiểm tra lại, exit0. TV4 APPROVE documentation-only PR89 exacte2cf882d ([6262988385](https://github.com/SE2026-21-1/dao-budget-simulator/pull/89#pullrequestreview-6262988385)) sau đọc actual current document và authenticated metadata. Không merge hoặc thay đổi group scope/selected release.

TV4 không tự approve PR của mình, không resolve findings của reviewer. PR81/89 approvals có commit_id cụ thể và chỉ documentation scope; không merge. Projects API thiếu `read:project`; không tự mở scope token. Các issue20/44/6/7/16 vẫn OPEN; historical acceptance không suy thành selected-release/full-system PASS. PR62/73/What-if và OptionC/D1/D2 là group scope decisions, không tự thu hẹp yêu cầu.

## OpenStack thực tế

Read-only libvirt + SSH selected metadata14:20–25Z:

| Thành phần | Observation |
|---|---|
|Host|7.7GiB RAM;1.1–1.4GiB available;~4.6–4.9GiB swap used;root90%used,~10GiB available|
|Host15:17Z|MemAvailable1448836KiB;SwapFree10979236/16777208KiB;memory PSI avg10/60/300=0 tại sample;I/O PSI some4.25/full3.08 avg10|
|Chrome|18processes;aggregate readablePSS880928KiB (~860MiB);RSS includes shared pages, không dùng RSS làm RAM reclaim guarantee|
|OMP|6processes;readablePSS716915KiB (~700MiB);RSS1109724KiB. Không kill/stop ứng dụng người dùng|
|QEMU|2processes;RSS1817352KiB;PSS không đọc được, không suy allocated RAM thành currently resident private memory|
|Frontend|dao-demo-fe-01/f2a0d14a;RUNNING;1vCPU/512MiB/5GiB;SSH192.168.248.232;nginx/cloudflared active;511MiB swap,0used|
|Backend|dao-demo-01/b9a59903;RUNNING;2vCPU/2GiB/20GiB;SSH192.168.248.217;guest~1444MiB available;no guest swap;root~12GiB available|

Hai VM thực sự đang chạy đồng thời, nhưng không có workload/long-window/OOM acceptance. Chưa đọc kernel OOM history; không ghi “no OOM” khi chưa kiểm chứng. Host docker.sock denied, OpenStack CLI không trong PATH; không đọc credentials để vượt phạm vi. Không resize, prune, xóa swap/volume/archive/profile hoặc kill apps.

Resource options có rollback:

- Giữ static frontend và không local production builds; CI dùng GitHub-hosted runner. Không đổi VM flavor.
- Operator có thể tự đóng workload Chrome đã chọn: tổng PSS khoảng860MiB là upper practical population, không bảo đảm toàn bộ reclaim và không bao gồm lý do giữ MetaMask/browser tabs. Rollback: operator mở lại; tuyệt đối không xóa profile.
- Operator tự kết thúc những OMP sessions không cần: populationPSS khoảng700MiB, không tự stop session khác. Rollback: reopen sessions; không xóa evidence.
- Không dùng page-cache drop làm giải pháp durable. Guest/PostgreSQL workload phải benchmark scoped sau khi có actual deployment; nếu vẫn không đủ thì operator chọn authorized larger host/hardware. Disk chỉ~10GiB: không thêm worktrees/build caches/VM disk; retention theo reviewed policy, không tự prune dữ liệu.

## Backend containment và CD workflow review

Backend hiện **không contained**: Docker/docker.socket/containerd ENABLED+ACTIVE; dao-demo-cd.timer ENABLED+ACTIVE,2min+jitter15s; dao-demo-rpc.service ENABLED+ACTIVE/Restart=on-failure. API, PostgreSQL, named+quick tunnels chạy. Indexer exited0, Anvil exited2/restartCount14 historical; không gọi đây là current restart loop. Tất cả8listed containers policy unless-stopped.

Owner đã chọn HOLD cho đề xuất stop/disable timer/proxy và restart=no đối với hai exited containers. **NOT AUTHORIZED / NOT EXECUTED.** Không hard reboot, stopVM/Docker/API/PG/tunnel, mount disk, resetDB hoặc sửa Anvil state. PostgreSQL/old data giữ nguyên.

Rollback-ready plan chỉ khi được cấp riêng: lưu selected nonsecret unit/drop-in/enablement và container image/restart identities trong protected backup; xác nhận không CD in-flight; disable/stop chỉ CD timer+old proxy; update restart=no chỉ đúng exited Anvil/indexer IDs. Giữ API/PG/tunnels/Docker chạy. Recheck SSH cả2VM, PG/API read-only/frontendHTTPS và RAM/PSI. Rollback chỉ phục hồi đúng recorded enablement/restart policy sau approval; không start Anvil/indexer hay thay source/DB. Full OS-only/Docker/socket containment là scope khác, chưa xin/chưa làm.

Installed backend agent SHA256 `ecc01fd3ac47cf9c193fda402d5f19d627812e2f44cd438cb4bdd23287c605a3`; trusted CI blob `e97ca24b6d91a8898cc7c949a201ea73ca26b237`; Dev CI blob `211ec772c2cec6410bdfebeb89196b228ebef4ae`. Installed Compose SHA256 `75b4d91b58c76a19b3280b5a3918a945d0db23f2b0775618cf03d65eb68e48b7`.

[Exact workflow diff](backend-workflow-review.patch):7insertions/2deletions; bổ sung Sepolia/QA07 smoke tests, API docs test, frontend unit/component tests và sửa mô tả coverage. Không đổi release job/provenance/permissions/checkout/action pin trong delta này. Đây là static impact review, không operator workflow acceptance. Guard hiện đúng: `CD_FAILED: CI workflow changed; operator review required`. Không repin hoặc bypass.

Public scoped health14:23:57Z trả200 nhưng `degraded/indexer lagging`, chain31337/deploymentdao-demo-anvil/H19/K0, lag792937s, lastIndexed/RPCCheckNov30. PostgreSQL up/publication ready không chứng minh fresh indexer. Actual Sepolia manifest/addresses/startblock/five-role serving registration chưa có; không trộn Anvil vào Sepolia, không reset DB, không đổi CORS wildcard. BE02–BE08 historical Dev CI không thay actual deployment acceptance.

## Frontend PR91/92

Installed source6447755, run48207926863/run463/artifact16238857261; archive638656bytes, SHA256 `ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64`. Previous source94100c3/digest192fc13be4774eb0b2dbdf3c41a3aa31fa633e686acc998ee742717e80591be8 retained. Không rollback/deploy trong phiên.

Agent installed SHA256 `6efdecdbfed325b0718e0b1d51798dd8df91a106c7da064efc1a982406a4822b` =PR91parent1c09, **không phải** remediatedc012 agent `d6a0349d4aa325c4a9373402b65a66a7f1e1cd0d091c43f18489655575807295`. Installed protected policy thiếu mandatory approved_run_number/approved_size của candidate. Phải review/install agent+policy migration cùng nhau sau exact-head review/merge/CI và installation authority; không dùng old downloader triển khai release mới. Frontend timer disabled/inactive; token/journal absent qua existence-only check; giữ nguyên.

Local verification đúng c012aa91, clean checkout: `python3 -B -m unittest discover -s deploy/frontend/cd -p 'test_*.py' -v` **30PASS/0FAIL**,12.518s; [raw log](current-frontend-security.txt). Host không có Nginx binary nên không chạy local Nginx suite, không cài thêm hoặc thay VM để vượt thiếu runtime. TV1 đã ghi CI exact-head-associated30agent+6Nginx PASS, nhưng source fixes và author/CI tests không thay missing independent hostile-input/FD-lifecycle evidence. Không tự resolve hai findings.

Actual browser preview trong phiên: Dashboard render được; `globalThis.__DAO_PUBLIC_CONFIG__` đúng `{VITE_DATA_SOURCE:'fixture'}`; banner “Dữ liệu mô phỏng · Giao dịch với dữ liệu mô phỏng bị khóa”; API chưa cấu hình. Đây là fixture visual observation, không live API/chain/wallet acceptance. Không click connect/sign/send. Screenshot `preview-fixture.webp`; tab inspection đã đóng để giảm resource pressure. Human/TV3 acceptance **PENDING**, không tự ký thay.

## Deployment → backend → frontend acceptance matrix

| Gate | State / điều kiện còn thiếu |
|---|---|
|Approved deployment source/artifact schema/constructor/order|Preparation sourcee17 được giữ;5creates GOV/BUD/Treasury/Timelock/Governor;không đổi sangDev. Actual creation receipts/bytecode/addresses chưa có.|
|Funding|Public balance/nonce snapshot đã đọc;timing/state/install/review/authority vẫn gated. Không funding.|
|Bootstrap/manifest|Separate bootstrap timing,6signers/fresh authorities,17operations/final roles/canonicalK2;actual manifest chưa có,không dùng prediction/template làm live manifest.|
|Sepolia runtime|Chain11155111,actualdeployment_name/5addresses/ABIs,startblock,isolated DB scope/migrations/5serving roles và K2 còn cần actual packet.|
|BE/API/indexer|Same-H/hash/revision,raw/projection/recovery/checkpoint,decodeerrors/unknown topics,freshness/CORS/readiness/restart/reorg phải kiểm tra trên actual runtime;hiện staleAnvil không đạt.|
|Frontend live|Actualmanifest+healthyAPI chưa có;không set VITE_DATA_SOURCE=live hoặc contract placeholders. Giữfixture/transactionlock.|
|Recovery|Frontend previous release retained;không suy thành tested rollback lần này. PG/indexer/RPC-outage/reorg/tunnel recovery actualdeployment còn gated.|
|Human/release|TV3/operator visual,clean-clone selected-source,group scope/risk/SHA và demo/governance transactions chưa approved. Không promote main.|

Runtime schema/downstream mapping tiếp tục dùng [existing pinned handoff](https://github.com/SE2026-21-1/dao-budget-simulator/blob/cca70ce59c83874a080185448410d8a6d2411aa8/docs/evidence/pr88-readiness-preparation/DOWNSTREAM.md); không tạo schema/convention thứ hai hoặc fake fallback.

## CI/CD và domain cutover preparation — NOT AUTHORIZED

Public DNS read:

- Apex A75.2.60.5;noAAAA/CNAME;HTTPS200,serverNetlify.
- www CNAMEdao-budget-simulator.netlify.app;A13.215.239.219/52.74.6.109;AAAA2406:da18:b3d:e201::259/::258.
- Preview/API proxiedCloudflare A172.67.161.5/104.21.15.17;NSdina/donovan.ns.cloudflare.com. Proxy hides actual tunnel record target; không đoán tunnelUUID/token.

Pre-cutover: full actual same-manifest acceptance; reviewed agent/policy installed; artifact/source/run/digest/high-water đúng; timer enrollment authority riêng; backend workflow acceptance riêng; TLS/CORS/cache/runtime verified; record exact existing DNS IDs/TTL/proxy state và Netlify config bằng authorized Cloudflare/Netlify access. Public DNS alone không đủ rollback record metadata.

Proposed cutover: operator thêm official apex/www public-hostname ingress tới **existing verified frontend tunnel**, không tạo route từ RFC1918FIP; verify nginx Host/deep-links và Cloudflare TLS trước DNS. Sau specific DNS authorization, đổi apex/www record sang đúng authorized tunnel target, giữ Netlify để rollback. HTML/runtime/release metadata no-store, hashed assets immutable theo reviewed nginx policy; CORS chỉ exact approved origins, không wildcard.

Post-cutover: authoritative DNS/HTTPS/TLS,source+artifact+runtime digests,deep-links/mobile,API same-deployment freshness và browser network/console;không giao dịch thật nếu thiếu authority. Không hứa zero downtime: ước lượng1DNS TTL propagation window sau khi operator xác minh actual TTL; public metadata hiện không xác nhận TTL/route ownership.

Rollback: khôi phục exact saved apex A75.2.60.5 và www CNAMEdao-budget-simulator.netlify.app cùng TTL/proxy state từ approved export, kiểm tra NetlifyTLS/app/API. Không xóaNetlify/tunnel hoặc đổi token. Hiện không có DNS/CD timer/main promotion authorization; mọi cutover bước là preparation, không DEPLOYED/VERIFIED.
