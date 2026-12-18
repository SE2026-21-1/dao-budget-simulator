# Retained critical paths and bootstrap envelope

**TIMING_NO_GO.** This is offline arithmetic over retained evidence, not a new engine run, campaign, bootstrap trace, actual authority, operator-host measurement or approval. Funding remains owner-selected 2/2/2; bootstrap 5/5/5/2 remains proposed, not operationally accepted. TTL300, K2, provider, custody, source, fees, gas, reserve, margins and durable gates are unchanged.

## Reproduce and provenance

From the repository root, with Node >=24:

```sh
node docs/evidence/pr88-overhead-adjudication/cost-table.mjs
node --test docs/evidence/pr88-overhead-adjudication/cost-table.test.mjs
```

The calculator performs only local reads, SHA256 checks and arithmetic, emits JSON to stdout, and imports no engine, transport, signer or store. No dependency installation, RPC, fork or comparison rerun is needed. Its `localSourceSha256` records and checks exact inputs; `retainedEngineSources` preserves the comparison's baseline/candidate identities rather than treating its historical `helperHead` as the candidate artifact identity. It fails on source/evidence drift instead of silently applying an old trace to new code.

| Retained input | SHA256 |
|---|---|
| [comparison.json](../pr88-proof-deadlines/comparison.json) | `f920032ad57a671733d0b783df2181f0d8ea1a93fbf84802357422db3573453c` |
| [BOOTSTRAP.md](../pr88-proof-deadlines/BOOTSTRAP.md) | `95ae7ab5799e440722abdb0ff0a5a935570f66bede1bcbc8783c7abf18daf3ba` |
| [prior critical-path summary](../sc10-funding-read-latency-20261206/critical-path-summary.json) | `21b526dd2d89d7f20179f5d672f3cc1b17d5054e04d72bcc7612bc9ffb8d779a` |
| [prior candidate prefix4 raw trace](../sc10-funding-read-latency-20261206/candidate-synthetic-prefix4-trace.json) | `f7e320fb3bba2402b123426877169b0ee94269cb7f205133ebfae73cf136c8dc` |
| `scripts/sc10_measure_funding_latency.mjs` | `f2c3917c19c59bc8628b54dae947ffc7325c4e79734c690ade5de7c76223800d` |
| `scripts/sc10_case_execution.mjs` | `0768a6fbef1c7f7cdc778c957551840e097f7c844607d0adacd4a7fa2935277a` |
| `scripts/sc10_case_bootstrap.mjs` | `30125e66b9a0329b859038403593e7634dce926357571cf839a2021eb08e29ad` |

Read-only source basis: measurement lines70–141; executor `campaignProof`612–673 / `executeBootstrapSegment`697–809; adapter `canonicalHistory`85–122 / `observeState`142–256 / audit259–450. No source is changed here.

### TV1 evidence, fetched/read, never rerun

All external citations below are pinned to **e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e**:

- [Raw results](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206/results.json), SHA256 `9b2fc3a81e1965f51fbf26188ad5c49176e78328ae17f3a464d68f88cc7b0e4e`.
- [Summary](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206/summary.json), SHA256 `1a87485b240fa804135e4e73ba0a9687c095c43411cfaa355d1321c9925f7872`.
- [Report](https://raw.githubusercontent.com/SE2026-21-1/dao-budget-simulator/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/report/tv1-independent-architecture-configuration-evaluation-20261206.md), SHA256 `e0ba3020c256805f5ff562515e6bc6f1dd2955e6f76ffd75d881c2ec01dbd232`.

TV1 ran candidate `af404140284290a35d4bdcca6edc6fd64ad28107`, deployment source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, full-stage `executeCaseStage`, owned accelerated Anvil, known-public fake keys. These are not retained segmented-campaign timings or the present helper's measured bootstrap path. The calculator embeds only attributed summary extracts and their hashes, not a fabricated local copy of external traces.

| TV1 measured full stage | Local wall s | Logical adapter calls | Awaited attempt+journal persistence s | Fake signing s |
|---|---:|---:|---:|---:|
| Funding6 | 27.587370 | 2761 | 15.956354 | 0.014202 |
| Bootstrap17 | 114.992324 | 20876 | 43.857820 | 0.074838 |

Persistence is real callback wall, **not pure fsync syscall time**. Signing excludes encrypted keystore/KDF, passwords and HUMAN review. Do not divide these full-stage totals into production boundary costs: repeated initial/final proofs, cache lifetime, signer loads and journal shapes differ. Summed concurrent `rpcMs` is not exclusive wall and must not be added to persistence. Neither stage is a Sepolia latency forecast or target-host bound.

## Funding: every retained boundary to last send

The exact comparison is a retained **virtual engine model** at187.656344ms per awaited RPC and one injected60000ms first-row receipt delay. The delay is not an actual mined chain simulation; fake CPU/signing/local persistence are measured separately in the original run and do not advance this virtual clock. Every row below uses the newer candidate comparison, not the older prefix4 trace's source.

Phase labels are observation intervals, not syscall/method-exclusive cost attribution. In particular `LOADING_SIGNER` is persisted **before another fresh gate and the private callback**, so its timestamp is not actual private entry; `SIGNED_PERSISTED_GATE` follows the returned signature and durable signed identity. Exact KDF/private/fsync durations cannot be recovered from these phase stamps.

| Boundary | Preclaim | Claim→load marker | Load marker→sign1 | Sign1→send1 | Send1→sign2 minus injected60s | Sign2→send2 | Injected wait | Last send | Final observation |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0→2 | 14.825 | 9.758 | 30.400 | 21.018 | 23.457 | 22.894 | 60 | 182.352 | 193.236 |
| 2→4 | 13.136 | 13.887 | 42.786 | 29.274 | 29.837 | 29.274 | 60 | 218.194 | 232.269 |
| 4→6 | 16.514 | 17.264 | 52.919 | 36.030 | 38.470 | 37.907 | 60 | 259.103 | 277.494 |

All values seconds; the first six disjoint intervals plus60s reconcile to last send before rounding. Sign→send includes fresh post-sign/post-persistence/submission gates; send1→sign2 includes first-send response, confirmation RPCs, and second-row gates. It is not solely mining time. Do not add these intervals to the last-send total again.

| Boundary | Requests through last send (reads+sends) | Complete requests | Dependency waves before last send | Baseline last send s | Candidate last send s |
|---|---:|---:|---:|---:|---:|
| 0→2 | 1499 =1497+2 | 1633 | 652 | 182.352 | 182.352 |
| 2→4 | 1711 =1709+2 | 1872 | 843 | 232.269 | 218.194 |
| 4→6 | 2019 =2017+2 | 2208 | 1061 | 290.067 | 259.103 |

The final send request is counted, its response wait is **not** in the dispatch horizon; first-send response is. The older full prefix4 raw trace independently classifies2019 requests through last send and189 subsequent reads =2208 complete. Its request count is reusable evidence; its190.544s last-send result is from the older source at106.48ms, not the present source at187.66ms. Candidate complete proof is not the authority deadline: validly dispatched transactions may be observed/sealed after expiry; new signing/dispatch may not.

### Funding projections and remaining allowance

Projection: `waves × assumedLatency + injected60s +88s`. The88s are **proposed/unmeasured**30 HUMAN +20 private/sign/fsync +30 safety +8 polling, counted once, not extra CPU time or an accepted bound. Fixed empirical per-call p95 is not end-to-end p95;143.99ms was a warm four-read probe wall used as a scenario assumption, not a measured per-request distribution.

| Boundary |106.480ms +88s |187.656ms +88s |143.990ms +88s |
|---|---:|---:|---:|
|0→2|217.425|270.352|241.881|
|2→4|237.763|306.194|269.384|
|4→6|260.975|347.103|300.773|

For sensitivity only, replace the injected60s with `(b+2)×12s`, keeping the same RPC dependency path. This is arithmetic, not another engine run. Each cell below is **last-send model / remaining HUMAN+private allowance after that engine path and38s safety+polling**, seconds. Proof RPC is already included, so do not subtract it a second time. The proposed HUMAN+private total is50s.

| Boundary |b1|b2|b3|
|---|---:|---:|---:|
|0→2|158.352 /103.648|170.352 /91.648|182.352 /79.648|
|2→4|194.194 /67.806|206.194 /55.806|218.194 /43.806|
|4→6|235.103 /26.897|247.103 /14.897|259.103 /2.897|

Thus funding4→6 cannot cover even the proposed50s private+HUMAN allowance under these stress scenarios, including favorable b1. No route/TTL/schedule search follows from this observation. Actual boundary private/HUMAN/KDF/fsync costs remain **unknown** and the fake-wallet host measurement is separate evidence, not added to these proposed allowances on top. When measured comparable components become available, replace the corresponding assumption, retain uncertainty/margin, and never add full host engine wall to the already-modeled engine path.

## Bootstrap: chain-only envelope for all proposed boundaries

Assumptions:12s/block, b inclusion blocks per row, K2 two descendants, serial dispatch→K2→next row. These are not chain guarantees. For n rows:

- Chain wait to last dispatch `Wlast=(n−1)(b+2)12`.
- Chain wait through final K2 `Wcomplete=n(b+2)12`; this is **not full engine completion**, which also needs final reconciliation/seal.
- Work allowance for **all fresh proof + HUMAN + private/KDF/sign/fsync**: `B=300−Wlast−30(safety)−8(polling)`.
- Proof/extra work remaining after reserving proposed HUMAN30/private20: `R=B−50=300−Wlast−88`.

The safety30s is reserved once, not another elapsed execution stage. Polling8s is a proposed aggregate allowance, not a proven bound for four confirmation waits. Last-dispatch budgeting excludes final-row K2; it must not reserve all n waits and then compare against a last-send deadline.

Each cell: **Wlast / Wcomplete / B / R**, seconds.

| Proposed boundary |n|b1|b2|b3|
|---|---:|---:|---:|---:|
|0→5|5|144 /180 /118 /68|192 /240 /70 /20|240 /300 /22 /−28|
|5→10|5|144 /180 /118 /68|192 /240 /70 /20|240 /300 /22 /−28|
|10→15|5|144 /180 /118 /68|192 /240 /70 /20|240 /300 /22 /−28|
|15→17|2|36 /72 /226 /176|48 /96 /214 /164|60 /120 /202 /152|

Identical chain arithmetic for the first three boundaries **does not mean identical proof/private costs**. There is no retained measured production5/5/5/2 trace. Every actual bootstrap per-boundary total, preclaim/private/sign/send cost, HUMAN/KDF duration, fsync wall, source-audit cache hit pattern and post-grant public-history range is **unknown** (`null` in calculator output). Do not fill these cells using TV1 full17 slices: those sends did not start fresh retained-campaign grants at5/10/15.

## Bootstrap proof amplification: counts, not invented timings

Let p be confirmed bootstrap rows; A=9 actors; N=15 distinct zero/actor/contract candidates; L the inclusive range from first GOV creation to sampled tip; T **all** transactions in that range, including unrelated/reverted; J all log coordinates.

`canonicalHistory` first costs `L+T` RPCs and `O(L+T+J)` CPU, then the audit rereads **every** scanned header: total `2L+T` RPCs. It validates parent links, receipts in transaction-index order and global log coordinates before filtering contract events. No `eth_getLogs` shortcut, endpoint-only recheck or range truncation is equivalent.

One full pinned-state pass at a single H costs:

`S(p,N)=5 + I[p≥1](6+3N) + I[p≥2](4+N) + I[p≥3](6+2N) + I[p≥4](10+4N) + I[p≥5]16`.

N15 gives S at p0/1/2/3/4/≥5 =5/56/75/111/181/197. H and tip are distinct passes with exact equality:394 calls at p≥5. For one successful adapter audit, excluding original source-role audits, optional signed tail and local artifact work:

`R_adapter=17+12A+4p+2L+T+2S` for p>0. At p0 skip history:135 calls. At p≥5 this is `519+4p+2L+T`.

| Prefix at boundary | State calls H+tip | Adapter calls, excluding source-role gates | Original source-role state passes |
|---|---:|---|---:|
|0|10|135 (history skipped)|0|
|5|394|539+2L+T|0|
|10|394|559+2L+T|2|
|15|394|579+2L+T|4|
|17|394|587+2L+T|4|

At p10 the pinned source bootstrap gate audits H and tip. At p11 it reestablishes the pre-renounce gate at the historical tenth-row K2 boundary; from p12 an additional live final-role pair applies. Each original source scan retains its own block/receipt/state/history work. The table deliberately excludes those **additional**, input-dependent calls; do not confuse adapter count with enclosing `campaignProof` or multiply it by every gate while also counting cached audits.

The enclosing executor also re-proves all6 funding records and retained bootstrap history/signatures, actor/accounting state and authority anchors. It runs predecessor proof before claim, fresh proof after persistence/before private, and repeated per-row sign/send gates; its execution audit cache is keyed by prefix, profile, records, latest and pending identity. Changing prefix/head/pending/tail can invalidate it; the initial predecessor and final proof use the original audit directly. No cross-grant proof lease or guaranteed hit ratio follows. Hence source formulas are not an exact boundary wall-time prediction. Waiting between grants increases L/T without increasing p; reducing operation count alone does not bound proof.

Retained TV1 complete-reconciliation workloads illustrate this independent cost:

| Added unrelated local txs | Calls | Block /receipt reads | Measured local wall s | Serial100ms model s | Serial187.656344ms model s |
|---|---:|---:|---:|---:|---:|
|0|1818|370 /205|4.588|181.8|341.159|
|10|1968|490 /235|5.368|196.8|369.308|
|50|2568|970 /355|5.089|256.8|481.901|

These are TV1 measurements and separate fixed-RTT arithmetic, not new measurements or end-to-end percentiles. The workload mined three blocks per nuisance transaction;15calls/tx confounds block/transaction growth and is not a universal public-chain slope. One sample/nonmonotonic wall establishes no distribution. The1818 calls include source gates and enclosing work; they are not `R_adapter` alone and not a measured p15 grant.

## Decisive bottleneck and smallest review proposal

**The first decisive failure is the envelope itself:** at b3 each proposed five-row grant requires240s just to last dispatch; the retained88s allowance makes328s **before any proof RPC**. No read scheduler or faster fake signing can fix that modeled case while keeping those assumptions. Even b2 leaves only20s for fresh proof beyond the proposed50s HUMAN/private budget; late proof is not constant-size. Funding's late-prefix critical path independently exceeds the available private/HUMAN budget under the retained stress assumptions. Local successful accelerated full-stage execution does not adjudicate either as ready.

**One smallest proposal for TV1/TV2 review now: a test-harness-only receipt clock contract.** Give synthetic receipt waits an owned monotonic clock/timer alongside the existing authority fake clock, while preserving the10ms threshold and dedicated real-timer timeout tests. An on-time fake response must be independent of host CPU scheduling; a controlled11ms elapsed response must still reject. No production clock override, timeout extension, retry, assertion weakening or executor optimization is included. This is justified by the typed waiter-boundary adjudication and is smaller than changing bootstrap proof assurance. Review proposal only; not implemented in this round.

No runtime change can be selected as a feasibility fix from these data: the b3 five-row chain-only contradiction remains even with free reads/signing, and actual segmented/bootstrap private costs are unknown. Ordered max4 bootstrap history windows remain a previously documented design option, **not** the next change requested for approval here and not a cure for that contradiction. First make the synthetic measurement clock trustworthy and obtain the prepared operator-host fake component sample with explicit equivalence limits. The new tool excludes HUMAN/FD3 waiting and uses a non-equivalent scratch persistence surrogate; these remain missing rather than measured by auto-feed. Replace only comparable proposed components, never double count them. Keep the schedule not demonstrated feasible and TIMING_NO_GO; no alternative schedule/provider/TTL is selected and accepted allocation/backup/custody decisions are not reopened.

Calculator regressions cover deadline vs completion, once-only allowances, strict zero residual, all funding/bootstrap boundaries, phase reconciliation, read/send off-by-one, pinned-state/source-gate classification and honest unknown actual bootstrap timings. They do not test source text or run an executor/campaign.
