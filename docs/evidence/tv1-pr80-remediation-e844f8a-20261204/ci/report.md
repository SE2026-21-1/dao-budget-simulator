# PR80 remediation CI evidence

Read-only GitHub API retrieval; no tests, workflow dispatch/rerun, pushes, or live RPC performed. Source reviewed in `/home/nvdungmim/projects/pr80-tv1-remediation-worktree-e844f8a`. Old evidence preserved.

## Identity and actual execution

All four run metadata records report attempt 1, completed/success and PR-head metadata `e844f8a644019f6182d7a3b3fca3382aa8155272`. **API `head_sha` is not necessarily the actual checkout or `github.sha`.**

| Run | Event | Actual initial checkout | Jobs |
|---|---|---|---|
| [47244922871](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244922871) SC10 | workflow_dispatch | exact head `e844f8a644019f6182d7a3b3fca3382aa8155272` | exact requested job 144745647686 success |
| [47244928578](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928578) SC10 | pull_request | synthetic merge `194727fdb62295a713a68e1ba0dbe7a21cf6d33c` | 144745659222 success |
| [47244928499](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928499) TV4 | pull_request | same synthetic merge | 10 success; publish job skipped |
| [47244928696](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47244928696) Foundry fallback | pull_request | same synthetic merge | 144745659670 success |

`merge-commit.metadata.json:1` records parents base `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`, then head `e844f8a644019f6182d7a3b3fca3382aa8155272`. No supplied run is a Dev push; PR targeting Dev is not a Dev-push execution. No claim about existence or success of another Dev-push run is made.

References below are literal 1-based lines in extracted top-level job logs (not the separate per-step copies):

- Dispatch `47244922871.logs/0_offline-account-compatibility.txt:162-165` explicitly prints event=workflow_dispatch and trigger/expected-head/checkout all equal exact head. Workflow source `.github/workflows/sepolia-account-preparation.yml:38-40` asserts checkout=head for dispatch. Direct requested-job metadata and raw log are additionally saved as `job-144745647686.metadata.json` and `.log`.
- PR SC10 `47244928578.logs/0_offline-account-compatibility.txt:174-177` explicitly prints event=pull_request, trigger/checkout=merge and expected-head=head. Source lines 38-40 do not assert PR checkout=head.
- TV4 checkout log lines: BE01 129/132; BE02 129/132; BE04 128/131; BE05 131/176; BE06 242/287; BE07 237/282; frontend 129/132; contracts 207/242; BE08 236/281; containers 129/174 (files named for these jobs under `47244928499.logs/`; full path/line index in `log-selectors-outcomes.txt`). These show initial merge checkout, not a claim that every later fixture subprocess stays on it: contracts log line 1028 explicitly checks out historical fixture `5ba9371`.
- Foundry `47244928696.logs/0_Anonymous attestation, extraction and contract gates.txt:132,176-177` records merge checkout.

## Selectors, counts, exits

- Exact dispatch SC10 log lines 219-220 select `node --test tests/sepolia-account-preparation.test.mjs`; 245-251 record 22 pass, zero fail/cancel/skip/todo. Lines 253-254 select **exactly** `node --test tests/sepolia-native-funding.test.mjs tests/sepolia-native-funding-reconciliation.test.mjs`; 445-451 record **188 tests, 188 PASS, 0 FAIL, 0 SKIP**, also zero cancelled/todo.
- PR SC10 same selectors at 230-231 and 264-265; account 22 pass at 256-262; native **188 PASS/0 FAIL/0 SKIP** at 456-462, zero cancelled/todo. These are actual log results, not count inferred from source.
- Both SC10 jobs' API step records show all executed steps completed/success (`*.jobs.json:1`; readable complete enumeration in `job-step-outcomes.txt`). Shell command success supports exit 0, but a numeric native-test process exit code is **not separately printed**. Do not present inferred exit status as an explicit logged number.
- TV4 BE07 `47244928499.logs/6_BE07 recovery, RPC failures and native database regressions.txt:612-621` explicitly logs exit 0 for typecheck, build, unit, be02-db, be03-db, be04-db, api-db, be06-db, be07-db, be07-live. Contracts log `7_Foundry, governance invariants and live PostgreSQL acceptance.txt:909-910` records 182 Solidity tests passed, zero failed/skipped and ABI agreement; 991-997,1339-1345,1369-1375 record 67,32,8 passing tests respectively. TV4 does not select the Sepolia native-funding files: no `sepolia-native-funding` occurrence in its downloaded logs. “Native” BE07/BE08 names refer to database coverage, not this funding suite.
- Foundry fallback log lines 246,261-263 select Python version regression and record 2 tests/OK; 407-410 executes `bash scripts/ci.sh` with `set -euo pipefail`/tee. Lines 856-857 record 182 Solidity tests passed, zero failed/skipped, ABI agreement. Workflow `.github/workflows/verify-foundry-fallback.yml:37-50` asserts OCI installation and runs unchanged contract gates. It does not select native-funding tests. Steps and job succeeded; no separate numeric contract-shell exit is printed.

## Remaining guard limitation

**Still synthetic-by-construction, not globally network-denied for native parent and children.** Workflow `.github/workflows/sepolia-account-preparation.yml:58-61` runs account and native tests as ordinary Node commands; no global native preload, NODE_OPTIONS guard, or kernel network isolation is applied. Native imports (`tests/sepolia-native-funding.test.mjs:1-13`, reconciliation `:1-10`) contain no network guard. They use fake-chain/synthetic-key fixtures. Funding test `:496-512` launches a child via bash/Node `--input-type=module -e` without `--import` network guard; `:500-504` intentionally signs a disposable synthetic transaction, `:518-521` asserts exit 0 and expected synthetic-only result. This child success assertion is source behavior, not a separately printed CI numeric exit.

Account children do preload `tests/helpers/sepolia-preparation-guard.mjs` (`tests/sepolia-account-preparation.test.mjs:22-24`). Guard `:9-15` exits 90 for patched fetch/http(s)/net/tls/dns and wallet signing APIs. That account-child guard does not cover the native test parent or signer child; reusing its signing denial wholesale would also break intentional synthetic signing. Passing synthetic tests does not prove enforced global network denial or live operational safety. This limitation from the original `ci/report.txt` persists after remediation; exact-head dispatch evidence and native pass count improve from old synthetic-merge-only/172 to exact-head plus PR/188. Selected native tests import funding and reconciliation modules, not `prepare_sepolia_native_funding.mjs`; that preparer is hash/syntax checked, not executed by these two selectors.

## Evidence and limitations

Raw API run metadata and job/step records: each `<run>.metadata.json`, `<run>.jobs.json`; original downloaded log archives `<run>.logs.zip` and extracted top-level complete job logs in `<run>.logs/`. Redundant extracted per-step directories were removed for compactness; their bytes remain in the original ZIPs. Additional readable selector/outcome index: `log-selectors-outcomes.txt`; job/step enumeration: `job-step-outcomes.txt`. All four archives extracted successfully. Retrieval obtained real API data/logs without rerunning anything. Initial local extraction attempt used unavailable `python`; retried with `python3` successfully. No artifact contents, live RPC behavior, or Dev-push execution were independently established. No production source files changed.
