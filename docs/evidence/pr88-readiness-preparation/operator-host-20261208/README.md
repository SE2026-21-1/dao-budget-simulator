# Owner-confirmed operator-host fake overhead — one smoke, one calibration

**OPERATOR_MEASUREMENT_COMPLETED; TIMING_NO_GO remains.** On2026-12-08 the owner dung0611/TV4 explicitly selected `current_ptdung`: the prepared-wallet Linux ptdung machine is the current execution session and fake-only measurement may run outside an authority window. This is an owner host/window attestation, **not** a tool inspection of wallets, grants or actual private state. No real wallet/store/authority/RPC was accessed. No installation, operating helper, global runtime, binding, campaign, margin or executor code changed.

Measured source checkout: **53e1dda020e03bc1746bb7809c0346cf47789c53**, clean before measurement. The exact public candidate remains71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a, unaccepted/uninstalled/non-authorizing. Technical approvals remain scoped to b90853f3; preparation and this new evidence are not retrospectively approved.

## Preflight, actual commands and raw retention

- Existing tool `scripts/sc10_measure_fake_overhead.mjs` SHA256c6bdc6eaaa0613c36dcff9387b4cba66e8ea4323c0bd26f73f8f83f31e97211e.
- Existing Node24.15.0 executable `/home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node`, SHA256d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c.
- Existing locked dependencies: package-lock SHA256d94981e7893c37325fc636eef749fad984bf163f24d38b6c776644af4af90c68;48installed package entries match locked version/integrity/resolved metadata and installed package.json versions, ethers6.17.0. This is not a byte-for-byte third-party source attestation. No npm install/ci/global change.
- Exactly **one smoke then one calibration**, UTC08:43:17–08:43:35; both exit0, both stderr files empty. No retry/failed invocation or fastest-sample selection. All raw samples are retained in their original order. Stdout was byte-identical to the corresponding exclusively created report.

```sh
cd /tmp/dao-pr88-fix
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
 /home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node \
 scripts/sc10_measure_fake_overhead.mjs --profile smoke \
 --output /tmp/sc10-fake-overhead-pr88-53e1dda020-20261208-084317-smoke.json
# Only after smoke exit0:
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
 /home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node \
 scripts/sc10_measure_fake_overhead.mjs --profile calibration \
 --output /tmp/sc10-fake-overhead-pr88-53e1dda020-20261208-084317-calibration.json
```

Original files were not overwritten. [`smoke.json`](smoke.json), [`calibration.json`](calibration.json), [`provenance.json`](provenance.json), exit codes and both stderr streams are retained. The raw tool field `targetHostEquivalence=UNCONFIRMED_REQUIRES_OPERATOR_RUN_AND_REVIEW` is deliberately **unchanged**: it is the generic tool's output, not forged into PASS. The separate owner attestation in provenance identifies the host only; KDF/filesystem/full-path representativity remains unconfirmed. Raw persistence classification remains NON_EQUIVALENT_OWNED_SCRATCH_SURROGATE_NOT_PRODUCTION_STORE.

## Observed component samples — milliseconds, not stage duration

Smoke uses public-fake scryptN1024/r8/p1; calibrationN16384/r8/p1 with3samples per stage. FUNDING1 means one fake wallet and one dummy signature, **not a two-row funding segment**. BOOTSTRAP6 means six fake wallets and one dummy signature per wallet, **not17bootstrap transactions**. Encryption/preparation is outside these columns and outside authority. Do not infer percentiles or bounds from n=1/3.

| Profile / sample | Stage | Decrypt sum ms | Dummy-sign sum ms | Scratch4KiB total ms | Scratch64KiB total ms |
|---|---|---:|---:|---:|---:|
|smoke1|FUNDING1|27.866|8.749|6.480|3.450|
|smoke1|BOOTSTRAP6|99.366|27.352|6.953|3.870|
|calibration1|FUNDING1|310.723|11.945|10.301|5.208|
|calibration1|BOOTSTRAP6|1463.699|70.806|11.340|5.111|
|calibration2|FUNDING1|280.320|14.826|9.549|5.092|
|calibration2|BOOTSTRAP6|1431.742|22.192|5.344|3.528|
|calibration3|FUNDING1|175.936|6.884|7.355|3.603|
|calibration3|BOOTSTRAP6|1100.004|20.794|8.357|5.094|

All8owned scratch samples report verified cleanup. All28dummy signatures are recovered/verified for their public fake identity and chain31337; no broadcast. Reported scratch filesystem type0xef53/block4096 identifies the scratch filesystem class, **not equivalence to the production ledger volume/protocol**. Host scheduling/cache/load and encryption randomness are uncontrolled.

## What this closes, and what it cannot close

Closes: owner-confirmed host identity; exact source/runtime/locked dependency metadata for this run; bounded existing-tool fake component samples and raw provenance. It does **not** measure HUMAN review/local selection/password, FD3 read/wait, complete loader/import/validation CPU wall time, actual wallet KDF or production-equivalent multi-file claim/attempt/journal/intent/signed-identity/seal persistence. Actual private material is not requested to fill those gaps. Fake presets do not represent an actual wallet or a maximum supported KDF; scratch fsync is not the actual store. Neither raw report nor a fast local component can justify replacing the proposed20s full private allowance or treating missing costs as0.

## Funding decision remains conditional, not activated

Reuse the existing [funding0/2/4 budget](../TIMING.md); no model/campaign rerun. Retained b3 dependency-wave horizons with the **single** proposed88s allowance remain270.352/306.194/347.103s; TTL480 residuals209.648/173.806/132.897s. Per-call187.656344ms stress is not an end-to-end percentile/bound; b3 inclusion/K2 is not guaranteed. This new component evidence does not change those model inputs into measured execution.

**Proposal for owner review, not applied:** use the existing proposed30s safety allocation as a strict last-dispatch floor (`remaining >30000ms`) if separately accepted. It is reserved once, not added again per gate/transaction. Before signing, budget that same30s plus the remaining post-sign canonical/public proof and local persistence. Retained worst sign→send RPC-only model22.894/29.274/37.907s implies screening sign floors above52.894/59.274/67.907s **plus unknown relevant local work**, not final production threshold values or a hard RPC guarantee. Slow awaited work can still refuse after signature; preserve signed identity and HOLD, never resign/resend. Wrapper entry floors or candidate approval do not activate this engine policy.

beforeClaim/beforePrivate/beforeSign thresholds remain unselected; preserve the existing positive/nonincreasing300000ms ceiling, not a480000ms scaling. Required decision inputs still missing: comparable HUMAN/full-loader/FD3 and production-equivalent disposable durability timing; conservative retained-prefix/provider/inclusion/poll uncertainty; explicit owner threshold/HOLD-risk disposition. If a justified remaining-path requirement exceeds the current threshold schema, report a separate policy/version conflict rather than silently cap it. No new tool/optimizer/measurement loop or policy implementation is selected here.

Candidate acceptance, coordinated helper/profile/controller/setup/installation applicability and an independently authorized **FUNDING-stage** actual-state classification remain separate. Actual state is UNKNOWN_NOT_READ; retained/unknown/unsealed/signed/pending remains HOLD. No nonce0/missing-journal inference, fence reset, history adoption or replacement campaign. Funding does not wait for bootstrap-only acknowledgements.

Bootstrap5/5/5/2 still lacks operational proof/schedule/six-signer acceptance. Its fresh canonicalHistory/pinned-state/source audits are not measured by BOOTSTRAP6 KDF samples;152/332s chain-only residuals remain conditional on unknown proof. Actual manifest/read-only assembly, five-role registration, same-H backend/runtime and release gates remain separate. Do not call deployment ready.

## Verification and scoped draft review

Data checks after collection: original stdout/report byte equality, raw report shape/profile/counts, all signatures/cleanup flags, finite nonnegative metrics, exact repo source hashes, reported runtime/ethers identity, no private/raw payload fields or fake password/private scalars in output; new report/provenance/source checksums. Existing tests/CI/candidate were not rerun for baseline reconstruction. Any subsequent CI is automatic after the meaningful evidence-only commit, never a manual campaign rerun. No production source or test behavior changed.

**TV1 draft, not sent:** review only b90853f3→preparation53e1dda020 and this evidence-only addition: candidate integrity, genuine first-use versus retained/unknown HOLD, no reset/adopt/migration, owner-confirmed measurement provenance versus unproven representativity. Core TTL480/F88/base acceptance stays scoped; no full30 campaign.

**TV2 draft, not sent:** review only candidate/digest/accounting continuity, exhaustive two-field diff, consumer/five-role/downstream mapping and the operator fake component attribution/limits. No operational timing bound, new threshold, new budget or implicit profile/helper/campaign cutover; existing accepted scope is not reopened.
