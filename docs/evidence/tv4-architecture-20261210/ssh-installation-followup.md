# SSH recheck and actual inactive installation follow-up

**Historical follow-up before02:44UTC on10December:** the stopped-state and then-pending review statements below are not current readiness assertions. Later02:56–02:58 diagnosis,03:04 measurements,03:07–03:08 operator-reported containment and11December source-bound reviews are routed in the [chronological handoff](README.md). Inactive validation remains distinct from active installation.

This later observation supersedes neither the historical successful libvirt starts nor the retained earlier stopped-state snapshot. The operator explicitly authorized starting dao-demo-01 and dao-demo-fe-01; both start commands succeeded and libvirt reported RUNNING. On the subsequent requested SSH recheck, both domains are SHUTOFF again. No repeated start, destroy, shutdown or guest mutation was issued in this follow-up.

## SSH and infrastructure

- SSH ubuntu@192.168.248.217 and ubuntu@192.168.248.232 each timed out with BatchMode and five-second ConnectTimeout.
- libvirt reports backend instance-0000000c **shut off (destroyed)** and frontend instance-0000000d **shut off (shutdown)**. These are libvirt reason labels, not attribution to an operator, process, OOM or control-plane action.
- Selected libvirt/kernel journal queries yielded no entries; QEMU logs are unreadable and noninteractive sudo unavailable. Shutdown cause remains UNPROVEN. Do not restart-loop or diagnose OOM from these results.
- Frontend runtime-config.js and backend health HTTPS both return530. No guest-service or current serving-state acceptance is possible.
- Host sample: MemAvailable2645MiB, swap5020MiB used, disk9.3GiB free. Current vmstat interval swap-in4KiB/s, swap-out0; memoryPSI avg10=0. This sample with guests off does not prove two-VM headroom.

## Concrete independent installation progress

Prepared an actual NEW inactive standalone helper at:

`/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/helper-dd9fd14`

Exact reviewed helper dd9fd14a23515a66446b67d84e70f1c97cc98b32, deployment source e17ef61a8a51518005c38b0808cdc06fe7a68bbf. Initialized standalone Git, fetched only exact reviewed commit locally with depth1, detached checkout; no shared Git administration/alternates/hardlinks. Existing helper15dc/source/Node/retained history preserved. Copied byte-identical dependencies from existing inactive helper only after lockfile equality; no npm install, network package fetch or lifecycle scripts. Compared3094 dependency file/symlink entries, SHA256/modes and internal symlink containment; regular files owner-held/nlink1.

Exclusively/durably created external owner-held descriptor:

`/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/approved-installation.dd9fd14.candidate.json`

SHA256 f0a00646a40a743a19b26e1ca1500b25c1715612ff0ff199811f9e0166f50de8; exact previously reviewed evidence candidate bytes. Existing descriptor untouched. No active publication.

**Actual reviewed controller approved_installation(candidate): PASS.** Checks include canonical owners/modes, descriptor schema/pins, standalone helper/source administration, clean helper exact HEAD, unchanged approved source, trusted Node bytes/version and required tracked entrypoints.

**Actual reviewed public entrypoint start(['check'], {approve: real candidate validator}): PASS**, with default production loader, no substituted source/RPC/engine and cleared child environment. Returned PUBLIC_SETUP_VALID_NOT_AUTHORITY, Node24.15.0, ethers6.17.0, VERIFIED_BY_PINNED_COMMON, case/campaign/profile/map/source/helper bindings and all original six rows. Only inactive descriptor selection is an in-process validation seam; no production CLI override or activation was added. The source check branch returns before transport creation, claim/history, authority generation, signing or engine execution. No wallet was opened.

Initial real validator correctly refused because Python import wrote our own untracked bytecode. Removed only that generated pyc/directory; final real validator and public check passed. Did not ignore untracked state, alter validator or relabel failed attempt. Final public validator uses Python-I-B to avoid bytecode writes.

[Structured verification](installation-actual-inactive-validation.json) retains public check result and limits. **INACTIVE_CANDIDATE_VALIDATED**, not active INSTALLATION_VERIFIED, state clearance, timing GO or execution authority. Actual fixed active descriptor remains absent. State UNKNOWN/HOLD and owner/model/spending permissions remain unchanged. New PR95 helper is NOT the installed/prepared pin; it still needs independent review.

## GitHub and next gates

Refreshed GitHub: PR88dd9 and PR91c012 approvals unchanged; PR93exact80cb/PR94exact7cdb Ready with green associated checks but no peer reviews; PR95exacte22 Draft with green checks and no peer reviews. PR92cbe associated checks green. No unresolved new review finding, eligible merge, active installation or Dev integration is claimed.

Needed: privileged read-only shutdown/control-plane diagnostics (no secret log dump), explicit startup disposition rather than automatic restarts, owner actual-state continuity/HOLD disposition and timing-risk envelope, reviewed inactive-candidate activation authority only when appropriate, TV1/TV2 PR93/94/95 reviews. Funding/bootstrap/DNS/CD/main remain separately gated.
