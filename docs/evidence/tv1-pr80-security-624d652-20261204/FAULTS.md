# Journal state machine and independent fault injection

Production order (`scripts/fund_sepolia_native.mjs:163-242`): validate exact raw public packet/map → public gate/estimates/expiry → exclusive journal reservation → persist `RESERVED_BEFORE_UNLOCK` → gate/estimates/expiry → load signer → per-recipient gate/estimate → persist `AWAITING_SIGNER` → expiry → sign/decode exact legacy envelope → full gate/estimate → submit helper computes keccak256 → callback sets hash/`SIGNED`, persists/fsyncs, gate/estimate/expiry → ONE send → persist `SUBMITTED` → unchanged receipt/K2 verification → persist `CONFIRMED_K2` + receipt → repeat → final public gate → persist `FUNDED_K2`. Catch sanitizes error, attempts `FAIL_STOP` persistence; never resends. A failed failure-write leaves last successful snapshot.

Actual durability is `sepolia_cli.mjs:18-33`: new 0600 output (`wx`); each update new 0600 temporary (`wx`), write, file fsync, close, rename, directory fsync, close. No raw signed bytes stored. The journal helper is an existing interface, not modified or reaccepted here.

Independent script `journal-ttl.test.mjs` launches `journal-worker.mjs` under inherited kernel socket denial. Workers use actual `reserveFundingJournal` and actual funding orchestration. File handle write/fsync and rename faults are injected into Node builtin fs bindings, not a fake persistence-only function. Three boundaries use SIGKILL (no catch/finally). Worker event files store only public event/hash metadata and are deleted after assertion; neither encrypted wallet nor signed bytes are written. Final raw results: `raw/journal-ttl.tap` (28 PASS/0 FAIL/0 SKIP, exit0). PASS includes tests that assert a defect's actual behavior; it is not product acceptance.

| Requested boundary | Independent case | Observed result |
|---|---|---|
| A before signing | before-sign | unsigned intent durable; 0 sends |
| B after signing before persistence | after-sign SIGKILL; before-persistence exception | AWAITING_SIGNER survives, hash unknown; 0 sends; no claim signature identity recoverable |
| C journal write failure | write-failure, rename-failure | prior AWAITING_SIGNER remains; 0 sends |
| D fsync failure | file-fsync and directory-fsync | 0 sends; file fault leaves old unsigned record; directory fault leaves renamed SIGNED record visible, no claim power-loss durable |
| E persisted before submit | after-persistence SIGKILL | SIGNED hash survives; 0 sends |
| F submit timeout | timeout before synthetic acceptance | 1 attempt, 0 accepted, durable hash, no retry |
| G accepted/lost response | lost-response | 1 accepted, durable SIGNED hash, no retry/suffix |
| H wrong provider hash | wrong-hash | 1 accepted, local expected hash retained, fail-stop |
| I after submit before update | after-submit SIGKILL | accepted once; disk still SIGNED hash; no retry |
| J receipt failure | receipt-failure/reverted | SUBMITTED retained, 1 send only |
| K K2 interrupted | K2-interrupt RPC exception | SUBMITTED retained, 1 send only |
| L partial batch | after-one | one CONFIRMED_K2 receipt retained, no next recipient |
| M existing journal | every worker case + producer existing journal | EEXIST, no reuse; producer confirms no unlock |
| N concurrent invocation | simultaneous same-path actual reservations | exactly one winner, one EEXIST; distinct journals excluded by exclusive-use attestation |

Additional observations: expiry during receipt wait still completes observation of current transaction and retains receipt; next signing stops. Missing/pending receipt, revert, receipt/hash/block/index/membership/depth/disappearance all reject through actual production K2 verifier with small injected timeout. `block-switch` is an inconsistent canonical-hash observation, not a full consensus simulator. Whole batch prefix relocation after last receipt is F80-TV1-01.

## Initial harness failure preserved

`raw/journal-ttl-initial.tap`: 27 PASS/1 FAIL/0 SKIP, exit1. The virtual-clock scheduler probe armed at the first post-persist check, too early, so production correctly sent zero. Harness corrected to arm only after the post-persist pending-block estimate; final run passes. The original reorg fixture also allowed a later nonce in an earlier block than relocated nonce0; corrected before disposition to reinclude all six ordered envelopes in one block after sixth receipt persistence. Initial reproduction is not used as security evidence. No product code was changed. The final probe is the authoritative reproduction.

## Guarantees and limits

SIGKILL/exception evidence establishes process-level snapshots and fail-stop ordering on this Linux filesystem. It does not simulate disk controller caches, power loss, filesystem corruption, hostile root, or arbitrary same-UID replacement. Directory fsync success is requested, not an absolute power-loss guarantee. Signing-before-persistence crashes intentionally lose in-memory signature hash and block continuation via UNKNOWN_SIGNING_STATE, rather than assuming absence. The final deadline check is immediately before callback resolution, not atomic with network dispatch: a scheduler pause can cross expiry. The independent microtask probe observes that gap and one send; there is no automatic refresh/retry. This is a strict-window limitation under process suspension, not demonstrated remote authorization bypass or permission to sign a different envelope.
