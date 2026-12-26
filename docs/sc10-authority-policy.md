# PR88 authority policy: TTL480 funding V4, historical TTL300 retained

## Amendment TX-r1 — fresh Option C only, POLICY APPROVED / NOT ACTIVATED

[D2-TX and D3-A08 approved 4/4](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7864274704).
This does not approve an implementation, signer, case, wallet ceremony or funds.

[D1 and D4 closed 4/4](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7860821590):
broad TTL research CLOSED, exhaustive A03 DEFERRED_ADVANCED_ASSURANCE, #114
source only. Preserve #112 replay and #116 engine measurements (4/10 negative
margins, B10–13 722.998 s model); legacy TIMING_NO_GO, not a prerequisite for
an independently approved replacement. TTL480 is not governance, Timelock,
API p95 or indexing freshness. No change to the 49 requirements.

| Existing control | Proposed replacement for a separately approved fresh case |
|---|---|
| `sc10_authority_policy.mjs` profile/format lifetime; `sc10_case_execution.mjs` authorityTime, unexpired, admit/admitFunding and V4 remaining path; `handoff/sc10-funding-222/public-core.mjs` generation/verification | Reconsider R2-07 only for one exact **action permit**. No aggregate 480 s sign/send window. Inventory has an independently pinned absolute close but grants no signing right. Keep 2/2/2 and #116 boundaries **for storage**, not as spending grants. |
| Segment authority, claim/seal in `sc10_case_journal.mjs`, replay in campaign proofs | Keep exclusive original ledger and durable attempt. After public checks and quote, operator approves once per row (6 funding + 17 bootstrap), binding inventory digest, case/profile/helper/source, claim, preceding K2 proof, chain, signer, nonce, destination/CREATE, calldata, value, gas and price. No blanket approvals. The seven governance actions stay separately user-confirmed. |
| Whole remaining segment must fit V4 floors | Operator sets absolute sign/dispatch cutoff within approved session and quote validity, based on remaining private load, revalidation, journal and submission allowance only. No default duration. Reject stale/insufficient allowance, rollback, changed intent or expiry before private entry, signing or transport. Journal decision before load and signed identity before dispatch. No renewal, resend or replacement. |
| Confirmation and later rows share segment clock | After dispatch, observe only, even after expiry. Reconcile canonical signed identity, successful receipt, ancestry, K=2, roles, dependencies, balances/reserves before asking anew. Unknown tail, crash, reorg, missing ledger/pin or spent permit: HOLD, preserve evidence, independent disposition. Expiry cannot revoke signed bytes already released. |
| A08 global pending digest | Revalidate #116 impact frames around mutable checks including funding. Allow only proven unrelated simple transfers; competing signer, target, beneficiary, withdrawal, code/indirect effect, missing evidence or unstable canonical head stops. No claim of atomicity or private-pool visibility. Busy public candidates may still block. |

`sc10_tx_operator.mjs` verifies a detached Ed25519 decision, not a wallet signature.
An independent review pin is SHA-256 of the exact compact JSON review object
(no newline): operator public SPKI hex, packet file SHA-256, quote validity and
remaining load/sign/dispatch floors in ms. Bind that pin before intake. The operator
must inspect the row, case, budget and absolute cutoff and return a signature of
the exact UTF-8 challenge only on explicit approval. Quote age starts before fee
RPC, including decision time and persistence. No default deadline or renewal.
Rehearsal uses ephemeral synthetic credentials and simulated time; this is not
real operator enrollment, trusted host time or live allowance calibration.
The [Direct wrapper](sc10-plan-a-packet.md#adapter-direct--chưa-kích-hoạt) is locked.
No operational pin or historical journal migration. TV1 reviews identity, expiry,
recovery and A08; TV2 ledger, budget and BE06; TV3 handoff. The accepted
testnet risk is not a substitute for review of the actual operator adapter,
allowance, endpoint evidence and exact pins before separate activation and case
authorization. Rollback: disable candidate, retain claims and reconcile read-only;
never fall back to an old grant. Historical UNKNOWN/HOLD, prefix=null, no reuse.

### D3-A08-r2 — phạm vi Direct trên Sepolia, không activation

`SC10_OPTION_C_R2=1` chỉ dùng trong rehearsal TX-r1 synthetic.
[Đề xuất TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7864781265)
và [refresh/recovery](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7865053512)
áp dụng theo phạm vi Direct bên dưới. Giữ TX-r1, lịch sử HOLD, không cấp quyền ví hoặc chi.

- Thay yêu cầu chứng minh từng transfer nền vô can bằng kiểm tra xung đột
  trực tiếp và trạng thái bảo vệ ở latest/pending. Nền phức tạp chưa phân
  loại **không** là proven unrelated. Miner null không phải bằng chứng
  beneficiary an toàn. Thiếu withdrawals, drift, lệch RPC, xung đột hay
  thiếu proof bắt buộc → HOLD. Không bảo đảm snapshot nguyên tử, private pool
  hay ảnh hưởng gián tiếp ngoài các getter đã đo.
- Tối đa hai lần lấy lại observation read-only khi timeout/429 hoặc head
  tiến đúng ancestry (giới hạn 16 block mỗi khoảng); kiểm lại từ đầu gate,
  không reset quote, không lặp approval/load/sign/send. Hết thời gian hoặc
  margin → dừng. Chỉ tái dùng delta bất biến trong grant sau kiểm canonical;
  cold và final audit độc lập vẫn đầy đủ.
- Chỉ recovery tường minh từ claim gốc còn hạn: replay ledger, terminal
  ABORT loại trừ CAPABILITY trên cùng row; giữ các lần abort trong intent
  mới, không tái dùng quyết định, không gia hạn session. Kiểm lại prefix K2
  và accounting trước quyết định mới. Thiếu journal/attempt hợp lệ, ghi dở,
  FAIL_STOP, đã vào capability mà chưa K2 → HOLD, chỉ đối soát, không resend.
- Trước khi áp dụng cần review đúng revision, endpoint phân biệt pending,
  map và getter thực, clock/margin thực, pin, chấp nhận rủi ro quan sát và
  quyền case riêng. Rollback: không chọn rehearsal r2; giữ nguyên hồ sơ.

### Simplified Testnet Clock + Prepared Execution — ứng viên, chưa kích hoạt

[Đề xuất TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7884318505)
chỉ cho `sc10-fresh-txr1-20261219-01` ↔ `sc10-fresh-39e1460e-7899-431f-812f-7516ffa2385d`,
Sepolia 11155111. Không chuyển phiếu thử nghiệm thành quyền vận hành.
Sau chuẩn bị, kiểm hai nguồn NTS độc lập trước mỗi hàng. Guard ±500 ms
là tiêu chí thực nghiệm, không phải chứng minh sai số tuyệt đối. Chấp nhận
rủi ro sai lệch chung và drift nhỏ không phát hiện; không dùng cho chain clock.
Tuổi quote tính bằng monotonic từ trước RPC phí đầu tiên, không reset khi retry.
UTC neo + elapsed ±500 ms ràng buộc đầu mở và đóng session/permit. Chỉ đi tiếp khi
`min(quoteMs − elapsed, sessionClose − UTC_late, permitClose − UTC_late) > floor`;
trước ký, `floor = max(signMs, 2 × gateMs + dispatchMs)`. Giữ nguyên TTL.
Mất đồng bộ, thiếu telemetry, đổi boot/process/claim, suspend, rollback, step,
đổi ý định hay giá: dừng. Không dùng lại permit qua restart. Trước capability
chỉ ABORT bền theo D3 trên claim gốc còn hạn, kiểm lại K2, NTS và phê duyệt mới.
Sau capability hoặc ACK mơ hồ chỉ đối soát. Không ký/gửi lại. Không thay đổi
ledger, receipt/log/K2, quyền riêng từng giao dịch hoặc case lịch sử.

### Direct: bằng chứng route cho pending code

[Phê duyệt 4/4](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7882982815)
chỉ cho dossier `sc10-fresh-txr1-20261219-01`, chưa kích hoạt.
Thay riêng mẫu đổi code nền bằng [hai frame kiểm chéo](sc10-plan-a-packet.md#pending-code--policy-44-chưa-kích-hoạt).
Không đồng nhất kết quả `eth_call` với khả năng phân biệt tag của `eth_getCode`.
RPC có thể trả state cũ hoặc bỏ sót thay đổi thoáng qua. Vẫn đọc code trực tiếp;
trước load, ký và dispatch, đối chiếu actor và slot chưa tạo trống, slot đã
deploy đúng Keccak-256 của runtime canonical đã kiểm theo prefix. Thiếu bằng
chứng hoặc mâu thuẫn: HOLD, đối soát, không gửi lại.

### Direct: kiểm tra trực tiếp giữa hai lần audit

[Chỉ đạo TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7868280376).
**[APPROVED 4/4, chỉ Sepolia testnet](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7879153115)**,
hồ sơ `sc10-fresh-txr1-20261219-01`. Đây là phiếu riêng về thay đổi
coverage và rủi ro, không đổi mặc định vận hành.

| Phạm vi | Giữ coverage | Phương án trực tiếp |
|---|---|---|
| Trước cửa sổ quote | Audit e17 và toàn bộ receipt/log tới tip cố định theo prefix K2 | Giữ nguyên; checkpoint nội bộ gắn context, ledger và hash, không nhập từ caller |
| Khi head tiến trong cùng prefix | Đọc receipt của **mọi** giao dịch mới, kể cả hai block cuối; so log với RPC; kiểm lại cả getter tại H−2 | Kiểm canonical checkpoint, ancestry, K2 và `eth_getLogs` của 5 địa chỉ trên suffix. Đọc trực tiếp trạng thái mới nhất và pending, không lặp snapshot getter H−2 ở từng gate |
| Trước load/ký/gửi | TX-r1, expiry, margin, actor, CREATE, code, role, getter, nonce, reserve, cap, estimate, pending và hash khi đã ký | Giữ nguyên. Không retry thao tác riêng tư. Nếu chi phí hai gate sau ký ước từ gate ký vượt phần còn lại sau floor dispatch, dừng trước ký |
| Sau gửi | Identity, receipt, logs, K2, accounting trước quyết định tiếp | Giữ nguyên. Prefix mới bắt buộc audit lại ngoài cửa sổ ổn định; cold, cuối segment và export độc lập đầy đủ |

**Rủi ro đổi:** RPC bỏ sót log nền và hiệu ứng thoáng qua đã đảo ngược
có thể không bị phát hiện trước thao tác kế tiếp. Không coi `getLogs=[]`
là bằng chứng độc lập. Audit sâu phát hiện muộn không thể hoàn tác giao dịch.
Thiếu dữ liệu, sai hash/parent, log ngoài kế hoạch, drift hoặc tail chưa rõ:
HOLD, giữ journal, đối soát, không resend. Phạm vi phiếu không bao gồm
duyệt bản cài, quyền vận hành hay handoff thật. Không dùng kết quả mô hình làm allowance thật.

## Existing implementation and historical decisions

**Architecture boundary13/12/2026:** [SC10 ADR/draft r1](sc10-deployment-architecture.md)
adds a non-authorizing read-only plan/coordinator, not a new authority contract.
The proposed transaction-scoped policy is **PROPOSED / NOT_EXECUTABLE /
GROUP_REVIEW_REQUIRED**; it does not add a wire format, shorten/extend a grant,
modify execution validators/journals or activate a policy. Legacy raw authority,
profile/history bytes, digests and original expiry remain unchanged.
Base Dev c597d1e89 contains reviewed PR88 TTL480 ancestry; PR95 TTL720 candidate
and affected PR97 are separate, not Dev default or approved active installation.
F97 OPEN/ACTIVATION_BLOCKER and D2/V7 STOP remain. D4 UNKNOWN/HOLD/prefix=null
cannot be migrated, adopted or cleared through a new plan/helper/campaign.
The current-implementation SHA below identifies its historical reviewed revision,
not a newly selected operational installation.

**Governance attribution14/12/2026:** [PR100-R2-20261214 decision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
and governing/assurance registry §6/§10 distinguish authorized TV4 ACCEPT of
Decision-v1 exact `2071073d677f06711879ce3ed28a5f7ec4c1d37f` and completed individual
dispositions from the group's 16 December R2 requirements decision at `78f93b4`.
The one-row policy stays PROPOSED / NOT_EXECUTABLE. TV4's current nine-wallet management, own-evidence
duty and project residual-risk decision authority are acknowledged, not pending
naming/ACK. Historical-record custody/coverage remains UNKNOWN; risk authority is
not a concrete exposure ACCEPT or operational grant. Earlier dated pending-duty
wording retains historical scope only. No policy installation, feasibility,
continuity or technical clearance follows from either documentation decision.

**Current implementation:** code candidate `cca70ce59c83874a080185448410d8a6d2411aa8`, based on independently approved `9939d52a769cbd912557655a1676e1c8dfe18573`. New clock/measurement changes require delta review; old approvals are not transferred. See [current timing and installation evidence](evidence/tv4-timing-resolution-20261209/README.md). `TIMING_NO_GO` remains operationally; no active installation or live authority is supplied.

Owner selected480seconds and FUNDING2/2/2. The separate V2/480 public profile candidate and V4 raw-bound remaining-path model are implemented, not automatically installed or operationally accepted. Historical V1/300 profile bytes, custody/accounting decisions and retained fences are not migrated. Technical review is not timing-risk acceptance, signing/send/funding/bootstrap/deploy authority or a deadline guarantee.

## Wire versions and exact lifetime

| Wire format | Profile binding | maxAgeSeconds | Deadline admission |
|---|---|---:|---|
| case-authority-v1 | case-profile-v1 | 300 | none |
| case-authority-v2 | case-profile-v2 | 480 | none |
| bootstrap-segment-authority-v1 | case-profile-v1 | 300 | none |
| bootstrap-segment-authority-v2 | case-profile-v2 | 480 | none |
| funding-segment-authority-v1 | case-profile-v1 | 300 | none |
| funding-segment-authority-v2 | case-profile-v1 | 300 | required existing V1 object |
| funding-segment-authority-v3 | case-profile-v2 | 480 | optional existing V1 object, exact if present |
| funding-segment-authority-v4 | case-profile-v2 | 480 | exact selected deadline object and prefix-specific remainingPathBudget required |

All names above carry the unchanged `dao-budget-sc10-` prefix. The explicit profile version fixes `policy.ttlSeconds`: profile-v1=300, profile-v2=480. All other profile fields, operations, source/map/basis/artifacts, caps/reserves and K2 remain checked identically. New profile generation defaults to V2; explicit `profileFormat` V1 supports historical simulation reproduction only, not migration or new execution permission. Production CLI profile generation has no legacy-format override and exclusive output creation cannot overwrite an accepted profile.

Every authority validator requires exact numeric maxAgeSeconds for its format, matching profile policy/version, canonical ISO createdAt/expiresAt and `0 < expiresAt-createdAt <= maxAgeSeconds*1000`. CreatedAt is not backdated/refreshed per gate. Execution requires `createdAt <= now < expiresAt`; **exact expiry rejects**. A shorter explicit expiry is not extended to the maximum. Historical structural verification can occur after expiry solely to establish facts; it never obtains new private/sign/send capability.

Production case, bootstrap-segment and funding-segment execution use the greater of fresh wall time and entry wall time plus monotonic elapsed time. An observed backwards wall step fails with `AUTHORITY_CLOCK_ROLLBACK`; a stalled wall clock cannot extend the original expiry or reserves. Explicit synthetic clocks remain injectable for simulations but cannot run backwards within an invocation. Restart never recreates authority: retained fences/history and original raw expiry remain binding.

Historical Funding V3 structurally permits the existing `dao-budget-sc10-deadline-admission-v1` object to be absent; new V3 execution requires it explicitly. Its four positive integer fields beforeClaimMs/beforePrivateMs/beforeSignMs/beforeDispatchMs remain nonincreasing and at most300000. This field limit is not changed to480000 or populated with defaults. Current V4 wrapper entry is>400s and actual password consumer>=300s. Engine expiry is independently enforced after awaited gates/persistence/private work and immediately before signing/dispatch; persisted signed identity is retained if a later gate refuses. No resend/resign or signer kill/pause workaround.

Current funding V4 requires exact selected floors claim>300s, private>240s, sign>120s and signed/dispatch>30s, plus the larger still-pending model at sign/signed/dispatch. First-sign requirements are254475/269112/284500ms for0→2/2→4/4→6. Future capability floors are propagated; completed stages are excluded. HUMAN, loader and eight pre-sign durable calls consume original TTL before that boundary and are not charged again afterward. Those eight writes add24000ms under the selected3000ms-per-call assumption; older first-sign availability estimates omitted this cost.

## Consumer audit and unchanged byte bindings

| Consumer | Policy responsibility |
|---|---|
| `scripts/sc10_authority_policy.mjs` | explicit format→maximum-lifetime lookup; unknown formats have no policy |
| `scripts/sc10_case_profile.mjs` | hash-owned profile intake, exact V1/V2 policy; new V2 builder and explicit historical reproduction |
| `scripts/sc10_case_execution.mjs` | case/funding/bootstrap schemas and version/profile/maxAge/time validation; strict execution expiry; history, prefix and funding-bundle revalidation reuse those validators |
| `scripts/sc10_case_journal.mjs` | retains raw digests, immutable profile/helper/campaign and predecessor claim/journal/attempt/seal bindings; no time conversion or migration; fixed case/actor-stage fences unchanged |
| `scripts/sc10_case_bootstrap.mjs` | canonicalHistory, unrelated receipts, pinned-state/source-role proofs unchanged; no TTL calculation or shortcut |
| `scripts/sc10_case_signers.mjs` | capability only after caller gates; FD3/loader bounds unchanged; its30s input timeout is not authority TTL |
| case/funding/bootstrap CLIs | common version-aware profile validation and engine consumers; no grant generator added, no fixed-store overrides |
| wrapper `public-core.mjs` | current funding producer selects profile V2 and emits V4/480 with exact deadlines/model; legacy evidence retains its original raw semantics |
| controller | independently checks installationV3, policyV4, packet/version/maxAge/time/raw hash and exact model; F88 terminal cleanup remains intact |
| timing policy packet | Historical V2 preserved the300/480 conflict; current V4 binds candidate480, exact floors and remaining-path budgets with OWNER_REVIEW_REQUIRED, never automatic GO |

Legacy case-authority V1, bootstrap V1 and funding V1/V2 remain supported **under their original300s schema**, including unexpired legacy intake; they never inherit480 from the new default or current wall clock. No authority raw bytes, hash, signed identity, original expiry or old profile is rewritten. Bundle format itself is unchanged because it retains exact raw history plus internal digests, not an independent TTL default. A V2-profile bundle cannot be interpreted with an old V1 profile or used to migrate an old campaign. Expired history may prove canonical funded state, never revive an expired grant.

## Historical accepted-binding conflict and current inactive candidate

The original accepted profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d` remains V1/300. The current producer explicitly selects separate V2/480 candidate `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`; this fixes the old runtime wiring conflict without rewriting old profile/history bytes. Installation V3 and selected policy V4 are required. Metadata inspection on2026-12-09 found the inactive descriptor still pinned to15dc4305 and no active descriptor; neither9939d52a nor this newer candidate is installed. Fixed-ledger absence is not proof of no historical signature/attempt; UNKNOWN/HOLD remains.

Retained campaign bindings compare profile/helper digests and fixed actor/case-stage fences; changing profile/helper/campaign cannot escape an existing attempt or HOLD. Any eventual reviewed cutover must explicitly address those conflicts without resetting fences/adopting history or manufacturing a fresh campaign. No migration, cutover or active-case grant was supplied by this implementation.

## Timing interpretation / next review

The [current timing evidence](evidence/tv4-timing-resolution-20261209/README.md) distinguishes a full-grant synthetic model, fresh authorized read-only RPC observations, generated-wallet full-loader measurements and real disposable-store persistence. The selected187.657ms scenario fits all three funding prefixes after charging pre-sign writes. The measured267.345ms mean sensitivity fails prefix4 before signing; a380.276ms sensitivity can leave prefix0 partial/HOLD. These are scenarios, not measured full live paths or upper bounds. Real wallet KDF/HUMAN/production-store equivalence and operational acceptance remain missing; bootstrap5/5/5/2 is separate.

Only the new clock/measurement delta needs renewed technical review. Preserve prior accepted scope and exact-head approvals. No TTL, raw model parameter, fee/outflow cap, K2, signing order, automatic resend policy or custody decision was changed to manufacture PASS.

The separately pinned historical native-funding/prejournal protocol (`prepare_sepolia_native_funding.mjs`, `fund_sepolia_native.mjs`, `reconcile_sepolia_native_funding.mjs`, `dispose_sepolia_prejournal.mjs`) is not the PR88 case-authority protocol or a TTL480 producer; its old validity/disposition contracts stay300. No new operation through that historical path is authorized. The300n token allocations/voting configuration, signer FD3 timeout, RPC/receipt timeout and20s password-prompt ceiling are unrelated values and unchanged. Only the explicit wire versions above obtain480.
