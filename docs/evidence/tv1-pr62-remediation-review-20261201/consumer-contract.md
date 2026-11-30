# TV3 consumer contract — exact PR62 0dde7d3…

## Public entries and dependencies

Core source entry: `simulator/index.ts` (internal imports use `.js` specifiers); separately opt-in adapter: `simulator/snapshot.ts`. Root compiler output after `npm run build`: `dist/simulator/index.js` and `dist/simulator/snapshot.js`. This private repository does not currently define a published SDK package/exports map or generated declaration distribution; do not invent an npm package import. Root validation needs ethers; snapshot additionally needs Treasury.json and BudgetToken.json from shared/abi. Build output/source closure must accompany the chosen boundary.

Core function signatures (actual exports):

```ts
validateDefinition(input: unknown): ScenarioDefinition
validateScenario(input: unknown): TreasuryScenario
simulateBudget(input: TreasuryScenario): SimulationResult
withExecutionOrder(input: ScenarioDefinition, order: readonly string[]):
  Omit<TreasuryScenario, 'steps'> & { readonly steps: readonly ExecuteStep[] }
compareScenarios(input: ScenarioDefinition, plans: readonly SimulationPlan[]): ScenarioComparison
compareExecutionOrders(input: ScenarioDefinition, orders: readonly ExecutionOrder[]): ScenarioComparison
parseBaseUnits(value: unknown, path?: string): bigint // default path: 'amount'
parseBUD(value: string): bigint
formatBUD(value: bigint): string
parseScenarioJSON(text: string): TreasuryScenario
stringifySimulation(value: TreasuryScenario | SimulationResult | ScenarioComparison): string
```

Other core exports: ScenarioValidationError, LIMITS, UINT256_MAX, BUD_DECIMALS, BUD_UNIT, MAX_SCENARIO_JSON_LENGTH; all types from simulator/types.ts. Exact complete exported type declarations are copied unchanged in `examples/public-types.ts.txt`: DisbursementRequest, HypotheticalProposal, ScenarioDefinition, ExecuteStep, TopUpStep, ScenarioStep, TreasuryScenario, ExecutionOutcome, ExecutionTrace, TopUpTrace, StepTrace, ProposalResult, SimulationResult, SimulationPlan, ExecutionOrder, ScenarioDifference, ScenarioComparison. ValidationCode is declared in validation.ts, not re-exported by index.ts; consumers can refer to `ScenarioValidationError['code']` without inventing a barrel export.

## Inputs, transitions and outputs

Every interface property is readonly at type level; returned objects are not runtime-frozen. Validators copy and normalize input; avoid interpreting readonly as a runtime authenticity guarantee.

| Shape | Actual fields and rules |
|---|---|
| ScenarioDefinition | treasuryAddress nonzero valid Ethereum hex address; initialBalance bigint uint256 incl zero; optional initialPaidRequestIds (omission defaults to [], null rejects); proposals array |
| HypotheticalProposal | proposalId opaque case-sensitive trimmed nonempty string <=128 UTF-16 code units; executionAllowed boolean supplied assumption; request |
| DisbursementRequest | requestId bytes32 hex incl zero, normalized lowercase; recipient nonzero valid Ethereum address distinct from Treasury; amount positive bigint uint256 |
| TreasuryScenario | definition plus steps; no undeclared object fields accepted |
| ExecuteStep | `{ kind:'execute', proposalId:string }`; must reference a supplied proposal; repetitions mean explicit retry |
| TopUpStep | `{ kind:'top-up', amount:bigint }`, positive uint256; hypothetical funding only |
| SimulationPlan | `{ name:string, steps:readonly ScenarioStep[] }` |
| ExecutionOrder | `{ name:string, proposalIds:readonly string[] }`; convenience full permutation, every supplied proposal exactly once; no top-ups/retries |

Addresses are checked by ethers getAddress (including mixed-case checksum) then normalized lowercase. Duplicate proposal labels reject; two proposals may share requestId. Duplicate seeded paid IDs reject case-insensitively. Limits: proposals1000, steps10000, seeded paid IDs10000, plans1..16. Plan names use the proposal label validator and must be unique. Zero proposals/steps are valid. Explicit steps may omit proposals or repeat a proposal; full-permutation helpers may not.

SimulationResult fields: kind='hypothetical-budget-result-v1', treasuryAddress, initialBalance, finalBalance, totalDisbursed, totalTopUps, paidRequestIds, trace, proposals, executedProposalIds, failedProposalIds, unattemptedProposalIds. Amounts are bigint, lists readonly. Seeded paid IDs remain in paidRequestIds; each successful request is added once.

Execution trace fields: kind='execute', stepIndex, proposalId, requestId, recipient, amount, outcome, balanceBefore, balanceAfter. Outcome guard order is not-eligible → proposal-already-executed → request-already-paid → insufficient-budget → executed. Failures preserve balance/paid/executed state. A successful request cannot be paid again through a different proposal. ProposalResult has proposalId, requestId, attempts (including failures), executed and lastOutcome (null if unattempted); summaries follow input proposal order. failedProposalIds means attempted and never succeeded, not all transient failed attempts. executedProposalIds follows success order.

Top-up trace: kind='top-up', stepIndex, amount, outcome='applied'|'balance-overflow', balanceBefore, balanceAfter. Overflow produces a failure trace and does not mutate state or totalTopUps. Conservation: initialBalance + totalTopUps = finalBalance + totalDisbursed.

ScenarioComparison: kind='hypothetical-budget-comparison-v1', baselineName (first plan), variants [{name,result}] for every plan, differences for subsequent plans. Each difference has name, newlyExecutedProposalIds, noLongerExecutedProposalIds, totalDisbursedDelta, totalTopUpsDelta, finalBalanceDelta. Deltas are signed bigint alternative minus baseline. The engine compares supplied explicit plans; it does not search for an optimum or model Governor voting, Timelock ETA, roles or real execution eligibility.

## Exact BUD/JSON boundary

- BUD_DECIMALS=18, BUD_UNIT=10^18. All authoritative arithmetic uses bigint base units, never JavaScript Number/rounded display.
- parseBaseUnits requires canonical unsigned integer string ('0' or nonzero digit followed by digits), no whitespace/sign/grouping/exponent/leading zeros; enforces uint256. parseBUD accepts a plain nonnegative decimal human-BUD string with at most18 fractional digits, no coercion or rounding. Positive-only request/top-up constraints are applied by scenario validation.
- formatBUD accepts only nonnegative uint256 and produces a lossless decimal string. Cumulative totalTopUps/totalDisbursed can exceed uint256 over many bounded steps while individual balances/amounts remain uint256. Signed comparison deltas can be negative. Do not blindly pass negative/out-of-range cumulative values to formatBUD; preserve integer strings or implement a separately exact signed/cumulative display boundary.
- parseScenarioJSON accepts at most2,000,000 JS string code units and converts initialBalance/amount canonical base-unit strings to bigint, then validates strict shapes. It is a scenario parser, not a SimulationResult/comparison decoder.
- stringifySimulation serializes bigint as base-unit integer strings (including signed deltas), not human BUD values. It accepts scenario/result/comparison, not PinnedBudgetInput wrapper. If exporting wrapper provenance, use an explicit schema and bigint replacer; direct JSON.stringify of its bigint snapshot fails.

## Public errors

`new ScenarioValidationError(code, path)` extends Error; name='ScenarioValidationError', message=`${code}: ${path}`; readonly code/path. Codes: INVALID_JSON, INVALID_SHAPE, INVALID_UINT256, INVALID_ADDRESS, INVALID_REQUEST_ID, INVALID_PROPOSAL_ID, DUPLICATE_PROPOSAL_ID, DUPLICATE_PAID_REQUEST_ID, INVALID_EXECUTION_ORDER, UNKNOWN_PROPOSAL, LIMIT_EXCEEDED. Paths include scenario, treasuryAddress, initialBalance, proposals[i].request.amount, steps[i].amount, order, alternatives[i].name, scenarioJSON, BUD, or caller-supplied parseBaseUnits path. JSON reviver amount errors may use 'amount'; do not assume every JSON error has full proposal path.

`new SnapshotReadError(code, field)` extends Error; name='SnapshotReadError', message=`${code}: ${field}`; readonly code/field. Codes: INVALID_SNAPSHOT, RPC_READ_FAILED, INVALID_RPC_DATA, SNAPSHOT_MISMATCH, CONTRACT_MISMATCH, UNSUPPORTED_TOKEN, READ_TIMEOUT, READ_ABORTED. Fields describe input/options/timeoutMs/signal, chainId/block, runtimeCode/runtimeCodeHash, budgetToken/decimals or the active RPC method. Transport details/URLs/credentials are intentionally replaced, not returned as cause. Do not show unsanitized transport errors from a custom wrapper.

Nested invalid amounts/addresses/proposals in snapshot input can propagate ScenarioValidationError, not exclusively SnapshotReadError. Malformed snapshot/code hash text uses INVALID_RPC_DATA; unsupported timeout uses INVALID_SNAPSHOT. Catch unknown and narrow with instanceof for same-module runtime consumers; a future JSON/API bridge must define an explicit serializable error schema because instanceof does not cross process/realm/module copies.

## Separately opt-in pinned adapter

Actual exported adapter types are SnapshotReadMethod, SnapshotReadRpc, SnapshotReadOptions, PinnedChainSnapshot, TreasuryIdentity, PinnedScenarioRequest, PinnedBudgetInput, SnapshotReadCode; function readPinnedScenario and class SnapshotReadError. Exact declarations are in `examples/snapshot-public-interface.ts.txt`.

```ts
type SnapshotReadRpc = (method: SnapshotReadMethod, params: readonly unknown[]) => Promise<unknown>;
// Allowed methods: eth_chainId | eth_getBlockByNumber | eth_getCode | eth_call
readPinnedScenario(rpc, input: PinnedScenarioRequest, options?: SnapshotReadOptions): Promise<PinnedBudgetInput>
// options: { timeoutMs?: number; signal?: AbortSignal }
// input: { snapshot, contracts, proposals, steps }
// snapshot: { chainId: bigint; blockNumber: bigint; blockHash: string }
// contracts: { treasuryAddress; budgetTokenAddress; treasuryCodeHash; budgetTokenCodeHash } (strings)
```

Output kind='hypothetical-budget-input-from-pinned-chain-v1', source={snapshot,contracts,paidRequestScope:'supplied-proposals-only',queriedRequestIds}, scenario (TreasuryScenario with fetched balance and paid flags). State calls and code reads use `{blockHash, requireCanonical:true}` exclusively; blockNumber is used only for header anchors. Chain and exact H/hash are checked before/after. No latest-state or number-tagged-state fallback. All distinct normalized supplied-proposal request IDs are queried, including bytes32 zero; mappings are not enumerated globally. BudgetToken binding/18decimals and canonical ABI words are checked. Deadline is whole-read, default30000ms/max120000ms; AbortSignal aborts result acceptance. An arbitrary in-flight injected transport may continue executing after cancellation, so caller/transport must handle obsolete network work.

Expected runtime hashes must be independently trusted Ethereum keccak256 of exact deployed runtimes, including Treasury's immutable BUD patch. Artifact SHA256, a just-read untrusted code hash used as its own expectation, or archived addresses do not satisfy this trust input. Synthetic runtime examples here are never actual deployments.

## TV3 functional workflow and acceptance

Offline: user enters initial balance as decimal string → parseBUD (or import canonical scenario JSON) → supply proposals/paid assumptions → build explicit order or steps/top-up/retry → simulateBudget → render exact final balance/trace/outcomes → optionally compare named plans. Keep label “hypothetical”; loading/error/empty and field validation are distinct, failed attempts and never-successful summaries are distinct. No wallet, MetaMask, signing or automatic transaction is involved; success is not permission to execute.

Pinned: TV2/group first authorizes current endpoint/deployment/addresses and independently trusted runtime hashes, H/hash and numeric confirmation/finality/max-staleness policy. Caller enforces deployment identity/policy (these are not invented adapter fields), supplies relevant proposals/steps, runs readPinnedScenario with timeout/signal and then simulateBudget(input.scenario), retaining input.source. Display source/freshness and remaining hypothetical eligibility/top-ups. Abort obsolete reads, use a generation key to discard stale completions, and isolate simulation state/cache from authoritative API query cache. Never silently replace a failed live read with latest or a fixture. A backend bridge, if chosen, needs a separately agreed JSON/error transport contract and readonly endpoint allowlist.

Packaging: this review's actual TS importer and Vite8 browser-target library bundle both PASS with root dependencies and ABI files available. No browser-runtime execution or production What-if app integration was tested. Frontend package has viem but no ethers; the current frontend-only Dockerfile does not copy simulator or Treasury/BudgetToken ABI and does not install root deps. Deny-by-default .dockerignore also excludes that closure. TV3/TV4 should choose a bounded source/workspace package with declared ethers/ABI closure, or a separately compiled ESM/declaration package, and verify actual target/browser/container builds before acceptance. Do not disable compiler guards. Existing Netlify preview success has no What-if consumer; its effective build settings and chosen integration remain unverified.

Release decision is TV2/group-owned: SDK-only vs production UI, offline vs pinned, direct import vs bridge and per-owner criteria must be recorded at PR62/Issue44. This contract does not implement UI or authorize live reads. Full production/live acceptance remains pending.
