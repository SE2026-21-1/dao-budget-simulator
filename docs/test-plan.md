# TV4 — Kế hoạch kiểm thử và ma trận nghiệm thu

## Nghiệm thu hiện hành — 26/12/2026

Đối chiếu trên Dev `544f02dcc87787af32733d26f5e5a64f1c38888f` và hệ thống đang chạy
(frontend `544f02dc`, backend `6fcfc19e`). **49/49 yêu cầu có bằng chứng kỹ thuật**; riêng nhãn testnet của FR11 chờ TV1 quyết định.
Nhóm chưa chốt bản phát hành: việc đó thuộc [#44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44) và [#52](https://github.com/SE2026-21-1/dao-budget-simulator/pull/52).

| Nguồn | Nội dung | Kết quả |
|---|---|---|
| CI Dev | [run 51855879769](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51855879769) | 11/11 job đạt |
| QA10 và E2E | [clone sạch, trình duyệt, reorg](evidence/qa10-clean-clone-20261226/README.md) | 28/28 bước đạt |
| Live TC01, TC02 | [7 giao dịch](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8076535084), [đối chiếu](evidence/release-20261226/tc-demo/verification.txt) | Đạt trên hai RPC |
| BE06 sau demo | [TV2, H12412093](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-8077835865) | 0 sai lệch |
| Trang và API live | [kiểm tra chỉ đọc](evidence/release-20261226/README.md) | 23/23, 20/20, 21/21 |
| PostgreSQL P0-C | [đối chiếu log](evidence/p0c-postgres-correlation-20261225/summary.md) | 40001 hai lần, đều thử lại được |

| ID | Yêu cầu | Bằng chứng |
|---|---|---|
| FR01 | Ví và mạng | E2E: sai mạng khóa nút ký, đổi mạng lại được. UI: `wallet.test.tsx`, `walletProviders.test.ts`. Live: đọc được khi chưa nối ví |
| FR02 | Quyền biểu quyết | `GovernanceToken.t.sol`, `testDelegateAfterSnapshotDoesNotCreateVotes`; live A có 400, B có 300 phiếu |
| FR03 | Tạo đề xuất | `BudgetGovernor.t.sol` (ngưỡng, target, selector, số tiền, người nhận); E2E tạo qua form; live hai proposal |
| FR04 | Danh sách, chi tiết | UI: 45 proposal chia 20/20/5, không lặp hay mất; API phân trang cố định snapshot; ID lạ báo rõ |
| FR05 | Bỏ phiếu | `testVotingWindowBoundaries`, `testDuplicateVoteRejectedAcrossEntryPoints`; E2E vote; live ba phiếu |
| FR06 | Kết quả, quorum | `testForPlusAbstainReachesQuorum`, `testTieDefeated`, `testInsufficientQuorumDefeated`; live 700 For đạt, 100 For không đạt |
| FR07 | Queue | `testCannotQueueActive`, `testCannotQueueDefeated`, `testQueueByNonHolderEmitsBatchOperationAndETA`; E2E và live TC01 |
| FR08 | Execute | `testExecuteAtETAminusOneReverts`, `testTC01ExecuteExactlyAtETAByNonHolder`, `testExecuteCannotRepeatAfterDone`; E2E và live |
| FR09 | Ngân quỹ | `testInsufficientBudgetRetriesSameReadyOperation`; E2E revert, nạp thêm, chi lại; live vào 10.000, ra 1.000, còn 9.000 |
| FR10 | Hủy khi Pending | `testCreatorCancelsPendingAndBlocksAllActions`, `testOtherWalletCannotCancelPending`; UI `governanceActions.test.ts`. Chưa bấm hủy trên Sepolia |
| FR11 | Dashboard | Live: 20 lượt mở trang ở 1366 và 390, số liệu khớp chain cùng block. **Tiêu chí ghi rõ “mô phỏng testnet” chờ TV1 quyết định**: giao diện hiện chỉ ghi “Sepolia” |
| FR12 | Phản hồi giao dịch | E2E: từ chối ký giữ form, revert hiện lý do, chỉ báo thành công sau receipt; UI `useTransaction.test.tsx` |
| FR13 | Thu sự kiện | BE02 103 + 21 test; chi một lần dù có cả Transfer và BudgetDisbursed; live đúng một khoản chi |
| FR14 | Checkpoint, reorg | BE07 trên máy sạch: SIGKILL giữa batch, reorg thật trên Anvil, vượt cửa sổ thì đòi rebuild |
| FR15 | Rebuild | BE06 trên Sepolia tại H12411211 và H12412093: `equal`, 0 sai lệch, đối chiếu chain PASS |
| FR16 | API đọc | `server.test.mjs` 9/9; live 21/21 kiểm tra; TV2 1.013/1.013 HTTP 200 |
| BR01 | Phiếu theo snapshot | `testBalanceTransferAfterSnapshotDoesNotChangeVoteWeight`, `testDelegateChangeAfterSnapshotDoesNotChangeVoteWeight`, INV04 |
| BR02 | Điều kiện thắng | Như FR06, thêm `testAbstainAloneCannotWin`, `testLossDespiteQuorumDefeated` |
| BR03 | Một khoản chi, một request | `testMultipleActionsRejected`, `testZeroAmountRejected`, `testTreasuryRecipientRejected`, INV01 |
| BR04 | Chỉ gọi `disburse` | `testWrongTargetRejectedOnDirectPropose`, `testWrongSelectorWithCorrectLengthRejected`, `testNativeValueRejected`, `testTrailingDataRejected` |
| BR05 | Không giữ chỗ quỹ | `testConcurrentProposalsDoNotReserveBudgetAndRetryAfterTopup`; E2E cùng operation |
| BR06 | Chỉ creator hủy khi Pending | `testCreatorCannotCancelActive`, `…Queued`, `…Executed`, `testOtherWalletCannotCancelPending` |
| BR07 | Queue và execute riêng | `testFor400Against300SucceedsWithoutAutomaticPayment`, `testExecuteWithoutQueueRejected`; live ví không giữ GOV gọi cả hai |
| NFR01 | Kiểm tra on-chain | 193/193 test contract; role audit K2 trên Sepolia; API không có khóa |
| NFR02 | p95 < 1 giây | 100 proposal, 1.000 vote, 10 client, 60 giây: p95 **29,6 ms**, 0 lỗi, 519 yêu cầu/giây (CI `544f02dc`, 4 CPU). Live: 235,5 ms |
| NFR03 | Mới trong 30 giây | 20 mẫu: tối đa **2,7 giây** (cùng lượt). UI báo chậm khi vượt ngưỡng |
| NFR04 | Phục hồi | BE08 ngắt RPC 31 giây rồi tự phục hồi; BE07 rollback; BE06 rebuild |
| NFR05 | Clone sạch | QA10: [28/28 bước](evidence/qa10-clean-clone-20261226/README.md) trên máy ảo GitHub mới |
| NFR06 | 390 và 1366, bàn phím | E2E điền form bằng bàn phím ở cả hai cỡ; live không tràn ngang; có trạng thái đang tải, lỗi, trống |
| NFR07 | CI và test âm | [CI `544f02dc`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/51855879769) đạt; 193 test contract, 1.027 test frontend (1 bỏ qua vì cần API ngoài) |
| NFR08 | Cấu hình, bí mật | Quét lịch sử Dev theo mẫu khóa và token: không có; có `.env.example`, manifest, `check_roles_sepolia.mjs` |
| TC01 | Thành công | Live: 700 For, chi 1.000, quỹ còn 9.000. Local: `governance-demo`, `testTC01ExecuteExactlyAtETAByNonHolder` |
| TC02 | Thiếu quorum | Live: 100 For, Defeated, không có operation. Local: `testInsufficientQuorumDefeated` |
| TC03 | Hòa hoặc thua | `testTieDefeated`, `testLossDespiteQuorumDefeated`, `testCannotQueueDefeated` |
| TC04 | Vote hai lần, biên thời gian | `testVotingWindowBoundaries`, `testDuplicateVoteRejectedAcrossEntryPoints`, `testVoteWithParamsCannotInjectWeightOrVoteTwice` |
| TC05 | Đổi token sau snapshot | `testTransferAfterSnapshotPreservesHistory`, `testDelegateChangeAfterSnapshotDoesNotChangeVoteWeight`, `GovernanceAttacks.t.sol`, INV04 |
| TC06 | Gọi thẳng | `testUsersAndFormerBootstrapCannotDisburseTreasury`, `testUserCannotScheduleSingleOrBatchDirectly`, `testUserCannotExecuteReadyOperationDirectlySingleOrBatch`. 10 ca Ready đơn lẻ là N/A |
| TC07 | Execute sớm hoặc lặp | `testExecuteAtETAminusOneReverts`, `testExecuteCannotRepeatAfterDone`, `testFuzzExecuteTamperingDoesNotConsumeReadyOperation` |
| TC08 | Calldata độc hại | `testGrantRoleSelectorRejected`, `testFuzzMalformedCalldataLengthRejected`, `testDirtyAddressPaddingRejected`, `testRoleChangingProposalRejectedAfterFinalBootstrap` |
| TC09 | Tranh quỹ | `testConcurrentProposalsDoNotReserveBudgetAndRetryAfterTopup`; `governance-demo` chi 7.000, thiếu cho 6.000, nạp 3.000 rồi chi |
| TC10 | Trùng requestId | `testTwoDistinctProposalsWithSameRequestPayOnce`, `testSecondProposalCanWinSharedRequestWhenExecutedFirst`; [replay hai DB](evidence/tv4-tc10-replay-20261216.json) |
| TC11 | Dừng giữa batch, reorg | BE07 trên máy sạch và E2E: 503 khi phục hồi, cursor cũ 409, dữ liệu nhánh cũ bị loại |
| TC12 | Rebuild tại H | BE06 Sepolia H12412093; `governance-database`, `recovery` trên máy sạch |
| TC13 | Sai mạng, từ chối, HTML | E2E sai mạng và từ chối ký; React hiện mô tả dạng chữ. MetaMask thật: [bằng chứng 23/11](evidence/tv4-20261123-real-extension.json) |
| TC14 | Deployer bỏ quyền, hủy | `testFormerBootstrapCannotRegrantTreasuryRoles`, `testFormerBootstrapCannotScheduleOrExecuteReadyBatch`; role audit Sepolia không đổi sau demo |
| INV01 | Một request trả một lần | `invariant_INV01_…`, 100 lượt × 50 thao tác |
| INV02 | Chi qua proposal đủ delay | `invariant_INV02_…`, cùng chiến dịch |
| INV03 | Số dư = vào − ra | `invariant_INV03_…`; live 10.000 − 1.000 = 9.000 |
| INV04 | Phiếu không vượt tổng cung | `invariant_INV04_…`, cùng chiến dịch |

Phạm vi cần biết:

- Bất biến chạy 100 lượt × 50 thao tác với một seed: kiểm thử hữu hạn, không phải chứng minh hình thức.
- E2E dùng ví giả lập trên Anvil. MetaMask thật có bằng chứng riêng ngày 23/11 trên bản cũ hơn.
- Giao dịch demo Sepolia gửi bằng script có ủy quyền, không bấm qua giao diện.
- 10 ca TC06 “Ready đơn lẻ” là N/A: Governor chỉ lập lịch theo batch, nên không thể tạo trạng thái đó.
- p95 và độ mới đo trên máy CI với chain local, không phải cam kết cho Sepolia.
- `npm audit` có 6 mục, không mục nào chạm tới hệ thống đang chạy; xem [báo cáo](report/tv4-qa-devops.md#rủi-ro-còn-lại).

---

> Từ đây đến hết tài liệu là hồ sơ lịch sử, giữ nguyên ngày và SHA. Khi khác với mục trên, dùng mục trên.
> Riêng [cách kiểm độc lập](#qa0810--cách-kiểm-độc-lập-trước-khi-ký-nhận) và [ca kiểm frontend OpenStack](#9-nghiệm-thu-frontend-openstack) vẫn dùng.

> **Đối chiếu 16/12/2026 — QA04 PARTIAL; QA08/10 chưa nghiệm thu bản nộp.**
> [PR100](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100): TV1/TV3 nhận
> phần thay đổi yêu cầu; TV2 ACCEPT đúng phạm vi `9265725`, F100-TV2-01/02/03
> RESOLVED. [Nhóm đã chốt yêu cầu R2](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7774090517), không phê duyệt triển khai.
> Xem §6 (L15) cho bằng chứng SQL mới hơn L13 và §7 cho cách kiểm độc lập.
> [Exact-revision requirements decision](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
> is separate from accepted Decision-v1 and completed individual dispositions;
> no repeated authority/current-wallet/own-evidence/risk-decision ACK is required.
> Architecture remains IMPLEMENTATION_PARTIAL, operational HOLD.
> [Canonical retained A/B/C scope](sc10-deployment-architecture.md): A Contract Release
> Readiness, B actual Sepolia Deployment Verification, C End-to-End Acceptance.
> D1 integration PR80/85/86/87 is complete at Dev c597d1e89; source integration
> does not close actual deployment, application or release acceptance. Read-only
> coordinator/export compatibility is separate from the proposed **NOT_EXECUTABLE**
> transaction-scoped policy. F97 OPEN/V7 STOP, D4 UNKNOWN/HOLD/prefix=null,
> TIMING_NO_GO, Q95 separate and TTL720 inactive remain. Historical continuity
> UNKNOWN/HOLD/prefix=null, recoverability UNCONFIRMED,
> LIVE_EXECUTION_NOT_VERIFIED, PR52 Draft and release HOLD are unchanged.
>
> **QA08 criteria unchanged:** NFR02 100proposal/1000vote,10clients/60s,p95<1s;
> NFR03 confirmed event→publication/API within30s under normal RPC; NFR06
> 390px/1366px and keyboard. Preserve accepted source/scenario measurements;
> no new p95/freshness/browser run is claimed. Distinguish source/CI, isolated
> local/synthetic, actual deployment, same-H application, final human/group
> release verdicts. Actual Sepolia manifest/K2/final roles/real-time
> Executed+Defeated/rebuild/API/UI remain mandatory, never replaced by Anvil.
>
> The09/12 snapshot and historical inventories below retain their original
> SHA/scope, not a fresh result or new operational checklist.

> **Mốc lịch sử 09/12/2026 — integration COMPLETE, whole QA/release PARTIAL.**
> [PR78 đã merge](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78) vào Dev
> **`970ef0e845c711487c26a76ced88f8f3eaa8c52b`**, giữ PR69/70 và tree đã accepted.
> [TV3 APPROVED6203455510](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#pullrequestreview-6203455510),
> F78-TV3-01 RESOLVED; owner-reported human visual accepted đúng candidate, không phải live/testnet acceptance.
> #19/#40/#41/#42/#43 CLOSED/completed đúng scope; không còn receiver/consumer-review/integration blocker cũ.
> #20 actual Sepolia và #44 selected-release/scope/manifest/acceptance vẫn thiếu; PR52 chưa là release approval.

Ngày snapshot tích hợp được giữ nguyên: **09/12/2026**; r2 cập nhật mapping/attribution,
không chạy lại campaign/tests hoặc chuyển evidence cũ thành selected-release PASS.
§6 là disposition hiện hành FR01–16/BR01–07/NFR01–08 → TC01–14/INV01–04.
[Inventory 80 nhóm tiêu chí](evidence/tv4-followup-20261129/qa/inventory.md) không phải80 testcases phải chạy lại.
Historical **188 PASS /10 N/A** giữ đúng hai source gốc; Ready(single) production-unreachable luôn **N/A**, không PASS.
Zero/P2-first có **một bounded R/A/U PASS** trên source CDC (§6), không còn chỉ receipt; không gán runtime đó cho Dev mới hoặc nâng toàn hệ thống từ CI.

TV1 sở hữu unit/fuzz contract và sửa contract; TV2 sở hữu SQL/indexer/API tests và sửa backend; TV3 sở hữu component/wallet/UI tests và sửa frontend. **TV4 là acceptance owner của mọi TC01–TC14, INV01–INV04**, sở hữu integration/E2E/attack/invariant, deploy/check-roles và tổng hợp evidence; không nhận thay unit tests của ba module. TV1 review deploy/attack, TV2 review replay/benchmark, TV3 review E2E.

## 1. Ranh giới bằng chứng lịch sử — 14–22/10/2026

Các hàng sau giữ source/kết quả của campaign cũ; giới hạn của chúng không phải danh sách implementation còn thiếu trên Dev09/12. Evidence/disposition hiện hành nằm ở §6.

| Mã bằng chứng | Nguồn thực sự / điều đã quan sát | Không được suy ra |
|---|---|---|
| E-SC01-H | [sc01-validation.md](sc01-validation.md): báo cáo 14/10, build, selector test và ABI/fixture đạt bằng dependency/compiler có sẵn; không phải clone sạch. Tên test/checker cũ trong báo cáo là lịch sử; đường hiện hành là `tests/unit/OperationAbiCompatibility.t.sol`, `scripts/check.py`. | Không chứng minh Treasury, Governor, Timelock, role hoặc giải ngân. |
| E-SC01-C | TV4 đã chạy đợt tích hợp: `FOUNDRY_PROFILE=ci bash scripts/ci.sh` đạt 2 ABI compatibility tests (fuzz 256) và checker SC01. Chỉ phạm vi ABI/calldata/event topic/fixture. SHA và run của bản bàn giao được ghi trên [PR #5](https://github.com/SE2026-21-1/dao-budget-simulator/pull/5). | Không đánh dấu TC01 hoặc NFR07 toàn hệ thống đạt. |
| E-BE01-H | [be01-checklist.md](be01-checklist.md), [fixture README](../fixtures/api/README.md): nguồn TV2 báo cáo PostgreSQL 18.4 migration/constraint đạt ở lần BE01 trước; fixture 123 JSON, 45 proposal, 20/20/5, timeline/regression. Log PostgreSQL nguồn ở đường TEMP ngoài repo trong checklist, không phải artifact CI hiện tại. | SQL constraints không phải resume/reorg/rebuild worker. Hash giao dịch trong fixture đều tổng hợp. |
| E-BE01-C | TV4 đã chạy `node scripts/check_be01.mjs`: 123 JSON, 45 proposal, 20/20/5, timeline và regression đạt. Checker **offline**, không RPC, không HTTP server, không indexer. Node local 22.23.3 chỉ là smoke bổ sung; chuẩn BE01/CI pin 24.15.0. | Không chứng minh FR13–FR16 runtime, p95, freshness hay migration trên máy hiện tại. |
| E-SC02-H | Nguồn `docs/sc02-tokens.md` tại SC02 `9a890a2084f10876e580d24589fa6cb0829c11f3`: tác giả báo 24 token tests, ba fuzz ×256; toàn suite nguồn 25 kể cả selector SC01. Đây là kết quả nguồn lịch sử. | Không lấy số 25 làm suite TV4 hiện tại. SC02 đã tích hợp ngày 21/10; kết quả mới ghi tại E-TV4-21. |
| E-SC02-C | TV4 kiểm chứng độc lập: [sc02-review.md](sc02-review.md), [sc02-local-smoke.json](evidence/sc02-local-smoke.json). Detached SHA trên: 24 token tests đạt, seed `0x20261020`, ba fuzz ×256; Anvil token-only deploy/receipt, supply/allocation/clock, delegation, historical lookup, transferFrom, undelegation và BUD transfer đạt. | BUD được chuyển tới **EOA nhận thử**, không phải Treasury. Chưa kiểm TC05 qua Governor, quorum hay INV04 toàn hệ thống. |
| E-BE01-CI | [Run 39457911277](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39457911277), commit `b2c32a06be39cfacb749cb9d305e462d8929bce0`: cả hai job thành công. Artifact ghi Node `v24.15.0`; PostgreSQL 18.4 cô lập chạy migration COMMIT và SQL checks `BE01 checks passed`, ROLLBACK; [stdout SQL nguyên bản](evidence/be01-ci-b2c32a0.txt). | Chứng minh fixture và ràng buộc SQL, không chứng minh worker/API/reorg/rebuild hoặc full NFR07. |
| E-SC03-C | [Review SC03](sc03-review.md), [19 receipt local thật](evidence/sc03-local-smoke.json) tại `7a0ab33`: 13 status1/6 status0, quyền/chi trùng/thiếu tiền/retry/role transitions và ledger. BE02 decode 7 Transfer/3 BudgetDisbursed thật. | Spender là EOA thử nghiệm trên Anvil tạm; không phải Governor→Timelock hoặc deployment cuối. |
| E-TV4-21 | [Kết quả local](evidence/tv4-local-verification-20261021.json), [stdout Foundry](evidence/tv4-foundry-20261021.txt): 58 passed, 0 failed/skipped; 3 Treasury-only invariant checks trong campaign100×50, seed `0x20261021`, oracle lịch sử độc lập. | Không nghiệm thu INV02/INV04, proposal/operation replay hoặc full governance chỉ bằng Treasury-only campaign. |
| E-BE02-C | `7a0ab33`, Node24.15.0: typecheck/build, 63 unit/RPC/decoder và 21 PostgreSQL18.4 storage/CLI tests đạt, không skip. Local dùng native cluster mới, đã dừng/xóa; [stdout backend](evidence/tv4-be02-20261021.txt). | Synthetic RPC+SQL không phải full receipt→projection/API. Native cluster không chứng minh Docker runner; xem E-TV4-CI-21. |
| E-TV4-CI-21 | [Push CI 39539691342](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39539691342), [PR CI 39539695150](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/39539695150): cả ba job thành công tại source `7a0ab33`; [metadata](evidence/tv4-ci-7a0ab33.json), [stdout Docker DB](evidence/be02-ci-7a0ab33.txt) ghi21/21, binding loopback và cleanup container/volume. | Không nâng NFR07 hoặc whole-system acceptance thành PASS; lỗi/interruption cleanup chưa có fault-injection evidence riêng. |
| E-SC04-L | [SC04 review](sc04-governor.md#tv4-kiểm-chứng-độc-lập-sau-tích-hợp-sc04--21102026), [real receipt](evidence/sc04-local-smoke.json), source `fcd01e5`: final-role real OZ Timelock/Governor; nhánh QA02 riêng5 receipt chi1000 BUD; campaign105 receipt (49 success/56 revert), snapshot/quorum/cancel/whitelist/delay/replay/budget retry. BE02 HttpRpc/readBatch:108 headers,61 raw/45 decoded/16 unknown/0 decode errors tạiH109. | Nhánh demo đã reset, không cộng vào ledger campaign13.000in/out. Không DB projection/API/UI/reorg/testnet hay toàn bộ biến thể TC. GOV chưa có registry BE02, chỉ raw receipt. |
| E-SC04-ROLE | [8 CLI probes](evidence/sc04-role-audit.json): deploy/audit đúng exit0; sai address/config/nonempty/overwrite/remote và holder lạ thật exit1. Bootstrap cố ý grant spender0x...0999 rồi renounce; audit full history chặn funding (Treasury0/F20000). | Fault injection lúc bootstrap còn admin không phải attacker capability sau final init. Manifest local không thay testnet; K2 là handoff policy, BE02 chưa tự enforce. |
| E-GOV-INV | Source `fb7d5c5`, [Foundry stdout](evidence/tv4-sc04-foundry-20261021.txt):142 passed/0 fail/skip,82 Governor unit,4 governance properties nhóm1 campaign100×50=5000calls; seed0x20261021,14actions, ghost allowances/checkpoints, in-sequence execute + sticky oracle. [Attack regression](../tests/attacks/GovernanceAttacks.t.sol): khác snapshot/approved transferFrom/allowance denial/shared request/budget retry,3successful execute. | Model5voter/4recipient/16request/24proposal; chưa signatures/ERC1271, aggregate100run coverage hoặc arbitrary-strategy liveness. Counter/state samples stdout là chuỗi cuối, không tổng100runs; transferFrom positive chứng minh bằng regression, không suy từ chuỗi cuối có0transferFrom success. |
| E-RAWSQL-22 | 22/10, [governance-storage.json](evidence/tv4-20261022/governance-storage.json): canonicalH109,108 headers/61 raw/45 decoded/16 unknown/0 decode errors lưu native PostgreSQL18.4 cô lập; exact headers/raw/payload/RPC, SQL BUD ledger13000in/13000out và2 paid requests khớp chain cùngH. Trigger lỗi header thứ hai rollback batch, giữ prior committed batches; scanner/CLI rerun idempotent; DB trống thứ hai raw replay cùng semantic digest `dcbccb018fe122d966cf0a6f2c42e32215ff873c01f6f62bd42184e5da7c1086`. | Không checkpoint/resume/reorg/K-confirmations/projection/state rebuild/FR15. CLI restart/rebuild exit2 kỳ vọng vì unknown init topics; GOV registry chưa hỗ trợ, dùng ABI cung cấp. |
| E-UI-22 | 22/10, [frontend-browser.json](evidence/tv4-20261022/frontend-browser.json):11 scenarios Chromium150 thật trên canonical root `fixtures/api`:20/20/5, exact ID/whitespace, filter7Executed/7Active, detail`61,000000000000000001 BUD`, empty/notfound, disabled form, loading3dynamic chunks/recovery, dev error/retry/disable, production bỏ qua injection; keyboard skip/Tab/Enter,4screens390/1366 không horizontal overflow;3PNG kèm báo cáo. | Browser fixture proof, không HTTP API/projection/wallet/form submit/UI→chain→API hoặc mọi variant TC13. |
| E-CANDIDATE-22 | Frontend snapshot nguồn `47f91d50b7a9104c027dbf05e7a862ddb69d31d0`, không git merge/commit/push; baseHEAD vẫn `5fbf615`, candidate chưa commit, source hashes tại [work summary](tv4-work-summary.md). Node24.15.0 lint0warnings/build đạt. Clean candidate clone baseline rồi overlay source, không copy node_modules/out/cache: clean installs, frontend lint/build, `scripts/ci.sh`142/142, fuzz256/invariant100×50 seed `0x20261021` đạt. | Cùng máy, compiler global sẵn; không independent other-machine acceptance. Native SQL mới khác Docker runner cấu hình workflow; không claim GitHub CI run mới22/10. Foundry lints hiện hữu không suppress. |

**Snapshot lịch sử22/10:** SC04 đã tích hợp, không còn thiếu Governor/Timelock local. E-RAWSQL-22 và E-UI-22 khi đó chưa có projection/HTTP API/reorg/rebuild/wallet/form thật/testnet. Các thiếu hụt implementation local này đã có evidence B/U/V/W/H và accepted receiver scopes ở §6; actual Sepolia và selected-release acceptance vẫn riêng. Không đổi source/receipt cũ thành run mới.

Quy ước: **BẰNG CHỨNG CỤC BỘ** không tự nâng TC/FR/NFR toàn hệ thống thành PASS. Unit82 và các đường E2E “dự kiến” trong snapshot21–22/10 là lịch sử; không dùng tên đường dự kiến làm blocker khi đã có harness/evidence accepted khác. Final-role proof lấy smoke/attack/invariant và audit history, không chỉ unit fixture giữ bootstrap.

## 2. Fixture độc lập, clock, reset và cấu hình

### F0 — khởi đầu chuẩn cho mỗi ca/biến thể

- Local chain riêng `chainId=31337`; `U=10^18`; mọi lượng bên dưới tính token, encode bằng số nguyên ×U. Không dùng Number/float cho tiền hoặc uint256.
- Account định danh local xác định: A=`0x00000000000000000000000000000000000000a1`, B=`0x00000000000000000000000000000000000000b1`, C=`0x00000000000000000000000000000000000000c1`, D=`0x00000000000000000000000000000000000000d1`; X (attacker/người bất kỳ)=`0x00000000000000000000000000000000000000e1`; Z (deployer)=`0x00000000000000000000000000000000000000e0`; F (funding)=`0x00000000000000000000000000000000000000f0`; R/R2 (recipient)=`0x00000000000000000000000000000000000000f1`/`0x00000000000000000000000000000000000000f2`. Đây là account fixture **dự kiến**, không địa chỉ deployment/receipt đã có. Unit dùng prank ví EOA; E2E dùng account local được kiểm soát và ghi mapping vai trò→địa chỉ thật trong manifest, không ký bằng địa chỉ tùy ý. Mỗi account có 100 native token local để trả gas; không tính gas vào ledger BUD.
- Deploy contract thật, lưu địa chỉ thực từ receipt (không gán Treasury vào EOA). GOV fixed supply 1.000U; A/B/C/D=400/300/200/100U; các ví khác GOV=0. BUD mint một lần 20.000U cho F rồi F transfer 10.000U vào Treasury: Treasury=10.000U, F=10.000U, R/R2/X/Z/A/B/C/D=0 BUD. Quét bao gồm Transfer cấp quỹ đầu tiên. Treasury không native balance dùng cho khoản chi.
- Sau deploy/seed, tại `t0−2`, A/B/C/D self-delegate, trừ override ghi rõ từng ca. Mine tại `t0−1`, rồi tạo proposal tại `t0=1800000000`; checkpoint đã **thành quá khứ** trước propose. GOV/Governor cùng ERC-6372 `mode=timestamp`. Không coi receipt delegate cùng timestamp là checkpoint quá khứ; gọi getPastVotes ở current/future phải bị từ chối. Governor threshold dùng checkpoint quá khứ theo implementation đã build (OZ chuẩn dùng `clock()−1`).
- Ngưỡng 50U; quorum 20% past totalSupply=200U; voting delay=60s, period=300s; minDelay timelock=120s. Mọi proposal mặc định A tạo, target duy nhất Treasury, value=0, calldata duy nhất `disburse(requestId,R,1000U)`. Với nhãn ca/biến thể `L`, requestId=`keccak256(UTF8("tv4:"+L))`; không dùng lại giữa ca ngoài TC10. Description mặc định nguyên văn `{"version":1,"title":"Chi ngan sach DAO","body":"Khoan chi mo phong cho nghiem thu TV4."}`. Đây là bytes của fixture kế hoạch; evidence phải giữ bytes gửi thật. Consumer form/description/request generation đã có U/W và review I78 (§6), không còn blocker “chờ có form”.
- Proposal mới Pending, vote totals=0, `hasVoted=false`, request chưa paid, operation chưa schedule; không giữ chỗ ngân sách. `S=proposalSnapshot=t0+60=1800000060`, `D=proposalDeadline=S+300=1800000360`. Phải đọc lại S/D từ contract và assert giá trị, không chỉ tính ở test.
- Chuỗi thành công chuẩn G(L,amount,recipient): propose tại t0; A/B For tại S+1/S+2 =>700U For; tại D+1 state Succeeded; X queue qua Governor tại `q=D+1` (local test cho phép cùng timestamp sau eth_call), đọc operationId/salt/predecessor thật và `E=proposalEta=q+120=1800000481`; X execute qua Governor tại E. E2E có block timestamp thực khác thì dùng q/E thực, assert E≥q+minDelay. Không impersonate Governor/Timelock để tạo giải ngân hợp lệ.

### Biên thời gian bắt buộc

| Clock được mine chính xác | State/hành vi kỳ vọng cho OZ 5.4.0 timestamp; phải đối chiếu Governor thật |
|---|---|
| S−1, S | Pending; vote revert; tại S vẫn chưa truy vấn checkpoint S như quá khứ được. Creator còn được cancel Pending. |
| S+1 | Active, đọc past votes ở S được; vote được với trọng số snapshot. |
| D | Active, vote lần đầu còn được. Queue chưa được. |
| D+1 | Succeeded hoặc Defeated theo tally; vote revert. |
| E−1 | Queued/Waiting, execute revert. |
| E | Queued với operation Ready; execute được nếu đủ các điều kiện khác. Thành công mới chuyển Executed. |

Test dùng **timestamp của block chứa giao dịch**, không timestamp trước khi gửi rồi để automine tăng ngoài ý muốn. Mỗi biên khôi phục fixture riêng để phiếu trước đó không làm nhiễu. Ready không là proposal state; revert không sinh Failed/Expired. Nếu Governor tích hợp khác các biên trên, coi là điểm cần review TV1 và cập nhật mọi consumer đồng bộ, không sửa oracle theo kết quả để cho qua.

### Reset và manifest là điều kiện chạy

- **R0 (contract):** redeploy/seed F0 cho từng TC và từng biến thể; hoặc snapshot sau F0 rồi revert, tạo snapshot mới sau mỗi lần revert. Reset timestamp, token/delegate checkpoints, paidRequests, operations, proposal/vote totals và native funding. Không dùng state TC trước làm setup TC sau; helper G chỉ tái tạo dữ liệu trong chính fixture đó.
- **R1 (backend):** chain F0 mới + PostgreSQL database cô lập mới từ migration; ghi deployment scope riêng, reset worker/checkpoint/revision và cache. SQL checks transaction/ROLLBACK không thay cho reset chain. Không xóa DB đang phục vụ/người dùng.
- **R2 (UI):** R1 nếu E2E thật, ví local map account đúng; xóa cache/cursor/session theo scope, trả mạng/ví và form về đầu. Kịch bản mock phải gắn nhãn mock, không thay E2E thật.
- Manifest thật bắt buộc có chainId; GOV/BUD/Treasury/Governor/Timelock addresses và deployment block **từng contract** cùng mốc quét sớm nhất; ABI version/hash từ compiler; commit SHA; compiler/EVM/optimizer/dependency lock revision; 18 decimals/supply/phân bổ; threshold/quorum/delay/period/minDelay/clock; K=2; mapping ví/roles; txHash deploy/seed/renounce. Không lưu private key hoặc RPC secret. Local tăng thời gian được; testnet phải chờ thật và dùng đúng commit đã kiểm.
- Check-roles phải exit nonzero khi sai địa chỉ/holder/minDelay/token links, kiểm tra zero address và tất cả ví demo/deployer. Bằng chứng danh sách role phải đối chiếu grant/revoke history từ deploy và `hasRole`, không chỉ kiểm một holder mong đợi rồi kết luận không có holder khác.

| Contract/role | Holder duy nhất sau init |
|---|---|
| Treasury SPENDER_ROLE, DEFAULT_ADMIN_ROLE | TimelockController |
| Timelock PROPOSER_ROLE, EXECUTOR_ROLE, CANCELLER_ROLE | BudgetGovernor; EXECUTOR không mở cho zero address |
| Timelock DEFAULT_ADMIN_ROLE | chính TimelockController |

Z đã renounce admin ở cả Treasury/Timelock; X/A/B/C/D/F/R không có role chi/quản trị. Bất kỳ ví có gas vẫn được queue/execute **qua Governor**; không mâu thuẫn việc chỉ Governor có role trực tiếp ở Timelock.

## 3. Ma trận TC01–TC14

Mỗi mục ghi module owner; **TV4 acceptance owner** áp dụng riêng cho từng mục. Setup/hành động là required case shape, không tự là actual run. Evidence21–22/10 bên dưới giữ lịch sử, disposition mới đọc cùng §6 và inventory theo channel. Khi bị revert, phải assert không có log chi được commit, recipient/quỹ không đổi và state/request/operation không bị tiêu thụ trái phép; lưu decoded custom error từ ABI thật hoặc revert trace. Tên lỗi riêng trong SC01 chỉ là đề xuất, không được giả làm ABI đã triển khai.

### TC01 — Luồng thành công và dữ liệu đọc

- **Map:** FR02–FR09, FR11–FR13, FR16; BR01–BR05, BR07; NFR01. **Owner:** TV1 contract; TV2 projection/API; TV3 UI; TV4 acceptance.
- **Setup/reset:** R0+R1+R2/F0, G(TC01,1000,R), A/B/C/D past votes=400/300/200/100U; R=0, quỹ=10.000U; bắt đầu Pending t0, không dùng fixture API giả.
- **Hành động:** người xem chưa nối ví xem dữ liệu; A tạo qua form rồi script đối chiếu description bytes/hash/proposalId với ProposalCreated. A/B vote For khi Active; X thử queue trước kết quả (revert), queue D+1 và execute E qua Governor; theo dõi indexer/API/UI tại H đã đủ K.
- **Kỳ vọng quan sát:** VoteCast A400/B300, tally For700/Against0/Abstain0U, quorum200U; Succeeded không tự chuyển tiền. ProposalQueued + CallScheduled có operationId/ETA đúng, trước execute quỹ vẫn10.000U. Receipt execute status1, ProposalExecuted + CallExecuted + `BudgetDisbursed(requestId,R,1000U)` và đúng BUD Transfer Treasury→R1000U; paid=true, operationDone=true, state Executed; Treasury9000U/R1000U/F10000U. Tại cùng H API/UI totalIn10000U,totalOut1000U,balance9000U, một khoản chi không đếm Transfer+BudgetDisbursed hai lần; description/S/D/ETA/txHash và activity khớp chain.
- **Test/evidence:** E-SC04-L `demo1000` đạt contract-only G với A+B700,5 receipt và9000/1000/10000; final roles audit. E-RAWSQL-22 thêm raw chain→SQL/ledger cùngH109 của campaign khác; E-UI-22 là public fixture, không nối receipt/demo/SQL. **Hiện hành:** B/U/W/H đã có projection/HTTP/wallet/form/same-H local pipeline accepted; không còn blocker thiếu các module đó. Còn exact TC01 form+700For+1000BUD same-H R/A/U trên selected release; W là400For/11000BUD/retry, không thay case này. `tests/e2e/GovernanceFlow.t.sol` là tên kế hoạch cũ, không điều kiện phải tạo thêm harness. Demo F0 đã reset, không trộn ledger campaign.

### TC02 — Thiếu quorum và vai trò Abstain

- **Map:** FR05–FR07; BR01–BR02, BR07; NFR01. **Owner:** TV1; TV3 hiển thị tally; TV4 acceptance.
- **Setup/reset:** R0/F0 riêng mỗi biến thể, A propose1000U/R tại t0, tất cả totals0/quỹ10000U/request unpaid.
- **Hành động/kỳ vọng:** (a) D For100U tại S+1; đến D+1 Defeated vì100<200, queue và execute revert, quỹ10000U/R0/request unpaid. (b) F0 mới: D For100U, C chuyển100 GOV cho X **trước S**, X self-delegate trước S; X Abstain100U sau S, C không vote. For100+Abstain100=200 đạt quorum, Against0 => Succeeded D+1; X queue được. Đối chiếu snapshot C100/X100, không mượn quyền ngoài1000U. (c) F0 mới: C Against200U và D For100U, tổng tham gia300 nhưng For+Abstain100<200 => Defeated; Against không góp quorum. Mỗi VoteCast/tally đúng support0/1/2 và weight.
- **Test/evidence:**82 unit Governor có quorum/For+Abstain/Against; E-SC04-L có low-quorum/tie/abstain-only và For100+Abstain200. H-a giữ accepted historical campaign. **Hiện hành:** contract scope accepted; missing claim là exact ba nhánh F0 với receipt/same-H API/rendered tally trên selected release, không phải thiếu Governor/consumer review. Không dùng một outcome400For của W thay ba nhánh.

### TC03 — Đạt quorum nhưng hòa/thua

- **Map:** FR05–FR08; BR02, BR07; NFR01. **Owner:** TV1; TV4 acceptance.
- **Setup/reset:** R0/F0 từng nhánh; tại t0−2 A chuyển200 GOV cho X và X self-delegate (A còn200U); mine checkpoint trước t0. B300/C200/D100, supply1000/quỹ10000U. A đủ threshold và propose1000U/R.
- **Hành động:** nhánh hòa A For200U, C Against200U; nhánh thua reset rồi A For200U, B Against300U; vote tại S+1 trở đi, đọc state D và D+1, X queue/execute.
- **Kỳ vọng:** quorum đạt200U cả hai; tại D còn Active, D+1 Defeated vì For≤Against; queue/execute revert, không operation được schedule/chi, paid=false, quỹ10000U/R0; UI tách rõ quorum đạt và kết quả thất bại.
- **Test/evidence:** unit `testTieDefeated`/`testLossDespiteQuorumDefeated` đạt trong E-GOV-INV; E-SC04-L có For400=Against400 và queue bị chặn. H-a giữ historical acceptance. Còn exact tie/loss R/A/U selected-release claim; không dùng fixture BE01 hoặc một success run để đánh toàn bộ TC03 PASS, không yêu cầu chạy lại campaign H-a.

### TC04 — Một phiếu và các biên snapshot/deadline

- **Map:** FR02, FR05–FR07; BR01–BR02; NFR01. **Owner:** TV1, TV3 guard UI; TV4 acceptance.
- **Setup/reset:** R0/F0 và A propose tại t0 cho từng biên, Treasury10000U/R0/request unpaid; X0 GOV. Không giữ phiếu từ biến thể khác.
- **Hành động/kỳ vọng:** A vote tại S−1/S revert, totals0/hasVoted(A)=false. A vote lần đầu S+1 hoặc D thành công weight400U, hasVoted=true; lần hai đổi support hoặc lặp cùng support revert, totals không đổi. Vote lần đầu D+1 revert; tại D queue revert. X vote khi Active với weight0 không làm tăng tally (nếu implementation cho nhận phiếu thì VoteCast0, nếu chặn thì ghi error và xác nhận không tăng); không đặt quyền từ số dư hiện tại. Tại S chỉ Pending, S+1 Active; tại D còn Active, D+1 Succeeded nếu A For400U hoặc Defeated nếu không phiếu. Từng giao dịch có timestamp/receipt/trace; không chỉ kiểm UI nút disable.
- **Test/evidence:** E-SC04-L lưu vote tạiS bị chặn, vote tạiD thành công, queue tạiD/late vote bị chặn, double-vote và zero snapshot weight. Unit Governor bổ sung các biên trong E-GOV-INV. Bounded contract/H-a scopes và consumer guards đã accepted đúng phạm vi; còn full per-boundary R/A/U selected-release claim, không còn blocker thiếu Governor/UI implementation hoặc peer disposition I78.

### TC05 — Attack chuyển token/đổi delegate sau snapshot

- **Map:** FR02, FR05–FR06; BR01–BR02; NFR01; INV04. **Owner:** TV1 unit token/voting; TV4 attack/acceptance.
- **Setup/reset:** R0/F0; nhánh a A/B/C/D self-delegate; nhánh b D **không delegate trước S** nên D past votes0 dù balance100U. A propose1000U/R, bắt đầu Pending t0, X past votes0, quỹ10000U.
- **Hành động:** a tại S+1 A vote400U For rồi transfer400U A→X, X self-delegate; B đổi delegate sang X sau S, X thử vote cùng proposal. b reset rồi D self-delegate sau S, D vote. Thêm biến thể transferFrom đã approve để bao phủ cùng đường cập nhật votes.
- **Kỳ vọng:** a current votes X700U/A0/B0 nhưng `getPastVotes(A,S)=400U`, B300U, X0; phiếu X không tăng tally (0 hoặc revert theo ABI), B vẫn có quyền snapshot300U nếu vote; cuối For≤1000U, không đếm lại400 của A. b D snapshot0, delegation muộn không thêm100U. Paid=false/quỹ10000U/R0 nếu không execute; DelegateChanged/DelegateVotesChanged/Transfer và VoteCast liên kết đúng timestamps. Không khẳng định chống mua phiếu trước snapshot hoặc Sybil ngoài phạm vi.
- **Test/evidence:** E-SC04-L có receipt snapshot attack A400/B300 chuyển/delegate sang caller700, caller vote0; [`GovernanceAttacks.t.sol`](../tests/attacks/GovernanceAttacks.t.sol) kiểm hai snapshot độc lập, direct transfer/redelegate/undelegate và approved transferFrom/allowance denial với ghost oracle. Lệnh nguồn `forge test --match-path tests/attacks/GovernanceAttacks.t.sol -vvvv` không được chạy lại trong đối chiếu này. Contract/peer/H-a historical acceptance giữ nguyên; clean selected-release per-vector receipt/API/UI claim còn thiếu, không thay Governor bằng token-only proof.

### TC06 — Attack gọi thẳng Treasury/Timelock

- **Map:** FR07–FR09; BR03–BR04, BR07; NFR01, NFR08; INV02. **Owner:** TV1 unit access control; TV4 attack/acceptance.
- **Setup/reset:** R0/F0 roles đã renounce đúng bảng; X không role, Treasury10000U/R0/request unpaid, t0 không có proposal/operation. Nhánh trực tiếp execute dùng thêm G tới Queued/Ready hợp lệ sau reset để thử operation thật.
- **Hành động:** X gọi `Treasury.disburse`, Timelock `schedule`/`scheduleBatch` với delay0 và120, `execute`/`executeBatch` trên operation hợp lệ; X thử cấp SPENDER/PROPOSER/EXECUTOR/CANCELLER/admin cho mình và mở executor zero. Sau đó X queue/execute đúng đường Governor như positive control.
- **Kỳ vọng:** tất cả đường trực tiếp/role trái quyền revert với AccessControl error account/role đúng; không CallScheduled/CallExecuted/BudgetDisbursed được commit, không đổi role/paid/quỹ. Với positive control Governor, X hợp lệ dù không role trực tiếp: chi1000U, quỹ9000U/R1000U. Không giả mạo Timelock để tạo positive control.
- **Test/evidence:** E-SC04-L có final-role audit, outsider/former-deployer direct disburse/schedule/scheduleBatch(delay0/120)/execute/executeBatch và grant/open-executor denial; positive execution qua Governor thật. E-SC04-ROLE kiểm complete holder sets/fault fixture. Contract peer scope/H-a đã accepted, không còn chờ review attack không đổi. Full actor×state R/A/U selected-release claim còn riêng; **10 Ready(single) N/A** theo disposition §6, không giả operation Ready single bằng extra grants/impersonation.

### TC07 — Attack execute sớm/lặp

- **Map:** FR07–FR09, FR12; BR03, BR05, BR07; NFR01; INV01–INV02. **Owner:** TV1, TV3 phản hồi receipt; TV4 attack/acceptance.
- **Setup/reset:** R0/F0, G(TC07,1000,R) dừng sau queue q=D+1, operation pending E=q+120, quỹ10000U/R0/request unpaid. Các lần thử nằm cùng ca có chủ ý; biến thể sai description reset riêng.
- **Hành động/kỳ vọng:** X execute E−1 qua Governor revert, state vẫn Queued, operation Waiting, paid=false và không tiền ra. Tại E operation Ready (không state Ready), execute thành công chính xác1000U, state Executed/done/paid=true, quỹ9000U/R1000U. Execute lần nữa E+1 revert, không log chi thứ hai hoặc thay balance/request. Queue/execute với descriptionHash đổi do parse/stringify/khoảng trắng khác phải không điều khiển operation gốc; gốc vẫn retry được bằng nguyên bytes đúng.
- **Test/evidence:** E-SC04-L lưu q/E, operation salt/hash độc lập, exact E−1 revert/E success/replay denial; tampered-description queue bị chặn, unit Governor có execute tampering. Contract/H-a accepted scopes giữ nguyên. B/U/W đã có API/UI/receipt consumers, nhưng receipt0 thiếu quỹ của W không chứng minh early/replay/tampering; còn exact per-vector selected-release R/A/U claim. Ready không là proposal state.

### TC08 — Attack payload ngoài phạm vi và ngưỡng tạo

- **Map:** FR03, FR07–FR08; BR03–BR04, BR06; NFR01; INV02. **Owner:** TV1 validator on-chain; TV3 form validation; TV4 attack/acceptance.
- **Setup/reset:** R0/F0 từng input; A đủ400U past votes, X0; Treasury10000U/R0/request unpaid, t0 chưa proposal. Nhánh threshold chuyển49U GOV từ A→X và X self-delegate ở t0−2, mine quá khứ trước propose; A còn351U. Thêm nhánh X50U để chứng minh biên threshold hợp lệ; nhánh delegate cùng timestamp chưa có checkpoint quá khứ phải từ chối khi quyền quá khứ<50U.
- **Hành động:** bỏ qua UI, gọi propose chuẩn với 0 hoặc2 actions, mảng độ dài lệch; target BUD/EOA/Timelock thay Treasury; selector transfer/grantRole/updateDelay thay disburse; native value1 wei; calldata quá ngắn/ABI hỏng; recipient zero hoặc Treasury; amount0; payload đổi role/tham số. Gửi từng input độc lập, cùng request bytes32 không dùng làm lý do chặn thay kiểm tra payload.
- **Kỳ vọng:** mỗi input sai revert ở Governor on-chain, không ProposalCreated/operation, không role/config/balance/paid đổi. Threshold49U và checkpoint chưa quá khứ bị từ chối,50U và payload hợp lệ tạo Pending/ProposalCreated đúng; số dư không bị trừ. Mô tả/title UI biên nằm §5 Q-UI, không giả contract có validate độ dài text khi chưa chốt ABI. Không tự cấm requestId zero vì requirements không cấm.
- **Test/evidence:** E-SC04-L có10 malformed/payload restriction transactions và proposer0votes denial;82 unit có49/50 threshold, zero request, truncated/dirty/trailing calldata. Contract/H-a scopes và form/consumer I78 accepted đúng phạm vi, không còn blocker thiếu whitelist/form review. Còn exact per-payload/threshold R/A/U selected-release claim; zero request hợp lệ, không thêm production restriction để lấp evidence.

### TC09 — Tranh số dư, revert nguyên tử, nạp rồi retry

- **Map:** FR07–FR09, FR11–FR13; BR03–BR05, BR07; NFR01; INV03. **Owner:** TV1 contract; TV2 ledger; TV3 UI; TV4 acceptance.
- **Setup/reset:** R0+R1/F0; P1 chi7000U→R, P2 chi6000U→R2, request khác nhau, A tạo tại t0 (cùng timestamp local có thể nhiều tx); mỗi P có A+B For700U, S/D đọc riêng; cả hai queue sau D, E1/E2 đủ120s. Tổng đề xuất13000U>quỹ10000U vẫn tạo/queue được; F10000U/R/R2=0.
- **Hành động/kỳ vọng:** X execute P1 khi Ready => Treasury3000U,R7000U, P1 Executed/paid1=true. Execute P2 khi Ready thiếu3000U => toàn tx revert, Treasury3000U/R2=0, paid2=false, P2 Queued/Ready, operation2 chưa done; không event chi được commit, **không Failed**. F transfer3000U vào Treasury => F7000U/quỹ6000U; retry **cùng P2/operation2/request2** thành công => Treasury0, R2 nhận chính xác6000U, R giữ7000U, F7000U. Ledger tại H totalIn13000U,totalOut13000U,balance0; revert không tăng tổng chi hay paid. Không recreate proposal để né retry.
- **Test/evidence:** E-SC04-L có đúng competing7000/6000, quỹ10000, topup3000, retry cùng proposal/operation/request và chain ledger13000in/out. Attack regression khác snapshots/shared request giữ ledger riêng. B/U/W/H đã có same-H API/UI local retry accepted; **còn exact7000/6000 R/A/U selected-release claim**, không phải blocker thiếu projection hay Governor. W11000/topup2000 không đổi thành exact TC09.

### TC10 — Attack hai proposal cùng requestId

- **Map:** FR03, FR08–FR09, FR13; BR03–BR05; NFR01; INV01. **Owner:** TV1 paid-request unit; TV2 linkage/dedup; TV4 attack/acceptance.
- **Setup/reset:** R0+R1/F0; request chung=`keccak256(UTF8("tv4:TC10"))`; P1 chi1000U→R, P2 chi2000U→R2, descriptions khác nguyên bytes nên proposalId khác; cả hai A+B For700U và queue đúng delay, quỹ10000U. Nhánh khác reset rồi dùng bytes32(0), không mặc định cấm zero.
- **Hành động/kỳ vọng:** execute P1 trước => quỹ9000U/R1000U, paid=true, P1 Executed. Execute P2 sau ETA revert vì request đã trả dù đủ9000U, P2 vẫn Queued/operation chưa done, R2=0, chỉ một Transfer/BudgetDisbursed thành công cho request. Reset rồi đảo thứ tự: P2 thành công2000U, P1 bị chặn => quỹ8000U/R2=2000U/R0. Phân biệt uniqueness proposalId với thanh toán requestId; không vô tình kiểm hai lần cùng operation thay cho TC10.
- **Test/evidence:** E-SC04-L có distinct proposalId/operationId dùng chung request và retry sau thiếu ngân sách. PR [#60](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60) thêm reverse-order `testSecondProposalCanWinSharedRequestWhenExecutedFirst` và zero-request `testZeroRequestIdCanBePaidOnlyOnceAcrossProposals` với final roles. Historical `forge fmt --check tests/integration/TimelockGovernance.t.sol` và `FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 forge test --match-path tests/integration/TimelockGovernance.t.sol -vv` đạt **40/40** trong candidate cô lập; exact head `9d1d05f305bd5ed51c8bbdc670523a9eb1dbac45` có [PR44924767566](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44924767566)/[push44924760670](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44924760670) PASS. H-b bốn historical orders giữ source riêng. **Hiện hành Z30:** zero/P2-first một bounded raw receipt + same-H SQL/API/rendered UI + native paid-preflight/no-send PASS trên CDC (§6), supersedes “chưa có receipt/API/UI” cho đúng một biến thể. Hashed/P1-first, hashed/P2-first và zero/P1-first clean selected-release R/A/U claim chưa có; không nâng toàn TC10 hoặc cộng Z30 vào188.

### TC11 — Crash/restart, RPC lỗi và reorg

- **Map:** FR09, FR11, FR13–FR14, FR16; BR05; NFR03–NFR04. **Owner:** TV2 indexer/API/SQL tests; TV4 integration/acceptance.
- **Setup/reset:** R1/F0+G(TC11,1000,R) trên chain local riêng; K=2, database sạch, headers mọi block kể cả rỗng; fix batch range/checkpoint trước batch và cửa sổ hash W đã chốt trong run config. Quỹ chain sau G9000U/R1000U. Thêm nhánh snapshot chain trước G để tạo reorg canonical thay thế không có chi.
- **Hành động:** ngắt worker (i) sau raw logs trước projections, (ii) sau projections trước checkpoint/COMMIT, (iii) sau COMMIT trước acknowledge; restart cùng DB, scan lại batch. Tiêm lỗi RPC trước/giữa batch và decode lỗi. Reorg trong W bằng local fork/revert rồi mine nhánh thay; restart kiểm checkpoint hash, rollback đến common ancestor A rồi quét lại. Ca riêng vượt W phải không tìm được ancestor và yêu cầu rebuild.
- **Kỳ vọng:** trước COMMIT batch rollback cả checkpoint/projection; sau COMMIT replay không trùng/mất. Key chainId+txHash+logIndex duy nhất, lưu blockHash/raw topics/data và kiểm conflict khác payload/hash, không DO NOTHING che reorg. Checkpoint không vượt dữ liệu đã commit hoặc head−2, kể cả block không event. RPC retry có backoff theo config ghi trong evidence, không hot-loop/advance giả. Nhánh bị thay không còn log/vote/payout/count; revision/cursor cũ bị invalid; số dư rebuilt trên nhánh thay=10000U/R0 nếu chi bị orphan. Vượt W: health not_ready/rebuild_required, ngừng phục vụ dữ liệu mới như canonical, không đoán checkpoint hay tiếp tục advance.
- **Test/evidence lịch sử:** E-BE02-C synthetic RPC/storage/CLI; E-RAWSQL-22 rollback/idempotent scanner/CLI không phải kill-point resume. BE08 push [44929254569](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44929254569) FAIL test-oracle `rpc_outage`; retry IDs từ tối đa4 readers interleave hợp lệ, [PR44929259785](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44929259785) cùng SHA PASS. Group-by-ID fix có11/11 regression và artifact replay PASS; source `e7eb2bae638b45b9eeec532adf0b431871c6d02c` [PR44931330317](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44931330317)/[push44931324667](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44931324667) PASS, release publication SKIP theo condition. **Hiện hành:** B/U/T/P/F29 accepted recovery/K2/reorg/503/409/backoff/final-trace scopes supersede blocker implementation cũ. Còn mở rộng exact phase×failure×UI selected-release claim nếu được chọn; không mở lại #18/BE07/BE08 hoặc lặp accepted campaigns.

### TC12 — DB trống và rebuild cùng H

- **Map:** FR04, FR06–FR09, FR11, FR13–FR16; BR01–BR05, BR07; NFR01, NFR04. **Owner:** TV2 rebuild/historical query tests; TV1 đối chiếu contract; TV4 acceptance.
- **Setup/reset:** R1/F0 mới; chốt H là block có timestamp `t0+1000`, rồi mine thêm2 block để H đủK. Tạo8 proposal A sở hữu, mỗi khoản1000U→R, nhãn/request/description riêng: Executed tạo t0 và chạy G (chi duy nhất1000U); Queued Waiting tạo t0+100, queue t0+950 (ETA=t0+1070); Queued Ready tạo t0+200, queue t0+700 (ETA=t0+820); Succeeded tạo t0+500, chưa queue; Defeated tạo t0+510; Active tạo t0+800; Canceled tạo t0+900 và A cancel t0+901; Pending tạo t0+950. Với Executed/Queued/Succeeded, A/B For tại snapshot+1/+2 (700U); Defeated chỉ D For100U; Active chỉ A For400U trước H; Pending/Canceled không phiếu. S/D từng P lấy create+60/+360 và assert contract; thực hiện các giao dịch theo thứ tự timestamp tăng, không warp ngược. Tại H: quỹ9000U/R1000U/F10000U, chỉ request Executed paid; các proposal khác không giữ chỗ. Ghi H number/hash/timestamp canonical từ DB cũ, freeze cả hai DB tại H (không dùng latest); block rỗng làm chuyển state theo clock.
- **Hành động:** export canonical projection ở H từ DB đang có, tạo **DB mới trống riêng** và chạy rebuild từ manifest/ABI/address/deployment blocks đến H, không đọc DB cũ hoặc seed metadata riêng. So sorted values của proposal (IDs/description bytes/calldata/proposer/recipient/amount/S/D), votes/support/weight, operation/salt/predecessor/ETA/status, requests đã paid, raw canonical logs, Transfer ledger và tổng số. So Governor.state/quorum(snapshot)/proposal fields, Timelock readiness, GOV past votes/supply và BUD.balanceOf bằng eth_call block H/hash.
- **Kỳ vọng:** hai tập có cùng nội dung, không chỉ count/hash tự khai; balance9000U và totalIn10000U,totalOut1000U khi chỉ có chi nêu trên; state tính bằng clock(H), **không** chỉ event cuối, không dùng Date.now/latest. Tại H trước/tại snapshot quorum chưa tra quá khứ phải xử lý rõ; kiểm thêm H ở S/S+1/D/D+1/E−1/E bằng các ca con reset độc lập. Revision mới có thể khác nhưng không làm khác business data; cursor cũ invalid theo hợp đồng. RPC thiếu historical state phải báo DATA_NOT_READY, không fallback latest. DB cũ giữ nguyên cho đến so sánh đạt.
- **Test/evidence:** E-RAWSQL-22 chỉ raw replay DB thứ hai/digest canonicalH109 và ledger13000in/out; CLI restart/rebuild exit2 vì unknown init/access topics không được gọi thành công. **Hiện hành:** B/BE06 và #42 đã accepted same-H projection rebuild/receiver API-only restart đúng các source riêng; không còn chờ implementation/rebuild receiver. Còn exact bộ8 trạng thái F0 + mọi S/S+1/D/D+1/E−1/E/historical-RPC-failure selected-release R/A/U claim; fixture BE01 không chứng minh bộ runtime đó.

### TC13 — Ví, form, receipt, HTML và mạng

- **Map:** FR01–FR05, FR07–FR08, FR10–FR12, FR16; BR03–BR04, BR06–BR07; NFR01, NFR03, NFR06. **Owner:** TV3 wallet/component tests; TV2 API error/data tests; TV4 browser E2E/acceptance.
- **Setup/reset:** R2/F0 từng nhánh, chưa nối ví, chain config lấy manifest thật, API snapshot H/hash đủ K; ví A400 past votes và Treasury10000U/R0. Form chưa submit, giữ requestId đã sinh. HTML mô tả dùng text `<img src=x onerror="window.__tv4_xss=1">`; không nạp secret vào browser logs.
- **Hành động/kỳ vọng:** xem public bốn màn hình không ví; nối đúng mạng hiển thị address/chain, balance/delegate/current/snapshot voting power; sai mạng chặn gửi tx tới địa chỉ mạng khác và yêu cầu switch (ghi wallet request log không có sendTransaction sai mạng). Từ chối ký giữ nguyên title/body/amount/recipient/description/requestId và hiển thị user rejected; pending wallet→submitted txHash→confirming→success chỉ sau receipt status1. Receipt status0 là revert + lý do dễ hiểu, không success; cập nhật sync state sau receipt, dùng contract state trước action nếu API trễ. HTML không tạo DOM handler/script hoặc thay sentinel, vẫn hiển thị text an toàn. Propose/vote/queue/execute/cancel trên UI phải đi chain thật theo điều kiện TC khác, lịch sử có transaction và testnet simulation banner. Title 4/5/120/121 và body19/20/2000/2001 kiểm biên theo quy tắc ký tự đã chốt, recipient/amount sai không được gửi như hợp lệ.
- **Test/evidence:** E-UI-22 giữ11 browser-fixture scenarios, không ví/API/chain ở mốc22/10. **Hiện hành U/V/W:** actual adapter/MetaMask/local HTTP/propose/vote/queue/receipt0→topup→receipt1 retry, public live views và keyboard accepted đúng source; #19 provider/session và #36 completed; I78 consumer review/F78 resolved, owner visual candidate accepted. Không còn “form disabled/chưa có ví” hoặc chờ cùng peer review. Còn full action×actor×session×network/HTML/Unicode/validation selected-release claims chưa được chứng minh; Governor.cancel browser campaign không suy từ popup Cancel. Không lấy synthetic API Docs cURL hoặc screenshots thay live wallet/testnet/human rehearsal.

### TC14 — Attack deployer và quyền hủy Pending

- **Map:** FR03, FR07–FR10, FR13; BR03–BR04, BR06–BR07; NFR01, NFR08; INV02. **Owner:** TV1 access/cancel tests; TV2 canceled history; TV3 UI; TV4 attack/acceptance.
- **Setup/reset:** R0+R1/F0 đúng roles/renounce, Z0 role, A tạo Pending t0, quỹ10000U/R0/request unpaid. Mỗi người/mốc/state hủy là fixture riêng; không dùng proposal đã hủy để chứng minh hủy sai thời điểm.
- **Hành động/kỳ vọng:** Z thử grantRole lại admin/spender/proposer/executor/canceller, gọi trực tiếp disburse/schedule/execute và thay minDelay/param trái quyền => revert, roles/config/quỹ không đổi. X/Z hủy Pending do A tạo => revert; A hủy tại S (vẫn Pending) được, ProposalCanceled đúng ID/creator, history giữ description/tx, state Canceled, vote/queue/execute sau hủy đều revert, paid=false/quỹ10000U. A hủy tại S+1 (Active), Succeeded, Queued Waiting, Queued Ready, Executed, Defeated đều revert; không có quyền emergency cancel. Riêng Executed fixture có chi1000U nên baseline9000U/R1000U giữ nguyên sau cancel bị chặn. Kiểm cả overload/entry point cancel công khai của ABI thật, không chỉ nút UI.
- **Test/evidence:** E-SC04-L/E-SC04-ROLE có final-role graph, deployer cannot regain/spend/direct Timelock/updateDelay, creator cancel đúngS và outsider/late denial; unit Governor có các state cancel. Contract peer/H-a accepted scopes giữ nguyên, không chờ review attack cũ. Còn full actor×state×boundary receipt/API/history/rendered cancel selected-release claim; I78 consumer acceptance không tự là một TC14 UI campaign.

## 4. Stateful invariant: không chấp nhận chứng minh rỗng

**Owner:** TV1 unit/fuzz contract; TV4 handler/oracle và acceptance INV01–INV04. Treasury-only campaign giữ E-TV4-21. Governance thật ở [`tests/invariant/GovernanceInvariant.t.sol`](../tests/invariant/GovernanceInvariant.t.sol), E-GOV-INV:4 properties chung1 campaign100×50=5000calls, không4×5000. **Accepted bounded contract scope** và peer disposition giữ nguyên, không mở lại #18/bounded invariants. Backend/UI/testnet hoặc arbitrary-strategy guarantee không nằm trong acceptance đó.

| INV | Oracle độc lập và chuỗi thao tác phải phủ | Map / evidence bắt buộc |
|---|---|---|
| INV01 | Ghost map đếm **giải ngân thành công đã commit** theo requestId; mọi count≤1; receipt/event/recipient balance xác nhận mỗi lần trả. Tạo hai proposalId khác nhau dùng cùng request, xen execute retry/thiếu tiền/nạp quỹ và lặp operation. Không lấy paidRequests của SUT làm oracle duy nhất. | FR08–FR09; BR03, BR05; NFR01/NFR07; TC07/TC09/TC10. Lưu request→proposal/operation→successful receipt, count và trace fail tối thiểu. |
| INV02 | Mọi out BUD hợp lệ phải nối request/proposal/operation, calldata whitelist, For+Abstain≥quorum snapshot, For>Against sau deadline, queue qua Governor và execution timestamp≥ETA. Caller Treasury là Timelock, đường thực tế user→Governor→Timelock→Treasury; role holders không đổi. Handler **không prank Timelock/Governor để chi**. | FR03/FR05–FR08/FR10; BR01–BR04/BR06–BR07; NFR01/NFR08; TC06–TC08/TC14. Lưu ít nhất một trace thành công đầy đủ và âm trái quyền/sớm. |
| INV03 | Từ deployment Transfer BUD canonical: balanceOf(Treasury)=in−out tại cùng block, kể cả seed/nạp thêm/thiếu tiền rồi retry; loại self-transfer khỏi hai tổng, giữ zero transfer không tăng tổng. BudgetDisbursed chỉ nối request, không cộng chi hai lần; GOV/token khác/native không tính vào BUD. | FR08–FR09/FR11/FR13; BR03/BR05; NFR01; TC01/TC09/TC11/TC12. Lưu ledger ghost, Transfer receipts, balance calls cùng H và tổng. |
| INV04 | Với từng proposal, pin supply/past weights tại S; transfer/transferFrom/delegate/undelegate sau S không đổi trọng số đó, mỗi voter≤1 vote; sum(For+Against+Abstain)≤pastTotalSupply(S). Đối chiếu từng voter với snapshot oracle, không chỉ tổng≤1000 để bỏ lọt sai trọng số. | FR02/FR05–FR06; BR01–BR02; NFR01/NFR07; TC04–TC05. Lưu snapshot supply/weight, operations sau S, VoteCast và tally từng proposal. |

**Cấu hình đã chạy:** sourcefb7d5c5, `FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 bash scripts/ci.sh`:100runs×50depth,5000calls/0handlerreverts và non-vacuity; resolved config trong [tổng hợp](evidence/tv4-sc04-verification.json). Chạy riêng `FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 forge test --match-path tests/invariant/GovernanceInvariant.t.sol -vv`. Model14actions; cuối stdout5successful/2reverted executes, không phải tổng100runs. Treasury campaign độc lập; unit fuzz256 không thay invariant.

**Tiêu chí coverage đầy đủ:** nhiều actor, delegate/transfer/transferFrom/undelegate, propose hợp lệ/độc hại/trùng request, vote For/Against/Abstain/lặp, warp qua S/D/E, queue/execute/cancel và funding. Cần attempts/success/revert, state visits, successful execution, seed và trace. E-GOV-INV là campaign bounded đã chạy, không còn blocker thiếu SC03–SC05/handler; chưa tự nghiệm thu mọi variant. Không chỉnh balance/paidRequests/ghost bằng cheatcode để giả chi, không lấy positive control ngoài handler thay successful execution trong sequence. Nếu không execute thành công hoặc mọi action revert thì không nghiệm thu, dù invariant báo pass.

**Giới hạn model giữ nguyên, không phải blocker mở lại accepted campaign:** Oracle có allowance/transferFrom, state samples0–7; không signatures/ERC1271 hoặc aggregate100runs. Malformed inputs chủ yếu unit82/smoke; không claim random-only liveness (cuối stdout unassisted0/transferFrom success0, positive transferFrom ở regression). Request max16/proposal max24; role universe hữu hạn, audit full history riêng. INV01–04 PASS chỉ bounded scope đã accepted, không mọi strategy/backend/UI/testnet hoặc whole-system assurance.

## 5. Bài nghiệm thu dữ liệu và chất lượng bổ sung

Các bài dưới đây bổ sung TC, không đổi mã yêu cầu và không tự tạo framework mới. TV4 acceptance owner cho tất cả; module tests vẫn ở TV tương ứng.
**Disposition hiện hành09/12:** đọc §6 cho source/channel mới; không dùng status22/10 làm blocker hiện tại. Q-READ/API/live views, Q-RECOVER/BE06/BE07, Q-PERF/native, Q-FRESH/F29 và receiver scopes đã accepted riêng. Frontend Vitest đã chạy trong actual Dev CI sau PR78; không còn gap chỉlint/build. Selected-release whole-channel/clean-clone/config/secrets/testnet và final human release acceptance vẫn riêng; không yêu cầu chạy lại các campaign đã accepted.


| Bài / map / module owner | Setup độc lập, hành động và tiêu chí quan sát cụ thể | Reset / evidence / trạng thái |
|---|---|---|
| Q-READ — FR04/FR09/FR11/FR16; NFR01; TV2+TV3 | R1/F0 tạo **45 proposal thật** gồm state theo clock(H); cố định chain/deployment/H/hash/revision. GET list limit20 qua3 trang phải20/20/5, cùng filter không mất/lặp ID, chi tiết/phiếu/treasury/summary cùng H; tìm ID hợp lệ không có báo404 có cấu trúc, ID sai dạng/âm/hex/exponent/>uint256 báo400 theo API spec. Kiểm filter từng state, empty, cursor đổi filter/limit/scope từ chối, cursor invalid/tamper từ chối, H sau checkpoint503, snapshot bị invalid409. Tiền/uint256 chuỗi nguyên, số nhỏ1 wei và fractional BUD không mất chính xác; API không có signing key/endpoint ký. Dashboard totals/dòng tiền, simulation banner và bốn màn hình đúng chain; native/GOV/token lạ không tăng BUD budget. | B/U/V/W accepted endpoint/fixture/live scopes; Z30 thêm một same-H payment case. Còn exact45-chain-proposal browser/full-channel selected-release claim; không gọi API/indexer “chưa có”, không dùng fixture45 thay chain45. |
| Q-PERF — NFR02; FR16; TV2 | R1/F0 riêng; trước t0 phân lại1000 GOV thành10 ví mỗi100U: A/B/C/D/X/Z/F/R/R2 và Y=`0x00000000000000000000000000000000000000f3` (Y có100 native local). Self-delegate ở t0−2, mine checkpoint quá khứ; các role và BUD không đổi. A tạo100 proposal ở t0, mỗi chi1U BUD→R nhưng request/description khác; mỗi proposal10 ví vote For100U tại S+1, tổng **100 proposal/1000 vote thật đã index**; H>D+1 đủK, quỹ vẫn10000U vì chưa execute. Load API đọc với **10 clients đồng thời liên tục60s**, mỗi client lặp list/list/summary/detail/votes (40/20/20/20%), ID cố định tồn tại, ghi counts/errors/raw latency; warmup nếu có tách khỏi60s. Ghi CPU/RAM/OS/PostgreSQL/Node/RPC/tool version/manifest/H/dataset. Tính p95 nearest-rank ở vị trí ceil(0.95×N) của mẫu latency đã sắp; báo aggregate và từng endpoint; tiêu chí **p95<1000ms**, không ≤ hoặc thời gian đọc mock. Responses phải hợp lệ, errors báo riêng để lỗi nhanh không làm đẹp p95. | Native P source/raw hashes đã accepted, zero errors; không chạy lại benchmark trong lượt này. Dataset/perf DB riêng không ảnh hưởng demo. Không chuyển số đo P thành current-release measurement hoặc CI thay native. |
| Q-FRESH — NFR03; FR13–FR14/FR16; TV2+TV3 | R1/F0, K=2 theo manifest; ghi thời điểm quan sát head≥eventBlock+2 (đã đủ xác nhận) và thời điểm event/projection commit hiển thị API. RPC bình thường: mọi mẫu event đủK được xử lý **trong30s**; không bắt đầu tính từ lúc gửi tx hoặc timestamp H cũ. API sync block không vượt head−2. Cố tình pause worker>30s: UI sync warning khi lagSeconds>30; đúng30s không tự coi vượt ngưỡng; null/health degraded/RPC lỗi hiển thị rõ, không giả synced. Resume rồi bắt kịp warning hết đúng data. | R1/R2 từng delay. P/native và scoped F29 SQL-wait fix/TV2 approval/mergedPR68 accepted; threshold30s không đổi. Historical PR52 FAIL giữ nguyên; new-head CI không là new native timing campaign. |
| Q-RECOVER — NFR04; FR14–FR15; TV2 | TC11 tiêm RPC timeout/429/transport failure ở từng phase, log retry/backoff theo config thật, checkpoint đứng ở batch đã commit; khôi phục RPC bắt kịp không trùng/mất. TC12 rebuild DB mới và so cùng H/hash; vượt cửa sổ reorg dừng dữ liệu mới/rebuild_required. Không xem retry ở JSON checker là RPC recovery. | R1 fault injection riêng. B/U/T/P/BE06 và #42 receiver scopes accepted, không còn blocker thiếu worker/rebuild. Chỉ exact selected-release phase/channel expansion còn riêng; không reopen/rerun #18/#42. |
| Q-UI — NFR06; FR01–FR04/FR11–FR12; TV3 | R2/F0 và dữ liệu empty/loading/error/synced có nhãn rõ; browser viewport chiều rộng **390px và1366px**, ghi height/device scale/browser. Bốn màn hình tiếng Việt, không che action/số tiền, label liên kết input; chỉ dùng Tab/Shift+Tab/Enter/Space và bàn phím nhập đủ form, chọn vote/xác nhận/cancel có focus nhìn được; không mắc keyboard trap. Kiểm validation title/body biên TC13 và Unicode theo quy tắc ký tự sản phẩm. | Reset viewport/session/form mỗi biến thể. U/V/W/#19/#36 accepted đúng scenario/source; I78 consumer delta và owner-reported visual candidate accepted. Không all-action/session/physical-mobile/screen-reader hoặc human selected-release demo acceptance. Z30 U không là responsive proof; fresh loaded-font title geometry ở PR70 review giữ riêng. |
| Q-CLONE — NFR05; TV1/TV2/TV3 cung cấp lệnh, TV4 vận hành | Clone mới vào thư mục riêng không dùng cache/out/DB/env của người viết; init submodule đúng lock revision, compiler/Foundry1.8.5/OZ5.4.0/forge-std1.17.0 và Node24.15.0/PostgreSQL18.4 theo repo; cài frontend/indexer đúng lockfile khi có. Theo README duy nhất chạy build/typecheck/tests, chain/DB, deploy/seed/check-roles, demo1000U và TC12. Ghi tool versions, commit, log từng lệnh, role/số dư/receipt thực. Không cần hỏi biến thiếu/thứ tự bí mật. | DB/chain mới riêng, không xóa checkout/dữ liệu người dùng. Same-machine clean scopes và #40/#42 receiver handoffs accepted; #40 lifecycle không còn BLOCKED/SKIP. Còn **full selected-release clone/demo trên máy khác**, không suy từ Linux worktree hoặc scoped receiver proof; không lặp receiver đã accepted. |
| Q-CI — NFR07; NFR01; module owners + TV4 | Build/format/typecheck/tests đúng module, safety negatives, governance invariant≥100×50 có successful execute, peer review và không lỗi bypass/double-pay mở. | Actual Dev-push47545107188 +fallback47545107185 SUCCESS; frontend **834PASS/1opt-in-liveSKIP**, lint8warnings/0errors/buildPASS. I78 peer scope accepted; không còn gap thiếu frontend Vitest hoặc PR69/70 integration. CI không thay all-channel/release/security-risk decision. |
| Q-CONFIG — NFR08; BR04/BR06/BR07; TV1 ABI/constructor, TV4 deployment | Kiểm `.env.example` khớp cấu hình thật, không secret/khóa ví/RPC secret trong tracked files/history/evidence/log. Quét bằng công cụ/lệnh ghi rõ, review env và URL đã che, không đưa giá trị secret vào report. Xác minh manifest §2, check-roles holder+zero+deployer và minDelay/token links; cố ý manifest/config sai trong fixture riêng phải exit nonzero. Testnet xác nhận EVM/compiler tương thích, địa chỉ/code/chainId/deploymentBlock thật; demo ít nhất một Executed và một Defeated, chờ timestamp thật, có txHash/explorer/receipt và số dư. | R0 malformed config, local/testnet manifest riêng. Local roles/bootstrap/security/readiness accepted đúng sources. #20 public account map/current profile và scoped owner/custody/allocation decisions đã có, không request lại; current actual-state HOLD, technical delta/guarded-model/human timing/installation-cutover và distinct live funding/bootstrap/Sepolia/same-H gates ở §8. Selected-release artifact/history secret-risk disposition vẫn riêng; planning không là funded proof. |

## 6. Traceability đầy đủ FR/BR/NFR → TC/INV → evidence

**Đối chiếu PR100 ngày 16/12/2026: product PARTIAL / final human acceptance
NOT_ESTABLISHED; actual Sepolia NOT_VERIFIED, bắt buộc.** Ma trận cuối mục này
là nơi duy nhất disposition theo từng ID: **16 FR +7 BR +8 NFR +14 TC +4 INV =49**.
§3–5 giữ case shape/oracle và nguồn lịch sử, không là bảng PASS cạnh tranh.

**Authority I/T/A:** [đặc tả gốc §1/§10](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md)
ghi nhóm instructor core **I**: proposal, voting, quorum, treasury mock, timelock,
roles, dashboard, event indexer; contract/invariant tests, attack scenarios,
scripts và reconstruction. **Mỗi ID trong ma trận dưới là T — chi tiết/cam kết
nhóm đã ghi trong đặc tả**, phục vụ các core I đó; không gán mọi số demo, ID,
100×50, API/UX threshold hoặc actual Sepolia cho instructor. Actual Sepolia là
**T bắt buộc hiện hữu**, không optional. SC10-A/B/C tổ chức lại bằng chứng,
không giảm49 ID. Registry authority **I01–I09/T01–T05/A01–A08** chỉ ở
[ADR §10](sc10-deployment-architecture.md#10-canonical-requirement-authority-and-assurance-traceability);
đoạn này chỉ là quy tắc đọc, không registry authority thứ hai.
[ADR §11 decision revision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
ghi quyết định nhóm ACCEPT cả 9 mục tại `78f93b4`, gồm giữ R2-07 ở mức
đề xuất, không thực thi. Không tạo tám yêu cầu sản phẩm mới.
Các nhận xét có điều kiện trước đó không phải việc còn chờ TV1/TV3 nhận lại
delta yêu cầu. Không suy rộng kết luận của TV2 cho thay đổi sau `9265725`.

**Quy tắc đọc từng hàng:** cột evidence là observed/accepted **đúng source và
scenario**, không final selected-release PASS. Cột kết luận/gap là kiểm tra
**reuse applicability** còn cần khi nhóm chọn release SHA/runtime/manifest:
map unchanged và materially changed consumers tới evidence, ghi rõ covered,
not-covered hoặc no evidence; chỉ bổ sung claim thực sự thiếu nếu được phép,
không tự động rerun campaign/review/receiver/benchmark. Mọi hàng còn chung
**human/group final acceptance chưa có** và **actual Sepolia chưa có**; hàng
không tương tác trực tiếp vẫn cần applicability trong bộ evidence release,
không ép49 live campaign riêng. Evidence absence không là defect hoặc feature mới.

### Revision và nguồn evidence hiện hành

**D09 — mốc tích hợp 09/12, không selected release.** Dev
`970ef0e845c711487c26a76ced88f8f3eaa8c52b`, tree
`7ee0de644e924211dfae759278565cac4a87534c`, là merge của priorDev
`89a3f790c7d4995e51ca459bd3cc5f6c2e555a10` và acceptedPR78
`aca1d03a7e1017308997c8e896779679498da64e`, cùng tree candidate.
PR69 `c8cb74179d37fdabb9d4d7a512add2df7db46f1b` và PR70
`c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4` được giữ qua integration, không còn chờ merge riêng.
[Owner/merge/actual CI provenance](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#issuecomment-7441731377)
không chọn thay nhóm exact release SHA/manifest hoặc Option C; mọi Core FR/BR/NFR/TC/INV vẫn giữ nguyên.

**I78 — changed consumers accepted.**
[TV3 formal APPROVE6203455510](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#pullrequestreview-6203455510)
gắn đúng acceptedHEAD/tree trên; F78-TV3-01 và inherited F69-TV2-02/03,
F70-TV3-01/02/03 RESOLVED. [Independent inherited-scope mapping](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#issuecomment-7441505607)
giữ TV2+TV3 scope; không self-approve hoặc retroactively approve standalone PR69/70 history.
Các delta DTO/canonical numeric strings, summary/health/operation guards, native error/retry,
full-ID title wrapping, amount/clipboard lifetime và route-unmount signing lease đã có
[TV4 review](evidence/tv4-pr69-final-review-20261203/README.md),
[PR70 bounded-evidence/consumer addendum](evidence/tv4-pr70-review-20261202/README.md)
và independent dispositions đúng candidate. API Docs `/backend` và standalone cURL có
[runtime-base fix](evidence/f78-tv3-01-api-docs-runtime-base-20261204/REPORT.md),
[origin fix/raw browser+HTTP evidence](evidence/f78-tv3-01-curl-origin-20261205/REPORT.md):
52/52 focused, built-app390×844/1366×900, native clipboard command exit0/HTTP200 qua unchanged frontend server +synthetic loopback backend.
Đây không live chain/backend/fullDocker/testnet. Owner-reported **human visual accepted candidate**
đã supersede pendingvisual trong review cũ; không bịa browser/version/time/screenshots/states,
không mở rộng thành selected-release rehearsal/video/human live acceptance.

**CI09 — actual Dev-push, không PR synthetic merge.**
[Main47545107188](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47545107188)
11jobs SUCCESS; [fallback47545107185](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47545107185)
SUCCESS.10main initial source checkouts +1fallback initial checkout là exactD09;
publication là mainjob thứ11, không thêm source checkout.
[Frontend job](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47545107188/job/145751892733)
thực chạy existing Vitest **834PASS/1opt-in-liveSKIP**, lint8warnings/0errors, TypeScript/Vite buildPASS
với existingchunk warning; không warning-free hoặc liveAPI PASS.
Foundry182PASS và ABI2PASS là hai invocation riêng; BE02 synthetic103PASS và isolatedSQL21PASS
cũng riêng, không cộng các overlapping job populations thành tổng nghiệm thu.
Các backend/container jobs SUCCESS đúng job scope; CI/GHCR publication không là release/deployment/main approval.

**TC10 replay — [4 cặp SQL/API](evidence/tv4-tc10-replay-20261216.json).**
Từng ca dùng Anvil riêng, dừng ở head 31, H29/K2. Hai worker đọc cùng chain
vào hai DB rỗng (DB thứ hai từ `template0`), không copy SQL. So H/hash,
proposal, votes, operations, treasury, transfer, disbursement và API summary,
hai detail và transfers. UUID bản xuất chỉ khớp trong từng DB; bỏ UUID,
thời điểm sync và ID nội bộ khi so kết quả. Mỗi cặp lưu một snapshot chung
sau so sánh sâu và hai SHA-256 của `JSON.stringify(snapshot)`. Không so hash
giữa các chain. UI kiểm trên DB đầu; không dùng rehearsal H31 thay TC10.

Tái hiện từ checkout tooling `8025a57` và checkout product sạch `c597d1e`
(cả hai `npm ci`, product có submodules, `forge build`, `npm --prefix frontend ci`).
Dùng Node 24, PostgreSQL 16.15 và Chrome/Playwright như QA07; `PRODUCT`,
`PG16` và `QA07_PLAYWRIGHT_MODULE` là đường dẫn tuyệt đối. Chạy không root:

```bash
set -eu
node --test tests/smoke/qa05-replay.test.mjs
out=$(mktemp -d)
for variant in zero-p1 zero-p2 hashed-p1 hashed-p2; do
  node --import tsx scripts/check_qa05_zero_reverse.mjs "$out/$variant/report.json" \
    --api-ui --project-root "$PRODUCT" --postgres-bin "$PG16" --case "$variant"
  jq -e '.pipeline.replay | .status=="PASS" and .before==.after and
    .comparison.original==.comparison.rebuilt' "$out/$variant/report.json"
done
```

**T16 — [bản trích ngày 16/12](evidence/tv4-20261216.json), local, không cộng vào H188/Z30.**
Product Dev `c597d1e` sạch, hash công cụ trong `tc10Tooling`. Chạy riêng từng
`--case zero-p1`, `zero-p2`, `hashed-p1`, `hashed-p2` theo cú pháp
[`check_qa05_zero_reverse.mjs`](../scripts/check_qa05_zero_reverse.mjs) với
`--api-ui`, PostgreSQL 16.15 riêng, Anvil và Chrome. Biến thể hashed dùng
`keccak256(UTF8("QA05 shared request"))`, không phải literal F0. Mỗi lần ở H29:
receipt 1 rồi 0, bên thua không có log, đúng một khoản trả trong SQL;
P1 thắng còn 9.000 BUD, P2 thắng còn 8.000 BUD. Đối chiếu hash/revision API
với hai trang chi tiết và quỹ; thao tác Execute bên thua đọc paid, không gửi.
Không phải MetaMask. Mỗi lần là một ledger độc lập.

`rehearsal` riêng: base `9265725` + script theo `sourceHashes`, PostgreSQL 18.4,
H31/K2. TC01/02 và khôi phục dùng cùng identity; so 13 quan hệ tại hai điểm
lấy mẫu mỗi restart. 17 bước PASS, 7 NOT_RUN; không gộp với T16 hay bundle
giả lập. `sepolia` chỉ là mẫu đọc public tại H12348472, không dùng làm manifest.

**Z30 — một bounded case, R/A/U PASS.**
[Authoritative summary](evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json),
[commands/exits](evidence/tv4-followup-20261129/qa-zero-reverse-apiui/reproduce.txt),
[raw report](evidence/tv4-followup-20261129/qa-zero-reverse-apiui/final-measured/report.json)
giữ exact product **`cdc4a313392e3694f67bec87d051c46772a733ea`**/tree
`4a6b34fe0dc0ccbb7dd90162160f7dd057eca37b`, không D09/PR70 runtime.
Zero-request/P2-first: P2receipt1/block28/fourlogs; P1receipt0/block29/logs0/RequestAlreadyPaid(ZeroHash).
Same-H29/hash **`0xfa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd`**,
revision **`3d4cc741-ecd7-418a-adf7-34861820c6e2`** khớp worker/SQL/API/rendered winner+loser+Treasury;
onepayment2000, balancesTreasury8000/R0/R2=2000, totalIn10000/out2000;
P2Executed/Done, P1Queued/Ready/notDone, paid=true. Native Execute preflight đọc paid=true
ở **latest/head31**, không pinnedH29; complete observer/no signing-send, nonce0x5/head0x1f không đổi.
Local unlockedAnvil adapter≠MetaMask, privatePG16.15≠QA07PG18.4/testnet/receiver.
U là payment/snapshot/preflight rendering, không responsive/fullQA; title/loaded-font geometry review riêng.
Newhealthok/rawtrue/ignored16 không upgrade #40degraded/unknown16/rawfalse.
Z29 source498fcf5 receipt-only giữ API/UI SKIP; failed/successful harness iterations không là thêm case.

**L13 — local SC10 corroboration, chưa product acceptance.**
[Compact observation](evidence/sc10-architecture-20261213.json) và
[provenance/limits canonical §9](sc10-deployment-architecture.md#9-observed-verification-and-remaining-prerequisites-13122026):
base Dev`c597d1e89a7e965a2145a4616d80ea722df82d3c` **plus working-source
hashes**, deployment source`e17ef61a8a51518005c38b0808cdc06fe7a68bbf`,
unforked Anvil31337, PostgreSQL18.4. Script-driven17bootstrap+7demo;
TC01 A+B700/quorum200/1000BUD/treasury9000/recipient1000 Executed,
TC02 D100 Defeated/no payout. Same-deployment worker/API restart, browser
transport error/recovery, read-only390/1366 navigation and fresh DB H31 equality
corroborate local consistency. **Not connected-wallet form/MetaMask acceptance**,
not actual Sepolia, not clean final-head observation, not NFR02 benchmark or
NFR03>30s outage rerun. Six funding sends→17bootstrap→SC10 exporter→BE06→app
on that same deployment remains **PARTIAL / NOT_RUN for funding+export intake**;
separate synthetic pieces do not join it. Local182/182 used8×16, not CI100×50.

**L15 — [bản trích local](evidence/tv4-20261215-closeout/rehearsal.json),
[nguồn và lần lỗi trước đó](evidence/tv4-20261215-closeout/README.md).**
Base `78f93b4` + thay đổi cục bộ theo `sourceHashes`, không phải chạy trên
checkout sạch `9265725`. Anvil 31337, K=2, H31/hash `0x5f1cebb7…da66c10f`,
revision `af8f7865-a420-42a2-8f1b-84cb1ffe132d`. Sau khi tách thời điểm
vận hành khỏi dữ liệu so sánh, cả restart API và worker giữ nguyên số hàng
và SHA-256 của 12 bảng và view `treasury_totals` trong phạm vi đã chuẩn hóa.
Rebuild DB mới khớp cùng H/hash. Đây là hai phép kiểm khác nhau (§7).
17 bước PASS, 7 NOT_RUN, exit 2 `PARTIAL_NOT_ACCEPTANCE`; không cộng với
17 giao dịch bootstrap hay coi là 17 TC. Không có bằng chứng mới cho đường
funding/export/bundle intake cùng deployment, outage dài hoặc form có ví.

**D1 — [CI Dev `c597d1e89` và nguồn đối chiếu](evidence/tv4-20261215-closeout/qa.md).**
Không cộng push với fallback. Mục chờ kết luận TV2 trong hồ sơ 15/12 là lịch sử.
[PR101 `5b4485c`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/101)
chỉ là nguồn trên PR, không phải bằng chứng đã chuyển tên miền, thay runtime
hay nghiệm thu ứng dụng. [Quan sát hạ tầng](evidence/tv4-20261215-closeout/infra.md)
phân biệt apex Netlify, FE preview `fixture` và API Anvil `degraded/lagging`.

**R90/R91 — accepted documentation/source review, not installed/live product.**
[PR90 TV2 APPROVE6257043926](https://github.com/SE2026-21-1/dao-budget-simulator/pull/90#pullrequestreview-6257043926)
and [TV3 APPROVE6310272671](https://github.com/SE2026-21-1/dao-budget-simulator/pull/90#pullrequestreview-6310272671)
at`e21284ed7b2940f73a67c05f72f4506b9af7c9bb` accept the five-file
QA/evidence reconciliation; dated public API-unavailable observation leaves
deployed SHA/root cause unknown. PR90 same-machine clone/install/build proof
is not other-machine/full demo acceptance.
[PR91 TV1 APPROVE6263802998](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91#pullrequestreview-6263802998)
and [TV3 APPROVE6310272367](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91#pullrequestreview-6310272367)
at`c012aa91567ce818c7689bbfe6f5b958310517ea` accept source remediation/
frontend-CD compatibility; TV2 [6256827981](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91#pullrequestreview-6256827981)
is scoped COMMENT, not formal APPROVE. Both security findings are source-resolved,
not reopened. Historical fixture preview locks transactions; approved source
is not installed-agent/policy migration, live API/CORS/same-H, actual Sepolia
or human acceptance. PR90 merge`07a4e7c38083361c2de82ac8657bc739a97b84c8`
and PR91 merge`f94410d80ff3160acf3e8a523f5ca07d0b950bc7` have reported actual
Dev-push CI success in their PR descriptions; that adds source provenance,
not a new product/runtime result.

**H188 — immutable historical acceptance, không current-source campaign.**
H-a source **`3d539f141c5deca3ba3c3b2369fe8c891fcb64d7`**:184 independentF0cases/958scenario receipts/
422liveUIcheckpoints/13textvectors. H-b source **`03b86960e692ccbb87f265ca07ba84fe90864ff1`**:
4TC10cases hashed/zero×P1/P2winner. [Producer acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16#issuecomment-6845434506)
và [TV1 disposition](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16#issuecomment-6878134641)
giữ **PASS188/FAIL0/SKIP0/N/A10/BLOCKED0**, không198PASS/không cộng Z30/không một ledger.
Historical failures/raw bytes/attribution không sửa; không import personal payload/ancestry.

### QA04 reconciliation hiện hành: accepted scope ≠ toàn bộ channel PASS

R/A/U = mined raw receipt+trace / same-H API / actual rendered UI của đúng variant/source;
unit/CI/source continuity không tự là R/A/U equivalence. BLOCKED ở inventory là claim chưa chứng minh,
không productFAIL hoặc lệnh chạy lại80groups/H188. Setup/reset/actor/order chuẩn ở §2–3 vẫn áp dụng.
K = accepted clean contract/integration40/40 scope qua PR63, không raw Anvil/API/UI proof;
H-a/H-b = hai exact historical sources H188; I78 không chuyển source của chúng sang D09.

Disposition từng TC/INV được hợp nhất vào ma trận49 ID cuối mục này; đọc
§3–4 cho đúng actor/reset/boundary và bounded oracle. Không yêu cầu chứng minh
universal action×actor×session hay mở rộng invariant model: chỉ những claim
đã cam kết nhưng chưa được accepted evidence bao phủ.

**Actionable independent gaps:** no remaining frontend-Vitest wiring or unchanged-consumer peer blocker after I78/CI09.
Missing coverage is the precisely named selected-release/channel claims above, not a demonstrated production defect.
Nhóm/TV4 chốt exactsource/scope rồi gắn accepted scopes/continuity và chỉ bổ sung channel/variant thực sự thiếu;
không giao broad historical rerun hoặc sửa production suy đoán. NFR05/07/08 còn full selected-release clone,
artifact/history secret/dependency-risk disposition, actualSepolia và final release acceptance (§8).

### Historical source/review ledger — 23–30/11, superseded only where stated above

Delta29/11: #19/#42 đã completed; PR63/e17ef61, PR64/f15f192 và PR66/a1d574f đã merge.
[TV4 supplemental #40 acceptance](evidence/tv4-20261129/issue40-review.md) chỉ kiểm packet8494d72
và candidate configuration, không receiver runtime. [Freshness SQL-wait fix](evidence/tv4-20261129/freshness.md)
giữ nguyên30s/retry/benchmark assertions; tests mới và historical PR52 FAIL được tách riêng.
Các ký hiệu N19/I27/R27 bên dưới là lịch sử27/11, không còn là current blocker.

[Nghiệm thu27/11](evidence/2026-11-27-tv4-acceptance.md) thay trạng thái26/11 bên dưới:
PR60 baseline d4d405f2ca64e1786b44c7d81354cbe2de18040f; Devd63842a được audit bằng Git objects,
không nhập vào branch. [Conflict/patch](evidence/2026-11-27-pr60-pr61-integration.md) giữ fixes/security/clock/migrations.

- **N19** = [review gói mới](evidence/2026-11-27-issue19-review.md), evidence887c5ec/product4cba99a:
  B-active/draft/error-afterSubmit visual accepted; 7checksums PASS; no-send inference, provider boundary chưa instrument.
  MetaMask13.58.0 chỉ lời khai run mới, H26 version UNKNOWN; proposals503 cause UNKNOWN, không E2E PASS.
- **I27** = [merge-tree/patch review](evidence/2026-11-27-pr60-pr61-integration.md): PR60/61 đều conflict registry
  với Devd63842a; patch hợp nhất ancillary ABI + frozen index chỉ để review, chưa applied/merged.
- **P62** = [TV4 snapshot/workflow review](evidence/2026-11-27-pr62-tv4-review.md), source d4a0fb5:
  144 narrow synthetic/unit PASS, không defect có reproduction; live EIP1898/archive/finality SKIP.
- **R27** = [receiver readiness/checklist](evidence/2026-11-27-receiver-readiness.md):
  TV3 NOT READY/source4cba99a/thiếuproposal+TTL; #42 và#40 runtime SKIP, không thay accepted BE06/pipeline.

Đoạn26/11 sau đây giữ làm lịch sử source/review; N19/R27 cập nhật đúng các gap đã thay đổi.

[Nghiệm thu26/11](evidence/tv4-20261126-acceptance.md) là trạng thái tại ngày26/11;
PR60 baseline b92bef5409d6478de97efbc8209241620967d18a, không nhập Dev3d0f6ca trong lượt đó.
TV3 [COMMENT6055560601](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6055560601)
đã xác nhận pinning P2 resolved, không phải whole-PR approval.
TV2 BE08 approvals PR60 [0a5cc5c/6053195381](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6053195381)
và PR61 [cba8b6c/6053196499](https://github.com/SE2026-21-1/dao-budget-simulator/pull/61#pullrequestreview-6053196499)
giữ đúng scope/source. Kết quả test nguồn bên dưới không phải các lần rerun26/11.

- **A19** = [supplementary provenance review](evidence/2026-11-26-issue19-provenance-review.md):
  run20261124T081807Z-tv3-account-switch/source6766e5e/manifest/handoff binding đạt.
  Scoped functional support giữ; B-active sau Submit/exact H26 MetaMask version vẫn thiếu.
  Chỉ narrow draft/account-switch/no-send run mới nếu capture cũ không còn.

- **B** = [backend artifact đã TV4 kiểm bytes](evidence/tv4-20261123-backend.json), Dev `6766e5ee2d8c466542687cbeb09677c4d11e5463`, [CI 44922735121](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/44922735121). Đây là offline review CI lịch sử; giữ thiếu same-ID tail lifecycle của ID9398, không biến thành bug sản phẩm.
- **C** = TC10/final-role integration 40/40, BE08 14/14, typecheck/build và release 4/4 thực chạy trên candidate `5c899976ac4de97434737493815e7ccbdcd13984`; ba file BE08 đúng `42518f7` (#61). [Báo cáo lệnh và release gate](evidence/tv4-20261123-acceptance.md).
- **Q** = [browser harness](qa07-e2e.md), product source `5c89997` và source hashes trong raw report. Một proposal 11.000 BUD, A=400 For, thiếu quỹ/retry sau nạp 2.000; không phải exact TC01 1.000 BUD/A+B700 hoặc ví MetaMask.
- **R** = [hai bundle TV3 đã TV4 kiểm độc lập](evidence/tv4-20261123-bundles.md): #42 source `4cba99a`, #40 source `e8e443c`; không chuyển evidence đó thành lượt chạy Dev hiện tại.
- **S** = [Sepolia probe](evidence/tv4-20261123-sepolia.json) và [remote helpers/13 tests/probe cuối](evidence/tv4-20261123-sepolia-remote.json), source chung `5c89997` + file hashes riêng; không có testnet deployment.
- **U** = [approved-source UI/E2E](evidence/tv4-20261123-approved-ui.json), product Dev `6766e5ee2d8c466542687cbeb09677c4d11e5463`, tooling SHA256 `2e17c4a4…7c1e`, keyboard helper `19aeec78…4dff`: full adapter lifecycle, actual reorg503/cursor409, form keyboard/focus1366/390. Không phải MetaMask.
- **V** = [mười live views và frontend live API test](evidence/tv4-20261123-live-views.json), cùng Dev6766e5e: năm views×hai viewport, actual API200/no overflow/no browserErrors; `api.live.test.ts`1PASS/0skip, sáu endpoint cùng H/hash/revision.
- **W** = [fresh actual MetaMask run](evidence/tv4-20261123-real-extension.json), cùng Dev6766e5e, official stable unpacked13.58.0.0/Chromium141: propose/vote/queue/receipt0 execute/topup/receipt1 retry cùng proposal, SQL/API/contract/UI H52/hash6be070…ba66. Hai actor extension do driver reset, không một session giả, không Chrome Web Store/TV3 human/testnet acceptance. [#19 historical bundle](evidence/tv4-20261123-wallet-review.md) giữ riêng, không gộp sourcee8e443c vào W.
- **S2** = [receipt-binding security delta](evidence/tv4-20261123-sepolia-receipt-fix.json), base3166adc + recorded file hashes:21synthetic Sepolia/14BE08/typecheck/build exit0. Bảo vệ submitted hash ở hai reads/block/index/canonical membership; funding0descendants không được journalK2. TV1 đã xác nhận receipt-binding ở9e121c5; submission identity mới theo S3. Source13tests/six-file identity trong S là lịch sử, không deployment permission.
- **S3** = [submission identity / ma trận delta24/11](evidence/tv4-20261124-submission-identity.md), fix `033e63d3d70408ee87563e8dc809f67fbde67c72`; local base9e121c5+fingerprints:44bootstrap/provenance/Sepolia PASS (28Sepolia). Signed raw→keccak256→disk journal trước send→response cùng identity; full funding-response substitution0descendants fail-stop/no-resend. [TV1 đã APPROVE security scope trên b186844](https://github.com/SE2026-21-1/dao-budget-simulator/pull/60#pullrequestreview-6037012460); BE08 không thay các source/tests đã duyệt, không suy thành quyền deployment hoặc whole-release approval.
- **T** = [sealed final-trace BE08](be08.md#final-worker-trace--tv2-review-24112026), PR61 `72d08940d63b99ec4d8e4d49f463251d7a0c714c` → PR60 `375149a5d7e622bce7ad19b3eae39c9cb09536f1`;18/18 synthetic/unit mỗi nhánh. Late fifth cùngID sau snapshot hoặc outage boundary làm final close/report FAIL; request mớiID khác hợp lệ. Native/CI phải đọc đúng revision, không suy từ unit.
- **H** = [hai JSON worker/SQL H52 trích nguyên bytes](evidence/tv4-20261124-h52/provenance.md), evidence commit `7221c131f558a6566c715c371e58899acb05dccc`, product vẫnDev6766e5e. [TV2 receipt/API PASS](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7129225892), [worker/SQL PASS7155488965](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7155488965) và [TV4 local pipeline ACCEPTED7155604461](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7155604461). WorkerSQLid1/API nameqa07-e2e; query projectionH58 không đổi original disbursementH52. #41 còn documentary/lifecycle, không còn worker/SQL blocker.
- **T verification** = [before/after logs, CI và local failure packet](evidence/be08-late-trace-20261124/report.md). PR61 CI45392235901 merge7962c6d gatePASS, local nativeFAIL ở normal-load publication30s trước outage. Không dùng greenCI xóa failure local; final documentation-head CI/nativePR60 gắn trong review replies.
- **P** = [native bottleneck fix/raw proof](evidence/be08-native-performance-20261124/report.md), PR61 `a672fd229ed4ec1912fe11141d307fd0b1b9abaa` → PR60 `7141d731c10d1e64c81cc1736d21ba8dac16e2ea`: topic index + set-based publication, giữ raw replay/canonical/K/recovery và transaction rollback. Native PR61 sourcea672fd2:13suites PASS,20freshness PASS,9850HTTP/0lỗi,p95 235,910ms,load max16.161,502ms. Không đổi30s/10clients/60s/100+1000; CI45403269468 của PR60 source7141d73 SUCCESS. PR61 clock follow-upcba8b6c giữ đúng fix96e4601; code-head và delivery-head CI ghi riêng trong review.
- **P verification** = Native PR60 source7141d73:13suites/20freshness PASS,9830HTTP/0lỗi,p95 244,665ms,load max16.082,377ms; cả hai owned clusters đã cleanup. PR61 final code-headcba8b6c CI45403578782 SUCCESS. Các service-mode CI, local native và old diagnostic được tách trong P; không claim rerun H52 hoặc whole-release acceptance.

### Ma trận49 ID — authority T, accepted source/scenario và selected-release gap

Các hàng sau đọc cùng D09/I78/Z30/L13/L15/D1/R90/R91 và source ledger ở trên;
nguồn B/C/U/V/W vẫn là các run lịch sử đã accepted, không được gọi là
Dev09/12 hoặc PR100 rerun. Tất cả49 ID thuộc detailed commitments T01–T05
trong ADR §10; core I01–I09 là outcome, không49 instructor requirements.

| Requirement | TC / INV → test hiện có | Evidence / SHA | Kết luận đúng phạm vi |
|---|---|---|---|
| FR01 | TC13 → `frontend/src/chain/wallet.test.tsx`, U/W wrong-network | U/W / Dev6766e5e+tool hashes | Actual MetaMask wrong-network khóa ký; add-network/permission renewal đã chạy, không thay mọi account/session variant. |
| FR02 | TC01/04/05/13, INV04 → token/Governor tests, wallet suite | C/Q; bounded INV lịch sử §4 | GOV/delegate/votes có source/tests; không nhận toàn bộ extension/snapshot variants. |
| FR03 | TC01/08/10/13 → Governor unit, U/W form/propose, I78 guards | C/U/W/H188; I78; Z30 | Actual MetaMask IDs/description và changed consumers accepted đúng scope; zero request/P2-first R/A/U riêng, không full actor/reset inventory. |
| FR04 | TC01/12, Q-READ → API suite, `api.test.ts`, R receiver | B/R/Q; I78 boundary/native retry | API/detail và independent changed-consumer scope accepted; chưa exact45-chain-proposal browser/full-channel selected-release claim. |
| FR05 | TC01–05/13, INV04 → Governor unit/integration, U/W castVote | C/U/W | Actual MetaMask400 For cùng proposal; mọi support/actor UI variants chưa full. |
| FR06 | TC02/03/04/12, INV02/04 → Governor tests, BE04 reconciliation | B/C/Q | Contract/quorum tests và 400 For outcome có evidence; không full UI tie/defeat matrix. |
| FR07 | TC01/06/07/14, INV02 → Timelock integration, U/W queue | C/U/W | Actual MetaMask queue; operation/ETA/receipt và API linkage cùng proposal đạt local. |
| FR08 | TC01/06–10, INV01–03 → Timelock integration, U/W execute | C/U/W/H188; Z30/CDC; I78 | Actual extension receipt0/retry1 và bounded zero/P2-first payment/preflight accepted riêng; không testnet/whole TC10 PASS. |
| FR09 | TC01/09/11/12, INV03 → BE04/BE07, funding/ledger | B/U/W/H; Z30/CDC | Disbursement11000BUD product6766e5e/H52 pipeline accepted; Z30 onepayment2000/balances8000/0/2000 tại H29 riêng, không một ledger hoặc newD09 run. |
| FR10 | TC14/13 → Governor unit/integration, `governanceActions.test.ts` | C; bounded historical attacks | Pending-only contract coverage giữ; chưa browser cancel campaign mới. |
| FR11 | TC01/09/11/12 → API suite, rendered views, Treasury/title/amount consumers | B/U/V/W/R; I78 | Historical live views390/1366 và changed financial/title consumers accepted đúng source; không đổi render lịch sử hoặc synthetic recovery thành current live runtime. |
| FR12 | TC07/09/13 → `transactions.test.ts`, U/W refusal/revert/receipt; I78 lease/retry | U/W /Dev6766e5e+toolhashes; I78; Z30 | MetaMask popupCancel giữdraft/nonce, receipt0→topup→receipt1; changed lease/native-retry scope accepted; Z30latestpaid/no-send riêng, không Governor.cancel campaign. |
| FR13 | TC01/09–12, INV03 → storage/projection/dedup/linkage | B/Q/H; Z30/CDC | Accepted raw/payment/same-H scopes giữ source; historical16unknown không xóa, Z30ignored16/rawtrue không upgrade #40rawfalse. |
| FR14 | TC11 → BE03/BE07 DB/live, U real reorg | B/U historical accepted; F29mergedPR68 | Recovery/K2/rollback/replay/503/409 accepted đúng source; không current-release universal failure×phase claim hoặc rerun #18. |
| FR15 | TC12 → BE06 hai DB; tách restart khỏi rebuild | B / `6766e5e`; #42 `4cba99a`/H24 và `896f93e`/H22 riêng; L15/H31 | #42 CLOSED/completed theo7235592526. L15 bổ sung so sánh SQL khi restart và rebuild riêng trên local, không thay bằng chứng Sepolia. |
| FR16 | TC01/11–13 → `tests/api/server.test.mjs`, `api.live.test.ts`, API Docs | B/U/V/W/R; Z30; I78; CI09 | Historical six-endpoint live1PASS/0skip giữ riêng CI09opt-in-liveSKIP; Z30same-H payment và I78synthetic Docs/cURL accepted, không live API acceptance từ syntheticHTTP. |
| BR01 | TC01/04/05/12, INV04 → token/Governor/attack tests | C; §4 bounded evidence | Giữ bounded model và snapshot tests, không mở lại invariant không có regression. |
| BR02 | TC02–05, INV02/04 → Governor unit/integration | C/Q | Contract outcome có coverage; không dùng một 400 For run thay toàn bộ tie/abstain variants. |
| BR03 | TC01/07–10/14, INV01–03 → TC10 integration | C/K; H188 sources riêng; Z30/CDC | Reverse-order/zero protection40/40 và H-bfourorders giữ accepted; Z30 thêmzero/P2-first R/A/U, không mọi TC10 channel trên D09. |
| BR04 | TC06/08/14, INV02 → Governor/access-control/bootstrap tests | C/B; I78 scoped consumer disposition | Whitelist/final-role guards/security scope accepted; không còn chờ consumer integration peer, không delivery/security certification vô hạn. |
| BR05 | TC01/09/10, INV03 → integration retry, Q underfunded execute | C/Q/U/W/H; Z30 | Cùng operation sau revert nhận funding rồi execute trong accepted retry scope; Z30paid-request loser giữQueued/Ready/notDone; không trạng thái Failed giả. |
| BR06 | TC08/14 → Governor unit/final-role integration | C/K/H188; I78 consumer scope riêng | Contract Pending-only/no role change giữ accepted; không suy browser Governor.cancel từ popupCancel hoặc consumer review. |
| BR07 | TC01/02/06/07, INV02 → queue/execute ETA integration | C/Q | Browser gửi Governor rồi Timelock/Treasury; không impersonation quyền đặc biệt. |
| NFR01 | TC01–10/14, INV01–04 → contract/attack/bounded suites | C, §4 và TV1 scoped review #60 | Bounded/safety evidence giữ nguyên; không nâng thành security assurance vô hạn. |
| NFR02 | Q-PERF → `benchmark_api.mjs`, 100 proposals/1000 votes | B lịch sử; P/source+raw hashes | Native P giữ10clients/60s và p95<1000ms từng endpoint/global, zero errors; số đo đúng từng source trong P, không dùng CI thay native. |
| NFR03 | TC11/13,Q-FRESH → BE08 CLI samples, syncer/API freshness regression | B/P lịch sử; [F29](evidence/tv4-20261129/freshness.md) source226bcb2 | P giữ20/20 dưới30s theo source cũ. PR52 merge0788803 đã FAIL outage do SQL-wait timestamp; F29 sửa root cause, focused54+DB/API26 PASS, không full benchmark rerun hoặc nới30s. |
| NFR04 | TC11/12,Q-RECOVER → BE07/BE06 + final-trace BE08 | B/C/Q/T/P | Late fifth regression FAIL trước sửa/PASS sau sửa, gồm interleave/boundary; chỉ trace sau worker close+drain được PASS. TV2 BE08 đã APPROVED đúng SHA/scope; P giữ replay/K/reorg/recovery/rollback, không còn chờ review này. |
| NFR05 | Q-CLONE → separate worktree/install, receiver | R/Q; #42closure7235592526; #40actualpacket0426eb9 accepted | Independent scoped rebuild/API/lifecycle handoffs completed, không receiver blocker/rerun. Full selected-release other-machine clone/demo còn riêng, không suy từ Linux worktree. |
| NFR06 | TC13,Q-UI → V live views, U keyboard, W real wallet; I78 | U/V/W/R sources riêng; PR70loaded-font geometry; owner visual candidate | Observed390/1366/focus/form traversal và changed consumers accepted đúng scope; owner visual không bịa details. Không all-action/session/physical-mobile/screen-reader/human selected-release rehearsal PASS. |
| NFR07 | Contract/invariant/backend/frontend CI, safety negatives | B/C/T/P + I78/CI09 trên D09; D1 | Vitest 834 PASS/1 live SKIP thuộc CI09; D1 có CI Dev riêng. Giữ FAIL BE08 lịch sử trên PR52; cần kiểm đúng SHA bản nộp và lỗi an toàn còn mở. |
| NFR08 | TC06/14,Q-CONFIG → deploy/check-roles, S/S2/S3 | C/S/S2/S3; [#20 current disposition](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20); R91 source-only; L13 local roles | Accepted public map/profile/custody/allocation and source security scopes unchanged, no repeat ACK. Selected-release artifact/history secret-risk disposition, installed-policy verification and separately authorized actual Sepolia manifest/final roles still absent; CI/planning cannot authorize signing/broadcast. |
| TC01 | FR02–09/11–13/16; §3 exact flow | K/E-SC04-L demo1000; U/W/H; L13 script700/1000/H31 | Reuse contract and local same-H proof; no evidence of selected-release connected-form exact700/1000 flow or actual Sepolia. W400/11000 is different. |
| TC02 | FR05–07; BR01–02/07; §3 quorum | H-a/contract; L13 D100 Defeated/no payout | Low-quorum local corroborated; map remaining specified Abstain/Against branches and rendered tally, not all support/session combinations. |
| TC03 | FR05–08; BR02/07; §3 tie/loss | E-GOV-INV tie/loss; E-SC04-L400=400; H-a | Reuse exact contract/historical branches; selected-release rendered tie/loss applicability unestablished. |
| TC04 | FR02/05–07; BR01–02; §3 windows | E-SC04-L S/D/duplicate/zero-weight; E-GOV-INV/H-a | Map required S/S+1/D/D+1 receipts and consumer guards; no blanket new boundary campaign. |
| TC05 | FR02/05–06; INV04; §3 attack | E-SC04-L snapshot attack; GovernanceAttacks direct/approved transferFrom; H-a | Bounded attack accepted; selected-source consumer/snapshot applicability remains, not arbitrary strategy assurance. |
| TC06 | FR07–09; INV02; §3 direct calls | E-SC04-L/E-SC04-ROLE final-role denial +positive Governor; H-a | Reuse final-role/actor scope;10 Ready(single) N/A, never manufactured by extra grants; live final roles absent. |
| TC07 | FR07–09/12; INV01–02; §3 ETA/replay | E-SC04-L E−1/E/replay/hash tampering; H-a | Map exact early/replay/tampering consumer claims; W insufficient-funds revert is not these vectors. |
| TC08 | FR03/07–08; INV02; §3 payload | E-SC04-L10 malformed; Governor82 threshold49/50; H-a/I78 | Reuse validator/form guards; distinguish no evidence for selected-release uncovered input rendering from new restrictions; zero request remains allowed. |
| TC09 | FR07–09/11–13; INV03; §3 competing budget | K/E-SC04-L7000+6000/topup3000; U/W/H retry | Exact selected-release7000/6000 same-H rendered linkage unestablished; W11000/topup2000 accepted but distinct. |
| TC10 | FR03/08–09/13; INV01; §3 shared request | K40/40; H-bfourorders; Z30zero/P2-first; T16 four local R/A/U combinations; same-H replay 4/4 (§6); I78 | Link selected release to applicable source and independent evidence; not MetaMask or testnet. |
| TC11 | FR09/11/13–14/16; §3 recovery | B/U/T/P/F29; BE07 run-7 PG18.4/H67; L13; L15 restart API và worker + SQL | Giữ reorg/K2/503/409/final trace đã nhận. Mất kết nối ngắn không chứng minh cảnh báo >30s hoặc lỗi ở mọi pha. |
| TC12 | FR04/06–09/11/13–16; §3 fresh DB | BE06 e4c3ce4/H67 sáu proposal/chín vote/hai khoản chi; B/#42; L13 và L15 mỗi lượt H31 riêng | DB mới khớp trong từng lượt; chưa đối chiếu đủ tám trạng thái và biên trên bản chọn, chưa có reconstruction Sepolia. |
| TC13 | FR01–05/07–08/10–12/16; §3 wallet/forms | U adapter/W MetaMask/V live views/I78; #19/#36 closed | New L13 navigation is read-only; retain accepted interactive scopes. Only uncovered required network/rejection/validation/HTML/form claims need closure; human selected-release verdict absent. |
| TC14 | FR03/07–10/13; INV02; §3 cancellation | E-SC04-L/E-SC04-ROLE/H-a Pending creator/deployer denial | No selected-release rendered Governor.cancel/history acceptance established; popup Cancel and I78 are not this action. |
| INV01 | TC07/09/10; §4 independent paid-request oracle | E-GOV-INV fb7d5c5 bounded shared100×50; K/H-b/Z30 corroboration | Accepted bounded once-only payment; selected-source applicability, not a new unbounded campaign/backend/testnet guarantee. |
| INV02 | TC06–08/14; §4 valid proposal→Timelock→Treasury | Same E-GOV-INV shared campaign +final-role/attack traces | Accepted bounded authorization/ETA oracle; actual deployment final-role/payment chain absent; no physical-drain assurance inferred. |
| INV03 | TC01/09/11/12; §4 Transfer ledger oracle | Same E-GOV-INV; E-RAWSQL-22/H52/Z30/L13 separate ledgers | Reuse each same-H ledger separately; no merged ledger/current-release proof; actual Sepolia in−out equality absent. |
| INV04 | TC04–05; §4 per-voter checkpoint oracle | Same E-GOV-INV; snapshot/allowance attack regression | Accepted bounded weight/supply oracle; no signatures/ERC1271/unbounded strategy claim; L13 local8×16 does not replace CI100×50. |

**Disposition giữ nguyên:** mười `TC06/{A,B,C,D,funding,deployer,caller,recipient,outsider,recipient2}/execute/Ready(single)` là **N/A — production-unreachable**, không phải PASS, theo [TV1 review](https://github.com/SE2026-21-1/dao-budget-simulator/pull/21#pullrequestreview-5901055037). Governor chỉ scheduleBatch trong audited role graph; single ID vẫn Unset. Giữ Ready(batch), ETA, replay và bootstrap negatives; không nhập source/evidence cá nhân của #21 hoặc gán campaign đó cho source sạch.

## 7. Gói evidence và điều kiện đóng acceptance

Mỗi TC (đặc biệt **TC05/06/07/08/10/14 từng ca riêng**) phải lưu: mục tiêu attack; setup actors/funds/roles/clock độc lập và reset; source+integration commit SHA/manifest hash; môi trường/tool versions; **lệnh thật đã chạy**; expected và actual; calldata/description bytes/3 IDs khi liên quan; raw trace hoặc receipt (revert eth_call không có txHash phải ghi là call trace, không bịa receipt); decoded error/args; balance/state/paid/operation/roles trước/sau tại block/hash; cơ chế chặn; người chạy và reviewer. File test dự kiến và lệnh kế hoạch không là evidence. Attack negative phải có valid control để không kết luận bảo vệ đúng từ fixture hỏng.

On-chain local/testnet evidence luôn có chainId, addresses, deployment blocks, txHash, blockNumber/hash/timestamp, receipt status và event topics/data; testnet có explorer link. Replay bổ sung H/hash/revision và sorted exports/diff/historical eth_call; performance bổ sung raw samples/cấu hình/công thức p95; UI bổ sung ảnh/video/network/wallet log đã che bí mật; invariant bổ sung seed/runs/depth/action counters/successful execute/counterexample nếu có. Không commit khóa/RPC credentials hoặc dùng transaction hash tổng hợp làm giao dịch thật.

TV4 chỉ đổi trạng thái một TC/INV/Q thành **ĐẠT đúng scope** khi có actual evidence tái lập gắn đúng source, đủ positive/negative và oracle độc lập; accepted bounded INV/backend/consumer/receiver scopes không bị mở lại vì thiếu claim rộng hơn. Nghiệm thu cuối vẫn cần mọi FR/BR/NFR đủ evidence theo selected release, không lỗi chi sai/bypass mở, full selected-release clean clone/demo, actual authorized Sepolia ít nhất một Executed và một Defeated, same-H rebuild và valid human/group release decision. Không giảm Core hoặc suy whole acceptance từ CI/fixtures/owner visual candidate.

### QA08/10 — cách kiểm độc lập trước khi ký nhận

1. **TV2 và TV4:** từ mẫu thô [BE08](be08.md), loại riêng warmup, đối chiếu
   số request và lỗi, sắp độ trễ tăng dần, lấy hạng `ceil(0,95 × N)` (từ 1)
   cho toàn bộ và từng endpoint. Không lấy trung bình p95. Giữ workload thực
   có transfers của P, không gán tỷ lệ minh họa Q-PERF. Với mỗi mẫu đủ K,
   so thời điểm xác nhận với lần thấy đúng giao dịch trên API và publication
   SQL; tách 10 mẫu rảnh/10 mẫu tải khỏi outage. Đoạn mất kết nối L15 không
   thay kiểm cảnh báo của Q-FRESH.
2. **TV3 và TV4:** dùng cùng bộ dữ liệu đã xác định, ghi viewport, trạng thái
   và đường đi focus theo Q-UI; ở từng bước ghi hành động, kết quả và ảnh.
   Đối chiếu số tiền, trạng thái và H/hash/revision với API, không chỉ ảnh đẹp.
   Khi sai mạng phải không gửi; khi từ chối phải giữ form. Không dùng preview
   fixture để kết luận có giao dịch hoặc dữ liệu chain.
3. **Người kiểm trên máy khác:** theo [hướng dẫn clone](evidence/tv4-20261215-closeout/qa.md)
   sau khi có SHA/tree bản chọn. Đọc `report.json` đầy đủ theo workflow;
   riêng **bản trích L15** chỉ cần kiểm ngoại tuyến từ thư mục gốc như sau.
   Kết quả mong đợi là `true`, exit 0 cho đối chiếu nội bộ, không phải chạy
   lại runner hay kiểm lại SQL gốc.

```bash
jq -e '
  .finalBlock as $h | .apiRestart.recovered as $p |
  .status == "PARTIAL_NOT_ACCEPTANCE" and .liveTestnet == "LIVE_TESTNET_NOT_VERIFIED" and
  .cleanup.status == "PASS" and .actual.chainId == "31337" and .actual.confirmations == 2 and
  .apiRestart.transportFailedWhileStopped == true and
  .steps.apiRestart == "PASS" and .steps.workerRestart == "PASS" and
  .steps.sameHFreshDatabaseRebuild == "PASS" and .rebuild.result == "equal" and
  .rebuild.hash == $h.hash and ($p.snapshotRevision | length > 0) and
  all(.apiRestart, .workerRestart;
    .indexedStateUnchanged == true and .sqlBefore == .sqlAfter and
    (.sqlBefore | (length == 13) and has("checkpoints") and has("treasury_totals")) and
    .recovered.chainId == "31337" and .recovered.deploymentId == $p.deploymentId and
    .recovered.asOfBlock == $h.number and .recovered.asOfBlockHash == $h.hash and
    .recovered.snapshotRevision == $p.snapshotRevision and .recovered.sync.status == "synced")
' docs/evidence/tv4-20261215-closeout/rehearsal.json
```

4. **Nhóm:** nếu lệch nguồn, thiếu mẫu hoặc sai kết quả, giữ log, nêu mã,
   kênh và điểm lệch đầu tiên; không ghi PASS. Khi bàn giao, đối chiếu
   [bốn nhóm bằng chứng và diễn tập](report/tv4-qa-devops.md#diễn-tập-bảo-vệ-bc-03)
   với cùng bản chọn. Không gộp revision của hai DB độc lập: kiểm cùng
   H/hash và diff chuẩn hóa khi rebuild; revision phải khớp giữa các bên
   đọc cùng một bản công bố.

## 8. Phụ thuộc nghiệm thu hiện hành — 09/12/2026

**Supersession authority14/12/2026:** các hàng dưới giữ snapshot09/12 và
source/gap lịch sử. Áp dụng [ADR§6](sc10-deployment-architecture.md#6-recorded-authority-duties-and-independent-gates)
cho trách nhiệm hiện hành: TV4 D3/D4 authority/Decision-v1 ACCEPT, individual
dispositions, current nine-wallet manager, own-generated evidence duties và project
residual-risk decision authority đã ACK. “Risk disposition PENDING” chỉ là
proposal/exposure cụ thể chưa được qualified/disposed, không thiếu tên decision-maker.
Historical-record custody/coverage còn UNKNOWN; không gán reviewer làm custodian,
không hỏi lại các ACK hoặc mở lại receiver/unchanged evidence review.

| Owner | Disposition / việc thực sự còn thiếu |
|---|---|
| TV3/TV2/TV4; receiver owners | **#19/#40/#41/#42/#43 accepted/CLOSED đúng scope/source.** #40actualpacket0426eb9 đã accepted, không access/lifecycle/newwindow blocker; #41local6766e5e/H52 khác SQLqueryH58; #42hai receiver source/run riêng. Historical503 rootUNKNOWN và #40degraded/unknown16/rawfalse giữ giới hạn. Không request receiver/governance/BE06 rerun. |
| TV1/TV2/TV3/TV4 integration | **PR78/I78 +actualDevCI09 COMPLETE.** PR69/70 inherited scopes preserved, F78/F69/F70 findings resolved; owner-reported visual accepted candidate. Không còn pending same-consumer re-review/integration/humanvisualcandidate blocker. Approval không áp dụng future source changes hoặc selected-release live acceptance. |
| TV4/dung0611 +human custodians/nativefunder; TV1/TV2 review | **#20 actual UNKNOWN_NOT_READ_HOLD; live acceptance chưa có.** [Current issue20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20) đã có public account map/current profile; ownerTTL480/FUNDING2/2/2, numerical allocation/reserve/incoming accounting và backup/custody/exclusive-use accepted đúng recorded scope. Không re-request map/custody/allocation đã accepted, không coi hold là measured0 hoặc fundedproof. Còn technical peer review của delta (kể cả PR88 downstream-future-sign-floor remediation), guarded model assumptions +human timing acceptance, separately authorized actual-state disposition, installation/cutover. Distinct live funding/bootstrap và actualSepolia approvedsource/manifest/roles/real-time Executed+Defeated/explorer/receipts/balances/same-H vẫn thiếu; không suy quyền signing/transfer/broadcast từ planning/peer/CI. Không agentwallet/key/keystore/backup access. |
| TV1/TV3 +groupTV2/TV4 | **PR62/PR73 optional What-if scope chưa groupselected**, không implicitdefer/OptionC approval. Offline compiler/read-policy/SDK evidence không actual approved endpoint/instance/deployment/runtimekeccak/H/hash/numericfinality-staleness/read-onlygrant. Nếu selected, đúng consumer/livepolicy acceptance còn riêng; simulation không permission gửi tx. CoreFR/BR/NFR/TC/INV không bị giảm khi chọn scope. |
| Authorized riskowner +group/TV4 | **Release-risk disposition PENDING**, không waived bởi I78/CI09. Chốt exact runtime/exposure +limitedcarry-forward hoặc targeted remediation cho lockeddependency advisories và selected artifact/history secret-audit evidence; không speculative upgrade/productionedit. |
| Nhóm +TV4 | **#44 NOT RELEASE-READY; #6/#7/#16 PARTIAL.** Thiếu finalscope/selectedreleaseSHA/immutablemanifest+digests; map accepted historical and changed-consumer scopes tới exact remaining R/A/U claims (§6), full selected-release other-machine clone/demo/E2E, actual#20, finalreport/slides/rehearsal/video và human/grouprelease approval. Owner visualcandidate không thay các gate này. PR52/main chưa được release approval; Dev/GHCR publication không là main/tag/release/testnet. #18/#36/boundedinvariants giữaccepted; #56retired. |

Các tham số nghiệp vụ, TC01–TC14, INV01–INV04 và chỉ tiêu NFR trong requirements **không phải quyết định mở** để tùy ý giảm phạm vi. Khi đổi cấu hình demo được nhóm duyệt, cập nhật nhất quán requirements/config/deploy/test/evidence, không thêm shim hoặc báo đạt bằng dữ liệu giả.

## 9. Nghiệm thu frontend OpenStack

Áp dụng cho từng release được chọn theo [runbook](../deploy/frontend/README.md).
Ghi riêng kết quả origin, staging và apex theo thời gian UTC, SHA, workflow/run,
artifact ID, SHA-256 và runtime; chưa truy cập được thì ghi chưa kiểm, không PASS.

| Ca | Tiêu chí đạt |
| --- | --- |
| Provenance | CI checkout đúng SHA, cài theo lockfile, test/lint/typecheck/build đạt. Pin sai digest, run thất bại hoặc artifact hết hạn bị từ chối, không đổi release đang phục vụ. |
| Origin và HTTPS | `nginx -t` đạt. Đối chiếu `/release.json`, `/runtime-config.js` và bundle với release đã duyệt qua loopback, preview rồi apex sau cutover. TLS hợp lệ, không chuyển hướng lặp; `/healthz` hoặc HTTP 200 đơn lẻ không đủ. |
| Trình duyệt | Mở `/`, đi tới route lồng, refresh trực tiếp `/proposals/123`: SPA tải được JS/CSS đúng MIME, không lỗi tải module. Asset thiếu, file ẩn, `/api` và `/backend` không trả HTML SPA hoặc chuyển tiếp API. HTML/runtime không cache; asset có hash immutable; kiểm `nosniff`, chống framing và referrer policy. |
| Runtime | Fixture phải hiển thị dữ liệu mô phỏng và khóa giao dịch. Live gọi thẳng [API HTTPS](stable-api-tunnel.md), khớp CORS, chain/deployment, địa chỉ và dữ liệu manifest. Sai identity, lỗi TLS/API hoặc runtime thiếu không được biến thành kết quả fixture đạt. Không ký giao dịch. |
| Phục hồi | Diễn tập trên origin cô lập với hai release phân biệt: ép smoke sau switch thất bại, xác minh SHA/runtime/asset cũ được phục hồi; kiểm cả rollback chủ động. Thử lại qua HTTPS khi được phép; không gây lỗi trên apex. |

Không suy #20, TC13 ví thật hoặc #44 từ bài kiểm hosting. Anvil chỉ là rehearsal;
nghiệm thu Sepolia cần bằng chứng riêng cho chain `11155111`.
