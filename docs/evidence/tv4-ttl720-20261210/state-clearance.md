# SC10 TTL720 research — state and installation clearance

**Incoming receipt gap CLOSED at this observation; actual funding state remains UNKNOWN/HOLD. No operational clearance or TTL720 activation.** [Public observations](public-state-measurements.json) retain requests, responses, timestamps, metadata, reviewed-source hashes and captured review identities. This report supersedes only the *current incoming receipt unavailable* statement in the earlier [runtime evidence](../tv4-architecture-20261210/runtime-installation.md#3-actual-public-funding-state-and-incoming-receipt-null); its historical null observations remain factual and unchanged.

## 1. Exact incoming transaction: same permitted provider, fresh success

Eleven read-only JSON-RPC calls to `https://ethereum-sepolia-rpc.publicnode.com`, concurrency at most2, 15-second request timeout, **zero retries and no provider change**. Initial reads began 2026-12-10T03:15:40Z; separated receipt/canonical reobservation completed about03:17:37Z. Methods: chain ID, genesis/block/head, exact transaction and receipt only. No estimate, send, signer, faucet claim, packet or engine invocation.

| Identity/evidence | Observed result |
|---|---|
| Chain / genesis |11155111 / `0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9`|
| Exact transaction |`0x3fad52d87fececb104a947f6363da81034615c106073176d3a73e001d98ded0d`|
| Inclusion |12279768 / `0x8805bd919c12ec9f582d775ebbd2a13bd63e95a83af40323f33071b93bf9ab08`, index3|
| Receipt |`status=0x1`; two complete returned receipt objects equal|
| Sender → recipient |`0x6cc9397c3b38739dacbfaa68ead5f5d77ba5f455` → `0xf5a9b7d880ff265f074377225e2ba3457d599a63`|
| Transfer identity |type2, native value80000000000000000wei, input`0x`; transaction receipt/block/index identities match|
| Canonical membership |Block-by-number read twice matches original hash; block-by-hash matches; exact hash is at index3|
| K2 |Observed head12306354,26586descendants; separately read head anchor12306345 / `0x3d2ffb3e1bcf7f7a243d7d161d4b21c32a768691db0ac764b8f0797b8a740060`|
| Incoming payer fee |204600gas ×2000998446wei =409404282051600wei, paid by faucet sender, not deployer|

These are non-atomic observations, not consensus-finality or future-reorg guarantees. The original authorized public setup at `/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/incoming-faucet-20261206T030854Z/verification.json` recorded the same transaction/block/status/value/fee and23descendants on December6. Preserve it. No raw serialized signed payload was requested; the new public transaction projection also omits unnecessary public signature scalars.

### Exact `receipt_null_hold` disposition

- Previous `null` blocked a **fresh incoming successful-receipt claim**, not an invented new incoming accounting/capital rejection. Incoming faucet transfer is not an outgoing campaign signed identity; the profile/installation descriptor does not acquire an incoming-receipt requirement from this label.
- Current same-provider successful, equal receipt reobservation and matching canonical membership close **that incoming proof gap only**. Prior null is not retrospectively SUCCESS, pending, failed, dropped or evidence of an unsent transaction. Its cause remains UNKNOWN; provider retention/indexing is not established.
- The accepted incoming fee/source treatment is unchanged. Allocation40572133875000000wei, funding gross cap2887513800000000wei, reserve-after-funding37684620075000000wei and0.05ETH planning ceiling are not raised by the historical0.08ETH transfer. No fresh actor-balance/cap admission was performed in this incoming-only observation.
- For an actual retained **outgoing** identity, missing/changed receipt, canonical mismatch or missing K2 remains a blocker/HOLD. Known SC10 `receiptProof` requires transaction/receipt identity, canonical index/hash, equal receipt reobservation and K2. A null receipt with an included transaction is `MISSING_INCLUDED_RECEIPT`; both transaction and receipt missing are UNKNOWN; a genuinely pending transaction is PENDING. None permits retry, replacement, resign or resend.

## 2. Retained continuity: absent metadata is not a clean first-use proof

At03:15:40Z and03:17:37Z, metadata-only `lstat` returned ENOENT for all these fixed paths:

```text
/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts
  c8d0b7ff178b9bf223c98981c5bf7f0399d53911c0459c487fd7f591261c6ccd.attempt.json
  37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.actor-attempt.json
  37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.funding-continuation
/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-human-runs
/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.json
```

The indented names are children of the fixed ledger. No claim/journal/attempt/seal object was available there for continuity validation. No private store, keystore/config/password, backup or raw signed payload was read. No retained path was created, opened for writing, reconciled into a new history, adopted, reset or migrated.

Existing public decision references, under `/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000` (fresh hashes in JSON):

- `funding-readonly-decision-1796737001490.json`: December8 metadata before/after stable, real fixed-store readHistory returned0entries, **UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN**, confirmedPrefix=null. That historical0entry read is not a new current engine observation.
- `funding-operational-decision-20261208T1336Z.json`: explicit NOT_ALLOWED_TO_RUN; missing intended ledger/run continuity including removed/restored/alternate state, canonical/pending/tail/funds/nonce/cap proof and all launcher/owner-writer quiescence. Its old review/pin/model details are historical; do not revive those as current review gates or authority.

**Current classification: `UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN`; confirmed prefix=null, not0.** No provenance attestation covering removed/restored/alternate histories or offline signed identities was found in these public decision records. Current incoming success and historical actor nonce0 do not supply it. An empty-path full RPC reconcile could compute a reviewable zero prefix under its local inputs, but cannot establish that absent historical state was never removed; do not substitute that result for owner continuity disposition. A `BLOCKED` result's numeric prefix0 would likewise not prove first-use.

Still missing, concretely:

1. Owner/custodian disposition of the intended fixed ledger, public runs and all prior/removed/restored/alternate attempts; preservation/classification of any known signed identity. Permission to inspect metadata is not the disposition itself.
2. All launcher/owner-writer quiescence. No service/process/system action was performed or inferred from earlier infrastructure observations.
3. Full fresh campaign proof: latest/pending actors, conditional CREATE emptiness, nonces/funds/cumulative caps/reserve and every retained outgoing transaction/receipt/canonical/K2/tail as applicable. Earlier actor-code RPC errors are **not** closed by incoming-only calls. Fee/admission/estimate checks remain the separately authorized execution gates, not this read-only packet.
4. If history appears: exact case/campaign/profile/map/source/helper binding, ordinal/range continuity, raw authority's original lifetime/hash, claim/journal/attempt/seal hashes and inode identities; no missing/unsealed/UNKNOWN predecessor accepted by guessing. Original lifetime never resets under TTL720.

## 3. Actual installation and reusable comparable measurements

`BASE=/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000`.

| Public object | Current read-only observation |
|---|---|
| `BASE/helper` |HEAD15dc430591d7ffa0c1183935eec2fa83780032e6, preserved|
| Old inactive descriptor |SHA256`0c21f94c7516ddf3dfebced012898ac5ef0999f9c011c26c0903cba8e3cca493`, owner0600/nlink1,dev2054/inode2405464|
| `BASE/helper-dd9fd14` |HEADdd9fd14a23515a66446b67d84e70f1c97cc98b32, exists; owner0700|
| New inactive descriptor |`BASE/approved-installation.dd9fd14.candidate.json`, SHA256`f0a00646a40a743a19b26e1ca1500b25c1715612ff0ff199811f9e0166f50de8`, owner0600/nlink1,dev2054/inode2406544|
| Approved source |`BASE/source-e17ef61` HEADe17ef61a8a51518005c38b0808cdc06fe7a68bbf|
| Active fixed descriptor |Absent; **not INSTALLATION_VERIFIED**|

Reuse [actual inactive validator/public check PASS](../tv4-architecture-20261210/ssh-installation-followup.md) and its [structured evidence](../tv4-architecture-20261210/installation-actual-inactive-validation.json); do not repeat it as a latency hunt. This report freshly observes heads/public descriptor hashes/metadata, not another validator run or a comprehensive clean-tree attestation.

Captured GitHub read: [PR88](https://github.com/SE2026-21-1/dao-budget-simulator/pull/88) is Draft/OPEN at exactdd9fd14, TV2/daongocuong APPROVED2026-12-09T15:47:55Z and TV1/nvdungmim APPROVED2026-12-09T16:24:55Z, each exactdd9. These are technical approvals, not cutover, timing-risk or spending grants. [PR95](https://github.com/SE2026-21-1/dao-budget-simulator/pull/95) readback is Draft/OPEN at e22de32699f85c4fe121460296d123c1f85e3bc9 with0reviews. Subsequent candidate edits are not covered by those historical review states.

The prepared descriptor pins profilev2/480 SHA256`71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`, not a720 profile. Candidate profilev3/720 and funding authorityv5/720 require exact reviewed new bytes/pins/pairing and separate inactive preparation/validation and activation decisions. V4 stays profilev2/480; legacy evidence keeps original raw hash/expiry. Do not repin either existing descriptor or treat production default480 as720.

Reuse [comparable disposition](../tv4-architecture-20261210/comparable-timing-disposition.md) and [measurements](../tv4-architecture-20261210/comparable-inactive-measurements.json):

- Real descriptor validation3114.000/1595.668/1452.351ms; public whole-child checks3714.824/3518.529/3514.487ms. Whole child includes another descriptor validation: **not additive**.
- Actual continuation-store synthetic engine prefix0→2/2→4/4→6 wall1315.246/1140.682/1137.293ms. Max observed store API call113.678ms. Disposable preparation parent and actual production ancestor sharedev2054,/dev/sda6,ext4; fixed retained ledger was not touched.
- Synthetic keys/memory RPC are not actual signing/network timing, HUMAN latency, enforceable fsync bound or crash guarantee. Keep selected3000ms/call allowance; no benchmark was repeated here. These observations do not replace explicit nonoverlapping unknown costs/margin or establish720GO.

## 4. Authorized next scopes and exact routes — not executed here

During this assignment Main relayed operator grants **public_readonly_verification** (public claim/journal/attempt/seal metadata/continuity decisions, no mutation/private/raw payload), **deployer_unlock_only**, and **authorize_fake_rehearsal**. The parent owns unlock/rehearsal runners. These permissions are recorded, **not claimed as successful measurements, state clearance or funding permission**. No nine-wallet revalidation or bootstrap unlock is requested; accepted custody/backup facts remain accepted within their original scope.

### Deployer unlock-only

The shipped shell/controller has only `installation`, `prepare`, `human`; the continuation CLI has only `reconcile`, `export-funding`, `execute-segment`. **There is no shipped unlock-only/dry-run command. Do not use `human` or `execute-segment` as an unlock benchmark.**

Exact existing implementation route is `scripts/sc10_case_signers.mjs::loadCaseSigner({context, stage:'FUNDING', configPath})`. It validates exact public context/config bindings; FUNDING opens only the bound deployer, obtains password from an anonymous FD3, decrypts and verifies the address, then returns a transaction-signing closure. A separately scoped isolated parent runner must **never call that closure**, must not import/dispatch engine or provide RPC/sign/send capability, and must terminate the child after discarding the capability. Keep credentials/path local, no argv/environment/terminal log exposure; no keystore/raw config/password output. Process exit is the capability-lifetime boundary, not a claim that JavaScript strings are securely zeroized.

Implementation admission prerequisites: normalized absolute Linux-local path outside a checkout; trusted canonical non-writable ancestors; parent owner0700; regular owner0600/nlink1 file, no symlink, allowed local filesystem; exact V3 address and supported KDF bounds; matching case/owner/source/map config and **only deployer** entry. Supported KDF maximums are validation limits, not observed wallet parameters or runtime bounds. Nothing here reads actual KDF/keystore content. The exact parent runner command/result belongs in its own scoped evidence; no nonexistent production flag is invented.

### Fake HUMAN rehearsal versus production HUMAN

A seconds-only fake regression route already exists, not run by this worker:

```sh
/usr/bin/python3 -I -B -W error::ResourceWarning /home/ptdung/solidity-projects/dao-sc10-timing/handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py -v PipelineTests.test_actual_pregrant_hold_blocks_before_grant_or_private PipelineTests.test_authority_decline_never_enters_private BrokerTests.test_actual_anonymous_pipe_prompts_only_after_fake_durable_gate
```

These existing dependency/PTY fakes are not a real human measurement or actual-installation acceptance. Any parent interactive fake rehearsal must keep fake bindings/store/transport and no real authority/config/wallet/retained-store path; label auto-fed input as fake, never HUMAN acceptance. This is independent of production activation.

For route identification only, the **production** local interactive entry after all separate gates would be:

```sh
env -i HOME=/home/ptdung PATH=/usr/bin:/bin LANG=C.UTF-8 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_OPTIONAL_LOCKS=0 /bin/bash -p /home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/helper-dd9fd14/handoff/sc10-funding-222/dao-sc10-funding-222.sh human
```

**NOT authorized or run by the unlock/fake grants.** It requires an approved active descriptor, exact reviewed helper/profile/policy, state continuity/quiescence and owner timing/HOLD-risk acceptance, then a *separate one-segment execution grant*. Its ACK, READY, full exact authority hash and delayed password steps are real gates, not preauthorized scripted inputs. Actualdd9 has480 policy and the older path-selection order; the uninstalled candidate's pregrant path-selection change is not retroactively present there. `human` creates runs, reconciles, creates fresh authority and can execute/send after confirmations. No fake/no-send inference is valid.

## 5. Known SC10 enforceable timeout/retry controls

Source routes inspected are recorded by SHA256 in JSON; transport/signer/receipt/scheduler implementations are existing known SC10 code, not backend settings.

| Layer | Actual control / limitation |
|---|---|
| `governance_local.mjs::createRpc` |Hard-coded `AbortSignal.timeout(15000)` per HTTP request; redirect:error, JSON-RPC ID/version/result/error validation. No automatic RPC retry/backoff loop and no production CLI/environment timeout/retry knob. A15s abort is not a whole-session upper bound.|
| `public-core.mjs::readonlyTransport` / case CLI |Fixed permitted PublicNode transport and method allowlists; no endpoint override/failover authorization. Incoming research used a narrower read-only method set.|
| `sc10_independent_reads.mjs` |At most4disjoint address workers, preserves per-address request order, stops scheduling on failure and drains started work. Prefix receipt reobservation separately has at most4workers. This is not permission to increase concurrency.|
| `receipt.mjs::waitForReceipt` |Generic defaults60s/100ms; Sepolia caller overrides with300s/4s. Polls **same already-submitted identity only**, races deadline with request, RPC errors fail rather than retry. No resend.|
| `governance_sepolia.mjs::waitConfirmed` |Default300000ms receipt wait, then a **separate**300000ms K2-loop deadline with4000ms polls; final canonical/receipt reads follow. Not a300s total confirmation bound; K2-loop deadline checked between calls, not global cancellation of each await. Continuation production CLI exposes no confirmation-options flag.|
| Authority/runtime |Original expiry/fresh post-await capability checks and120s sign/30s dispatch floors remain; selected raw remaining-budget model also applies. Slow reads may consume the window and yield HOLD, not another grant. Last factual K2 may finish after dispatch/expiry but authorizes no send.|
| Password |Controller prompt at most20s with live-consumer checks; signer anonymous-FD3 reader30s. These are not actual-wallet KDF deadlines or guarantees.|

The selected187.657ms RPC-wave quantum and68s inclusion/poll assumption are **not** enforced provider bounds. Many15s serial timeouts can exhaust720s. Changing per-await policy/transport knobs needs reviewed source/policy work, not an undocumented operator environment variable; no mutation retry is admissible.

## Operator decisions still required

1. Supply/dispose missing continuity and writer-quiescence evidence; retain UNKNOWN/HOLD until actually established. Do not reset/adopt an absent ledger or infer prefix0.
2. Parent completes the now-authorized isolated deployer unlock-only and fake rehearsal, retaining only scoped public timings/results. Their success cannot waive continuity, active installation or spend authority.
3. Exact candidate review, model/unknown-cost/margin and partial-HOLD/stale-authority risk decision for720; production480 remains unchanged meanwhile.
4. Select/review/prepare exact inactive720 installation and separately authorize publication only after applicable state/quiescence gates. Existingdd9 inactive PASS is not720 installation.
5. Only then consider a separately authorized fresh exact untouched funding segment, full current gates and original expiry. No packet now, automatic successor, bootstrap, retry/resign/resend or history lifetime reset.

**Checks here:** authorized public chain reads, public metadata/hashes/Git heads and GitHub review readback only. No builds/tests/formatters/benchmarks, real unlock/HUMAN, engine reconcile, system/VM/service action, commit or push. Earlier evidence and all operational/private state remain untouched.
