# FUNDING2/2/2 wrapper — review packet, NOT installed or authorized

This is new launcher/controller/public-producer wiring. PR87 approvals at `58c179d369c1981b042305ba4b2742408510586f` do not cover it or the independent-read scheduling delta. The existing HOME launcher, reviewed58c checkout and operating checkout are untouched. Policy remains **NO_GO**, with no executable timing floors and no transaction command supplied here.

TV1/TV2 technically approved exact helper implementation `b90853f3abdcd925846c36ef93dfb14b3f1a353d` (reviews6233076036/6236257361). The [new readiness-preparation packet](../../docs/evidence/pr88-readiness-preparation/README.md) provides a separate V2/480 profile candidate and non-migrating application procedure. It does not change this packet's accepted V1 profile pin, installation descriptor or NO_GO gate; existing approvals do not select a cutover helper or cover future preparation edits automatically.

## Immutable scope

Case `sc10-new-20261205t083534z`; campaign `sc10-new-20261205t083534z-funding-222`; six original recipients/nonces, original2row boundaries, K2/no-resend. The accepted profile remains TTL300; owner-selected **target TTL480 applies only to new versioned profile/authority pairs**, not a rewrite of accepted input. Map `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`, profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d`, basis `a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e`, deployment source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`.

Allocation40572133875000000wei includes5% monetary reserve1932006375000000wei; funding gross cap2887513800000000wei; price cap500000000wei/gas; funding gas248870 each.20% gas padding is separate. No numerical/accounting/wallet/backup/custody decision is requested again. Bootstrap schedule/six-signer acknowledgement is separate from funding-only readiness. Historical case remains NOT_ELIGIBLE/HOLD, exposure UNKNOWN, original artifacts/guard/authority/budget unchanged.

## Installation approval, separate from authority

The controller derives the checkout root from its tracked location. Before importing helper modules or selecting a Node executable it requires an **external, owner-held public** `funding-222-approved-installation.json` under the existing public case directory. This preparation does not create that file or change any installed pin. Absence, wrong bindings, dirty checkout or changed executable fails closed.

The descriptor's exact fields are `format`, `root`, `publicRoot`, `sourceRoot`, `caseId`, `campaignId`, `deploymentSource`, `accountsSha256`, `profileSha256`, `basisSha256`, `nodeVersion`, `helperSha`, `nodeExecutable`, `nodeSha256`. Format is `sc10-funding-222-approved-installation-v1`; Node version is `v24.15.0`. Source/public paths remain the existing public paths. The helper SHA must be explicitly selected **after independent review**, never inferred from the current HEAD. The executable hash must refer to the separately trusted Node24.15.0 binary; the controller checks canonical metadata/hash and version before helper use. No placeholder or automatically approved installation is generated.

This solves the self-referential-commit-hash problem: committed code does not embed its own future SHA. A descriptor, checksum, clean checkout or timing acknowledgement is **not spending authority**. Exact helper identity also enters each future authority/journal/history binding; old history cannot be silently migrated to a different helper.

The production CLI accepts only its fixed modes, no HOME/ledger/helper/source/timing/test override flags or environment. New run directories do not bypass the fixed OS-home ledger/fences. Installation/test seams are in-process fixture dependencies, not production switches.

## One-segment control flow

1. External installation gate → offline source/artifact/input checks → full policy display. NO_GO stops before ACK, live authority, run directory or private input.
2. Only a future viable, independently reviewed timing proposal can request `ACK TIMING AND HOLD`. That text acknowledges timing/HOLD assumptions, not a payment.
3. Retain one new0700 public run. Reconcile the **actual fixed store** before creating authority. Complete/UNKNOWN/pending/unsealed/reorg/blocked history stops. No assumed-empty proof is used by the controller.
4. Only after separate version/binding disposition and operational readiness can HUMAN type `READY FOR ONE FUNDING SEGMENT` before the producer creates a single fresh authority. The source producer now requires profile-v2/TTL480 and emits funding-authority-v3; the still-pinned accepted profile-v1/TTL300 fails closed. No actual authority or binding migration is performed here. Public admission reads precede createdAt. Display all six original rows, only current untouched suffix, exact bindings, authority bytes SHA256 and expiresAt.
5. Only typing the exact complete displayed SHA256 authorizes that one suffix. Fsync a new public owner-authorization file containing the full packet, external installation and policy/hash. No overwrite, refresh or automatic successor.
6. Verify retained bytes/schema/hash/deadline **offline** inside TTL, avoiding redundant wrapper RPC. The engine still performs every actual-store/fresh public/durability/private/sign/submit gate. Recheck after HUMAN local file selection.
7. HUMAN selects the NEW normalized deployer keystore locally; no path/password is printed publicly or requested in chat. A new0700 private configuration directory/0600 file is HUMAN-run only; it contains a path, not a password. Controller never opens the wallet.
8. Launch one fixed Node engine with an anonymous FD3 pipe. Validators close inherited descriptors. The broker checks exact child PID/starttime, pinned executable and pipe inode, then waits for the reviewed loader's additional read-only open of that same pipe. Mere LOADING_SIGNER telemetry is insufficient. This source consumer opens only after real durability/public/expiry/private-file gates.
9. Only then does a bounded20s no-echo terminal prompt obtain password bytes. Check child/deadline/private floor before/during/before delivery; use anonymous FD3 only, never argv/env/file/log. After delivery, do not kill/pause the signer to manufacture a deadline guarantee. Engine guards and factual post-expiry completion remain authoritative.
10. Preserve all claims, attempts, journals, seals and signed identities on success or failure. No auto next segment, resend/replacement/reset or recovery from missing journal/nonce0. A new authority requires independently proved canonical stableK2 prefix; UNKNOWN/pending/unsealed/reorg remains HOLD.

## Timing and trusted-host limits

The prior serial measurements/model remain in the existing public setup dossier, not relabeled as this candidate. New latency evidence is adjacent in `docs/evidence/sc10-funding-read-latency-20261206/`. Future prefix2/4 histories are synthetic; no real production ledger was inspected.

Proposed, unmeasured allowances stay30s HUMAN review/local selection +20s unlock/sign/fsync +30s safety +8s poll jitter. First-row inclusion+K2 assumes12s/block and36/48/60s; no inclusion guarantee. A single public sample or empirical per-callp95 stress is not a confidence bound. All segments must fit a conservative last-dispatch budget before a runnable proposal is considered. The reviewed engine has expiry checks, **not an extra30s per-send buffer hook**. Wrapper floors at execute/password-consumer entry do not create that missing hook.

Linux `/proc`, trusted same-UID/root host/terminal, exclusive custody and POSIX durability are assumptions, not cryptographic attestation or proof against filesystem rollback/power loss. Do not inspect real wallet processes to test the broker. The source, file/FD ownership and no-follow checks are defense in depth, not an adversarial same-user sandbox.

## Synthetic verification commands

From repository root, using Node24.15.0 and Python3:

```sh
bash -n handoff/sc10-funding-222/dao-sc10-funding-222.sh
node --test handoff/sc10-funding-222/dao-sc10-funding-222-public.test.mjs
python3 -I -W error::ResourceWarning handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py
python3 -I -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py
```

Tests use disposable public descriptors, fake subprocess/PTY/password bytes and memory journals, not actual case authority, wallets or production ledger. Public-producer→engine regression stops at a synthetic claim before private/sign/send. The tracked packet checksum manifest covers launcher/controller/public/core/policy/tests/runbook; review applies to those exact bytes, not the old unversioned HOME copies.

TV1 review requested only for the new installation/FD/authority/private-ordering and concurrency boundary. TV2 review requested only for the new observation/correlation/drain behavior, exact producer/authority/history bindings and timing evidence. Existing PR87 engine and numerical/accounting acceptance is not re-requested.

## PR88 F88-TV1-01 terminal cleanup remediation

`hidden_prompt` discards unread terminal input with TCSAFLUSH before restoring original attributes/echo on every exit. Setup/cleanup failures close owned FDs, preserve caller-owned FDs and prevent password delivery. Application-buffer wiping remains, without a claim to erase all memory copies. The [remediation evidence](../../docs/evidence/pr88-f88-tv1-01/README.md) retains pre-fix failing sentinel regressions, post-fix PTY/FD/controller checks and failed diagnostics separately from historical evidence. TV1 independently accepted F88-TV1-01 as RESOLVED at exact `d2b3d3ae6802dc6c43fd9378ca78846d54217dc7`; the proof/deadline follow-up is a new delta requiring independent review. TIMING_NO_GO, installation pins and all authority gates remain unchanged.

The [PR88 proof/deadline follow-up](../../docs/evidence/pr88-proof-deadlines/DESIGN.md) remains historical evidence. The [versioned TTL480 policy](../../docs/sc10-authority-policy.md) is a new review delta: producer V3 requires profile V2, while original authority V1/V2 remains TTL300 for historical verification. No production deadline thresholds, profile/helper/campaign migration, installation or execution authority are inferred. Packet policy V2 explicitly binds the target480 versus accepted-profile300 conflict and retains NO_GO before ACK/grant/private input.
