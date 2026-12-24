#!/usr/bin/env bash
# Standard cast follow-up for the four GOV delegations and BUD seed transfer.
# Uses encrypted Foundry accounts and stops on any failed/ambiguous command.
set -u

: "${SC10_VALID_UNTIL:?set SC10_VALID_UNTIL to the owner-authorized expiry}"
: "${GOV_ADDRESS:?set GOV_ADDRESS from the Foundry artifact}"
: "${BUD_ADDRESS:?set BUD_ADDRESS from the Foundry artifact}"
: "${TREASURY_ADDRESS:?set TREASURY_ADDRESS from the Foundry artifact}"
: "${A_ADDRESS:?set A_ADDRESS from the approved public account map}"
: "${B_ADDRESS:?set B_ADDRESS from the approved public account map}"
: "${C_ADDRESS:?set C_ADDRESS from the approved public account map}"
: "${D_ADDRESS:?set D_ADDRESS from the approved public account map}"
: "${A_ACCOUNT:?set A_ACCOUNT to the encrypted Foundry account name}"
: "${B_ACCOUNT:?set B_ACCOUNT to the encrypted Foundry account name}"
: "${C_ACCOUNT:?set C_ACCOUNT to the encrypted Foundry account name}"
: "${D_ACCOUNT:?set D_ACCOUNT to the encrypted Foundry account name}"
: "${FUNDING_ACCOUNT:?set FUNDING_ACCOUNT to the encrypted Foundry account name}"
: "${FOLLOWUP_LOG:?set FOLLOWUP_LOG to a new output path}"

[[ ! -e "$FOLLOWUP_LOG" ]] || { echo 'FOLLOWUP_LOG_EXISTS: refuse overwrite' >&2; exit 1; }
[[ "$(cast chain-id --rpc-url "$SEPOLIA_RPC_URL")" == 11155111 ]] || { echo 'SC10_CHAIN_ID' >&2; exit 1; }

assert_before_expiry() {
  local expiry now
  expiry=$(date -u -d "$SC10_VALID_UNTIL" +%s 2>/dev/null) || { echo 'AUTHORIZATION_EXPIRY_INVALID' >&2; exit 1; }
  now=$(date -u +%s)
  (( now < expiry )) || { echo 'AUTHORIZATION_EXPIRED' >&2; exit 1; }
}

assert_before_expiry

intent() {
  local label=$1 account=$2 to=$3 signature=$4 args=$5
  printf '{"status":"INTENT","label":"%s","account":"%s","to":"%s","signature":"%s","args":"%s"}\n' \
    "$label" "$account" "$to" "$signature" "$args" >> "$FOLLOWUP_LOG"
}

send() {
  local label=$1 account=$2 to=$3 signature=$4 args=$5
  assert_before_expiry
  intent "$label" "$account" "$to" "$signature" "$args"
  assert_before_expiry
  local result
  result=$(cast send "$to" "$signature" $args --account "$account" --rpc-url "$SEPOLIA_RPC_URL" --confirmations 2 --json) || {
    echo "${label}: STOP; preserve INTENT and reconcile before any retry" >&2
    exit 1
  }
  printf '%s\n' "$result" >> "$FOLLOWUP_LOG"
}

send 'delegate.A' "$A_ACCOUNT" "$GOV_ADDRESS" 'delegate(address)' "$A_ADDRESS"
send 'delegate.B' "$B_ACCOUNT" "$GOV_ADDRESS" 'delegate(address)' "$B_ADDRESS"
send 'delegate.C' "$C_ACCOUNT" "$GOV_ADDRESS" 'delegate(address)' "$C_ADDRESS"
send 'delegate.D' "$D_ACCOUNT" "$GOV_ADDRESS" 'delegate(address)' "$D_ADDRESS"
send 'fund.treasury' "$FUNDING_ACCOUNT" "$BUD_ADDRESS" 'transfer(address,uint256)' "$TREASURY_ADDRESS 10000000000000000000000"
