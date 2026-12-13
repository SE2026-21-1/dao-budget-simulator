# OpenStack frontend preview pull CD

This deployment is **frontend-only, preview-only**. The sole ingress hostname is
`fe-preview.dao-budget-simulator.xyz`. It does not move the main/apex site from
Netlify, change DNS or tunnel credentials/configuration, alter existing `ci.yml`,
relax the backend trusted-workflow guard, start API/indexer/PostgreSQL, invoke
Docker/Node on the VM, or perform blockchain operations. Blockchain/gas spending
budget for this deployment is **zero**. CI success is not peer approval, Sepolia
acceptance, wallet E2E evidence, or production release approval.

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
  The agent replaces the comment-only runtime placeholder with deterministic
  fixture configuration and adds public `release.json` identity metadata plus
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
and names the preview host plus `localhost`. The existing distro wildcard/default
site and its symlink are not modified. Explicit loopback listeners select the
preview for the existing local tunnel, without publishing a wildcard frontend
listener. Verify the tunnel hostname before enrollment: this file does not create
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
| `runtime_mode` | Exactly `fixture-preview`; no live/Sepolia mode is implemented or implicitly enabled. |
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

## Why fixture preview works with the existing artifact

The reviewed runtime chain is `frontend/index.html` (external
`/runtime-config.js` before the bundle) → `frontend/src/chain/config.ts`
(`globalThis.__DAO_PUBLIC_CONFIG__ ?? import.meta.env`) → API/deployment selectors.
The existing frontend CI runs the ordinary production build; it does **not** set
`VITE_CONTAINER_RUNTIME=1`. Nevertheless the runtime global takes precedence even
without that flag. The pull agent emits exactly:

```js
globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze({"VITE_DATA_SOURCE":"fixture"});
```

Explicit fixture mode empties the API base and prevents a wallet deployment;
fixtures are already bundled from `fixtures/api`. The existing app banner says
**“Dữ liệu mô phỏng”** and **“Giao dịch với dữ liệu mô phỏng bị khóa.”** (the
API-docs route instead displays its existing read-only documentation notice).
No source/CI change or invented preview banner is necessary. This is synthetic
read-only UI data, not an operational backend, real Sepolia data or chain receipts.
A wallet control remaining visible does not authorize signing; deployment-backed
write paths are unavailable in fixture mode.

`frontend/public/runtime-config.js` is only a local-development placeholder and
is replaced by the agent before promotion. Because the ordinary CI build lacks
the container runtime flag, a missing runtime script is **not** guaranteed to
throw in the bundle; the pull agent's validation and smoke checks must reject a
missing/incorrect runtime file. Do not claim the container's fail-closed behavior
for this artifact. `deploy/Dockerfile.frontend` does set that flag, and
`scripts/cd/container-frontend.mjs` requires live data, forces the live runtime,
and implements `/backend` proxying. That separate Node/container path is not this
stdlib/static preview and cannot be repurposed as a fixture server unchanged.

### Public runtime schema

Values in `__DAO_PUBLIC_CONFIG__` are strings. Runtime replaces, rather than
merges with, Vite's build-time environment. The only emitted preview field is
`VITE_DATA_SOURCE="fixture"`; every live-only field below is deliberately absent.

| Field | Consumer and live requirement |
| --- | --- |
| `VITE_CONTAINER_RUNTIME` | Build-time flag only: `"1"` requires the global to exist before `config.ts` executes. Adding it to the runtime object does not change the compiled guard. |
| `VITE_DATA_SOURCE` | `"fixture"` forces an empty API base and read-only synthetic data. Live must use an explicitly reviewed non-fixture configuration; no implicit Anvil fallback. |
| `VITE_API_BASE_URL` | Trimmed base URL, trailing slash removed; no `/api` suffix. Future direct API: `https://api.dao-budget-simulator.xyz` only after readiness/CORS approval; reviewed proxy alternative: `/backend`. |
| `VITE_CHAIN_ID` | Positive safe integer string for API scope; Sepolia must be `"11155111"`. |
| `VITE_CHAIN_NAME` | Public chain label; falls back to `Chain <id>` when absent. Use `Sepolia` only for that verified deployment. |
| `VITE_DEPLOYMENT_ID` | Exact nonempty backend registration name from the approved manifest, not a fabricated ID or internal SQL row ID. |
| `VITE_RPC_URL` | Trimmed public browser RPC URL; required to enable the wallet deployment. Never include a private RPC credential or URL query token. |
| `VITE_EXPLORER_URL` | Public explorer base; trailing slash removed; transaction URLs append `/tx/<encoded hash>`. Sepolia candidate: `https://sepolia.etherscan.io`. |
| `VITE_GOVERNOR_ADDRESS` | Verified nonzero Viem-valid Governor address from the same manifest. |
| `VITE_TIMELOCK_ADDRESS` | Verified nonzero Viem-valid Timelock address from the same manifest. |
| `VITE_TREASURY_ADDRESS` | Verified nonzero Viem-valid Treasury address from the same manifest. |
| `VITE_GOV_TOKEN_ADDRESS` | Verified nonzero Viem-valid GOV address from the same manifest. |
| `VITE_BUD_TOKEN_ADDRESS` | Verified nonzero Viem-valid BUD address from the same manifest. |

API reads require API base + valid chain ID + deployment ID. Wallet deployment
additionally requires RPC + all five valid nonzero addresses. These are existing
consumer requirements, not a claim that the preview agent accepts live inputs;
its byte-exact fixture runtime intentionally prevents such activation.

## Future Sepolia gate: not enabled here

Live preview requires a new reviewed policy/runtime implementation, not editing
`VITE_DATA_SOURCE` on the VM. First approve one deployment manifest and its exact
source SHA and SHA-256, chain ID **11155111**, registered deployment ID, deployment
block/ABI identity, Governor, Timelock, Treasury, GOV and BUD addresses, public
RPC/explorer/API URLs, and owner/readiness evidence. All public fields must refer
to the same approved deployment. No credentials/private RPC query tokens belong
in browser configuration. Complete RPC plus all five contract addresses can enable
existing wallet transactions; a read-only preview must deliberately omit those
transaction-enabling fields. Never infer broadcast or gas-budget authorization
from a frontend deployment. Any wallet test needs its own explicit approval and
numeric gas/fee/custody budget; none is granted here.

Live mode also needs reviewed mandatory-runtime build handling: an absent
runtime script must not silently select build-time defaults. The ordinary CI
artifact's missing container flag cannot be relabeled as this protection.

Evaluate API routing before implementing live mode:

* A direct `https://<approved-api-origin>` base needs a live trusted API, exact
  browser-origin CORS on that API, correct TLS, matching chain/deployment scope,
  availability/snapshot behavior and a reviewed endpoint-origin/CSP inventory.
  The API base excludes the `/api` suffix. An unreachable API is not grounds to
  fall back silently to fixture data.
* A same-origin `/backend` base needs an explicit Nginx rewrite from
  `/backend/api/...` to the approved upstream `/api/...`, preserving query scope,
  bounded timeouts and API error/status semantics. It reduces CORS needs but adds
  a server-side upstream/security boundary; do not proxy arbitrary URLs or trust
  unreviewed forwarded headers. The shipped static config intentionally returns
  404 instead. Neither option authorizes starting a backend.

The current direct API endpoint has returned HTTP 530; that is not accepted
live readiness, and fixture preview cannot establish API CORS correctness.

Only after manifest, API readiness, security review and separate release/budget
gates pass should a live-mode change be proposed. Existing technical approvals
and CI success do not by themselves satisfy those gates.

## Installation and first enrollment

Run only on the authorized frontend preview VM, using a reviewed checkout and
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
sudo install -o root -g root -m 0640 "$REPO/deploy/frontend/cd/policy.example.json" /etc/dao-frontend-cd/policy.json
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
rollback, resource budget and preview-only ingress may an operator intentionally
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
inspection, local and preview-host smoke, HTML/runtime cache and missing-asset
checks, explicit fixture banner/no transaction enablement, first-install and
application rollback evidence, token removal/rotation, and disabled timer unless
explicit enrollment was approved. Preserve logs with secrets redacted; never
print tokens, signed artifact-storage URLs or complete environment files.

## Scoped verification commands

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
