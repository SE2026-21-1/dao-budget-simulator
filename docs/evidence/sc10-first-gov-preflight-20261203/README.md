# SC10 — faucet receipt and first GOV estimate, bounded read-only grant

**FIRST GOV ESTIMATE COMPLETE; NOT CAMPAIGN FUNDED / NOT DEPLOYMENT AUTHORIZATION.** Exact preparation source **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**, public accounts raw SHA256 **edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d**, owner/custodian dung0611 unchanged. No private file/config/keystore/password/backup inspected; no unlock/signer loader/sign/ETH transfer/deploy/broadcast/repin or live-system change.

## Authority and source

[authorization.json](authorization.json) records the new explicit user grant: supplied transaction/receipt/canonical blocks/balances/latest-pending nonce reads, eth_gasPrice and **exact first GOV constructor eth_estimateGas only**, PublicNode Sepolia11155111. Prior packet denied these methods before this grant; do not treat that snapshot as current authority. No additional estimates, eth_call/getCode/state overrides/fork/impersonation granted.

[accounts.json](accounts.json) is a fresh read of the explicitly authorized public file only. Raw checksum/schema/source/owner/chain/exact nine distinct nonzero addresses rechecked before RPC. Exact deploy checkout HEAD e17 and artifact SHA256 match prior approved constructor packet. Compiler0.8.37+commit.f401782d/Osaka/optimizer200; GOV artifactSHA256 **2f0eebd4583593eca0f9009030c871b28e0355d9c7e72f6f2dfdeef2c427e083**, complete initcode9860bytes with the same public A/B/C/D. Estimate transaction from/data/value exactly match prior packet; only block argument refreshed to new H. No state override or alternative estimate used.

Node24.15.0/locked ethers6.17.0 temporary measurement driver (`node --use-env-proxy /tmp/sc10-first-gov-measure.mjs`) completed **exit0**. [Raw exchanges](rpc-exchanges.json) retain every actual request/result and UTC window. [observations.json](observations.json) has decoded decimal strings and exact arithmetic. Temporary drivers removed after capture; no human wallet command executed.

## Fresh observation

UTC **2026-12-03T10:06:48.828Z–10:06:51.989Z**, chain11155111 before/after. Captured tip12262427; **H12262425 / 0xbb1c19**, hash **0x6d1980f9ad4674ae9db354f4acb76fdb5bc792b3f0a2289d162e348a0ac5ef13**. H block time10:06:12Z. Canonical H and faucet-receipt-block hashes rechecked after estimate: PASS.38method calls/11HTTP exchanges, exactly one eth_gasPrice and **one** eth_estimateGas. No other request scope.

Incoming faucet transaction **0x7cea0781cdd089cd47311e5b3519190ee2d22999c4ece294c80cc9f5642bef44**:

- Public sender **0xAfEDA61dB9e162293b2eF2C2bC5A800b37Bb5E4a** → deployer **0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569**, value **50000000000000000wei /0.05ETH**.
- Receipt SUCCESS, block **12262380**, hash **0xb4676f589a06a9223eda15ee8b55dc759b1d87d4e695628e4121cee3149cf0cf**, transactionIndex169. Transaction/receipt identity/block/index and canonical block membership agree.
- **47 descendants at captured tip**, not the17descendants of the earlier human09:59 snapshot. This is depth, not finalized-checkpoint proof. No attempt to inspect/serialize raw signed transaction.
- Faucet brand/control/future availability UNKNOWN; do not infer Google or funder custody from amount/public sender. Only this incoming transfer is verified.

Balances use fixed H number, hash checked before/after. Latest/pending nonces use literal latest/pending in provider-window **10:06:50.831–50.978Z**, not an atomic H-bound/global-mempool proof. Single RPC, no independent consensus/state proof. All nine latest/pending nonces0/0. Deployer balance0.05ETH; other eight balances0wei at H. Fresh values are not future guarantees; pending0 does not authorize nonce use or exclusive-use.

## First constructor gas and cost

Fee quote window **10:06:50.979–51.121Z**; estimate window **10:06:51.121–51.412Z**. Quote is latest provider eth_gasPrice, estimate is at fixed H; they are not the same atomic state/price snapshot.

| Quantity | Exact result |
|---|---:|
| Legacy gas-price quote |146wei/gas =0.000000146gwei|
| First GOV gas estimate |11866345gas|
| +20% limit, ceil(estimate×120/100) |14239614gas|
| Estimate×quote |1732486370wei =0.00000000173248637ETH|
| Padded limit×quote |2078983644wei =0.000000002078983644ETH|
| Deployer balance at H |50000000000000000wei|
| Deficit for **first GOV only at this quote** |0wei|

The very low146wei/gas value is the actual RPC result, not146gwei or a replacement default. Calculations use integer arithmetic, no rounding to zero. A quote is **not** owner-approved max-fee/cumulative budget or guaranteed future inclusion price. Padded limit×quote is a planning cost bound at that fixed price, not an actual transaction receipt/cost/admission proof. No gas limit or fee cap was changed in source. Refresh after applicable permission before any later use.

**0.05ETH covers this constructor at this quote only.** It does not certify remaining four creations, five grants, two renounces, four delegations, BUD seed or demo/funding costs. Full deployer12tx/campaign budget and sender deficits remain UNKNOWN.

## Remaining estimates — prepared OFFLINE, NOT SENT

[remaining-estimate-review.json](remaining-estimate-review.json) contains:

- Full unsigned transaction drafts for all17bootstrap steps; GOV step1 linked to actual estimate, the remaining **16 NOT AUTHORIZED/NOT RUN**:4creations,5grants,2renounces,4delegations,1BUD seed. Each includes sender/planned nonce, exact initcode/calldata, artifact binding and state/role gates.
- Five CREATE address predictions from observed deployer nonce0/order, explicitly **NOT actual deployed contracts/manifest**. They become invalid after intervening transactions or changed order. No backend contract configuration populated from predictions.
- Seven demo plans with exact ABI signatures/support1 and planned sender nonces. Actual requestIds/descriptions/actions/proposalIds/clock state remain pending. No invalid RPC payload is emitted with fake/null proposal arguments; separate human public context and runtime scope required to finish executable requests.
- No estimate block/request for remaining steps until fresh authorized state is identified. Do not blindly estimate undeployed call targets: empty code can misleadingly return21000. Treasury/Governor constructors depend on verified prior deployments; grants/renounces/delegation/seed/votes/queue/execute require lifecycle state. Stateful simulation/fork/overrides are separate permissions, not this grant.

Offline driver (`node /tmp/sc10-remaining-estimates.mjs`) **exit0**; no network or signer, only public ABI/bytecode encoding. All5artifact SHA256s match previously verified pinned artifact packet. Pre-renounce full role/operation/history gates and K2/journal rules remain unchanged. Do not run deployment/preflight entrypoints as a shortcut.

## Sender funding and custody

[funding-by-sender.json](funding-by-sender.json) and [native-funding.json](native-funding.json) bind new H/hash/quote. Numeric required amounts/deficits remain null unless explicitly first-GOV-only. Native incoming source verified for this tx does not prove future funding availability/control.

| Sender | Balance wei at H | Bootstrap / demo tx | Full budget/deficit |
|---|---:|---:|---|
| deployer |50000000000000000|12/0|UNKNOWN; first GOV only covered at quote|
| A |0|1/2|UNKNOWN, unfunded at H|
| B |0|1/1|UNKNOWN, unfunded at H|
| C |0|1/0|UNKNOWN, unfunded at H|
| D |0|1/2|UNKNOWN, unfunded at H|
| funding |0|1/0|UNKNOWN, BUD holder is not native ETH funder|
| caller |0|0/2|UNKNOWN, unfunded at H|

Recipient/outsider balance0 and no outgoing positive-campaign tx planned; any actual negative campaign needs separate scope/gas.17bootstrap+7demo total, native funding transactions/costs separate. Historical0.12ETH/1gwei stays planning only. Quote146wei/gas is not propagated as an approved cap or multiplied by guessed remaining gas.

[Human claim](human-validation.json) / [custody](custody.json): local **BACKUP_VERIFIED, human-reported**; off-machine backup and exclusive-use **PENDING**, explicitly separate. Agent inspected no backup/secret and did not rerun unlock. Original offline validation claim retained, not relabeled independent verification.

## Next gates and final verification

1. Review16remaining unsigned bootstrap drafts and select next narrowly authorized estimate/state scenario; current grant does not cover them. For demo, finalize public requestIds/descriptions/actions before encoding/estimating at valid lifecycle states.
2. Obtain numerical remaining estimates/per-sender budgets, fresh fee cap/validity and funding plan; do not spend/transfer based on first GOV affordability alone.
3. Confirm off-machine backup/exclusive-use independently; any later signing/funding/deployment needs separate explicit authority. No automatic wallet/backup inspection.
4. Actual manifest/contracts/startBlock/registered name/generated DBid/API-publicationH remain pending; prior backend build/access evidence unchanged, no server action this turn.

[Final validation](validation.txt) audits actual method/request identity, faucet canonical membership, source/map/ABI/constructor bindings, exact fee/headroom arithmetic, remaining draft counts/calldata/nonce predictions, sender UNKNOWN boundaries, custody provenance and document links. No new RPC, private access or signing during verification. #20 remains OPEN/BLOCKED; raw historical evidence untouched.
