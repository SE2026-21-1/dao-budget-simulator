# TV4 — QA/DevOps và nghiệm thu tích hợp

Cập nhật03/12/2026. Dev baseline **ad92d11dab8c137830a6d78a47d94e4c8db861f1**; main **ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4**, PR52 giữ Draft. Baseline không tự thành release pin; preparation Sepolia vẫn **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**. [Disposition lịch sử](../evidence/tv4-followup-20261129/acceptance.md), [inventory80group](../evidence/tv4-followup-20261129/qa/inventory.md), [scope/hashes](../evidence/tv4-followup-20261129/qa/scope.json) giữ nguyên, không sửa sealed evidence. **#6/#7/#16 OPEN/PARTIAL; #20 BLOCKED; #44 NOT RELEASE-READY.**

## Phương pháp và evidence đã nhận

TV1 contract; TV2 indexer/SQL/API; TV3 wallet/UI; TV4 acceptance/CI/traceability theo [assignment](../TV4_Cong_viec_Testing_Deployment.md), [matrix](../test-plan.md). Ghi source/tooling/artifact/manifest, actors/reset/order/H/hash/revision và actual receipts. Success đi EOA→Governor→Timelock→Treasury; receipt0 giữ state/logs0. BUD Transfer là ledger; BudgetDisbursed không debit lần hai. F0/reset và S/S+1/D/D+1/E−1/E theo matrix; Ready là operation state.

| Scope | Accepted/observed | Giới hạn |
|---|---|---|
| Integration/CI | PR63/64/66/67/65/68 và PR71/72 merged; [Dev ad92 pushCI46851625749/fallback46851625494,12actualcheckouts](https://github.com/SE2026-21-1/dao-budget-simulator/pull/72#issuecomment-7341311218) SUCCESS | Actual Dev push khác PR synthetic merge-ref; PR72 importer dùng SYNTHETIC fixture, không actual Sepolia/DB/API acceptance; CI/GHCR≠release |
| F29 | Fix226bcb2/PR68mergedCDC, realTV2approval6101555511,55focused+26privatePG/API PASS0 | HistoricalFAIL46151188754 giữ nguyên;3.367s SQL attribution inference, không measuredprofile hoặc nới30s/31.250s |
| QA05/contract | Historical188PASS/10N/A qua3d539f1(184)+03b8696(4); [13commonobjects/source giốngCDC](../evidence/tv4-followup-20261129/qa/common-contract-continuity.json) | Không198PASS/newcampaign; source identity không runtime/artifact/API/UI equivalence; không nhập personalpayload |
| Local pipeline |6766e5e/H52 actual adapter/extension11000retry/topup2000/workerSQLAPIUI accepted; #41closed | Không thay exact1000/A+B700; SQLqueryH58≠publicationH52; không rerun |
| Receiver/handoff |#8/#9/#19/#40/#41/#42/#43closed; [actual40](../evidence/tv4-followup-20261129/issue40/README.md) |#40exec7526/packet0426 vẫndegraded/unknown16/rawfalse/Bash143≠Windows−1/Linuxwait255; historical503rootUNKNOWN |

## Bổ sung zero-request/P2-first

Old R-only: source498/tooling004, [raw](../evidence/tv4-followup-20261129/qa/zero-reverse.json), [command](../evidence/tv4-followup-20261129/qa/zero-reverse-check.txt), H29/hashd97356…fa5f, R PASS/A-U SKIP. Hash tooling cũ bind Git004, không ép script mở rộng phải có hash cũ.

New [R/A/U proof](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json), [commands/exits](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/reproduce.txt): product **cdc4a313392e3694f67bec87d051c46772a733ea**/tree4a6b34fe, Node24.15/Anvil1.8.5/solc0.8.37/privatePG16.15/actualworker/API/Vite/Chrome157, owned unlocked-local adapter **NOT MetaMask**. Final-measured exit0/27.27s, **một case zero/P2-first**, không new-head campaign. H29/**fa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd**, SQL/API/renderedrevision **3d4cc741-ecd7-418a-adf7-34861820c6e2**; winnerreceipt1/loser0+RequestAlreadyPaid(ZeroHash)/logs0; onepayout2000; balances8000/0/2000; winnerExecutedDone/loserQueuedReadyNotDone/paidtrue. Native Execute đọcpaidtrue tại **latest/head31**, không publicationH29; completeobserver/12providerentries/nonce0x5/head0x1f không đổi, không signing-send. Screenshot cũ thiếu font asset không chứng minh intended-font layout; loaded-font geometry/retry proof của PR70 là evidence riêng.

Health **ok/synced/rawDecodeComplete=true/ignoredAncillary16** chỉ newCDC, không upgrade#40. OwnedAnvil/PG/worker/Chrome exit0, Vite143; cluster removed/PIDs absent. Initial failure và successful harness revisions giữ riêng, không cộngcases/campaign. Separate titleoverflow không làm payment/preflight FAIL hay responsivePASS; candidateCSS được [actualgeometry1366/390 trên static-record replay](../evidence/tv4-followup-20261129/frontend-layout/browser.json), không rerun chain.

## Tiêu chí #6/#7/#16 — source, evidence và phần còn thiếu

PASS chỉ trong scope được dẫn; FAIL giữ failure thật đúng source; SKIP là chưa chạy, không PASS; N/A chỉ precondition production-unreachable đã review; BLOCKED là thiếu evidence/prerequisite/quyền, không tự kết luận product lỗi. UNKNOWN là giá trị chưa biết, không measured0. [Inventory80group](../evidence/tv4-followup-20261129/qa/inventory.md) giữ chi tiết từng actor/state/reset/order/channel;80group không phải80case bắt chạy lại. Bảng dưới cập nhật disposition hiện hành, không thay raw packet.

| Issue / tiêu chí | Status | Full source / evidence / environment | Missing / người xử lý |
|---|---|---|---|
| #6 Q01-01/02/04/05: setup, clean common integration, ABI checker, BE01/PostgreSQL và actual-checkout CI | PASS | Dev **ad92d11dab8c137830a6d78a47d94e4c8db861f1**; [postmerge12checkouts](https://github.com/SE2026-21-1/dao-budget-simulator/pull/72#issuecomment-7341311218), [accepted65/68](../evidence/tv4-followup-20261129/ci/README.md); GitHub-owned isolated CI/Node24.15/PostgreSQL18.4 | Scoped integration only; không lặp constraints/campaign hoặc CI thành whole-system acceptance |
| #6 Q01-03: PR70 frontend existing Vitest thực sự chạy | PASS | **c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4**; CI46785569994/46785570018, actualcheckout **ee1893101f1c2daef981cf590257913392d253ac**/parentsCDC+c4a,207PASS/1opt-in-liveSKIP; GitHub Node24.15 frontend job | Không relabel old-base CI thành ad92 CI; không lint/build thay tests |
| #6 Q01-03: Dev frontend Vitest integration | BLOCKED | Dev **ad92d11dab8c137830a6d78a47d94e4c8db861f1**; current69 CI actualad92+54b vẫn lint/build only; PR70 step chưa merged | TV3 consumer/native-retry/title disposition + PR70merge + actualpostmergeDevCI. TV2 [APPROVED6145928502](https://github.com/SE2026-21-1/dao-budget-simulator/pull/70#pullrequestreview-6145928502) đã có, không request lại |
| #6/#7 frontend opt-in live API test của PR70 CI | SKIP | **c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4**,207PASS/1SKIP tại ee189310; GitHub offline/frontend scope, live environment không supplied | Không liveAPI/MetaMask/testnet acceptance; selected live scope cần authorized packet riêng |
| #6 Q01-06/09: accepted independent module/receiver handoffs | PASS | Local pipeline **6766e5ee2d8c466542687cbeb09677c4d11e5463**/H52; receiver executable **7526e045753707599e98d08d69f1b64380027291**, [packet0426eb9](../evidence/tv4-followup-20261129/issue40/README.md); local extension/SQL/API và separate Windows/WSL lifecycle environments | #19/#40/#41/#42/#43 CLOSED, không reopen/rerun; degraded/unknown16/rawfalse/503rootUNKNOWN và SQLqueryH58≠publicationH52 giữ nguyên |
| #6 Q01-11; #7 Q04-FRESH: F29 remediation | PASS | Fix **226bcb2f2eff9c99393da400040b87ce595d0f9d**→Dev **cdc4a313392e3694f67bec87d051c46772a733ea**; [evidence](../evidence/tv4-20261129/freshness.md),55focused+26privatePG/API0 và acceptedpostmergeCI; Node24.15/privatePG16.15/local và isolatedGitHub CI riêng | Scoped fix;3.367s SQL attribution inference, không measured profile hoặc nới30s/31.250s |
| #6/#7 F29 historical PR52 rpc_outage run | FAIL | Actualcheckout **0788803b047510a2e1dc0e80fee5a949c248f02b**, [run46151188754](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46151188754), [raw source/failure](../evidence/tv4-20261129/freshness.md); GitHub BE08/PostgreSQL outage environment | Giữ historical failure/source, không gọi currentpushDev FAIL hoặc xóa bởi fix/greenCI mới |
| #6 Q01-08/10/12: selected-source redaction, full Q-CLONE/demo và whole QA01 | BLOCKED | Baseline **ad92d11dab8c137830a6d78a47d94e4c8db861f1**; [26focused/install/build0](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7341153297); same Linux machine/Node24.15/npm10.9.9/sharedtoolcache, no chain/SQL/demo/rebuild | Nhóm chưa selected fullSHA+immutablemanifest; TV4+module owners nhận remaining scope/#20/#44. Không đọc secret files hoặc nhận same-machine thành fullothermachine |
| #7 Q04-MAP/BOUNDARY/RESET: FR/BR/NFR→TC/INV/F0/reset/order/boundary delivery | PASS | Delivered matrix/inventory tại **c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4**; [matrix](../test-plan.md), [80group inventory](../evidence/tv4-followup-20261129/qa/inventory.md); document/source review, không runtimecampaign | Plan đầy đủ không chứng minh expanded case/channel đã chạy;80group không80reruns |
| #7 accepted TC11/12/13 và INV01–04 scopes | PASS | **6766e5ee2d8c466542687cbeb09677c4d11e5463** local backend/browser/extension H52 và **896f93ea282d76fa72339a97ea12339240c16da4** receiverH22; [matrix/source packets](../test-plan.md); bounded100×50/fourproperties chung5000calls và source-specific nativePG/browser/receiver environments riêng | Không new benchmark/Foundry/rebuild/receiver/extension campaign; không arbitrary-strategy/formal proof hoặc full expanded UI claim |
| #7/#16 historical QA05 reachable cases | PASS | **3d539f141c5deca3ba3c3b2369fe8c891fcb64d7** (184) + **03b86960e692ccbb87f265ca07ba84fe90864ff1** (4); [disposition](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16#issuecomment-6878134641); historical local Anvil/browser/sharedprojector, not CLIworker/MetaMask/testnet | Historical PASS188/FAIL0/SKIP0/N/A10/BLOCKED0 là2sources, không198PASS/mộtledger/cleanDev campaign; failed/operator attempts gốc giữ nguyên |
| #16 TC06 Ready(single),10actors | N/A | Reviewed **94d5367c8d60326b9b9f7de09265be531743f3b8**, [TV1review5901055037](https://github.com/SE2026-21-1/dao-budget-simulator/pull/21#pullrequestreview-5901055037): audited Governor sole proposer/scheduleBatch-only, singleUnset; reviewed local final-role environment | Không thêm privilege/impersonation để ép reachable/PASS; Ready(batch)/ETA/replay vẫn có nghĩa |
| #7 TC10 / #16 Q05-10z2 zero/P2-first | PASS | **cdc4a313392e3694f67bec87d051c46772a733ea**/H29/hashfa20…b2bd/revision3d4cc741; [R/A/U raw](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json); Node24.15/Anvil1.8.5/privatePG16.15/actualworkerAPI/Chrome157/NOTMetaMask | **Một case**; nativepreflight latesthead31 riêng, không c4a/ad92/54b/newcampaign/historical188 hoặc mọiTC10 |
| #7 TC01–10/14; #16 exact remaining expanded attack channels/changed consumers | BLOCKED | Baseline **cdc4a313392e3694f67bec87d051c46772a733ea**, [per-row inventory](../evidence/tv4-followup-20261129/qa/inventory.md); remaining selectedsource/channel reconciliation **chưa runtime**. Old498R-only A/U SKIP giữ nguyên | TV4+moduleowners chốt exactcase/channel/changedconsumer/fullsource evidence, không wholesale188rerun/thu hồi accepted scope |
| #6/#7/#16 required testnet/release dependencies | BLOCKED | Preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**, [#20publicinput handoff](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7255907561); actual Sepolia/selectedrelease environment **chưa có** | Human public packet và groupdecision bên dưới; actualmap/custody/caller/nativefunder UNKNOWN; PR52Draft, không release/tag/mainpromotion |

## PR69/70 — current source và independent technical scope

| Candidate | Source / actual checks | Peer, CI và integration disposition |
|---|---|---|
| PR69 remediation | Normal-pushed **54b7941cc45db2461da4d6e80917682f8ca05b2d**, GitHub PR head converged54b; runtimefix1e7646d375ce87ce408a00d3c2f1721a97389787 + regression75927f71de6121e0ddf382b8e276a42dc588d8d6 + hosting5a6d85d6450d749c63ab8877c42c6df990512d14; [immutable raw packet](https://github.com/SE2026-21-1/dao-budget-simulator/tree/54b7941cc45db2461da4d6e80917682f8ca05b2d/docs/evidence/tv4-pr69-20261203) | TV2 [REQUEST_CHANGES6161865536](https://github.com/SE2026-21-1/dao-budget-simulator/pull/69#pullrequestreview-6161865536) on5147 giữ history; genuineTV2 Escape+fullc623→latestdelta và TV3humanvisual còn thiếu. Matching54bpreviewPASS; **PRCI47013023352 SUCCESS/watch0**, fallback47013023128SUCCESS; actualad92+54b, frontend lint/buildonly. Chưa merge, không Devpush hoặc release |
| PR70 unchanged | **c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4**; [current provenance](../evidence/tv4-current-20261203/provenance.json), [independent immutable packetfd245](https://github.com/SE2026-21-1/dao-budget-simulator/tree/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203), [existing updated comment7331481264](https://github.com/SE2026-21-1/dao-budget-simulator/pull/70#issuecomment-7331481264) | **HOLD/NOT MERGED**: TV2approval6145928502 giữ; sole missing TV3 consumer/native-retry/title disposition. Technical checks không impersonate TV3; current-base remote CI/postmerge Dev chưa có |

PR69 final-source local Node24.15/npm10.9.9/Linux: `npm test -- --maxWorkers=2` **457PASS/1opt-in-liveSKIP**, lint0 với8existingwarnings, explicit `tsc -b`0 và TypeScript/Vitebuild0; built redirect file comparison0. Runtime TokenAmount SHA256 **4c46c51bb351c8d6bba6e157d852c014ea94c9cfa72695280e9021a9db310405**; persistent real-browser regression scriptSHA256 **71c08d927803a385c7628cf66227f157039742be8cdadde7f1bef108d3db5867**. Playwright Chromium157.0.8103.38,390×844/1366×768: stationary Copy→Escape stays closed/focus returns, intentional+2px movement reopens neighbor, Enter/Tab/ShiftTab/outsideclick, canonical browserclipboard readback **10635.124999999999999998**, separate injected clipboard rejection và touchopenclose PASS. Synthetic/local browser không liveAPI/realwallet/humanvisual acceptance. Initial wrapper timeout và fixture-selector-before-Treasury-reconciliation failure giữ riêng, final unchanged-source checks PASS; không productfailure bị xóa.

Installation precision: parent initial locked `npm ci --prefix frontend --no-audit --no-fund` exit0 dùng **Node22.23.3/npm10.9.9**; sau đó Vite/finaltests/lint/tsc/build/browser dùng **Node24.15.0**, cùng installed lock không đổi. Không nhận install là Node24-only/cold/clean toolchain; không rerun install để sửa nhãn.

Current [PR69frontendjob143935433870](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47013023352/job/143935433870) SUCCESS; [raw log](../evidence/tv4-current-20261203/pr69-frontend-ci.log) SHA256 **b784ae1573a8c9ba526c535b8dccf683f9d4c970225acfba17243932e2c76042**. Actualcheckout **ac2341fcb2afbfe1ae5a4068e3b837a3b3390f1c**, parents **ad92d11dab8c137830a6d78a47d94e4c8db861f1 +54b7941cc45db2461da4d6e80917682f8ca05b2d**, tree **725c728f03ff4b72841f077f20c40ab8cc0f5b3d**: [actual commit metadata](../evidence/tv4-current-20261203/pr69-ci-commit.json) proves current-Dev PR synthetic checkout, **không Devpush/merge** dù storedRESTbase cònCDC. Frontendjob vẫn **lint/build only**, không457CItests/Vitest;457PASS/1SKIP là local. **FullPRrun47013023352 SUCCESS/watch0**, [final jobs/steps](../evidence/tv4-current-20261203/pr69-ci-result.json); fallback47013023128SUCCESS và featurepushCI47013020029SUCCESS xét riêng. Không dùng onefrontendlog làm actualcheckout proof cho mọijob.


PR69 persistence scope chỉ **self-delegation across client-route unmounts**. Full document reload **không** restore transaction status/hash/receipt; localStorage chỉ disconnect preference. Treasurydeposit/proposal controllers vẫn route-local, không blanket all-transactions/reload/real-wallet guarantee. Old published5147 direct/reload404 giữ historical. **Matching54b preview đã xác minh**: deploy **6b10c7b7298db5bfe0fb4323** ready/commit_ref54b,1redirectprocessed; actualdirect+reload `/proposals`20rows và`/treasury`10Transferrows hoạt động; bundle/CSS/runtime-config đúng contenttype/nonHTML. [Raw postpush preview](../evidence/tv4-current-20261203/postpush-preview.json), capture03/12 01:38UTC. Public **fixture-v2**/readonly navigation, không liveAPI/RPC/wallet/chain/humanvisual acceptance; newremoteCI xét riêng.

PR70 independent Node24.15/npm11.12.1: currentDevad92+headc4a private synthetic tree **b45468349e018b3aca924f07fbc1cd919dbf1bbe**, [145focused/7files](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/focused-frontend.log) và [BE06currentbase6PASS](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/base-delta-be06-pinned.log), exits0. CDC→ad92 là19paths: docs **và BE06manifest.ts/test**; không frontend/CLIworker/SQL/API implementation delta, **không wholly docs-only**. Initial wrong borrowed backend dependency/tsx failure giữ trong [exit ledger](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/exits.txt); exact private lockinstall sửa environment, không productchange.

Private future reconciliation **PR69 input5147 + PR70c4a**, resolved tree **a5c76aef0cf79638544ec2b8c612bc4ea9170ebb**; currentDev overlay tree **cf7c93fcd4235d8fb014ecec41d1644d00a64539**, frontendtree **1e12f30ac8518b9a5de6aca4bcb5e828c83666a8** identical before/after overlay. [177focused/8files](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/combined-focused.log) và [typecheck0](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/combined-typecheck.log). **Không published/integrated, không gồm later54b Escape/hosting commits**. Future integration phải resolve silent duplicate `isUint256` dù textualmergeclean: giữ canonical≤78digit helper cùng cả loadSummary/assertProposal guards; giữ PR69 stylesheet/list-detail wrapping và unusedSwiss deletion, không hồi obsoleteCSS.

Hai private frontends: [16loaded-Inter full-title checks](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/browser-layout.json) + [8malformed proposer/deadline native retries](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/browser-recovery.json) at1366/390,0pageerrors. Actual controls/syntheticHTTP, không DOM/state manipulation, RPC/SQL/wallet/tx hoặc TV3humanapproval. Initial browser-runner closure bug retained; ownedtab/services stopped. [Archive doccheck341](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/doccheck.json) chạy disposablearchive only; sealed150/22/74/6inventory checks không thêm cases. [11CIcheckout digests](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fd245f3f83330dd07ad915cf2a2c86497650204f/docs/evidence/tv4-pr70-disposition-20261203/ci-checkouts.txt) vẫn **ee189310/parentsCDC+c4a**,207PASS/1liveSKIP, không currentDevremoteCI hoặc postmergeDev proof. Dẫn immutablepacket thay copy raw trùng.


## #20 — public packet và human handoff

Latest candidate [refresh02](../evidence/sc10-half-gwei-20261203/refresh-02/refresh-report.json)
17:15UTC/H12264299: quote46wei/pending43, all balances/nonces/code and gas
unchanged; same0.0386399175ETH reserve. Exact deadline/hash in
[addendum](../evidence/sc10-half-gwei-20261203/README.md), no authority granted.


### Addendum mới —0.5gwei/0.05ETH, chưa quyền funding/deployment

[Packet riêng](../evidence/sc10-half-gwei-20261203/README.md) không ghi đè1gwei:
77279835padded gas giữ nguyên, cap đề xuất500000000wei ⇒0.0386399175ETH.
6native values0.002038753 là redistributed reserves, không cộng lần nữa;
6native fees0.00074661. Deployer gross funding0.002785363, own12tx reserve
0.0358545545, remainder conservative0.0113600825ETH từ actual0.05.

Actual read-only refresh16:26:26–16:27:08UTC/H12264091/hash
`0x73445c2c380571fc3c5e73258bfcacfe562165c224826989c4251562052eaf0a`,
9nonce0/0/code0x; quote53wei, pending basefee52.104requests,7estimates/
7padded calls; native207391→248870 và Governor29437589→35325107 không đổi.
Overrides/projected states không actual funding/deploy hoặc mempool proof.
17+7full-fork audits được reuse, không chạy lại campaign; nonce0–5/CREATE6–10
vẫn conditional. Sourcee17/mapdigest không đổi; backend manifest fields pending.

[Human commands chưa chạy](../evidence/sc10-half-gwei-20261203/human-commands.md)
và helper funding mới dùng exact raw hashes/toolkitHEAD, cap/budget/expiry,
owned0700/0600 paths, anonymous FD3, signed identity fsync trước send, canonicalK2,
fail-stop/reconcile/no retry. Synthetic tests không actual keys/network.
Quote expiry16:32:07.753UTC đã hết; new helper peer review, exact fresh packet,
explicit authority, off-machine backup và exclusive-use cần human xác nhận.
Local backup chỉ human-reported verified; #20 OPEN/BLOCKED. Các1gwei/first-GOV/
readiness sections dưới đây là snapshots lịch sử, không current spend authority.


### Hiện hành — full simulation, budget proposal chưa quyền chi tiền

[Full owned-fork packet](../evidence/sc10-full-fork-budget-20261203/README.md):
17bootstrap+7demo thực hiện tuần tự, unchanged role/history/receipt K2+tip audits
PASS; Executed700/200 chi1000BUD còn9000, Defeated100/200. Đây là simulation với
local impersonation/mining/time travel; không actual Sepolia deployment/acceptance.
Remote reads/explicit hypothetical state+time estimates tách khỏi fork receipts;
no remote mutation, no private/signer access; owned PID/socket/data đã cleanup.

Sourcee17/mapSHA256edfcd6e5…9c87d không đổi. ForkH12263874, real post-observation
15:39:11UTC/H12263891: deployer0.05ETH,8role0wei,9nonce0/0. Quote245wei/gas,
cap **đề xuất1gwei**.24campaign padded reserve0.075786615ETH +6native fees
0.00149322 =0.077279835ETH; selected proposed deployer-funder reserve deficit
0.027279835ETH. Không phải actual cost tại current quote, không campaign-funded proof.
6prefunds nonce0–5 ⇒ CREATE6–10; old predictions0–4 không dùng trong scenario này.

Failed source fee-cap guard run được giữ, không nâng cap/assertions để xanh;
Anvil native21000 không thay remote207391. Quote TTL5phút15:44:11UTC đã expired,
human phải review exact proposal contexts, funding order/values, numeric budgets,
freshness/authority và off-machine backup/exclusive-use cònPENDING. Local backup
chỉ BACKUP_VERIFIED human-reported. #20 OPEN/BLOCKED, không merge/release/deploy.
Các snapshot first-GOV/09:29 bên dưới giữ lịch sử, không current authorization.


### Hiện hành — bounded GOV preflight10:06UTC

[Current source/map/raw evidence](../evidence/sc10-first-gov-preflight-20261203/README.md):
e17 giữ nguyên, accountsSHA256edfcd6e5…9c87d. Human grant mới chỉ cho faucet
transaction/receipt và GOV đầu tiên +gasPrice; không remaining estimates/overrides.
H12262425/hash `0x6d1980f9ad4674ae9db354f4acb76fdb5bc792b3f0a2289d162e348a0ac5ef13`,
10:06:48.828–51.989UTC03/12; canonical recheck PASS, faucetSUCCESS47descendants tại
tip12262427. Deployer0.05ETH/nonce0/0;8role khác0wei/nonce0/0.

GOV estimate11866345, +20%14239614gas; actual fee quote146**wei/gas**, padded cost
2078983644wei. First-constructor-only deficit0 tại quote; full deployer12tx,
remaining16bootstrap/7demo và per-sender numeric budgets/deficits **UNKNOWN**.
Drafts/predicted addresses chỉ review, không actual manifest hoặc backend config.
Local backup BACKUP_VERIFIED human-reported; off-machine/exclusive-use PENDING.
Không đọc private/unlock/signer, ký/gửi/deploy/broadcast/repin; #20 OPEN/BLOCKED.
Snapshot09:29 và trạng thái backup chưa xác nhận bên dưới giữ lịch sử, không
overrule current evidence/claim separation.


### Hiện hành sau actual public map và conditional RPC

Human báo `OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED`, exit0; owner/
selected custodian dung0611. Agent không đọc/unlock private files. Public map
raw SHA256 **edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d**
được kiểm độc lập: exact sourcee17/chain11155111/schema và9distinct nonzero addresses.
[Actual public packet/raw RPC](../evidence/sc10-public-readiness-20261203/README.md):
09:29:17.849–19.377UTC ngày03/12, H12262266/hash
`0xbbaf6f2d842ad6371da47f058856470480843da969d8236b5b69ebcc14c62364`,
canonical recheck PASS;9balances và latest/pending nonces measured0. Latest/pending
là provider-window observations, không atomic/global-mempool hoặc future proof.

Backup/exclusive-use PENDING. Native ETH preparation responsible dung0611;
actual funder/source UNKNOWN. Faucet research chỉ đọc, chưa claim/connect/sign.
17bootstrap+7demo sender matrix và constructor/fee request files đã chuẩn bị review;
estimate/fee grant chưa có, không gửi các requests đó. Numeric budget/deficits
UNKNOWN, không suy từ0.12ETH/1gwei planning hoặc số dư0.

Backendad92 build exit0; VM nay running09:38:21UTC, SSH strict-host-key blocked255,
không remote command/system change. Actual manifest/contracts/startBlock/name/
DBid/API publication anchor vẫn pending; current observationH không là deploymentH.
#20 vẫn OPEN/BLOCKED; deployment pin e17 không đổi. Public packet tiếp tục tách
independent map/RPC evidence khỏi human validation/custody và pending authorization.

### Snapshot trước khi nhận actual public file — không là current status


Owner/operator **dung0611**, preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf** đã confirmed; không appoint lại/repin sang toolkit01fe9d0, Devad92 hoặc docsHEAD. Rà public tracked docs/templates, complete bodies/comments #6/#7/#16/#20/#44, PR52/62 và GitHub issue searches `accounts.json`/`funder` ngày03/12: **chưa tìm thấy actual packet trong searched scope**. [TV2 latest readiness](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7337159922), [human handoff](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7255907561) cùng kết luận. [Public pending map](https://github.com/SE2026-21-1/dao-budget-simulator/blob/ded21e314045ace8893f99817c2b83c6f0b11214/docs/evidence/sc10-authorization-20261128/accounts.pending.json) còn null; [TV1 readiness a1d839](https://github.com/SE2026-21-1/dao-budget-simulator/blob/a1d8391948497b320e2fcf172402f1c275b88025/docs/evidence/tv1-sc10-readiness-20261129/acceptance-and-handoff.md) là checklist, không actual deployment. Không truy cập secret files.

### Local preparation thực hiện theo yêu cầu mới — không phải ví/testnet PASS

Trên máy `ptdung` Linux/ext4 đã chuẩn bị ba checkout độc lập: toolkit01fe9d0,
deployment **e17ef61** và backendad92; Node24.15.0/npm11.12.1, Foundry1.8.5
được xác minh bằng helper. Locked installs/CLI help không gọi RPC. Production
artifact build tại e17 và SC01 ABI/payload checker exit0; năm artifact full ABI/
metadata/compiler/source đã đối chiếu offline,10toolkit module bytes khớp e17.
Full-checkout build đầu vượt wrapper180s được giữ là incomplete, không PASS;
build production scope dùng nguyên locks/optimizer200/Osaka/compiler0.8.37.
[Raw evidence/lệnh/exit/source hashes](../evidence/tv4-sepolia-preparation-20261203/README.md).

Hai private-set path chuẩn chỉ kiểm existence và chưa tồn tại; không init/
create/export/decrypt/sign. [Human-only guide](../sepolia-account-preparation.md)
và public [custody/caller](../examples/sepolia-custody.template.json) /
[native-funder](../examples/sepolia-native-eth.template.json) templates đã sẵn.
Sanitized status/public-map SHA256/custodian/funder vẫn UNKNOWN/PENDING, không
đổi thành confirmed/funded vì local tools pass.

[Backend handoff](../be06.md#sepolia-issue20--chuẩn-bị-ứng-dụng-không-chạy-deployment)
giữ bốn indexed roles khác năm API metadata roles; cần governance_token row/
actual governance configuration/name/DB id/H riêng, không lấy parser default1.
Pending config không runnable. Server read-only: VM dao-demo-01 hiện shut off,
SSH agent-only/strict-key timeout255; không restart hoặc sửa demo/DB/volume/
tunnel/domain. Không RPC khi chưa actual map; không ký/chuyển ETH/deploy/
broadcast/repin. #20 vẫn OPEN/BLOCKED; local prep không là deployment readiness.


| Public input cần nhận | Giá trị hiện tại | Người cung cấp / bước cụ thể |
|---|---|---|
| `accounts.json`,9distinct nonzero A/B/C/D/funding/deployer/caller/recipient/outsider; raw-file SHA256 | UNKNOWN / actual file MISSING | dung0611 + human custodian thực hiện [exact reviewed guide01fe9d0 §§2–4](https://github.com/SE2026-21-1/dao-budget-simulator/blob/01fe9d0d652d02417d87eb871cbd24d0a35eda5a/docs/sepolia-account-preparation.md) trên private trusted Linux/WSL-ext4 terminal; trả **chỉ public JSON + `sha256sum` của public file** |
|6bootstrap signers A/B/C/D/funding/deployer: custodian từng role, safe backup, exclusive-use, unlock/address-validation readiness | UNKNOWN | Từng human custodian xác nhận public theo role sau local validation; toolkit/offline PASS không tự chứng minh custody |
| Caller custody/backup/exclusive-use/signing-path/native-gas readiness riêng | UNKNOWN | Caller custodian xác nhận riêng, không lấy bundle6/bootstrap status thay caller |
| Native SepoliaETH public funder address hoặc faucet/source, responsible human, readiness và per-sender funding plan | UNKNOWN | TV2/nhóm trưởng phối hợp funder+operator; BUD `funding` không mặc nhiên nativeETHfunder |
| Chain/balances/H/hash/latest-pending nonces | UNKNOWN, không measured0 | Chỉ sau valid public map mới kích hoạt existing conditional TV4 read-only grant qua PublicNode Sepolia11155111; lượt này **không RPC** |
| Actual-map estimates/fee quote/+20% headroom/per-sender deficits/final numeric budget/validity | UNKNOWN | Sau map và **quyền tương ứng riêng**, operator/TV1/TV2 chốt packet;0.12ETH/1gwei và17bootstrap+7demo là planning, native-funding tx riêng chưa chốt |
| Signing/ETH-transfer/deploy/broadcast authorization và actual Sepolia evidence | NOT GRANTED / BLOCKED; runtime SKIP | User+owner cấp explicit scope gắn source/mapSHA256/chain/K2/per-sender caps/budget/stop-journal rules; không suy từ repo permission hoặc CI |

Planning sender counts từ TV1 packet, **không funded/nonce/estimate observations**: bootstrap deployer12, funding1, A1/B1/C1/D1; demo A2/B1/D2/caller2. NativeETH transfers/costs và actual per-sender balances/deficits vẫn UNKNOWN; không tự thêm giao dịch vào approved scope.

Không nhận key/seed/password/keystore/private paths/raw signed transaction; agent không tạo/decrypt ví thật hoặc chạy trusted-terminal commands thay người dùng. Partial human preparation failure: STOP, giữ encrypted outputs, không overwrite/rerun/resend. Sau grant hợp lệ mới actual deployment/constructors/patched-runtime/roles/history/K2 và real-time Executed(A+B700/1000BUD/Treasury9000)+Defeated(D100<quorum200). Defeated không có automatic state-transition receipt; dùng create/vote receipts và anchored after-deadline state/quorum/votes.

PR72 **mergead92** chỉ SYNTHETIC importer compatibility: chưa actual manifest→registration→PostgreSQL→API. BE06 raw roles gồm4indexed roles; API còn cần governance_token metadata/registration. Không dùng synthetic/Anvil addresses thay map hay importer CI thành testnet PASS.

## #44 — PR62 scope cần quyết định nhóm

Latest [TV2 proposal7337352703](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7337352703) và [decision request7341128813](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7341128813): **PROPOSED DEFER**, chưa authoritative group decision. PR62 Draft **0dde7d3935fb761854de9a5d6df98ebc7a8fba17**, compilerfix63239bc đã TV1 owner accepted; không giữ resolved compiler finding làm blocker. Production What-if consumer/bridge chưa được cung cấp trong reviewed Dev/PR69/PR70; synthetic SDK result không Governor receipt/authority.

| Option cần nhóm ghi rõ | Ảnh hưởng | Owner / acceptance gates |
|---|---|---|
| Defer PR62 sang release sau — **PROPOSED**, chưa chọn | Không hypothetical cash-flow/order/top-up/retry comparison; actual governance/indexer/read API vẫn phải đạt FR/BR/NFR | Nhóm/lead ghi quyết định + release scope + responsible owner; không waive #20/QA/visual/release gates |
| Include SDK-only | Offline What-if API, không production UI/API workflow | Nhóm chốt SDK-only/offline-vs-pinned scope; TV1 module + independent TV2/TV3 compiler/schema/consumer disposition; TV4 kiểm applicable approved live path nếu included |
| Include API/UI What-if | Hypothetical experience trong ứng dụng, không enable transactions từ simulation | Nhóm chỉ định TV1 SDK/TV2 API bridge/TV3 UI owners và deliverables; implementation + production dependency/ABI/browser closure + real consumer acceptance; TV4 applicable live verification |

Nếu pinned live reader selected: phải có approved endpoint/instance/deployment/public addresses, independently trusted **Ethereum runtime keccak** Treasury sau immutableBUD patch và BUD, exactH/hash, numeric confirmations/finality/max-staleness và separate read-only grant. **Live SKIP**; PublicNode#20/protectedreceiver42/historical endpoints không cấp phép PR62. Nhóm ghi option+owner+scope+required acceptance trước fullselectedSHA/immutablemanifest. Không tự chọn ad92/CDC vì CI xanh; preparatione17ef61 không tự đổi.

## Demo/video checklist — planned, không phải đã quay

| Mục | Nội dung cần thể hiện | Trạng thái |
|---|---|---|
| [ ] Provenance/setup | Fullselectedsource/tooling/artifact/immutablemanifest hashes, UTC/run/operator/versions/pins/chain/K/finalroles/ownedresources | BLOCKED groupselectedrelease; baselinead92 không pin; không secrets |
| [ ] Public/read/UI | List/detail/create/Treasury, BigInt/cursor/text/H/hash/revision, fixture≠live, keyboard390/1366 | Acceptedscopes có; không rehearsal/video mới |
| [ ] TC01 | Freshreset, A400+B300/1000BUD/S/D/ETA/receipt1/Treasury9000/R1000/sameH | Không dùng11000retry thay exactscenario |
| [ ] Archivedretry |6766/H52 reject/draft/vote/queue/receipt0/topup2000/sameoperationreceipt1 | Ghi đúngngày/source/adapter hay actualextension; không rerun chỉđể quay |
| [ ] Attack/recovery | Scoped negatives/bounded100×50/shared5000calls/sameH rebuild/reorg503/cursor409 | Accepted; singleReadyN/A, không formal/unrestrictedproof |
| [ ] NewTC10 | Winner/loser/paid/receipts/SQL/API/UI/no-send/cleanup | Actualboundedproof có; không tự nhậnclip/fullQA |
| [ ] Sepolia nếu required |11155111/preparatione17ef61/map9/custody6/caller/nativefunder/budget/grants/roles/explorerExecuted+Defeated | BLOCKED#20; localwarp≠testnet |
| [ ] What-if nếu selected | Hypothetical≠receipt/authority; approvedendpoint/runtimekeccak/H/hash/numericpolicy/grant | PROPOSED DEFER chưa groupdecision; compiler remediation accepted, SDK/APIUI scope/owner/live gates còn riêng |
| [ ] Signoff/cleanup | Exactinventory/checksums/source/FAIL-SKIP-N/A-UNKNOWN/scopedpeers/groupdecision | Main/tag/releasehold |

Thiếu live prerequisites dừng đúngbước; archived evidence ghi ngày/source, không stagedUI/synthetic thành runtime/testnet. Không rerun accepted campaigns chỉ để quay video.

| Deliverable #44 | Owner / nội dung phải chốt | Trạng thái |
|---|---|---|
| Report hợp nhất | Nhóm+TV1/2/3/4 dùng report hiện có, selectedSHA/manifest, requirement→TC/INV→source/evidence/status/limits | Draft inputs có; selected-source signoff BLOCKED, không report trùng |
| Slides6mục | Nhóm: scope/source; receipt→worker→SQL→API→UI; BigInt/wallet guards; accepted safety/recovery+limits; Sepolia public packet; decisions/dependencies | Chưa final slides acceptance |
| Demo run sheet/video | TV3+TV4; người quay do nhóm chỉ định; source/time/operator overlay,390/1366keyboard/native actions/errors/recovery, exact receipts/SQL/API/Hhash, cleanup; archive/live/synthetic/testnet labels | **Chưa rehearsal/quay**; không dùng archived run như live |
| Full Q-CLONE selected candidate | TV4+module owners: freshdirectory, exactselectedSHA/lockedsubmodules/tools, no reused out/DB/env, README commands+per-command exits, isolated roles/seed/demo/rebuild sameH; actual other-machine proof nếu required | **BLOCKED** selectedsource/manifest và required dependencies |

[Same-machine ad92 baseline clone](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7341153297):26focusedPASS/install/build0, Node24.15/npm10.9.9/sharedtoolcache; rawlogSHA256 **2127f70fa3a6d85463ba1604dd9bf6f943591c0dd70145491a6ffaaae753b434**. Không Foundry/submodulebuild/chain/SQL/roles/demo/rebuild/wallet/testnet, không PR69/70 hoặc other-machine/fullQ-CLONE acceptance.

## Project1/2 — exact read-only capability và maintainer handoff

**NOT UPDATED BY TV4.** Fresh03/12 GraphQL read-only query cho [groupProject1](https://github.com/orgs/SE2026-21-1/projects/1) và [userProject2](https://github.com/users/dung0611/projects/2) exit1/**INSUFFICIENT_SCOPES**: requires `read:project`, current scopes `repo/read:org/gist/workflow`; [raw response](../evidence/tv4-current-20261203/project/project-capability.json), [stderr](../evidence/tv4-current-20261203/project/project-capability.stderr), [query/provenance](../evidence/tv4-current-20261203/provenance.json). `browser.targets()` không có existing user tab/session để adopt (managed headless; no relay/Tern/CDP target). Không OAuth/settings changes, board mutation/save/reload hoặc opaque item/field IDs đã đọc. [Existing public handoff7341129620](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7341129620) là evidence/dependency, không boardreadback.

Người có quyền dùng **exact content URL** dưới đây làm item key ở cả hai project; giữ existing options/field definitions, chỉ áp dụng relevant existing items rồi readback/reload. Không đổi settings hoặc downgrade Done; #43 owner-confirmed Done giữ nguyên.

| Content URL | Status target | Evidence field | Dependency / next action field |
|---|---|---|---|
| https://github.com/SE2026-21-1/dao-budget-simulator/issues/6 | In review | Devad92/PR72actual12checkouts; PR70c4a207PASS/1liveSKIP và TV2approval6145928502 | TV3/integration Vitest; selected-source QA/Q-CLONE; #20/#44 |
| https://github.com/SE2026-21-1/dao-budget-simulator/issues/7 | In review | Accepted matrix/reset-plan/80group;188PASS+10N/A/twosources;CDCboundedH29/fa20 | Exactremainingchannel/source/changedconsumer; #20/#44 |
| https://github.com/SE2026-21-1/dao-budget-simulator/issues/16 | In review | Historical188PASS/10N/A + oneCDCzero/P2-firstR/A/U; acceptedTV2evidence scope | No198PASS/newcampaign; TV3consumer/integration; exactremainingacceptance |
| https://github.com/SE2026-21-1/dao-budget-simulator/issues/20 | Blocked | dung0611/preparatione17ef61/toolkit01fe9d0; PR72SYNTHETIC importer only | Actualmap9/rawSHA256/custody6/caller/nativefunder/permissions/budget/testnet |
| https://github.com/SE2026-21-1/dao-budget-simulator/issues/44 | Blocked | Current criteria/report/demo/video/clone tables; acceptedclosed19/40/41/42/43 | PR62groupdecision; selectedSHA/manifest; #20/report/slides/demo/video/fullQ-CLONE; PR52Draft |
| https://github.com/SE2026-21-1/dao-budget-simulator/pull/69 | In review | Head54b7941 converged; PRCI47013023352SUCCESS/actualac2341parentsad92+54b; fallback47013023128SUCCESS; matchingpreview54bPASS; local457PASS/1liveSKIP/sourceboundbrowser | GenuineTV2Escape+fullc623→latestdelta disposition; TV3humanvisual; future69/70integration; no blanket reloadpersistence |
| https://github.com/SE2026-21-1/dao-budget-simulator/pull/70 | In review | c4a0585/TV2APPROVED6145928502; oldbaseCI46785569994/46785570018; newprivateb454145frontend+6BE06/combined177/browser16+8 | TV3consumer/native-retry/title disposition; genuinecurrentbaseCI/integration; privatecombinedinput5147notlatest54b |
| https://github.com/SE2026-21-1/dao-budget-simulator/pull/62 | Blocked / Draft |0dde7d3/compiler63239bc owneraccepted; TV2PROPOSEDDEFER | Authoritative include/defer; applicable independentconsumer/livepolicy |
| https://github.com/SE2026-21-1/dao-budget-simulator/pull/52 | Draft / Blocked | Devad92/mainad8c6cf; current integration != release | Selectedsource acceptance/dependencies/groupdecision; no tag/release/mainpromotion |

#19/#40/#41/#42/#43 existing items: **Done — retain**, accepted source-bound packets and #43 owner boardDone; no reruns. PR71 merge2565b209876688140e34969fdbeef47b017450eb and PR72 mergead92 existing items: **Done — retain**, actual Dev pushCI cited above. Other items untouched; this table is a handoff, **not board state**.

## Kiểm chứng tài liệu

[Historical checker](../evidence/tv4-followup-20261129/qa/verify_docs.py), [historical result](../evidence/tv4-followup-20261129/qa/verification.json), [stdout](../evidence/tv4-followup-20261129/qa/verification.stdout.txt) giữ nguyên. Independent03/12 archive-only341assertions tại immutablefd245 không current-edited-doc proof hoặc ghi đè sealed outputs. [New unsealed provenance](../evidence/tv4-current-20261203/provenance.json) binds immutable independent raw/exit ledgers/CIcheckout digests cùng ownProjectdenial và actualpostpushpreview; reuse report này, không duplicate report/raw70. No new broad campaign/secret-history audit/runtime/broadcast do documentation slice.

