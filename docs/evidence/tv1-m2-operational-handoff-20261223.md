# TV1 M2 operational handoff — 2026-12-23

Status: **M2_HOLD / not authorized for signing, broadcast, deployment, installation, or cutover**.

This handoff is public and contains no endpoint credential, private key, signer configuration, signed bytes, transaction hash, private path, or secret.

## Source and integration boundary

- Operational CLI source: PR #153 exact head `afb240145789a4676979f79cacfc8c14f7037c51`.
- Contract/deployment source pinned by the CLI: `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.
- PR #155 execution revision: `757c39ef2b63a90a7ccd9a67c9fa15398ae50949`; merged into PR #154 only as `c8f6ab7eee0e755d597cf7ab7314ebbeb396e253`.
- #153 contains #151 and #152 in its ancestry. It is the shortest exact operational integration candidate, but requires explicit merge authorization and exact-head CI/review correspondence. #154/#155 are not prerequisites for the #153 operational scope.
- `scripts/sc10_option_b_authority.mjs` has `const installed = null`. `prepare`, `execute`, `reconcile` and `export` refuse with `OPTION_B_NOT_ACTIVATED`. `inspect`, offline `validate` and disposable `rehearse` do not install anything.
- There is no production owner/issuer launcher for fd3 password input and bidirectional fd4 detached approval/signature exchange. `serveOwner`, `produceInventory`, and `signActivation` are library callbacks used by tests. No live signer integration is present.

## Prerequisite classification

| Item | State | Source / evidence | Missing input or action | Owner | Blocks F1? | Parallel? |
|---|---|---|---|---|---:|---:|
| A. Account profile/allocation | READY (simulation); REVIEW_REQUIRED (final operational pin) | `scripts/sc10_case_profile.mjs`; [TV2 archive match](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7905212696); 279/279 reserve comparisons | Reuse original profile `40e60c10236accbdeb80527f5e0d96f4e7fbbf6a3c6adbf1595e70cdb8aadfd1` and witnessed map privately; verify final inventory binding, not another sizing run | TV4 + TV2 | Yes | Yes |
| B. Owner/custody enrollment | OWNER_EVIDENCE_MISSING + CODE_MISSING | `scripts/sc10_option_b_authority.mjs`, `scripts/sc10_option_b_owner.mjs`; prior 9/9 custody evidence | Approved issuer public key, enrollment bytes, durable custody/backup acknowledgement; production fd3/fd4 owner adapter | TV4 owner; TV1 implementation; TV2 review | Yes | Yes |
| C. External funding intake | OWNER_EVIDENCE_MISSING | `inventoryFromBytes()` requires `intake.json` with `EXTERNAL_INTAKE_RECONCILED_K2` | Actual external intake, source account, amount, reconciliation digest, K2 evidence | Owner + TV4 | Yes | Yes |
| D. K2 reconciliation | EXECUTION_EVIDENCE after external intake, before F1 | `scripts/sc10_option_b_campaign.mjs:verifyAnchor`; [TV2 finance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7905698219) | TV2 independently matches actual external tx, source fees, net credit, canonical receipt/two descendants and reserve; pin reconciliation bytes, then recheck anchor and actors. `verifyAnchor` alone does not verify the intake transaction | TV4 + TV2 | Yes | After C |
| E. Inventory/artifact pins | CONFIG_MISSING | `inventoryFromBytes()`, `tests/sc10-readiness-bindings.test.mjs` | Accepted inventory, profile/accounts/intake/helper/application/artifact hashes and five ABI pins | TV1 prepares; TV2 reviews; TV4 accepts | Yes | Yes |
| F. Installation/trusted config | CONFIG_MISSING + REVIEW_REQUIRED + AUTHORIZATION_REQUIRED | `admission`, `installationScope`, `verifyInstallation`, `sc10_tx_direct.mjs:installation` | Human TV1 issuer public SPKI fingerprint independently authenticated by TV2/4, final case/map, allowed commands/milestones, approved origin. Only then review separate compile-time pin change; freeze clean helper SHA/tree, application, Node binary/dependency runtime, lock and policy digests **before** signing inventory | TV1 + TV2/TV4 | Yes | Key verification can start now |
| G. Provider route/account | CONFIG_MISSING + OWNER_EVIDENCE_MISSING | `sc10_option_b_provider.mjs`, `SEPOLIA` config | Privately supplied approved route, chain identity, quota/isolation and owner attestation; no secret publication | TV4 | Yes | Yes |
| H. Exclusive dispatcher | READY in source; EXECUTION_EVIDENCE live | `sc10_option_b_cli.mjs:exclusive` | Native Linux host run proving lock, no competing dispatcher and drained route | TV4 | Yes | G |
| I. Quota isolation | OWNER_EVIDENCE_MISSING | Option-B accounting and TV4 owner attestation | Current drain/quarantine and provider-side/account-wide isolation evidence; no shared worker/BE06/API traffic | TV4 + TV2 | Yes | G |
| J. CLOCK preflight | READY in source; EXECUTION_EVIDENCE live | `sc10_option_b_clock.mjs`, `operationalClock()` | Fresh synchronized host clock, wake/rollback checks and bounded window | TV4 | Yes | H |
| K. Durable journal/fences | READY offline; CONFIG_MISSING live | `sc10_option_b_campaign.mjs:fences`, `sc10-b-ledger` | Private campaign directory, fixed FUNDING/BOOTSTRAP reservations, initial seal and backup/recovery handoff | TV1 prepares; TV4 operates | Yes | A–J |
| L. Reviewer/approval config | CONFIG_MISSING + AUTHORIZATION_REQUIRED | `operationalReviewer()`, `serveOwner()` | Reviewed plan digest, enrolled reviewer key, exact one-row APPROVE_ONCE decision channel | TV2 + TV4 | Yes | A–K |
| M. Per-row authority | AUTHORIZATION_REQUIRED | `signActivation`, `rowAuthority`, `serveOwner`, `tests/sc10-b-owner.test.mjs` | TV1 issuer signs exact activation against independent prefix; TV4 independently decides once on the exact row. Never mint future activations from projected seals | TV1 issuer + TV4 owner | Yes, F1 only | Prepare templates now |
| N. Transaction-specific preflight | READY offline; EXECUTION_EVIDENCE live | `guard()`, `estimateOffer()`, `boundary()` | Exact row payload, current nonce/balance/code, gas estimate, pending identity and K2 checks | TV4 + reviewer | Yes | M |
| O. Reserve/gas affordability | CONFIG_MISSING + EXECUTION_EVIDENCE | `admission()`, `estimateOffer()`, `budget` and `FUNDING_ORDER` | Actual balance, gas price/cap, worst-case `value + gasLimit*price`, allocation/reserve and quota debit | Owner + TV4 | Yes | N |
| P. Recovery/unresolved debt | READY offline; EXECUTION_EVIDENCE live | `reopen()`, `reconcile()`, `ledger()` | Crash/timeout marker disposition and hash-sealed receipt recovery; no marker-clear or resend path exists | TV1 + TV4 + TV2 | Yes | K–O |

The missing production owner/issuer integration is a real M2 code dependency. Do not solve it with a prompt, environment variable, fixture signer, fake approval, or `rehearseRow()`; those would bypass the reviewed custody boundary.

## Immutable 30-operation plan

The exact row values are **not finalized here** because the accepted inventory/profile bytes are not yet supplied. Values, calldata, gas estimates, gas limits, nonces, recipients, artifact prefixes and plan digest must be copied from the accepted profile and verified by `validate`, never inferred from fixtures or old manifests.

The implementation enforces this exact shape:

| Rows | IDs / stage | Sender | Recipient / target | Predecessor | Required source |
|---|---|---|---|---|---|
| F1–F6 | `funding.0` … `funding.5` / FUNDING | `deployer` | A, B, C, D, funding, caller, respectively | F(n−1) sealed; initial row uses intake anchor | `profile.funding[]`, exact zero calldata, per-row gas quote |
| B1–B5 | `bootstrap.0` … `bootstrap.4` / BOOTSTRAP | `deployer` | contract CREATE, in order GOV, BUD, Treasury, Timelock, Governor | F6 `CONFIRMED_K2`; each prior CREATE K2 | `profile.bootstrap[]`, artifact creation-bytecode pins, constructor ABI |
| B6–B17 | `bootstrap.5` … `bootstrap.16` / BOOTSTRAP | deployer, A/B/C/D, funding as specified by profile | role calls / token transfer | B5 then serial | `profile.bootstrap[]`, five ABIs and role map |
| D1–D7 | `demo.0` … `demo.6` / DEMO | A, A, B, caller, caller, D, D | Governor | B17 final audit and role proof | `profile.demo[]`, Governor/Treasury ABI and request IDs |

The validator independently checks: 30 rows; monotonic per-role nonce; 120/100 gas padding; exact funding recipients; five CREATE constructor encodings and creation bytecode SHA; five-role/grant/renounce/delegate/seed calls; two proposal paths with vote/queue/execute/defeated semantics; immutable plan digest; and allocation/reserve arithmetic.

For every row, preserve: operation ID, milestone, sender, target, predecessor seal, nonce, value, calldata, ABI/artifact dependency, estimate method, gas cap, one-row approval, expected effect, K2 receipt/hash/ancestry, journal phases `CLAIMED → SIGNED → DISPATCHING → SUBMITTED → CONFIRMED_K2`, and recovery behavior. A receipt not found, identity mismatch, reorg, nonce drift, balance drift, ambiguous tail, timeout debt or effect mismatch is HOLD; never resend or infer success.

### Exact row worksheet

Each line references the accepted profile array element (zero-based ID above). For row ordinal `i=1..30`, verify prior `CONFIRMED_K2` at independent count `5*(i-1)` and **its actual seal** (F1 uses prepared genesis seal); new count `5*i`. No future seal or receipt exists in advance. All non-funding rows have zero native value. `nonce` below is the approved zero-baseline relationship, never an instruction to override drift. `[profile]` means the original owner-held bytes, not an address or calldata reconstructed from this table.

| Row | Sender / nonce | Target, payload and expected effect |
|---|---|---|
| F1 | deployer / 0 | A; `0x`; credit 508506075000000 wei |
| F2 | deployer / 1 | B; `0x`; credit 324254700000000 wei |
| F3 | deployer / 2 | C; `0x`; credit 225274350000000 wei |
| F4 | deployer / 3 | D; `0x`; credit 508784850000000 wei |
| F5 | deployer / 4 | funding; `0x`; credit 89459475000000 wei |
| F6 | deployer / 5 | caller; `0x`; credit 484909950000000 wei. Seal funding prefix, count 30 |
| B1 | deployer / 6 | CREATE GOV(A,B,C,D); verify predicted address, code and supply/ownership distribution |
| B2 | deployer / 7 | CREATE BUD(funding); verify code and initial holder |
| B3 | deployer / 8 | CREATE Treasury(BUD,deployer); verify code and token link |
| B4 | deployer / 9 | CREATE Timelock(minDelay,[],[],deployer); verify code, delay and initial admin |
| B5 | deployer / 10 | CREATE Governor(GOV,Treasury,Timelock); verify code, links and settings |
| B6 | deployer / 11 | Treasury.grantRole(SPENDER_ROLE,Timelock) |
| B7 | deployer / 12 | Treasury.grantRole(DEFAULT_ADMIN_ROLE,Timelock) |
| B8 | deployer / 13 | Timelock.grantRole(PROPOSER_ROLE,Governor) |
| B9 | deployer / 14 | Timelock.grantRole(EXECUTOR_ROLE,Governor) |
| B10 | deployer / 15 | Timelock.grantRole(CANCELLER_ROLE,Governor); audit before renunciation |
| B11 | deployer / 16 | Treasury.renounceRole(DEFAULT_ADMIN_ROLE,deployer) |
| B12 | deployer / 17 | Timelock.renounceRole(DEFAULT_ADMIN_ROLE,deployer) |
| B13 | A / 0 | GOV.delegate(A) |
| B14 | B / 0 | GOV.delegate(B) |
| B15 | C / 0 | GOV.delegate(C) |
| B16 | D / 0 | GOV.delegate(D) |
| B17 | funding / 0 | BUD.transfer(Treasury, treasurySeed); verify 10,000 BUD and final audit; count 115 |
| D1 | A / 1 | Governor.propose(executed-path payload [profile]); distinct case-bound proposal ID |
| D2 | A / 2 | Governor.castVote(D1 ID,1), during actual active period |
| D3 | B / 1 | Governor.castVote(D1 ID,1) |
| D4 | caller / 0 | Governor.queue(D1 targets,values,calldatas,descriptionHash), after success |
| D5 | caller / 1 | Governor.execute(same operation), after real delay; exactly one disbursement, 9,000/1,000 BUD Treasury/recipient |
| D6 | D / 1 | Governor.propose(distinct defeated-path payload [profile]) |
| D7 | D / 2 | Governor.castVote(D6 ID,1); verify Defeated after real voting period, no second payment; count 150 |

[Funding values, all 30 per-row limits and source simulation](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7883057088). Simulated F limit 248870 each, fixed fee cap 500000000 wei, combined F maximum outflow 2887799400000000 wei, required net intake 40572404775000000 wei, modeled deployer remainder 37684605375000000 wei. External source fee is separate. Do not claim those are actual balances.

### Reproducible public artifact handoff

Forge 1.8.5 (`51a52c59`), Solidity 0.8.37, Osaka, optimizer 200. Clean recursive e17 checkout, fresh output/cache, exact source set below. These are **file-byte SHA-256** from TV1's offline build, not deployed runtime code hashes. TV4/TV2 compare all five and the derived ABI, creation, runtime and immutable references to the private accepted profile before inventory signature. Neither full-build nor `--skip test` file hashes substitute.

```sh
build=$(mktemp -d)
FOUNDRY_OUT="$build/out" FOUNDRY_CACHE_PATH="$build/cache" forge build --offline --force contracts tests/integration/TimelockGovernance.t.sol tests/unit/Treasury.t.sol
for c in GovernanceToken BudgetToken Treasury TimelockController BudgetGovernor; do sha256sum "$build/out/$c.sol/$c.json"; done
```

| Order | `<contract>.sol/<contract>.json` | SHA-256 |
|---|---|---|
| 1 | GovernanceToken | `e06ff07cc551cf191fa2b3c527cbae964f0b07ab363d8714ef06eba0fe59dbb3` |
| 2 | BudgetToken | `ce29ca9a29ce2da5eb263d091aea67bcc006910cfe101b9b6b7a4952ae339916` |
| 3 | Treasury | `85dbbe43bff904ed80a97bf2af60905f4a288b2b8d7124c55cc11d59aca2bce7` |
| 4 | TimelockController | `0ffd172f2d98b5c07588294b64e1a9a1625bb3519bd718c0be4c57ec497e3db2` |
| 5 | BudgetGovernor | `6f2eb39299207e2cb95819ea31a8020ba94c6e9bd4108a1df14710a93e23ca47` |

`sc10-option-b-inventory-v1` inputs: `format`, `profileSha256`, `accountsSha256`, `helperSha`, `application`, `review`, `anchor` (decimal number and block hash), `initialDeployerWei`, `createdAt`, `providerOrigin` (origin only), `intakeSha256`, `custodyExclusiveUse`, `backup`, `providerExclusiveUse`. The last three are owner attestations, not defaults. `review` binds enrollment, public reviewer, installation, plan digest, approved tip and time allowances. Inventory bytes hash independently before issuer signs. Keep the map, profile, raw traces, grants and route private.

## Trusted offline preparation

```sh
# from a clean checkout of the exact reviewed operational source
npm ci --ignore-scripts
npm run typecheck
node --import tsx scripts/sc10_option_b_cli.mjs inspect
SC10_CASE_SOURCE_ROOT="$DEPLOYMENT_SOURCE_E17" SC10_CASE_ANVIL="$(command -v anvil)" node --import tsx scripts/sc10_option_b_cli.mjs rehearse
node --import tsx scripts/sc10_option_b_cli.mjs validate \
  --directory "$PUBLIC_CASE_DIR" \
  --source-root "$DEPLOYMENT_SOURCE_E17" \
  --inventory-sha256 "$APPROVED_INVENTORY_SHA256"
```

Expected sanitized results: `inspect` returns `HOLD`, `canSign:false`, `canSend:false`; `rehearse` returns `OWNED_ANVIL_ONLY`; `validate` returns `VALIDATED_NOT_AUTHORIZED` with 30 rows. `prepare` must not be called until installation, route, intake, review, custody and human authorization are independently accepted. `prepare` reserves both fixed stage fences once; it does not authorize spending.

Do not freeze an M2-only helper and then replace it for M3/M4: the helper SHA is inventory-bound. Choose the admissible future milestone capability set before installation or use an explicitly reviewed continuity design.

## F1 execution template (unsigned)

```text
caseId: <accepted profile caseId>
sourceCommit: e17ef61a8a51518005c38b0808cdc06fe7a68bbf
helperSha: <accepted installed helper SHA>
profileSha256: <accepted profile SHA>
accountsSha256: <accepted accounts SHA>
inventorySha256: <accepted inventory SHA>
intakeSha256: <accepted intake SHA>
operation: funding.0 / F1
from: <profile.funding[0].from>
to: <profile.funding[0].to = accounts.A>
nonce: <live pending nonce; must equal profile.funding[0].nonce>
valueWei: <profile.funding[0].valueWei>
data: 0x
gasEstimate: <fresh estimate for exact payload>
gasLimit: 248870 (original approved profile; refuse if fresh padded estimate exceeds this, never resize in place)
gasPriceWei: 500000000 (binding.cap; current fee/base/tip checks must accept the fixed offer)
worstCaseDebitWei: valueWei + gasLimit*gasPriceWei
previousSeal: <initial journal seal>
approval: NOT ISSUED; one exact grant digest only at ordinal 0, after private review
clock: <fresh preflight timestamp and monotonic checks>
reserve: <deployer balance and allocation/reserve calculation>
status: UNSIGNED / NOT_ISSUED
```

Order matters. External intake → K2 reconciliation → final inventory validation/installation signature → authorized `prepare` (both permanent fences, count 0) → independently retain seal. For each row: match count/seal, chain, anchor, replayed receipts and actor state; check trusted CLOCK, revocation and issuer activation. TV4 sees the exact intent/max debit and fresh challenge **before** quote. One human decision, then fd4 verifies and attests the session and dependent quote (not two more decisions). Quote expiry = min(original session close, quote start + review.quoteMs); activation has its own earlier effective stop. Check actual pending estimate on exact payload, fixed price, fees, account balance and reserve; append CLAIMED only after admission. Preserve PRE_SIGN and PRE_DISPATCH; persist SIGNED hash and DISPATCHING before the one transport attempt. Verify actual tx/receipt including from/to, nonce, value, data, gas, status, membership, linked K2 descendants, debit `value + gasUsed × gasPrice` and recipient credit before sealing. If the dispatcher did not acknowledge, only the sealed hash is eligible for reconciliation. CLAIMED/SIGNED ambiguous tails cannot resume. A durable provider debt marker may prevent even reconciliation: stop for independent disposition, never clear by waiting or deleting.

F1–F6 templates share the above fields; use the corresponding worksheet row, `funding.0`–`.5` and initial counts 0/5/10/15/20/25 respectively. F2–F6: live predecessor seal, actual balances/receipts, market, CLOCK, challenge, activation/quote times and grant are **not available now**. Nonce in the plan is fixed; observed latest/pending must match. No batch approval.

## BE06 / M3 / M4 handoff

Export **after B17 and before D1**, at exactly 23 fully confirmed rows (count 115). F6+B5 is too early. Required public handoff files: `complete.json`, `manifest.json`, `proof.json`, `provenance.json`, five ABIs, creation receipts/blocks and addresses, final roles/settings, canonical audit H/hash and independently approved provenance digest. Final admin/spender of Treasury = Timelock; Timelock self-admin; Governor proposer/executor/canceller, no deployer admin or open executor. Validate links, delegates and seed at H/hash. Never fabricate deployment output. Run:

```sh
npm run be06 -- rebuild --manifest-bundle "$BUNDLE" \
  --bundle-provenance-sha256 "$APPROVED_PROVENANCE_SHA256" --at "$H"
```

Use separate reference, rebuild and serving databases. Require exact H/hash publication parity, canonical EIP-1898 reads, normalized SQL parity, API snapshot/revision match, and five-role serving registration. This preparation is offline and parallelizable; receipts, creation blocks, final roles, H/hash and backend acceptance are execution evidence and cannot be manufactured in advance.

## Decision

**M2_HOLD.** M1 is closed only as `PASS_SAMPLE_ONLY`; it does not grant transaction readiness. First human decision: approve or reject a narrowly reviewed production owner/issuer integration plus installation artifact and capability set. Second decision: after TV2/TV4 review and accepted public inventory/intake, authorize F1 only. No live approval is issued by this handoff.
