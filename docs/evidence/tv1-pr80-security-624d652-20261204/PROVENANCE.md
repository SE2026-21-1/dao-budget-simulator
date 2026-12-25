# PR80 independent TV1 source provenance

GitHub read-only fetch/API observation is recorded in `raw/observed-at.txt`, `source.json`, `raw/pr-api.json`. Exact HEAD `624d652c9c88d2e9d1079ae354c93d60d14b9ba7`; base/origin Dev `89a3f790c7d4995e51ca459bd3cc5f6c2e555a10`; 1 commit, 9 files; tree `0ce3724b34e51de7845f67b6802789b015544b82`. No additional HEAD delta at observation. PR Draft; Issue20 OPEN (`raw/issue20.json`). No GitHub mutation performed.

Isolated detached worktree: `/tmp/dao-pr80-tv1-review`. Original `feature/tv1-sc06`, current worktree and existing evidence were not edited. `git fetch origin Dev pull/80/head` only updates fetched public refs. No production source changed. Deployment source remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; public-map pin `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`, operator dung0611. These pins are checked in source; no human map/secret file was opened.

Complete PR description: `source.json`; exact patch: `raw/exact.diff`.

## Reviewed delta inventory

| Path | Delta | Review purpose |
|---|---:|---|
| `.github/workflows/sepolia-account-preparation.yml` | +23 | Trigger filters, checkout provenance, exact test selector |
| `docs/sc10-native-funding-human.md` | +159 | Human trust/approval, FD3, expiry, source and no-resend procedure |
| `docs/sc10-native-funding-reconciliation.md` | +178 | Sanitized export, fresh suffix authority and canonical proof |
| `docs/sepolia-deployment.md` | +13 | New readiness-vs-authority language only |
| `scripts/fund_sepolia_native.mjs` | +398 | Secret/authorization/envelope/journal/send/K2 orchestration |
| `scripts/prepare_sepolia_native_funding.mjs` | +223 | Public read-only proposal, source/map/basis bindings |
| `scripts/reconcile_sepolia_native_funding.mjs` | +308 | Read-only canonical identity, contiguous prefix, unsigned suffix |
| `tests/sepolia-native-funding.test.mjs` | +542 | Producer coverage, not independent evidence until executed here |
| `tests/sepolia-native-funding-reconciliation.test.mjs` | +417 | Producer reconciliation coverage |

Relevant existing interfaces read solely to establish the new callers' semantics: `scripts/sepolia_cli.mjs` journal/options; `governance_sepolia.mjs` requireSepolia/submitSignedTransaction/waitConfirmed; `receipt.mjs` receipt polling/status; governance_local RPC creation and imported role/project interfaces as needed. No historical acceptance or contract re-review. No broad suite. Caller inventory: funding CLI and two scoped producer files; preparation CLI; reconciliation CLI and its scoped tests. LSP attempted (`raw/lsp-references.log`), unavailable for .mjs; caller text search used as fallback.

## Environment

Initial PATH had no node/npm (exit127 retained in `raw/environment-install.log`). Downloaded official Linux x64 Node24.15.0 archive, compared SHA256 against Node distribution SHASUMS256, installed under `/tmp/pr80-runtime`. Locked `npm ci --ignore-scripts --no-audit --no-fund` completed, 48 packages, Node v24.15.0/npm11.12.1 (`raw/runtime-install.log`). Dependencies were installed before network blocking; tests run under `offline.py` libseccomp socket denial inherited across fork/exec. Parent and exec-child EPERM proof: `raw/network-guard.log`. No live RPC or real account. Synthetic disposable wallets only; private bytes/raw signed bytes are neither written to review logs nor publication evidence.
