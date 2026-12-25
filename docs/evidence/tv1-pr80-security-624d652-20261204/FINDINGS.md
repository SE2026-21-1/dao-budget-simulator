# F80-TV1-01 — final batch success trusts stale session K2 receipts

- Severity: **P2**, blocking scoped security acceptance; recommend **REQUEST_CHANGES**.
- Exact source: `scripts/fund_sepolia_native.mjs:224-231`, especially final `await gate(...)` at 229 followed by `manifest.status = 'FUNDED_K2'` at 230. `gate` at 104-139 rechecks source anchor, chain, actor code/nonces/balances/caps/TTL; it does not reobserve receipts generated in the current session. For a remainder it rechecks only the inherited `context.packet.canonicalPrefix`, not newly confirmed suffix records.
- Violated invariant: the final public-state check must not declare the current batch `FUNDED_K2` using receipts whose canonical block/membership/depth changed before that check. K2 means two descendants, not consensus finality.

## Preconditions / trust assumptions

An honest provider exposes a chain reorganization after a transaction's successful K2 observation and before the batch's final gate. The same approved signed envelopes are re-included in nonce order on the new canonical branch, preserving recipient balances and sender nonce. Original packet anchor remains canonical, TTL remains valid. No malicious key holder, approval change, private-file race or provider forgery is required. Reorgs deeper than K2 are possible; no consensus-finality guarantee is assumed.

## Minimal independent reproduction

`journal-ttl.test.mjs`, subtest `previous K2 prefix re-included near head is not revalidated by new batch final gate (defect reproduction)`, uses actual `fundSepoliaNative` and locally generated disposable wallets. After the sixth `CONFIRMED_K2` persistence, controlled provider state removes the old six receipt blocks and re-includes the same six transaction hashes, in nonce order, in block199. Head200 has only **one** descendant of block199. Account balances/nonces are unchanged; source anchor50 remains canonical. Every subsequent provider answer reflects that new branch.

Command:

```sh
export PATH=/tmp/pr80-runtime/node-v24.15.0-linux-x64/bin:$PATH
python3 /tmp/pr80-tv1-evidence/offline.py node --test --test-reporter=tap \
  /tmp/pr80-tv1-evidence/journal-ttl.test.mjs
```

Expected: final reconciliation detects moved receipts / lost K2 and fail-stops or observes them again under unchanged K2 policy before reporting success. No resend.

Actual: returns `FUNDED_K2`, six sends, and the old stored receipt block hashes while live canonical receipts have one descendant. Final raw evidence: `raw/journal-ttl.tap`, subtest19, exit0 because the independent probe asserts the observed defect. This is an orchestration defect despite producer suite172PASS. Initial malformed fixture is expressly excluded (`FAULTS.md`).

## Impact

False current canonical confirmation and stale forensic receipt coordinates can mislead the human handoff into treating a reorganized batch as ready. No demonstrated wrong recipient, private-key disclosure, duplicate canonical funding or automatic deployment. Runbooks still demand separate deployment authority, which limits immediate impact. The source does not expose a transaction hash to the wrong signer; the defect is the batch security verdict.

## Minimal remediation

In the new funding orchestration, reobserve **all current-session signed identities** and their receipt status/hash/block/index/canonical membership/K2 before the final success marker; handle changes by fail-stop/read-only reconciliation, not resend or authorization refresh. Include inherited prefix evidence as already required for remainder. Reuse existing strict verification interfaces; do not weaken unchanged receipt/security modules. Add a regression exercising ordered reinclusion before final gate. Refresh affected receipt coordinates only after successful verification, or stop and preserve old evidence as historical.

This does not demand impossible protection from a reorg occurring after the final observation. The reproduced change precedes the final public gate and is visible to a receipt reread that this orchestration omits.

## Non-findings / explicit limitations

- Deadline sample-to-dispatch gap under scheduler/process suspension: independently observed; strict wall-clock arrival/inclusion cannot be guaranteed by client checks. Final callback checks expiry after fsync and immediately before returning to submit; no extra signing occurs after detected expiry. Document authorization semantics and stop/reconcile if suspended. Not an independently demonstrated remote escalation or a separate blocking finding.
- CLI authorization reference/attestation strings are trusted-human assertions, not an authenticated remote approval service. Raw SHA establishes identity only. Direct dependency-injected signing API callers supply their own authority; the human CLI is the production keystore boundary.
- Private path traversal lacks openat2-style directory-fd pinning. Owned0700 parent plus owned/non-writable ancestor policy excludes other-UID substitution; malicious same UID/root can already read process/key material and are outside the trusted-host model. No actual cross-UID path exploit demonstrated.
- New journals are exclusive per pathname, not a cross-journal global signer lock. Distinct simultaneous commands violate owner exclusive-use attestation; not supported safe concurrency.
- Human sanitized journal export cannot cryptographically prove its own completeness; a checksum does not certify omitted local signing history. Never edit uncertain records out, treat unknown/pending as blocked, and retain the private original. Reviewed chain nonce/balance checks and canonical identities do not turn a knowingly truncated export into authority.
