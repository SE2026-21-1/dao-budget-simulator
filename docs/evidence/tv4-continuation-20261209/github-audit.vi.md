# GitHub TV4 — gate và hành động thực tế

Fetch Dev/main, PR91 branch và canonical PR88/75/90/76/81 refs; không rewrite/cherry-pick/squash/force-push. Dev vẫn `64477556074863d5122dfe76452fbc1b6ba17849`, main `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`. Query reviews và reviewThreads bằng GraphQL cho13PR liên quan; mọi pageInfo.hasNextPage, kể cả nested comments, đều false. [Structured audit](github-audit.json).

## Quyết định merge

| PR | HEAD / current gate | Quyết định |
|---|---|---|
|91|parent1c09 nhận TV1 REQUEST_CHANGES,2unresolved findings; candidate `c012aa91567ce818c7689bbfe6f5b958310517ea` sửa root approved-identity binding/inheritedFDs,30agent tests PASS, normal-pushed|**BLOCKED_FRESH_REVIEW**. TV1 re-requested,2thread replies, không self-resolve/approve/merge; fresh CI tracked on PR|
|90|e21284ed7b2940f73a67c05f72f4506b9af7c9bb; CLEAN, reviews0/unresolved0|**BLOCKED_REVIEW**|
|76|990353cc8a5160b45c7f48dc39f7e4badbcf717e; TV2/TV4 approvals đúng HEAD, nhưng3Netlify check failures, UNSTABLE; body không xin merge|**BLOCKED_CI/OWNER_GATE**, không override hoặc rerun để săn PASS|
|75|a54c712923f089883faa3cff8a5de4bca377959c; Draft, chưa approval;3threads unresolved,2outdated|Remediation source đã có; kiểm evidence/CI và trả lời cả3findings. Chờ reviewer disposition, không tự đóng threads hoặc approve|
|88|9939d52a769cbd912557655a1676e1c8dfe18573; Draft, TV1 exact-head APPROVE, TV2 chỉ b90853f3|Không chuyển aggregate APPROVED thành đủ review. [SC10 gates](sc10-audit.vi.md), chỉ TV2 new-delta disposition còn thiếu|
|80|732d335f1a5b0eb8bd0fffb482dd8ce8f28d67db; Draft, approvals e844f8a lịch sử; current tree bằng PR83|Tree equivalence giúp scope carry-forward, không là exact-HEAD approval hoặc quyền merge/funding|
|81|3619fa7f57567745158045880f2bdc7f38dae359; Draft, TV1 historical security publication|Đã đăng independent scoped **COMMENT** bên dưới; không đổi Draft|
|89|8d0b54be36e6a31ce49ba966d1ecf08212664d8e; Draft, existing TV4 exact-head approval|Không reissue cùng review hoặc gỡ owner Draft|
|85/86/87|ba411afc /1f504d61 /58c179d3; Draft, technical approvals thuộc từng source|Giữ Draft/stack/authority boundaries|
|73/62|293eedeb /0dde7d39; Draft, SDK/frontend dependent, chưa approval|Không deploy PR UI/SDK chưa merge, không nhập dependency qua evidence PR|
|52/53|Base main, Draft|Ngoài quyền promote main, giữ nguyên|

**MERGED=[]**: không PR nào hiện đủ toàn bộ nonDraft, current-source review, CI và owner/authority gates. Vì không merge, không có actual Dev merge SHA/CI mới để giả báo. Nếu gate thay đổi sau snapshot phải kiểm lại actual HEAD/threads/CI trước hành động.

## PR75 — xử lý feedback bằng source đã sửa, không sửa lại vô ích

Đã đọc `normalize_sepolia_keystores.mjs`, current offline workflow và exact test cases tại a54c7129. Authenticated CI run [48206392889](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/48206392889), job147971250640, associated heada54c7129:35tests/35PASS/0FAIL, Node24.15.0. Literal checkout b983dcf là synthetic merge của a54 vào939de2d0, không gọi nhầm direct-head hoặc Dev-push. [Excerpts và raw-log hash](pr75-remediation-ci.txt). Không chạy lại KDF suite nặng hoặc dispatch workflow mới chỉ để xác nhận failure lịch sử đã sửa.

- **F-02:** projected inserted53bytes được kiểm cap1MiB trước password/decrypt/output. Exact-fit1,048,523→1,048,576; first-over1,048,524; max1MiB missing-address; existing-address1MiB byte-preserved; immutable original export/validation đều có regression. [Reply](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75#discussion_r4853238176).
- **F-03:** supported x-ethers malformed length/counter/path/type/case alias bị reject trước password/output; extension không strip, original validation vẫn bắt buộc.8mutations trong regression đã CI PASS. [Reply](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75#discussion_r4853238381).
- **F-01:** current workflow có implementation/test/helper/map path filters, syntax checks và cả legacy/new suites; actual job command/count chứng minh đã selected. [Reply](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75#discussion_r4853238470).

Các replies yêu cầu TV1 xác nhận đúng source; **không** tự resolve finding, approve PR của mình hoặc chuyển approval PR76 sang PR75. Không tạo source commit chỉ để thay HEAD không cần thiết.

## Independent member review

Đã đọc public PR81 README/FINDINGS/PROVENANCE/COVERAGE, source/publication records và retained TAP. Exact source `3619fa7f57567745158045880f2bdc7f38dae359`; export đúng public subtree, verify **59/59 SHA256 inventory entries**, credential/private-key-header pattern screening không match. Screening không là proof of absence; không đọc user wallet/runtime/private store, không execute omitted probes.

Retained producer172/172 và journal28/28 là **historical TV1 executions**, không gộp thành TV4 tests mới; green defect probe không product acceptance. Packet giữ review source624d652/base89a3f79/deployment e17ef61, giải thích các source/probe/local paths bị omit và statements lịch sử. Không prospective approval cho PR80/PR88 hoặc authority.

Đã đăng [formal COMMENT review6256153305](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81#pullrequestreview-6256153305), không blanket APPROVE: không rerun hidden fault scripts, native/HUMAN/live canonical/timing/installation hoặc real-wallet E2E. Không có publication blocker mới trong scope giới hạn đã kiểm; Draft giữ nguyên. Existing approvals PR76/89 không bị reissue.

## Issues và access boundaries

Related open issues vẫn6(QA01),7(QA04),16(QA05),20(QA08/QA10),44(release). Không đóng QA/SC10 bằng fixture hoặc metadata PASS. Current public audit/evidence được cập nhật bằng scoped comments/continuation PR; không thay accepted budgets/custody decisions.

Dev protection API404, rulesets[] không được dùng để bypass team review. Project1 vẫn thiếu `read:project`; không OAuth refresh hoặc yêu cầu gửi secret qua chat. Operator muốn đọc board có thể tự cấp scope bằng `gh auth refresh -s read:project`; write Project là permission riêng. Không giả đã cập nhật board.
