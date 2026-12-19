# F78-TV3-01: runnable cURL for relative container base

## Scope and source binding

- Baseline reviewed by TV3: PR78 HEAD `e4f8ec6ff2784edff908dc7acc865a86f6389503`, tree `798d450622d1af25a36402405a59fe13a32186cd`.
- Source fix: commit `f8288d8a4853b8e6a754e284ce8a1c67bc9a560f`, tree `3369cf7a4cad38be0554f8c2cd0139c1627388c2`.
- The RED run used the baseline source with only the new regression assertions overlaid. It produced 5 failing assertions (47 passed), including the hostless cURL mismatch. See `red-focused.log`.
- Direct baseline reproduction: `curl -G '/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1'` returned exit code 3, `URL rejected: No host part in the URL`. See `hostless-curl-exit3.log`.

## Remediation

For `/backend`, the page continues to show and copy browser-relative endpoint URLs. The standalone cURL command now uses the validated current page origin (`window.location.origin`) plus the same `/backend` path and encoded query. The frontend origin is accepted only when it is an HTTP(S) origin without credentials, path, query, or fragment. If the pure documentation helper is called without a validated origin, it emits the documented `<FRONTEND_ORIGIN>` placeholder. Absolute API bases keep their prior cURL target and Swagger behavior. Offline mode retains `<API_BASE_URL>` and its prior QA07 example scope. `/backend` continues to suppress Swagger.

The page labels the distinction: the displayed endpoint URL is browser-relative; cURL uses the current HTTP(S) origin to run independently. Query values are built with `URLSearchParams`; shell quoting remains applied to the final cURL URL.

## Verification

- Focused Vitest: `apiDocumentation.test.ts` and `ApiDocsPage.test.tsx`, **52 passed / 0 failed**, exit 0. `green-focused.log` contains the output.
- Focused Oxlint: all four changed implementation/test files, exit 0 (`lint.log`).
- Frontend TypeScript project build `tsc -b --pretty false`, exit 0 (`typecheck.log`).
- Frontend production build, exit 0 (`build.log`); the existing >500 kB chunk-size warning remains.
- Browser: Google Chrome for Testing 159.0.8154.6, actual built app served by the unchanged repository `scripts/cd/container-frontend.mjs`, at 390×844 and 1366×900. The cURL button copied the exact displayed command at each viewport. Screenshots and raw results are included.
- The generated cURL was executed in bash against that local container-server harness and a synthetic loopback backend. Both viewport runs returned exit 0 and HTTP 200. A separate captured assertion confirms one additional request and an exact forwarded path/query match: `/backend/api/health?...` became `/api/health?...` with the complete encoded `chainId` and `deploymentId` query unchanged. See `curl-harness-assertion.json` and `forwarded-requests.jsonl`.
- The synthetic deployment ID contained spaces, Unicode, `/`, `?`, `&`, apostrophe, `$()`, semicolon, and backticks. The backend received their URL-encoded representation and the shell injection marker was not created. No real API/RPC, wallet, signing, or Sepolia endpoint was used.
- Existing absolute-base, unsafe-base, offline/QA07, query-scope, prefix, and Swagger-suppression assertions remain in the same focused suite and passed. Governance/deployment campaigns were not rerun.

## Evidence files

- `red-focused.log`, `hostless-curl-exit3.log`: baseline RED and cURL exit 3.
- `green-focused.log`, `lint.log`, `typecheck.log`, `build.log`: current-source checks.
- `browser-results.json`, `curl-harness-assertion.json`, `forwarded-requests.jsonl`: browser copy and actual synthetic HTTP assertions.
- `api-docs-390x844.png`, `api-docs-1366x900.png`: focused browser captures.
- `environment.json`: runtime and source hashes.

This is remediation evidence, not TV3 acceptance, approval, human visual acceptance, merge authorization, or live-service acceptance.
