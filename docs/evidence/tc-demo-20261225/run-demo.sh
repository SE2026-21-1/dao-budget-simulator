#!/usr/bin/env bash
# Operator entry point for the seven authorized TC01/TC02 transactions. Keystore passwords are read here, hidden, and
# reach the runner through file descriptors only: never arguments, environment, files or logs.
set -euo pipefail; set +x; umask 077
D=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
NODE=/home/ptdung/.nvm/versions/node/v24.15.0/bin/node; REPO=/home/ptdung/solidity-projects/dao-be06-exporter-binding
stop() { echo "STOP: $*" >&2; exit 1; }
[ -t 0 ] || stop 'run this in your own terminal'
[ -z "$(env | grep '^TC_DEMO_' || true)" ] || stop 'rehearsal settings are present in this shell'
exec 9>"$D/run.lock"; flock -n 9 || stop 'another run is active'
(cd "$D" && sha256sum -c --quiet APPROVED.sha256) || stop 'the reviewed files have changed'
[ "$(git -C "$REPO" rev-parse HEAD)" = 9717165fa012a2afdabfb985ea80c5cf6efde095 ] && [ -z "$(git -C "$REPO" status --porcelain --untracked-files=no)" ] || stop 'helper checkout is not the reviewed Dev commit'
if [ -e "$D/journal.json" ] && [ "$(jq '.records|length' "$D/journal.json")" -gt 0 ]; then
  [ "${1:-}" = resume ] || stop 'this plan already started; review journal.json, then use: run-demo.sh resume'
fi
echo 'TC01 + TC02 on Sepolia, authorization 8075083508. Read-only check first.'
"$NODE" "$D/tc-demo.mjs" preflight "$D" || stop 'preflight failed; no password was asked and nothing was sent'
echo; echo 'Seven transactions will be sent to the Governor. They cannot be undone. Keep this terminal open for about 20 minutes.'
declare -A FILE
for w in A B D caller; do
  read -e -r -p "$w keystore path: " f; f=${f/#\~/$HOME}
  [ -f "$f" ] || stop "$w: no such file"; [ "$(stat -c %a "$f")" = 600 ] || stop "$w: keystore permissions must be 600"
  FILE[$w]=$(realpath "$f")
done
ask() { read -r -s -p "$1 password: " "$2"; echo; }
ask A PA; ask B PB; ask D PD; ask caller PC
read -r -p 'Type DEMO to sign and send: ' go; [ "$go" = DEMO ] || stop 'not confirmed; nothing was sent'
exec 3< <(printf '%s' "$PA") 4< <(printf '%s' "$PB") 5< <(printf '%s' "$PD") 6< <(printf '%s' "$PC"); unset PA PB PD PC
CFG=$(mktemp); trap 'rm -f "$CFG"' EXIT
jq -n --arg a "${FILE[A]}" --arg b "${FILE[B]}" --arg d "${FILE[D]}" --arg c "${FILE[caller]}" \
  '{A:{path:$a,passwordFd:3},B:{path:$b,passwordFd:4},D:{path:$d,passwordFd:5},caller:{path:$c,passwordFd:6}}' > "$CFG"
"$NODE" "$D/tc-demo.mjs" run "$D" "$CFG" "$(sha256sum "$D/packet.json" | cut -d' ' -f1)" 2>&1 | tee -a "$D/run.log"
exit "${PIPESTATUS[0]}"
