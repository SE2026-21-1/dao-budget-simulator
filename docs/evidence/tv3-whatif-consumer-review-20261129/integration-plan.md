# Minimal consumer integration contract — design only

Reviewed engine/adapter: `d4a0fb563e66be951760167a6f62b246821dc17c`. No production implementation is added by this review.

## Modules and amounts

Core entry: `simulator/index.ts`; opt-in adapter is a separate entry `simulator/snapshot.ts`, not re-exported by index. Neither is currently imported by production frontend. Root depends on ethers 6.17.0; frontend depends on viem. Resolve dependency ownership when packaging; do not copy algorithms or ABI subsets.

F62-TV3-01 must be resolved before a direct-source-import implementation can pass the current frontend TypeScript gate. Either give the two Error classes explicit typed fields and assignments (maintainer change, preserve error contracts), or deliberately publish a separately compiled ESM module plus declarations with browser-compatible exports. Do not disable erasableSyntaxOnly across the app merely to hide this incompatibility. The Vite-only probe passed; that does not override TypeScript failure. Package/build choice belongs to TV1 + TV3; no production patch in a review branch.

Use exact existing engine types `TreasuryScenario`, `ScenarioDefinition`, `HypotheticalProposal`, `ScenarioStep`, `SimulationResult`, `ScenarioComparison`; adapter types `PinnedScenarioRequest`, `PinnedBudgetInput`, `SnapshotReadRpc`. Required request fields are snapshot/contracts/proposals/steps, NOT deploymentId or finality. DeploymentId/finality are caller context, not invented adapter arguments.

Suggested wire shape derives from the real TS contract, rather than converting every number:

```ts
type ProposalWire = Omit<HypotheticalProposal, 'request'> & {
  request: Omit<HypotheticalProposal['request'], 'amount'> & { amount: string }
};
type StepWire = { kind: 'execute'; proposalId: string }
  | { kind: 'top-up'; amount: string };
type ScenarioWire = Omit<TreasuryScenario, 'initialBalance' | 'proposals' | 'steps'> & {
  initialBalance: string; proposals: readonly ProposalWire[]; steps: readonly StepWire[]
};
```

Runtime wire input is untrusted `unknown`, not made safe by asserting ScenarioWire. Use `parseScenarioJSON` on size-bounded text (2,000,000 UTF-16 characters, not necessarily 2 MB bytes) or explicit `parseBaseUnits` then validateScenario for structured data. Human editor input uses parseBUD; output display uses formatBUD; never Number/parseFloat. Raw base units are canonical unsigned decimal strings. Zero initial balance is valid; payment/top-up amounts must be positive. Optional initialPaidRequestIds means omitted -> empty, NOT null -> empty. All other core scenario fields are required; unknown fields reject. IDs are opaque case-sensitive proposal labels (1–128 UTF-16 characters, trimmed), not computed Governor hashes. Request IDs are canonicalized bytes32 including zero; duplicate request IDs across proposals are valid anti-replay scenarios. Duplicate proposal IDs and duplicate normalized initial paid IDs reject. Retry is another execute step, not a duplicate proposal definition.

Use stringifySimulation for scenario/result/comparison. It serializes all bigint fields including signed comparison deltas; parseScenarioJSON is NOT a decoder for results. Context envelope needs its own explicit bigint-to-string serializer: snapshot.chainId/blockNumber become strings, hashes/addresses remain strings. Do not use parseBaseUnits (uint256) for cumulative totals or signed comparison deltas: cumulative cash flows may exceed uint256 across multiple bounded transfers, deltas may be negative. No JSON.stringify(bigint) without serialization.

## Trusted context and pinned transport

Maintain a separate reviewed deployment record with chainId, deploymentId, Governor/Timelock/Treasury/GOV/BUD addresses and endpoint identity; bind it to independently trusted **runtime Ethereum keccak** for Treasury and BUD after immutable patching. Existing artifact/source SHA256 is provenance, not runtime identity. Expected hashes must not come from the same untrusted observation being checked. Require direct nonproxy deployment supported by adapter. Never substitute an archived demo manifest for current approved configuration.

Obtain approved exact H/hash and numeric confirmations/finality/max-staleness policy; retain instance/reset identity for local chains. Adapter validates chain/H/hash/address/runtime/token/18 decimals, NOT deploymentId, finality, confirmation depth or age. Caller must validate these policies before showing a pinned result as ready; canonical-at-read is not forever-finalized. No policy default is invented by this review.

Inject an authorized read-only transport honoring blockHash/requireCanonical and archive reads. Adapter permits eth_chainId, eth_getBlockByNumber, eth_getCode, eth_call only. Match EIP-1898 code/state tags; no latest/numeric-state fallback. Use the same AbortSignal in transport where supported, bounded response sizes and redaction; adapter rejects on abort/whole-read deadline but cannot force arbitrary injected transport to stop. Deadline defaults 30s, integer 1–120000 ms. No wallet acquisition, account permission, signing or chain switching is necessary just to simulate.

Read all distinct request IDs in supplied proposals, including shared/zero IDs. Preserve source.paidRequestScope='supplied-proposals-only' and source.queriedRequestIds. Never call this all historical Treasury payouts. New/changed request IDs require a new scoped read; never infer unpaid from paginated Transfer/BudgetDisbursed history. Pure order/top-up/retry edits can reuse the same complete seed if policy remains valid. For any edited proposal, invalidate the displayed result; amount/recipient/eligibility-only changes can reuse the seed only after verifying coverage and validating the new scenario. Snapshot, deployment, chain, address or expected hash changes invalidate the seed entirely.

## Async and UI state

Implement an explicit state union: no-config, loading, snapshot-ready, empty-plan, validation-error, completed, stale, provider-error, aborted. Keep adapter errors distinct from ScenarioValidationError code/path. Map INVALID_SNAPSHOT, INVALID_RPC_DATA, SNAPSHOT_MISMATCH, CONTRACT_MISMATCH, UNSUPPORTED_TOKEN, READ_TIMEOUT, READ_ABORTED and RPC_READ_FAILED to safe UX. The last is intentionally generic: unsupported EIP-1898/archive availability cannot always be diagnosed separately from sanitized code alone. Do not expose raw exception URLs/secrets or invent certainty about provider failure causes. Do not coerce rejection to zero balance/empty paid set. Do not simulate with a partial seed.

Use monotonically increasing request identity plus immutable context key: deploymentId/chainId/instance/Treasury/BUD/runtime hashes/H/hash/policy revision/proposal definition revision/plan revision. Abort old reads and guard every resolve/reject/finally commit against current request identity. Account change need not alter a public chain read, but any account-bound view/draft assumption must be invalidated or explicitly rebound; never let an old response overwrite the new context. Snapshot seeds may be reusable across ordering edits, but never overwrite the new plan with copied old adapter steps. Keep source/result together, not raw SimulationResult alone. On failed refresh, hide prior success or explicitly mark its original pin/context stale; never present it as fresh.

Render persistent 'Giả định / Simulated' labels, full source H/hash/deployment, actual pinned starting balance versus hypothetical remaining balance, and supplied eligibility/top-up assumptions. Engine outcome 'executed' means a hypothetical modeled payment only, not Governor Executed. Never write simulated outcomes into authoritative API/proposal/Treasury caches or call queue/execute/signing from simulation. Actual transaction controls retain their independent eligibility and confirmation path. Avoid unsafe HTML for arbitrary proposal labels.

Requested/cumulative demand is not reserved money: Pending/Succeeded/Queued reserve nothing. Show hypothetical expenditure only for executed trace entries; failed attempts cost no modeled BUD, no paid flag. Already-paid set has no amount history in adapter output: do not invent an 'already-paid total' from the current request amounts. Transfer and BudgetDisbursed describe the same actual payout; do not double count. This model does not calculate quorum/ETA/roles/gas/concurrency, global token supply or funder balances.

## Bounded work and acceptance

Source limits: 1000 proposals, 10000 steps, 10000 initial paid IDs, 16 explicit plans (nonempty comparison), 2000000 JSON characters. Reject excess before simulation/import expansion. Keep explicit step order; no permutation enumeration. Memoize by validated definition/plan revision and run on deliberate submit or debounce editor changes. Paginate/window large traces and avoid rendering up to 160000 comparison rows at once. These are implementation requirements/opportunities, not measured defects in a nonexistent What-if UI; no evidence currently requires a Web Worker.

Acceptance for the future implementation: focused component tests for all states, stale resolve/reject after chain/deployment/pin/proposal/order changes, exact >MAX_SAFE_INTEGER/uint256 serialization, A–G semantics, paid-scope refresh, no wallet/signing calls, authoritative-cache isolation; frontend TypeScript/build and actual browser visual review. Current existing SC06/API tests are NOT substitutes for those absent What-if UI tests.

Live acceptance remains **SKIP / AUTHORIZED INPUTS PENDING**. TV1/deployment owner: approved endpoint/instance/deployment and independently trusted patched runtime hashes. TV2/chain owner: exact H/hash and numeric confirmation/finality/staleness policy plus scoped transport. TV4: authorized bounded read-only EIP-1898/archive proof. TV3: implemented caller/UX/context safety and browser proof. Do not unblock these by probing endpoints, deploying, seeding, signing, broadcasting or using Issue40/receiver42 resources.
