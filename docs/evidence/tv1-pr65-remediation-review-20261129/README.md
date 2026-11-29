# TV1 independent remediation review PR65 — 2026-11-29

**Decision: TV1 INDEPENDENT REMEDIATION REVIEW APPROVED — ALL THREE FINDINGS VERIFIED FIXED.** Chỉ áp dụng Smart Contracts/Governance/API contract và delta remediation được mô tả dưới đây. Không phải full release acceptance hoặc quyền merge. GitHub review được đăng riêng sau khi packet này được publish và HEAD được kiểm tra lại.

## 1. Trạng thái và revision chính xác

PR65 OPEN, không draft, chưa merge; API báo mergeable=true, mergeable_state=clean. Xác nhận ref trực tiếp bằng `git ls-remote` lần cuối lúc review, không chỉ dùng metadata cũ.

| Revision | SHA |
|---|---|
| Previous TV1 approval | `8838cfd250583d87a608dbcf44c387b37e3dad22` |
| Product remediation | `42d67daef3a320215a0c883f0e78e112bfc09559` |
| Exact reviewed PR HEAD | `a9f9053926f121bacaf7979e2735ab1bcb47308e` |
| Base SHA được PR REST trả về / merge-base | `f15f19252957d9ca37b424facdbb13afc8da0b05` |
| Actual current target Dev | `498fcf5f15fadf38194612d89916ac519e88b59d` |
| GitHub merge ref và checkout PR CI | `cd4252ed47f42d166b6bce7394f95090c0b6739d` |
| Dev parent của CI merge ref | `a1d574f92763e46efa1df6819f5a7569b290f8cc` |
| Local conflict-free merge tree với actual Dev (tree object, không phải commit) | `aeb930376fa0d1064292d51654e04c3ab170e575` |

CI merge parents được kiểm tra trực tiếp: a1d574f + a9f9053. Không đánh đồng REST base, current Dev, event HEAD, actual checkout và local tree. GitHub vẫn công bố merge ref cũ ở thời điểm review; tree tích hợp current Dev chưa có CI mới được chứng minh trong lần review này.

## 2. Scope delta và bảo vệ workspace

Worktree review riêng `/tmp/dao-pr65-tv1-remediation-a9f9053`, detached đúng HEAD. Nhánh packet riêng `docs/tv1-pr65-remediation-review-20261129` bắt đầu từ current Dev. Main SC06, What-if, SC09, account toolkit và historical review packets giữ nguyên, sạch; không reset/clean/rebase hay sửa nhánh PR65.

8838cfd → 42d67da: đúng bốn product/documentation files `.dockerignore`, `package.json`, `docs/api.md`, `indexer/api/openapi.json`. 42d67da → a9f9053: evidence TV4 và một ignore exception giới hạn vào logs của packet đó. Hai commit liên tiếp, không import assignment history. Chi tiết patch trong `remediation-diff.json`.

Dev f15f192 → a1d574f là PR66 SC09 documentation; a1d574f → 498fcf5 là PR67 account-preparation toolkit. Đây không phải remediation của PR65. `git merge-tree --write-tree origin/Dev HEAD` exit0. Chênh lệch giữa tested CI merge tree và current integration tree chỉ có 12 file mới của PR67; không đổi package/lock, Docker context, server/OpenAPI, contracts, projection, SQL hoặc frontend. Xem `verification.json` và `dev-unrelated-delta.txt`.

## 3. Finding disposition

| Finding | Severity | Independent evidence | Result | Remaining blocker |
|---|---|---|---|---|
| F65-TV4-01 | P1 | `.dockerignore:3,8–11` giữ deny-by-default, thêm đúng `!indexer/api/openapi.json`. `documentation.ts:4` import đúng JSON. `Dockerfile.backend:4–20` build + prod install + copy dist; compiled production HTTP import/spec/assets thành công. Raw PR/push CI container logs xác nhận real image builds và Compose smoke. | VERIFIED FIXED | Không còn blocker cho finding. Local Docker SKIP. |
| F65-TV4-02 | P2 | `package.json:5–7` opt-out. Locked swagger-ui-dist5.36.0 → @scarf/scarf1.4.0; đọc hook thật `report.js:153–184,259–284,377–406`. Hai locked installs có scripts/audit đều log disabled via package.json; esbuild hook vẫn chạy. | VERIFIED FIXED | Không chứng minh mọi dependency không phát sinh network; npm registry/audit vẫn được dùng. |
| F65-TV1-01 | P3 | `openapi.json:35,465` bỏ cursor snapshot, hướng dẫn paired pins. Server allowlists/getSnapshot không đổi. Test thực summary/detail 200, cursor/incomplete/malformed pins400; list pagination/filter/recovery được kiểm tra. | VERIFIED FIXED | Reply/resolve thread TV1 sau khi publish packet. |
| Governance/API non-regression | Accepted scope | Exact Git equality cho protected source; 23 schema examples, sáu parameter sets, selected PostgreSQL regressions và prod smoke. | VERIFIED FIXED / unchanged accepted scope | Không mở lại các campaign đã accepted. |
| Current integration/CI | Integration evidence | Exact HEAD push + PR CI success; current Dev merge-tree conflict-free, affected runtime files bằng tested merge. | PARTIAL | Chưa có actual CI checkout trên local current-Dev tree; maintainer phải xác nhận CI/merge policy trước merge. |

Không phát hiện Critical/High/Medium mới. Full-diff whitespace chỉ là raw capture formatting, không phải runtime/security blocker và không được sửa historical logs để làm xanh check.

## 4. Docker / packaging và UI boundaries

Đọc deny-by-default allowlist, Dockerfile backend, tsconfig/build config và docs module. Không mở toàn bộ JSON, `.env`, cloud credentials, keystore hoặc runtime private files. Build copies root package settings trước cả normal và omit=dev npm ci. TypeScript resolveJsonModule xuất `dist/indexer/api/openapi.json`; final runtime copies toàn dist và production modules, USER node. Không đổi stages/security policy.

**LOCAL DOCKER SKIP — EXACT-HEAD CI VERIFIED.** Máy review không có Docker executable (khác với permission denied do TV4 báo ở môi trường họ); không chạy daemon, không thay permissions. CI log PR job141205273665 và push job141205256218 chứng minh build API/indexer images, TS compile, production install, copy dist và Compose smoke exit0. Các log có layer cache; không tuyên bố mọi layer đều rebuild, nhưng API dependency install/TS build thực có DONE và image/runtime smoke thành công.

Independent compiled production-only smoke chạy ngoài Docker: server import được JSON và phục vụ assets/spec; `/api/health`503 với DB giả offline. Đây là local packaging evidence, không là DB/chain acceptance. Browser campaign của TV4 chỉ đọc như author-reported evidence, không tính thành browser test tự chạy.

Probe mới kiểm `/docs`308 → `/docs/`, HTML, CSS, JS bundle, init, OpenAPI200; same-origin paths, relative spec, `validatorUrl:null`, nosniff/cache-control/content-length, unsupported asset404, POST405, denied Origin403 và allowed CORS origin. Không claim read API có authentication/authorization.

## 5. Dependency/privacy verification

Node24.15.0 / npm11.12.1 / Linux x64. Lockfile không đổi so với prior approval. New installs do npm ci integrity verification; source hook bytes khớp bản đã kiểm tra trước install. `verification.json` lưu locked versions, resolved registry URLs, integrity, licenses và SHA256 hook sources. Swagger/Scarf Apache-2.0; esbuild MIT. Fsevents hook là optional Darwin dependency, không chạy trên Linux.

Runner loại bỏ inherited `SCARF_*`, DO_NOT_TRACK, npm ignore-scripts/audit override và NODE_OPTIONS trước install; chỉ đặt SCARF_VERBOSE=true. Không dùng --ignore-scripts, SCARF_ANALYTICS=false hay --no-audit. Hook đọc root-config từ npm dependency tree và reject trước tạo HTTP analytics request. Cả normal lẫn production-only logs:

`Error: Scarf has been disabled via a package.json in the dependency chain.`

Đây diagnostic opt-out, npm vẫn exit0. Không có Scarf payload trong logs. Không bật analytics để thử nghiệm. Static branch + observed logs không thay thế packet capture hoặc absolute guarantee về mọi network request từ dependency khác. npm báo normal49 / production26 audited packages, 0 vulnerabilities tại thời điểm 2026-11-29T04:39–04:40Z; không là security guarantee dài hạn.

## 6. Fresh independent commands và results

Exact commands/cwd/timestamps/exit và nguyên văn stdout/stderr được lưu trong `execution-logs.json`; scripts/probes của reviewer giữ riêng trong packet. Production source và tests không sửa.

| Check | Exit | PASS / FAIL / SKIP |
|---|---:|---|
| `SCARF_VERBOSE=true npm ci --foreground-scripts --no-fund` | 0 | install;48 packages added,49 audited |
| `npm run typecheck` | 0 | compile check |
| `npm run build` | 0 | compile check |
| `npm run test:api:docs` | 0 | 1 / 0 / 0 |
| `node_modules/.bin/esbuild --version` | 0 | 0.28.2 |
| `SCARF_VERBOSE=true npm ci --omit=dev --foreground-scripts --no-fund` | 0 | prod install;25 added,26 audited |
| `npm ls --omit=dev` in separate production directory | 0 | ethers6.17.0, pg8.23.1, swagger-ui-dist5.36.0 |
| `node --import tsx --test --test-name-pattern='six endpoints\|numeric keyset pages\|BE07 gates\|TV1 remediation' .../database-extra.test.mjs` | 0 | 4 / 0 / 0 |
| `node --import tsx --test .../targeted.test.mjs` | 0 | 2 / 0 / 0;23 response examples |
| `node --test .../production-smoke.test.mjs` | 0 | 1 / 0 / 0 |
| Exact protected-source comparison / ancestry / product whitespace | 0 | source checks |
| `git diff --check 8838cfd HEAD` (includes raw TV4 captures) | 2 | trailing whitespace browser.txt and blank EOF production-tree.log |

Final recorded suites: **8 PASS / 0 FAIL / 0 SKIP**, không cộng historical TV1/TV4/CI counts. Bốn original API cases bị name-filter bỏ qua, không claim chạy toàn seven-case suite và không tự cộng chúng thành runner SKIP. Probe2 cases đã có thêm một invocation đầu tiên thành công trước khi lưu raw capture; invocation lưu sau đó được báo cáo, không đếm hai lần như coverage mới. Tổng Node case executions thực tế là10PASS/0FAIL,8 distinct cases.

Review-only static verifier ban đầu exit1 vì đòi compiled JSON byte-identical. Kiểm tra chứng minh TS chỉ reprint indentation2→4 spaces; JSON content deep-equal, source94287 bytes vs emitted139965 bytes. Đã sửa phép kiểm của reviewer thành semantic equality và giữ hai hashes riêng; final verifier exit0. `source-verification-initial-failure.txt` lưu failure excerpt/giải thích; không che lỗi thành production PASS. Production smoke console có từ “bytes” nhưng assertion thực là deep equality của JSON values, không byte-format equality.

PG16.15 là fresh cluster reviewer-owned tại `/tmp/dao-pr65-remediation/pg-data`, loopback port56373, socket riêng, database `tv4_be05_pr65_remediation`; port được OS chọn và kiểm tra không thuộc protected list. Test guard xác minh explicit isolated/owned/empty DB. fsync/synchronous_commit/full_page_writes off chỉ cho storage test disposable; giữ nguyên source assertions/timeouts. Cluster được dừng đúng pg_ctl -D sau test. Synthetic seeded SQL/header/hash data, không raw blockchain receipt.

## 7. Cursor và governance/API non-regression

Hai non-list routes được test 200 không cursor và khi pin đúng H5/hash; unsupported cursor, chỉ H, chỉ hash, malformed hash đều400 INVALID_ARGUMENT. Three existing selected tests import trực tiếp original `server.test.mjs` tại reviewed HEAD, giữ nguyên assertions. Test sáu endpoints có detail/votes/transfers, exact numbers và Transfer-only financial semantics. Test numeric keyset kiểm all pages, votes/list/transfer cursors, signature/canonical base64, endpoint/filter/limit/scope binding và old-H retention. Test recovery kiểm recovering/replaying/rebuild_required,503 data/409 cursor. Không thay projection hoặc mock một thuật toán cursor khác.

`git diff --exit-code` chứng minh contracts/shared ABI/fixtures/scripts/database/tests/frontend/deploy/workflows/lock/server/docs module và toàn bộ indexer trừ hai JSON descriptions không đổi từ8838cfd. Do đó previous acceptance vẫn áp dụng cho:18decimals; threshold50 GOV/quorum20%; For+Abstain và For>Against; snapshot/deadline/Pending/Active; Timelock Ready khác Governor Queued; không reserve funds; Transfer-only ledger + BudgetDisbursed correlation; exact uint strings/ID domains; S khác H; H/hash/revision/cursor/recovery/error/nullable schemas. Không claim mới chạy Foundry hoặc full governance campaign.

## 8. Exact-head CI và current integration limits

| Workflow | Event / actual checkout | Actual result |
|---|---|---|
| TV4 CI46217656465 | pull_request event head a9f9053; checkout cd4252e |10 successful jobs,1 publish skipped |
| Fallback46217656410 | pull_request event head a9f9053 |1 successful job (status read; không đọc raw fallback log) |
| TV4 CI46217651217 | push; actual checkout a9f9053 |10 successful jobs,1 publish skipped |
| Fallback46217651169 | push head a9f9053 |workflow success (run metadata read) |

Đã trực tiếp đọc raw PR BE05 và PR/push container job logs, không chỉ báo cáo của TV4. BE05 trên cd4252e: typecheck/build exit0, API7/0/0, docs1/0/0, operation ABI2/0/0. Frontend và các job khác xác nhận status API, không claim tự rerun hoặc đọc toàn raw logs. New toolkit workflow không nằm trong PR65 source branch; chưa chứng minh CI cho merged tree của Dev498fcf5.

Rulesets API trả[]; branch Dev API báo protected=false. Branch-protection endpoint403 do integration access nên reviewer không xác minh đầy đủ policy/required reviews/check configuration. Không thay settings hoặc tuyên bố đủ quyền merge.

## 9. Threads, disposition và remaining actions

Thread duy nhất lúc review là F65-TV1-01 của @nvdungmim, chưa resolved, với reply TV4 yêu cầu peer disposition. P1/P2 do TV4 report trong COMMENT review6101138650, không có separate unresolved inline threads được API trả về. Không tự resolve/dismiss review thay TV4.

Sau publish evidence: reply xác nhận remediation trên owned TV1 thread4727677182, resolve PRRT_kwDOU8BATM69FXex nếu quyền cho phép; đăng fresh APPROVE anchored đúng a9f9053 và read back kết quả. Link/actual submission status được báo trực tiếp cho user, không giả định trong packet trước thao tác.

Trước merge: maintainer xác nhận required reviews/CI policy và current Dev integration (đặc biệt merge ref đang dùng parent a1d574f thay current498fcf5), TV3 consumer disposition nếu policy yêu cầu, TV4 owner disposition của review scope họ. Approval chỉ đóng ba findings và giữ previous TV1 acceptance cho unchanged scope, không thay acceptance Issue20/40/44/PR62. Không merge, promote release, RPC, wallet access, signing/broadcast/deploy, Foundry/SC06/BE08/BE09/MetaMask campaigns hay receiver operations.

## 10. Evidence và tái lập focused checks

Packet trên evidence-only branch, không thêm vào PR65. SHA256SUMS bao phủ các file còn lại trong packet; JSON logs giữ nguyên output strings, không sửa historical evidence. Không include node_modules, dist, PostgreSQL data hay private files. Public GitHub metadata/excerpts không chứa credentials; logs chỉ chứa public refs và reviewer-owned disposable paths. Checksums bảo vệ packet integrity, không tự chứng minh nguồn gốc blockchain hoặc authenticity độc lập của CI service.

Tại clean disposable exact-HEAD worktree dùng Node24.15.0/npm11.12.1: đọc locked hook sources, unset inherited analytics overrides; chạy normal locked install, typecheck/build/docs như bảng; tạo separate production directory với cùng package/lock + emitted dist rồi omit=dev install và compiled smoke. `run_checks.py`, `run_database.py`, `targeted.test.mjs`, `database-extra.test.mjs`, `production-smoke.test.mjs`, `verify_source.py` là exact review harness đã dùng. Chúng pin absolute owned temporary paths của phiên review; nếu tái lập ở máy khác, đổi review-root paths sang fresh owned paths, không chạy vào existing cluster/checkouts và không reuse protected ports.
