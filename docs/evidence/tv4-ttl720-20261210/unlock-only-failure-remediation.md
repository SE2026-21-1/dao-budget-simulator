# Unlock-only pre-password failure: diagnosis and regression fix

User-reported real attempt: SCOPED_TIMING_FAIL_STOP_NO_RETRY_NO_SECRET_OUTPUT, stageunlock_only_child, errorClassValueError, modeexit1, after UNLOCK ONLY and BEFORE password prompt. **Preserved as FAILED; no real KDF timing, unlock, sign or resend inferred.** Original public session record remains `/tmp/sc10-authorized-local-timing-results.jsonl`; copied allowlisted failure/measurement data is on the operations evidence branch at `docs/evidence/tv4-ttl720-20261210/unlock-only-diagnosis.json`. No private path/password/key from user replies retained.

## What was reproduced and what is unknown

Before editing, generated one disposable deterministic public-test keystore (scryptN1024/r8/p1) and substituted only synthetic public profile/map paths into a temporary copy of the ORIGINAL worker. Same installed revieweddd9loader, same Node24.15, same broker/start_engine/consumer_open, same anonymousFD3. Result: exit0, passwordcallback1, decrypt1, no signing/network. Thus a universal sandbox/import/broker/FD3failure was NOT reproduced on valid fake inputs. This result is not a real-wallet PASS.

Generated unsafe-permission synthetic wallet separately reproduces the **same observable preprompt childexit**, with0passwordcallbacks. Public-map mismatch and sandbox-initialization faults also exit before a prompt. The original single generic ValueError cannot distinguish these. **Exact real-attempt cause remains unproved because old parent discarded the child log.** No real keystore was read/stat'ed/unlocked in this investigation and no silent retry was run. Do not claim wallet permissions/address/KDF are wrong without evidence. PTY and anonymous pipe behavior are now independently exercised with genuine kernel pipes and a PTY, not faked by returning a phase string.

## Actual runner defects fixed

1. Worker network/sandbox initialization previously occurred outside its try/catch. An initialization exception could escape without the intended sanitized worker report. Initialization is now INSIDE outer guard; a regression forces a readonly WebSocket global and observes sandbox_initialization failure without raw exception/stack/path output.
2. Parent mapped any child nonzeroexit to ValueError and then TemporaryDirectory deleted its log. It now decodes a bounded allowlisted failure object and retains ONLY childExitCode, childStage and passwordPromptReached in the sanitized terminal JSON. Unknown/raw stderr never becomes public diagnostics. No exception message, path, filebody, ciphertext or secret is printed.
3. Worker stages distinguish sandbox_initialization, runtime_identity, public_context, loader_import, reviewed_loader_prepassword, kdf and capability_discard. The stage indicates reached boundary, not guessed root cause within the reviewed loader's intentionally generic error. Old loader's validation/security checks remain unchanged.

Production CLI accepts only configPath; reviewed source/root fixed. In-process synthetic public-context/checkout seams allow deterministic isolated tests, not CLI/environment overrides. The worker still denies network and signing methods, never invokes/returns the signing closure, decrypts exactly one deployer and exits. No engine, RPC, packet or retained store is involved. Parent verifies actual reviewed inactive descriptor before selection and again before child;20s hiddenpassword bound,120s child alarm, process cleanup remain. No automatic retry or relaxation to accept unsafe input.

## Final verification after last source edit

Node24.15.0, Linux, umask077, disposable synthetic files only:

- `SC10_TEST_NODE=<Node24.15.0> python3 -I -B -W error::ResourceWarning tests/sc10-unlock-only-worker.test.py -v`: **7PASS,0FAIL**,8.070s.
- `python3 -I -B tests/sc10-unlock-only-rehearsal.test.py`: **3PASS,0FAIL**.
- `node --check scripts/sc10_unlock_only_worker.mjs`: PASS.

Cases: valid actual loader→anonymousFD3→one synthetic decrypt/capability discard; unsafe synthetic wallet preprompt refusal and parent stage preservation; public-map-hash mismatch; wrong synthetic password/KDF refusal; sandbox-init failure; genuinePTY hidden-input delivery only after reviewed live consumer (password not echoed); arbitrary childstderr sentinel not leaked. No real wallet touched. Temporary keystore/reproducer cleaned; original failure record retained.

The earlier general119Node/66HUMAN/17installation and5candidatecontroller proofs remain source-scoped; this patch only changes benchmark runner/worker/tests/CIselection. New exactHEADreview/CI applies; do not reuse priorHEADapproval.

## New benchmark command and authorization

Do NOT auto-retry the real wallet. Prior permission is suspended for this failed attempt until the operator explicitly authorizes ONE new unlock-only attempt on the corrected exact runner. Direct local terminal only, no pipe/tee:

```sh
cd /home/ptdung/solidity-projects/dao-sc10-timing
python3 -I -B scripts/sc10_unlock_only_benchmark.py unlock-only
```

If renewed permission is granted, enter path locally, type UNLOCK ONLY, then password ONLY at hidden prompt after actual consumer identity passes. If child refuses first, new output preserves allowlisted boundary/exit evidence; stop, do not automatically retry or weaken metadata/KDF/address checks. Never paste wallet/path/password into chat. No additional HUMAN rehearsal is needed: the completed local synthetic rehearsal already measured **selection7.883825s / exactreview27.621405s**. That is one fake-path/fake-packet operator observation, not actual keystore-selection equivalence, human upper bound or realauthority acceptance. Earlier60s rehearsaltimeout remains separate failed evidence.

## TIMING_NO_GO disposition

720candidate is implemented/version-isolated with allstarts0–5; production480unchanged. Incoming receipt gap closed by current twoSUCCESS/canonicalK2, but owner says historyUNKNOWN even while confirming exclusive-use; retained continuity remainsHOLD. RealKDFresult remainsMISSING. Inactive720candidate offlinevalidation passed for3a1303c before this benchmark-only patch, not reviewed/activeinstallation. Owner marginU, full comparable production path and independent exactreview/activation remain separate. No freshpacket/funding/sign/broadcast/deploy while these gates remain.
