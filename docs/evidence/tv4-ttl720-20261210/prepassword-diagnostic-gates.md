# Detailed prepassword diagnosis — no real-wallet retry before gates

Latest preserved real failure: childexit1, childStagereviewed_loader_prepassword, passwordPromptReachedfalse. This rules out a successful password read/KDF attempt; it does NOT identify a particular file/schema guard. The original reviewed loader caught all preconditions and returned CASE_SIGNER_LOAD_FAILED without safe reason detail. No real keystore was read/stat'ed/unlocked during this diagnosis. Both real failure records remain failed; no reinterpretation as timeout or wrong password.

## Actual execution path

1. Local TTY benchmark parent validates external exact helper/Node/source pin; operator selects path before window and confirms UNLOCK ONLY.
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

## New authorization only after implementation gates

After exactHEADCI and synthetic gates, request at mostONE renewed unlock-only authorization on the named diagnostic loader/runner. Do not reuse earlier permissions. Newcommand remains:

```sh
cd /home/ptdung/solidity-projects/dao-sc10-timing
python3 -I -B scripts/sc10_unlock_only_benchmark.py unlock-only
```

Only after separately prepared exact inactive diagnostic pin and explicit operator grant. A prepassword refusal now names condition/code; stop and remediate that concrete cause, not blind retries. No request for production activation while candidate reviews/historyclearance remain missing.
