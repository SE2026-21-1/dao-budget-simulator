# SC10 — post-KDF operational disposition

**Operational TIMING_NO_GO: chưa thể GO. Real NEWcase deployer KDF measurement gap đã CLOSED; blocker còn lại là continuityUNKNOWN, exact final review/policy-risk disposition, U chưa đầy đủ và active installation chưa được phép publish.** Không signing/network/broadcast/funding/deploy/bootstrap. Không fresh funding packet. Đây là completion của các phép kiểm được cấp quyền, không phải xóa các operational gates.

## 1. Real measurement — không còn synthetic-only

Fresh explicit one-shot authorization, exact helper `f3c80b0ec617ae4829b9f000a80a3f3933c28fd0`, loader SHA256 `60427f2262f4495997494b27a61d2bb5489ed7d337524e69494e7ed08cbcb402`, NEWcase `sc10-new-20261205t083534z`, map `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`, expected deployer `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`.

|Measurement|Observed|
|---|---:|
|Real decrypt/KDF|190.021ms|
|Loader including human password wait|5492.377ms|
|Hidden password interaction|5277.102ms|
|Loader residual excluding measured prompt/KDF|25.254ms|
|Actual static path selection before window, S observation|6.572814s|
|Password readiness preparation before diagnostic child|14.389540s|

Exactly1decrypt,0signCalls,0rpcCalls,prepasswordValidated=true,capabilityDiscarded=true. Broker command exited; targeted `/proc` check found no exact installed Node worker. Process exit/reaping bounds signer capability; no secure RAM/swap/string zeroization claim. No other8wallets opened. Result hashes/public fields only; no keystore/key/password/config/rawstderr output.

Prior attempts remain failed: original coarseValueError; exact99739prepassword KEYSTORE_ADDRESS_MISMATCH; exact60bbparentHalt later identified by operator as20s password interaction timeout; first exactf3readinessValueError before child. No result rewritten into PASS. Each real attempt had a separate explicit one-shot grant; no automatic retry or reused authorization. NEW-set four-record metadata-only permission did not itself authorize decrypt.

## 2. Before/after root cause and remediation

Historical normalized20261203 map uses deployer `0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569`; all9actors are disjoint from NEWcase. Normalization preserves key identity. Current controller/profile480/profile720/actual worker map were already consistent with NEWcase: no evidence of an implementation selecting historical expected address. The failed file's actual address/path was not captured; historical-set incompatibility is proved from public provenance, not inferred from a directory name.

Fixed actual workflow defects: generic “deployer” prompt lacked case/map/address context; reviewed loader collapsed prepassword reasons; parent collapsed fixed brokerHalt causes; user had no explicit password-preparation pause. New runner checks/publicly displays exact bound identity, uses closed sanitized loader/broker diagnostics, and waits for PASSWORD READY before config/child/alarm. No address-validation/permission/FD3/KDF guard relaxed. Real NEWcase now passed complete prepassword/hiddeninput/decrypt/disposal. PASSWORD READY is a diagnostic prechild gate; production already has a pregrant READY FOR ONE FUNDING SEGMENT gate, where password preparation can occur. It is not permission to reset any existing authority.

## 3. Conditional critical path — allowances unchanged

Keep baseline30s aggregate HUMAN,20s loader allowance,3000ms/durablecall,1000ms/sign and68s inclusion/K2/poll scenario. Keep120s next-sign,30s dispatch,24s correction/eightprewrites,300/240 enginefloors and stronger controller400/300entry/private floors. No runtime allowance or policy altered by observed values below20s. S is not subtracted from30s aggregate without allocating overlapping components. A14.390s prechild readiness observation is not an execution authority extension or actual fresh-grant timing measurement.

|Prefix|Baseline mean horizon(s)|Baseline p95 horizon(s)|TTL720 baseline p95 slack before U(s)|Observed-loader p95 sensitivity horizon(s)|
|---|---:|---:|---:|---:|
|0→2|430.000|485.546|234.454|471.039|
|1→2|430.000|430.000|290.000|430.000|
|2→4|467.666|545.250|174.750|530.742|
|3→4|430.000|445.731|274.269|445.731|
|4→6|513.649|610.657|109.343|596.150|
|5→6|435.154|471.970|248.030|471.970|

Observed-loader sensitivity substitutes5492.377ms only in the offline analyzer; it is NOT an allowance reduction, production setting or operational proof. Prefix5p95 corrected to471.970s from checked artifact; earlier478.616s table row was wrong. Worst prefix remains4→6. Odd starts require verified approved prior partial history; clean schedule is0→2→4→6. No6→8 in6fundingrows.

|Architecture/policy|Available(s)|Worst baseline mean/p95 required(s)|Mean/p95 slack before U(s)|Disposition / review|
|---|---:|---|---|---|
|Current480|480|513.649 /610.657|−33.649 /−130.657|Not operationally viable under these scenarios; production unchanged|
|Candidate600|600|513.649 /610.657|86.351 /−10.657|Still negative p95 before U; not selected|
|Candidate720+separation|720|513.649 /610.657|206.351 /109.343|Implemented/tested; explicit TV1/TV2 policy/freshness/risk review, U and activation still required|
|Candidate900|900|513.649 /610.657|386.351 /289.343|Not implemented/selected;87.5% exposure increase over480, no inclusion guarantee, separate policy review|
|Fresh authority per prefix|Each approved window|Existing2/2/2 already fresh at verified even checkpoints|As all-prefix table, not cumulative authority TTL|No automatic successor/reset; continuity gate applies; smaller clean one-row schedule unsupported|
|Static preparation / execution separation|Selected authority unchanged|6.573s actual selection moved outside; no unconditional horizon subtraction|Not credited twice against aggregate HUMAN|Implemented in PR95; password preparation can precede fresh grant, exact review/fresh proof remain inside|
|Combined720+verifiedprefix+staticprep|720each independent approved prefix|Same conservative table until component allocation/review|Worst109.343beforeU retained|Preferred minimal candidate, not production GO|

Authority formats remain version-isolated: production profileV2/authorityV4/policyV4/installationV3=480; candidate profileV3/authorityV5/policyV5/installationV4=720. Old authorities retain original rawhash/createdAt/expiresAt/profile/helper and cannot be silently reinterpreted. Candidate bootstrap TTL720 is not implemented; funding acceptance does not authorize bootstrap.

## 4. U, enforceable deadlines and operational risk decision

- Exact synthetic-review HUMAN rehearsal observed27.621405s; real password5.277102s is already inside real loader5.492377s. No assumption that people always respond within these values. Hidden prompt20s is enforced, readiness precedes timer, timeout fails once.
- Existing three standalone postgrant installation validators plus a whole-public-child component give7.872–13.057s sensitivity, not a measured composite bound. Wholechild already includes another validator: do not add it again. Actual postgrant verification uses retained authority/proof and cannot be benchmarked as live positive acceptance while continuityHOLD prevents fresh packets. Publication/config/controller-local overhead remains unallocated, not0.
- Same-mount ext4 disposable persistence max113.678ms observed; keep3000ms allowance. POSIX persistence tails/powerloss not certified bounded. Production ledger/journal never modified.
- RPC empirical mean267.345ms/p95380.276ms are heterogeneous observations, not RPC wave hard bounds. Runtime HTTP abort15s/request,≤4independent workers, no automatic mutation retry/providerfailover. Receipt300s then separateK2loop300s is not300s total. Inclusion/reorg/correlated timeouts can exhaust720. Existing post-await/capability checks fail-stop, preserving partial history/no-resend rather than guarantee completion.
- **U is not fully measured or approved.** Components are nonoverlapping postgrant verification/publication/config/controllercost plus safety margin and deviations from explicit HUMAN/loader/RPC/inclusion scenarios. KDF gap closed; missing U must not quietly become0. A reviewer planning example of60s safety margin leaves49.343s of worst-p95 slack for other omitted cost; subtracting13.057s component sensitivity leaves36.286s for still-unallocated costs. This is only an approval discussion, NOT a selected production reserve, bound or GO.
- Risk decision required: whether fail-stop/partialHOLD probability and720s maximum authority exposure are acceptable given measured components, uncertain tails, independent writer quiescence and exact whole-session revalidation. Keep signed identity, receiptbinding/canonical membership/K2, nonce continuity, gross outflow cap, deployer reserve and no automatic resume/resend. Stale packets/old history/reorg/ambiguity fail closed.

## 5. Actual-state clearance

Incoming receipt gap closed by twoSUCCESS/canonicalmembership/K2 observations; historical null cause remains unknown, no resend. Fresh authorized public actor check atH12313583/hash`0x32b093402a3656a0a46d902bfe6ae5eb98615f8b78d84d7997e738dfc04ed721`:64read-onlycalls,4maxconcurrency,0retries,0errors;9actorsanchor/latest/pendingnonce0 andemptyanchorcode,5conditionalCREATEemptycode; deployer0.08ETH at anchor/latest. Balance sufficient for approved allocation at observation; quote58wei not futureadmission. Canonical anchor reobserved equal. All are non-atomic observations, not future freshness/global mempool/no-offline-sign proof.

Fixed ledger/fences/public runs absent; owner affirms exclusive-use but past/removed/restored/alternate/offline-signed attemptsUNKNOWN. Prefix remainsnull, not0. No chain outgoing at nonce0 does not prove there was never an offline signed identity or removed record. Actual cumulative outflow/history/reserve proof therefore not declared clear. TV1/TV2 were explicitly asked for admissible continuity/recovery evidence route or keepHOLD; no waiver/reset/newcampaign/ledgeradoption invented. This is an external evidentiary blocker, not a problem solved by another synthetic run or wallet unlock.

## 6. Installation, review and safe next actions

Actual standalone finalhelperf3c80, approvedsourcee17, locked dependencies/Node24.15.0/hash, inactiveV4descriptor/profile720 checked. Real approved_installationPASS and sharedpubliccorecheckPUBLIC_SETUP_VALID_NOT_AUTHORITY; source artifact checkVERIFIED_BY_PINNED_COMMON. Final loader measured via same exact installed checkout. No production active descriptor exists; process-lock/production-execution acceptance not exercised. **INACTIVE_CANDIDATE_COMPATIBILITY_PASS, not production INSTALLATION_VERIFIED or activation.** Original15dc/dd9/99739/60bb pins, all prior failure evidence, production ledger and keystores preserved.

PR95 is now Ready for review at exactf3c80, CI associated exactf3c80/actualmergecheckout75748325; local and CI8all-prefix,8identity/readiness,14broker/PTY methodsPASS. TV1+TV2 approvals on60bb remain historical, not approvals of f3c80. Exactdelta review requested; no selfapprove/merge/forcepush. PR88exactdd9 has bothapprovals/greenCI/Ready but its base is PR87, notDev; prior missing stack80/85/86 exactscoped gates remain the integration blocker, not operationalHOLD. No actualDevmergeSHA/CI claim.

Before activation: obtain exact final technical/policy approval and admissible continuity disposition; approve fixed paths/source/hash/descriptor/store identity, quiescence and rollback as a separate scoped operator decision. Active720descriptor must pin reviewedf3c80/profileV3/policyV5, never reuse old480/15dc pin. Existing active descriptor absent means rollback before any execution is restore absence; after any retained execution state, rollback never resets/adopts history or resumes old480authority. No activation request is executed while these prerequisites remain unmet.

Only after actual installation and all state/timing gates pass: consider a fresh one-segment exact funding grant/packet at that time; no packet prepared now, no signing/broadcast/bootstrap permission. All authorized independent technical measurements/checks are complete. Remaining work requires identified reviewer/operator decisions, not another KDF attempt.
