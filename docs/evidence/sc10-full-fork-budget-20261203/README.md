# SC10 — full owned-fork gas/funding preparation

**PREPARATION/SIMULATION COMPLETE, NOT ACTUAL SEPOLIA DEPLOYMENT OR SPEND AUTHORITY.** Source **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**, raw-map SHA256 **edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d**, owner dung0611 unchanged. No private wallet/config/keystore/password/backup/signer loader, real key/signing/funding/broadcast/deploy/repin, existing Anvil/server/DB or production change.

## What was executed and reviewed

[Authorization](authorization.json) records the current human simulation grant, distinct from older first-GOV-only grant. Independently reviewed17bootstrap drafts/7demo plans against pinned source/artifacts/ABI, then reused unchanged deploySepolia/checkSepoliaRoles/waitConfirmed/loadProject/createSmokeLifecycle. New adapter only routes estimate/call reads to explicit remote hypothetical prestate and local writes to verified owned fork; original role/history/nonce/K2/headroom/fee/budget checks retained. Code and exact inputs are in each run's driver.source.txt. AI read-only reviews are technical checks, not human peer approvals.

| Attempt | Result | Evidence |
|---|---|---|
| run-20261203T152809354Z | exit1 after6local prefunds; source fee guard stopped before bootstrap | [failed report](run-20261203T152809354Z/report.json) |
| run-20261203T153531260Z | exit0;6local prefunds +17bootstrap +7demo; all source audits pass; owned fork cleaned | [successful report](run-20261203T153531260Z/report.json) |

First failure retained unchanged: Anvil's default oracle adds minimum1gwei suggested tip to a positive base fee, exceeding the1gwei cap. **Cap was not raised and application guard not changed.** Successful fork pins base fee to actual anchor375wei and disables only Anvil's synthetic minimum-priority recommendation; initial local quote375wei, remote quote348wei. These are separate environments. Local receipts preserve the actual local oracle quote; budget uses remote projected-state estimates and proposed cap. The first run's old remoteRejectedMutations counter counted three denied unknown methods without their names; it is overbroad and cannot retrospectively establish mutation attempts. All actually forwarded wire requests are read-only. The successful run records rejected method names: one optional eth_getAccountInfo read was denied/not forwarded; Anvil used supported reads. No remote mutation forwarded.

## Environment and custody

Node24.15.0, locked ethers6.17.0, Anvil1.8.5/51a52c59cffd940f76eddd0b4bb1791aa4b5ac7f. Compiler/artifacts remain0.8.37/Osaka/optimizer200; simulation executes Amsterdam, not a compiler/deployment repin. Five artifact SHA256s and full provenance match previous pinned packet. No tool upgrade or upstream patch imported.

Local backup remains **BACKUP_VERIFIED human-reported**, not independently inspected. Off-machine backup/exclusive-use **PENDING**. Simulation does not certify any custody/real caller signing path. See [human review](human-review.json).

## Remote measured values versus hypothetical execution

Successful run UTC **2026-12-03T15:35:31.281Z–2026-12-03T15:39:15.618Z**. PublicNode reported **reth/v2.11.0-b9abbcc/x86_64-unknown-linux-gnu**. Fork anchor **H12263874**, hash **0xabf4b2da7bf95fa9421096bc7141cf2017ea58f5cf8b47de8bb5e0d5662d2834**, timestamp1796312100, measured block gas limit **200000000**. Final canonical recheck of that H/hash and chain11155111 passed.

Post-run real account observations: **2026-12-03T15:39:11.400Z**, H12263891, hash **0x5c202f8db38c68db6d65c1007ea26b1530342199b1a0a78f58b35c9420b57eba**. Deployer still0.05ETH, other eight balances0wei, all latest/pending nonces0/0 and actor code0x. No real nonce consumed. Latest/pending are provider-window—not atomic or global-mempool—observations; code/balance reads use a fixed confirmed number with hash recheck. Single provider, not independent state/finality proof.

Remote gasPrice **348wei/gas before;245wei/gas after**. [Remote exchanges](run-20261203T153531260Z/remote-exchanges.jsonl) record541actual read requests including36estimates and36padded eth_calls. A request's wireRequestSha256 reconstructs its exact JSON by replacing stateOverrideRef/evidenceRef with the corresponding override JSON. Identical snapshots deduplicated, not redacted/synthesized. No remote eth_send*, impersonation/mining/setBalance or persistent state/time mutation.

The36estimates are6provisional native transfers +17bootstrap +7demo +6final-value native-transfer quotes. They are **remote hypothetical execution measurements**, not estimates against actually deployed contracts:

- Real fork state is built sequentially using task-owned local transactions. Only tracked changed actors and the five newly created contracts are overlaid. Complete dumped storage for created contracts, balance/nonce/code, and exact local pending number/time context are saved for every estimate/call.
- Untouched empty addresses are not prepopulated. This preserves new-account creation charges. No arbitrary storage patch to skip roles/votes/lifecycle. Context overrides do not advance remote chain time or mine remote blocks.
- Each estimate is preceded by runtime/code identity, linkage and applicable caller-role/balance/nonce/vote-state checks; then the same prestate/context executes a remote eth_call with **ceil20% gas headroom**. Constructor runtime is compared exactly with the locally created runtime. No contract call into an empty predicted target is accepted.
- Simulated deployer balance1000ETH and six provisional1ETH transfers are **not real funding and not proposed transfer amounts**. Final proposed amounts have their own remote estimate/padded-call evidence.

## Fork ownership, audit gates and cleanup

Only loopback **127.0.0.1:46727**, owned PID1047320, instanceId in [metadata](run-20261203T153531260Z/report.json), socket inode5103291 matched that child's descriptor. Separate fresh data/HOME/cache directory and no default key accounts. Upstream is a task-owned loopback proxy with an explicit read-only allowlist to the sole PublicNode URL. Every local mutation verifies owned-child liveness, instanceId and fork height; initial metadata/hash plus OS listener ownership checked before mutation. ChainId alone is not the safety boundary.

[Local mutation trace](run-20261203T153531260Z/local-mutations.jsonl):30local transactions,30K2-mining operations,9impersonations,1simulated balance,1timestamp interval and5time-advance/mining pairs; all against this instance. No global process kill. Both attempted forks exited0 during cleanup and their owned data was removed; final packet QA checks this again without touching other processes.

Unchanged source helper applied five creations→five grants→full bootstrap audit, repeated immediately before renounce→two renounces→final audit→four delegations→another final pre-seed audit→BUD seed→post-seed final audit. K2 receipt refetch/canonical transaction membership plus confirmed-H **and tip** role/history/operation audits remain intact. [Source-output envelope](run-20261203T153531260Z/fork-bootstrap.source-output.json) is expressly OWNED_FORK_ONLY, manifest.mode=DISPOSABLE_FORK_NOT_TESTNET. It is not a backend-importable actual Sepolia manifest. Bootstrap audit reconciles17receipts; after Executed22receipts; after Defeated24receipts, with three expected Timelock operation events.

## Gas model and actual limits

[Gas-model sources/limits](gas-model.json): [EF activation](https://blog.ethereum.org/2026/09/17/glamsterdam-testnet-announcement), [EIP8037](https://eips.ethereum.org/EIPS/eip-8037), [pinned Anvil defect17428](https://github.com/foundry-rs/foundry/issues/17428), [later fix17432](https://github.com/foundry-rs/foundry/pull/17432). Current EIP text is Last Call; do not silently substitute it for every historical implementation.

Observed native-transfer discrepancy: local estimator21000 versus remote207391, padded248870. We retain both; **21000 is not used in funding budget**. The local Amsterdam estimator defect is not patched, guard suppressed or tool repinned.

All30padded limits satisfy actual anchor200000000gas and local pending block limit, and total declared transaction cap4294967295. Remote padded calls pass actual provider execution/reservoir rules. Governor's **35325107** total padded gas is not incorrectly truncated to the16777216 **execution-dimension** cap. Separate state dimension makes a larger declared gas field possible. Future block spare capacity, txpool admission/inclusion and real gas receipts remain unproven; no headroom reduced or block/code limits disabled.

## Per-step gas — exact scenario

Remote values below are hypothetical prestate/time estimates; local values are separate fork estimates. Full request/calldata/storage/context/receipt/proof for each row is in [gas-steps.json](gas-steps.json) and the run steps directory. First six rows use provisional local1ETH values; final native values are separately re-quoted and have the same207391/248870 gas results.

| # | Step | Sender | Local estimate | Remote projected estimate | +20% gas |
|---:|---|---|---:|---:|---:|
| 1 | native prefund A | deployer | 21000 | 207391 | 248870 |
| 2 | native prefund B | deployer | 21000 | 207391 | 248870 |
| 3 | native prefund C | deployer | 21000 | 207391 | 248870 |
| 4 | native prefund D | deployer | 21000 | 207391 | 248870 |
| 5 | native prefund funding | deployer | 21000 | 207391 | 248870 |
| 6 | native prefund caller | deployer | 21000 | 207391 | 248870 |
| 7 | deploy GOV | deployer | 11771751 | 11866345 | 14239614 |
| 8 | deploy BUD | deployer | 3395054 | 3423166 | 4107800 |
| 9 | deploy Treasury | deployer | 3486857 | 3515698 | 4218838 |
| 10 | deploy Timelock | deployer | 10694660 | 10780706 | 12936848 |
| 11 | deploy Governor | deployer | 29204639 | 29437589 | 35325107 |
| 12 | Treasury.grantRole | deployer | 133504 | 134617 | 161541 |
| 13 | Treasury.grantRole | deployer | 133120 | 134231 | 161078 |
| 14 | Timelock.grantRole | deployer | 133527 | 134640 | 161568 |
| 15 | Timelock.grantRole | deployer | 133527 | 134640 | 161568 |
| 16 | Timelock.grantRole | deployer | 133527 | 134640 | 161568 |
| 17 | Treasury.renounceRole | deployer | 30644 | 30668 | 36802 |
| 18 | Timelock.renounceRole | deployer | 30622 | 30647 | 36777 |
| 19 | GOV.delegate | A | 353604 | 357578 | 429094 |
| 20 | GOV.delegate | B | 353604 | 357578 | 429094 |
| 21 | GOV.delegate | C | 353604 | 357578 | 429094 |
| 22 | GOV.delegate | D | 353604 | 357578 | 429094 |
| 23 | BUD.transfer | funding | 140857 | 141999 | 170399 |
| 24 | Executed.propose | A | 189684 | 192357 | 230829 |
| 25 | Executed.voteA | A | 253841 | 257023 | 308428 |
| 26 | Executed.voteB | B | 155921 | 157123 | 188548 |
| 27 | Executed.queue | caller | 405244 | 409627 | 491553 |
| 28 | Executed.execute | caller | 356998 | 360096 | 432116 |
| 29 | Defeated.propose | D | 189684 | 192357 | 230829 |
| 30 | Defeated.voteD | D | 253841 | 257023 | 308428 |

## Sender budget — proposed cap1gwei, not spend authority

Cap proposal **1000000000wei/gas (1gwei)** = max(prior planning floor1gwei,2×observed before/after quote), deliberately much higher than the245wei snapshot. It is a conservative reserve ceiling, **not** a claim that the current network requires1gwei. Exact ceiling and per-sender/phase budgets require human approval. At the captured245wei quote the same padded gas arithmetic totals **18933559575wei =0.000000018933559575ETH**; that is not a future price guarantee or evidence that all seven wallets are funded.

| Sender | Real ETH | Campaign tx | Remote projected gas | Sum padded gas | Own gas reserve ETH at cap | Own gas deficit ETH at cap |
|---|---:|---:|---:|---:|---:|---:|
| deployer | 0.05 | 12 | 59757587 | 71709109 | 0.071709109 | 0.021709109 |
| funding | 0 | 1 | 141999 | 170399 | 0.000170399 | 0.000170399 |
| A | 0 | 3 | 806958 | 968351 | 0.000968351 | 0.000968351 |
| B | 0 | 2 | 514701 | 617642 | 0.000617642 | 0.000617642 |
| C | 0 | 1 | 357578 | 429094 | 0.000429094 | 0.000429094 |
| D | 0 | 3 | 806958 | 968351 | 0.000968351 | 0.000968351 |
| caller | 0 | 2 | 769723 | 923669 | 0.000923669 | 0.000923669 |

Recipient/outsider have no outgoing positive-campaign transaction; any actual negative campaign is separate. This table's deployer row is **own campaign gas only**, before its proposed native-funder obligations below.

| Phase | Padded gas | Reserve ETH at1gwei |
|---|---:|---:|
|17bootstrap|73595884|0.073595884|
|7demo|2190731|0.002190731|
|6native funding fees|1493220|0.00149322|
|Total30transactions|77279835|**0.077279835**|

## Proposed funding order and CREATE nonce impact

[Unsigned funding proposal](funding-unsigned-proposal.json), ordered by sender nonce, **NOT SIGNED/AUTHORIZED/SENT**:

| Deployer nonce | Recipient role | Transfer ETH proposal | Remote gas | +20% gas | Fee reserve ETH at cap |
|---:|---|---:|---:|---:|---:|
| 0 | A | 0.000968351 | 207391 | 248870 | 0.00024887 |
| 1 | B | 0.000617642 | 207391 | 248870 | 0.00024887 |
| 2 | C | 0.000429094 | 207391 | 248870 | 0.00024887 |
| 3 | D | 0.000968351 | 207391 | 248870 | 0.00024887 |
| 4 | funding | 0.000170399 | 207391 | 248870 | 0.00024887 |
| 5 | caller | 0.000923669 | 207391 | 248870 | 0.00024887 |

Native value total **0.004077506ETH**, redistributed gas reserves, not an additional gas expense. Six fee reserves total **0.00149322ETH**. Deployer gross reserve = own0.071709109 + funding fees0.00149322 + outgoing reserves0.004077506 = **0.077279835ETH**. Against real0.05ETH, **cap-reserve top-up deficit0.027279835ETH**. This is not a claim that current-quote gas cost exceeds0.05ETH. Never add transferred reserves again to global gas cost.

Incoming top-up source/count/fee remain UNKNOWN; if sourced by a human/faucet it does not increment deployer nonce. The old faucet receipt is historical, not a new outgoing campaign transaction. No faucet claim or transfer occurred here. The six final native quotes were independent read requests; their array order in raw evidence is not execution order. Actual proposal uses nonces0→5 above.

Six outgoing prefunds invalidate old CREATE0–4. Selected scenario creates:

| Contract | Deployer creation nonce | Owned-fork address / conditional future prediction |
|---|---:|---|
| GOV | 6 | 0x6319B44043aC4a3B57E679B69B0Ff0132e08E53f |
| BUD | 7 | 0xB8b9a152081c00c86B291EABEfE937EB93ae693B |
| Treasury | 8 | 0xe4FD9999462956C2141f1dF5b05a33b1E280DB16 |
| Timelock | 9 | 0xF883dC6c2878a6f789cBcb2dB6FE2dE9E52990E0 |
| Governor | 10 | 0x3D8A2ed0046cc83e6Fe2334aD50f65C5d3cf0739 |

After native funding +12deployer bootstrap transactions its next nonce is18. The source helper sees initial deployer nonce6 and uses actual creation receipts; it was not modified to force addresses/nonces. Any skipped/reordered transfer, external outgoing transaction, source/map/context change invalidates this plan. These addresses are **not** actual Sepolia deployment/backend config.

## Exact two-proposal public candidate context

[proposal-candidates.json](run-20261203T153531260Z/proposal-candidates.json) records exact requestIds, full descriptions, canonical100-byte Treasury disburse actions, target/value/calldata arrays, description hashes and full uint256 proposalIds. Candidates are for human review, not created on Sepolia.

- Executed: A proposal +A/B For votes **700GOV**, quorum200; caller queues through Governor, then executes after simulated120s Timelock. Pays1000BUD to public recipient, Treasury9000BUD, recipient1000BUD. Final state Executed.
- Defeated: distinct requestId/description/action context, D proposes/votes100For<quorum200, final state Defeated after simulated deadline. No queue/execute transaction; Defeated has no automatic receipt.
- Voting uses historical delegation and snapshot<time≤deadline; queue after deadline, execution at/afterETA. Source threshold50/voting60/300/timelock120 unchanged. Local mining/time travel and remote hypothetical time context are **not** real-time Sepolia acceptance.
- Changing a requestId/description/action, nonce scenario or lifecycle invalidates affected IDs/calldata/gas and requires fresh affected preparation; human acceptance not fabricated.

## Packet to review before any real funding/signing

[human-review.json](human-review.json) binds source/map/anchor/quotes, phase/sender caps, nonce-ordered funding proposal, CREATE predictions and exact candidate file. All human decisions remain PENDING: scenario/transfer amounts, numeric fee/cumulative budget, public contexts, incoming funding source, off-machine backup/exclusive-use and separate spend/sign/deploy/broadcast authority. Caller real signing path remains unverified.

Quote observed **2026-12-03T15:39:11.400Z**, TTL5minutes → **15:44:11.400Z**. **Expired while assembling this review packet**: refresh quote/canonical balances/nonces/source/map before funding/signing, and on any state/nonce/scope drift; source cap guard continues before every transaction. The cap/budget are review proposals, not an instruction to use stale quotes. Incoming top-up fees, future mempool/inclusion, actual manifest/roles/receipts, real-time governance and SQL/API acceptance remain unverified.

[Final static evidence QA](validation.txt) reconstructs wire hashes/overrides, checks remote mutation firewall, process/local-mutation identities, all30receipts and17+7audit outcomes, exact proposal IDs/actions, step/sender/funding sums, nonce6–10 predictions, expired quote/decision boundaries, unchanged source pins and owned cleanup. It does not rerun simulation or issue RPC calls. Historical packets and failed run untouched; #20 remains OPEN/BLOCKED, no merge/release/production action.
