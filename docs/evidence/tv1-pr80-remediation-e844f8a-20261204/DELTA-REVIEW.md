# Focused independent delta review — TV1

Scope: `624d652c9c88d2e9d1079ae354c93d60d14b9ba7..e844f8a644019f6182d7a3b3fca3382aa8155272`, direct interfaces only. Production source was not edited.

## Original finding and disposition

**F80-TV1-01 / P2: RESOLVED at the reviewed SHA.** Original official [review](https://github.com/SE2026-21-1/dao-budget-simulator/pull/80#pullrequestreview-6181567025), [TV4 reply](https://github.com/SE2026-21-1/dao-budget-simulator/pull/80#discussion_r4794047505), and local original REPORT.md/FINDINGS.md were read. Original evidence remains at `/home/nvdungmim/projects/pr80-tv1-security-624d652-20261204`; public evidence is [PR81](https://github.com/SE2026-21-1/dao-budget-simulator/pull/81). Historical probes were not rerun or copied.

## Actual control flow

- [fund_sepolia_native.mjs:197–235](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/fund_sepolia_native.mjs#L197-L235): each validated signed hash is persisted before its single submission. Current-session receipts are persisted after the original K2 waiter. After the final public gate, **all** approved current-session transactions, records and retained receipts pass `verifySessionReceipts` before the final TTL sample and `FUNDED_K2` persistence. This is shared flow for original and remainder packet formats, not a branch that checks only original batches.
- [reconcile_sepolia_native_funding.mjs:145–162](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/reconcile_sepolia_native_funding.mjs#L145-L162): RPC is wrapped in the existing read-only whitelist, Sepolia chain/genesis are checked, and the head is sampled. Record and receipt counts must equal approved transaction count; each record must be CONFIRMED_K2 with the same hash as its retained receipt. Every transaction invokes the actual existing canonical proof, not just a status/name check.
- [canonicalProof:108–141](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/reconcile_sepolia_native_funding.mjs#L108-L141): rereads transaction and receipt; binds hash/from/to/value/absolute nonce/type0/chain/gas/fee/input; compares receipt identity/from/to/type/block/index to transaction; requires head >= receipt block + 2; checks numbered canonical block hash/number and hash at exact transaction index. Bounds gas/price, matches effective price to transaction price, rereads all security-relevant receipt fields for stability, and requires successful status.
- The fresh proof must additionally match retained block hash, numeric block number/index, gas used, effective price and retained successful status; effective price must match the locally recorded signed price. Already-K2 reinclusion at different coordinates is rejected rather than silently replacing historical receipts. Missing/unknown/pending/reverted/inconsistent observations throw; there is no fallback success.
- [fund catch:236–244](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/fund_sepolia_native.mjs#L236-L244): failure marks FAIL_STOP, attempts evidence persistence, and rethrows. Persistence failure does not resend. The added verifier contains no signing, persistence mutation, submission, continuation or authority refresh.
- [gate:104–139](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e844f8a644019f6182d7a3b3fca3382aa8155272/scripts/fund_sepolia_native.mjs#L104-L139) still independently checks inherited remainder prefix via unchanged `verifyRemainderPrefix:186–199`. Newly authorized suffix is checked by the new final verifier with its own manifest records and absolute approved nonces, not local suffix index as nonce.

## Regression assertion quality

New full-session cases at `tests/sepolia-native-funding.test.mjs:566–597` mutate chain observations after the sixth confirmed receipt persistence, leaving normal actor state intact. They require exact refusal codes for one-descendant reinclusion, mature reinclusion, canonical membership mismatch, reverted receipt and missing receipt; assert six sends only, final FAIL_STOP, six retained receipts, and original first block coordinate. This directly distinguishes successful security refusal from a product-test failure.

New suffix cases at `tests/sepolia-native-funding-reconciliation.test.mjs:419–435` start from inherited prefix length five, mutate the newly sent nonce5 transaction/receipt at its persistence boundary, and require PREFIX_NOT_K2 or SESSION_RECEIPT_CHANGED, exactly one nonce5 send, FAIL_STOP and retained receipt count. They do not assert the old block coordinate explicitly; source inspection confirms the verifier never writes/replaces receipts, and the full-batch test explicitly checks retained old coordinates. This assertion limitation does not invalidate the shared-path fix.

Existing canonical-proof tests cover transaction identity fields, receipt index/status/identity, reorg/membership/K2, reread instability and no actionable remainder; positive full/suffix cases prove unchanged observations can succeed. No new campaign or tests were created. Local focused result: **63 PASS / 0 FAIL / 0 SKIP**, exit0; selection and raw TAP are retained.

The other nine newly added tests require original actors' zero nonce. This is TV2's independent nonce finding: the delta is recorded, but TV1 does not substitute a disposition or arithmetic review for TV2 and did not select those nine cases locally.

## Continuity and residual scope

Exactly six files change: two runbooks, two funding/reconciliation modules, two test files (`raw/changed-files.txt`, full remediation diff). The funding module has only the nonce validation hunk plus final verification/TTL hunk. The reconciliation module only adds the verifier; canonicalProof, prefix verification, remainder schema/authorization and read-only reconciliation are unchanged. Historical governance/receipt/CLI/signing/journal modules, contracts, workflows and lockfile are unchanged; full script/workflow Git blob inventories are retained. LSP was attempted but no .mjs language server was available; direct imports/call sites and actual code were inspected instead.

| Original scope | Updated scoped disposition | Evidence qualification |
|---|---|---|
| A Secret boundary | PASS carried forward | Secret path/FD/KDF implementation unchanged; no fresh secret campaign |
| B Authorization/signed identity | PASS carried forward for unchanged boundaries | CLI/raw approval/signer validation unchanged; new verifier strengthens handoff; TV2 nonce delta excluded from this independent conclusion |
| C Durable journal | PASS, process-level only, carried forward | Unchanged journal implementation/call order; no power-loss upgrade |
| D Canonical K2/membership | PASS for F80-TV1-01 remediation | Shared final verifier plus focused existing regressions; not consensus finality or blanket PR acceptance |
| E TTL/ambiguous submission | PARTIAL retained | Final reobservation adds latency and a final TTL sample; no atomic deadline sample-to-dispatch guarantee |
| F Explicit remainder authorization | PASS within original scope | Unchanged raw approvals/new journal/inherited-prefix checks; newly sent suffix now reobserved |

K2 remains two descendants, not consensus finality. Reads are sequential observations, not an atomic whole-chain snapshot; a reorg after a transaction's last observation remains possible. This is not a claim of permanent canonicality or a guarantee against dishonest RPC data.

Retain: trusted host/owner, no reliable JS memory zeroization; journal/export completeness and truthful exclusive-use/backup attestations; process/filesystem limitations; no power-loss or alternate-filesystem proof; TTL sampling gap; human funding CLI/live preparation NOT RUN; real wallet/funding/deployment NOT RUN. Native CI global network sandbox remains separately assessed in ci/report.md. No PARTIAL/NOT RUN was upgraded based merely on source continuity. No conclusions for TV2 funding arithmetic/nonce review. No permission to fund/deploy and no blanket approval of PR80.
