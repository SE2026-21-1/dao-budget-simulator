# SC10 native-funding reconciliation (human only)

This is technical readiness, not funding authorization. Exclusive account use and
an off-machine encrypted backup are **PENDING**. Do not unlock, sign, fund, deploy,
bootstrap, or run the demo on the basis of this document. No live packet is supplied.
The agent must never open the private execution journal or wallet. The owner alone
exports the public allowlist below, reviews it locally, and supplies only the exported
public bytes. Commands below are instructions, not commands run during review.

## Why a separate remainder exists

A 300-second packet cannot guarantee six sequential transfers each followed by two
canonical descendants (K=2). Expiry is a fail-stop, including during signing or durable
journal persistence. Preserve all journals and confirmed receipts. Never rerun the
original packet, replay a signed transaction, reset a nonce, or automatically retry.
A `SIGNED` local record may already be canonically successful after a lost response.
A hash absent from RPC is **UNKNOWN**, not evidence that nothing was sent.

The read-only reconciler checks the exact original six-transfer approval, map, source,
public journal hash, Sepolia chain 11155111 and genesis, canonical transaction and
receipt identity, block/index membership, success status and K=2. Each transaction
must retain its expected sender, recipient, value, nonce, legacy type 0, chain,
248870 gas limit, gas price at most 500000000 wei, and empty input. Actual prefix
spending is `value + gasUsed * effectiveGasPrice`; gas used cannot exceed 248870,
and receipt price must equal the bounded legacy transaction price.

Only a contiguous successful prefix at nonces `0..k-1` is admissible. Missing or
pending hashes, malformed identity, receipt changes, reorgs, nonmembership, unknown
signing state, nonce/code/balance drift, or a nonempty conditional CREATE destination
block any actionable remainder. A reverted nonce is `BLOCKED_NEW_SCENARIO`: it consumed
a slot and invalidated the scenario; it cannot be treated as an unchanged CREATE path.
An `AWAITING_SIGNER` record without a durable hash is unknown, not proof of no signature.
For k=0 the exported signing history must be empty and all chain checks must still pass.

Deployer latest/pending nonces must both equal k; all other actor nonces must be zero
and all actor code empty. Exact original balances plus successful credits minus actual
deployer spending must match confirmed/latest/pending snapshots. All five conditional
CREATE destinations at deployer nonces 6..10 must have zero balance, zero nonce and
empty code. No bootstrap/demo may have begun. Successful funding still totals exactly
six transactions/nonces 0..5, so do not recalculate funding values or CREATE addresses
for a successful prefix. Extra transactions or reverts require a new reviewed scenario.

The funding consumer independently reobserves every newly confirmed session
transaction/receipt/canonical membership/K2 before FUNDED_K2, not just the inherited
prefix. Re-inclusion at another block or a newly insufficient descendant count
fails the handoff while retaining the original journal receipts; no resend occurs.

## Owner-only sanitized export

Use the exact original public packet/map, never reserialized replacements. The map
raw SHA-256 remains `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`;
deployment source remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, owner `dung0611`.
Set `ORIGINAL_PACKET`, `ACCOUNTS`, `PRIVATE_JOURNAL`, and a **new** `PUBLIC_EXPORT`
locally. Only the owner evaluates `PRIVATE_JOURNAL`; never send that file to an agent.
The original packet is public and may be expired for reconciliation.

```sh
# OWNER ONLY. Shell noclobber refuses an existing export. No secrets are selected.
( set -C; umask 077
  jq --rawfile original "$ORIGINAL_PACKET" '
    {
      format: "dao-budget-sepolia-native-funding-public-journal-v1",
      status: .status,
      deploymentSource: .deploymentSource,
      packetSha256: .packetSha256,
      originalPacketSha256: (.originalPacketSha256 // .packetSha256),
      accountsSha256: .accountsSha256,
      chainId: .chainId,
      confirmations: .confirmations,
      sender: .sender,
      validUntil: .validUntil,
      approvedFeeCapWei: .approvedFeeCapWei,
      approvedOutflowCapWei: .approvedOutflowCapWei,
      executionPacketRaw: (.executionPacketRaw // $original),
      canonicalPrefix: ((.canonicalPrefix // []) | map({
        nonce, transactionHash, blockNumber, blockHash, transactionIndex,
        gasUsed, effectiveGasPrice, spentWei
      })),
      transactions: (.transactions | map(
        {role, nonce, to, valueWei, gasLimit, gasPriceWei, status}
        + (if has("transactionHash") then {transactionHash} else {} end)
      ))
    }
  ' "$PRIVATE_JOURNAL" > "$PUBLIC_EXPORT"
)
# OWNER: inspect PUBLIC_EXPORT locally before sharing. It contains public hashes/addresses only.
sha256sum "$ORIGINAL_PACKET" "$ACCOUNTS" "$PUBLIC_EXPORT"
```

The allowlist deliberately excludes receipts (independently re-read), private keys,
encrypted-wallet contents, raw signed transactions, password material, filenames and
arbitrary provider errors. The explicit input format is
`dao-budget-sepolia-native-funding-public-journal-v1`; passing the raw private journal
is not supported. Do not edit out uncertain records to obtain a pass. Preserve the
original journal as immutable forensic evidence.

## Separate read-only command

Run from the reviewed toolkit checkout, with hashes independently taken from the
actual public bytes. `NEW_RECONCILIATION_OUTPUT` must not exist. This command contacts
only pinned Sepolia PublicNode and exposes only allowlisted read methods; it never
signs, submits, changes RPC state, accesses a keystore or reads a private journal.

```sh
node scripts/reconcile_sepolia_native_funding.mjs --help
node scripts/reconcile_sepolia_native_funding.mjs \
  --packet "$ORIGINAL_PACKET" --accounts "$ACCOUNTS" \
  --public-journal "$PUBLIC_EXPORT" \
  --approve-packet-sha256 "$ORIGINAL_PACKET_SHA256" \
  --approve-accounts-sha256 edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d \
  --approve-journal-sha256 "$PUBLIC_EXPORT_SHA256" \
  --output "$NEW_RECONCILIATION_OUTPUT"
```

`BLOCKED`/`BLOCKED_NEW_SCENARIO` produce only a sanitized report, no remainder;
`COMPLETE` means all six are canonically successful and produces no remainder.
`REMAINDER_UNSIGNED` writes a standalone
`dao-budget-sepolia-native-funding-remainder-v1` packet, not an execution journal.
It embeds exact UTF-8 `originalPacketRaw` and its raw SHA-256, sanitized journal SHA-256,
unchanged source/map/owner/caps, canonical prefix proofs and actual spending, fresh
confirmed anchor, exact post-prefix snapshot, suffix nonces k..5, and a new **300-second**
validity. Attestations in this unsigned packet remain `PENDING`.
The CLI samples its injected clock after all public observations, not before a
potentially slow RPC pass. This starts a NEW proposed300s window; it does not extend
old authority. The helper revalidates source anchors/prefix/snapshot/expiry after
journal reservation before private access, for both original and remainder forms.

The injected API `reconcileSepoliaNativeFunding({packetBytes, accountsBytes,
publicJournalBytes, approvedPacketSha256, approvedAccountsSha256,
approvedJournalSha256, rpc, now})` has no implicit clock/filesystem/network use and
returns `{status, remainder, ...publicEvidence}` or `{status, error, remainder:null}`.
`validateFundingRemainder(...)` checks raw original bindings, the unchanged six-value/
gas/policy validator, snapshot arithmetic and original aggregate budget.
`verifyRemainderPrefix(context, rpc)` independently rechecks chain evidence; unsigned
embedded proofs alone can never unlock a signer.

## Separate human authorization and execution

A passing reconciliation is not permission to execute. The owner must independently
review the new remainder bytes and its exact SHA-256, deadline, toolkit HEAD, public
authorization reference, account exclusivity and off-machine backup. Use the existing
human password-pipe procedure (anonymous FD3, never a password argument/file/env var).
Only after those real approvals exist, the **same** funding helper accepts the new
remainder as `--packet`, with a new output journal and all original CLI approvals:

```sh
# HUMAN ONLY; do not run while the two attestations remain PENDING.
# FD3 must already be connected using the reviewed anonymous-password-pipe procedure.
node scripts/fund_sepolia_native.mjs \
  --packet "$NEW_RECONCILIATION_OUTPUT" --accounts "$ACCOUNTS" \
  --deployer-keystore "$DEPLOYER_KEYSTORE" --output "$NEW_PRIVATE_JOURNAL" \
  --approve-chain 11155111 \
  --approve-source e17ef61a8a51518005c38b0808cdc06fe7a68bbf \
  --approve-packet-sha256 "$NEW_REMAINDER_SHA256" \
  --approve-accounts-sha256 edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d \
  --approve-toolkit-head "$REVIEWED_TOOLKIT_HEAD" \
  --approve-fee-cap-wei 500000000 \
  --approve-outflow-cap-wei 2785363000000000 \
  --approve-valid-until "$NEW_REMAINDER_EXPIRES_AT" \
  --authorization-ref "$NEW_OWNER_AUTHORIZATION_REF" \
  --attest-exclusive-use "$OWNER_EXCLUSIVE_USE_ATTESTATION" \
  --acknowledge-off-machine-backup "$OWNER_BACKUP_ACKNOWLEDGEMENT"
```

Both owner attestation arguments must actually be `CONFIRMED_BY_OWNER`; their current
state is **PENDING**, not a default confirmation. Original approvals do not authorize
new bytes. Never reuse the original private journal. The helper validates the new SHA,
TTL and approvals, independently verifies the canonical prefix/identities and public
state **before** reserving a new journal or loading secrets, then signs only approved
absolute suffix nonces. It durably fsyncs each expected signed hash before submission;
unchanged `waitConfirmed` requires K=2. Late expiry preserves receipts and stops.

The gross approval remains **2785363000000000 wei cumulative**, not a replenished
budget per command: actual successful prefix spending plus padded suffix reserve
must stay within that original cap. Preserve the deployer's own **35854554500000000 wei**
reserve; campaign reserve remains **38639917500000000 wei**.

If a remainder itself expires, stop again. Its new journal preserves inherited prefix
proofs and approved execution-packet bytes. The owner performs another sanitized
export using the same allowlist, then a separate reconciliation against the **same
original** public packet/map. Prior prefix identities are independently rechecked and
included in the next cumulative budget. A fresh packet needs fresh human approvals,
new SHA/deadline and another new journal. There is no auto-resume/retry entrypoint.
