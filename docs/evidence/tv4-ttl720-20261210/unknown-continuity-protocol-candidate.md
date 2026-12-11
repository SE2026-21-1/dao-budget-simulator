# SC10 UNKNOWN continuity — proof, recovery and disposition candidate

**Candidate for independent TV1/TV2 review; not an adopted policy or an execution clearance. Current result: `UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN`, operational confirmed prefix `null`, `canSign=false`, `canSend=false`, `canResume=false`. `TIMING_NO_GO` remains.**

This route does not ask the owner to remember anything. It does not change the case, actor, campaign, nonce, ledger, fences, caps or authority. It permits no signing, resend, replacement, nonce-burn transaction, funding, activation or deployment. All proposed additional inspections below require their own exact read-only scope; none was performed here.

## 1. Fixed subject and evidence already accepted

- NEWcase: `sc10-new-20261205t083534z`; Sepolia chain ID `11155111`; deployer `0xf5a9b7d880FF265F074377225e2Ba3457D599a63`.
- Public accounts raw SHA256: `9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac`. OLDcase/map/deployer are not this history.
- [Current continuity proof](continuity-proof-current.md) retains the exact fixed-path absence observation and December8 `readHistory()` result of zero entries. Neither proves first use.
- [OMP reconstruction](continuity-history-reconstruction.md) covers the identified repository **and `/tmp`** sessions December5–9. No affirmative real NEWcase funding/bootstrap/sign/send event was identified there; positive LOCAL send traces were identified as synthetic owned-fork activity. Missing terminals, tools, hosts, custodians, omitted sessions and offline actions are not thereby covered.
- [Scoped Codex inventory](codex-history-scoped-inventory.json) has zero matching rollout records, zero transcripts opened. That is a locator/capture limitation, not zero historical activity.
- [Latest owner disposition](owner-continuity-followup-current.json) records UNKNOWN for both NEWcase attempts and record continuity. Earlier exclusive-use/no-undeclared-offline-sign assertions remain statements within their recorded scope; they do not contradict or replace this UNKNOWN answer about complete history.
- Incoming receipt gap stays CLOSED at the retained observation. Public actor nonce/code/balance snapshots, real KDF about190ms and loader measurements remain accepted within their scopes; no repeat is proposed to solve historical completeness.

The [current operational envelope](current-operational-envelope.vi.md) remains controlling for the independent timing/installation/grant gates. Resolving one continuity classification would not resolve those gates.

## 2. Why cryptographic proof of no prior signing is unavailable here

Consider two histories for the **same unchanged EOA**, without changing current public chain state:

1. `H0`: no historical transaction signature was produced.
2. `H1`: the same key signed a valid legacy Sepolia transaction offline; the bytes remain outside all reviewed records, or records were removed. Nothing was submitted to any observed provider.

Both histories can have nonce0, empty code, identical balances, the same public map, absent local stores and exactly the reviewed OMP/Codex observations. They therefore yield identical inputs to any assessor limited to those observations. An assessor declaring no prior signature from those inputs would declare it for `H1` too. This is an information/completeness limitation, not a SHA256, signature-verification or performance problem.

A known transaction hash proves an identity commitment, not whether other signatures exist. A canonical account proof can prove an account state at a particular block, not that its key never signed offline. Provider `pending` views are not a global mempool or private-relay archive. A fresh signature or successful unlock proves present key access, not past non-use. More elapsed time, repeated nonce0 reads, absent directories, command denials, CI results or permission scopes do not distinguish `H0` from `H1`.

**SC10 authority expiry does not invalidate an already-created Ethereum legacy transaction signature.** Its on-chain transaction has no SC10 TTL field. Chain ID prevents cross-chain replay, not later submission on this chain; a currently unsuitable fee/balance is not a no-sign proof. Do not classify a missing signature as harmless merely because its historical grant expired.

Consequently, with unchanged actors, missing records and no independently established complete signing boundary, **a cryptographic no-prior-sign certificate cannot be constructed from the current evidence**. A retrospective owner attestation is neither available nor a cryptographic substitute. This candidate does not authorize accepting unexplained coverage gaps as a risk waiver.

## 3. Exact existing protocol: do not create a second admission engine

Source reviewed in `/home/ptdung/solidity-projects/dao-sc10-timing/scripts/` (working-source observations, not a new immutable installation pin):

| Existing API / check | Actual boundary relevant to this candidate |
|---|---|
| `sc10_case_journal.mjs`, `createFundingContinuationStore`, lines224–228,272–350,486–490 | Production root is fixed. Actor key is SHA256 of `11155111\n<lowercase deployer>\nFUNDING`; case fence uses SHA256 of `<caseId>\nFUNDING`. An absent root returns `[]`; absent campaign returns `[]` only with both fences absent. This cannot detect earlier deletion. |
| Same file, `continuationRead`, lines167–193; `readInternal`, lines282–348 | Original directory/file identities, secure ownership/modes, campaign/fence hashes, exact bindings, contiguous segment ordinals, claim/history hash, journal/attempt/seal hashes and identities are required. Copying identical bytes onto replacement inodes does not retain originals. Missing or unsealed evidence HOLDs. Unknown/unsigned tails cannot precede another segment. |
| Same file, lines466–472 | Store exposes `readHistory()` and **mutating** `claim()`. Read-only review must never call `claim`, reservation, persistence or `finish`. No restore/adopt/repair API exists in this route. |
| `sc10_case_execution.mjs`, `fundingInputs`/`fundingBinding`, lines862–905; `fundingAttempt`/`fundingRetainedShape`, lines991–1044 | Exact case/campaign/profile/accounts/source/helper/deployer/segment-size/stage/chain, original authority binding, capability flags, range and seal structure are validated. A user-written summary cannot replace original retained evidence. |
| Same file, `fundingCampaignProof`, lines1046–1129 | Serial history validation determines tail status. Receipt identity, signature recovery, canonical membership, receipt re-observation and K2 precede prefix admission; accounting and actor checks remain. |
| Same file, `reconcileFundingCampaign`, lines1284–1294 | Read-only result has all capabilities false. A caught failure returns `BLOCKED` with `confirmedPrefix:0`; that **is not evidence of a zero prefix**. Empty local history can also produce `PREFIX_K2_REVIEWABLE`/0 after chain/actor checks without proving historical completeness. |
| `sc10_funding_continuation_cli.mjs`, lines23–45 | `reconcile` does not load a signer or sign/send, but performs public RPC reads and writes a new public output. It is not a zero-I/O command, and is not authorized by this document. `export-funding` requires actual complete K2 retained history. |

`reconcileFundingCampaign` currently requires the store interface to contain both methods, but its reconciliation path uses `readHistory`, not `claim`. Do not bypass the production store with caller-invented history to turn forensic copies into retained originals.

The outer operational decision must keep **two independent questions**:

- **Completeness:** can the original, fixed-actor history and any missing/alternate attempts be accounted for under an explicitly accepted evidence trust boundary?
- **Local reconciliation:** what does the actual intact retained history plus current canonical chain observation establish?

A positive local answer never answers completeness. While completeness is UNKNOWN, global `confirmedPrefix=null` even if an API reports0 or identifies a locally known K2 subset. Preserve such a subset as a scoped observation, not permission to sign its suffix.

## 4. Staged route and stop conditions

These stages are a review procedure, not a new policy or a command sequence to execute now. No stage grants a capability.

### Stage A — preserve identity and build an evidence coverage table

Use only already-public records first. A proposed additional record must have a **known locator and custodian**, not a guessed private path or a broad filesystem scan. For each record retain:

- exact NEWcase/map/deployer and, when present, original campaign/profile/helper/source/stage/segment-size bindings;
- raw public-file digest and original event locator, timestamps/time basis, command mode, exit/failure and production-versus-synthetic classification;
- explicit interval and surfaces actually captured, any dropped events, missing intervals, restores/deletions, alternate stores or unavailable custodians;
- what the record proves and what it cannot exclude.

The time coverage needed for a no-prior-attempt claim starts with actual NEW-key creation/custody, not the first convenient log entry, and continues through the later reconciliation/admission boundary. December5–9 alone is insufficient. Account for December10–11 and any later interval without relabeling scoped unlock-only diagnostics as continuous telemetry.

**Stop:** an uncovered interval or uncontrolled signing path remains UNKNOWN. Do not repeat a memory question or reinterpret the owner answer. Do not create a missing HUMAN-run directory or journal as evidence.

### Stage B — choose the evidence branch, not a desired result

1. **A concrete original retained history is located:** identify its exact original fixed-root paths and provenance through public metadata. Request a separate narrowly scoped original-store read only if admissible and authorized. An alternate export/copy is forensic evidence, not an installation target or a replacement ledger. If original identities/fences cannot pass the existing reader, stop as retained-state HOLD.
2. **A concrete public signed identity is located without complete retained history:** preserve its hash and public sender/nonce/chain/transaction identity and originating locator. It disproves a blanket no-prior-sign assertion, but does not establish that identity as the only signature or make its chain transaction an admissible campaign record. Continue forensic classification only; do not synthesize a claim/journal/attempt/seal.
3. **No attempt is found and no complete signing-boundary evidence exists:** terminal `UNKNOWN_HOLD_NOT_FIRST_USE_PROVEN`. This is the current branch. Lack of an event to investigate is not an initial-prefix certificate.
4. **A previously established complete signing boundary is evidenced:** TV1/TV2 must first review its actual coverage and trust assumptions using §6. Only then could completeness be assessed; it is not established by a checklist field set to `true`. The present record supplies no such boundary.

### Stage C — existing read-only reconciliation, only for admissible original state

If separately authorized after branch1 and evidence-scope review, use the existing production `readHistory()` and `reconcileFundingCampaign` path with the **original exact bindings**. A later TTL/profile/helper candidate is not a migration mechanism for historical bindings. Do not run a mismatched current candidate and then repair records to fit it.

Use an explicit read-only RPC boundary and preserve the exact public result/error and observation context; no signer/config/wallet/raw signed payload is needed. This document does not grant that network/store access. If source/pin, paths or grant scope do not permit the existing reader, HOLD and seek the exact read-only scope, not execution authority.

| Observed condition | Existing classification / conservative interpretation | Permitted disposition |
|---|---|---|
| Root/campaign absent and `readHistory=[]` | Local absence only. Not an engine UNKNOWN-tail record and not complete historical first-use proof. | Keep outer UNKNOWN/prefixnull. |
| Bad/missing claim, fence, attempt, seal, identity, binding, hash or history gap | `FUNDING_CONTINUATION_HOLD`, `BLOCKED`, or the exact existing validation error. | Preserve evidence; no seal completion, repair, restore, adoption or signing. |
| Retained unsigned final record, even if a prior flag suggests no signing | `SIGNING_UNKNOWN_HOLD` under the current funding proof. A crash window cannot be closed by trusting an earlier checkpoint alone. | No resign or next segment. |
| Retained signed hash, both transaction and receipt absent | `SIGNED_SUBMISSION_UNKNOWN_HOLD`; includes offline/private/dropped/temporarily unobserved possibilities. | No send/re-send; preserve exact hash, HOLD. |
| Identity-verified transaction exists with null block and no receipt | `PENDING_HOLD`. | Passive separately authorized observation of that same hash only; no replacement or resend. |
| Valid canonical receipt but head is below receipt block+2 | `INCLUDED_NOT_K2_HOLD`. | No next segment; only passive observation to K2 if separately authorized. |
| All retained prefix records revalidated canonical K2, actors/accounting/anchors valid | `PREFIX_K2_REVIEWABLE`, or `COMPLETE_K2` at six funding rows. | No capability; completeness must independently pass. Only verified original partial checkpoints could explain odd starts1/3/5. |
| Receipt missing after one was retained, changed receipt/block, inconsistent signature/identity, noncanonical block membership or prefix/anchor drift | Existing `BLOCKED` with error such as `JOURNAL_RECEIPT_MISSING`, `JOURNAL_RECEIPT_DRIFT`, `RECEIPT_NOT_CANONICAL`, `RECEIPT_REOBSERVATION_DRIFT` or `PREFIX_REOBSERVATION_DRIFT`. This is a drift/reorg investigation, not a fresh prefix. | Preserve historical and new public observations; no rollback/reset/replay or receipt replacement. |

Do not rename every `BLOCKED` result “reorg”: malformed or adversarial evidence can fail the same proof boundary. Preserve the exact error; a reorg hypothesis needs public block/receipt evidence. A failed receipt/binding check cannot be bypassed by feeding a sanitized result back into the engine.

A pending/unknown signed identity may become publicly canonical without any agent submission. Observation can refine that **known identity's** state; it does not itself recover missing original seals, establish exhaustive history or authorize another transaction. A permanently dropped/never-submitted identity can remain HOLD indefinitely.

### Stage D — independent disposition, then separate operational gates

TV1/TV2 review must name one evidence-supported outcome:

- **UNKNOWN terminal HOLD:** identify the exact unresolved coverage or original-state gap; global prefix staysnull. No recurring unlock/benchmark/RPC loop is required to restate this result.
- **Known-attempt HOLD:** list original admissible records/known public identities and their reconciled or unresolved state, preserve all caps/exposure and fences. This does not clear completeness or permit resend.
- **Continuity evidence sufficient under a specified existing trust boundary:** identify every supporting record/hash and covered interval/surface, explain exclusion of alternate/offline/removed attempts, and separate that finding from cryptographic proof. If records cannot support that explanation, this outcome is unavailable; a reviewer cannot repair the gap by assuming it away.

Only the third outcome together with intact admissible protocol state can advance to separately reviewed exact installation/activation, fresh reconcile/quiescence, actor/nonces/fee/gross-outflow/reserve gates and a fresh one-segment authority. It is not an activation or funding grant. No old authority/session/deadline may be renewed or reused. The next segment must use the existing verified untouched-suffix protocol, never a replacement for any unknown signed operation.

If reviewers conclude the current protocol has no admissible recovery for the surviving evidence, the concrete disposition is **terminal HOLD under this protocol**, not an undocumented exception. Reopening requires new affirmative admissible evidence, not elapsed time or a new campaign name.

## 5. Minimal additional public records, depending on what actually exists

No new records of these types are asserted to exist. Do not manufacture retrospective telemetry. The useful minimum is a record that closes a particular uncertainty, plus its provenance/coverage; more copies of current absence do not help.

| Uncertainty | Smallest useful additional record set | What remains insufficient |
|---|---|---|
| Whether a specific launcher/session attempted execution | Sanitized original execution-event export at a known locator: timestamp, invocation mode, exact public bindings, stage/exit/failure, referenced public run/store identity and capture/drop scope. | Command text in source/docs, shell-history line without result, absence of one direct command spelling, or a self-reported no-authority scope. |
| Whether a specific real attempt signed/submitted | Original public attempt/journal/failure metadata with capability flags, record operation/nonce, transaction hash when retained, original hashes and provenance; no secret or serialized signed transaction. | Last pre-sign flag alone across an unobserved crash/deletion window; hashless UNKNOWN cannot be reconstructed by nonce0. |
| State of an identified signed transaction | Its known hash and public transaction/signature fields, receipt, canonical block membership and re-observation/K2 evidence consistent with the exact operation. Public observation is a separately scoped read. | Receipt alone, a provider's null result, one pending view or a hash not bound to the actor/operation. |
| Eligibility as retained campaign history | Original campaign descriptor, case/actor fences, contiguous original segment claim/journal/attempt/seal objects and their secure metadata/identities as consumed by `readHistory`, plus exact public bindings. | A forensic export, backup copy, matching bytes on new inodes, orphan receipt, synthesized journal or alternate fixed root. This route never restores these objects. |
| No other offline/removed/alternate attempt over the entire lifetime | Pre-existing evidence of **mandatory** signing mediation from key creation onward, complete integrity-protected externally witnessed operation/counter records and proof of no bypass/export/other signing path for every relevant custodian, with no missing interval through the admission boundary. Evidence may be public attestations/audit exports, never key material. Its trust assumptions need independent review. | OMP+Codex inventories alone, local hash chains with an unwitnessed removable tail, present exclusive-use assertion, zero nonce, absent logs, or new monitoring installed now. |

The last row is a completeness requirement, not a claim that the current software keystores were nonexportable or that an appropriate device/audit service existed. Hardware counters by themselves do not prove every signing path was covered. A signed audit log authenticates its reporter; exclusion of bypasses still needs the stated trusted-boundary evidence. If the original software key could be used outside the logger, complete logs of that logger do not prove no external signing.

Thus one newly found production event can **positively identify** an attempt; no finite collection of unrelated negative observations can close an uncontrolled offline-signing surface. If no lifetime completeness witness or intact admissible recovery evidence exists, there is no additional ordinary public nonce/receipt query that can turn the current UNKNOWN into clearance.

## 6. Independent review decisions required

TV1/TV2 should decide the following against actual evidence, not request another owner-memory answer:

1. Confirm the outer completeness barrier: empty local history and `BLOCKED/confirmedPrefix:0` must never become global prefix0 or a first-use grant. Confirm current UNKNOWN is not eligible for execution.
2. Identify whether any **existing** admissible signing/custody/capture trust boundary covers the full NEWcase lifetime. Name its public evidence, all coverage gaps and assumptions. If none exists, record terminal HOLD, not a waiver.
3. If an original retained history or public signed identity is positively located, approve only an exact separately scoped read-only inspection using the existing validators; specify known locators, hashes, original bindings and permitted RPC observations. Do not approve ledger repair, seal fabrication, copy adoption or account/case rotation.
4. Review any eventual continuity finding independently of timing risk, exact-head reviews, installation activation and fresh per-segment spending authority. Preserve productionTTL480; TTL720 fundingV5/profileV3/policyV5 remains an unactivated candidate.

No new disposition script is introduced: existing history/receipt validators already implement the substantive state classification. An offline wrapper over current summaries cannot verify omitted signatures or original inodes; marking their claims “validated” would introduce a second, weaker admission convention. A new completeness-admission policy without evidence and independent review would be invented clearance, not remediation. This candidate instead specifies the admissible evidence branches and the explicit stop result at the real protocol boundary.

## 7. Scope of this work

Reviewed the linked operations records and actual journal/execution/CLI source only. LSP symbol lookup was attempted; no `.mjs` language server was available, so source was inspected directly. No new wallet/secret/config/backup/raw signed payload or authority-packet read, state inspection/mutation, RPC/receipt call, unlock/KDF benchmark, signing/submission, authority creation, activation, infrastructure action or Git/GitHub write occurred. Only this new operations document was written; no tests/builds were run because no code changed.

All existing safety constraints remain: receipt binding, signature/raw-hash identity, canonical membership/K2, original deadlines/monotonic rollback, nonce/session identity, cumulative grosscap/reserves and no resend. Loader20s, HUMAN30s, next-sign120s, dispatch30s and prewrites24s remain unchanged. No finite fsync, scheduling, inclusion or overall completion bound is claimed.
