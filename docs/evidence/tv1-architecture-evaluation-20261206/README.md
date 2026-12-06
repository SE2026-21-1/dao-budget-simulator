# TV1 independent architecture/configuration experiment evidence

Main report: [Independent evaluation](../../report/tv1-independent-architecture-configuration-evaluation-20261206.md).

## Scope and safety

Known-public fake keys, isolated case/store and owned loopback Anvil only. Upstream PublicNode is read-only behind the existing fork harness allowlist. No actual wallets/private journals, funding packets/grants, operating config, guard resets, deployment repin, merges or PRs. Synthetic signatures/transactions never leave the owned local listener. Snapshot/revert is exclusively disposable test state, not operational recovery.

- Candidate snapshot: `af404140284290a35d4bdcca6edc6fd64ad28107` (PR88).
- Pinned deployment source: `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` (D).
- Node24.15.0, Anvil1.8.5. Exact executable/archive/dependency provenance: `environment.txt`, `bindings/tested-source.txt`, `artifact-provenance.json`.
- Public source archive was downloaded using `gh api repos/SE2026-21-1/dao-budget-simulator/tarball/<candidateSHA>` into `/tmp/tv1-architecture-eval/candidate`, not checked out over any operating helper.
- D was cloned separately into `/tmp/tv1-architecture-eval/pinned`, detached to exact D, submodules recursively initialized. Existing five artifact outputs were copied into that disposable tree; unchanged `loadProject` validated compiler/ABI/metadata/all source hashes and pinned dependencies. The first setup validation correctly rejected missing nested submodules; recursive initialization resolved setup, without source changes.
- No production source was edited. New MJS files here are retained experiment/replay artifacts, not runtime commands for an actual case.

## Results and attribution

| File | Contents |
|---|---|
| `results.json` | Complete new TV1 run2: real local phase timings, per-method logical counts,30operation gas/receipts, final states,12fault/reorg cases, history probes, local fee shocks and transport microbenchmark |
| `summary.json` | Aggregates of results,901upstream reads, gas/fee and serial fixed-RTT arithmetic models. Models are explicitly not observed Sepolia execution |
| `funding-journal.json`, `bootstrap-journal.json` | Actual synthetic fsynced engine journals,6 and17 canonicalK2 records; no raw signed transaction bytes or secret |
| `synthetic-profile.json` | New fake case and source-derived ABI operations; conservative recorded estimates×1.05+1024 before20% padding; not actual-profile budget |
| `owned-fork/` | Original successful harness report, read-only upstream JSONL and local mutation/ownership JSONL, not receipts of actual Sepolia sends |
| `run-2.log` | Final main experiment exit0/PASS |
| `diagnostics/run-1/`, `run-1.log` | First tool deadline120s interrupted before completion; additional diagnostic prefix proofs were inside timed execution. Retained partial journal/logs; NOT PASS; not a comparable baseline |
| `pending-results.json` | Genuine pending→included belowK2→canonicalK2 and reorg/hung receipt cases on a separate un-forked31337Anvil; one send only |
| `rpc-fault-results.json` | Actual loopback HTTP429/hang/reset through indexerHttpRpc. Backoff sleeps recorded, not waited; shortened test timeout30ms/max2attempts for timeout/reset |
| `verification.json` | Offline deterministic validation of retained receipts/events/limits/fault dispositions; no chain mutation or network |
| `public/` | Original requested issue/PR JSON bodies/comments/reviews captured via gh, including historical/superseded text |
| `prior-evidence/` | Prior PR88 author's public/model reports copied unchanged. NOT new TV1 latency measurement or actual-prefix/private-ledger evidence |
| `policy-audit.md`, `handoff-architecture.md` | Independent source/policy/consumer research with line-level pinned citations; these notes do not claim runtime checks |
| `bindings/reviewed-operational-profile.json` | Exact original actual NEW planning profile bytes, deliberately separate from synthetic profile |

Logical adapter calls differ from actual remote HTTP requests. Main30operations have23,706logical calls (6are local clock controls). Successful main harness has901readonly upstream requests/0upstream mutations;82ownedlocal sends consist of30lifecycle +50unrelated history traffic +2accepted fault-path sends. Additional pending experiment has one separate owned31337send. Internal ownership/mining probes and fixture setup are not charged to phase logical counters.

Persistence milliseconds measure awaited actual attempt/journal persistence callbacks (including their fsync/rename work), not a standalone syscall benchmark. `rpcMs` sums concurrent RPC durations and cannot be added to other totals as exclusive wall time. Main full-stage timing does not measure production continuation2/2/2 or bootstrap5/5/5/2. Demo uses a synthetic transport, not a nonexistent production DEMO executor.

## Commands actually used

From repository root, with the separate disposable snapshots/artifacts/dependencies already provisioned and validated:

```sh
export PATH=/tmp/node-v24.15.0-linux-x64/bin:$PATH
export TV1_CANDIDATE_ROOT=/tmp/tv1-architecture-eval/candidate
export SC10_CASE_SOURCE_ROOT=/tmp/tv1-architecture-eval/pinned
export SC10_CASE_ANVIL=/home/nvdungmim/.foundry/bin/anvil
export SC10_CASE_FORK_ALLOW_RPC_READ_ONLY=1

node docs/evidence/tv1-architecture-evaluation-20261206/experiment.mjs
node docs/evidence/tv1-architecture-evaluation-20261206/pending.mjs
node --import tsx docs/evidence/tv1-architecture-evaluation-20261206/rpc-faults.mjs
node docs/evidence/tv1-architecture-evaluation-20261206/verify.mjs
```

These paths are historical provenance, not operational wallet/helper paths. To reproduce on another machine, supply its **new disposable** C/D roots, trusted pinned Node/Anvil and matching dependencies. Main harness checks exact D Git/submodules/artifacts. It requires network read permission only for public fork reads; it does not support real accounts as inputs. Prefer a fresh evidence output location via `TV1_OUTPUT` for main/pending so accepted raw evidence is not overwritten; the supplemental HTTP/replay scripts intentionally use the repository evidence path and should instead be run in a disposable copy for independent reproduction.

Main run1 was limited120s externally and killed as a group; retained partial work was never resumed. Main run2 was given360s externally, completed exit0, and closed its owned Anvil/proxy. Real clocks were used for successful stages; frozen/injected clocks occur only in labeled failure tests. No slow public execution baseline was rerun.

Gas models: aggregate `sum(gasUsed)` by stage; cap sensitivity is `sum(gasUsed)×assumedWeiPerGas`. History RTT model is `logicalRequests×assumedMilliseconds/1000`, no mining/private/HUMAN/fsync guarantee. The3history samples add0/10/50unrelated transactions with3local blocks per transaction, so block and transaction growth are confounded. No p95/p99 inference from one run.

## Integrity and verification

`SHA256SUMS` covers every retained artifact plus the main report, excluding itself. It does not authenticate operational authority. `verify.mjs` rereads raw journals/receipts/events and checks6+17+7successes, gas bounds, votes400/300/100, event-derived60/300/120timing, fault/HOLD states, fee boundaries, history counts and drain behavior. Main and supplement assertions ran after their final edits. No full contract/frontend/DB suites were requested or rerun; no production behavior changed.
