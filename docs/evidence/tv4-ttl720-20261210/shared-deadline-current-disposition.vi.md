# SC10 — shared-deadline candidate và operational disposition

> **D3 public-evidence clarification — 12/12/2026:** nội dung dưới đây là snapshot V6/operations lịch sử, không phải current runtime hoặc V7 acceptance. Xem [decision packet D3 duy nhất](d3-timing-acceptance-decision.vi.md) cho attribution, all-prefix arithmetic, residual R và các quyết định còn thiếu. F97-TV4-01 vẫn OPEN/ACTIVATION_BLOCKER; không suy original-lifetime correctness của route bị ảnh hưởng từ mô tả deadline lịch sử này. TIMING_NO_GO và continuity UNKNOWN/HOLD giữ nguyên.

**TIMING_NO_GO vẫn còn; đã có remediation execution thực tế, không chỉ evidence.** Không repeat KDF, không realRPC/wallet/authoritypacket/sign/broadcast/funding/deploy/activation. Production480 và candidate720V5 hiện có không đổi semantics. Candidate mới phải được independentlyreview trước mọi activation.

## R decomposition và giới hạn

Architecture snapshot được công bố tại [PR95 exact6352c3f](https://github.com/SE2026-21-1/dao-budget-simulator/blob/6352c3f992e61968061d500ec6181c87dcc371e0/docs/evidence/tv4-ttl720-20261210/shared-deadline-architecture-candidate.md), không phải cùng operations commit; figure U23.004702s trong đó là snapshot cũ. `ttl720-nonoverlap-envelope-current.json` giữ inputs/rows revision trước; [V6 all-prefix report](shared-deadline-candidate-all-prefix.json) mới ghi horizon611.037706s và U27.277786s sau separate CLI/common observation. Không trộn các rows/slack cũ với V6. Baseline đã tính HUMAN30s/loader20s (password/KDF nằm trong loader), durable3s/API/24s pre-sign, signing1s, RPC waves và68s inclusion/K2/poll scenario. Không cộng KDF190.021ms + password5277.102ms lần thứ hai ngoài loader5492.377ms. S6.573s ngoài window không tự subtract khỏi HUMAN. Giữ mọi allowance.

U_identifiedscenario cuối =**27.277786s**:23.004702s trước đây (postgrant3standalonevalidators+wholechild16.988486s/nestedonce,4disposablepublication16.217ms,historyread3s+claim3splanning) cộng **4.273084s** đo riêng actualengineCLIcommon/profile-source-artifact/helpercheck/processstartup-cleanup. Đây là invocation thật thứhai ngoài publicverificationchild, trước đây thuộcR, không cộng lại nestedpublicchild. Chỉ gọi publiccommon/verifyHelper, không authority/store/engine/RPC/signer. Toàn bộ vẫn observed/planning, không enforcebound. ResidualR cònvariableauthority/proofparse/controllerpresentation,mkdir/variablephysicalIOandpersistencebeyondallowance,CPU/GC/schedulingstalls,RPClatency/inclusion/reorgdeviations vàtail vượtnominalobservations. Không gánR=0; qualifiedSlack=null.

## Remediation thực tế

Raw fundingauthorityV6 adds exact sharedDeadlineformat/expiresAt bằng originalauthorityexpiresAt, profileV3/720only. Separateengine `executeFundingSharedDeadlineSegment` và CLI `execute-deadline-segment`; ordinaryexecute rejectsV6. Không default/resetTTL; V5khôngđược nângngầm. Readonlyhistoryreconcile/export biếtV6 nhưng khôngcấpcapability.

Một originalexpiry + executionClockmonotonic/rollback dùngchungchoRPC/receipt/canonical/K2. Fetch kết hợpsharedAbortSignal vớiHTTP15stimeoutcũ. Candidatepollingkhôngrestartreceipt300s+K2300sđộc lập. ReusereceiptProof giữsignature/rawhash/canonicalmembership/reobservation/K2;chưak2thìkhôngCONFIRMED/nextrow. Dispatchtimeout giữsignedhash/submitAttempted/phase dướiUNKNOWN;lateproviderresponsekhôngđượcpersist/continue/resend. Unknowntransporterrorcũngkhôngnghĩaunsent.

Signer/physicalhistory/claim/fsync/journal/seal drains rồi checktime, khôngPromise.race bỏsideeffectchạynền. Recoverypersistencecóthểvượtdeadlineđểgiữfacts,khôngregaincapability;failedwrite/unsealedHOLD. OSsuspension/kernelIOpowerloss khôngcófinitewallbound. Timerslàlogicaleventloopdeadline,khôngreal-timeguarantee.

OriginalexpiresAtcũngđãtiêuthụcontrollerreview/preparationtime;enginekhôngnhận720smới. Existingcontroller400/300entry/privatechecks vẫn enforce. Nhưng V5controller/activeinstallation khôngtựselectV6, khôngclaimtoàncontrollerHUMAN/subprocess/fsyncđãcancellable. V6 là explicitexecutioncandidate, chưaactiveHUMANpolicy/producer; review/activation cầnexactentrypoint/authoritycontract/descriptor tươngthích,không dùngV5descriptorđểchạynewsemantics.

## All-prefix thực của candidateV6

Newcanonicalproofpath thêm mộtRPCwave trướcsecondsign so vớilegacywaitConfirmed. Vì vậy**worstp95=611.037706s**,khônggiữnguyên610.657sđểlàmđẹpbáocáo. Worstmean513.916507s. Đây là modeldependencyhorizon đếnlastdispatch/capabilityreserve,khôngfinalreceiptcompletionbound. Horizon khôngtựco lại khiimplementationfailstopnhanhhơn.

|Start→end|Meanhorizon(s)|P95horizon(s)|720slack sauU_identified+margin30s, trướcR(s)|Margin60s, trướcR(s)|
|---|---:|---:|---:|---:|
|0→2|430.000|485.927|176.795|146.795|
|1→2|430.000|430.000|232.722|202.722|
|2→4|467.933|545.630|117.092|87.092|
|3→4|430.000|445.731|216.991|186.991|
|4→6|513.917|611.038|51.685|21.685|
|5→6|435.154|471.970|190.752|160.752|

Mỗislack cònphảitrừR.30/60s làplanningmarginsphânbiệt,vẫnkhôngđổi120snext-sign/30sdispatch/24sprejournal. TTL720cóthểvừa scenario nếuRnhỏhơncộtthíchhợp,nhưng**chưađủoperationalGO**. TTL900khôngchữamissinghistoryhayphysicalunboundedtails;khôngđượctăngTTLtrước architecture/riskreview.

## Verification và nguyên tắc đo

Sau source-equivalence correction:51shareddeadlineengine +14isolatedHTTPtransport/CLI +14analyzercases =79PASS. Sau editcuốicùng, chạy lại cả79cases và toàn bộ77TTL720recovery/callerregressions: **156PASS,0fail/skip**. Allstarts0–5,margin30/60,slow/pendingRPC,receipt/K2delay,expiry/stale/rawmismatch,clockrollback,schedulingstall,storedurability/failure,partialexecution,canonicaldrift/reorg,inflightdispatchUNKNOWN/latereply vàdraincovered. Fullengine→actualcandidateCLItransport dùngmockfetch; noactualnetwork/password/keys. Fakeknownkeysinfixturesare synthetic,notrealwallets.

Một lượtcombinedhistoricalcallerverification quá65sdo8filesparallel, bịtooltimeout; khônggọiđóPASS. Directaffectedhistoricalfunding/transportcallerchecks tuần tự80PASS. Sau editcuốicùng156fullrelevantcasesPASS và **CI exact6352c3f992e61968061d500ec6181c87dcc371e0 PASS**, latencyjob149787521186/run48727210058, actualcheckout4db43810bf96975afab64caf8c81c7a1c7f5cde9. Initial91b2CIfail/outdatedunknown-v6test và source-equivalenceinstallationfailure được giữ nguyên. Đã sửa bằng unsupportedv999test và isolatedcandidateRPCmodule, không nới sourceguard; final10/10approvedmodulebytes và5/5artifactbindings actualcommoncheckPASS.

## Continuity disposition: concrete route, khôngmemoryattestation

`unknown-continuity-protocol-candidate.md` chứngminhH0never-signed vàH1offline-signed-not-sent cóthểchoidenticalnonce0/balance/absentstore/publiclogs. EthereumlegacytxkhôngcóSC10TTLtrênchain;expirygrantkhôngvôhiệusignatuređãký. Không thểxâycryptographicno-prior-signprooffromcurrentobservationsvớiunchangedactor/missingrecords.

Route:preservecoverage/provenance→locateintactoriginalretainedobjects/knownpublichashnếucó→reviewexactscope→existingreadonlyreader/canonicalreceiptK2classification→independentcompletenessdisposition. `BLOCKED/confirmedPrefix:0` vàemptyhistorylocalprefix0khôngphảiclearance;globalprefixnullchođếnkhicompletenessđượcchứngminh. Knownsignedunknown/pending/nonK2/reorg/unsealedkhôngđượcresign/resend/adopt. Nếu khôngcóoriginalrecords/lifetimesigningboundaryadmissibleevidence,**terminalHOLDundercurrentprotocol**;khôngwaiver/newcase/actorrotation/nonceburn/reset/retrospectivejournal. Reviewercầnchỉexactrecord/coverage/trustboundarythựcsựcó,khôngyêu cầuoperatorxácnhậnđiềukhôngnhớ.

## GitHub, installation và next actions

Freshbaseline:80head732dapprovalsate844;85TV1COMMENT;86TV1oldCOMMENT;87headb052approvals58c179. FinalPR95head**6352c3f992e61968061d500ec6181c87dcc371e0**, exactCIgreen vàTV1/TV2reviewrequested; latestapprovals60bb khôngchuyểnheadmới. Zero unresolvedthreadsataudit;noadditionalPReligibleforexactgate/nonDraftmerge. ExistingPR88mergeb052đúngPR87base,actualmergeCIgreen;Dev644unchanged. NetworkGitHubtemporarilyfailedthenrecovered, khôngsửdụngstaleapproval.

Installation **PREPARED/inactivecompatibilityPASS**,khôngVERIFIEDactive.V6newhelpercầnexactreview/newpolicy/descriptor/installationtest;khôngrepinoldhelper15dc/f3c80hoặcactivepublication.Activeabsent;gatedactivationrollbackproceduretrướcđâygiữhiệulựcvàphảiđượcupdateexactreviewedidentitytrướckhixingrantriêng. Timingrisk+continuity+exactreviewschưađạt,nênkhôngxinactivationquásớm.

Operatorhiệnkhôngcầnbenchmark/unlock/password/wallet/backup/fundingattempt. NextrequireddecisionslàTV1/TV2exactcandidatecode/semanticsreview,R/margin/partialHOLD-riskreview,vàadmissiblecontinuityrouteorterminalHOLD. Chỉnếumọiđiềukiệnđạt mớiđềnghịactivationgrant;freshfundingauthority/packetlàbướcriêngsauactualinstallation/freshstateclearance. Khôngprecreatepacket/automaticresume/resend. KhôngworkngoàiphạmviSC10.

Exact final helper6352c3f inactiveV4descriptor/720V5publiccore validation PASS,10/10approvede17modulebyteequality,5/5artifactsourcebindings/Node/dependenciesprofilepinverified. Đây là **PREPARED_INACTIVE_COMPATIBILITY_PASS**, khôngactiveproductionVERIFIED hayV6HUMANactivationapproval. ActualCLIhelp kiểm trêninstalledhelperexit0; existingV5controllerkhôngacceptV6. Active descriptor absent; chưa xin activation vìexactreviews/timingrisk/continuity chưađạt.
