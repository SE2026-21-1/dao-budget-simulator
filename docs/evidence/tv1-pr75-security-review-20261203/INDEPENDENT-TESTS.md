> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# Independent synthetic execution

## Environment / locked install

Node was absent from the initial PATH; the unsuccessful attempt is retained as `locked-install.log` (exit 127). An isolated official Node **24.15.0** Linux x64 archive was downloaded, checked against its published SHA256 inventory (`node-SHASUMS256.txt`, checksum result observed OK), then extracted outside both worktrees. This is a checksum check via HTTPS, not an independent signature verification.

Successful command in reviewed isolated worktree:

```bash
npm ci --ignore-scripts --no-audit --no-fund
```

npm **11.12.1**, 30 locked packages installed, exit 0. Lifecycle scripts were intentionally disabled, matching SC10 CI. No dependency or lockfile was modified. Package audit/network vulnerability feeds were not consulted.

## Executed focused tests

```bash
node --test tests/sepolia-keystore-normalization.test.mjs tests/sepolia-account-preparation.test.mjs
```

**33 tests PASS, 0 fail/cancelled/skipped**: 11 normalization tests plus 22 original preparation tests. Raw independent output: `focused-tests.tap`; these are not TV4's submitted logs. Existing fixtures exercise ethers-default scrypt as well as PBKDF2. The child tests install the repository's network/signing guard.

## Independent harness

```bash
node ../evidence/independent-adversarial.mjs
```

The script creates nine new random synthetic wallets and low-cost test-only V3 PBKDF2 fixtures in private temporary directories, never a real wallet or an account-map key. Uses the new utility at reviewed HEAD and **actual detached original toolkit 01fe9d0** for export/validation. Symlinked node_modules in the original isolated worktree only reuses the exact installed dependency tree; public source implementation bytes are unchanged.

Result: **13 baseline independent test groups PASS**, followed by **two confirmed compatibility defects**, with raw sanitized CLI stdout/stderr captured in final `independent-tests.log`. `independent-guard.mjs` separately denies fetch, HTTP(S), TCP/TLS, DNS entrypoints, wallet signing methods and `SigningKey.sign`. It also supports a controlled mid-file write fault. No denial was triggered. This instrumentation verifies exercised application paths; it is not a kernel network namespace/firewall or a proof against compromised dependencies/native code. Baseline success does not override the reproduced product failures.

| Requested case | Executed evidence |
|---|---|
| A | Nine distinct synthetic roles normalize; rolesVerified=9; all derived addresses equal role map. |
| B | Wrong bootstrap password and wrong demo password each reject; no destination. |
| C | Wrong expected A address rejects DERIVED_ADDRESS_MISMATCH. |
| D | Actual A/B encrypted source files swapped with no address metadata; rejected. Existing tests also swap expected bindings. |
| E | 17 hostile crypto/KDF mutations: excessive/zero/fractional/string PBKDF2 counts, wrong dklen/salt/prf, cipher/MAC/IV errors, null params, case aliases, huge/non-power-of-two/excess-memory scrypt. Regular-file FD makes pre-password validation ordering observable. Also malformed JSON and invalid UTF8. |
| F | Source layout 0755, demo 0750, file 0640 rejected. uid equality inspected statically; foreign-owner test unavailable at an unprivileged uid and explicitly logged, not counted as a dynamic ownership proof. |
| G | Source symlink/hardlink/FIFO, directory alias, same/nested/ancestor layout, literal `..`, existing destination sentinel and dangling destination symlink rejected without overwrite. Existing tests additionally cover Git/Windows paths and unsafe destination parent. |
| H | Fault writes first 19 bytes of bootstrap/B then throws: truncated private file remains; C absent; source exact; retry refuses unchanged partial destination. Existing test independently fails before B creation. |
| I | Source bytes unchanged; PREPARATION bytes unchanged; missing-address output becomes exact original by removing only inserted metadata; crypto object unchanged; already-correct address file fully byte-identical. |
| J | Original 01fe9d0 exporter first rejects missing-address input, then accepts normalized output; original validator decrypts nine and passes; public map equals synthetic expectation. |
| K | Every CLI success/failure output checked against synthetic passwords, full/bare private keys and mnemonic phrases. Failure stdout empty; stderr has exactly status/code/recovery, no raw exception. Child invocation arguments/environment checked not to contain generated secrets. Shell stdin → unexported variables → anonymous FD3/4 pipes. |
| L | Independent guard active for normalization and original export/validation; no network/signing attempted. No live RPC invoked. |

Additional CLI syntax checks and public expected-map schema validation: `syntax-public-map.log`, exit 0.

### Confirmed compatibility reproductions after the baseline

Final harness additionally executes four exact source-size boundaries (1048523,1048524,1048576,1048577bytes) and one malformed optional x-ethers/default-scrypt fixture. F-02 confirms accepted missing-address source can grow beyond the original exporter's1MiB limit. F-03 confirms account-decrypt success is not full original Wallet extension compatibility: normalize/export pass, fresh original validation rejects one-byte mnemonic entropy. Full details and exact source locations are in `FINDINGS.md`.

Executed minimal command separately:

```bash
node ../evidence/independent-adversarial.mjs --repro-only
```

`minimal-reproductions.log` independently confirms both defects and all four size controls. Both final full harness and minimal mode exit0 because they **assert that the defects reproduce**; these are characterization checks, not passing compatibility acceptance. `independent-tests-baseline13.log` preserves the earlier baseline-only run. The final source code of the harness was syntax-checked and its complete default path plus minimal mode rerun after the last harness edit.

### Harness correction retained transparently

Initial independent run failed only because the test constructed a supposedly noncanonical path using `path.join(parent, 'foo', '..', 'new')`; `join` canonicalized it to a legitimate new destination. Production correctly accepted that valid destination. Corrected test uses literal `${parent}/foo/../new` and reran the **entire independent harness**, green. Initial raw output is retained in `independent-tests-initial-harness-error.log`; it is **not a product finding**.

## Reproduction setup

The scripts resolve `../source`, `../original` and the installed ethers package relative to this packet. To reproduce at another directory, use that same three-directory layout, fetch the exact immutable commits, create the two detached worktrees, run the locked install in source, symlink original/node_modules to source/node_modules, and use Node24.15.0. No credential/real-wallet input is needed or accepted by the test harness. Test-owned synthetic directories are removed in `finally`.

## Explicit limits

No foreign-uid/chown execution, ACL test, hostile same-user race scheduling, bind-mount aliasing, crash/power-loss/ENOSPC hardware fault, core-dump/swap analysis or unbounded KDF benchmark. The tested mid-write exception is not equivalent to all durability failures. Dangerous KDF values were rejected before computation, not executed at their claimed size. No on-chain acceptance, cast interactive generation or real custody certification.
