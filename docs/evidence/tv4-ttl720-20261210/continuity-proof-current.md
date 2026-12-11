# SC10 NEWcase — current retained-continuity proof

**Disposition: `UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN`; confirmed prefix remains `null`, not `0`. No new admissible complete historical no-attempt/no-offline-sign disposition was found in the public records reviewed below.** Incoming receipt gap stays **CLOSED at its recorded observation**; no receipt/RPC calls were made for this investigation. Real KDF/loader measurements remain accepted and were not repeated. This report grants no recovery, activation, authority, signing, sending or funding permission.

## 1. Exact current metadata observation

At **2026-12-11T05:27:17.553Z**, a standalone Node `fs/promises.lstat` observation returned **ENOENT for each exact path** below. It did not import an engine/signer, open retained file contents, list alternate stores, or create anything:

```text
/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts
/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts/c8d0b7ff178b9bf223c98981c5bf7f0399d53911c0459c487fd7f591261c6ccd.attempt.json
/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts/37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.actor-attempt.json
/home/ptdung/.local/state/dao-budget-simulator/sc10-case-attempts/37d5f0544c8fa96b6efd876aa9bbd69ae2872e317241ade95f0a562411c6f122.funding-continuation
/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-human-runs
/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z/funding-222-approved-installation.json
```

These observations agree with [state-clearance.md §2](state-clearance.md#2-retained-continuity-absent-metadata-is-not-a-clean-first-use-proof), but establish only current absence. No current real-store `readHistory`/reconcile was run. There was no claim/journal/attempt/seal object at these paths to validate. No private metadata was read, including the previously authorized four records; no keystore/config/backup/raw signed payload was opened.

## 2. What the existing reader can and cannot prove

Reviewed source root: `/home/ptdung/solidity-projects/dao-sc10-timing`.

- `scripts/sc10_case_journal.mjs:224–228,272–295,486–490`: fixed actor key is SHA256 of `11155111\n<lowercase deployer>\nFUNDING`; case fence is SHA256 of `<caseId>\nFUNDING`. Production store cannot select another ledger through output/campaign names. Absent ledger returns `[]`; absent campaign requires absent case/actor fences, then returns `[]`. This detects present conflicting fences, **not previously removed state**.
- Same file `:296–348`: existing history must retain campaign/fence binding, original directory/file inode identities and hashes, contiguous ordinals/ranges, claim/journal/attempt/seal evidence; unknown/unsigned tails cannot become predecessors for another segment.
- `scripts/sc10_case_execution.mjs:997–1044,1054–1117`: retained funding history is bound to context/authority, original authority bytes/hash, records and proof; unsigned/unknown/pending/non-K2 tails HOLD. Empty local history can compute a locally reviewable prefix after chain/actor checks; it does not establish the completeness of absent historical records. No empty-history result is substituted for owner continuity evidence here.

The actual historical public observation at `/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000/funding-readonly-decision-1796737001490.json` identifies this exact NEWcase/campaign/keys, records `readHistory.retainedEntries=0`, stable metadata and **UNKNOWN/HOLD, prefix=null** at 2026-12-08T13:36:41.489Z. Its sibling `funding-operational-decision-20261208T1336Z.json:15–29` explicitly requires intended ledger/run continuity including removed/restored/alternate state. Neither is a first-use attestation.

## 3. OLDcase versus NEWcase: exact provenance, not interpretation

Public root `P=/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z`:

| Evidence | What it actually establishes / limit |
|---|---|
| `P/case-status.json:3–13,22–28` | NEWcase `sc10-new-20261205t083534z`, map `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`; historical map `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d`, disjointness PASS; offline compatibility/not-authorized snapshot. Its pending custody flag is historical, not a revocation of the later owner confirmation. |
| Archived session `01a23975-281e-74d0-bda3-20a2869d8dfc`, turns42–43 (December5) | Owner reported `NEW_WALLET_PREPARATION_EXIT=0` and `NEW_PUBLIC_MAP_PUBLISHED_OFFLINE_NOT_FUNDED_NOT_AUTHORIZED`, then explicitly affirmed custody/exclusive use of the nine NEW wallets, a single funding/deployment process and no outside-plan transactions. This is meaningful creation-time provenance, not a complete later historical no-attempt/no-offline-sign attestation. Turn43 itself forbids treating absent journals/nonce0 as no-sign proof. |
| `P/preparation-20261205T085600Z/owner-public-scope.json:7–18` | Retains those HUMAN_REPORTED NEWcase confirmations; historical case separately `NOT_ELIGIBLE_HOLD_ORIGINAL_ARTIFACTS_GUARD_CAP_UNCHANGED_UNKNOWN_EXPOSURE_NOT_CREDIT`. NEW custody and OLD unknown exposure are explicitly distinct. |
| `P/preparation-20261205T085600Z/exploratory-run-dispositions.json` | Four identified LOCAL simulation runs; not real-wallet campaign-signing history. No raw run/payload was opened. |
| `P/operational-decisions-20261205T174920Z/DECISIONS.vi.md:33–35,53,82` and `acceptance-sync.json:34–39` | Historical owner exposure remains unknown and cannot be credited/reset; NEW operational grants were pending/not granted at those observations. Absence of permission is not proof no unauthorized attempt occurred. |
| [post-kdf-operational-disposition.vi.md:18–20,66–68](post-kdf-operational-disposition.vi.md) | Known diagnostic attempts and successful unlock-only measurement are scoped no-sign observations, not a complete history. Public nonce0/code/balance snapshots do not exclude offline signatures or removed records. |

**The later owner `history=unknown` question was explicitly about NEWcase, not merely OLDcase.** Archived session `01a25da8-6e5b-7476-9e8a-c063d34d346a`, `ask` call at **2026-12-10T03:38:38.851Z**, asks verbatim:

> Bạn biết gì về mọi attempt/signature trước đây của case sc10-new-20261205t083534z và deployer tương ứng?

It offered (a) unknown/HOLD, (b) no prior funding/bootstrap sign/broadcast and no deleted/moved/restored/alternate ledger/run/attempt, or (c) prior/alternate identity exists. Returned answer at **2026-12-10T04:10:00.093Z**:

```json
{"history":"unknown","quiescence":"owner_confirms_exclusive_no_other_writer"}
```

The selected quiescence label also said no other person/launcher/process currently uses these wallets/tools and **“không có offline signed transaction chưa khai báo.”** Preserve that owner assertion as stated; do not claim it was absent. It still does not change the separately selected UNKNOWN response about complete prior/removed/restored/alternate history. [owner-continuity-disposition.json:3–11](owner-continuity-disposition.json) records that split. Whether the owner mentally meant only OLDcase when choosing UNKNOWN is **not established**; public evidence does not permit silently reinterpreting the answer. NEWcase deployer is `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`; historical deployer is `0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569` ([identity disposition](identity-and-operational-disposition.vi.md#root-cause-và-giới-hạn-bằng-chứng)).

## 4. Minimum owner/custodian questions — not sent in this investigation

These request knowledge/public provenance, not another wallet unlock, backup check, RPC run or execution grant:

1. **Case scope:** Did the December10 `history=unknown` answer concern this exact NEWcase/map/deployer, only OLDcase, or both? If it was mistaken, explicitly correct its scope; do not overwrite the original answer.
2. **NEWcase signing/attempt history from creation through now:** Apart from the already documented public simulations and isolated no-sign diagnostics, was any real-wallet funding/bootstrap operation attempted, any transaction signature produced (including offline/never submitted), or any transaction broadcast using these NEW actors? Answer **no / yes / unknown** separately as needed; identify known public run/transaction hashes or stage/failure records and any other custodian/time interval, without secrets or serialized signed payloads. Existing exclusive-use/no-undeclared-offline-sign assertions remain accepted within their stated scope.
3. **NEWcase record continuity:** Was any intended fixed ledger/fence/claim/journal/attempt/seal or public HUMAN-run history ever deleted, moved, restored from snapshot/backup, replaced, or kept under another path/host/tool? Answer **no / yes / unknown**; if yes, identify only already-public evidence paths and the custodian of originals, without opening private stores/backups. State any period the owner cannot account for.

**UNKNOWN is a valid, safe answer, not a request to remember or attest beyond knowledge.** Current absence and nonce0 do not fill those gaps. Do not repeat custody/backup/KDF requests. If the answer remains unknown or prior state is identified, retain HOLD and ask TV1/TV2 to specify admissible preservation/recovery evidence and a separately authorized read-only inspection route. No waiver, ledger adoption/reset, automatic recovery, new campaign, resign or resend follows.

A complete truthful NEWcase clarification with admissible supporting records can be reviewed as continuity evidence; it is not automatically forensic proof, state admission, installation approval or a spending grant. Fresh chain/admission and whole-session/quiescence gates still apply at any later separately authorized operation. No additional private read is justified merely by this investigation.

## Source identities and boundaries

Fresh SHA256 observations:

| Source | SHA256 |
|---|---|
| `scripts/sc10_case_journal.mjs` | `bbef347e1089e72ac08890453e3b4f03bdb2806630862d6801c167b51af82aad` |
| `scripts/sc10_case_execution.mjs` | `c5dce3a10d56d73ecd22595508b4945e48d41347c7e8824ff15936748854cc90` |
| `owner-continuity-disposition.json` | `4c0d80666769d7d1fa782f01f7cf0dbbdcfd7ab9df37b424c67732a0aa3b8984` |
| `P/case-status.json` | `fcd2db71eb51b131110ce1460a091c32345621be4614529d682748e8dd360a76` |
| `P/preparation-20261205T085600Z/owner-public-scope.json` | `40274add8f363e90c6a457fc2c24b47e7dd970a42c9175ce464f58735609970b` |
| Historical December8 readonly decision | `8172fa70060e846bc259a4795d577ddf8f8f0676e4ba23ea12f16d6376fc890f` |
| Historical December8 operational decision | `86b4dc5c87c608a299aef33b46f236be24c576fd0c30633645a703f3cf5adeea` |

Only public source/records, scoped archived public owner statements and the six fixed-path metadata observations were inspected. LSP lookup was attempted; no `.mjs` language server was available, so source was inspected directly. No tests/builds/linters/benchmarks, new unlock, RPC/receipt calls, Git/GitHub mutation, operator request, retained-state change, authority creation or activation occurred. Only this new evidence file was written.
