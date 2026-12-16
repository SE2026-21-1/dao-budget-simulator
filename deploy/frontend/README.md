# OpenStack frontend pull CD

GitHub Actions builds once. `dao-demo-fe-01` pulls a reviewed Dev artifact;
Nginx serves it through the existing Cloudflare Tunnel. The target is
`https://dao-budget-simulator.xyz`, with `www` redirecting to the apex.
`https://fe-preview.dao-budget-simulator.xyz` is staging on **the same**
`current` symlink, not an independent release slot. Do not promote a fixture
when the apex uses this origin. See [cutover gates](../../docs/cicd.md).
Deployment grants no DNS change, chain transaction, funding or Sepolia approval.

## Architecture and trust boundaries

* The VM needs Python 3 with its standard library, an already running Nginx, and
  systemd. The existing tunnel continues to connect to `localhost:80` unchanged.
* `cd/agent.py` pulls only the exact operator-approved GitHub Actions artifact.
  It verifies the repository, numeric workflow identity, workflow path and Git
  blob, successful completed trusted **Dev push**, source SHA, all required job
  gates, artifact identity/name/expiry and SHA-256. An artifact name alone is not
  trust: current CI uploads frontend output even on frontend job failure.
* The service is root because policy, state, release contents and symlink
  promotion must have one root-only writer. Before any remote request the worker
  clears supplementary groups and drops to `download_uid`; downloaded code is
  never executed. The root parent validates the returned metadata and ZIP.
* Only `frontend/dist/` becomes a release. The complete archive is inspected,
  including report provenance and CRC; unsafe paths, hidden files, symlinks,
  conflicting entries, decompression bombs and invalid bundles are rejected.
  The agent replaces the comment-only runtime placeholder with approved public
  configuration and adds public `release.json` identity metadata plus
  private `.release.json` complete-tree hashes. The approved archive digest
  identifies the original downloaded ZIP, not a byte-for-byte unmodified served
  tree; local hashes cover that controlled transform and metadata. No checkout,
  npm install/build or shell hook occurs.
* `/opt/dao-frontend/releases/<SHA>-<digest>` holds static releases; relative
  `current` and `previous` symlinks select them. `state.json`, `transaction.json`
  and `.lock` live outside the served tree. Promotion is atomic and journaled;
  post-switch smoke failure restores the previous selection. Cleanup retains
  current and previous, not an unbounded history.
* The hardened root oneshot may write only `/opt/dao-frontend` persistently;
  its capability set is limited to UID/GID dropping. It cannot modify its code,
  policy, token, Nginx configuration, systemd units, or tunnel configuration.
  Runtime files are public; credentials never belong there.

Nginx serves `/opt/dao-frontend/current`, binds only `127.0.0.1:80` and `[::1]:80`,
and names apex, preview, `localhost` and a separate `www` redirect server.
The distro default site is not modified. Preserve the original HTTP Host at the
tunnel and enforce public HTTPS at the edge. Verify each hostname: this file does not create
or edit tunnel routes. No new ingress ports/security-group rules are needed.

UI deep links fall back to `index.html`; missing files, assets, hidden paths,
`state.json`, `/previous`, `/releases/`, `/api` and `/backend` do not. HTML/runtime
and other non-content-addressed responses are `no-store`; Vite hashed assets are
immutable for one year. MIME types come from the installed Nginx `mime.types`.
`nosniff`, framing denial and `no-referrer` are explicit. There is no wildcard
CORS, backend proxy, or speculative CSP: a CSP needs an actual reviewed wallet,
RPC and API-origin inventory, not arbitrary allowances or a policy that breaks
existing UI. `/healthz` is only listener liveness, not artifact/API readiness.

## Policy schema and approval

`cd/policy.example.json` is an **explicit candidate pin**, not authorization to
enable automation. Its artifact expires on `2026-12-23T01:49:11Z`; an expired pin
must be rejected, not replaced automatically. Review the actual current metadata
before using it. The strict JSON object requires exactly these fields, with no
unknown or duplicate keys:

| Field | Required meaning |
| --- | --- |
| `repository` | Exactly `SE2026-21-1/dao-budget-simulator`. |
| `workflow_id` | Positive integer GitHub workflow ID, example `390525997`. |
| `workflow_path` | Exactly `.github/workflows/ci.yml`. |
| `trusted_workflow_blob` | Full lowercase Git blob SHA of the independently reviewed workflow at the approved source, example `211ec772c2cec6410bdfebeb89196b228ebef4ae`. This does not change the backend's separate trust pin. |
| `approved_sha` | Full lowercase 40-character approved source SHA. |
| `approved_run_id` | Positive integer identity of that successful trusted Dev push run. |
| `approved_artifact_id` | Positive integer identity of its unique unexpired `tv4-frontend-<SHA>` artifact. |
| `approved_run_number` | Positive workflow run number independently reviewed with the pin, example `463`; root uses this approved value for its high-water mark. |
| `approved_size` | Exact independently reviewed ZIP byte size, example `638656`, bounded by the compressed archive limit. |
| `approved_digest` | Exact downloaded archive digest, `sha256:` plus 64 lowercase hexadecimal characters, bound to GitHub metadata. |
| `allow_pinned_source` | Explicit boolean. Normally `false`: require the approved source to remain current Dev. `true` permits only this deliberately approved older Dev ancestor; never an arbitrary run, PR artifact, or moving latest selection. Upgrades must descend the last approved pin and advance the workflow run number, even after rollback. |
| `runtime_mode` | `fixture-preview` for synthetic staging or `live` for explicitly approved API data. |
| `public_url` | Exact HTTPS origin above, without trailing slash or path. Required for live; include for preview too. Omission on legacy fixture policies means local smoke only. |
| `approved_runtime` | Only for `live`. Protected object of public strings from one approved manifest; schema below. |
| `root` | Absolute protected deployment root, `/opt/dao-frontend` for the shipped unit/Nginx. Changing it requires reviewing all three together. |
| `smoke_url` | Explicit HTTP loopback origin with numeric port, `http://127.0.0.1:80`; no credentials, query, fragment or arbitrary upstream. |
| `token_file` | Absolute root-private operator-supplied GitHub token file, `/etc/dao-frontend-cd/github-token`. Not embedded in policy JSON. |
| `download_uid` | Positive non-root numeric UID used by the remote-fetch child, normally `65534`; it must not own policy, state, code or release paths. |

The example pins source `64477556074863d5122dfe76452fbc1b6ba17849`, run
`48207926863`, artifact `16238857261` and archive
`sha256:ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64`.
Record review of the exact tuple separately. Do not substitute a product commit,
workflow blob SHA, release image digest or deployment manifest hash for another
identity. Every new source/artifact needs an explicit policy review. The timer
never follows arbitrary successful runs or `latest`.

All parents of protected paths must be root-owned, non-symlink directories and
not group/world-writable. Policy/code/state must not be writable by other users.
Keep the policy `0640` or stricter, token/state `0600`, deployed static files
readable by Nginx, and all symlink promotion root-owned. Do not put configuration
or token files under `current`. A narrowly scoped, short-lived credential needs
only repository read access necessary for Actions/artifact reads; no write,
packages-write, deploy key, wallet key or tunnel secret is required. The agent
uses authenticated GitHub requests and fails closed if a required token is absent,
empty, expired, unauthorized or rate-limited; it does not fall back to anonymous
artifact trust. Artifact-storage redirects never receive the GitHub token.

The supervisor compares the worker's complete six-field identity (SHA, run ID,
artifact ID, digest, run number, byte size) with protected policy, including exact
types, before constructing a release path or extracting bytes. It reconstructs
the identity from that policy; archive rehashing therefore uses the approved
digest, never an unconstrained worker digest or high-water assertion. Old policy
files without the two new approval metadata fields are rejected: review/update
them deliberately, do not infer approval from worker output.

The forked worker closes every inherited descriptor except standard streams and
the explicitly allowed archive/result channels before dropping UID/GID. In
particular it cannot retain or unlock the supervisor/apt maintenance flock.
Network access still authenticates repository/workflow/run/artifact facts, but
worker-selected facts cannot expand root promotion authority.

## Selecting a release and runtime

Review the exact Dev push and the separate frontend CD security checks before
installing any agent change. Inspect `gh run view "$RUN_ID"` and
`gh api "repos/SE2026-21-1/dao-budget-simulator/actions/runs/$RUN_ID/artifacts"`.
Match the run head, number, artifact ID, size and digest to the Actions summary
and policy. Inspect `git rev-parse "$SHA:.github/workflows/ci.yml"` and review
the workflow **before** updating the frontend trust pin. Never automatically
repin the backend agent. A PR build, diagnostic upload from a failed job or
successful unrelated workflow is not eligible.

For independent verification download the ZIP by artifact ID, compare
`sha256sum` to the API digest, then in an isolated extraction run
`(cd frontend/dist && sha256sum -c ../../reports/dist.sha256)`. These are the
**pre-injection** bytes. The release ZIP includes the source and event SHAs,
package versions, build/test reports and `reports/runtime-mode.txt` (`required`).
New CI builds set `VITE_CONTAINER_RUNTIME=1`: the Vite bundle requires the
blocking `/runtime-config.js` global, not workstation `.env` or implicit defaults.
Never upload a local build. No secret or RPC token belongs in a `VITE_` field.

* `fixture-preview` emits only `VITE_DATA_SOURCE=fixture`, disables live scope
  and shows “Dữ liệu mô phỏng”. It is neither backend nor Sepolia evidence.
* `live` requires a new approved build, an independently verified deployment
  manifest (record its SHA-256, source, block, ABI and owner approval), and the
  following `approved_runtime` fields. Use exact strings; do not copy an old
  preview policy or invent addresses.

| Field | Approved value |
| --- | --- |
| `VITE_DATA_SOURCE` | `live` |
| `VITE_API_BASE_URL` | `https://api.dao-budget-simulator.xyz` (no `/api` suffix) |
| `VITE_CHAIN_ID`, `VITE_CHAIN_NAME` | `31337`, `Anvil` for rehearsal only; `11155111`, `Sepolia` after explicit cutover approval |
| `VITE_DEPLOYMENT_ID` | Exact registered name (`dao-demo-anvil` for rehearsal) |
| `VITE_GOVERNOR_ADDRESS`, `VITE_TIMELOCK_ADDRESS`, `VITE_TREASURY_ADDRESS`, `VITE_GOV_TOKEN_ADDRESS`, `VITE_BUD_TOKEN_ADDRESS` | Five distinct nonzero lowercase 20-byte `0x` addresses from that manifest |
| `VITE_RPC_URL` | Omit for read-only. With separate wallet approval: `https://rpc.dao-budget-simulator.xyz` for rehearsal or `https://ethereum-sepolia-rpc.publicnode.com` for Sepolia after provider review |
| `VITE_EXPLORER_URL` | Sepolia only, `https://sepolia.etherscan.io` with Sepolia RPC |

Require scoped `/api/health` and `/api/summary` over HTTPS with exact browser
CORS for `public_url`, healthy publication/sync/decode and matching deployment
and five roles. For wallet parity verify RPC `eth_chainId`, browser preflight
and MetaMask network separately. An unavailable or degraded backend blocks live
promotion; do not substitute a fixture or silently drop existing wallet support.
Never transact during a deployment check.

For the first apex cutover, verify live through staging first (authorize that
exact API origin temporarily if needed). Preserve a working previous live
release and DNS rollback until apex checks pass. Point the existing tunnel at
loopback with unchanged Host for apex and `www`; compare apex `/release.json`,
runtime, nested route, JS/CSS and API to the origin before retiring old routing.
For subsequent deployments set `public_url` to the apex. Apex policies require
live Sepolia, including manual rollback targets. Once an apex pin succeeds a
preview or legacy pin cannot take over the shared symlink. A staging hostname
does not isolate releases: freeze staging automation before the DNS switch.
Keep a verified Sepolia rollback target, not Anvil or a fixture, before cutover.
Treat runtime or origin changes as a fresh pin, not an edit to `current`. Public smoke follows local
smoke inside the activation transaction. Disable edge HTML/script transforms
and caching of HTML, runtime and release metadata; stale bytes must fail smoke.
The agent compares raw resources (`Accept: */*`) byte-for-byte. Also check a
real browser: Cloudflare Web Analytics can inject a beacon only for HTML clients.
Disable injection for the site if necessary; do not strip scripts in verification.

## Installation and first enrollment

Run only on the authorized frontend VM, using a reviewed checkout and
an already running Nginx. Installation requires root, `/etc/nginx/conf.d/*.conf`
included inside Nginx's `http {}`, standard MIME types, IPv4/IPv6 loopback and
systemd. It installs no packages and starts no backend/tunnel services. Ensure
no other service owns the exact loopback listeners. Keep SSH access available
while changing Nginx.

Review policy and obtain an operator-supplied **ephemeral** narrow token first.
Do not durably copy a workstation's broad GitHub authentication onto the VM.
Example commands (`REPO` is the reviewed checkout on that VM):

```sh
REPO=/path/to/reviewed-checkout
sudo install -d -o root -g root -m 0700 /etc/dao-frontend-cd
sudo install -d -o root -g root -m 0755 /opt/dao-frontend
sudo install -o root -g root -m 0640 "$APPROVED_POLICY" /etc/dao-frontend-cd/policy.json
sudo install -o root -g root -m 0600 /secure/operator-supplied-actions-read-token /etc/dao-frontend-cd/github-token
# Authenticated staging validation; does not activate a new release or need Nginx.
sudo /usr/bin/python3 -I -B "$REPO/deploy/frontend/cd/agent.py" --config /etc/dao-frontend-cd/policy.json --check
sudo bash "$REPO/deploy/frontend/cd/install.sh"
# Read the backup directory printed by the installer and retain it.
sudo systemctl start dao-frontend-cd.service
sudo journalctl -u dao-frontend-cd.service -n 50 --no-pager
curl --fail --silent --show-error http://127.0.0.1:80/runtime-config.js
curl --fail --silent --show-error http://127.0.0.1:80/proposals/123 >/dev/null
sudo rm -f /etc/dao-frontend-cd/github-token
systemctl is-enabled dao-frontend-cd.timer   # expected disabled
systemctl is-active dao-frontend-cd.timer    # expected inactive
```

The installer backs up its exact Nginx conf.d file (including prior absence),
atomically writes the candidate, runs **`nginx -t` before reload**, and restores,
validates and reloads the prior file if installation/reload fails. It does not
edit `/etc/nginx/sites-enabled/default`, even if that is a symlink; the existing
wildcard/default site remains intact. It refuses its own target if that target
is a symlink. Unit/code files are installed root-owned. It does not copy secrets,
auto-install policy, enable or start the timer, or run a deployment on its own.
Reinstallation refuses an active service/timer or enabled timer until an operator
stops/disables them. Keep the printed root-only Nginx backup for manual recovery.

**First-enrollment maintenance window:** before a first `current` exists,
installing the loopback preview config makes that preview return 404 until the
immediately following one-shot activation succeeds. This replaces only the
initial preview welcome page, not a previously served app or the main site.
`--check` first minimizes that bounded window. Do not call `/healthz` proof that
first activation succeeded. If first activation fails, restore the saved Nginx
configuration using the command below; there is no previous app release to
restore yet. Subsequent updates validate before the atomic switch and smoke the
real selected release, rolling back on failure.

`--check` is not a generic read-only inspection command: it authenticates,
downloads, validates and removes a staging tree, and may recover an interrupted
transaction and clean obsolete releases. Do not run concurrent manual and timer
operations; the agent locks its deployment root.

### Explicit automation enrollment

The shipped timer is **disabled/inactive by default** and runs no deploy until
an operator acts. Its schedule is every 15 minutes, with no missed-run catch-up.
Only after reviewing the pin, successful one-shot evidence, credential policy,
rollback, resource budget and approved ingress may an operator intentionally
provide a durable narrowly scoped token and enable it:

```sh
sudo systemctl enable --now dao-frontend-cd.timer
systemctl list-timers dao-frontend-cd.timer --no-pager
```

Do not execute that enrollment command for a temporary-token demonstration. The
already-applied identical pin is an idempotent skip even after removing the
ephemeral token; fetching any new pin still needs authenticated access. Approving
a new pin requires replacing the protected policy deliberately, never selecting
a moving latest artifact. A failed/expired/rate-limited fetch preserves the
current app.

## Rollback and recovery

First stop automation. Rollback validates the retained previous release hashes,
switches and smokes it, and restores links if rollback smoke fails. It needs no
GitHub token and intentionally does not reset the last-approved-pin/high-water
state, so the next timer cannot silently redeploy the just-undone pin.

```sh
sudo systemctl disable --now dao-frontend-cd.timer
sudo /usr/bin/python3 -I -B /opt/dao-frontend-cd/agent.py --config /etc/dao-frontend-cd/policy.json --rollback
sudo journalctl -u dao-frontend-cd.service -n 50 --no-pager
curl --fail --silent --show-error http://127.0.0.1:80/runtime-config.js
# Restore the exact Nginx configuration saved by installation if necessary:
sudo bash "$REPO/deploy/frontend/cd/install.sh" --restore-nginx /var/backups/dao-frontend-cd/nginx.EXACT_BACKUP
```

No previous release on first enrollment means no application rollback target;
use the Nginx backup instead. Do not manually overwrite releases/state or change
symlinks behind the journal. Do not erase a failed journal or reset approval
state to force redeployment; inspect the failure, recover via the agent, and
review an explicit new pin. Code/unit replacement, credential rotation and
Nginx restoration are operator actions, not artifact-provided hooks.

## Resource and security gates

The example artifact is **638,656 bytes**; that is its archived download size,
not a measured VM memory/CPU footprint. The service is bounded to 128 MiB RAM,
16 tasks, 50% CPU and five minutes per activation. Network work has 15-second
request deadlines and a 180-second worker deadline; API JSON is at most 2 MiB
per response and pagination is bounded to five pages of 100 entries. Smoke has
5-second requests, a 30-second overall budget and at most 64 index assets. A
128 MiB free-disk reserve is required in addition to download/extraction needs.
Archive limits are 8 MiB compressed, 64 MiB expanded, 16 MiB per file, 2,000
members and at most 200:1 per-file compression ratio. Exceeding any bound fails
safely, never triggers a VM build or relaxed validator. Review the agent's
constants before increasing limits on the small preview VM. Retention
is current plus previous, not an accumulating artifact cache. No actual peak
RSS, public latency or deployment success is asserted by this document.

Before accepting enrollment, require exact pin/provenance and workflow review,
archive rejection tests, root/path ownership review, loopback-only listener
inspection, local and public-host smoke, HTML/runtime cache and missing-asset
checks, correct runtime and wallet availability for the selected mode, first-install and
application rollback evidence, token removal/rotation, and disabled timer unless
explicit enrollment was approved. Preserve logs with secrets redacted; never
print tokens, signed artifact-storage URLs or complete environment files.

## Scoped verification commands

On the build workstation with the existing QA07 Playwright/Chrome setup, run
`VITE_CONTAINER_RUNTIME=1 npm --prefix frontend run build && node scripts/check_runtime_config_browser.mjs`.
The isolated check covers a missing runtime and an empty response on a nested
route. Only reload is available until configuration is restored; the explicit
fixture used for recovery is not live evidence.

No build or full test suite is needed on the VM. Run the following after all
changes are joined; these commands are not evidence that they already ran:

```sh
bash -n deploy/frontend/cd/install.sh
python3 -B -m unittest discover -s deploy/frontend/cd -p 'test_agent.py' -v
python3 -B deploy/frontend/test_nginx.py --nginx /usr/sbin/nginx --mime-types /etc/nginx/mime.types
systemd-analyze verify deploy/frontend/cd/dao-frontend-cd.service deploy/frontend/cd/dao-frontend-cd.timer
```

The Nginx test runs a separate process with a temporary prefix and high loopback
port, serving small local fixtures. It checks deep routes, missing JS/CSS,
HTML/runtime no-store, immutable hashed assets, hidden/state denial, MIME/security
headers, write-method rejection and invalid-config `nginx -t` failure. It does
not change/reload the active Nginx service. Installer rollback needs a separate
scoped operator exercise using a backed-up disposable candidate configuration;
never corrupt a production/shared config to demonstrate a failure. Browser
banner/console checks and live preview evidence remain separate from these
stdlib/Nginx checks.

## Authorized small-VM memory maintenance

`cd/prepare-vm.sh` is a separate manual root operation, never an artifact hook or
timer step. It refuses any hostname other than `dao-demo-fe-01`, so it must not
change the physical OpenStack host's swap. Run only with explicit operator
authorization and after the current apt maintenance units are inactive:

```sh
sudo bash "$REPO/deploy/frontend/cd/prepare-vm.sh"
```

It takes the deployment lock, temporarily stops only the apt timers, checks that
no apt maintenance service is running, and restores timers even on failure.
Before creating `/swapfile`, it requires at least **2 GiB free inside the VM**.
The file is exactly 512 MiB, root-owned `0600`; existing unknown files are never
reformatted. It validates the replacement fstab before atomic installation,
enables that swap, and persists `vm.swappiness=20`. A backup of fstab and the
original effective apt unit definitions is kept under
`/var/backups/dao-frontend-cd/memory.*`.

Daily package metadata refresh runs at **02:47 UTC**, daily security upgrades at
**03:07 UTC**. Both remain enabled with missed-run catch-up. Their existing
Ubuntu entrypoints are wrapped in `flock --exclusive /opt/dao-frontend/.lock`,
the same lock used by the agent: updates wait for a deployment; deployment fails
closed while an update owns the lock. Scheduling alone would not prevent a long
upgrade from overlapping the 15-minute CD timer. Manual package maintenance must
use that same lock too. This does not disable unattended security updates or kill
apt/dpkg processes.

After maintenance inspect `free -m`, `swapon --show`, `df -B1 /`,
`cat /proc/pressure/memory`, `systemctl list-timers apt-daily*`, and kernel OOM
logs before retrying deployment. A swapfile is overflow capacity, not evidence
that parallel package upgrades/builds are safe on a 512 MiB VM. No production
build belongs on this VM. Reboot is a separate operator-authorized action, not
an automatic agent recovery strategy.
