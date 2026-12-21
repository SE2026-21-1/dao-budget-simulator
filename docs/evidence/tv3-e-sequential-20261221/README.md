# TV3 — review độc lập E tuần tự, 21/12/2026

## Quyết định đã đăng

- [Scoped COMMENT review #138](https://github.com/SE2026-21-1/dao-budget-simulator/pull/138#pullrequestreview-6443835310), exact HEAD `0cd2c5e2b4aad7f2ccae135194eace06eeb82d60`.
- [Issue #20: TV3 ACCEPT E sequential deployment design](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7918238348), trong phạm vi frontend/ABI/manifest/D1/D6/FR03. Không cấp quyền vận hành hoặc thay quyết định của TV1/TV2/TV4.
- Dev review baseline `a612c025c6c87a399d10b92ac8e9f89f6e34157d`; #130 đã merge, không làm lại. Contract source, Foundry config/lock/dependencies không đổi từ `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.

## PASS source / PASS synthetic

Clone/worktree mới, không đụng checkout hoặc thay đổi local có sẵn. Node 24.15.0; Forge/Anvil 1.8.5; e17 build bằng Solidity 0.8.37, Osaka, optimizer 200, recursive submodules pin đúng revision. `forge build --skip test --skip script` thành công; warning upstream về identifier tương lai và lint timestamp/cast không phải lỗi compile.

```sh
# Tại worktree #138; source checkout riêng ở exact e17, đã build.
env -u SC10_CASE_FORK_ALLOW_RPC_READ_ONLY \
  SC10_OPTION_C_LOCAL=1 SC10_CASE_SOURCE_ROOT=/tmp/dao-e-source \
  SC10_CASE_ANVIL="$(command -v anvil)" \
  node --test tests/sc10-sequential.integration.mjs
# Tại Dev a612c02:
node --test tests/sc10-demo-payload.test.mjs
```

Biến tên cũ `SC10_OPTION_C_LOCAL` là prerequisite của helper offline dùng chung, không phải nghiên cứu/tối ưu C.

| Kiểm chứng | Kết quả quan sát |
|---|---|
| E integration | 1/1 PASS, fail/skip/cancel 0 |
| Funding / CREATE / grants / renounce / delegate / seed | 6 / 5 (nonce 6–10) / 5 / 2 / 4 / 10.000 BUD |
| Audit milestones | 6, 11, 16, 17, 18, 22, 23; K2, initcode, immutable/runtime, wiring, role và bootstrap event assertions |
| Governance demo | 7 thao tác; Executed 700 For, paid=true; Defeated 100 For, paid=false |
| Số dư cuối | Treasury 9.000 BUD; recipient 1.000 BUD |
| Giao dịch | 30 hash khác nhau; remote endpoint null; remote mutations 0 |
| Năm ABI đầy đủ | So canonical Interface fragments với năm artifact compiler e17: 5/5 khớp |
| #130 exact D1/D6 regression | 5/5 PASS: bảy field unsigned, original description UTF-8, requestId/hash/proposalId, Unicode/whitespace, mismatch/no-network/no-signer |
| Local elapsed / deployment | 22.637 / 21.343 ms; mining thủ công, không phải timing Sepolia |
| Read model | 12.417 RPC / 12.340 POST / 301.961 tCU; audit 244.941 tCU; không phải billing/qualification |

Raw evidence công khai/synthetic: `synthetic-evidence.tar.gz`, SHA-256 `f03b0efb9e47062738cd23a79754385f206196138b016e98290cb312892699e0`. Chứa output test, diagnostic manifest, năm ABI, audit/demo và transport report với đủ 30 hash. Không chứa raw signed transactions hoặc private key. Manifest/addresses trong archive **chỉ là test fixture**, không dùng production. Ledger seal cuối `6862c5bda94207facc76f60b5bdb74513923324bb2973b35158351df03ea2bd6`.

## Giới hạn được phát hiện, không che bằng kết quả PASS

`tests/helpers/sc10-case-fork.mjs:360–379` ở #138 kế thừa description văn bản thuần `caseId | Executed/Defeated | …`. Decode Governor.propose từ `synthetic-profile.json` demo[0]/demo[5]: encode lại giữ exact bytes nhưng `JSON.parse(description)` thất bại; `prepareDemoPayload` hiện tại từ chối đúng. Vì vậy:

- PASS hai kết quả governance, **không PASS FR03 JSON hoặc #130 importer trên cùng fixture**.
- #130 FR03-compatible fixtures riêng đạt 5/5; không khẳng định chúng có cùng payload với #138.
- Trước demo vận hành: tạo structured `{version:1,title,body}` trước, giữ nguyên bytes và derive lại requestId/descriptionHash/proposalId cùng mọi D1–D7 calldata phụ thuộc, rồi pin/review profile mới. Không sửa payload đã pin/ký hoặc nới parser. Form frontend thông thường vẫn RNG, không đổi.
- `sequential-manifest.json` là diagnostic envelope, không phải schema runtime/BE06 đủ điều kiện activation. Giữ exporter/schema hiện có cho handoff thật.

## SC10 tối thiểu từ TV3

Yêu cầu gốc: FR01–FR16, BR01–07, NFR05/07/08 và SC10 trong `docs/requirements/`. Phân loại:

- **A — frontend đúng:** đúng chain/five contracts/ABI/linkage/18 decimals/clock, exact description và calldata; state/eligibility/For/Against/Abstain từ chain; receipt thành công trước báo thành công; API canonical identity/publication, stale/error và khóa write khi incomplete.
- **B — handoff an toàn:** tested source/artifact, năm ABI/address/creation-block/hash/runtime identities; role/config audit; deployment ID nhất quán; operational manifest hoàn chỉnh và activation evidence được chấp thuận; BE06/replay + indexer/API cùng canonical H/hash và K/freshness; FE artifact/config provenance, smoke và rollback. Là gate cutover, không thêm gate chặn deploy contract.
- **C — policy bổ sung của nhóm:** custody/exact approvals, số lần NTS, bốn observation mỗi tx, segmentation, full replay mỗi gate, TTL/floors của executor. Policy đang có hiệu lực chỉ được thay theo thẩm quyền; TV3 không xóa hoặc nhận rủi ro thay.
- **D — implementation không ràng buộc frontend:** custom scheduler, thư viện/ngôn ngữ executor và cách bố trí file/segment/replay nội bộ. Không có yêu cầu frontend buộc giữ scheduler cũ, số lần NTS, bốn full observations, segment scheme, full historical replay từng gate hoặc TTL executor. On-chain voting/timelock deadlines và freshness không bị thay.

**HOLD live:** chưa Sepolia deployment/receipt, wallet extension/custody/approval/clock/NTS/fees/reserve/endpoint qualification, E post-sign guard/dynamic floor/recovery negatives, BE06→API→browser cùng deployment E, hosting activation/cutover. Prototype hai observation không tự thay policy. Không giao dịch thật, không secret, không production mutation. Thiếu deployment thật không ngăn ACCEPT thiết kế E trong phạm vi TV3.

## Frontend regression và browser/API integration

Frontend **chỉ thay đổi test/fixture**, không đổi production code hoặc làm lại #130:
`frontend/src/test/synthetic-deployment.json`, `chain/config.test.ts`,
`chain/deploymentReadiness.test.ts`, `chain/abiCompatibility.test.ts`.
Fixture synthetic chỉ phục vụ test, không phải runtime/activation manifest.
Kiểm missing/invalid/zero/alias năm địa chỉ, missing-code từng contract,
wiring/chain/ABI/RPC fail-closed, xác minh lặp/deferred, API/snapshot write guards,
selector/18 decimals và receipt Timelock.

- Hai invocation Vitest hẹp: **257 PASS/10 files**, và **506 PASS/18 files,
  1 optional live-test/file SKIP**. Không gọi đây là whole-suite hoặc live-test PASS.
  Danh sách command/file đầy đủ nằm trong `tv3-e-frontend-tests.log` và
  `tv3-e-frontend-callers.log`.
- `npm --prefix frontend run lint`: exit 0, giữ 8 wallet warnings có sẵn.
- `npm --prefix frontend run build` (`tsc -b && vite build`): PASS; warning chunk
  >500 kB có sẵn. Không dependency mới.
- Production FE source giữ **a612c02**. Đã download artifact Dev-push
  **50830230751**, artifact **17451315396**, ZIP **655550 bytes**,
  SHA-256 `9936e90f1bf68b6e150a3c177c4d8928727bd7562947c08dee3a9e3b1f7ab660`;
  digest API khớp, cả 10 dist-file checksums OK, `commit.txt` đúng a612c02,
  runtime mode `required`. Local default build không được gọi là CI release artifact.

**Browser workflow riêng, không gán thành cùng deployment của #138:**
tái sử dụng `scripts/check_qa07_e2e.mjs --serve` trên Anvil unforked **31337**,
PostgreSQL **18.4**, worker CLI/API/Vite thật, source product a612c02, K2.
Browser headless WebKit của omp, adapter EIP-1193 với accounts unlocked chỉ thuộc
Anvil disposable (**không MetaMask**, không private key thật). Không có Chromium
trong PATH; không cài dependency browser mới. Không chạy ca QA07 11.000/retry để
thay ca 1.000 được yêu cầu.

Qua form FR03 thật, tạo proposal A chi 1.000 BUD từ Treasury10.000; A400+B300
For qua UI, Queue qua UI, mine local qua ETA, Execute qua UI. Proposal Executed,
paid=true, Treasury9.000/recipient1.000. Tạo proposal thứ hai qua form bằng D,
D100 For qua UI, mine qua deadline: Defeated, paid=false; không có queue/execute
tx, không hiện nút queue/execute và số dư giữ nguyên. Snapshot API hai detail
và summary cùng **H53**,
hash `0x0e101d97c54b80f1a804e01d2ed11acd4d0b5e226334cfec5f7eaaffec601882`,
revision `72afd028-e724-41f6-8d36-3e2e2dc26770`.
`eth_call` bằng EIP-1898 `requireCanonical:true` tại hash đó đối chiếu
state7/state3, paid1/paid0 và cả hai số dư. Receipt thật status1 được giữ.
Dashboard phản ánh đúng một Executed, một Defeated và một khoản chi.

Quan sát reload vẫn đọc được proposal khi chưa nối ví; reconnect hoạt động.
Adapter test reset kết nối mỗi document, không dùng nó chứng minh persistence
của extension thật. API request-abort trong tab test tạo cảnh báo không kết nối,
giữ snapshot cũ có nhãn, không fallback fixture; bỏ fault rồi tải lại nhận
API Connected/database up/indexer synced/publication ready. Đã xem UI mobile390
và desktop1366; mobile không overflow ngang tại màn được quan sát.

`browser-evidence-final.tar.gz` SHA-256
`605e97ef4d368bd4e72386fba1d93fdce1cb02d17c9a2a7202afd30e829ef5ca`
chứa canonical API/receipt/manifest, DOM đã quan sát và hai ảnh được giữ.
**Giới hạn công cụ:** `page.screenshot({path})` WebKit trả PNG nhưng không lưu
path; đã report tool issue. Giữ ảnh mobile viewport trực tiếp và dashboard
khôi phục từ image bytes; các full-page capture trước đó không được giữ.
Không chạy lại workflow để giả bằng chứng còn thiếu. Một selector navigation sai
và selector submit không tồn tại gây timeout ở driver; sau inspect controls,
tiếp tục cùng hai proposal, không sửa app hoặc chế tạo state/receipt.

Những thao tác Against/Abstain/cancel/network switch và negative manifest được
kiểm bởi source/unit regression, không phải tất cả đều đã thao tác trong ca UI
hai proposal này. Chưa browser/BE06 cùng E11155111, chưa ví extension/Sepolia.

### CI container input correction

CI đầu của #139 tại `088ea59` có lỗi thực ở
[container job156923042336](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50843928292/job/156923042336):
TS2307 cho `shared/abi/{GovernanceToken,BudgetGovernor}.json` từ test mới.
Local checkout có đủ file nhưng Dockerfile chỉ COPY ba shared ABI.
Sửa tối thiểu `deploy/Dockerfile.frontend:14`: thêm đúng hai ABI có sẵn vào
build-stage COPY. Không đổi ABI bytes, runtime image logic hoặc production FE.
Không sửa/thu hẹp test hoặc bỏ test khỏi TypeScript build để né lỗi.

Kiểm hẹp sau sửa dùng directory disposable chứa đúng các COPY input của build
stage, dependency lockfile đã cài và `VITE_CONTAINER_RUNTIME=1 npm run build
--prefix <stage>/frontend`; output giữ trong `container-input-build.log`.
Đây là compile/bundle với input container, không giả Docker/Compose smoke local;
CI HEAD mới được theo dõi riêng trên PR. Kết quả CI đầu không bị đổi thành PASS.

Handoff cụ thể và artifact/runtime/rollback: [TV3 → TV4 checklist](../../tv3-e-sequential-handoff.md).
