> Public historical evidence for PR75 HEAD `c2735ea0d1ef108d68237d5d85800c10cd408e00`. Original review findings/commands are preserved; local paths may be redacted. Statements such as "not submitted" describe the original review stage. See README.md and SECURITY-INSPECTION.md for publication scope, exclusions and official COMMENT/PARTIAL disposition. Referenced artifacts not listed in SHA256SUMS were deliberately not published.

# TV1 — Independent security review PR75

## Disposition: FAIL trong phạm vi compatibility đã kiểm chứng

**HEAD reviewed:** `c2735ea0d1ef108d68237d5d85800c10cd408e00`.
**Expected/current Dev:** `ad92d11dab8c137830a6d78a47d94e4c8db861f1`.
**Actual merge-base/original toolkit:** `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`.

Phát hiện **F-02 MEDIUM/P2** đã tái hiện: normalizer báo thành công với source hợp lệ trong size limit nhưng output vượt limit của original exporter. Đây là lý do FAIL/đề nghị sửa trước acceptance, **không phải kết luận lộ key hoặc bypass authorization**. F-03 là consumer-compatibility limitation đã tái hiện; F-01 là CI coverage gap đã xác minh. Không sửa production code.

Không real-wallet, custody, backup, exclusive-use, funding hoặc deployment acceptance. Không push, tạo PR, submit review, approve hoặc merge. `GITHUB-REVIEW.md` chỉ là bản nháp local cho người dùng đọc.

## 1. Source verification

Fetch origin Dev và PR75 head mới nhất; GitHub API xác nhận exact expected HEAD/base. Review trong detached isolated `../source`; original toolkit được mở ở detached `../original` đúng01fe9d0 để kiểm cross-worktree thực tế. Working-tree contents/index ban đầu của TV1 không đổi. Shared repository chỉ được thêm objects/remote refs/worktree registrations phục vụ review; không commit hay staging.

PR có một commit và đúng8changed files,685additions/0deletions. Đọc toàn bộ tám file, implementation/tests/helpers mới, runbook/map/evidence của tác giả, shared preparation/export/validator, original test suite, pinned role-map parser và keystore loader. Đọc thêm ethers6.17.0 JSON-keystore/Wallet/mnemonic/KDF/parser và noble scrypt implementation liên quan. Không coi11PASS do TV4 báo là bằng chứng độc lập.

Danh sách file, history hai chiều, full patch, tree objects và digests: `SOURCE-PROVENANCE.md`, `provenance.txt`, `pr.patch`, `source-tree.txt`, `changed-files.sha256`. Dev tip không đồng nhất merge-base; thay đổi riêng của Dev không được hiểu nhầm thành PR rollback.

## 2. Findings

| ID | Severity | Đã quan sát | Kết luận |
|---|---|---|---|
| F-02 | MEDIUM / P2 correctness | Missing-address source1048576bytes → normalize exit0/output1048629bytes → original export exit1 PRIVATE_FILE_REQUIRED; first-over và exact-limit controls cũng chạy | Blocking compatibility defect tại normalize_sepolia_keystores.mjs:186-193; projected size không được budget theo original1MiB guard |
| F-03 | LOW compatibility limitation | Synthetic scrypt outsider thêm x-ethers one-byte mnemonic entropy: normalize0/export0/validate1 DEMO_UNLOCK_OR_ADDRESS_FAILED | Derived-account validation không tương đương full Wallet extension compatibility; fresh validator vẫn fail-closed; phạm vi rejection/hardening cần làm rõ |
| F-01 | LOW security assurance | Ba workflows xanh không chạy normalization suite; SC10 chỉ22legacy tests, thiếu path filters mới | Thêm focused suite/normalizer syntax check/matching filters; green CI hiện không chứng minh normalization regression coverage |

Exact locations, minimal fixture transformations, executable reproduction command, observed boundary results và recommendations nằm ở `FINDINGS.md`. Đã chạy `node ../evidence/independent-adversarial.mjs --repro-only` riêng và giữ `minimal-reproductions.log`. Script exit0 có nghĩa **đã tái hiện các defect bằng assertions**, không phải product compatibility PASS.

Không có independently reproduced key-disclosure, wrong-role/address acceptance, destructive overwrite, secret-output leakage, network/signing invocation hoặc fresh-validator bypass trong exercised synthetic scope.

## 3. Source-level security assessment

Chi tiết independent static reviewer: `source-security.md`. Tài liệu đó được giữ nguyên là **static-only**, mã finding F-1 trong tài liệu tương ứng F-02 của packet này; candidate C-1 tương ứng F-03 đã được coordinator kiểm động sau đó. Runtime evidence chỉ ở các logs/harness và `FINDINGS.md`.

### Confidentiality / password transport

- Utility chỉ dùng `decryptKeystoreJson`, không tạo signer hoặc gọi signing closure; lấy derived address để so role expectation. Key/account object không được return/log.
- CLI và entrypoint bắt buộc FD3/FD4. Descriptor phải FIFO và `/proc/self/fd/N` phải là anonymous `pipe:[id]`, không regular file/named FIFO/socket. Buffer4097bytes, password tối đa4096bytes, nonempty, strip một trailing LF/CRLF; buffer được fill0 khi xong.
- Mọi crypto/KDF/layout/binding check của9roles xảy ra trước password consumption/decrypt. Wrong passwords/mismatch nhận fixed error codes; outer exceptions chỉ xuất status/code/recovery.
- Harness scan cả stdout/stderr của success/failure theo synthetic passwords, private keys full/bare và mnemonic phrases; kiểm child invocation args/env không chứa generated secrets. Test transport dùng stdin→unexported shell variables→anonymous FD3/4, không secret argv/env/files. Không secret hit.
- Không đồng nghĩa zeroization: strings/decrypted values/ethers buffers còn phụ thuộc GC; core dumps/swap/ptrace/logging instrumentation và trusted shell/runtime là host assumptions đã documented. Không inspect credential stores hoặc process môi trường của người dùng.

### Filesystem / alias / overwrite / recovery

- Canonical absolute paths, supported Linux filesystem allowlist, nonsymlink directory components, ancestor non-writable-by-group/other (root sticky exception), outside-Git private layouts.
- Private dirs exact0700/own uid; files regular0600/own uid/nlink1/size cap. Final file open O_NOFOLLOW|O_NONBLOCK; pre/post-FD size/mtime/ctime/byte-count checks, UTF8 roundtrip. Expected map là public JSON với own uid/no write-by-others/single-link policy.
- Textual same/nested source-destination rejection; absent checks cùng nonrecursive mkdir và per-file O_EXCL|O_NOFOLLOW bảo vệ exclusive creation/no overwrite. Dangling destination symlink cũng bị từ chối.
- Source snapshots/re-layout được so lại sau KDF. Chỉ tạo destination sau đủ9role derived checks. Original source bytes không bị ghi; existing address copy giữ toàn bytes; missing-address chỉ insert metadata, crypto/encrypted payload giữ nguyên. F-02 chỉ ra size-budget incompatibility do insertion này.
- Partial write fault đã tái hiện giữa file B: giữ19bytes, C chưa có, source nguyên vẹn, retry từ chối existing destination. Không tự rollback/delete/resume, đúng runbook STOP/private reconciliation. File/group/root/parent fsync có trong success path; không certify hardware crash durability.
- Path checks không dirfd/openat2-anchored: same-user hostile mutation/ancestor replacement/ACL/bind mounts/casefold aliases không được chứng nhận. `source-security.md` nêu conditional bind-mount/casefold alias counterexample; chưa mount/reproduce và không gọi là in-scope runtime exploit. Root/malware/concurrent mutation nằm ngoài documented trusted-host model.

### V3 / crypto / role binding / malicious input

- Version3, no root plaintext privateKey/mnemonic, single crypto/Crypto container, AES128CTR/fixed ciphertext32bytes/MAC32bytes/IV16bytes; reject case-alias crypto keys trước ethers case-insensitive spelunk.
- Scrypt safe-integer/power-of-two N, r/p/dklen/product limits; PBKDF2 count/prf/dklen bound; salt hex1–64bytes. Sequential9decryptions. Huge/nonintegral/string/null/aliased params, invalid JSON/UTF8 tested fail-closed before password read; no expensive malicious KDF executed.
- KDF ceiling không phải exact whole-process memory ceiling hoặc strength certification; accepted maxima vẫn tốn tài nguyên, low-strength input có thể tương thích. Đây là inherited resource policy, không mới hạ KDF hay thêm tuning.
- Existing metadata address phải valid/nonzero/match expected; derived key address phải match cùng role. Exact9role map/role sets, distinct/nonzero addresses, chain11155111/sourcee17/owner binding qua original parser. Swapped encrypted A/B, wrong expected address, forged metadata/key và wrong bootstrap/demo passwords đã bị từ chối.
- Expected map authority vẫn là trusted public input, không human-identity/custody proof. Unknown extensions không được coi là đã scan mọi plaintext-secret field. Optional x-ethers semantics mismatch được tái hiện là F-03, không vượt được mandatory fresh validator.

## 4. Independent execution

Node ban đầu không có trong PATH (attempt exit127 được giữ), sau đó cài isolated official Node24.15.0 archive, SHA256 đối chiếu published manifest OK. npm11.12.1; locked `npm ci --ignore-scripts --no-audit --no-fund` exit0,30packages. Không lifecycle scripts hoặc lockfile edits. Không package vulnerability-feed audit.

Đã chạy:

1. `node --test tests/sepolia-keystore-normalization.test.mjs tests/sepolia-account-preparation.test.mjs` → **33/33 PASS**,0skip/fail, bao gồm11normalization +22original preparation; raw `focused-tests.tap`.
2. `node --check` new CLI/helper/test; original public expected-map schema validation → PASS, `syntax-public-map.log`.
3. Final `node ../evidence/independent-adversarial.mjs` sau last harness edit → **13baseline groups PASS**, tiếp theo **F-02/F-03 confirmed**; raw `independent-tests.log`. Independent guard chặn network/signing APIs và SigningKey.sign; không attempt.
4. Final minimal `node ../evidence/independent-adversarial.mjs --repro-only` → exact size boundaries và malformed x-ethers defect cùng tái hiện; `minimal-reproductions.log`.
5. Independent pinned byte comparisons →10reviewed modules giống exacte17 và3original toolkit modules giống01fe9d0; `pinned-compatibility.log`.

A–L mapping, commands/environment, original worktree setup, artifact semantics, limitations và initial test-harness-only correction nằm ở `INDEPENDENT-TESTS.md`. Initial failed path-traversal assertion do path.join tự canonicalize đã được sửa trong harness; toàn harness chạy lại. Không được hiểu initial test bug là production defect. Hai defect sau đó là input hợp lệ/hostile-extension fixtures khác, được tái hiện riêng và xác nhận thật.

## 5. Actual GitHub Actions verification

Ba runs associated với exact reviewed HEAD đều success:

- [TV4 CI47073351968](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351968):10execution jobs success, publication skipped.
- [SC10 account preparation47073351957](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351957):1job success, **22legacy preparation tests**, không normalizer suite/check.
- [Foundry fallback47073351838](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/47073351838):1job success; actual OCI fallback/attestation/extraction, Foundry1.8.5;182contract tests/9suites pass,2installer tests pass.

**Checkout thực tế trong logs/artifacts là merge candidate `db182521eee4a91bb71acba72f38d2ffc0bb670c`, không standalone reviewed HEAD.** API Git parents xác nhận đúng expectedDev + reviewedHEAD. Job metadata head_sha là reviewed HEAD, nhưng không được nhầm metadata với checkout.

Full raw APIs/job statuses/logZIPs/extracted logs/artifact commit markers, actual commands/results và deployment comparison ở `ci-raw/` + `ci-compatibility.md`. Coordinator đã kiểm trực tiếp raw head/run/job identities, SC10 checkout/test command/count và merge parents. Không local-rerun broad TV4/Foundry/backend/benchmark suites; chỉ kiểm historical actual run evidence theo yêu cầu. Không suy diễn remote green thành kiểm chứng security properties chưa test. F-01 là omission đã xác minh.

## 6. Deployment compatibility

Năm contract sources,10pinned deployment modules, Foundry/dependency gitlink pins byte-identical giữa reviewedHEAD/currentDev/merge-base/deploymente17. Original preparation/export/validator3modules byte-identical HEAD/Dev/01fe9d0. Không đổi guards hoặc deployment pin.

Governance locked parameters giữ nguyên: threshold50GOV, quorum20%/1000GOV (=200), voting delay60s/period300s, timelock120s. Bootstrap GOV A/B/C/D=400/300/200/100; BUD20000 cho funding, Treasury seed10000. Treasury admin/spender vẫn Timelock, Governor proposer/executor/canceller, deployer admin renounce theo original sequence. Deployment manifest source/provenance/script hashes/accounts/config/contracts/receipts/transactions, K2 và fail-stop journal contract không đổi. Exact locations/hashes: `ci-compatibility.md`, `ci-raw/compatibility-hashes.json`.

Normal-path synthetic normalization→**original detached01fe9d0 export→original validation** đã pass. Đối với F-02/F-03, không thể khẳng định normalized output nói chung tương thích mọi accepted source. Quy trình Sepolia vẫn cần source/map pin, fresh original validation và explicit user/owner authorization độc lập; metadata normalization không là bước deployment/funding/signing.

## 7. Remaining risks / limitations / acceptance boundary

- Chỉ synthetic keys/credentials tự tạo trong temporary dirs; test cleanup không đụng human files. Không human-wallet search/read/copy/decrypt, credential-store access, real-account edits/publish.
- Chỉ source/dependency/GitHub evidence downloads có network; tested flows không live RPC/ký/broadcast/deploy. Guard không phải kernel sandbox hoặc compromised-dependency proof.
- Không foreign-uid dynamic test ở an unprivileged uid; ownership predicate chỉ review tĩnh. Không ACL audit, mount/casefold alias execution, hostile race proof, core/swap forensics hoặc ENOSPC/power-loss matrix.
- KDF policy review + invalid-input rejection không là max-cost benchmark hoặc password-security certification. JS zeroization không bảo đảm. Pipe writer cần close; không deadline enforcement.
- Original encrypted bytes được bảo toàn theo insertion contract; tổng hash missing-address output đương nhiên đổi. Không claim mọi external JSON parser có cùng duplicate-member behavior.
- No real cast interactive generation/recovery, human map derivation, custody/exclusive-use/backup, ETH funding hoặc on-chain manifest acceptance.

## 8. Evidence packet index

- `REPORT.md`: disposition/assessment/limits (this file).
- `SOURCE-PROVENANCE.md` + raw provenance/patch/tree/hash files.
- `source-security.md`: independent static security analysis (preserved static-only).
- `FINDINGS.md`: final severity, confirmed vs conditional status, exact locations, repro and recommendations.
- `independent-adversarial.mjs`, `independent-guard.mjs`: actual synthetic test scripts; no production edits.
- `INDEPENDENT-TESTS.md`, raw install/focused/adversarial/minimal/syntax/compatibility logs.
- `ci-compatibility.md` + `ci-raw/`: actual GitHub run identities, jobs/logs/artifacts, test scope and deployment comparisons.
- `GITHUB-REVIEW.md`: local proposed request-changes review; not submitted.
- `SHA256SUMS`: recursive inventory of every evidence file except itself; detached inventory digest stored alongside the packet. Verify using `sha256sum -c SHA256SUMS` from evidence directory.

**Không sửa lỗi trong review này. Đề nghị xử lý F-02 và bổ sung CI regression gate; review lại exact new HEAD trước acceptance. Mọi GitHub publication/approval/merge chờ người dùng cho phép.**
