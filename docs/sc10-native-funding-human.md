# SC10 — human native funding gate, not authorization

**Candidate-only fee/disposition delta:** this branch is NOT independently approved.
The operating helper remains `e844f8a644019f6182d7a3b3fca3382aa8155272`;
do not replace its checkout, run the HUMAN wrapper, or reuse an expired authority.
See [pre-journal disposition and fee re-review](sc10-native-funding-prejournal.md).
The new pre-sign legacy price is `max(quote, ceil(pendingBaseFee * 9/8))`:
12.5% fee headroom, separate from unchanged20% gas headroom. Reject above0.5gwei;
never clip the buffer, reprice a signature, resend, or claim guaranteed inclusion.

This is the common-scope successor of helper candidate `eeb92ac4836b0ff93c3c5f83fd4ef406738861ac`. The original branch remains unchanged. Its PR70 ancestry is NOT imported into this Dev-based branch; only new native-funding modules/tests/current documentation and scoped CI are proposed. No frontend/personal/VT payload or unrelated acceptance history is included.

## Immutable identities and pending decisions

- Owner/operator: dung0611.
- Deployment preparation source: `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, not the new helper commit or toolkit01fe9d0.
- Public accounts raw SHA256: `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`.
- PublicNode Ethereum Sepolia11155111 only.
- Proposed fee ceiling500000000wei/gas (0.5gwei); fixed native gas248870, estimate207391/+20% unchanged.
- Original cumulative native funding gross outflow ceiling2785363000000000wei, including six values and six fee reserves. Whole campaign padded gas77279835/reserve38639917500000000wei; these overlap, do not add gross funding outflow to all campaign gas again.
- Local backup BACKUP_VERIFIED is human-reported. **Off-machine backup and exclusive-use PENDING. Funding/deployment authority NOT_GRANTED.** No agent reads private files/backups/keystores/password/config, unlocks/signs real keys, or sends/deploys.

[Immutable0.5gwei evidence](https://github.com/SE2026-21-1/dao-budget-simulator/blob/eeb92ac4836b0ff93c3c5f83fd4ef406738861ac/docs/evidence/sc10-half-gwei-20261203/README.md) and [full-fork basis](https://github.com/SE2026-21-1/dao-budget-simulator/blob/3ef7e788dfd43764c7f9236a9d0467e03545ae51/docs/evidence/sc10-full-fork-budget-20261203/README.md) are historical, not fresh/current packets or spending approval. Accepted17+7campaign/audits are not rerun just for review. Actual Sepolia manifest/backend registration remains absent. RPC/fork/padded-call success does not establish mempool admission/inclusion; Governor padded35325107 must remain below actual block/resource limits, not be reduced to an imagined total2^24 cap.

| Funding nonce | Recipient role | Exact valueWei | Fixed gas | Fee reserve at cap, wei |
|---:|---|---:|---:|---:|
|0|A|484175500000000|248870|124435000000000|
|1|B|308821000000000|248870|124435000000000|
|2|C|214547000000000|248870|124435000000000|
|3|D|484175500000000|248870|124435000000000|
|4|funding|85199500000000|248870|124435000000000|
|5|caller|461834500000000|248870|124435000000000|

Full recipients are bound to the exact9distinct public map, never manually replaced. Values2038753000000000wei redistribute other senders' gas reserves; native fees746610000000000wei. Preserve deployer own12tx reserve35854554500000000wei. From measured historical0.05ETH the conservative final deployer remainder was11360082500000000wei, not a current balance guarantee. Successful six-transfer scenario retains conditional CREATE6–10; extra/reverted/replaced outgoing deployer activity invalidates that scenario.

## Reviews and real CI, before any password

TV1 reviews only the new secret boundary, signed envelope, durable journal, canonicalK2 and fail-stop/no-resend delta. TV2 reviews new packet/remainder schemas, caps/reserves/nonces/arithmetic and evidence. Existing10accepted e17 modules/campaigns are context, not a request to reaccept them. Automated checks never substitute for independent human approval.

Use the PR's exact final head and Actions run links for disposition. The SC10 workflow has a manual dispatch path to test the **exact branch head**, logs event/trigger/checkout SHA and hashes, and runs native/reconciliation synthetic tests. PR checks may execute a synthetic merge commit; their base/checkout must not be relabelled as exact-head or Dev-push CI. Local tests and workflow wiring are not GitHub CI PASS. No required check or branch protection is bypassed. Remain Draft until explicitly accepted; no merge is requested by this runbook.

## TTL300s — completion is not guaranteed

TTL applies before every new send, including after asynchronous signing/journal fsync; it is not extended by each receipt or a retry. CanonicalK2 waits remain unchanged. Six sequential inclusions plus two descendants each, provider latency, polls, signing, fsync and human delay can exceed300s. Missed blocks/inclusion have no finite completion guarantee. A last accepted transaction can confirm after expiry; the final gate may report FAIL_STOP with all6K2receipts. Reconcile facts, not just exit status.

Illustrative HTTP-only model for the fixed-six path: initial/reservation/final public gates,6serial native stages and final session-receipt reobservation are approximately348critical-path RPC round trips, treating the9actor reads as parallel within each gate. The reservation gate prevents stale unlock; final reobservation refuses changed receipts rather than replacing them or resending. At a nominal12s slot,6x2descendants add144s before inclusion/poll/sign/fsync costs. **This is a uniform-latency scenario, not a whole-batch benchmark or guarantee**. Historical read-only RPC samples, not current endpoint measurements:

The following348-round-trip model/timings describe the original e844 helper only.
This candidate adds one pending-header read per gate (21additional sequential reads
for an uninterrupted original six-transfer session). No new latency benchmark or
completion guarantee is claimed; TTL300s remains unchanged.

| Immutable sample | RPCs | Median HTTP seconds | P95 HTTP seconds |348xmedian +144seconds |
|---|---:|---:|---:|---:|
|eeb refresh01|104|0.248|0.604|230.304|
|eeb refresh02|104|0.553|3.408|336.444|

The slower illustrative case already exceeds300s before omitted costs. Do not lower K2/headroom, raise cap/TTL, batch-send pending nonces or resend to finish faster. On any partial stop, use the [explicit reconciliation/remainder workflow](sc10-native-funding-reconciliation.md). A fresh suffix is a separate human-reviewed/authorized action with new raw hash/deadline and NEW journal, never automatic resume. UNKNOWN/pending/reorg/revert/nonce drift is not permission to pay again.

Original packets require latest=pending=0 for all9actors, even if a malformed
SHA-approved packet and provider agree on another nonce. Remainders retain their
separate deployer k policy. Before FUNDED_K2, current-session signed identities,
receipt status/block/index/canonical membership and K2 are reobserved against the
retained receipts for both full batches and suffixes. Visible change =>FAIL_STOP/
read-only reconciliation, never stale success, silent receipt replacement or resend.

## 1. Prepare public dependencies outside the300s window

HUMAN commands only, NOT RUN by the agent. Complete setup and code/plan review before refreshing a live packet. Use the exact helper commit accepted by TV1/TV2, not mutable branch HEAD. These public setup commands never use passwords or a signer. The basis is exported outside the common checkout; old packet ancestry is not merged, and historical evidence bytes are not edited.

```bash
set +x
set +v
set -o pipefail
read -r -p 'Exact independently reviewed helper commit SHA: ' APPROVED_HELPER_SHA
REPO=/home/ptdung/solidity-projects/dao-budget-simulator
HELPER="$HOME/dao-sc10-reviewed-native-funding"
DEPLOY_ROOT=/home/ptdung/dao-sc10-deploy-e17ef61
PUBLIC_MAP=/home/ptdung/dao-sepolia-public-20261203/accounts.json
PUBLIC_ROOT="$HOME/dao-sepolia-public-20261203"
PUBLIC_BASIS="$HOME/dao-sc10-public-basis-3ef7e78"
git -C "$REPO" fetch --no-tags origin "$APPROVED_HELPER_SHA" || exit 1
git -C "$REPO" worktree add --detach "$HELPER" "$APPROVED_HELPER_SHA" || exit 1
cd "$HELPER"
test "$(git rev-parse HEAD)" = "$APPROVED_HELPER_SHA" || exit 1
git diff --quiet HEAD -- || exit 1
test "$(git -C "$DEPLOY_ROOT" rev-parse HEAD)" = e17ef61a8a51518005c38b0808cdc06fe7a68bbf || exit 1
test "$(node --version)" = v24.15.0 || exit 1
# Locked install is setup, not inside a live packet window.
npm ci --ignore-scripts --no-audit --no-fund || exit 1
git fetch --no-tags --depth=1 origin 3ef7e788dfd43764c7f9236a9d0467e03545ae51 || exit 1
mkdir -- "$PUBLIC_BASIS" || exit 1
git archive 3ef7e788dfd43764c7f9236a9d0467e03545ae51 \
  docs/evidence/sc10-full-fork-budget-20261203/run-20261203T153531260Z \
  | tar -x -C "$PUBLIC_BASIS" || exit 1
BASIS="$PUBLIC_BASIS/docs/evidence/sc10-full-fork-budget-20261203/run-20261203T153531260Z"
sha256sum "$PUBLIC_MAP"
```

If setup paths already exist, STOP and independently verify them; never delete/overwrite a prior public/private/journal set. Deployment checkout must retain locked compiler/dependencies/artifacts; the helper does not replace it or run its deployment entrypoint. User-selected private key paths are never needed for public setup.

## 2. Refresh on demand immediately before the first authorized human batch

Do not generate a5minute packet now and assume it will survive a later return. Run only when code review/authority/readiness decisions and terminal setup are complete. The agent has not run these human commands or created a new short-lived packet in this task.

```bash
FRESH_PUBLIC_RUN="$PUBLIC_ROOT/native-funding-$(date -u +%Y%m%dT%H%M%SZ)"
node --use-env-proxy "$HELPER/scripts/prepare_sepolia_native_funding.mjs" \
  --deployment-root "$DEPLOY_ROOT" --accounts "$PUBLIC_MAP" \
  --basis "$BASIS" --output "$FRESH_PUBLIC_RUN"
PREPARATION_EXIT=$?
printf 'PREPARATION_EXIT=%s\n' "$PREPARATION_EXIT"
```

On nonzero exit preserve output, STOP; no automatic repeat/cap increase/gas reduction. Normal prepare expects untouched nonce0/no recipient funding. Once any funding attempt/journal exists, reconcile first; do not use this to discard a partial batch. On success inspect public report and exact six recipients/values/nonces/gas/fee caps, current chain/H/hash/balances/latest-pending/code, quote, limits, createdAt/expiresAt. Then calculate and **manually compare** raw packet SHA256 to the exact separately approved hash. A checksum is identity, not approval. If review/prompt time exhausts the deadline, STOP before any private read; a new hash/deadline requires fresh explicit human review.

```bash
sha256sum "$FRESH_PUBLIC_RUN/funding-proposal.json" "$PUBLIC_MAP"
jq '{deploymentSource,accountsSha256,owner,chainId,feeCapWei,totalFundingOutflowCapWei,preserveDeployerReserveWei,validity,anchor,startingNonce,transactions}' \
  "$FRESH_PUBLIC_RUN/funding-proposal.json"
```

No source/map/helper/nonce/context drift may be silently approved. New source SHA or packet changes invalidate the applicable old review/authorization. Published old packet hashes/deadlines remain historical only.

## 3. Human-only funding, only after all actual confirmations

Both readiness variables deliberately stayPENDING here. Do not replace them with CONFIRMED_BY_OWNER without real owner confirmation. A public authorization reference must explicitly cover the selected fresh hash, exact reviewed helper/source/map, recipients/order/values, caps/budget and deadline; this preparation request is not that authority. The helper refuses stale packets, drift and existing journals before loading a real key.

```bash
(
set +x
set +v
umask 077
EXCLUSIVE_USE_ATTESTATION=PENDING
OFF_MACHINE_BACKUP_ACK=PENDING
if [[ "$EXCLUSIVE_USE_ATTESTATION" != CONFIRMED_BY_OWNER || "$OFF_MACHINE_BACKUP_ACK" != CONFIRMED_BY_OWNER ]]; then
  printf 'STOP: actual human confirmations pending; no private input read.\n' >&2
  exit 1
fi
read -r -p 'Exact reviewed helper commit SHA: ' APPROVED_HELPER_SHA
read -r -p 'Explicit public funding authorization reference: ' AUTHORIZATION_REF
read -r -p 'Approved NEW raw packet SHA256: ' APPROVED_PACKET_SHA256
read -r -p 'Approved NEW valid-until ISO timestamp: ' APPROVED_VALID_UNTIL
read -r -p 'Normalized encrypted deployer JSON path: ' DEPLOYER_KEYSTORE
read -r -p 'NEW private journal directory: ' PRIVATE_JOURNAL_DIRECTORY
mkdir -m 700 -- "$PRIVATE_JOURNAL_DIRECTORY" || exit 1
read -r -s -p 'Bootstrap/deployer password (hidden): ' BOOTSTRAP_PASSWORD
printf '\n'
exec 3< <(printf '%s' "$BOOTSTRAP_PASSWORD")
unset BOOTSTRAP_PASSWORD
node --use-env-proxy "$HELPER/scripts/fund_sepolia_native.mjs" \
  --packet "$FRESH_PUBLIC_RUN/funding-proposal.json" --accounts "$PUBLIC_MAP" \
  --deployer-keystore "$DEPLOYER_KEYSTORE" \
  --output "$PRIVATE_JOURNAL_DIRECTORY/native-funding.json" \
  --approve-chain 11155111 \
  --approve-source e17ef61a8a51518005c38b0808cdc06fe7a68bbf \
  --approve-packet-sha256 "$APPROVED_PACKET_SHA256" \
  --approve-accounts-sha256 edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d \
  --approve-toolkit-head "$APPROVED_HELPER_SHA" \
  --approve-fee-cap-wei 500000000 \
  --approve-outflow-cap-wei 2785363000000000 \
  --approve-valid-until "$APPROVED_VALID_UNTIL" \
  --authorization-ref "$AUTHORIZATION_REF" \
  --attest-exclusive-use "$EXCLUSIVE_USE_ATTESTATION" \
  --acknowledge-off-machine-backup "$OFF_MACHINE_BACKUP_ACK"
FUNDING_EXIT=$?
exec 3<&-
printf 'FUNDING_EXIT=%s\n' "$FUNDING_EXIT"
exit "$FUNDING_EXIT"
)
```

Password stays in shell memory into anonymous FD3 only, never argv/env/password file. Agent must not execute this block, inspect a private journal/key or prefill owner attestations. No keystore repairs/export/validator reruns are implicit. Fresh legacy gasPrice is bounded by0.5gwei; gas248870 is never lowered. Gas/signing/fsync/readiness gates do not provide a guaranteed inclusion time.

## 4. Any stop is reconciliation, not a rerun

Preserve original private journal and partial files. Human exports only the public allowlist described in the [reconciliation guide](sc10-native-funding-reconciliation.md), runs its read-only CLI, reviews disposition and any unsigned suffix. Never send private journal/key/password/raw signed bytes to the agent. Missing RPC hash is UNKNOWN; do not infer absent submission. Do not reuse the old packet/journal, auto-resume, reset nonce, replay a signed payload or silently top up.

If a canonical successful prefix exists and the remaining original nonce slots are genuinely unsubmitted, a separately approved remainder keeps exactly the original recipients/values/nonces and original cumulative outflow ceiling. Actual prefix fees count toward that ceiling. Each further partial stop needs the same explicit public reconciliation/new approval, not a loop. A reverted/extra/replaced outgoing transaction or early bootstrap invalidates the six-success CREATE6–10 scenario and blocks old-plan continuation. All6canonicalK2 is still not permission to start deployment: refresh/check nonce6 and conditional code/context, then obtain separate deployment go/no-go. No repin/manifest invention/backend import/release/production action follows automatically.
