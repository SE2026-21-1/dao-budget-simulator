# Funding TTL480 runtime completion — guarded execution, not a timing guarantee

Parent/remote source actually fetched: **0de97a06952441fd353451e5adb34d7b182b5039**, PR88 branch `feat/sc10-funding-latency-20261206`, base58c179d369c1981b042305ba4b2742408510586f. The clean development branch was fast-forwarded, not reset; no branch/PR was created. Latest technical approvals still name b90853f3, not the runtime fix or this delta. F88's resolved/outdated thread was read and its implementation retained. The containing commit plus SOURCE.SHA256SUMS identifies these new source bytes; old evidence/failed diagnostics are not rewritten.

## Grounded defects fixed

| Defect in the actual code path | Remediation | Focused proof |
|---|---|---|
| Python final entry check accepted exactly400s and checked clock only before authority file read | Strict remaining>400s before and after file integrity read; repeat after installation/pipe setup immediately before spawn | Equality/below/expiry, delayed read, file selection and owner-authorization durability cases |
| Password liveness checked time before potentially slow `/proc` consumer observation | Observe exact live consumer first, then check fresh clock before prompt/delivery; keep floor>=300s and one-shot delivery | Real owned-pipe fake child, time consumed during observation/prompt; returned buffer wiped and no delivery |
| Pipe creation/readlink failure could skip cleanup of the already-owned log FD | Include pipe/readlink setup in the existing owned-FD try/finally | Injected pipe error, owned log FD closed; inherited PTY/FD/F88 coverage |
| Producer returned hard-coded480s after durable authority/packet writes | Check original expiry/strict400s after both writes; return current remaining time, never refresh createdAt/expiresAt | Controlled1s+2s persistence returns477s;80s equality and480s expiry at each write refuse, retained raw authority unchanged |
| V3 handoff validators allowed different well-formed reserves under the same policy version; low-level producer could omit its policy | Exact400/300 and300000/240000/120000/30000 contract; mandatory exact selected producer deadlines | Every field changed±1, missing/substituted deadline, wrong profile/version/age/expiry/raw hash rejected |
| Generic new V3 engine execution could omit all admission thresholds | New live V3 requires an explicit raw-approved valid policy before history/RPC/claim/private; no production defaults or override flags | Missing/invalid policies refuse before capabilities; exact old raw V3 history/bundle remains readable after expiry |
| Recovery after a failed signed-journal write could retain a signed hash but seal inconsistent signedIdentityPersisted=false, or seal despite failed failure-attempt persistence | Record recovered identity only after its journal write succeeds; seal only after matching failure journal and attempt are both durable; otherwise unsealed HOLD | Signed-write failure/ack loss, failed failure-attempt persistence, restarted reconciliation and no resign/resend |

New live execution policy is deliberately stricter; historical readers retain old raw V1/V2 TTL300 and V3 optional-admission evidence without changing bytes/hash/expiry. No authority is migrated, extended, repaired or renewed. The generic engine accepts other explicit owner-approved valid policies; the exact selected policy belongs to this pinned handoff, not an arbitrary case-specific engine exception. Any future selected numbers need a new timing-policy version/review, not silent V3 edits.

## Thresholds, dependencies and what they do not prove

Unchanged selected policy: TTL480, funding2/2/2; entry>400s, actual password consumer>=300s (including during prompt/delivery), engine claim>300s, private>240s, each sign>120s, each dispatch>30s. Strict engine equality rejects; actual expiry always rejects new capabilities. No TTL restart at a gate. The controller never kills a signer after password delivery to pretend the work was bounded. The engine can still observe factual K2 after expiry without authorizing another send.

Signing must still precede signed-identity durability and **two** complete proof/estimate gates before dispatch. The first row additionally leaves a receipt/K2 wait and all second-row gates. Neither sign>120s nor claim>300s promises completion of the whole segment: under the retained stress assumptions, first-sign→last-send plus30s reserve needs165.369/186.385/210.407s for prefix0/2/4 even before unknown relevant local work. A late first signature can therefore cause partial progress/HOLD. Do not lower thresholds or silently replace this with a full-segment guarantee. Owner ACK/exact grant and independent review must cover that availability/uncertainty distinction.

The existing virtual scenario was exercised with the real producer factory and engine, fake dependencies and a controlled scheduler; its diagnostic rows are in checks/affected-node.txt. This is **MODEL**, not new target-network or end-to-end wall measurement. Assumptions:187.656344ms per dependency-path RPC,30s HUMAN before engine,20s private/persistence,60s first inclusion/K2 plus8s polling. The30s dispatch reserve is reserved once, not added again per row/gate.

| Prefix | Remaining at claim s | Remaining at fake loader entry s | Remaining at sign1 / sign2 s | Model last dispatch s | Remaining after last dispatch s | After30s reserve s |
|---|---:|---:|---|---:|---:|---:|
|0→2|435.175|415.659|375.017 /262.542|240.352|239.648|209.648|
|2→4|436.864|409.091|360.192 /233.080|276.194|203.806|173.806|
|4→6|433.486|398.957|343.303 /200.803|317.103|162.897|132.897|

Engine entry in this scenario has450s remaining. Shifting HUMAN to just under80s (the entry floor) consumes almost50s more: prefix4 would retain about348.957s at the modeled loader entry,150.803s at sign2 and112.897s at last dispatch under **the same assumptions**. These arithmetic headrooms do not turn assumptions into bounds. Fake loader entry is not actual FD3 consumer observation; the broker's real-pipe/controlled-clock tests separately enforce its300s floor. Actual encrypted-file validation/input delay could cause refusal earlier.

RPC/proof model remains122.352/158.194/199.103s. Existing operator-host fake KDF/scratch observations are reused, not rerun. They do not bound actual-wallet KDF, full-loader/HUMAN/FD3, production multi-file durability, provider tails, inclusion or chain progress. Local source tests and CI distinguish safe refusal from finishing within TTL; none produces TIMING_GO. Bootstrap is outside this remediation and no bootstrap timing/schedule acceptance is inferred.

## Focused verification and retained failures

Commands use existing Node24.15.0 with the verified standalone public copy at `/tmp/dao-pr88-installation-preparation-20261208-uid1000/node-v24.15.0`, hashd1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c; Python3 isolated/no bytecode. Locked source dependencies remain unchanged. No contract/frontend/backend/deployment/full30 campaign or latency benchmark was manually repeated.

```sh
NODE=/tmp/dao-pr88-installation-preparation-20261208-uid1000/node-v24.15.0
"$NODE" --test handoff/sc10-funding-222/dao-sc10-funding-222-public.test.mjs \
 tests/sc10-deadline-admission.test.mjs tests/sc10-authority-ttl480.test.mjs \
 tests/sc10-funding-continuation.test.mjs tests/sc10-funding-read-latency.test.mjs \
 tests/sc10-prefix-proof-scheduling.test.mjs tests/sc10-latency-measurement.test.mjs \
 tests/sc10-readiness-profile.test.mjs tests/sc10-readiness-bindings.test.mjs
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py
```

Final affected Node invocation:251/251PASS,0skip; corrected controller/HUMAN/PTY/FD invocation:64PASS; installation:15PASS, all exit0. Raw command output and exit records are retained under checks/. JS/Python/launcher syntax was checked without writing bytecode. Populations overlap historical/CI coverage and are not added to it. Required automatic CI runs normally after meaningful source push; no manual campaign rerun is authorized.

Regression-before evidence was run against an untouched disposable `git archive` of0de97a0, with new regression test files added separately and public dependencies linked only for that disposable test. Three controller tests produced4expected failures: exact400, post-read time consumption, post-consumer-observation floor and pipe/log cleanup. Six producer regressions failed on the original source. The development checkout was never reverted. The corrected consumer-observation fixture is also tested red against the same old controller, separately from the first raw result.

The two new signed-recovery/no-resend regressions were also run once on that untouched original source: both failed (0/2PASS, exit1), with raw output retained in checks/before-signed-recovery.txt. The same tests pass within the final affected Node population. This proves the recovery changes catch consumer-visible HOLD/seal defects rather than only testing new wiring.

**First candidate controller diagnostic retained:** initial64-test invocation had1failure in the new test's external buffer-wipe assertion (checks/controller-first-failure.txt); installation passed. A refusal before invoking a callback must not wipe a buffer the controller never received. The Python fake child shares its parent's executable and transient pre-exec pipe descriptors, unlike production Python→Node; the initial test did not exclude that pre-prompt refusal. The deterministic diagnostic proves that callback-ownership distinction, **not the exact original scheduler interleaving**. The corrected test waits for its own synthetic durable gate and explicitly requires reaching the post-prompt observation before asserting no delivery/buffer wipe; no production assertion or timeout was weakened. Final controller outcomes are separately retained, not used to erase the first failure. Historical298/299 remains unchanged and is not claimed fixed.

## Inactive installation and exact remaining operational conditions

[installation-preparation.md](installation-preparation.md) records actual public input hashes, read-only metadata, absent active descriptor, ineligible writable/shared development Node paths, the safe new standalone Node copy and conditional cutover/rollback procedure. It does not infer first-use from absence, nonce0 or a missing journal. Actual state content was not opened and remains UNKNOWN/HOLD.

After the containing source commit is fixed, its exact40-hex goes into the external **inactive** descriptor in the new0700 public staging base; the real validator and optional real offline-public check results are retained outside Git to avoid a circular pin/status commit. Copying public locked dependencies into that isolated candidate is preparation, not installation or a production override. No active path/shared permission changes or source/binding migration is allowed. A descriptor PASS alone is not full setup, peer acceptance or actual-state clearance.

Before any actual run, all must hold:
1. Independent review applies to the **new exact helper/source delta** and selected policy; candidate71fb2ae7 and its V2 bindings receive the required separate disposition. Old b90853f3 approvals do not imply this.
2. A separately authorized examiner establishes the actual FUNDING fixed case/actor/stage disposition. Retained, mismatched, unsealed, signed/pending or UNKNOWN means HOLD; no reset/adopt/rehash/history rewrite or replacement campaign. Missing paths alone do not clear it.
3. Owner specifically approves coordinated public installation bindings/cutover and accepts runtime-refusal/partial-HOLD risk. Validate exact inactive helper/Node/profile/source/setup first, recheck active absence, then only the approved descriptor publication. No new authority or private input belongs to installation validation.
4. Under later distinct one-segment operational permission, the launcher still requires timing ACK, actual-store/public reconcile and a fresh exact grant hash. Failure of400/300/300/240/120/30 floors or expiry stops without refresh/resend. Rollback after retained/signed/uncertain work is HOLD, never automatic old-profile/helper rebinding.

No secret/private wallet/store content, live authority, real RPC/sign/send/funding/bootstrap/deploy, active installation, reviewer message/comment/request, Ready/merge or campaign migration occurred in this work.
