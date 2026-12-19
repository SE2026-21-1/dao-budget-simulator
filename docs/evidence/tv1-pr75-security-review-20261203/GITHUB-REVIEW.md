> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# Proposed GitHub review — NOT SUBMITTED

PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/75
Reviewed HEAD: `c2735ea0d1ef108d68237d5d85800c10cd408e00`
Expected Dev: `ad92d11dab8c137830a6d78a47d94e4c8db861f1`
Disposition: **FAIL — reproduced original-exporter compatibility defect (F-02).**
Proposed review action: **REQUEST_CHANGES**, local draft only. Nothing submitted.

## Proposed review body

TV1 đã independent security review trong isolated worktrees; HEAD/Dev khớp yêu cầu, merge-base thực tế `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`.

**F-02 / MEDIUM / P2 — blocking compatibility defect:** `scripts/normalize_sepolia_keystores.mjs:186-193` chèn53bytes nhưng không tính vào file-size budget. Source missing-address V3 hợp lệ1048576bytes được normalizer chấp nhận (exit0, rolesVerified9), output1048629bytes, rồi **original exporter01fe9d0 từ chối** `PRIVATE_FILE_REQUIRED`. Tái hiện cả control1048523→1048576 (export pass), first-over1048524→1048577 (export fail), source1048577 (normalize reject). Source bytes không đổi. Cần kiểm projected output size trước decrypt/tạo destination, giữ nguyên byte-preservation và original consumer guard; thêm boundary regression.

**F-03 / LOW — reproduced optional-extension compatibility limitation:** thêm `x-ethers.version=0.1`, English locale/default path,16-byte zero counter và one-byte `mnemonicCiphertext=00` vào synthetic scrypt outsider. Normalize và original export exit0, nhưng original validation exit1 `DEMO_UNLOCK_OR_ADDRESS_FAILED` vì mnemonic entropy một byte không hợp lệ. Derived account/MAC vẫn đúng. Fresh validation fail-closed; không có authorization bypass. Cần làm rõ/harden phạm vi extension validation; không strip crypto/extensions để né lỗi.

**F-01 / LOW — CI gap:** `.github/workflows/sepolia-account-preparation.yml:5-13,32-38` thiếu normalizer/test/helper/map mới trong path filters và không chạy11normalization tests hoặc normalizer syntax check. SC10 hiện chỉ chạy22legacy preparation tests. Thêm focused suite/check/filter tương ứng.

Đã chạy locked install Node24.15.0/ethers6.17.0; focused suites **33/33 PASS**, independent baseline **13nhóm PASS** (A–L), rồi full harness và minimal `--repro-only` tái hiện F-02/F-03. Characterization script exit0 là **xác nhận bug**, không phải product acceptance. Không sửa production code.

CI runs đúng HEAD-associated: [TV4](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351968), [SC10](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351957), [Foundry fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351838), đều success. Checkout thật `db182521eee4a91bb71acba72f38d2ffc0bb670c` (parents đúng Dev+HEAD); không workflow nào test normalization. Fallback thực sự dùngOCI/Foundry1.8.5 và182contract tests pass.

Năm contracts, mười pinned deployment modules, governance/treasury/bootstrap distribution và deployment manifest contract không đổi. Normal-path synthetic output tương thích original toolkit; không thể khẳng định mọi accepted input tương thích vì F-02/F-03.

Không thấy key disclosure, wrong-role acceptance, overwrite hoặc network/signing invocation trong exercised scope. Chỉ synthetic credentials, không human keystore/RPC/ký/broadcast/deploy. JS zeroization, same-user TOCTOU, ACL/mount aliases và crash durability vẫn là giới hạn đã nêu; foreign-owner predicate chỉ kiểm tĩnh. Không real-wallet/custody/funding/deployment acceptance.

## Proposed inline comments (not submitted)

### Primary: scripts/normalize_sepolia_keystores.mjs:190

> [P2] Budget the inserted53bytes against the original consumer's1MiB limit before creating output. A valid1048576-byte missing-address synthetic store normalizes successfully to1048629bytes, but unchanged original exporter01fe9d0 rejects it with PRIVATE_FILE_REQUIRED. Confirmed also at the first-over boundary1048524→1048577. Please reject projected oversize before decryption/destination creation and cover exact-limit/first-over-limit behavior without weakening the original guard or rewriting preserved bytes.

### CI: .github/workflows/sepolia-account-preparation.yml:38

> Include tests/sepolia-keystore-normalization.test.mjs, normalizer CLI syntax check, and matching path filters. Exact-HEAD-associated run47073351957 only ran22legacy preparation tests; none of the three green workflows ran the11new tests.

### Advisory: scripts/normalize_sepolia_keystores.mjs:164

> decryptKeystoreJson-derived address success is not identical to Wallet.fromEncryptedJson consumer compatibility for optional x-ethers metadata. A one-byte mnemonic ciphertext can pass normalization/export but fail fresh original validation. Keep fresh validation mandatory and clarify/reject malformed supported extension semantics; this is not a fresh-validator bypass.

No GitHub write, review submission, approval, push or merge was performed. User authorization is required before any such action.

