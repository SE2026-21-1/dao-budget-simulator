# Commands, actual outcomes and limits

Starting remote/head d7259097492c2a0bf7f4ccfd71ba43f8363a5451. Pinned Node24.15.0, Python3 isolated mode. No baseline/campaign rerun, real RPC, wallet/store/authority access or installation. Exact source bytes are bound by SOURCE.SHA256SUMS. New source behavior is versioned TTL480 only; no executor read scheduler/timer policy was optimized.

## Initial local invocation

```sh
node --test --test-concurrency=1 \
 tests/sc10-authority-ttl480.test.mjs tests/sc10-case-profile.test.mjs \
 tests/sc10-case-execution.test.mjs tests/sc10-bootstrap-continuation.test.mjs \
 tests/sc10-funding-continuation.test.mjs tests/sc10-deadline-admission.test.mjs \
 tests/sc10-prefix-proof-scheduling.test.mjs tests/sc10-funding-read-latency.test.mjs \
 tests/sc10-latency-measurement.test.mjs tests/sc10-case-signers.test.mjs \
 tests/sc10-funding-continuation-ledger.test.mjs tests/sc10-bootstrap-continuation-ledger.test.mjs \
 handoff/sc10-funding-222/dao-sc10-funding-222-public.test.mjs \
 docs/evidence/pr88-ttl480/timing.test.mjs
```

**Exit1:298PASS/1FAIL of299,0skip/cancel.** `node-focused-first.txt` is immutable evidence of that invocation. New TTL480 cases, all three offline timing tests, public producer/versioned verification, profile versions, old/new bundle prerequisites, private/sign/dispatch expiry and signed-identity/HOLD tests PASS. The single failure is the previously retained legacy case `successful synthetic funding retains fee, per-identity receipt and private/durable ordering around independent groups`, sanitized CASE_OPERATION_FAILED/CONFIRMING. This same exact case already failed before this delta (`../pr88-proof-deadlines/failed-focused-repeat.txt`). It remains an unresolved local reproducibility limitation, **not relabeled as a new-delta full PASS**.

We did not rerun this file or the combined suite until green, enlarge its10ms receipt timeout, weaken assertions, suppress the failure or introduce the previously proposed synthetic clock contract. Serialized test files avoid intentional concurrent session test jobs; they do not guarantee host scheduling or eliminate the old failure. New actual-expiry regression clocks are controlled; receipt helper's real performance clock remains distinct.

## Typed diagnostic, not a replacement PASS

Reused the unchanged diagnostic-only `../pr88-overhead-adjudication/adjudicate.mjs` export `adjudicateCase('ordering',mode)` once in each mode under `node --experimental-vm-modules --input-type=module`. It links unchanged current module source bytes and wraps the waiter boundary, not production code or a runtime override.

**Exit0:** observed diagnostic case PASS; controlled25ms awaited fake response produces typed RECEIPT_TIMEOUT with unchanged timeoutMs10 (elapsed8.923ms, reflecting real timer scheduling), then CASE_OPERATION_FAILED/CONFIRMING. All started fake responses drain. Raw `ordering-diagnostic.json` and experimental VM warning text are retained. This reproduces the error class on the new source, but **does not retrospectively prove the precise cause of the original sanitized failure**. The observed diagnostic PASS does not erase the failing suite result or establish no flakiness. These diagnostic cases are not added to unique regression counts.

## Independent remaining checks and legitimate assertion update

```sh
node docs/evidence/pr88-ttl480/timing.mjs
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py
```

- Offline timing calculator **exit0**, retained digests checked, no engine/campaign executed; output `timing.json`.
- HUMAN/PTY/broker/controller **exit0,54PASS** in `human-first.txt`. Includes existing F88 fake partial-input sentinel/timeout/keepalive/injected interruption, FD ownership, cleanup-failure and no-secret-output tests; no physical terminal-signal or real wallet claim is added.
- Installation first **exit1,14/15PASS** in `installation-first.txt`: old test pinned the exact mutable V1 timing-policy digest even though this request explicitly changes/versioned that policy. Cause is directly visible in its assertion, not transient. Replaced that digest pin with semantic V2/target480/bound300/NO_GO/null-floors/no-execution/no-bootstrap assertions; did **not** repin a new digest or change installation trust checks. Then that directly affected test file **exit0,15PASS**, `installation-after.txt`. This is a code/assertion fix and one scoped verification, not retrying unchanged tests until green. Both outcomes retained; populations overlap.

`static-first.txt`: all changed MJS modules/tests and inherited fork helper parse successfully, shell launcher bash-n PASS, Python controller/test AST parse PASS, workflow YAML parse PASS, side-effect-free three CLI --help commands exit0 and disclose new-vs-legacy semantics, target480/bound300 NO_GO/null-floor checks PASS, git diff --check PASS. Final integrity includes the changed installation test AST, packet SHA256SUMS, current source manifest and immutable historical-evidence manifests. Historical SOURCE.SHA256SUMS intentionally describe old checkout bytes, not a claim that changed current source still matches them.

No actual fake-overhead calibration/smoke was rerun locally; existing tool is unchanged. Automatic focused CI still runs its retained safety checks; that is not a new operator-host measurement or a source-equivalence bound. CI result/event/associated HEAD/actual checkout is reported after push separately; a successful CI cannot cancel the initial local failure or establish actual network timing.

## Disposition

New version/time/bundle/controller behavior has passing focused regressions, with **one retained pre-existing local ordering failure still unattributed individually**. TTL480 removes the old chain-only arithmetic contradiction under the stated assumptions, not bootstrap proof/host/timing risk. Accepted profile remains300 and unchanged; no binding/campaign migration or cutover was performed. Deadline margins remain separate and unselected. **TIMING_NO_GO remains.** Independent TV1/TV2 review, operational profile/helper/campaign disposition and actual timing/overhead evidence are still required.
