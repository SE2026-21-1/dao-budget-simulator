# TV4 — nghiệm thu và bàn giao 29/11/2026

**Không full release acceptance.** Công việc repository/review có thể làm đã thực hiện; receiver execution, actual wallets/funding, independent remediation review và Project access còn gate thật. [Inventory ban đầu/owners/dependencies](work-matrix.md); bảng dưới là disposition sau xử lý, không snapshot cũ.

## Source và ranh giới

Original checkout giữ branch `fix/tv4-submission-identity-20261124`, HEAD57e8cba1083ce8cd6e12e38c42065ee7ffcb2cf2; mọi thay đổi làm trong `/tmp/dao-tv4-*` worktrees riêng. Không AGENTS.md ở tracked Dev/PR trees. GitHub identity dung0611 có push/triage, không admin; merge commits được repository cho phép, rulesets rỗng, branch protection API404. Quy tắc repository: ít nhất một người khác review mỗi PR. Không sửa settings, dismiss review, force/reset/rebase/delete branch hoặc tự approve remediation của mình.

Dev đã có PR63/e17ef61 và PR64/f15f192 trước lượt này. Main giữ **ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4**. Deployment preparation source vẫn **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**; #40 executable source vẫn **7526e045753707599e98d08d69f1b64380027291**. Không lấy docs/toolkit/latestDev làm deployment pin.

## Review, findings và integration

| Work / owner | Disposition / source / evidence | Gate còn lại |
|---|---|---|
| #40 TV3 receiver; TV2/group; TV4 reviewer | Supplemental8494d721eef7625292214ef38ca800dd2083beff ACCEPTED; exact configurationcandidate APPROVED [7249596144](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7249596144); [review](issue40-review.md), [check](issue40-check.json) | Owner exact-digest acknowledgment, fresh receiver preflight/preregistration, explicit execution grant; no receiver session/SSH configured here. Runtime SKIP/HOLD. |
| PR67 TV1; TV4 security | APPROVED [6101140988](https://github.com/SE2026-21-1/dao-budget-simulator/pull/67#pullrequestreview-6101140988), source01fe9d0; no blocking finding; merge498fcf5 | Manual cast/actual custody/native funding not proved by toolkit. [Independent evidence](pr67/README.md). |
| PR65 TV2; TV4 remediation; TV1 peer | F65-TV4-01 P1 Docker context missing importedJSON FIXED; F65-TV4-02 P2 default Scarf analytics FIXED; F65-TV1-01 P3 summary/detail cursor wording FIXED. Code42d67da, evidencea9f9053; [published packet](https://github.com/SE2026-21-1/dao-budget-simulator/tree/a9f9053926f121bacaf7979e2735ab1bcb47308e/docs/evidence/tv4-pr65-review-20261129) | New-head CI PASS observed via gh pr checks/watch exit0, but independent peer disposition of remediation and original thread unresolved. Old TV1 approval8838cfd does not approve new edits. No self-approval/merge yet. |
| PR66 TV1; TV4 peer | All10docs/evidence files reviewed; no blocking material finding. APPROVED [6101123940](https://github.com/SE2026-21-1/dao-budget-simulator/pull/66#pullrequestreview-6101123940), source513dc821; mergea1d574f | Backend/consumer owners keep their own scope; docs merge is not whole-release approval. [Independent check](pr66/review.json). |
| PR62 TV1/TV2/TV3/TV4 | Unchanged d4a0fb563e66be951760167a6f62b246821dc17c; offline source/workflow review retained, no new finding; [current disposition7249741149](https://github.com/SE2026-21-1/dao-budget-simulator/pull/62#issuecomment-7249741149) | Draft/live SKIP is intentional: approved endpoint/instance/deployment/independent patched-runtimekeccak/H/hash/numeric finality+staleness and peer scopes missing. No endpoint probing. |
| F29 TV4 fix; TV2 peer | P2 RPC timestamp after SQL wait discovered from actual historical PR52 CI failure; fix226bcb2f2eff9c99393da400040b87ce595d0f9d + deterministic regression + caller migration | Independent peer/CI/integration pending for fix. [Cause/commands/exits](freshness.md); no timeout/assertion relaxation or large benchmark rerun. |

Windows #40 control is **transport-only**: explicit blank deployment/address values, expected apiScope/deployment null; HTTP HTML200 is not API/wallet acceptance. WSL live runtime instead requires runner-generated actual manifest/env. Candidate digest **c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83**, env **c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b** recomputed independently. Source approval ≠ candidate approval ≠ receiver revalidation ≠ execution permission. Allocation29/11 02:00–05:00UTC is not reservation; if expired, owner/group must rebind new window and recompute affected digest. No receiver42/protected ports/systemPG/shared service/task/transport/firewall/portproxy/.wslconfig operation.

## Commit history preserved

| PR | Merge commit | Parents / retained history |
|---|---|---|
|66|a1d574f92763e46efa1df6819f5a7569b290f8cc|f15f19252957d9ca37b424facdbb13afc8da0b05 +513dc8213472ab030d220af8af458334bd61e45e; feature commit retained, GitHub merge_method=merge |
|67|498fcf5f15fadf38194612d89916ac519e88b59d|a1d574f92763e46efa1df6819f5a7569b290f8cc +01fe9d0d652d02417d87eb871cbd24d0a35eda5a; predicted merge-tree d0bb0f53dad14673110960153f574b44695a9c77 equals actual |

Before each merge fetched actual Dev/head, read final diff/scope, author/peer/checks/threads/mergeability, checked no secret/personal payload. GitHub PR67 baseRefOid still reported oldf15f192; actual Dev ref was a1d574f. Independently merged trees and checked all executable entries equal tested toolkit HEAD; base delta docs-only. No fake claim CI tested a new merge ref. Postmerge tree/parents verified, CI watched separately.

New logical commits: **42d67daef3a320215a0c883f0e78e112bfc09559** (Docker/privacy/wording fix), **a9f9053926f121bacaf7979e2735ab1bcb47308e** (independent review/runtime evidence), **226bcb2f2eff9c99393da400040b87ce595d0f9d** (freshness root fix + meaningful regression and affected callers). Acceptance docs/evidence publication is a separate logical commit. Normal push only; no empty/whitespace/count-padding commits.

PR21/PR55 **CLOSED UNMERGED/superseded**, branches and all historical commits retained. PR51 owner notified [7249789496](https://github.com/SE2026-21-1/dao-budget-simulator/pull/51#issuecomment-7249789496): common repeated-event fix already integrated with attribution via cleanPR58; no duplicate merge into Dev, original feature-target route owner decides closure. Personal/VT-063/VT-064 payloads/ancestry were not imported. PR60/61 merged historically throughPR63; not replayed.

## Tests actually executed — do not add overlapping/history counts

| Source | New local command/check | Actual result / exit / limit |
|---|---|---|
|7526e04 source /8494d72packet|`python3 docs/evidence/tv4-20261129/verify_issue40.py /tmp/dao-tv4-packet40-20261129`|PASS/0:9payload,6JSON,11helper,6LF-CRLFpairs,823preserved historicalblob+mode,1205priorentries,canonical/envdigests,lockedViteintegrity; no receiver action/F40 rerun |
|01fe9d0|account preparation focused tests|Initial invocation interrupted after16completedPASS at60s tooldeadline, no final suite exit. Remaining6PASS exit0; publicmap smoke1PASS exit0. Not uninterrupted22suitePASS. [Logs/hashes/limits](pr67/README.md). |
|513dc821 docs /f15f192product|SC09 supplied documentation checker + independent exact-ref hash checks|Finalexit0:6Markdown/149relative links+anchors/24tests/8errors;65sourcehashes/6docs/10securitymodules/33historicalBE06sources/14payload/2compares/QA05archive-index+3generators MATCH. Initial uninitialized-submodule failure retained. Mermaid automatic render SKIP, external URLs not checked. |
|8838cfd +42d67da edits|PR65 locked standard install/build/docs test after final product edits|All exit0, docs1PASS/0FAIL/0SKIP; Scarf hook actually disabled through rootpackage setting, esbuild hook retained. Earlier production-only compiledHTTP14checks/Chromium6operations/same-origin offlinehealth503 passed on unchanged app bytes. Docker daemon permission denied: local image build SKIP, static packaging reviewed; new-head CI container check separate. |
|226bcb2|`npm run typecheck`; syncer+BE07+BE08outage focused tests|exit0;54PASS/0FAIL/0SKIP,5.714s |
|226bcb2|BE07DB + API caller tests, private PostgreSQL16.15|exit0;26PASS/0FAIL/0SKIP,17.471s; fresh owned cluster/start/createdb2/stop all0, removed only owned data. Not PostgreSQL18.4/container/receiver acceptance. |

No new full Foundry/QA05/BE06/BE08/MetaMask/testnet campaign dispatched by TV4; GitHub required workflows run automatically on real source changes/merges. Historical188QA05/10N/A,182Foundry,144simulator and receiver/extension campaigns remain attributed to their sources; not added to these focused counts. No real keystore/password/key/seed read/creation, signature, ETH transfer or broadcast by this task.

## CI / release

PR66 actual postmerge **pushDev** [46217304719](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217304719)11/11SUCCESS + [fallback46217304677](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217304677)1/1SUCCESS; both `gh run watch --exit-status` exit0. [All12actual checkout log excerpts](pr66/postmerge-ci.json) showa1d574f, not just eventSHA. Automatic GHCR publication is existing workflow behavior, not main promotion/tag/release/server deployment.

PR67 actual postmerge **pushDev498fcf5** [46217949766](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949766)11/11SUCCESS + [fallback46217949759](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/46217949759)1/1SUCCESS; both watches exit0. [Actual checkout excerpts](pr67/postmerge-ci.json) giữ riêng với premergeCI. Historical PR52 merge0788803 **FAIL**46151188754 vẫn FAIL dù pushDevf15f192/a1d574f/498fcf5 succeeded; xemF29. New remediation exact-head CI/review riêng, không thay thế các run này.

#44 NOT RELEASE-READY, PR52 remains Draft. Missing exact selectedrelease source/manifest/report/demo/video/group decision; #40/#41lifecycle; #20actualSepolia; PR62live/scope if included; current required peer/checks. No main merge/tag/GitHubrelease.

## Issue acceptance / metadata

[Persisted issue-body/comment readback](issue-updates.json) preserves every prior body verbatim inside historical details; no raw sealed packet rewritten.

| Issue | TV4 disposition | Technical vs peer/metadata |
|---|---|---|
|8|CLOSED/completed|TV1 token handoff and TV3 cleanPR58 GOV/delegate consumer already accepted; localTreasury funding/roles/clock evidence, not Sepolia. No new campaign needed. |
|9|CLOSED/completed|Sharedfixture/H-hash-revision/sync/BigInt/read-only config + cleanintegration/peer + #36browser accepted. Frontend/src tree6766e5e=498fcf5=ef7341615115f40787f1f3c3f6d51ea6565f06e9; new static comparison, not new browser run. |
|43|OPEN, technical SC06 ACCEPTED|Approved227a0c9 contract/ABI/frontend/checker/provenance/versioned-runner bytes unchanged through498fcf5; old consumer/not-integrated blockers obsolete. Only requested Project metadata synchronization inaccessible; owner/Project maintainer closes last item after updating board. |
|6/7|OPEN/PARTIAL|CI/database/source integration delivered, F29 pendingfixintegration; full acceptance/lifecycle/testnet/release not fulfilled. |
|16|OPEN/PARTIAL|HistoricalQA05 accepted scopes/N/A preserved; no claim personal-branch188campaign is cleanDev coverage. |
|19/42|CLOSED/completed unchanged|#19 historical503 rootcauseUNKNOWN; #42 distinct4cba99a/H24 and896f93e/H22 scopes remain separate. No rerun. |
|40/41|OPEN/BLOCKED|#40source/configcandidate accepted but actual lifecycleSKIP; #41localpipeline6766e5e/H52 accepted, SQLqueryH58 separate. #19 blocker removed; no request for workerSQL again. |
|20|OPEN/BLOCKED|dung0611 owner/operator+preparatione17ef61 confirmed; toolkit merge not actual custody/funding/testnet. |
|44|OPEN/BLOCKED|No release-ready inference from CI or Dev merge. |

Project1 and TV4Project2 **NOT UPDATED**. Authenticated API lacks read:project/project scopes; managed browser has no authenticated GitHub session and no user relay/CDP, Project404/sign-in. No OAuth/settings change. [Exact proposed owner handoff/statuses](project-handoff.json); issue bodies/comments did update successfully. This is an access/metadata blocker, not fabricated save/reload.

## Người dùng/owner cần làm trên máy/ví thật

1. #20 custodian dùng [exact reviewed toolkit guide](https://github.com/SE2026-21-1/dao-budget-simulator/blob/01fe9d0d652d02417d87eb871cbd24d0a35eda5a/docs/sepolia-account-preparation.md) ở private Linux/WSL terminal, hidden prompts/anonymousFD3-4, outsideGit0700/0600. Agent không làm thay việc nhập/tạo/decrypt keys. Chỉ gửi **accounts.json public/map9**, tên/custody+backup+exclusive-use6signers, sanitized bootstrap validation và caller readiness. Không secrets.
2. TV2/group + actual nativeETHfunder xác nhận nguồn; sau map và quyềnread-only mới thu balances/canonicalH-hash/pending-latestnonces/actual-mapestimates/headroom/finalfee-budget. Planning0.12SepoliaETH/1gwei không là fundedproof. Ký/chuyểnETH/broadcast cần explicit user+owner authorization riêng.
3. TV3 receiver owner xác nhận exact#40digest, refreshpreflight/preregister và nhận explicitgroup+owner execution grant trong validwindow. Sau đó đúng runbook7526restorationB/ownedidentity/actualserveexit/restore; không đụng receiver42/sharedresources. Nếu window hết, xác nhận lại và recompute/renewbindings.
4. Peer ngoài tác giả disposition PR65 remediation và F29; Project maintainer có quyền đồng bộ board; nhóm chốt PR62releasescope và exactrelease artifacts. Không giả peer review hoặc dùng quyền merge để bỏ gate.
