# TV3 Issue40 — fresh preflight and final preregistration, 29/11/2026

**ISSUE40 PREFLIGHT/PREREGISTRATION READY — EXECUTION AUTHORIZATION PENDING**

This is a pre-execution packet, **not actual lifecycle evidence or lifecycle PASS**. No services launched/stopped, candidate/protected endpoints queried, runtime state/PGDATA/socket created, or actual run ID generated. Two execution grants remain null. Existing packets bf4ccb396c1dcb8ea3f9d5074071db4be73b8634 and 8494d721eef7625292214ef38ca800dd2083beff are unchanged.

## Accepted bindings

Source `7526e045753707599e98d08d69f1b64380027291`, tree `0c2e643f4b73fb72023f9a733973343deb83a40e`. Remote executable branch matched; evidence branch was8494d721; Dev498fcf5f remains distinct. [TV2 source](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7242429710), [TV4 source](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7240899580), [TV2 exact configuration](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7242804650), [TV4 supplemental approval](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7249596144), [latest TV4 disposition](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7249788391). Owner acknowledged exact digest in current conversation; [record](owner-acknowledgment.json). No source review/tests or dependency preparation repeated.

Full configuration `c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83`; environment `c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b`. [Actual verified configuration](verified-configuration.json) reconstructs approved sorted compact ASCII JSON + LF using actual verified file/tool hashes and actual env bytes, not a comparison of recorded digest strings. Literal argv/cwd/mode/controller/window/policy are approved intended inputs, not an executing process.

## Fresh receiver gate table

Raw commands, decoded native PowerShell scripts, UTC, stdout/stderr and outer exits: [fresh-raw-records.json](fresh-raw-records.json). Hash reads: [fresh-hashes.json](fresh-hashes.json). Native tool exit lines are retained; a group exit does not replace individual statuses.

| Gate | Expected | Actual | UTC | Evidence | Result |
|---|---|---|---|---|---|
| Receiver identity | Actual Windows/WSL owner | DESKTOP-BQ4HPJ5; Thuc/chung2k5 uid1000 |03:51–03:52Z| raw source/OS records |PASS|
| Both source checkouts | Exact SHA/tree, clean, recursive pins | Both match, empty status, five matching pins |03:51Z| WSL/Windows source records |PASS|
| Lock/config bytes | Approved LF/Windows CRLF hashes |16/16 file hashes match; CRLF/LF counts captured |03:51Z| fresh-hashes.json |PASS|
| Executable helpers |11 exact WSL helpers|11/11 match|03:51Z| fresh-hashes.json |PASS|
| WSL toolchain |Node24.15.0/npm11.12.1/Foundry1.8.5/private PG18.4|Actual versions/native exits0;9/9 executable hashes match|03:51–03:52Z| hashes/tool versions records |PASS|
| Windows tools |Node24.21.0/npm11.19.0/Vite8.3.4|Actual versions/exits0; Node/npm/entrypoint/package hashes match; Vite metadata read offline|03:52Z| Windows OS record/config |PASS|
| Env bytes/full candidate |13 exact values, UTF8/no BOM/LF/trailingLF; approved canonical digest|Both full digests recomputed MATCH|03:52Z| verified-configuration.json |PASS|
| Env isolation |Dedicated process only; no auto-loaded env collision|Relevant inherited names absent; isolation remaining0; eight Windows and eight WSL candidate env files absent. Repeat isolation at each launch.|03:52Z| Windows OS/WSL remaining records |PASS|
| State/socket derivation |Canonical private ancestors; expected pre-run absence|state parent0700 owned; state absent; /tmp01777 root; run-ID-derived socket/PGDATA not materialized|03:51–03:52Z| WSL paths/runner literal derivation |PASS|
| Windows private paths |No reparse; restricted control DACL; no log collision|Thuc/SYSTEM/Administrators-only inherited control DACL; no reparse; baseline/restore transcripts absent|03:52–03:54Z| Windows ACL/path ancestry records |PASS|
| Four-port inventory |No conflicting IPv4/IPv6/wildcard listener|No28545/3300/55432/5173 listeners in either namespace at observation|03:51–03:52Z| ss/Get-NetTCPConnection OS-only |PASS|
| Routes/transport/task |Read-only inventory; shared task Disabled|WSL route/interface and Windows WSL/loopback inventory; empty portproxy; WslService/iphlpsvc Running, LxssManager Stopped; task state1 Disabled/Enabled=false|03:51–03:52Z| OS records |PASS|
| Protected separation |No protected endpoint query/change|Only OS listener inventory;5432 present; no protected operation; no probe/reachability claim|03:51–03:52Z| raw OS records/scope |PASS scoped|
| Window |29/11 02:00–05:00UTC|Preflight ended03:54:43UTC; about65min remained. Must recheck after both grants; no reservation/extension.|03:54:43Z| raw UTC |PASS at observation|

**FRESH RECEIVER PREFLIGHT PASS** at recorded observation. Not permanent availability, runtime identity or Windows→WSL reachability proof. No NAMEI_EXIT1 promoted to PASS: existing ancestors inspected separately and state absence explicitly observed. Actual socket path cannot exist until runner generates actual ID; `/tmp` parent and exact source derivation checked. OS-only protected observations do not prove historical protected data integrity.

Windows npm emitted UNC-cwd fallback warning from CMD for the version check; actual version11.19.0 and native exit0 captured. Intended control cwd remains exact approved D: checkout; no config delta. No full environment/secrets dumped.

## Runner scope clarification

Source serve unconditionally runs two locked npm ci plus existing builds. This conflicts with the request's no-unnecessary-reinstall rule; owner explicitly allowed **only runner built-in installs/builds**, subject to both execution grants. No source change/bypass or separate reinstall occurred. [Scope request](authorization-request.md) requires TV2 explicit coverage too.

## Final preregistration and runtime evidence status

[Final preregistration](preregistration.json) binds owner acknowledgment, approved source/config, actual receiver/tools/hashes, tuple/private paths, fresh preflight, chain31337/K2, Restoration B sequence/protected exclusions/abort/cleanup rules. Actual run/deployment/manifest/transaction fields remain null.

**FINAL PREREGISTRATION READY FOR EXECUTION AUTHORIZATION.** [Explicit execution request](authorization-request.md). Receiver owner execution grant: PENDING. TV2/group execution grant: PENDING. Authorization request is not authorization.

| Required actual lifecycle evidence | Disposition |
|---|---|
| Windows baseline HTTP200/owned stop |NOT ATTEMPTED — authorization gate|
| WSL serve/run/deployment/manifest/Windows→WSL API-RPC |NOT ATTEMPTED — authorization gate|
| Actual foreground serve exit/narrow residual cleanup |NOT ATTEMPTED — no process launched|
| Restored Windows HTTP200/final owned stop/original-state after runtime |NOT ATTEMPTED — authorization gate|
| Final independent TV2/TV4 lifecycle acceptance |NOT REQUESTED — no lifecycle evidence|

[SHA256SUMS](SHA256SUMS) covers all packet payloads, excluding itself. Evidence-only publication; no executable branch/Dev changes. Issue40 remains OPEN/HOLD/runtime SKIP pending both explicit grants and final critical recheck. Issue41 historical acceptance is unchanged.
