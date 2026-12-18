# TTL480 timing decision packet — no new benchmark or schedule

TIMING_NO_GO. Funding2/2/2 and TTL480 are owner-selected. Bootstrap5/5/5/2 is not operationally accepted. Reuse `../pr88-ttl480/timing.json`, source-bound `../pr88-proof-deadlines/comparison.json`, `../pr88-proof-deadlines/BOOTSTRAP.md` and `../pr88-overhead-adjudication/fake-overhead-local-smoke.json`; no campaign, public RPC sample or fake-overhead run was repeated here. Existing TV1 architecture experiment at e3f539dfe74bacc6e8cb15a80c9752b8ad1cde7e is attributed to TV1, not an experiment performed in this preparation.

## One allowance ledger / critical path

Proposed30s HUMAN review/local selection +20s private/KDF/sign/fsync +30s safety +8s polling =88s **once per grant**. TTL480 is accepted as a target policy, not acceptance of those component durations or operational thresholds. These are not upper bounds. The optional funding deadline object and wrapper entry floors do not silently acquire new values; bootstrap has no inherited funding-margin policy.

Funding retained critical path uses actual-engine **virtual dependency waves**652/843/1061 at the retained187.656344ms per-call stress scenario plus first-row60s inclusion/K2. It is not total logical calls multiplied by latency: required reads1497/1709/2017 include concurrency, and logical sends2 are counted separately. Detailed disjoint phase intervals remain in the frozen comparison/TTL480 packet. No frozen-clock run is called a TTL PASS. End-to-end private/CPU/persistence time was not measured by the virtual scheduler.

Bootstrap rows below use only chain last-dispatch `(n−1)*(b+2)*12`; b3 is one modeled scenario, not a Sepolia guarantee. The final row's receipt/K2 may factually complete after expiry without granting another sign/send. All fresh source/header/history/state/receipt gates still consume real time; bootstrap proof is never substituted with funding proof.

| Boundary | Critical path / source class | Last dispatch seconds | Horizon with88s once | TTL480 residual | Missing cost / margin decision |
|---|---|---:|---:|---:|---|
| Funding0→2 |652waves*187.656344ms +60; retained model |182.352|270.352|209.648|Operator HUMAN/full-loader/store; inclusion/latency tails; explicit funding admission thresholds |
| Funding2→4 |843waves*187.656344ms +60; retained model |218.194|306.194|173.806|Same; actual retained prefix2 proof/host work |
| Funding4→6 |1061waves*187.656344ms +60; retained model |259.103|347.103|132.897|Same; actual retained prefix4 proof/host work |
| Bootstrap0→5 |4*60 chain-only assumption |240|328 **+P0→5**|152 **−P0→5**|Entire fresh grant proof P, six-signer loading, role/source audits, bootstrap-only operational acceptance |
| Bootstrap5→10 |4*60 chain-only assumption |240|328 **+P5→10**|152 **−P5→10**|Entire fresh proof, full pre-renounce source gates |
| Bootstrap10→15 |4*60 chain-only assumption |240|328 **+P10→15**|152 **−P10→15**|Entire fresh proof, historical pre-renounce+live final-role audits |
| Bootstrap15→17 |1*60 chain-only assumption |60|148 **+P15→17**|332 **−P15→17**|Entire fresh proof, pre-seed/final roles, full17 receipts |

P is **unknown**, not0. The20s private allowance is also unknown and must be replaced only by comparable complete measurements, not added a second time or treated as already bounded. Last-dispatch horizon is the relevant expiry gate; full completion and transaction cancellation are different concepts. Runtime/source hashing and other host CPU not represented by a component remain unknown rather than free.

The existing TTL480 table retains b1/b2/b3 sensitivities. Chain-only five-row last waits144/192/240s; final two-row36/48/60s. Positive model residuals do not establish any network deadline, throughput percentile or executable floor.

## Bootstrap amplification / finite stop rule

One adapter audit at prefix0/5/10/15 is135/539/559/579calls before history2L+T and original source-role gates. Each p>=5 pinned-state H+tip pass contributes394reads, within that adapter count, **not an extra394 to add again**. canonicalHistory reads every header and every transaction receipt including unrelated traffic, validates log order and rereads every header. Repeated engine gates and original e17 source-role audits remain additional critical-path work. Receipt chains and first/second-pass barriers cannot be flattened into total requests/4 or replaced by eth_getLogs/cache.

TV1 measured a different full-stage path (funding27.587s, bootstrap114.992s, awaited persistence15.956/43.858s) and complete17-row reconciliation1818/1968/2568calls under confounded nuisance-traffic/block growth. These are not segmented P measurements; do not divide them among boundaries or add concurrent rpcMs to wall components. The hypothetical serial187.656344ms scenarios341.159/369.308/481.901s demonstrate sensitivity, not per-grant measured cost or a hard bound.

**Stop here until actual comparable evidence exists.** No new executor/provider/TTL/schedule experiment is selected. If a future permitted segmented measurement finds P>152s under the proposed five-row b3 envelope, that envelope fails. At most one already-published TV1 alternative may then be reviewed: boundaries `[1,2,3,4,5,7,9,10,12,14,15,17]`, singleton CREATEs and at-most-two-row other phases while preserving5/10/15/17 and all pre-renounce/pre-seed gates. It is **not selected, implemented or activated**. Its b3 chain wait is0/60s, leaving392/332s after the same88s assumptions; more grants increase repeated proof/HUMAN cost. If proof alone exceeds392s, even a singleton cannot solve it by row splitting. Current inputs do not prove a particular real segmented P, so this is a conditional screening criterion, not a finding that bootstrap480 has already failed or passed.

## Existing fake-overhead tool — exact bounded commands, not claimed operator measurement

No evidence establishes that the present preparation host is the operator host. Verified paths here:

- checkout `/tmp/dao-pr88-fix`, existing PR88 branch; reviewed core/tool bytes from b90853f3;
- runtime `/home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node`, Node24.15.0;
- runtime SHA256 `d1de76d8edf2fededf6f8b30d244e2c0529ac607923a018283b77e9c74bd932c`;
- unchanged tool `scripts/sc10_measure_fake_overhead.mjs` SHA256 `c6bdc6eaaa0613c36dcff9387b4cba66e8ea4323c0bd26f73f8f83f31e97211e`.

The paths are verified **on this preparation host only**, not installation selections. On the actual operator host use its existing trusted Node24.15.0 and an explicitly reviewed existing checkout; replace those two absolute paths if different, record actual paths/versions/hashes privately as appropriate and do not install/repin/cutover from this instruction. Confirm the actual checkout against the exact current HEAD published on PR88; a current git HEAD alone is not an installation approval. Run outside any authority workflow, as normal operator, without credentials/real inputs. Proposed maximum: **one smoke, then one bounded calibration** if smoke succeeds; do not hunt the fastest sample.

```sh
cd /tmp/dao-pr88-fix
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
  /home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node \
  scripts/sc10_measure_fake_overhead.mjs --profile smoke \
  --output /tmp/sc10-fake-overhead-readiness-smoke.json

# Only after the one smoke succeeds, on the same confirmed operator host:
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C LC_ALL=C TZ=UTC \
  /home/ptdung/.npm/_npx/1c56de6e9acc34f8/node_modules/node/bin/node \
  scripts/sc10_measure_fake_overhead.mjs --profile calibration \
  --output /tmp/sc10-fake-overhead-readiness-calibration.json
```

Output filenames must be new; exclusive creation rejects existing files/symlinks before KDF. Do not delete retained failure reports to reuse a name. Record a failure and stop for diagnosis rather than repeat until green. Preserve both JSON files, exit codes, tool/runtime/checkout source hashes, host equivalence declaration and reported filesystem type; no source binding or deadline decision follows automatically.

Smoke creates1+6 public-fake wallets atN1024/r8/p1; bounded calibration is3samples per1/6 stage atN16384/r8/p1. These do not represent an actual wallet's KDF or any maximum accepted KDF. The tool signs dummy chain31337 transactions internally but never broadcasts, emits no raw signed bytes or secrets, and never opens an actual wallet/store/authority. No additional wallet/config/password/RPC/scratch-root arguments exist.

The auto-fed anonymousFD3 path does **not** measure HUMAN review/password/local selection/FD3 wait or full-loader wall time. Scratch fsync/rename does **not** measure production claim/journal/attempt/seal/fence persistence. Neither preset can close those gaps or establish an upper bound for an operator host. Any subsequent target-like full-loader/store/HUMAN instrumentation requires an explicitly comparable synthetic protocol and separate scope; do not load real wallets or probe the actual store to fill missing data. Full-host timing evidence and operational thresholds remain owner/operator deliverables, not reasons to rewrite the executor here.
