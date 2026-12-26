# Pre-publication public evidence security inspection

## Decision and boundary

Selected publication bytes were inspected before push. This is a deliberately minimized subset, not an upload of the original archive/99files. Original local evidence was preserved and its original99-entry SHA256 inventory verified successfully before selection. Historical tests/audit were not rerun for publication.

No human wallet, private key, seed phrase, keystore, credential store or unrelated private directory was searched/read. Inspection was limited to the existing review packet and the exact selected public outputs. GitHub authentication is used by gh without retrieving, printing or publishing its credential values; no authorization headers/auth config are included.

## Inspection method

1. Read selected documents, authored test scripts and complete selected successful/failure output logs. Compared scripts/logs to the reviewed originals by SHA256; unchanged items are marked byte-identical in PUBLIC-SELECTION.json.
2. Scan every selected UTF8 file for GitHub/cloud token formats, private-key PEM headers, concrete Basic/Bearer authorization values, credential-bearing URLs, keyed RPC URLs, concrete sensitive-environment assignments and unnecessary local absolute paths. Examine generic64hex candidates rather than assuming every hash-shaped string is harmless.
3. Classified retained64hex values: original/public file SHA256 digests, reviewed-source digests, expectedMapSha256 synthetic-map digests and the public pinned OCI image digest. No concrete private-key scalar or actual encrypted V3 keystore is included. Source code constructs keys/ciphertext at runtime; documentation extension snippets are minimal malicious synthetic metadata, not wallet files.
4. Selected CI metadata projects only public run/job/step names, SHAs, result/status/timestamps/URLs and merge parents. CI excerpts retain only exact identity/commands/results, not full setup/environment/authentication blocks.
5. New publication notes, security record and inventory are included in the final whole-subset scan/integrity check. This is evidence hygiene, not a universal proof that pattern matching can identify every secret format.

## Synthetic-only exceptions — intentionally public, never usable as real credentials

The unchanged adversarial script contains only these fixed test password literals:

- `TV1-SYNTHETIC-bootstrap-741!`
- `TV1-SYNTHETIC-demo-852!`
- `TV1-wrong` (negative test input)

They protect only disposable randomly generated test wallets, are public synthetic-only fixtures and must never be reused for real wallets/accounts. No generated private keys or mnemonic phrases are persisted in these artifacts. Logs include public addresses of disposable synthetic wallets and synthetic owner `TV1-independent-SYNTHETIC`; these addresses are not actual deployment/custody inputs. The script's secret-scanning assertions refer to runtime wallet.privateKey/mnemonic values but do not print their contents.

No other password value, human seed phrase/private key/keystore, RPC credential, GitHub token, actual authorization header or sensitive environment value was found in the selected public outputs. Credential-related API/variable names in source/prose are not credential values.

## Redactions and byte-identity claims

- Historical documents receive a publication preface to scope original "not submitted"/"no GitHub write" statements to the original review stage.
- One isolated absolute source-worktree path is replaced by `<ISOLATED_REVIEW_SOURCE>`; unnecessary fixed local uid details in narrative are replaced by an unprivileged-uid description. Original strings are not repeated here.
- PUBLIC-SELECTION.json lists original/public hashes and redaction categories/counts. Modified document hashes differ intentionally; **redacted/noticed bytes are not claimed identical to originals**.
- Selected test scripts and final raw logs have no redactions and retain exact original bytes. Public SHA256SUMS is new and covers only this public directory, excluding itself.

## Deliberately excluded original artifacts

- Original tar archive, full99-file inventory and runtime archive/OS/uid snapshot: unnecessary bulk or local-machine detail. Original complete inventory remains local; source/public digest pairs suffice here.
- Full CI log/artifact ZIPs, action environment/authentication/setup sections and full raw API/check-run responses: excessive scope, runner/auth/environment detail not needed for findings. Publish projected public status fields and selected identity/result excerpts instead.
- Local provenance/git tree/patch dumps, original source copies, workspace-creation logs and runtime download manifest: redundant with exact immutable GitHub source/run links; may reveal local paths.
- Initial missing-runtime install failure, earlier baseline-only logs and the early harness path-join assertion failure: unnecessary duplicates/stack paths. The final report still discloses the harness-only correction; only final successful baseline and actual defect reproductions are selected.
- Full original compatibility hash objects/workflow/runbook copies: reference historical exact source/CI links and summarized evidence instead.

Exclusion is minimization, not a claim that an excluded file contains a real secret. Originals are unchanged. References to excluded local artifacts in historical documents are explained by README.md; do not interpret them as publicly available files.

## Remaining limitations

Review remains limited to historical HEADc2735ea0d1ef108d68237d5d85800c10cd408e00 and its documented synthetic/host assumptions. Pattern scans cannot prove absence of unknown secret encodings; safety also relies on synthetic-only fixture provenance and manual content inspection. No foreign-owner/ACL/hostile-race/crash/custody/funding/deployment acceptance is added by publication. No real-wallet normalization, live RPC, signature, broadcast or merge is authorized by this evidence.
