# TV4 — independent actual lifecycle acceptance

Producer evidence **0426eb9fdccee5b5d608e7af8be98da192c2e194**, path `docs/evidence/tv3-issue40-actual-lifecycle-20261129`; executable **7526e045753707599e98d08d69f1b64380027291**, tree **0c2e643f4b73fb72023f9a733973343deb83a40e**. Source/evidence/Dev are not interchangeable.

[TV4 actual acceptance7251092240](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7251092240), [TV2 acceptance7250932473](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7250932473), [group closure7251236819](https://github.com/SE2026-21-1/dao-budget-simulator/issues/40#issuecomment-7251236819). #40 CLOSED/completed; [#41 group closure7251238960](https://github.com/SE2026-21-1/dao-budget-simulator/issues/41#issuecomment-7251238960) keeps its separate local6766e5e/H52 pipeline and SQLqueryH58 distinction. No second attempt/window or receiver operation in this review.

Read producer verifier before executing. New offline Linux/Python3.12.3 checks at05:08UTC29/11: producer verifier exit0; [independent checker](independent_check.py) final exit0,42files/41payloadhashes/22JSON/37links, SHA256SUMS SHA256`2bbeca9223bdc30ab273aacced681a9a12ce061e9a7c449924067f1e469d0a0f`;11 helper hashes independently compared to approved Git blobs;6 tracked LF/Windows-CRLF pairs; unchanged sealed preflightcecb4c5. Canonical configuration sorted/ASCII/compact+LF → `c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83`; reconstruct sorted environment `KEY=value\n`, preserving explicit empties → `c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b`.

Initial independent harness incorrectly assumed native launch `command` was EncodedCommand: IndexError/exit1 retained in [initial output](checks-initial.txt), which also contains producer verifier PASS. Corrected checker binds the native approved literal command plus captured CIM parent's actual EncodedCommand; [final output](checks-final.txt) PASS/exit0. No product assertions/source/receiver packet changed and no F40-1/F40-2 regression campaign rerun.

Raw command records/process snapshots/HTTP/receipt/manifest/seal were inspected directly, not only producer summary. Both owner/group grants precede final critical04:22:36/launch; original-state restoration ends04:28:05 inside approved02:00–05:00UTC. Attempt `issue40-lifecycle-01` differs from actual run **20261129T042406Z-cb5e2bfe200f**; deployment **be09-local-20261129T042406Z-dcbcad5c4700**, DBrow1; manifest SHA256 **c9b06517c04fd1177494ac2103aaabfb5661d11469291464b78d65fb99af240c**.

Windows baseline PID10384/rawHTML200 → authenticated exact stop/no5173 → WSL foreground Bash3253/fiveLIVE → Windows RPC31337/API200/receipt0x1 → reauthenticated SIGTERM/direct Bash wait**143** → five owned PIDs absent/status1/down0 → identical Windows control/newPID9684/freshHTML200 → final ownedstop/originalDisabled/no candidate listeners. Native Windows **-1** and Linux PowerShell wait**255** remain actual forced-stop results, not exit0/Ctrl+C.

API head26/publicationH24/K2/hash`0x1eeb284f2f12e295b5bedd9bd739a56a2c85cc181165af6afcba7b669506600c`/revision`f5732b24-423a-4679-a755-ee0fecbaf78f`; health **degraded**,16unknown ancillary topics/0decodeErrors/rawDecodeComplete=false. Limits retained: no direct independent RPC H24-hash query, SQL publication snapshot, full verify/full protected-data hash audit or browser/wallet/testnet/full-release proof. Ownership checks retain local race/same-owner-tampering limits.

Reproduce offline from a checkout containing producer packet and source objects:
```sh
python3 docs/evidence/tv3-issue40-actual-lifecycle-20261129/verify-evidence.py
python3 docs/evidence/tv4-followup-20261129/issue40/independent_check.py /absolute/path/to/docs/evidence/tv3-issue40-actual-lifecycle-20261129
```
