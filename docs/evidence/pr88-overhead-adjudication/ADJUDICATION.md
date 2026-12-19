# Local failure adjudication — scoped, no executor changes

Starting and tested helper HEAD: `ad032abdee763c5d3b2e8b92ca8f5c636a2bf8b1`, PR88 existing branch. Historical diagnostics under `../pr88-proof-deadlines/` remain byte-for-byte unchanged. TIMING_NO_GO remains; no actual wallet, private store, authority, public RPC or campaign is used.

## Findings and disposition

| Retained invocation | Direct evidence | Disposition now |
|---|---|---|
| `failed-focused-first.txt` | model case returned CASE_OPERATION_FAILED in CONFIRMING; rest120/121 passed | Original precise cause unavailable after sanitization. Same exact case passes under diagnostic linking; controlled10ms receipt timeout reproduces same engine phase/code. Class is reproduced, original individual event remains unattributed. |
| `failed-focused-repeat.txt` | adapted ordering case failed CASE_OPERATION_FAILED/CONFIRMING; rest120/121 passed | Same adjudication. This occurred without other session test jobs, so parallel jobs are not a necessary cause. |
| `failed-bootstrap-first.txt` | inherited prerequisite setup failed legacy executeCaseStage FUNDING/CONFIRMING;14/15 passed | Same exact inherited case passes under diagnostic linking; controlled receipt timeout reproduces same phase/code in unchanged legacy engine. Not evidence of bootstrap scheduling drift. |
| `interrupted-callers-first.txt` | external60s command stop before file completion | Incomplete run, never suite PASS. Do not classify it as production authority expiry or receipt timeout. |

**Adjudicated class, not retrospectively proven instance cause:** the fake fixtures use a real10ms receipt deadline. The discrete-event authority clock and mocked Date.now in some tests do not control receipt.mjs performance.now, timer scheduling or host event-loop pauses. Even an immediately available fake receipt can be rejected after an awaited response when that real deadline has elapsed. No production timeout or assertion is raised/weakened here.

The unchanged receipt code has two distinct timeout paths: Promise.race's timer while waiting and the monotonic deadline recheck after receiving. Original engine safe(error) converts these non-CaseError causes to CASE_OPERATION_FAILED; original logs do not preserve the typed cause. New controlled evidence cannot recover that lost information or establish a host pause/CPU distribution. CI PASS and isolated PASS do not erase original failures or prove flakiness eliminated.

## Narrow diagnostic method

`adjudicate.mjs` links original source bytes using Node's **experimental VM module API**, not rewritten source. Only diagnostic module imports for node:test registration and the receipt.mjs export boundary are wrapped. The real waitForReceipt, real assertion code and exact target test callbacks execute unchanged. Production executor, receipt, governance, fixtures and test files are never edited. Source SHA256 before/after is checked and retained.

Each of the exact three tests is invoked once normally and once with a controlled25ms awaited **fake** receipt response. The wrapper captures only allowlisted typed waiter error code, timeoutMs and monotonic elapsed time before rethrowing to the unchanged engine. No secret, error payload, hash, address, raw signed bytes or RPC params are emitted. All already-started fake responses are drained even when the waiter times out. The diagnostic reuses fake engine/tests only; it never calls controller main, actual source store or a network transport.

Command (Node24.15.0; exit0):

```sh
node --experimental-vm-modules docs/evidence/pr88-overhead-adjudication/adjudicate.mjs --output /tmp/pr88-adjudication-first.json
```

`adjudication.json` and `adjudication-command.txt` retain observed output. Normal cases:3 PASS, no waiter error. Controlled cases:3 expected RECEIPT_TIMEOUT with unchanged10ms option, followed by CASE_OPERATION_FAILED in CONFIRMING; fake responses drained. This is6 diagnostic invocations of3 overlapping existing cases, **not6 new independent regression cases or a repeated full campaign**. The printed elapsed may be slightly below10ms because receipt deadline was created before/inside the call and Node timers round scheduling; it is not a bound measurement or evidence of a changed timeout.

VM linking is an analysis seam, not production configuration or proof of exact uninstrumented timing. Its overhead can affect wall-clock behavior; use it to identify typed failure routes, not benchmark executor latency. The script is not added to production or automatic campaign workflow.

## Smallest next review delta

Do **not** optimize executor or extend10ms until tests pass. Propose a separate **test-harness-only clock contract**: synthetic fixtures own receipt monotonic time/timers as well as authority time, while dedicated real-timer receipt tests continue to assert timeout/hung-response behavior. Keep timeout10ms/assertions unchanged; assert a controlled elapsed11ms still fails and an on-time fake response succeeds independent of host CPU jitter. No production clock override, retry, authority backdating or new CLI flag. This proposal requires TV1/TV2 review before implementation; the current round adds diagnostic evidence/tooling only.

An alternative of adding sanitized production waiter error codes would improve future diagnosis but expands a public failure-evidence contract and does not itself make fixtures deterministic. It is not silently included here. No evidence justifies altering provider, schedule, TTL, K2 or proof assurance to fix these local test transients.
