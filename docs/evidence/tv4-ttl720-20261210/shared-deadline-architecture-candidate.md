# TTL720 shared absolute deadline candidate — independent review required

## Authority separation and actual execution surface

ProductionTTL480 and existingTTL720/V5 behavior remain unchanged. New raw authority format `dao-budget-sc10-funding-segment-authority-v6` adds exact `sharedDeadline:{format:'dao-budget-sc10-shared-absolute-deadline-v1',expiresAt:<same original authority expiresAt>}`. It is TTL720/profileV3 only and raw-hash bound. No missing-field default, relative refresh or conversion of an old grant. Standard `executeFundingSegment` rejectsV6; explicit `executeFundingSharedDeadlineSegment` and CLI `execute-deadline-segment` require it. No active descriptor, packet production, wallet unlock or execution grant is created here. Existing V5 HUMAN/controller cannot accidentally select this candidate.

The candidate executes the actual funding engine with one shared monotonic-aware original-expiry deadline around its RPC/receipt/canonical/K2 path. HTTP transport accepts optional AbortSignal and combines it with unchanged15000ms request timeout; execution allowlist forwards it. Historical two-argument calls remain unchanged. Aborted dispatch remains submissionUNKNOWN, never unsent, no retry. Raw signed identity is journaled before send and retained for read-only reconciliation. A deadline is not evidence of whether a provider accepted a transaction.

Physical store writes, signer operations and their cleanup are not cancellable safely: they drain, then deadline/rollback checks prevent the next capability. Do not Promise.race fsync/signing, release a lease and permit late completion to mutate state. Failure persistence/sealing also drains as safe evidence maintenance; it can finish beyond authority expiry without granting send/sign. Failure to persist retains unsealedHOLD. Shared RPC/confirmation timers are logical event-loop bounds, not guarantees against process suspension, kernelIOstall, powerloss or nativecodeblocking.

## Where the deadline begins/ends

Original expiresAt covers elapsed controller preparation/review/publication before the engine starts; the engine never grants a fresh720s on entry. Existing controller checks original packet remainingtime and stronger400/300s entry/private floors. It does not use V6 or promise abort of uninterruptible controller subprocess/fsync/HUMAN waits. This candidate bounds engine network/confirmation waits, not all physical end-to-end walltime. V6 activation needs a separately reviewed controller/installation procedure; V5 descriptors are not new-policy approval. No timing floor20loader/30HUMAN/120sign/30dispatch/24prewrites is reduced.

Read-only reconciliation after expiry does not inherit an execution capability and can inspect the same retained identities. Stopping before K2/canonical success never marks CONFIRMED_K2 or permits the next row. A final observation may be incomplete under the shared deadline; preserve signed/submitted record and HOLD for separately scoped reconciliation, not resend.

## R decomposition — no overlap and no fabricated hard bounds

Baseline dependency horizon already charges aggregateHUMAN30s, loader20s (includes password/KDF), per-durableAPI3s including8pre-signwrites=24s, signature1s, RPC-wave sensitivity and inter-row inclusion/K2/poll68s. Raw remaining-path reserves and minimum120/30s floors both apply. RealKDF190.021ms and password5277.102ms are nested within loader5492.377ms, not additive newR. Staticselection6.573s precedeswindow and is not deducted again fromHUMAN30s.

| Component | Already charged / additional | Evidence or allowance | Enforceable boundary / unknown |
|---|---|---|---|
|Variable authority/proof/JSON parsing and packet checks|Additional localcontroller/verifyR beyondcheck-onlysubstitute|Bounded input bytes/schema, but variableCPU and physicalread latency not timedcomposite|No finite physicalIO/CPUwallbound proved; original-expiry gates blocklatercapabilities|
|Controller validation/process startup/cleanup|IdentifiedU16.988s sequential3validators+wholepublicchild; nestedvalidatoronlyonce|One same-host actualinactivecomposite, not max/bound|Read-only subprocess can stall; no V6controlleractivation; residualR remains|
|Publication/config/mkdir|IdentifiedUobserved16.217ms for4disposablenonauthority64KiBfiles|Same-device disposable writes; not variableproductionpacketproof|No fsync/powerloss/schedulingbound; expirycheckaftersafecompletion|
|Physical history read and claim|AdditionalU planning3s+3s, not8pre-signwritesagain|Priorobservations21.533/79.951ms are not bounds|DrainIO; checkdeadlinebeforelatercapability; excessRunknown|
|Durable persistence tails|Baseline3s/API alreadycharged|ActualsameFSmax113.678ms observed|Drain; failedwrite/unsealedstateHOLD; excessnotprovenbounded|
|RPC slow requests/retries|Baselinewavequantum onlyscenario; excessbelongsR|15s/request; no automaticretry/backoff/providerfailover|Candidate shared expiry+HTTPabort, whicheverfirst; no guaranteeagainstOSstall|
|Receipt/canonical/K2|Baseline68sinterrowassumption, finalobservationnotincludedinlastdispatchhorizon|Oldreceipt300s then separateK2300s; same-hashpolling notresend|V6sameoriginaldeadline acrossphases; no new300swindow; missingproofHOLD|
|Signing/KDF/HUMAN|Baseline1s/sign,20sloader,30sreview; notaddedtwice|Realmeasurementacceptedwithoutrepeat; hiddenpassword20sconfigured|Signerdrains/checks;humanmaydecline/timeout; observationsnotbounds|
|Scheduling/GC/processpause/nativeIO|DeviationR, not anotherRPCallowance|No hardbound|Monotonicelapsed/postawaitfailstoppreventsrenewal, cannotguaranteecleanupwalltime|
|Deadline machinery overhead|NewcandidateCPUcost withinR, no addedRPCbydefault|Deterministicfakeclockregressions, notnewlatencybenchmark|Timerdisposal/abort preventsongoingcandidateRPC; no claimzerooverhead|

Thus measured/planned identifiedU remains23.004702s+unknownR, not a finite certified U. Candidate changes failure envelope (stop redundant300+300waits) rather than pretending to shrink measuredR or expectedhorizon. Independent reviewer must assess partial-HOLD consequences and explicit safety margin; unknown offline signing continuity cannot be fixed by a timing change.

## Continuity protocol boundary

Owner cannot reconstruct history from memory. Existing OMP+Codex/public metadata were searched within grants; no affirmative real NEWcase sign/send found, capture gaps remain. Missing records and unchangedEOA cannot distinguish never-signed from signed-but-unsent offline bytes. SC10TTLexpiry does not invalidate Ethereum transaction signatures. No new assessor may turn nonce0/absentledger/`BLOCKED confirmedPrefix:0` into completeness. See operations `unknown-continuity-protocol-candidate.md` for staged original-record/known-hash/passive-reconcile/terminalHOLD route. If no admissible original history or lifetime signing-boundary evidence exists, terminalHOLD is the honest protocol outcome, not a waiver/reset/newcase/actorchange.

Candidate regression requirements: allstarts0–5 and30/60marginmodel; expired/stale/mismatchedrawauthority; clockrollback; delayedRPC/receipt/K2; schedulingstall; durablefailure/latewrite; signedinflightdispatchUNKNOWN; partialprefix; canonicaldrift/reorg; lateRPCcompletioncannottriggeranothercapability; historicalV4/V5andreadonlyreconciliationremaincovered. These are synthetic known-fake tests only, not real signing or operationalGO.

## Approved-source equivalence correction

The first91b2b6f installation compatibility check correctly refused a direct change to immutable approvede17 `governance_local.mjs`. Preserve that failed check, never weaken `verifySource`'s ten-module byte-equality guard. Remediation restores the exact approved module bytes and places abort-aware JSON-RPC transport in new helper-only `sc10_execution_transport.mjs`; explicit V6 CLI uses `executionDeadlineRpc`, ordinary V5 execution/read-only paths retain the original transport. No deployment source pin, artifact, dependency or authority allowance changes. Candidate transport preserves singleton JSON-RPC version/id/result/error validation,15s per-request timeout, redirect:error, fixed endpoint/allowlist, no retries/batching/fallback and sanitized provider-error failure. Full synthetic engine→actual candidate CLI transport uses mocked fetch only; real source installation validation must pass again at the corrected exact commit before claiming compatibility.
