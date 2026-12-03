# HUMAN terminal only — commands prepared, NOT RUN

Current grant permits preparation/simulation only. **Do not run signing/funding/deployment commands under it.** No key/password/config should be sent to chat. Existing normalized key set is not modified, repaired, re-exported or revalidated by these tools. Local backup human-reported verified; off-machine/exclusive-use PENDING. Require separate public go/no-go with exact new helper commit, packet hash,500000000wei fee ceiling,2785363000000000wei gross funding outflow ceiling,38639917500000000wei whole economic gas reserve and deadline. These scopes are not interchangeable.

## 1. Public preparation/review — no keys/network mutations

In the reviewed new helper checkout (not old01fe9d0 toolkit, not e17 deployment checkout), Node24.15.0 and locked ethers6.17.0:

```bash
set +x
set +v
TOOLKIT=/tmp/dao-sc10-half-gwei-20261203
DEPLOY_ROOT=/home/ptdung/dao-sc10-deploy-e17ef61
PUBLIC_MAP=/home/ptdung/dao-sepolia-public-20261203/accounts.json
FRESH_PUBLIC_RUN="$HOME/dao-sepolia-public-20261203/half-gwei-$(date -u +%Y%m%dT%H%M%SZ)"
cd "$TOOLKIT"
node --use-env-proxy scripts/prepare_sepolia_native_funding.mjs \
  --deployment-root "$DEPLOY_ROOT" --accounts "$PUBLIC_MAP" \
  --basis "$TOOLKIT/docs/evidence/sc10-full-fork-budget-20261203/run-20261203T153531260Z" \
  --output "$FRESH_PUBLIC_RUN"
sha256sum "$FRESH_PUBLIC_RUN/funding-proposal.json" "$PUBLIC_MAP"
```

NEW public output directory only; preserve failures, never overwrite/retry automatically. Review report/code/nonces/chain/canonical H/hash/quote and all6values. If anything drifts or fresh quote/basefee does not fit0.5gwei, STOP; no automatic cap raise, gas reduction or old-packet reuse. Current published packet hash `0df518e585ae0508aabb6644118ec433ae525bcaa8e8b2ac1f329c53b6e874b5`, expiry2026-12-03T16:32:07.753Z, is historical and will be refused now. Regeneration produces a different hash/deadline requiring explicit review; deriving a hash is not approval.

## 2. Funding — ONLY after separate explicit authority and confirmations

Commands below deliberately default attestations toPENDING. Do not change them unless the owner actually confirms the stated readiness, and do not use this preparation prompt as a funding authorization reference. Confirm helper commit against the reviewed publication, not whatever mutable HEAD happens to be present. Choose the normalized deployer encryptedJSON yourself; agent has not accessed or verified it. Private journal directory must be NEW, owned0700 Linux, outside Git with no symlink ancestors. Never delete/reuse existing journals. Do not record terminal or enable tracing.

```bash
(
set +x
set +v
umask 077
EXCLUSIVE_USE_ATTESTATION=PENDING
OFF_MACHINE_BACKUP_ACK=PENDING
if [[ "$EXCLUSIVE_USE_ATTESTATION" != CONFIRMED_BY_OWNER || "$OFF_MACHINE_BACKUP_ACK" != CONFIRMED_BY_OWNER ]]; then
  printf 'STOP: required owner confirmations are still pending; no private input read.\n' >&2
  exit 1
fi
read -r -p 'Reviewed exact helper commit SHA: ' APPROVED_TOOLKIT_HEAD
read -r -p 'Explicit public funding authorization reference: ' AUTHORIZATION_REF
read -r -p 'Approved fresh packet SHA256: ' APPROVED_PACKET_SHA256
read -r -p 'Approved exact valid-until ISO timestamp: ' APPROVED_VALID_UNTIL
read -r -p 'Normalized encrypted deployer JSON path: ' DEPLOYER_KEYSTORE
read -r -p 'NEW private journal directory path: ' PRIVATE_JOURNAL_DIRECTORY
mkdir -m 700 -- "$PRIVATE_JOURNAL_DIRECTORY" || exit 1
PACKET="$FRESH_PUBLIC_RUN/funding-proposal.json"
read -r -s -p 'Bootstrap/deployer password (hidden): ' BOOTSTRAP_PASSWORD
printf '\n'
exec 3< <(printf '%s' "$BOOTSTRAP_PASSWORD")
unset BOOTSTRAP_PASSWORD
node --use-env-proxy "$TOOLKIT/scripts/fund_sepolia_native.mjs" \
  --packet "$PACKET" --accounts "$PUBLIC_MAP" \
  --deployer-keystore "$DEPLOYER_KEYSTORE" \
  --output "$PRIVATE_JOURNAL_DIRECTORY/native-funding.json" \
  --approve-chain 11155111 \
  --approve-source e17ef61a8a51518005c38b0808cdc06fe7a68bbf \
  --approve-packet-sha256 "$APPROVED_PACKET_SHA256" \
  --approve-accounts-sha256 edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d \
  --approve-toolkit-head "$APPROVED_TOOLKIT_HEAD" \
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

Passwords are shell-memory only into anonymous pipe FD3, never argv/env/files; new password pipe for every command. The helper does not accept six-key signer config or demo password; it needs only the normalized deployer file. All10original reviewed modules remain byte-equal e17; the new helper commit has a different purpose/pin. Raw signed bytes never enter the journal/output. Only expected public signed hashes, approved fields, statuses/receipts persist.

On any nonzero exit, unknown send response/hash mismatch or expired authority: preserve journal and chain; **do not rerun with a new output name, retry or resend**. Reconcile each known signed hash/nonce against canonical transaction/receipt/latest-pending state under the allowed read grant; establish whether a pending/confirmed transaction exists. Never assume a lost response means not accepted. Partial K2 receipts survive. Even all6confirmed can be followed by drift/expiry FAIL_STOP; inspect public reconciliation, not just exit status. New remainder packet/authority is a separate human decision, not automated resume.

## 3. Deployment reference — separate live go/no-go, NOT RUN

Only after all6native receipts have canonicalK2, actual nonce6/no pending transactions, source/map/gas/context/fee refreshed, destination code checked and the operator separately authorizes17bootstrap. Confirm actual CREATE6–10 addresses, not the old0–4 scenario. Actual manifest/startBlock/DB/API acceptance are still absent.

The immutable e17 deployment CLI already has signing/sending, dynamic real-state estimates/+20%, nonce/balance/cap/global gas-budget gates, repeated pre-renounce role/history audits, signed journal and canonicalK2. It has only the7flags below: do not pretend it consumes the new funding packet or its TTL/attestation flags. Its budget is17bootstrap GAS ONLY, not gross native funding outflow. Stop/review unexpected gas/context drift; no reducing limits/headroom/assertions to fit. Do not add overlapping funding values to campaign budget.

Human supplies its existing validated six-bootstrap-key config; agent does not read/create it. Config must map bootstrap password to FD3, not argv/env/password files. With separate fresh deployment authority, from exact e17 checkout:

```bash
read -r -p 'Private journal directory from reconciled funding run: ' PRIVATE_JOURNAL_DIRECTORY
read -r -p 'Existing validated six-bootstrap signer config path: ' HUMAN_BOOTSTRAP_CONFIG
read -r -s -p 'Bootstrap password (hidden): ' BOOTSTRAP_PASSWORD
printf '\n'
exec 3< <(printf '%s' "$BOOTSTRAP_PASSWORD")
unset BOOTSTRAP_PASSWORD
cd "$DEPLOY_ROOT"
node --use-env-proxy scripts/deploy_sepolia.mjs \
  --accounts "$PUBLIC_MAP" --keystores "$HUMAN_BOOTSTRAP_CONFIG" \
  --output "$PRIVATE_JOURNAL_DIRECTORY/bootstrap-manifest.json" \
  --approve-chain 11155111 \
  --approve-source e17ef61a8a51518005c38b0808cdc06fe7a68bbf \
  --max-fee-wei 500000000 --max-total-cost-wei 36797942000000000
DEPLOYMENT_EXIT=$?
exec 3<&-
printf 'DEPLOYMENT_EXIT=%s\n' "$DEPLOYMENT_EXIT"
```

Not a command to run now. No automatic proceed from funding, release/production/deployment authorization, or demo dispatch. Seven demo gas reserve1095365500000000wei remains separate; exact proposal actions/IDs need human review and real lifecycle gates. Timestamp/snapshot/ETA from the fork are not actual Sepolia timestamps. #20 staysOPEN pending actual deployment/manifest/audits and downstream acceptance.
