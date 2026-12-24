#!/usr/bin/env bash
# Official expiry gate for the reviewed Foundry core command.
set -u
: "${SC10_VALID_UNTIL:?set SC10_VALID_UNTIL to the owner-authorized expiry}"
expiry=$(date -u -d "$SC10_VALID_UNTIL" +%s 2>/dev/null) || { echo 'AUTHORIZATION_EXPIRY_INVALID' >&2; exit 1; }
now=$(date -u +%s)
(( now < expiry )) || { echo 'AUTHORIZATION_EXPIRED' >&2; exit 1; }
exec forge script "$@"
