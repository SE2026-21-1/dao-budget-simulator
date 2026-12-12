> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# Exact source provenance — PR75 / TV1

Review performed in detached isolated worktrees. No production file was edited and the original TV1 working-tree contents/index were not changed. Fetch updated remote-tracking refs in the shared Git object database; `git worktree add` registered the two isolated worktrees.

- Repository: https://github.com/SE2026-21-1/dao-budget-simulator
- PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/75
- HEAD: `c2735ea0d1ef108d68237d5d85800c10cd408e00` — exact expected HEAD.
- GitHub base ref: `Dev`; base tip: `ad92d11dab8c137830a6d78a47d94e4c8db861f1` — exact expected Dev.
- Actual merge-base: `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`. Do not mistake the current Dev tip for this merge-base.
- PR contains one commit above the merge-base: `c2735ea fix(sc10): add verified missing-address keystore compatibility copy`.
- GitHub returned merge candidate `db182521eee4a91bb71acba72f38d2ffc0bb670c`; it is not the reviewed HEAD. CI checkout distinctions are documented separately.
- Deployment preparation pin remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.
- Review worktree: `../source`; original toolkit worktree: `../original` at exact `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`.

## Complete changed-file set (merge-base → reviewed HEAD)

1. `docs/evidence/sc10-keystore-normalization-20261203/README.md` (added)
2. `docs/evidence/sc10-keystore-normalization-20261203/tests.tap` (added)
3. `docs/evidence/sc10-keystore-normalization-20261203/verification.txt` (added)
4. `docs/examples/sepolia-normalization.expected.json` (added)
5. `docs/sepolia-account-preparation.md` (modified; additive normalization section)
6. `scripts/normalize_sepolia_keystores.mjs` (added)
7. `tests/helpers/sepolia-normalization-write-failure.mjs` (added)
8. `tests/sepolia-keystore-normalization.test.mjs` (added)

GitHub reports 8 files, 685 additions, 0 deletions. All eight files were read, not only the PR description or submitted test summary. Related shared preparation/export/validation code, original test file, guards, pinned role parser/keystore loader, runbook/mapping and ethers 6.17.0 JSON-keystore parsing semantics were also inspected.

## Primary raw evidence

- `pr-metadata.json`, `pr-summary.json`: GitHub API response and exact refs.
- `provenance.txt`: timestamp, remote, exact refs, merge-base and both directions of history.
- `pr.patch`: full three-dot PR patch.
- `source-tree.txt`: complete Git tree object inventory.
- `changed-files.sha256`: SHA256 of all changed source files.
- `original-prepare.mjs`, `original-validate.mjs`, `original-shared.mjs`: original public implementation blobs extracted at `01fe9d0`.
- `pinned-compatibility.log`: independently compared pinned bytes (not TV4's claimed comparisons).

The public expected mapping is schema-valid for nine distinct nonzero addresses. It is an operator assertion, not proof of key ownership, custody, funding or accepted deployment inputs. No corresponding human keystore was accessed.
