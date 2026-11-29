# TV4 PR67 review — 2026-11-29

**Disposition: no blocking code findings; recommend approval of offline toolkit scope only.** Parent owns the approval/merge decision. No public review, push, commit, signing, RPC, funding or broadcast performed.

Record này là subreview trước public disposition. Parent sau đó đăng APPROVED6101140988
và merge commit498fcf5; [kết luận chung](../acceptance.md) phân biệt hai thời điểm.
Raw producer files có tên `*.log` được publish byte-exact dưới tên `*.txt` cùng basename;
verification.json giữ tên producer gốc, không đổi checksum hoặc raw nội dung.

Reviewed all 12 files in `origin/Dev...HEAD`: HEAD `01fe9d0d652d02417d87eb871cbd24d0a35eda5a`, base `f15f19252957d9ca37b424facdbb13afc8da0b05`. Reviewed root package manifest, pinned loader/parser/import closure, existing public-map smoke and the captured current PR reviews/comments in `/tmp/tv4-audit-20261129`. Review and inline-comment arrays were empty; issue comments contained Netlify preview and TV1 CI handoff.

## Findings and scope

- Owner/mode checks, Linux filesystem allowlist, component/final symlink rejection, regular-file/single-link checks and nonblocking FIFO rejection are appropriate for the documented trusted-host, nonconcurrent workflow. This does not certify ACLs, backups or hostile same-user/concurrent mutation resistance.
- Exclusive file/directory creation preserves existing wallets and metadata. Missing/truncated/partial outputs cannot pass; incomplete export is intentionally not auto-repaired or deleted.
- Passwords use inherited distinct FD numbers >=3; original loader caches the bootstrap password. Errors are sanitized, public output contains no keys/passwords, and signing closures are never invoked. JS memory zeroization is not guaranteed.
- Exact public map has nine distinct nonzero roles; deployment config has only six bootstrap roles. Demo caller/recipient/outsider stores remain separate. BUD `funding` role does not establish a native ETH funder.
- All ten reviewed deployment modules and package-lock match immutable source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`. No module pins, APIs, implementation, tests, workflows or guide were changed. No additional tests were warranted by an uncertain consumer-visible finding.
- LSP reports no configured language servers; no exported API changes were needed.

## New local verification

Environment: Linux x64, uid1000, ext-family `/tmp`, Node24.15.0, locked ethers6.17.0. Node24 selected via `/home/ptdung/.nvm/versions/node/v24.15.0/bin` on PATH.

| Command | Outcome |
|---|---|
| Initial `node --input-type=module` dependency/version probe | Exit1, `ERR_MODULE_NOT_FOUND`: isolated worktree initially had no dependencies; not a product failure |
| `npm ci --ignore-scripts --no-audit --no-fund` | Exit0; 30 locked packages installed, `npm-ci.log` |
| `node --test --test-reporter=tap tests/sepolia-account-preparation.test.mjs` | Tool deadline60s interrupted run after 16 completed PASS results; no final suite exit/result. Preserved unmodified `focused.log`; not claimed as a 22-test suite PASS |
| `node --test --test-reporter=tap --test-name-pattern='^(private paths,\|interrupted or partial\|truncated encrypted\|unwritable parent\|keystore KDF/cipher\|CLI help)' tests/sepolia-account-preparation.test.mjs` | Exit0, remaining6 PASS/0 FAIL/0 SKIP; `focused-remaining.log` (regex uses plain `|` alternation, not escaped shell pipes) |
| `node --import ./tests/helpers/sepolia-preparation-guard.mjs --test --test-reporter=tap --test-name-pattern='^public role map locks chain, source, owner and distinct nonzero accounts$' tests/smoke/sepolia.test.mjs` | Exit0, 1 PASS/0 FAIL/0 SKIP; `public-map-smoke.log` |
| SHA256 + `git show e17ef61:...` byte comparisons | Exit0; 10/10 modules equal and package-lock equal, recorded in `verification.json` |

All22 account test cases have completed PASS across the interrupted prefix and remaining-case run; this is **not** a single uninterrupted suite PASS. No full suite/security campaign rerun. Tests generated/decrypted only disposable ephemeral fixtures; the interrupted run's leftover disposable fixture directory was removed. No real TV4 keys/wallets were created, accessed or decrypted.

## Historical/CI evidence, not rerun or newly verified

The existing sealed `sc10-account-preparation-20261128` packet reports historical local22+1 PASS. Captured TV1 comment reports CI run46162968586 SUCCESS/22 PASS on merge candidate `e918e258d07b94c67f207df509b9026bbec4cd07` with this PR HEAD and base above; this review did not independently download that CI raw log. Neither historical nor CI evidence is represented as new local evidence.

## Manual and authorization limits

Interactive `cast wallet new` generation/hidden prompts remain **not end-to-end verified** in the agent terminal. Native Windows/NTFS ACL validation is unsupported and not run; WSL must use an approved Linux filesystem, not `/mnt/c`. No actual custody/exclusive-use, backup, native ETH funder/balances/nonces/gas, live caller signing or deployment authorization was established. Issue20 remains blocked pending those separate gates; toolkit compatibility is not live readiness.
