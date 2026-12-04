# Draft only — DO NOT POST without owner permission

Proposed disposition: **REQUEST_CHANGES** for exact PR80 HEAD `624d652c9c88d2e9d1079ae354c93d60d14b9ba7` (base `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`). Scoped independent TV1 security review only; excludes TV2 arithmetic and historical acceptance.

## Blocking inline comment — F80-TV1-01 / P2

File: `scripts/fund_sepolia_native.mjs`  
Suggested comment range: lines229–230 (RIGHT)

The final gate never reobserves receipts from this execution session. After a previously confirmed transaction is reorganized and the same approved envelopes are re-included in nonce order, actor balances/nonces and the original anchor can remain unchanged, so this gate still permits `FUNDED_K2` using stale receipt blocks.

Independent production-module probe: after sixth receipt persistence, reinclude all six same signed transaction hashes in block199, head200, keeping original anchor50 and exact actor state. The function returns `FUNDED_K2` and old receipt hashes despite only one current descendant. This is visible before the final public gate, not an unavoidable reorg after the final observation and not a claim K2 is consensus finality.

Please reobserve all current-session signed transaction identities, canonical receipt/block/index membership and K2 before the final success marker; fail-stop/reconcile on change without resend. Existing inherited remainder prefix verification does not cover transactions newly confirmed in the current session. Preserve the unchanged receipt/security policy and add an ordered-reinclusion-before-final-gate regression.

## Verification and limitations

- Independent exact-head local producer suite:172PASS/0FAIL/0SKIP, exit0.
- Supplemental actual production-module checks: journal/TTL28, secret/envelope59, canonical/remainder33; all final commands exit0. Defect probes intentionally assert actual unsafe behavior; green harness is not acceptance. Raw initial harness errors retained and corrected without production changes.
- All independent execution guarded by inherited kernel socket denial; disposable synthetic accounts only, no live RPC/real wallet/broadcast.
- Reported GitHub runs verified from actual logs. SC10 ran both native files,172PASS; actual checkout is PR synthetic merge `c0d08ce...`, tree identical to exact head. TV4 and Foundry fallback did not run native tests. No exact-head GitHub checkout proof among these runs; native CI has no global parent/child network guard.
- A PASS; B PASS; C PASS (process-level); D FAIL; E PARTIAL (deadline-sample/dispatch suspension gap); F PASS (fresh human authority/complete export assumed).

Evidence: accompanying `REPORT.md`, `FINDINGS.md`, `COVERAGE.md`, `FAULTS.md`, raw logs/scripts, CI evidence and SHA256SUMS. Keep PR Draft and Issue20 OPEN. This review draft supplies no funding/deployment authority and has not been submitted.
