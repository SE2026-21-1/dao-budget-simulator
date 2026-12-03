# TV1 independent PR75 security review — selected public evidence

Reviewed PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/75

- Historical reviewed HEAD: **c2735ea0d1ef108d68237d5d85800c10cd408e00**.
- Expected Dev and publication-branch base: **ad92d11dab8c137830a6d78a47d94e4c8db861f1**.
- Original toolkit / actual merge-base: **01fe9d0d652d02417d87eb871cbd24d0a35eda5a**.
- Deployment preparation source remains **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**.
- GitHub recheck before preparing publication found the same PR75 HEAD/Dev, open PR, no existing independent review/inline comments and no documentation PR for this branch. Later source changes do not inherit this review automatically.

## Disposition and scope

**Official publication disposition: COMMENT / PARTIAL; not APPROVE.** The historical report's **FAIL** is retained: original-exporter compatibility fails for an accepted input (F-02). COMMENT/PARTIAL denotes the GitHub review action and bounded evidence, not a reversal of that finding or approval of the utility.

| Finding | Severity | Verified result |
|---|---|---|
| F-02 | MEDIUM / P2 correctness | Normalizer inserts53bytes without downstream size budgeting: source1MiB normalizes successfully, original exporter rejects oversized output. |
| F-03 | LOW compatibility limitation | Malformed optional x-ethers mnemonic metadata passes normalization/export but fresh original validator rejects; no validator bypass. |
| F-01 | LOW security assurance | Existing green workflows do not run the new normalization suite or include matching path filters. |

No production changes, real-wallet operations, RPC, signing, broadcast, funding or deployment were performed. No custody/exclusive-use/backup/funding/deployment acceptance. No merge. Current TV1 working tree and feature/tv1-sc06 were not changed.

## What is published

This is a deliberately selected, inspected subset, **not** the original archive or all99original files.

- `REPORT.md`, `FINDINGS.md`, `GITHUB-REVIEW.md`: historical report, confirmed findings and original unsubmitted review draft. Publication notices distinguish historical statements from later GitHub publication. The official submitted review uses COMMENT/PARTIAL rather than the original proposed REQUEST_CHANGES action.
- `source-security.md`, `INDEPENDENT-TESTS.md`, `SOURCE-PROVENANCE.md`, `ci-compatibility.md`: detailed historical analysis/provenance/coverage. Static reviewer predictions remain labelled static; coordinator logs independently confirm F-02/F-03.
- `independent-adversarial.mjs`, `independent-guard.mjs`: byte-identical synthetic-only test scripts from the original packet. They generate disposable random wallets, never read operator wallets and never need real secrets. Fixed test password literals are explicitly synthetic-only, intentionally public and forbidden for real use.
- Selected byte-identical original raw logs: `focused-tests.tap`, `independent-tests.log`, `minimal-reproductions.log`, `locked-install-node24.log`, `pinned-compatibility.log`, `syntax-public-map.log`, `test-exit-codes.txt`.
- `MINIMAL-REPRODUCTIONS.md`: expected/actual behavior and reproduction layout.
- `CI-VERIFICATION.json`: derived selection of historical run/job/step identities/statuses and merge parents; not the full original API responses.
- `CI-LOG-EXCERPTS.txt`: selected original log lines with timestamps/source line numbers; not full CI logs. These are historical completed runs, not new test execution.
- `changed-files.sha256`: historical reviewed-source digests, not this publication's inventory.
- `PUBLIC-SELECTION.json`: original/public SHA256 pairs and explicit transformation/redaction categories for selected original artifacts.
- `SECURITY-INSPECTION.md`: inspection method, synthetic exception, exclusions and limitations.
- `SHA256SUMS`: new public inventory; covers every file here except itself.

Original local evidence is retained unchanged. Documents with notices/redactions are **not byte-identical to originals**. `PUBLIC-SELECTION.json` records both hashes; selected unmodified scripts/logs explicitly record equality. Local absolute workspace/uid details were removed where unnecessary. New publication-specific files have no claim of historical byte identity.

References in historical documents to unpublished `ci-raw/` ZIPs/full APIs, local environment/provenance/patch/tree dumps, original source copies or early harness-error logs refer to the retained local packet. Public substitutes are the selected CI JSON/excerpts and exact GitHub source/run links. Their absence from this subset is intentional, not evidence loss or a claim that redacted/excerpted bytes equal original bytes.

## Historical execution — not rerun for publication

Previously completed: locked Node24.15.0/ethers6.17.0 install, **33/33focused tests**, **13baseline independent groups**, full and minimal characterization confirming F-02/F-03. Characterization exit0 means the bugs reproduced, not that product compatibility passed. Current publication only inspects/hashes evidence, checks script syntax, verifies documentation scope and GitHub readback; it does not rerun the tests/audit.

CI associated with the exact reviewed HEAD:

- [TV4 CI47073351968](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351968)
- [SC1047073351957](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351957)
- [Foundry fallback47073351838](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351838)

All succeeded on actual merge checkout **db182521eee4a91bb71acba72f38d2ffc0bb670c**, whose parents are exact Dev+reviewedHEAD. SC10 ran22legacy tests, not the11new normalization tests. No green badge is treated as proof of properties those jobs did not exercise.

## Verify public bytes

From this directory:

```bash
sha256sum -c SHA256SUMS
```

The immutable evidence commit and documentation PR are linked in the official PR75 review. The directory cannot embed its own future Git commit hash without a circular reference; use the exact commit URL in that review.

## TV4 next steps

Address F-02 using projected final byte size before decrypt/destination creation; cover exact-limit/first-over-limit/no-growth cases. Resolve or explicitly narrow/harden F-03 extension compatibility while retaining mandatory fresh original validation. Add normalizer suite/syntax/path coverage for F-01. Keep original consumer size/permission/ownership/KDF/role/address/MAC guards, no-overwrite/exclusive-create, original-byte preservation, FD3/4 transport, sanitized errors and offline/no-signing invariants. Do not weaken validation or strip preserved crypto/extensions simply to make tests pass. Supply a new exact HEAD and focused synthetic regression/CI evidence for review; no real-wallet action or deployment acceptance is implied.
