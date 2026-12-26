# Focused existing offline verification

Exact detached remediation HEAD; no production or test-source changes. **63 PASS / 0 FAIL / 0 SKIP**, exit0, Node test duration approximately2.59s. Raw proof: raw/focused.tap and raw/focused.exit; exact Node selector/arguments: raw/focused-command.txt.

Execution wrapper:

```sh
export PATH=/tmp/pr80-runtime/node-v24.15.0-linux-x64/bin:$PATH
cd /home/nvdungmim/projects/pr80-tv1-remediation-worktree-e844f8a
python3 /home/nvdungmim/projects/pr80-tv1-security-624d652-20261204/offline.py \
  node --test --test-reporter=tap --test-name-pattern="$SELECTOR" \
  tests/sepolia-native-funding.test.mjs \
  tests/sepolia-native-funding-reconciliation.test.mjs
```

SELECTOR is recorded verbatim in raw/focused-command.txt. It covers the seven new F80-TV1-01 regressions; positive full funding and suffixes k0/k1/k5; per-transfer signed quote; existing canonical blockers and malformed transaction identity fields; receipt instability; ambiguous submission; partial expiry/fresh explicit remainder; prefix revalidation and original anchor reorg; public read-only error handling and new SHA/deadline boundary. Only existing tests selected; no historical supplemental probes, no new attack campaign, no full172 historical suite or full188 local suite.

Node v24.15.0. Reused prior isolated installation through worktree-local node_modules symlink to /tmp/dao-pr80-tv1-review/node_modules, avoiding reinstall or lifecycle scripts. Both source lockfiles have identical SHA256 (raw/runtime-inputs.sha256); raw/runtime.txt records version. No new package download during tests.

Inherited x86_64 Linux libseccomp socket denial via the original, unmodified offline.py applies before Node/children. Separate smoke verified EPERM in parent and exec-child (raw/offline-guard.txt, exit0). This is local enforcement, not a claim about GitHub CI. Tests use deterministic synthetic providers and disposable test-only wallets; no real keystore/password/backup, live RPC, real signing, funding, broadcast or deployment was used.

Expected rejection is an assertion of a specific security error/FAIL_STOP/no extra sends, not a failed test. In particular seven new cases must reject; an unexpected success or wrong error would fail Node. All63 tests actually selected and executed; unselected tests are not counted as evidence, regardless of runner omission of their names. The CI188 count is separately established from actual job logs, not claimed as this local run.

NOT RUN: full human CLI success/live preparation, real-wallet/funding/deployment acceptance; power-loss/alternate-filesystem/race matrix; previous120 supplemental probes and full historical172; TV2-specific nonce regression cases and arithmetic acceptance. PARTIAL: deadline sample-to-dispatch and absolute filesystem durability remain as originally qualified. No blocked procedure was retried or bypassed.
