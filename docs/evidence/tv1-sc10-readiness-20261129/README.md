# TV1 — SC10 deployment readiness review, 2026-11-29

**TV1 SC10 PARTIALLY READY — INPUTS PENDING.** Offline contract/artifact/source readiness đã kiểm chứng. Actual deployment readiness **BLOCKED**; actual testnet acceptance **NOT VERIFIED**. Không có signing, ETH/BUD transfer, deployment hoặc broadcast. Đây là evidence-only packet, không phải executable source hoặc final authorization.

## 1. Current GitHub state

Fetch origin Dev/main; Dev `498fcf5f15fadf38194612d89916ac519e88b59d`, main `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`. Issue20 OPEN/BLOCKED, Issue44 OPEN/NOT RELEASE-READY. PR66 merged (`513dc8213472ab030d220af8af458334bd61e45e` → merge `a1d574f92763e46efa1df6819f5a7569b290f8cc`); PR67 merged (`01fe9d0d652d02417d87eb871cbd24d0a35eda5a` → merge498fcf5). Source and current Dev push CI metadata re-read: each TV4 run11successful jobs, fallbackSUCCESS. Exact IDs and job status in `github-state.json`.

Đã đọc Issue20/history, đặc biệt owner acceptance7240590072, toolkit disposition7249789930, latest readiness7250076551 và TV1 gas packet7238535741; Issue44 current gates/latest comments đọc để giữ scope, không thay acceptance. TV4/dung0611 owner/operator **CONFIRMED**, không yêu cầu appoint/review lại. Latest public statement vẫn chưa có map9/custody/caller/funder; conditional TV4 permission chỉ chain/balances/latest-pending nonces sau valid map, không tự mở rộng sang TV1 hoặc eth_call/estimate.

## 2. Exact approved preparation source

Pin giữ nguyên **`e17ef61a8a51518005c38b0808cdc06fe7a68bbf`**, tree **`ae72560970b82ba308813f2d9930765c6a9cd4f8`**. Owner đã xác nhận cho preparation; chưa có final execution/signing/broadcast grant. Review source riêng tại detached worktree `/tmp/dao-tv1-sc10-readiness-e17ef61`. Không dùng toolkit commit, currentDev hoặc evidence commit làm deploy SHA.

SC10 gốc ở `docs/requirements/TV1_Cong_viec_Smart_Contracts.md:164–174`: review deployment TV4, sửa lỗi nghiệm thu và test liên quan, chốt ABI/version, link PR/commit/transaction vào evidence; hoàn thành khi không còn chi trái quyền/chi lặp và testnet dùng đúng contract đã test. NFR05/07/08, NFR01 và BR01–07 áp dụng. Requirement nhóm:18decimals/timestamp/threshold50/quorum20%, real-time testnet; FR07–09, FR13/15/16 và final acceptance ở requirements:303–305 đòi actual payout+failed proposal và sameH consistency. Checklist task không bổ sung quyền thao tác testnet ngoài requirements/authorization.

## 3. Current Dev compatibility

`source-review.py` verifies **26 deployment-critical files byte-identical** giữa accepted security source `b186844d1ff19ef26dfd83a060e7584bb6e0c419`, approved preparatione17ef61 và Dev498fcf5: contracts/interfaces, shared ABI, compiler/dependency/config/lock và10remote/transitive modules. Full hashes trong `source-review.json`. Source working files cũng bằng Git blobs; no repin/reapproval of unchanged security source.

e17→Dev delta: PR64 QA07 observer/capture additions, SC09 documentation PR66, account preparation toolkit/workflow/tests PR67 và evidence. Không có deployment-critical mutation. Documentation/runbook thay đổi để cập nhật ownership/handoff, không đổi executable modules. Không review lại unrelated FE/receiver/runtime campaigns.

## 4. Contract configuration

| Parameter | Source-verified expected value |
|---|---|
| GOV supply / allocations |1000GOV; A400/B300/C200/D100;18decimals |
| BUD supply / initial Treasury |20000BUD minted funding; seed10000BUD after role gates;18decimals |
| Threshold / quorum |50GOV delegated historical weight;20/100 historical supply =200GOV |
| Clock / timing |GOV ERC6372 timestamp; Governor shares clock; delay60s, period300s, Timelock120s |
| Success / roles |For+Abstain reaches quorum AND For>Against; one canonical Treasury.disburse, native0; final roles below |

Read constructors in GOV/BUD/Treasury/BudgetGovernor, `governance_local.mjs:11–23,158–167`, OZ counting/quorum modules pinned5.4.0. Snapshot is timepointS, voting Active only S<clock<=deadline, weights historical; no Treasury reservation. These are source/accepted-test results, **not deployed-state observations**.

## 5. Artifact, bytecode and constructor verification

Fresh tests reuse the5existing historical artifacts without recompiling: build storage `/tmp/dao-sc10-e17ef61/out`, whose current checkout HEAD513dc821 contains SC09 docs. This HEAD is **not** relabeled e17. Every critical worktree file matches e17; every artifact hash matches immutable ded21e3 report, compiler metadata source closure is checked against Git blobs at e17/OZ pin, and recursive submodule revisions are checked. This binds reused artifacts to approved source without reopening full build campaign.

Compiler **0.8.37+commit.f401782d**, optimizer enabled/runs200, EVM Osaka, metadata bytecodeHash=ipfs. Local binaries read: Foundry1.8.5/commit51a52c59cffd940f76eddd0b4bb1791aa4b5ac7f; solc0.8.37. OZ v5.4.0=`c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`; forge-stdv1.17.0=`f3dae6e6ee381f25eb6a246f7da9b85c91a68219`. No locked dependency install performed in this task; existing ethers6.17.0 dependency storage reused.

| Artifact under `out/<name>.sol/<name>.json` | Creation bytes | Synthetic initcode including args | Runtime template bytes | Constructor arguments | Immutable ranges |
|---|---:|---:|---:|---|---:|
| GovernanceToken |9732|9860|6787|A,B,C,D|7|
| BudgetToken |2741|2773|1764|funding|0|
| Treasury |2509|2573|2041|BUD,deployer|3|
| TimelockController |7471|7663|6553|120,[],[],deployer|0|
| BudgetGovernor |21468|21564|18279|GOV,Treasury,Timelock|15|

`artifacts.json` contains full ABI SHA256, creation/runtime-template **Keccak256 on bytecode bytes**, artifact-file SHA256, constructor types/encoded arguments/initcode hash, compiler settings, source closure and immutable offsets. ABI hashing is SHA256(JSON.stringify(artifact ABI)), exactly deployment provenance representation; shared/compiler ABIs compared semantically. It is not SHA3-256. Constructor vectors are explicitly synthetic public addresses, **not actual account map/manifest**. All five full ABIs match shared exports and compiler metadata; no linked libraries. Sizes fit even conservative Osaka24KiB-runtime/48KiB-initcode bounds; active Sepolia rules still govern actual transaction acceptance.

Creation bytecode excludes ABI arguments; old estimator field `creationBytes` described transaction initcode including arguments. Current table makes that distinction explicit. Runtime template contains unpatched immutables and Solidity metadata. Actual deployed code comparison must normalize only compiler-declared ranges, retain all other bytes/metadata, and verify immutable getters/constructor links. **Actual patched runtimes are NOT VERIFIED** until deployment.

## 6. Toolkit compatibility

Five toolkit/guide/template files byte-identical to accepted `01fe9d0…` and currentDev. Fresh public-only test calls `reviewedImplementation()` to verify10module hashes and import pure interfaces, validates a synthetic public schema, checks roles/bootstrap list/config. It does **not** call keystore loader, create/decrypt wallet, sign or access actual stores. Actual accepted FD pipe behavior/security tests reused, not rerun signing/keystore tests.

Trusted terminal guide uses9dedicated encrypted stores and six bootstrap entries; human custodians choose/reuse suitable wallets privately, validate bootstrap FD3 and demo FD4 anonymous pipes as documented. Actual custody/backup/exclusive use and hidden-terminal readiness remain UNKNOWN; a prepared guide or toolkit approval is not a funded signer. Current CLI decrypts6bootstrap stores in one trusted process, not distributed/hardware signing. Caller needs separate demo signing path outside bootstrap bundle.

## 7. Account map and custody handoff

All9public addresses remain **PENDING**; no Anvil/synthetic identity substituted. Required map: `dao-budget-sepolia-accounts-v1`, chainId string11155111, approvedSourceCommit, nonblank signerOwner, exact accounts keys with valid distinct/nonzero addresses. The scalar signerOwner field does not independently establish custody for each role.

| Role | Public address | Custodian / backup / exclusive-use | Required signer | ETH readiness |
|---|---|---|---|---|
| A |PENDING|UNKNOWN|bootstrap+demo|UNKNOWN|
| B |PENDING|UNKNOWN|bootstrap+demo|UNKNOWN|
| C |PENDING|UNKNOWN|bootstrap|UNKNOWN|
| D |PENDING|UNKNOWN|bootstrap+demo|UNKNOWN|
| funding |PENDING|UNKNOWN|bootstrap BUD seed|UNKNOWN|
| deployer |PENDING|UNKNOWN|bootstrap|UNKNOWN|
| caller |PENDING|UNKNOWN|demo queue/execute|UNKNOWN|
| recipient |PENDING|UNKNOWN|no planned sender|no sending planned|
| outsider |PENDING|UNKNOWN|no authorized tx planned|no sending planned|

`authorization-and-accounts.pending.json` is a **non-executable draft**, not a valid accounts.json. Actual balances/nonces are null/UNKNOWN, not observed zero. Native ETH funder is separate from BUD funding role and remains UNKNOWN.

## 8. Deployment sequence and journal

Actual source `governance_sepolia.mjs:199–228`:5creations GOV→BUD→Treasury→Timelock→Governor;5grants; full pre-renounce audit (confirmedH and tip), persist, repeat gate immediately;2renounces; pre-funding final audit;4self-delegations; another full audit; BUD10000 seed; final audit; DEPLOYED_K2. **17bootstrap tx**. No automatic cleanup/revoke step: unexpected privileges/history/operations cause fail-stop. Revoking proposer alone never cancels already scheduled operation.

Each send rechecks fixed chain/genesis; pending estimate+ceil20%; pending block gas limit; legacy gasPrice<=cap; conservative cumulative gasLimit×price budget; sender pending balance; pending/latest/expected nonce equality. Type0 legacy transaction, `--max-fee-wei` is **gasPrice cap**, not type2 maxFeePerGas.

Signed identity source inspection (`governance_sepolia.mjs:130–137,173–193`, `sepolia_cli.mjs:17–30`): local keccak256(signedRaw)→await journal SIGNED→RPC send→response same identity→SUBMITTED→receipt status1 and canonical membership/index/hash/number reread at2descendants→CONFIRMED_K2. File fsync→atomic rename→directory fsync; new-output wx/0600; no raw signed bytes saved. API errors/timeouts stop; first receipt polling and K wait each bounded300s with4000ms polls; RPC timeout15s, redirects rejected. Polling never resends. Fail-stop/no automatic resume; reused accepted tests, no new signature reproduction.

## 9. Final role matrix and audit basis

| Contract / role | Final sole holder | Bootstrap temporary holder |
|---|---|---|
| Treasury DEFAULT_ADMIN_ROLE |Timelock|deployer admin|
| Treasury SPENDER_ROLE |Timelock|none automatic|
| Timelock DEFAULT_ADMIN_ROLE |Timelock self|deployer admin|
| Timelock PROPOSER_ROLE |Governor|none initially|
| Timelock EXECUTOR_ROLE |Governor|none initially|
| Timelock CANCELLER_ROLE |Governor|none initially|

Governor/EOAs/deployer have no direct Treasury spend role; zero-address open executor absent. Queue/execute via Governor remains public under state/ETA restrictions. This table is **expected static configuration**, not actual Sepolia audit PASS.

Audit reconstructs complete canonical receipt/header evidence; role grant/revoke/admin history from each deployment block; unknown roles/holders rejected; replayed full holder sets match expected; positive AND negative hasRole candidates include zero,9accounts,5contracts and every discovered historic holder (`governance_local.mjs:431–469`). Operation history matches canonical receipts/logs and rejects any bootstrap operation, including canceled/Done, before renounce/funding. ConfirmedH and tip audited separately, anchors rechecked. Does not infer sole membership from a few positive calls. One-provider RPC evidence is not independent consensus proof.

## 10. Gas feasibility and per-sender funding

Rechecked primary EF activation schedule, pinned Geth config and EIP8037 on29/11; refs/excerpts in `protocol-review.json`. Sepolia Amsterdam activation timestamp1791294816,2026-10-06T13:53:36Z. Execution cap2^24 differs from total tx.gas cap2^32−1; intrinsic gas and block availability of both dimensions still constrain inclusion. CodeDeposit/state pricing explains why total deployment gas can exceed execution cap. Osaka compiler target is compatible code generation; local Osaka gas is not remote Amsterdam pricing proof.

No new RPC or synthetic gas campaign. Reused ded21e3 Governor evidence at H12229626/hash3bfb1b…9b4a2: estimate29437589, padded35325107; lower-limit call expected storage OOG, padded call returns18279byte runtime matching outside immutable ranges;4historical assertions. Does **not** establish actual execution/state breakdown, txpool/builder acceptance, future block limit or deployability with actual addresses. Current block gas/fee quote not read.

| Constructor | Historical synthetic estimate | Padded limit |
|---|---:|---:|
| GOV |11865474|14238569|
| BUD |3422948|4107538|
| Treasury |3515492|4218591|
| Timelock |10780488|12936586|
| Governor |29437589|35325107|
| Total |59021991|70826391|

Fresh independent arithmetic confirms at planning1gwei: constructors0.070826391ETH; remaining in0.10bootstrap envelope **0.029173609ETH** for12non-constructor bootstrap tx, whose actual-map gas remains unknown. Reserve0.02demo/funding, total0.12 is **planning only, not approved/funded/sufficient proof**. No cap increase.

| Sender | Bootstrap count | Demo count | Required types / gas status |
|---|---:|---:|---|
| deployer |12|0|5creations+5grants+2renounces; historical constructor subtotal70826391 padded gas, remaining7TBD|
| funding |1|0|BUD seed transfer; actual-map estimateTBD|
| A |1|2|delegate,propose,vote; TBD|
| B |1|1|delegate,vote; TBD|
| C |1|0|delegate; TBD|
| D |1|2|delegate,propose,vote; TBD|
| caller |0|2|queue,execute; TBD|
| recipient/outsider |0|0|no sender planned|

Per-sender raw/padded gas, fee cap, ETH required, actual ETH balance, headroom/status are explicitly null/PENDING in `per-sender-funding.pending.json`; do not check only combined balances. Native funder must budget its own transfers; count/source TBD, potentially funding7sender accounts; no21000gas assumption under active repricing. No revert/negative transactions authorized or budgeted.17bootstrap+7demo scope confirmed by code and expected scenarios; actual execution grant must confirm scope separately.

## 11. Actual-map read-only preflight

**BLOCKED/SKIP: no valid map, no applicable TV1 live scope exercised.**0RPC requests by this task; no fabricated manifest or address. TV4's conditional grant does not authorize agent to inherit broader methods. Once map and scope explicitly apply, record chain/genesis, canonicalH/hash/recheck, balances at pinned anchor and latest/pending nonces per sender with timestamps/method/params. Pending/latest readings are moving observations, not all inherently pinned toH. Additional eth_call/estimate need actual method authorization; no synthetic map to bypass gate.

## 12. Successful/Defeated acceptance prepared

Full execution checklist and required evidence fields in `acceptance-and-handoff.md`. ScenarioA: A propose1000BUD, A+B For700; independent historical supply/numerator quorum200; actual deadline and ETA; caller queue/execute; stateExecuted, Treasury10000→9000, recipient+1000, paid once, Transfer+BudgetDisbursed one debit. ScenarioB: D propose/voteFor100<quorum200; after deadline Defeated, no Timelock operation/payout, paid=false.5+2demo transactions, real time only. Defeated transition has **no automatic receipt**; use create/vote receipts and canonical state/vote/quorum observations after deadline. No actual values populated.

## 13. Manifest and TV2/TV3 handoff

Checklist covers format/mode/status, source/ABI/compiler/runtime/initcode/constructor links, addresses/deployment receipts/blocks/K2, config, role/operation audits, manifest seal and map checksum sidecar. Existing manifest embeds roleMap and deep-equality checks; it does **not** itself contain raw account-file checksum or DB deployment name/id. Bind those externally in authorization/public handoff, do not claim automatic script enforcement.

TV2 receives actual manifest/ABIs/raw logs/headers/receipts, scanFromBlock/K2 and metadata; registers actual returned DB deployment_id/name. Raw indexer supports4roles (Governor,Timelock,Treasury,BUD); GOV supplied for state/governance metadata, not added as unsupported raw-log role. Parser accepts generic chainId11155111; existing local exporter guardedloopback is **not a Sepolia exporter**. Sidecar/config transformation from actual manifest remains TV2/TV4 handoff work; not claiming drop-in raw manifest ingestion.

TV3 receives actual5addresses, RPC/chain/API scope/ABIs and actual transaction/explorer/proposal IDs. Static frontend config supports generic chain through VITE/runtime variables; no live FE acceptance. TV1 does not edit their production code or existing receiver config.

## 14. Fresh checks, commands and failures

`python3 .../source-review.py`: final exit0,26critical hashes +5toolkit files compatible,23historical payload checksums verified. `node --test .../artifact-review.test.mjs`: final **7PASS/0FAIL/0SKIP**,5artifact/ABI/source/constructor cases +public toolkit/config +budget arithmetic. `run-focused.py` records exact cwd/commands/timestamps/raw stdout/stderr in `fresh-execution.json`; global fetch blocked in offline test. Compiler/Foundry --version and runbook7flag static comparison also exit0; deploy command never executed.

Initial sandbox Node run: **exit1,0PASS/1FAIL/0SKIP** at file setup because spawnSync git EPERM, before7case assertions. Retained in `initial-sandbox-failure.json`; retry outside sandbox succeeds unchanged test/source. Review helper initially misread historical checksum dictionary as list; inspection corrected reviewer harness, all23payloads subsequently verified. Failure excerpt preserved; not a failed historical payload nor production bug. No failures hidden or counted as PASS.

Tái lập harness: dùng fresh owned review checkout ở e17ef61 và existing accepted build storage hoặc, nếu không có, build đúng compiler/dependency pins trong checkout disposable riêng. Harness pin absolute paths của lần review này; đổi các root constants sang owned paths của reviewer, không ghi đè existing user worktrees. Tạo scratch directory và lấy hai inputs nguyên bản bằng `git show ded21e314045ace8893f99817c2b83c6f0b11214:docs/evidence/sc10-authorization-20261128/governor-readonly.json` → `historical-governor-readonly.json`, cùng commit/path `budget-draft.json` → `historical-budget-draft.json`. `source-review.py` tự đọc seal/payload Git blobs và ghi source-review.json; sau đó run-focused.py chạy7offline cases và ghi fresh-execution.json. prepare-handoff.py dùng historical-budget-draft.json để dựng pending matrices. Những input này là historical public evidence, không live map/receipt. Không cần ký/gửi hoặc RPC để tái lập.

No forge build/test/npmci/typecheck/full ABI Python campaign rerun: exact reused artifacts and pinned closure verified, prior accepted build/ABI/contract evidence remains applicable. No PostgreSQL/HTTP/Anvil/shared-service launch, RPC, signing/keystore tests. Existing worktrees preserved clean, including What-if, SC06, SC09, PR65 evidence and account toolkit.

## 15. Accepted historical evidence reused

Immutable packet `ded21e314045ace8893f99817c2b83c6f0b11214`,23sealed payloads verified via Git blobs;5artifact files match packet hashes. Local prior build/fmt/typecheck/ABI exit0, ABI regression6PASS, Timelock40PASS (2fuzz×256), disposable fork17tx/17receipts, CI sourcee17 Foundry182PASS/combined smoke67PASS/SC06v32PASS. These remain historical, not fresh totals or Sepolia acceptance. Security review6037012460 at b186844 unchanged bytes; toolkit TV4 approval6101140988/source01fe9d0 and merge498fcf5 remain accepted. CI metadata fresh, raw checkout/test evidence reused from prior immutable packet; not reread every old workflow log.

## 16. Finding/blocker matrix

| ID | Severity/type | Expected / actual | Evidence | Owner | Disposition |
|---|---|---|---|---|---|
| R20-MAP |Blocking external input|9valid actual addresses/custody; missing|latest#20comment7250076551,pending matrix|TV4+human custodians|OPEN|
| R20-FUND |Blocking external input|Native funder/per-sender readiness; UNKNOWN|#20latest,per-sender matrix|TV2coordinates,TV4preflight,custodians|OPEN|
| R20-AUTH |Blocking authorization|finalmap-bound fee/budget/read-only/funding/signing/broadcast grants; missing|authorization draft|user+owner,TV2coordination|OPEN|
| R20-DEPLOY |Missing actual runtime evidence|manifest/initcode/runtime/roles/receipts; absent|no public deployment metadata handed over|TV4operator,TV1review|PENDING after authorization|
| R20-LIFECYCLE |Missing actual acceptance|Executed+Defeated realtime receipts/state; absent|acceptance checklist only|TV4operation,TV1governance,TV2/TV3integration|PENDING|
| R20-EXPORT |Integration limitation|raw actual manifest→consumer metadata not automatic; local exporter intentionallylocal|export_local_handoff.mjs,indexer/config.ts|TV2/TV4|HANDOFF ACTION, not contract bug|
| R20-ENV |Environment limitation|sandbox spawnSyncEPERM|initial raw failure; final7/7pass|review environment|RESOLVED for offline check|

No new reproducible Critical/High/Medium technical blocker found in inspected unchanged deployment-critical scope. No source change proposed. Preparation runbook e17 owner-pending wording is historical; latest Issue20 confirmation supersedes it, no need reopen owner/security gate or mutate pin.

## 17. Scoped readiness disposition

**Offline readiness VERIFIED** for source equivalence,5artifact/constructor/ABI identities, static network/config/roles/journal, toolkit interface and historical gas arithmetic. **Actual deployment readiness BLOCKED** by map/custody/funder/actual-map per-sender estimates/fees/budget and execution authorization. **Actual testnet acceptance NOT VERIFIED** until actual manifest/role audit and real-time Executed+Defeated proof. SC10 cannot be marked fully completed from this packet.

## 18. Publication and boundaries

Evidence-only branch `docs/tv1-sc10-readiness-20261129` based on currentDev; packet `docs/evidence/tv1-sc10-readiness-20261129/`, SHA256SUMS self-excluded. Commit/push and Issue20 disposition link returned after publication; packet is not merged or executable. No actual wallets/private stores/raw signed transactions captured. Source comparisons, public synthetic constructor encoding and offline hashes do not independently attest a blockchain. Issue20 remainsOPEN; no Issue40/41/42/44/PR62 acceptance changes, source promotion, PR merge or shared service changes.

## 19. TV1 remaining work

After public inputs arrive: validate actual schema/source/checksum/roles and custody declarations; confirm TV1 read-only methods authorized; perform only permitted anchored balance/nonce checks, review actual-map estimates/headroom/finalpacket without inheriting signing authority. After separately authorized TV4 deployment: compare actual manifest/constructor input/runtime immutables/config/role and operation history/K2+tip; review actual scenarioA/B evidence with independent quorum and one-debit accounting; hand governance results to TV2/TV3. No need repeat unchanged accepted campaigns.

## 20. Exact TV2/TV4 inputs needed

**TV4/dung0611 + human custodians:** public accounts map9 and raw-file SHA256; each role's custodian/backup/exclusive-use readiness;6bootstrap and caller trusted-terminal readiness confirmations (no store bytes/password/path dump); actual native preflight/nonce/actual-map estimate/gas headroom once authorized; sanitized journal/output identifiers and proposed execution scope. Owner alreadyconfirmed, do not reappoint.

**TV2/daongocuong:** identify real native SepoliaETH funder/source and coordinate per-sender funding, final numerical cap/budget/scope with group+owner; register deploymentName/DBID when actual manifest exists and prepare consumer config from actual descriptors. Neither TV1 nor TV2 is assumed to hold keys or ETH. User+owner explicitly approve final funding/signing/broadcast packet separately; only then TV4 operates. Return public metadata/readiness only; no private key, mnemonic, password, keystore or signed raw transaction via chat/GitHub.
