# TV1 independent security review — PR80

**Exact reviewed HEAD:** `624d652c9c88d2e9d1079ae354c93d60d14b9ba7`  
**Base Dev:** `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`  
**Disposition:** **REQUEST_CHANGES**, one blocking P2 security finding. This is an independent technical review artifact, not a posted GitHub review or funding/deployment authority.

## Finding

**F80-TV1-01 / P2 — stale current-session canonical K2 verdict.** `scripts/fund_sepolia_native.mjs:224-231`, final gate229 and success230. After receipt persistence, final gate checks source anchor and actor state, but never reobserves the session's transaction receipts. Independent ordered reinclusion of all six same signed envelopes before that final gate preserves state yet leaves only one descendant and changed receipt blocks; production still returns `FUNDED_K2` with stale coordinates. No secret compromise, wrong-recipient transfer or duplicate canonical payment demonstrated. Fix new orchestration by reobserving current-session canonical identities/membership/K2 before success, preserving fail-stop/no-resend. Full preconditions/repro/expected-vs-actual/impact/remediation: `FINDINGS.md`.

This is not a demand that K2 be consensus finality: the changed canonical observation precedes the helper's own final gate and would be visible to omitted rereads. A reorg after the last observation remains an inherent limitation.

## A–F security disposition

| Scope | Result | Qualification |
|---|---|---|
| A Secret boundary | PASS | Synthetic keystore/path/FD3/KDF/errors exercised; trusted host/owner, no reliable JS memory zeroization guarantee |
| B Authorization / signed identity | PASS | Exact raw approvals, pinned CLI source/map/toolkit/deadline/attestations, decoded signed type0 identity and local-vs-returned hash; human authority is asserted, not created by checksum |
| C Durable journal | PASS | Actual file/write/fsync/rename/directory-fsync faults and SIGKILL boundaries; process-level evidence only, not absolute power-loss durability |
| D Canonical K2 / membership | **FAIL** | Individual/inherited-prefix checks reject attacks, but current-session final verdict has F80-TV1-01 |
| E TTL / ambiguous submission | PARTIAL | Detected expiry fail-stops, submitted tx remains observable, no resend; scheduler pause after final deadline sample can cross expiry before dispatch |
| F Explicit remainder authorization | PASS | Exact original context, approved new bytes/deadline, new journal, canonical inherited prefix, exact absolute suffix; owner-approved export completeness remains a trust assumption; D also applies to new suffix session |

PASS is scoped to tested offline boundaries, not blanket approval of PR80, historical modules, contracts or TV2 arithmetic. Full detailed-gas/reserve/cumulative-spend acceptance remains TV2's responsibility; only security bindings were checked here.

## Independent executable evidence

Node v24.15.0/npm11.12.1, locked install with lifecycle scripts disabled in isolated detached worktree. Test processes and children inherit kernel libseccomp socket denial; parent/exec-child EPERM verified. No live RPC, human wallet/private file/backup, real signing, broadcast/funding/deployment, or GitHub mutation.

| Execution | PASS | FAIL | SKIP | Exit |
|---|---:|---:|---:|---:|
| Requested two-file producer suite, independently run at exact HEAD | 172 | 0 | 0 | 0 |
| New journal/TTL/K2 fault probes | 28 | 0 | 0 | 0 |
| New secret/envelope supplemental checks | 59 | 0 | 0 | 0 |
| New canonical/remainder supplemental probes | 33 | 0 | 0 | 0 |

The latter two are explicit script check counts, not Node test-runner case counts. Some probes intentionally assert observed defects or document limitations; green probes do **not** imply green product security. Not a copied/renamed producer suite. Commands, environments, prior harness failures and final raw logs are retained in `COMMANDS.md`, `FAULTS.md`, `raw/`, `secret-envelope/`, `canonical-remainder/`. Earlier harness failures (virtual-clock timing, fixture ordering, type/assertion assumptions) were corrected without changing product source and are excluded as product findings.

No full positive funding CLI run with synthetic map: CLI pins the real public-map digest, deliberately not bypassed. Positive exported production signing/funding/reconciliation APIs were exercised with disposable synthetic accounts. Public preparation module reviewed statically and syntax-checked in CI; no real deployment artifacts or live public refresh executed. Password30s timeout, adversarial same-UID races, power loss, alternate filesystems and high-cost KDF performance were not executed.

## Actual GitHub Actions evidence

| Run | Observed execution | Native-funding evidence |
|---|---|---|
| [47168635544 — TV4 CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47168635544) | pull_request; 10 successful jobs, release publication skipped | No native-funding test selector in actual logs |
| [47168635391 — SC10](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47168635391) | pull_request; successful job; 22 account +172 native tests passed | Both exact native files actually ran; 75 reconciliation +97 funding; five native hashes match exact HEAD |
| [47168635443 — Foundry fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47168635443) | pull_request; 2 installer +182 Solidity tests passed, ABI gate | No native-funding tests |

All actual checkouts are synthetic merge `c0d08ce35e50a89f382c4581974e49dfa10e2447`, parents base/head. GitHub commit API establishes merge tree equals exact HEAD tree `0ce3724b34e51de7845f67b6802789b015544b82`. They are **not** exact-head checkout execution and **not** Dev push. Exact-head local execution is independently proven above. No exact-head GitHub dispatch evidence was found among the requested runs. Minimal future verification: after owner permission and remediation, dispatch only the scoped SC10 workflow on the reviewed final branch SHA; verify checkout equality and both selectors. No broad CI was triggered here.

CI native tests use synthetic providers/keys but have no enforced parent/child network guard. Existing account CLI children have a separate network/signing preload; this must not be claimed for native signer children. Our local independent tests add inherited kernel denial. Full actual logs, checkout/hash/selector/count references and retrieval limitations: `ci/report.txt`.

## Remaining blockers and residual risks

1. Fix F80-TV1-01 and independently rerun its regression against the new exact HEAD before scoped security acceptance.
2. Exact-head GitHub checkout evidence absent; synthetic-merge tree equality is useful but differently labelled evidence. Native CI sandbox enforcement is also absent; neither limitation was hidden as a PASS.
3. Human external funding authority, truthful exclusive-use/off-machine-backup attestations remain outside software proof and pending; checksums cannot supply authority. No offline acceptance permits funding/deployment.
4. Strict expiry is a local sampling policy, not atomic network arrival; suspended processes can cross the last sample-to-dispatch interval. Ambiguity must remain read-only reconciliation, never automatic replay or refresh.
5. Public approved journal must be complete. New SHA of a deliberately truncated export cannot reveal undisclosed offline signatures. Source-journal digest is provenance covered by fresh human approval, not independent authentication of unavailable source bytes.

Evidence integrity/publication screening: `SHA256SUMS`, `scan-report.json`. No publication performed. Original TV1 worktree/evidence preserved. PR remains Draft and Issue20 OPEN at observation; no push/review/approve/resolve/merge performed.

## Explicit execution limits at review close

- **NOT RUN:** full positive human funding CLI, live preparation refresh/RPC, real-wallet/signing/broadcast, deployment, power-loss/corruption experiments, hostile same-UID race experiments, alternate-filesystem matrix, password30s timeout, high-cost KDF performance. No authority or required synthetic-only setup for these was substituted.
- **PARTIAL:** strict TTL dispatch guarantee, filesystem/power-loss durability, exact-head GitHub execution, global native CI network guard. Limits are described above; no blocked procedure was bypassed.
- Supplemental execution is stopped. No completed test is rerun for closeout. Final GitHub read-only observation still reports exact expected HEAD/base, PR Draft/open (`raw/final-pr-state.json`).
