# SC10 new-case adapter candidate

Review candidate only. No HUMAN transaction commands are supplied here. Profile creation/validation is not spending authority; funding completion does not authorize bootstrap. Deployment preparation remains `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; the ten reviewed deployment modules, operating checkout and historical guard/authority/budget remain unchanged.

## Option C — fresh simulation, not a live executor

Use Node 24.15.0, Anvil 1.8.5, the locked dependencies and an absolute
`SC10_CASE_SOURCE_ROOT` pointing at the clean, built e17 checkout with pinned
submodules. `SC10_CASE_ANVIL` points at the pinned binary. Synthetic modes use
public address arithmetic, not wallets, and do not publish profile inputs:

```bash
SC10_OPTION_C_LOCAL=1 node tests/helpers/sc10-fork-basis.mjs --offline
# Separately permitted upstream reads only; do not combine the two flags.
SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1 node tests/helpers/sc10-fork-basis.mjs --fork-synthetic
```

Only after review, prospective case approval and permission to disclose the
**public** map and simulated calldata to PublicNode: replace `--fork-synthetic`
with `--fork-public-map --case-id "$CASE_ID" --accounts "$PUBLIC_MAP" --approve-accounts-sha256 "$MAP_SHA256"`.
Use the witnessed fresh case ID and independently checked digest. No signer,
secret or real funding is needed. Historical maps, CREATE overlap, pending
nonce, code or nonzero balances are refused. No adoption of a held case.

The owned child simulates six prefunds, calls e17 `deploySepolia` in fork mode
and exercises TC01/TC02 using the profile's deterministic request IDs, not
the UI's random IDs. The first pass sizes each recipient's gas plus reserve;
the second replays exact values from the original snapshot. Only the child
uses impersonation, temporary balances, mining and clock changes. In fork
mode the upstream estimates and padded calls use projected state and block
overrides, not actual pending transactions. No fallback to local estimates on
provider failure. The upstream JSONL contains public inputs; keep it private.

On success review `basis-report.json`, `artifact-provenance.json` and
`simulation-manifest.json` in the new evidence directory before using the
existing `profile` command. Preserve the directory outside temporary storage.
Reject interrupted/partial runs. Independently review digests, gas bounds and
source; neither these files nor the local receipts are live BE06 inputs,
authorization, proof of timing or evidence of available ETH. TIMING_NO_GO,
D4 HOLD and all existing approval requirements still apply.

## Historical case and bindings

Case: `sc10-new-20261205t083534z`, owner dung0611, Sepolia11155111/PublicNode. Raw accounts SHA256 `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`.

`docs/evidence/sc10-new-case-adapter-20261205/` contains exact copies of the public new-case basis, artifact provenance and SIMULATION manifest wrapper, plus the generated review-only `case-profile.json`. These raw historical simulation files are unchanged. The generated manifest template removes all local receipts, transaction hashes and deployment blocks; no completed Sepolia manifest is manufactured. The five predicted CREATE addresses remain conditional.

The generic profile binds case/map/source, raw simulation/provenance/manifest digests, compiler/locks/ABI/bytecode hashes, all30operations and per-sender nonces, estimates/20%gas limits, six native values, reserve and cumulative caps. Constructor bytecode prefixes/arguments, all17bootstrap calls, and all7demo calldata/IDs are validated, not trusted from a checksum alone. Known historical actors and CREATE destinations are excluded. The adapter does not substitute a few constants into the legacy profile.

N1 planning values at cap500000000wei/gas:

|Item|Wei|
|---|---:|
|Padded gas cost,30transactions|38640127500000000|
|Additional proposed5%reserve|1932006375000000|
|Total capital allocation|40572133875000000|
|Six prefund principal|2140903800000000|
|Six prefund maximum gas fees|746610000000000|
|Funding gross outflow cap|2887513800000000|
|Deployer reserve after funding|37684620075000000|
|Planning ceiling|50000000000000000|

Prefund principals redistribute recipient gas allocations; do not add downstream gas again. The5%reserve proposal is distinct from20%gas padding and needs owner/TV2 numerical acceptance. The independent faucet/source, available real capital and acquisition fees remain unproved;0.05ETH is only a planning ceiling. Historical UNKNOWN exposure is not zero or credit.

## Code/entrypoints

- `scripts/sc10_case_profile.mjs`: immutable strict public-byte intake and source-plan validation.
- `scripts/sc10_case_execution.mjs`: stage-specific execution, readonly reconciliation, attempt inspection and planning-only suffix proofs.
- `scripts/sc10_case_journal.mjs`: exclusive durable case/stage AND chain/deployer/stage fences; alternate case/profile/output names cannot reset the same actor-stage attempt.
- `scripts/sc10_case_bootstrap.mjs`: arbitrary-prefix canonical receipt/nonce/CREATE/runtime/internal-linkage/role-history/delegation/seed proof, using original e17 audits at bootstrap/final boundaries.
- `scripts/sc10_case_signers.mjs`: future HUMAN-only secret callback; FUNDING loads only deployer, BOOTSTRAP exactly six bootstrap wallets in one trusted process. Caller is not a bootstrap signer. Anonymous password FD3 only, no argv/env/password files, bounded crypto/KDF and canonical owned Linux0700/0600 inputs. JS secret erasure and trusted same-UID/host assumptions remain.
- `scripts/sc10_case_cli.mjs`: `profile`, `validate`, `execute`, `reconcile`, `inspect-attempt`, `propose-suffix`, `export-journal`. `--help` has no RPC/private side effects. Public commands cannot unlock/sign/send; execution cannot choose a custom attempt ledger or transport.

The production attempt root is fixed from the OS account's home, not caller HOME: `.local/state/dao-budget-simulator/sc10-case-attempts`. Canonical ancestors, symlink/inode aliases, existing outputs and permissions are checked before mkdir/ledger writes. Synthetic test injection uses separate disposable directories and is not a CLI option. This is a bounded trusted-host/code guarantee, not protection from a malicious same-UID process replacing the executable or filesystem.

## Future authority and execution sequence

No actual-case300s packet/authority is generated by this candidate. After peer review and a new exact helper HEAD:

1. Independently refresh read-only chain/genesis, canonical H/hash, code, balances/nonces, fee/baseFee and applicable gas/admission checks; bind approvals to raw profile/map/helper bytes.
2. A separate public authority must name stage, case/profile/map/source/helper hashes, unique session, numerical caps, fresh canonical anchor and created/expires times at most300s apart. Owner custody/backup/exclusive-use statements are already recorded; they do not themselves grant spending. BOOTSTRAP additionally requires its own authority, six-signer trust acceptance and raw completed funding-journal digest.
3. Exclusively reserve/populate the durable attempt BEFORE RPC/private capability, then pass public gates; reserve/populate/fsync a NEW execution journal BEFORE loading signer material. After the awaited `LOADING_SIGNER` attempt write, rerun the full public gate and synchronously check expiry immediately before loading. Public failure evidence uses monotonic attempted-capability flags, not absent-journal inference.
4. Persist unsigned intent before signing. After a returned signature, validate exact identity and persist its hash before any post-sign gates/broadcast. Freeze gas/price/nonce/value/data. Recheck state/gas/fee/expiry after asynchronous boundaries; call send exactly once. No replacement/resend/retry.
5. FUNDING uses max(quote,ceil(pendingBaseFee×9/8)) below0.5gwei. BOOTSTRAP preserves e17 quote/cap semantics and adds fail-stop admission if the sampled quote is below pending baseFee; it does not silently apply the native12.5%policy to deployment. Neither formula guarantees inclusion.
6. K2 means canonical membership plus two descendants, not consensus finality. A complete readonly reconciliation never chooses a new prospective gas price. After all six funding transactions were dispatched under valid authority, full canonical K2 reconciliation may persist the existing factual `FUNDED_K2` status even after expiry, without any further signing or submission. Whole-stage BOOTSTRAP retains its terminal expiry check. Funding and bootstrap have independent budgets/authorities; `FUNDED_K2` alone is never permission: bootstrap still needs fresh exact authority and a fresh complete readonly funding proof, rejecting partial/pending/unknown identities, missing or mismatched identity, insufficient K2, reorgs and changed receipts. Demo remains a separately approved future campaign, not executable through these two stage commands.

## Failure/reconciliation decision table

|Observation|Disposition|Permitted next action|
|---|---|---|
|Bound durable attempt, no execution journal, all private/journal/sign/send flags false|PRE_JOURNAL_REVIEWABLE_NOT_AUTHORIZED|Review exact attempt/source/authority and trusted-host observations; retain both fences. No reset or new spending authority|
|Missing/legacy/ambiguous attempt or any private/sign capability|HOLD|Preserve evidence; no conclusion from nonce0 or missing journal|
|Unconfirmed intent without a returned signed hash|Signing identity unknown/HOLD|Absence of a hash or provider-local pending is not proof no signature exists; no suffix proposal|
|Known signed hash, RPC has neither transaction nor receipt|SIGNED_SUBMISSION_UNKNOWN_HOLD|Preserve identity, read-only reobserve; no resend|
|Pending|PENDING_HOLD|Observe only, no nonce replacement or continuation|
|Included but notK2|INCLUDED_NOT_K2_HOLD|Wait/reobserve canonical membership; no continuation|
|Reorg, gaps, receipt/identity/balance/code/role drift|BLOCKED|Preserve prior evidence, explicit human/reviewer reconciliation|
|Clean exact canonical confirmed prefix with no unconfirmed intent|PARTIAL_REVIEWABLE_NOT_AUTHORIZED|Generate hash-linked remaining-plan proposal only; cannot execute or grant authority|
|All planned receipts canonicalK2|COMPLETE_K2|Record completion only; funding does not authorize bootstrap|

A suffix proposal is not consumable as an execution authority. Attempt fences remain, including after expiry/preflight failure; this candidate never automatically resumes a suffix or starts another deployment. A future continuation requires an explicit separately reviewed owner decision and bounded authority/linkage, not deleting/renaming locks or replaying a fresh full deployment. Pinned e17 itself has no recovery command: all new recovery observations are provided by this adapter.

For partial bootstrap, every prefix0–17 proves expected actor nonces, exact CREATE identities, source/runtime/linkage and full role/history/token state. Before the first irreversible renounce, the original bootstrap audit must be anchoredK2 strictly before renounce; after both renounces, original final-role audits apply. Source current settings and historical checkpoint semantics are checked independently: a timepoint before Governor construction legitimately has no quorum-numerator checkpoint, while later quorum must match initialized20/100. This is not a permissive zero fallback.

## Verification scope

Focused fixture files cover strict raw-byte/duplicate-key/canonical quantity boundaries, constructor/role/budget substitution, FD3-only synthetic wallets, persistence and signing/submission/expiry/gas/fee/reorg faults, immutable snapshots, aliases/overwrites and all bootstrap prefixes. Operational E2E uses nine public deterministic FAKE keys, an OS-owned loopback Anvil fork, real local signed transactions and original source audits. It does not use N1 keys or turn synthetic authority into real authority. Mutation firewall permits remote reads only and checks PID/executable/listener/instance/fork metadata before every local mutation.

CI has separate push exact-head and PR synthetic-merge events; logs record both associated HEAD and actual checkout. No local PASS is relabeled GitHub CI, actual Sepolia deployment, human visual acceptance or group release decision.

Still required before HUMAN transactions: scoped TV1/TV2 review of this new delta, owner acceptance of new numerical reserves/budget and six-signer boundary, independent faucet/funds evidence, any specific continuation decision, and exact fresh authority. No backup/wallet recreation is requested.

## Timing decision that still blocks HUMAN bootstrap

The candidate preserves the300s authority bound; it does not silently extend it. Seventeen sequentialK2 waits need at least408s at12s/block even when all inclusion waits are ignored (normally longer). Therefore the local accelerated E2E cannot establish that a single real17-step bootstrap fits300s. A real whole-stage run may expire partially and MUST NOT be attempted as if this were solved.

Before HUMAN bootstrap, owner/TV1/TV2 must choose a separately reviewed authority schedule: bounded explicitly approved bootstrap prefixes with reviewed continuation linkage, or an independently justified bootstrap-specific campaign window. Neither option is granted or automatically executed here; native fundingTTL300s, K2, old authority and historical guards are not changed. Current suffix outputs provide the exact state/nonce/CREATE/remaining-plan proof for that decision, not permission to resume.

Execution avoids repeatedly recomputing an identical bootstrap state audit only when confirmed-prefix records, latest canonical header/state and pending header/state/transactions are identical. Every gate still checks actor nonce/code/balance, fee/gas/expiry; signed-tail transaction/receipt absence is checked separately. Any head/pending-state change invalidates the cache; a change during a full audit fails closed. Readonly reconciliation never uses this execution cache. This optimization does not shorten confirmation waits or relax any assertion.
