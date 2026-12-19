# Bootstrap cost and assurance gap — no audit-reader rewrite

## Sources / attribution

Source inspected at starting helper `d2b3d3ae6802dc6c43fd9378ca78846d54217dc7`: `scripts/sc10_case_bootstrap.mjs` signedReceipt/canonicalHistory/observeState/auditCaseBootstrapPrefix; executor campaignProof/actors/fundingPrerequisite; journal continuationStore; bootstrap CLI and docs. This round changes only the executor's already-classified second receipt-proof pass, not bootstrap audit readers, pinned-state calls or deployment modules.

TV1's independent [architecture report](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/report/tv1-independent-architecture-configuration-evaluation-20261206.md), [policy audit](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206/policy-audit.md), [handoff audit](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206/handoff-architecture.md) and [raw evidence/limits](https://github.com/SE2026-21-1/dao-budget-simulator/tree/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206) were read, not rerun or adopted as new author experiments.

TV1 full-stage synthetic Funding6/Bootstrap17 measured 27.587/114.992s locally, with 2,761/20,876 adapter logical calls and 15.956/43.858s awaited attempt+journal persistence. This is not production2/2/2 or bootstrap5/5/5/2 timing. Fake signing excludes encrypted KDF/HUMAN. Persistence is not one syscall benchmark or target-host upper bound; summed concurrent rpcMs cannot be added to exclusive wall components. Demo7/time warp, app Dev integration and deployment e17 are separate source/evidence domains.

## Source-derived cost, not a wall-clock measurement

Let p be confirmed bootstrap rows; A=9 actors; N=15 distinct zero/actor/contract candidates; L be inclusive blocks from first GOV creation through sampled tip; T be **all** transactions in that range; J be all logs.

`canonicalHistory` reads each header, validates ascending numeric height/hash/parent chain, then every transaction receipt in block-index order. Every log coordinate advances the global block log index, including unrelated logs; only then are relevant contract events filtered. Reverted receipts must have no logs. Unexpected contract events outside the planned prefix fail closed. The final audit rereads every scanned header, not only endpoints.

- History initial scan: L+T RPCs, O(L+T+J) validation CPU.
- Including final every-header reread: **2L+T** RPCs.
- Cost is not bounded solely by p; pauses and unrelated traffic grow the proof even when the case sends nothing.
- Header/receipt resource limits cannot safely truncate a proof; a future cap would have to fail closed as a reviewed availability/admission contract.

For successful p>0 adapter proof, excluding pinned source-role gates, optional signed tail and local artifact work:

`R_adapter = 17 + 12A + 4p + 2L + T + 2S(p,N)`.

Here two full pinned-state passes, confirmed H then sampled tip, each cost:

`S = 5 + I[p>=1](6+3N) + I[p>=2](4+N) + I[p>=3](6+2N) + I[p>=4](10+4N) + I[p>=5]16`.

At p>=5,N=15: S=197 and R_adapter=519+4p+2L+T. At p=0 the history is skipped and source-derived R_adapter=135. These counts are analytical, not new runtime observations.

At p10 the unchanged `checkSepoliaRoles` adds two full original source scans (confirmed/tip). At p11 the two pre-renounce scans are historical at the proven tenth-row K2 boundary; at p>=12 two additional live final-role scans apply. Each scan still reads every relevant block/transaction receipt. Thus executor second-pass fan-out does not make bootstrap proof constant or bound its deadline.

## Retained TV1 traffic experiment (not rerun)

| Added unrelated local transactions | Logical calls / complete reconciliation | Block reads | Receipt reads | Observed local wall s | Serial100ms arithmetic model s |
|---:|---:|---:|---:|---:|---:|
| 0 | 1818 | 370 | 205 | 4.588 | 181.8 |
| 10 | 1968 | 490 | 235 | 5.368 | 196.8 |
| 50 | 2568 | 970 | 355 | 5.089 | 256.8 |

The workload mined three blocks per nuisance transaction: range and transaction growth are confounded. The observed slope15calls/tx is not universal public-chain cost. One sample/nonmonotonic wall does not establish a latency distribution. Per-call187.656344ms arithmetic gives341.159/369.308/481.901s, not an end-to-end percentile, and excludes HUMAN/private/mining. These are TV1 observations/model arithmetic, not this round's benchmark.

## Independence design and why deferred

1. **Header then receipt windows:** fetch at most4 numeric headers, validate/consume in ascending parent order; then for a validated block fetch at most4 receipts and consume in index order. Only ordered consumption advances global log coordinates. Header and receipt pools must not each have4 outstanding simultaneously. Preserve the full-range/final-recheck barrier and O(4) response windows.
2. **Actor groups:** anchored H -> latest -> pending nonce, then H/latest/pending code must remain serial per address. Existing narrow readIndependent deliberately rejects numeric tags, eth_call, headers and receipts. Do not silently widen it or split observation order.
3. **Pinned-state groups:** after runtime/header/history prerequisites, GOV+Governor, BUD, Treasury, Timelock can have independent result groups at one H, followed by tip pass and exact equality. Keep role/transfer/delegation replay before membership checks. Existing checkpoint pair already has two concurrent header reads; naïvely adding four groups can produce five outstanding RPCs, so it needs a shared bound or a serialized pair.
4. **Original source gates:** dynamically imported e17 source must remain exact. Editing helper copies, substituting cached RPC answers or changing profile/source hashes is not an optimization permitted here. Executor source-state cache behavior is unchanged and cannot be used as a proof lease across changing head/pending/prefix.

A full adapter history/state scheduler and its omitted-history assurance tests are larger than this bounded round. Specific missing regressions: unrelated successful/reverted receipts and logs before/between/after planned txs; transient unauthorized events leaving unchanged final state; missing/duplicate/reordered receipt/global-log coordinates; intermediate parent/header drift with unchanged endpoints; bounded response windows/shared max4; H-vs-tip ordered output/equality; final all-header/actor re-observation after source gates. No eth_getLogs-only shortcut, range truncation, cross-gate cache or pinned-module rewrite is implemented.

## Envelope and decisions

Keep bootstrap boundaries5/10/15/17; no actual schedule selection is inferred. At12s/block with three inclusion blocks+K2, five-row last dispatch already needs4*60=240s. Adding the separately proposed/unmeasured88s allowances yields **328s before any RPC work**, exceeding300s. Even favorable one-inclusion assumptions leave substantial unbounded public-history and six-signer/HUMAN/fsync work. Smaller schedules are not silently introduced; row-count alone is not a proof budget.

The new funding V2 thresholds are not a bootstrap schema or bootstrap admission guarantee. A bootstrap deadline policy would need explicitly versioned grants, measured target-like overhead and remaining-path/public-history budgets. Owner/peers must decide that architecture/operating envelope separately. No new provider, failover, schedule, TTL/K2/cap, six-signer custody arrangement, actual manifest exporter, DB registration or app integration is chosen here. Complete campaign proof still does not imply actual DEPLOYED_K2 manifest or release acceptance.

**TIMING_NO_GO remains.** This round stops with a concrete bootstrap design/gap, rather than iterating schedules or pretending funding speedup establishes whole-path readiness.
