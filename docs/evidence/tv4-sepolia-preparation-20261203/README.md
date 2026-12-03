# TV4 — Sepolia local preparation, 03/12/2026

**LOCAL PREPARATION PARTIAL; ISSUE20 OPEN/BLOCKED. NO RPC/WALLET/SIGNING/DEPLOYMENT.**
Owner/operator dung0611; deployment preparation **e17ef61a8a51518005c38b0808cdc06fe7a68bbf** unchanged. Toolkit **01fe9d0d652d02417d87eb871cbd24d0a35eda5a** has a different purpose; backend **ad92d11dab8c137830a6d78a47d94e4c8db861f1** includes PR72 but does not repin contracts.

## Environment and source

- [environment.txt](environment.txt): ptdung/Linux7.0.0-44-generic/x86_64/ext4, Node24.15.0/npm11.12.1, forge/cast/anvil1.8.5. No WSL /mnt/c/private directory contents accessed.
- [checkouts.txt](checkouts.txt): three independent detached exact checkouts. Original working tree/branch/HEAD/uncommitted work preserved. Documentation branch `docs/tv4-sepolia-preparation-20261203` starts from existing TV4 docs2d512016f2fdd0f383cfe337c2afceffadd4b0d3; it is NOT a deployment candidate or PR70 merge to Dev.
- [foundry-pin.txt](foundry-pin.txt): repository helper verifies Foundry1.8.5, no changed versions/guards. [submodules-install.txt](submodules-install.txt) and [submodule-status.txt](submodule-status.txt) retain exact recursive Git revisions; direct forge-std f3dae6e6/OpenZeppelin c64a1edb match foundry.lock.
- GitHub authenticated user dung0611, repository WRITE. No OAuth/settings change. Complete current Issue20/comments reread, then comments rechecked after preparation: latest peer comment7337352097 is still synthetic-importer-only readiness. No actual public packet found in that scope.

## Commands actually run

Exit codes below are observed; [exits.txt](exits.txt) is the generated ledger. Install commands used nvm24.15.0; package locks were not rewritten. No tests that create/decrypt ephemeral wallets were executed.

| Scope/command | Result/exit | Raw output |
|---|---|---|
| Toolkit `bash .github/actions/install-foundry/verify-versions.sh` | PASS/0 | [foundry-pin.txt](foundry-pin.txt) |
| Toolkit `npm ci --no-audit --no-fund` | PASS/0 | [toolkit-install.txt](toolkit-install.txt) |
| Toolkit `node scripts/prepare_sepolia_accounts.mjs --help` | PASS/0, help only | [prepare-help.txt](prepare-help.txt) |
| Toolkit `node scripts/validate_sepolia_accounts.mjs --help` | PASS/0, help only | [validate-help.txt](validate-help.txt) |
| Deployment `npm ci --no-audit --no-fund` | PASS/0 | [deployment-install.txt](deployment-install.txt) |
| Deployment `git submodule update --init --recursive` | PASS/0 | [submodules-install.txt](submodules-install.txt) |
| Deployment first `forge build` | **INCOMPLETE**: enclosing setup job timed out180s; build exit not observed | [forge-build.txt](forge-build.txt), compiler had started84files |
| Deployment `forge build --locked --threads 1 contracts/GovernanceToken.sol contracts/BudgetToken.sol contracts/Treasury.sol contracts/BudgetGovernor.sol contracts/ITreasury.sol` | PASS/0,56files, compiler6.91s | [forge-contracts-build.txt](forge-contracts-build.txt), warnings retained |
| Deployment `python3 scripts/check.py` | PASS/0: SC01 ABI/calldata/hash/proposalId | [abi-check.txt](abi-check.txt) |
| Offline `loadProject` + full shared ABI comparison for GOV/BUD/Treasury/Timelock/Governor | PASS/0 | [artifact-provenance.json](artifact-provenance.json) |
| Offline pinned Git blob/source/ABI/lock comparisons | PASS/0 | [artifact-git-source-check.json](artifact-git-source-check.json) |
| Offline SHA256/equality of10reviewed toolkit modules vs e17 | PASS/0, bytes only | [toolkit-module-compatibility.json](toolkit-module-compatibility.json) |
| Backend `npm ci --no-audit --no-fund` | PASS/0 | [backend-install.txt](backend-install.txt) |
| Backend `node --import tsx indexer/cli.ts --help` | PASS/0, before RPC/Pool | [indexer-help.txt](indexer-help.txt) |
| Backend `node --import tsx indexer/be06/cli.ts --help` | PASS/0, before RPC/Pool | [be06-help.txt](be06-help.txt) |
| Existing-server libvirt state + agent-only SSH/strict host key, timeout5s | VM **shut off**; SSH timeout/255, remote commands did not execute | [server-readonly.txt](server-readonly.txt) |

Production scope avoids compiling unrelated test contracts; compiler0.8.37+commit.f401782d, Osaka, optimizer200 and locked dependencies unchanged. No assertions/finality/timeouts were weakened. This is artifact preparation, not Foundry campaign execution. `loadProject` was called as a read-only library; no deployment entrypoint, signer loader or signing closure was invoked. Five full shared ABIs match compiler ABIs; source bytes also match exact Git blobs. Runtime templates are **unpatched**, not actual deployed runtime.

## Human-only work — commands prepared, not executed

Use [the existing account guide §§1–3](../../sepolia-account-preparation.md) at a trusted private terminal: verify exact prepared toolkit checkout; initialize a NEW private set; generate six bootstrap and three demo encrypted keystores with pinned cast hidden prompts; export public map; offline unlock/address-check through inherited FD3/4; checksum raw public accounts.json. Never execute its optional historical wallet-test section merely for this preparation.

Only existence was checked for standard20261128/20261203 private-set paths; neither existed at observation. No directory was initialized, listed, read, deleted or overwritten. If a set exists when the custodian starts, STOP and reconcile privately. The operator is not automatically custodian. This guide's simple workflow requires an explicitly consenting single six-bootstrap custodian; distributed custody needs separate coordination, not changed guards.

Return only unchanged **public accounts.json**, raw-file SHA256, sanitized `OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED` result, and public readiness:

- [Custody/caller template](../../examples/sepolia-custody.template.json): six role custodians, backup/exclusive-use/unlock/address-validation confirmations; caller separately. UNKNOWN/PENDING is not confirmation.
- [Native ETH template](../../examples/sepolia-native-eth.template.json): native funder address or legitimate source/faucet, responsible human and per-sender plan for A/B/C/D/funding/deployer/caller. `funding` is the BUD holder, not automatically native ETH funder. No balance/nonces/estimates observed: UNKNOWN, not0.
- No private key/seed/password/keystore/config/private path/raw signed transaction. Do not upload encrypted bundles or their contents. Do not reformat the public map after sealing its digest.

## Backend preparation and boundaries

[Existing BE06 runbook](../../be06.md#sepolia-issue20--chuẩn-bị-ứng-dụng-không-chạy-deployment) now covers actual current code: Sepolia manifest importer → four raw roles → generated database id → fifth governance_token metadata row + verified governance_config → worker/API serving gate. BE06 createMetadata alone inserts four rows; successful synthetic parse/rebuild is not five-role/API acceptance.

[Indexer config](../../examples/sepolia-indexer.template.json), [API env](../../examples/sepolia-api.template.env) and [registration readiness](../../examples/sepolia-registration.pending.json) are deliberately **not runnable**. Addresses/start blocks/name/DB id/H/hash/governance fields are pending, not substituted from Anvil. DATABASE_URL/API_CURSOR_SECRET are absent; operator injects privately only on an approved separate backend service/DB. API has no --help handler; its main entrypoint was not run.

[Final static validation](validation.txt) covers public template invariants, offline rejection by actual current parser, Bash syntax-only checks of human commands, local relative links and whitespace/conflict markers. It does not create accounts or contact RPC/PostgreSQL. The generated validation log records its own exit; no real-chain readiness is implied.

## Remaining gates

| Gate | Status | Required owner/input |
|---|---|---|
| Public nine-role map + raw SHA256 | BLOCKED | dung0611/custodian supplies actual public output |
| Six bootstrap custody/backup/exclusive-use and fresh unlock/address readiness | UNKNOWN/PENDING | Human custodian confirmations, never secret material |
| Caller readiness | UNKNOWN/PENDING | Caller custodian independently confirms |
| Native ETH funder/source + per-sender actual budget | UNKNOWN/PENDING | Funder/responsible human + authorized actual-map observations |
| Conditional public RPC chain/balance/latest-pending nonce | NOT RUN | Valid public map must first activate existing limited read-only grant |
| Estimates/fees/sign/fund/deploy/broadcast | NOT AUTHORIZED/NOT RUN | Separate explicit approval tied to exact source/map/K2/caps/budget/stop rules |
| Actual manifest/receipt → registration → PostgreSQL/indexer/API | BLOCKED | Later audited actual deployment + separate backend access/application grant |
| Existing server | BLOCKED | Operator must restore/authorize access; this run did not start/restart VM or alter Anvil/DB/volumes/tunnel/domain |

Planning0.12ETH/1gwei and17bootstrap+7demo tx are not funded-balance proof. Native funding transactions/costs are separate. No source repin, production/release/tag, OpenStack/Terraform recreation, approval impersonation, historical/sealed evidence edit or campaign rerun.
