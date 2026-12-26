# Minimal independent reproductions — historical reviewed HEAD only

These cases were executed during the completed review, **not rerun during publication**. Raw observations: `minimal-reproductions.log` and `independent-tests.log`. Script assertions characterize the defects: exit0 confirms reproduction, not product acceptance.

## Setup contract

`independent-adversarial.mjs` and `independent-guard.mjs` are unchanged historical synthetic scripts. They expect an isolated temporary parent containing three siblings:

```text
review-parent/
  source/     detached exact c2735ea0d1ef108d68237d5d85800c10cd408e00 + locked node_modules
  original/   detached exact 01fe9d0d652d02417d87eb871cbd24d0a35eda5a
  evidence/   these two .mjs files
```

Use Node24.15.0; locked install command was `npm ci --ignore-scripts --no-audit --no-fund` in source. The original isolated worktree uses a node_modules symlink to the same locked dependency tree. Both Git objects must include deployment preparation pin e17ef61a8a51518005c38b0808cdc06fe7a68bbf for the original reviewed-module guard. Copy scripts into the sibling evidence directory rather than executing directly from their nested documentation location. Never substitute a human wallet directory or real credential.

Optional synthetic-only reproduction command from the sibling source directory:

```bash
node ../evidence/independent-adversarial.mjs --repro-only
```

This initializes disposable synthetic fixture directories, tests the four size controls and malformed extension, captures sanitized CLI output and removes its own fixture directories. No live RPC, signing or broadcast. The complete baseline path is not required to reproduce these findings.

## F-02 — MEDIUM/P2 — downstream size budget

Exact patch location: `scripts/normalize_sepolia_keystores.mjs:186-193`, especially190. Reader accepts <=1048576bytes at49; original toolkit `scripts/sepolia_account_preparation.mjs:61-67` retains the same cap.

Fixture transformation: take valid missing-address synthetic V3 JSON and append trailing JSON whitespace until source/bootstrap/A is the target size. Keep all nine expected role addresses/passwords/permissions/bindings valid. No crypto/KDF mutation.

**Expected:** either the original exporter accepts every reported-success normalized output, or normalizer rejects projected oversize before decrypting/creating destination. Existing original guard must remain unchanged.

**Actual:**

| Source bytes | Destination bytes | Normalize exit | Original exporter exit |
|---|---|---|---|
|1048523|1048576|0|0|
|1048524|1048577|0|1 PRIVATE_FILE_REQUIRED|
|1048576|1048629|0|1 PRIVATE_FILE_REQUIRED|
|1048577|not created|1 PRIVATE_FILE_REQUIRED|not run|

Source remains byte-identical. Address insertion adds53bytes. Recommended remediation: validate actual projected final bytes for all missing-address stores before any decrypt/destination creation; do not trim/reformat original bytes or increase the original exporter limit. Cover exact-fit, first-over, maximum accepted source and existing-address no-growth inputs.

## F-03 — LOW — malformed optional x-ethers extension

Exact patch location: normalizer164-166 consumes account address from decryptKeystoreJson;186-193preserves extensions. Original validator's demo Wallet consumer is `scripts/sepolia_account_preparation.mjs:181-185`.

Take a valid synthetic **default-scrypt** outsider V3 file, remove address metadata and add only:

```json
{"x-ethers":{"version":"0.1","locale":"en","path":"m/44'/60'/0'/0/0","mnemonicCounter":"00000000000000000000000000000000","mnemonicCiphertext":"00"}}
```

Expected account crypto/MAC/password/address remain correct. The optional ciphertext produces one-byte entropy; no real mnemonic is supplied or recovered. Do not replace this fixture with PBKDF2, whose shorter derived key would fail earlier.

**Actual:** normalize0 → original export0 → original validate1 `DEMO_UNLOCK_OR_ADDRESS_FAILED`. Wallet.fromEncryptedJson validates the malformed mnemonic entropy more deeply than decryptKeystoreJson. Mandatory fresh original validation prevents acceptance; no key leak/role bypass/signing authorization follows.

Recommended remediation: clarify whether malformed supported extensions must be rejected before a normalization success status and harden that boundary without stripping preserved metadata. Keep fresh original validation mandatory regardless. This is a lower-severity compatibility limitation, not an unconditional authorization bypass.

## F-01 — LOW — CI coverage reproduction

Read-only historical evidence: SC10 run47073351957 executes only `node --test tests/sepolia-account-preparation.test.mjs` (22tests). `.github/workflows/sepolia-account-preparation.yml:5-13,32-38` omits new normalizer/test/helper/map filters and normalization test/syntax commands. Other green workflows also omit that suite. See CI-VERIFICATION.json, CI-LOG-EXCERPTS.txt and exact historical source linked in FINDINGS.md. Fix test selection and triggers; do not infer security coverage from unrelated green jobs.
