# Runtime TTL480 wiring verification

Parent source: `54111583c759d2a2fd17eb85407a7657c4825a86`. This change is a new
runtime-policy/controller delta; previous peer approvals are not claimed for it.
The containing Git commit and packet manifest identify the tested source bytes.

Node24.15.0 was installed in a disposable task directory after checking the
archive against the official nodejs.org SHASUMS256 entry. Locked dependencies
were installed with scripts/audit/fund disabled. Python3 isolated mode was used.

| Focused command/population | Result |
|---|---|
| packet public producer/policy/actual-engine integration | 25 PASS, 0 FAIL/SKIP |
| packet HUMAN/PTY/controller | 57 PASS |
| packet installation | 15 PASS |
| authority-ttl480 + deadline-admission + readiness-bindings + readiness-profile | 85 PASS, 0 FAIL/SKIP |
| JavaScript/Python/launcher syntax and Git whitespace | PASS |

Commands are in README. These populations have overlapping coverage and must not
be added to historical or CI totals. The first installation invocation failed its
obsolete assertion requiring the shipped policy to remain permanently NO_GO; the
assertion was updated to require the new versioned OWNER_REVIEW_REQUIRED policy,
explicit reserves and executionAuthority=false. No timeout was increased or
production gate removed to make it pass. Original historical 298/299 and previous
operator packets were not edited or relabeled.

New cases cover actual producer→engine grants with raw deadline binding for all
three boundaries, cumulative campaign/sends, slow claim/private/sign/post-sign/
pre-dispatch refusal, retained signed hash/HOLD, exact reserve equality, owner
review consuming the entry reserve, and missing/substituted policy deadlines.
The full-boundary virtual stress scenario uses the previous187.656344ms/request
assumption,30s HUMAN,20s loader/persistence and60s inclusion/K2+8s polling. The
30s dispatch reserve is checked separately, not added twice. It is a model, not a
real-time RPC, KDF, store, inclusion or operational guarantee.

No real password, private wallet/store, chain RPC, live authority, installation,
funding, bootstrap or deployment was accessed. All signatures, transactions,
claims and grants in tests are known-fake in-memory/disposable fixtures. A new
external V2 installation and separate human timing/exact-hash acceptance remain
necessary. No descriptor or operational state was created or changed here.

## Subsequent runtime-completion delta

The original results above remain historical evidence for the runtime fix.
Follow-up defects/regressions and actual command outcomes are recorded separately
in [pr88-runtime-completion](../../docs/evidence/pr88-runtime-completion/README.md),
with parent source0de97a06952441fd353451e5adb34d7b182b5039 and exact source hashes.
Do not transfer the old approvals/results to those changed bytes or sum populations.

## Remaining-path V4 delta

Subsequent admission and durable isolated-installation changes are separately
documented and tested in [pr88-remaining-path](../../docs/evidence/pr88-remaining-path/README.md).
The parent7b1e04394afe59a8ae5145e27ef3fe46522493b2 results/approvals above
are not reassigned to the new source. The new packet retains red/green diagnostics
and binds source, policy, budget, caller tests and focused workflow bytes.
