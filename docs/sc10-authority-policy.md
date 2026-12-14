# PR88 authority policy: TTL480 funding V4, historical TTL300 retained

**Architecture boundary13/12/2026:** [SC10 ADR/draft r1](sc10-deployment-architecture.md)
adds a non-authorizing read-only plan/coordinator, not a new authority contract.
The proposed transaction-scoped policy is **PROPOSED / NOT_EXECUTABLE /
GROUP_REVIEW_REQUIRED**; it does not add a wire format, shorten/extend a grant,
modify execution validators/journals or activate a policy. Legacy raw authority,
profile/history bytes, digests and original expiry remain unchanged.
Base Dev c597d1e89 contains reviewed PR88 TTL480 ancestry; PR95 TTL720 candidate
and affected PR97 are separate, not Dev default or approved active installation.
F97 OPEN/ACTIVATION_BLOCKER and D2/V7 STOP remain. D4 UNKNOWN/HOLD/prefix=null
cannot be migrated, adopted or cleared through a new plan/helper/campaign.
The current-implementation SHA below identifies its historical reviewed revision,
not a newly selected operational installation.

**Governance attribution14/12/2026:** [PR100-R2-20261214 decision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
and governing/assurance registry §6/§10 distinguish authorized TV4 ACCEPT of
Decision-v1 exact `2071073d677f06711879ce3ed28a5f7ec4c1d37f` and completed individual
dispositions from PR100's **PROPOSED — TV4 proposes ACCEPT**, awaiting its own
authorized exact-revision disposition; one-row policy stays PROPOSED / NOT_EXECUTABLE. TV4's current nine-wallet management, own-evidence
duty and project residual-risk decision authority are acknowledged, not pending
naming/ACK. Historical-record custody/coverage remains UNKNOWN; risk authority is
not a concrete exposure ACCEPT or operational grant. Earlier dated pending-duty
wording retains historical scope only. No policy installation, feasibility,
continuity or technical clearance follows from either documentation decision.

**Current implementation:** code candidate `cca70ce59c83874a080185448410d8a6d2411aa8`, based on independently approved `9939d52a769cbd912557655a1676e1c8dfe18573`. New clock/measurement changes require delta review; old approvals are not transferred. See [current timing and installation evidence](evidence/tv4-timing-resolution-20261209/README.md). `TIMING_NO_GO` remains operationally; no active installation or live authority is supplied.

Owner selected480seconds and FUNDING2/2/2. The separate V2/480 public profile candidate and V4 raw-bound remaining-path model are implemented, not automatically installed or operationally accepted. Historical V1/300 profile bytes, custody/accounting decisions and retained fences are not migrated. Technical review is not timing-risk acceptance, signing/send/funding/bootstrap/deploy authority or a deadline guarantee.

## Wire versions and exact lifetime

| Wire format | Profile binding | maxAgeSeconds | Deadline admission |
|---|---|---:|---|
| case-authority-v1 | case-profile-v1 | 300 | none |
| case-authority-v2 | case-profile-v2 | 480 | none |
| bootstrap-segment-authority-v1 | case-profile-v1 | 300 | none |
| bootstrap-segment-authority-v2 | case-profile-v2 | 480 | none |
| funding-segment-authority-v1 | case-profile-v1 | 300 | none |
| funding-segment-authority-v2 | case-profile-v1 | 300 | required existing V1 object |
| funding-segment-authority-v3 | case-profile-v2 | 480 | optional existing V1 object, exact if present |
| funding-segment-authority-v4 | case-profile-v2 | 480 | exact selected deadline object and prefix-specific remainingPathBudget required |

All names above carry the unchanged `dao-budget-sc10-` prefix. The explicit profile version fixes `policy.ttlSeconds`: profile-v1=300, profile-v2=480. All other profile fields, operations, source/map/basis/artifacts, caps/reserves and K2 remain checked identically. New profile generation defaults to V2; explicit `profileFormat` V1 supports historical simulation reproduction only, not migration or new execution permission. Production CLI profile generation has no legacy-format override and exclusive output creation cannot overwrite an accepted profile.

Every authority validator requires exact numeric maxAgeSeconds for its format, matching profile policy/version, canonical ISO createdAt/expiresAt and `0 < expiresAt-createdAt <= maxAgeSeconds*1000`. CreatedAt is not backdated/refreshed per gate. Execution requires `createdAt <= now < expiresAt`; **exact expiry rejects**. A shorter explicit expiry is not extended to the maximum. Historical structural verification can occur after expiry solely to establish facts; it never obtains new private/sign/send capability.

Production case, bootstrap-segment and funding-segment execution use the greater of fresh wall time and entry wall time plus monotonic elapsed time. An observed backwards wall step fails with `AUTHORITY_CLOCK_ROLLBACK`; a stalled wall clock cannot extend the original expiry or reserves. Explicit synthetic clocks remain injectable for simulations but cannot run backwards within an invocation. Restart never recreates authority: retained fences/history and original raw expiry remain binding.

Historical Funding V3 structurally permits the existing `dao-budget-sc10-deadline-admission-v1` object to be absent; new V3 execution requires it explicitly. Its four positive integer fields beforeClaimMs/beforePrivateMs/beforeSignMs/beforeDispatchMs remain nonincreasing and at most300000. This field limit is not changed to480000 or populated with defaults. Current V4 wrapper entry is>400s and actual password consumer>=300s. Engine expiry is independently enforced after awaited gates/persistence/private work and immediately before signing/dispatch; persisted signed identity is retained if a later gate refuses. No resend/resign or signer kill/pause workaround.

Current funding V4 requires exact selected floors claim>300s, private>240s, sign>120s and signed/dispatch>30s, plus the larger still-pending model at sign/signed/dispatch. First-sign requirements are254475/269112/284500ms for0→2/2→4/4→6. Future capability floors are propagated; completed stages are excluded. HUMAN, loader and eight pre-sign durable calls consume original TTL before that boundary and are not charged again afterward. Those eight writes add24000ms under the selected3000ms-per-call assumption; older first-sign availability estimates omitted this cost.

## Consumer audit and unchanged byte bindings

| Consumer | Policy responsibility |
|---|---|
| `scripts/sc10_authority_policy.mjs` | explicit format→maximum-lifetime lookup; unknown formats have no policy |
| `scripts/sc10_case_profile.mjs` | hash-owned profile intake, exact V1/V2 policy; new V2 builder and explicit historical reproduction |
| `scripts/sc10_case_execution.mjs` | case/funding/bootstrap schemas and version/profile/maxAge/time validation; strict execution expiry; history, prefix and funding-bundle revalidation reuse those validators |
| `scripts/sc10_case_journal.mjs` | retains raw digests, immutable profile/helper/campaign and predecessor claim/journal/attempt/seal bindings; no time conversion or migration; fixed case/actor-stage fences unchanged |
| `scripts/sc10_case_bootstrap.mjs` | canonicalHistory, unrelated receipts, pinned-state/source-role proofs unchanged; no TTL calculation or shortcut |
| `scripts/sc10_case_signers.mjs` | capability only after caller gates; FD3/loader bounds unchanged; its30s input timeout is not authority TTL |
| case/funding/bootstrap CLIs | common version-aware profile validation and engine consumers; no grant generator added, no fixed-store overrides |
| wrapper `public-core.mjs` | current funding producer selects profile V2 and emits V4/480 with exact deadlines/model; legacy evidence retains its original raw semantics |
| controller | independently checks installationV3, policyV4, packet/version/maxAge/time/raw hash and exact model; F88 terminal cleanup remains intact |
| timing policy packet | Historical V2 preserved the300/480 conflict; current V4 binds candidate480, exact floors and remaining-path budgets with OWNER_REVIEW_REQUIRED, never automatic GO |

Legacy case-authority V1, bootstrap V1 and funding V1/V2 remain supported **under their original300s schema**, including unexpired legacy intake; they never inherit480 from the new default or current wall clock. No authority raw bytes, hash, signed identity, original expiry or old profile is rewritten. Bundle format itself is unchanged because it retains exact raw history plus internal digests, not an independent TTL default. A V2-profile bundle cannot be interpreted with an old V1 profile or used to migrate an old campaign. Expired history may prove canonical funded state, never revive an expired grant.

## Historical accepted-binding conflict and current inactive candidate

The original accepted profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d` remains V1/300. The current producer explicitly selects separate V2/480 candidate `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`; this fixes the old runtime wiring conflict without rewriting old profile/history bytes. Installation V3 and selected policy V4 are required. Metadata inspection on2026-12-09 found the inactive descriptor still pinned to15dc4305 and no active descriptor; neither9939d52a nor this newer candidate is installed. Fixed-ledger absence is not proof of no historical signature/attempt; UNKNOWN/HOLD remains.

Retained campaign bindings compare profile/helper digests and fixed actor/case-stage fences; changing profile/helper/campaign cannot escape an existing attempt or HOLD. Any eventual reviewed cutover must explicitly address those conflicts without resetting fences/adopting history or manufacturing a fresh campaign. No migration, cutover or active-case grant was supplied by this implementation.

## Timing interpretation / next review

The [current timing evidence](evidence/tv4-timing-resolution-20261209/README.md) distinguishes a full-grant synthetic model, fresh authorized read-only RPC observations, generated-wallet full-loader measurements and real disposable-store persistence. The selected187.657ms scenario fits all three funding prefixes after charging pre-sign writes. The measured267.345ms mean sensitivity fails prefix4 before signing; a380.276ms sensitivity can leave prefix0 partial/HOLD. These are scenarios, not measured full live paths or upper bounds. Real wallet KDF/HUMAN/production-store equivalence and operational acceptance remain missing; bootstrap5/5/5/2 is separate.

Only the new clock/measurement delta needs renewed technical review. Preserve prior accepted scope and exact-head approvals. No TTL, raw model parameter, fee/outflow cap, K2, signing order, automatic resend policy or custody decision was changed to manufacture PASS.

The separately pinned historical native-funding/prejournal protocol (`prepare_sepolia_native_funding.mjs`, `fund_sepolia_native.mjs`, `reconcile_sepolia_native_funding.mjs`, `dispose_sepolia_prejournal.mjs`) is not the PR88 case-authority protocol or a TTL480 producer; its old validity/disposition contracts stay300. No new operation through that historical path is authorized. The300n token allocations/voting configuration, signer FD3 timeout, RPC/receipt timeout and20s password-prompt ceiling are unrelated values and unchanged. Only the explicit wire versions above obtain480.
