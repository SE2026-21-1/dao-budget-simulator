# TV1 independent PR80 security review — public evidence

Reviewer: **nvdungmim (TV1)**. Publication explicitly authorized by the owner after completion of the independent review. **REQUEST_CHANGES**: blocking **F80-TV1-01 / P2**. @dung0611 @daongocuong: please coordinate remediation and the independent arithmetic review without treating this packet as spending authority.

## Applicability

- Reviewed PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/80
- Exact reviewed and publication-time GitHub HEAD: `624d652c9c88d2e9d1079ae354c93d60d14b9ba7`.
- Base Dev at review/publication: `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`.
- One commit, nine changed paths; no additional HEAD delta at publication check. A later source change requires separate reassessment; this is not prospective acceptance.
- Deployment pin remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; public-map SHA256 remains `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`; deployment operator dung0611.
- Documentation-only publication based on Dev. No production source, contracts, historical evidence or deployment pin changed. Original TV1 worktree and its pre-existing untracked documentation were left untouched.

## Finding and dispositions

[FINDINGS.md](FINDINGS.md) records F80-TV1-01, source `scripts/fund_sepolia_native.mjs:224–231` (final gate229, success230): the batch can return `FUNDED_K2` from stale current-session receipts after ordered canonical reinclusion visible before the final gate. Impact is incorrect canonical confirmation/handoff, not a demonstrated key leak, wrong recipient, duplicate canonical payment or automatic deployment. Reobserve session identities, canonical receipt membership and two descendants before success; fail-stop/reconcile without resend. K2 is an observation, **not consensus finality**.

| Scope | Result |
|---|---|
| A Secret boundary | PASS, trusted-host/owner assumptions |
| B Authorization / signed identity | PASS, explicit human authority assumed |
| C Durable journal | PASS, process-level only |
| D Canonical K2 / membership | FAIL, F80-TV1-01 |
| E TTL / ambiguous submission | PARTIAL, final deadline sample-to-dispatch suspension gap |
| F Explicit remainder authorization | PASS, complete owner-approved export assumed; D also affects new suffix sessions |

This is scoped security review only, not blanket PR80 approval or TV2 arithmetic acceptance. No funding/signing/deployment authority, approve or merge is granted. PR80 remains Draft and Issue20 OPEN at recorded observation.

## Evidence map and attribution

- [REPORT.md](REPORT.md): original completed report, including explicit PARTIAL/NOT RUN.
- [PROVENANCE.md](PROVENANCE.md), [source.json](source.json): original source provenance/PR description and complete delta inventory.
- [COVERAGE.md](COVERAGE.md), [FAULTS.md](FAULTS.md), [COMMANDS.md](COMMANDS.md): security invariants, A–N fault boundaries and already-executed commands.
- [raw/producer.tap](raw/producer.tap): **independent TV1 local exact-head** execution of the two existing producer files:172PASS/0FAIL/0SKIP, exit0. Separate from TV4's producer report.
- [raw/journal-ttl.tap](raw/journal-ttl.tap):28 final Node test cases PASS, exit0. [raw/journal-ttl-initial.tap](raw/journal-ttl-initial.tap): earlier27PASS/1FAIL harness attempt, retained and explained, not a product finding.
- [secret-envelope/review.json](secret-envelope/review.json) and final logs:59 script checks PASS, exit0; [canonical-remainder/disposition.json](canonical-remainder/disposition.json), [results.json](canonical-remainder/results.json) and final logs:33 script probes PASS, exit0. These are not additional Node test-runner counts. Defect/limitation probes intentionally assert observed behavior; green harness is not product acceptance.
- [ci/report.txt](ci/report.txt): actual GitHub run/job log review, all12 successful jobs' raw logs and relevant API records. SC10 run47168635391 actually ran both native files (75 reconciliation +97 funding =172PASS); TV4 run47168635544 and Foundry fallback47168635443 did not. Checkout was synthetic merge `c0d08ce35e50a89f382c4581974e49dfa10e2447`, tracked tree equal to reviewed HEAD, **not exact-head GitHub execution or Dev push**. Native CI has no enforced global parent/child network guard. Account CLI preload coverage must not be relabelled native guard coverage.
- [GITHUB-REVIEW.md](GITHUB-REVIEW.md) is the **original pre-publication draft**, preserved unchanged. Statements such as “not posted/no publication” in captured original artifacts describe their review-close time; this index records the later owner-authorized publication. The official review is posted separately on PR80.
- `publication-state.json` records the later live HEAD/base/Draft check. `scan-report.json` screens exactly this curated public packet; `SHA256SUMS` covers its files, excluding itself.

## Publication minimization and execution limits

This packet is a curated documentation/log subset of local evidence `/home/nvdungmim/projects/pr80-tv1-security-624d652-20261204`. Original evidence remains unchanged. No new security tests, reruns, live RPC, workflow dispatch or continuation of blocked activity occurred for publication.

Executable fault-injection/probe/fixture/guard scripts, detailed synthetic RPC traces, complete source diff, redundant archives, and initial secret/canonical harness debug logs remain **local only**. No synthetic private keys, keystores, password input material or raw signed transaction bytes are selected for publication. References to these local artifacts in historical reports are not claims that they are included here. The initial harness errors and corrections remain disclosed in the reports; only final secret/canonical logs are published. The original `SHA256SUMS` and scan output are not reused: this publication has its own manifest and scan.

**NOT RUN:** full positive human CLI with real pinned map; live preparation/RPC; real-wallet/signing/broadcast/deployment; power-loss/corruption tests; hostile same-UID filesystem races; alternate-filesystem matrix; password30s timeout; high-cost KDF performance. No safety boundary was bypassed to fill gaps.

**PARTIAL:** strict TTL dispatch guarantee; filesystem/power-loss durability; exact-head GitHub execution; native CI global network guard. Public journal completeness and external human authorization remain trusted-human assumptions. Checksums establish identity, not authority. Post-observation reorgs remain possible.

Remaining blocker: remediate F80-TV1-01 before scoped acceptance; any new HEAD needs separate review. No additional verification is performed by this documentation publication.
