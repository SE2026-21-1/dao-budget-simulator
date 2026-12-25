# Executed commands and results

Working source directory `/tmp/dao-pr80-tv1-review`; evidence `/tmp/pr80-tv1-evidence`.

## Public source/setup (network allowed only for public GitHub, Node distribution, npm setup)

- `gh pr view 80 --repo SE2026-21-1/dao-budget-simulator --json title,body,headRefOid,baseRefName,commits,files,isDraft,url`; source.json.
- First attempt requested unsupported old-gh `baseRefOid`; exit1, no fetch/worktree side effects. Reissued using supported fields and API `gh api repos/SE2026-21-1/dao-budget-simulator/pulls/80` for base SHA.
- `git fetch origin Dev pull/80/head`; `git worktree add --detach /tmp/dao-pr80-tv1-review 624d652c9c88d2e9d1079ae354c93d60d14b9ba7`; exit0. CoW unsupported, normal detached worktree created.
- `git diff 89a3f790c7d4995e51ca459bd3cc5f6c2e555a10 624d652c9c88d2e9d1079ae354c93d60d14b9ba7`; exact.diff.
- Initial node/npm invocation exit127; no installed runtime on PATH, retained log.
- `curl -fL https://nodejs.org/dist/v24.15.0/node-v24.15.0-linux-x64.tar.xz`; official SHASUMS256.txt; selected archive digest `sha256sum -c` reported OK. Extracted outside original worktree.
- `export PATH=/tmp/pr80-runtime/node-v24.15.0-linux-x64/bin:$PATH`; `npm ci --ignore-scripts --no-audit --no-fund`; exit0.
- `lsp references --file /tmp/dao-pr80-tv1-review/scripts/fund_sepolia_native.mjs --line 163 --symbol fundSepoliaNative --timeout 10`; unavailable language server, fallback source caller search.
- Read-only `gh run view`, `gh api` run/jobs/logs/commit endpoints: see ci/report.txt and retained raw retrieval failures. No CI trigger or broad local campaign.

## Guarded execution (no socket creation, including fork/exec descendants)

Guard: `python3 /tmp/pr80-tv1-evidence/offline.py <command ...>`. libseccomp defaults allow, returns EPERM for socket syscall. Anonymous pipes and socketpairs for local process IPC remain possible; no inherited network socket is supplied. Parent and exec child attempted socket creation and both got EPERM (`raw/network-guard.log`, exit0).

Exact requested producer command, guarded:

```sh
cd /tmp/dao-pr80-tv1-review
python3 /tmp/pr80-tv1-evidence/offline.py node --test --test-reporter=tap \
 tests/sepolia-native-funding.test.mjs tests/sepolia-native-funding-reconciliation.test.mjs
```

`raw/producer.tap`: exit0, 172 PASS/0 FAIL/0 SKIP. This is independent TV1 exact-head execution, distinct from TV4's producer report and GitHub synthetic-merge run.

Independent supplemental journal/TTL command:

```sh
python3 /tmp/pr80-tv1-evidence/offline.py node --test --test-reporter=tap \
 /tmp/pr80-tv1-evidence/journal-ttl.test.mjs
```

Initial exit1: 27PASS/1FAIL, harness scheduling error, corrected without production edit. Retained `raw/journal-ttl-initial.tap`; physically inconsistent first reorg fixture also excluded. Final exit0: 28PASS/0FAIL/0SKIP, `raw/journal-ttl.tap`; see FAULTS.md for boundary observations and defect-assertion meaning. Each worker invocation uses process.execPath with `journal-worker.mjs MODE TEMP_DIR`, timeout8s, inherits socket denial. The final whole scoped file completed in25.3s; each production fault stage is synthetic and bounded.

Supplemental secret/envelope and canonical/remainder commands, source and results are retained in their slice directories. No real-account signature, human wallet/backup access, live RPC, Sepolia broadcast/funding/deployment, self-authorization, GitHub review/post/approve/resolve/merge, source repin or production edit occurred.

Final supplemental slice commands (already executed, not rerun at closeout):

```sh
PATH=/tmp/pr80-runtime/node-v24.15.0-linux-x64/bin:$PATH \
 python3 /tmp/pr80-tv1-evidence/offline.py node /tmp/pr80-tv1-evidence/secret-envelope/probe.mjs
PATH=/tmp/pr80-runtime/node-v24.15.0-linux-x64/bin:$PATH \
 python3 /tmp/pr80-tv1-evidence/offline.py node /tmp/pr80-tv1-evidence/canonical-remainder/probes.mjs
```

Secret/envelope59 checks PASS, exit0; canonical/remainder33 probes PASS, exit0. Their raw initial harness-assumption failures and final logs are retained, not discarded or counted as product findings. Publication screening runs `offline.py python3 scan.py PACKET_DIRECTORY`; this scans only the collected packet and does not execute production tests.
