# Public downstream handoff requirements

**Preparation only; no actual deployment or serving acceptance.** This document and
[downstream-requirements.json](downstream-requirements.json) specify evidence and
consumer mappings, not an executable exporter, deployment manifest or registration.
`TIMING_NO_GO` remains. Selected policy is TTL480/FUNDING2/2/2;
BOOTSTRAP5/5/5/2 is not timing-accepted. No wallet/store, chain, database, runtime
configuration or service was accessed or changed for this preparation.

The public candidate is [profile-candidate.json](profile-candidate.json), with
[profile-provenance.json](profile-provenance.json) supplying its exact-byte binding. Its CREATE
addresses are **predictions**, not observed deployments. Neither the candidate nor
a successful synthetic test may populate actual receipt/address/H fields below.
Unknown actual observations are JSON `null`, never zero, dummy addresses or hashes.
Candidate SHA256: `71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a`.
The public semantic delta is only profile V1→V2 and TTL300→480; this changes no
accepted binding, operation, deployment prediction or observed actual state.

## 1. Identity boundaries

| Identity | Meaning / evidence requirement |
|---|---|
| Deployment source D | Immutable `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; sourceCommit, compiler/artifact/ABI/source hashes must remain D, regardless of helper/app changes. |
| Helper | Exact separately accepted execution-helper commit plus file hashes and candidate/profile/account bindings. A reviewed PR head is not an installed helper. |
| appDev | Actual integrated application Dev commit, recorded independently; not inferred from D or PR88. |
| appRelease | Separately selected application commit with genuine CI release manifest, run ID, migration fingerprint and frontend/API/indexer image digests. Neither D nor helper approval selects this release. |
| Deployment identity | Sepolia chain/genesis + five actual CREATE identities and receipt coordinates; public deployment_name and actual numeric SQL deployment_id recorded separately. |

The [independent TV1 handoff research at e3f539d](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e/docs/evidence/tv1-architecture-evaluation-20261206/handoff-architecture.md)
corroborates these boundaries and the two compatibility gaps below. Its TTL300
assessment and older helper snapshot are historical, not the selected TTL480
candidate or new operational evidence. Existing historical backend/visual
acceptance remains attributed to its own source/deployment; no unchanged campaign
needs rerunning for this document.

## 2. Evidence chain and exact compatibility gaps

1. **FUNDING complete:** preserve original public candidate/account digests and
   actual append-only claims, attempts, authority bindings, journal bytes and seals.
   FUNDING2/2/2 covers six transfers. The public funding evidence format is
   `dao-budget-sc10-funding-campaign-evidence-v1`, `stage=FUNDING`,
   `status=COMPLETE_K2`, `segmentSize=2`, `confirmations="2"`. Its byte/schema
   validator is not a chain proof. Fresh reconciliation must prove all six signed
   identities, successful canonical receipts, two descendants, exact native
   principals, gasUsed × effectiveGasPrice, actor state and cumulative accounting.
   Preserve unknown/unsealed/pending outcomes as HOLD; never infer no-sign from
   missing receipt/hash. FUNDING completion does not prove any contract exists.
2. **BOOTSTRAP complete:** separate timing acceptance, six-signer acknowledgement
   and fresh exact authorities are prerequisites outside this preparation. Retain
   all 17 ordered operations, original funding prerequisite digest and segment
   history. `campaignProof` returns `COMPLETE_K2` only after prefix17, receipt
   reobservation, cumulative accounting, actors and source bootstrap audit. Its
   individual final journal status is `BOOTSTRAP_K2`, not `DEPLOYED_K2`.
3. **Actual manifest assembly — gap:** `auditCaseBootstrapPrefix` reconstructs a
   source manifest internally to audit actual creations and original source gates,
   but returns a read-only proof (`status=NOT_AUTHORIZED`, identities, receiptLinks,
   sourceAudits), **not that manifest**. The continuation CLI offers only
   `reconcile`/`execute-segment`; it has no actual-manifest/ABI export command.
   `export_local_handoff.mjs` requires loopback and the local chain audit, emits
   `dao-budget-local-handoff-v1`/localChain.instanceId and explicitly chain31337
   scope. It cannot be used or relabeled as a Sepolia exporter.
4. **Required assembly procedure, not implemented here:** after actual completion,
   a separately reviewed read-only assembly must copy the exact validated D
   template/provenance/config/account map; fill contracts and all 17 transactions/
   labeled canonical receipts from retained actual records; attach final confirmed
   source-role audit, its tipCheck and anchor recheck; export all five full compiler
   ABIs with their original ABI digests; hash each new output's actual bytes and
   record input/output provenance. It must not edit history/journals, create
   missing receipts or produce terminal deployment status from a string alone.
   Only after these semantic checks may a **new** complete deployment manifest
   carry `mode=SEPOLIA`, `status=DEPLOYED_K2`, `format=dao-budget-sepolia-governance-v1`,
   chain11155111 and confirmations`"2"`. Run its source audit against D, not the
   helper/app checkout; the legacy audit requires exact sourceCommit/provenance.
   BE06 parser acceptance is an additional structural check, not upstream audit.
5. **TV2 registration — gap:** BE06 `createMetadata` inserts only four raw-role
   rows, while API serving requires five. GOV in governance_config is not a
   `deployment_contracts.governance_token` row. A successful rebuild can therefore
   remain non-serving. TV2 must separately review the actual five-row registration
   and chosen serving scope, preserve actual returned numeric ID, and capture
   readback/readiness evidence. Do not lower the API gate or add GOV to raw config.
   The existing QA07/container-smoke pattern registers GOV separately, but those
   are local fixtures; smoke is explicitly chain31337/K0, not a Sepolia command.

Sources: [funding export/intake](../../../scripts/sc10_case_execution.mjs#L1096-L1212),
[bootstrap campaign proof](../../../scripts/sc10_case_execution.mjs#L621-L683),
[bootstrap reconstruction/output](../../../scripts/sc10_case_bootstrap.mjs#L292-L442),
[CLI](../../../scripts/sc10_bootstrap_continuation_cli.mjs#L16-L48),
[local-only export](../../../scripts/export_local_handoff.mjs#L14-L62),
[legacy actual manifest producer](../../../scripts/governance_sepolia.mjs#L143-L228),
[BE06 intake](../../../indexer/be06/manifest.ts#L44-L155).

## 3. Five-contract field mapping

For each row, future actual `contracts.<key>.address`, `deploymentBlock` and
`transactionHash` come from that row's successful canonical creation receipt,
not merely `profile.creates`. Require receipt.contractAddress = predicted
CREATE(deployer, operation.nonce), exact signed creation calldata/constructor
arguments, receipt block/hash/index membership, K2 and deployed-runtime identity.
The operation indices are zero-based; human steps are 1–5.

| Key / bootstrap index | SQL contract_role | ABI version | Compiler artifact | Frontend key |
|---|---|---|---|---|
| GOV / 0 | governance_token | sc02-governance-token-v1 | out/GovernanceToken.sol/GovernanceToken.json | VITE_GOV_TOKEN_ADDRESS |
| BUD / 1 | budget_token | oz-5.4.0-erc20 | out/BudgetToken.sol/BudgetToken.json | VITE_BUD_TOKEN_ADDRESS |
| Treasury / 2 | treasury | sc01-itreasury-v1 | out/Treasury.sol/Treasury.json | VITE_TREASURY_ADDRESS |
| Timelock / 3 | timelock | oz-5.4.0-timelock | out/TimelockController.sol/TimelockController.json | VITE_TIMELOCK_ADDRESS |
| Governor / 4 | governor | oz-5.4.0-governor | out/BudgetGovernor.sol/BudgetGovernor.json | VITE_GOVERNOR_ADDRESS |

Compiler/source proof: exact D root and recursive dependency pins;
Solidity`0.8.37+commit.f401782d`, optimizer enabled/200, Osaka; artifact-file
SHA256, ABI SHA256 over `JSON.stringify(artifact.abi)`, creation/runtime bytecode
SHA256 using the loader's representation, metadata/source hashes and immutable
references. Do not confuse these with on-chain runtime codeHash (keccak256).
Runtime comparison must normalize only declared immutable slots and independently
check linked addresses/config. Preserve full compiler ABI, not only selected events.
Constructors: GOV(A/B/C/D), BUD(funding), Treasury(BUD/deployer),
Timelock(minDelay/empty proposers/empty executors/deployer),
Governor(GOV/Treasury/Timelock).

Final source audit: Treasury admin+spender only Timelock; Timelock self-admin,
Governor only proposer/executor/canceller; deployer renounced, no open zero
executor, no unauthorized historical roles/admin changes or bootstrap operations.
Original pre-renounce gate must be proved before irreversible renounces; repeat
final-role/pre-seed/final audits. After complete bootstrap, self-delegated votes
400/300/200/100 GOV, Treasury10000 BUD and funding10000 BUD; threshold50 GOV,
quorum20/100, timestamp clocks, delay60s/period300s/minDelay120s unchanged.

Sources: [D specs/compiler/constructors](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L12-L169),
[D source-role audit](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/scripts/governance_local.mjs#L318-L475),
[prefix17 proof](../../../scripts/sc10_case_bootstrap.mjs#L328-L442).

## 4. TV2 serving registration and raw start

- Five metadata rows must agree on actual numeric SQL deployment_id and
  chain11155111, with lower-case nonzero distinct actual addresses, canonical
  decimal creation blocks and the ABI versions above. Store original manifest
  byte digest and provenance in the acceptance packet, not invented SQL columns.
- Raw config has exactly Governor/Timelock/Treasury/BUD (four supported roles),
  actual numeric deploymentId and confirmations **number 2**. SQL
  confirmation_depth is2; manifest confirmations remain string`"2"`.
- Manifest scanFromBlock = earliest of all five creations (normally GOV).
  SQL deployments.deployment_block = minimum of the **four raw** creation blocks.
  Raw fromBlock must not skip that minimum; complete canonical headers from the
  raw minimum through raw checkpoint/publication are required. Do not rewrite
  manifest scanFromBlock to make these distinct boundaries look identical.
- SQL governance_config must be verified at the selected H: timestamp clock,
  settings and GOV/BUD/linkage, not unverified template defaults. Record the
  TV2-selected deployment_name independently of the SQL ID. Public API and
  frontend deploymentId use **deployment_name**, never numeric SQL ID.
- Registration/readback alone is not readiness: API checks exact five roles/ABIs,
  creation blocks<=publicationH, valid governance config, contiguous raw/projection
  headers, matching source scope/revision, rawH>=publicationH and recovery ready.

Sources: [raw config](../../../indexer/config.ts#L9-L83),
[metadata equality](../../../indexer/storage.ts#L99-L134),
[BE06 four-row registration](../../../indexer/be06/rebuild.ts#L242-L266),
[API readiness](../../../indexer/api/server.ts#L187-L237),
[five-role check](../../../indexer/api/server.ts#L294-L324),
[start/name preflight](../../../deploy/preflight.mjs#L6-L39).

## 5. Same-H backend → frontend packet

1. **Anchor:** take H/hash actually emitted by final `checkSepoliaRoles` (head−2),
   its timestamp, tipCheck and canonical recheck. The CLI has no arbitrary `--at H`.
   Final audit chooses its own H; do not assume it equals the adapter proof anchor
   if the head advanced. Record both honestly. Never silently replace a hash.
2. **Reference/rebuild:** arrange a separately authorized reference publication
   exactly at that H/hash; a newer publication cannot be filtered into a historical
   SQL reference, and API cache does not recreate it. Reference read-only; independent
   target different/empty, migrations001–005. Require H<=head−2 before/after,
   historical EIP-1898 canonical reads, target raw checkpoint/publication=H/hash
   and no rows after H. Retain rebuild report, two normalized exports, compare
   equal/0mismatches and both chain cross-checks. No DB operations are authorized here.
3. **Serving/API:** TV2 five-role registration is a separate gate even for a BE06
   target. Retain sanitized raw health/summary/proposals/votes/transfers responses,
   context chain/name/H/hash/timestamp/revision and SQL raw/projection/header
   readback. Pin subsequent reads to H/hash; preserve cursor/revision/TTL semantics.
   Reorg409 and not-ready/recovery503 remain fail-closed. Keep real ancillary decode
   warnings; HTTP200/degraded does not prove full decode or current RPC availability.
4. **Frontend:** bind actual delivered runtime-config.js bytes/digest and browser
   origin/API/RPC to the same five-contract manifest and deployment_name. Require
   VITE_DATA_SOURCE=live, VITE_CHAIN_ID="11155111", API base, deployment_name,
   public credential-free RPC and all five address fields for full wallet readiness.
   Read-only API mode alone does not prove wallet readiness. Containers load
   `globalThis.__DAO_PUBLIC_CONFIG__` before the module, not fixture fallback.
   Browser summary must match all five addresses; UI details/history and raw API
   captures must agree on H/hash/revision. Capture the actual browser-loaded config,
   not only a host file. Do not use tip-only frontend bytecode/link checks instead
   of source/role/history audit or UI transaction success instead of canonicalK2.
5. **Actual demo remains separate:** bootstrap H cannot contain future demo events.
   A later separately authorized actual deployment demo requires a new final-H
   packet: Executed A+B700For,1000BUD paid/Treasury9000; Defeated D100For/no payout;
   real60/300/120-second chain delays and request/proposal/operation/receipt links.
   Seven planned demo rows are not a production DEMO executor or coverage of all
   core requirements (including insufficient funds→top-up→same-operation retry).
   No What-if, release extension or new campaign is authorized by this preparation.
6. **Release:** selected appRelease SHA, genuine CI run/three image digests,
   migrationSet and runtime bindings remain separate unknowns. Preserve applicability
   to appDev/helper/D; image publication or helper technical approval is not
   deployment/backend/frontend/release acceptance.

Sources: [confirmed+tip audit](../../../scripts/governance_sepolia.mjs#L81-L104),
[role-audit CLI gate](../../../scripts/check_roles_sepolia.mjs#L9-L16),
[BE06 same-H](../../../indexer/be06/rebuild.ts#L275-L349),
[reference constraints](../../be06.md#L70-L108),
[frontend scope/address checks](../../../frontend/src/data/api.ts#L51-L102),
[summary five-address check](../../../frontend/src/data/api.ts#L239-L257),
[runtime fields](../../../frontend/src/chain/config.ts#L3-L48),
[delivered runtime script](../../../scripts/cd/container-frontend.mjs#L6-L27),
[release separation](../../cicd.md#L14-L39).

## 6. Verification status

Preparation is grounded in the source paths/line ranges above (helper snapshot
b90853f3abdcd925846c36ef93dfb14b3f1a353d and immutable D), existing documentation
and the pinned public independent report. **No tests, build, RPC, database query,
operational command or synthetic execution ran for these two files.** Parent
verification should parse the requirements JSON, check candidate/provenance
references and source mappings, and include both files in its evidence checksum
inventory. Actual chain/registration/same-H/UI/release gates are deliberately
unobserved, not PASS.
