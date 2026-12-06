# TV1 — kiến trúc bàn giao deployment → backend → frontend

## 1. Phạm vi và kết luận

Đây là đánh giá độc lập **toàn tuyến kiến trúc/config**, không phải review hay đề nghị merge PR88. Đã đọc source/design trong hai snapshot được giao và JSON Issue20/Issue44 đã thu thập. Không chạy suite, build, RPC, ví, signer, cấp grant hay sửa source/config production. Những kết luận về hành vi dưới đây là phân tích source; các số đo/CI công khai được dẫn đúng người báo cáo, không phải lượt chạy mới của người viết.

Hai provenance phải giữ riêng:

- **C — helper/candidate:** `af404140284290a35d4bdcca6edc6fd64ad28107`, `/tmp/tv1-architecture-eval/candidate`.
- **D — deployment source:** `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, `/tmp/tv1-architecture-eval/deployment`.
- Trong các đường dẫn tương đối dưới đây, `C:`/`D:` chỉ đúng hai root này. Link GitHub pin full SHA để có thể kiểm lại.

**Kết luận:** năm contract, role graph, ingestion/projection/rebuild, API snapshot và frontend có các cơ chế kiểm chứng tương đối rõ; nhưng **chưa có bằng chứng end-to-end của actual Sepolia mới và chưa có đường bàn giao production hoàn chỉnh được xác nhận**. Tối ưu thời gian FUNDING riêng không hoàn tất BOOTSTRAP, xuất actual deployment manifest, registration năm role, DEMO, same-H API/UI hay release. Không được suy `COMPLETE_K2` của campaign thành `DEPLOYED_K2` của manifest hoặc release PASS.

Các điểm cần giải quyết thật sự:

1. FUNDING vẫn **TIMING_NO_GO** theo bằng chứng công khai mới nhất; BOOTSTRAP cần schedule/timing và grant riêng.
2. Continuation BOOTSTRAP trả proof/journal, chưa có lệnh xuất **actual Sepolia deployment manifest hoàn chỉnh** cho BE06 trong CLI đã đọc.
3. BE06 tạo metadata **bốn role raw**; API cần **đủ năm role**, kể cả `governance_token`. Vì vậy rebuild PASS chưa là serving readiness.
4. DEMO bảy operation được profile kiểm tra và dự trù tiền, nhưng adapter không cung cấp DEMO execution. Actual Executed + Defeated và mọi tiêu chí core còn lại chưa được thay thế bởi simulation.
5. Cần một packet dữ liệu cùng deployment/H/hash cho reference/rebuild/API/UI, gắn rõ application revision, deployment provenance và runtime config. Issue44 chưa chọn final release SHA/manifest.

## 2. Current evidence — không mở lại việc đã được nhận

|Nguồn|Điều thực sự đã có|Không được suy ra|
|---|---|---|
|[Issue20: TV2 allocation/accounting accepted](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7451736166)|Allocation `40572133875000000 wei`, trong đó monetary reserve `1932006375000000`; incoming credit `0.08 ETH` tại snapshot lịch sử; fee acquisition do bên gửi trả, tách ngoài 30 operation. Gas cap `500000000 wei/gas`, TTL300/K2 giữ nguyên.|Không phải fresh balance, mở rộng ngân sách, grant hoặc chứng minh UNKNOWN exposure cũ bằng 0. Không yêu cầu lại quyết định số học/faucet đã có.|
|[Issue20: owner chọn FUNDING 2/2/2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7455377024)|PR87 có TV1/TV2 exact-head APPROVED; public setup; schedule FUNDING 2/2/2 được chọn.|Không phải authority ký/gửi; actual private ledger chưa đọc. Model prefix2/4 vượt TTL dưới allowances đề xuất, nên NO_GO. Không dùng acknowledgement sáu signer BOOTSTRAP làm prerequisite giả cho FUNDING-only.|
|[Issue20: PR88 và latency](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7458272598)|Readonly prefix0 assumed-empty-memory proof 200 reads: `11.134860s`, concurrency tối đa4; old serial `22.12/20.65s` được tái dùng. Model đầy đủ candidate mean prefix0/2/4: `217.42/245.75/278.54s` với allowances đã nêu; stress prefix2/4 `320.27/378.07s`; warm proxy prefix4 `324.53s`.|Không controlled A/B đồng thời; không actual retained prefix2/4; không full real execution/timing confidence bound. CI SUCCESS vẫn **NO_GO**, không approve delta/installation/grant/release.|
|[Issue44 current integration](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7441538135)|PR78 đã merge Dev `970ef0e845c711487c26a76ced88f8f3eaa8c52b`; actual Dev-push workflows SUCCESS; HUMAN visual PASS do owner báo cáo, giới hạn inspected candidate.|Không còn gọi PR78 integration/HUMAN visual đó là pending. Nhưng final group scope/Option C, release SHA/manifest, dependency-risk disposition, actual Sepolia, selected-runtime E2E/clone/demo/report/video vẫn riêng.|
|[Issue44 TV3 core scope](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7439306230), [TV2 release matrix](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7431158067)|Core dashboard/governance/wallet/Treasury/API Docs, canonical snapshot, loading/error/responsive/keyboard; FR/BR/NFR/TC/INV không được giảm.|Defer What-if không loại bỏ core thiếu quỹ → top-up → retry cùng operation. Các dòng integration/visual pending trong matrix cũ đã bị comment current nói trên thay thế.|
|[BE06 historical receiver acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/be06.md#L18-L43)|#42 historical completed tại source/H/hash đã ghi; #40/#41/#43 giữ accepted scope, không yêu cầu chạy lại unchanged campaign.|Historical local bundle không phải selected-release hoặc actual Sepolia proof mới. Đánh giá này không mở lại các issue đã nhận.|

**Tài liệu có drift trạng thái:** `C:docs/sepolia-deployment.md:3–13,38–56,160–178` còn các mốc map/custody/backup/funds và mức tiền cũ. Current Issue20 đã có nhiều quyết định mới hơn; không dùng checklist lịch sử đó để yêu cầu tái tạo ví/backup/faucet hoặc chạy legacy deploy command. Phần kiến trúc/audit ở tài liệu vẫn hữu ích nhưng phải đọc cùng current issue. [Nguồn pin](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sepolia-deployment.md#L3-L58).

## 3. Bàn giao đủ năm contract — không nhầm ba nghĩa của “role”

Có **năm contract role** trong DB; **chín actor** trong map; và các **AccessControl permission role** của Treasury/Timelock. Không loại GOV khỏi manifest chỉ vì raw scanner chỉ hỗ trợ bốn role.

|Manifest key|DB contract_role|ABI version|Consumer|
|---|---|---|---|
|GOV|`governance_token`|`sc02-governance-token-v1`|Governor token/linkage, governance metadata, API, frontend delegate/voting power; không là raw BE03 event source.|
|BUD|`budget_token`|`oz-5.4.0-erc20`|Raw Transfer và ledger Treasury.|
|Treasury|`treasury`|`sc01-itreasury-v1`|BudgetDisbursed và kiểm liên kết BUD.|
|Timelock|`timelock`|`oz-5.4.0-timelock`|Operation lifecycle và role graph.|
|Governor|`governor`|`oz-5.4.0-governor`|Proposal/vote/lifecycle, GOV/Treasury/Timelock linkage.|

Nguồn: [`D:scripts/governance_local.mjs:12–23`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L12-L23); [`C:indexer/be06/manifest.ts:44–140`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/manifest.ts#L44-L140); [`C:indexer/api/server.ts:294–324`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/api/server.ts#L294-L324).

### 3.1 Điều kiện actual manifest được tiếp nhận

Đối với format Sepolia, parser yêu cầu `chainId="11155111"`, `mode="SEPOLIA"`, `status="DEPLOYED_K2"`, `confirmations="2"`, sourceCommit full40hex; đủ bốn raw role đúng một lần và GOV riêng, nonzero/distinct, có deploymentBlock canonical decimal và ABI GOV đúng. Parser hash **actual file bytes** khi load. Đây chỉ là **schema/binding intake**, không phải chứng nhận source deployment hoặc quyền vận hành. Parser không tự kiểm mọi receipt/roleMap/provenance/roleCheck trong manifest; cần upstream TV1/TV4 actual audit.

Actual handoff cần tối thiểu:

- Exact D provenance/compiler/dependency/artifact/ABI/source hashes; năm actual address + creation block + creation txHash từ canonical receipts. Predicted CREATE/profile template không được gọi là deployed identity.
- Chín actor map và case/profile/helper/source digests; actual retained funding/BOOTSTRAP claims, grants, attempt/journal/seal history; unsigned intent/signed identity/receipt links và cumulative actual fees. Không công khai raw signed bytes hay secret.
- K2 tất cả required sends, không unresolved signing/submit/pending/unsealed tail. K2 là hai descendants, **không consensus finality**.
- Final role/audit report tại confirmed H/hash, additional tip audit và recheck anchor; full history trước renounce, trước seed, sau seed. Các reports không phải authorization tự động.
- Full năm compiler ABIs/hashes cho receiver; sourceCommit vẫn là D dù application/helper về sau dùng SHA khác. Ghi mapping applicability giữa các SHA, không sửa manifest sourceCommit thành SHA mới chỉ để vượt guard.

D audit thực sự yêu cầu `manifest.sourceCommit === loadProject(root).provenance.sourceCommit` và equality toàn provenance; vì vậy audit D phải chạy với đúng D root/artifacts, không lấy C checkout thay root. [`D:governance_local.mjs:95–155,318–376`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L318-L376).

### 3.2 Final permission graph và cấu hình không được giảm

- Treasury `DEFAULT_ADMIN_ROLE` = Timelock duy nhất; `SPENDER_ROLE` = Timelock duy nhất.
- Timelock self-admin duy nhất; `PROPOSER_ROLE`, `EXECUTOR_ROLE`, `CANCELLER_ROLE` = Governor duy nhất. Zero-address executor không mở; deployer/admin cũ đã renounce; không unauthorized historical holder/RoleAdminChanged.
- Full operation history: không chấp nhận bootstrap operation qua initial funding, kể cả đã Cancelled/Done. Sau bootstrap, operations phải liên kết canonical Governor batch actions và state tương ứng.
- Governor → GOV/Timelock/Treasury, Treasury → BUD; timestamp clocks; proposal threshold50 GOV, quorum20/100 của1000 GOV, delay60s, votingPeriod300s, timelock120s; BUD supply20000, seed10000. Không đổi để vừa TTL.
- Sau complete bootstrap: A/B/C/D self-delegate và votes400/300/200/100 GOV; Treasury10000 BUD, funding10000 BUD, đúng Transfer/delegation history. GOV được chứng minh ở bootstrap/source audit dù không index raw GOV.

Nguồn: [`D:governance_local.mjs:378–475`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L378-L475); [`D:governance_operations.mjs:21–35,147–149`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_operations.mjs#L21-L35); [`C:sc10_case_bootstrap.mjs:142–255`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_case_bootstrap.mjs#L142-L255).

### 3.3 Source đã có gì, còn gap gì?

**Đã có:** D legacy deploy tuần tự tạo5 → grant5 → full bootstrap audit → lặp audit ngay trước renounce2 → final preFunding audit → delegate4 → final audit → BUD seed → final audit → `DEPLOYED_K2`. Mỗi send estimate pending+20%, gas block admission, giá/budget/balance, latest=pending=expected nonce; signed hash được persist trước broadcast; mỗi receipt chờ canonical K2. [`D:governance_sepolia.mjs:130–236`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_sepolia.mjs#L130-L236).

**Đã có ở continuation:** proof prefix17 tái dựng actual creation identities/receipts và original source audits; engine trả `COMPLETE_K2` khi đủ17 records, journal terminal `BOOTSTRAP_K2`. [`C:sc10_case_bootstrap.mjs:328–442`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_case_bootstrap.mjs#L328-L442); [`C:sc10_case_execution.mjs:626–654,766–773`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_case_execution.mjs#L626-L654).

**Gap handoff xác định từ source:** `sc10_bootstrap_continuation_cli.mjs:16–48` chỉ có `reconcile` và `execute-segment`; proof trả receiptLinks/identities/sourceAudits, không trả complete D deployment manifest theo schema BE06. Local exporter là **local-only** và gọi local audit/loopback, không là Sepolia exporter. Vì vậy cần một bước assembly/export readonly được đặc tả/kiểm độc lập, chỉ dùng retained actual bytes + fresh proof để tạo manifest/ABI/audit bundle mới, không chế receipts, không thay journal/history/status cũ, không signing. Đánh giá này không thêm tool đó. Có thể có quy trình operator ngoài tracked source; bằng chứng được giao chưa chứng minh quy trình ấy. [CLI](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_bootstrap_continuation_cli.mjs#L16-L48), [local exporter](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/export_local_handoff.mjs#L14-L61).

## 4. Backend/frontend không trực tiếp “ăn cùng một manifest”

### 4.1 Ba loại cấu hình/manifest khác nhau

1. **Deployment manifest:** chain/contract identity/provenance/receipts; BE06 intake.
2. **Backend runtime config + SQL registration:** bốn raw contract descriptors, actual numeric SQL deployment_id, fromBlock/K, RPC; SQL governance metadata và **năm** deployment_contracts.
3. **Application release manifest:** repository, app SHA, CI runId, ba image digest, migrationSet; không chứa deployment proof. Frontend nhận public runtime JSON/`__DAO_PUBLIC_CONFIG__`, không parse D manifest.

Nguồn: [`C:deploy/common.mjs`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/deploy/common.mjs), [`C:deploy/preflight.mjs:6–63`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/deploy/preflight.mjs#L6-L63), [`C:frontend/src/chain/config.ts:3–51`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/frontend/src/chain/config.ts#L3-L51).

### 4.2 Ranh giới bốn raw role / năm serving role

- `verifyMetadata(strict)` bỏ `governance_token` khỏi supported raw set; không nên thêm GOV vào raw config để chữa API. [`C:indexer/storage.ts:109–133`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/storage.ts#L109-L133).
- BE06 `createMetadata` chỉ insert `config.contracts` — **bốn role**; GOV address được ghi vào `governance_config`, không tạo row `deployment_contracts.governance_token`. [`C:indexer/be06/rebuild.ts:242–266`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/rebuild.ts#L242-L266).
- API `servingMetadataReady` yêu cầu đúng năm role/ABI và mọi deploymentBlock<=publicationH; thiếu GOV → `503 DATA_NOT_READY`/`UNVERIFIED_DEPLOYMENT_METADATA`, dù raw/projection đã có. [`C:indexer/api/server.ts:217–237,294–324`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/api/server.ts#L217-L237).
- Đây là **ranh giới consumer có chủ ý**, không phải bằng chứng indexer mất GOV logs. Existing local QA07 và container smoke **đăng ký GOV riêng**. QA07 lấy `deployment_id` từ `INSERT … RETURNING` rồi insert đủ5; container smoke chú thích đúng ranh giới. Chúng chứng minh pattern đã tồn tại, **không là production Sepolia registration command**: QA07 deploy local, smoke cứng chain31337/K0 và output test-only. Không chạy các helper đó trên deployment thật. [`C:check_qa07_e2e.mjs:123–130`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/check_qa07_e2e.mjs#L123-L130), [`C:container-smoke-prepare.mjs:9–48`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/cd/container-smoke-prepare.mjs#L9-L48).

**Acceptance registration:** TV2 cần packet/transaction registration có provenance đã audit, đủ5 rows đúng chain/address/ABI/deploymentBlock; `deployments.deployment_block` = min deploymentBlock của **bốn raw role**, không phải GOV sớm hơn; scanner fromBlock<=raw minimum và phải đủ header prefix từ raw minimum. Manifest `scanFromBlock` vẫn có thể là earliest GOV theo D. Không đánh đồng hai mốc. Public API/frontend deploymentId là **deployment_name**, scanner dùng numeric SQL ID thực. Đây là điều `deploy/preflight.mjs:10–17` kiểm trực tiếp.

Không có generic production Sepolia registration workflow hoàn chỉnh được chứng minh trong phạm vi source/design đã đọc. Cần đóng bằng một quy trình TV2 được review và evidence actual registration/readiness; không “fix” bằng hạ API gate, sửa K hoặc fake metadata.

### 4.3 Frontend acceptance cụ thể

- Read-only API cần API base + chainId + **deployment_name**. Wallet mode thêm public RPC và cả năm địa chỉ; thiếu RPC/địa chỉ có thể vẫn read-only hợp lệ, không là full wallet acceptance.
- Container bắt buộc runtime public config trước module load; không fallback fixture. Runtime server whitelist public fields, không secrets; `VITE_DATA_SOURCE=live`. [`C:container-frontend.mjs:6–27`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/cd/container-frontend.mjs#L6-L27).
- Summary so sánh cả năm contract address với config. Các trang pin chain/deployment/H/hash/revision, reject context drift/duplicate/gapped pagination; fixture không cho write. [`C:frontend/src/data/api.ts:51–102,140–179,239–257`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/frontend/src/data/api.ts#L51-L102).
- `verifyDeployment()` trước Governor send kiểm live RPC chain, bytecode cả5 và4 linkage. Nó **không thay full runtime/constructor/role/history source audit**, và reads này ở tip chứ không pinnedH. `waitForReceipt()` frontend nhận success receipt/replacement semantics, không khai báo K2 như source deployment checker. Vì vậy UI “success” không tự đủ deployment evidence K2. [`C:transactions.ts:23–75`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/frontend/src/chain/transactions.ts#L23-L75).
- Preflight so khớp địa chỉ **nếu được cung cấp**, không bắt mọi wallet field phải có; chỉ kiểm code `latest`, không full role graph. Container/read-only preflight PASS không tương đương full wallet/visual/E2E acceptance.

## 5. Same-H audit → rebuild → API → UI: tiêu chí đầy đủ

### 5.1 Chọn và giữ H đúng nghĩa

Có ba thời điểm khác nhau: proposal snapshot **S** là timestamp; raw checkpoint/projection **H** là block; API immutable snapshot có thêm **revision/TTL**. Không dùng browser clock, current head hoặc block number trùng nhưng hash khác thay nhau.

D `checkSepoliaRoles` tự chọn `head−2`, audit confirmedH và thêm unconfirmed tip; không có API `--at H` trong wrapper đã đọc. Audit source dùng number-tag calls và kiểm lại anchor; BE06 dùng historical EIP-1898 hash-tag `requireCanonical`. Vì vậy để claim cùngH phải lấy **H/hash thực được role audit xuất**, rồi ràng buộc downstream vào cặp đó; tipCheck là kiểm bổ sung, không đổi H. Nếu H đã đổi/reorg thì dừng, không đổi hash im lặng. Nếu cần audit lại một H do bên khác chọn, cần quy trình readonly được review, không giả current wrapper đã hỗ trợ tùy ý H. [`D:governance_sepolia.mjs:81–104`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_sepolia.mjs#L81-L104).

Sau DEMO cần H bao gồm actual Executed + Defeated và ledger tương ứng. Pre-demo bootstrap H không thể dùng để tuyên bố có demo events tương lai. Có thể giữ hai packet/bootstrapH và finalDemoH, nhưng chỉ claim cùngH **bên trong** mỗi packet.

### 5.2 Acceptance matrix cho lượt deployment mới

|Gate|Tiêu chí chấp nhận / artifact cần có|Không đủ|
|---|---|---|
|A. Chain/source|Actual manifest theo §3; final source/roles/history audit H/hash, receiptsK2, canonical recheck; D source/artifact identity và đúng policy.|Template/profile/fork receipt, status string, CI green.|
|B. Actual core demo|Đúng deployment: Executed A+B=700For,1000BUD ra, Treasury9000; Defeated D=100For thiếu quorum, không payout; real timestamp delay60/vote300/timelock120; proposalId/requestId/operationId/descriptionHash/calldata/receipt links chính xác.|Warped Anvil, current UI screenshot, planned bảy calls. Core thiếu quỹ→top-up→retry và required negatives vẫn phải có applicable evidence riêng, không mặc định bảy demo rows cover tất cả.|
|C. Raw/projection reference|Correct numeric SQL ID, bốn-source raw scope/K2, năm serving rows; raw checkpoint>=H, publication **chính xác H/hash**, contiguous headers, timestamp/revision đúng, no business decode failure; BUD Transfer là ledger, BudgetDisbursed chỉ liên kết không cộng đôi.|Raw replay trong cùng DB, checkpoint không có publication, publication mới hơn bị lọc giả lịch sử.|
|D. Independent rebuild|Reference readonly; target khác và rỗng, migrations001–005; explicit H<=head−2, đủ historical RPC; target checkpoint/publication=H/hash, không raw/header sauH. Lưu manifest file digest, rebuild report, hai normalized exports, compare equal/0mismatch và chain cross-check cả reference/target.|Tái dùng DB serving làm target, rebuild làm sạch DB cũ, compare chỉ summary/count.|
|E. Serving/API|Registration đủ5; recovery ready, scopes/revisions/raw/projection/header prefix khớp; health và endpoints dùng deployment_name; summary/proposal/vote/operation/transfers pinned H/hash/revision, exact integer strings, error/cursor/recovery semantics giữ nguyên.|HTTP200 một endpoint; BE06 success không GOV row; gọi API mỗi trang không pin context.|
|F. Frontend|Public runtime config/API/RPC/5addresses khớp packet; live dataKind=chain; UI summary/details/history cùng APIH/hash/revision; stale/reorg/recovery invalidates old context; wrong-chain/fixture/not-ready không write; wallet action và receipt/event feedback đúng current applicability; visual scope/viewport/keyboard/state evidence ghi đúng source.|Fixture preview, host config đúng nhưng browser tải config cũ, frontend tip linkage check thay source audit, local historical visual PASS đổi nhãn actual Sepolia.|
|G. Release|Group chọn scope và exact app releaseSHA, image digests/migrations/runtime bindings; source applicability đến D/helper; independent acceptance, risk disposition, clean clone và report/slides/rehearsal/video theo Issue44.|Image publish/PR merge/ngân sách/custody confirmation.|

Nguồn BE06: [`manifest.ts:44–155`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/manifest.ts#L44-L155), [`rebuild.ts:122–227,275–349`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/rebuild.ts#L275-L349), [`compare.ts:72–105,153–180,392–445`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/compare.ts#L153-L180); API [`server.ts:187–237`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/api/server.ts#L187-L237). Demo criteria: [`sepolia-deployment.md:184–197`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sepolia-deployment.md#L184-L197).

**Lưu ý thực hành, không phải lệnh vận hành:** reference BE06 bắt buộc publication đúngH; nếu worker đã advance thì API cache cũ không tạo lại reference SQL H. Cần kế hoạch evidence/reference pinnedH riêng trước execution hoặc một reference deployment/read-model độc lập được cấp scope; không tự pause/restart worker/PostgreSQL, overwrite cache hay lấy latest rồi đổi nhãn. API snapshots có TTL nên xuất evidence trước expiry; snapshot mất phải xử lý theo409/canonical context mới, không fake history. Thêm GOV registration vào target để phục vụ API là bước riêng sau rebuild; BE06 scope compare chỉ lấy bốn raw role nên không chứng minh GOV serving row. [`compare.ts:77–81`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/indexer/be06/compare.ts#L77-L81), [`docs/be06.md:70–108`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/be06.md#L70-L108).

## 6. So sánh kiến trúc end-to-end, không chỉ FUNDING latency

### 6.1 Những chi phí/ràng buộc không thể bỏ bằng đổi wrapper

- D sender gọi `waitConfirmed` sau **mỗi** send; latest=pending là guard chống outstanding tx. Đưa nhiều signed sends vào mempool để chờ K2 chung sẽ đổi causal/nonce/risk model, không phải tối ưu reads tương đương.
- Whole BOOTSTRAP17 sends đợiK2 tuần tự: riêng hai descendant blocks mỗi row đã là `17×2×12=408s` dưới giả định12s/block, chưa inclusion/RPC/private overhead; thường một inclusion+K2 là612s. Không phù hợp một authority300s. Đây là phân tích giả định, không đo mạng/guarantee.
- BOOTSTRAP source audit **đọc mọi block và mọi transaction receipt trong range từ earliest deployment đến H**, sau đó kiểm role/operation logs; `checkSepoliaRoles` làm confirmed audit và tip audit, lặp tại các irreversible gates. Chi phí tăng theo số block/tx công khai, không chỉ17 records của case. Trì hoãn lâu giữa segments có thể làm audit suffix lớn hơn; không có upper bound RPC-cost thực tế trong evidence được đọc.
- Retained-prefix identity/receipt/canonical/K2 proof lặp theo prefix/các private gates là safety semantics, không được bỏ để “fit300”. Những pure deterministic computations có thể được cân nhắc memoize với exact immutable key, nhưng fresh RPC/source/receipt observations phải giữ.

Nguồn: [`D:governance_sepolia.mjs:162–224`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_sepolia.mjs#L162-L224), [`D:governance_local.mjs:265–303`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L265-L303), [`C:sc10_case_execution.mjs:611–637,716–764`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_case_execution.mjs#L611-L637), [`docs/sc10-case-adapter.md:76–80`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sc10-case-adapter.md#L76-L80).

### 6.2 Ma trận lựa chọn

|Phương án|Ưu điểm|Giới hạn/điều kiện end-to-end|
|---|---|---|
|**Toàn bộ serial / whole-stage**|Dễ giải thích causal order; code D/guards đã có; ít claims/đơn authority.|Không giải quyết bootstrap17/TTL300; funding6 nhạy partial expiry; fail-stop không là general recovery. Chỉ có giá trị baseline source, không khuyến nghị chạy case thật như hiện trạng.|
|**Bounded readonly concurrency, writes vẫn serial**|Giảm critical path các nhóm public reads độc lập; không tăng signed in-flight exposure; có thể giữ lượng/định danh observation.|C hiện chỉ pool code/nonce/balance latest/pending theo **địa chỉ tách biệt**, max4, giữ thứ tự trong từng địa chỉ, snapshot inputs, dừng queue/drain in-flight, trả đúng index. Không tự làm receipt/source audits nhanh, không snapshot atomic across methods. Mean prefix0 tốt hơn chưa chứng minh whole schedule. Áp dụng thêm cho receipts/blocks chỉ sau dependency analysis/review riêng; không tự dùng JSONbatch/cache/retry hoặc đổi số lần proof.|
|**Phase grants / continuation**|Chia điểm quyền hạn theo safety boundary; một lỗi không tái ký prefix; cumulative account/history giữ qua segments. FUNDING2/2/2 owner đã chọn; bootstrap candidate5/5/5/2 có entry/pre-renounce/pre-seed gates.|Thêm human grant/claim/fsync và full prefix proof, có thể làm tổng thời gian/chi phí tăng. Bootstrap schedule chưa là owner selection;5 CREATE rows không đồng đều: Governor gas/admission và source audits khiến row-count không đủ làm time budget. Mỗi boundary phải NO_GO nếu không đủ remaining time; clean handled partial chỉ review cho **NEW** untouched-suffix grant tới original boundary. Missing/unsealed/UNKNOWN không tự recover.|
|**Public-proof / private-signing separation**|Phù hợp kiến trúc hiện có: phần planning/profile/source artifacts trước private capability; signer chỉ mở sau exact grant+durable attempt/journal+fresh gates; funding chỉ deployer, bootstrap sáu signer.|Preproof chỉ giảm công việc chuẩn bị ngoàiTTL, không phải authorization hay snapshot lease. Sau grant/claim và trước private callback/sign/send vẫn revalidate full gates, expiry; không bỏ reads chỉ vì đã có public certificate. Không đưa passwords vào public process/argv/env. Separate process/hardware signer có thể là hướng thiết kế dài hạn nhưng không tồn tại như một quyết định được duyệt; remote signer thêm custody/transport/identity/cancel/UNKNOWN threat model.|
|**Pipeline/concurrent signing hoặc tăng TTL/bỏK**|Có thể giảm wait trên giấy.|Không phải equivalent implementation: đổi outstanding nonce, audit-before-renounce, pending admission/state, signing authority duration/exposure; trái giới hạn hiện tại. Không chọn trong đánh giá này.|

Concurrency source: [`C:sc10_independent_reads.mjs:1–44`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_independent_reads.mjs#L1-L44). Funding phases/accounting/timing/crash semantics: [`docs/sc10-funding-continuation.md:14–73`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sc10-funding-continuation.md#L14-L73). Bootstrap boundaries: [`docs/sc10-bootstrap-continuation.md:7–79`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sc10-bootstrap-continuation.md#L7-L79).

### 6.3 Kiến trúc hợp lý nhất trong các ràng buộc hiện có

**[INFERENCE — đề xuất, không approval/authority]** Kết hợp **serial mutation + bounded independent readonly work + explicit phase grants + public/private separation**, thay vì chọn một trong bốn như các lựa chọn loại trừ nhau.

Trình tự end-to-end cần có trong thiết kế/acceptance:

`immutable profile/source → public proof + timing NO_GO/GO decision → separate exact FUNDING grant từng boundary → retained actual funding evidence → separate BOOTSTRAP schedule/six-signer acknowledgement + grants → final actual source audit → readonly deployment handoff assembly → TV2 five-role registration + raw/projection → separate authorized DEMO + final-H proof → independent same-H rebuild/compare → API/UI same-H evidence → selected-release acceptance`.

Khả năng feasibility phải đánh giá **last authorized send**, không chỉ final receipt observation: final K2 có thể hoàn tất sau expiry nếu mọi dispatch hợp lệ; expiry không hủy transaction đã ký/broadcast, cũng không mở extra send window. Các phần human review/unlock/sign/fsync/polling/canonical/state rechecks, receipt-prefix growth và public-chain audit growth đều nằm trong model. Per-callp95 không là end-to-end percentile,12s block không là inclusion guarantee, gas estimate PASS không là admission/inclusion assurance cho Governor CREATE.

Không sửa TTL300/K2/caps/margins; không reset historical guard hoặc dùng funds mới bù UNKNOWN cũ. No-go ở bất kỳ phase nào dừng trước capability kế tiếp. Máy cùngUID/filesystem vẫn là trust assumption; fsync/inode/seal không là anti-rollback/hardware attestation/power-cut proof.

## 7. Danh sách blocker và exit criteria để tích hợp báo cáo

### B1 — Feasibility/authority chưa khép kín

**Hiện trạng:** current public record FUNDING NO_GO; actual-prefix/private overhead chưa established; BOOTSTRAP schedule/timing/no-go decision và six-signer acknowledgement riêng. **Exit:** mô hình/đo bounded đúng code + retained prefix thực được cấp scope, full last-send path có conservative bounds/margin; owner timing/partial-HOLD disposition rõ; chỉ sau đó fresh exact grant từng segment. Không yêu cầu lại budget/custody đã nhận.

### B2 — Handoff artifact từ continuation sang deployment consumer

**Hiện trạng:** completed campaign proof không là complete deployment manifest; local exporter không dùng cho Sepolia. **Exit:** specification/implementation hoặc operator procedure readonly được review, actual-byte provenance/receipt identity/canonicalK2/final audit liên kết đủ; generated manifest qua parser rồi upstream actual source audit; không rewrite retained history, không tạo giả legacy status. Chỉ có checksum mà không semantic proof là chưa đạt.

### B3 — Registration/serving governance_token

**Hiện trạng:** BE06 tạo4; API yêu cầu5; pattern đủ5 có trong local test-only runners. **Exit:** TV2 nhận đúng actual manifest/GOV identity, đăng ký5 rows cùng chain + metadata verified, actual deployment_id/name rõ, raw start và GOV start tách đúng; API health/summary/read endpoints không còn thiếu metadata, without lowering gate. Rebuild target chỉ trở thành serving candidate sau registration/readiness riêng.

### B4 — DEMO execution và current-deployment evidence

**Hiện trạng:** seven-demo calldata/budget được validate nhưng adapter chỉ FUNDING/BOOTSTRAP. [`C:sc10_case_profile.mjs:32–46`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/scripts/sc10_case_profile.mjs#L32-L46), [`docs/sc10-case-adapter.md:48`](https://github.com/SE2026-21-1/dao-budget-simulator/blob/af404140284290a35d4bdcca6edc6fd64ad28107/docs/sc10-case-adapter.md#L48). **Exit:** reviewed human/wallet/CLI path gắn actual source/manifest, fresh separate scope/authority, giữ caller budget/nonce, real delays/receipts/balances/state; record Executed+Defeated và applicable core requirements. Không thể lấy đủ bootstrapped17 để đóng SC10.

### B5 — Same-H packet, app runtime và release selection

**Hiện trạng:** historical backend/FE acceptance có giá trị nhưng không là new-case same-H packet. **Exit:** đủ A–G ở §5, explicit multi-SHA applicability (D/helper/app release), artifact/runtime digests, exact chain/name/SQL ID/5address mapping, reference/targetH/hash/exports/compare/API/browser context; Issue44 group/release/risk deliverables được chốt riêng. Không mở lại accepted historical source campaigns nếu không có affected delta.

**Không có hoạt động kiểm thử mới trong note này.** Main có thể dùng các source references và acceptance matrix trên để đối chiếu với lifecycle/fault experiments riêng; không suy inference ở đây là runtime result hoặc tự cấp operational authority.
