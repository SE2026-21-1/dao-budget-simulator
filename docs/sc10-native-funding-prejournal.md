# SC10 candidate — bounded fees and pre-journal disposition

## Boundary

Separate candidate based on `e844f8a644019f6182d7a3b3fca3382aa8155272`, NOT independently approved or installed for operation. Operating checkout/HUMAN wrapper/guard, old packet/authority and sealed evidence are untouched. Deployment preparation source stays **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**; ten accepted remote modules remain unchanged.

Six values/order/nonces0..5, gas248870/estimate207391/+20%, ceiling500000000wei/gas, gross2785363000000000wei, preserved35854554500000000wei, TTL300s and K2 are unchanged. No new RPC refresh, wallet access, signing, funding, deployment, merge or release authority is granted.

## Fee proposal and tradeoff

At each pre-sign gate, using BigInt:

`floor = ceil(pendingBaseFee * 9 / 8)`

`selectedLegacyPrice = max(positive eth_gasPrice quote, floor)`

Reject selected price above500000000wei/gas, without clipping the12.5% buffer or retrying. This is **fee** headroom, separate from unchanged20% **gas-limit** headroom.

|Quote|Pending baseFee|Selected wei/gas|Result|
|---:|---:|---:|---|
|407570|439157|494052|Within cap|
|483004|521354|586524|Within cap|
|1|9|11|Integer ceiling|
|1|444444444|500000000|Cap boundary|
|1|444444445|500000001|Reject, no clipping|

These are arithmetic examples, not fresh RPC measurements. Price can exceed quote-only behavior, consuming more of the same cap-based reserve. Required headroom may reject even when baseFee alone fits the cap. Owner/TV2 must accept this economic tradeoff.

The unsigned envelope freezes one price. After signing, no gate replaces/reprices/resends it; later pending baseFee above that fixed price fails closed. Gates still enforce candidate fee feasibility, so conservative cap rejection can occur after signing too. No inclusion guarantee, promised number of blocks, atomic quote/header snapshot or TTL sample-to-dispatch guarantee is established. Each gate adds one pending-header read:21extra sequential reads on an uninterrupted original-six session. Historical timing figures are not candidate benchmarks.

## Sanitized producer failure evidence

`fundSepoliaNative` attaches a frozen failureEvidence object to errors; the CLI includes it in sanitized FAIL_STOP JSON. The CLI passes its verified toolkit SHA via optional API executionHelperSha. Missing/invalid API SHA becomes null, never an invented reviewed identity.

Fields: format `dao-budget-sepolia-native-funding-failure-v1`; executionHelperSha, deploymentSource, raw packet/accounts SHA256, phase, errorCode; journalReservationAttempted/signerLoadAttempted/signAttempted/submitAttempted. Booleans become true **before** invoking the capability, even if reservation throws before creating a file. No private path/password/key/raw signed bytes/provider error text is included.

Only INITIAL_GATE/INITIAL_ESTIMATE with all four flags strictly false supports initial pre-journal consistency. Later phases or any true/unknown flag remain BLOCKED, regardless of nonce0 or absent file. Metadata is a producer claim, not cryptographic no-sign/no-send proof or an execution journal. Trusted host/authentic complete export remain assumptions.

For future separately authorized executions, preserve the actual CLI error JSON as public failure evidence. Never reconstruct favorable metadata after the event, strip ambiguity, create transactions:[], or turn a missing file into a journal. The historical e844 helper did not emit these fields.

## Public disposition: no execution transition

`scripts/dispose_sepolia_prejournal.mjs` provides a pure injected assessor, pinned read-only CLI and exclusive append-only writer. It never reads a private journal/keystore, invokes a signer/send, creates a funding/remainder packet, or clears a guard.

### Owner acknowledgment

|Field|Required value/content|
|---|---|
|format|dao-budget-sepolia-prejournal-owner-ack-v1|
|owner|dung0611|
|deploymentSource|Exact e17ef61a8a51518005c38b0808cdc06fe7a68bbf|
|executionHelperSha|Actual failure producer40lowercase-hex SHA, not the reader/tool revision|
|hashes|Exactly packet/accounts/attempt/authority/failure/evidence: six rawSHA256 strings|
|attestations|Exactly exclusiveUse/correctOutputAndNoDeletion/noOtherSigningOrSubmission/completeFailureEvidence/authorityScopeVerified|
|Each attestation|PENDING or CONFIRMED_BY_OWNER; only actual owner confirmation qualifies|
|validity|Canonical UTC createdAt/expiresAt, exact300s span, maxAgeSeconds300|
|scope|READ_ONLY_DISPOSITION_NO_SPENDING_AUTHORITY|

Correct-output/no-deletion means the human inspected the correct declared output and did not remove/rename artifacts. Complete-failure-evidence means authentic available producer bytes, not a favorable edited subset. Do not disclose private paths/contents in the acknowledgment. None of these statements substitutes for missing phase evidence or live state. Explicit approve-owner-ack-sha256 binds its bytes; a checksum is identity, not spending authority.

All six public inputs must match acknowledgment hashes. Attempt schema, recordedAt/original deadline, packet/map/source/owner/chain and human authority metadata **plus all six recipient/value/nonce/gas rows** must agree. Duplicate/conflicting fields/rows fail closed. Two published cap-text forms are supported without changing either historical file. Unknown formats are not normalized into approval.

The original funding packet may be expired: historical evidence only. A separate fresh300s **read-only acknowledgment** is checked before/after observations; it does not create/extend a funding window.

### Observations and output

After qualifying phase/owner evidence, verify Sepolia chain/genesis, original anchor, fresh confirmedH=head-2/hash; all9actors atH/latest/pending with original balances, nonce0 and empty code; conditional CREATE6..10 with zero nonce/balance/empty code. Reobserve confirmed hash and acknowledgment expiry. Unknown/RPC errors, pending/drift/reorg, wrong chain/genesis, occupied CREATE or expiry fail closed. Pending is provider-local and the snapshot is not atomic/consensus finality.

- **BLOCKED:** identity-bound case lacks adequate owner/phase/state evidence. Invalid identities are refused before append. Unknown spending is not defaulted to0.
- **REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED:** claims/attestations and observations are consistent, not independent proof or a retry permit.

Both preserve guardDisposition=PRESERVE_BLOCKED, canRetry/canSign/canSend/fundingAuthorityGranted=false, original cap/reserve and old validity. No actionable suffix/new authority exists. The old e844 event without phase telemetry can receive a truthful BLOCKED linkage, not automatically pass. Do not label new candidate telemetry as historical evidence.

### Append-only record chain

A separate ledger outside all input directories starts000001.json, binds the exact attempt hash, then binds each previous raw record hash in the next exclusive sequence slot. Six evidence bindings/helper/source/old validity/caps remain constant; a fresh owner acknowledgment can support another read-only observation but not a new case or budget. No HEAD/guard/input rewrite. Symlinked directories/entries, gaps, partial JSON, broken predecessors or occupied slots block append; preserve partial output, never repair/retry automatically. Fsync is process-level assurance, not absolute power-loss durability. Same-UID/root trust remains; hashes are not producer authentication.

Future HUMAN read-only command, **NOT RUN here**, after applicable scope/review: every variable denotes a public file, never a private journal. NEW_LEDGER must be outside accounts/run/evidence input directories.

```bash
node --use-env-proxy scripts/dispose_sepolia_prejournal.mjs \
  --packet "$ORIGINAL_PACKET" --accounts "$PUBLIC_ACCOUNTS" \
  --attempt "$ORIGINAL_ATTEMPT_JSON" --authority "$ORIGINAL_PUBLIC_AUTHORITY" \
  --failure "$ACTUAL_PUBLIC_FAILURE_BYTES" --evidence "$REVIEWED_PUBLIC_EVIDENCE" \
  --owner-ack "$PUBLIC_OWNER_ACK" --approve-owner-ack-sha256 "$APPROVED_OWNER_ACK_SHA256" \
  --ledger "$NEW_LEDGER"
```

CLI pins Node24.15.0, PublicNode and real public-map rawSHA; no RPC transport override. Reviewable exit0 is not spending acceptance; BLOCKED/error exit2. Existing journal reconciler stays strict: no fake journal to force its k0 path.

## Prepared re-review text — NOT SENT

**TV1:** review ONLY candidate delta from e844: fee-floor selection and immutable post-sign identity; stage flags set before capabilities; sanitized CLI metadata; unknown/after-reservation/signing/submission proof stays blocked; append-only public record and no-authority boundary; filesystem/host limitations. No accepted deployment campaign or original F80 remediation reacceptance requested.

**TV2:** review12.5% ceil arithmetic/cap boundary and fee-versus-gas headroom; exact packet/map/helper/authority/attempt/failure/evidence/owner-ack bindings; actor/CREATE checks; original gross/reserve invariance; expired evidence versus fresh read-only acknowledgment; records never become retry/spending authority or reset budgets.

**Owner:** decide whether price headroom/higher spending within existing caps and earlier cap failures are acceptable. Confirm actual evidence/attestation scope. Separately decide with peers how to close the historical insufficient-telemetry case. This implementation intentionally has NO guard-clear/new-spending transition. Any new packet/grant/operating-wrapper change is a separate explicitly authorized action, not automatic continuation.

Final local check (synthetic only; no live wallet/RPC):

```bash
node --test tests/sepolia-native-funding.test.mjs \
  tests/sepolia-native-funding-reconciliation.test.mjs \
  tests/sepolia-native-funding-prejournal.test.mjs
```

SC10 CI selector now includes the third file for future execution; wiring is NOT GitHub CI PASS. No workflows, peer notifications or GitHub metadata updates are sent. Exact candidate SHA and observed local results are delivered after final checks. No HUMAN script or real wallet is used.
