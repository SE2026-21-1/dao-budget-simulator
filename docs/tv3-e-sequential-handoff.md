# TV3 → TV4 — E sequential / frontend handoff

**Preparation only; live deployment and cutover HOLD.** This checklist does not
adopt an E policy, authenticate a key, grant custody/activation, authorize funding,
signing/broadcast, or change infrastructure. Stop C optimization. The
[E decision request](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7917430555)
has [TV3 scoped design ACCEPT](https://github.com/SE2026-21-1/dao-budget-simulator/pull/138#pullrequestreview-6443835310),
also [recorded on #20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7918238348).
That is not policy adoption or approval of the offline prototype as an operator
runner. Preserve existing policy, clock/checkpoint decisions and historical
UNKNOWN/HOLD. No new architecture or requirement reduction.

## 1. Source, evidence and release identity

| Evidence | Disposition / exact identity |
|---|---|
| Current remote Dev observed 21 Dec 2026 | `a612c025c6c87a399d10b92ac8e9f89f6e34157d`, merge of [PR130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130), reviewed head `4b9db029f3c7e8be9bc63bc5784f68ba62c69323`; do not redo this integration |
| Actual Dev-push CI | [TV4 CI #665 / 50830230751](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50830230751): completed SUCCESS, all 11 jobs SUCCESS including image publication; [frontend CD security](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50830230831) and [Foundry fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50830230864) SUCCESS |
| Other checks on that SHA | [TV4 CI 50830246980](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50830246980) is **pull_request**, SUCCESS with publish SKIPPED; not the Dev-push publication. Other PR SC10/What-if checks passed; Netlify neutral/success checks are not OpenStack gates |
| Historical E contract source | `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; not the current Foundry deployment, Dev, application, helper, workflow blob or artifact SHA |
| Frontend production tree in the 21 Dec snapshot | Unchanged from `a612c025c6c87a399d10b92ac8e9f89f6e34157d` by this PR; tests, Docker build inputs and evidence are not a new production source pin |
| Eligible existing application artifact | Dev-push **50830230751 / run 665**, artifact **17451315396**, `tv4-frontend-a612c025c6c87a399d10b92ac8e9f89f6e34157d`, **655550 bytes**, expires **2027-01-04T15:11:03Z**, original ZIP SHA-256 **`9936e90f1bf68b6e150a3c177c4d8928727bd7562947c08dee3a9e3b1f7ab660`**; workflow blob **`721ef7cf07e718f9b4f72aa680c217d6aa982211`**. Downloaded by ID: ZIP digest MATCH, all ten dist-file checksums OK, `commit.txt` exact a612c02 and runtime mode `required`. This identifies a candidate, not activation permission |
| Existing source/synthetic evidence | PASS within exact-source scopes: [independent E review and evidence](evidence/tv3-e-sequential-20261221/README.md), separate real local browser/worker/API workflow and targeted frontend regression; not live Sepolia. Prototype FR03/manifest boundaries remain below |
| Live SC10-B/C / FE/BE / rollback | **HOLD — actual accepted deployment bundle, strict BE06, healthy Sepolia API, matching UI and same-deployment live rollback absent from this handoff** |

Recent Dev integration order: #119 `fa368e5` → #120 `e56cb65` → #121 `4dd419f`
→ #122 `56bc3cd` → #123 `8a9f02d` → #124 `c699db3` → #130 `a612c02`.
Unmerged PRs below are not part of Dev merely because their checks passed.

### Existing pipeline build and checksum procedure

- [ ] In CI at the selected exact source, use Node **24.15.0** and locked root
  and frontend dependencies: `npm ci`, `npm ci --prefix frontend`; frontend
  test/lint gates precede `VITE_CONTAINER_RUNTIME=1 npm run build --prefix frontend`.
  Build output is **`frontend/dist/`**. Follow the existing
  [CI frontend job](../.github/workflows/ci.yml), not a separate hosting build.
- [ ] CI records `reports/commit.txt`, `event-sha.txt`, versions,
  `runtime-mode.txt=required`, and
  `(cd frontend/dist && find . -type f -print0 | sort -z | xargs -0 sha256sum) > reports/dist.sha256`.
  Its artifact is `tv4-frontend-<FULL_SHA>`, containing `frontend/dist/` and
  reports. Upload is `always()`: existence alone is **not** a passing build.
- [ ] TV4 independently verifies trusted repository/workflow ID/path/blob,
  **successful completed Dev push**, exact source, all required jobs, artifact
  ID/size/expiry and API `sha256:` digest. Download by artifact ID, compare
  `sha256sum` of the original ZIP, then in isolated extraction run
  `(cd frontend/dist && sha256sum -c ../../reports/dist.sha256)`.
  A local build or PR artifact is not an eligible deployment artifact.
- [ ] Review the new frontend policy explicitly; no `latest`, automatic pin
  change or backend trust-pin update. PR130 candidate runtime blob was
  `24b28a17d8173f94c6d37bc5c0b61643c546048a`; if config source changes, review
  its new exact blob and candidate agent pin separately. Source merge does not
  reinstall the agent. The existing example pin is not the final E pin.
- [ ] Keep original ZIP digest distinct from served-tree hashes: the CD agent
  injects approved public runtime and release metadata. Record `/release.json`
  plus agent-controlled tree identity; do not claim served bytes equal the ZIP.

## 2. Actual deployment intake — before live runtime

- [ ] **Foundry is the current deployment route; Option B is retired.** TV1/TV4
  hand over the actual reconciled six funding receipts and all 17 deployment
  receipts with canonical K2 (two descendant blocks, not consensus finality),
  retained history, exact deployment source and final role/runtime audit. The
  [Foundry exporter on reviewed Dev](https://github.com/SE2026-21-1/dao-budget-simulator/blob/b5df5ae6f4cac414bb559b9352dd7e16f55b6d47/scripts/foundry_export_manifest.mjs)
  produces a standalone manifest, not a strict BE06 bundle. The
  [7-vs-6 `testnetScripts` mismatch](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-8065850881)
  blocks post-deployment export at the reviewed Dev SHA; TV1/TV4 own the fix.
  Preserve the actual deployment source separately from any later exporter SHA.
- [ ] The [legacy SC10 exporter](../scripts/sc10_manifest_export.mjs) and strict
  BE06 v1 bundle bind the original e17 deployment source and history. Do not
  rerun the retired route, relabel a Foundry manifest as an e17 bundle, or use
  standalone `--manifest` as a bypass. **HOLD for a TV1/TV4 Foundry handoff and
  a TV2-reviewed strict intake that accepts its actual provenance** before
  frontend runtime preparation. The legacy v1 integrity contract remains:
  `complete.json`, status `COMPLETE`, and exact lengths/SHA-256 for
  `manifest.json`, `proof.json`, `provenance.json` and the five full ABIs.
- [ ] Verify actual manifest chain `11155111`, `mode=SEPOLIA`,
  `status=DEPLOYED_K2`, `confirmations="2"`, approved source/provenance,
  `scanFromBlock` at the first CREATE and all 17 operation/receipt identities.
  Each of the five `contracts` records has `address`, `deploymentBlock`,
  `transactionHash` and `abiVersion`:

  | Manifest key / full ABI | ABI version | Public address env |
  |---|---|---|
  | GOV / `GovernanceToken` | `sc02-governance-token-v1` | `VITE_GOV_TOKEN_ADDRESS` |
  | BUD / `BudgetToken` | `oz-5.4.0-erc20` | `VITE_BUD_TOKEN_ADDRESS` |
  | Treasury / `Treasury` | `sc01-itreasury-v1` | `VITE_TREASURY_ADDRESS` |
  | Timelock / `TimelockController` | `oz-5.4.0-timelock` | `VITE_TIMELOCK_ADDRESS` |
  | Governor / `BudgetGovernor` | `oz-5.4.0-governor` | `VITE_GOVERNOR_ADDRESS` |

- [ ] Check five distinct nonzero addresses; constructor/creation receipts,
  blocks/hashes, compiler/source/full-ABI identities and actual code normalized
  only at legitimate immutable references. Audit Treasury admin/spender only
  Timelock; Timelock self-admin, only Governor proposer/executor/canceller;
  no zero-address open executor or deployer temporary admin. Verify delegation,
  configured clock/delays and seed. Browser code-existence/linkage is not this audit.
- [ ] Once TV2 has accepted the Foundry-compatible path, require strict BE06
  integrity/provenance checks, not a legacy `--manifest` bypass. For v1 these
  are [`--manifest-bundle` and `--bundle-provenance-sha256`](be06.md#sepolia-complete-public-export-intake).
  On a separately authorized **new empty target DB**, rebuild/export/compare
  against the same accepted bundle at explicit `--at H`.
  Require `sourceAudit.height ≤ H ≤ head−2`, fresh original anchors/receipts,
  compare equal, five registered roles and durable `be06Verification=verified`.
  Retain failed targets for diagnosis, not automatic reset/retry.
- [ ] Record manifest/provenance digests, H/hash and publication revision.
  Indexer `deploymentId` is SQL **`target.deploymentId`**; API/FE deployment ID
  is the **name `target.deploymentName`**, not that SQL ID or case/campaign ID.
  Indexer follows four `scope.contracts` descriptors with GOV as fifth metadata,
  correct scan start, `toBlock="latest"`, `confirmations=2`. Do not invent IDs.

## 3. OpenStack delivery — BE first, FE second

Use [existing runbook](cicd.md) and [frontend pull CD](../deploy/frontend/README.md):
FE **dao-demo-fe-01**, Nginx loopback `:80`; BE **dao-demo-01**, isolated
`dao-sepolia` Compose, API **127.0.0.1:3001**. Existing Cloudflare tunnels serve
`dao-budget-simulator.xyz`, `www`, `fe-preview` and separate `api` hostname.
**Not Netlify.** Do not create tunnels/VMs, open ports or add cross-VM `/api` or
`/backend` proxies. No actions in this section are authorized by this document.

- [ ] Select verified immutable backend release/GHCR digests and migration
  fingerprint separately from the SC10 bundle. Require approved restored BE06
  DB backup, isolated volume/config, full preflight and healthy worker/API.
  Keep DB credentials, cursor secret, private provider URL and tunnel/token
  material outside Git/public runtime. Only indexer receives private backend RPC.
- [ ] Before changing any public route, require exact-scope loopback API health
  and summary, database up, fresh heartbeat, indexer synced, publication ready,
  canonical raw/projection H/hash, K2 and verified BE06 marker. Then verify
  HTTPS API and all intended read endpoints at the same publication.
- [ ] Public runtime strings come from the **same accepted manifest/report**:
  `VITE_DATA_SOURCE=live`, `VITE_CHAIN_ID=11155111`, `VITE_CHAIN_NAME=Sepolia`,
  `VITE_DEPLOYMENT_ID=<accepted deployment name>`,
  `VITE_API_BASE_URL=https://api.dao-budget-simulator.xyz` (**no `/api`**),
  plus the five lowercase addresses above. Omit RPC for read-only. With separate
  wallet-route approval only, use reviewed public Sepolia RPC
  `https://ethereum-sepolia-rpc.publicnode.com` and
  `VITE_EXPLORER_URL=https://sepolia.etherscan.io`. Never put keys/tokens in `VITE_*`.
- [ ] API CORS: exact `https://dao-budget-simulator.xyz` and
  `https://fe-preview.dao-budget-simulator.xyz`. Scoped health/summary GET 200
  JSON, OPTIONS 204 for both, exact ACAO and `Vary: Origin`; unrelated origin
  403 without ACAO. Last [reported observation](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7903002782)
  was Anvil H19/K0 degraded/lagging, preview origin 403: **not Sepolia readiness**.
- [ ] Nginx configuration changes need `nginx -t` before reload; preserve Host
  through the existing FE tunnel. Review owner-controlled DNS/TLS/route backup
  and rollback first. Preview and apex share `current`: no fixture promotion
  onto an origin serving live. Require a verified same-deployment **live
  Sepolia previous release**; historical fixture slots do not meet that gate.
- [ ] Authorized smoke: loopback with intended Host, then preview HTTPS, then
  apex only after explicit cutover approval. Compare release/source/digest,
  runtime and actual JS/CSS; deep UI route works; missing assets, hidden/state
  paths, `/previous`, `/api`, `/backend` return 404, not SPA HTML. HTML/runtime/
  release/API must not be stale or edge-transformed; hashed assets immutable;
  `www` 301 preserves path/query to apex. `/healthz` alone is only liveness.
- [ ] Real browser: same11155111/deployment/H/hash/revision across API/UI;
  missing/degraded API fails honestly, never fallback fixture. Check wallet
  availability without auto-connect/signing; actual MetaMask network/account,
  governance/Treasury receipts and demo transactions need separate approval.
- [ ] Rollback plan tested before promotion: disable CD timer, use agent
  `--rollback` to verified previous same-deployment live release, smoke again;
  retain Nginx/route/DNS backups for separately authorized recovery. BE failure:
  stop API/indexer, retain DB/backup/evidence; compatible approved release only
  after preflight, otherwise isolated approved restore. No `down -v`, in-place
  schema downgrade, Anvil fallback or rebuilding from moving HEAD. Application
  rollback cannot undo CREATE, renounce or a confirmed transfer.

## 4. D1/D6 and original acceptance — unchanged

[PR130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130) already provides
[offline preparation/verification](sc10-plan-a-packet.md#chuẩn-bị-và-đối-chiếu-d1d6-offline)
for exact approved profile/map bytes: D1 A, D6 D; outer Governor/value0, inner
Treasury/value0, `disburse(requestId, recipient, 1000 × 10^18)`, raw FR03 UTF-8,
requestId/descriptionHash/proposalId, nonce/gas and exactly seven unsigned fields.
It makes no RPC/sign/send request. E must preserve these payload/ABI bindings,
ordinary form RNG and FR03/UI requirements; off-form payload acceptance is not
ordinary-form acceptance. No new frontend gate is imposed on B1–B17.

**Select a corrected FR03 packet, not the prototype's plain descriptions.**
PR138 inherits `sc10-case-fork.mjs:360–379`, which constructs plain text
`caseId | Executed/Defeated | ...`; this is not `{version:1,title,body}` JSON.
The [TV3 review](https://github.com/SE2026-21-1/dao-budget-simulator/pull/138#pullrequestreview-6443835310)
records appropriate rejection by the PR130 importer. Generate/select the
FR03-compatible description/requestId before the approved profile/packet is
frozen, then preserve its exact UTF-8 and derived IDs through all seven actions.
Do not reserialize an approved payload or reuse IDs from the plain-text fixture.
No claim is made that those two fixtures are the same packet. Diagnostic
`sequential-manifest.json` (PR138), like PR134's `academic-manifest.json` and
combined `academic-abis.json`, is **not** the operational complete bundle schema
in §2; never use it directly as BE06/runtime activation evidence. These prototype
limitations do not block E deployment design, but their FR03/cutover claims HOLD.

- [ ] After actual deployment, approve a named operator-wallet unsigned
  preparation/export route separately; if exact preview/export cannot be
  compared, HOLD. Offline match does not qualify current nonce, gas, fees,
  balance, eligibility, network/account or human confirmation.
- [ ] Preserve [original SC10 completion](requirements/TV1_Cong_viec_Smart_Contracts.md#sc10-chốt-contract-cho-testnet-và-bài-nộp):
  tested contracts/ABI, no unauthorized or duplicate payout; actual testnet demo.
  [Product requirements](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md)
  still require real-time 60s/300s/120s waits, Executed + Defeated on one Sepolia
  deployment, event reconstruction and same-H BE06/API/UI. Expected demo:
  700 For executes once, 100 For defeated/no payment, Treasury9000/recipient1000
  BUD. Capture real receipts/blocks/K2 and post-demo rebuild/compare at covering H;
  synthetic mining or empty-proposal API is not SC10-C PASS.

## 5. Review queue and scoped dispositions

The requested-reviewer column records the inspection snapshot, before the new
TV3 dispositions linked below. #125 now has formal inactive-source APPROVE;
#133 and #134 have scoped COMMENT reviews. E has the priority decision above.
No review approves live operation or reopens C optimization.

| PR / exact head prefix | Recorded finding/disposition | Requested reviewers |
|---|---|---|
| [125](https://github.com/SE2026-21-1/dao-budget-simulator/pull/125) `80cd391` | [TV3 formal inactive-source APPROVE](https://github.com/SE2026-21-1/dao-budget-simulator/pull/125#pullrequestreview-6443991012), following exact-head scoped ACCEPT; null root, no frontend/key/ABI delta, no operational clearance | dung0611, LangXiTrum2005 |
| [126](https://github.com/SE2026-21-1/dao-budget-simulator/pull/126) `0f1ee17` | TV4 scoped ACCEPT, test-only detached REJECT/FD4/delay; no live timing qualification | dung0611 |
| [127](https://github.com/SE2026-21-1/dao-budget-simulator/pull/127) `a9cf008` | TV3/TV4 scoped ACCEPT diagnostic only; Direct stays IPv4, no automatic fallback | none |
| [128](https://github.com/SE2026-21-1/dao-budget-simulator/pull/128) `8f93a0d` | [TV2 receipt/log inconsistency fixed](https://github.com/SE2026-21-1/dao-budget-simulator/pull/128#pullrequestreview-6436699148); source diagnostic ACCEPT is not route/archive qualification | daongocuong, dung0611 |
| [129](https://github.com/SE2026-21-1/dao-budget-simulator/pull/129) `7c48cc6` | [TV4 LOG5 correction ACCEPT](https://github.com/SE2026-21-1/dao-budget-simulator/pull/129#pullrequestreview-6442814588); offline scanner only | daongocuong |
| [130](https://github.com/SE2026-21-1/dao-budget-simulator/pull/130) `4b9db02` | MERGED a612c02; TV1 APPROVED, TV4 scoped ACCEPT. Existing checksum-alias test nit is not a new source blocker | none |
| [131](https://github.com/SE2026-21-1/dao-budget-simulator/pull/131) `a4538e7` | Formal CHANGES_REQUESTED still recorded; [author reports mandatory checkpoint-close fix, requests re-review](https://github.com/SE2026-21-1/dao-budget-simulator/pull/131#issuecomment-7916443516). Do not call accepted | daongocuong, nvdungmim |
| [132](https://github.com/SE2026-21-1/dao-budget-simulator/pull/132) `f4070eb` | TV1 APPROVED source-only; integration order #129 → Dev before #132; capacity/operational HOLD | daongocuong |
| [133](https://github.com/SE2026-21-1/dao-budget-simulator/pull/133) `1561520` | [TV3 scoped handoff COMMENT](https://github.com/SE2026-21-1/dao-budget-simulator/pull/133#pullrequestreview-6443991393); symbolic model only, no verifier/executor, actual bundle or frontend delta | daongocuong, LangXiTrum2005 |
| [134](https://github.com/SE2026-21-1/dao-budget-simulator/pull/134) `8c26e74` | [TV3 scoped ABI/handoff COMMENT](https://github.com/SE2026-21-1/dao-budget-simulator/pull/134#pullrequestreview-6443991775); diagnostic export/plain-text description limits; known C cross-segment HOLD not cleared, no C rerun or optimization requested | daongocuong, LangXiTrum2005 |
| [135](https://github.com/SE2026-21-1/dao-budget-simulator/pull/135) `1fa6df5` | Conditional drift arithmetic only; no defensible host UTC bound, Δ2 HOLD | nvdungmim |
| [136](https://github.com/SE2026-21-1/dao-budget-simulator/pull/136) `f25b525` | Characterizes #134 cross-segment duplicate/catch-up defect, not desired acceptance | nvdungmim |
| [137](https://github.com/SE2026-21-1/dao-budget-simulator/pull/137) `2cd343b` | Frozen local correction/evidence reports C NO-GO; no further C optimization or live clearance | nvdungmim, daongocuong |

Stacked #131→#128, #134→#129, #136→#134, #137→#136 are review dependencies,
not permission to merge into parent branches. Existing source/synthetic PASS
must never be relabeled as E policy adoption, actual SC10-B/C, release or cutover.
