# Public installation preparation — not a cutover

**Current preparation update:** the later “Isolated inactive preparation” section is the operative candidate plan. It records the newly authorized public-only Node copy and supersedes the initial current-path template/location; no descriptor/helper worktree or activation has yet been created.

## Disposition and scope

**INSTALLATION_HOLD; actual operational state UNKNOWN_NOT_READ.** Read-only observations on 2026-12-08, including metadata observation at `2026-12-08T09:21:51.524252+00:00`, as OS uid/gid1000 (`ptdung`, account home `/home/ptdung`). No descriptor, installation, active permission, operating state, authority or campaign was created or changed. No production launcher mode, RPC, wallet, backup, keystore, password, private signer file, journal, claim, attempt, seal or history content was opened. Only the explicitly documented public handoff/setup files, public candidate and installation code were read; operational paths received `lstat` only. No tests/builds were run.

This report supplements, not edits or supersedes, the historical `pr88-readiness-preparation/BINDINGS.md`. That packet's V1 installation and hard-coded-wrapper statements describe its historical source. The currently inspected controller requires installation **V2**, the distinct V2/480 candidate and an externally selected exact helper SHA. It does not automatically select current HEAD. Prior technical approvals do not extend beyond their original `b90853f3` scope.

## Observed public bindings

- Fixed descriptor path: `/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.json`: **ENOENT**. Therefore no active installation/helper/Node binding can be established through this entrypoint. This is not evidence that another launcher/checkout never operated.
- Investigated development checkout: `/tmp/dao-pr88-fix`, branch `feat/sc10-funding-latency-20261206`, observed HEAD `0de97a06952441fd353451e5adb34d7b182b5039`. This is a development observation, not the final reviewed/installed helper selection. Integration edits and the final commit are owned by the parent; cleanliness was not asserted.
- Deployment checkout: `/home/ptdung/dao-sc10-deploy-e17ef61`, observed detached HEAD `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.
- Existing documented Node: `/home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node`; direct `--version` returned `v24.15.0`; SHA256 `d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c`.
- Public root: `/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z`.
- Case `sc10-new-20261205t083534z`; campaign `sc10-new-20261205t083534z-funding-222`; FUNDING2/2/2 retains boundaries0→2→4→6. No replacement campaign is proposed.

The public manifest `operational-decisions-20261205T174920Z/funding-offline-handoff.json` has SHA256 `70180267592a301d253cd349ef8739f8c2bb2d6749cc9185bf047b8b6fb3c5a6`. Its five original hashes all match the actual files in `funding-222-public-setup-20261206`:

| File | Actual SHA256, also matching manifest |
|---|---|
| accounts.json | `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac` |
| case-profile.json | `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d` |
| basis-report.json | `a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e` |
| artifact-provenance.json | `db0807805ee4746bf040c55cc114788201f77937d7227b28b23b4d285b8bc773` |
| simulation-manifest.json | `40371e32af1b2f1da962ae54dd4ef8ad1d2afded39ba9f5cf7ffc53fd613fee5` |

The setup profile remains V1/300. The separate checked-in `docs/evidence/pr88-readiness-preparation/profile-candidate.json` hashes to `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`. A parsed recursive comparison against the actual public setup profile found exactly two differences: `format` V1→V2 and `policy.ttlSeconds`300→480; all other values match. Keeping the old setup bytes is deliberate: the current public helper checks their original hashes, then explicitly passes the separate candidate to the CLI. Replacing the setup profile in place would break that public handoff contract.

The old manifest's `helper.head=ba411afc834f6528a5e927bce3c278b6ef758ea1`, `candidateWorkspace=/tmp/dao-sc10-new-case-adapter-20261205` and `operatingCheckout=UNCHANGED_DO_NOT_USE_OLD_E844_WITH_THIS_MAP` are historical public fields, **not an active installation descriptor**. Neither historical string selects a present execution helper.

## Metadata blockers — do not chmod existing paths

All listed existing objects were nonsymlinks with uid/gid1000 unless noted. Device2054.

| Object | Mode | Inode / links | Consequence |
|---|---:|---|---|
| `/home` |0755, root-owned|1835009 /3|Trusted ancestor metadata observed |
| `/home/ptdung` |0750|1835010 /50|Not group/world writable |
| Development checkout `/tmp/dao-pr88-fix` |0775|2248286 /18|Controller `canonical_path(root)` rejects group write |
| Deployment checkout `/home/ptdung/dao-sc10-deploy-e17ef61` |0775|1860213 /18|Record as source-path metadata risk; no claim of full source validation |
| Public root |0700|1859764 /7|Eligible observed parent metadata for a future public descriptor |
| Old public manifest directory |0700|1869431 /3|Manifest file0600, inode1873143, one link |
| Public setup directory |0700|1873153 /5|Five public input files0600, one link each |
| Documented Node executable |0775|2007494 /2|Both writable mode and link-count contract fail |

Every inspected Node ancestor from `/home/ptdung/.npm` through `.../node/bin` is0775. Thus its path fails `canonical_path` before its correct version/hash can help. The executable also independently violates `st_nlink == 1`; an extra hard link is not repaired by changing a descriptor hash. No active files or ancestors were chmodded, copied, relinked or installed. A final helper commit alone cannot fix these metadata blockers. Any distinct eligible existing helper/Node path must be independently supplied/approved and observed; this report does not invent one or declare a copy trusted.

The installation validator requires: exact external14-field V2 schema; owner-held regular descriptor outside the helper checkout; canonical absolute nonsymlink paths owned by uid0/current uid with no group/world write (root-owned sticky directory exception); descriptor single-link public-file metadata; exact reviewed clean HEAD including no untracked files; tracked required launcher/controller/public/core/timing/candidate/CLI/engine files; trusted single-link executable with no setuid/setgid; exact executable hash and Node version. Descriptor root must equal the root derived from the controller being invoked. The JS launcher additionally requires `process.execPath` equal the descriptor executable, not merely equal bytes/version.

## Operational metadata limits

`lstat` observed:

- `/home/ptdung/.local`:0700, inode1835014; `.local/state`:0700, inode1835017; `.local/share`:0700, inode1835015.
- `/home/ptdung/.local/state/dao-budget-simulator`:ENOENT; therefore the documented `sc10-case-attempts` root also returns ENOENT.
- Public `funding-222-human-runs`:ENOENT.
- Documented private signer **directory path only**, `/home/ptdung/.local/share/dao-sc10-funding-222-signers`:ENOENT. No listing/content/access to any signer file was attempted. This says nothing about wallets or private material elsewhere.

Absence at these paths/time is **not** first-use/no-attempt proof. This audit cannot attest no earlier/removed/restored state, no alternate historical run, no prior grant, no signing capability or no transaction. No actual fence, descriptor, claim, attempt, journal, seal or predecessor content was read or reconstructed. Inode identities of absent operational objects cannot be reported. Current operational disposition remains **UNKNOWN/HOLD**, not an empty-state authorization.

For a separately authorized FUNDING examiner only, the fixed root's documented derived names using the actual public case/deployer/chain are:

- Case fence: `c8d0b7ff178b9bf223c98981c5bf7f0399d53911c0459c487fd7f591261c6ccd.attempt.json`.
- Actor fence: `37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.actor-attempt.json`.
- Actor-indexed campaign directory: `37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.funding-continuation`.

These are calculated names, not findings about private contents. Existing/missing/unsealed/UNKNOWN or binding-conflicting retained history remains HOLD; installation does not migrate or adopt it. BOOTSTRAP inspection/authority/schedule is outside this funding scope.

## Intended inactive descriptor template — not created

Exact intended inactive location, observed absent:

`/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.pr88-ttl480.candidate.json`

The following is a **non-validating template**, not descriptor bytes approved for installation. Replace `FINAL_REVIEWED_40_HEX_HELPER_SHA` only after the final helper commit and independent review. Its current real `root` and `nodeExecutable` intentionally expose the unresolved metadata blockers; those paths must not be passed off as eligible. If an independently approved existing eligible installation is selected later, use its actual controller-derived root and exact approved executable path/hash, and record that separate decision. No guessed alternate path or synthetic executable is supplied here.

```json
{
  "accountsSha256": "9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac",
  "basisSha256": "a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e",
  "campaignId": "sc10-new-20261205t083534z-funding-222",
  "caseId": "sc10-new-20261205t083534z",
  "deploymentSource": "e17ef61a8a51518005c38b0808cdc06fe7a68bbf",
  "format": "sc10-funding-222-approved-installation-v2",
  "helperSha": "FINAL_REVIEWED_40_HEX_HELPER_SHA",
  "nodeExecutable": "/home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node",
  "nodeSha256": "d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c",
  "nodeVersion": "v24.15.0",
  "profileSha256": "71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a",
  "publicRoot": "/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z",
  "root": "/tmp/dao-pr88-fix",
  "sourceRoot": "/home/ptdung/dao-sc10-deploy-e17ef61"
}
```

Use UTF-8, sorted keys, two-space indentation and one trailing newline (`encoded` in the controller) for determinate parent-produced bytes/hash. JSON key order is not itself a validator requirement. Candidate creation, when separately authorized, must use exclusive creation, owner0600, one link and directory fsync; do not overwrite any existing file. No descriptor was created during this audit.

## Parent validation and conditional cutover/rollback commands

These commands are **preparation only, not executed or authorization**. They do not remedy current path metadata, select the final SHA, authorize first use or authorize spending. Before any cutover, resolve all blockers above under separate approval, produce and review exact inactive descriptor bytes against the final clean helper, establish the applicable actual-state disposition without resetting anything, and quiesce launcher invocations. If any observed active/inactive path changed, STOP and re-examine its public metadata/binding; never overwrite it. Do not call `human`, `authority`, `reconcile` or any signer/execute mode as installation validation.

Validate the inactive file using the real validator/real subprocess runner, importing only the controller (no production mode dispatch). The explicit descriptor argument below is an **in-process read-only validator call**, not a production override or mock:

```sh
/usr/bin/python3 -I -B - <<'PY'
import json, runpy
ns = runpy.run_path('/tmp/dao-pr88-fix/handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')
path = '/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.pr88-ttl480.candidate.json'
print(json.dumps(ns['approved_installation'](descriptor_path=path), sort_keys=True))
PY
```

Use the selected actual controller path if a different installation is independently approved. With the current paths this must HOLD, not be patched to ignore modes/link count. Parent may also run the isolated installation fixtures after integration: `python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py`. No installation validator or fixture was run by this audit.

For the **observed absent-active baseline only**, after all independent preconditions are satisfied, publish by a non-overwriting same-directory rename and validate the fixed production descriptor path. Do not use `ln` (descriptor requires one link), symlinks or replacement copies:

```sh
set -eu
public=/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z
inactive="$public/funding-222-approved-installation.pr88-ttl480.candidate.json"
active="$public/funding-222-approved-installation.json"
test -f "$inactive" && test ! -L "$inactive"
test ! -e "$active" && test ! -L "$active"
/usr/bin/mv -T --no-clobber -- "$inactive" "$active"
test ! -e "$inactive" && test -f "$active" && test ! -L "$active"
/usr/bin/python3 -I -B -c 'import os; p="/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z"; f=os.open(p,os.O_RDONLY|os.O_DIRECTORY); os.fsync(f); os.close(f)'
/usr/bin/python3 -I -B /tmp/dao-pr88-fix/handoff/sc10-funding-222/dao-sc10-funding-222-controller.py installation
```

The `installation` branch only validates public descriptor/HEAD/clean tree/Node; it does not import the runtime helper, reconcile state or create authority. No cutover is currently ready. If a descriptor appears before this future procedure, the absent-baseline procedure is invalid; separately preserve/review that descriptor instead of replacing it.

Rollback for this same absent baseline, **only while quiesced and after verifying the active descriptor still has the exact newly approved bytes/inode**: retain it under the inactive filename by the reverse non-overwriting rename, restoring active-path absence. This preserves public descriptor evidence, not an old running installation:

```sh
set -eu
public=/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z
inactive="$public/funding-222-approved-installation.pr88-ttl480.candidate.json"
active="$public/funding-222-approved-installation.json"
test -f "$active" && test ! -L "$active"
test ! -e "$inactive" && test ! -L "$inactive"
/usr/bin/mv -T --no-clobber -- "$active" "$inactive"
test ! -e "$active" && test -f "$inactive" && test ! -L "$inactive"
/usr/bin/python3 -I -B -c 'import os; p="/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z"; f=os.open(p,os.O_RDONLY|os.O_DIRECTORY); os.fsync(f); os.close(f)'
```

No prior descriptor was found; do not fabricate a rollback descriptor or use an old helper/profile to reinterpret newly retained history. If any operational attempt occurs, removing a public pin neither undoes it nor authorizes retry: preserve every operational byte/inode/identity and HOLD. No campaign, case, actor, authority, journal, fence, deployment checkout, branch or installed executable is changed by these preparation commands themselves unless a separately authorized operator actually executes the explicitly conditional descriptor rename.

## Isolated inactive preparation — authorized refinement

The parent subsequently authorized a **new isolated public-only preparation directory**, a byte-identical standalone Node copy, and (only after the final reviewed helper SHA is supplied) an inactive detached helper worktree and candidate descriptor. This does not authorize activation, changing shared permissions, provisioning private material or operating-state inspection. The initial template above documents why the existing paths cannot pass unchanged; it is not the preferred future candidate.

### Existing preparation objects actually created

- Base: `/tmp/dao-pr88-installation-preparation-20261208-uid1000`, created exclusively as uid/gid1000, mode0700, device2054, inode2360461.
- Node copy: `/tmp/dao-pr88-installation-preparation-20261208-uid1000/node-v24.15.0`, new regular nonsymlink file, mode0700, uid/gid1000, device2054, inode2360462, **nlink1**, size122889056.
- The copy was streamed from the known public Node executable into an exclusively created destination. Copied bytes SHA256 exactly `d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c`; file and new directory were fsynced. No original executable, hard link, shared mode or active path changed. No package installation occurred.
- Ancestors `/` root0755 and `/tmp` root1777 satisfy the controller's root-owned sticky-directory exception. The new base0700 removes the former Node path's writable-ancestor issue; the standalone copy removes its two-link issue.
- Proposed helper `/tmp/dao-pr88-installation-preparation-20261208-uid1000/helper` and descriptor `/tmp/dao-pr88-installation-preparation-20261208-uid1000/approved-installation.candidate.json` are absent. **Neither is created before the parent supplies the final helper SHA.**

### Exact next steps once final SHA is available

The source/evidence report is intentionally frozen before the parent's single final source/evidence commit. Its measured source remains `0de97a06952441fd353451e5adb34d7b182b5039`. After that commit, the final helper SHA belongs in the external inactive descriptor and the validator result belongs in a separate **outside-Git** addendum; do not make another commit merely to update a descriptor pin or this report.

This is an inactive preparation plan, not an assertion that validation already passed. No final SHA is inferred from current HEAD. With the parent-supplied reviewed40-hex `FINAL_REVIEWED_HELPER_SHA`, create the worktree with a restrictive umask, without a branch:

```sh
set -eu
umask 077
base=/tmp/dao-pr88-installation-preparation-20261208-uid1000
test ! -e "$base/helper" && test ! -L "$base/helper"
/usr/bin/git -c core.fsmonitor=false -c core.hooksPath=/dev/null \
  -C /tmp/dao-pr88-fix worktree add --detach \
  "$base/helper" "$FINAL_REVIEWED_HELPER_SHA"
```

Observe the new worktree's canonical ancestor/owner/mode metadata and clean detached exact HEAD. Keep output/evidence outside the helper so it stays clean. Create the inactive descriptor exclusively0600 outside that worktree, using the exact14-field template already given, with **only** these three fields changed:

```json
{
  "helperSha": "FINAL_REVIEWED_40_HEX_HELPER_SHA",
  "nodeExecutable": "/tmp/dao-pr88-installation-preparation-20261208-uid1000/node-v24.15.0",
  "root": "/tmp/dao-pr88-installation-preparation-20261208-uid1000/helper"
}
```

This three-field fragment is a delta, **not a complete descriptor**. Keep the original actual `publicRoot`, `sourceRoot`, source/case/campaign/map/basis/candidate digests, V2 format and Node version/hash unchanged. File bytes should use the controller's `encoded` serialization and be hashed after creation. Do not place the descriptor in the helper or active public root.

The precise real inactive validator invocation is:

```sh
/usr/bin/python3 -I -B - <<'PY'
import json, runpy
ns = runpy.run_path('/tmp/dao-pr88-installation-preparation-20261208-uid1000/helper/handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')
path = '/tmp/dao-pr88-installation-preparation-20261208-uid1000/approved-installation.candidate.json'
print(json.dumps(ns['approved_installation'](descriptor_path=path), sort_keys=True))
PY
```

This uses real Git/hash/Node subprocess checks and the controller-derived new root; it imports no runtime helper and never dispatches a production launcher mode. It is not a synthetic fixture or a production descriptor override. A successful result can attest **only** inactive descriptor validation, not active installation, full public setup validation, first use, timing, spending authority or readiness.

### Remaining source, dependency and trust boundaries

- Actual public setup parents/files already observed0700/0600 and manifest hashes match. The old setup profile remains V1/300 intentionally; current CLI arguments must select the exact separate candidate.
- `sourceRoot` is a fixed actual field and stays `/home/ptdung/dao-sc10-deploy-e17ef61`. Its0775 mode is a documented trust concern, but **not an automatic CLI rejection**: inspected `verifySource` checks canonical realpath, exacte17 HEAD, no tracked diff, equality of the ten reviewed source helper modules and loaded artifact provenance; it does not call `canonicalParent` for that source root. None of these full source/artifact comparisons was run by this audit. Do not claim the source is independently clean/verified merely from its HEAD.
- The installation validator does not import application dependencies. The original development checkout's public `node_modules/ethers/package.json` reports6.17.0 and is0600; its `node_modules` and `ethers` directory metadata are0700. A fresh Git worktree does **not** receive ignored `node_modules` automatically. Thus an inactive descriptor can pass while an offline `prepare`/public `check` still fails to import dependencies. No dependency tree was installed, copied, symlinked or asserted complete by this audit. Parent must separately review any approved existing dependency provisioning if full offline public setup validation is wanted; never report a descriptor-only PASS as that result.
- A detached worktree shares Git administration with the original repository. Original `/tmp/dao-pr88-fix/.git` is0775. The current installation validator checks new root metadata and exact HEAD/clean status, but does not canonical-check the common Git directory. Passing that validator would therefore **not** establish isolated Git-administration immutability or remove this shared trust assumption. No original Git-directory modes were changed.
- Active descriptor remains absent. The new inactive descriptor's root must remain the isolated helper, not be silently rewritten back to the ineligible development checkout. If a separately authorized future activation is desired, revalidate exact candidate bytes/metadata/head and the active absent baseline, then use the non-overwriting move procedure above with `inactive` set to this new exact isolated descriptor path and the installed controller path set to the isolated helper. Source and destination must remain on the same observed device for inode-preserving rename; recheck before that future action. Rollback retains the descriptor by moving it back to this isolated inactive path; it never removes or rolls back operating evidence.

Any future cutover **and any proposed rollback** require independent review and specific owner approval of that exact public binding action, plus a separately authorized actual FUNDING-stage state classification. Metadata absence alone does not satisfy that classification. If any retained attempt, signed identity, pending/UNKNOWN result or history exists or becomes uncertain, disposition is HOLD: no automatic rollback/rebinding, old-profile fallback, fence reset, history rewrite or campaign replacement. The public rename recipes above are conditional absent-baseline mechanics only, not permission to run them in that state. Preserve all histories and identities.

**Precommit report boundary:** the authorized isolated public Node copy is prepared; no active installation or operational state changed. The parent will supply the final helper SHA after its single source/evidence commit; the remaining authorized work is real inactive worktree/descriptor validation with results retained outside Git, not another edit to this report. Operational state stays UNKNOWN/HOLD regardless of that later validation result.

### Planned real offline public setup validation

The parent additionally authorized a public-only copy of the already locked development `node_modules` into the NEW inactive helper worktree, after real inactive installation validation passes. No npm/global/network/package lifecycle script, dependency symlink back to shared paths, active/shared write or installation selection is allowed. Record lockfile identity/hash and a deterministic relative-path/content-hash inventory of the source and copied dependencies, preserving bytes while using new owned nonsymlink files/directories; preserve existing source files/modes. Any unexpected symlink, nonregular input, source drift or import-side secret/environment behavior stops this step, rather than following an unknown path.

The permitted inline offline harness may call exported `start(['check'], {approve: realCandidateValidator})` using the copied trusted Node, **without overriding `load` or any `common`/setup/RPC/engine dependency**. The real candidate validator must pass first. Inspected dispatch returns immediately after the real public `check`: that path checks helper HEAD, ethers6.17.0, original public handoff file hashes, exact candidate/account inputs, deployment-source/module/artifact provenance and bound timing policy. It does not call `readonlyTransport`, `createRpc`, `publicGate`, authority creation, reconcile, signer loading, engine execution or measurement. CLI/source loaders read only public source/config/lock/artifact files and Git metadata. Private-reading functions are definitions, not invoked by `check`; the imported journal module only derives its fixed ledger path from OS user information at initialization. CLI entrypoint guards are false for an inline module harness.

Before executing this optional validation, finish inspecting the imported module initialization graph and copied locked dependency metadata for side effects. A real offline-check failure remains an exact reported blocker; do not introduce fake inputs, mocks, alternate profiles/source, relaxed checks or production descriptor overrides to force success. Actual postcommit dependency-copy inventory, real validator output and real offline-check outcome belong only in the outside-Git final addendum. Descriptor validity and public setup validity still establish neither first use, timing acceptance, spending authority nor permission to activate.

### Refined cross-directory publication durability — conditional only

The refined inactive descriptor lives in the isolated staging base, **not** in PUBLIC. Consequently both a future publication and its separately approved withdrawal must fsync **both source and destination directories** after an inode-preserving rename. The earlier single-directory recipes apply only to their original same-directory example and are insufficient for this refined path.

Only after independent review, specific approval, fresh approved actual FUNDING-state classification, quiescence and canonical metadata checks, use the actual externally recorded final descriptor SHA256/device/inode from the final inactive validation addendum. Do not guess those values. Any retained/signed/pending/UNKNOWN or uncertain work means HOLD rather than executing either direction. Recheck exact helper/Node bindings separately; neither direction grants authority. The following Linux-only non-overwrite recipe is **not executed here**:

```sh
# Set these three values only from independently reviewed final candidate evidence.
# APPROVED_DESCRIPTOR_SHA256, APPROVED_DESCRIPTOR_DEVICE, APPROVED_DESCRIPTOR_INODE
# direction=publish for separately approved cutover.
# direction=withdraw only for separately approved absent-baseline public-pin rollback.
/usr/bin/python3 -I -B - "$direction" "$APPROVED_DESCRIPTOR_SHA256" \
  "$APPROVED_DESCRIPTOR_DEVICE" "$APPROVED_DESCRIPTOR_INODE" <<'PY'
import ctypes, hashlib, os, stat, sys
direction, expected_hash, device, inode = sys.argv[1:]
assert direction in ('publish', 'withdraw')
assert len(expected_hash) == 64 and all(c in '0123456789abcdef' for c in expected_hash)
stage = '/tmp/dao-pr88-installation-preparation-20261208-uid1000'
public = '/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z'
source, destination = ((stage, public) if direction == 'publish' else (public, stage))
source_name, destination_name = (('approved-installation.candidate.json', 'funding-222-approved-installation.json')
    if direction == 'publish' else ('funding-222-approved-installation.json', 'approved-installation.candidate.json'))
flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
sfd, dfd = os.open(source, flags), os.open(destination, flags)
try:
    for fd in (sfd, dfd):
        info = os.fstat(fd)
        assert info.st_uid == os.getuid() and stat.S_IMODE(info.st_mode) == 0o700
        assert info.st_dev == int(device)
    fd = os.open(source_name, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC, dir_fd=sfd)
    try:
        info = os.fstat(fd)
        assert stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
        assert stat.S_IMODE(info.st_mode) == 0o600 and info.st_nlink == 1
        assert (info.st_dev, info.st_ino) == (int(device), int(inode))
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            assert hashlib.file_digest(stream, 'sha256').hexdigest() == expected_hash
        path_info = os.stat(source_name, dir_fd=sfd, follow_symlinks=False)
        assert (path_info.st_dev, path_info.st_ino) == (info.st_dev, info.st_ino)
        # Linux RENAME_NOREPLACE=1; failure preserves both names without overwrite.
        rename = ctypes.CDLL(None, use_errno=True).renameat2
        rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
        rename.restype = ctypes.c_int
        if rename(sfd, os.fsencode(source_name), dfd, os.fsencode(destination_name), 1) != 0:
            error = ctypes.get_errno()
            raise OSError(error, os.strerror(error))
        os.fsync(sfd)
        os.fsync(dfd)
        installed = os.stat(destination_name, dir_fd=dfd, follow_symlinks=False)
        assert (installed.st_dev, installed.st_ino) == (info.st_dev, info.st_ino)
        assert installed.st_nlink == 1
    finally:
        os.close(fd)
finally:
    os.close(sfd)
    os.close(dfd)
PY
```

If rename succeeds but a durability/validation check fails, preserve both public names/metadata/evidence and HOLD; do not auto-run the reverse direction. After a separately approved publication, validate only the fixed descriptor with the isolated controller's `installation` mode; do not call `prepare`, `human`, reconcile or any RPC/authority/engine mode. A withdrawal restores only active-descriptor absence and retains its exact bytes/inode in staging; it never rebinds, deletes or rolls back actual histories.
