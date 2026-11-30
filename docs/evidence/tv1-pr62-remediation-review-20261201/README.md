# TV1 PR62 remediation review — 01/12/2026

**TV1 MODULE-OWNER REMEDIATION ACCEPTED — F62-TV3-01 VERIFIED FIXED.**
This is an owner-scoped COMMENT on an owned PR, not independent external approval or full PR/release acceptance. No product source was changed in this review.

## Exact source and review state

- PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/62 — OPEN, Draft, mergeable/clean when checked.
- Reviewed HEAD: `0dde7d3935fb761854de9a5d6df98ebc7a8fba17`.
- Current Dev/base: `cdc4a313392e3694f67bec87d051c46772a733ea`; Dev is an ancestor, 23 ahead / 0 behind.
- Original reviewed source: `d4a0fb563e66be951760167a6f62b246821dc17c`.
- Actual compiler fix: `63239bc05c2d6e2277fae079594f33efdea20040`.
- TV4 evidence: `231c821456010f590719caa1b10df16ac83c0681`.
- Dev integration merge: `ce1c89ac227876e429e322a7dff9d3b3dcf215db`; latest HEAD adds evidence only.
- GitHub merge candidate: `2a8cbaffe281b0930ae47dd514a2cd017a08c869`; parents current Dev + HEAD; tree `c5aa96de6e23a8353307ccf5a1edcfbf07678a8e` equals HEAD tree.
- Existing TV3 finding [6101470823](https://github.com/SE2026-21-1/dao-budget-simulator/pull/62#pullrequestreview-6101470823), detailed [findings](https://github.com/SE2026-21-1/dao-budget-simulator/blob/fc855bc21ba27d77ac89100f71381285f107c2fb/docs/evidence/tv3-whatif-consumer-review-20261129/findings.md), TV2 COMMENT/PARTIAL 6101556445 and TV4 COMMENTs 6102847268/6102965065 were read. No inline review threads were present. No other review was dismissed/resolved.

## Source verification

`remediation.diff`, `source-comparison.json`, `current-base-files.txt` and `integration-first-parent.txt` record the exact comparisons. All eight simulator files have identical Git blobs and SHA256 from the fix through TV4 evidence, integration, latest HEAD and merge candidate. Six files are byte-identical to original d4. Only `simulator/validation.ts:10–19` and `simulator/snapshot.ts:46–55` change: constructor parameter properties become explicit typed readonly fields plus assignments. Constructor argument types/order, error names, codes, messages, path/field and Error inheritance are preserved. Readonly is a TypeScript contract, not runtime object freezing.

Core guard ordering, atomic failure, balances, request uniqueness and retry remain in `simulator/engine.ts:17–48`; explicit plans and signed alternative-minus-baseline deltas remain in `comparison.ts`; no optimization or Governor/Timelock authorization is modeled. Exact amount validation/formatting remains unchanged. The adapter's chain/H/hash anchors, EIP-1898 state reads, independently expected runtime Keccak, token binding/decimals, supplied-request scope, deadline, abort and sanitized transport errors remain unchanged (`snapshot.ts:71–168`).

`contracts/`, `shared/`, `indexer/`, `frontend/`, `deploy/`, `scripts/` and both lockfiles are byte-identical to current Dev. The Dev integration includes other reviewed work (including PR65/68); it is not part of the two-class compiler remediation. No fresh whole-contract security acceptance is inferred from this comparison.

## Fresh independent execution

Node 24.15.0; npm 11.12.1; root TypeScript 5.9.3; frontend TypeScript 6.0.3; ethers 6.17.0; tsx 4.23.15; Vite 8.3.4. Existing isolated installs were reused only after proving both lockfiles byte-identical. No install/cache duplication was needed. The frontend install does not itself contain ethers.

| Check | Actual command (isolated exact-HEAD root) | Exit / actual result | Evidence |
|---|---|---|---|
| Root types | `npm run typecheck` | 0 | `raw/root-typecheck.*` |
| Root compiler build | `npm run build` | 0 | `raw/root-build.*` |
| Existing full narrow suite | `npm run test:simulator` outside sandbox | 0; **146 PASS / 0 FAIL / 0 SKIP** | `raw/simulator-unsandboxed.*` |
| Frontend direct source importer | `node frontend/node_modules/typescript/bin/tsc -p frontend/tsconfig.tv1-pr62-consumer.json` | 0; no diagnostics | `raw/frontend-import.*`, `raw/frontend-config.stdout` |
| Readonly negative compiler probe | same compiler, `-p frontend/tsconfig.tv1-pr62-readonly-negative.json` | expected 2; **exactly four TS2540**, no unrelated diagnostic; contract PASS | `raw/readonly-negative.*`, `raw/readonly-verdict.txt` |
| Full error identity + synthetic consumer | `node --import tsx --test tests/simulator/__tv1_pr62_error-contract.test.ts` outside sandbox | 0; **12 PASS / 0 FAIL / 0 SKIP** | `raw/error-contract.*` |
| Existing documentation examples | two exact JS heredoc bodies from `docs/what-if-budget-examples.md`, each via `node --import tsx --input-type=module` | 0; **2 examples PASS** | `raw/documentation-examples.*`, `examples/doc-example-*.mjs.txt` |
| Browser-target library probe | `node frontend/node_modules/vite/bin/vite.js build --config <review-scratch>/vite.config.mjs` | 0; 158 modules; 100.55 kB output | `raw/browser-bundle.*`, `examples/vite.config.mjs.txt` |
| Product whitespace | `git diff --check origin/Dev HEAD -- . ':!docs/evidence'` | 0 | `raw/product-diff-check.*` |
| Exact source/lock/ancestry comparison | `python3 <review-scratch>/source-evidence.py` | 0 | `raw/source-comparison.*`, `source-comparison.json` |

The first sandbox suite invocation reported eight file-level successes rather than individual tests. Its log and a diagnostic direct-file invocation are retained; they are not added to the confirmed 146 count. The outside-sandbox rerun supplies the actual per-test results. The additional 12 tests exercise class identity, prototype, Error inheritance, names, codes, exact messages, metadata, nested validation propagation, sanitization, anchor mismatch, code mismatch, timeout, abort and the typed pinned consumer with an entirely synthetic transport. No accepted assertion or production test was weakened.

Frontend probe imports actual `../../simulator/index.ts` and `../../simulator/snapshot.ts`. It extends the real app config, changes only the temporary entry/include and tsbuildinfo destination, and keeps erasableSyntaxOnly/noUnused/verbatimModuleSyntax/noEmit and all other app flags. App config does not explicitly enable strict; no check was disabled, and root strict remains enabled. `raw/frontend-config.stdout` captures the resolved options. Both error constructors retain readonly code and path/field, proved by expected compiler rejection. Only the five reviewer-created temporary source/config files were removed afterward; tracked source is clean.

## Current CI evidence (read, not locally rerun)

`ci.json` records all seven exact-event-HEAD workflows as completed/SUCCESS: PR runs 46264824489 (TV4 CI), 46264824475 (SC10 offline), 46264824504 (Foundry fallback), 46264824453 (What-if); push runs 46264821486, 46264821394, 46264821398. This is workflow status, not a claim every step ran: TV4's publish-images job is intentionally SKIPPED on the PR.

Actual downloaded logs for PR jobs 141352348013 (simulator), 141352347777 (Foundry VM differential) and 141352348364 (frontend) show checkout **2a8cbaf…**, not a direct checkout of event HEAD. Its tree equality with reviewed HEAD is independently checked. Excerpts preserve timestamps/checkout/commands/results. Simulator CI reports **146/0/0** plus root types/build; differential CI reports **10/0/0** (parent + nine campaigns against production Treasury in Foundry VM). Frontend CI runs existing `tsc -b && vite build`; it does not import What-if in the production app. Neither that build nor Netlify preview success proves What-if UI integration.

Historical TV1/TV2 146, TV4 144 and past differential/Foundry evidence remain separate. [TV2 raw log](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2fdc0174792358697e94c0698a77122d7752e6db/docs/evidence/tv2-review-20261129/pr62-simulator.txt) was read. No historical counts are added to fresh results. Full Foundry/differential/backend/SC06/QA/lifecycle/wallet campaigns were deliberately not rerun because algorithms/contracts did not change. Live RPC was not performed or authorized.

## Finding and acceptance matrix

| Area | Expected / actual evidence | Disposition | Remaining owner |
|---|---|---|---|
| F62-TV3-01 | No parameter-property syntax; actual frontend direct importer exit0 | **VERIFIED FIXED** | TV3 own narrow re-review disposition |
| Public errors | Same constructors/name/message/code/path/field/inheritance/instanceof; 12 tests + readonly compiler rejection | **ACCEPTED SCOPED** | TV1 if a new module finding appears |
| Core Treasury semantics | Exact unchanged algorithms + fresh full 146 suite | **ACCEPTED SCOPED** | Caller supplies truthful eligibility/input |
| Pinned adapter | Only error syntax changed; 37 existing synthetic adapter tests within 146 + targeted error checks | **ACCEPTED SCOPED** | Trusted caller context/live provider not proven |
| Current Dev integration | Base ancestor, protected paths equal Dev, root types/build, current merge-tree CI | **ACCEPTED SCOPED** | Recheck relevant new source if HEAD/base changes |
| Frontend TypeScript | Actual TS6.0.3, unchanged app guards, real core+adapter closure | **ACCEPTED SCOPED** | TV3 chosen consumer boundary |
| Browser packaging | Isolated browser-target bundle exit0; no browser execution and no frontend-only container consumer | **PARTIAL** | TV3/TV4 source closure + dependency packaging |
| Production What-if UI | No production What-if consumer; hypothetical UX states/cache integration not implemented | **NOT IMPLEMENTED** | TV3 after current UI work; TV2 transport coordination |
| Live read-only | Endpoint/deployment/public addresses/trusted patched runtime Keccak/H/hash/numeric confirmation-finality/max-staleness/grant absent | **SKIP / BLOCKED** | TV2 trusted context; TV4 independent verification after authorization |
| Selected release scope | No authoritative group SDK-vs-UI/offline-vs-pinned/bridge decision recorded in reviewed discussion | **BLOCKED** | TV2 group decision at PR62/Issue44 |

No new Critical/High/Medium defect was found in the reviewed module remediation. The known packaging, production-consumer and live/release gaps remain explicit; they are not fabricated module vulnerabilities or accepted production functionality. TV3's unrelated historical malformed-API finding is outside this remediation and is not dismissed by this report.

## Consumer handoff and merge gates

See `consumer-contract.md`, `examples/consumer.ts.txt`, exact copied `examples/public-types.ts.txt`, `examples/error-contract.test.ts.txt`, and `reproduce.md`. Offline workflow is validated bigint input → explicit order/steps → simulate → exact final balance/trace → optionally compare named plans. No wallet is needed. Pinned workflow separately requires trusted authorized context and retains source metadata; simulation success grants no execution permission.

Next actions, without repeating accepted full campaigns:

1. TV3 @LangXiTrum2005 records its narrow compiler re-review; chooses browser consumer boundary and verifies final production bundle/runtime closure. Then implements agreed What-if flow after current UI work, including validation/loading/error/empty, order/top-up/retry, exact display, trace/comparison, cancellation/stale result and cache isolation acceptance.
2. TV2 @daongocuong records whether What-if belongs in the selected release, SDK vs production UI requirement, offline vs pinned mode, bridge vs direct import, owners and acceptance criteria. User intent for a later UI is not formal group release authorization; exclusion is not inferred.
3. For any selected live mode: provide approved public endpoint/current deployment/addresses, independently trusted patched Treasury/BUD runtime Keccak, exact H/hash, numeric confirmation/finality and max-staleness policy, then separately authorize read-only checks. TV4 @dung0611 independently verifies that path and applicable current-source QA. SC10 PublicNode permission, historical Issue40 endpoints and receiver42 are not permissions here.
4. Maintain Draft until the applicable group/consumer/live gates and required peer dispositions are satisfied. Recheck relevant new source/base deltas before merge. This owner COMMENT does not replace other reviewers or authorize merge/release.

Original SC06 checkout remains clean at 83301112c10bcc60635e7ec7180f8049f75d4ba9; original What-if worktree remains clean at d4a0fb5…; isolated source worktree remains at exact reviewed HEAD. Evidence is on a separate branch from Dev. No source/config/deployment/wallet change, live RPC, signing, broadcast, review dismissal, Draft change, merge or release promotion was performed. Protected resources were untouched.

`SHA256SUMS` covers this packet's files (excluding itself). Offline hashes establish packet integrity, not blockchain/provider authenticity. Timestamps in raw logs are UTC (local review date Asia/Bangkok: 01/12/2026).
