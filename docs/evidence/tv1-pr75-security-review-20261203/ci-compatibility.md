> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# PR75 — CI identity, omitted normalization coverage, deployment compatibility

## Scope and method

Reviewed PR HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`, expected Dev `ad92d11dab8c137830a6d78a47d94e4c8db861f1`, merge-base/toolkit `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`, and deployment preparation pin `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.

Only read-only GitHub API requests, Git object inspection, source/documentation reading, hashing, and evidence extraction were performed. No dependencies installed, tests/builds run, RPC used, signing/broadcast/deployment attempted, GitHub writes made, or human wallet/credential files opened. Remote test results below are observed historical Actions results, not locally reproduced behavior.

## Actual Actions runs associated with exact PR HEAD

The raw API query `GET /repos/SE2026-21-1/dao-budget-simulator/actions/runs?head_sha=c2735ea0d1ef108d68237d5d85800c10cd408e00&per_page=100` returned exactly three completed runs. Each has `head_sha` equal to the reviewed HEAD, `event=pull_request`, attempt 1, and `conclusion=success`:

| Workflow | Run | Observed completion UTC | Jobs |
| --- | --- | --- | --- |
| TV4 CI | [47073351968](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351968) | 2026-12-03 09:16:24 | 10 successful, publication skipped |
| SC10 offline account preparation | [47073351957](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351957) | 2026-12-03 09:10:46 | 1 successful |
| Verify public Foundry fallback | [47073351838](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351838) | 2026-12-03 09:11:19 | 1 successful |

**Important identity distinction:** these runs are attached to the exact PR HEAD, but their actual checkout is the synthetic PR merge commit `db182521eee4a91bb71acba72f38d2ffc0bb670c`, not standalone `c2735ea...`. Every executed job's checkout log names that merge SHA. `ci-raw/merge-git-commit.json` confirms its two parents are exactly expected Dev `ad92d11...` and reviewed HEAD `c2735ea...`. Thus the actual integration tests include current Dev; do not describe them as detached-HEAD-only tests.

Independent checkout evidence:

- SC10 aggregate log `ci-raw/logs-47073351957/0_offline-account-compatibility.txt:128-131`.
- Fallback aggregate log `ci-raw/logs-47073351838/0_Anonymous attestation, extraction and contract gates.txt:132,176-177`.
- TV4 contracts aggregate log `ci-raw/logs-47073351968/6_Foundry, governance invariants and live PostgreSQL acceptance.txt:197,231-232`.
- Downloaded TV4 and fallback artifacts each contain `commit.txt` with the full merge SHA; extracted files `artifact-15703257132-commit.txt` and `artifact-15701324895-commit.txt` preserve those bytes.

## Actual commands and results

Raw per-run job/step statuses are in `ci-raw/jobs-<run>.json`. All executed steps succeeded; publication is deliberately skipped for a PR. `actual-step-scripts.json` records the complete multiline scripts and original log line numbers for all executed jobs, and `actual-commands-results.json` indexes checkout and result lines. Full unmodified ZIP logs and extracted logs are retained.

### SC10

Observed in `0_offline-account-compatibility.txt:160-237`:

1. `git fetch --no-tags --depth=1 origin e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.
2. Node 24.15.0 setup; `npm ci --ignore-scripts --no-audit --no-fund`.
3. `node --check scripts/sepolia_account_preparation.mjs`, `node --check scripts/prepare_sepolia_accounts.mjs`, and `node --check scripts/validate_sepolia_accounts.mjs`.
4. **Only** `node --test tests/sepolia-account-preparation.test.mjs`: **22 tests, 22 pass, 0 fail, 0 skipped** (`:230-237`).

This validates the pre-existing preparation/export/loader paths, including synthetic unlock/address mismatch, schema, permissions, no-overwrite, and sanitized errors. It does not exercise the newly added normalizer.

### Foundry fallback

Observed in `0_Anonymous attestation, extraction and contract gates.txt`:

- `python3 tests/test_install_foundry_versions.py`: **2 tests, OK** (`:246-263`).
- Forced OCI fallback actually executed. The logged script isolates Docker/GitHub config, unsets GitHub token environment variables, verifies the pinned public attestation with `gh attestation verify ... --repo foundry-rs/foundry --signer-workflow foundry-rs/foundry/.github/workflows/docker-publish.yml --bundle ...`, pulls image digest `sha256:32c8ea9ef052a440cb1620175987a3f49eff8b068a0c6a3d09ebf7f5f9a0e043`, extracts forge/cast/anvil, and succeeds (`:291-349`). This is observed run behavior, not merely a workflow promise.
- Output `installation-source` is actually `oci` (`:379`); all three installed binaries report **1.8.5**, Foundry build commit `51a52c59cffd940f76eddd0b4bb1791aa4b5ac7f` (`:395-406`; versions artifact retained).
- `bash scripts/ci.sh 2>&1 | tee reports/foundry-fallback/contracts.log` ran (`:407-420`). The script's actual gates are `forge fmt --check`, `forge build`, `forge test -vv`, and `python3 scripts/check.py` ([source lines 21-25](https://github.com/SE2026-21-1/dao-budget-simulator/blob/c2735ea0d1ef108d68237d5d85800c10cd408e00/scripts/ci.sh#L21-L25)). The run reports **182 passed, 0 failed, 0 skipped across 9 contract suites** (`:856`), then ABI fixture success at `:857`.

### TV4 CI

All ten execution jobs succeeded; `Publish tested release image set` was skipped. Actual commands, not assumed broad suite discovery:

| Job | Observed command scope and outcomes |
| --- | --- |
| Foundry/governance/PostgreSQL | `bash scripts/ci.sh`: **182 contract tests passed**; explicit bootstrap/dependency/sepolia/QA07 smoke files: **67 passed**; `node --import tsx scripts/check_sc06_chain.mjs`: historical/current live generation and mutations, **32 passed**; interruption tests **8 passed**; treasury smoke, governance database acceptance, BE04 live acceptance all successful. Contract aggregate log result lines `899,981-986,1329-1337,1359-1364`; subsequent live steps `1367-1492`. |
| BE01 | `node scripts/check_be01.mjs` and `bash scripts/check_be01_database.sh`; fixture summary **123 JSON files / 45 hash-valid proposals**, isolated PostgreSQL constraints **PASS** (BE01 log `:183-185,298`). |
| BE02 | Typecheck/build; `npm run test:be02`: **103 passed**; `npm run test:be02:db:linux`: **21 passed**, no failures (BE02 log `:322-327,435-440`). |
| BE04 | Typecheck/build; `npm run test:be04`: **32 passed**; `npm run test:be04:db`: **11 passed**, no failures (BE04 log `:247-252,340-345`). |
| BE05 API | Typecheck/build, `npm run test:api:db`: **7 passed**; **also `npm run test:api:docs`: 1 passed** from current Dev; `forge test --match-path tests/unit/OperationAbiCompatibility.t.sol`: **2 passed**; `npm run test:be05:live` successful (BE05 log `:372-396,620-622`; complete commands indexed). |
| BE06 | Typecheck/build/forge build, `npm run test:be06`: **6 passed**; `npm run test:be06:db`: **1 passed**; `npm run test:be06:live -- --output reports/be06-live.json --be06` successful (BE06 log `:673-678,723-728`; API steps all successful). |
| BE07 | `forge build`, `node scripts/check_be07_local.mjs`; complete job and all steps successful. Inner suites are explicitly selected indexer/database tests, not normalization tests (`scripts/check_be07_local.mjs:52-54`). |
| BE08 reusable gate | `npm run test:be08:native -- --admin-env BE08_ADMIN_URL --output reports/be08 --benchmark`; native acceptance **PASS** (BE08 log `:2881`), recorded benchmark **29410 successful requests, 0 errors, p95 30.495853ms** (`:2880`). These are the pre-existing remote run's measurements; no benchmark was run for this review. |
| Frontend | Locked frontend dependency installation, `npm run lint --prefix frontend`, `npm run build --prefix frontend`; both successful. No browser/wallet acceptance inferred. |
| Containers | `npm ci && forge build`; `node --test scripts/cd/release.test.mjs deploy/operations.test.mjs`: **7 passed**; three Docker image builds and `bash scripts/cd/container-smoke.sh` successful. No deployment/publication occurred in this PR run. |

The merged CI workflow is retained as `ci-raw/merge-ci-workflow.yml`. Its BE05 `test:api:docs` command is inherited from Dev and absent in standalone PR HEAD's workflow; the logs demonstrate the merge version was used.

## Reproduced CI coverage gap (static selection plus actual logs)

**Confirmed omission, not a reproduced normalizer runtime defect:** none of the three green workflows execute `tests/sepolia-keystore-normalization.test.mjs`, nor syntax-check `scripts/normalize_sepolia_keystores.mjs`.

- [SC10 workflow lines 32-38](https://github.com/SE2026-21-1/dao-budget-simulator/blob/c2735ea0d1ef108d68237d5d85800c10cd408e00/.github/workflows/sepolia-account-preparation.yml#L32-L38) select only the three old CLI syntax checks and the old preparation test file. Actual SC10 logs match exactly.
- [SC10 path filters lines 5-13](https://github.com/SE2026-21-1/dao-budget-simulator/blob/c2735ea0d1ef108d68237d5d85800c10cd408e00/.github/workflows/sepolia-account-preparation.yml#L5-L13) omit the new normalizer, normalization tests/helper, and expected-map filename. `scripts/*sepolia_accounts.mjs` does **not** match `scripts/normalize_sepolia_keystores.mjs`. This PR still triggers SC10 because it also modifies `docs/sepolia-account-preparation.md`; a future normalization-only change would not trigger that workflow under these filters.
- TV4's explicit smoke selection is `.github/workflows/ci.yml:49`; package test selectors are `package.json:15-35`; `scripts/ci.sh:21-25` covers Foundry and the ABI checker only. Indirect BE07 and BE08 test selections are explicit indexer/API suites (`scripts/check_be07_local.mjs:52-54`, `scripts/check_be08_native.mjs:319-327`). The observed full job scripts contain no normalization suite invocation.
- The omitted suite is specifically where the new consumer-visible path and security edge cases live: old exporter rejection → normalize → old exporter/validator acceptance and byte preservation (`tests/sepolia-keystore-normalization.test.mjs:97-119`); wrong passwords (`:122-126`); role/address/binding mismatch (`:128-149`); existing-address/Crypto compatibility (`:151-159`); KDF prevalidation (`:161-178`); exported-source refusal, unsafe paths/permissions/links, destination protection, anonymous password pipes, and partial-write failure (`:180-232`). These are **test definitions inspected, not test results reproduced**.

Recommendation to main reviewer: report a CI coverage finding and require wiring the focused normalization suite and CLI syntax check into SC10, together with matching path filters. Green legacy suites alone are not regression proof for the new normalizer. This worker did not modify workflows or run the omitted tests.

## Deployment/source compatibility

`ci-raw/compatibility-hashes.json` contains SHA-256 values obtained directly from each revision's Git object for all five contract source files, all ten reviewed deployment modules, Foundry configuration, submodule configuration, and the three original toolkit modules. `dependency-tree-pins.txt` captures Git submodule object pins. These are byte comparisons, not runtime execution claims.

**All five contracts and all ten reviewed deployment modules are byte-identical across reviewed HEAD, expected Dev, merge-base/toolkit, and the approved deployment pin.** `foundry.toml`, `.gitmodules`, and the two dependency gitlinks are also identical across all four revisions. Gitlinks: forge-std `f3dae6e6ee381f25eb6a246f7da9b85c91a68219`, OpenZeppelin `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`. Actual TV4 artifact submodule records agree with those pins.

The ten checked modules are the exact set declared in `scripts/sepolia_account_preparation.mjs:14-18`: `governance_sepolia`, `governance_local`, `governance_operations`, `receipt`, `deploy_sepolia`, `check_roles_sepolia`, `preflight_sepolia`, `sepolia_cli`, `check_sepolia_readonly`, and `smoke_lifecycle` (all `.mjs`). The toolkit's runtime guard compares their bytes to `git show e17ef61...:<path>` before importing the reviewed parser/loader (`:30-37`). No guard change is in this PR.

The three toolkit modules `sepolia_account_preparation.mjs`, `prepare_sepolia_accounts.mjs`, and `validate_sepolia_accounts.mjs` are byte-identical between reviewed HEAD, merge-base, and expected Dev. They did not exist at the older deployment pin; their absence there is expected, not a deployment-source mismatch. The focused normalization test's exporter/validator processes run the toolkit files in its own checkout (`tests/sepolia-keystore-normalization.test.mjs:32-40,99,115-119`), rather than launching a distinct original worktree. The byte comparison establishes that these toolkit files still equal `01fe9d0...`; actual cross-worktree human invocation remains unexecuted.

### Unchanged contracts, governance, distribution, and treasury permission contract

- Locked configuration: 50 GOV proposal threshold, quorum 20/100 of fixed 1000 GOV (=200 GOV), timestamp voting delay 60 seconds, voting period 300 seconds, timelock minimum delay 120 seconds; GOV/BUD 18 decimals (`scripts/governance_local.mjs:10-16,382-395`; `contracts/BudgetGovernor.sol:42-44`).
- GOV allocation remains A=400, B=300, C=200, D=100 (`contracts/GovernanceToken.sol:11-22`); BUD total 20000 minted to funding (`contracts/BudgetToken.sol:10`). Treasury seed remains 10000 BUD, only after renounce/delegation/audit (`scripts/governance_sepolia.mjs:209-224`).
- Treasury initial admin has no automatic spending authority; disbursement remains restricted to `SPENDER_ROLE`, with nonzero/non-self recipient, positive amount, once-per-request and sufficient-budget checks before SafeERC20 transfer (`contracts/Treasury.sol:24-43`).
- Final authority remains Treasury admin/spender = Timelock; Timelock self-admin; Governor only proposer/executor/canceller; bootstrap deployer admin allowed only at bootstrap stage (`scripts/governance_local.mjs:418-424`). Remote deployment grants, audits, renounces, audits, delegates, audits and seeds without changing this sequence (`scripts/governance_sepolia.mjs:209-224`).

### Unchanged deployment manifest contract

- Network policy still Sepolia `11155111`, PublicNode, pinned genesis, K=2, manifest format `dao-budget-sepolia-governance-v1` (`scripts/governance_sepolia.mjs:8-11`). Public account-map format remains a separate `dao-budget-sepolia-accounts-v1` schema bound to exact source, named owner, and nine distinct actors (`:17-26`).
- Deployment manifest still includes source/provenance, six testnet-script hashes, roleMap/accounts, locked config, five contracts, receipts, transactions, and `IN_PROGRESS` status (`:72-78,151-154`). Each contract records address, deployment block/hash identity and ABI version (`:199-205`). Journal transaction progression remains AWAITING_SIGNER → SIGNED → SUBMITTED → CONFIRMED_K2; failure remains `FAIL_STOP_NO_AUTOMATIC_RETRY` (`:177-193,230-234`).
- Audit still requires current checkout source/artifact provenance, locked configuration, exact contract set, constructor bytecode, normalized runtime, ABI identifiers, chain/genesis and K=2 (`scripts/governance_local.mjs:318-395`), plus final and tip authority/operation audits (`scripts/governance_sepolia.mjs:81-103`). Public mapping is **not** a deployed-contract manifest and cannot satisfy these requirements.

### Correct comparison to current Dev

`git merge-base HEAD expected-Dev` equals `01fe9d0...`. The actual PR delta from that merge-base contains only eight files: normalization CLI, its suite/helper, public expected mapping, account-preparation guide, and three committed synthetic evidence files. No workflow, original toolkit module, contract, deployment module, or governance/treasury/manifest implementation is changed by PR75.

Direct HEAD-versus-Dev differences in `revision-differences.txt` include newer Dev docs/backend/API/BE06 changes missing from the older branch. They are **not PR deletions or rollback changes**: the tested merge includes current Dev as its first parent. In particular, `indexer/be06/manifest.ts` differs between HEAD and Dev but not between HEAD and merge-base; that is an inherited newer Dev backend manifest change, unrelated to the unchanged deployment manifest contract above. `Dev-runbook-workflow-diff.txt` retains the relevant direct comparison.

## Runbook and expected public mapping

Read only repository runbooks and the expressly assigned public example; did not follow links to human account evidence or private wallet material.

- `docs/examples/sepolia-normalization.expected.json:1-17` has exactly the documented five public top-level fields, chain string `11155111`, deployment pin `e17ef61...`, owner `dung0611`, and nine expected role addresses. Its presence is a public expected-address binding, **not** evidence of derivation, actual exported accounts, signer custody, exclusive use, backup, balance, or funding. The guide explicitly says so (`docs/sepolia-account-preparation.md:240-242`). This worker did not cryptographically validate or compare those addresses to human stores.
- New guide limits normalization to a fresh non-nested destination from an unexported source; validates all nine stores before destination creation; preserves existing bytes/extensions and inserts address metadata only; warns partial write failure must be preserved and not retried over (`:244-266`). These are documented claims, not independently executed findings here.
- Human sequence is normalize → original toolkit export of the new destination → fresh original toolkit validation → public accounts digest (`:268-354`). Distinct source/toolkit/deployment SHA bindings remain documented; no deployment is authorized by normalization or offline validation.
- Current Dev deployment runbook was separately fetched by exact Dev SHA (`ci-raw/Dev-sepolia-deployment.md`), not inferred from PR HEAD's older text. Lines 5-8, 34-43 distinguish toolkit `01fe9d0...` from preparation pin `e17ef61...`, retain owner/operator acceptance but explicitly deny automatic custody/funding/broadcast approval. Lines 147-168 require the final numerical gas/fee budget and explicit user **and** owner authorization; lines 171-184 require actual deployment manifest/final roles and real-time Executed/Defeated evidence.
- PR HEAD's older deployment runbook remains byte-identical to merge-base and deployment pin. Dev's newer owner/preparation notes are inherited when merged; their absence from standalone HEAD is not introduced by PR75.

## Raw evidence inventory and limitations

`ci-raw/` contains:

- `head-runs.json`, `head-check-runs.json`, `pr75.json` (raw GET responses).
- `run-<id>.json`, `jobs-<id>.json`, `logs-<id>.zip`, and `logs-<id>/` (raw run metadata, job metadata, and logs for all three runs; `*.selected.txt` are derived indexes with original log line numbers).
- `artifacts-<id>.json` for all three runs; raw ZIP artifacts `artifact-15701324895.zip` (fallback) and `artifact-15703257132.zip` (TV4 contract evidence), plus selected original commit/version/submodule files extracted from them. No SC10 artifact exists in its raw artifact list.
- `merge-git-commit.json`, `merge-ci-workflow.yml`, `Dev-sepolia-deployment.md`, revision/hash/pin comparisons, and complete command/result indexes.

No remote test rerun or local normalizer reproduction was performed by this worker. Existing author-committed synthetic TAP evidence was not treated as fresh CI proof. CI success establishes the explicitly executed synthetic/local suites on the exact Dev+PR merge, not human-key compatibility, actual custody, chain funding, deployment readiness, or signing authorization. The confirmed actionable gap is omitted normalization-specific CI coverage; runtime security findings are left to the source/security review and separately authorized synthetic checks.
