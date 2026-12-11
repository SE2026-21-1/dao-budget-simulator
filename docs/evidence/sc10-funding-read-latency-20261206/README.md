# Funding read latency + HUMAN wiring — candidate, NO_GO

## Source and authority

Stacked on unchanged PR87 exact `58c179d369c1981b042305ba4b2742408510586f` (TV1/TV2 APPROVED there). Runtime commit `ecc1f7397c89fd2b1fadf51020c32e1d0bb4a06c`; wrapper/CI commit `3e58e8e9f53f810ad68f9c45b09630eeab5af9d2`; probe/fixture correction `ba54eedac6e5095d3916e293b1173c32ce5a5733`. The final fixture-only correction converts its disposable Path object to the production API's required string. It changes no runtime/helper/profile/measurement code. Old accepted reviews do not cover this new delta.

Case `sc10-new-20261205t083534z`, deployment `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, map `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`, profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d`, basis `a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e` unchanged. Owner-selected2/2/2 and accepted numerical allocation/reserve/incoming accounting are retained, not re-requested. No actual authority, wallet/private ledger/config/password, signing/submission/funding/bootstrap/deploy, installed-helper change or merge.

## Minimal design

`sc10_independent_reads.mjs` runs at most4 singleton reads across **disjoint addresses**, preserving original method/latest→pending order per address (case aliases grouped). It owns/freeze-copies all descriptors before the first asynchronous dispatch, permits only code/nonce/balance at latest/pending, preserves output indices, stops queued work on error and drains every started read before rejecting. No retries, batch fallback, stale cache or runtime tuning flag.

Only FUNDING actor/collision observations use it. Each full proof still performs the distinct30/54/30/54/30 observation passes:200 logical requests including chain/genesis. Every actor, canonical quantity, nonce, balance, code, creation collision and reserve assertion remains. ROLES output order is unchanged. BOOTSTRAP actor reads, all chain/fee/admission/private/durability/sign/send gates and every per-receipt tx→receipt→canonical membership→receipt re-observation/K2 sequence retain serial ordering. Ten reviewed source modules are byte-identical to e17; the public probe checks them before networking.

## Bounded transport probe, not a benchmark guarantee

Same fixed PublicNode endpoint/profile;22HTTP/28logical readonly requests. Two4-read samples per mode:

|Transport|Sample1 ms|Sample2 ms|
|---|---:|---:|
|Serial singleton|793.94|578.31|
|Singleton concurrency4|269.72|143.99|
|JSON-RPC batch4|142.44|144.46|

Warm/order bias and tiny sample; no confidence bound. Batch is not selected: it adds response-correlation/partial-error surface and does not guarantee ordered same-address observations. Production uses unchanged singleton request-ID validation/15s timeout. Reordered completion of separate singleton requests is supported; arrays representing reordered/missing/duplicate batch replies are rejected, not silently mapped or retried.

## Actual public prefix0 probe

`public-prefix0-measurement.json`: source `ba54eed...`, completed **2026-12-06T12:48:37.196Z**, same PublicNode Sepolia11155111. H**12282349**, hash `0x91c7c2578915c989f5a317a0608795764ed7c6b6b406cf190a4a4397b40d40b1`, two observed descendants at start and unchanged canonical recheck after measurement. **200 logical proof reads, max4 outstanding,11.134860s**, plus3 separately labeled metadata reads. Retained serial baseline22.12/20.65s is reused, not rerun; these snapshots are not a controlled simultaneous A/B comparison.

The store is explicitly assumed-empty **memory only**, with claim prohibited. PREFIX_K2_REVIEWABLE is not proof of actual production-ledger emptiness or execution readiness. Provider-local pending is not global mempool evidence. Future prefix2/4 history has not occurred and is not publicly measured.

An earlier flat-read experimental sample7.894463s is retained with its source snapshots outside the checkout. It is **not this final per-address-ordered implementation**, and is not used to claim final speed. No old evidence is overwritten.

## Complete actual-source synthetic critical paths

`critical-path-summary.json` contains54 baseline/candidate × prefix0/2/4 × latency × first-row36/48/60s scenarios. Histories, intents, signatures, journals and seals are produced by the actual engine with known-fake in-memory actors, not fabricated legacy journals. Two full prefix4 traces are committed; full raw matrix SHA/file location is in the summary and retained in the new local public evidence directory. Real CPU wall time is separate. First-row K2 is an injected response delay, **not mined inclusion, polling or real-time Sepolia acceptance**. Send-response latency is assumed equal to the modeled RPC latency, not independently measured.

Total modeled last-dispatch horizon includes unchanged proposed/unmeasured30s HUMAN review/local selection +20s unlock/sign/fsync +30s margin +8s polling. At first-row inclusion+K2=60s:

|Original segment|Baseline106.48ms model, s|Candidate106.48ms model, s|Candidate187.66ms-per-call stress, s|Candidate143.99ms proxy scenario, s|
|---|---:|---:|---:|---:|
|0→2|307.51|217.42|270.35|241.88|
|2→4|330.08|245.75|320.27|280.18|
|4→6|362.88|278.54|378.07|324.53|

The187.66ms stress is not a percentile of end-to-end duration;143.99ms is a warm4-read probe wall-time used as a scenario assumption, not a measured per-request distribution. Full traces count1499/1711/2019 RPC dispatches including two fake sends; readonly counts1497/1709/2017 agree with the old model. Last-send response is excluded from its dispatch horizon; first-send response is included. Where the real fake-clock run expires, a separately labeled frozen-clock **counterfactual** estimates a hypothetical horizon; it does not prove TTL correctness or permit an expired send.

**NO_GO remains:** prefix2/4 exceed300s under stress; prefix4 also exceeds at the warm proxy assumption. Serial per-receipt re-proofs on the growing prefix remain a material critical-path cost and are intentionally not cached/removed. HUMAN/private/fsync bounds are unmeasured, inclusion variable, new wiring/scheduling unreviewed. No allowance, TTL/K2/cap or guard was lowered. A better mean is not sufficient to flip policy. There is no extra30s per-send hook in the reviewed engine; wrapper entry/password floors must not be described as one.

## Verification and retained failures

Node24.15.0/ethers6.17.0, Python3.12 on the same Linux machine. No full contract/frontend/accepted deployment campaign manually rerun.

|Command/population|Source/result|Raw output|
|---|---|---|
|Syntax: bash -n launcher; node --check engine/pool/probe/public/core|3e58e8e, exit0|Observed command result|
|node --test new pool/address/gate/model/public tests + five directly affected adapter/continuation unit files|3e58e8e,206PASS/0FAIL/0SKIP, exit0,97.886s|node-focused-source-3e58e8e.txt|
|python3 -I -B -W error::ResourceWarning HUMAN PTY/FD/controller fixtures|3e58e8e,39PASS, exit0|python-human-source-3e58e8e.txt|
|Corrected node measurement regressions|ba54eed,3PASS, exit0|measurement-tests-ba54eed.txt|
|Final installation fixtures|Final committed fixture bytes,15PASS, exit0|installation-tests-final.txt|
|Full54-scenario synthetic model and one final public probe|ba54eed, both exit0|model-command-ba54eed.txt / public-command-ba54eed.txt|

Do not add repeated populations. The206 run is not relabeled as a final-head GitHub CI result. Failed initial installation diagnostics (read-only fake executable, repository-mode-sensitive policy fixture; then Path-versus-string fixture) and failed probe-driver diagnostics (baseline lacking the new module; missing metadataRpc) remain committed as FAIL, not silently rewritten. Fixes change the probe/owned fixture only, not production permissions/assertions/timeouts or funding guards. Later CI must identify associated head/event and actual checkout, including synthetic merges.

## Review mapping and next gates

|Delta|Evidence requested|Reviewer|
|---|---|---|
|Cross-address concurrency, same-address ordering, stop/drain/no-retry, failed fresh/post-persist gates|Pool/address-order/gate fixtures; malformed singleton/batch-shaped replies, canonical/state/anchor drift, awaited expiry; zero private/sign/send before failed private gate|TV1 boundary + TV2 observation/validation|
|New installation/controller/FD/public-producer wiring|[Versioned packet](../../../handoff/sc10-funding-222/README.md), exact SHA256SUMS manifest digest **c40bcf3f819d14a61f48cea90c74c766d352674b26c37df2467ff15a444ee608**,39PTY/FD +15installation fixtures and public producer tests|TV1 secret/private/authority; TV2 bindings/schema|
|Critical path/current-state and synthetic future-prefix distinction|Raw readonly observations +54-case summary/full traces + failed diagnostics|TV2 timing/provenance, TV1 HOLD boundary|

No repeat PR87/numerical/allocation/backup/custody review requested. Keep defaultNO_GO and unchanged installed helper while peers review this new delta. Next independent work may evaluate a bounded reduction of remaining *independent* reads only; no dropping receipt re-observations, budget/fence reset or new authority. A genuinely feasible reviewed timing proposal, owner timing/HOLD decision and separate fresh exact per-segment authority remain required. Bootstrap has its own acknowledgement/authority and is not started by completed funding.
