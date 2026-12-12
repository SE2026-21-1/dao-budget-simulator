# F43-TV3-01 — malformed proposal boundary fixed

TV3's [reported failing loader→render reproductions](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fc855bc21ba27d77ac89100f71381285f107c2fb/docs/evidence/tv3-whatif-consumer-review-20261129/findings.md) are ground truth; no baseline rerun. Fix **d0158be5cbf553bf2ff9f109fe841b8c3ed710e6**, meaningful regression **f6f3a6b0d77082973f2068405b7927cf882fb617**, clean Dev parent498fcf5. Shared list/detail runtime validation rejects malformed consumed fields before success: canonical uint256 IDs/amounts/votes, addresses, text, renderable timestamp bounds, actions, operations and transaction links. Both controlled error/retry surfaces remain usable. SC06 ABI/config correspondence acceptance/#43 closure is not reopened.

After final source edits, Linux/Node24.15.0/npm11.12.1:

| Check | Actual result |
|---|---|
| Six focused Vitest files, including loader callers/list/detail/retry/timeline | [129PASS/0FAIL/0SKIP,exit0](focused-tests.log),11.31s; not the whole frontend suite |
| Frontend `npm run lint` | [exit0](lint.log); existing wallet warnings retained |
| Frontend `npm run build` | [exit0](build.log); existing bundle-size warning retained |
| Actual Chrome157.0.8103.38, owned localhost HTTP harness | [3 cases](browser-followup.json): proposer-null, invalid deadline and nested detail operation; actual error display and native retry controls recover, zero page errors in final run |

[Error surface](proposer-null-verified.png) · [detail error](detail-operation-verified.png) · [actual recovered detail](detail-recovered-verified.png). Browser responses are explicitly synthetic fixtures, not chain/RPC/SQL/receiver/wallet acceptance. No secret wallet, signing or broadcast. [Verification/source hashes](verification.json).

Initial combined browser run reached two list error/recovery cases, then incorrectly navigated literal `/proposals/42`, which is a title label rather than the fixture's uint256 ID. The app correctly showed not-found; waiting for an error alert timed out at30s. Tool returned a6-page-error notice before worker reattachment, whose error records were unavailable afterward. Initial captures/request log are retained; no whole initial-run PASS or diagnosis of those unretained errors is claimed. The corrected final run derives the actual ID from fixture JSON; no product assertion or timeout was changed. [Verbatim initial tool error](browser-initial-tool-error.txt).

Owned Vite harness was stopped after proof. Its exact source is retained as `browser-server.mjs.txt` evidence, not an active/production script. To reproduce on a trusted isolated checkout, copy that text back to its original `.mjs` path, use Node24 and controlled mode file as documented at its top; never use it as real API evidence. Historical unsealed screenshots from the worker are retained without increasing test counts. Independent TV3 remediation review/current-base CI remains required; TV4 does not approve its own fix.
