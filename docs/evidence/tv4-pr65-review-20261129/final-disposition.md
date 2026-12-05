# Final TV4 delta — install telemetry opt-out

Input source 8838cfd250583d87a608dbcf44c387b37e3dad22 plus TV4 edits (commit assigned on publication). Original review.txt/SHA256SUMS describe the earlier review phase, not a full inventory of these supplemental files.

In addition to F65-TV4-01 Docker context and F65-TV1-01 wording corrections, repository package.json now sets `scarfSettings.enabled=false`. Default install analytics was a P2 privacy finding: standard/Docker npm installs otherwise invoke new @scarf/scarf's default-opt-in reporting. The root setting disables that hook's reporting without disabling other scripts, auditing or lock integrity; docs/api.md explains it. Dependency versions/lockfile unchanged.

After final product edits, Linux x64 Node24.15.0:

```sh
SCARF_VERBOSE=true npm ci --foreground-scripts --no-fund
npm run build
npm run test:api:docs
```

All exit0. Actual Scarf hook emitted `Scarf has been disabled via a package.json in the dependency chain.` Esbuild install hook still ran. Build passed; docs test1PASS/0FAIL/0SKIP. Full captured stdout/stderr: final-verification.log. This run did not use SCARF_ANALYTICS=false or --ignore-scripts. It verifies the repository default, not absence of every possible network action by every dependency.

Prior production-only compiled HTTP smoke14checks and real Chromium six-operation render/same-origin synthetic503 remain valid for unchanged application bytes; those used explicit environment opt-out and are separately recorded in review.txt. No DB/chain acceptance is claimed. Docker daemon remains unavailable/permission denied; actual image build must be decided by CI on the new head, not the old green head.

Required next: independent peer disposition of the new Docker/analytics/docs delta and exact-head CI before merge; TV4 does not approve its own remediation. No receiver operations, keys, signing, transactions or release promotion.
