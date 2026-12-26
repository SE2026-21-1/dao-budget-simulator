# PR88 funding remaining-path remediation

**Implementation prepared for new-delta review, not an active installation or timing certificate.** Parent source7b1e04394afe59a8ae5145e27ef3fe46522493b2; exact containing commit plus source manifest binds the new bytes. Current TV1 approval6238434421 is scoped to that parent and does not approve this delta; TV2 prior approval remainsb90853f3. Branch feat/sc10-funding-latency-20261206, PR88 base58c179d369c1981b042305ba4b2742408510586f. TTL480/funding2/2/2/profile71fb2ae7/deploymentD e17ef61 stay unchanged. No optimizer/provider/schedule/TTL/cap/nonce/accounting/proof/persistence-order change.

## Actual behavior changed

Before: remaining150s exceeded the120s sign floor, so the real producer/engine could enter signing despite its selected full remaining-path model needing more. After: every new handoff authority isV4/480 and raw-hash-binds an exact per-prefix budget; the engine requires both the old floor and that still-pending budget at each signature and both later send gates. Proof/operation/range/version/policy drift is refused before capabilities. V3 historical bytes/expiry/readers retain their old contract, never silently acquire a new field or extension.

[DESIGN.md](DESIGN.md) gives the actual dependency/write ledger and measured/model/unknown classification. Corrected first-sign strict floors254475/269112/284500ms at prefix0/2/4 also preserve the future second-sign120000ms floor; completion-only197369/218387/242407ms at historical15dc4305 was insufficient. Reached stages are removed at later guards: first post-sign gates236966/247475/259485ms, first dispatch223458/229838/238470ms; last post-sign gate44448/47638/51954ms, final dispatch30000ms. Fresh odd suffixes retain120s and carry their separately derived146/182/228 post-sign-wave costs.

The larger first-sign budget includes all ten pending durable calls, two signing calls, true scheduled proof waves, one between-row inclusion/K2+poll and one30s reserve. It excludes already-elapsed HUMAN/FD3/loader and final K2 after last dispatch, which grants no new send. Those costs are not counted again at later guards. Existing400/300/300/240/120/30 floors are never lowered.

**Causal regression:** the same disposable fake-only actual-producer/engine experiment sets150s remaining before first sign at prefixes0/2/4. On original7b1e0439 each case entered two signatures/sends (with a controlled clock/fake dependencies, not real elapsed completion). New source refuses all three with INSUFFICIENT_FUNDING_REMAINING_PATH, zero additional signatures/sends and unchanged original expiry. Source/commands/raw exits are under checks/before-after-regression-source.txt, old-floor-before.txt, remaining-path-after.txt and before-after-exits.txt. Original checkout was never reverted; test ran on an untouched disposable git archive. No real provider/authority/key was used.

A budget refusal can still retain conservative AWAITING_SIGNER/attempt HOLD even with zero actual signer calls. It is not proof the attempt may be resumed. Delay after admission, sign/persistence failure, send ambiguity, crash/reorg or tails beyond assumptions can still produce a signed partial-HOLD; recovery preserves hash/identity and never signs/sends again. Missing durable evidence stays unsealed HOLD. Existing F88 cleanup/borrowed FD semantics remain unchanged.

The downstream-floor correction rejects the historical completion-only budget+1ms before the first signature at all three prefixes. Existing equality/below/above tests now exercise the corrected sign and both send-gate thresholds; sustained-model assertions check both the next-sign120s floor and final-dispatch30s floor. Retained logs below describe their original source and are not rewritten as results of this correction. Raw budget constants, original expiry, policy/profile versions, source pin and fences are unchanged; only the derived admission calculation is corrected.

## Focused checks and diagnostics

Affected suites cover the real producer→Python packet validator→engine, every prefix, old120s-but-insufficient budget, strict equality/below/above, reached suffixes, malformed/missing/substituted budgets/deadlines/raw hashes, delayed RPC/sign/persistence, restart/no-resend, legacy/history/export/bootstrap prerequisite compatibility and a feasible synthetic model. No unchanged accepted full30/contract/frontend/backend/deployment campaign or existing fake-overhead calibration was manually rerun.

Initial affected Node invocation337tests:335PASS/2FAIL; initial controller66tests:1ERROR; installation17PASS. Raw logs are kept. [first-diagnostics.md](checks/first-diagnostics.md) distinguishes sanitized observations from inferred causes. The controlled [receipt-watchdog diagnostic](checks/receipt-watchdog-diagnostic.txt) demonstrates that a valid fake result can miss a separate real10ms host watchdog; it does not identify the exact hidden original exceptions. Structural wave tests now isolate their watchdog clocks, **not the advancing authority clock**, and explicitly do not test receipt wall bounds/TTL acceptance. Independent existing real receipt-timeout tests run without those mocks. No production timeout, threshold, assertion or authority expiry was relaxed. The Python fixture repair waits for its fake post-exec gate before checking real /proc consumer identity, avoiding a transient Python→Python pre-exec alias; production Python→Node broker/F88 behavior is unchanged.

Final command outcomes/raw logs, runtime and checksums are retained in checks/ and the final source/evidence manifest. Do not sum overlapping initial/final/local/CI populations. Historical298/299 remains untouched, not declared fixed. Automatic CI results are read after normal push; no manual campaign rerun or status-only pin-chasing commit.

Final corrected focused commands: remaining-path+producer/controller/engine128PASS, independent real receipt watchdog4PASS, HUMAN/PTY/FD66PASS, installation17PASS, all exit0. Changed JS/Python/JSON/YAML/launcher syntax and exact cross-language budget/policy validation PASS. The final scoped populations are separate from the initial337-test invocation and are not summed with its335passes, the causal3-case experiment, historical counts or CI.

## Durable inactive installation


[installation-preparation.md](installation-preparation.md) records the new owned durable root:
`/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000`.
It replaces neither the operating checkout nor active bindings. Helper/source use independent detached Git administration, no shared worktree/gitfiles/alternates/hardlinks. Node bytes match trusted24.15.0; locked public dependencies and five pinned compiler artifacts are copied byte-identically, not rebuilt/installed. No shared original directory is chmodded.

Installation formatV3 explicitly selects the isolated eligible sourceRoot at the **same**D commit; all14descriptor fields, helper/profile/Node/source/public-map/basis/case/campaign bindings remain exact. Validator rejects writable Git administration, gitfiles/commondir/alternates, wrong sourceHEAD/tracked diff, wrong helper/Node/profile/extra fields. The existing full source/module/compiler/artifact checks remain; no formatV2 sourceRoot mutation is smuggled through.

After the final source commit, the real inactive descriptor and real offline public check are completed against that exact SHA, with outputs/hash/metadata stored **outside Git** in the durable base. This avoids a circular source commit merely to pin itself. Active descriptor is not published; current actual-stage disposition is UNKNOWN_NOT_READ_HOLD, not first-use from absent paths/nonce0.

The prepared conditional command files/recipe recheck exact descriptor SHA/inode/device and both held parent directories, use non-overwriting renameat2 and fsync both directories. Rollback preserves the same public descriptor and never changes retained state; after retained/signed/pending/unknown work it is HOLD, not automatic rebinding. No activation is authorized by this task.

## Remaining decisions are separate, concrete gates

| Gate | Completion criterion / refusal condition |
|---|---|
| Code correctness | Focused new/affected tests, causal red/green, source/packet integrity and automatic CI; any failure is adjudicated, not hidden by retries |
| Independent review | TV1/TV2 review only this raw-budget/admission/installationV3 delta on its exact newHEAD; old acceptance is not transferred |
| Model/operational acceptance | Owner accepts or rejects the explicit new1s/sign and3s/durable-call assumptions, provider/chain uncertainty and remaining partial-HOLD risk; no claim that fake KDF/scratch20s bounds actual loader/store |
| Actual FUNDING state | Separately authorized read-only fixed fence/claim/attempt/seal/history classification and permitted public RPC proof; unknown/mismatch/unsealed/signed/pending means HOLD, never reset/adopt/migrate/replace campaign |
| Installation applicability | Exact final durable candidate passes real validator/offline public check; specific approval to publish the exact bindings, continued quiescence/no drift and actual-state disposition; absent active descriptor is not clearance |
| Actual one-segment operation | Only later distinct operational permission and launcher ACK + actual reconcile + fresh exact-hash authority; this development task grants none |

No new owner decision is needed to finish this authorized implementation/test/preparation. The final owner choice is whether to accept this **specific reviewed guarded-execution model** and authorize the separately scoped state/installation steps, not a repeat request for TTL480, schedule, budget, custody or wallet secrets. Bootstrap timing/schedule remains a separate pending scope and does not become a funding-only acknowledgement prerequisite.

Draft review, **not sent**: “Review only7b1e0439→newHEAD: V4 raw-bound remaining-path ledger and strict engine sign/post-sign/dispatch guards, source wave/write proof, old150s admission red/new zero-signature refusal green, unchanged recovery/history/F88 semantics, and durable installationV3 source/Git isolation. Please assess model assumptions and residual partial-HOLD separately from code correctness; no unchanged campaign re-review requested.”
