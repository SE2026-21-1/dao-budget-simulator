# PR #69 — account dropdown and intentional disconnect

Starting source: `c62328f45657f5254f05f86d0907572667131f1a`.
Fetched `feature/tv3-etherscan-ui-redesign`: no commits existed after that reference at implementation start. Preserved TV4 full-title wrapping/evidence and commit `9e3b393`'s single persistent wallet panel. PR #64 and Issue #19 were inspected as functional references; their accepted historical campaigns were not rerun or modified.

## Root cause and behavior

The connected header was a direct Governance link. `disconnect` only cleared React account state: no durable opt-out, no permission revocation, and passive wallet events could restore the account. Generation invalidation alone did not express intentional disconnection.

The connected button now opens an accessible disclosure matching the supplied `pr69-wallet-dropdown.html`/`.css`: actual provider name, account, network, copy, management, account-switch instructions, and disconnect. The 290px portalled panel is measured against viewport edges; it uses the existing tokens, Inter font and inline SVGs. Existing responsive breakpoint boundaries are retained; connected desktop tabs interpolate the existing compact/full font and padding values to avoid logo overlap at 1440px. Management navigates to `/governance#wallet-panel`, scrolls/focuses the original section, and does not create another panel.

Disconnect synchronously invalidates the application signing session/read generation and clears account, network and GOV state. The localStorage preference `dao-budget:wallet-disconnected=1` contains no address/provider identity. Passive account/chain events, discovery, delayed restores and failed reconnects cannot remove the opt-out. Only a complete, current explicit connection does. Storage failures produce accurate persistence warnings; inaccessible storage defaults to no passive restoration.

For selected providers advertising MetaMask, revocation uses documented `wallet_revokePermissions([{eth_accounts:{}}])`, requires its documented `null` response, then verifies a well-formed `wallet_getPermissions` list without `eth_accounts`. Pending account authorization settles before revocation, so a late approval cannot regrant permission after verification. Reconnection is blocked while authorization/revocation is pending. Unsupported/rejected/unverified revocation leaves the application disconnected and gives extension-permission instructions. This is current-origin account permission revocation, not wallet locking or disconnection of other sites.

Already-dispatched transaction requests retain their actual result. The persistent WalletPanel and its transaction hook remain mounted across routes/disconnect, preserving submitted hashes and receipt verification. UI explicitly states that disconnect does not cancel pending wallet signatures. Existing snapshot/deployment/provider/account/network send guards remain in place.

## Modified product/test files

- `frontend/src/App.tsx`, `App.test.tsx`
- `frontend/src/components/WalletAccountMenu.tsx`, `WalletAccountMenu.test.tsx`
- `frontend/src/components/WalletPanel.tsx`, `WalletPanel.test.tsx`
- `frontend/src/chain/wallet.tsx`, `wallet.test.tsx`
- `frontend/src/chain/walletProviders.ts`, `walletProviders.test.ts`
- `frontend/src/approved-dashboard.css`
- `frontend/README.md`

No contracts, ABI, backend, schema, deployment configuration, financial amount formatting, snapshot policy or previously accepted evidence changed. No new dependencies.

## Verification

| Command | Actual result |
| --- | --- |
| `npm --prefix frontend test` | 264 passed; 1 pre-existing environment-gated live test skipped; 18 files passed, 1 skipped |
| `npm --prefix frontend run lint` | Exit 0; 8 existing warning categories/locations retained, no new dropdown warnings |
| `npm run typecheck` | Exit 0 |
| `npm --prefix frontend run build` | Exit 0; includes frontend `tsc -b`; Vite reports the existing >500kB chunk warning |

Raw final command outputs are the four `*-final.txt` files. New deterministic provider tests are explicitly mocked, not MetaMask evidence. Coverage includes disclosure/keyboard/focus, full-address clipboard success/failure and stale completion, real Governance routing/single persistent panel, disconnect and reload opt-out, supported/unsupported/rejected/malformed revocation, storage failure, account/chain events, delayed restore/GOV reads, disconnect during connect, failed/successful explicit reconnect, provider switching, guarded sends and preserved pending/submitted transaction outcomes.

## Actual Chromium browser evidence

Actual React frontend at `http://localhost:5173/governance`; isolated owned Chromium 157 with an EIP-6963 provider visibly named **Mock EVM · NOT MetaMask**, read-only fixtures, no RPC/signing/broadcast. The supplied standalone HTML was inspected only as a design reference, not used as implementation evidence.

- `browser-final.json`: final screenshot matrix and measured geometry; all sizes have one WalletPanel, no horizontal page overflow, no desktop logo/tab overlap, dropdown within viewport and above status cards.
- `browser-interactions.json`: actual native Enter/Space/Tab/Escape and focus behavior; same management panel DOM instance; application disconnect; no passive provider requests after reload; explicit reconnection only after activating Connect. No `eth_sendTransaction`.
- `browser-font.json`: Chromium `CSS.getPlatformFontsForNode` reports custom **Inter Variable / InterVariable**, not merely a computed font-family declaration.

| Viewport | Connected dropdown | Disconnected |
| --- | --- | --- |
| 1366 × 768 | [PNG](connected-1366x768.png) | [PNG](disconnected-1366x768.png) |
| 1440 × 900 | [PNG](connected-1440x900.png) | [PNG](disconnected-1440x900.png) |
| 1650 × 928 | [PNG](connected-1650x928.png) | [PNG](disconnected-1650x928.png) |
| 1920 × 1080 | [PNG](connected-1920x1080.png) | [PNG](disconnected-1920x1080.png) |
| 390 × 844 | [PNG](connected-390x844.png) | [PNG](disconnected-390x844.png) |

## Limitations and review gates

- No actual MetaMask extension run was performed; permission-revocation and provider race results are deterministic mock regression evidence, not extension certification.
- Account selection has no reliable universal injected-provider method. The dropdown gives selected-extension/site-authorization instructions and relies on `accountsChanged`; it does not fabricate a switch or request accounts on open/navigation.
- This headless Chromium rejected clipboard write despite granted context permissions. Actual failure feedback was observed; complete-address copying and success-after-resolution are covered by deterministic clipboard mocks. No actual browser clipboard success is claimed.
- Blocked browser storage cannot guarantee persistence after reload; the UI explains that limitation.
- Existing environment-gated live API test remains skipped without its real backend configuration. Historical QA07/MetaMask campaigns were inspected, not replayed.
- PR remains open for human visual acceptance and independent technical review. No production deployment, Sepolia broadcast, approval or merge.

Primary permission references: [MetaMask revoke](https://docs.metamask.io/metamask-connect/evm/reference/json-rpc-api/wallet_revokePermissions/) and [permission inspection](https://docs.metamask.io/metamask-connect/evm/reference/json-rpc-api/wallet_getPermissions).
