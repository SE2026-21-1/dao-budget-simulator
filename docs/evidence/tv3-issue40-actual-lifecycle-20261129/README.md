# TV3 Issue40 — actual Restoration B lifecycle, 29/11/2026

**TV3 ACTUAL LIFECYCLE PASS — TV2/TV4 FINAL ACCEPTANCE REQUESTED**

Exactly one authorized attempt on the actual receiver **DESKTOP-BQ4HPJ5 / Windows Thuc / WSL chung2k5**. Runtime terminated and original no-candidate-listener state restored by **2026-11-29T04:28:05.614541+00:00**, before05:00UTC. This is producer disposition, **not independent TV2/TV4 acceptance or permission to close Issue40**.

## 1. Authorization and preregistration

- Exact executable source **`7526e045753707599e98d08d69f1b64380027291`**, tree **`0c2e643f4b73fb72023f9a733973343deb83a40e`**, branch `tv3/issue40-rpc-isolation-20261128`. Not current Dev or this evidence commit. Source/config approvals were not reopened; no126-test rerun or source/lockfile modification.
- Full configuration SHA256 **`c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83`**; environment SHA256 **`c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b`**.
- [Owner exact-digest acknowledgment](../tv3-issue40-lifecycle-20261129/owner-acknowledgment.json), [fresh preflight/raw evidence](../tv3-issue40-lifecycle-20261129/README.md), [final preregistration](../tv3-issue40-lifecycle-20261129/preregistration.json), [verified canonical configuration](../tv3-issue40-lifecycle-20261129/verified-configuration.json), immutable preflight commit `cecb4c506b015d7f906e4044b858e74c728536c5`.
- [Execution request7250380705](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250380705), [receiver owner grant7250396617](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250396617), [explicit TV2 grant7250559400](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250559400). Actual API comment snapshots: [request](github-comment-7250380705.json), [owner](github-comment-7250396617.json), [TV2](github-comment-7250559400.json).
- Both grants bind this source/tree/digests/controller/attempt/window/tuple/paths and exact one-attempt scope. Owner and TV2 explicitly permit **only reviewed runner built-in root/frontend locked npm ci and builds**; no separate preparation reinstall or runner bypass.
- Approved window **2026-11-29 02:00–05:00UTC / 09:00–12:00UTC+7**. Latest comments fetched04:21:35UTC contained both grants and no later revocation. Final critical receiver checks completed04:22:36UTC; over37minutes remained before control launch. Workload ended04:28:05UTC. No extension, retry or second attempt.
- Allocated loopback tuple **RPC28545/API3300/privatePG55432/Vite5173**, Vite used sequentially Windows→WSL→Windows.

## 2. Exact paths and actual identity

| Field | Actual binding |
|---|---|
| Approved attempt label |`issue40-lifecycle-01` — not runtime ID|
| Actual run ID |`20261129T042406Z-cb5e2bfe200f`|
| Deployment row ID / unique name |`1` / `be09-local-20261129T042406Z-dcbcad5c4700`|
| Chain / confirmations |31337 / K2|
| Manifest SHA256 |`c9b06517c04fd1177494ac2103aaabfb5661d11469291464b78d65fb99af240c`|
| Windows checkout |`D:\DAO-Issue40-7526e04`|
| WSL checkout |`/home/chung2k5/dao-budget-issue40-runtime-7526e04`|
| Private Windows control |`D:\DAO-Issue40-Control\issue40-lifecycle-01`|
| Actual run directory |`/home/chung2k5/.local/state/dao-budget-issue40-lifecycle-issue40-lifecycle-01/runs/20261129T042406Z-cb5e2bfe200f`|
| Actual PGDATA |`/home/chung2k5/.local/state/dao-budget-issue40-lifecycle-issue40-lifecycle-01/runs/20261129T042406Z-cb5e2bfe200f/postgres/data`|
| Actual private socket directory |`/tmp/dao-be09-20261129T042406Z-cb5e2bfe200f-pg`|

[Actual runtime](runtime.json), [run/source/tree identity](run-identity.json), [artifact seal](artifact-seal.json), [manifest](manifest.json), [source helper provenance](source-provenance.json), [governance seed/transaction provenance](governance-seed.json), [indexer configuration/K2](indexer-config.json). New deployment and seed were produced by exact authorized runner, not historical/fake artifacts. Five contract addresses and actual transaction hashes remain in the manifest. Governor deployment transaction `0x68dcf82ac353f97a580d91e00baa61cb654cb8b2471760ab27a6dc1a94cb5f6f` was independently read from Windows through the owned RPC and matched its successful receipt/address.

## 3. Actual ordered Restoration B evidence

All native commands, literal/decoded scripts, approved argv/cwd, timestamps, stdout/stderr, identities and exit attribution: [commands-and-results.json](commands-and-results.json). Foreground processes were direct blocking PowerShell `& Node` and direct Bash `serve` children of the receiver controller, with raw stdout/stderr files and retained wait handles; no task/service launcher, tee exit substitution or fake terminal transcript.

| Phase | Actual result / UTC | Evidence |
|---|---|---|
| Final execution gate |04:22:31–04:22:36; exact source/tree/clean/pins,36hashes/env bytes, private state absence/ACL, no candidate listeners, task Disabled|commands-and-results.json; [critical hashes](critical-hashes.json)|
| Windows baseline control |Node PID10384 / parent5924; created04:23:08.719618Z; exact executable/hash/argv; loopback5173 ownership authenticated|[baseline stdout](windows-baseline-stdout.txt), baseline identity record|
| Baseline transport |Raw HTTP200, curl0,04:23:38UTC; HTML only|[raw stdout](windows-baseline-http-stdout.txt), [stderr](windows-baseline-http-stderr.txt)|
| Yield5173 |Exact authenticated PID Stop-Process alternative targeted termination; actual Node native exit**-1**, Linux PowerShell wait**255**; PID absent/no5173/task Disabled by04:23:45|baseline stop/exit/poststop records; baseline stdout|
| WSL foreground serve |Exact reviewed command launched04:24:05UTC; runtime generated04:24:06; internal installs/builds/deploy/seed; foreground active in40seconds|[raw stdout](wsl-serve-stdout.txt), [stderr](wsl-serve-stderr.txt), [producer up-report](up-report.md)|
| Exact-run live status |All five LIVE, guarded chain31337/API ready/frontend200; command exit0 at04:25:07|exact-run status record|
| Windows→WSL RPC |Owned full-tuple guard, raw HTTP200/eth_chainId=`0x7a69`, curl0 at04:25:48|[raw chain response](windows-wsl-chainid-stdout.txt)|
| Windows→WSL API |Owned full-tuple guard, raw HTTP200 for actual deployment, ready/synced/K2, curl0 at04:25:50|[raw health response](windows-wsl-api-health-stdout.txt)|
| Live deployment binding |Fresh owned guard; Governor transaction receipt status0x1/address/tx match actual manifest; curl0 at04:26:05|[raw receipt response](windows-wsl-governor-receipt-stdout.txt)|
| Pretermination ownership |PID/PPID/startticks/boot/executable/argv/socket-fd+inode, private PGDATA/socket0700 and listeners retained|[owned live snapshots](owned-live-process-snapshot.json), five `*.identity.json`, OS records|
| Actual serve termination |SIGTERM to reauthenticated exact Bash PID3253; **actual direct Bash wait143**, matches reviewed TERM trap; automatic authenticated service cleanup|[actual serve exit](foreground-serve-exit.json), final raw serve stdout|
| Narrow residual cleanup |Poststop status1 refuses dead Anvil identity before probes; all five DOWN. Exact-run down0; all five recorded PIDs absent; candidate listeners absent|[postcleanup processes](owned-postcleanup-processes.json), status/down/OS records|
| Restore identical control |Same source/tool/entrypoint/env/config/argv/cwd/cache policy rechecked; new Node PID9684 / parent16760 / created04:27:31.268686Z|[restored stdout](windows-restored-stdout.txt), restored identity record|
| Restoration transport |Fresh owned raw HTTP200/curl0 at04:27:36, not baseline response reused|[raw restored response](windows-restored-http-stdout.txt)|
| Stop restored control |Exact authenticated PID Stop-Process; actual Node native exit-1, PowerShell wait255; process ended04:28:01|restored stop/exit records; restored stdout|
| Original state |Final Windows/WSL inventory04:28:02–04:28:05: candidate ports absent, owned PIDs absent, shared task Disabled/Enabled=false; protected5432 observation unchanged|final Windows/WSL records|

Windows control stop uses the runbook step7 **alternative targeted termination after immediate full identity/listener/hash revalidation**, not Ctrl+C and not kill-by-port. Native forced Node exit-1 and PowerShell255 are preserved; neither is replaced by stop-command0. WSL termination is independently SIGTERM/direct Bash wait143, **not** a tee/signal/down/status exit.

## 4. Cleanup, protected separation and limitations

- Owned WSL identities: Anvil3671, PostgreSQL3623, worker3851, API3874, frontend3954; all `/proc` entries absent after cleanup. No unknown/reused PID signalled. Exact-run down0 performed no additional signals because automatic cleanup had already completed. Private PGDATA/run/logs/manifests and empty0700 socket directory retained; private PG socket/listener removed. Data retention is intentional, not an active residual service.
- Shared task remained Disabled/Enabled=false; original no5173 and no owned RPC/API/PG listeners restored. Protected5432 remained127.0.0.1 on WSL and Windows relay PID13832. Windows transport services, scoped interfaces/routes and empty portproxy remained at observed baseline. No protected endpoint query, shared task/launcher/WSL/service/firewall/portproxy/.wslconfig write, restart, shutdown, broad kill or shared-data deletion occurred. Evidence is scoped OS observation plus attributable operations, **not a full hash audit of protected data/configuration**.
- API health is **degraded**, database up/indexer synced/publication ready/projection current, unknownTopics16/decodeErrors0/rawDecodeComplete=false. This is not a new full BE09/raw-decoding acceptance. Control HTTP200 is HTML transport only, no browser JS/wallet/governance/testnet campaign.
- Evidence harness observations retained: first API JSON parse rejected an adjacent `CURL_EXIT=0` marker; original raw response then parsed with `JSONDecoder.raw_decode`, with **no repeated endpoint request**. Initial foreground `/proc/cmdline` sampled during exec was empty; comparison withheld signal. Before actual termination, exact approved spawn argv plus stable PID/PPID/startticks/boot/executable and full runtime ownership were reauthenticated. Neither observation caused source changes, service restart, unknown signal or second attempt.
- Producer `up-report.md` says full verify pending: intentionally retained verbatim. Full verify was explicitly excluded; narrow guarded status and authorized Windows API/RPC/receipt checks above supply this lifecycle's scoped evidence. No claim of full verify PASS.
- Local check/use races and same-owner tampering are not eliminated by recorded identities. TV2/TV4 independent acceptance remains required. Issue41 historical local pipeline acceptance is separate and unchanged.

## 5. Payload inventory and validation

[Machine-readable result](lifecycle-result.json), [verbatim receiver-file provenance](receiver-file-provenance.json), raw command records, both grants, five process identities/live snapshots/postcleanup absence, actual manifest/runtime/source/seed artifacts, three raw Windows→WSL responses, both raw Windows control HTTP responses and all foreground stdout/stderr are included. Secret runtime.env/worker.env/database credentials/default Anvil private-key logs/full process environments are **not** published.

[SHA256SUMS](SHA256SUMS) covers every payload except itself, including the [offline verifier](verify-evidence.py). Reproduce without services/network:

```sh
python3 docs/evidence/tv3-issue40-actual-lifecycle-20261129/verify-evidence.py
```

Verifier checks JSON parse, exact source/tree/config/env/grants/window/run/deployment/manifest/K2/actual process and exit attribution, raw HTTP/RPC responses, timestamp bounds, original-state evidence, verbatim copied-file hashes, inventory/checksums, Markdown links, limited sensitive-pattern scan and `git diff --check`. Raw logs retain original tool formatting; they are not whitespace-rewritten success logs.

**Final producer disposition: TV3 ACTUAL LIFECYCLE PASS — TV2/TV4 FINAL ACCEPTANCE REQUESTED.** Evidence-only normal push; no executable branch edits, Dev merge or issue closure.
