# PR73 focused consumer static review

## Scope and evidence status

- Checkout reviewed: `/tmp/tv1-pr73-review`.
- Head: `614b09550a4057ff16f562df89ed5f7dd641777f` (`feat(frontend): add SDK-backed hypothetical budget simulator`).
- Focused comparison: `d2a325fa7ba238ccada215e547aa363ee519cf16..614b09550a4057ff16f562df89ed5f7dd641777f`.
- Integration commit parents: PR69 `b1f9076e6f573061a7d1ea656eec0205a2f48caf`, PR62 `0dde7d3935fb761854de9a5d6df98ebc7a8fba17`.
- Observed through source inspection: 14 focused changed files, 1,012 additions and 10 deletions. Read the complete contents of every focused TypeScript/TSX file and test, the complete added CSS, README changes/full surrounding documentation, `.dockerignore`, and `deploy/Dockerfile.frontend`.
- Also read the shared `GovernanceAddress` implementation and relevant existing GovernancePage/WalletPanel clipboard tests, application entry/provider wiring, wallet/config/controller boundaries, frontend compiler/dependency/Vite configuration, and the SDK's public types and actual comparison/validation/transition/formatting dispatch used by this consumer.
- **Static review only. No tests, builds, lint, browser sessions, installs, or live/API/RPC/wallet checks were run by this reviewer.** Descriptions of existing tests below describe their source assertions, not observed passing results. The parent owns dynamic QA.
- No product files were changed. This document is evidence outside the product checkout. No commits, pushes, or GitHub submissions were made.

## Finding: Generate a unique default name when adding a plan

- Priority: **P2**.
- Confidence: **1.00** (deterministic source-level state transition and explicit consuming validator).
- Patch anchor: `frontend/src/pages/WhatIfPage.tsx:81`.
- Consumer-side confirmation: `frontend/src/data/whatIf.ts:44-55` forwards every plan name unchanged to `compareScenarios`; `simulator/comparison.ts:15-23` rejects a repeated name with `INVALID_SHAPE` before producing any results.

The Add Plan handler names a plan `Kế hoạch ${current.plans.length + 1}`, but deleting a plan decreases the count without renaming the surviving plans. Starting from the default two-plan draft, add a plan (named `Kế hoạch 3`), delete either original plan, and add another plan. Both new plans are now named `Kế hoạch 3`. Running the simulation consequently fails validation for the entire comparison, although the user only used the page's add/delete controls and never supplied a duplicate name. Select an unused default name based on the current names, rather than assuming array length determines a unique name. Internal keys are unique; the collision is in the externally validated plan name.

### Exact source proof (not a browser reproduction)

1. `frontend/src/data/whatIf.ts:83-84`: default/order preset has two differently named plans, `A trước` and `B trước`.
2. `frontend/src/pages/WhatIfPage.tsx:81`: adding a plan at length 2 assigns the name `Kế hoạch 3` and an empty step list. Empty plans are otherwise valid.
3. `frontend/src/pages/WhatIfPage.tsx:86`: deleting an original plan filters by its stable key; the surviving `Kế hoạch 3` name is unchanged and length returns to 2.
4. The same handler at line 81 assigns `Kế hoạch 3` to the next addition.
5. `frontend/src/data/whatIf.ts:44-55`: both names reach the real SDK unchanged.
6. `simulator/comparison.ts:20-23`: the first such name enters `names`; the second triggers `invalid('INVALID_SHAPE', alternatives[i].name)`.
7. `frontend/src/pages/WhatIfPage.tsx:37-40`: `run` clears any comparison, catches the validation exception, and shows only an input error; no plan results are available until the user manually repairs a generated name.

This is introduced by the focused consumer commit: both this handler and all draft plan naming are new. SDK duplicate-name rejection is an inherited, appropriate contract, not the defect.

## Detailed consumer trace

### 1. Navigation, layout, imports, and network/security boundary

- `frontend/src/main.tsx:1-13` imports both global styles and wraps App in StrictMode and the existing WalletProvider. `frontend/src/App.tsx:16,25,33,128` imports the new page, exposes `/what-if` in navigation, recognizes its banner state, and dispatches the route explicitly. The former disabled simulator tab is replaced, not duplicated.
- `frontend/src/App.tsx:75-92` retains the existing mobile close/focus and active NavLink handling for the new navigation entry. `App.tsx:113-121` provides hypothetical-only copy and suppresses missing-deployment/wrong-network transaction warnings on the exact `/what-if` pathname. `App.tsx:135` mounts ApiHealth only on the dashboard; What-if itself does not add an API-status sidebar/read.
- `frontend/src/pages/WhatIfPage.tsx:1-6` imports React, the public pure simulator entry, address display, result display, and the draft adapter. Its draft adapter and results component also import the public pure SDK entry. `simulator/index.ts:1-8` exports types, validation, engine, order helpers, comparisons, and formatting, **not** `snapshot.ts`. The transitive pure closure read was `validation.ts`, `engine.ts`, `scenarios.ts`, `comparison.ts`, `formatting.ts`, and `types.ts`. Address normalization uses `ethers.getAddress`; no consumer invocation constructs a provider, reads a snapshot, signs, or submits a transaction.
- What-if rendering/copy controls do not create explorer links: every new GovernanceAddress call passes an address/request ID and label, without `href`. The sole generated download URL is a local object URL. User-supplied IDs/names/addresses are rendered as React text/props, not HTML or executable code.
- Existing global wallet behavior is not a What-if isolation mechanism: `frontend/src/chain/wallet.tsx:34` creates the configured public client, `:136-141` starts discovery, `:167-175` can passively request `eth_accounts` and `eth_chainId`, and `:190-209` reads GOV values when a configured matching account exists. Those effects are in the inherited WalletProvider above Routes, not new consumer calls. It would be inaccurate to claim the entire real App can never contact a wallet/RPC while showing this route. This is inherited PR69 application behavior and is **not** reported as a patch-introduced security defect.
- The inherited header still offers explicit wallet controls (`components/WalletAccountMenu.tsx:85-90`). Existing transaction control remains above Routes (`App.tsx:29-30,104-107,127`; `chain/useTransaction.ts:17-48`), so entering What-if does not recreate self-delegation state or lose its in-flight guard. No hypothetical result is wired into that transaction controller.
- `frontend/src/App.test.tsx:192-244` adds mobile/direct-route assertions with API/wallet hooks mocked; `:276-291` adds What-if to global notice coverage; `:305-343` and `:413-439` exercise retention/rejection while navigating off Governance to What-if. These test assertions must not be misreported as a full unmocked WalletProvider/RPC proof.

### 2. Stable identity, add/delete/rename, and queued updates

- `frontend/src/data/whatIf.ts:4-19` separates proposal, plan, and step keys from editable proposal IDs and plan names. Execute steps retain `proposalKey`, not the display label or array position.
- `frontend/src/pages/WhatIfPage.tsx:14-15` uses a monotonic `new-` key namespace. Presets use a separate fixed namespace (`data/whatIf.ts:72-84`), and imports use `import-proposal-*`, `import-plan`, and `import-step-*` (`:58-66`). Editing an opaque imported proposal ID cannot collide with those internal keys. Keys are not reset on preset/import, avoiding reuse of previously added `new-*` identities during the mounted page lifetime.
- `WhatIfPage.tsx:19-26` updates proposal/plan/step objects by stable key using functional React updates and current nested arrays. `data/whatIf.ts:43-48` resolves the current editable proposal ID only at SDK conversion time, so all repeated attempts follow a rename. The SDK continues to apply case-sensitive proposal IDs.
- Deleting a proposal (`WhatIfPage.tsx:77`) deliberately leaves execute steps present. `:88` adds an explicit deleted-proposal option instead of silently allowing the select to retarget another proposal. `data/whatIf.ts:46-47` raises UNKNOWN_PROPOSAL when converting such a reference. Re-adding a proposal with the same display ID uses a different internal key and therefore does not revive a deleted reference implicitly.
- Step reorder (`WhatIfPage.tsx:28-35,89`) copies and swaps only the current plan's steps. Delete and append operate on current step arrays (`:89,92`). Retry is an ordinary explicit execute step; no editor/adapter operation deduplicates repeated attempts or synthesizes retries. Empty and partial plans are forwarded, not expanded to permutations.
- Functional updates are used for appends, deletion, and field patches. The baseline promotion handler at `WhatIfPage.tsx:86` does capture `plan` from the render; a hypothetical same-batch edit plus promotion could use that captured object. No actual supported user-event sequence proving lost edits was established, so this is **not** a finding. Likewise, key allocation in a functional updater may advance the ref more than once under StrictMode, but gaps do not break uniqueness or redirect references. No speculative React batching defect is asserted.
- The generated plan-name collision above is the concrete add/delete defect, independent of batching and independent of internal key uniqueness.

### 3. Baseline and independent plan operation

- `WhatIfPage.tsx:81-86` supports adding/removing plans and promotes a selected alternative to the first position while retaining the other plans. Removing the baseline naturally promotes the next remaining plan; removing every plan is allowed as an editable draft and produces the SDK's explicit invalid-input error when run.
- `data/whatIf.ts:44-55` passes the actual array order to `compareScenarios`. `simulator/comparison.ts:12-25` validates every plan and executes each from the same validated definition. There is no carry-over of paid IDs, executed proposals, or final balance between variants.
- `simulator/comparison.ts:26-35` chooses variant 0 as baseline, computes alternative-minus-baseline deltas and explicit executed-set differences. `components/WhatIfResults.tsx:96-109` displays that baseline and those SDK differences without recomputing financial outcomes.
- Repeated plan names are rejected by the SDK and therefore cannot silently conflate keyed result articles; the new automatic naming can nevertheless create that rejected state, as reported.

### 4. Invalidation, reset/presets, import failure, and result lifetime

- All semantic draft-edit handlers route through `WhatIfPage.tsx:16-17`, clearing comparison and run error when the draft changes. No asynchronously completed simulation can republish a stale result: `run` and the SDK comparison are synchronous (`:37-40`).
- Presets replace the draft, clear import errors, and run exactly the new input rather than the previous render's draft (`:42-45`). Initial mount contains only an editable preset draft with comparison null (`:9-10`), not fabricated initial results.
- Successful JSON import validates/parses before replacing the draft (`:46-49`; `data/whatIf.ts:70`) and uses `update`, invalidating results without auto-running. A failed import sets only `importError`, leaving the current valid draft/result intact; this is the stated import behavior, not stale-result acceptance of invalid input.
- Editing the JSON textarea alone does not alter the active draft or invalidate its result. The text is pending input until the user chooses Import; the UI explicitly says successful import replaces the draft and does not run (`WhatIfPage.tsx:63`). Treating unimported text as a new active scenario would be an unstated contract.
- Navigating away unmounts the page and thus discards local draft/results. No persistence is claimed by this page. Download cleanup follows result unmount (`components/WhatIfResults.tsx:72-78`).

### 5. Exact financial BigInt path and cumulative rendering

- Monetary form fields are text with decimal input hints (`WhatIfPage.tsx:59,74,88`), avoiding browser number coercion. `data/whatIf.ts:23-28,35,40,45` calls SDK `parseBUD` and preserves typed ScenarioValidationError codes while giving draft field paths. No monetary Number, parseFloat, rounding, or locale conversion is used in the adapter.
- `simulator/formatting.ts:15-21` validates exact unsigned plain decimals, pads to 18 decimal base units with BigInt, and enforces uint256. `simulator/validation.ts:40-45,83-90,107-110` distinguishes a zero initial balance from strictly positive disbursement/top-up amounts. Malformed syntax, >18 fraction digits, zero payouts, and out-of-range inputs fail rather than become simulation outcomes.
- `simulator/engine.ts:25-45` tests top-up overflow before changing balance; rejected top-ups are traced but not counted in totalTopUps. It updates totalDisbursed/totalTopUps as BigInt cumulative totals, which can legitimately exceed one uint256 over repeated spend/refund cycles.
- `frontend/src/data/whatIfFormatting.ts:4-10` handles sign separately, uses SDK formatBUD for uint256 magnitudes, and for larger totals formats the integer quotient plus the exact formatted remainder. The remainder is below BUD_UNIT, so slicing the initial `0` retains the full decimal fraction; an exact multiple gets no fractional suffix. Zero has no plus/minus; nonzero positive comparison differences get `+`; negative totals/differences retain `-` without entering the unsigned SDK formatter.
- `components/WhatIfResults.tsx:34-38,63-64,104-106` uses this formatter for every financial KPI, trace amount/balance, and comparison delta. Neither a large cumulative total nor a negative difference reaches SDK formatBUD directly.
- Tests read: `data/whatIfFormatting.test.ts:5-20` covers one wei, signed deltas, huge 10^80-scale totals, exact multiples and zero; `components/WhatIfResults.test.tsx:144-164` constructs actual SDK totals beyond uint256 and both baseline directions. No runtime result for these tests is claimed here.

### 6. JSON contracts and download implementation

- `simulator/formatting.ts:9-12,36-47` requires canonical integer base-unit strings at JSON amount fields, applies a 2,000,000-character input limit, and validates the full TreasuryScenario shape after parsing. The consumer delegates to it rather than coercing JSON numbers or inventing its own parser (`data/whatIf.ts:70`).
- `data/whatIf.ts:58-66` converts validated BigInt base-unit values back to exact human BUD strings, reconstructs the paid-ID textarea, and maps every validated execute proposal ID to its imported proposal key. The SDK has already guaranteed the referenced proposal exists, so the non-null assertion is not a fabricated fallback. Top-ups remain top-ups and repeated executes remain repeated executes.
- Input is explicitly TreasuryScenario JSON (`WhatIfPage.tsx:63`); output is explicitly a comparison result (`components/WhatIfResults.tsx:80-95`, `WhatIfPage.tsx:99`). The result download is not a promised round-trip scenario export. Rejecting a result JSON at the scenario importer is therefore not a defect.
- `simulator/formatting.ts:31-33` serializes every BigInt to a base-unit integer string, including negative differences. `WhatIfResults.tsx:81` serializes the whole comparison, not a reformatted partial UI model.
- `WhatIfResults.tsx:80-90` builds an application/json Blob and local object URL, appends a real download anchor, assigns a fixed safe filename, clicks, removes the anchor in finally, and delays URL revocation for one second. `:72-78` cancels pending timers and revokes URLs on unmount. Multiple actual createObjectURL calls produce independent URLs tracked in a Map. No upload or network endpoint participates.
- Existing focused tests read (`WhatIfResults.test.tsx:172-195`) assert the entire serialized comparison, signed JSON delta, filename/MIME, delayed revoke, and unmount cleanup. These assertions are not a substitute for the parent's real browser download verification.

### 7. Result semantics and exhaustive receiving dispatch

- Producer/consumer trace checked end-to-end: `ScenarioDraft` -> `scenarioInputs` definition/plans -> SDK validators -> `compareScenarios` -> `simulateBudget` -> ScenarioComparison -> `WhatIfResults` -> VariantResult/Outcome/IdList. No new producer-only variant was assumed to work without inspecting receiving dispatch.
- Both StepDraft variants are handled explicitly by `data/whatIf.ts:44-48`. Both SDK ScenarioStep variants are handled in `simulator/validation.ts:103-116` and `engine.ts:25-47`. Both StepTrace variants render all applicable fields at `components/WhatIfResults.tsx:58-64`.
- All seven current SDK outcomes are explicitly labelled by the Record at `WhatIfResults.tsx:6-14`: executed, not-eligible, proposal-already-executed, request-already-paid, insufficient-budget, applied, and balance-overflow. Null lastOutcome renders the distinct unattempted text (`:16-18`). No emitted outcome is silently discarded.
- `simulator/engine.ts:17-22` preserves outcome precedence and `:44-46,53-55` distinguishes final executed status from last attempt result and transient failure. `WhatIfResults.tsx:41-44,48-52` displays the SDK executed/failed/unattempted sets, paid IDs (including initial ones), attempts, lastOutcome, and ever-executed boolean separately. A proposal that succeeds after a failed attempt is not misclassified as finally failed; an already-executed retry is not mislabeled as never executed.
- Every trace row retains SDK's zero-based step index, kind, proposal/request/recipient when applicable, attempted amount, outcome, and before/after balances (`:55-65`). No top-up recipient or fake transaction hash is manufactured.
- `WhatIfResults.tsx:104-109` displays all three signed deltas and the funding-difference caveat when applied top-up totals differ. Newly/no-longer executed lists are SDK sets rather than invented profitability/ranking claims. The hypothetical-only caveats are present in the page, result surface, and global banner.
- `data/whatIf.ts:89-100` maps every current ValidationCode to a user-visible error plus path/code, not to a successful result. Unexpected exception details are not reflected verbatim into the UI.

### 8. Shared GovernanceAddress and clipboard behavior

- `frontend/src/components/GovernanceAddress.tsx:3-24` is inherited unchanged by this focused delta. It preserves the full supplied value in a title, screen-reader text and copy argument, while shortening only the visual text. What-if passes the raw current form value in the editor and SDK-normalized values in results, matching the page's casing disclaimer.
- Copy success is shown only after writeText resolves (`:8-15`). A rejected or absent clipboard API is caught and reports failure, not success. A per-copy request token prevents an older completion from replacing the newer copy status; address-change/unmount cleanup advances the token (`:4-6`) and the rendered status also requires matching address (`:22`). No route-local copy request changes wallet/session/financial state.
- Reviewed existing clipboard test assertions: `pages/GovernancePage.test.tsx:216-243` (delayed success, rejection, old completion after refresh) and `components/WalletPanel.test.tsx:245-286` (full address, rejection, old completion after account change). New consumer assertions at `pages/WhatIfPage.test.tsx:103-122` cover entered casing, stale completion after field edit, rejection and later success; `components/WhatIfResults.test.tsx:110-120` checks normalized result values for treasury/request/recipient copy.
- No patch-introduced clipboard corruption or link injection defect established. Other historical clipboard/display policy concerns in the inherited shared component are not re-audited as PR73 bugs.

### 9. CSS and build/deployment closure

- Entire added stylesheet block read: `frontend/src/approved-dashboard.css:848-961`. Selectors are scoped under `.what-if-page`; it retains min-width:0 through grids/cards/scroll containers, wraps long text, uses horizontally scrollable trace/proposal tables, and changes grids/actions at 1100/760/600px. Focus-visible rules and mobile input/button target sizes are explicit. These are source observations, **not** a claim of visual verification.
- `frontend/tsconfig.app.json` keeps the existing compiler guards. No guard is disabled by the patch. `frontend/package.json` still builds with tsc before Vite; `frontend/vite.config.ts` adds no shim or SDK copy.
- `deploy/Dockerfile.frontend:4-10,14` installs production root dependencies for ethers, keeps the separate frontend install, and copies simulator sources and the additional shared ABI JSONs. `.dockerignore:8-9,59-60` admits those files under the existing deny-by-default context. `package.json` actually lists ethers as a root production dependency. No new runtime secret/config copy is added by the focused delta. Existing Docker context/font coverage is inherited and not a new consumer finding.
- `frontend/README.md:5-6,13-22,64-90,176-180` documents root dependency installation, direct SDK consumption, amount/JSON boundaries, hypothetical-only behavior, opt-in snapshot separation, and Docker closure. The focused patch does not claim chain authorization, wallet signatures, verified receipts, or production/live readiness from these simulated results.

## Existing coverage and deliberate non-findings

- Read all `data/whatIf.test.ts`, `data/whatIfFormatting.test.ts`, `pages/WhatIfPage.test.tsx`, `components/WhatIfResults.test.tsx`, and `App.test.tsx`. Their assertions cover core presets, rename/delete identity, step reorder/baseline, invalidation, JSON parsing, copies/downloads, uint256 precision and cumulative results, and global wallet/controller retention.
- The plan-name collision is not covered by the current page test that adds only one fresh plan; the data test rejecting manually duplicated names does not ensure auto-generated names stay valid after deletion.
- Not reported: absent scenario round-trip export (not promised); pending JSON edits not replacing active draft (explicit import control); inherited passive wallet/RPC reads (above Routes before this patch); hypothetical batching-only lost updates without a supported event path; enormous allowed DOM trees without a measured consumer-visible failure; visual assertions without a browser result; independent historical SDK/snapshot issues outside this consumer delta.

## Verdict

**Incorrect, one P2 consumer defect:** ordinary add/delete/add plan operations can create duplicate default names and block the entire simulation at the SDK's duplicate-name validator. No other patch-introduced, evidence-backed financial, routing/dispatch, JSON, download, clipboard, or security-boundary defect was established by this static review. Dynamic QA remains with the parent; no checks were run here.
