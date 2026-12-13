# SC10 deployment architecture — ADR / draft r1

**13/12/2026 — PROPOSED / GROUP_REVIEW_REQUIRED / IMPLEMENTATION_PARTIAL.**
This is the canonical implementation-oriented architecture proposal, not another D4
history investigation or a replacement for its accepted evidence requirements.
The present work is read-only planning/preflight/coordinator integration and
reviewed exporter/BE06 compatibility. A transaction-scoped execution policy is
**PROPOSED / NOT_EXECUTABLE**: no new spending-authority wire format, signer,
submission path, validator/journal change or activation is supplied. The affected
execution implementation remains blocked pending separately permitted work and
independent acceptance. No claim that F97 is fixed follows from this ADR.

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

These are draft work packages, not existing accepted authority formats or a new
claim that SC10 is complete. They leave SC10 PENDING/BLOCKED for actual Sepolia.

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
physical process termination. Safe-to-attempt remains a group-review proposal,
not approved risk policy or guaranteed completion within a TTL.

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
R/tails. Preserve TIMING_NO_GO until applicable exact-path evidence and named
risk-owner/group policy acceptance exist. No numeric completion promise is made.

## 6. D4 and other independent gates

|Gate|Historical fact|New technical / operational requirement|
|---|---|---|
|D4 historical continuity|Current NEW case UNKNOWN/HOLD, **prefix=null**, evidence NOT_SUFFICIENT; recoverability UNCONFIRMED, not proven lost|Read-only/new architecture cannot create missing lifetime facts. Existing actors/assets/records/fences and known/unknown exposure preserved; no search/attestation repeated, no clearance or migration|
|D4 stewardship|PR99 ES1–ES9/IA1–IA7 requirements accepted within reviewer scope|Actual evidence-provider/holder duties, custody/interval/authenticity coverage and exact group decision still needed; reviewers are not presumed custodians/risk owners|
|F97 original lifetime|Affected published7e2 route has OPEN activation blocker; V7 stopped|Only separately permitted exact-source remediation/regression and independent acceptance can address it; proposal/testing of public plans does not close it|
|Q95 intended transition|TTL720 funding→bootstrap/profile compatibility is separate from F97 and accounting|PR97 candidate compatibility is not accepted/in Dev; reviewed PR94 export intake is not Q95 closure. No incompatible profile substitution|
|D1 repository integration|80/85/86/87 merged; base c597d1e89|New delta still needs applicable review and checks; merger does not activate policy|
|Installation / operation|Prepared/source-reviewed ≠ actual installed/activated|Exact helper/policy/app/environment verification and separate operator grants; no live wallet/read/sign/send authorization here|
|Group / release|PR99 requirements adequate, adoption unapproved|Named decision authority, exact-revision accept/reject, actual duty/risk acknowledgements and unmet product consequences; no implied consensus|

The [canonical D4 decision](https://github.com/SE2026-21-1/dao-budget-simulator/blob/2071073d677f06711879ce3ed28a5f7ec4c1d37f/docs/evidence/tv4-ttl720-20261210/continuity-proof-current.md)
continues to own historical claims, preservation obligations and reopening criteria.
No copy of its evidence corpus is created. New admissible evidence or authorized
architecture review does not automatically clear HOLD. Current deployment-source
or helper ancestry cannot prove never-signed history.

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
|REVIEW_PENDING — TV1/TV2/TV3 and group|Review exact combined helper/export/intake/UI-harness delta and PROPOSED SC10/QA08 policy; historical approvals do not transfer|
|INTEGRATION_BLOCKER — TV4 with TV1/TV2|A future reviewed owned11155111/fork harness joining all6→17→export→BE06 on one deployment, without faking Sepolia genesis or weakening intake|
|HISTORICAL_CONTINUITY_HOLD — actual evidence custodians and group, TV1/TV2 admissibility review|D4 stays UNKNOWN/HOLD/prefix=null; required admissible historical evidence and named responsibilities, not another search or a fresh identity|
|OPERATIONAL_AUTHORIZATION_REQUIRED — account owner/operator after all gates|Verified exact installation, accepted timing-risk/outcome policy and separate fresh operational grants; no wallet action authorized by this work|
|LIVE_TESTNET_NOT_VERIFIED — operator with TV4/TV1/TV2/TV3|Actual funding/deployment/real-time demos, independently verified manifest, API/UI and same-H acceptance|

The operator alone performs any future real-wallet custody/signing/broadcast under
separate explicit authority; this task does not request secrets. Review requests,
permitted-scope disposition, actual custodianship/group decisions and live testnet
operations cannot be fabricated by the implementation. Original checkout/user
worktrees and historical FAIL/HOLD evidence remain untouched.
