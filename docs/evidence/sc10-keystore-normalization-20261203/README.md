# SC10 missing-address compatibility — synthetic-only evidence

Human-reported actual cast1.8.5 output: nine V3 encrypted keystores have no address metadata; original toolkit01fe9d0 exporter returns INVALID_KEYSTORE. **Agent did not inspect/search/read any human private directory or keystore.** Public expected role mapping is a human claim, not unlock/custody/funding proof.

## Sources and design

- Base toolkit: 01fe9d0d652d02417d87eb871cbd24d0a35eda5a. New branch: fix/sc10-missing-keystore-address, separate worktree /tmp/dao-sc10-normalize-20261203.
- Approved deployment preparation remains e17ef61a8a51518005c38b0808cdc06fe7a68bbf. No reviewed deployment module or original exporter/validator guard changed.
- Node24.15.0, locked ethers6.17.0. `npm ci --no-audit --no-fund` completed exit0 in the new public worktree. Original pinned checkouts untouched.
- Read ethers `lib.esm/wallet/json-keystore.js`: getAccount checks MAC, decrypts, computes address from private key, then checks existing address metadata only when supplied. This supports missing metadata without bypassing MAC/password/address validation.
- New utility decrypts sequentially using ethers decryptKeystoreJson, without constructing a signer, verifies all nine roles, rechecks source snapshots, then exclusively creates a new layout. It inserts only missing lowercase40hex address metadata; present valid files and PREPARATION.json retain bytes. No key generation/re-encryption/export/validation is called by utility.
- Path/filesystem/uid/mode/role/source/owner/public-map/crypto/KDF checks precede decryption. Inherited FD3/4 must be anonymous pipes, not regular files/argv/env. Password-size bound4096bytes; crypto/KDF bounds inherit pinned toolkit with additional bounded hex salt. No KDF-strength certification or production tuning option.

## Verification

Executed command and result are in [tests.tap](tests.tap) and [verification.txt](verification.txt):

```bash
node --import ./tests/helpers/sepolia-preparation-guard.mjs \
  --test tests/sepolia-keystore-normalization.test.mjs
```

Tests generate nine **ephemeral synthetic** wallets only under a fresh private temporary directory, removed by test teardown. Eight encrypted fixtures use standard V3 PBKDF2 with test-only1000iterations; one uses ethers default scrypt, without parameter overrides. No fixture, password, private key or keystore is committed. Imported test guard blocks fetch/http/https/net/tls/dns and wallet signing in parent and every child.

Consumer-visible coverage:

- Original exporter rejects synthetic missing-address source; normalized copy passes unchanged original exporter and original nine-role offline validation.
- Wrong bootstrap/demo password, wrong expected address, swapped/missing/extra/duplicate roles, owner/source mismatch and forged existing address/private-key mismatch fail closed without destination or secret/raw-exception output.
- Existing correct address retains whole bytes; Crypto capitalization stays compatible. Missing-address output differs only by inserted address bytes; all crypto/KDF/ciphertext/MAC/IV/salt/extensions unchanged; source bytes unchanged and output permissions strict.
- All nine metadata/KDF bounds checked before unlock; invalid later-role payload wins over an earlier wrong password. Symlinks/hardlinks/FIFO, Git/Windows paths, wrong file/directory modes, same/nested layouts, existing destination and file-backed password descriptor rejected.
- Synthetic write fault after verification preserves a partial destination and source; retry refuses existing output. No rollback/delete/overwrite behavior.

[verification.txt](verification.txt) also records public expected-map validation, Bash syntax-only checks of guide commands, local links, and byte equality of unchanged original guards/reviewed modules against pinned Git blobs. These do not execute any human normalization/export/unlock command.

## Human handoff and limits

[Step-by-step human-only normalization → original export → original validation](../../sepolia-account-preparation.md#compatibility-copy-khi-cast-v3-thiếu-metadata-address). Use the exact utility commit handed off; original toolkit stays01fe9d0 and deployment pin e17.

No actual cast keystore has been decrypted or repaired by agent. Human execution, fresh validation, backup/custody/exclusive-use and native ETH readiness remain pending. JS cannot guarantee zeroization of secret strings/objects; trusted host, no recording/tracing/concurrent mutation. Same-user hostile races/ACLs/backups are not certified. On any error keep source/partial destination and reconcile privately; never delete source or retry over existing outputs. No network/signing/funding/deployment/broadcast/repin or sealed evidence edits.
