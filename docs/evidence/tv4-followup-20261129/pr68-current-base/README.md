# PR68 — current Dev integration after PR65

Source integration **4e12bebb96a0cd03b6fcc860b86905fb349c5057**, parents reviewed PR68 **9f8e63c17a62d06a5f4c43a423318ec9fc7d4969** + merged PR65 Dev **14d456de25c1827190bab8ba8aa9112d43821095**; tree **a44b77284fc02fc5d3d904b10a7d0e4068376ce0**. Conflict-free normal merge; feature histories retained. TV2 independent APPROVED6101555511 at exact9f8e63c covers unchanged F29 implementation and callers, not a claim TV2 reviewed this whole new commit. PR65/66/67 base additions have separate independent dispositions.

After final integration, Linux/Node24.15.0:

- Standard locked `SCARF_VERBOSE=true npm ci --foreground-scripts --no-fund`: exit0, package-config disables Scarf, esbuild hook still executes. Existing symlinked dependency directory was replaced by npm in this isolated worktree; original checkout dependencies were not changed.
- `npm run typecheck && npm run build`: exit0.
- Syncer/BE07/outage plus API documentation file: **55 PASS/0 FAIL/0 SKIP, exit0**,5.939s. This is54 relevant freshness/recovery tests +1 docs test, not a new historical campaign. [Actual commands/stdout](checks.txt).
- `node --import tsx --test tests/indexer/be07-db.test.mjs tests/api/server.test.mjs`: **26 PASS/0 FAIL/0 SKIP, exit0**,14.666s. Fresh private PostgreSQL16.15 cluster `/tmp/tv4-pr68-integrated-pg-x8Wf9D`,127.0.0.1:41707/private socket, two new isolated databases. Init/start/createdb/stop exit0; owned cluster removed. Seeded test data is synthetic. [Actual output](db-api.txt). Do not relabel local16.15 as CI18.4.

No30s/31.250s/assertion/retry/backoff relaxation, accepted benchmark rerun, receiver/endpoint/wallet/signing/broadcast operation or old sealed packet modification. Historical PR52 failure and SQL-delay attribution limit remain: source ordering/regression proven; exact historical3.367s SQL attribution is inference, not measured profile. Current-base GitHub CI and postmerge CI must be verified separately before/after merge. No self-approval.
