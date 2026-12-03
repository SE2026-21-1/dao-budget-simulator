# SC10 — actual public map and conditional read-only observations

**PUBLIC MAP VERIFIED / READ-ONLY COMPLETE; #20 STILL OPEN/BLOCKED.** Deployment preparation e17ef61a8a51518005c38b0808cdc06fe7a68bbf unchanged. No private directory/keystore/config/password/signer loader accessed, no signing/transfer/deploy/broadcast/repin or live-system change.

## Provenance and actual commands

Authorized input only: `/home/ptdung/dao-sepolia-public-20261203/accounts.json`. [Raw public copy](accounts.json) SHA256 **edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d** matches human-provided digest. [Independent public verification](map-validation.json): exact five-field schema, owner dung0611, chain string11155111, exact e17 source, exact nine roles, checksum-valid distinct nonzero addresses.

[Human validation claim](human-validation.json): OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED / VALIDATION_EXIT0, custodian selected dung0611. Human execution timestamp not supplied; agent did **not** rerun unlock/normalization/export/validation. Backup and exclusive-use explicitly PENDING, not inferred from PASS.

Read complete current #20/comments. Existing conditional grant [7250076551](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7250076551) becomes applicable after valid public map; latest body/TV1 comments explicitly do not extend it to estimates/fees/eth_call/fork/sign/fund/broadcast. Exact approved endpoint: https://ethereum-sepolia-rpc.publicnode.com.

Executed on Node24.15.0 with locked ethers6.17.0: temporary public-only measurement driver (`node --use-env-proxy /tmp/sc10-public-measure-20261203.mjs`), **exit0**. It reads only the authorized public map, independently validates it, then allowlists four RPC methods. Driver removed after evidence capture; [rpc-exchanges.json](rpc-exchanges.json) retains complete actual requests/results/UTC windows, [observations.json](observations.json) retains decoded decimal strings. No measurement was rerun merely to confirm it.

## Measured results and limits

Window **2026-12-03T09:29:17.849Z–09:29:19.377Z**. Chain11155111 verified before/after;32JSON-RPC method calls across7HTTP requests, only eth_chainId/eth_getBlockByNumber/eth_getBalance/eth_getTransactionCount.

- Captured tip12262268; fixed H=tip−2 = **12262266 / 0xbb1b7a**, hash **0xbbaf6f2d842ad6371da47f058856470480843da969d8236b5b69ebcc14c62364**.
- H block timestamp2026-12-03T09:28:48Z. Canonical H/hash reread after probes: PASS. H has two descendants at captured tip; this is not consensus-finalized proof.
- Balances requested using fixed H number, UTC09:29:18.761–18.931. Hash checked before/after, not EIP1898 atomic/proof verification.
- Latest/pending nonces requested as literal latest/pending in one batch, UTC09:29:18.931–19.077. Per-response execution times/latest block numbers unknown; not an atomic snapshot or global-mempool proof. Pending0 does not prove no transaction exists elsewhere.
- Single public provider; no independent provider consensus. No account code/EOA proof requested. All values below are **measured zero at these bounds**, not UNKNOWN; no claim they remain zero later.

| Role | Address | Balance wei at H | Latest nonce | Pending nonce |
|---|---|---:|---:|---:|
| A | 0x0E0c689Ee084a070dB5159e2c0767b83e3f88b08 |0|0|0|
| B | 0x68C2050c27540AA9527bfaF99284C987B1df5332 |0|0|0|
| C | 0xF5e7EfcE7bb736c16b838cB80603751Eb84426AD |0|0|0|
| D | 0x3502b790a92bd3e2F473466a51e2D60360b7fe12 |0|0|0|
| funding | 0x3d5078911c9Ae8e547499F6e288260F8765C797F |0|0|0|
| deployer | 0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569 |0|0|0|
| caller | 0x1d00c05a2B6418cf99B728431e9EDfb405F29283 |0|0|0|
| recipient | 0x8388AecB12F01862Df208F424f781d276927cb2F |0|0|0|
| outsider | 0x07032517510d2287830113311dcbaC17fD0d7Fd0 |0|0|0|

## Current public packet

[Custody](custody.json) and [native funding](native-funding.json) are instantiated from existing generic templates, which remain reusable/unchanged. Both bind actual raw-map SHA256 and explicitly are not loader inputs. Selected custodian and reported validation are classified as human claims. Backup/exclusive-use/signing authorization pending. Native ETH preparation responsible dung0611; actual funder address/source UNKNOWN. Role funding holds BUD, not automatically native ETH funder. Required budget/deficits unknown even though balance is measured0.

## Faucet research — no claim submitted

[Source observations](faucet-sources.json) distinguish live public UI and official text; no address filled/submitted, login, CAPTCHA solving, wallet connection, signature or faucet claim performed.

| Official source | Observed conditions | Human action / limitation |
|---|---|---|
| [Google Cloud](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) | Live UI offers0.05SepoliaETH and Sign in; FAQ rate-limits Google Account/address, variable per network;0.001mainnetETH may be an anti-abuse check | Human uses own Google account if prompted, public destination address, handles any CAPTCHA. No guarantee of eligibility/drip; do not follow unrelated token banner |
| [Alchemy](https://www.alchemy.com/faucets/ethereum-sepolia) | Official page0.1ETH/24h, no Alchemy account required;>=0.001mainnetETH plus sufficient mainnet activity and low testnet balance required | New bootstrap addresses may not qualify; no mainnet balance/activity was queried. Do not buy/move mainnet ETH merely to qualify. Human handles any challenge/claim |
| [Chainlink](https://faucets.chain.link/sepolia) | Live UI has Ethereum Sepolia native0.5ETH option, separate LINK, Connect/Continue | Human selects native ETH on Ethereum Sepolia, not LINK/Base/OP/ZKsync. Later login/CAPTCHA/rate gates unobserved; wallet connection may be needed. No keystore import into faucet/chat or blind signature |
| [QuickNode](https://faucet.quicknode.com/ethereum/sepolia) | Official URL found; direct reader HTTP403/bot protection | Current drip/eligibility UNKNOWN; optional human browser check, no bypass |

Prefer public-address-only flow where possible. Human may request native ETH for deployer first (largest planned sender), but one drip is not budget sufficiency. Do not mass-claim/bypass rate limits or send mainnet assets. Provide selected source and public incoming tx hash after human action; actual funds/readiness still need fresh authorized observation.

## Gas / fee review — prepared, NOT executed

[gas-review.json](gas-review.json) binds exact source/map/current anchor and describes the request scope. Offline ContractFactory construction only (`node /tmp/sc10-gas-review-20261203.mjs`), **exit0**; no signer or network. [First GOV constructor request](estimate-gov.request.json) contains real public A/B/C/D and exact pinned artifact initcode9860bytes. [Legacy gas-price request](fee-quote.request.json) is eth_gasPrice. These two methods are **NOT GRANTED/NOT RUN**; do not treat stored JSON as observed estimate/quote.

| Sender | Bootstrap tx | Demo tx | Gas / fee cap / required ETH / deficit |
|---|---:|---:|---|
| deployer |12:5creations+5grants+2renounces|0|UNKNOWN|
| funding |1:BUD seed|0|UNKNOWN|
| A |1:delegate|2:create+vote Executed|UNKNOWN|
| B |1:delegate|1:vote Executed|UNKNOWN|
| C |1:delegate|0|UNKNOWN|
| D |1:delegate|2:create+vote Defeated|UNKNOWN|
| caller |0|2:queue+execute|UNKNOWN|
| recipient |0|0|N/A outgoing gas for planned positive campaign|
| outsider |0|0|N/A positive campaign; actual negative tx separate scope|

Total17bootstrap+7demo; native funding sender/transfer count/costs separate UNKNOWN. After authorized estimates, gasLimit_i=ceil(estimate_i*1.20); per-sender requirement sums padded gas × approved legacy gas-price cap plus separately approved native value/reserve. Deficit=max(0,requirement−fresh balance). No arbitrary allocation from historical0.12ETH/1gwei planning.

**Permission packet to review:** explicitly allow eth_estimateGas for first GOV creation, no state overrides, and eth_gasPrice on approved PublicNode, tied to e17/map hash/fresh H/hash/validity window. Zero balance may legitimately prevent estimation; do not fake funds. Remaining deployments/calls depend on future state, not standalone estimates against undeployed addresses. Any stateful fork/simulation needs separate scope. Do not run pinned preflight_sepolia.mjs as quote-only: it creates a fork, impersonates, modifies fork balances and sends local transactions.

Only after that separate grant and refreshed request/anchor, these are the proposed commands for review, **NOT commands executed by agent**:

```bash
# REVIEW ONLY: grant + refreshed packet required; no signing/transfer authorization.
set -euo pipefail
set -o noclobber
PACKET=/tmp/dao-sc10-public-readiness-20261203/docs/evidence/sc10-public-readiness-20261203
curl --fail-with-body --silent --show-error \
  -H 'Content-Type: application/json' --data-binary "@$PACKET/fee-quote.request.json" \
  https://ethereum-sepolia-rpc.publicnode.com > "$PACKET/fee-quote.NEW-response.json"
curl --fail-with-body --silent --show-error \
  -H 'Content-Type: application/json' --data-binary "@$PACKET/estimate-gov.request.json" \
  https://ethereum-sepolia-rpc.publicnode.com > "$PACKET/estimate-gov.NEW-response.json"
```

## Independent backend preparation

[Backend readiness](backend-readiness.json), [build log](backend-build.txt): existing exact appad92 checkout locked dependencies reused, `npm run build` **exit0**, no service start/migration/DB write. Workstation psql/pg_isready/initdb NOT_INSTALLED; do not install server/services or infer remote PG absent. Contract artifact preparation remains exacte17, not app source.

[VM observation](backend-host-readonly.txt) now **running** at2026-12-03T09:38:21Z, superseding earlier shut-off observation. [SSH read-only attempt](backend-ssh-readonly.txt) exit255: strict host-key trust missing in global known_hosts. Used -F/dev/null, IdentityFile=none, no user private SSH files; did not bypass host verification or execute remote command. Operator provides approved public host key/fingerprint/access path or sanitized read-only health report. No restart/change to Anvil/DB/volumes/tunnel/domain.

[Registration readiness](../../examples/sepolia-registration.pending.json) now binds actual accounts digest only. Contract addresses/startBlock/name/generatedDBid/publicationH/hash remain null; RPC observation H is not deployment/API publication H. [Existing runbook](../../be06.md#sepolia-issue20--chuẩn-bị-ứng-dụng-không-chạy-deployment): BE06 raw config4roles; API needs5metadata roles including governance_token and verified governance_config. Actual manifest/registration/worker/PostgreSQL/API acceptance remains pending; no Anvil substitutions.

## Remaining human work / final verification

1. Confirm backup and exclusive-use separately for6bootstrap plus caller; no secrets or backup files.
2. Select native faucet/funder/source, handle login/CAPTCHA manually, return public source/receiving tx hash. Current observed seven senders unfunded; numerical budget still unknown.
3. Review explicit estimate/fee-only grant; separate later numeric budget/funder/signing/transfer/deployment authorization. No implied authority from validation.
4. Supply trusted public backend host fingerprint/authorized access; actual manifest and isolated target DB still required before application startup.

[Final packet validation](validation.txt) checks raw checksum, allowed RPC method audit, decoded responses/time anchors, human-claim/PENDING separation, sender arithmetic and complete first-constructor encoding, pending registration fields, Bash syntax-only and links. It performs no new RPC or private unlock. Historical/sealed evidence unchanged; no issue closure/release/production change.
