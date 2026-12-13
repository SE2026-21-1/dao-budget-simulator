# Exact source provenance

Observed GitHub PR80 through authenticated read-only `gh api`; timestamp is `raw/observed-at.txt`.

| Identity | Actual verified value |
|---|---|
| PR80 open/Draft HEAD | e844f8a644019f6182d7a3b3fca3382aa8155272 |
| Single direct parent / previously reviewed HEAD | 624d652c9c88d2e9d1079ae354c93d60d14b9ba7 |
| PR base Dev | 89a3f790c7d4995e51ca459bd3cc5f6c2e555a10 |
| Deployment source pin, unchanged | e17ef61a8a51518005c38b0808cdc06fe7a68bbf |
| Detached remediation worktree | /home/nvdungmim/projects/pr80-tv1-remediation-worktree-e844f8a |
| Original evidence, read-only | /home/nvdungmim/projects/pr80-tv1-security-624d652-20261204 |

Expected and fetched identities matched, so the requested remediation is applicable. `raw/commit.txt`, `parent.txt`, `pr80.json`, `source-shas.txt`, `changed-files.txt`, `remediation.diff` retain exact source provenance. Git fetch was limited to requested HEAD/parent and Dev; no checkout of the user's `feature/tv1-sc06` branch. Its pre-existing untracked `docs/report/` was left untouched. Worktree creation was detached. No source edits, commits, pushes, GitHub reviews, thread resolutions, approvals, merges or workflow dispatches.

Exactly six changed files: docs/sc10-native-funding-human.md; docs/sc10-native-funding-reconciliation.md; scripts/fund_sepolia_native.mjs; scripts/reconcile_sepolia_native_funding.mjs; tests/sepolia-native-funding.test.mjs; tests/sepolia-native-funding-reconciliation.test.mjs. See DELTA-REVIEW.md for scoped analysis and excluded TV2 nonce disposition.

Official original review and TV4 remediation comment were retrieved to raw/original-review.json and raw/tv4-remediation.json. [Original PR81 evidence](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81) remains referenced, not copied. PR81 API metadata retained only for linkage. Issue20 was observed OPEN. The previous local evidence and historical modules were not modified.
