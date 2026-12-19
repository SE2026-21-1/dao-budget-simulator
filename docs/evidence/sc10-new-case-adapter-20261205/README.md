# SC10 N1 adapter evidence

Case `sc10-new-20261205t083534z`; accounts raw SHA256 `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`; deployment source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.

Checked runtime/test bytes are committed as `4c15dcbbe34966df653b19348442c449ad06d6f6`. Local checks ran on the isolated worktree at checkout HEAD732d335 with those candidate files uncommitted; `verification.json` distinguishes that checkout from the subsequent code commit. Source SHA256 inventory binds the observed checks; no local run is called GitHub CI.

## Results

|Check|Result|Exit|Evidence|
|---|---|---:|---|
|Node24.15.0 syntax, all new modules/tests|PASS|0|verification.json|
|Public CLI help and N1 profile/source validation|PASS, no RPC/private input|0|Profile raw digest below|
|Focused profile/execution/bootstrap/signers fixtures|64PASS,0FAIL,0SKIP|0|fixtures.tap|
|Owned-fork permission gate + operational case|2PASS,0FAIL,0SKIP|0|operational-fork.tap|
|Scoped workflow YAML parser|PASS|0|SC10 new-case adapter workflow|

Commands:

- `node --test tests/sc10-case-profile.test.mjs tests/sc10-case-execution.test.mjs tests/sc10-case-bootstrap.test.mjs tests/sc10-case-signers.test.mjs`
- `SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1 node --test tests/sc10-case-fork.test.mjs`

The operational case uses public deterministic FAKE keys, not the actual N1 wallets. It signs/sends only into an OS-verified owned loopback Anvil1.8.5 fork. It completes6funding+17bootstrap operations, verifies original e17 bootstrap/final audits, then proves retained prefix3/10/11/12 snapshots and missing-suffix/reorg handling. Eight real-engine fault scenarios cover pre-journal reservation failure, signature computation/throw, expiry, gas/fee drift, signed-persistence expiry, unknown acceptance and accepted/lost response.24local sends include23successful stage operations and one isolated accepted/lost-response fault; this is not24N1 real sends. Remote mutation count is0.

`operational-fork-report.json` and the source/prefix/reorg proof files are public synthetic evidence. No private execution journals, keystores, config, archive, passwords or signed raw bytes are included. Synthetic authorities only existed in the test's own journals; no actual-case live300s packet or authority was created.

`accounts.json`, `basis-report.json`, `artifact-provenance.json`, `simulation-manifest.json` are exact prior public NEW-case inputs; their producer status does not become actual deployment acceptance. `case-profile.json` is newly generated immutable planning data with digest `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d`; it has no spending validity/deadline and strips all local receipt/deployment-transaction fields from its clean manifest template.

## Decision limits

See `docs/sc10-case-adapter.md`: whole17-step real sequentialK2 cannot fit the candidate's retained300s bound at12s/block (at least408s ignoring inclusion waits). Local accelerated E2E is not real-time acceptance. A separately reviewed bootstrap authority schedule is blocking before HUMAN use; no timeout/K2/authority is silently extended. Suffix proposals are non-executable and cannot reset attempt fences.

Peer review, independent faucet/funds provenance, numerical5%reserve/budget acceptance, six-signer trust/execution authority and any continuation decision remain separate. Backups/custody/exclusive-use of the real NEW set are already human-confirmed, not re-requested. Historical C0 stays NOT_ELIGIBLE/HOLD with its original guard/artifacts/authority/cap and UNKNOWN exposure unchanged.
