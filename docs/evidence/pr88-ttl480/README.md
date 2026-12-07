# PR88 owner-selected TTL480 policy delta

**TIMING_NO_GO. Synthetic development/review only; no actual authority, wallet/store/RPC, installation/cutover, signing/send/funding/bootstrap/deploy, new branch/campaign, Ready/merge or reviewer contact.** Starting actual remote/head: `d7259097492c2a0bf7f4ccfd71ba43f8363a5451`, branch `feat/sc10-funding-latency-20261206`, PR88 base `feat/sc10-funding-continuation-20261206` /58c179d369c1981b042305ba4b2742408510586f. No applicable AGENTS.md found; checkout initially clean. Latest TV1 formal approval remains F88-only at d2b3d3ae; latest TV2 disposition COMMENTED, not acceptance of this delta. No earlier tooling/scheduler/campaign is rerun to reconstruct a baseline.

Owner dung0611/TV4 explicitly chose target480s for new funding/bootstrap authorities. [Policy/consumer audit](../../sc10-authority-policy.md) defines profile V2/480, case-authority V2, bootstrap-authority V2 and funding-authority V3, with unchanged legacy V1/V2 TTL300 contracts. Raw historical bytes/hash/expiry and accepted inputs remain untouched. Deadline threshold contract is separate: no values, defaults, ratios or margins were enlarged/reduced. New funding V3 may explicitly include the existing strict deadline object; otherwise no operational buffer is inferred.

## Binding conflict, not an implicit migration

Accepted profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d` is V1/300. The producer now refuses that profile for new480 grants before grant preflight. Timing-policy V2 explicitly says target480/bound-profile300 and NO_GO; controller refuses any attempt to make that conflicting V2 policy runnable. The existing accepted map/basis/profile/helper/campaign and external installation descriptor are not repinned, created or modified. No actual source/profile input file is generated.

New profile building defaults to V2, has a new digest and remains planning-only. An explicit V1 builder parameter is retained for historical synthetic reproduction; inherited fork fixtures request it explicitly so old accepted contracts are not silently reinterpreted. Fixed actor/case-stage fences and immutable campaign/history bindings remain. A future operational binding decision cannot be implemented merely by swapping hashes or starting a new campaign to evade fences; it requires separate reviewed disposition not authorized here.

## Reused evidence — measured/model/assumption separated

- **Measured, retained:** original public per-call transport sample; earlier public-fake local KDF/sign/scratch component smoke under `../pr88-overhead-adjudication/`. Not measured again or represented as an operator-host/production-store bound. TV1 architecture/full-stage observations remain attributed to TV1, not this author's experiments.
- **Model:** frozen funding dependency waves652/843/1061 and original observations1497/1709/2017reads to last send from `../pr88-proof-deadlines/comparison.json`. New lifetime validators add no RPC observations or scheduling optimization; this is a re-projection of retained inputs, not a new real-time candidate execution or TTL PASS. b1/b2/b3 sensitivity below keeps12s/block/K2. Mean/p95/proxy scenarios are emitted separately by `timing.mjs`; empirical per-call p95 is not an end-to-end percentile.
- **Assumption:** proposed30s HUMAN +20s private/sign/fsync +30s safety +8s polling =88s, unchanged and counted once. None is an accepted hard upper bound. Inclusion waits are assumptions, not network guarantees.
- **Unknown:** actual operator-host HUMAN/FD3/full loader and production-store persistence; actual segmented bootstrap proof/source/history wall time and unrelated traffic. Scratch fsync is non-equivalent to the store; do not substitute it for claim/journal/attempt/seal costs.

## Funding2/2/2 — retained stress last dispatch, seconds

Last dispatch includes retained engine RPC model plus first-row inclusion/K2; final second-row receipt completion is excluded because it may be observed later without a new sign/send. Columns b1/b2/b3 vary inclusion blocks only. The assumptions/proof populations are the same under300 and480; only lifetime residual changes.

| Boundary | Last send b1/b2/b3 | Last send+88 at b3 | TTL300 residual at b3 | TTL480 residual at b3 |
|---|---|---:|---:|---:|
|0→2|158.352 /170.352 /182.352|270.352|29.648|209.648|
|2→4|194.194 /206.194 /218.194|306.194|-6.194|173.806|
|4→6|235.103 /247.103 /259.103|347.103|-47.103|132.897|

These positive480 residuals are **not a bound or operational PASS**. Fresh proof cost can drift, real inclusion can exceedb3, and the unmeasured allowances may be insufficient. Owner-selected2/2/2 is preserved. No threshold or scale factor is chosen from these residuals.

## Proposed bootstrap5/5/5/2 — chain-only lower accounting, seconds

Every bootstrap boundary has a distinct prefix-dependent proof. No measured segmented trace exists to fill it. `last=(n-1)*(b+2)*12`, `completion=n*(b+2)*12`; completion is not the dispatch deadline. Residual below is480−chainLast−88, available for **all fresh proof**, not a claim that proof fits. b3 is a scenario, not a worst-case guarantee.

| Boundary | Chain last b1/b2/b3 | Chain last+88 b3, excluding proof | Residual proof at300 b3 | Residual proof at480 b3 | Actual boundary/proof |
|---|---|---:|---:|---:|---|
|0→5|144 /192 /240|328|-28|152|unknown|
|5→10|144 /192 /240|328|-28|152|unknown|
|10→15|144 /192 /240|328|-28|152|unknown|
|15→17|36 /48 /60|148|152|332|unknown|

The previous b3 chain+allowance contradiction at300 is removed arithmetically by480, **not replaced by a bootstrap readiness claim**. canonicalHistory still costs2L+T requests for scanned block range L and all transactions T, including unrelated receipts; pinned state/source-role reads remain additional. One adapter pass at prefix0/5/10/15 is135/539/559/579calls before2L+T and further source gates where applicable. Bootstrap must establish its own measured proof path; do not borrow funding's residual or divide TV1 full17-step timing across grants.

## Safety and test mapping

| Changed behavior | Inherited coverage retained | New regression |
|---|---|---|
| Explicit profile/authority policy | profile shape/source/cap validators; legacy case/segment tests | profile V2/480 vs V1/300, format/profile mismatch, exact numeric maxAge, invalid/overlong/short explicit validity |
| Time admission | case/funding/bootstrap expiry and durable-order tests | exact480 expiry, expiry during awaited work/private/persistence; no private/sign/send leakage; post-sign identity/HOLD/no resend |
| Historical/bundle intake | retained history/accounting/claim/seal/receipt consumers | legacy300 no extension/frozen raw bytes;480 funding bundle consumed by both bootstrap paths; reject corrupted policy |
| Public producer/controller | binding drift, NO_GO, F88 PTY/broker/FD tests | V3/480 generation/offline verification; legacy read; pinned300 conflict stops before ACK/grant/private |
|480 timing interpretation | frozen historical arithmetic functions/trace digests | three offline projection tests: residual+180, all boundaries, late final receipt vs last send, unknown proof and unchanged88s |

Historical evidence is immutable. The old cost calculator intentionally checks the exact old live executor hash; it remains runnable at its recorded reviewed HEAD, not relabeled as compatible with changed source. Current focused CI uses the new offline re-projection tests, reusing its pure arithmetic functions and digest-checked retained inputs; it does not weaken its historical assertion or edit old tests/evidence.

Local commands, exit results, source digests, packet manifest and raw logs are recorded after final edits in this folder. Automatic CI associated HEAD and actual push/synthetic merge checkout will be reported separately after push without generating an endless new-head chain. Repeated local/CI invocations are not added as unique populations. No campaign manually rerun.

## Next independent review — draft, not sent

“TV1/TV2 vui lòng review exact HEAD mới của PR88 cho delta TTL480: explicit profile/authority versions, legacy300 immutable verification, awaited-work/exact-expiry admission, bundle consumers và producer/controller conflict gate. Owner chỉ chọn TTL480 cho development/review; deadline margins và binding/cutover chưa được chấp nhận. Funding2/2/2 và proposed bootstrap5/5/5/2 được re-project riêng từ trace cũ, không phải measured TTL PASS. Profile accepted vẫn300; không migrate hash/helper/campaign hoặc reset fence. TIMING_NO_GO giữ nguyên. Không mở lại F88/custody/numerical/PR nền và không có real wallet/authority/installation/spending permission.”
