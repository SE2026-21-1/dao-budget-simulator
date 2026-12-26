# F69-TV2-02 — Governance route-owned signing lease

## Disposition

**Remediated in source commit `d4103bb4dc33c5e357421ae92bce407536001f37`.** The independently tested local commit `207c8896247d89fc3755e3d5ada2361fa4c5d177` has the exact same source tree `ee7ede25065fd66e496017cb74a3b477e9bb3f78` and parent. This disposition covers the Governance route-unmount send blocker only. It is not approval of PR78, PR69, PR70, or the integration path.

## Source and ancestry

| Ref | SHA | Tree / parent |
|---|---|---|
| PR78 before fix | `274fac2cd21db0414d9d6bb201c4c1c80123081f` | tree `a5b5995d8bbb9e24353ac04ee0a17df3cfb9b64e` |
| PR78 source after fix | `d4103bb4dc33c5e357421ae92bce407536001f37` | tree `ee7ede25065fd66e496017cb74a3b477e9bb3f78`; parent is the PR78 candidate above |
| Dev at recheck | `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10` | ancestor of source-after |
| PR69 at recheck | `c8cb74179d37fdabb9d4d7a512add2df7db46f1b` | ancestor of source-after |
| PR70 at recheck | `c4a0585a8df6aa6f0f3d313d28dfa00395e17cc4` | ancestor of source-after |

The original candidate's parent `7d691fc2cec909b516cbc0aad47496807016bfbd` has the three parents Dev, PR69, and PR70. The checkout was unshallowed before ancestry assertions; all four refs passed `git merge-base --is-ancestor`. The fix does not rewrite or alter those histories. The source commit changes only the files listed below.

The WSL Git checkout had no HTTPS push credential (`git push` could not prompt for a username). I used the authenticated GitHub connection to create the same source tree and a linear commit with parent `274fac…`, then fast-forwarded the PR78 ref with an expected-old-SHA check and force disabled. The GitHub-created source commit is under `daongocuong`; its tree SHA exactly matches the locally tested commit.

## Root cause and remediation

`WalletPanel` created the self-delegation session without a route-owned cancellation signal. Its app-level `TransactionController` correctly outlived route changes so it could retain a hash and poll a receipt, but that lifetime was also being relied on as permission to initiate a wallet request. A delayed `sendTokenTransaction` deployment preflight could therefore continue after Governance unmounted and call `eth_sendTransaction` through a still-current wallet session.

`WalletPanel` now creates a fresh `AbortController` lease in `useLayoutEffect` and synchronously aborts and clears that lease when the panel actually unmounts. The click handler refuses a missing/aborted lease and passes its signal to the existing `walletSession`. The existing session checks that signal and the captured wallet/account/chain/deployment identity at each provider transport request. Provider, account, chain, token, calldata, receipt, and confirmation checks remain unchanged. A re-render or Governance data refresh does not run the unmount cleanup; StrictMode effect replay creates a fresh lease.

The App-level transaction controller remains mounted above the routes. If the provider has already accepted a request, route unmount does not claim to cancel it: returned hashes and receipt monitoring continue through that controller. No document-reload persistence is implemented or claimed.

## RED/GREEN and regression evidence

- **RED before the production fix:** the new route-unmount test failed at the expected lease assertion because the old handler supplied no `AbortSignal` (`signal` was `undefined`). Historical independent Chromium reproduction on the unchanged PR78 candidate also recorded one synthetic `eth_sendTransaction` after Governance unmounted; see [TV2's pre-fix PR78 handoff](https://github.com/SE2026-21-1/dao-budget-simulator/pull/78#issuecomment-7405039400).
- **GREEN after the fix:** 211/211 focused tests pass across eight suites; the full frontend suite passes 828 tests with one opt-in live test skipped. Focused results overlap with the full suite and are not added together.
- Actual `WalletProvider`/`WalletPanel`/viem transport regressions defer bytecode and chain preflights, unmount Governance, release the response, and assert zero provider sends. Additional tests verify account and chain changes invalidate the captured session, navigation away/back aborts the old lease but gives the new route a valid lease, and a send accepted before unmount continues into receipt polling.
- Component regressions verify a same-route rerender keeps the same live lease. The route scenarios run under React StrictMode. Existing Treasury, Proposal Create/Detail, transaction guard, and snapshot-lease tests were included in the focused and full suites.
- Chromium 159.0.8154.6 with Playwright 1.59.1 ran the actual React route harness at 390×844 and 1366×900 using only an injected synthetic EIP-1193 provider and loopback JSON-RPC. In both runs the deferred provider `eth_chainId` preflight was entered, the wallet panel unmounted, then the preflight was released; the recorded `eth_sendTransaction` count remained **0**. There were no page errors. Browser automation is technical evidence, not human visual acceptance.

## Commands and results

All frontend commands ran from `frontend/` on Node 24.15.0. Full raw output is under [`logs/`](./logs/).

| Check | Command | Result | Elapsed |
|---|---|---:|---:|
| RED regression (pre-fix) | `node node_modules/vitest/vitest.mjs run --config vite.config.ts src/components/WalletPanel.test.tsx -t 'revokes Governance signing after a deferred token preflight and route unmount'` | Expected failure: 1 regression test; lease signal undefined | Vitest 1.20 s |
| Focused regressions | `node node_modules/vitest/vitest.mjs run --config vite.config.ts src/components/WalletPanel.test.tsx src/chain/wallet.test.tsx src/components/ProposalActions.test.tsx src/pages/CreateProposalPage.test.tsx src/pages/ProposalDetailPage.test.tsx src/components/TreasurySection.test.tsx src/chain/transactions.test.ts src/data/useProposalFixtures.test.tsx` | **211 PASS / 0 FAIL / 0 SKIP**, 8 files | Vitest 2.65 s |
| Full frontend suite | `node node_modules/vitest/vitest.mjs run --config vite.config.ts` | **828 PASS / 0 FAIL / 1 opt-in live SKIP**, 37 files passed / 1 skipped | Vitest 4.57 s |
| Lint | `node node_modules/oxlint/bin/oxlint` | Exit 0; 8 pre-existing warnings in unchanged `chain/wallet.tsx` | <1 s |
| Typecheck | `node node_modules/typescript/bin/tsc -b --pretty false` | Exit 0; no diagnostics | 5 s |
| Production build | `node node_modules/vite/bin/vite.js build` | Exit 0; existing >500 kB bundle warning | 0.53 s |
| Chromium synthetic route regression | `node docs/evidence/f69-tv2-02-governance-route-lease-20261204/browser/run.mjs` at 390×844 and 1366×900 | 2/2 PASS; zero sends after release at both viewports | 1.507 s / 1.076 s |
| Patch whitespace | `git diff --check` | Exit 0 | <1 s |

The local Vitest result is not GitHub CI. The opt-in live test remained skipped because this test uses synthetic wallet/RPC fixtures and no separately authorized live endpoint.

For this local browser runner, set `F69_REPO_ROOT` to the checkout root, `F69_PLAYWRIGHT_MODULE` and `F69_CHROMIUM_EXECUTABLE` to installed Playwright/Chromium paths, and `LD_LIBRARY_PATH` for the local Chromium dependencies. The executed Node binary was `/home/cuongdz/.local/share/be06-tools/node/bin/node`; the second run also set `F69_VIEWPORT=1366`.

## Files changed

- `frontend/src/components/WalletPanel.tsx` — owns the Governance signing lease and supplies its signal to the existing wallet session.
- `frontend/src/components/WalletPanel.test.tsx` — RED/GREEN route-unmount, same-route rerender, app-controller receipt monitoring, and StrictMode regressions.
- `frontend/src/chain/wallet.test.tsx` — actual wallet-session transport/preflight, account/chain invalidation, route-away/back, accepted-send receipt polling, and StrictMode integration regressions.

No changes were made to `wallet.tsx`, `transactions.ts`, `App.tsx`, Treasury, Proposal Create/Detail, API provenance, or the previously accepted PR69/PR70 remediation files. `App.tsx` already owns the delegation transaction controller above route switching; `wallet.tsx` already checks an optional abort signal at the provider transport boundary. These existing guards were reused.

## Limits

- Provider acceptance is irreversible from the web app; this fix blocks a request that has not yet crossed the provider boundary.
- Browser checks used synthetic in-memory wallet responses and a synthetic loopback RPC, not a wallet extension, public RPC, chain, signing, or broadcast.
- No human visual acceptance, live-network authorization, PR78 CI result, TV3/TV4 independent disposition, merge, or release is implied by this report.

## Raw logs

- [`red.log`](./logs/red.log)
- [`focused.log`](./logs/focused.log)
- [`full-suite.log`](./logs/full-suite.log)
- [`lint.log`](./logs/lint.log)
- [`typecheck.log`](./logs/typecheck.log) (compiler produced no stdout/stderr; exit 0)
- [`build.log`](./logs/build.log)
- [`browser-390.log`](./logs/browser-390.log)
- [`browser-1366.log`](./logs/browser-1366.log)
- [Chromium runner](./browser/run.mjs), [React harness](./browser/route-browser.tsx), and [HTML entry](./browser/route-browser.html)
- [`git-provenance.log`](./logs/git-provenance.log)
- SHA-256 checksums: [`SHA256SUMS`](./SHA256SUMS)
