# SC10 bootstrap continuation evidence — synthetic review candidate

Base PR85 `70e61db62ea616657dda5e55dddbabe5f9757ace`; tested runtime/test code subsequently committed unchanged as `0f2e468ca6316b38e990e92c3ccd7115419a8c64`. Local processes ran the uncommitted candidate tree at checkout70e61db, not a checkout of that later commit. `verification.json` records per-file SHA256 and that distinction. This is local verification, not GitHub CI.

Deployment pin `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, NEW case `sc10-new-20261205t083534z`, public map raw SHA256 `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`. Previous immutable case-profile/basis inputs are referenced from `../sc10-new-case-adapter-20261205/`, not regenerated or relabeled. No historical case authority/budget/exposure was reset.

## Actually executed

Pinned Node24.15.0 and Anvil1.8.5, owned Linux temporary filesystem, exact e17 artifacts previously built in the separate deployment checkout:

|Check|Result|Exit|Proof|
|---|---|---:|---|
|Changed module/new test syntax|PASS|0|verification.json/codeHashes|
|New CLI public --help; workflow YAML parser|PASS, no private input/RPC|0|cli-help.txt|
|Continuation engine+actual filesystem ledger+affected legacy execution fixtures|52PASS/0FAIL/0SKIP|0|fixtures.tap|
|Permission gate, segmented real local execution, independent fault case|3PASS/0FAIL/0SKIP/0CANCELLED|0|operational-fork.tap|

Commands:

- `node --test tests/sc10-bootstrap-continuation.test.mjs tests/sc10-bootstrap-continuation-ledger.test.mjs tests/sc10-case-execution.test.mjs`
- `SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1 node --test tests/sc10-bootstrap-continuation-fork.test.mjs`

The52fixtures include four complete fresh grants at5/10/15/17, real filesystem duplicate/concurrent claims, alternate case/profile/output fence bypass rejection, retained file/inode/path drift, malformed authority/profile/history, receipt/reorg/nonce/balance/cap drift, cumulative original allocations and untouched demo reserves, durability failures, missing-hash/signing ambiguity, signed/submission ambiguity and snapshot mutations. Pure cryptographic recovery reuse is challenged with r/s/v and nonce changes both before private load and after signing. Accepted unchanged contract/governance/release campaigns were not manually rerun.

## Actual synthetic operational observations

`completion/` uses deterministic known PUBLIC TEST keys unrelated to actual N1 actors. Six local prefunds establish a fake balance baseline. The first0→5grant intentionally expires after two canonicalK2 operations. Its real failed journal/seal is retained; explicit NEW2→5,5→10,10→15,15→17grants finish the untouched suffix. Five sealed history entries, exactly17unique bootstrap sends,6prefunds=23local sends; no resend or budget reset. Boundary proofs5/10/15/17 and expired prefix2 are saved. Actual source code/linkage/roles/history/seed checks execute on the fork; reverting the chain to the funded snapshot makes the retained completed history HOLD/BLOCKED. Original source audits are not replaced by synthetic assertions.

`faults/` has its OWN fake6prefund baseline, not a second actual-case allocation. It injects a stop after exclusive claim, journal write failure, computed signature followed by callback throw, expiry after signed persistence, unknown pre-acceptance send response and actual local acceptance/lost response. Only the lost-response case adds one local send, then becomes prefix1reviewable solely through real canonicalK2 proof; it is never resent. This independent fixture has7local sends. Do not sum these repeats into a30transaction real campaign or any ETH funding evidence. Both fixtures have remote mutations0; only process/socket/instance/anchor-verified loopback endpoints were mutated. Both owned Anvil children were stopped.

Injected process/interruption semantics are not a power-cut or hardware durability experiment. A true unsealed claim remains HOLD with no executable recovery/reset command. Missing journal/nonce0 is never accepted as proof of no signature. The ledger is trusted-host POSIX durability, not anti-rollback storage.

## Diagnostics retained honestly

`diagnostics/` retains earlier failed/cancelled runs; they are not counted as PASS. The initial combined completion+fault case hit240s; a later split still exposed excess repeated work. The final implementation removes repeated pure signature recovery for unchanged identity/signature while rereading all chain/receipt/K2 observations, and removes one duplicated already-complete RPC proof in the test. Every source/state/fault assertion remains, each operational case retains240s and every authority retains300s/K2. A timed-out case is explicitly forbidden from publishing PASS. Earlier late raw report labels are not used to override the test cancellation.

Final operational durations: completion218.940s, faults45.825s, complete file268.359s. These are local accelerated wall times, NOT real Sepolia execution forecasts or approval to spend. At12s/block,5inclusion+K2 sequences already cost180s before overhead; one extra inclusion block each leaves60s before overhead, two extra each consume300s. Source audits, fsync, RPC, unlock/review and variable inclusion can exhaust the remaining margin. See `docs/sc10-bootstrap-continuation.md` for the exact17row table, all audit gates and decision limits.

## Not yet authorized

TV1 COMMENTED/CONDITIONAL for PR85's unchanged review-only boundary is not approval of this new continuation delta or HUMAN execution. TV2 planning remains conditional. Still separate: scoped continuation reviews, owner/peer selection of the real schedule, numerical budget/reserve acceptance, independent funds/source evidence, six-signer execution acknowledgement and fresh exact stage/segment authorities. No backup/custody/exclusive-use re-confirmation is requested for the already confirmed NEW set.

No actual N1 live300s packet, real keys/private files/config/archive/journal, faucet, signing/broadcast/funding/deployment, operating checkout change, merge or repin. No HUMAN transaction command is supplied. Funding completion would not grant bootstrap or demo authority; completed bootstrap would not certify actual manifest/serving DB/API/UI/BE06/release acceptance.
