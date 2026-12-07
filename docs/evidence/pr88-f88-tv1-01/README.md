# PR88 F88-TV1-01 remediation

**remediation implemented, awaiting independent verification**. PR: https://github.com/SE2026-21-1/dao-budget-simulator/pull/88 . TV1 thread 4817274640 remains reviewer-owned and unresolved. TIMING_NO_GO remains; no funding feasibility or execution authority is claimed.

## Source and boundary

Inspected remote PR88 HEAD and branch: `af404140284290a35d4bdcca6edc6fd64ad28107`, `feat/sc10-funding-latency-20261206`. Latest TV1 review requests changes; latest inline thread contains no later remediation. Fresh isolated shallow clone; no existing user checkout was modified. No applicable AGENTS.md was found at repository or ancestor scope. No Python language server is configured for this repository.

Before-source controller SHA256: `722417a83b15429f0fc5baa82523fa2374fcaae079403630351eaec8d95173eb`.
Tested remediation controller SHA256: `ce890dc586067d061713ff2fc503330a4e2472ecdc86bf1c533d57c0590bee6e`.
Tested HUMAN suite SHA256: `0d01daeeab7e2a6e0356ec85c8d8ea433e231a6d5b839e55f2233b5ba60ddd47`.
These content hashes identify the tested bytes without embedding a self-referential future commit SHA. The containing remediation commit binds this report, packet manifest and sources; CI provenance must distinguish its associated HEAD from actual checkout.

## Root cause and fix

Canonical partial input lives in the kernel terminal input queue, not necessarily in the application bytearray. TCSANOW restoration preserved that queue. Restoration now uses TCSAFLUSH: discard unread input before applying the original attributes, including echo. This applies on success, timeout, failed keepalive, EOF, rejected/overlong input, and exceptions. The successful return copy is constructed only after terminal restoration/newline cleanup succeeds. Cleanup errors propagate, so the broker cannot deliver a password or continue its signer path. Nested finally blocks wipe the application's accumulated bytearray and close owned FDs even when setup/restoration/newline fails. Caller-supplied FDs stay open. This does not promise erasure of every in-memory copy or recovery of terminal attributes after a failing terminal syscall.

No timeout/input-limit/keepalive/FD3/one-shot/admission changes. No retry, background input thread, fallback, wallet access, real RPC, actual authority, unlock/sign/send, installation change, campaign rerun, timing optimization or accepted-source change.

## Reproduction and commands

Linux disposable PTYs and synthetic Python children only; Python 3.12.3. Fake input values are not printed in retained logs. Initial reproduction called only hidden_prompt from the exact pre-fix source copied with `git show HEAD:handoff/sc10-funding-222/dao-sc10-funding-222-controller.py`; timeout, failed keepalive and injected KeyboardInterrupt each preserved attributes but leaked queued partial input to the next reader. Exit 0 confirms reproduction, not safety: `reproduction-before.txt`.

The final new test file was copied beside the untouched pre-fix controller in `/tmp/pr88-before`, never swapped into the working checkout:

```sh
python3 -I -B -W error::ResourceWarning /tmp/pr88-before/dao-sc10-funding-222-human.test.py PromptCleanupTests.test_partial_timeout PromptCleanupTests.test_partial_keepalive_failure PromptCleanupTests.test_partial_injected_keyboard_interrupt PromptCleanupTests.test_partial_exception
```

Exit **1**, four expected regression FAILs (`regression-before.txt`). Each uses a bounded next-reader check after a new sentinel line; no fragment/prefix/suffix is allowed. Assertion diagnostics deliberately do not print received bytes. The same four cases pass within the final suite.

Final checks from repository root, with `umask 077` and TMPDIR set to a fresh mode-0700 owned directory beneath the user's home (no production data):

```sh
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/dao-sc10-funding-222-human.test.py -v
python3 -I -B -W error::ResourceWarning handoff/sc10-funding-222/installation.test.py
python3 -I -B - <<'PY'
import ast, pathlib
for p in pathlib.Path('handoff/sc10-funding-222').glob('*.py'):
    ast.parse(p.read_bytes(), filename=str(p))
PY
bash -n handoff/sc10-funding-222/dao-sc10-funding-222.sh
git diff --check
(cd handoff/sc10-funding-222 && sha256sum -c SHA256SUMS)
(cd docs/evidence/pr88-f88-tv1-01 && sha256sum -c SHA256SUMS)
(cd docs/evidence/sc10-funding-read-latency-20261206 && sha256sum -c SHA256SUMS)
```

HUMAN suite: **49 PASS**, exit 0, 4.279s (`human-after.txt`). Installation: **15 PASS**, exit 0 (`installation-after.txt`). Python syntax, launcher syntax and whitespace: exit 0. Packet/evidence integrity is recorded in `integrity.txt` (the evidence checksum manifest excludes that generated verification log and itself). Local and CI repetitions are overlapping populations, never added together.

Coverage includes timeout/keepalive/KeyboardInterrupt/runtime exception with partial canonical input and exact next-reader sentinel; valid bytes and unread suffix; EOF/empty/NUL-invalid/overlong; restored terminal attributes; owned FD close and borrowed FD survival; tcgetattr/tcsetattr/tcflush setup errors; restoration/newline errors; captured stdout/stderr/exception/PTY secrecy. Overlong input uses a noncanonical disposable fixture to reach the application's >4096-byte check beyond Linux's canonical line cap. The actual broker + fake FD3 child verifies exactly one successful delivery (child rejects wrong/duplicate bytes), and no delivery with child reaped after terminal restoration failure.

## Retained failed diagnostics

`failed-first-after.txt` retains the first run: one new test helper incorrectly injected the same input repeatedly on multiple keepalive calls, plus one unrelated existing public-JSON fixture rejected a group-writable file under the session's umask. The helper was corrected to feed once, with exact EOF/invalid/too-long error assertions. `failed-environment-after.txt` retains the next run: all new cases passed, while that existing writable-file fixture still failed. The final run uses a private umask; no production guard, assertion or timeout was weakened and no unrelated implementation was changed. Historical PR88 latency evidence and failures are untouched.

Additional unchanged-source invocation exposed transient synthetic broker failures: `failed-transient-broker.txt` retains the observed diagnostics and explicitly labeled fork/exec inference. Direct prompt cleanup regressions still passed. The next unchanged-source focused-file run passed all49 in3.542s (`human-repeat-after.txt`); no assertions/timeouts or production broker behavior were changed. Treat this as a disclosed test-harness limitation, not a clean failure-free history. Retained text diagnostics normalize trailing whitespace only.

## Limits / independent verification

Injected KeyboardInterrupt is not physical Ctrl-C, terminal-generated SIGINT, process death or power loss. Tests do not establish hostile same-UID/root isolation, complete memory erasure, terminal-syscall recovery, real human/KDF/inclusion timing, or 300-second funding viability. No live secrets or private stores were accessed. Node is not needed for the Python-only implementation delta; automatic existing CI may exercise its unchanged broader workflow. TV1 disposition and TV2 independent acceptance remain outstanding. Do not mark F88 resolved from these tests alone.
