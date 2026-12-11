# Sepolia application cutover — prepared procedure, NOT EXECUTED

11 December 2026. Existing [Sepolia deployment preparation](../../sepolia-deployment.md) governs contract deployment/signing; this separate application/data cutover procedure does not replace it. No existing dedicated Sepolia application-cutover runbook was found in the documented deployment/indexer/operations paths. All steps below are future, separately authorized operations; the current grant is read-only. No live wallet, unlock, password, signing, broadcast, funding, authority change, deployment, activation, CD, DNS, main promotion, ledger reset or actor change is authorized here.

## 1. Required input packet — missing means HOLD

The current [Phase I audit](phase-i-infrastructure.md) proves only fixture frontend, stale Anvil API and preserved narrow containment. No audited actual Sepolia deployment manifest was supplied/verified in this phase. Do not fill this gap with Anvil addresses, sample JSON or invented deployment blocks.

Require one public, immutable, hashed actual manifest and accepted handoff:

- Sepolia chainId11155111; verify RPC chain and genesis against the reviewed deployment implementation. Use approved PublicNode endpoint https://ethereum-sepolia-rpc.publicnode.com, K=2; no latest-state fallback for historical proof.
- Deployment contract source **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**, compiler Solc0.8.37/Osaka/optimizer200, Foundry1.8.5, pinned recursive dependencies/lockfiles. Toolkit/app/CD HEADs are separate identities, not replacements for this contract pin.
- Exactly five actual roles GOV, BUD, Treasury, Timelock, Governor; each actual address, creation transaction/block/hash, canonical K2 receipt, constructor/linkage/configuration and compiler ABI/runtime hashes. Obtain all five full ABIs from that source's compiler artifacts; ITreasury interface alone is insufficient. Verify Governor.token/treasury/timelock, Treasury.budgetToken, GOV clock and governance settings, plus accepted final authority/bootstrap history from the deployment audit. No new authority mutations in application cutover.
- A unique public deployment name, actual API/indexer release SHA/run/artifact/digest and provenance, selected runtime config digest, five-role ABI/version mapping, scan boundaries, reference H/hash and owner acceptance. Do not default SQL deployment ID to1.
- Actual deployment status and required Executed/Defeated evidence come from the separately authorized real-time campaign. Synthetic/fork/local receipts do not satisfy that requirement. A partial/ambiguous campaign or UNKNOWN state remains HOLD; this runbook does not resume, resend or reset it.

For each role, confirm ABI version is accepted by the selected decoder; do not copy old example version strings when they disagree with the compiler/handoff. [SC06](../../sc06-handoff.md), [BE06](../../be06.md) and [deployment checklist](../../sepolia-deployment.md) define these contracts.

## 2. Preservation, isolation and resource gate

Before any approved preparation write, record exact current image/container identities, systemd states, release/runtime digests, API scope/H/hash/revision, PostgreSQL volume identity and schema metadata. Retain the [original containment snapshot](original-containment-snapshot.json), old database/configs and existing frontend release; never restore old Anvil writer/CD restart policies automatically. Original mutation exits are absent, not measured0.

Use a **new separate PostgreSQL database with its own public schema and database role**, not the existing Anvil database or volume contents. Current operational migration tracking explicitly uses public.dao_schema_migrations; a different schema/search_path inside the old database is not a demonstrated equivalent isolation boundary. Record actual DB identity privately and public scope/role/schema fingerprints in evidence; never publish connection strings/passwords/cursor secrets/dumps. Provisioning, migrations, backups/restore tests and container startup need separate explicit approval. The existing volume is preserved; no DROP/TRUNCATE/reinitialize or restore-over-live.

Host sample is only ~1.56GB available RAM, ~8.35GB swap used and ~7.0GB root free with visible I/O pressure. Do not assume Nova flavor/accounting or guest free memory is host headroom. An operator must approve measured headroom for candidate PG/indexer/API plus the retained system and bounded replay. Prefer CI-built pinned images and a separately provisioned isolated receiver if current host budget is insufficient; no local build or simultaneous full-stack/rebuild experiment to discover the limit. Obtain a private verified backup/checksum and independently tested isolated restore plan before persistent changes; a metadata-only audit does not prove restoreability.

## 3. Schema and release fingerprints

Use the exact reviewed **application release** migration set, not the contract e17 pin's older database files. [Local reference fingerprints](migration-fingerprints.json) cover current operations files001–005 only; releaseMigrationSet is `610bfb5f26eee799dcc81347c4da84fc02515b6a9800880688511982e445a8d3`, computed as SHA256 of sorted `basename:checksum\n` lines per deploy/common.mjs. It is a reference, not a verified candidate-image or installed-schema assertion. The separate relative-path sha256sum-list digest in that JSON is evidence packaging, **not** the application's migrationSet.

Candidate image migrationSet must exactly match its signed-off release manifest and approved file checksums. Record the **actual schemaFingerprint separately** and match public.dao_schema_migrations tracked checksums/fingerprint; this fingerprint is not interchangeable with migrationSet. Do not run tests against the retained database, rewrite migration checksums, or bypass tracked-schema drift.

Two supported paths must not be accidentally mixed:

1. Operational new database: reviewed deploy/migrate.mjs requires explicit --approve, a nonempty private --backup and matching --backup-sha256, and release --manifest; migrate001–005 with tracking, then verified deployment registration and one worker.
2. BE06 rebuild target: BE06 requires an empty target, applies its own001–005 and registers from the actual verified manifest. Do **not** pre-migrate/register this target. If later selected for operational serving and it lacks migration tracking, deploy/migrate.mjs's existing-database adoption requires a separately reviewed actual schema fingerprint, --baseline naming the exact last applied migration, verified backup and explicit approval. No fabricated tracking rows or use of baseline to hide schema drift.

## 4. Real manifest → registration → bounded ingestion

Under separate database/startup authority, use the selected release's reviewed BE06 manifest normalization/rebuild path, not example.metadata.sql. Record the manifest hash, actual five-role deployment_contracts rows, chain11155111/public name, source/ABI versions, K2, governance configuration and returned internal deployment ID. All five serving roles must be present and chain-verified. API deploymentId is deployment_name; indexer deploymentId is the returned numeric SQL key.

The raw worker currently scans four roles Governor/Timelock/Treasury/BUD; GOV is additionally registered and verified for serving/linkage/clock. Set raw deployment_block to the earliest of these **four** raw deployment blocks, per operational preflight; preserve GOV's distinct earlier deployment block in its role/manifest. Do not use an earlier GOV block as a fake raw prefix or start later than initial Treasury-funding logs. Retain the manifest's genuine scan boundaries and all role-specific creation blocks.

Verify read-only RPC supports historical logs, getCode at creation and H, EIP-1898 requireCanonical eth_call, and K2 canonical hash rereads. Fail closed on chain/address/runtime/ABI/clock mismatch; never fallback to latest or seed fake balances/metadata/events.

After candidate configuration/schema acceptance, start only the **new separately identified Sepolia** indexer under separate authority, with exactly one writer, confirmations2, reviewed reorgWindow/polling and public RPC. No old Anvil/indexer start, generic compose-up, CD guard bypass or RPC proxy restart. Start API only when its separate startup gate passes. Existing deployment scripts may have Anvil dependencies; do not reuse them blindly for Sepolia.

## 5. Same-H backend, rebuild and recovery acceptance

Choose a concrete canonical H no higher than head−2 and record hash, timestamp, raw checkpoint, observed head/K, publication, recovery phase and snapshot revision. Verify Governor state/votes/quorum/clock, operation ETA/lifecycle and BUD Treasury balance at that exact canonical hash. Decode unknown business/malformed logs block publication; accepted ancillary events remain visibly classified, not relabelled to make health green.

Use [BE06 command sequence](../../be06.md#cấu-hình-và-chạy): rebuild into an empty separate target, export reference and target at the **same H/hash/scope**, then compare. Preserve fresh report paths, command exits and normalized exports; require compare equal/0 mismatches plus both chain cross-checks. Reference must already have a publication exactly at H; do not filter latest tables into fake history. A failed/partial target is retained for diagnosis; retry uses a newly approved empty target, never resets the retained DB.

Recovery follows [BE07](../../be07.md): initial unverified gate; canonical startup/idle/batch checks; recovering/replaying closes data serving; revision invalidates old cursors; only validated raw+projection+publication at the same H/hash atomically opens ready. Evidence for RPC-loss/recovery/restart/reorg comes from deterministic **isolated** accepted tests and a scoped operational recovery plan, not forced production reorg/reset. Missing ancestor → rebuild_required → separately approved new DB rebuild; never automatic destructive repair. API-only restart acceptance, if authorized, must not restart worker/PostgreSQL.

At the same pinned H/hash, exercise health, summary, proposals, actual proposal detail/votes and treasury transfers using actual IDs; no synthetic address/proposal placeholders. Preserve decimal-string amounts/IDs and requestId/proposalId/operationId distinctions. Follow [API snapshot parameters](../../api.md): requests that support pinning carry both asOfBlock and asOfBlockHash; pagination retains its cursor/revision. Verify scopes match, fresh canonical check, K2, CORS exact approved origins, HTTPS default verification, no-store and correct degraded/not-ready/409 behavior. HTTP200, Docker healthy or zero lagBlocks alone is not freshness/readiness.

## 6. Frontend staging guards — before any activation

Only after the backend candidate passes, prepare a separately reviewed frontend release/runtime with VITE_DATA_SOURCE=live, VITE_CHAIN_ID=11155111, actual public deployment name and all actual manifest contract addresses; HTTPS API base has no trailing /api. Bind artifact/source/run/digest and runtime configuration hash; no backend secret or credentialed URL in VITE/runtime. Keep current fixture preview visibly labelled and untouched until separate activation authority.

Read-only acceptance must verify actual browser Network calls the approved API/scope and same H/hash/revision, errors never silently fall back to fixtures, wrong chain/account or missing deployment disables transaction actions, wallet disconnected/fixture/stale/recovering paths remain guarded, decimal precision and raw description bytes/three IDs are preserved. Inspect deep links, mobile layouts, console, loading/error/retry and 409 refresh handling. Static config inspection is not browser or human visual acceptance. No wallet interaction, signing or transaction is implied by these checks; any future transaction acceptance requires its own authorized campaign.

## 7. Explicit cutover gate and rollback

**Current disposition: HOLD / NOT EXECUTED.** Before a future cutover, owner must approve the exact accepted manifest, DB/schema/migrationSet, backend+frontend release identities, resource budget, tested recovery packet, current review/CI gates and a timed rollback window. Backend trusted-workflow acceptance, downloader/installation, runtime activation, timer enrollment, DNS and main promotion are distinct decisions. Approval of source or this procedure grants none of them.

For any later authorized endpoint/DNS change, first export actual existing record IDs/values/configured TTL/proxy state and frontend configuration through authorized control-plane access. Public recursive answers are insufficient rollback metadata. Preserve the current Netlify apex/www route. Do not point public DNS at RFC1918 VM addresses or alter credentials/tunnel routes without explicit scope. Current named API works, but quick tunnel has zero connections and Tunnel not found; **do not promise quick-tunnel rollback** without new proven HTTPS/origin acceptance.

After explicitly approved activation, re-read served source/artifact/runtime hashes, TLS/CORS/cache/deep links, browser scope/same-H freshness and resource pressure. Any identity/scope/hash/schema/recovery/freshness/guard mismatch → HOLD and execute only the pre-approved rollback, not a workflow repin or old writer restart. Roll back frontend release/runtime/API routing to the exact saved compatible version; preserve newly indexed Sepolia DB/history and prior DB independently. Do not silently serve Anvil under a Sepolia label. If the old route is not accepted/live, use an honest unavailable/read-only state rather than fake data.

A database pointer rollback requires verified schema/release compatibility and a separately approved plan; no old backup restore over a newer DB, no snapshot-revision reuse, ledger reset or deleting evidence. Restore DNS only to exact authorized exported record metadata and verify HTTPS after propagation. Original containment enablement/restart metadata is restored only under a separate explicit rollback approval, never automatically. Record actual commands/times/exits/hashes and operator acceptance; preserve NO_GO/UNKNOWN whenever proof or authority is missing.
