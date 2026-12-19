# SC10 candidate — bounded fees and pre-journal disposition

## Boundary

Separate candidate based on `e844f8a644019f6182d7a3b3fca3382aa8155272`, NOT independently approved or installed for operation. Operating checkout/HUMAN wrapper/guard, old packet/authority and sealed evidence are untouched. Deployment preparation source stays **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**; ten accepted remote modules remain unchanged.

Six values/order/nonces0..5, gas248870/estimate207391/+20%, ceiling500000000wei/gas, gross2785363000000000wei, preserved35854554500000000wei, TTL300s and K2 are unchanged. No new RPC refresh, wallet access, signing, funding, deployment, merge or release authority is granted.

## Fee proposal and tradeoff

At each pre-sign gate, using BigInt:

`floor = ceil(pendingBaseFee * 9 / 8)`

`selectedLegacyPrice = max(positive eth_gasPrice quote, floor)`

Reject selected price above500000000wei/gas, without clipping the12.5% buffer or retrying. This is **fee** headroom, separate from unchanged20% **gas-limit** headroom.

Fee RPC inputs must be canonical quantities (`0x0` or lowercase `0x` plus a nonzero leading hexadecimal digit, without leading zeros; hexadecimal digits may use either case) **before** BigInt conversion. Every `eth_gasPrice` gate and every pending `baseFeePerGas` gate/estimate read rejects booleans, numbers, decimal strings, missing/null values, empty/negative/leading-zero quantities and uppercase `0X` prefixes. Zero base fee is valid; the quote must remain positive. Malformation before reservation cannot reach a signer; later malformation preserves monotonic capability evidence and stops without submission/repricing/resend.

|Quote|Pending baseFee|Selected wei/gas|Result|
|---:|---:|---:|---|
|407570|439157|494052|Within cap|
|483004|521354|586524|Within cap|
|1|9|11|Integer ceiling|
|1|444444444|500000000|Cap boundary|
|1|444444445|500000001|Reject, no clipping|

These are arithmetic examples, not fresh RPC measurements. Price can exceed quote-only behavior, consuming more of the same cap-based reserve. Required headroom may reject even when baseFee alone fits the cap. Owner dung0611 has accepted this12.5% fee policy with the existing ceiling; technical peer review and any transaction authority remain separate.

The unsigned envelope freezes one price. After signing, no gate replaces/reprices/resends it; later pending baseFee above that fixed price fails closed. Before any new send, gates still enforce prospective fee feasibility, so cap rejection can occur after signing too. After every approved transaction is CONFIRMED_K2, FINAL_RECONCILIATION runs the shared chain/anchor/actor/reserve/TTL state gate plus all signed-identity/receipt/canonical-membership/K2 checks, but does **not** read/select a prospective quote or pending fee floor for a send that will never occur. A subsequent baseFee444444445 therefore cannot invalidate an otherwise sound completed batch; expiry/reorg/receipt/state drift still fails closed. No inclusion guarantee, atomic quote/header snapshot or TTL sample-to-dispatch guarantee is established. Historical timing figures are not candidate benchmarks.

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

Interpreted public JSON is scanned for duplicate **decoded** object keys before schema validation, including nested/escaped spellings, equal duplicates and prototype-like names. This applies to packet/accounts, format dispatch, owner acknowledgment/attempt/failure, public reconciliation journal/remainder/embedded original and existing ledger links. Raw SHA approval does not make ambiguous JSON admissible or authenticate its owner. UTF-8 must decode without replacement; the parser accepts at most4MiB and128nested containers. Authority text and evidence bytes remain opaque checksum-bound artifacts, not JSON claims interpreted as authorization. Invalid JSON/failure records are refused before observations/append, not turned into favorable phase telemetry.

Funding/reconciliation consumers consistently accept Buffer, plain Uint8Array (including offset views) or UTF-8 string inputs, with independent bounded byte copies before asynchronous work. Only the view's selected bytes are approved/hashed, not its entire backing buffer. Decode validated UTF-8 bytes directly when preserving executionPacketRaw/originalPacketRaw: whitespace, property order and checksum-bound bytes are never recovered by parsing and reserializing an approved packet. Caller mutation while requests are pending cannot change the retained approval bytes. This adds no real refresh, signature or execution authority.

The original funding packet may be expired: historical evidence only. A separate fresh300s **read-only acknowledgment** is checked before/after observations; it does not create/extend a funding window.

### Observations and output

After qualifying phase/owner evidence, verify Sepolia chain/genesis, original anchor, fresh confirmedH=head-2/hash; all9actors atH/latest/pending with original balances, nonce0 and empty code; conditional CREATE6..10 with zero nonce/balance/empty code. Reobserve confirmed hash and acknowledgment expiry. Unknown/RPC errors, pending/drift/reorg, wrong chain/genesis, occupied CREATE or expiry fail closed. Pending is provider-local and the snapshot is not atomic/consensus finality.

- **BLOCKED:** identity-bound case lacks adequate owner/phase/state evidence. Invalid identities are refused before append. Unknown spending is not defaulted to0.
- **REVIEWABLE_PRE_JOURNAL_FAILURE_NOT_AUTHORIZED:** claims/attestations and observations are consistent, not independent proof or a retry permit.

Both preserve guardDisposition=PRESERVE_BLOCKED, canRetry/canSign/canSend/fundingAuthorityGranted=false, original cap/reserve and old validity. No actionable suffix/new authority exists. The old e844 event without phase telemetry can receive a truthful BLOCKED linkage, not automatically pass. Do not label new candidate telemetry as historical evidence.

### Append-only record chain

A separate ledger outside all input directories starts000001.json, binds the exact attempt hash, then binds each previous raw record hash in the next exclusive sequence slot. Six evidence bindings/helper/source/old validity/caps remain constant; a fresh owner acknowledgment can support another read-only observation but not a new case or budget. No HEAD/guard/input rewrite. Symlinked directories/entries, gaps, partial JSON, broken predecessors or occupied slots block append; preserve partial output, never repair/retry automatically. Fsync is process-level assurance, not absolute power-loss durability. Same-UID/root trust remains; hashes are not producer authentication.

Both the CLI and exported `appendDisposition(directory, record, inputPaths)` require all seven public input paths (`packet`, `accounts`, `attempt`, `authority`, `failure`, `evidence`, `ownerAck`). Before **any mkdir/write**, input files/parents and every existing ledger ancestor must be canonical; symlink aliases are refused. Ledger ancestry is compared with input directories by canonical path **and device/inode identity**; hardlinked input/ledger files are refused. An existing non-symlink parent is required; no recursive directory creation. The writer repeats validation after observations and rechecks all seven raw hashes before creation, refusing input drift. This is fail-closed static namespace validation, not protection against a hostile same-UID/root process racing mounts/renames after checks; host/exclusive-use trust remains necessary. A missing path set cannot bypass the exported writer boundary.

`appendDisposition` also takes an independent deep snapshot of the public record synchronously, before its first asynchronous boundary. Validation, input hash bindings, prior-case comparison, serialization and returned hash all use that same snapshot. Top-level authority flags and nested caps/hashes/validity/attestations/observations changed by a caller during filesystem awaits cannot change the persisted record. Unsupported snapshots fail with a fixed sanitized error before ledger creation.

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

**TV1:** review only the follow-up delta on8aadc: synchronous record snapshot and exact raw-byte-view preservation through funding/public reconciliation; inspect top-level/nested pending mutation and original/remainder consumer roundtrips. Previous canonical quantity/duplicate-key/canonical-path remediations remain in place. No unchanged deployment campaign or PR80 reacceptance requested.

**TV2:** review only completed-session reconciliation versus prospective send-fee selection, while retaining state/TTL/signed-identity/receipt/membership/K2 negatives. The accepted fee policy/arithmetic/caps are unchanged; no economic-policy reapproval requested. Findings remain reviewer-owned; no automatic resolution or dismissal.

**Owner:** the12.5% fee policy is accepted, not spending authority. Confirm only actual evidence/attestation scope. Separately decide with peers how to close the historical insufficient-telemetry case. This implementation intentionally has NO guard-clear/new-spending transition. Any new packet/grant/operating-wrapper change is a separate explicitly authorized action, not automatic continuation.

Final local check (synthetic only; no live wallet/RPC):

```bash
node --test tests/sepolia-native-funding.test.mjs \
  tests/sepolia-native-funding-reconciliation.test.mjs \
  tests/sepolia-native-funding-prejournal.test.mjs \
  tests/sepolia-public-json.test.mjs
```

SC10 CI includes these four focused files and records the strict parser hash/syntax. Wiring is NOT GitHub CI PASS: distinguish an exact-head workflow_dispatch checkout from PR synthetic merge CI and report actual run/checkout/results. No HUMAN script or real wallet is used. Request only missing scoped TV1/TV2 reviews after the new HEAD is verified; do not dismiss/resolve findings or duplicate an outstanding request.
