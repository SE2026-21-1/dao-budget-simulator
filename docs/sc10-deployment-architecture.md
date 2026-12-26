# SC10 deployment architecture — ADR / revisions r1–r2

**Revision r2 —14/12/2026: documentation/governance corrections; PR100 requirements
ACCEPTED 16/12/2026 (§11) / IMPLEMENTATION_PARTIAL.**
The accepted D3/D4 Decision-v1 and acknowledged duties in §6 are not pending again.
The separate PR100 delta is recorded in §11; its proposal is not inherited adoption.
This is the canonical implementation-oriented architecture proposal, not another D4
history investigation or a replacement for its accepted evidence requirements.
The present work is read-only planning/preflight/coordinator integration and
reviewed exporter/BE06 compatibility. A transaction-scoped execution policy is
**PROPOSED / NOT_EXECUTABLE**: no new spending-authority wire format, signer,
submission path, validator/journal change or activation is supplied. The affected
execution implementation remains blocked pending separately permitted work and
independent acceptance. No claim that F97 is fixed follows from this ADR.

**Review reconciliation — 16 December 2026.** The dated snapshots below are
historical, including references to TV2 silence or pending documentation fixes.
[TV1](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7686702666)
and [TV3](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7686873322)
accepted the requirements proposal at `78f93b4` (5/5 and 6/6 corrections).
[TV2](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#pullrequestreview-6349698640)
accepted the `9265725` technical delta: F100-TV2-01/02/03 RESOLVED. SQL equality
covers the captured relations at the two sampling points, not continuous database
immutability. These dispositions do not transfer to new code, adopt §11, authorize
operations or accept a release. Keep the exact [R2 decision text and matrix](https://github.com/SE2026-21-1/dao-budget-simulator/tree/78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9/docs)
as the decision target, not a moving branch. `TIMING_NO_GO` still blocks the
stopped batch flow; it is not a ban on isolated product or read-only checks.

## 1. Invariants and five identities

Keep Foundry/ethers, the existing five contracts and original **30 operations**:
6 native prefunds + 17 bootstrap + 7 demo transactions. Preserve deployment source
**`e17ef61a8a51518005c38b0808cdc06fe7a68bbf`**, Sepolia **11155111**, K=2,
GOV timestamp clock, voting delay/period **60/300s**, contract timelock **120s**,
50 GOV threshold, 20% quorum, 400/300/200/100 GOV and 20,000 BUD with
10,000 treasury / 10,000 funding balance before demo. Native prefunding is not BUD
seeding. Canonical K2 is two descendants, not consensus finality.

|Identity|Exact responsibility / acceptance boundary|
|---|---|
|Deployment source|e17 source, frozen modules, compiler/locks/artifacts/ABI; governs contract bytes/config, never replaced by current Dev|
|Helper|Exact reviewed planning/export/execution-helper commit and dependency provenance; importing a helper does not repin contracts|
|Policy|Exact approved version/raw policy/profile/authority bytes and their original lifetime; separate from helper and installation|
|Application|Selected indexer/API/frontend revision, migrations and actual installed runtime; not implicitly the helper or deployment revision|
|Evidence|Producer/source revision, environment, actual chain/deployment/H/hash/revision and immutable digests; PR synthetic checkout, Dev-push and local observations remain distinct|

Final roles stay unchanged: Timelock alone holds Treasury admin/spender;
Governor alone holds Timelock proposer/executor/canceller, with no zero-address
executor; Timelock is self-admin, deployer renounces both bootstrap admins.
Audit complete role/operation history before irreversible renounce, again before
BUD seed, and at final confirmed H and tip. No bootstrap operation may ever have
been scheduled, including canceled/done operations. No proposal-role/config bypass.

## 2. Existing assets and clean boundaries

|Classification|Asset / decision|
|---|---|
|KEEP|Five contracts, e17 source/build pins, final roles, K2, 60/300/120 timing, all 30 row identities/nonces/values/calldata, raw description/IDs, numerical caps/reserves and historical evidence|
|REUSE|Existing strict profile intake, source proofs, reconciliation, canonical receipt/identity checks, FD-only signer boundary and durable history; existing local governance, worker/API/UI and BE06 machinery|
|REFACTOR|Non-authorizing orchestration: separate static plan/source/artifact preparation from fresh observations and expose independent readiness/dependency dispositions; do not modify sensitive execution/authority/journal modules|
|INTEGRATE|Reviewed PR94 complete export/BE06 consumer contract, with application-helper identity independence; read-only coordinator consumes existing reconciliation rather than a second proof engine|
|DEPRECATE|Whole-campaign atomic-transaction and “all work must complete within one TTL” assumptions as *proposed future orchestration policy*; do not remove legacy formats, disable guards or reinterpret old approvals|
|BLOCKED|New one-transaction executor/authority implementation, affected F97 activation route, D4 clearance, timing-risk qualification, installation/activation, real funding/bootstrap/deployment and release acceptance|

The 17 bootstrap rows remain five CREATEs, five grants, two renounces, four
self-delegations and one BUD seed in the [existing source order](sc10-bootstrap-continuation.md).
The seven demo rows remain success propose, A/B For votes, queue, execute,
defeat propose and D For vote; state observations and real-time waits are not
additional transactions. The proposal does not optimize by dropping rows/audits.

Retain the accepted original allocation **40572133875000000wei**, including
5% monetary reserve **1932006375000000wei**; native prefund gross outflow cap
**2887513800000000wei**, fee cap **500000000wei/gas** and planning ceiling
0.05ETH. Twenty-percent gas padding is distinct from the five-percent monetary
reserve. Prefund principal redistributes gas inventory once: subsequent sender
gas is not a second principal charge. New segments/rows cannot replenish budgets,
spend protected demo reserves or credit historical UNKNOWN exposure. Accepted
historical incoming0.08ETH is not current balance/admission or an allowance increase.

## 3. Repository ancestry and review status

Observed local Git parents and public metadata as of 13/12; these are not new CI
runs or operational grants. [PR87 D1 closeout](https://github.com/SE2026-21-1/dao-budget-simulator/pull/87)
records actual Dev-push CI49104481587/fallback49104481600 SUCCESS at c597d1e89.
That published result is source integration, not a test result for this change.

|PR|Current head / actual merge|Actual merge parents|
|---|---|---|
|96 MERGED → Dev|61717783b596a491959f5019f20e52e721d307ae / 485a097d3d46ee73e948e4dca12b8d349c56e4ea|e675fa149ea183513d0cba6e1c847598e6d00f28 + 61717783b596a491959f5019f20e52e721d307ae|
|80 MERGED → Dev|aa0e3da0035493c3e0898bf06b186dc0ab607dbb / 780ff84a30db1a85a5c699931341ce99d12122f9|485a097d3d46ee73e948e4dca12b8d349c56e4ea + aa0e3da0035493c3e0898bf06b186dc0ab607dbb|
|85 MERGED → Dev|919e3acef03e5f2a3db6ea01b9aed58d922f3a09 / 1295e8c2e24a9fed638a52064448f5fd5b61be51|780ff84a30db1a85a5c699931341ce99d12122f9 + 919e3acef03e5f2a3db6ea01b9aed58d922f3a09|
|86 MERGED → Dev|a4a5caba94804b28bd3280b5704eb1e313f70263 / 9248e6eabbe1556b8b5d61f27b1c20b42473dcb0|1295e8c2e24a9fed638a52064448f5fd5b61be51 + a4a5caba94804b28bd3280b5704eb1e313f70263|
|87 MERGED → Dev|f3b53ae0370ec74108b3643a92a3a0a89c321390 / **c597d1e89a7e965a2145a4616d80ea722df82d3c**|9248e6eabbe1556b8b5d61f27b1c20b42473dcb0 + f3b53ae0370ec74108b3643a92a3a0a89c321390|

PR88 head dd9fd14a23515a66446b67d84e70f1c97cc98b32 entered PR87 through
b052797190524e1ca864fe3e18cce695a5438766, parents
58c179d369c1981b042305ba4b2742408510586f + dd9fd14a23515a66446b67d84e70f1c97cc98b32;
that reviewed TTL480 ancestry is in c597d1e89. Earlier text saying PR80/85/86/87
remain Draft is historical, not current repository state.

[PR95](https://github.com/SE2026-21-1/dao-budget-simulator/pull/95) inactive TTL720
head **6352c3f992e61968061d500ec6181c87dcc371e0** was merged only into its PR88
parent at **76e43e381238aa86c1a61b7a6ff36ee358440d41**, parents dd9fd14a + 6352c3f9.
[PR94](https://github.com/SE2026-21-1/dao-budget-simulator/pull/94) head
**7cdba93c8153fac659983e958417cb8dfbcded5c** joined there at
**1be3d8ca25f0421163a2e8e1c694ac50ffabd547**, parents 76e43e38 + 7cdba93c.
Neither candidate head is an ancestor of base Dev c597d1e89. Reusing reviewed
PR94 code in this change does not import/activate PR95 policy or transfer approval
to the combined result.

[PR97](https://github.com/SE2026-21-1/dao-budget-simulator/pull/97) remains OPEN/Draft
at **7e2fd65067733dd70792ceda125fa55135f06110**, based on b052797; it is not in
base Dev. **F97-TV4-01 OPEN / ACTIVATION_BLOCKER**, D2/V7 OPERATOR STOP remain.
Green historical checks and review intake are not remediation acceptance.
[PR99](https://github.com/SE2026-21-1/dao-budget-simulator/pull/99) head
**2071073d677f06711879ce3ed28a5f7ec4c1d37f** merged into its documentation parent,
not Dev, at **2ea27d5a1ff04a16766fe9283403ea15a59c2008** (parents
 a4ae1bd26681efa6e4cd21ddf264dcc09bf3c0a9 + 2071073d677f06711879ce3ed28a5f7ec4c1d37f).
Its TV1/TV2 acceptance is requirements/attribution only, not group policy approval.

## 4. SC10-A/B/C — draft revision r1

These work packages reorganize existing obligations; the r2 requirements decision
in §11 is not execution authority or a claim that SC10 is complete.
Actual Sepolia remains unmet. r1 at `6c80bbcd` and its evidence are retained as the
reviewed implementation baseline; r2 changes documentation/governance only.

|Draft|Responsibility / done condition|Current boundary|
|---|---|---|
|SC10-A r1 — Contract Release Readiness|Exact source/compiler/dependency/ABI identity; contract, invariant and attack evidence; no open wrong-role or duplicate-payment defect in the claimed contract scope; script compatibility, applicable CI and independent review|Reuse accepted source-bound evidence, map changed consumers explicitly; helper security/F97 and actual deployment are separate gates. New final-revision checks/review remain required|
|SC10-B r1 — Sepolia Deployment Verification|Five actual contracts on11155111, e17/source/constructor/runtime/config identities, canonicalK2, audit before and after renounce, Treasury BUD and GOV delegation, actual manifest/provenance and independent proof|Actual live acceptance **BLOCKED**; read-only coordinator/export preparation is not a deployment. Proposed one-transaction orchestration is an internal design dependency, not this task's definition|
|SC10-C r1 — End-to-End Acceptance|Actual Sepolia Executed+Defeated, event reconstruction, same-H/hash/revision BE06 rebuild/compare→API→frontend and real testnet transaction evidence|Local acceptance and exporter/consumer preparation remain separately labeled; no actual Sepolia or release PASS|

Read-only orchestration in `scripts/sc10_deployment_coordinator.mjs` uses
`buildDeploymentPlan`, `validateDeploymentPlan` and `reconcileDeploymentPlan`.
The builder validates the existing hash-approved profile and binds
`deploymentSource`, `helperSource`, `operationalPolicySha256`,
`applicationReleaseSource` and `evidenceSha256` independently; all30 ordered
operation digests and cumulative budgets remain bound. Validation checks exact
plan schema/content plus an independently approved plan digest.

`EXISTING_SEGMENTS` retains funding size2/3/6 and bootstrap boundaries5/10/15/17.
`TRANSACTION_SCOPED_PROPOSED` records review-only one-row boundaries with
`executionCompatibility=NOT_EXECUTABLE_REQUIRES_SEPARATE_REVIEWED_IMPLEMENTATION`;
it cannot select segmentSize1 in the existing executor. Reconciliation delegates
to existing funding/bootstrap proof under a read-only RPC allowlist/timeouts.
It does not claim, load a signer, send or persist execution state. Its report
retains existing engine statuses, uses `confirmedPrefix=null` when BLOCKED and
leaves unknown operations NOT_VERIFIED; no inference from absent history to0.
Stage completion is not deployment acceptance. Legacy formats remain unchanged.

### Proposed state transitions, not an implemented executor

At the design level, static preparation precedes fresh reconciliation and a
prerequisite disposition; only an unexecuted next-row proposal can follow.
These are evidence phases, not new wire/runtime status names: the coordinator
retains existing reconciliation/engine statuses. Freshness, missing prerequisites,
held history or scope mismatch cannot yield execution readiness. No activation
transition exists in this read-only scope.

For a future independently accepted transaction-scoped executor, the *requirements* are:
reviewed exact one-row intent → separately authorized row → durable claim/intent →
returned signed identity durably retained → one submission → canonical successful
K2 proof → durable closure → read-only review for the next original row.
These are design requirements only, not new runtime states/validator behavior.
At every irreversible/capability boundary original-lifetime correctness and
applicable existing guards must hold. Expiry, crash, missing seal, uncertain
signing/submission, pending/non-K2, nonce/code/role drift or reorg retain truthful
HOLD/incomplete exposure; no automatic retry, resign, resend, reprice, successor,
repair or reset. New one-row authorization cannot repair/adopt an old attempt.

Receipt success proves only its scoped effect. Incomplete, ambiguous, unverified,
unsealed and residual-exposure outcomes may overlap and are **not aggregate
success**; use the independently reviewed [PR99 D3 §10 definitions](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/d3-timing-acceptance-decision.vi.md#10-canonical-product-outcome-requirements--d3-bd-qualification-proposal).
A local authority expiry does not invalidate an Ethereum signature or prove
physical process termination. Decision-v1's product-outcome definitions and
safe-to-attempt versus guaranteed-completion distinction were accepted in their
recorded D3/D4 scope (§6). PR100's distinct requirements decision is recorded
in §11; neither record accepts a particular residual exposure or authorizes operation.

Legacy authority/profile/history raw bytes, hashes, original expiries and
300/480 version semantics remain intact. No upgrade to720, new grant generation,
old-grant reinterpretation, history adoption, actor/campaign replacement or HOLD
migration is performed. The [existing authority policy](sc10-authority-policy.md)
remains the implemented contract, not this future one-row proposal.

## 5. D3 dependency and time-cost matrix

The authoritative historical [D3 ledger at PR99](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/d3-timing-acceptance-decision.vi.md)
retains conditional admission horizon **H611.037706s + U27.277786s + unknown R**,
not whole-path execution p95/completion/drain. Conditional budget81.684508s before
R/margin yields51.684508−R /21.684508−R at30/60s; neither margin is qualified.
Those are TTL720 **candidate** scenarios, not Dev TTL480 or the unimplemented
one-row architecture's timing. No new timing measurements accompany this ADR.

|Dependency / cost class|Account once / uncertainty|Acceptance dependency|
|---|---|---|
|Static source/artifacts/plan selection|Prepare before authority; changing input invalidates preparation; measured diagnostic selection is not a free lifetime extension|Exact pins and public-input integrity|
|Startup/controller/payload/publication/history/claim|U mixes observations and allowances; nested validation is counted once; variable payload, storage and host tails remain R|Representative final-route/environment evidence; no generic benchmark substitution|
|HUMAN/loader/password/KDF/signing|Historical30/20/1s are allowances, not bounds; password/KDF nested in loader; one measured deployer is not six signers|Permitted final-route acceptance; no repeat real-wallet measurement or reduced guard|
|Durability|Historical3s/API, eight pre-sign writes24s already in H; do not add again to U; fsync observation is not power-loss/anti-rollback proof|Actual API/store equivalence and exposure acceptance|
|Fresh proof/estimate/RPC waves|Empirical mean/p95/max are descriptive, not a wave-maximum or whole-session bound; no cached live-state substitution|Fresh canonical/state admission under separately granted read scope|
|Inclusion/canonical/K2/reorg|Historical68s inter-row assumption is not final-row completion or guaranteed inclusion|Canonical receipt/stability/K2; unchanged no-resend/HOLD on ambiguity|
|Governance waits|60s delay,300s period,120s timelock are chain-clock dependencies, not API latency or SC10 signing floors; testnet waits in real time|Actual Executed+Defeated demo on same deployment|
|Final receipt/history/seal/drain/export|Separate completion endpoint; allocate against existing reservations before adding cost; expiry/logical abort is not physical closure|Truthful incomplete/unsealed exposure plus final evidence|
|BE06/worker/API/UI/QA/release|Post-deployment acceptance, not funding-TTL work; workload/source/local/deployment/app/release claims separate|New DB same-H proof, serving gate, selected application and human/group acceptance|

**Unknown ≠0; empirical p95/max ≠ bound.** Removing a whole-campaign completion
assumption does not qualify a transaction deadline, lower a safety floor or close
R/tails. TV4's project residual-risk decision authority is already acknowledged;
what remains is a qualified exact-path exposure/margin/outcome proposal and its
specific disposition, not naming the decision-maker again. Preserve TIMING_NO_GO;
no numeric completion promise or blanket exposure acceptance is made.

## 6. Recorded authority, duties and independent gates

The [current canonical governance record](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885)
supersedes blanket “adoption unapproved / name a decision authority / provider
ACK absent” wording in r1. Its ATT21/ATT22 updates are authoritative within their
recorded scope; dated PR98/99 documents retain their original chronology, not a
current request for those completed acknowledgements.

|Established record|Actual scope and source|Not implied / genuinely outstanding|
|---|---|---|
|D3/D4 decision authority|**DECISION_AUTHORITY_ESTABLISHED — TV4 dung0611**, user-confirmed authority recorded in the canonical handoff; distinct from D1 repository delegation|Not a fabricated vote/quorum or authority for someone else's custody; do not request authority confirmation again|
|Authorized Decision-v1|**DECISION_V1_ACCEPTED_BY_AUTHORIZED_DECISION_MAKER**, exact `2071073d677f06711879ce3ed28a5f7ec4c1d37f`: Limited Option C, ES1–ES9, IA1–IA7 and D3§10 product-outcome definitions accepted in the recorded requirements/criteria scope|Accepted requirements are not fulfilled historical evidence, PR100 adoption, a completed architecture, technical clearance or operational/release acceptance|
|Individual dispositions|**INDIVIDUAL_DISPOSITIONS_COMPLETE**: [TV1 ACCEPT](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7669025326), [TV2 ACCEPT](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7667376657), [TV3 AGREE](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7664449013), and TV4 authorized ACCEPT in the canonical record|No repeat PR98/99, D1 or Limited Option C review; no transfer of these dispositions to a new PR100 revision|
|Current nine-wallet management|**TV4 ACKNOWLEDGED**, ATT22 in the canonical record|Current management is not exclusive lifetime custody, key-possession/readiness verification, historical never-signed coverage, or ownership of others' assets; no wallet access is requested|
|Evidence responsibility|**TV4 ACKNOWLEDGED** provision/preservation of technical evidence TV4 actually generated and public coordination/integration evidence under TV4 control|Not a guarantee that missing original records exist or that TV4 holds other people's logs/attempts/backups; only material-specific unmet duties remain|
|Historical records|Custody, availability and relevant original coverage remain **UNKNOWN**; recoverability **UNCONFIRMED**|No provider or reviewer may be invented. TV1/TV2 criteria review and TV3 product assessment do not make them historical custodians|
|Project residual-risk authority|**TV4 ACKNOWLEDGED** as decision-maker, ATT22|Authority is not ACCEPT/REJECT of every exposure or blanket financial liability. No qualified new D3 exposure proposal exists here; do not ask TV4 to choose30/60 or accept unknown history now|
|Separate PR100 requirements-policy delta|TV1 and TV3 give **CONDITIONAL_ACCEPT as proposals**, with [TV1 clarification](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7675866442); no formal PR100 APPROVE or adoption follows|§11 records the exact new proposal and disposition boundary. At the review snapshot TV2 has not commented on PR100; existing request remains, not an objection or approval|

|Gate / consequence|Binding current fact|Outstanding material evidence or decision; no repeated ACK|
|---|---|---|
|D4 continuity|**NOT_SUFFICIENT / CONTINUE_HOLD**, UNKNOWN/HOLD, **prefix=null**, recoverability UNCONFIRMED|Only genuinely new admissible original evidence with a concrete locator/provenance/case-actor-interval coverage and applicable independent acceptance can change factual clearance. No new source exists in this revision; no search, memory attestation, reset or migration|
|Stewardship fulfillment / architecture closeout|Decision-v1 requirements and individual dispositions are accepted; **FORMAL_GROUP_ADOPTION_COMPLETE / full architecture closeout is not claimed**|Unfulfilled actual historical-holder/material/coverage duties remain unknown. This is not missing TV4 authority, current wallet manager, own-evidence provider, or residual-risk decision-maker acknowledgement|
|F97 original lifetime|**F97-TV4-01 OPEN / ACTIVATION_BLOCKER; V7 OPERATOR STOP**|Separately permitted defined scope, acknowledged implementer, exact-source remediation/regression and independent finding disposition; no implementation or restricted source/test continuation commissioned here|
|Q95 intended transition|Separate **Q95-TV1-01** funding-profileV3→bootstrap/export qualification remains open|PR100's historical profile300/current Dev480 compatibility evidence does not close candidate TTL720/profileV3 qualification; no downcast or raw-history reinterpretation|
|Timing / concrete exposure|**TIMING_NO_GO**, R UNKNOWN, margins30/60 UNQUALIFIED, TTL720 inactive|Qualified intended-path correctness/compatibility, non-overlapping uncertainty/closure evidence and a scoped exposure proposal must precede TV4's specific ACCEPT/REJECT; risk authority cannot replace mandatory facts|
|D1 and PR100 integration|D1 merged80/85/86/87; reviewed PR100 baseline `6c80bbcd` has source-bound CI/local evidence|Only new documentation/requirements delta and unchanged implementation scope need review; no re-review of accepted unchanged modules, and no implicit Ready/merge permission|
|Installation / operational / release|**NOT_AUTHORIZED / LIVE_EXECUTION_NOT_VERIFIED / PR52 Draft / Release HOLD**|Exact installation, separate fresh operational authority, actual Sepolia and selected-release product/human acceptance remain required; no live wallet/RPC operation or production mutation here|

The immutable [Decision-v1 D4 packet](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/continuity-proof-current.md)
and [D3§10](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/d3-timing-acceptance-decision.vi.md#10-canonical-product-outcome-requirements--d3-bd-qualification-proposal)
remain historical exact-revision texts; apply the later canonical adoption/duty
record above rather than overwriting them or repeating their old naming requests.

[ATT25's assessment](https://github.com/SE2026-21-1/dao-budget-simulator/blob/83934ba87ccefbb8e10d69da329c021961b79d22/docs/evidence/tv4-ttl720-20261210/architecture-acceptance-20261213T125856Z-7a957afa/decision.vi.md)
remains **DESIGN_NOT_FEASIBLE for the current case/dataset under unchanged mandatory
criteria**, decisive AC04 NOT_SATISFIED. That is not proof of permanent loss,
universal DAO/Sepolia impossibility, or inherent infeasibility of a revised
requirements proposal. PR100's proposal is assessed on its own merits (§10–11):
its complete feasibility is **FEASIBILITY_NOT_DEMONSTRATED**, and it retains the
historical requirement without new evidence to fulfill it. No new architecture
label, forward journal, event reconstruction, current nonce or risk decision
manufactures missing off-chain signing history. No safeguard is removed.

## 7. Runbook and acceptance handoff

1. Select exact helper and application revisions independently of e17; use locked
   toolchain and isolated outputs. Prepare/validate public map/profile/source/plan
   only. Preserve historical raw artifacts; never overwrite a retained campaign.
   `node scripts/sc10_deployment_coordinator_cli.mjs --help` describes the public
   commands `plan` and `observe` only; there is no `execute`. `plan` requires the
   existing source/profile/accounts approvals plus `--helper-source`,
   `--application-release-source`, `--operational-policy-sha256`, `--strategy`,
   `--segment-size 2|3|6` and new `--output`. `observe` additionally uses
   `--plan`, independent `--approve-plan-sha256`, `--approve-helper-head`,
   `--stage FUNDING|BOOTSTRAP` and exact `--campaign-id`; bootstrap requires
   `--funding-journal` plus independent `--approve-funding-journal-sha256`.
   Observation reads retained state/RPC and therefore requires its own explicit
   public-read scope; CLI availability is not permission to run on the held case.
2. Review public coordinator prerequisite report. A next-row proposal is not
   authority; any D4/F97/timing/scope blocker remains visible. No real RPC signing,
   wallet/keystore/password access, authority creation or activation in this work.
3. Where explicitly assigned, use synthetic fake RPC or owned disposable Anvil31337
   for public-plan checks and existing local governance acceptance. Label actual
   commands/environment/results/cleanup; do not relabel local receipts as Sepolia.
4. Real transaction-scoped execution is **not available**: stop at the implementation blocker. Before any
   future operation, obtain permitted implementation scope, independent exact-path
   security/compatibility acceptance, continuity clearance, timing/outcome/risk
   adoption, verified installation and separately scoped fresh operational grants.
   Existing accepted custody/allocation/KDF/incoming observations are not requested
   again and do not substitute for those gates.
   Future source integration must not treat prototype transaction rows as a
   capability or reinterpret the existing size2/3/6 funding segment interface.
5. Only a fully proven17-row actual bootstrap can yield the complete public export:
   manifest, proof, provenance, five full compiler ABIs and final completion marker.
   Keep raw byte digests and creation/receipt/audit anchors. Partial/predicted
   addresses or a terminal status string are not a deployment manifest.
   The reviewed read-only `export-manifest` command requires a new `--output`
   directory and independently approved `--approve-history-sha256`; its output
   is evidence, never an authority or permission for bootstrap/demo.
6. Follow [BE06 verified bundle intake](be06.md#sepolia-complete-public-export-intake):
   independent approved provenance digest, exact complete bytes, e17/chain/genesis/K2,
   five ABI/linkage identities, fresh receipt/anchor checks and new target DB only.
   App HEAD may differ from approved export helper. Legacy local `--manifest`
   stays supported; Sepolia cannot use it to bypass the bundle. Failure preserves
   target diagnostics and serving remains pending/not-ready; no automatic reset.
7. Compare same-H/hash normalized business data after fresh final canonical checks.
   Register all five serving roles with actual SQL deployment identity, never a
   fabricated ID; API/worker publication and durable BE06 verification must agree.
   Same-H/hash/revision chain→indexer→PostgreSQL→API→UI acceptance and human review
   remain distinct from offline export validation or HTTP200.
8. QA08 retains NFR02 **100 proposals/1000 votes,10 clients,60s,p95<1s**, NFR03
   confirmed-event publication **within30s** under normal RPC, recovery behavior,
   and NFR06 **390px/1366px plus keyboard**. Use existing accepted evidence with
   exact source/scenario mapping; new local checks are not new performance runs.
   Actual Sepolia needs real-time TC01 (700 For,1000 BUD,treasury9000) and TC02
   (100 For,Defeated), canonical K2/final roles, manifest/explorer receipts and
   same-H application evidence. Full selected-release clean clone, remaining
   per-channel claims, risk disposition, final human/group release decision remain.

Readiness has separate evidence levels, not a new runtime enum. The following
draft acceptance labels distinguish incomplete and unverified deployment as well:

|Acceptance label|Required evidence; never inferred from a lower level|
|---|---|
|SOURCE_READY|Exact source/compiler/dependencies/ABI, scoped tests, applicable CI and review|
|LOCAL_E2E_VERIFIED|Actual owned local chain→indexer→DB→API→browser and same-H rebuild; no testnet claim|
|DEPLOYMENT_INCOMPLETE|Missing operations/effects; signed/pending/unknown exposure stays separately visible|
|DEPLOYMENT_UNVERIFIED|A claimed completion lacks full independent source/canonicalK2/postcondition/manifest evidence|
|SEPOLIA_DEPLOYED_VERIFIED|SC10-B actual Sepolia evidence plus independent verification|
|APPLICATION_LIVE_VERIFIED|SC10-C actual Sepolia deployment reaches same-H API/UI and rebuild acceptance|
|RELEASE_ACCEPTED|All applicable gates plus exact-release independent review and authorized group decision|

These labels are not new spend capabilities or a linear state machine. Incomplete
and ambiguous/unverified facts can coexist. No local or source PASS fills another
level. See §9 for observed checks; historical acceptance remains source-bound.

## 8. Applicable primary-source principles, not framework adoption

- [withtally/gov-deployer](https://github.com/withtally/gov-deployer) and its
  [deployment script](https://github.com/withtally/gov-deployer/blob/main/deploy/deploy.ts):
  explicit constructor/configuration inputs, dependency ordering, deployment
  outputs and post-setup privilege removal. Do **not** copy its minting contracts,
  expanded proposer/executor sets, credentials or predicted-address trust model.
- [Comet MIGRATIONS](https://github.com/compound-finance/comet/blob/main/MIGRATIONS.md):
  distinguish preparation from enactment, retain attributable artifacts and exact
  code, and verify intended effects independently. Its governance-upgrade/mainnet
  workflows, impersonation and automatic scenario enactment are not this protocol.
- [Hardhat Ignition getting started](https://hardhat.org/ignition/docs/getting-started):
  a declarative contract/operation graph can exist without network interaction;
  dependency-aware order and durable deployment records are useful principles.
  Do **not** install/switch to Ignition or inherit automatic resume/parallel execution
  across nonce/audit/authority boundaries; current HOLD/no-resend rules prevail.
- [OpenZeppelin5 governance](https://docs.openzeppelin.com/contracts/5.x/governance):
  modular Governor/Votes/Timelock, shared timestamp clock, historical voting power,
  proposal bytes/hash identity and removal of temporary admin. Preserve this
  project's stricter Governor-only executor and Treasury action filter, not the
  guide's optional open executor, example quorum or general proposal targets.

These sources justify separation and verification, not approval of our policy,
contract equivalence, timing guarantees, missing continuity facts or execution.

## 9. Observed verification and remaining prerequisites —13/12/2026

[Compact source-bound evidence](evidence/sc10-architecture-20261213.json) records
commands, disjoint file results, local transaction/request/proposal/operation IDs,
source hashes, original failed/interrupted attempts and limitations. Counts below
are per check, **not an aggregate sum**. No benchmark was rerun. Current contract
sources, `foundry.toml` and `foundry.lock` match e17 at base Dev; the local application
manifest intentionally identifies base Dev plus the recorded working-source hashes,
not a clean final helper commit or actual Sepolia deployment.

|Check after its final code edit|Observed result|
|---|---|
|Read-only coordinator|14/14; six original funding operations on fake RPC, immutable plan, no-authority, timeout/disconnect/drift/reorg/revert/pending guards|
|Exporter → unchanged production BE06|10/10; historical profile-v1/300 and current Dev profile-v2/480 retain the same v1 bundle wire; actual exporter bytes, all five ABIs,17 records/receipts/audits/complete marker and corruption/tail rejection|
|Existing bootstrap audit|30/30; all prefixes0–17 and negative source/role/receipt/runtime cases|
|Funding continuation + case execution|63/63; expiry before/after signing/send, ambiguous/lost responses, duplicate requests, nonce/canonical/accounting, persistence failures|
|Actual retained filesystem ledgers|38/38; exclusive claims, crashes/seals/inodes/fences, no identity reset/adoption|
|Rehearsal CLI boundaries|4 PASS/1 opt-in duplicate chain-only test SKIP; full application rehearsal below actually ran|
|Contract/unit/integration/invariant/attack|182/182; local invariant setting8runs×16calls, seed0x20261021; not a claim of CI100×50|
|Backend static + BE06 offline|typecheck/build PASS;23/23 offline cases|
|Owned PostgreSQL18.4 BE06/API|10/10; fresh cluster/new DBs, five-role registration, atomic failure/serving gate, rebuild, stale/recovery, real HTTP|
|Frontend|lint/build PASS with existing warnings;40/40 scoped API/stale/snapshot/governance cases|
|Owned same-deployment application rehearsal|17 bootstrap +7 demo; roles before/after renounce,400/300/200/100 delegation,10,000→9,000 treasury, recipient1,000; TC01=700For/quorum200/Executed; TC02=100For/Defeated/no payout|
|Indexer/API/browser/rebuild on that deployment|PASS; real worker/API restarts, network failure/recovery,390/1366 without horizontal overflow, native read-only keyboard navigation, fresh DB same-H31 comparison=`equal`, nonempty target refusal; owned resources cleaned|

The rehearsal uses real unforked **Anvil31337**, not Sepolia. The keyboard scope is
native read-only skip-link/Tab/Shift+Tab/Enter navigation; connected-wallet proposal
form and MetaMask extension acceptance are **not claimed**. No fresh NFR02 load or
NFR03 long-outage campaign ran. Six native SC10 funding sends and SC10 exporter →
BE06 intake on this same application deployment remain **NOT_RUN**: the existing
local engine requires empty genesis and a31337 manifest. Its prefunded synthetic
accounts are not evidence of those six operations. The separate synthetic funding
and exporter tests do not close that gap.

Reproduce the same owned stack after `npm ci`, `npm ci --prefix frontend` and
`forge build` (Node24.15.0/Foundry1.8.5/pinned recursive submodules):

```bash
TOOLS=$(mktemp -d /tmp/sc10-qa-tools-XXXXXX)
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --prefix "$TOOLS" \
  --no-package-lock --ignore-scripts --no-audit --no-fund \
  playwright@1.56.1 @embedded-postgres/linux-x64@18.4.0-beta.17
npm rebuild --prefix "$TOOLS" @embedded-postgres/linux-x64
npm run sc10:rehearsal -- --output "$TOOLS/rehearsal" \
  --postgres-bin "$TOOLS/node_modules/@embedded-postgres/linux-x64/native/bin" \
  --browser-module "$TOOLS/node_modules/playwright/index.mjs" \
  --chrome-bin /usr/bin/google-chrome
```

Exit **2/PARTIAL_NOT_ACCEPTANCE** is intentional only when all reachable local
checks pass and the explicit SC10 gaps remain. Exit1 is failure; never accept2
without checking individual step/cleanup verdicts. The focused architecture
workflow asserts each required local PASS and the expected NOT_RUNs, then uploads
raw reports/screenshots as CI artifacts rather than committing them. Preserve
reports before removing only the temporary tools directory created by this command.

|Requested verdict|Disposition / precise evidence boundary|
|---|---|
|CONTRACT_SOURCE_READY|Source-only PASS: unchanged pinned contract/build inputs,182 scoped tests; no new helper/policy/release approval inferred|
|DEPLOYMENT_ARCHITECTURE_READY|PARTIAL: planning/observation/export integration implemented; transaction-scoped executor explicitly not implemented under retained STOP|
|FUNDING_REHEARSAL_PASS|Synthetic-only PASS for six original operations; owned same-deployment/native SC10 funding NOT_RUN|
|BOOTSTRAP_REHEARSAL_PASS|Local17-row PASS; not actual Sepolia or new transaction-scoped execution|
|MANIFEST_EXPORT_PASS|Synthetic protocol/source-artifact PASS; no actual Sepolia export|
|BE06_COMPATIBILITY_PASS|Exporter-consumer contract + real PostgreSQL intake PASS within stated environments|
|LOCAL_END_TO_END_PASS|Application stack PASS; requested full6→17→SC10export→BE06→application chain remains PARTIAL|
|SEPOLIA_OPERATIONAL_READY|NO: F97/D4/timing/installation/authorization gates remain|
|SEPOLIA_DEPLOYED_VERIFIED|NO: no live deployment or real Sepolia transaction evidence supplied|
|RELEASE_READY|NO: actual SC10-B/C, applicable QA08/release gates and group acceptance remain|

Remaining work is scoped, not one project-wide BLOCKED state:

|Class / owner|Unmet condition; immediately permissible next work|
|---|---|
|IMPLEMENTATION_BLOCKER — separately acknowledged permitted implementer, TV1 security acceptance|Transaction-scoped executor and F97 original-lifetime route; do not reopen frozen V7 or implement an alternate signing path from this ADR|
|REVIEW_PENDING — TV1/TV2/TV3 within acknowledged scope and authorized requirements disposition|Review only PR100's new documentation/traceability/decision delta and the still-unaccepted PR100 implementation scope; do not reopen Decision-v1 or accepted unchanged modules|
|INTEGRATION_BLOCKER — TV4 coordination with TV1/TV2 criteria scope|Full same-deployment6→17→SC10export→BE06→application evidence remains absent; this r2 documentation review commissions no new harness, implementation or campaign and creates no new instructor requirement|
|HISTORICAL_CONTINUITY_HOLD — actual historical custodian/provider UNKNOWN; TV4 own-evidence duties ACK; TV1/TV2 admissibility review|D4 stays UNKNOWN/HOLD/prefix=null; genuinely new original material and coverage remain absent, not missing current-manager or decision-authority ACKs; no repeated search or fresh identity|
|OPERATIONAL_AUTHORIZATION_REQUIRED — account owner/operator after all gates|Verified exact installation, accepted timing-risk/outcome policy and separate fresh operational grants; no wallet action authorized by this work|
|LIVE_TESTNET_NOT_VERIFIED — operator with TV4/TV1/TV2/TV3|Actual funding/deployment/real-time demos, independently verified manifest, API/UI and same-H acceptance|

TV4's current nine-wallet management, own-evidence duties and project residual-risk
decision authority are already recorded; this task requests none of them again.
Any future wallet/signing/broadcast operation still requires all applicable gates
and separate explicit authority. Historical custodianship, a particular exposure
decision, PR100 adoption and live testnet acceptance cannot be invented from those
ACKs. No wallet, secret or private-history access is requested. Original
checkout/user worktrees and historical FAIL/HOLD evidence remain untouched.

## 10. Canonical requirement authority and assurance traceability

This is the **single authority/necessity/assurance registry** for PR100. The sole
per-product-ID acceptance matrix is [test-plan §6](test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence);
its49 FR/BR/NFR/TC/INV rows supply detailed source/scenario coverage, not a competing
authority registry. I/T/A classify the origin of an obligation, not its priority
or permission to remove a currently binding safeguard:

- **I — instructor-mapped outcome:** the BC-03 scope represented in repository
  requirements and the present assignment; the original instructor brief is not
  separately authenticated here. Do not attribute specific team constants or
  historical-forensic duties to the instructor.
- **T — team-adopted detail/commitment:** the normative version1.0 product rules,
  testnet choice, QA thresholds and selected-release criteria. Their evidence
  fulfillment is separate from adoption. PR100's new decomposition/wording still
  requires its own disposition (§11).
- **A — architecture-specific assurance:** an extra mechanism/evidence obligation.
  Some are already binding current-policy/Decision-v1 constraints, while A01 and
  its one-row additions remain proposed. Not appearing in the rubric does not
  authorize deleting or bypassing one.

Source keys below resolve actual published material, not hypothetical evidence:
**S** [base-Dev product specification](https://github.com/SE2026-21-1/dao-budget-simulator/blob/c597d1e89a7e965a2145a4616d80ea722df82d3c/docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md);
**G** [canonical acknowledged authority/duties/adoption](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885);
**D** [Decision-v1 D4/ES/IA](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/continuity-proof-current.md)
and [D3 outcomes/timing](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/d3-timing-acceptance-decision.vi.md);
**A25** [ATT25 acceptance/18-failure-mode assessment](https://github.com/SE2026-21-1/dao-budget-simulator/blob/83934ba87ccefbb8e10d69da329c021961b79d22/docs/evidence/tv4-ttl720-20261210/architecture-acceptance-20261213T125856Z-7a957afa/decision.vi.md);
**E** [PR100 compact observation](evidence/sc10-architecture-20261213.json);
**C** [baseline final-head CI](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/49127235065);
**B** [BE06](be06.md), [BE07](be07.md), [BE08](be08.md);
**Q** [QA07](qa07-e2e.md) and [accepted evidence/source ledger](test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence).
G's later adoption/duty record governs the current status of D's dated proposal
wording. E is base-plus-working-source hashes, C is PR synthetic merge evidence;
neither is reclassified as a fresh selected-release/live observation.

Each row records the requested13 attributes in grouped columns: ID, authority,
outcome, necessity, BC-03 fit, incremental cost/complexity, confirmed owner/provider,
actual evidence source, current coverage, PASS, FAIL, feasibility and dependency.
Cost is qualitative, **not a new estimate or measured timing allowance**. A module
owner from S is not automatically a historical custodian or an acknowledged future
implementation provider. “PASS” below is the falsifiable condition for that row,
not a verdict that all conditions are currently satisfied.

|ID / class / requirement authority|Product/security outcome; why necessary|BC-03 fit; incremental cost/complexity|Confirmed owner/provider|Actual evidence source; current coverage|Independent PASS / FAIL condition|Feasibility; remaining dependency|
|---|---|---|---|---|---|---|
|I01 — proposal/voting/quorum; BC-03 outcomes mapped by S|Observable valid proposals and checkpoint-weighted decisions; essential governance, not merely transaction counts|Core; existing Governor/token/TS consumers, no new engine|TV1 contract owner under S; TV3 product scope acknowledged in PR100; TV4 own-generated evidence ACK in G|S; Q accepted contract/U/W/I78 scopes; E scripted700/100 outcomes, not new UI creation|PASS: correct proposal/vote/quorum identities and outcomes with required negative cases at the claimed source. FAIL: misweighted/repeated vote, invalid creation or unsupported aggregate UI PASS|Source/local supported; exact selected-release interactive and actual-Sepolia coverage remain|
|I02 — treasury mock/timelock/role restrictions; S|Only authorized, delayed, once-only BUD payments; necessary protection against wrong-role/duplicate spending|Core; existing contracts/final-role audit and Transfer ledger only|TV1 owns contract/role rules; TV2 data linkage; TV4 evidence under G, per S assignments|S BR/INV; Q bounded attacks/invariants; E/C roles/renounce/10000→9000, retry scopes remain separate|PASS: proper proposal→Governor→Timelock→Treasury identity/ETA and one payment/request, full role proof. FAIL: bypass, early/double payout, incorrect totals or treating Transfer+BudgetDisbursed as two payments|Bounded source/local proof exists; selected deployment's actual receipt/role/ledger acceptance absent|
|I03 — dashboard; S|Public inspectable governance and required interactive forms; necessary user-facing product, not screenshots alone|Core; preserve existing FE and accepted UX, no optional What-if requirement|TV3 acknowledged product/UX assessment; implementation ownership per S; TV4 owns only its generated browser evidence|Q U/V/W/I78/PR70 accepted source/scenarios; E read-only browser/recovery only|PASS: required actions/read data, truthful feedback, layout and keyboard forms are evidenced at the claimed revision. FAIL: falsely claiming connected-form/human acceptance from read-only traversal or fixture views|Existing accepted scopes reusable; named remaining selected-release/form/human claims in test-plan, not a new broad campaign|
|I04 — event indexer; S|Canonical events reconstruct inspectable business data; necessary history/dashboard consistency|Core; existing worker/SQL/API, no enterprise ingestion framework|TV2 backend/data review scope; TV4 generated integration evidence ACK|B; Q B/H/receiver scopes; E worker/API restart and H31 publication|PASS: correct source/scope/K/hash, atomic/idempotent publication and truthful unavailable/recovery states. FAIL: lost/double/orphan events or stale publication reported synced|Local/source evidence supported; selected release and actual deployed chain→application remain separate|
|I05 — Solidity, OpenZeppelin Governor/AccessControl, TypeScript; S|Auditable standard contract/application implementation; required toolchain fit|Core; keep Foundry/ethers/OZ pins, no framework migration|TV1/TV2/TV3 module owners per S; C records actual compiler/dependency use|S/README/contracts; e17/build provenance and C, no new implementation in r2|PASS: exact chosen compiler/dependencies/ABI/source fit the stated build. FAIL: incompatible/unbound artifact or unsupported toolchain claim|Existing source supported; no new framework selection or spike required|
|I06 — contract tests; S|Exercise contract behavior and negative controls; necessary evidence rather than universal-proof claim|Core; existing unit/integration tests, reuse accepted source-bound runs|TV1 module tests and TV4 acceptance/evidence duties per S/G|C182/182 and Q historical scoped reviews; E local8×16 invariant qualification stays distinct|PASS: scoped exact-source tests/positive controls and relevant negative assertions pass. FAIL: a relevant failing assertion, vacuous control or extrapolation beyond tested scope|Source evidence supported; changed consumers/selected release applicability must be assessed, not automatically rerun|
|I07 — invariant/attack scenarios; S|Demonstrate bounded payment, authorization, accounting and snapshot invariants; detect plausible attacks|Core; existing bounded models and traces, not exhaustive arbitrary-strategy assurance|TV1/TV4 ownership under S; TV1 accepted bounded review scopes, not reopened|Q E-GOV-INV/H188/K and C100×50; do not add overlapping populations|PASS: non-vacuous bounded invariants plus independent oracle/attack control and truthful limits. FAIL: invariant violation, all-actions-revert oracle or omitted relevant negative evidence|Supported within source/model; not a new signatures/ERC1271/unbounded model obligation|
|I08 — deployment/demo/reconstruction scripts; S|Reproducible setup, verification and evidence generation; scripts are not permission to operate|Core; extend existing helpers only, no deployment framework|TV4 assigned scripts/integration and own evidence G; TV1/TV2 review scopes|Existing deploy/check-roles/rebuild/QA07, E/C; PR94 exporter integration/source checks|PASS: scripts bind source/configuration and observed effects and fail safely without secret leakage. FAIL: fabricated receipt/address, blind resend or reported deployment based on a plan|Reusable implementation exists; actual operation separately gated and not commissioned by r2|
|I09 — event reconstruction; S|Fresh-DB same-H business equality and chain cross-check; necessary auditability|Core; existing BE06, no lifetime-signature-forensics inference|TV2 data/rebuild criteria; TV4 integration evidence; TV1 chain-state review per S|B BE06/Q receiver/H scopes and E H31 equality; originals remain exact-source evidence|PASS: independent new DB/normalized data and chain H/hash/revision match within scope. FAIL: reading old DB as reconstruction, latest-state fallback, mismatch or equating events with never-signed history|Local proof reusable; selected-release and actual-Sepolia reconstruction unmet|
|T01 — actual EVM testnet/Sepolia and SC10; adopted S/SC10/QA08 commitments|Real tested-contract deployment plus successful/defeated real-time demos; necessary agreed deliverable, not an A-only source PASS|Proportionate agreed testnet scope; actual time/gas and cross-owner evidence, no deadline guarantee|TV4 deployment/evidence coordination and current-wallet manager G; TV1/TV2/TV3 acknowledged review scopes, no new operational grant|S, Q historical preparation, E/C local only; actual Sepolia evidence absent|PASS: five tested-source contracts, canonicalK2/config/final roles/provenance and real-time Executed+Defeated/same-H application independently accepted. FAIL: source/local-only substitution or unsafe/misbound deployment|Not demonstrated for this held case; F97/Q95/timing/continuity/installation/authority plus real evidence required|
|T02 — FR01–16/BR01–07/TC01–14/INV01–04 detailed commitments; S|Financial/governance/action correctness at adopted400/300/200/100,200quorum,60/300/120 timings and10000seed; prevents scope erosion|Original demo/business scope; existing tests/data/consumer mapping, not new capabilities|Module owners/TV4 acceptance per S; acknowledged evidence providers only for actual materials|S normative definitions; sole49-ID matrix in test-plan maps accepted Q/B/E/C source/scenarios|PASS: each required claim meets its normative expected outcome and applicable acceptance scope. FAIL: any relevant rule violation, required uncovered claim labeled whole PASS or arbitrary parameter reduction|Existing bounded coverage substantial; remaining selected-release channels/human/live gaps explicit per ID|
|T03 — exact source/build/ABI/manifest/identity and current security controls; adopted S/NFR05/08 and reviewed policy|Inspectable deployment identity, no wrong-chain/source/nonce/role/cap bypass and no false retry entitlement|Proportionate safety outcome; e17/helper/policy/app/evidence identities separate; precise journal mechanism is A05/A06|TV1 security/provenance, TV2 intake and TV4 own-evidence roles ACK; G does not imply custody of others' originals|E/C exporter→BE06 and profile300/480 checks; B strict intake; current policy docs|PASS: exact approved identities plus current applicable safeguards/canonical receipts verify. FAIL: mismatched artifact, weakened intake/K/roles/caps, raw-history rewrite or implied resend|Source/local support; intended live installation/history compatibility and actual deployment verification still required|
|T04 — QA08/NFR02/03/06 numerical and form criteria; S|100proposals/1000votes,10clients/60s,APIp95<1s; confirmed publication≤30s normalRPC;390/1366 keyboard-operable forms|Adopted bounded quality target; reuse accepted measurements and form scopes, no signing/chain-completion bound or new accessibility standard|TV2 performance/freshness, TV3 UI/product, TV4 evidence integration per S/G|Q P/F29/U/V/W/I78/PR70/PR90/91, B BE07/08 and E bounded read-only corroboration|PASS: applicable source/workload/raw timing and form/layout proof meet each stated threshold. FAIL: threshold violation, stale→synced or reading read-only navigation/HTTP200 as form/performance acceptance|Historical scoped evidence reusable; selected-release applicability and uncovered form/45-proposal/human claims remain, not wholesale missing evidence|
|T05 — reproducible selected release and human acceptance; S/NFR05/07/08/§10|Other-machine clean-clone/demo, evidence applicability and authorized final product verdict; necessary honest release|Original project commitment; preserve accepted receiver/clone/source reviews, no enterprise operations mandate|TV4 integration/own evidence G; module/product reviewers in acknowledged scope; authorized final decision remains specific|Q clone/receiver/I78/PR90/91 and C are source/scenario-bound, not final installed/human/testnet acceptance|PASS: selected immutable release, reproducible applicable setup/core demo, required QA/live evidence and actual authorized human acceptance. FAIL: greenCI/candidate visual approval relabeled full release or required gap concealed|Final release not accepted; select revision, resolve only uncovered claims, then human/live gates when permitted|
|A01 — transaction-scoped authorization; new PR100 proposal, not instructor requirement or adopted execution policy|Separate one next-row capability from waiting for previous inclusion; potential safety simplification, not necessity proven by old batch failure|Additional assurance option; repeated human authorization/claims/closure/inter-row proofs add cost; net savings and timing benefit unmeasured|TV4 proposal/coordinator evidence ACK; future permitted implementer NOT_ACKNOWLEDGED; TV1/TV2 criteria review is not implementation ownership|Only E/C public one-row plan/readonly tests, executionCompatibility NOT_EXECUTABLE; no new executor/authority schema evidence|PASS for future adoption: separately accepted necessity/scope/provider and feasible independent exact-source one-row/no-successor/lifetime evidence. FAIL: treating plan/old approval as capability, auto-grant, old-authority reinterpretation or unsupported efficiency claim|FEASIBILITY_NOT_DEMONSTRATED; separate assessment/adoption and permitted implementation scope required; no implementation commissioned|
|A02 — historical continuity; existing binding Decision-v1/ES/IA current-case assurance|Account for prior/offline signed/native-funding exposure and original interval coverage; ordinary event reconstruction cannot establish it|Additional forensic/stewardship burden, not instructor mandate; original capture/provenance/retention needed, tooling cannot backfill facts|TV4 current manager/own-evidence/risk authority ACK G; actual historical record custodian/provider and coverage UNKNOWN; reviewers not custodians|D evidence sufficiency/availability and G ATT22; A25 AC04 NOT_SATISFIED; no genuinely new locator/original in PR100|PASS: admissible original case/actor/time/signing-boundary/record coverage and applicable independent acceptance. FAIL: gap/conflict or using nonce0/empty path/current custody/expiry/forward journal as exhaustive no-sign proof|Not demonstrable from current dataset; recoverability UNCONFIRMED, not permanent loss. CONTINUE_HOLD accepted; only real new admissible evidence can change factual clearance|
|A03 — timing qualification; existing intended-route policy/Decision-v1, not unconditional product completion|No capability outside original authorization; honest admission/remaining-cost uncertainty and incomplete outcomes|Additional exact-path RPC/process/store analysis; no new sampled p95-as-bound, numeric margin/TTL or benchmark requirement invented|TV4 existing timing/own-evidence and risk-decision duties ACK; TV2 independent accounting scope; future intended-route evidence provider only when permitted|D accepted H611.037706/U27.277786/RUNKNOWN accounting scope, G and A25 AC01–03; not a route measurement/GO|PASS: accepted intended-source correctness/compatibility and non-overlap uncertainty/outcome/margin proposal, followed by explicit scoped exposure disposition. FAIL: renewed lifetime, R=0 by assumption, reduced floors or unsupported completion bound|TIMING_NO_GO; R/margins remain unqualified; no repeat accounting/KDF/benchmark or ask to choose30/60 now|
|A04 — physical-drain qualification; current candidate assurance limits/D3 outcomes|Distinguish logical expiry/return from physical process/remote work closure and residual signed exposure; necessary only to substantiate a claimed closure|Additional host/process/storage/remote-tail observability and trust assumptions; no universal termination/power-loss/inclusion guarantee added to BC-03|TV4 own observed evidence/risk authority ACK; no named provider of unobserved original drain or final intended-route proof; reviewers supply criteria only|D§10 and A25 AC03/08/10; bounded local fault/cleanup observations in E/C, no intended live physical bound|PASS: independently assessable stated endpoint/physical-work coverage and residual limits accepted for exact environment. FAIL: local timer/K2/abort/checksum presented as proof no future effect or physical termination|NOT_ESTABLISHED for intended path; permitted concrete evidence and qualified exposure proposal needed, not an invented fixed completion deadline|
|A05 — immutable journal; existing reviewed protocol, precise mechanism A not rubric|Retain attributable signed identity/intent/attempt/seal/fence and detect conflicting rewrites/crashes; supports no duplicate/ambiguous recovery|Forward durable IO/retention/inode/hash checks add cost; bounded integrity, not absolute sameUID/power-loss/rollback immunity|TV4 provider/preservation of own generated evidence ACK; historical originals UNKNOWN; no added archival duty assigned to reviewer|E/C retained-ledger38 and execution63 scoped cases; D ES3/4/6 and A25 AC05/10 limitations|PASS: actual retained ordered/bound original bytes and required durability/failure evidence verify within accepted trust scope. FAIL: deleted/replaced/unsealed evidence adopted as clean or syscall/hash used as lifetime completeness proof|Current-source bounded support; historical fulfillment absent, intended environment/backup/authenticity remain separately qualified|
|A06 — versioned authority/history; existing300/480, inactive720 candidate separately unqualified|Preserve original raw byte meaning/expiry/profile/helper/history binding across consumers; prevents incompatible or refreshed grants|Schema/compatibility matrix and regression maintenance; not new product features, no automatic migration|TV4 own fixture/export evidence ACK; TV1/TV2 acknowledged compatibility criteria; PR97 candidate acceptance not supplied|E/C exporter10 profile300/480→v1bundle, B strict intake; G Q95 and A25 AC02|PASS: exact versions/raw bindings and all intended producer→prerequisite→bootstrap→export consumers independently match. FAIL: downcast/hash substitution, TTL refresh, HOLD migration or300/480 PASS declared720/Q95 closure|Current Dev300/480 compatibility supported; candidate720/profileV3 Q95 remains separate/open under STOP|
|A07 — campaign closure; Decision-v1 product-outcome assurance, extra one-row closure proposed|Do not equate one successful receipt with complete/sealed deployment or no remaining exposure; report incomplete/ambiguous/unverified/unsealed truthfully|Postcondition/history/finalization verification and evidence retention cost; repeated row closure may add overhead, no guaranteed campaign deadline|TV4 own closure evidence and risk authority ACK; historical completeness provider UNKNOWN; no new one-row implementation owner|D accepted six outcome definitions; E/C truthful PARTIAL_NOT_ACCEPTANCE; A25 AC08/12; no full same-deployment6→17→export→app proof|PASS: all required effects/records/postconditions and scoped closure/exposure claims independently accepted. FAIL: signed/remaining/unsealed tail hidden by terminal label, auto-resume or partial→whole PASS|Observable local partial classification supported; full current-case closure not established; specific one-row design/adoption and held live prerequisites remain|
|A08 — inter-row verification; existing prefix/identity gates, one-row extension proposed|Preserve business/nonce/source/role/accounting dependencies before a separately authorized successor; no stale proof or automatic successor|Repeated retained-prefix/RPC/audit work and review effort; may increase latency/maintenance, no demonstrated net saving|TV4 own prefix/observer evidence ACK; TV1/TV2 review scopes; future one-row implementer not acknowledged|E/C bootstrap-prefix30, coordinator14 and retained fault proofs; existing strict policy; not a proposed-executor qualification|PASS: fresh exact-source canonical prefix, roles/nonces/caps and separate next-row authorization with no ambiguous tail. FAIL: cached/misbound/reorged prefix, skipped dependency, duplicate payment or automatic next capability|Existing segment/prefix checks supported; transaction-scoped intended-route proof remains NOT_DEMONSTRATED and not commissioned|

A02's unmet historical claim remains binding; neither a T/I product benefit nor
a favorable risk decision is a factual substitute. Conversely, A01's feasibility
must not be rejected solely because the old batch/TTL assumptions failed. Reject
unsupported proof claims, not the product itself. No blanket framework migration,
new features, unrestricted assurance guarantee or new operational campaign is
introduced by this registry.

## 11. PR100 requirements decision — revision r2

**PR100-R2-20261214 — REQUIREMENTS ACCEPTED, 16 December 2026.**
[TV4 dung0611 records the group's decision](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7774090517)
on [78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9, §§10–11 and linked matrix](https://github.com/SE2026-21-1/dao-budget-simulator/tree/78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9/docs).
The group confirmation reported by dung0611, not D1, ATT21/22 or an inferred
review vote, adopts R2-01 through R2-09 with every boundary below. R2-07 retains
a proposal only. No implementation, operational or release acceptance follows.
The original proposal below is historical; its pending disposition is superseded.

**Revision binding:** assessed implementation baseline and reviewer comments are
at `6c80bbcd88918ff0e364a2f9fb065e039e130d48`, base Dev
`c597d1e89a7e965a2145a4616d80ea722df82d3c`. The r2 proposal is the exact text in
this committed revision (§10–11 and linked test-plan acceptance matrix); the
single PR100 response names its immutable commit and delta for disposition.
A disposition applies only to the explicit commit/scope it names. No self-
referential SHA, implied future approval, moving-branch adoption or uncommitted
working-copy acceptance is claimed.

**Who has actually decided what:** §6 records TV4's established D3/D4 authority,
authorized exact Decision-v1 ACCEPT, completed individual dispositions and
current duties. It does not automatically adopt a later PR100 product/policy
delta. TV1/TV3 CONDITIONAL_ACCEPT are proposal assessments, not formal APPROVE;
TV2's silence is neither acceptance nor an objection. The present instruction
asks TV4 to prepare the following ACCEPT proposal; it is not a fabricated group
vote, blanket risk decision or operational grant.

|Item|Concrete TV4 proposed disposition for this r2 text|Acceptance boundary / unmet consequence|
|---|---|---|
|R2-01|**ACCEPT SC10-A — Contract Release Readiness** as organization of existing source/build/ABI/test/attack/review obligations|A source-only readiness result cannot establish helper/policy safety, F97 closure, deployment or product completion|
|R2-02|**ACCEPT SC10-B — Sepolia Deployment Verification** as explicit existing actual-deployment obligations|Actual five contracts/source/config/canonicalK2/roles/allocation/manifest/provenance and independent verification remain required; absent live evidence stays unverified|
|R2-03|**ACCEPT SC10-C — End-to-End Acceptance** as consolidation of existing product/integration obligations|Actual Sepolia Executed+Defeated with real-time waits and same-H/hash/revision reconstruction/BE06/API/UI, applicable QA and selected-release human acceptance; not only two scripted outcomes|
|R2-04|**ACCEPT QA08 evidence separation** into source/CI, local/synthetic, deployment-incomplete/unverified, actual deployment, application and human/release claims|Keep100proposals/1000votes/10clients/60s/APIp95<1s, confirmed publication≤30s normalRPC,390/1366 keyboard-operable forms, clean-clone reproducibility. Reuse accepted source/scenarios, do not reset their acceptance|
|R2-05|**ACCEPT safe-to-attempt as a product requirement direction**: correct authorized scope, inspectable evidence, safe stopping and truthful incomplete/ambiguous/unverified/unsealed/residual outcomes|This reuses accepted Decision-v1 vocabulary; it is not a permission to attempt now, a specific exposure ACCEPT, a guard reduction or a feasible-executor verdict|
|R2-06|**DO NOT REQUIRE an unconditional guarantee that blockchain completes the whole campaign within a fixed TTL**|Original authority lifetime still limits new capability; expiry does not revoke signatures/remote effects. No TTL increase, margin choice, floor reduction or liveness/physical-drain guarantee follows|
|R2-07|**RETAIN transaction-scoped authorization as PROPOSED / NOT_EXECUTABLE**, not adoption of its executor or exact assurance mechanism|Assess A01/A03/A04/A07/A08 necessity, burden, acknowledged provider and feasible independent evidence separately; no new implementation campaign, equivalent signing route, authority schema or framework spike|
|R2-08|**RETAIN actual Sepolia and all core MVP/FR01–16/BR01–07/NFR01–08/TC01–14/INV01–04 obligations**|No Anvil/fork/fixture/CI/preview substitution, no historical-clearance waiver, no missing interactive/human claim relabeled complete|
|R2-09|**DO NOT EXPAND framework/features beyond BC-03**|Reuse existing five contracts/6funding/17bootstrap/7demo, sourcee17/11155111/K2/budgets/ABI/final roles and60/300/120. Optional What-if or enterprise operations are not new acceptance conditions|

**Remaining actual disposition, not repeat acknowledgement:** an authorized
requirements decision for this exact PR100 delta must record ACCEPT/REJECT or
item-specific conditions, commit, authority/scope and unmet consequences in the
existing PR100 record. Do not request Decision-v1 acceptance, individual
dispositions, current manager, own-generated-evidence duty or residual-risk
decision authority again. No new per-exposure risk question is qualified here.
If this proposal is accepted, only its requirements organization/product-outcome
meaning is adopted; A01 execution, evidence fulfillment, architecture/technical
readiness, operational authorization and release acceptance remain separate.

**Ready/merge gate for PR100:** document corrections, traceability and proposal
preparation can be completed independently of live operation. They do not convert
CONDITIONAL_ACCEPT/comments to formal PR approval or satisfy a missing authorized
PR100 disposition. Keep Draft until applicable exact-delta reviewer dispositions,
current CI and the repository's authorized Ready/merge decision exist. Product
and operational HOLD are not silently equated with a repository merge ban, but
neither technical CI nor this proposed decision grants merge authority.

**No state changes:** F97 OPEN; V7 OPERATOR STOP; separate Q95 qualification;
TIMING_NO_GO; continuity UNKNOWN/HOLD; prefix=null; recoverability UNCONFIRMED;
TTL720 inactive; LIVE_EXECUTION_NOT_VERIFIED; PR52 Draft; release HOLD. The
current-case ATT25 result and missing original evidence are not resolved.

## Plan A — Minimum Academic MVP · 18/12/2026 · PROPOSED

[TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7811764887)
đề nghị tách chứng minh học thuật và kiểm soát vận hành;
[TV2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7812579819)
đề xuất Plan A, TV4 đồng ý. Chờ ý kiến trực tiếp của TV3 và quyết định nhóm
theo revision; không suy từ review #103. Option C đã chọn (§12).
Đây không phải amendment đã kích hoạt, chấp nhận rủi ro hay grant.

| Căn cứ | Giữ lại / điều kiện đóng | Trạng thái và người phụ trách |
|---|---|---|
| [Đặc tả §§1–10](requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md), [RTM §6](test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence) | Đủ FR01–16, BR01–07, NFR01–08, TC01–14, INV01–04; attack traces, invariant 100×50 có execute, clone sạch, rebuild cùng H/hash. NFR02: 100 proposal/1.000 vote, 10 client/60 s, p95 <1 s; NFR03: ≤30 s từ đủ K khi RPC bình thường, UI báo chậm. | [49 ID có đối chiếu, không phải 49 PASS](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7810472684). TV1 contract, TV2 SQL/API, TV3 UI/MetaMask, TV4 QA. Còn kiểm bản chọn, gồm hủy Pending và lịch sử, retry cùng operation, bàn phím #105. |
| §10 và A07 | Sepolia thật: [packet](sc10-plan-a-packet.md), năm creation receipts, roles, accounting, manifest, lịch sử, ít nhất một Executed có giải ngân và một Defeated theo thời gian thật. Không dùng partial/fixture thay thế. | #20 BLOCKED. TV4 + TV1 kiểm packet; TV2 + TV3 [nhận cùng deployment](plan-a-infra.md). Hoãn extension A07, không hoãn hậu điều kiện. |
| A03/A04/A08 nội bộ | [Đường vận hành và delta chưa hiệu lực](sc10-plan-a-route.md). Giữ expiry gốc, floor, admission, dependency/full prefix, nonce, roles, caps, journal, identity, canonical K=2 và đối soát tail. Hết quyền không chứng minh hết tác động. | TV4 dừng nghiên cứu timing mở rộng; TV1/TV2 thẩm tra thay đổi cụ thể. TIMING_NO_GO; không reset, tự gửi lại hay suy PASS từ quan sát thiếu. |
| §9 và §10 | Mỗi người soạn báo cáo/slide phần có chứng cứ ngay. TV4 tổng hợp video, demo, QA và evidence đúng SHA; bổ sung live sau. | #6/#7/#16 partial, #44 HOLD. Nhóm chốt bản và nghiệm thu trước #52; giữ hai lịch sử bằng merge commit, kiểm lại divergence, CI và tree thực, không rebase. |

**Đề nghị hoãn, không xóa:** V7 STOP/F97 OPEN, TTL720 inactive, #107 Draft,
incremental amendment, executor mới (R2-07 NOT_EXECUTABLE), benchmark không
đổi quyết định. What-if #62/#73 mô phỏng giả định ngoài FR04/09/11/13–16;
chờ nhóm đồng ý hoãn, không bỏ hiển thị quỹ thật, nạp và retry BR05.

**A02 — nội dung biểu quyết riêng:** chuyển tái dựng toàn bộ custody cũ sang
advanced assurance cho đánh giá học thuật, không thay nghĩa vụ cũ. Nếu ảnh
hưởng nghiệm thu, đại diện nhóm hỏi giảng viên: “Giữ đủ §10, có thể ghi
giới hạn custody trước đây và chứng minh liên tục từ lúc tạo bộ độc lập thay
cho điều tra toàn bộ lịch sử cũ không?” Chưa có xác nhận. Nhóm quyết định
riêng việc áp dụng đoạn *Assurance delta* §12 chỉ cho case mới; TV4 ghi
quyết định rủi ro cụ thể, TV1 kiểm nguồn/quyền, TV2 đối chiếu độc lập.
Không có chấp thuận và quyền riêng thì không tạo ví. Cấm dùng lại actor,
địa chỉ CREATE, quỹ, signer, grant hoặc ledger cũ. Khoảng trống mới → HOLD.

[D4 công khai](https://github.com/SE2026-21-1/dao-budget-simulator/blob/da3861684ba0f4b8d539603f6177a04ea4641b67/docs/evidence/tv4-ttl720-20261210/continuity-proof-current.md):
TV4 quản lý 9 actor A–D/funding/deployer/caller/recipient/outsider, không
xác định được người giữ hoặc quyền truy cập bộ gốc đầy đủ. Báo cáo tạo
05/12, lịch sử chọn lọc 05–09/12 và kiểm metadata 11/12 không phủ mọi
host, chữ ký offline, attempt, exposure hoặc journal bị thay/mất.
[Faucet vào](https://sepolia.etherscan.io/tx/0x3fad52d87fececb104a947f6363da81034615c106073176d3a73e001d98ded0d)
không phải giao dịch triển khai đi. [H12355036](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7800561713):
9 nonce latest/pending 0/0, 14 địa chỉ không code, deployer giữ 0,08 ETH.
Không xác định được tx đi/attempt thực; không kết luận chưa từng ký.
UNKNOWN/HOLD, `prefix=null`, recoverability UNCONFIRMED. Bảo tồn hồ sơ,
tài sản, nghĩa vụ; chỉ mở lại khi có nguồn gốc mới đủ thẩm định hoặc quyết
định chính thức, không lặp tìm kiếm hay tự gán prefix 0.

## 12. Option C — selected operator route, not live authority (17 December)

**Decision:** dung0611 (TV4) reports the group's selection of operator-driven
existing segments under R2. [PR103](https://github.com/SE2026-21-1/dao-budget-simulator/pull/103)
merged at `00deb8c79e7e2ebf59219bb8a2c35f988e54edca`, the post-merge application
candidate. Its tree matches `ebe5760f8e78995bde09fe34af3f1b0ef6bd39ff`.
The implementation added rehearsal, not a new live executor or a change to the
serving application, contract source or policy. Keep the original application
revision below for the recorded local run, not as the identity of the new build.

[TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7796580162),
[TV2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7795233397)
and [TV3](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7799140150)
accepted local compatibility in scoped COMMENT reviews, not formal approvals.
[CI evidence](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/49969452750/artifacts/17078315456)
ends at H73, Treasury only, zero proposals. It does not exercise the operator's
fixed ledger, grant live access or establish MetaMask or release acceptance.

|Boundary|Consequence for the selected route|
|---|---|
|AC04 / ATT25 (§6)|The held case cannot continue without admissible original evidence. Preserve it. Before a disjoint case, explicitly dispose of the prospective coverage change below; if adopted, witness new custody from inception and exclude the held actors and CREATE addresses. Do not reconstruct old history as new evidence.|
|V7 STOP, F97 OPEN, Q95 separate (§§5–6)|Do not activate PR97 or TTL720. The selected route does not import that controller or its profile. Verify the actual helper's original-lifetime checks and funding-to-bootstrap compatibility on the selected inputs; local success neither closes those findings nor requires fixing unused variants.|
|TIMING_NO_GO (§5, R2-06)|No timing clearance transfers from other paths. Before operation, resolve the applicable admission and remaining-path assumptions for the exact segments, including outstanding effects after expiry. Stop on ambiguous submission or missing seals; reconcile without resending.|
|R2-07 (§11)|Transaction-scoped execution remains proposed, not executable. Use §7's read-only checks; separate operational permission is required before using real signers. Actual K=2, roles, packet and same-deployment acceptance remain mandatory.|

**Original proposal and reproduction inputs** (route selection supersedes the
request to choose a method, not the outstanding policy decisions):

Response to [TV1](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7791352646), [TV2](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7793514973) and [TV3](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7791556585). No FR/BR/NFR/TC/INV removed. What-if remains an extension. No change to §11 or its STOP/HOLD dispositions.

**Assurance delta proposed, not adopted.** The old `sc10-new-20261205t083534z` remains UNKNOWN/HOLD, prefix=null, recoverability UNCONFIRMED. Keep its records, funds and obligations separate. No inference about earlier custody, offline signatures or unrecovered attempts. If admissible original records are unavailable, no continuation or transfer of that history. For a separately authorized, disjoint future case only, claim coverage from witnessed account creation/custody and initial chain observation through final reconciliation, not before. TV4/operator retains original approvals, actor map, exclusive-use and backup evidence, claims, attempts, seals and journals; TV1 independently checks signer/source, receipts, roles and runtime; TV2 rechecks accounting, history digests, canonical chain and BE06; TV3 verifies the same publication in the selected UI. Missing coverage, uncertain signer outcome, unsealed writes, inconsistent nonce, receipt or reorg: preserve evidence, stop dependent actions, reconcile read-only; no resend, inferred prefix, synthetic repair or automatic successor. Group decision on this prospective scope and applicable timing/assurance remains necessary. No new case, signer, grant or installation is established here.

**Candidate:** operator selects each existing segment, not a bare `deploy_sepolia.mjs` journal or a new executor. Deployment `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; helper and policy source `02c19b9da2c3ad238d1c51faaad681ac7a9d0ef4`; application `3a6ffc8e653d160de042afb6d541899a9dfe2e48`. `scripts/sc10_authority_policy.mjs` SHA-256 `1399a902840d2148ca512a83dd5b5d288523ba43a89cb8d11c0be9ec6c20d0d1` identifies wire lifetimes only, **not** a reviewed live grant or qualification. Test profile V2/480, funding V4 and bootstrap V2 are synthetic, not conversion of the held V1/300 profile. Frozen test clock and manually mined descendants do not qualify wall time, drain or the remaining-path model. Retain F97 OPEN, Q95 separate, V7 STOP, TIMING_NO_GO and TTL720 inactive. R2-07 remains proposed/non-executable.

1. Bind exact profile, accounts, deployment, helper, application and policy in `buildDeploymentPlan` (`EXISTING_SEGMENTS`). Funding continuation CLI: `reconcile` → individually authorized `execute-segment` to 2/4/6 → `export-funding` only at COMPLETE_K2. Six native prefunds, immutable cap and reserve. Count deployer outflow once; reconcile each actor's gas separately.
2. Bootstrap continuation CLI binds those exact funding bytes and digest. Fresh reconciliation before each boundary 5/10/15/17: five CREATEs, five grants, two renounces, four delegations, Treasury seed. Verify original lifetime, K2, signer, nonce, transaction and canonical receipt each time. `export-manifest` with independently checked retained history digest; require complete marker, proof, manifest, five compiler ABIs and approved provenance digest.
3. Strict BE06 on a fresh isolated database; compare same H/hash against a separate rebuild. Compare revision within the serving publication across worker restart, health, pinned summary and Chrome, not across independently allocated DB identities. Actual Sepolia, independent rerun, live API, MetaMask Executed/Defeated and selected-release human acceptance are still outstanding.

**Reproduction:** use the `Offline Option C` step and prerequisites in [architecture CI](../.github/workflows/sc10-deployment-architecture.yml). Node 24.15.0, locked ethers 6.17.0, Foundry 1.8.5, e17 submodules, solc 0.8.37 Osaka/200, PostgreSQL 18.4, Playwright 1.56.1 and Chrome. Run only `SC10_OPTION_C_LOCAL=1 node --import tsx --test --test-name-pattern='Option C' tests/sc10-bootstrap-continuation-fork.test.mjs` with the step's paths. Never combine with fork permission. Uses the CLI execution/reconciliation functions, private synthetic stores and public test keys, not live CLI credentials or fixed operator ledger. No upstream: chain ID 11155111 and a recorded genesis header are test inputs; nonzero blocks, contracts and receipts are generated by the owned Anvil. No local bundle is eligible for deployment. Compare invariants, not run-specific hashes. Fault branches are local only. Separately run `forge test --offline --match-test 'testInsufficientBudgetRetriesSameReadyOperation|testConcurrentProposalsDoNotReserveBudgetAndRetryAfterTopup'` at e17; these product tests are not transactions in this deployment.

[Local accounting, browser and separate read-only observations](evidence/tv4-option-c-local-20261217.json) (SHA-256 `32d52eb51e112bcc9d22f48dbe1f0cf3b8aaf84f1ebc5b77c75c19ac487069fe`). Test arrays: passed, failed, skipped. For the 47 continuation/export checks set `SC10_SOURCE_ROOT` to the absolute built e17 tree and run `node --import tsx --test --test-concurrency=1 tests/sc10-{funding-continuation,bootstrap-continuation,manifest-export}.test.mjs` in Bash; `node --import tsx --test tests/sc10-local-rehearsal.test.mjs` covers the separate local runner. The live gas quote was 23 wei; the 207391 gas estimate was for a one-wei read-only transfer simulation, not a full deployment quote.
