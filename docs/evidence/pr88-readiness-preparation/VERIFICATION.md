# Observed verification — public preparation delta only

Starting actual helper/remote b90853f3abdcd925846c36ef93dfb14b3f1a353d; existing PR88 branch/base verified. Node24.15.0 executable `/home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node`, runtime SHA256d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c. No applicable AGENTS.md; initial checkout clean. No actual private store, wallet, authority, RPC, DB, installation, app runtime or real transaction accessed.

## Preparation and source validation

1. `node docs/evidence/pr88-readiness-preparation/prepare-profile.mjs`: **exit0**. Creates separate profile-candidate/profile-semantic-diff/profile-provenance JSON using the reviewed builder and exact pinned actual public inputs. Full diff contains only /format and /policy/ttlSeconds. Candidate SHA25671fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a; accepted profile8c15c49b…184d unchanged. No synthetic candidate substitutes, live authority or estimate/state regeneration.
2. Existing `sc10_case_cli.mjs profile` then `validate`: **exit0**, raw output in `offline-cli-first.txt`; CLI-produced bytes compare identical to the persisted candidate. This exercises the actual reviewed CLI/source verification, not a mocked intake. It checks the unchanged ten deployment helper modules and `loadProject` provenance/artifacts against the existing local D checkout `/home/ptdung/dao-sc10-deploy-e17ef61` at exacte17ef61a8a51518005c38b0808cdc06fe7a68bbf. No rebuild, estimate, chain call or accepted campaign run.

The checkout/public evidence parent paths are group-writable775 on this preparation host. Rather than weakening `readPublic` or chmodding existing directories, the CLI received byte-identical **public-only** copies in an owned `mktemp -d /tmp/sc10-readiness-public-cli-XXXXXX`0700 directory with0600 files, removed by the invocation's cleanup. This was not an actual-case private store or installed setup. Candidate generation does not change that installed path/binding conflict.

Exact command shape (the recorded run used the existing Node executable above and one owned temp directory; no unfilled input is needed):

```sh
node scripts/sc10_case_cli.mjs profile \
 --case-id sc10-new-20261205t083534z \
 --accounts "$stage/accounts.json" --basis "$stage/basis-report.json" \
 --provenance "$stage/artifact-provenance.json" --manifest "$stage/simulation-manifest.json" \
 --approve-accounts-sha256 9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac \
 --approve-basis-sha256 a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e \
 --approve-provenance-sha256 db0807805ee4746bf040c55cc114788201f77937d7227b28b23b4d285b8bc773 \
 --approve-manifest-sha256 40371e32af1b2f1da962ae54dd4ef8ad1d2afded39ba9f5cf7ffc53fd613fee5 \
 --source-root /home/ptdung/dao-sc10-deploy-e17ef61 --output "$stage/cli-profile.json"
cmp "$stage/cli-profile.json" docs/evidence/pr88-readiness-preparation/profile-candidate.json
node scripts/sc10_case_cli.mjs validate \
 --profile "$stage/profile-candidate.json" --accounts "$stage/accounts.json" \
 --approve-profile-sha256 71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a \
 --approve-accounts-sha256 9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac \
 --source-root /home/ptdung/dao-sc10-deploy-e17ef61
```

`$stage` means the freshly created owned public-only directory described above, populated with byte-identical copies of the five digest-verified evidence artifacts; it is never an operator/private-store path. The ephemeral random suffix is intentionally not an installation instruction. Operator paths for the separate fake-overhead tool are explicitly verified/qualified in TIMING.md.

## Focused checks after final code edits

```sh
node --test --test-concurrency=1 \
 tests/sc10-readiness-profile.test.mjs \
 tests/sc10-readiness-bindings.test.mjs \
 tests/sc10-case-profile.test.mjs
```

**Exit0:19PASS/0FAIL/0SKIP/0CANCEL**, raw `focused-first.txt`. This is11new preparation/binding edge cases and8related profile cases, not19new independent production scenarios. No rerun. Disposable stores are explicit synthetic dependency injections; no authority producer, RPC, signer or actual ledger is involved in binding tests. Refusals compare retained bytes, inodes and directory membership, not only throw/no-throw.

`node --check` for the new preparation module and both new test files: exit0. Workflow YAML parse plus new command membership, preparation JSON parsing, scoped whitespace and `git diff --check`: PASS/exit0. No whole-repository typecheck/build or unrelated suite; existing production modules are unmodified and the changed artifact is offline behavior rather than a TypeScript refactor.

`downstream-check.txt`: **exit0**. Independent cross-source checks bind the candidate raw hash/network/genesis/source, all5 ABI/source/artifact/creation-index mappings to current `SPECS` and profile provenance, exactly4 raw roles, every candidate JSON pointer, unchanged governance voting period300 (not authority TTL), non-authorizing flags and every unobserved actual field remaining null. No manifest, SQL registration or runtime config was synthesized from predicted addresses. The preparation JSON is a requirements contract, not claimed runtime data.

## Integrity, historical evidence and external status

SOURCE.SHA256SUMS covers the preparation helpers/tests, reviewed source dependencies, relevant unchanged downstream consumers and current docs/workflow/packet manifest. The new SHA256SUMS binds public candidate/diff/provenance, requirements/procedures, raw verification outputs and the original GitHub body snapshot. The generated integrity log is excluded from its own manifest to avoid self-reference. Current wrapper packet and historical evidence manifests are verified independently. Historical SOURCE inventories continue to describe their original snapshots; changed documentation/workflow bytes are not mislabeled as corruption or as current-source matches.

Historical298/299 remains untouched and was **not rerun**. Technical reviews do not classify it as a blocking production finding, and no precise original cause or flake fix is claimed. No executor/clock/scheduler/timer, deadline/margin, K2/fee/gas/reserve/accounting, authority format, F88/FD or fence/no-resend/HOLD behavior changed. No local overhead smoke/calibration or full lifecycle/contract/frontend/backend/deployment campaign was repeated.

Automatic CI results and new associated HEAD versus actual push/synthetic merge checkout are read after normal push; do not add repeated populations or create another commit solely to record CI. PR88/Issue20 bodies are updated only after exact HEAD is known, preserving originals in `github-metadata-before.json`. No comment/mention/review request, Ready/merge/issue closure. Read-back results are reported separately without rewriting tested HEAD.

**PREPARATION_COMPLETE_PENDING_OPERATIONAL_DECISION; TIMING_NO_GO.** No missing public artifact blocks preparation. Remaining gaps are explicitly scoped actual-state/timing/binding/operational and downstream acceptance inputs, not silently completed implementation or a request to reopen accepted custody/numerical/source policy.
