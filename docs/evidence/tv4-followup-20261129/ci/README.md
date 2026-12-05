# GitHub CI — actual checkout proofs

These JSON records are newly collected GitHub API/job-log excerpts and hashes, not new local execution or rerun of CI. Each executed job's actual `git log -1 --format=%H` output was inspected, not just run eventHEAD. Full job logs were read privately; only checkout excerpts/logSHA256 and applicable container step results are published. API metadata and meaningful ancestry/scope were checked before merge; raw historical packets unchanged.

| Stage | Event HEAD | Actual job checkout | Result |
|---|---|---|---|
| PR65 current base,46260680110/46260680033/46260680057 | ca7109fb1853eb3df7eee128e6f20b9d58f48326 | ce74ee85e548107a8fe10ac0621f7940cb6af466; parents498fcf5+ca7109 |12executed SUCCESS; expected publishSKIP; actual container build/Compose SUCCESS |
| PR65 postmerge push,46261566620/46261566631 |14d456de25c1827190bab8ba8aa9112d43821095| same14d456de25c1827190bab8ba8aa9112d43821095 |12executed SUCCESS, including container/Compose/publish |
| PR68 current base,46261955099/46261955139 |f24de9242ddb2432a7b45785e5208de23fb1c30b|a9c68eb78ead97c9f7dd3ca2043ec5279dc73a02; parents14d456d+f24 |11executed SUCCESS; expected publishSKIP; actual container/Compose SUCCESS |
| PR68 postmerge push,46262974928/46262974920 |cdc4a313392e3694f67bec87d051c46772a733ea|samecdc4a313392e3694f67bec87d051c46772a733ea|12executed SUCCESS, including container/Compose/publish |
| PR69 current base,46264306353/46264306352 |fc2fa499679f5ae4efaae6fb0c61144bcbce786b|9e9a96dfee83e0d84677126beac8b16960282b8f; parentscdc4a31+fc2fa49, tree6dd103efdfa867dab690efc0f0f8dec79e764734|11executed SUCCESS; expectedpublishSKIP; actual container/ComposeSUCCESS; external peer remainsPENDING |

[PR65 current](pr65-current-base-checkouts.json), [postmerge](pr65-postmerge-checkouts.json), [scope](pr65-premerge-scope.json), [merge API response](pr65-merge.json); [PR68 current](pr68-current-checkouts.json), [postmerge](pr68-postmerge-checkouts.json), [scope](pr68-final-scope.json), [merge API response](pr68-merge.json).

[PR69 actual checkout proof](pr69-current-base-checkouts.json) and [collector invocation correction](pr69-collector-note.json): first local collector call passed virtual merge SHA as its eventHEAD argument and failed its own metadata assertion, exit1 before collecting job proof. Corrected invocation with eventHEADfc2fa49 exited0 and independently checked all11executed checkouts equal9e9a96df. GitHub CI remained SUCCESS; no rerun, product assertion change or forged exit0.

PR65 initial `gh run watch` returned exit1 because workflow API HTTP502 while the run was still in progress. Final direct run/job API confirms SUCCESS; no CI rerun or claim that failed watcher exited0. Initial final-scope private-header scan also exited1 on known public isolated CI database fixtures; seven literalbe04_test credentials were classified, not production secrets or altered product guards. Limited scans are not exhaustive secret/history audits.

Source-scoped external approvals: PR65TV1remediation6101455635 at a9 unchanged feature; PR68TV2F29approval6101555511 at9f unchanged five code/test blobs. New bases contain separately accepted PR66/67/65 work. Merge commits D65/D68 preserve both parents; no self-approval, force/squash/rebase/settings change. GHCR publishing is automatic Dev behavior, not #44 release acceptance.

[Project capability denial](project-capability-final.json) and [#43 stale-body correction](issue43-wording-result.json) are administrative observations, not Project board edits. Current source/release/owner gates are in [main disposition](../acceptance.md).
