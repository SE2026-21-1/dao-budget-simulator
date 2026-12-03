# SC10 —0.5gwei addendum, preparation only

## Latest candidate —refresh02 after tool completion

[Latest raw report](refresh-02/refresh-report.json) / [unsigned packet](refresh-02/funding-proposal.json) / [wire requests](refresh-02/remote-exchanges.jsonl).
Read-only17:13:18.781–17:15:03.062UTC03/12/2026 using preparation tool atcd49962044.
H12264299/hash `0xe145c1c18f19dee74620ce832a17801040f80f475f400efd0c5c067ae4035a57`;
header gas limit199804689, latest/pending200000000. Same0.05ETH/deployer,
other8zero/9nonce0/0/code0x; all conditional destinations still empty.
Quote46wei/pending basefee43, both fit500000000wei cap. Native/Governor
estimates/padded calls and all budgets/values below unchanged.104reads, no mutation.
Whole padded-gas at-quote arithmetic3554872410wei, not future pricing guarantee.
New packet SHA256 `2832106d3ae9ddc5b9cadfb5f63b494c2ca19af94e373ba6304776b55235841b`,
valid-until **2026-12-03T17:19:59.119Z**. Expired packets must be refreshed/reviewed,
never executed or silently extended. Previous refresh01 remains historical.
No authority/backup/exclusive-use status changed. This final refresh was necessary
because first quote expired during new helper implementation; no full fork rerun.


**PROPOSED / NOT AUTHORIZED.** Owner dung0611. Deployment source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf`; public accounts raw SHA256 `edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d` unchanged. This adds a separate option to [3ef7e788 full-fork evidence](../sc10-full-fork-budget-20261203/README.md); no old1gwei evidence overwritten, guard lowered, gas reduced, source repinned, private human file read, real signature/transfer/deployment/broadcast or server change.

## Actual refresh versus reused simulation

[Raw report](refresh-01/refresh-report.json), [104wire exchanges](refresh-01/remote-exchanges.jsonl), [exact unsigned proposal](refresh-01/funding-proposal.json).

Measured2026-12-03T16:26:26.034Z–16:27:08.575Z through PublicNode Ethereum Sepolia11155111; client `reth/v2.11.0-b9abbcc/x86_64-unknown-linux-gnu`. Confirmed H12264091/hash `0x73445c2c380571fc3c5e73258bfcacfe562165c224826989c4251562052eaf0a`; observed tip12264093. Canonical anchor/genesis/chain rechecked. Balance at H and separate latest balance agree: deployer50000000000000000wei, other8zero. All9anchor/latest/pending nonces0; confirmed/latest code0x. Each read has its own timestamp; not atomic/global mempool observation or future exclusive-use proof. All5conditional CREATE destinations have code/balance/nonce0 at H.

Fee quote at16:27:07.753Z: **53wei/gas**; latest basefee48, pending52wei, header/pending gas limits200000000. This snapshot fits proposed500000000wei cap; do not automatically raise it if a later quote/basefee does not fit. Quote TTL5minutes expired **16:32:07.753Z** during preparation. The old packet is for review, not execution. Regenerate/review an exact new hash/deadline before any authorized human run.

Only necessary remeasurements ran:6native transfers with new0.5gwei values plus Governor constructor, each estimate and fixed padded eth_call. All native estimates remain207391/padded248870; Governor remains29437589/padded35325107; padded calls PASS. Four original audited pre-Governor contract code/full-storage overrides reused; actor ETH replaced by the new reserves and conservative actual0.05ETH prefix after6fundings/4constructor capped fees, nonce10. New H execution context, no block/time override. Full requests contain exact assumptions; **overridden code/storage/balance/nonce are hypothetical, not actual remote deployments/funding**. Native prefixes similarly project prior recipient balances, sender nonce and conservative fees; no remote mutation.

Governor initcode21564bytes/runtime18279; runtime matches prior audited fork exactly. Padded35325107 below actual block limit200000000 and total gas field2^32−1. Execution dimension2^24 is not a whole declared-gas cap ([prior primary-source review](../sc10-full-fork-budget-20261203/gas-model.json)). Remote estimate/eth_call success and prior fork PASS do **not** prove txpool admission, spare block resources, inclusion, spent gas or consensus finality. Osaka CLZ read probe also PASS; it alone does not prove all Amsterdam admission rules.

All17bootstrap/7demo role/history/K2/tip/lifecycle audits, full proposal contexts and gas estimates reused from3ef7e788: fee cap/native reserve values changed, not source/actors/nonces/contract actions/roles. No repeat full-fork/historical campaign. Anvil1.8.5 known21000 transfer-estimator defect remains; do not substitute it for remote207391. The final public preparation tool also binds basis bytes to immutable3ef7e788; its final-version offline replay is a test, not a new network observation.

## Six proposed native transactions

All from deployer `0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569`, legacy type0/chain11155111/data0x. Gas248870 fixed for every transfer; max gasPrice500000000wei. Actual human helper selects a fresh bounded quote, never raises cap or lowers approved gas. Fee reserve is124435000000000wei per transfer.

| Nonce | Role / recipient | valueWei | Gas | Fee reserve wei |
|---:|---|---:|---:|---:|
|0|A `0x0E0c689Ee084a070dB5159e2c0767b83e3f88b08`|484175500000000|248870|124435000000000|
|1|B `0x68C2050c27540AA9527bfaF99284C987B1df5332`|308821000000000|248870|124435000000000|
|2|C `0xF5e7EfcE7bb736c16b838cB80603751Eb84426AD`|214547000000000|248870|124435000000000|
|3|D `0x3502b790a92bd3e2F473466a51e2D60360b7fe12`|484175500000000|248870|124435000000000|
|4|funding `0x3d5078911c9Ae8e547499F6e288260F8765C797F`|85199500000000|248870|124435000000000|
|5|caller `0x1d00c05a2B6418cf99B728431e9EDfb405F29283`|461834500000000|248870|124435000000000|

Values total2038753000000000wei /0.002038753ETH;6fees746610000000000wei /0.00074661ETH. **Gross funding cash-out cap2785363000000000wei /0.002785363ETH.** Role funding is BUD holder, not native funder. No incoming topup or native-refund transactions are planned/required by this option; any new outgoing deployer transaction invalidates nonce/CREATE assumptions.

## Sender reserves and cumulative budget

Headroom is ceil20% **per transaction**, then summed; unchanged gas from the original packet.

| Sender | Campaign tx | Padded gas | Own gas reserve ETH at0.5gwei |
|---|---:|---:|---:|
|deployer|12|71709109|0.0358545545|
|A|3|968351|0.0004841755|
|B|2|617642|0.000308821|
|C|1|429094|0.000214547|
|D|3|968351|0.0004841755|
|funding|1|170399|0.0000851995|
|caller|2|923669|0.0004618345|

Recipient/outsider0outgoing positive-campaign tx; no gas reserve needed for this scope. Six funded actors each receive their full reserve because all were measured0. Deployment/delegation/demo stages still need separate authorization.

| Economic phase | Padded gas | Gas reserve wei | ETH at cap |
|---|---:|---:|---:|
|17bootstrap|73595884|36797942000000000|0.036797942|
|7demo|2190731|1095365500000000|0.0010953655|
|6native fees|1493220|746610000000000|0.00074661|
|**Total30tx**|**77279835**|**38639917500000000**|**0.0386399175**|

Funding values **redistribute** the other senders' gas reserves. Do not add them again to the economic total or add gross funding cash-out to all24campaign gas fees. Equivalently, deployer own12tx reserve35854554500000000 +gross funding outflow2785363000000000 =whole38639917500000000wei.

From measured0.05ETH: deployer remainder after6fundings at worst-case padded fees **0.047214637ETH**; after retaining its own12tx reserve, **0.0113600825ETH** remains. Not actual future balances or fees. At captured53wei quote the total padded-gas arithmetic is4095831255wei /0.000000004095831255ETH, not a future guarantee. No additional topup needed mathematically under this cap/gas/scenario; this is not permission to spend.

## Conditional deployment context

Real deployer nonce0 supports prefunds0–5 then CREATE6–10. Addresses remain identical to3ef7e788's six-prefund scenario; never reuse nonce0–4 predictions:

| Contract | Nonce | Conditional address |
|---|---:|---|
|GOV|6|`0x6319B44043aC4a3B57E679B69B0Ff0132e08E53f`|
|BUD|7|`0xB8b9a152081c00c86B291EABEfE937EB93ae693B`|
|Treasury|8|`0xe4FD9999462956C2141f1dF5b05a33b1E280DB16`|
|Timelock|9|`0xF883dC6c2878a6f789cBcb2dB6FE2dE9E52990E0`|
|Governor|10|`0x3D8A2ed0046cc83e6Fe2334aD50f65C5d3cf0739`|

[Exact public proposal contexts from simulation](../sc10-full-fork-budget-20261203/run-20261203T153531260Z/proposal-candidates.json) remain review candidates: Executed A+B700For/1000BUD and Defeated D100For<200. Real snapshot/deadline/ETA will be observed on chain, not copied from simulated timestamps. All actual manifest/addresses/startBlock/backend registration fields stay pending; no fork addresses imported into backend config.

## Human-only tools and remaining gates

[Preparation tool](../../../scripts/prepare_sepolia_native_funding.mjs) uses explicit read-only method allowlist, fixed cap, exact source/artifact/basis/public-map bindings, NEW output only. [Funding helper](../../../scripts/fund_sepolia_native.mjs) is new, distinct from the10unchanged reviewed e17 modules and old01fe9d0 account toolkit. It checks exact toolkit HEAD/clean tracked files, same10module bytes, public raw hashes, explicit owner attestations/authority reference and5minute validity before secret load. It unlocks **only the deployer** after public preflight and NEW fsynced journal, via anonymous pipe FD3 and owned private Linux paths/0600 encrypted key with normalized address/KDF bounds.

Fixed signed identity/type0/chain/value/nonce/gas/fee, fresh code/balance/latest-pending nonce/fee/basefee/gas/anchor gates run before each send and after asynchronous signing/persistence. Approved gas never shrinks. Source submitSignedTransaction persists signed hash before possibly ambiguous send; unchanged canonical K2 confirmation/membership checks apply. Partial journal/receipts persist. Existing journal, ambiguity, reorg, hash mismatch, expiry or drift =>STOP/RECONCILE, **no automatic resend/resume**. Five-minute validity can expire mid-batch;6canonical K2 transfers are not guaranteed to complete inside it.

[Synthetic tests](../../../tests/sepolia-native-funding.test.mjs) use only fake RPC, ephemeral keys and explicitly created disposable encrypted fixtures; never real wallet/loader inputs. [Validation output](validation.txt) and [synthetic test output](funding-tests.tap) distinguish these from104actual read-only requests. CLI help was observed without invoking secret load/send. Automated checks are not human peer review or live authority.

[Unexecuted human commands](human-commands.md). Before any future live run, human must finalize exact fresh packet/hash/helper source/cap/budget/deadline/recipients/context, explicit funding authorization, off-machine backup acknowledgement/completion and **exclusive-use confirmation**. Local backup only BACKUP_VERIFIED human-reported; off-machine/exclusive-use currentlyPENDING, flags are not preconfirmed. New signing helper peer review alsoPENDING. No self-approval or #20 closure.

## Verification history

[Initial synthetic run](funding-tests.initial.spec.txt):81PASS/9FAIL, exit1. The9failures were test-fixture code assuming lowercase `crypto`; ethers6.17 encryption emits `Crypto`. Production loader already supports both. Fixture now follows the returned casing; password/address/path/KDF/secrecy assertions remain intact. No production guard, timeout, fee/gas cap or confirmation changed for this correction. Final rerun/output is recorded separately above.

The [existing SC10 offline workflow](../../../.github/workflows/sepolia-account-preparation.yml) now includes both new scripts/new regression file in its path filter, syntax checks and a separate synthetic native-funding test step. Original offline account tests remain unchanged. This is CI wiring preparation, not an observed GitHub/Dev-push CI result.

Additional secret-boundary hardening: ethers6.17 `spelunk` selects the first case-insensitive field, whereas direct JSON access could select another. The new reader rejects duplicate-case root/crypto/KDF/cipher-parameter names before decryption; otherwise a second `Crypto` or `N` could evade checked KDF bounds. Three disposable adversarial cases supplement the original90; [post-hardening verification](funding-tests.kdf-boundary.tap). Only the new helper changes, not10reviewed e17 modules or KDF bounds.
