# PR88 local failure adjudication and fake-host overhead preparation

**TIMING_NO_GO remains. No executor optimization, schedule/provider/TTL change, actual wallet/authority/RPC or campaign rerun.** This round continues PR88 branch `feat/sc10-funding-latency-20261206` from actual remote/checkout HEAD `ad032abdee763c5d3b2e8b92ca8f5c636a2bf8b1`, base `58c179d369c1981b042305ba4b2742408510586f`. Checkout was clean and no applicable AGENTS.md was present. Latest PR reviews read: TV1 F88 acceptance at d2b3d3ae remains scoped to that remediation; TV2 latest PR88 review is COMMENTED/incomplete, not a new approval. No prior acceptance, numerical/accounting/custody or app Dev integration is reopened.

Deployment source stays `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; helper/app/deployment sources remain distinct. Historical evidence and failed diagnostics are preserved unchanged. No actual-case fixed store, installed helper, private journal/backup, real encrypted wallet or installation descriptor was read. All signatures in the new tooling use public deterministic fake keys, self-directed zero-value dummy transactions on31337, no provider and no broadcast.

## Deliverables / disposition

1. [ADJUDICATION.md](ADJUDICATION.md): three exact previously failing cases run once normally and once with a controlled awaited fake receipt delay. All three normal cases PASS; all three controls capture **RECEIPT_TIMEOUT with unchanged10ms option -> CASE_OPERATION_FAILED/CONFIRMING**, and all started fake responses drain. Production source bytes/assertions/timeouts are unchanged. This reproduces the failure class but **cannot retrospectively recover original sanitized individual causes**. The local flakiness is not declared eliminated; an interrupted60s run remains incomplete, not a test PASS.
2. [OVERHEAD.md](OVERHEAD.md): safe operator-only invocation for the new `scripts/sc10_measure_fake_overhead.mjs`. Generated fake wallets/config only, actual anonymous FD3 loader, no real inputs accepted, exclusive scratch/output, bounded synthetic profiles, component timings and sanitized source/environment/filesystem provenance. Focused safety/identity/cleanup tests are in `tests/sc10-fake-overhead.test.mjs`.
3. [COSTS.md](COSTS.md): every FUNDING0→2/2→4/4→6 boundary with disjoint retained phase intervals to last send; all proposed BOOTSTRAP0→5/5→10/10→15/15→17 boundaries with chain last-dispatch vs completion and remaining proof/HUMAN/private allowance. `cost-table.mjs` verifies retained source/trace hashes and calculates offline, never reruns the engine or a campaign. Exact actual segmented bootstrap RPC/private totals remain unknown/null, not inferred from TV1 full-stage results.
4. **Single next proposal for TV1/TV2:** a **test-harness-only receipt monotonic-clock/timer contract**, preserving10ms and real-timer timeout tests, before selecting another executor delta. No production clock seam, timeout extension or extra optimization is implemented. Review should require on-time fake response determinism and controlled11ms rejection. The present instrumented diagnostic is evidence, not that clock-contract implementation.

## Decisive bottleneck

For the current retained funding stress assumption, late-prefix4→6 uses259.103s engine-only virtual time to last send; after reserving30s safety+8s polling, only2.897s remains for HUMAN/private/KDF/fsync at b3 (26.897s at b1). Proposed HUMAN+private allowance is50s, **not measured**. At b3 all three proposed five-row bootstrap boundaries already need240s chain wait +88s allowances =328s **before RPC**. This contradiction does not depend on fast fake signing or any possible read scheduler. Bootstrap history still grows as2L+T before further pinned source scans; its full grant cost is not bounded by row count.

Therefore no next runtime/schedule/provider/TTL change is justified as a feasibility fix by these results. Make local measurement reproducibility explicit, collect comparable target-host component evidence, and keep TIMING_NO_GO. Existing max4 history-window ideas remain designs, not the change requested for approval here. Complete source-backed tables, including b1/b2/b3 and measured/model/assumption labels, are in COSTS.md.

## Local smoke — measured components only, not target-host bounds

The parent ran **one separate local smoke** under Node24.15.0 after focused tests. The test file also runs a smoke as its identity/cleanup regression; those are overlapping test/measurement populations, not extra independent host samples. `fake-overhead-local-smoke.json` is the separate run, not the test's disposable report. `/tmp` filesystem reported ext-family type0xef53/block4096; target/operator-host and production-ledger filesystem equivalence remain **UNCONFIRMED**. No calibration run was performed.

| Local public-fake component (milliseconds) | FUNDING1 | BOOTSTRAP6 |
|---|---:|---:|
| Preparation/encryption, outside authority | 261.787 | 392.895 |
| Actual loader Wallet.fromEncryptedJson sum | 37.856 (1wallet) | 103.454 (6wallets) |
| Dummy31337 signing sum | 11.898 (1signature) | 25.547 (6signatures) |
| Owned scratch4KiB replacement total | 8.001 | 6.299 |
| Owned scratch64KiB replacement total | 6.366 | 4.224 |

These are **not measured stage unlock/authority-to-send durations**. KDF smoke is fixed public-fake scryptN1024/r8/p1, not an actual wallet or supported worst-case KDF. Preparation includes encryption and is outside any authority. Loader validation/import/whole-wall overhead, HUMAN prompt/review/local selection and FD3 read/wait are excluded. Scratch file+directory fsync/rename is explicitly **NON_EQUIVALENT** to the actual store's claim/attempt/journal/fence/seal protocol. Do not multiply scratch fsync by arbitrary journal counts, add TV1 full-stage callback wall into a segmented model, or replace the20s private/fsync assumption with these incomplete fast samples.

The tool includes a separately selectable bounded public-fake calibration profileN16384/r8/p1,3samples per stage. It is prepared, not executed here; it still does not bound any real KDF or human action. Operator instructions require a new output filename and explicitly prohibit all real wallet/config/authority/RPC inputs. No global software, installation pin or actual-case policy change is required or authorized by the instructions.

## Commands and checks observed

All commands use the existing approved-runtime-compatible local Node24.15.0 executable; no full repository/campaign/build/benchmark checks were run.

```sh
node --experimental-vm-modules docs/evidence/pr88-overhead-adjudication/adjudicate.mjs --output /tmp/pr88-adjudication-first.json
node --test tests/sc10-fake-overhead.test.mjs docs/evidence/pr88-overhead-adjudication/cost-table.test.mjs
node docs/evidence/pr88-overhead-adjudication/cost-table.mjs
node scripts/sc10_measure_fake_overhead.mjs --profile smoke --output /tmp/sc10-fake-overhead-pr88-local-smoke.json
```

Observed diagnostic exit0; focused tests **8PASS/0FAIL/0SKIP**, exit0; offline calculator exit0; separate local fake smoke exit0, seven fake signatures verified and both scratch directories removed. No threshold assertion was weakened; the original failures stay under their original checksums. Raw diagnostic JSON/text, focused output, offline cost JSON and separate smoke JSON are retained here. The experimental VM warning is retained, not suppressed; instrumentation overhead means its timings are not a benchmark.

The focused workflow now adds only the new fake-tool safety tests and offline arithmetic tests, in a separate command after the inherited121-case command; it does not manually rerun unrelated campaigns. CI observations must identify new associated HEAD and actual push/synthetic-merge checkout, without adding repeated local/CI populations or relabeling old passes. They are reported after push separately so the tested HEAD is not rewritten just to record its CI.

SOURCE.SHA256SUMS binds new tool/tests/workflow and unchanged proof/loader/waiter sources plus retained trace inputs; SHA256SUMS covers new report/raw evidence excluding itself and generated verification output. Source/evidence checksum verification, syntax/whitespace/YAML checks and original packet/F88/timing manifests are checked at final join. Source hashes identify tested bytes before future commit SHA exists.

## Draft for dung0611 — not sent

“TV1/TV2 vui lòng review delta PR88 mới: typed waiter-boundary adjudication, fake-only operator-host overhead tool và offline last-dispatch tables. Ba failure cũ đã tái tạo được cùng lớp timeout nhưng nguyên nhân riêng từng log sanitize không thể khôi phục; không tuyên bố flake hết. Đề xuất nhỏ nhất tiếp theo chỉ là clock contract trong synthetic test harness, giữ10ms/real-timer tests, chưa đổi executor/schedule/provider/TTL. Target-host equivalence, HUMAN và production store timing vẫn thiếu; TIMING_NO_GO giữ nguyên. Không mở lại F88/numerical/custody/PR nền và không có spending/installation/merge authority.”
