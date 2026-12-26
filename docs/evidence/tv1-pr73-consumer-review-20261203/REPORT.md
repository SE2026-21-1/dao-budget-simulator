# TV1 — PR73 independent frontend consumer review

## Disposition

**COMMENT / PARTIAL — chỉ What-if consumer và các integration boundary trực tiếp. Chưa APPROVE; cần xử lý hai finding bên dưới trước khi chấp nhận consumer.** Không dùng review này để tự phê duyệt SDK TV1, toàn bộ PR73, PR69, release hoặc live-chain integration. Đây là bản nháp chưa đăng GitHub.

Không sửa product source, assertions, timeout, deployment configuration hoặc branch TV3. Không commit/push/submit/merge. Checkout TV1 ban đầu và cuối đều sạch; verification dùng checkout cô lập `/tmp/tv1-pr73-review`. Evidence/reproduction ở `/tmp/tv1-pr73-evidence`. Nếu cần lưu Git: đề xuất branch riêng `evidence/tv1-pr73-consumer-review-20261203`; chưa tạo/push branch đó.

## Source provenance và phạm vi

Đã `git fetch origin` trước review và fetch lại `feature/tv3-what-if-ui Dev` cuối review; REST/GraphQL/gh observations được lưu riêng.

| Source | SHA / quan sát |
|---|---|
| PR73 reviewed HEAD, vẫn mới nhất ở lần kiểm cuối | `614b09550a4057ff16f562df89ed5f7dd641777f`, OPEN/Draft |
| Actual origin/Dev | `ad92d11dab8c137830a6d78a47d94e4c8db861f1` |
| PR73 integration merge | `d2a325fa7ba238ccada215e547aa363ee519cf16` |
| Integration parent 1 / PR69 dependency thực tế | `b1f9076e6f573061a7d1ea656eec0205a2f48caf` |
| Integration parent 2 / PR62 SDK | `0dde7d3935fb761854de9a5d6df98ebc7a8fba17` |
| Focused consumer commit | `614b09550a4057ff16f562df89ed5f7dd641777f` — một commit sau merge |
| Remediation sau focused commit | Không có trên PR73 |
| TV1 consumer handoff, đọc qua git show, không merge | `6a9cad51640b4ab38998673f3b8432d114d3badd` |
| PR69 GitHub HEAD mới hơn lúc review | `c8cb74179d37fdabb9d4d7a512add2df7db46f1b`; không nằm trong dependency snapshot của PR73, không tự nhập |
| PR70 hiện tại | `c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4`; không tích hợp vào PR73 |
| Actual PR CI checkout | `d40bc2a092687b21efd4c9074b2cd0f7217c150a`, parents `ad92d11…` + `614b095…`, tree `b043ee292d020f97de7709251164a8d4c803b762` |

PR73 HEAD không chứa actual Dev như ancestor; không gán local HEAD tests thành current-Dev merge tests. CI ở synthetic merge trên là lớp evidence riêng. Không coi toàn bộ inherited commits là implementation mới của TV3. Focused diff `d2a325fa..614b095` có 14 files: `.dockerignore`, `deploy/Dockerfile.frontend`, frontend README/App/App test/CSS và tám consumer/data/result/page source+test files. Integration parent1→merge đưa vào SDK/docs/tests/workflow và root scripts/tsconfigs; không đổi frontend bytes ở integration đó.

Đã đọc PR73 description/comments/reviews/statuses/inline comments/review threads: một Netlify comment, không có review hoặc thread chưa giải quyết ở observation cuối. Known dependency failure vẫn tồn tại, không phải remediation đã fix. Đã đọc PR62/69/70 descriptions, comments và scoped reviews; lịch sử compiler remediation PR62, PR69 peer/human acceptance và PR70 consumer/CI integration gates không được coi là đã đóng bởi review này.

## Findings

### F73-TV1-01 — P2 / Medium — frontend CI thiếu root dependency closure

- SHA: `614b09550a4057ff16f562df89ed5f7dd641777f`.
- Changed consumer anchor: [`frontend/src/data/whatIf.ts:1`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/614b09550a4057ff16f562df89ed5f7dd641777f/frontend/src/data/whatIf.ts#L1).
- Direct affected integration: [`.github/workflows/ci.yml:355–367`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/614b09550a4057ff16f562df89ed5f7dd641777f/.github/workflows/ci.yml#L355-L367), `simulator/validation.ts:1`, root `package.json:44`.
- Description/root cause: consumer nhập SDK source bên ngoài `frontend/`. `simulator/validation.ts` cần root production dependency `ethers`. Frontend CI chỉ `npm ci --prefix frontend`; không cài root dependencies. Node/TypeScript resolution từ `simulator/` không tìm package trong sibling `frontend/node_modules`. Không có SDK/validation semantics defect.
- Expected: job frontend tự cài đầy đủ declared/locked source closure rồi typecheck và Vite build thành công trong clean checkout.
- Actual: clean frontend-only install exit 0; build exit 2 với `../simulator/validation.ts(1,41): error TS2307: Cannot find module 'ethers' or its corresponding type declarations.`
- Reproduction: clean detached checkout, không có root `node_modules`; Node 24.15.0/npm 11.12.1; `npm ci --prefix frontend`; `npm run build --prefix frontend`. Chạy đúng một lượt trước root install. Sau `npm ci` ở root, cùng frontend build đạt exit 0.
- Evidence: `frontend-install.log`, `frontend-clean-build.log`, `root-install.log`, `frontend-build.log`; actual [TV4 run 47041044199/job 144029163950](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47041044199/job/144029163950) ở synthetic merge `d40bc2a…` ghi đúng cùng TS2307, exit 2 (`ci-frontend-raw.log`). Push frontend job cũng FAILURE theo metadata; không gán actual merge log thành push log.
- Impact: PR frontend CI/reproducible build gate đỏ. Build local sau root install hoặc Netlify success không đóng gate này.
- Recommended remediation: bổ sung locked root production dependency install vào frontend CI trước frontend build, theo closure đã dùng trong README/Docker; hoặc một packaging boundary SDK được thiết kế, kiểm chứng riêng. Giữ TypeScript/validation guards; không copy engine, shim `ethers`, ts-ignore hoặc disable checks. TV3 sở hữu remediation; review này không push fix.

### F73-TV1-02 — P2 / Medium — Add/Delete/Add tạo tên kế hoạch trùng

- SHA: `614b09550a4057ff16f562df89ed5f7dd641777f`.
- Changed anchor: [`frontend/src/pages/WhatIfPage.tsx:81`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/614b09550a4057ff16f562df89ed5f7dd641777f/frontend/src/pages/WhatIfPage.tsx#L81); delete handler line 86; SDK receiving guard `simulator/comparison.ts:20–23`.
- Description/root cause: default name `Kế hoạch ${current.plans.length + 1}` không bảo đảm unique khi xóa một kế hoạch nhưng giữ tên các kế hoạch còn lại.
- Reproduction trên actual matching preview: chọn `1. Đảo thứ tự`; `+ Thêm kế hoạch`; `Xóa kế hoạch 1`; `+ Thêm kế hoạch`; `Chạy mô phỏng`.
- Expected: thao tác add/delete tiêu chuẩn tạo các tên hợp lệ khác nhau; SDK vẫn phải từ chối duplicate do nhập tay.
- Actual: names `["B trước", "Kế hoạch 3", "Kế hoạch 3"]`; không có comparison; alert `Cấu trúc không hợp lệ hoặc tên kế hoạch bị trùng · alternatives[2].name · INVALID_SHAPE`.
- Evidence: `browser-plan-name-collision.json`; independently source-reviewed in `consumer-static.md`. Existing page test chỉ thêm một plan, không cover delete→add collision.
- Impact: thao tác UI hợp lệ tự tạo draft không chạy được cho toàn bộ comparison. Có workaround đổi tên thủ công; không làm sai số tiền hoặc trả trùng request.
- Recommended remediation: sinh tên mặc định chưa được dùng từ current names, không dùng array length như uniqueness invariant; thêm regression add/delete/add và trường hợp tên dự kiến đã được nhập tay. Không nới SDK duplicate-name validation.

## SDK integrity và semantics

`source-continuity.txt` ghi blob IDs của cả tám files `index/types/engine/validation/formatting/scenarios/comparison/snapshot.ts`: từng file HEAD giống chính xác PR62 `0dde7d3…`. Không engine duplicate, prototype algorithm, validation relaxation hoặc semantics delta. `b1f9076..HEAD -- contracts shared/abi frontend/src/abi` rỗng; production Solidity/shared ABI unchanged. Docker chỉ thêm copying existing SDK/ABI closure, không sửa ABI contents.

Consumer gọi public API thật: `parseBUD`, `parseScenarioJSON`, `compareScenarios`, `formatBUD`, `stringifySimulation`, `LIMITS` và public error/types. Wide signed/cumulative UI formatter chỉ dùng BigInt quotient/remainder, không là simulation engine khác. Đã đối chiếu Treasury disburse guard order/state transitions trong `contracts/Treasury.sol:34–43`; không audit lại toàn bộ contract history.

| Independent case | Actual result |
|---|---|
| A — A800/B400, initial1000, cả hai thứ tự | A-first disbursed800/final200; B-first400/final600; signed alternative−baseline đúng |
| B — 100, execute1000/topup900/execute/execute | insufficient-budget → applied → executed → proposal-already-executed; final0/disbursed1000/one paid; P không nằm final failed set |
| C — shared Request ID | Cả hai thứ tự đủ budget: executed→request-already-paid, chỉ một payment; thêm initial failed shared attempt không tiêu request ID |
| D — prepaid | Không thanh toán lại trước/sau topup; seed giữ nguyên |
| E — ineligible/unattempted | Topup không đổi eligibility; proposal chưa thử giữ attempts0/lastOutcome null |
| F — overflow | balance-overflow fail-atomic; failed topups không vào totalTopUps |
| G — financial/JSON precision | zero/wei/18 decimals/max chính xác; max+1/sign/leading zeros/scientific/negative/19 decimals reject đúng; signed deltas và cumulative >uint256 format/serialize đúng |
| H — validation/resources | Address/zero/self/checksum/bytes32/duplicates/references/name/shape hợp lệ hoặc reject đúng; zero bytes32 và shared IDs hợp lệ; empty timeline hợp lệ, empty alternatives reject; exact limits và limit+1 đều kiểm |

Independent script `sdk-adversarial.mjs`: exit 0, tám case groups A–H, 71 expected rejection assertions, 34 prefix/state checks. Mỗi short scenario đi qua canonical JSON import→frontend draft→SDK comparison và so sánh complete result. Conservation dùng BigInt sau từng transition: `initialBalance + totalTopUps = finalBalance + totalDisbursed`. Không cộng assertions/prefix checks thành số independent test cases.

SDK boundaries thực chạy: proposals1000/1001, steps10000/10001, initialPaid10000/10001, comparisons16/17, JSON length2000000/2000001, label128/129. Script stdout/stderr và source nằm cùng evidence. Initial script fixture mismatch numeric-vs-repeated-byte request IDs là harness failure, raw stderr giữ nguyên; đã sửa fixture, không sửa product.

## Frontend state, số tiền và JSON download

- Stable proposal keys bảo toàn references khi đổi tên; delete giữ explicit invalid/deleted option thay vì retarget; SDK conversion reject UNKNOWN_PROPOSAL. Browser đã thao tác và quan sát cả hai.
- Actual browser đã kiểm reorder, baseline promotion, add/delete empty plan, presets/reset, input invalidation, import replacement không autorun, invalid numeric JSON import bị reject, explicit retry và rapid double-add proposal với hai keys khác nhau. Run SDK đồng bộ, không có async simulation completion ghi đè input mới. Chưa chứng minh mọi event ordering có thể có; không tạo finding batching thuần giả thuyết.
- Chỉnh semantic draft field, baseline hoặc plan clear result; failed import giữ draft cũ với alert riêng. JSON textarea chưa Import không phải active scenario. Reload reset component-local draft/results; không hứa persistence.
- Money path là text→parseBUD→bigint→SDK→exact BigInt formatter; không Number/parseFloat/toFixed hoặc financial floating arithmetic trong consumer. What-if không có normalized financial chart.
- Actual browser download khi offline: one wei + zero request ID, cumulative total `2 * UINT256_MAX`, signed order comparison. Đã đọc file thật và so sánh toàn bộ parsed JSON với `stringifySimulation` của SDK, không chỉ spy/mock download. Cả ba complete equality PASS. `download-wei.json`, `download-cumulative.json`, `download-signed.json`, `download-complete-equality.log`.
- Wire giữ `hypothetical-budget-comparison-v1`, nested `hypothetical-budget-result-v1`, toàn bộ trace/summaries/base-unit strings/signed delta digits. Numeric indexes/counts vẫn là numbers theo SDK, không nhầm với money fields.

## Offline security boundary và browser

Matching [Netlify preview](https://deploy-preview-73--dao-budget-simulator.netlify.app/what-if); [public deployment metadata](https://api.netlify.com/api/v1/deploys/6b10fa8e79feb3a970f174d6) xác nhận `ready`, branch `feature/tv3-what-if-ui`, `commit_ref=614b095…`. Không thay Netlify settings/deploy.

Browser thực tế `Chrome/157.0.8103.78`; first managed launch timeout, retry với `--no-sandbox --disable-dev-shm-usage` thành công. Browser startup/tool-selector failures không phải product failures. Một initial import attempt chọn summary thay button nên export cũ không được dùng làm wei proof; final exact-CSS/keyboard import và complete downloaded equality ở trên thay thế. Giữ `browser-import-initial-selector-mismatch.json` để không gán sai lượt proof.

- 3 presets × 6 viewports (1366×768,1440×900,1650×928,1920×1080,1024×768,390×844): 18 observed cases, document scrollWidth=clientWidth; loaded-font check đạt. Screenshots desktop/mobile/retry-results lưu kèm. Không claim human visual acceptance, full accessibility certification hoặc cross-browser.
- Native keyboard: menu Enter→Tab→Escape/return focus; preset Enter; eligibility Space invalidates result; JSON disclosure Enter; copy Enter. Clipboard actual page readback bằng full treasury address; không fake success. Rejected/stale clipboard paths nằm trong executed frontend tests, không gán thành real browser-denial proof.
- Browser render đủ bảy outcomes qua presets và imported ineligible/prepaid/overflow cases; unattempted summary hiện riêng; cumulative >uint256 không page error. `browser-additional-outcomes.json`, `browser-cumulative.json`, `browser-state.json`.
- Direct `/what-if` HTTP200 bằng curl; actual browser direct load và reload render đúng h1, reload fresh draft/no old result (cached document HTTP304). Không đổi redirect config.
- `browser-startup-network.json`: document/assets/runtime script và Netlify injected collaboration drawer có telemetry/CDP/Segment/Bugsnag requests. Đây không phải What-if SDK RPC/API calls; không báo cáo “zero network toàn trang”. Sau clear và consumer interactions, `browser-interaction-network.json` ghi 0 requests; presets/import/download tiếp tục chạy với offline emulation. Không observed consumer fetch/XHR/RPC, wallet connect/sign/send/topup thật.
- Source graph: WhatIfPage/data/results→pure `simulator/index.ts`; index không export/import snapshot adapter. Không snapshot bridge, Governor execute/Treasury disburse/transaction authorization từ result. User text được render như React text, không HTML injection; downloads là local Blob.
- Quan trọng: inherited WalletProvider nằm trên Routes vẫn có thể discovery/passive eth_accounts/eth_chainId/GOV reads khi đã có wallet và config, và inherited pending delegation status có thể tiếp tục khi đổi route. Không claim `/what-if` cô lập toàn bộ app khỏi mọi global wallet/RPC activity. Không dùng real wallet/provider/private key/seed/protected endpoint/live funds; configured real-wallet startup không được dynamic-test. Đây là limitation/PR69 boundary, không finding mới của consumer.

## Actual local commands và kết quả

Environment: Linux WSL2 x64, Node24.15.0, npm11.12.1; root TypeScript5.9.3; frontend TypeScript6.0.3/Vite8.3.4/Vitest4.1.12; Foundry1.8.5. Node ở `/tmp/node-v24.15.0-linux-x64/bin`, export PATH trước commands. Fresh checkout không tái sử dụng node_modules; frontend-only failure chạy trước root install.

| Command | Exit | Actual result / log |
|---|---:|---|
| `npm ci --prefix frontend` | 0 | locked clean frontend install; `frontend-install.log` |
| `npm run build --prefix frontend` trước root install | 2 | TS2307 ethers; `frontend-clean-build.log` |
| `npm ci` | 0 | locked root install; `root-install.log` |
| `npm run typecheck` | 0 | PASS; `root-typecheck.log` |
| `npm run build` | 0 | PASS; `root-build.log` |
| `npm run test:simulator` | 0 | 146 PASS /0 FAIL/0 SKIP; `simulator-tests.log` |
| `npm test --prefix frontend` | 0 | 665 PASS /0 FAIL/1 existing opt-in live SKIP; 38 passed files +1 skipped file; `frontend-tests.log` |
| `npm run lint --prefix frontend` | 0 | 8 inherited wallet warnings; `frontend-lint.log` |
| `npm run build --prefix frontend` sau cả hai installs | 0 | tsc-b + Vite PASS, existing >500kB chunk warning; `frontend-build.log` |
| `git submodule update --init --recursive` | 0 | pinned VM dependency closure; `submodules.log` |
| `npm run test:simulator:differential` | 0 | 10 Node PASS = parent+9 Treasury campaigns, not10 independent campaigns; `differential-local.log` |
| `node --import tsx /tmp/tv1-pr73-evidence/sdk-adversarial.mjs` | 0 | A–H PASS;71 expected rejections;34 prefix checks |
| `node --import tsx --input-type=module` downloaded-result equality harness | 0 | 3 complete actual-download JSON equality checks; `download-complete-equality.log` |
| `git diff --check d2a325fa HEAD -- frontend deploy .dockerignore` | 0 | focused product whitespace PASS |
| `git diff --check origin/Dev...HEAD -- simulator frontend contracts shared/abi deploy .github/workflows package.json package-lock.json tsconfig.json tsconfig.build.json .dockerignore` | 0 | broader product whitespace PASS |

Không cộng producer 55 focused tests vào 665 full suite. Không cộng prior review evidence, current local, browser cases, assertions và CI results thành tổng test mới. Không sửa assertions, skip tests hoặc nới timeout.

Differential thực thi production Treasury/BUD trong isolated Foundry VM, không RPC/fork/broadcast và không chứng minh Governor/Timelock eligibility. Full contract/BE suites không chạy lại vì ngoài consumer delta; test live API skip giữ đúng opt-in environment, không claim live pass.

## GitHub Actions / Docker evidence riêng

Actual fetched logs: `ci-frontend-raw.log`, `ci-simulator.log`, `ci-differential.log`, `ci-container.log`; metadata `pr73-final.json`, `ci-merge-provenance.json`. Các logs được kiểm cho actual checkout `d40bc2a…`, không suy từ event head.

- Frontend job run47041044199/job144029163950 FAILURE/exit2, ethers error trên; workflow chỉ lint/build, không Vitest. PR70 có test-CI integration riêng chưa nằm trong PR73; không gán CI test execution từ local suite.
- Simulator job144029162761 SUCCESS: actual146/0/0, root typecheck/build đạt.
- Differential job144029162458 SUCCESS: actual10/0/0 Node tests (parent+9 campaigns).
- Container job144029163820 SUCCESS: actual Docker frontend/backend builds và Compose smoke trong CI. Root production install + SDK/shared ABI COPY closure đã được bổ sung trong focused Docker diff, deny-by-default ignore có explicit admissions. Không engine/ABI copy sửa semantics.
- Local không có Docker/Podman, nên local image build **NOT RUN**; dùng actual current-source CI container log làm evidence riêng, không gọi đó là local PASS. Không sửa deployment để tự làm xanh.
- Netlify deployment success chỉ chứng minh preview deploy tương ứng, không thay frontend CI failure. Publish-images SKIP là điều kiện PR, không release acceptance.

## Remaining gates

1. TV3 remediation F73-TV1-01, locked clean CI typecheck/Vite build và actual new-HEAD logs.
2. TV3 remediation F73-TV1-02, add/delete/add default-name regression và re-review exact new delta.
3. PR69 dependency đã tiến lên HEAD khác; chọn integration source/peer acceptance riêng, không tự xem later PR69 changes đã được PR73 review này nhận.
4. Applicable PR62/PR69/PR70 peer/release/group decisions vẫn độc lập; offline consumer không đóng pinned/live/deployment policy gates.
5. Không self-approve SDK/toàn PR. Chỉ đăng scoped COMMENT sau người dùng kiểm bản nháp. Không submit gì trong lượt này.

| Review scope | Result | Evidence | Remaining gate |
|---|---|---|---|
| Provenance / SDK integrity | PASS scoped | merge parents; eight identical blob pairs; production boundary diff empty | Chọn dependency integration cuối |
| Treasury semantics A–F | PASS scoped | independent A–H prefix checks; local VM differential10/0/0 | Không phải Governor/Timelock/live authorization |
| Precision / validation / JSON | PASS scoped | G–H limits/rejections;3 actual downloaded complete equalities | Giữ public SDK contract ở remediation |
| Frontend state | PARTIAL — F73-TV1-02 | source line81 + actual preview collision | Unique generated plan names/regression |
| Offline consumer security / browser | PASS bounded | imports; actual outcomes/18 viewports/offline/network evidence | Inherited global wallet boundary, human/production gates riêng |
| Clean dependency / CI | FAIL — F73-TV1-01 | clean exit2 + actual CI TS2307; both-installs build0 | Root dependency install closure trong frontend CI |
| Docker | CI PASS / local NOT RUN | actual current-source image/Compose logs | Không suy local build đã chạy |
| Overall consumer disposition | COMMENT / PARTIAL | Hai findings; source-bound executed evidence | Remediation + exact-HEAD independent re-review; không toàn-PR approval |
