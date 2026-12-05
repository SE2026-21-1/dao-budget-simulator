# F78-TV3-01 remediation verification

Finding: [TV3 formal review](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#pullrequestreview-6192520890), P2 supported container API base rejected by API Docs.

## Provenance

- Baseline HEAD: `0af563f3c88a8d0738f91f8eb828036435975df6`, tree `abcea47cb1d5d7d51fba612bfcdefe6f662bb5b0`.
- Base Dev: `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`.
- PR69 `c8cb74179d37fdabb9d4d7a512add2df7db46f1b`, PR70 `c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4`, and Dev are ancestors of baseline; repository was not shallow.
- Remediation source commit: `f1c6024cf431ccf9c30b27e0f74d752cdb591d38`, tree `53a8194162df29a497e148260da72f14eb664fe2`.
- Environment: Linux, Node `v24.15.0`, npm `11.12.1`; frontend lockfile install completed without scripts.

## Root cause and fix

`apiDocumentation.ts` accepted only absolute HTTP(S) API bases and always inferred `<base>/docs/`. Container runtime explicitly accepts `/backend` and proxies only `/backend/api/`. The fix accepts exactly `/backend` (optional trailing slash normalized), preserves that base when rendering endpoint examples, and suppresses inferred Swagger URLs for relative and absolute `/backend` bases. API Docs explains that Swagger is unavailable through this proxy. Absolute API bases outside that proxy contract retain existing behavior.

## Reproduction and tests

Added regression expectations for `/backend`, `/backend/`, the synthetic chain/deployment query and the unsupported absolute `/backend/docs/` route. On the unchanged baseline, the focused run failed the three new assertions (both relative base variants and inferred Swagger URL); after the source fix, focused API Docs tests pass `50/50`.

Full frontend Vitest on the remediation source tree: `832 passed, 1 skipped, 0 failed` (38 files, 11.33s; bounded workers). Lint completed with existing warnings and no errors. Build completed with the existing chunk-size warning. OpenAPI docs check completed successfully. Raw command outputs are in this directory.

## Browser and proxy verification

Chromium 1255 was run against Vite with `/backend`, chain `31337`, deployment `synthetic-local-v1`, at 390x844 and 1366x900. Before fix both viewports showed invalid configuration, omitted `/backend` in the health URL and its clipboard value, and disabled Swagger. After fix both displayed/copied `/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1`; Swagger remained disabled; no horizontal overflow or page errors were observed. The ephemeral browser artifacts were lost when `/tmp` was cleared between session continuations, so screenshots and raw browser JSON are unavailable in this evidence commit.

The exact `scripts/cd/container-frontend.mjs` was run as a local server harness with built frontend assets and a synthetic HTTP backend. Request to `/backend/api/health?chainId=31337&deploymentId=synthetic-local-v1` returned 200 and backend received `/api/health` with both query values. `/backend/docs/` serves the frontend SPA rather than Swagger, confirming it is not a Swagger route. This was a local server harness, not Docker.

## Limits and status

Docker was unavailable. Dependency audit exited nonzero; existing locked advisories remain separate and require risk disposition. Prior finding-specific suites were not rerun in this continuation; full frontend suite passed and earlier candidate CI/test provenance is documented in PR history. Human visual acceptance and independent TV3 re-review remain pending. Source commit tested: `f1c6024cf431ccf9c30b27e0f74d752cdb591d38`.
