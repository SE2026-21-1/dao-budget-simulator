# TV4 — Checklist kiểm thử bảo mật và vận hành

> **Hiện hành 26/12/2026.** QA01–QA10 đã có bằng chứng kỹ thuật; hệ thống đang chạy trên Sepolia.
> [Ma trận 49 yêu cầu](test-plan.md#nghiệm-thu-hiện-hành--26122026) · [báo cáo và vận hành](report/tv4-qa-devops.md) · [clone sạch](evidence/qa10-clean-clone-20261226/README.md).

| Việc | Trạng thái | Còn lại |
|---|---|---|
| QA01 CI và môi trường | Đạt | — |
| QA02 Deploy, seed, manifest | Đạt, cả Sepolia | — |
| QA03 Audit quyền | Đạt, kiểm lại sau demo | — |
| QA04 Ma trận 49 yêu cầu | Đủ 49/49 | Nhóm xác nhận |
| QA05 Kịch bản tấn công | Đạt; 10 ca N/A có lý do | Nhóm xác nhận |
| QA06 Bất biến | Đạt, 100 × 50 | — |
| QA07 E2E và rebuild | Đạt | — |
| QA08 Chất lượng và testnet | Đạt | — |
| QA09 Tài liệu | Đạt | Review PR |
| QA10 Clone sạch | 28/28 trên máy ảo GitHub mới | Chạy lại trên SHA phát hành; diễn tập nhóm |

> Các mục ghi 09/12 trở về trước là lịch sử:

> **Hiện hành 09/12/2026:** Dev **`970ef0e845c711487c26a76ced88f8f3eaa8c52b`**, sau PR78 giữ PR69/70. Source tích hợp không tự là release pin.
> [Tổng kết QA01–QA10 và CI hiện tại](tv4-work-summary.md#bàn-giao-hiện-hành--dev970ef-sau-pr78); [canonical report/demo](report/tv4-qa-devops.md); [evidence lịch sử đã nhận](evidence/tv4-followup-20261129/acceptance.md).
> #19/#40/#41/#42/#43 completed; #6/#7/#16 partial; #20 actual deployment và #44 group release giữ gate riêng.
> **Option C chưa có xác nhận quyết định nhóm**; không claim hoàn thành toàn bộ hoặc tạo actual manifest giả.

Nguồn yêu cầu: [đặc tả nhóm trên Dev](https://github.com/SE2026-21-1/dao-budget-simulator/blob/Dev/docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), mục 7–10.
TV4 chịu trách nhiệm chính về invariant/attack/E2E, deploy/seed/demo,
CI, check-roles và tổng hợp evidence. Mỗi thành viên vẫn viết test/tài liệu phần mình.
TV1 review deployment; TV4 review logic chi tiền của TV1. Mỗi PR cần người khác review.

## Checklist phát hành frontend OpenStack

[ADR và hướng dẫn](cicd.md) · [runbook](../deploy/frontend/README.md) · [test plan](test-plan.md#9-nghiệm-thu-frontend-openstack).
Check hosting cũ **SUPERSEDED** theo ADR; checklist này không thay nghiệm thu lịch sử.

Hoàn thành 25–26/12/2026, bằng chứng ở [release 26/12](evidence/release-20261226/README.md):

- [x] Source, CI, artifact và checksum đúng SHA: giao diện `544f02dc` (run 821), backend `6fcfc19e`.
- [x] VM, Nginx, tunnel, route đã kiểm; có `previous` và backup để phục hồi. Rollback kiểm bằng test tự động, chưa tập trên hệ thống đang chạy.
- [x] Trang chính và bản xem trước đạt: SHA, runtime, SPA, asset, cache, header, HTTPS.
- [x] API, CORS, health, manifest, chain, deployment và năm địa chỉ khớp.
- [x] Trang chính đã chuyển sang `dao-demo-fe-01`; kiểm trình duyệt sau khi chuyển.
- [ ] Owner tự gỡ tích hợp Netlify cũ trên GitHub và dịch vụ đó. Không còn traffic dùng Netlify.

## Checklist bàn giao ngày 09/12 — Dev970ef (lịch sử)

Checkbox xác nhận delivery/evidence trong phạm vi ghi rõ, không biến QA task có
phần còn thiếu thành Done. Các checklist ngày cũ bên dưới chỉ là lịch sử.

### Đã có bằng chứng / tài liệu bàn giao

- [x] QA01 — Dựng môi trường chung và CI: contracts/ABI/backend/PostgreSQL/frontend Vitest/container/Compose,
  toolchain và artifacts theo SHA; [kiến trúc và verify-only release](cicd.md).
  Actual push [47545107188](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47545107188)
  trên970ef: frontend834PASS/1opt-in-liveSKIP, lint8warnings/0errors/buildPASS,
  Foundry182PASS/ABI2PASS; BE02 103 và21 là hai invocation riêng, không tổng hợp chồng lặp.
- [x] QA02 — Viết deploy seed và manifest; QA03 — Kiểm tra role và review contract: local manifest, final-role audit và scoped security
  review; [submission identity/receipt safety](evidence/tv4-20261124-submission-identity.md).
  Local evidence không phải deployment testnet.
- [x] QA04 — Lập test matrix và dữ liệu nghiệm thu: [FR/BR/NFR→TC/INV matrix và disposition](test-plan.md).
  QA05 — Viết kịch bản tấn công tái hiện được; QA06 — Viết stateful invariant tests:
  attack/regression và bounded invariant evidence có oracle, actors/reset,
  receipt/state/balances. Giữ partial #6/#7/#16 và Ready(single) N/A đúng scope.
- [x] QA07 — Nghiệm thu E2E và dựng lại dữ liệu: accepted same-H pipeline/rebuild/reorg/receiver/extension scopes
  #19/#40/#41/#42; [runbook](qa07-e2e.md) và [evidence index](evidence/tv4-followup-20261129/acceptance.md).
  Không mở lại accepted campaigns; adapter không đổi thành MetaMask, H58 không đổi thành publicationH52.
- [x] QA08 — Kiểm tra chất lượng và triển khai testnet: accepted local quality/browser/performance
  và preparation scopes. #20 đã nhận public map/profile, allocation/reserve/incoming
  accounting, backup/custody/exclusive-use, TTL480/FUNDING2/2/2; không yêu cầu lại.
- [x] PR78: TV3 exact-head APPROVE
  [6203455510](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#pullrequestreview-6203455510),
  F78-TV3-01 resolved và human owner visual acceptance; không bịa chi tiết visual.
- [x] QA09 — Tổng hợp GitHub evidence và tài liệu; QA10 — Chốt bản nộp và diễn tập bảo vệ: [report/phương pháp](report/tv4-qa-devops.md#phương-pháp-và-evidence-đã-nhận),
  [demo/video checklist](report/tv4-qa-devops.md#demovideo-checklist--planned-không-phải-đã-quay),
  [tổng kết đóng góp và defense handoff](tv4-work-summary.md#bàn-giao-hiện-hành--dev970ef-sau-pr78).
  Đây là handoff tài liệu, không phải final slides/rehearsal/video đã được nhóm nhận.

Tên task theo [phân công TV4, mục1](TV4_Cong_viec_Testing_Deployment.md#1-danh-sách-đầu-việc);
checkbox delivery không thay các tiêu chí hoàn thành của task.

### Chưa có nghiệm thu tương ứng

- [ ] #6/#7/#16: disposition chính xác cho remaining case/channel/changed consumers;
  clone sạch trên máy thành viên khác nếu tiêu chí còn yêu cầu. Không thay bằng current CI
  hoặc rerun trọn campaign lịch sử.
- [ ] #20 technical new delta peer acceptance và model/timing/HOLD risk:
  theo [issue20 hiện hành](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20),
  không mở lại public preparation đã accepted.
- [ ] #20 actual state **UNKNOWN_NOT_READ_HOLD**: cần user quyết định disposition
  được ủy quyền riêng; không tự đọc private state hoặc yêu cầu lệnh/dữ liệu riêng tư.
- [ ] #20 installation/cutover và live funding/bootstrap/actual manifest/roles/receipts,
  Executed+Defeated/sameH. Public profile, local warp và CI không đạt actual deployment gate.
- [ ] Nhóm #44/PR52: quyết định source/scope (What-if nếu selected) và Option C nếu
  thực sự chọn, full SHA, actual manifest/checksums/current reviews/checks và release signoff.
  Không tự promote main/tag/release; GHCR publish không phải group acceptance.
- [ ] QA09–QA10/nhóm: final report/presentation/slides, demo/rehearsal/video/defense
  gắn selected source và provenance; phân biệt planned/historical/observed.
- [ ] Public downstream release packet như [TV2 readiness](evidence/tv2-followup-20261202/RELEASE_READINESS.md):
  selected source/scope/actual manifest/owners/final deliverables cùng quyết định nhóm.
  Gap này đã được ghi nhận; chưa phát hiện yêu cầu thêm tool/file công khai riêng.

Server rollout/SSH #56 vẫn ngoài scope. Không đọc private state, chạy lại accepted
campaign, hoặc dùng tài liệu/checklist để ký thay peer/user/nhóm.

## Phạm vi ngày 27/11/2026 — lịch sử

- Hạ tầng server đã rút khỏi phạm vi theo [issue #56](https://github.com/SE2026-21-1/dao-budget-simulator/issues/56),
  đóng ngày 23/11/2026. Không có yêu cầu cấp VM hay triển khai lại server.
- CI giữ GHCR/Compose và workflow chỉ xác minh release.
- Extension #19/#41, Sepolia #20 và release #44 được xét độc lập theo bằng chứng.
- Các trạng thái lịch sử bên dưới chỉ đúng tại ngày và source đã ghi.

## Kết luận ngày 27/11/2026 — lịch sử, không phải blocker hiện hành

- [x] [Review bytes #19 mới](evidence/2026-11-27-issue19-review.md): evidence
  `887c5ecafd79feaf64956b8e05e9d16576404d84`, product `4cba99a0ecb54a9ad8fc29ec5c08419e61e80c44`;
  7/7 payload checksums, B-active/draft/lỗi sau Submit đã xem trực tiếp.
  **Scoped visual/preflight accepted; no-send chỉ inference; full issue pending.**
  Version13.58.0 do producer khai báo chỉ lượt mới; không sửa UNKNOWN/MISSING của H26.
- [ ] TV3 bổ sung provider-boundary trace/extension identity nếu cần chốt zero-send;
  TV2 phân loại proposals503 bằng raw request/body/log tối thiểu, không rerun governance/provenance đã đạt.
- [x] [Merge audit + resolution diff PR60/61](evidence/2026-11-27-pr60-pr61-integration.md):
  cả hai conflict với Dev `d63842ae50dc9a29a42529ce7cd08ca7c569759e` tại `indexer/abi-registry.ts`;
  giữ ancillary ABI + frozen topic index. Patch chỉ để review, chưa áp vào branch.
- [x] [PR62 TV4 review](evidence/2026-11-27-pr62-tv4-review.md): exact source
  `d4a0fb563e66be951760167a6f62b246821dc17c`, 144 narrow tests PASS;
  chưa thấy defect có reproduction. Live RPC/archive/finality SKIP, không approval.
- [x] [#42 API-only H22 đã nghiệm thu](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42#issuecomment-7235592526);
  thay thế [readiness ban đầu](evidence/2026-11-27-receiver-readiness.md), không phải PASS release mới.
- [ ] #20 giữ owner-approved SHA/map/custodians/signing/gas/authorization BLOCKED;
  #44 chưa release/demo-ready. #18/#36/BE06/bounded invariants và approvals đúng scope giữ nguyên.
  [Báo cáo chung](evidence/2026-11-27-tv4-acceptance.md), [bản nháp chưa đăng](evidence/2026-11-27-handoff-drafts.md).

## Kết luận 26/11/2026 — lịch sử, phần thiếu #19 được cập nhật ở trên

- [x] [Nghiệm thu cập nhật, baseline và giới hạn](evidence/tv4-20261126-acceptance.md).
  PR60 baseline `b92bef5409d6478de97efbc8209241620967d18a`; không nhập Dev mới
  `3d0f6ca3f971ae6861b1a18160329bdfabe7ab8e` chứa hạ tầng ngoài scope #56.
- [x] [TV3 review6055560601](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6055560601):
  snapshot-pinning P2 resolved tại b92bef5; **COMMENT**, không approval toàn PR.
  23 regression/real-worker interleaving là kết quả nguồn bbe6fa4 đã có, không rerun hôm nay.
- [x] [#19 provenance bổ sung đã kiểm bytes](evidence/2026-11-26-issue19-provenance-review.md):
  đạt liên kết run/source/manifest/handoff; full documentary vẫn PARTIAL.
- [ ] TV3: ảnh/clip B-active sau Submit và exact MetaMask version H26 còn thiếu;
  nếu không còn lịch sử, chỉ draft/account-switch/no-send run mới, không toàn governance.
- [ ] [#40 đã chọn B](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7184789349):
  lượt receiver lifecycle hẹp mới, không mở lại BE09 offline đã nhận.
- [ ] [#42 receiver readiness](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42#issuecomment-7184789885):
  TV2 chỉ receiver/cách chuẩn bị không redeploy; TV3 chỉ API restart sau khi đủ điều kiện.
  [Checklist PID/HTTP/pinning/digest](indexer.md#api-only-restart); không restart worker/PG.

- [x] [Native bottleneck fix và raw proof mới](evidence/be08-native-performance-20261124/report.md):
  PR61 `a672fd229ed4ec1912fe11141d307fd0b1b9abaa` → PR60 `7141d731c10d1e64c81cc1736d21ba8dac16e2ea`;
  topic index + batch publication, không bỏ replay/validation, không đổi30s/10clients/100+1000.
  Local native PR61 sourcea672fd2:13suites PASS,9850HTTP/0lỗi,20/20freshness,
  load max16.161,502ms. PR60 source7141d73 CI45403269468 SUCCESS, publish SKIP.
  PR61 clock follow-up`cba8b6c` port đúng fix96e4601 từ PR60, không relax assertions.
  Native PR60 source7141d73 cũng13suites/20freshness PASS,9830HTTP/0lỗi,
  load max16.082,377ms; PR61 final code-headcba8b6c CI45403578782 SUCCESS.
  Các native FAIL bên dưới giữ source cũ; không phải kết luận của fix performance mới.
- [x] TV2 late-fifth-attempt BE08: fix PR61 `72d08940d63b99ec4d8e4d49f463251d7a0c714c`
  chuyển đúng ba file sang PR60 `375149a5d7e622bce7ad19b3eae39c9cb09536f1`;
 18/18 BE08 ở cả hai nhánh,51/51 security+release/operations trên PR60.
  Chốt trace sau worker close + bounded handler drain; không đổi retry/backoff.
  [Report/log trước–sau và CI](evidence/be08-late-trace-20261124/report.md):
  PR61 CI45392235901 BE08 PASS; local native PR61 **FAIL** tại normal-load
  publication30s trước outage, không đổi timeout hay gọi CI thành local PASS.
- [x] [Hai JSON worker/SQL H52 và provenance](evidence/tv4-20261124-h52/provenance.md)
  trích nguyên bytes,161manifest hashes khớp; đã bàn giao [#41](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7131321571).
  [TV2 worker/SQL PASS7155488965](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7155488965)
  và [TV4 local pipeline ACCEPTED7155604461](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7155604461);
  không còn chờ worker/SQL. #41 vẫn Blocked vì documentary #19 và lifecycle #40.
- [x] [Đồng bộ PR60 với Dev896f93e](evidence/tv4-20261124-pr60-dev-sync.md):
  giải năm conflict theo nội dung, giữ verify-only/GHCR/Compose, không phục hồi server.
  Local7release/migration-manifest,44deployment,14BE08 và BE07native10phases PASS;
  các kết quả bên dưới giữ source/date cũ. Exact merge-head CI và peer review riêng.
- [x] Tái hiện submission-identity Medium trước sửa; fix `033e63d3d70408ee87563e8dc809f67fbde67c72`
  lưu keccak signed bytes trước broadcast, reject response sai/mất, không resend.
- [x] 44bootstrap/provenance/Sepolia (28Sepolia),14BE08,4release và127frontend PASS;
  1live test frontend SKIP. Typecheck/build/lint exit0, warnings giữ nguyên.
- [x] [Ma trận delta, source fingerprints và giới hạn](evidence/tv4-20261124-submission-identity.md);
  [demo/failure plan](qa07-e2e.md#diễn-tập-integration--release--2411) đã cập nhật.
- [x] [TV1 approve b186844](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6037012460)
  chỉ signing/receipt/journal/role-audit; nguồn/tests đó không đổi bởi BE08.
- [x] TV2 BE08 APPROVED: PR60 `0a5cc5cfda29a92df4ab4498e1cd72cd57023088`
  [6053195381](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6053195381);
  PR61 `cba8b6c9eda65959d82250441b8eed131a1a5044`
  [6053196499](https://github.com/SE2026-21-1/dao-budget-simulator/pull/61#pullrequestreview-6053196499).
  Không tự dismiss/resolve/approve hoặc merge; CI head mới theo PR, #20/#44 vẫn Blocked.
- [x] Project#1 qua browser `/dung0611`:4items×2fields (#6/#7/#20/#44),
  đã reload kiểm; giữ In review/Blocked, không Done; Project#2 không đổi.
  API thiếu scope không còn chặn kênh browser. #56 retired, #18/#36 không mở lại.
  BE07 clock fix96e4601: native10phases PASS; pushCI success, PR gate vẫn riêng.

## Kết luận theo bằng chứng — 23/11/2026

Nguồn quyết định: [báo cáo TV4 theo SHA/evidence](evidence/tv4-20261123-acceptance.md);
Trạng thái23/11 dưới đây được giữ nguyên theo ngày; pending reviews/worker-SQL/account-switch
đã được thay thế bởi kết luận26/11 ở trên, không dùng như blocker hiện hành.
các checkbox/nhận định trước đây bên dưới giữ nguyên phạm vi lịch sử.

- [x] #60 giữ TC10 và exact three-file BE08 #61 tại5c89997;14BE08/40integration/
  typecheck/build/4release PASS; native release gate PASS, cluster đã cleanup.
- [x] Tự kiểm đúng Dev6766e5e artifact và corrected exact-push CI5c89997.
  #18 backend TC11/TC12/NFR02–04 đã nghiệm thu/đóng, không chờ MetaMask/testnet.
- [x] Fresh Dev6766e5e QA07 adapter full same-proposal/revert/retry/Hhash,
  actual503/409, confirmed-not-indexed/loading/retry và cleanup PASS.
- [x] #36 keyboard-only form/review/back/skip/nav focus1366/390;10live renders
  trên năm views, actual API200, no horizontal overflow/browserErrors.
- [x] `api.live.test.ts` với đủ env trên approved source:1PASS/0fail/0skip,
  sáu endpoint pinned H/hash/revision, không lấy frontend CI skip làm live PASS.
- [x] #36 đã đóng đúng scope browser/live UI; không thay #19/#41/TC13 toàn bộ.
- [x] TV1 Medium receipt-binding: initial/final hash, block/index/membership và
  funding0descendants regression đã sửa;21synthetic/14BE08/typecheck/build exit0.
  Request-changes chưa tự dismiss, chưa có quyền Sepolia broadcast.
- [x] #19 actual official-unpacked MetaMask wrong-network, popup-signature refusal,
  receipt0 insufficient-budget/retry1 và full same-proposal lifecycle local đã chạy.
  Hai actor sau driver reset; không user/Web Store/mobile-extension/testnet acceptance.
- [x] #19 consolidated ZIP/ảnh lịch sử đã được TV4 kiểm bytes và review đúng source.
- [x] Kiểm bytes ZIP mới #40/#42; BE06 manifest/exports/compare accepted đúng source
  lịch sử,4exit0 không được gọi independently verified từ logs thiếu exitcode.
- [x] Remote Sepolia common helpers tái tạo file-only không ancestry cá nhân;
 13local tests/read-only probe PASS,0broadcast.
- [x] Giữ10 Ready(single) N/A và bounded invariant đã chốt, không ép thành PASS.
- [ ] TV2 re-review BE08/delivery candidate; TV3 review harness/extension workflow;
  TV1 review newly recreated remote helpers, không lấy old contract approval thay.
- [ ] #40 final receiver PID/port/Windows outputs và #42 API restart máy TV3.
- [ ] #19 hoàn tất account-switch site A→B/no-stale-send; #41 TV2 review raw
  receipt/worker/SQL/API/UI H52 mới và TV3 đối chiếu scope. Không thay bằng adapter.
- [ ] #20 owner-approved SHA/map/custodians/gas/broadcast, manifest/roles và
  Executed/Defeated bằng thời gian thật.
- [ ] #7/#44 full submission/demo gates; chưa promote Dev→main/tag/release.


## Trạng thái tích hợp — 21/11/2026

- PR #59 đã merge vào `Dev` tại `3a1221d`; PR #58 đã merge tại
  `6766e5ee2d8c466542687cbeb09677c4d11e5463`. PR #58 được TV1/TV2 approve
  đúng head, review threads đã resolve; merge chỉ qua GitHub, không push trực tiếp.
- Post-merge TV4 CI tại [run 44922740231](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44922740231):
  10 jobs thành công; publish job được skip theo điều kiện release. [Foundry fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44922740366)
  thành công trên cùng SHA.
- PR #60 có local integration **40/40 PASS** và CI trên head
  `9d1d05f305bd5ed51c8bbdc670523a9eb1dbac45` đã PASS trong [run PR](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44924767566)
  và [run push](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44924760670);
  publish job skip theo release condition. Chưa có peer review/approval từ reviewer
  được yêu cầu; không merge hoặc tự approve. #7/#16 tiếp tục OPEN/PARTIAL.
- BE08 push workflow [44929254569](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44929254569)
  reported a `rpc_outage` test-oracle failure on `826657a`; the PR-event run
  [44929259785](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44929259785)
  passed at the same SHA. The artifact shows valid interleaving from the
  projection's bounded four-reader fan-out, not reuse of a completed RPC ID.
  Grouping retries by ID and the interleaving regression pass locally
  (`npm run test:be08`, **11/11**); push and PR CI both pass on fix commit
  `e7eb2bae638b45b9eeec532adf0b431871c6d02c` ([PR run 44931330317](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44931330317),
  [push run 44931324667](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44931324667));
  release publication skipped by condition. TC11 remains open.
- QA01 #6, QA04 #7 và QA05 #16 vẫn OPEN/PARTIAL; CI và test hiện có không thay
  các acceptance còn thiếu. QA02 #14, QA03 #15, QA06 #17, BE05 #37, QA11 #45
  và IPC #47 đã CLOSED.
- QA07–QA10, release #44 vẫn phụ thuộc môi trường nhận, ví extension, signer được
  ủy quyền hoặc người phụ trách nhóm.
- Không tích hợp PR #21 hoặc nhánh personal/individual. Các mục dưới đây giữ
  nguyên phạm vi/history, không tự nâng fixture/CI thành nghiệm thu live.

## Trạng thái sau xử lý review — 20/11/2026

Ghi nhận lịch sử: đã sửa và kiểm chứng các finding source của PR #57/#58/#59;
xem [kết quả theo SHA và giới hạn](tv4-work-summary.md#xử-lý-review-kỹ-thuật--20112026).
Các mục này không phải trạng thái của bản tích hợp mới.

- Source fixes: legacy whole-prefix recovery, SC06 versioned provenance/quorum,
  disk-capacity guard và forced OCI fallback; thêm recovery-error lease,
  token-receipt outcome và rollback-history regressions.
- Giữ PR **In review**, không tự approve/merge hoặc đóng issue nghiệm thu
  tích hợp từ source/CI riêng. Không gửi request nhờ thành viên khác trong lượt này.
- Extension #19/#41, testnet #20 và release #44 được giữ **Blocked**
  khi chưa có quyền/tài nguyên/signer/evidence thực tế. Receiver #36/#40/#42
  không được thay bằng production preview fixture trên máy nguồn.


## Nền tảng hiện có

- [x] Pin Foundry 1.8.5, compiler và dependency qua submodule/lockfile.
- [x] Có test tương thích calldata/event ABI và fixture SC01 tổng hợp.
- [x] Có lệnh `bash scripts/ci.sh` dùng chung giữa local và CI.
- [x] Có workflow build, format, test và kiểm tra fixture; lưu log/commit.
- [x] Foundry CI baseline thành công tại commit `0344fdb`: [run 39454309744](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39454309744). Đây chưa phải bằng chứng job BE01 mới.
- [ ] Chạy lại từ clone sạch trên máy thành viên khác.

Các mục đã đánh dấu là thành phần đã được thiết lập, không phải bằng chứng
nghiệm thu toàn hệ thống. Fixture SC01 không phải receipt on-chain.
Đã tích hợp GOV/BUD/Treasury/BudgetGovernor, BE02 và frontend TV3 `47f91d5` vào working tree TV4. TimelockController OZ5.4.0 thật đã dùng cho deploy/seed/check-roles/smoke local; ngày 22/10 có governance→PostgreSQL raw acceptance. Projection/API, reorg/rebuild nghiệp vụ và UI wallet thật vẫn thiếu; SC05/testnet chưa peer nghiệm thu.

## Bổ sung TV4 ngày 22/10/2026

- [x] Nhập frontend từ `47f91d50b7a9104c027dbf05e7a862ddb69d31d0`, không tự nhận phần UI nguồn là của TV4. Dùng fixture BE01 canonical, bỏ JSON copy/template dead assets; sửa loading theo request và mobile amount wrapping, thêm skip-link.
- [x] Node24.15.0: frontend lint không warning/error; `tsc -b && vite build` đạt. Workflow có job frontend và artifacts, contracts chuyển sang smoke PostgreSQL thật; **chưa push/chạy workflow mới trên GitHub**.
- [x] [11 scenario browser thật](evidence/tv4-20261022/frontend-browser.json): 20/20/5, exact ID/filter/empty/detail precision, loading/error/retry, production không bật injection, not-found và form disabled; bốn màn hình 390px/1366px không tràn ngang, Tab/Enter/skip-link/native select.
- [x] [Raw governance PostgreSQL](evidence/tv4-20261022/governance-storage.json): canonical H109,108 headers/61 raw/45 decoded/16 unknown/0 decode error, SQL raw/payload/RPC/header đúng reader; ledger13.000in/out và supply/balances khớp chain cùng H.
- [x] SQL trigger lỗi ở header thứ hai trong batch mới: rollback toàn batch, prior batches giữ nguyên. CLI finite-range tiếp nối, scanner/CLI process mới chạy lại không trùng; CLI exit2 đúng unknown init topics. Replay vào DB mới cho cùng semantic digest.
- [x] Clone baseline `5fbf615` bằng `--no-local --recurse-submodules`, overlay candidate source; không copy node_modules/out/cache. Cài lại dependency, frontend lint/build và Foundry142/142 đạt, fuzz256/invariant100×50 seed0x20261021. Đây là **candidate chưa commit trên cùng máy**, không phải clone remote bản mới hay máy thành viên khác.
- [x] BE02 typecheck/build63/63, PostgreSQL18.4 native cô lập21/21 và migration/SQL checks đạt,0skip. Local native không chứng minh Docker runner mới; không đổi quyền daemon.
- [x] Deploy CLI trên clone candidate, check-roles từ working tree chính exit0; [bundle thật](evidence/tv4-20261022/local-handoff/handoff.json) có manifest/audit/5ABI/4BE02contract descriptors; exporter từ chối ghi đè bundle có sẵn, nội dung không đổi.

[Tổng hợp môi trường/source hashes/stdout](evidence/tv4-20261022/verification.json).
HEAD `5fbf615` là base của candidate chưa commit, không đại diện toàn bộ code mới;
hash từng source trong evidence ràng buộc bản đã chạy. Manifest bàn giao H19 thuộc
chain riêng, không dùng receipt smoke đã dừng hoặc nhánh demo đã reset làm canonical.

### Bàn giao và điều kiện còn thiếu

| Bên nhận | Đã sẵn sàng | Điều kiện để TV4 nghiệm thu tiếp |
|---|---|---|
| TV1 | Manifest, full compiler ABI, role audit và attack/invariant evidence | Peer review deployment/SC05, xác nhận cấu hình; không tự approval |
| TV2 | `be02-contracts.json`, deployment blocks/ABI, raw SQL/restart/replay evidence | Tạo metadata và dùng deployment_id SQL thật; bàn giao checkpoint/K/reorg/projections/API và full rebuild |
| TV3 | Frontend fixture chạy được, ABI/chain/accounts, browser evidence | Ví/form/giao dịch thật, receipt/error/network handling |
| Cả nhóm | Clone candidate local tái lập và script local handoff | Máy thành viên khác chạy lại; peer approval; CI cho revision mới sau commit/push |
| Testnet | Thông số/roles đã kiểm local | Chốt mạng/RPC/faucet, signer được cấp test token/gas và EVM/compiler tương thích trước khi ký/gửi |

Để tạo lại bundle từ Anvil mới còn chạy: dùng `deploy_local.mjs`, `check_roles.mjs`,
`export_local_handoff.mjs` theo README. Bundle chỉ numeric loopback; máy khác phải
deploy/regenerate, không mở tài khoản Anvil unlocked ra Internet. Export không bịa
deployment ID hoặc tuyên bố backend đã enforce K=2.

Chưa đóng QA07/QA08/QA10 toàn bộ: raw replay không là FR15 proposal/state rebuild;
finite-range process restart không là checkpoint/resume/reorg TC11; browser fixture
không là TC13 wallet hoặc UI→chain→API E2E. PR #5 vẫn open và đã request
`nvdungmim`/`daongocuong` theo API GitHub ngày22/10; chưa có thao tác commit/push,
approval/merge hoặc transaction testnet trong đợt này.


## SC04 mở khóa QA02–QA03/QA05–QA06 — 21/10/2026

- [x] Tích hợp TV1 `f57fcfd` bằng `70c2b33`; mở [PR #13 SC04](https://github.com/SE2026-21-1/dao-budget-simulator/pull/13), request TV1/TV2 review; không tự approval/merge.
- [x] [QA02 #14](https://github.com/SE2026-21-1/dao-budget-simulator/issues/14): deploy local thực, grant final roles/renounce bootstrap trước funding, seed và historical delegation, manifest/compiler/ABI/source/receipt.
- [x] [QA03 #15](https://github.com/SE2026-21-1/dao-budget-simulator/issues/15): checker cùngH từ creation/runtime/token links/config/full grant-revoke history; [8 probes CLI](evidence/sc04-role-audit.json) đúng exit0/sai exit1. Extra spender thật ngoài demo mapping bị chặn trước funding.
- [x] Smoke final-role EOA→Governor→Timelock→Treasury: [QA02 demo5 receipt chi1000 và campaign105receipt](evidence/sc04-local-smoke.json), snapshot/delay/cancel/whitelist/replay/budget race/retry. Nhánh demo được reset, không trộn ledger.
- [x] [QA05 #16](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16): regression concurrent khác snapshot/shared request/budget retry; smoke có exact time/error/receipt. Coverage cục bộ theo [matrix](test-plan.md), không phải mọi TC đã PASS.
- [x] [QA06 #17](https://github.com/SE2026-21-1/dao-budget-simulator/issues/17):4 governance invariant checks, campaign100×50 seed0x20261021; ghost oracle độc lập và execute trong sequence. [Review/scope](sc04-governor.md#qa05qa06-oracle-và-giới-hạn), [stdout](evidence/tv4-sc04-foundry-20261021.txt).
- [x] BE02 HttpRpc/readBatch đọc chain thật:108 header,61 raw/45decoded/16unknown/0decode errors tạiH109;0 discarded. Không DB/projection/API/reorg, GOV raw-only.
- [ ] Peer review/approval và merge; đầy đủ TC variants/whole-system INV/E2E, testnet.

`scripts/deploy_local.mjs` để chain do người dùng mở tiếp tục chạy; `scripts/smoke_governance.mjs` tự sở hữu và dừng chain tạm. Cả hai không dùng private key hay RPC testnet. Hướng dẫn chạy ở README; manifest cũ ràng buộc source commit/build ghi kèm.

## Tiến độ tích hợp ngày 21/10/2026

- [x] Tích hợp `Dev` (`1f40748`) và BE02 (`4c568d6`) bằng `496a2f3`/`5cb8b7e`; giữ checker ABI chuẩn TV4.
- [x] QA03 Treasury: [review SC03](sc03-review.md), [19 receipt thật](evidence/sc03-local-smoke.json); quyền/chi trùng/thiếu tiền/retry/role transitions và ledger đạt cục bộ.
- [x] Treasury-only stateful oracle: 3 invariant checks, campaign100×50, seed `0x20261021`; regression nhiều role epochs. Không thay whole-governance INV01–INV04.
- [x] Local tại `7a0ab33`: Foundry58/58, BE02 unit63/63, PostgreSQL18.4 storage21/21, không skip; typecheck/build và BE01 fixture đạt. [Evidence local](evidence/tv4-local-verification-20261021.json).
- [x] CI contracts+live smoke, BE01, BE02 đều thành công: [push](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39539691342), [PR](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39539695150). [Docker log](evidence/be02-ci-7a0ab33.txt) xác nhận loopback và cleanup thành công; chưa fault-inject failure/interruption của runner.
- [x] Mở [PR #12 BE02](https://github.com/SE2026-21-1/dao-budget-simulator/pull/12), request TV2/TV1 review; không tự approval/merge vào Dev.
- [ ] Peer approval/merge PR #5 và #12. Yêu cầu review không phải approval.

Local SQL dùng cluster native tạm mới (Node24.15.0/PostgreSQL18.4), đã dừng/xóa; không vượt quyền Docker. Docker runner được kiểm chứng riêng trên CI. Phần ngày 20/10 dưới đây là lịch sử, không phải trạng thái tích hợp hiện tại.


## Tiến độ tích hợp ngày 20/10/2026

- QA01: xử lý conflict với `Dev`, giữ tài liệu SC01/BE01; bỏ checker/selector test
  cũ bị phục hồi trùng. CI thêm Node 24.15.0 và PostgreSQL 18.4 cô lập.
  [Issue #6](https://github.com/SE2026-21-1/dao-budget-simulator/issues/6)
  giữ các mục review/clone sạch chưa hoàn tất.
- QA04: [test matrix](test-plan.md) ánh xạ FR/BR/NFR/TC/INV, owner, setup/reset,
  kỳ vọng và blocker; [issue #7](https://github.com/SE2026-21-1/dao-budget-simulator/issues/7).
  Ma trận không phải kết quả nghiệm thu các test còn thiếu.
- QA03 (phần token): [review SC02](sc02-review.md), 24 token tests và smoke deploy
  Anvil đã đạt; [evidence token-only](evidence/sc02-local-smoke.json).
  [TV1 bàn giao PR ở #8](https://github.com/SE2026-21-1/dao-budget-simulator/issues/8).
  Chưa có full role checker hoặc kiểm thử chi tiền qua Governor/Treasury.
- TV3 nhận [issue #9](https://github.com/SE2026-21-1/dao-budget-simulator/issues/9)
  dùng fixture BE01 chung; chưa coi giao diện mock là E2E.

Kiểm tra local sau tích hợp: `FOUNDRY_PROFILE=ci bash scripts/ci.sh` đạt 2 tests
(256 fuzz runs) và ABI/fixture SC01; `node scripts/check_be01.mjs` đạt 123 JSON,
45 proposal, trang 20/20/5, timeline và regression. SC02 chạy ở detached
commit `9a890a2`, chưa merge token vào TV4.
Máy local không có quyền Docker và sudo yêu cầu mật khẩu, nên không có bằng chứng
SQL local từ runner Bash mới. **CI đã chạy thật thành công** ở commit `b2c32a0`:
[run 39457911277](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39457911277),
cả Foundry và BE01 đều success; Node `v24.15.0`, PostgreSQL 18.4, migration
COMMIT, SQL constraints báo `BE01 checks passed` rồi ROLLBACK.
[Stdout SQL nguyên bản](evidence/be01-ci-b2c32a0.txt) được lưu từ artifact
`tv4-be01-b2c32a06be39cfacb749cb9d305e462d8929bce0`.
Workflow tiếp theo pin các Actions dùng Node24 để xử lý cảnh báo runtime Node20
từ run này; không đặt biến môi trường để che cảnh báo.
Fixture/SQL success không phải worker/API/E2E hoặc NFR07 hoàn tất. Bằng chứng
PostgreSQL Windows trước đó của TV2 được giữ riêng tại `be01-checklist.md`.

## Thứ tự thực hiện

1. TV1/TV2 peer review PR #13/#5 và deploy/check-roles, đối chiếu bàn giao SC05; local không còn chờ Governor/Timelock giả.
2. TV2/TV3 dùng manifest của **Anvil local còn chạy**, không dùng địa chỉ smoke đã dừng hoặc receipt nhánh reset làm canonical.
3. Rà đủ actor/state/transferFrom/zero-request/reset variants và bounded oracle; không nâng scope vượt evidence.
4. TV2 checkpoint/K-confirmations/reorg/projections/API/rebuild; TV3 wallet/form/shared fixtures, rồi TV4 E2E/same-H.
5. Chốt mạng testnet/RPC/faucet, xác minh Osaka/compiler, TV1 review deployment trước phát giao dịch thật.

## Deploy, cấu hình và demo (NFR05, NFR08)

- [x] Script deploy/seed **local** và manifest chainId/từng address/block/tx, ABI/compiler/source/config/commit; [README](../README.md#deploy-audit-role-và-demo-governance-local--tv4).
- [ ] Script/deployment/manifest **testnet**; không coi local thành testnet.
- [x] GOV1000: A/B/C/D400/300/200/100, self-delegate và checkpoint đã quá khứ.
- [x] BUD20000: Treasury10000/funding10000 sau init,18 decimals.
- [x] Threshold50,quorum20%,delay60/period300/minDelay120,timestamp clock.
- [x] Checker đúng exit0/sai exit1, read-only cùngH và full role history.
- [x] Treasury admin/spender chỉ Timelock.
- [x] Timelock proposer/executor/canceller chỉ Governor, zero executor không mở.
- [x] Admin Timelock self, deployer bỏ bootstrap cả Treasury/Timelock **trước funding**.
- [x] `.env.example` BE02 hiện có; deploy/checker dùng `--rpc` explicit, không nạp `.env` tự động hoặc nhận key.
- [ ] Xác nhận testnet hỗ trợ EVM/compiler đã chọn trước deployment.
- [x] Local tự tăng thời gian và QA02 demo1000 BUD qua Governor thật; chưa dùng time-warp trên testnet.
- [ ] Testnet có ít nhất một proposal giải ngân và một proposal thất bại.

## Acceptance và attack scenarios

Các TC dưới đây chưa nghiệm thu đầy đủ. E-SC04-L/E-SC04-ROLE/E-GOV-INV trong [matrix](test-plan.md) đã mở khóa bằng chứng contract/roles/reader thật, không thay đầy đủ variants hoặc Governor/UI/API end-to-end. E-SC03-C/E-TV4-21 giữ scope Treasury-only lịch sử.

| Mã | Điều cần kiểm tra | Phối hợp |
| --- | --- | --- |
| TC01 | A+B 700 For, chi 1.000 BUD, treasury còn 9.000 | TV1/TV3 |
| TC02–03 | Thiếu quorum, hòa hoặc thua thì không queue/execute | TV1 |
| TC04 | Vote hai lần; đúng tại snapshot, sau snapshot, deadline, sau deadline | TV1 |
| TC05 | Chuyển token/delegate sau snapshot không tăng phiếu proposal | TV1 |
| TC06 | Ví thường gọi Treasury/Timelock trực tiếp bị chặn | TV1 |
| TC07 | Execute trước ETA bị chặn, tại ETA được phép; execute lặp bị chặn | TV1 |
| TC08 | Chặn target/selector/native value/recipient/amount sai và proposal cấp role | TV1 |
| TC09 | Hai khoản chi tranh số dư; thiếu quỹ revert toàn bộ, nạp lại rồi retry được | TV1/TV2 |
| TC10 | Hai proposal cùng requestId chỉ chi thành công một lần | TV1 |
| TC11 | Dừng giữa batch/reorg, resume không mất hoặc trùng log | TV2 |
| TC12 / FR15 | Rebuild DB trống tại cùng H, so proposal/vote/chi/số dư/state | TV2 |
| TC13 | Sai mạng, từ chối ký, mô tả HTML, trạng thái receipt/UI đúng | TV3 |
| TC14 | Deployer không lấy lại quyền/chi tiền; chỉ creator hủy Pending | TV1 |

- [ ] TC01–TC14 có kết quả và evidence.
- [ ] TC05–TC08, TC10, TC14 có attack scenario: mục tiêu, thiết lập,
  lệnh chạy, kỳ vọng, trace/receipt và giải thích cơ chế chặn.
- [ ] E2E qua UI → ví → chain → indexer/API → UI; dữ liệu khớp cùng block.

## Bất biến (INV01–04)

- [ ] INV01: mỗi requestId chi thành công tối đa một lần.
- [ ] INV02: chi thành công chỉ qua proposal hợp lệ và Timelock hết delay.
- [ ] INV03: số dư BUD treasury bằng tổng vào trừ tổng ra.
- [ ] INV04: thay đổi token sau snapshot không làm tổng trọng số phiếu vượt tổng cung tại snapshot.
- [x] Có campaign Treasury-only100×50 và oracle độc lập; không đánh dấu các INV toàn hệ thống phía trên đạt.
- [x] Handler governance CI tối thiểu100chuỗi×50,4properties nhóm1campaign; Treasury campaign riêng.
- [x] Handler đạt execute thành công trong sequence, có attempts/success/revert/state counters và seed; counters stdout là chuỗi cuối, không tự nhận aggregate100runs.

## CI và evidence cuối kỳ

- [x] BE02 CI: lockfile/typecheck/build/RPC-decoder/storage-CLI PostgreSQL thật, có artifact SHA/logs.
- [x] Có job frontend lint/typecheck/build và live governance raw PostgreSQL acceptance trong workflow; kết quả local ngày22/10 ở trên.
- [ ] Workflow mới chạy thành công trên GitHub và E2E đầy đủ sau bàn giao; chưa nghiệm thu NFR07 toàn hệ thống.
- [ ] Mọi yêu cầu an toàn có test âm; không còn lỗi mở cho phép chi sai/bỏ qua quyền.
- [ ] Xác minh NFR02 hiệu năng và NFR03 độ mới với TV2; ghi máy, dữ liệu và lệnh đo.
- [ ] Kiểm tra retry/backoff, checkpoint và phục hồi NFR04 với TV2.
- [x] Kiểm tra UI fixture 390px/1366px và bàn phím trên Chromium150; không thay ví/giao dịch TC13 hoặc chứng nhận accessibility đa trình duyệt.
- [ ] README clone sạch chạy được local demo; CI xanh trước bàn giao.

Mẫu ghi một bằng chứng (không chứa bí mật):

```text
Yêu cầu/TC/INV:
Commit SHA:
Môi trường và phiên bản:
Lệnh chạy / GitHub Actions run URL:
Kết quả mong đợi:
Kết quả thực tế:
Seed, runs/depth (nếu có):
ChainId, block đối chiếu, txHash (nếu có):
Trace/log/receipt:
Người chạy / người review:
```

Chỉ đánh dấu nghiệm thu khi có kết quả thực tế gắn commit; CI tương thích ABI
hiện tại không thay thế bộ kiểm thử bảo mật và nghiệm thu ở trên.
