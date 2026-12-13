# Industry reference assessment — lựa chọn framework có giới hạn

## Kết luận duy nhất

**Khuyến nghị D: hybrid bảo toàn business contracts/OpenZeppelin và các consumer hiện có; chọn Hardhat Ignition làm reference/candidate cho phần declarative deployment graph và artifact/history organization. Không chọn Safe account/service hoặc OpenZeppelin Relayer làm thay thế execution hiện tại.** Đây là quyết định đề xuất về phạm vi framework adoption, không phải implementation, operational grant hoặc giải pháp đi vòng STOP/HOLD.

Không có framework được kiểm tra nào đáp ứng nguyên trạng toàn bộ hợp đồng assurance SC10. Đặc biệt **không được đưa default Ignition executor vào sử dụng**: official recovery/resend/gas-bump semantics và process-local wall-clock tracking không tương đương original-authority monotonic deadline/no-resend. Chỉ nếu một review riêng được phép chứng minh compatibility của phần dự kiến adopt mà không giảm invariant thì implementation mới được xem xét. Nếu không thể chứng minh, giữ framework ở vai trò reference/declarative metadata; không fork/reimplement execution để né STOP.

Giá trị mới của research là xác định cụ thể **ba incompatibilities không thể giải quyết bằng đổi package**: Ignition automatic resend và artifact reconciliation không phải exact-byte provenance; Safe multisig không có generic deadline trong SafeTx và có execution-failure semantics riêng; Relayer expiry có thể tạo NOOP/replacement. Không một công cụ nào tái tạo missing historical signatures/records.

## A. Revisions và nguồn đã đọc

|Reference|Tag / commit|Actual source và test|
|---|---|---|
|Hardhat monorepo, Ignition hiện hành|`hardhat@3.25.0`, `6895b64cbdcd9b60dd9e1233605a5782e50562d7`; plugin `3.1.11`, core `3.1.13`|`packages/ignition-core/src/internal/batcher.ts`; `journal/file-journal.ts`; `deployment-loader/file-deployment-loader.ts`; `reconciliation/helpers/reconcile-artifacts.ts`; `execution/transaction-tracking-timer.ts`; tests trong `packages/hardhat-ignition/test/deploy/nonce-checks/` và `packages/ignition-core/test/reconciliation/futures/reconcileArtifactContractDeployment.ts`|
|Legacy standalone Ignition|`v0.15.9`, `c041b33f1ecf84fbde8f59d1821ebb7f46565a97`|Release/tree được lưu để tránh nhầm legacy package với monorepo; không dùng legacy code làm bằng chứng cho core3.x|
|Safe smart account, URL chuyển sang safe-fndn|`v1.5.0`, `dc437e8fba8b4805d76bcbd1c668c9fd3d1e83be`|`contracts/Safe.sol`, `contracts/base/OwnerManager.sol`, `test/core/Safe.Execution.spec.ts`, `Safe.Signatures.spec.ts`|
|Safe Transaction Service|`v6.16.0`, `6177c7aa094f7cb53a02d8db3b1758b3efe03ba6`|`history/services/reorg_service.py`, `transaction_service.py`, `history/serializers.py`, `history/tests/test_reorg_service.py`, `docker-compose.yml` (prefix `safe_transaction_service/` cho Python files)|
|OpenZeppelin Contracts|`v5.7.0`, `cab19933c33c2ad1d4c7a84864a3601dddfd16f3`|`contracts/governance/Governor.sol`, `TimelockController.sol`, `contracts/access/AccessControl.sol`, `test/governance/TimelockController.test.js`|
|OpenZeppelin Relayer — correct official repo `openzeppelin-relayer`|`v1.10.0`, `e9b13408733f56f32440559d00febd3f9abd24ac`|`src/domain/transaction/evm/status.rs`, `replacement.rs`, `src/domain/relayer/evm/nonce.rs`, `src/repositories/transaction/transaction_redis.rs`; inline Rust tests|

Exact immutable URLs, file SHA256, line counts và raw API/source bodies ở `source-references.json` và numbered records. Upstream tests **chỉ được đọc**, không chạy; release/community adoption không phải chứng nhận security hoặc compatibility cho DAO.

Official docs được lưu raw: Hardhat `using-ignition`, OpenZeppelin Contracts5.x governance, Relayer stable1.10.x EVM. Versionless Relayer docs tự ghi là unreleased main; không suy semantics stable từ main. `OpenZeppelin/relayer` trả404, failure được giữ nguyên; official docs trỏ repository `OpenZeppelin/openzeppelin-relayer`. Không có runtime/deployment request.

## B. Những hành vi quan trọng đã kiểm chứng bằng source

### Ignition

- `batcher.ts`: dependency adjacency tạo ordered batches; SUCCESS được loại khỏi việc cần xử lý, FAILED/TIMEOUT/HELD/STARTED không được coi đã hoàn tất. Dependency graph giúp không tự viết lại orchestration cơ bản; không chứng minh toàn bộ DAO operation là atomic.
- `file-journal.ts:26–66`: append JSONL trước listener, mở với O_APPEND/O_DSYNC, đóng file; đọc journal hiện có để khôi phục state. Đây là persistence cụ thể, không lifetime completeness, authenticity, external custody, off-machine backup hay directory/power-loss proof cho môi trường DAO. File không tồn tại thì reader trả về mà không tạo bằng chứng rằng trước đây không có giao dịch.
- `file-deployment-loader.ts`: lưu artifacts, build-info và deployed addresses. **Không đồng nghĩa approved-source identity.** `reconcile-artifacts.ts:31–53` bỏ qua check khi execution SUCCESS và so bytecode đã bỏ metadata trong trường hợp còn lại. Test `reconcileArtifactContractDeployment.ts:366–402` chủ động chấp nhận changed artifact bytecode khi đã deployed SUCCESS. Do đó bắt buộc giữ exact source/compiler/artifact/ABI/runtime proof riêng của DAO; không dùng reconcile PASS làm provenance PASS.
- Test `rerun-with-dropped-ignition-transaction.ts:23–55` chứng minh intended recovery bằng **resend** trên lượt sau. Official guide nói automatic gas bump, dropped transaction recovery và independent transactions chạy parallel. Những hành vi này **không tương đương** current no-resend/exclusive-use/nonce discipline.
- `transaction-tracking-timer.ts`: Date.now, defaultStart lúc khởi tạo process và timer theo txHash; khi process mới theo dõi tx cũ thì timer là process-local. Đây là confirmation waiting timer, **không phải** SC10 original authority expiry hay guaranteed completion. Không dùng để giải quyết F97 hoặc qualification TTL720.

### Safe account và service

- SafeTx EIP-712 hash bind Safe domain, chainId/contract, payload và nonce; `Safe.sol` tăng nonce và check owner signatures/threshold trước execution; tests có wrong-chain và malformed/duplicate signature cases. Nonce chống replay trong model của Safe, không phải toàn-session funding cap hay complete EOA signing history.
- Standard SafeTx fields không có general-purpose expiry/deadline. Không suy signature hết hiệu lực vì UI/request/service TTL. Owner/threshold/nonce/state/guard conditions có thể làm signature không còn executable; đó không phải bằng chứng private/offline signatures chưa từng được tạo.
- `Safe.Execution.spec.ts` và `Safe.sol`: outer transaction có thể thành công nhưng emit **ExecutionFailure** cho inner call trong một số cấu hình gas/refund. Vì vậy receipt.status=1 không đủ kết luận intended effect thành công. SafeTxHash cũng khác Ethereum transaction hash.
- Thay EOA bằng Safe thay actor/address, authority và nonce model; constructor/role/manifest/FE/custody assumptions cần review riêng. Không được áp dụng vào current case để né HOLD.
- Service `serializers.py`: lưu off-chain proposal/confirmation; signature có thể optional và `trusted` phụ thuộc signature. DB proposal không tự là on-chain authorization hoặc global signature inventory. Chỉ biết material được submit/index; không thể biết offline signatures chưa gửi đến service.
- `reorg_service.py:89–199`: re-read block hashes, confirmed depth theo config, atomic rewind/reindex và xử lý transaction links. Có test hash mismatch/recovery; **không** consensus finality hoặc bảo đảm mọi deep reorg. Number-of-owner confirmations khác number-of-block confirmations và cả hai khác consensus finality.
- Service có Django/PostgreSQL/Redis/Celery worker/scheduler; là Safe-specific indexing/persistence, không thay DAO event projection, same-H API và PostgreSQL schema. Thêm service duplicate hạ tầng mà không tạo historical evidence đã mất.

### OpenZeppelin

- Governor voting delay/period, quorum và proposal states là **product/on-chain timing**, không SC10 operator authorization lifetime. Timelock states Unset/Waiting/Ready/Done; minDelay là earliest-execution gate, không general latest deadline. Role/hash/predecessor/cancel/state checks vẫn phải được đối chiếu đúng version và configured roles.
- DAO hiện đã dùng Governor/Timelock/AccessControl; không nên thay business contracts hoặc nâng lên reference5.7.0 chỉ để adopt framework. Approved e17 dependency pin/source được giữ riêng.
- Relayer có valid_until/status/confirmation tracking, Redis repository, retries, resubmission/replacement/gas pricing. `status.rs:398–399` có **expired → replace with NOOP**, tests `test_expired_transaction_triggers_noop` và cancellation-original-mined race. Logical expiration/cancel không đảo ngược một transaction đã mined.
- `nonce.rs:140–153,225–232` tự ghi known prepare-before-persist race và residual same-nonce collision. Đây không phải defect claim mới hoặc exploit; là documented model limit, không tương đương SC10 exclusive/no-resend invariant. Không chọn Relayer để thay execution.
- Hosted signers/least privilege có thể là reference, nhưng thêm Redis/signing backends/custody infrastructure và background submission capability không được cấp quyền trong phiên này.

## C. Current architecture versus industry reference

Current source `c597d1e89a7e965a2145a4616d80ea722df82d3c`; chỉ đọc `package.json`, `.gitmodules`, BudgetGovernor, Treasury, BE06 manifest/bundle và public deployment guide. Không đọc SC10/V7 implementation hoặc frozen worktree.

|Current component|Industry reference|Equivalent responsibility|Compatibility|Adoption cost / limitation|
|---|---|---|---|---|
|Custom deployment sequencing và journal theo published runbook|Ignition dependency graph/file journal/artifact loader|Plan dependencies, persist observed progress, manage artifacts|Partial; no-resend, original authority, caps và identity safeguards không có equivalent chứng minh|Medium–high integration/security work; **không** swap executor hiện tại|
|BudgetGovernor/Treasury/GOV/BUD/Timelock|OZ Governor/Timelock/AccessControl|On-chain governance, role checks, paidRequests, atomic transfer failure|OZ đã được dùng; keep approved exact pin|Low để giữ nguyên; upgrade là separate high-impact source change|
|Current EOA authority/identity model|Safe owner/threshold/EIP-712/nonce|Authorization và transaction identity|Không drop-in: Safe address/model khác, no standard TTL và khác failure semantics|High; không khuyến nghị actor/custody migration|
|BE06 verified bundle/readiness gate|Ignition artifact output + independent DAO verifier|Bind deployment provenance và current canonical receipts|Ignition addresses/build-info chưa đủ format và prefix/history bindings|High đối với fully adopted output; giữ existing verifier, không nới schema|
|DAO indexer/PG/API same-H model|Safe Transaction Service|Event indexing, persistence, reorg repair|Conceptual only; Safe-specific schema/events/API|High service footprint; reuse principles, giữ current implementation|
|SC10 no-resend/uncertainty discipline|OZ Relayer monitoring/recovery|Observe pending/confirmed/failed|Không equivalent: retry/replacement/NOOP semantics|High plus Redis/background execution; không adopt executor|
|Evidence preservation/current-case continuity|Ignition journal; service DB; Relayer repository|Forward records trong covered scope|Supporting only; missing history/custodian authenticity không phục hồi|Operational retention/backup/custody vẫn phải được nghiệm thu riêng|

**Concrete coupling:** `indexer/be06/bundle.ts` yêu cầu exact source e17, full five ABI bindings, provenance digests và COMPLETE_K2/bootstrap prefix17/history/profile/funding proof; `manifest.ts` còn reobserve original canonical anchors/receipts/K2 và fail-closed intake. Một Ignition `deployed_addresses.json` không thể được import rồi coi bundle đã verified. Thay output producer là protocol/interface change, không chỉ thêm Hardhat dependency. `package.json` hiện dùng ethers/pg/tsx/TypeScript, không có Hardhat runtime; dual toolchain phải được đánh giá pin/lock/build artifact equality, không mặc định tương đương.

Git tree metadata xác nhận **current Dev và approved e17 đều pin OpenZeppelin tại `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`**, không phải reference5.7.0 `cab19933…`. Không chuyển kết luận/test của reference version thành approval dependency hiện tại hoặc tự nâng submodule.

## D. So sánh phương án

|Option|Correctness/security|Timing và recovery|Continuity/evidence|Compatibility/maintenance/infra|Verdict|
|---|---|---|---|---|---|
|A Giữ nguyên|Giữ business/invariants accepted; F97/Q95 vẫn chưa clearance|Giữ current qualification gaps; không có finite completion proof|Giữ exact existing evidence obligations; không thêm lost facts|Ít migration nhất, tiếp tục bespoke orchestrator maintenance|Không tự đạt readiness|
|B Ignition đầy đủ|Mature orchestration code nhưng không giữ hết SC10 contract|Default resend/gas bump/parallel recovery và wall-clock wait; không originalTTL equivalence|Persistent local deployment history, không forensic completeness/backup guarantee|Node/Hardhat package/toolchain và manifest bridge work; no separate server required for CLI|**Reject drop-in executor adoption**|
|C Safe/OZ principles|OZ đã dùng; Safe tốt trong own multisig threat model, không current actor equivalence|On-chain nonce/roles/delay tách network waits; không720s completion certificate|Forward on-chain effects/off-chain submitted records; lost signatures unknown|Principles cost thấp; actual Safe+service changes lớn, thêm PG/Redis/workers|Adopt distinctions, không đổi accounts/executor|
|D Bounded hybrid|Giữ exact contracts/verifier/consumers; Ignition graph/artifact discipline là reuse target|Không automatic substitution; execution approval là separate gate|Có cơ sở forward organization/retention scope; không historical clearance|Tránh thêm Safe/Relayer services; bounded metadata/tooling cost trước|**Khuyến nghị duy nhất**, chưa authorization implementation|
|E Managed Relayer|Useful managed signing/monitoring model; không invariant parity|Expiration/replacement/NOOP/retries chủ động, không no-resend|Persistent tx repository, không original history completeness|Rust/Redis/signer/RPC/worker operations và risk/custody thay đổi|Không phù hợp current SC10 contract|

## E. TIMING và continuity feasibility

Industry phân biệt **authorization validity**, **operation state**, **network submission**, **mined effect**, **confirmations** và **aggregate completion**. Chúng không bảo đảm tất cả hoàn tất trong một common operator TTL. Ignition confirmation timers, Safe nonce/threshold và Timelock minDelay giải quyết các câu hỏi khác nhau; không thể thay chúng cho TTL720/current gates mà không explicit requirements/safety review.

Vì vậy recommendation có thể giảm future bespoke orchestration burden và làm product outcome taxonomy rõ hơn; **không giải quyết TIMING_NO_GO hiện tại**. H611.037706/U27.277786/budget81.684508/RUNKNOWN/marginsUNQUALIFIED không được thay bởi benchmark/package adoption. Safe-to-attempt product direction vẫn không cho phép bỏ correctness hoặc original authority lifetime.

Forward evidence: journal/artifact/DB có thể ghi những gì công cụ thực sự quan sát trong covered interval. Cần attributable producer, exact case/identity, integrity/authenticity, timestamps/coverage, retention/custody, tested backup/access/failure reporting và independent acceptance. None of the inspected defaults proves complete lifetime custody, off-tool/offline signatures, hostile-host antirollback hoặc physically bounded drain. K2 không consensus finality.

Historical evidence: không framework nào có khả năng xác định signatures chưa từng submit hoặc tái tạo logs/attempts/backups đã mất. On-chain history có thể corroborate executed effects, không chứng minh absence of private signing. Current nine-wallet case/unknown exposure và HOLD phải được bảo toàn; migration/reset/new identity không được đề xuất ở đây.

## F. Phạm vi giữ/thay và effort

**Giữ:** approved e17 contracts/dependencies/artifacts, GOV/BUD/Treasury business invariants, Governor restrictions và Timelock roles; FE/BE/indexer/PG/API; existing strict receipt/canonical/K2/manifest validation; source/authority/nonce/fee/outflow/reserve/exclusive/no-resend/current-state obligations.

**Có thể reuse sau approval:** declarative dependency representation, artifact/build-info organization, source-pinned metadata/reference vocabulary. **Chưa có cơ sở thay** signer/controller, TTL policy, case journal/fences/continuity, actual authority transport hoặc verified-manifest protocol bằng default framework output. Không implementation thay thế được viết trong research này.

**Planning estimate, không measurement/commitment:** một engineer quen TypeScript/Solidity có thể cần 3–5 engineer-days cho package/artifact compatibility và offline declarative-scope spike nếu scope được phép; 5–10 engineer-days nữa cho adapter/integration/negative tests và evidence/provenance audit; 2–5 reviewer-days độc lập. Tổng khoảng **2–4 engineer-weeks + review**, không bao gồm giải quyết F97/STOP, missing historical evidence, waiting decisions, production setup hoặc actual Sepolia acceptance. Execution parity có thể khiến candidate bị reject; không cam kết estimate cho unknown work đó. Full Safe/service hoặc Relayer conversion vượt bounded scope và không có lợi ích đủ căn cứ để budget trong recommendation.

## G. Điều kiện chuyển sang implementation

1. Nhóm accept/reject **bounded hybrid scope** với exact inspected framework package/source pins; hiện chỉ là recommendation, không tự sửa Decision-v1 hay current source.
2. Xác định phần artifact/graph/toolchain work thực sự độc lập và permitted; không implement/test alternate intended execution nhằm né V7 STOP. Phần chạm STOP phải tiếp tục dừng.
3. Review hợp đồng không tương đương: no-resend/exclusive nonce, original authority monotonic expiry/rollback, signed identity/prejournal, fee/outflow/reserve, retained history, receipt/canonical/K2 và drain/incomplete semantics. Không giữ được thì reject adoption thay vì giảm invariant hoặc quietly patch around STOP.
4. Artifact experiment được phép phải giữ compiler/settings/libs/exact approved e17 outputs; reconciliation metadata-stripping/SUCCESS skip không được thay exact-byte/source proof. BE06 bundle/export protocol compatibility cần separate independent acceptance nếu producer thay đổi; không bypass existing guards.
5. Separate future evidence/retention/custody/backup acceptance với historical clearance. Không có nguồn historical mới thì current HOLD vẫn ngăn activation dù forward tooling đạt.
6. Independent exact-revision review/targeted verification trong isolated permitted scope, rồi repository integration; installation/activation/wallet/transaction/Sepolia execution cần authority riêng sau technical clearance.

Không có drop-in option nào đáp ứng nguyên trạng toàn bộ yêu cầu. Mâu thuẫn cụ thể là automatic recovery/replacement của framework với current no-resend/fresh-authority contract; confirmation timers với original-lifetime policy; artifact reconciliation với exact-source provenance; durable captured history với universal missing-history claims. Đó là adoption contract cần quyết định, không phải lý do để loại safety gates.

## Verification và giới hạn

Static source/test/document inspection only. Không npm install/build/test, không benchmark, RPC/live transaction, signing, deployment, service startup, frozen worktree access hoặc production mutation. Retained404s chỉ là source-discovery failures, không framework defect. Source/test findings không là local tests PASS hoặc DAO compatibility PASS. Official docs snapshots không có immutable source revision trừ nơi được code pin corroborate. Checksums/remote Git availability không đồng nghĩa backup verified. Giữ D1 COMPLETE, F97 OPEN, Q95 separate/unaccepted, TIMING_NO_GO, continuity HOLD, TTL720 inactive và Release HOLD.
