# ATT25 — mandatory architecture acceptance gate

## Quyết định: DESIGN_NOT_FEASIBLE

**Với current case, dataset và mandatory criteria không đổi, chưa thể chọn kiến trúc đáp ứng đầy đủ yêu cầu. Không bắt đầu implementation.** Decisive gate: **AC04 NOT_SATISFIED**. Claim “không có prior NEW signing/submission hoặc unaccounted signed-but-unsent exposure” và “original relevant retained-history coverage đầy đủ” không thể chứng minh từ dataset hiện tại. Current custody, nonce, forward journal, service DB, framework adoption hay risk acceptance không tạo missing historical facts.

Đây **không** phải kết luận DAO/Ethereum/Sepolia bất khả thi nói chung hoặc original evidence chắc chắn đã mất vĩnh viễn. Nó là DESIGN_NOT_FEASIBLE **under current assumptions/evidence**, đúng phạm vi architecture acceptance cho current case. Có thể đánh giá lại nếu xuất hiện genuinely new admissible original source với locator/provenance/coverage đáp ứng claim và independent acceptance; không mở lại generic search, memory attestation, reset/actor replacement/migration hay alternate execution.

**Supersedes previous adoption recommendation:** bounded Ignition hybrid trong research `644cae9b91a91d964c0a0464b906f855129d11c0` chỉ còn là reference/candidate metadata direction, **không phải recommended implementable architecture hoặc complete solution**. Không đầu tư spike/adapter/integration trên cơ sở nó trước khi mandatory feasibility và permitted-scope gates thực sự đạt. Không nâng framework popularity thành independent security acceptance.

## Bốn tầng trạng thái — không đánh đồng

1. **Framework feature:** có source cho graph/journal/nonce/reorg/status tracking.
2. **Design property:** chỉ hỗ trợ một số claim trong stated trust/coverage scope; không đủ tất cả mandatory criteria.
3. **Verified implementation:** không có proposed adoption implementation được chạy/kiểm chứng trong research này; không đánh dấu VERIFIED cho reasoning/source.
4. **Blocker closure:** F97/Q95/TIMING_NO_GO/Continuity **không blocker nào đóng** bởi assessment.

## Mandatory matrix AC01–AC12

|ID|Requirement|Status — proposed adoption/current case|Assurance/evidence gap quyết định|
|---|---|---|---|
|AC01|Original authorization lifetime correctness|**BLOCKED**|F97 chưa accepted final fix. Ignition process-local Date.now timer/Safe nonce không chứng minh original grant expiry qua delayed startup/restart/rollback|
|AC02|Funding/bootstrap compatibility/history binding|**BLOCKED**|Q95 profileV3 funding→bootstrap/export chưa accepted; framework future IDs không thay case/profile/history/prefix17 bindings|
|AC03|Intended-path timing qualification|**NOT_SATISFIED**|H611.037706/U27.277786/RUNKNOWN/budget81.684508 trước R/margin, margins30/60UNQUALIFIED; monitoring không hard completion/drain bound|
|AC04|Required historical continuity claims|**NOT_SATISFIED**|No-prior-signing/full relevant original coverage chưa demonstrable; không source locator mới; không framework nào biết unsubmitted offline signatures|
|AC05|Forward continuity/durable coverage|**CONDITIONAL**|Ignition O_DSYNC journal là source support, không intended-environment lifetime completeness, authenticity, out-of-tool capture hoặc coverage proof|
|AC06|Transaction identity integrity|**SUPPORTED_BY_SOURCE**|Safe domain/nonce/signature checks và current DAO identity guards có source; không proposed adapter qualification; SafeTxHash ≠ Ethereum hash, outerreceipt ≠ inner success|
|AC07|Duplicate execution/unauthorized spending|**SUPPORTED_BY_SOURCE**|Treasury paidRequests/onlyRole, Governor restrictions, Safe nonce/OZroles có source; session caps/exclusive-use/current actor integration chưa được framework chứng minh|
|AC08|Safe interruption/recovery|**NOT_SATISFIED**|Default Ignition resend/Relayer replacement-NOOP không tương đương no-resend/fresh-authority/ambiguous HOLD contract|
|AC09|Receipt/canonical membership/reorg|**CONDITIONAL**|Service hash checks/atomic rewind và current strict BE06 binding hỗ trợ bounded scope; không atomic snapshot, consensus finality hoặc actual deployment proof|
|AC10|Retention/integrity/backup|**UNKNOWN**|Captured files/Git digests không private original retention/authenticity/backup retrieval. Historical-record custody và backup chưa biết|
|AC11|SC/FE/BE/Indexer/PG/Infrastructure compatibility|**CONDITIONAL**|Current approved e17/OZ pin và strict proof consumer phải giữ. Ignition address/build-info output không đáp ứng BE06 bundle protocol; dual toolchain chưa tested|
|AC12|Actual Sepolia product acceptance|**NOT_SATISFIED**|Không actual manifest/finalroles/receipts/K2/Executed+Defeated/same-H/human acceptance; CI/framework docs không thay chúng|

**VERIFIED = 0** trong matrix này; đây không phủ nhận historical accepted tests đúng scope. Mỗi row trong `acceptance-matrix.json` có requirement, source evidence/URL, assurance argument, verification method, falsifiable acceptance, external dependency và residual risk.

## Blocker → design traceability

|Blocker/root cause|Required property và industry evidence|Assumptions/limits|Verification/acceptance còn thiếu|External dependency/risk|
|---|---|---|---|---|
|F97: published original-lifetime behavior violation, affected7e2fd650|No new capability after original expiry, kể cả delayed startup/rollback; Ignition tracking timer chỉ confirmation wait, SafeTx không generic expiry|Trust original timing evidence; signatures/physical work không tự hết hiệu lực theo localTTL|Future **permitted** final-source regression/CI + independent finding resolution, giữ floors; không reproduce ở đây|Defined legitimate scope + applicable STOP disposition + named implementer; không chuyển vấn đề sang framework timer|
|Q95: retained profileV3 funding chưa compatible bootstrap accepted|Immutable case/profile/history xuyên funding→bootstrap→export; Ignition reconciliation/future IDs không có SC10 proof semantics|Không downcast/reset/adopt history, không dùng changed/SUCCESS artifact reconciliation thay source provenance|Permitted exact-source transition/intake bindings accepted bởi independent reviewers; claimed PR97 implementation chưa được đánh giá ở đây|Property tách F97 nhưng current candidate cùng STOPPED scope; không đổi tên/branch để tiếp tục|
|TIMING: conditional horizon chưa qualification|Admission/capability validity phải tách completion/drain; framework monitoring không bound network/inclusion/physical tails|Không R=0/p95-as-hardbound; nonoverlap accounting, correlated tails explicit|Intended-path exact-source/environment uncertainty/endpoints/physical-drain evidence, justified margin và scoped risk decision sau correctness|AC01/02 và permitted intended-path work; backend/DB/RPC/host vẫn có cost, không biến background worker thành completion guarantee|
|Continuity: missing original relevant history|Required case/actor/interval completeness phải có admissible original evidence; journal/service chỉ biết captured/submitted events|Không lifetime inference từ current chain/custody hoặc record absence; recoverability chưa confirmed|Original locator/provenance/coverage và independent acceptance; code/test không chứng minh facts không quan sát|AC04 decisive unmet; không chuyển requirement sang wallet/DB/service hoặc dùng forward history thay past|

`blocker-to-design.json` lưu đủ root cause, requirement IDs, source URLs, design properties, assumptions, limits, verification/acceptance, external dependencies, remaining risk và bốn tầng feature/design/implementation/closure.

## Failure-mode analysis — requirements/observables, không execution route

Mọi acceptance dưới đây cần independent **exact-source/environment scoped verification nếu và khi được phép**; không test/reproduce trong phiên này.

|Failure mode|Expected safe outcome|Required evidence / observable acceptance|Residual risk|
|---|---|---|---|
|Process crash|Partial/ambiguous truthfully retained; no auto-resend|Pre/post crash identity/checkpoint/coverage; no ungranted successor|Effect có thể xảy ra trước record|
|Host restart|Không tạo renewed lifetime/implicit resume|Original-grant time/provenance + retained identities; age không reset|Clock trust/power-loss/FS assumptions|
|RPC timeout|Unknown send/observation giữ ambiguity|Bound request/hash/phase/timeout; không false unsent/success/new authority|RPC có thể nhận trước timeout|
|Network interruption|Unavailable/unverified, không auto-resubmit|Connection/phase/identity/failure scope; không success thiếu proof|Remote effect/late response|
|Database unavailable|Not-serving-ready; giữ atomicity/diagnostics|DB transaction/readiness/rollback results; restart không làm diagnostic DB ready|On-chain effect không rollback bởi DB|
|Disk full|Không cấp capability cần prejournal khi persistence lỗi|Write/flush result, phase/identity, partial file classification|Prior signed/submitted effect vẫn tồn tại|
|Evidence persistence failure|Unsealed/gap explicit, không claim completeness|Required write ordering/identity/durability outcome; không sealed success sau failure|Durability ACK không power-loss/antirollback proof|
|Clock discrepancy|Fail-stop nếu original lifetime không xác lập|Wall/monotonic original binding; rollback/stall/startup observable outcomes|Trustedhost clock/physical effects|
|Authorization expiration|Không new capability sau original expiry|Bound original grant + elapsed/phase; prior results retained|Signature/remote work không bị thu hồi|
|Partial completion|Incomplete, không aggregate success/automatic next authority|Proved effects + unmet operations/closure and prefix scope|Reorg/unsealed tail|
|Ambiguous tx status|Identity/HOLD preserved; không retry entitlement|Local/observed identity, null/conflict response scope|Offline/private/dropped tx không quan sát|
|Blockchain reorg|Invalidate affected verification/readiness|Prior/current hashes, receipt membership/checkpoint/consumer revision|Deep reorg/non-atomic multiread/provider inconsistency|
|Incorrect chain ID|Reject identity/configuration before capability|Expected11155111 vs observed chain/domain; wrongchain fixture rejected|Malicious RPC claim không consensus proof|
|Incorrect deployment identity|Reject wrong source/map/address/profile/manifest|Exact expected/observed bindings; no default substitution|Address match không provenance/continuity|
|Concurrent execution|No conflicting writer/nonce admission|Actor/session/claim/ownership evidence; race tests no extra capability|Outside-tool/hostile sameUID/unknown history|
|Artifact mismatch|Reject provenance even if framework reconciliation permits|Full-byte/source/compiler/dependency/ABI/runtime digests|Metadata/link/constructor differences|
|Backup failure|Retention criterion unmet, preserve originals|Actual permitted retrieval/restore evidence; no plan/checksum-as-backup|Original/backup có thể chưa từng tồn tại|
|Recovery failure|Remain blocked/ambiguous/unsealed, không reset/resend|Recovery scope/failure và unchanged original identities; no fabricated success|Framework autorecovery conflicts; missing facts remain|

`failure-mode-analysis.json` ánh xạ từng mode vào AC IDs, independent verification condition và residual risk. Đây không phải claim implementation đã xử lý được các failure modes.

## Source references và input attribution

Tái sử dụng pinned research `644cae9b91a91d964c0a0464b906f855129d11c0`, không thêm industry campaign:

- Hardhat3.25 commit `6895b64cbdcd9b60dd9e1233605a5782e50562d7`: Ignition `file-journal.ts:26–66`, `reconcile-artifacts.ts:31–53`, `transaction-tracking-timer.ts`, dropped-transaction resend test và SUCCESS artifact reconciliation test.
- Safe1.5 commit `dc437e8fba8b4805d76bcbd1c668c9fd3d1e83be`: Safe.sol identity/nonce/inner failure/hash fields; execution/signature tests.
- SafeService6.16 commit `6177c7aa094f7cb53a02d8db3b1758b3efe03ba6`: `history/serializers.py:188–195`, `services/reorg_service.py:89–199`, reorg tests.
- OZContracts5.7 commit `cab19933c33c2ad1d4c7a84864a3601dddfd16f3`: Timelock operation states and tests; reference only, current/e17 pin stays `c64a1edb67b6e3f4a15cca8909c9482ad33a02b0`.
- OZRelayer1.10 commit `e9b13408733f56f32440559d00febd3f9abd24ac`: expired→NOOP `status.rs:398–399`, nonce race limits `nonce.rs:140–153,225–232` và inline tests.
- Decision-v1 `2071073d677f06711879ce3ed28a5f7ec4c1d37f`, current published F97/TV1/TV2 scope và Q95 finding/accepted reviews; evidence references có trong prior packet, không inspect V7 source.

Exact URLs/digests và line mappings được tái sử dụng trong `input-attribution.json`/AC/traceability files. Source inspection không equivalent execution hoặc independent adoption security review.

## External dependencies và effort gate

1. AC04: genuinely new admissible original source, existence/coverage không được giả định; không generic search, private access hoặc memory reconstruction.
2. AC01/AC02: appropriately permitted defined scope, operator STOP disposition, named implementer, accepted final-source correctness/compatibility. Support general guidance không override hoặc specific permission; không duplicate request.
3. AC03/AC05/AC08–11: exact intended environment/source verification và fulfilled forward retention/backup obligations; framework timers/services không bound physical work.
4. AC12: technical clearance và separate operational authority rồi actual Sepolia product evidence; không chạy bước nào trong phiên này.

**Implementation effort hiện tại: không ước lượng một deliverable hoàn chỉnh hoặc cấp budget implementation.** Prior 2–4 engineer-weeks chỉ là conditional bounded tooling estimate, **không** estimate giải quyết AC04 hay deployment. Thêm code/engineer-days không khôi phục facts chưa được quan sát. Chỉ estimate lại phần implementation sau khi decisive evidence feasibility/permitted-scope gates có thay đổi thực chất. Không yêu cầu chọn framework, chọn margin hoặc accept unknown history để mở gate.

## Evidence và preservation

Run riêng, manifest/criteria trước command, raw GitHub/API/command outputs/exits/UTC, source attribution, matrices, failure analysis, result/inventory/checksums được lưu. No tests/build/benchmark/liveRPC/implementation/preserved-V7/source execution, no wallets/operations/production mutation. Không backup verification; remote Git availability/checksums chỉ có đúng scope đó. Không xóa/ghi đè prior failed runs/evidence. D1 COMPLETE, F97 OPEN/Q95 separate, TIMING_NO_GO/continuity HOLD/TTL720 inactive/Release HOLD giữ nguyên.
