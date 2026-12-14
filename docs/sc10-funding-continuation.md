# SC10 funding continuation — isolated review candidate

**13/12/2026 disposition:** PR87, including reviewed PR88 TTL480 ancestry, is
integrated into Dev c597d1e89; Draft/base/TTL300 descriptions below retain their
historical scope. [Canonical architecture draft](sc10-deployment-architecture.md)
reuses this six-row original-budget/reconciliation contract and selected2/2/2,
without changing its executor or authority. A one-transaction proposal is
**NOT_EXECUTABLE** and neither selects segmentSize1 in this protocol nor creates
a new grant. TIMING_NO_GO, F97 OPEN/V7 STOP, D4 UNKNOWN/HOLD/prefix=null,
legacy expiry/raw bytes, caps/reserves/fences and no-resend remain.
Accepted allocation/custody/incoming/KDF scope is not requested again; no real
funding, installation/activation, historical HOLD migration or new test result.

**Governance attribution14/12/2026:** [PR100-R2-20261214 decision r2](sc10-deployment-architecture.md#11-pr100-requirements-decision--revision-r2)
and governing/assurance registry §6/§10 record established TV4 D3/D4 authority,
authorized ACCEPT of Decision-v1 exact `2071073d677f06711879ce3ed28a5f7ec4c1d37f`
and completed individual dispositions. PR100's **PROPOSED — TV4 proposes ACCEPT**
awaits a separate authorized exact-revision disposition; Decision-v1 does not adopt
its one-row policy, which remains PROPOSED / NOT_EXECUTABLE.
TV4 current nine-wallet management, own-generated-evidence duty and residual-risk
decision authority are ACK, not repeat prerequisites. Historical-record custody/
coverage remains UNKNOWN; specific exposure acceptance and technical/operational
clearance do not follow. Schedule/allocation/custody/TTL300 descriptions below are
dated historical candidate records, superseded only where expressly identified by
the current matrix; do not resend their already-fulfilled ACK requests.

**Current PR88 policy delta:** owner-selected target TTL480 is implemented only through versioned profile-v2/funding-authority-v3; legacy TTL300 formats and historical timing analysis below retain their old semantics. Accepted profile/helper/campaign bindings are not migrated. See [authority policy](sc10-authority-policy.md) and [TTL480 evidence](evidence/pr88-ttl480/README.md). Funding remains2/2/2; TIMING_NO_GO.

Owner dung0611 chose B: no real FUNDING until an executable funding continuation is implemented, synthetically tested and appropriately reviewed. This grants candidate development only, not key access, signing, funding, bootstrap or deployment. New follow-up is stacked on exact PR86 `1f504d613c30d3f20fe96364a74251538328354e` to reuse its reviewed retained claims/seals and directly verify the bootstrap consumer, without rewriting PR85/PR86 or importing unrelated ancestry. PR85 remains `ba411afc834f6528a5e927bce3c278b6ef758ea1`; operating checkout/e17 deployment preparation remain unchanged.

## What is reused and what changes

- Reuse profile/raw-byte validation, canonical RPC quantities, chain/genesis/K2 anchor checks, actor/code/nonces/CREATE collisions, exact signed-identity/receipt/canonical/stability proofs, estimate/admission, immutable signed price and the FD-only signer loader.
- The internal retained store is parameterized for FUNDING while preserving existing BOOTSTRAP byte formats/exports. Funding claims reserve the SAME original FUNDING case+actor fences as whole-stage execution, so a second campaign/output/profile cannot reset an attempt. No old/legacy attempt is adopted or repaired.
- New `executeFundingSegment` and readonly `reconcileFundingCampaign` operate on the original six profile rows and global nonces. New `sc10_funding_continuation_cli.mjs` supplies reconcile, export-funding and execute-segment commands; `--help` is side-effect free. No live authority generator, arbitrary ledger flag, automatic successor, retry/resend or repair command.
- Completed funding exports a **distinct actual-history evidence bundle**, not a fabricated legacy FUNDED_K2 journal/authority. Legacy whole-stage and retained-bootstrap consumers accept it only after full raw-history/identity/canonical stable K2 and cumulative accounting proof plus their own NEW authority. Existing legacy funding inputs stay supported as their original consumer contract, not as a fabricated migration.

Deployment source is still `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`, full actual profile `8c15c49b01317807b904ffdb54db76af9ecca898b6314783d1bcc4c2c498184d`, map `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`, basis `a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e`. Owner allocation/reserve acceptance stays allocation-only:40572133875000000wei including1932006375000000wei5%reserve, prefund gross cap2887513800000000wei, fee cap500000000wei/gas, planning ceiling0.05ETH.20%gas padding is distinct from5%money reserve. Observed incoming0.08ETH/faucet-paid fee is historical public evidence, not a live preflight or allowance increase. TV2 operational numerical/accounting disposition remains separate from technical approvals.

## Immutable campaign, not six independent budgets

A campaign binds case/campaign identity, profile/map/source/helper, deployer, stageFUNDING/chain11155111 and exact segmentSize2,3or6. The profile binds the complete six rows, all30campaign operations, original reserves/caps and global nonces. Changing size/case/helper/output cannot acquire new actor-stage allowance. Size2 corresponds to boundaries2/4/6, size3 to3/6, size6 to6; a handled clean partial prefix may receive a NEW grant only to the same next original boundary. None is selected as an actual schedule by this candidate.

Each grant binds raw profile/map/helper/source, original total/gross/fee bounds, exact from/to prefix, retained history/proof digests, unique session, fresh canonical anchor and ISO times at most300s apart. It is a FUNDING-specific authority with no sixSignerTrust or bootstrap prerequisite. Stage-specific private loader selects only deployer. Budget/checksum/custody/technical review are not authority; no actual-case grant/packet is created by tests or this document.

The first full public proof binds the actual initial balances before claim; actual deployer inventory may exceed allocation but cannot enlarge any cap. Every later proof derives expected balances/nonces from those retained initial balances and successful receipts. Receipt gas×effective price/value is cumulative across ALL segments; still-unspent funding rows and original bootstrap/demo reserves remain protected. Prefund principal is counted once, not again when recipients later pay gas. No per-segment reserve/budget replenishment.

## Durable ordering and successor safety

1. Snapshot owned raw inputs/binding/history before asynchronous work. Reobserve complete retained prefix, receipts, transaction signatures/identity, successful canonical membership/stability/K2, actor state, source/profile/nonces/CREATE and original cumulative caps/reserves.
2. Match the NEW exact authority/history/proof and atomically claim the exclusive next ordinal. Fixed original case/actor fences and retained filesystem identities stay bound; concurrent/duplicate/mismatched claims fail closed.
3. Persist actual attempt and execution journal before private capability. After awaited LOADING_SIGNER persistence, rerun full public gate and synchronous expiry immediately before loadSigner. Durable unsigned intent precedes signing; exact returned signed identity/hash precedes one broadcast. Every per-sign/post-sign/pre-submit public/state/estimate/expiry guard remains.
4. Only canonical successful stable K2 records join the confirmed prefix. A sealed handled failure with a clean prefix can be reviewed for a fresh untouched-suffix grant; no-hash intent, signing ambiguity, unknown/pending/included-notK2, receipt/identity/balance/code drift or reorg cannot become a successor.
5. Seal only actual persisted journal AND attempt bytes/inodes with the actual claim, retaining all predecessor hashes. A crash/unsealed claim does not gain invented telemetry, an empty journal or a fake seal. Later new authority never opens a missing/unsealed predecessor.
6. All dispatches in a segment must occur while authorized. After that, factual full segment receipts/proof may complete past expiry without any further sign/send. Final complete campaign export is readonly/non-authorizing; no next grant/stage is automatic.

## Actual retained funding evidence and bootstrap

`dao-budget-sc10-funding-campaign-evidence-v1` contains COMPLETE_K2, immutable funding binding, confirmations2, history/proof digests and actual entries `{claim,claimSha256,journalRaw,journalSha256,attemptRaw,attemptSha256,seal}`. Raw strings are the persisted UTF8 bytes, not parse/reserialize replacements for checksum-bound journals/attempts. Duplicate-key/shape/private-payload checks apply before public intake; Uint8Array views retain exact approved bytes.

`export-funding` rereads fixed retained store and performs complete readonly proof before emitting that bundle. It is not an export of a fabricated legacy journal. The consumer revalidates every actual grant, range/history/claim/seal/attempt/record, signed identity, receipt/canonical/K2 and original full allocations. A status string alone cannot authorize bootstrap. The funding helper bound inside the bundle can differ from a later separately reviewed bootstrap helper; the bundle's raw externally approved digest and its internal helper/history bindings remain mandatory.

Whole-stage BOOTSTRAP and PR86 retained bootstrap both still require fresh separate exact authority; the latter also needs its own retained bootstrap campaign/history/prefix proof and six-signer execution acknowledgement. No or old funding authority causes zero bootstrap private/sign/send capability. Prefix5 operational proof is not automatic continuation, actual deployment manifest, API/DB or release acceptance.

Protocol-native transfer logs are retained as canonical receipt data, not used to infer credit. The [previously verified real incoming Sepolia receipt](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7450550026) demonstrates a protocol event even for an empty-code native recipient; requiring an empty logs array would reject valid funding. The public checker permits strictly shaped, hex/quantity-validated log entries linked to the receipt hash/block/index (including optional blockTimestamp). Anvil's observed optional top-level blockTimestamp is retained only as a nonnegative safe integer or canonical hex quantity. Full stable canonical receipt/identity proof and original transaction value remain mandatory. A consumer regression covers preservation through bundle export/bootstrap proof and rejection of private/malformed/changed logs or timestamps. This reuses existing public evidence as an edge-case lead, not a new real funding operation; the separate owned-fork failure and subsequent correction remain recorded.

## Timing:2/2/2 versus3/3 versus6 rows

Assume12s/block, each row waits one inclusion plus K2 before the next row. Values below exclude public proof/RPC/estimate, fsync, hidden password/unlock/sign, transport and human review. Each authority has its own300s maximum; actual expiry can always stop a sequence.

|Rows per grant|Inclusion blocks/row|Earliest last dispatch|Full receiptK2 completion|Time to300s before last-dispatch overhead|
|---|---:|---:|---:|---:|
|2|1|36s|72s|264s|
|2|2|48s|96s|252s|
|2|3|60s|120s|240s|
|3|1|72s|108s|228s|
|3|2|96s|144s|204s|
|3|3|120s|180s|180s|
|6|1|180s|216s|120s|
|6|2|240s|288s|60s|
|6|3|300s: invalid at exactexpiry|360s|0s|

General formulas: last dispatch `(n−1)×(inclusionBlocks+2)×12`; full receipt completion `n×(inclusionBlocks+2)×12`. Last receipt/proof may be late only after all valid dispatches. Never reinterpret that as an extra send window.

2/2/2 has most per-grant margin but requires three explicit human approvals and repeats full retained-prefix proofs;3/3 needs two grants with less per-grant margin;6 has one grant but highest partial-expiry exposure. Example ONLY, not measured/approved: with60s total overhead and30s extra margin,2rows with3-block inclusion need150s until last dispatch and210s until complete;3rows need210/270s;6rows need390/450s and cannot fit. Network skipped blocks, low-fee admission, variable unlock/RPC/fsync and growing retained proof can exceed these assumptions. Accelerated fork timings are NOT real-time Sepolia forecasts or inclusion guarantees. No TTL/K2/gas/value/cap changes, no post-sign gas-price increase, no schedule selected for HUMAN use.

## Crash and UNKNOWN limits

|Observed actual condition|Permitted disposition|
|---|---|
|Fresh canonical fully K2 prefix, real sealed claim/journal/attempt and no unresolved tail|Readonly reviewable prefix; NEW exact authority may claim only original untouched suffix to next fixed boundary|
|Signature callback computed then threw / no returned hash / unsigned intent|SIGNING_UNKNOWN_HOLD; no no-sign inference from nonce0 or missing hash|
|Known signed hash but no RPC transaction/receipt|SIGNED_SUBMISSION_UNKNOWN_HOLD; never re-sign/resend|
|Pending/included belowK2|Observe only, no successor; provider-local pending is not full-mempool evidence|
|Lost response with a known returned/persisted signed identity|Only independently reobserved canonical successful stable K2 can join prefix; no resend even if transport was ambiguous|
|Hard crash before/after reservation/journal/sign/send, missing or unsealed predecessor|HOLD; no auto seal/repair/adoption/reset. A process dying after successful on-chain work but before actualseal can still require separately reviewed disposition|
|Receipt change/reorg/identity/nonce/code/balance/cumulative-cap drift|HOLD/BLOCKED, preserve all evidence; no automatic rollback or budget reset|

The store assumes trusted same-UID Linux process, canonical owned0700/0600 filesystem and correct fsync/rename. It is not malicious-same-UID, host compromise, anti-rollback or power-cut proof. Inode/hash retention plus actual seals do not manufacture absent historical phase evidence. Existing historical C0 NOT_ELIGIBLE/HOLD/guard/authority/original budget/UNKNOWN exposure stays untouched; the new APIs deliberately reject old whole-stage actor/case attempts instead of recovering them.

## Review/verification and HUMAN boundary

Changed-code verification uses new funding engine/store fixtures, directly affected original adapter/bootstrap callers and NEW focused owned-loopback fake-key E2E. It does not manually rerun unchanged deployment/frontend/governance campaigns. Evidence under `docs/evidence/sc10-funding-continuation-20261206/` records actual tested bytes, local checkout versus subsequent commit, unmodified failures, case-specific raw reports, owned-fork cleanup and remote-mutation0. CI event/associated head/actual checkout are recorded separately; overlapping suites/runs are never added into distinct-case counts.

TV1 new scope: stage-specific durable capability/journal/claim/seal boundaries, actual attempt evidence, crash/unknown/no-resend and new bundle consumer. TV2 new scope: full six-row/global nonce/profile/campaign/schedule binding, original cumulative gross cap/per-sender reserves, receipt proofs and bootstrap prerequisite linkage. Do not review unchanged FD/KDF/contract campaigns again. Internal author tests and CI are not independent peer approval.

Before any HUMAN funding: this NEW exact candidate must receive appropriate scoped reviews; TV2 operational numerical/reserve/incoming accounting disposition remains distinct; owner chooses actual funding segment schedule/overhead/no-go, then separately approves fresh exact authority/proof per grant. Existing0.08incoming proof and owner allocation are not live state or spending grants. Bootstrap schedule/six-signer execution acknowledgement is separate and not a funding-only prerequisite. Already-confirmed wallets/backup/custody/exclusive-use are not requested again. No HUMAN transaction command, private access, actual300s packet, real signing/send/funding/bootstrap/deploy, PR merge/Ready, operating cutover or repin is provided by this candidate.

## PR88 bounded prefix re-observation and versioned deadline intake

The PR88 follow-up keeps retained-history first-pass classification serial. Only the already-established confirmed prefix's second receipt-proof pass uses fixed max4 workers; each transaction→receipt→canonical block→receipt reread→K2 chain stays ordered. All started proof jobs drain before a failure can reach journal persistence or private capability. This does not cache any RPC observation, change2/2/2 or remove a gate.

`dao-budget-sc10-funding-segment-authority-v2` adds one required exact `deadlineAdmission` object with format `dao-budget-sc10-deadline-admission-v1` and integer millisecond fields `beforeClaimMs`, `beforePrivateMs`, `beforeSignMs`, `beforeDispatchMs`. Values must be positive, at most300000 and nonincreasing in that order. Actual remaining authority time must be **strictly greater** than the applicable threshold immediately before claim/private/sign, after signed identity persistence and immediately before dispatch following awaited gates. Expiry is checked independently; an estimate never extends the original authority. A post-sign refusal retains signed identity and HOLD, never re-signs/resends.

V1 stays an explicit legacy contract without operational margin; extra V2 fields cannot be silently attached. No production threshold, reviewed timing policy or V2 wrapper producer is selected by this implementation. Existing public producer/controller remain NO_GO; engine intake support and fake fixtures are not spending/installation authority or proof of network bounds. See [design and current feasibility evidence](evidence/pr88-proof-deadlines/DESIGN.md). HUMAN/KDF/fsync allowances remain unmeasured, not upper bounds.
