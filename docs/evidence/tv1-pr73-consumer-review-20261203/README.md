# TV1 — PR73 independent consumer review evidence

**Disposition: COMMENT / PARTIAL. Two P2 findings remain open.** This documentation-only packet publishes the completed independent review, not a new test run, a remediation, full SDK/PR approval, merge authorization, or release/live-chain acceptance.

## Source binding

- Reviewed PR73 commit: `614b09550a4057ff16f562df89ed5f7dd641777f`.
- Focused consumer delta: `d2a325fa7ba238ccada215e547aa363ee519cf16..614b09550a4057ff16f562df89ed5f7dd641777f`.
- Integration parents: PR69 `b1f9076e6f573061a7d1ea656eec0205a2f48caf` and PR62 `0dde7d3935fb761854de9a5d6df98ebc7a8fba17`.
- Documentation branch created from actual Dev `ad92d11dab8c137830a6d78a47d94e4c8db861f1`.
- PR73 and Dev still reported those exact SHAs during publication preflight. See [publication provenance](publication-provenance.json).
- Historical PR CI executed synthetic merge `d40bc2a092687b21efd4c9074b2cd0f7217c150a`, not the isolated local reviewed HEAD. See [CI merge provenance](ci-merge-provenance.json).
- This branch does not contain the PR73 consumer implementation. Evidence of `614b095...` is not evidence that Dev or a later PR73 HEAD has passed these checks.

## Report and handoff

- [Full report, both findings, commands/results and limitations](REPORT.md).
- [User-approved original GitHub review draft and inline comments](GITHUB-REVIEW.md).
- [Independent consumer state/security source review](consumer-static.md).
- [Independent SDK semantics review](sdk-semantics-review.txt).
- [Security inspection before public upload](security-audit.json).
- [Publication SHA-256 inventory](SHA256SUMS.json).

`REPORT.md` is a byte-identical publication of the original local `REVIEW.md`; the filename is the only mapping. [Original evidence inventory](original-evidence-sha256.json) retains that original filename. Other selected original payloads are copied unchanged, including failures. Local `/tmp/...` references and statements such as “not submitted” or “not published” in the archived report/draft describe their original creation time, not a claim that this packet is still unpublished. Public immutable report/evidence links and reviewer mentions are added to the actual GitHub handoff without rewriting the approved historical draft.

## Findings requiring TV3 remediation

1. **F73-TV1-01 / P2:** direct SDK source import requires root `ethers`; frontend CI installs only frontend dependencies. Clean frontend-only build and actual CI fail TS2307. [Clean build failure](frontend-clean-build.log), [actual CI log](ci-frontend-raw.log), [build after root install](frontend-build.log).
2. **F73-TV1-02 / P2:** Add plan → delete an original plan → Add plan generates two `Kế hoạch 3` names and SDK rejects the whole comparison. [Actual browser reproduction](browser-plan-name-collision.json). Keep SDK duplicate-name validation; generate an unused default name and add the focused regression.

## Completed verification evidence — not rerun during publication

| Scope | Recorded result | Payload |
|---|---|---|
| Root dependency install/typecheck/build | Exit 0 | [install](root-install.log), [typecheck](root-typecheck.log), [build](root-build.log) |
| Simulator suite | 146 PASS / 0 FAIL / 0 SKIP | [log](simulator-tests.log) |
| Full frontend suite | 665 PASS / 0 FAIL / 1 existing opt-in live SKIP | [log](frontend-tests.log) |
| Frontend lint/build after both installs | Exit 0; retained warnings | [lint](frontend-lint.log), [build](frontend-build.log) |
| Treasury differential | 10 Node PASS = parent + 9 Foundry VM campaigns | [local log](differential-local.log) |
| Independent adversarial A–H | PASS; 71 expected rejections; 34 prefix checks | [original executable](sdk-adversarial.mjs), [stdout](sdk-adversarial.stdout.json), [stderr](sdk-adversarial.stderr) |
| Financial JSON download | Three complete parsed-result equalities PASS | [comparison log](download-complete-equality.log), [wei](download-wei.json), [cumulative](download-cumulative.json), [signed](download-signed.json) |
| Source continuity | Eight SDK blob pairs identical; production boundary unchanged | [proof](source-continuity.txt) |
| GitHub CI | Frontend FAILURE; simulator/differential/container SUCCESS | [frontend](ci-frontend-raw.log), [simulator](ci-simulator.log), [differential](ci-differential.log), [container](ci-container.log) |

Counts above are separate executions/scopes, not additive unique-test totals. Local Docker/Podman was unavailable; actual CI image/Compose success is not relabelled as local execution. No production code, assertions, timeouts, lockfiles, workflows or deployment settings were changed to publish this packet. No completed tests were rerun.

## Browser evidence

Matching deploy preview: [Netlify metadata](netlify-deploy.json) binds deploy `6b10fa8e79feb3a970f174d6` to reviewed `614b095...`.

- [State transitions](browser-state.json), [default-name collision](browser-plan-name-collision.json), [additional outcomes](browser-additional-outcomes.json).
- [18 preset/viewport observations](browser-viewports.json), [wide cumulative totals](browser-cumulative.json).
- [Keyboard](browser-keyboard.json), [direct-route/reload](browser-reload.json), [one-wei download observation](download-wei-proof.json).
- [Startup network metadata](browser-startup-network.json) includes Netlify-injected collaboration/telemetry; [consumer interaction interval](browser-interaction-network.json) contains no requests. Do not claim zero network for the entire hosted page or isolation from inherited global wallet behavior.
- [Desktop screenshot](preview-desktop.webp), [mobile screenshot](preview-mobile.webp), [retry result screenshot](preview-retry-results.webp).

No real wallet, private key, seed phrase, protected endpoint or live funds were used. Browser checks are bounded automation, not human visual acceptance, configured-wallet/live-chain acceptance or complete accessibility certification.

## Retained harness failures and reproduction constraints

- [Initial adversarial harness failure](sdk-adversarial.harness-fixture-mismatch.stderr) compared different opaque request-ID fixtures; the product was not changed. The final script and passing stdout preserve the corrected fixture alignment.
- [Initial browser import selector mismatch](browser-import-initial-selector-mismatch.json) is not the final one-wei download proof. The corrected import/download and complete equality evidence are separate above.
- Zero-byte `.stderr`/`.stdout` artifacts intentionally retain empty streams; they are not missing evidence.
- The original independent script imports `/tmp/tv1-pr73-review/...` and records that exact source binding. To reproduce later, create a separate checkout of `614b09550a4057ff16f562df89ed5f7dd641777f` at that path, install its locked root dependencies with Node 24.15.0, and run `node --import tsx /absolute/path/to/this/packet/sdk-adversarial.mjs` from that reviewed checkout. Do not import SDK code from this Dev-based documentation branch or relabel results as a newer HEAD. No reproduction was run for publication.

## Publication data handling

Only review artifacts, public GitHub/Netlify metadata, already-masked CI logs, synthetic financial identifiers and three inspected application screenshots are included. Raw browser headers/bodies, credentials, cookies, wallet profiles, runtime configuration and unrelated PR62/69/70 discussion dumps are not included. Source paths and public deployment/request identifiers are provenance, not access credentials. The synthetic `SECRET_URL` string in the independent script is an error-sanitization test sentinel, not a real endpoint.
