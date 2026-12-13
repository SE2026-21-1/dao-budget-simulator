# F85-TV2-01/02 remediation — review candidate only

Reviewed baseline `70e61db62ea616657dda5e55dddbabe5f9757ace`; runtime/test fix `ab27c0981fab6957122880c17ab7a8a4840a505d`. Deployment source stays `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; no case/map/budget/gas/fee/K2/TTL300 binding changes. TV2 review6204480451 remains REQUEST_CHANGES until the reviewer dispositions this new delta. TV1 conditional acceptance remains limited to its original scope; this changed private/finalization boundary requires scoped review, not approval of unchanged campaigns.

|Finding|Minimal runtime change|Meaningful regression|
|---|---|---|
|F85-TV2-01, private capability after awaited persistence|Full public gate after LOADING_SIGNER persistence, with final synchronous expiry check before loadSigner|Exact expiry and after expiry, anchor/actor drift and an asynchronous gate crossing deadline all retain failure/journal/fences and call loadSigner/sign/broadcast0times|
|F85-TV2-02, factual funding completion after final valid dispatch|Only FUNDING may persist existing FUNDED_K2 after full readonly canonical/stable signed-receipt/K2 proof even beyond expiry|All6dispatches before expiry, receipt6observed at/beyond deadline; durable FUNDED_K2, readonly COMPLETE_K2, no resend; fresh bootstrap authority mandatory and full prerequisite proof retained|

No new terminal string, journal-repair command, deadline extension or historical-case recovery was added. Whole-stage BOOTSTRAP's existing terminal-expiry policy and continuation's separately reviewed authority/finalization semantics are not silently changed. Partial, pending/unknown, missing/wrong identity, below-K2, reorg and changed receipt cannot gain bootstrap permission from a status string.

## Observed RED then GREEN

Node24.15.0; fake clocks/RPC/public deterministic test keys only. Baseline execution SHA256 `3787645ebae4191032fdca6bba754ee6a1bb613c3f02223f767dfc6cd8f2684d`.

- `baseline-red.tap`: **exit1,0PASS/9FAIL**, seven leaf boundary regressions plus their two parent tests. Five private-entry cases observed unexpected loading; two late-funding cases threw at final reconciliation. This remains a failed baseline, not9new distinct consumer cases or a current-head failure.
- `node --test tests/sc10-case-execution.test.mjs`: **41PASS/0FAIL/0SKIP, exit0**, `green-unit.tap`. This includes existing affected execution callers and new prerequisite negatives, not a full application/contract campaign.
- `SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1 node --test --test-name-pattern='F85-TV2-0[12] owned fork' tests/sc10-case-fork.test.mjs`: **2PASS/0FAIL/0SKIP, exit0**, `green-focused-fork.tap`.
- Changed execution/test syntax: exit0. Final public evidence JSON/code-binding/checksum checks are recorded separately.

Focused owned forks:

1. `private-entry-fork/report.json`: genuine durable LOADING_SIGNER persistence moves fake clock to exact expiry; private/sign/send0. Journal/fences retained and retry denied.
2. `late-completion-fork/report.json`:6real cryptographic signatures/submissions on the owned loopback fork, actual canonical inclusion+2descendants; fake clock expires at the sixth receipt. Actual persisted FUNDED_K2 is independently read/proved. Old FUNDING authority cannot authorize BOOTSTRAP; a new separate grant reaches its private boundary and expires before any bootstrap signature/send.6local sends only, not an additional17operation campaign.

Both reports have remote mutations0. OS PID/start-tick/socket ownership, Anvil instance and canonical fork anchor checks remain unchanged; only known fake keys and explicit local balances/mining were used. Owned children were stopped. Fake journals live only in disposable test directories; no actual private wallet/config/journal/archive was read. No live actual-case300s packet or spending authority was produced.

Local tests ran candidate working-tree bytes at checkout70e61db, subsequently committed unchanged as ab27c098. `verification.json` binds those bytes; it does not assert a literal local checkout of the later commit or GitHub CI. Historical PR85/PR86 evidence, cancelled/failed diagnostics and original historical funding HOLD/guard/authority/budget/UNKNOWN exposure are unchanged.

## Downstream and decision boundary

PR86 must include this dependency by a history-preserving branch merge, then verify the retained FUNDED_K2 bytes through its own full6receipt/campaign proof and NEW exact segment authority. It must not copy continuation-only source back into PR85, relax proofs, reinterpret expired authority as current permission, reset budget/fences or auto-start a stage. This packet is not independent peer acceptance, numerical budget/reserve approval, actual funding, real-time inclusion or power-cut durability proof. Existing wallet/backup/custody/exclusive-use confirmations are not requested again.
