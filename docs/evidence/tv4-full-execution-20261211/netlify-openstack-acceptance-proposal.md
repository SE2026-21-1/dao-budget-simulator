# Netlify failure and OpenStack acceptance migration — proposal only

No check, workflow, provider configuration, branch protection, DNS or deployment policy is changed by this proposal. PR76 remains merge HOLD while its applicable provider checks fail.

## Current evidence

- PR76 exact source990353cc8a5160b45c7f48dc39f7e4badbcf717e. [Provider deploy6b116d0f194856d840d1fd72](https://app.netlify.com/projects/dao-budget-simulator/deploys/6b116d0f194856d840d1fd72) records failure during preparing repo: `git ref pull/76/head does not exist or you do not have permission`; build/source tests did not execute.
- Read-only `git ls-remote origin refs/pull/76/head` on11December2026 returns990353cc8a5160b45c7f48dc39f7e4badbcf717e. The observation establishes a provider/ref-access discrepancy across those observation times, not the specific GitHub-App permission, cache or provider root cause. No account/installation-token access or provider retry was performed.
- Actual Dev-push4932c1cb2eb596ade87512d082d16858e14056c8 [CI48805581448](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/48805581448) and [fallback48805581588](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/48805581588) PASS. This does not make PR76's separate provider check pass.
- [Read-only origin/public audit](phase-i-infrastructure.md): apex still Netlify; OpenStack preview fixture serves the older approved6447755 source identity. HTTP200 on that fixture is not a preview of990353, a Sepolia live frontend, visual acceptance or a replacement required check.

## Valid decisions

1. Provider owner diagnoses the existing GitHub-App/ref access and obtains a genuine successful check on exact PR76. Keep existing policy unchanged. No dummy source commit or source-level relaxation.
2. Group explicitly approves a deployment-target migration policy and exact scope before changing check requirements. The migration must replace coverage, not waive it. Review a separate workflow/policy change; preserve its review and audit trail. Until accepted and installed, option1's HOLD remains.

## Minimum proposed replacement acceptance

| Gate | Required proof; not a substitute |
|---|---|
| Source | Exact selected app SHA/tree, base/ancestry and independently approved scope. Documentation-only PRs may use a separately reviewed no-runtime-delta policy, not an informal label or missing-check bypass. |
| Build | Locked dependency/toolchain provenance and successful relevant frontend tests/lint/build on that selected source. A backend-green job is insufficient. |
| Artifact | Trusted successful Dev-push workflow/run/job, unique artifact membership, exact size/digest, unexpired metadata and artifact provenance. PR publication SKIP cannot authorize a release. |
| Installed trust boundary | Reviewed root-owned agent/policy, six approved identity fields within the strict16-field schema, real UID/FD/flock/rollback verification. [Prepared migration](frontend-security-migration-preparation.md) is not installation. |
| Served release | Independently compare release/runtime/index/JS/CSS bytes and controlled-transform tree against the approved artifact; verify MIME/cache/deep links/missing/private-route behavior and previous-release integrity. HTTP200 alone does not qualify. |
| Mode | Fixture stays visibly read-only/no-send. Live mode requires actual approved complete Sepolia bundle, five ABI/contract identities, chain11155111, fresh K2/same-H/hash/revision API and wallet/network/transaction guards. Never Anvil fallback labeled live. |
| Human acceptance | TV3/operator verifies the actual selected rendered surface and intended channels. CI or old screenshots do not certify current visual/live acceptance. |
| Operations | Separate installation, one-shot publication, CD enrollment, DNS and release/main approvals. Keep timer disabled until its own grant; preserve credentials cleanup, high-water and rollback. |
| Independent auditability | Immutable commands/exits/versions, artifact and served hashes, timestamps, reviewer conclusions, deviations and rollback evidence. An unreproduced report is labeled accordingly. |

## Required owners and residual risk

Provider/GitHub-App owner controls diagnosis and credentials. Group/maintainer decides the applicable acceptance policy; TV1 security, TV2 artifact/API/intake and TV3 frontend/visual reviewers accept only their explicit scopes. TV4 can prepare source/tests and bounded evidence but cannot grant those decisions. Resource pressure, retained-state continuity, timing uncertainty, absent actual manifest and missing operational authorization remain separate blockers. No target is promoted by writing this proposal.
