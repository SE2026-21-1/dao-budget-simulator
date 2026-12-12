# PR91 TV1 security remediation — candidate, not approval

Reviewed baseline `1c09d7989bc46656473076e5959eb52afd0fe17e`; TV1 REQUEST_CHANGES identifies TV1-91-01(P1) and TV1-91-02(P2). Findings are accepted as demonstrated trust-boundary defects; passing baseline27tests was not proof against a hostile worker. Historical evidence and deployed source tuple remain unchanged.

## TV1-91-01: root authorization is protected policy, not worker metadata

Supervisor now requires the complete six-field worker identity with exact types and no missing/extra fields, comparing SHA/runID/artifactID/digest/runNumber/size byte-for-byte to protected operator policy before any release path construction/extraction/promotion. It reconstructs the identity from that policy. Existing archive hashing therefore uses the policy-approved digest and size. High-water receives only `approved_run_number`, not a worker-selected number.

Policy adds mandatory `approved_run_number` and `approved_size`; current candidate values463 and638656 are independently observed GitHub run/artifact facts already recorded by TV1 and original evidence. Old policies without these fields fail closed; no automatic metadata migration from worker output. Existing installed VM policy/agent are not silently replaced by this source commit. Timer remains disabled and token absent; no network-worker apply is performed while awaiting review.

The hostile-worker regression uses actual fork/pipe and production supervisor/state logic with disposable fake credential/UID ownership adapters only. It first creates a current release, then attempts combined forged artifact1199/run999/differentJS plus individual SHA/run/artifact/digest/high-water/size, missing/extra schema and bool-vs-int substitutions. Every rejection must preserve exact state/current and leave no journal. A separate same-length forged-byte case retains the approved identity but changes archive bytes; policy-bound archive rehash rejects it and preserves current.

## TV1-91-02: close inherited lock and all nonallowlisted descriptors

Before UID/GID drop/network code, child closes all inherited descriptors except0/1/2, the unlinked archive FD and result-pipe FD. The supervisor read pipe, deployment flock, maintenance/shared locks and incidental descriptors are not retained. No reliance on close-on-exec or UID drop to revoke open-file-description authority.

Regression runs an actual hostile child searching `/proc/self/fd` for `.lock` and attempting LOCK_UN if found. With parent still inside production `locked()`, a separately opened FD must remain blocked by `LOCK_EX|LOCK_NB`. Worker still returns via real archive/pipe channels. HTTP fixture is stopped before fork to match the production single-threaded supervisor and avoid multithread-fork ambiguity.

## Executed verification after final source edit

`python3 -B -m unittest discover -s deploy/frontend/cd -p 'test_*.py' -v`: **30PASS/0FAIL**,11.669s, Python3.12. Bash syntax checks on both installer/maintenance scripts and systemd-analyze verify service/timer: PASS. No build/full app suite/real credentials/remote probe required for these source changes. CI on the new pushed exact HEAD is tracked in PR checks separately; old1c09 CI/approval cannot be reused for this delta.

**IMPLEMENTED / TESTED**, not reviewer-RESOLVED/APPROVED/MERGED or DEPLOYED. No claim of actual preview compromise. New exact-HEAD review requested; reviewer owns thread resolution. Current app remains merged Dev6447755 fixture; backend trust/workflows/tunnel/DNS/security-update configuration are unchanged.
