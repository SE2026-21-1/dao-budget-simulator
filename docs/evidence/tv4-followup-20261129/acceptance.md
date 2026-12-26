# TV4 — actual lifecycle, integration and remaining acceptance

Updated30/11/2026; actual lifecycle/QA05 runs29/11, title geometry30/11. Current integrated Dev **cdc4a313392e3694f67bec87d051c46772a733ea**; main **ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4** remains release-unselected. PR52 Draft. Supersedes pending-lifecycle/PR65-peer/F29-integration wording without changing sealed packets. [Shared QA/DevOps report/demo/video](../../report/tv4-qa-devops.md), [80group inventory](qa/inventory.md): accepted scopes remain accepted; unproven new claims are not80mandatory reruns.

## Work matrix

Abbreviations: D65=`14d456de25c1827190bab8ba8aa9112d43821095`; D68=`cdc4a313392e3694f67bec87d051c46772a733ea`. Sources below are executable/reviewed sources, not automatically evidence commits or release pins.

| Work / owner | Current disposition | Source and existing evidence | Missing TV4/dependency / next action |
|---|---|---|---|
| #40 / TV3 receiver, TV2+TV4 acceptance | **CLOSED/completed** | Executable7526e045/tree0c2e643; actualpacket0426eb9; [TV4+group](issue40/README.md) | No lifecycle blocker/rerun/new window; preserve degraded/fullverify/protected-audit limits |
| #41 / TV3, TV2+TV4 | **CLOSED/completed** | Local6766e5e/H52 pipeline +separately accepted#40; group7251238960 | SQLqueryH58 is not publicationH52; no governance/workerSQL rerun |
| #19/#42 / TV3+group | **Completed** | Accepted provider/session scope and distinct receiver/backend sources; PR64f15f192 integrated | Historical503 original packet/logs missing/rootcauseUNKNOWN retained; no protected receiver action |
| #8/#9/#43 / TV1/TV3, TV4 handoff | **Closed, accepted scope** | Clean PR58/63 route; #43TV1ProjectDone7250598353 +TV3scope7250928576 | No PR21/personal ancestry import; malformed-input remediation tracked independently |
| PR65 / TV2, peerTV1/TV4 | **Merged D65** | TV1APPROVED6101455635 on unchanged a9 feature; current-baseca7109/ce74 checkout; focused checks +actualCI containers | Completed integration; localDocker staysSKIP; no deployment repin |
| PR68 / TV4, peerTV2 | **Merged D68** | Fix226bcb2; peerAPPROVED6101555511; f24/currentmergea9c68eb; focused55/privatePG26 and actualCI | F29 fix integrated without threshold/assertion relaxation; historical3.367s SQL attribution remains inference |
| #6 QA01 / TV4 | **OPEN/PARTIAL** | CI/setup/source/owner handoffs accepted; Q01-01–12 inventory | Selected-source/full-channel acceptance and release/testnet criteria not implied by CI; no obsolete#40/#41 blocker |
| #7 QA04 / TV4 | **OPEN/PARTIAL** | FR01–16/BR01–07/NFR01–08 +TC/INV map; Q04 rows specify actors/reset/order/source/channel | Retain precise unexecuted variants and group release decisions; no blanket PASS |
| #16 QA05 / TV4, peerTV1 | **OPEN/PARTIAL; new bounded R/A/U complete** | Historical188PASS/10N/A across3d539f1+03b8696; oldZ29R-only/498; [newCDC R/A/U/H29/fa20](qa-zero-reverse-apiui/summary.json) | Exact remaining case/channel/changedconsumer disposition, no wholesale historical rerun/personalpayload/ancestry |
| Frontend F43 +title / TV3, TV4 fix | **Verified candidate; peer/integration gate** | DTOd0158be5/testf6f3a6b0/[129focused/actualChrome](frontend-boundary/README.md); titleCSS/[fourgeometry cases](frontend-layout/README.md) | ActualAPIUI oldCDC title overflow separate; candidatefixed withouttruncation. RealTV3 review/currentchecks beforeDev, no reopen#43 |
| PR62 / TV1+TV3 caller, groupTV2 | **Draft/liveSKIP** | Compilerfix63239bc; [current-Dev integrationce1c89ac/static0/published0dde7d](https://github.com/SE2026-21-1/dao-budget-simulator/tree/0dde7d3935fb761854de9a5d6df98ebc7a8fba17/docs/evidence/tv4-followup-20261129/pr62-current-base); historical144 not rerun; real TV2partial6101556445/TV3partial6101470823 exist | Narrow remediation/consumer disposition, explicit group release inclusion, approved endpoint/instance/deployment/runtimekeccak/H/hash/numericpolicy/read-only grant; no production What-if UI bridge |
| PR69 / TV3 UI, TV4 review | **Verified fixes; external peer/newHEAD CI gate** | Guard6f68a913, title2444a239, [HEAD67d87c4 proof](https://github.com/SE2026-21-1/dao-budget-simulator/tree/67d87c4af4c15e238619648a7c9943678e4424c0/docs/evidence/tv4-followup-20261129/pr69-layout); oldfc CI11actual9e9a96dfSUCCESS is historical | RealTV2 remediation/consumer disposition and currentHEAD CI; no selfapproval/REQUEST_CHANGES bypass |
| #20 / dung0611 owner/operator +human custodians/funder | **BLOCKED/liveSKIP** | Preparatione17ef61 confirmed; toolkit01fe9d0 merged; trusted-terminal guide and TV1offline readiness accepted | Map9/custody6/caller/nativefunder/actualbalances/nonces/estimates/finalbudget/grants missing; no secret collection or agent wallet operation |
| #44 / groupTV2 | **NOT RELEASE-READY** | #40/#41 removed from blockers; source integrations D65/D68 accepted | Exact selected source/manifest, #20actualtestnet, PR62 scope/live ifselected, report/demo/video/current reviews/checks; PR52 remainsDraft/main unchanged |

**QA01 technical delta:** existing frontend Vitest was not wired into currentDev CI. Candidate adds its existing manifest command/log/accurate summary, preserves jobname/timeout/guards. Newactual tests/checks are recorded in final-checks.txt; candidate CI/peer/integration is distinct from already-green Dev.

**New minimum actual QA05 delta:** [authoritative report/commands/exits](qa-zero-reverse-apiui/reproduce.txt), cleanCDC/tree4a6b34fe, Node24.15/Anvil1.8.5/solc0.8.37/privatePG16.15/actualworkerAPI/Vite/Chrome157/localNOT-MetaMaskadapter. Final27.27s/exit0, R/A/U PASS onecase; H29/hashfa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd, SQL/API/renderedrevision matched, balances8000/0/2000/onepayment/winner1/loser0+RequestAlreadyPaid/logs0; nativeExecute paidpreflight/no signing-send/unchangednonce-block/completeobserver. Healthok/synced/rawtrue/ignored16 onlynewCDC, never upgrades#40degraded/unknown16/rawfalse. OwnedAnvilPGworkerChrome0/Vite143/clusterremoved. Initialfailed and successfulharness revisions retained, not additionalcases/campaigns. [13commonobjects/source continuity](qa/common-contract-continuity.json) supports unchanged contract scope, not runtime/artifact/API/UI equivalence.

## Actual lifecycle acceptance

[Independent review/checks](issue40/README.md) reads producer verifier before execution, checks42files/41payloadhashes/22JSON/37links,11Git-object helper hashes,6LF/CRLF pairs and canonical configuration/environment. Producer verifier0, independent final0; initial independent harness IndexError1 retained. Source7526e045 is not packet0426eb9/Dev. Actual run **20261129T042406Z-cb5e2bfe200f**, deployment **be09-local-20261129T042406Z-dcbcad5c4700**, manifest SHA256 **c9b06517c04fd1177494ac2103aaabfb5661d11469291464b78d65fb99af240c**. Grants precede launch; restoration inside approved window. Windows native-1/Linuxwait255 differ from directBash143. APIH24/hash/revision/K2 bound to manifest/receipt; healthdegraded/16unknown/rawDecodeComplete=false. No independent RPC H24hash query/SQL publication snapshot/fullverify/fullprotected-dataaudit or wallet/testnet claim. TV4 posted7251092240; group closed#40/#41 at7251236819/7251238960. Review did not operate receiver.

## Newly executed focused checks — no aggregate campaign count

| Check | Actual source/environment | Result / exit |
|---|---|---|
| #40 offline producer +independent verifier | Packet0426eb9/executable7526; Linux/Python3.12.3 | PASS0 +finalPASS0; initial own harness1 disclosed |
| PR65 current-Dev integration build/typecheck/docs/publicmap | c0a2144/ca7109; Node24.15/npm11.12 | static0, docs1PASS0/publicmap1PASS0; localDockerSKIP(permissiondenied) |
| PR68 standard locked install/typecheck/build | Integration4e12bebb/f24; Node24.15; Scarf package opt-out observed/esbuild executed | all0 |
| PR68 syncer/BE07/outage +docs | Same integration; explicit four test files | **55PASS/0FAIL/0SKIP/0**,5.939s =54 relevant regression +1docs |
| PR68 storage/API callers | Same integration; fresh privatePG16.15/two DBs/loopback41707 | **26PASS/0FAIL/0SKIP/0**,14.666s; cluster stopped0/removed |
| F43 proposal decoder/list/detail/retry callers | d0158be5/f6f3a6b0; Node24.15; six focused frontend files | **129PASS/0FAIL/0SKIP/0**, lint0/build0; no full suite claim |
| F43 actual browser | Same frontend bytes; Chrome157/owned syntheticHTTP | Three final error/native-retry recoveries,0pageerrors; initial wrong-ID harness timeout retained |
| QA05 zero/P2-first | Recorded product498fcf5 +tooling004e16db/hash; new empty unforkedAnvil1.8.5/solc0.8.37 | One case **PASS0**; winner receipt1/loser0+RequestAlreadyPaid/logs0; H29/Treasury8000/R0/R2=2000; Anvil stopped0. API/UI **SKIP** |
| PR62 compiler interoperability | Fix63239bc/currentDevintegrationce1c89ac; rootTS5.9/frontendTS6.0.3 | Root typecheck/build and direct public-entry compile0; no144 rerun/liveRPC |
| PR69 new Treasury boundary | Fix6f68a913/currentDevmergec38747c3; Node24.15 | **30PASS/0FAIL/0SKIP/0**, lint0/build0, actualChrome error/reload/menu/mobile proof; syntheticHTTP only |
| QA inventory/report | Pinned review498fcf5 plus explicitly attributed later facts | [Doc checker](qa/verification.json):243assertions/24links/14sourcehashes,0; not product tests |

[QA raw output/manifest/receipts](qa/zero-reverse.json) and [command/exits](qa/zero-reverse-check.txt) retain recorded source498fcf5; unchanged contract/helper/config blobs through D68 were checked, not relabeled/rerun as D68. Historical188PASS/10N/A remains two historical sources, not198PASS or new Dev run. No Ready(single) production-unreachable variant was promoted to PASS.

## GitHub CI and merge history

- PR65 current-head46260680110/fallback46260680033/toolkit46260680057 SUCCESS:12executed checkout **ce74ee85e548107a8fe10ac0621f7940cb6af466**, parents498fcf5+ca7109, tree93ac8a2ca01a3df5f7981e3583447682ebb406c2. Actual Docker build/Compose steps SUCCESS. Merge **D65**, parents498fcf5+ca7109, same tree. Postmerge push46261566620 +fallback46261566631 SUCCESS; **12/12 actual job checkouts D65**, including containers and publishing. `gh run watch` initially exited1 on GitHub workflow HTTP502, not CI failure; final REST/job-log proof is successful. LocalDocker remainsSKIP.
- PR68 current-head46261955099 +fallback46261955139 SUCCESS:11executed checkout **a9c68eb78ead97c9f7dd3ca2043ec5279dc73a02**, parentsD65+f24, tree4a6b34fe0dc0ccbb7dd90162160f7dd057eca37b; expectedpublishSKIP. Merge **D68**, parentsD65+f24, same tree. Postmerge push46262974928 +fallback46262974920 SUCCESS; **12/12 actual job checkouts D68**, real container build/Compose/publishing SUCCESS. CI is GitHub execution, not new local/receiver/testnet evidence.
- Independent TV1 remediation approval6101455635 remains scoped to unchanged PR65a9 feature blobs; independent TV2 approval6101555511 remains scoped to unchanged PR68five F29 code/test blobs. Normal Dev merges add separately reviewed base history; no approval fabricated for a different whole HEAD. Resolved PR65thread/zeroPR68threads/current rollups and exact base/head/scope were checked before each merge.
- PR66/67 already merged at a1d574f/498fcf5 with accepted postmerge CI; no review/campaign repeat. PR21/55 stay closed unmerged/superseded; PR51 common fix already ported with attribution, no duplicate merge. No force/rebase/squash/delete or personal VT ancestry imported. Dev publication/GHCR is not main release acceptance.

[Collected checkout log hashes and excerpts](ci/README.md) retain actual checkout identities rather than only eventHEAD. New follow-up commits separate fixes, meaningful regressions, evidence/docs and real integration; no empty/whitespace-only commits.

## Administrative and human gates

[Exact Project handoff](project-handoff.md): Project1/2 **NOT UPDATED BY TV4**, fresh API lacks read:project and browser lacks authenticated Project session. #43Done/reload was confirmed by TV1 owner, and stale issue wording was aligned without reopening. Shared report/demo/video checklist is delivered, not an executed rehearsal or selected release.

#20 owner/operator/source are already confirmed. Only a human custodian on a trusted private Linux/WSL terminal may create/store/decrypt real encrypted wallets using reviewed `cast wallet new DIRECTORY NAME`, private0700/0600 layout, public export and FD3/4 validation. Supply only public accounts map9+rawchecksum, six-role custody/backup/exclusive-use/bootstrap and caller readiness, and separate nativefunder public readiness. Map is still absent; balances/nonces are UNKNOWN,0probes—not measured0. Conditional PublicNode permission is balances/nonces only once valid map exists; estimates/funding/signing/broadcast require their own applicable grant. Planning0.12SepoliaETH/1gwei is not actual funding proof. No agent wallet/key/password/keystore access, ETH transfer, signature or broadcast occurred.

PR62 has no approved live deployment/endpoint/runtimekeccak/H/hash/numericfinality-staleness/grant or official group release inclusion decision. PublicNode#20/#40 authorization does not fill these gates; keepDraft. #44/Main promotion stays blocked until actual required testnet/scope/report/demo/video/exactmanifest/reviews/checks and valid group decision exist. No release/tag/main promotion or out-of-scope server rollout.
