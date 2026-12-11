# Detailed prepassword diagnosis — no real-wallet retry before gates

Historical coarse failure: childexit1, childStagereviewed_loader_prepassword, passwordPromptReachedfalse. The original reviewed loader collapsed all preconditions into CASE_SIGNER_LOAD_FAILED. The subsequently separately authorized, single exact99739f1 diagnostic attempt failed with **KEYSTORE_ADDRESS_MISMATCH / phaseKEYSTORE**, before password/KDF; permission is consumed, no retry. Its sanitized failure is preserved, not reclassified as a successful KDF or password failure. No real keystore was inspected again during this public-provenance investigation.

## Actual execution path

1. Local TTY benchmark parent validates external exact helper/Node/source pin; verifies public map/profile hashes and case/owner/source/chain bindings, displays exact NEW case/map/expected deployer, and requires `UNLOCK ONLY <expectedDeployer>` before collecting a local path. This replaces ambiguous UNLOCK ONLY; it adds no in-authority interaction.
2. Parent creates only a new temporary owner-held0700directory/config0600 with one deployer binding; never passes password in argv/env/file.
3. Reviewed Python broker opens O_EXCL0600log and anonymouspipe, forks, redirects stdin to/dev/null and stdout/stderr to bounded private log, duplicates ONLY readpipe toFD3, closes other inheritedFDs and execs pinnedNode with cleared environment. Child cwd is inherited but all private/source paths are absolute; no cwd-derived private search.
4. Worker performs JS network/sign capability denial inside its outer error guard; checks Node24.15, imports exact installed dependencies and verifies public map SHA before touching signer inputs.
5. Loader validates config path/filesystem/ownership/mode/schema/case/owner/source/map/exact deployer role. For wallet, validates ancestors, symlinks, localFS, parent0700, regular0600/nlink1/owner/size and V3 encryptedstore/schema/address/KDF. No password consumer is opened until ALL these checks pass.
6. Loader opens a second readonly handle to anonymousFD3. Broker recognizes exactlivePID/starttime/executable/pipe plus actual readonly duplicate, then and only then prompts through reviewed hiddenPTY code. Passwordmax20s; childmax120s. KDF starts after pipeinput validated.
7. Worker never invokes/exports returned signing closure, drops it and exits. Parent requires exact success schema, one decrypt, loader-source SHA, prepasswordValidated, no sign/RPC flags. Child reaped; temp config/log removed. Process exit, not guaranteed JS-stringzeroization, bounds signer lifetime.

## Real code remediation, not relaxed validation

`sc10_case_signers.mjs` now emits only fixed allowlisted reason codes with phaseCONFIG/KEYSTORE/PASSWORD/KDF on its existing CASE_SIGNER_LOAD_FAILED error. Existing private-file, normalization/schema, address, KDF limits, anonymousFD3 and exact-role checks remain. Existing PRIVATE_INPUT_INSIDE_CHECKOUT public error is preserved for direct private-file callers. No automatic normalization, symlink-following, mode relaxation, alternate address, extra role or KDF fallback introduced.

Representative code families:

| Boundary | Examples of distinct safe codes |
|---|---|
|Path/filesystem|PRIVATE_PATH, PRIVATE_NOT_FOUND, PRIVATE_NOT_DIRECTORY, PRIVATE_ACCESS_DENIED, PRIVATE_SYMLINK_LOOP, PRIVATE_INSIDE_CHECKOUT|
|Ancestors/parent|PRIVATE_ANCESTOR_SYMLINK/OWNER/WRITABLE, PRIVATE_PARENT_OWNER/MODE/REALPATH, PRIVATE_FILESYSTEM|
|Filemetadata|PRIVATE_FILE_TYPE/LINKCOUNT/OWNER/MODE/SIZE|
|Configidentity|CONFIG_JSON/SCHEMA/FORMAT/CASE/OWNER/SOURCE/ACCOUNTS/ROLES/ROLE_SCHEMA|
|Keystorecompatibility|KEYSTORE_JSON/OBJECT/DUPLICATE_CASE/FORBIDDEN_METADATA/VERSION/ADDRESS_SHAPE/ADDRESS_MISMATCH/CIPHER/CIPHERTEXT/MAC/IV/SALT/KDF|
|Password/FD3|PASSWORD_FD3_NOT_PIPE/IO, PASSWORD_TIMEOUT/SIZE/FORMAT|
|Decrypt|KDF_DECRYPT_FAILED, KDF_ADDRESS_MISMATCH|
|Worker initialization|SANDBOX_INITIALIZATION, RUNTIME_VERSION, DEPENDENCY_IMPORT, PUBLIC_CONTEXT_IO/HASH, LOADER_IMPORT|

No code includes failed value, path, address, password, ciphertext, key, store contents or arbitrary exception/stderr. Parent accepts a closed report schema and fixed code/phase allowlists; unexpected output is unavailable/refused, not printed. These are JS capability denials and native filesystem checks, NOT a claim of OS seccomp/UID sandbox isolation.

## Explicit diagnostic source pin, no production activation

Old revieweddd9installation is preserved. It cannot produce new fine-grained codes, and no misleading claim is made that new diagnostic loader bytes already have independent review. New benchmark uses a dedicated external inactive descriptor:

`BASE/approved-installation.unlock-diagnostic.candidate.json`

`BASE=/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000`.

The original reviewed broker's real installation validator checks that descriptor's exact standalone clean helper/source/Node pin before any private read. Worker is executed FROM that pinned helper, not a mutable worktree; sourceRoot is not a CLI/env override. Worker reports loaderSHA256; parent independently hashes pinned public loader and refuses mismatch. Candidate diagnostics are added for independent review. This inactive diagnostic descriptor is not either active funding descriptor; it grants no execution authority. Missing descriptor fails before local wallet access. No old helper/profile/retained state repinned/adopted.

## Synthetic end-to-end acceptance after final source edits

Node24.15.0, actual parent unlock_only flow, real config durability/broker/fork/exec/pipe/loader/PTY/KDF; generated public-test V3keystoreN1024/r8/p1, parent0700/file0600 and matching owner/context structure. Public installation identity is an explicit owned synthetic fixture seam; filesystem/private validation and password delivery are NOT mocked. This proves the code path, not equivalence to unknown real-wallet format/permissions/KDF.

`tests/sc10-unlock-only-worker.test.py`: **11PASS**,20.820s. One matrix method includes17negative variants; do not add them as17independent test methods. FullparentE2E verifies:

- Prepassword validationPASS; actualpasswordprompt reached once.
- Actual hiddenPTY input delivered after real FD3consumer; password not echoed or in JSON/stderr.
- One decrypt, KDF146.131178ms / loader165.979097ms observed; synthetic auto-fed hiddeninput0.943309ms, NOT HUMAN timing.
- Signing closure discarded, childPIDgone/reaped, temp configurationremoved.
- Explicit networkconnect, fetchbroadcast and signing-method calls are denied BEFORE actual I/O/signature; no real network or transaction.
- Detailed negative cases: missing/directory/symlink/relativepath/mode/hardlink/parentmode/emptyfile/invalidJSON/forbiddenmetadata/version/addressshape/addressmismatch/unsupportedKDF/cipher/configcase/extraroles; wrongpassword, nonpipeFD3, publichash and sandbox-init failures. All preserve no-prompt when prepassword fails.

Additional final checks:3realPTY/rehearsal privacy testsPASS;3existing signer negative caller testsPASS (legacy outward CASE_SIGNER_LOAD_FAILED retained); loader/worker syntaxPASS. Initial fullparent test fixture missed serializer, then used a synthetic owner not equal to actual runner owner; those incomplete failures were corrected in fixture, not by weakening loader CONFIG_OWNER. Final same runner uses matching owner, exact bindings and actual private guards. Earlier7test evidence remains historical and is not added.

## Independent timing progress and remaining risk

Retain candidate720/profileV3/authorityV5/timingpolicyV5,120s nextsign/30s dispatch and24s prewrites; production480unchanged. Allstarts0–5 remain implemented/tested; no new TTL/allowance reduction. Completed operator fakeHUMAN rehearsal: static7.883825s/exactreview27.621405s. Do not call that actual wallet-selection bound or automatically creditS against a30s aggregate. ExistingRPC15s-percall/no-retry, canonical/K2, same-mount store and repeatedvalidator measurements are reused without fresh latency hunting. U still includes unmeasured tails/nonoverlapping controller/publication costs and owner margin. KDFreal remainsMISSING.

Incomingreceiptgap closed by twoSUCCESS/canonicalK2. Owner affirms exclusive-use but says historicalattemptsUNKNOWN; retained continuityHOLD remains, no prefix0/first-use inference. No active funding installation, packet, funding/sign/broadcast/deploy/bootstrap.

## Address mismatch: public provenance and remediation

| Binding | Historical normalized20261203 | Current NEW case20261205 |
|---|---|---|
|Deployer|0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569|0xf5a9b7d880FF265F074377225e2Ba3457D599a63|
|Public map rawSHA256|edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d|9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac|

Public sources: `/home/ptdung/dao-sepolia-public-20261203/accounts.json`, `/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/accounts.json`, new case `case-status.json`, and normalizerc2735ea `docs/examples/sepolia-normalization.expected.json`. The normalizer's historical example has exactly the historical9role addresses; normalized copies preserve private-key/address identity and cannot turn that set into NEW case actors. Sourcee17/owner/chain are equal but all9actors are disjoint. New case status explicitly binds both map hashes and disjointness, normalizerc2735ea/toolkit01fe9d0, offlinecompatibilityPASS and backup provenance; historical flags are snapshots, not fresh authority.

Both current480and720profiles and all funding-row senders agree with NEWdeployer `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`; actual worker reads the exact hash-bound NEW publicsetup map, not the old template or caller cwd. Thus selecting historical normalized20261203 is a wrong-set selection, correctly rejected before password. The failed file's actual metadata address is deliberately NOT captured; no claim is made to have independently opened/identified its contents. Evidence proves mismatch with expected NEWdeployer, and proves historical set is incompatible; the operator-selected file's membership is not inferred solely from its directory name.

Workflow defect corrected: the runner previously asked only for “deployer keystore” without displaying its fixed case/map/address. It now presents hash-verified public identity and contextual exact confirmation BEFORE wallet selection, checks public bindings before any private path/prompt/child, and retains fresh child identity/KDF checks. Existing signer address validation and all safety guards are unchanged. A wrong historical confirmation fails before selection, durable privateconfig or broker; public-map/profile tamper and wrongcase/map/owner fail closed. No template/map/keystore rewrite, key regeneration, renormalization, recovery waiver or retargeting of the current case is performed. Correct action is locate/select the already-prepared NEWcase deployer through owner custody records; if unavailable, custody/recovery remainsHOLD under a separately scoped procedure.

After remediation, any NEW realKDF attempt still needs a fresh exact-helper scoped grant; the consumed99739f1authorization is not reused. Historical failed attempts are not KDF measurements.

### Subsequent NEW-case attempt: parent broker HOLD, not an identity/KDF PASS

After separately authorized metadata-only reads of exactly four NEW-case records, case/owner/source/chain/expected-map/normalized-map/normalization9role/hash bindings all matched. No keystore/config/archive was read by that metadata scope. A NEW single-attempt exact60bb828 grant was then explicitly issued and consumed once in the local operator terminal. Its retained output was `SCOPED_TIMING_FAIL_STOP_NO_RETRY_NO_SECRET_OUTPUT`, stage`unlock_only_child`, errorClass`Halt`. No realKDF timing was returned; do not claim prompt reached, address passed, password failed, timeout, decrypt or successful key identity from that coarse output. No retry is authorized.

The original parent discarded the fixed Halt cause and prompt timings when broker raised, collapsing prompt timeout/consumer loss/expiry/invalid input into identical output. This diagnostic defect is corrected by `scoped_broker` and a fixed allowlist of broker/prompt reason codes, plus `hiddenPromptEntered`/timings on failure. Unknown exception text, input/path and child stderr remain private; password delivery/KDF is explicitly not established. Actual reviewed broker and hidden prompt are unchanged:20s password limit,120s child deadline, exact FD3consumer/livePID/executable gate, cleanup/reaping and no retries.

Synthetic regressions use real hiddenPTY/broker/loader: missing input reaches PROMPT_TIMEOUT and child is reaped once; consumer loss reaches PROMPT_CONSUMER_LOST; unknown private sentinel never reaches diagnostic output; full positive parent/FD3/decrypt/disposal path remains covered. These demonstrate distinct plausible Halt causes, not retrospective identification of the real Halt. Historical raw cause was not retained and cannot be reconstructed from the old JSON; operator's already-observed prompt/error context may clarify it without any new wallet access.

Operator subsequently confirmed they did not submit the NEWdeployer password within20s. Classify **OPERATOR_REPORTED_HUMAN_PASSWORD_PROMPT_TIMEOUT** at `hidden_prompt` (`remaining<=0 → Halt`), distinct from the earlier loader-address failure. The original JSON still says only parentHalt; do not fabricate a retrospectively captured reasonCode. Targeted `/proc` inspection found no live exact60bb benchmark worker/parent; broker's finally always stops/reaps its one child. Before a submitted password, no decrypt/signing closure is returned; no claim of secure memory/swap zeroization is made.

Requested workflow remediation now adds a local **PASSWORD READY** gate before any child/config/alarm. Instructions explicitly say prepare password locally without typing/pasting into that echoed gate; after readiness and revalidation, only the actual hidden prompt starts its unchanged20s limit. Readiness wait is outside child/KDF measurements, separately reported, not an execution-authority TTL reset or free production HUMAN budget. Declining readiness starts no child/timer/privateconfig. A new real attempt still requires a fresh one-shot explicit grant; neither earlier attempt is retried automatically.




## New authorization only after implementation gates

After exactHEADCI and synthetic gates, request at mostONE renewed unlock-only authorization on the named diagnostic loader/runner. Do not reuse earlier permissions. Newcommand remains:

```sh
cd /home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/helper-unlock-diagnostic-<exact-new-head-short>
python3 -I -B scripts/sc10_unlock_only_benchmark.py unlock-only
```

Only after separately prepared exact inactive diagnostic pin and explicit operator grant. A prepassword refusal now names condition/code; stop and remediate that concrete cause, not blind retries. No request for production activation while candidate reviews/historyclearance remain missing.
