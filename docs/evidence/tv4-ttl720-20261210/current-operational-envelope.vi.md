# SC10 current operational envelope — 11/12/2026

> **Historical snapshot — superseded for current accounting on 12/12/2026.** Preserve the dated measurements/table below; do not use its U23.004702s or older horizons/slacks as the current model. The [canonical D3 disposition at ffec36fc](https://github.com/SE2026-21-1/dao-budget-simulator/blob/ffec36fc88a572a8ebc261fc4bae1d0383e2b0e2/docs/evidence/tv4-ttl720-20261210/d3-timing-acceptance-decision.vi.md) identifies conditional admission horizon611.037705720s and U27.27778640899487s (separate common execute-CLI cost charged once). Total638.31549212899487s; TTL720 leaves81.68450787100513s before R/margin, or51.68450787100513s−R with30s margin and21.68450787100513s−R with60s margin. R remains UNKNOWN. These are conditional sensitivities, not completion percentiles/bounds or operational clearance. [TV2 independent disposition7647257176](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7647257176): A/C CONDITIONAL ACCEPT, B/D DEFER. **TIMING_NO_GO unchanged.** No new measurement, execution/source review or V7 acceptance is claimed.

**TIMING_NO_GO còn hiệu lực.** Không coi positivep95slack hoặc syntheticPASS là operationalGO. Đã thực hiện thêm remediation/analyzercoverage, phép đo composite mới cần thiết, lịch sửOMPcross-project và Codexinventory; không lặp KDF/RPC/storebenchmark, không sửa retainedstate/wallet, không tạo freshpacket.

## Timing: các thành phần không cộng trùng

RealKDF190.021ms nằm trong loader5.492377s; hiddenpassword5.277102s cũng nằm trong loader. Residual25.254ms chỉ là phép trừ ba quan sát lồng nhau. Giữ loaderallowance20s, HUMANaggregate30s và3000ms/durableAPI, không thay bằng quan sát. Staticselection6.572814s ngoàiwindow không tự trừ vào30sHUMAN. Readiness14.389540s trước diagnosticchild không tính thành authorityextension. Exactreview rehearsal27.621405s là observed, khôngbound. Physical store max113.678ms trước đây không được thay3000msreserve.

Analyzer2d64cc0190788a50a8af8af9c37d09719d0e69e5 nay tính max(minfloor120/30s, exactrawrequiredFundingRemaining) tại mọi capabilityevent. Đây là sửa omissiontrongmodel; engine vẫn đã enforce đúng, runtime/policykhôngđổi. Mean/p95maxima khôngđổi; synthetic4→6 tăng0.001s vìceilrawbudget.8regressions+CLIallprefixPASS. No6→8. Oddstarts chỉ verifiedapprovedpartialcheckpoint, không tự chia cleanschedule thành1tx.

Phép đo **mới có lý do kỹ thuật**: trước đây chỉ cộngmin/max của các validators rời; nay đo một sequentialcomposite trên actualinstalledf3c80candidate:3standaloneinstallationchecks +1wholepubliccheckchild=16.988486s. Wholechild đã chứa nestedvalidator, không cộng lại. Đây là read-only check substitution, không actualpositivepacketverify vì chưa được tạoauthority. Nó chưa đo variablepacket/proofparse/controllerpresentation.4disposablenonauthority/publicationwrites64KiB,filecounts tương ứngauthority/packet/authorization/configcostclass=16.217ms tổng trên cùngdevice; không tạo authority/packet/signconfig thật. Physicalhistoryread và claim thêm3s+3s planningallowance (chưa enforcebound), không cộng lại8pre-signpersistAttempt/persistJournal đãaccount24s.

Do đó **U_identified_scenario=23.004702s; U_total=23.004702s+R**, vớiR cònUNKNOWN, không0. R bao gồm verificationpayload/controllerlocalCPU/mkdir/variableIObeyondsample và phầncost/tails vượt selectedallowances; không thêm toàn bộRPC/HUMAN/KDF/persistence lầnthứhai. Safety30s hoặc60s dưới đây là *additionalplanningmargin*, không đổi dispatchreserve30s hoặc policy, chưa được owner/reviewer chọn.

|Start→end|Requiredmean(s)|Requiredp95(s)|720slack−U_identified−margin30s trướcR(s)|720slack−U_identified−margin60s trướcR(s)|
|---|---:|---:|---:|---:|
|0→2|430.000|485.546|181.449|151.449|
|1→2|430.000|430.000|236.995|206.995|
|2→4|467.666|545.250|121.745|91.745|
|3→4|430.000|445.731|221.264|191.264|
|4→6|513.649|610.657|56.338|26.338|
|5→6|435.154|471.970|195.025|165.025|

Tất cảslack cuối cùng phải **trừR**; qualifiedoperationalSlack=null. Không gọi các cột này “actual guaranteed slack”. Worstprefix4→6 cầnR<56.337868s với30smargin hoặcR<26.337868s với60smargin để vừa *scenario*, không phải để chứng minhoperationalGO. Current480vẫnmean−33.649/p95−130.657 trướcU;600p95−10.657;900p95+289.343 trướcU nhưng không giải quyết missinghistory/unboundedtails, chưa cần tăngTTL.

### Observed / configured / enforced / unknown

- Observed: realKDF/loader/HUMAN/S,16.988scomposite,16.217msdisposableIO,priorstore/RPClatencies. Không cái nào hardbound.
- Configured: HTTP15s/request, receipt300s rồi riêngK2loop300s,poll4s,hiddenprompt20s; selected187.657mswave/68sinclusion/3000msdurable/20sloader/30sHUMAN là planninginputs, không latencytimeouts.
- Enforcedsafety: rawauthoritylifetime720candidate, originalcreatedAt/expiresAt, monotonicelapsed/wallrollbackfailstop, strictpostawait/120sign/30dispatch/rawremainingpathgates, controller400entry/300private, exactidentity/nonce/fee/outflow/reserve/receiptcanonicalK2/noresend. Networkabort nhậnerror có thể thêmschedule/unwindtail; không hoàn thànhfullpathtrong720guarantee.
- Unknown: correlatedRPC/rate/providerdelays, inclusion/reorg/K2tail, CPU/GC/fsync/scheduling/powerloss, variablepublicproofsize, humanresponsebeyondobserved. Receipt300+300 vàserial15stimeouts có thểvượt720. Safeoutcome làfailstop/partialHOLD, khôngautomaticretry/reset. Không thể biếnunknownthànhfinitebound bằngbenchmarkthêm.

Operationalreadiness cần reviewer/operator chấp nhận boundedexposure/failstopmodel và xác địnhR/margin/conditions bằng evidence hoặc reviewedoptionalphasebudgetremediation; không sửaproductiontimeout/TTLsemantics hoặc chếclaimedGO. Nếu phải enforce localpostgrantbudget riêng, cần separatecandidategate giữmọifreshnesschecks; khônginterruptfsync rồi tiếp tục claim haywaiver. Đề xuất kỹ thuật trước900: preservepregrantstaticprep/passwordreadiness, sourceverifiedimmutableinstallationchecks, reviewnonoverlappingcontrollerphasebudget; khôngcachebỏsecurityrevalidation hoặcgiảmK2.

## Continuity: evidence thực, không hỏi owner nhớ lại

Xem continuity-history-reconstruction.md: tìm được missingDec7–8sessions ởOMPproject/tmp; actualprepareDec6NO_AUTHORITY/TIMING_NO_GO, actualreadHistoryDec8=0entry/noRPC/noClaim/noSigner, allpositiveLOCALsendtraces classifiedsyntheticownedfork. PublicNEWcaseprovenance tách OLDcase03Dec; currentfixedledger/fence/publicrunsabsence không chứngminhfirstuse. NoaffirmativerealNEWfunding/offlinesign/broadcastevent tìm thấy trongreviewedcoverage. Owner mới xác nhận vẫnUNKNOWN, yêu cầuagenttruyvết thay vìmemoryattestation.

Đã xin và được cấp scopeCodexstandardroot/sessions05–09Dec metadata-only sauOMP. Kết quả0matchingrolloutrecords, khôngtranscriptđượcmở, khôngauth/config/shellhistory/privatewalletđượcđọc. CODEX_HOMEkhôngset, không tựscanhome hoặcscope khác. Không thểtừ0recordskếtluậnkhôngcóCodexactivity. Missingexternalterminal/custodian/offline/deletedrecordscoverage vẫnUNKNOWN. Incomingreceiptgap giữCLOSED, không gọi lặp.

Disposition**UNKNOWN_HOLD/prefixnull**. Reviewer cần xácđịnh combinedarchiveddenials+actualtoolproof+hashes+nonce+absence cóđủadmissibilitytrongstatedtrustboundarykhông, hoặc nêu exactadditionalrecord/evidenceroute. Không tựthaypolicy, khôngwaiver/reset/adopt/newcase/restoreledger, không yêu cầuownertựnhậnđiềuhọkhôngbiết. Không có actualalternateproductionledgerpathđượcxácđịnh đểđọcthêm; known/tmpforkstores làsynthetic, khôngđượcnhậpvàoproductionhistory.

## Integration, installation và funding

PR88exactdd9bothapprovals/CI/zero unresolved: **MERGED** đúngexistingbasePR87,actualmergeSHA**b052797190524e1ca864fe3e18cce695a5438766**.17actualmergechecks:16success/1skipped,zerofailure. Dev**64477556074863d5122dfe76452fbc1b6ba17849**khôngđổi. KhôngretargetstackvàoDev. PR87headb052needsownexactdeltaapproval;old58capprovalnottransferred.80current732dapprovalate844;85TV1COMMENT;86TV1oldCOMMENT vẫn thiếuexactgates;requestđúngreviewersrồi. PR95current2d64needsnewexactreview/CI,old60bbapprovalsretainedhistorical;zerounresolvedthreadsataudit. No selfapprove/reviewer-ownedresolve/forcepush/mainpromotion.

Installedinactivef3c80V4descriptor/sourcee17/Node24.15/lockede deps/profile720/artifactcheckPASS, khôngphảiactiveinstallationcho2d64. Procedureactivation-and-funding-gates-current.vi.md baođủreview/trust/store/lock/quiescence/fixedpath/exclusivepublication/postactivationchecks/rollback/nohistoryreset. Chưađủprerequisitesđểxinactivationgrantnênkhôngxinvàkhôngpublishactivepin. Helper2d64newsourcechỉanalyzer,realKDFmeasurementvẫnvalidchoidenticalloader;futureinstallationvẫnpinexactreviewedhelper,khôngchạynewhelperdướioldpin.

FundingNOT_READY/NOT_AUTHORIZED. Khôngfreshreconcileengine/authoritypacket khihistorychưaclear; freshpublicactorsproofđãcókhôngbiếnta thànhexecutionadmission. Khi mọiđiềukiệnđạt,sauactivationkiểmactualfixedinstallation vàfreshreconcile/history/quiescence/nonce/fee/outflow/reserve,ownerxemfreshone-segmentexactgrant;khôngpacketreuse/automaticnextgrant. TTL720bootstrapprofilecompatibility làseparatereviewtrướcdeployment;fundingcandidatekhôngtựlàreadySepoliadeploy.

### Operator next actions

Hiệnkhôngcầnbenchmark/unlock/backup/walletgenerationhoặcattemptthêm. Khôngcầnkhẳngđịnhlịch sửkhôngnhớ. Chỉcungcấpsanitizedpublicexecutionrecord/exportlocatorđãbiếtnếutìmđược;nếukhôngthìgiữUNKNOWNđểTV1/TV2disposition. Activationrequestchỉđếnsaukhiđủexactreviews/timingrisk/continuity;fundinggrantriêngsauactualinstallation/freshclearance. Khôngbackend/frontend/OpenStack/DNS/Netlifyworktrongphiênnày.
