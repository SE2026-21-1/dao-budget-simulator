# Bản nháp GitHub review — chưa submit

- PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/73
- Commit: `614b09550a4057ff16f562df89ed5f7dd641777f`
- Proposed review event: **COMMENT**
- Scoped disposition: **COMMENT / PARTIAL — cần remediation trước consumer acceptance**.
- Không APPROVE SDK TV1/toàn PR; không submit approval/request-changes thay người dùng. Local evidence chưa publish; không tạo GitHub URL giả cho evidence files.

## Review body (nội dung để đăng)

TV1 — independent What-if frontend consumer review tại exact HEAD **`614b09550a4057ff16f562df89ed5f7dd641777f`**. **COMMENT / PARTIAL; chưa chấp nhận consumer vì hai findings dưới đây.** Đây không phải self-approval SDK TV1, toàn bộ PR73 hoặc release/live-chain authorization.

Fetch/GitHub refresh cuối vẫn ghi HEAD này, Draft, chưa có remediation commit. Review tập trung `d2a325fa7ba238ccada215e547aa363ee519cf16..614b095…`, không coi inherited PR69/62 history là TV3 implementation mới. Integration merge có đúng parents **PR69 `b1f9076…` + PR62 `0dde7d3…`**. PR69 hiện đã tiến lên `c8cb741…`; source đó không tự nằm trong PR73 này.

### Findings cần xử lý

**F73-TV1-01 / P2 — frontend CI chưa có root SDK dependency closure.** Consumer `frontend/src/data/whatIf.ts:1` nhập actual source `simulator/index.ts`; `simulator/validation.ts:1` cần root production dependency `ethers`. `.github/workflows/ci.yml:355–367` chỉ chạy `npm ci --prefix frontend` rồi build, không install root dependencies. Trong clean isolated checkout không có root node_modules, tôi thực chạy frontend locked install **exit0**, frontend build **exit2**:

```text
../simulator/validation.ts(1,41): error TS2307: Cannot find module 'ethers' or its corresponding type declarations.
```

Sau root `npm ci`, cùng frontend tsc/Vite build đạt **exit0**. Actual [run47041044199/job144029163950](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47041044199/job/144029163950) log cũng ghi đúng lỗi/exit2 trên checkout **`d40bc2a092687b21efd4c9074b2cd0f7217c150a`** (parents current Dev `ad92d11…` + PR73 HEAD). Đây là regression dependency integration, không SDK arithmetic bug. Xin bổ sung locked root dependency install/closure cho frontend CI, giữ nguyên compiler và SDK validation. README/Docker đã dùng root install; Netlify success không đóng frontend CI failure này. Không cần copy engine hoặc shim/ts-ignore.

**F73-TV1-02 / P2 — auto-generated plan names bị trùng sau delete/add.** `frontend/src/pages/WhatIfPage.tsx:81` dùng `Kế hoạch ${current.plans.length + 1}`. Trên actual matching preview, thao tác **1. Đảo thứ tự → + Thêm kế hoạch → Xóa kế hoạch 1 → + Thêm kế hoạch → Chạy mô phỏng** tạo names `["B trước", "Kế hoạch 3", "Kế hoạch 3"]`. SDK từ chối toàn bộ comparison:

```text
Cấu trúc không hợp lệ hoặc tên kế hoạch bị trùng · alternatives[2].name · INVALID_SHAPE
```

Expected: add/delete bằng UI tạo tên mặc định hợp lệ khác nhau; duplicate do nhập tay vẫn phải reject. Actual: người dùng phải tự đổi tên để chạy lại. Xin chọn một tên chưa dùng từ current names và thêm regression delete→add cùng manual-name collision; không nới SDK duplicate-name validation. Không có incorrect payment từ lỗi này.

### Favorable verification — đã thực chạy, không lấy producer totals làm proof

- Cả **8 SDK source files blob-identical với PR62 `0dde7d3…`**. Không duplicate engine/production prototype, validation relaxation hoặc production Solidity/shared ABI changes. Đã đọc SDK/docs và consumer contract/examples tại evidence `6a9cad5…`.
- Independent adversarial **A–H PASS / exit0**, gồm conservation BigInt, failure atomicity, both orders, shared/prepaid/zero request ID, explicit retry/eventual-success classification, false eligibility, overflow, exact money/JSON/sign/cumulative>uint256 và exact SDK limits/+1. Script có71 expected rejections và34 prefix/state checks; không đếm chúng thành test cases độc lập.
- Root locked install/typecheck/build **exit0**; `npm run test:simulator`: **146 PASS /0 FAIL/0 SKIP**.
- Full frontend `npm test --prefix frontend`: **665 PASS /0 FAIL/1 existing opt-in live SKIP**. Lint **exit0** (8 inherited wallet warnings); frontend tsc/Vite production build sau **cả hai locked installs** **exit0** (existing chunk warning). Không cộng55 producer focused tests vào665.
- Existing Treasury differential: **10 Node PASS /0 FAIL/0 SKIP** (parent+9 campaigns), production Treasury/BUD trong Foundry VM, không RPC/fork/broadcast. Không chứng minh Governor eligibility/Timelock readiness.
- Actual matching Netlify deployment `6b10fa8e79feb3a970f174d6`: public metadata `ready`, `commit_ref=614b095…`. Chromium157: state rename/delete/reorder/baseline/invalidation/reset/import, rapid double-add và18 preset/viewport combinations đạt bounded checks; lỗi plan naming trên đã tái hiện riêng. Không document overflow/page errors trong checks đã chạy.
- Đã đọc **actual downloaded JSON files**, không chỉ mock: one wei + zero request ID, cumulative2×uint256max, signed comparison. Cả3 complete parsed-JSON equalities với SDK stringify result **PASS/exit0**; kind/version, trace và mọi monetary digits giữ nguyên.
- Direct `/what-if` HTTP200 và browser reload render đúng fresh draft; keyboard menu/Tab/Escape/focus, preset/checkbox/import/copy kiểm thật; full treasury clipboard actual page readback khớp.
- Consumer imports pure SDK entry, không snapshot adapter/transaction authorization. Offline interactions/import/download hoạt động, observed consumer request interval0. Netlify startup có injected collaboration/telemetry traffic; không gọi đó là zero-network toàn trang. Inherited global WalletProvider vẫn có thể passive-read khi đã có provider/config; không claim route cô lập toàn bộ global app/wallet effects. Không real wallet/keys/protected endpoint/funds/sign/send.
- Focused và broader product `git diff --check`: **exit0**. Product source không bị sửa bởi review này.

### Limits và gates còn lại

Local không có Docker/Podman nên **không chạy local image build**. Actual current-source CI container log `job144029163820` cho Docker builds/Compose smoke SUCCESS là evidence CI riêng. Không chạy real extension/configured-wallet/live RPC/testnet/pinned adapter acceptance hoặc human visual signoff. PR69/62/70 integration/peer/group-release decisions không được đóng bởi offline consumer review này.

TV3 cần sửa hai findings, cung cấp exact remediation delta và current-HEAD clean frontend CI/logs; sau đó review lại phần thay đổi. Không cần lặp toàn bộ historical smart-contract audit trên bytes không đổi. Không merge/promotion/approval được thực hiện.

| Review scope | Result | Evidence | Remaining gate |
|---|---|---|---|
| SDK continuity / Treasury semantics | PASS scoped | 8 identical blobs; independent A–H; VM differential10/0/0 | Không full SDK/self/live approval |
| Precision / JSON / rendered results | PASS scoped | SDK consumer checks;3 actual-download complete equalities | Giữ contract trong remediation |
| Frontend state | PARTIAL | Actual add/delete/add duplicate-name reproduction | F73-TV1-02 |
| Offline consumer / browser | PASS bounded | Pure imports; runtime/offline/state/18 viewport checks | Inherited wallet/human/live gates riêng |
| Clean frontend CI dependency closure | FAIL | Clean build exit2 và actual CI TS2307 | F73-TV1-01; new-HEAD CI |
| Overall | COMMENT / PARTIAL | Hai actionable findings | Remediation + scoped re-review, không approval toàn PR |

---

## Suggested inline comments (chưa đăng)

### RIGHT — frontend/src/data/whatIf.ts — line 1

**[P2 / F73-TV1-01] Cài đầy đủ root dependency closure trong frontend CI.** Import direct SDK này kéo `simulator/validation.ts` cần root `ethers`; frontend CI hiện chỉ `npm ci --prefix frontend`. Clean frontend-only build thực chạy exit2/TS2307, khớp actual job144029163950; sau root npm ci build đạt. Xin bổ sung locked root install trước frontend gate, theo README/Docker, không ts-ignore/shim hoặc nới validation. Netlify success không thay failing CI job.

### RIGHT — frontend/src/pages/WhatIfPage.tsx — line 81

**[P2 / F73-TV1-02] Sinh default plan name chưa được dùng.** Actual preview: preset order → Add plan → Delete plan1 → Add plan tạo `["B trước","Kế hoạch 3","Kế hoạch 3"]`; Run bị SDK reject `alternatives[2].name / INVALID_SHAPE`, không có comparison. Array length giảm nhưng surviving names không đổi. Xin chọn unused name từ current names và regression delete→add/manual-name collision; giữ SDK duplicate-name guard.
