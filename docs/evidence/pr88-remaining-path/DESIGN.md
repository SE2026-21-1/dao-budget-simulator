# Funding remaining-path admission — design and review contract

Parent actual source7b1e04394afe59a8ae5145e27ef3fe46522493b2, unchanged remote PR88 head at start. TV1 review6238434421 APPROVE names that source; TV2's latest technical approval namesb90853f3. This is a new independent-review delta. TTL480, FUNDING2/2/2, deploymentD e17ef61a8a51518005c38b0808cdc06fe7a68bbf and profile71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a remain fixed. No actual authority or private/operating state is created/read. Bootstrap is outside scope.

## Verified root cause and finite objective

Before this change, the engine admitted the first signature with only remaining>120000ms even when all remaining fresh proof, two send boundaries, the first receipt/K2, next signature and durability could not fit the selected scenario. Raw approval bound deadline floors but no remaining-path assumptions. Correct late refusal/recovery did not prevent knowingly underbudgeted first signatures. Aim: refuse before entering that capability when the **chosen model** cannot fit, then recompute what still remains at subsequent capability boundaries. No optimizer, fresh-proof reuse, network guarantee or automatic successor is introduced.

The previously quoted165/186/210s are **model values, not bounds**. Derivation uses the current-parent actual producer/engine virtual diagnostics in `pr88-runtime-completion/checks/affected-node.txt`: sign1→dispatch1, dispatch1→sign2 excluding68s injected chain/poll, sign2→dispatch2. Dividing by187.656344ms gives source-path dependency waves:

| Original boundary | Sign1→dispatch1 | Dispatch1→sign2 excl chain/poll | Sign2→dispatch2 | Total remaining RPC waves |
|---|---:|---:|---:|---:|
|0→2|112|125|122|359|
|2→4|156|159|156|471|
|4→6|192|205|202|599|

The old pre-prefix-scheduling trace differs (166/176 and222/232 post-sign waves); it is historical, not overwritten. Current prefix re-observation max4 reduces those gates. Current-source deterministic fake scheduler tests must validate every interval and half-gate/write count after implementation; old results alone are not a new-source proof.

RPC359/471/599×187.656344ms +60s inclusion/K2 +8s polling +30s reserve =165.369/186.386/210.406s rounded. Those omit **remaining local signing/durability**, so copying them directly to a threshold would not close the gap.

## Versioned raw approval

- New wire authority `dao-budget-sc10-funding-segment-authority-v4`, maxAge480: required exact deadline object **and** `remainingPathBudget`.
- Budget format `dao-budget-sc10-funding-remaining-path-v1` contains exact selected public model parameters, original from/to prefix and per-operation stages. Signature/approval SHA covers every byte. No runtime flag/environment tuning or defaults.
- Handoff policy `sc10-funding-222-timing-policy-v4` displays exact budgets and floors before ACK; producer, offline verifier, Python controller and engine all reject missing/drifted/version/range mismatches. No policy read after owner approval can silently change the approved raw object.
- Historical authority/profile/journal/history/export/bundle readers preserve old rawV1/V2 TTL300 and V3 TTL480 semantics. No rewrite, rehash, extension or migration; the new helper HEAD may itself conflict with retained bindings and must HOLD rather than adopt history.
- Explicit clean partial-boundary grants1→2/3→4/5→6 remain supported under the original2/2/2 campaign. Their retained-claim proof differs from an active second row: current-source post-sign waves are146/182/228, rather than122/156/202. Fresh suffixes receive those separate stages; all still retain the120s sign floor. This is not a new schedule, auto-resume or resend.

## Ledger: each pending component once

RPC quantum is187657µs, **rounded upward** from retained per-call stress187.656344ms; it is not an end-to-end percentile or network bound. Round the aggregate upward to whole milliseconds. Between transactions only: inclusion+K260000ms, polling8000ms. Final receipt/K2 **after last dispatch is excluded**: existing engine permits factual reconciliation after authority expiry but no new signing/send capability.

Proposed local allowances are **new review assumptions**, not accepted measurements: signing1000ms per remaining transaction; persistence3000ms per pending durable call. Three calls per row after signature admission: signed journal, signed attempt, submission attempt (=9000ms). Four additional calls between row1 dispatch and row2 sign: SUBMITTED journal, CONFIRMED_K2 journal, next AWAITING_SIGNER journal, next pre-sign attempt (=12000ms). Ten pending calls across the full two-row suffix =30000ms persistence, plus2000ms signing. Own fake implementation tests assert actual write counts; no scratch-fsync timing is substituted for production durability.

HUMAN, password/FD3, KDF and loader already occurred at the pre-sign boundary; they consume the original expiry but are **not added again** to its future ledger. The earlier whole-grant20s private/persistence allowance is not silently treated as a bound or reused in addition to this per-write ledger. Full timing estimates must separately add already-elapsed/pre-sign work and any still-unmeasured local path; this packet does not declare a complete measured envelope.

Let n be unsent rows including current, W the remaining scheduled proof waves, S=1000ms, J=9000ms, B=12000ms, I=60000ms, P=8000ms, R=30000ms. Before signing:

`M = ceil(W*187657/1000) + n*(S+J) + (n-1)*(B+I+P) + R`

`requiredRemaining = max(current floor, M, elapsed modeled cost to each future gate + that gate's floor)`; require **strictly greater** remaining from the original expiry. Completion-only admission in historical15dc4305 omitted the future second-sign120s floor. The corrected calculation propagates every future sign/signed/dispatch floor without changing any raw budget parameter, TTL or operation.

| Prefix | First-sign required ms | Second/suffix-sign required ms |
|---|---:|---:|
|0→2|254475|120000|
|2→4|269112|120000|
|4→6|284500|120000|

A late first signature with130s remaining is now rejected before signing, rather than entering a path whose selected remaining budget exceeds130s. This deliberately raises admission; no existing floor is reduced.

## Repeated guards remove reached work, not elapsed guesses

At sign boundary, full current stage remains. At the signed-identity-persisted gate **after** the first proof/estimate gate, current signing, signed journal and signed-attempt writes plus half of current post-sign proof waves are done: remove exactly those; current submission-attempt write remains3000ms. At dispatch **after** submission-attempt durability and its final proof/estimate gate, current signing/persistence/proof are done: remove them; retain only future rows plus their inter-transaction receipt/K2/poll/durability work and the single30s reserve. Each uses max(existing dispatch floor30000ms, recomputed model), strict fresh clock after awaited work. The next sign boundary drops the completed inter-row work and keeps its120s minimum.

Never count the same current proof twice just because another guard runs. A new guard is not a new TTL, extra reserve, cached proof or inference of completion. Signed identity must be persisted before any post-sign refusal is propagated; existing recovery seals only matching durable evidence, otherwise unsealed HOLD.

## Feasibility versus safety

Entry>400s, password>=300s, claim>300s/private>240s/sign>120s/dispatch>30s remain. The retained model has450s at entry and375.017/360.192/343.303s at first sign, above254.475/269.112/284.500s. Arithmetic is conditional, not measured availability; focused virtual execution must also verify each future capability floor.

Availability remains conditional: delays greater than an allowance after admission, signer exceptions, durability ambiguity, provider tails, inclusion/reorg/nonce drift or crash may still yield partial progress/HOLD. Guards reduce knowingly underbudgeted signatures; they cannot prevent every partial-HOLD or guarantee Sepolia completes. No threshold lowering, TTL increase, schedule/provider change or retry is an admissible way to make this green.

## Measurement classification / stopping rule

Measured: retained operator-host known-fake component smoke/calibration and source/runtime hashes, **not rerun**. Current synthetic source-path scheduler/read/write observations verify structural cost and branching, not real-network elapsed distribution. Modeled: RPC quantum/counts, chain/poll assumptions and new local per-sign/per-write allowances. Unknown: actual HUMAN/FD3/full-loader/KDF, production multi-file persistence tails, end-to-end provider/inclusion/reorg behavior. None becomes0 or a bound.

The nine source-structure/selected-cost virtual cases isolate the receipt watchdog's host clock/timer, not the authority clock. Their original-expiry clock still advances with every modeled operation, and all expiry/refusal/canonical/K2 assertions remain. They intentionally do **not** test receipt wall deadlines or certify TTL success. Independent existing real-watchdog tests run separately with no clock mocks; first sanitized structural failures and a controlled diagnostic are retained. No production timeout, authority clock or admission assertion is relaxed.

No real wallet password is needed to validate this code. The remaining owner decision is whether to accept this explicit review-only guarded-execution model and uncertainty/partial-HOLD risk after peer review; if operational-equivalent timing evidence is required, scope known-fake loader and disposable durability on the selected host separately, never use the real signer as a benchmark. Existing tool cannot measure HUMAN/full-loader/actual-store and is not duplicated. Stop this iteration after focused green checks, preserved red regressions, durable inactive candidate validation and automatic CI. No further optimizer/calibration campaign hunts.
