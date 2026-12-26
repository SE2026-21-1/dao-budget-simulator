# Durable inactive installation preparation

**PREPARED, NOT ACCEPTED, NOT INSTALLED; actual stage UNKNOWN/HOLD.** This is a separate remaining-path candidate, not an extension of earlier technical approvals. No active descriptor, source/shared permissions, private state, wallet, authority, RPC, signing, sending, reconciliation or cutover was changed or accessed. No tests/builds/package installation/network fetch ran in this preparation. Local Git object transfer is not a network fetch.

## Actual durable objects

Prepared as uid/gid1000 on 2026-12-08, after checking existing ancestor ownership/modes and applicable `AGENTS.md` locations:

`BASE=/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000`

The preparation parent and exclusive new BASE are owned0700, nonsymlink directories on device2054. Existing `/home` root0755, `/home/ptdung`1000:0750, `.local` and `.local/share`1000:0700 were not modified. BASE inode2360489; parent inode2360474. Existing objects were never chmodded/taken over.

| Object beneath BASE | Actual preparation |
|---|---|
| `node-v24.15.0` | Standalone copied executable, owned0700, nlink1, inode2360490; same117.2MiB public bytes as the previously verified Node |
| `owned-dependencies` | Owned0700 tree;3366 entries,3089 standalone regular files,272 directories,5 relative internal symlinks; no external links or install/lifecycle commands |
| `source-e17ef61` | Owned0700 detached local deployment clone at `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, with five pinned recursive submodule clones and five unchanged public compiler artifacts |
| `helper` | Reserved final location; **not created before parent supplies final helper SHA** |
| `approved-installation.candidate.json` | Reserved inactive descriptor outside helper; **not created before final SHA and installation-v3 implementation** |

Node SHA256: `d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c`. It was copied from the earlier standalone preparation, not relinked from the writable npm path; file and directories were fsynced. The original executable/shared locations were untouched.

Dependencies were byte/hash-compared before/after copying from `/tmp/dao-pr88-installation-preparation-20261208-uid1000/helper/node_modules`. New regular files are0600 or0700 for executables, nlink1; relative symlink targets resolve strictly inside the copied tree. Root lock SHA256 `d94981e7893c37325fc636eef749fad984bf163f24d38b6c776644af4af90c68`; installed lock `89dd13b1c8bd76effb72f0f1cccaeecdaeb153b46bb255ea95a62cb865330cc1`. All48 installed package version/resolved/integrity records match the75-entry root lock (which also describes absent optional packages); installed package versions match. Final helper lock bytes must still match before moving this owned tree to `helper/node_modules` and fsyncing both affected directories.

Source and all submodule clones were made by local `git init`, exact-commit local `fetch --depth=1 --no-tags`, and detached checkout, without creating branch refs, copying working-tree untracked files, hardlinks, alternates, remotes, Git gitfiles or shared common directories. Every `.git` is a private directory within its own clone. All copied regular source/Git files have one link; metadata is current-user-owned with no group/world write. These are content-pinned, owner-controlled copies, **not kernel-immutable storage**: trusted-owner mutation remains possible and requires revalidation, not an immutability claim.

The five artifacts under `source-e17ef61/out/{GovernanceToken,BudgetToken,Treasury,TimelockController,BudgetGovernor}.sol/` were copied only from the documented public deployment source and matched every artifact SHA256 in the unchanged public `artifact-provenance.json`. No artifacts were rebuilt. Source/submodule HEADs and tracked differences were checked during preparation; the final real offline check must independently retain the existing ten-module equality and complete compiler/source/artifact-provenance validation. The clone does not copy arbitrary ignored/untracked source contents.

Outside-Git preparation evidence already exists in BASE: `preparation-metadata.json`, `boundary-metadata.json`, `dependency-content-inventory.json`, `dependency-lock-binding.json`, `source-preparation.json`. The dependency inventory hash uses this preparation's explicit executable-bit/content representation; it is not the differently serialized older inventory hash.

## Required explicit installation-v3 cutover of the schema

The inspected installation-v2 controller hard-binds `sourceRoot=/home/ptdung/dao-sc10-deploy-e17ef61`, whose root is0775 and whose Git administration is shared with another checkout. The old validator did not independently reject that source metadata. Simply changing a V2 descriptor field would be a schema/binding violation, not a fix. The earlier `/tmp` worktree preparation also shares Git administration; do not reuse it as the durable installation.

The minimal new `sc10-funding-222-approved-installation-v3` keeps the exact14-field descriptor, all existing publicRoot/case/campaign/deploymentSource/map/profile/basis/Node bindings and helper checks, but explicitly binds the selected eligible sourceRoot instead of equating it to the old literal. Its intended actual value is:

`/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/source-e17ef61`

Require normalized absolute nonsymlink canonical paths; root/current-user ownership; no group/world write; exact deployment HEAD and clean tracked source; standalone canonical `.git` directories for helper and source, without gitfiles, alternates or shared common directories. Do not weaken or replace existing module/artifact/compiler-provenance validation. No source provenance/hash changes follow from selecting identical bytes at a different eligible path. Parent owns this validator adaptation and its tests; this report does not assert the uncommitted implementation passed. Git metadata checks establish the stated local bindings, not immutable historical ownership of every ancestor or proof of absent private state.

## Final-SHA boundary and permitted inactive checks

After the parent commits the source/evidence delta and explicitly supplies its final40-hex SHA, create `BASE/helper` as a standalone local detached clone of **that SHA only**, with owned nonsymlink Git administration and no branch/hardlink/alternate/shared-admin relationship. Do not infer the candidate from moving HEAD. Move the already owned dependencies inside only after verifying the final lock binding. Create the complete14-field V3 inactive descriptor exclusively0600/nlink1 using the real controller's encoding; bind `root=BASE/helper`, `sourceRoot=BASE/source-e17ef61`, `nodeExecutable=BASE/node-v24.15.0`, the externally supplied helper SHA and unchanged remaining bindings.

Run the real inactive `approved_installation(descriptor_path=BASE+'/approved-installation.candidate.json')` from that clone's controller, with its actual subprocess runner and controller-derived root. Then invoke the copied Node in a cleared public environment to import that clone's public module and call exported `start(['check'], {approve: realCandidateValidator})`. Only `approve` selects the real inactive descriptor: no overridden load/common/setup/source/RPC/engine functions, no fake inputs, no production environment override. The existing check branch returns after public setup/source/policy validation, before any RPC transport, authority or runtime action. Never invoke `prepare`, `human`, `authority`, `reconcile` or execution as validation.

Record real exits/stdout/stderr, exact SHA, descriptor bytes/hash/device/inode/mode/nlink, helper/source/Git/Node metadata and limitations in a **new outside-Git postcommit addendum in BASE**. A failure is a reported HOLD, not permission to relax checks. No subsequent source commit should chase its own descriptor pin. These checks establish neither review approval, measured timing bounds, owner acceptance, active installation nor spending authority. Remaining-path allowances remain review assumptions, with owner acceptance pending.

## Actual-stage classification: read-only, separately authorized

At `2026-12-08T12:59:38Z`, metadata-only `lstat` returned ENOENT for the active public descriptor, documented case-attempt root, HUMAN-run directory and private signer **directory path only**. No directory listing or private file contents were read. These observations neither identify hidden private state nor prove that none exists, or that no removed/restored/alternate historical run ever occurred. Current stage is **UNKNOWN/HOLD**, not first-use or FUNDING-prefix0 permission.

Before any independently approved publication/withdrawal, a separately authorized examiner must:

1. Quiesce all relevant launcher invocations and preserve existing path identities. Inventory only approved public metadata initially; obtain explicit scope before reading any retained operational content. Do not open wallets, keys, passwords or raw signed payloads to classify a stage.
2. Read-only validate retained case/actor fences, attempt/claim/seal continuity and public campaign evidence using the existing exact signed-identity/history/binding rules. Compare case, actor, chain, map, profile, helper/source, campaign and predecessor identities. Missing expected evidence, conflicting bindings, gaps, uncertainty or unsealed state is HOLD. Directory/descriptor absence alone never proves first use.
3. Determine factual canonical confirmed prefix from retained identities and K2/fresh public proofs **only under separately authorized read-only RPC scope**; this preparation grants no RPC access. Pending, signed-without-proven-outcome, partial-sign, historical HOLD or UNKNOWN remains HOLD; preserve the same identity. Do not refresh authority, infer an unsent row, resend, reset, adopt, migrate or create a replacement campaign.
4. Record whether the actual stage is FUNDING with a completely proven boundary0/2/4/6, a retained HOLD, BOOTSTRAP/out-of-scope, or UNKNOWN. Complete6 is not authority for another stage. Even a proven boundary supplies no grant or automatic successor. Without separately reviewed first-use/history evidence and any required fresh proof, stop at UNKNOWN/HOLD.

There is no reset/adopt/classification mutation utility in this preparation. Installation never reinterprets historical300-second authorities, historical V3 approvals, retained signing identity, accounting or F88 evidence.

## Conditional cross-directory publication and rollback — NOT EXECUTED

Only independent review plus specific owner approval of the exact public binding action, completed actual-stage classification and continued quiescence can authorize these mechanics. Retained/signed/pending/UNKNOWN or uncertain work means HOLD, including for rollback. No active path changes were made here.

Source is `BASE/approved-installation.candidate.json`; destination is `/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.json`. Both observed parent directories are owned0700 on device2054; **recheck**, do not assume this remains true. The present absent-active baseline is required; an appearing descriptor invalidates this procedure and must be preserved/reviewed instead of replaced.

Concrete publication procedure, for the separately approved operator:

1. Take the final addendum's independently approved descriptor SHA256/device/inode and both parent directory identities. Revalidate the exact helper HEAD/clean tree, source/Git bindings, Node bytes/version and real inactive descriptor. Traverse every ancestor with held `O_DIRECTORY|O_NOFOLLOW` descriptors, checking canonical ownership/write trust; hold staging and PUBLIC directory FDs and verify their approved identities/device and0700 modes. Abort on any drift.
2. Open the candidate relative to the held staging FD with `O_RDONLY|O_NOFOLLOW|O_NONBLOCK`; require owner0600 regular nlink1 and exact approved device/inode/hash. Fsync the file. Recheck its directory entry still identifies that FD, and that active destination is absent without following symlinks. This relies on quiescence of trusted-owner writers; FDs alone cannot make concurrent owner mutation impossible.
3. Use Linux `renameat2(stagingFD, 'approved-installation.candidate.json', publicFD, 'funding-222-approved-installation.json', RENAME_NOREPLACE)`; never replace/copy/link/symlink or use a cross-device fallback. Fsync **both** directory FDs. Verify destination metadata/hash equals the same approved inode, nlink1, and source is absent. Run only the isolated controller's fixed-path `installation` validation; preserve all outputs outside Git.
4. On any failure after rename, preserve all evidence and HOLD. No automatic reversal. No operational mode is a publication check.

Separately approved absent-baseline rollback reverses **only those two exact names**, after re-establishing every precondition and proving active still has the just-published exact approved bytes/inode and staging destination is absent. Use reverse `renameat2(..., RENAME_NOREPLACE)`, fsync both directories, verify the retained descriptor's same inode/hash and active-path absence. It restores only absence of a public installation pin; it cannot undo attempts, grants, signatures, transactions or history. Never fabricate an older descriptor, fall back to a historical helper/profile, delete evidence or auto-rebind after work.
