# PR69 — Proposal detail acceptance

Starting/fetched HEAD: `54b7941cc45db2461da4d6e80917682f8ca05b2d` (identical to requested reference). No newer PR69 changes existed at fetch. Final HEAD is the commit containing this report, supplied in the handoff.

## Verification actually run

- `npm test`: 543 passed, 1 skipped, 30 passing files. External BE05 live test remains opt-in/skipped.
- After the final null-operation/missing-creation presentation correction: `npm test -- src/pages/ProposalDetailPresentation.test.tsx src/pages/proposalTimeline.test.ts src/pages/ProposalDetailPage.test.tsx`: 50 passed.
- `npm run lint`: success; 8 existing warnings in unchanged `chain/wallet.tsx`.
- `npm run build`: success, including `tsc -b`. Existing >500 kB bundle warning remains.
- Chromium 159.0.8154.6 against the final production build: 48 cases (eight canonical fixture cases × six viewports: 1366×768, 1440×900, 1650×928, 1920×1080, 1024×768, 390×844). Seven Governor states, Queued Waiting and Ready, Executed Done, null operation. No horizontal document overflow or page errors. No system-status sidebar on detail. Inter Variable confirmed by Chromium platform-font inspection.
- Actual browser copying: full proposer, recipient, decimal proposal ID and zero Request ID. TokenAmount showed `22,000000000000000001 BUD`; Escape closed its popover. Direct detail URL and reload worked locally, including the production preview.
- Mock API through the actual React application: reconciled 11-vote history, 10+1 client pagination, multiline reason, verified empty history; max uint256 fallback title at all six viewports without clipping/overflow; Waiting/Ready/Done/Canceled operations; retained detail during 409/503 followed by canonical recovery. Mock API screenshots are explicitly named below.
- Regression tests cover clipboard rejection/delayed success, exact values/casing, zero request ID, operation/hash/uint256 validation, null/zero/unmet/met/>100% quorum, quorum vs Governor result, all seven timeline states, queue timestamp, fixed UTC+7, vote history states, snapshot recovery/retained receipt, vote/queue/execute/cancel guards, one-wei precision and existing TokenAmount Escape behavior.

## Screenshots

- [Desktop, canonical fixture](proposal-active-1440x900.png)
- [Mobile, canonical fixture](proposal-active-390x844.png)
- [Queued/Ready, canonical fixture](proposal-ready-1440x900.png)
- [Desktop history and long title — mock API](proposal-mock-api-history-1440x900.png)
- [Mobile history and long title — mock API](proposal-mock-api-history-390x844.png)
- Machine-readable observations: [viewport matrix](chromium-results.json), [interactions/fonts](interactions.json), [mock API cases](mock-api-results.json).

## Boundaries

TokenAmount implementation and `frontend/public/_redirects` were not edited. Shared SnapshotInfo remains unchanged. No backend, ABI, calldata, contract, database, deployment policy, transaction-controller lifetime or other-page redesign changes. No PR70 merge. API snapshot reconciliation and transaction security flow remain in place.

No live MetaMask/Sepolia transaction E2E or production deployment is claimed. Mock API data is QA-only, not a fallback or production feature. Netlify publication/F5 on the remote preview is not claimed until its deployed SHA is confirmed; local production routing/reload is verified. Existing lint/bundle warnings and the external live-test skip remain.
