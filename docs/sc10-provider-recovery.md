# SC10 Option B provider-marker recovery

`openProvider()` creates `.option-b-provider-debt` before the first RPC. Normal `close()` waits for response debt quarantine, then unlinks the same inode. A crash or abrupt owner termination leaves the marker intentionally durable. `rpcCalls=0` from a later failed opener does not establish that the previous session had zero debt.

Never delete the marker manually. Recovery is allowed only after an independent evidence file proves:

- no owner executor remains;
- outstanding RPC requests are zero;
- no ambiguous transaction dispatch exists;
- the previous provider close completed `QUARANTINED_ZERO_DEBT`;
- evidence binds the exact marker path, inode, size and SHA-256.

The supported command archives the marker inode, writes a recovery report, fsyncs the directory and only then removes the active marker by rename:

```bash
node scripts/sc10_option_b_provider_recovery_cli.mjs \
  --directory "$OPERATIONAL_CASE_DIR" \
  --evidence "$OPERATIONAL_CASE_DIR/provider-recovery-evidence.json"
```

Unknown debt, missing close evidence, inode mismatch, owner mismatch or ambiguous dispatch returns `HOLD` and leaves the marker untouched. The recovery archive and report remain in the operational directory. This procedure does not touch inventory, installation, journal, reservation fences or account bindings.

## Crash recovery without a prior close record

The absence of `QUARANTINED_ZERO_DEBT` does not make recovery impossible, but it
requires independent settlement evidence. Use `providerDebt` =
`SETTLED_BY_EXTERNAL_RECONCILIATION` and `recoveryMode` =
`CRASHED_SESSION_EXTERNAL_RECONCILIATION` only when the evidence records:

- no owner process or open marker file descriptor;
- `outstandingRpcRequests=0` after at least 12500 ms settlement wait;
- provider-side quota/debt clearance with a separate evidence SHA-256;
- chain reconciliation on Sepolia `11155111` proving no ambiguous dispatch, including
  latest/pending nonce and transaction checks for the operational accounts.

The CLI validates this alternative schema and still archives the marker instead of
deleting it. Missing provider-side settlement or nonce evidence remains HOLD.
