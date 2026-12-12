# TV4 review/authority audit — 2026-12-09

Repository: SE2026-21-1/dao-budget-simulator. Integration source: `64477556074863d5122dfe76452fbc1b6ba17849`; production source: `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`.

| PR | Observed exact HEAD | Disposition |
| --- | --- | --- |
| [88](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88) | `9939d52a769cbd912557655a1676e1c8dfe18573` | Draft; TV1 exact-head approval, TV2 latest-delta review still requested. Preserve NO_GO/operational authority gates; no Ready/merge/funding/bootstrap. Historical approvals at other SHAs are not transferred. |
| [75](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75) | `a54c712923f089883faa3cff8a5de4bca377959c` | Draft; no exact-head approval. Do not merge or access real keystores. |
| [90](https://github.com/SE2026-21-1/dao-budget-simulator/pull/90) | `e21284ed7b2940f73a67c05f72f4506b9af7c9bb` | Non-draft, observed checks green; no approval. TV2/TV3 review requests already exist. TV4 cannot self-approve. |
| [76](https://github.com/SE2026-21-1/dao-budget-simulator/pull/76) | `990353cc8a5160b45c7f48dc39f7e4badbcf717e` | Exact-head TV2/TV4 approvals, but three Netlify checks failed; merge state UNSTABLE. Body explicitly says no merge requested/performed. Historical PR75 review publication is not current source approval. Left unmerged. |
| [89](https://github.com/SE2026-21-1/dao-budget-simulator/pull/89) | `8d0b54be36e6a31ce49ba966d1ecf08212664d8e` | Draft; TV4 exact-head approval already present. Do not remove owner's draft gate. |

Other TV4-owned SC10 stack PR80/85/86/87 remain Draft. PR52 targets main and is outside authorized promotion scope. No PR was self-approved or merged in this operation. No Dev/main history was rewritten.

## Backend guard

Backend agent trusts CI blob `e97ca24b6d91a8898cc7c949a201ea73ca26b237`; actual Dev CI blob is `211ec772c2cec6410bdfebeb89196b228ebef4ae`. The historical blob comparison shows added Sepolia/QA07 smoke cases, API docs checks, frontend unit/component tests and updated scope wording. Thus `CI workflow changed; operator review required` is the intended fail-closed result, not a transport failure. Neither the existing workflow nor backend trusted identity is changed here. Backend VM remains SHUTOFF.

New frontend policy explicitly pins the reviewed source workflow identity; its example is a candidate for review, not permission to silently update backend trust. A separate frontend-CD test workflow only exercises the new deployment code and Nginx; it duplicates no frontend build.

## Access/authority limits

- Project 1 read/update is blocked by missing `read:project` scope. No token scope refresh or OAuth approval was initiated. Operator may run `gh auth refresh -s read:project` for read-only audit, and separately authorize a `project` scope if board mutations are needed; never paste a token into chat.
- Branch-protection API returned 404 and repository rulesets were empty. This is not used as permission to bypass the team's review policy.
- No GitHub Releases were published. Existing CI artifacts provide bounded retention, not a permanent release archive.
- `.github/workflows/verify-release.yml` exists on Dev, but querying that workflow's runs returned 404 and it is absent from the registered workflow list. No manual verification run is claimed. This operation instead verifies the active CI workflow (`390525997`) and actual successful Dev push run directly.
- Actual approved Sepolia five-contract manifest, matching backend registration/publication and live API/browser acceptance remain unavailable. No wallet/key/funding/transaction operation was performed.
