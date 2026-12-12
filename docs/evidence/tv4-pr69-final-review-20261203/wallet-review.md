# TV4 final wallet/executable review

## Scope and evidence

Static review of the actual Dev `ad92d11dab8c137830a6d78a47d94e4c8db861f1` → frozen feature `b1f9076e6f573061a7d1ea656eec0205a2f48caf` patch and current worktree source for:
- `frontend/src/chain/{wallet.tsx,walletProviders.ts,useTransaction.ts,transactions.ts,governanceActions.ts,config.ts}` and corresponding tests, including newly introduced `proposalEligibility.test.ts`.
- `frontend/src/components/{ProposalActions,WalletPanel,WalletAccountMenu,TransactionStatus}.tsx` and their tests.
- Read-only caller context: `App.tsx`/`App.test.tsx`, `CreateProposalPage.tsx`, `ProposalDetailPage.tsx`, `useProposalFixtures.ts`, `GovernanceToken.sol`, `BudgetGovernor.sol`.
- Also inspected actual `54b7941cc45db2461da4d6e80917682f8ca05b2d` → `b1f9076e6f573061a7d1ea656eec0205a2f48caf` eligibility delta; this is not an API Docs/CSS-only review.

No newly introduced consumer defect identified in the assigned wallet/eligibility delta. One existing executable signing-lifetime defect remains relevant to final acceptance and was immediately escalated for remediation.

## Concrete finding: snapshot-owner unmount did not revoke signing lease

**Finding at reviewed b1/current pre-fix source:** `frontend/src/data/useProposalFixtures.ts:16,30-32,47` creates the published snapshot signing controller in `writes.current`, but effect cleanup aborts only the HTTP loading controller. No owner-unmount cleanup revokes `writes.current`.

Caller path:
1. `ProposalDetailPage.tsx:23,70-72,143` hands that signing signal to the proposal action.
2. `ProposalActions.tsx:54-62` captures a signal-bound wallet session, then awaits governance preflight and `sendGovernor`.
3. `transactions.ts:35-39,42-55` can await RPC deployment verification before the dispatch.
4. Navigating away removes the snapshot/action owner but leaves `WalletProvider` mounted; its active wallet session is still valid.
5. `wallet.tsx:330-351` correctly rechecks signal/session at each wallet transport request, but an erroneously live signal lets the stale action continue to `eth_sendTransaction`.

This behavior is **pre-existing in Dev**, confirmed by reading the actual Dev hook cleanup and action caller, not inferred to be a newly introduced wallet regression. Main explicitly included stale pre-dispatch sends after owner unmount in remediation scope and assigned the root hook cleanup to `FinalDataReview`; no component-specific replacement lease or global-controller redesign was added by this reviewer.

### Regression authored in owned file

`frontend/src/chain/wallet.test.tsx:256-288` adds parameterized integration coverage using the actual `useProposalFixtures`, actual `WalletProvider`, actual `walletSession` and actual `sendGovernor`:
- Persist the wallet provider while removing only the route/snapshot owner.
- Hold either deployment bytecode verification or the subsequent injected-wallet `eth_chainId` check pending.
- Require the captured published snapshot signal to be aborted at owner unmount.
- Require a new wallet session to remain valid (proves the wallet itself was not unmounted/disconnected).
- Release the held RPC response; require the old operation to reject and require **zero `eth_sendTransaction` requests**.

The regression intentionally requires the cooperating hook-owner fix. Root production fix and its final line numbers are owned by `FinalDataReview`, not claimed as authored or verified here.

## Reviewed invariants

### Wallet discovery, persistence, cleanup and stale async
- `wallet.tsx:13-21`: blocked storage reads fail closed against passive account restoration, with an explicit persistence warning.
- `wallet.tsx:88-110,126-184`: provider selection invalidates the old signer synchronously; provider events check selected-provider identity; changed account/chain replaces the session object and clears old GOV reads; repeated identical events retain the current session/read state. Selected-provider listener cleanup removes all three subscriptions.
- `wallet.tsx:112-123,164-173,204-248`: persisted opt-out is removed only after a complete current explicit account+chain connect. Passive discovery/events cannot undo opt-out. Operation identity, session generation, and account/chain event versions prevent delayed authorization responses and old finally blocks from overwriting newer state.
- `wallet.tsx:186-202`: generation fencing discards old account/chain GOV reads; old receipt refresh callbacks cannot refresh a replaced selection.
- `wallet.tsx:251-285`: disconnect synchronously revokes local signing before async permission work; outstanding account authorization settles before MetaMask revocation; reconnect is gated while revocation is outstanding; unsupported/failed revocation reports manual instructions instead of false success. Already-dispatched wallet requests are not falsely reported canceled.
- `walletProviders.ts:25-65,68-72,76-90,92-138`: EIP-6963/legacy discovery is deduplicated by provider identity, delayed injection/focus supported, discovery listeners cleaned up, chain IDs constrained to positive safe integers, network switching verified by actual `eth_chainId`, and MetaMask revocation success requires the documented null result plus a well-formed permission list without `eth_accounts`.
- Existing regressions reviewed: `wallet.test.tsx` unchanged/reordered events, provider/account/snapshot changes during deployment/wallet checks, stale refresh callbacks, persistent disconnect/reload, delayed authorization, revocation races, blocked storage and already-dispatched results; `walletProviders.test.ts:18-165` discovery/chain/revocation behavior. These are mock-provider tests, not real extension evidence.

### Writable context, eligibility and exact payloads
- `transactions.ts:23-33`: aborted/not-ready snapshots, missing deployment/account, wrong wallet chain, fixtures and mismatched API deployment are rejected before a governance action.
- `transactions.ts:42-63`: RPC chain, bytecode and Governor/Treasury/token/Timelock wiring are checked before governance dispatch.
- `transactions.ts:113-132`: new eligibility path verifies deployment first, obtains Governor `clock()` and threshold, rejects clock zero before subtraction, and compares exact bigint `getVotes(account, clock - 1)` against threshold. Submit-time `assertCanPropose` rereads rather than trusting a stale UI result.
- Timestamp semantics are grounded in `GovernanceToken.sol:25-32` and `BudgetGovernor.sol:52-59`; the timestamp comparison used by `ProposalActions.tsx:44-49` is consistent with this deployment's required clock mode.
- `CreateProposalPage.tsx:81-96,128-157` consumes eligibility with wallet/context identity fencing and captures the wallet session before its awaited fresh eligibility check; that session is rechecked before actual wallet dispatch. Source reviewed for caller compatibility; page ownership remains elsewhere.
- `transactions.ts:14-20,134-186`: no floating-point amount conversion; uint256/precision rules retained; original Treasury action bytes, description hash, request ID, recipient, amount and derived proposal ID are checked. New field-level validation preserves previous first-error ordering and raw Unicode/whitespace behavior.
- Tests reviewed: `proposalEligibility.test.ts:52-103` exact checkpoint, threshold crossing/fresh reread, zero clock and wrong RPC/wiring; `transactions.test.ts:14-159` field validation, original payload/ID and SC01/SC06 vectors.

### Receipt verification and duplicate submissions
- `useTransaction.ts:21-49`: synchronous ref lock rejects same-turn duplicates; a successful receipt is not labeled success until the intent-specific verifier succeeds. Verification errors keep the hash and cannot be hidden by optional refresh failures.
- `transactions.ts:65-103`: reverted and changed-action replacements are rejected; repricing allowed; token receipts require correct target/sender plus matching transfer/delegation event fields.
- `governanceActions.ts:49-79`: fresh Governor state, historical voting power/hasVoted, creator-only Pending cancellation, Timelock roles/readiness/ETA and unpaid-request checks precede sends.
- `governanceActions.ts:86-139`: matching Governor, Timelock and Treasury events plus receipt-block state checks are required for Vote/Queue/Cancel/Execute confirmation; vote weight is compared to snapshot voting power.
- `ProposalActions.tsx:35-52,54-62,71-82`: stale eligibility results are keyed to account/chain/proposal/canonical context; vote choices still map to support 1/0/2; snapshot/context guards reach the send path, not just disabled buttons.
- `WalletPanel.tsx:14-19,60-72`: delegation requires actual loaded account data and the correct network; self-delegation is detected case-insensitively without guessing from zero voting power; the shared controller owns the duplicate guard and receipt verifier.
- `TransactionStatus.tsx:4-16`: existing phase/hash/error behavior retained; full hashes remain in text and accessible title, explorer links use configured transaction URL and `rel=noreferrer`.
- Tests reviewed: `governanceActions.test.ts:54-165`, `ProposalActions.test.tsx:57-112`, `WalletPanel.test.tsx:114-437`; wrong emitter/target/sender/event fields must not produce delegation success, pending signature results are observed after app disconnect, and same-turn double activation results in one send.

### Controller lifetime and account menu
- `App.tsx:28,36,102-105,127` owns the new delegation controller above Routes. `WalletPanel` receives it instead of mounting a new controller. Reviewed `App.test.tsx:238-288` which retains signing/hash/duplicate guard/verified completion through actual route unmounts. No App edits made here.
- `WalletAccountMenu.tsx:17-26,28-73,75-105`: disclosure identity follows account and route, cleanup removes listeners/observer, Escape is captured before the shell menu and restores trigger focus, outside focus/click closes, copy completion is generation-fenced, account switching gives real provider instructions without fabricating a switch, and disconnect calls the shared wallet state action.
- `WalletAccountMenu.test.tsx:56-221` reviewed for network truth, keyboard/focus/route closure, clipboard completion/failure, disconnect, provider labeling, and measured placement.
- `config.ts:8-10,22-48,50-56` / `config.test.ts:15-88`: explicit fixture mode disables stale deployment settings, read-only API scope does not imply signing capability, complete nonzero deployment addresses/RPC are required for wallet transactions, and missing container runtime config fails closed.

## Final edit and verification status

- **Owned repository edits:** only `frontend/src/chain/wallet.test.tsx` (real-hook route-unmount integration regression and its import/mock setup). No owned production source changes; no App edits; no commits/pushes.
- **Root production fix:** coordinated with `FinalDataReview` for `useProposalFixtures` owner-unmount lease revocation; parent integration owner must include that change before final checks.
- **Last owned source/test edit complete:** yes; no more owned edits planned.
- **Checks run:** none. Per assignment, all tests/lint/typecheck/build/browser checks belong to Main after all edits land. Suggested focused regression command: `cd frontend && npm test -- --run src/chain/wallet.test.tsx src/data/useProposalFixtures.test.tsx` (use repository's exact test runner invocation).
- **Tool limitation:** LSP references were attempted for eligibility/controller consumers, but no TypeScript language server/compiler executable was available to the LSP tool; caller tracing therefore used source imports/text inspection.
- **Explicit coverage limits:** static source/patch/test inspection is not real wallet-extension/RPC acceptance. Already-dispatched governance/Treasury requests cannot be canceled by unmount, and their route-local controller/hash persistence is not made global by this remediation; Main explicitly retained that limit rather than lifting all controllers. No blanket PR approval or external TV2 acceptance is asserted.
