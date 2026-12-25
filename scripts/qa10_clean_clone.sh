#!/usr/bin/env bash
# QA10: reproduce the project from a fresh clone, following README. Local Anvil/PostgreSQL only; no wallet, secret or public RPC.
# Usage: qa10_clean_clone.sh NEW_OUTPUT_DIR [COMMIT]   (default: tip of Dev). Exit 0 only when every step passes.
set -uo pipefail
OUT=${1:?usage: qa10_clean_clone.sh NEW_OUTPUT_DIR [COMMIT]}; REF=${2:-origin/Dev}
if [[ -z "$REF" || "$REF" == -* || "$REF" == *".."* || ! "$REF" =~ ^[A-Za-z0-9._/-]+$ ]]; then
  echo "Invalid REF: $REF" >&2
  exit 2
fi
[ ! -e "$OUT" ] || { echo "$OUT already exists" >&2; exit 2; }
mkdir -p "$OUT/logs"; OUT=$(cd "$OUT" && pwd); SRC=$OUT/clone; TSV=$OUT/steps.tsv; failed=0; anvil=; EXPECTED_STEPS=28
export QA10_OUT="$OUT" QA10_SRC="$SRC" QA10_REF="$REF"
unset GITHUB_TOKEN GH_TOKEN DATABASE_URL RPC_URL
trap '[ -z "$anvil" ] || kill "$anvil" 2>/dev/null' EXIT

step() { # name, command
  local name=$1 start=$SECONDS code; printf '\n== %s\n   $ %s\n' "$name" "$2"
  bash -euo pipefail -c "$2" > "$OUT/logs/$name.log" 2>&1; code=$?
  [ $code = 0 ] && echo "   PASS $((SECONDS - start))s" || { failed=1; echo "   FAIL exit $code"; tail -40 "$OUT/logs/$name.log"; }
  printf '%s\t%s\t%s\t%s\n' "$name" "$code" "$((SECONDS - start))" "${2//$'\n'/; }" >> "$TSV"
}

step clone 'git clone https://github.com/SE2026-21-1/dao-budget-simulator.git "$QA10_SRC" && cd "$QA10_SRC" && git checkout --detach -- "$QA10_REF" && git submodule update --init --recursive'
cd "$SRC" || exit 1
step toolchain 'forge --version; cast --version; anvil --version; node --version | grep -Fx "v$(cat .nvmrc)"; npm --version; python3 --version; docker --version'

# Contracts (README: Môi trường Foundry, Kiểm tra tự động)
step contracts 'FOUNDRY_PROFILE=ci FOUNDRY_FUZZ_SEED=0x20261021 bash scripts/ci.sh'
step install 'npm ci'
step typecheck-build 'npm run typecheck && npm run build'

# Local chain: deploy, seed, role audit, handoff bundle (README: Deploy, audit role và demo governance local)
anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --hardfork osaka --silent > "$OUT/logs/anvil.log" 2>&1 & anvil=$!; sleep 3
step local-deploy 'node scripts/deploy_local.mjs --rpc http://127.0.0.1:8545 --output "$QA10_OUT/local-manifest.json"'
step local-roles 'node scripts/check_roles.mjs --rpc http://127.0.0.1:8545 --manifest "$QA10_OUT/local-manifest.json"'
step local-handoff 'node scripts/export_local_handoff.mjs --rpc http://127.0.0.1:8545 --manifest "$QA10_OUT/local-manifest.json" --output "$QA10_OUT/local-handoff"'
kill "$anvil"; wait "$anvil" 2>/dev/null; anvil=
step treasury-smoke 'node --import tsx scripts/smoke_treasury.mjs --output "$QA10_OUT/treasury-smoke.json"'
step governance-demo 'node --import tsx scripts/smoke_governance.mjs --output "$QA10_OUT/governance-smoke.json"'

# Database, indexer, API (README: BE01-BE07)
step be01-fixtures 'node scripts/check_be01.mjs'
step be01-migrations 'bash scripts/check_be01_database.sh'
step indexer-unit 'npm run test:be02 && npm run test:be03 && npm run test:be04 && npm run test:be06 && npm run test:be07'
step be02-database 'npm run test:be02:db:linux'
step governance-database 'bash scripts/check_governance_database.sh --output "$QA10_OUT/governance-database.json"'
step be04-database 'npm run test:be04:db'
step be04-live 'mkdir -p reports && npm run test:be04:live'
step api-database 'npm run test:api:db && npm run test:api:docs'
step api-live 'npm run test:be05:live'
step simulator 'npm run test:simulator'

# Frontend (README: Frontend tích hợp)
step frontend-install 'npm ci --prefix frontend'
step frontend-test 'npm test --prefix frontend'
step frontend-build 'npm run lint --prefix frontend && npm run build --prefix frontend'
step frontend-start './frontend/node_modules/.bin/vite preview --root frontend --host 127.0.0.1 --port 4173 --strictPort & p=$!; trap "pkill -TERM -P $p 2>/dev/null || true; kill $p 2>/dev/null || true; wait $p 2>/dev/null || true" EXIT
for i in $(seq 30); do curl -fsS http://127.0.0.1:4173/proposals >/dev/null 2>&1 && break; sleep 1; done; curl -fsS http://127.0.0.1:4173/proposals | grep "<div id=\"root\">"'

# Browser -> chain -> indexer -> PostgreSQL -> API -> UI, plus worker recovery (docs/qa07-e2e.md, docs/be07.md)
step browser-tools 'npm install --prefix "$QA10_OUT/tools" --no-package-lock --no-audit --no-fund playwright@1.56.1 @embedded-postgres/linux-x64@18.4.0-beta.17'
export PG_BIN=$OUT/tools/node_modules/@embedded-postgres/linux-x64/native/bin
step recovery 'BE07_PG_BIN="$PG_BIN" npm run test:be07:native'
step end-to-end 'QA07_PLAYWRIGHT_MODULE="$QA10_OUT/tools/node_modules/playwright/index.mjs" node --import tsx scripts/check_qa07_e2e.mjs --postgres-bin "$PG_BIN" --output "$QA10_OUT/end-to-end"'
step clean-tree 'git status --porcelain --untracked-files=no | tee /dev/stderr | wc -l | grep -Fx 0'

python3 - "$TSV" "$OUT" "$EXPECTED_STEPS" "$failed" <<'PY'
import json, os, platform, subprocess, sys
rows = [line.rstrip("\n").split("\t", 3) for line in open(sys.argv[1], encoding="utf-8") if line.count("\t") >= 3]
expected_steps = int(sys.argv[3])
failed_flag = int(sys.argv[4])
git = lambda *a: subprocess.run(["git", *a], capture_output=True, text=True).stdout.strip()
steps = [{"step": n, "exit": int(c), "seconds": int(s), "command": k.replace(sys.argv[2], "$OUT")} for n, c, s, k in rows]
passed = failed_flag == 0 and len(steps) == expected_steps and all(s["exit"] == 0 for s in steps)
json.dump({"result": "PASS" if passed else "FAIL", "expectedSteps": expected_steps, "completedSteps": len(steps),
  "commit": git("rev-parse", "HEAD"), "tree": git("rev-parse", "HEAD^{tree}"),
  "submodules": git("submodule", "status", "--recursive").splitlines(), "host": {"system": platform.platform(), "machine": platform.machine(), "cpus": os.cpu_count(), "runner": os.environ.get("RUNNER_NAME")},
  "totalSeconds": sum(s["seconds"] for s in steps), "steps": steps}, open(sys.argv[2] + "/result.json", "w"), indent=1, ensure_ascii=False)
if not passed:
  sys.exit(1)
PY
py_exit=$?
if [ "$py_exit" -ne 0 ]; then failed=1; fi
echo; cut -f1-3 "$TSV"; echo "QA10 $([ $failed = 0 ] && echo PASS || echo FAIL)"; exit $failed
