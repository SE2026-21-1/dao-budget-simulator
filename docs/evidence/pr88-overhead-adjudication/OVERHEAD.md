# Operator-host fake overhead preparation — TIMING_NO_GO

This is a **fake-only preparation tool**, not a wallet benchmark, authority, campaign, production-ledger probe, RPC probe or acceptance result. Target/operator-host equivalence remains **unconfirmed until the operator runs and reviews it on that host**. A local smoke cannot establish that equivalence or clear TIMING_NO_GO.

## Operator-only invocation

Use the reviewed checkout, its existing locked dependencies, Linux, Bash and the already approved Node 24+ executable. Do not install or replace global software. Run outside any authority window. Replace only the executable/checkout locations below with the operator's existing locations; the report filename must be new and match `/tmp/sc10-fake-overhead-[a-z0-9-]+.json`.

```sh
cd /path/to/reviewed/checkout
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
  /absolute/path/to/approved/node scripts/sc10_measure_fake_overhead.mjs \
  --profile smoke --output /tmp/sc10-fake-overhead-operator-smoke.json
```

After the smoke succeeds, the operator may choose **one bounded calibration** run with a different, new output:

```sh
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
  /absolute/path/to/approved/node scripts/sc10_measure_fake_overhead.mjs \
  --profile calibration --output /tmp/sc10-fake-overhead-operator-calibration.json
```

Do not paste or supply actual keystore, signer config, key, password, account map, authority, case log, RPC URL, private directory, or KDF parameters. There are no such options. No scratch-root option exists. The only public options are `--profile smoke|calibration` and optional `--output /tmp/sc10-fake-overhead-[a-z0-9-]+.json`. Omit `--output` for stdout only. Existing output files/symlinks are rejected **before KDF work** and are never read, truncated or overwritten. A failed run may leave its exclusively reserved empty report; use a fresh filename rather than overwriting it.

The child runs the same approved Node executable without inherited `NODE_OPTIONS`, preload hooks, credentials or custom threadpool settings. Its environment is restricted to fixed PATH/locale/timezone values. The outer `env -i` also makes the parent invocation explicit. Run as the normal operator, not via `sudo`. Do not run alongside a real authority workflow.

## What is and is not measured

- A new exclusive `mkdtemp` directory under `/tmp/sc10-public-fake-overhead-…` is chmod 0700. All generated files are exclusive/no-follow 0600 files. Nothing accepts an existing scratch target. Public-test-only keys are deterministic scalars 101–106, with roles deployer/funding/A/B/C/D. The common password is public fake data, never a custody secret. Encrypted keystores have fresh encryption randomness.
- Preparation (directory creation, fake identity/config generation, **encryption**, filesystem query) has its own monotonic `preparationMs`. It is outside authority and is **not** included in decrypt/sign measurements.
- `FUNDING1` loads one deployer keystore; `BOOTSTRAP6` loads exactly six role-bound keystores. An isolated child reuses the unchanged actual `loadCaseSigner`, `readCasePrivateFile` checks and anonymous **FD3 FIFO** path. The existing fixture convention uses Bash process substitution to auto-deliver the public fake password. This is **not a human prompt or review**.
- Child-local instrumentation sums only actual owned-path metadata/open/stat/read/close calls and `Wallet.fromEncryptedJson` calls. `filesRead` is 2/7 (config plus keystores), and `decryptCount` is 1/6. Owned-root metadata excludes ancestor traversal above scratch. The loader's whole wall time, dynamic imports, JSON/schema/identity validation CPU, FD3 delivery/read/wait and loader return overhead are deliberately **not** reported as measured stage latency. FD3 is never included in any timed read. No instrumentation or change is made to the signer source or executor.
- Each loaded wallet signs one self-addressed zero-value, legacy dummy transaction on **chain 31337**, then its recovered identity/chain/signature is verified. Only role, public address, chain, verification and monotonic sign duration are emitted; raw signed bytes, private keys, password, ciphertext and MAC are not emitted. These one/six signatures are component samples, **not** a six-funding/17-bootstrap execution simulation. Network entry points are disabled in the worker; no provider is created and nothing is submitted.
- On owned scratch only, sequential 4 KiB and 64 KiB persistence samples report open/write/file fsync/close/rename/directory fsync components and total atomic-replacement wall time. Reservation setup is outside that total; directory open/close is in total but outside `directoryFsyncMs`. Files contain synthetic padding, not actual logs/journals.
- This persistence path is explicitly **NON_EQUIVALENT_OWNED_SCRATCH_SURROGATE_NOT_PRODUCTION_STORE**. The production journal module, fixed store root, locks, fences, claims, schema validation, real data sizes, ledger ancestry, hardware/cache conditions and multi-file protocol are not exercised. **The real fixed-root store is never opened.** A scratch fsync is neither its timing bound nor a crash-durability proof.
- Samples are raw monotonic milliseconds (`process.hrtime.bigint`), not percentiles or worst-case bounds. Do not sum these incomplete components and call the result measured unlock/authority-to-last-send latency. No HUMAN prompt/review/local selection, authority acquisition, FD3 waiting, RPC, inclusion, K2, polling or production persistence latency is measured. Those remain separate unknowns; the retained timing assumptions are not replaced with fake auto-feed numbers.

## Fixed profiles and resource limits

| Profile | FUNDING1 samples | BOOTSTRAP6 samples | Public fake scrypt N/r/p | scrypt core memory expression |
|---|---:|---:|---|---:|
| smoke | 1 | 1 | 1024/8/1 | 1 MiB |
| calibration | 3 | 3 | 16384/8/1 | 16 MiB |

Only one worker and one KDF call run at a time. Each worker creates at most six keystores, encrypts and decrypts each once, and signs once per loaded role: smoke has 7 encryptions + 7 decryptions; calibration has 21 + 21. Each worker has a 120-second termination timer and 64 KiB stdout cap. Normal termination attempts owned-directory cleanup; success is reported only after its absence is checked. SIGTERM/SIGINT also attempt cleanup. Forced process/machine termination cannot guarantee cleanup and may leave **only public fake scratch**. Inspect and remove only directories from this run, never a real wallet directory. The memory expression is `128*N*r`, **not a total Node RSS cap**, wall-time guarantee or calibrated host upper bound. An unsupported filesystem may fail the real loader's private-file policy; it is not bypassed.

The calibration preset is intentionally synthetic. Neither preset exercises the loader's accepted maximum scrypt/PBKDF2 settings. Neither reveals or estimates any actual wallet KDF, key count, password delivery delay or decryption cost. A faster fake sample does not bound the unknown real setup. Do not extrapolate a KDF maximum, change production keystore settings, or load a real wallet to improve equivalence.

## Provenance and interpretation

The JSON captures Node/V8/OpenSSL/libuv and ethers versions; hashes of this harness, actual signer, profile/public-JSON modules, their governance imports, package manifest and lockfile; CPU model/available parallelism, kernel release, platform/architecture, fixed child environment and scratch filesystem type/block size/modes. It deliberately omits hostname, username/UID, home/checkout/scratch paths, mount/device identifiers, CPU serials, environment dumps and actual case input. Source hashes identify bytes, not a claim of clean git state or accepted deployment provenance.

Retain the new JSON with its reviewed source hashes and identify externally whether it came from a disposable development host or the actual operator host. Record any target-host/filesystem mismatch separately without publishing private paths. `/tmp` may be tmpfs or overlay rather than the production ledger filesystem; its type is reported, and equivalence is not assumed. Runtime scheduling/load, cgroup limits, page cache, encryption randomness and storage caches remain uncontrolled.

Focused safety tests live in `tests/sc10-fake-overhead.test.mjs`: unsafe input/profile rejection, existing output/symlink refusal, actual one/six fake signer identities through FD3, sanitized output, successful scratch cleanup and report permissions. These are fake-only tests; they do not authorize any execution or assert timing thresholds. No runtime, signer, loader, waiter, schedule, provider, TTL or authority behavior is changed. **TIMING_NO_GO remains.**
