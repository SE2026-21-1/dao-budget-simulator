# PR88 authority policy: explicit TTL480 target, legacy TTL300 retained

**Current preparation:** TV1 review6233076036 and TV2 review6236257361 technically APPROVE the implementation at exact `b90853f3abdcd925846c36ef93dfb14b3f1a353d`. New [public candidate/binding/timing/downstream preparation](evidence/pr88-readiness-preparation/README.md) does not reopen that scope or grant operational acceptance. Accepted profile remains V1/300; candidate V2/480 is prepared separately, not accepted/installed. TIMING_NO_GO remains.

Owner dung0611/TV4 selected480seconds for **new funding/bootstrap authority policy**, with permission to implement and synthetically test on the existing PR88 branch. This is not installation/cutover, a real grant, signing/send/funding/bootstrap/deploy authority, deadline-margin acceptance, independent review or permission to remove TIMING_NO_GO.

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

All names above carry the unchanged `dao-budget-sc10-` prefix. The explicit profile version fixes `policy.ttlSeconds`: profile-v1=300, profile-v2=480. All other profile fields, operations, source/map/basis/artifacts, caps/reserves and K2 remain checked identically. New profile generation defaults to V2; explicit `profileFormat` V1 supports historical simulation reproduction only, not migration or new execution permission. Production CLI profile generation has no legacy-format override and exclusive output creation cannot overwrite an accepted profile.

Every authority validator requires exact numeric maxAgeSeconds for its format, matching profile policy/version, canonical ISO createdAt/expiresAt and `0 < expiresAt-createdAt <= maxAgeSeconds*1000`. CreatedAt is not backdated/refreshed per gate. Execution requires `createdAt <= now < expiresAt`; **exact expiry rejects**. A shorter explicit expiry is not extended to the maximum. Historical structural verification can occur after expiry solely to establish facts; it never obtains new private/sign/send capability.

Funding V3 optionally carries the existing `dao-budget-sc10-deadline-admission-v1` object. Its four positive integer fields beforeClaimMs/beforePrivateMs/beforeSignMs/beforeDispatchMs remain nonincreasing and at most300000. This old threshold-contract limit is deliberately **not** changed to480000, scaled proportionally or populated with operational defaults. Presence is explicit; absence does not imply any safety margin. Wrapper floors21..299 are likewise unchanged. Engine expiry is independently enforced after awaited gates/persistence/private work and immediately before signing/dispatch; persisted signed identity is retained if a later gate refuses. No resend/resign or signer kill/pause workaround.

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
| wrapper `public-core.mjs` | new public funding producer requires profile V2 before public grant preflight and emits V3/480; legacy V1/V2 verifier retains old300 semantics |
| controller | independently checks packet/version/maxAge/time/raw hash and strict expiry; policy V2 conflict blocks before ACK/grant/private; F88 terminal cleanup remains intact |
| timing policy packet V2 | target480 vs unchanged bound-profile300 conflict explicit; NO_GO and null floors retained |

Legacy case-authority V1, bootstrap V1 and funding V1/V2 remain supported **under their original300s schema**, including unexpired legacy intake; they never inherit480 from the new default or current wall clock. No authority raw bytes, hash, signed identity, original expiry or old profile is rewritten. Bundle format itself is unchanged because it retains exact raw history plus internal digests, not an independent TTL default. A V2-profile bundle cannot be interpreted with an old V1 profile or used to migrate an old campaign. Expired history may prove canonical funded state, never revive an expired grant.

## Accepted-binding conflict: deliberately unresolved operationally

The fixed review packet still pins accepted profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d`, whose version/policy is V1/300. Owner target480 does **not** make those bytes V2, accept a new profile digest, repin the helper/installation or change the existing campaign/store binding. A new profile V2 has a different hash. The source producer refuses V1 for new grants, while timing-policy V2 records targetAuthorityTtlSeconds480 versus boundProfileTtlSeconds300 and remains NO_GO. Controller stops before ACK, grant, run/private input. No migration or actual descriptor is created.

Retained campaign bindings compare profile/helper digests and fixed actor/case-stage fences; changing profile/helper/campaign cannot escape an existing attempt or HOLD. Any eventual reviewed cutover must explicitly address those conflicts **without** resetting fences/adopting history or manufacturing a fresh campaign. This implementation does not authorize such a protocol change. It prepares the versioned policy, not an executable actual-case480 grant.

## Timing interpretation / next review

[TTL480 timing evidence](evidence/pr88-ttl480/README.md) reuses frozen prior traces and public-fake component evidence, not a new full campaign or benchmark. Funding remains2/2/2; proposed bootstrap5/5/5/2 is evaluated separately. The extra180seconds changes arithmetic residuals, not RPC/inclusion/KDF/fsync bounds. Bootstrap proof grows with block range and unrelated traffic; neither per-call p95 nor proposed20s private/fsync allowance is an upper bound. Target-host HUMAN/full loader/production-store costs and operational thresholds remain missing.

Review only this versioning/expiry/binding delta. F88 acceptance, existing numerical/custody/budget/source decisions and other PRs are not reopened. Keep TIMING_NO_GO until correctness, actual timing, binding disposition and independent operational decisions are separately established.

The separately pinned historical native-funding/prejournal protocol (`prepare_sepolia_native_funding.mjs`, `fund_sepolia_native.mjs`, `reconcile_sepolia_native_funding.mjs`, `dispose_sepolia_prejournal.mjs`) is not the PR88 case-authority protocol or a TTL480 producer; its old validity/disposition contracts stay300. No new operation through that historical path is authorized. The300n token allocations/voting configuration, signer FD3 timeout, RPC/receipt timeout and20s password-prompt ceiling are unrelated values and unchanged. Only the explicit wire versions above obtain480.
