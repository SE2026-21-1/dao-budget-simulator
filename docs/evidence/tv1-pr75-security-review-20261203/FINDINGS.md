> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# Findings — reviewed HEAD c2735ea0d1ef108d68237d5d85800c10cd408e00

## F-01 — LOW / security assurance: new normalizer has no CI regression gate

**Status:** confirmed from exact-HEAD-associated Actions logs and source selectors; not a reproduced key disclosure, overwrite or address-binding bypass.

**Exact source locations:**

- `.github/workflows/sepolia-account-preparation.yml:5-13`: path filter omits `scripts/normalize_sepolia_keystores.mjs`, normalization test/helper and normalization expected-map example.
- `.github/workflows/sepolia-account-preparation.yml:32-38`: syntax checks only cover the three old scripts; test command only selects `tests/sepolia-account-preparation.test.mjs`.
- `.github/workflows/ci.yml:49`, `scripts/ci.sh:21-25`, `package.json:15-35`: the other green workflows do not discover the new normalization suite either. Full executed scripts retained in `ci-raw/actual-step-scripts.json`.

**Impact:** all three workflows can be green while the new normalizer fails its focused security regressions. A normalization-only future PR would not trigger SC10 unless another listed path changes. Current PR triggers SC10 via the runbook change, but still does not run its 11 new tests. This is a concrete automation defect, not evidence that production currently fails those tests: independent local execution passes them.

**Minimal reproduction without modifying any code:**

```bash
gh api 'repos/SE2026-21-1/dao-budget-simulator/actions/runs?head_sha=c2735ea0d1ef108d68237d5d85800c10cd408e00&per_page=100'
gh run view 47073351957 --repo SE2026-21-1/dao-budget-simulator --log
# Observe only: node --test tests/sepolia-account-preparation.test.mjs
# Actual count: 22 tests, 22 pass; no normalization test command.
```

Inspect the other two archived full run logs/step indexes: no `tests/sepolia-keystore-normalization.test.mjs` invocation. Compare path glob `scripts/*sepolia_accounts.mjs` with `scripts/normalize_sepolia_keystores.mjs`: it does not match. Raw API responses, original log ZIPs and extracted logs are archived; this conclusion does not depend on PR description.

**Recommended resolution (not applied during review):** add normalizer CLI syntax check, normalization suite (under existing offline guard), and corresponding implementation/test/helper/map path filters to SC10. On a new commit, rerun that job and retain actual checkout SHA and focused test output. Do not use the current green badge as proof of normalization coverage.

## F-02 — MEDIUM / P2 compatibility defect: inserted address exceeds original consumer size budget

**Status:** independently reproduced, including boundary controls, on the exact reviewed HEAD and original detached toolkit01fe9d0. This is the blocking correctness finding; no key disclosure or authorization bypass is claimed.

**Exact source:** `scripts/normalize_sepolia_keystores.mjs:49` accepts source bytes <=1,048,576; `:186-193` inserts 53 ASCII bytes without checking the projected size. Original `scripts/sepolia_account_preparation.mjs:61-67` rejects output over 1,048,576.

**Reproduction:** a valid synthetic missing-address bootstrap/A padded with trailing JSON whitespace to exactly 1,048,576 bytes passes all nine decrypt/address checks. Normalizer exits0 with its success status and writes A as1,048,629bytes. Original exporter exits1 `PRIVATE_FILE_REQUIRED`. Source stays byte-identical. No exotic permissions, concurrency, privileged operation or malformed crypto is needed.

| Source bytes | Normalized bytes | Normalize exit | Original export exit |
|---|---|---|---|
| 1048523 | 1048576 | 0 | 0 |
| 1048524 | 1048577 | 0 | 1 |
| 1048576 | 1048629 | 0 | 1 |
| 1048577 | none | 1 | not run |

Run `node ../evidence/independent-adversarial.mjs --repro-only` from isolated source with the documented runtime/layout. Minimal fixture transformation is `Buffer.concat([validMissingAddressJson, Buffer.alloc(targetSize-originalLength, 0x20)])`. The script asserts the exact codes/sizes and original bytes, not merely an error message. `minimal-reproductions.log` and the final `independent-tests.log` each independently confirm the failure. A zero characterization-script exit means the bug was successfully reproduced, **not** that the product compatibility contract passed.

**Resolution requested (not applied):** budget the actual final bytes for every missing-address store against the unchanged original consumer limit before passwords/decryption and destination creation. Reject too-large projected output, rather than truncate/reformat original bytes or weaken the original consumer guard. Include exact-limit, first-over-limit and existing-address no-growth regression cases.

## F-03 — LOW / consumer compatibility limitation: malformed optional x-ethers metadata survives normalization

**Status:** independently reproduced; fresh original validation remains fail-closed. This is not a wrong-password/address acceptance or signing authorization bypass. Whether normalization must reject all malformed optional extensions is a policy scope decision; do not portray this as an unconditional security blocker equivalent to F-02.

**Exact source:** `scripts/normalize_sepolia_keystores.mjs:164-166` consumes `decryptKeystoreJson` only for the derived address and `:186-193` preserves extension metadata. Original demo consumer `scripts/sepolia_account_preparation.mjs:181-185` uses `Wallet.fromEncryptedJson`. Installed ethers6.17.0 `lib.esm/wallet/json-keystore.js:59-70` can return a decrypted one-byte mnemonic entropy without constructing/validating the corresponding mnemonic; `lib.esm/wallet/wallet.js:61-72` then calls mnemonic/HD derivation and rejects it in the original validator.

**Minimal input transformation:** take a valid synthetic scrypt missing-address outsider store with unchanged crypto/MAC/private-key expectation and add:

```json
{"x-ethers":{"version":"0.1","locale":"en","path":"m/44'/60'/0'/0/0","mnemonicCounter":"00000000000000000000000000000000","mnemonicCiphertext":"00"}}
```

**Observed:** normalize exit0, original export exit0, original validate exit1 `DEMO_UNLOCK_OR_ADDRESS_FAILED`. Original bytes remain intact. The extension decrypts to an invalid one-byte entropy; derived account address and MAC checks still succeed. Do not use a PBKDF2 fixture for this reproduction: its shorter derived key fails earlier.

Same executable reproduction command/logs as F-02. Requested clarification/hardening: either reject malformed supported extension semantics without stripping original bytes, or explicitly document that normalization only checks account crypto/address and does not establish original Wallet extension compatibility. Mandatory fresh original validation must remain in either case.

## Runtime vulnerability disposition

No independently reproduced key-disclosure, wrong-role/address acceptance, destructive overwrite, signing/network invocation or fresh-validator bypass. F-02 is a reproduced medium-severity workflow correctness defect and F-03 a reproduced lower-severity compatibility limitation. No production patch was made. Expected rejection tests are PASS outcomes; successful bug-characterization assertions are not product acceptance. Initial harness path-construction error is documented in `INDEPENDENT-TESTS.md`, with raw log preserved separately.

## Residual risks / assumptions, not demonstrated new defects

1. **Trusted host and same-uid actor:** normalizer `components/readJson` (`:21-57`) and recheck/create/write (`:173-197`) use pathname syscalls, not openat2/dirfd-anchored transactions. O_NOFOLLOW protects final files and directory components are checked, but hostile concurrent directory replacement/bind mounts can race pathname checks. Runbook explicitly excludes concurrent mutation/same-user hostile processes (`docs/sepolia-account-preparation.md:265-266`). No exploit against that excluded actor model was claimed or run.
2. **Secret memory:** password Buffer is wiped, but password strings, decoded private keys, ethers KDF buffers and optional decrypted mnemonic extension data are GC-managed (`normalize_sepolia_keystores.mjs:105-120,158-172`; ethers `wallet/json-keystore.js:getAccount`). `undefined` is not secure erasure. Swap, core dumps, ptrace, shell tracing and backups remain host controls; documentation acknowledges this.
3. **Bounded ≠ cheap or strong KDF:** validation (`:74-80`) bounds per-store scrypt/PBKDF2 and salt length; sequential processing avoids concurrent nine-KDF memory allocation. Accepted ceiling (512MiB base scrypt allocation, p up to16, PBKDF2 count up to10M) may still be expensive on a small host. Low-cost V3 files may pass compatibility without strong encryption. This is not KDF-strength certification, as documented. Oversized/invalid parameters were tested only as rejected inputs, not executed at dangerous sizes.
4. **Password pipe liveness:** `password` (`:105-120`) bounds consumed bytes but has no writer deadline. A trusted FD writer must close the pipe; an unclosed short writer can hang the CLI. This is a local operator-controlled availability assumption, not an internet-facing service.
5. **Filesystem ownership/modes vs ACLs:** own uid/mode/single-link checks are explicit; no claim covers mount aliases, ACL/backup access, root/malware or actual encryption-at-rest. Foreign-owner failure was reviewed statically but not dynamically reproduced under unprivileged an unprivileged uid.
6. **Intentional nontransactional destination:** exclusive creation and per-file sync can leave partial files or a complete-but-unsuccessfully-synced copy after failure (`:179-197`). Truncation and retry refusal were reproduced; full crash/power-loss durability and storage fault matrices were not. No auto-delete/rollback/resume is promised.
7. **Public role map authority:** expected mapping is a trusted public input. The tool proves decrypted key ↔ supplied role address, not independent human identity, provenance of the mapping, custody, exclusivity, funding or authorization. Replacing both trusted expectations and matching stores is outside the binding claim.
8. **Isolation scope:** runtime guards detect common network/signing APIs for executed paths, not a sandbox against compromised runtime/dependencies or arbitrary native syscalls. No live RPC/signature/broadcast/deployment occurred.
9. **Original bytes:** preservation means source files are untouched, existing-address outputs are byte-identical, and missing-address outputs have exactly one metadata insertion. It does not mean source and normalized missing-address files have equal overall hashes. Duplicate JSON member semantics are those of JSON.parse and ethers; no strict duplicate-token parser or cross-tool parser-differential certification was performed.
