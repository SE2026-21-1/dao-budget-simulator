# TV4 — QA/DevOps và nghiệm thu tích hợp

Cập nhật30/11/2026. Baseline inventory498fcf5; Dev **cdc4a313392e3694f67bec87d051c46772a733ea** không tự thành release pin. [Disposition/source/gates](../evidence/tv4-followup-20261129/acceptance.md), [inventory80group](../evidence/tv4-followup-20261129/qa/inventory.md), [scope/hashes](../evidence/tv4-followup-20261129/qa/scope.json). **Không full-release ready.**

## Phương pháp và evidence đã nhận

TV1 contract; TV2 indexer/SQL/API; TV3 wallet/UI; TV4 acceptance/CI/traceability theo [assignment](../TV4_Cong_viec_Testing_Deployment.md), [matrix](../test-plan.md). Ghi source/tooling/artifact/manifest, actors/reset/order/H/hash/revision và actual receipts. Success đi EOA→Governor→Timelock→Treasury; receipt0 giữ state/logs0. BUD Transfer là ledger; BudgetDisbursed không debit lần hai. F0/reset và S/S+1/D/D+1/E−1/E theo matrix; Ready là operation state.

| Scope | Accepted/observed | Giới hạn |
|---|---|---|
| Integration/CI | PR63/64/66/67/65/68 merged; [postmerge65/68 mỗi12actualcheckoutsSUCCESS](../evidence/tv4-followup-20261129/ci/README.md), realDocker/Compose | Merge commits giữ feature history; không PR21/55/personal ancestry; CI/GHCR≠release, localDockerSKIP |
| F29 | Fix226bcb2/PR68mergedCDC, realTV2approval6101555511,55focused+26privatePG/API PASS0 | HistoricalFAIL46151188754 giữ nguyên;3.367s SQL attribution inference, không measuredprofile hoặc nới30s/31.250s |
| QA05/contract | Historical188PASS/10N/A qua3d539f1(184)+03b8696(4); [13commonobjects/source giốngCDC](../evidence/tv4-followup-20261129/qa/common-contract-continuity.json) | Không198PASS/newcampaign; source identity không runtime/artifact/API/UI equivalence; không nhập personalpayload |
| Local pipeline |6766e5e/H52 actual adapter/extension11000retry/topup2000/workerSQLAPIUI accepted; #41closed | Không thay exact1000/A+B700; SQLqueryH58≠publicationH52; không rerun |
| Receiver/handoff |#8/#9/#19/#40/#41/#42/#43closed; [actual40](../evidence/tv4-followup-20261129/issue40/README.md) |#40exec7526/packet0426 vẫndegraded/unknown16/rawfalse/Bash143≠Windows−1/Linuxwait255; historical503rootUNKNOWN |

## Bổ sung zero-request/P2-first

Old R-only: source498/tooling004, [raw](../evidence/tv4-followup-20261129/qa/zero-reverse.json), [command](../evidence/tv4-followup-20261129/qa/zero-reverse-check.txt), H29/hashd97356…fa5f, R PASS/A-U SKIP. Hash tooling cũ bind Git004, không ép script mở rộng phải có hash cũ.

New [R/A/U proof](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/summary.json), [commands/exits](../evidence/tv4-followup-20261129/qa-zero-reverse-apiui/reproduce.txt): cleanCDC/tree4a6b34fe, Node24.15/Anvil1.8.5/solc0.8.37/privatePG16.15/actualworker/API/Vite/Chrome157, owned unlocked-local adapter **NOT MetaMask**. Final-measured exit0/27.27s. H29/**fa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd**, sameSQL/API/renderedrevision; winnerreceipt1/loser0+RequestAlreadyPaid(ZeroHash)/logs0; onepayout2000; balances8000/0/2000; winnerExecutedDone/loserQueuedReadyNotDone/paidtrue. Native Execute đọcpaidtrue, đúnglỗi/no signing-send/completeobserver/nonce-blockunchanged.

Health **ok/synced/rawDecodeComplete=true/ignoredAncillary16** chỉ newCDC, không upgrade#40. OwnedAnvil/PG/worker/Chrome exit0, Vite143; cluster removed/PIDs absent. Initial failure và successful harness revisions giữ riêng, không cộngcases/campaign. Separate titleoverflow không làm payment/preflight FAIL hay responsivePASS; candidateCSS được [actualgeometry1366/390 trên static-record replay](../evidence/tv4-followup-20261129/frontend-layout/browser.json), không rerun chain.

## Phần còn thiếu

- Matrix/boundary/reset-plan delivery accepted;80group không phải80case bắt rerun. Accepted contract/backend/browser/receiver scopes không bị thu hồi vì chưa chọn release.
- QA01CI gap thật: currentDev frontend chỉlint/build; candidate thêm existing `npm run test --prefix frontend`, log/accurate summary, giữ jobname/timeout/guards.
- Q05-10z2 mới R/A/U PASS mộtcase;10Ready(single) vẫnN/A. Full#6/#7/#16 OPEN/PARTIAL: cần exact remainingcase/channel/changedconsumer disposition, không wholesale historicalcampaign.
- #20map/custody/funder/actualfees/grants/testnet, PR62narrowremediation/productionconsumer/livepolicy/groupinclusion và #44exactsource/manifest/report/demo/video/groupdecision còn riêng. TV2/TV3 PR62 COMMENT/PARTIAL đã có.

## Demo/video checklist — planned, không phải đã quay

| Mục | Nội dung cần thể hiện | Trạng thái |
|---|---|---|
| [ ] Provenance/setup | Fullsource/tooling/artifact/manifest hashes, UTC/run/operator/versions/pins/chain/K/finalroles/ownedresources | Chờ groupselectedrelease; không secrets |
| [ ] Public/read/UI | List/detail/create/Treasury, BigInt/cursor/text/H/hash/revision, fixture≠live, keyboard390/1366 | Acceptedscopes có; không rehearsal/video mới |
| [ ] TC01 | Freshreset, A400+B300/1000BUD/S/D/ETA/receipt1/Treasury9000/R1000/sameH | Không dùng11000retry thay exactscenario |
| [ ] Archivedretry |6766/H52 reject/draft/vote/queue/receipt0/topup2000/sameoperationreceipt1 | Ghi đúngngày/source/adapter hay actualextension; không rerun chỉđể quay |
| [ ] Attack/recovery | Scoped negatives/bounded100×50/shared5000calls/sameH rebuild/reorg503/cursor409 | Accepted; singleReadyN/A, không formal/unrestrictedproof |
| [ ] NewTC10 | Winner/loser/paid/receipts/SQL/API/UI/no-send/cleanup | Actualboundedproof có; không tự nhậnclip/fullQA |
| [ ] Sepolia nếu required |11155111/preparatione17ef61/map9/custody6/caller/nativefunder/budget/grants/roles/explorerExecuted+Defeated | BLOCKED#20; localwarp≠testnet |
| [ ] What-if nếu selected | Hypothetical≠receipt/authority; approvedendpoint/runtimekeccak/H/hash/numericpolicy/grant | DraftPR62, compilerfix632/currentbase0dde, productionbridge absent |
| [ ] Signoff/cleanup | Exactinventory/checksums/source/FAIL-SKIP-N/A-UNKNOWN/scopedpeers/groupdecision | Main/tag/releasehold |

Thiếu live prerequisites dừng đúngbước; archived evidence ghi ngày/source, không stagedUI/synthetic thành runtime/testnet. [Project handoff](../evidence/tv4-followup-20261129/project-handoff.md): NOT UPDATED BY TV4; thiếu read:project/authenticatedsession, không mở lại owner-confirmed#43Done.

## Kiểm chứng tài liệu

[Checker](../evidence/tv4-followup-20261129/qa/verify_docs.py), [result](../evidence/tv4-followup-20261129/qa/verification.json), [stdout](../evidence/tv4-followup-20261129/qa/verification.stdout.txt): links/anchors/80rowstatuses/14pinnedhashes/namedtests/rawreceipts/cleanup. Không producttest/externalURL/secret-historyaudit. Initial docchecker bindingfailure giữ riêng; rawpackets không sửa.

