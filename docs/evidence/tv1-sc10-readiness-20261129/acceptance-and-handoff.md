# SC10 — checklist sau authorization, chưa có testnet evidence

Status: **PENDING_ACTUAL_DEPLOYMENT**. Không có actual contract address, proposal ID, request ID, operation ID, txHash hoặc receipt được điền trong tài liệu này. Con số bên dưới là expected configuration. Không chạy lệnh deployment/governance trong task review.

## Execution grant trước khi operator chạy

- [ ] Exact executable source `e17ef61a8a51518005c38b0808cdc06fe7a68bbf` được user + owner xác nhận cho execution; preparation acceptance không thay execution grant.
- [ ] Exact public-map file checksum SHA256,9addresses đúng schema/distinct/nonzero/source/chain; signers tương ứng, custody/backup/exclusive use và caller readiness có người xác nhận.
- [ ] Native ETH funder, actual-map H/hash, chain/genesis, per-sender canonical balance, latest/pending nonce, fee quote/estimates/headroom và funding plan đã nhận. Không có pending ngoài campaign.
- [ ] Final fee cap, bootstrap/demo/native-funding budget và phạm vi giao dịch được phê duyệt;0.12ETH/1gwei hiện chỉ planning.
- [ ] Operator có new output/journal ngoài Git, quyền file phù hợp, chỉ một process; validity window và stop/reconcile rules được chốt. Không đưa private paths/keystore/password lên issue.
- [ ] Authorization phân biệt read-only, funding, signing và broadcast; TV1 không kế thừa conditional RPC grant của TV4. Nếu chỉ cho chain/balance/nonce thì không tự chạy eth_call/eth_estimateGas.

Lệnh runbook đã đối chiếu7flags với parser, **không thực thi**:

```bash
node scripts/deploy_sepolia.mjs \
  --accounts "$ACCOUNTS" --keystores "$KEYSTORES" --output "$NEW_MANIFEST" \
  --approve-chain 11155111 --approve-source "$APPROVED_SHA" \
  --max-fee-wei "$APPROVED_FEE_CAP" --max-total-cost-wei "$APPROVED_TOTAL_BUDGET"
node scripts/check_roles_sepolia.mjs --manifest "$NEW_MANIFEST"
```

Không chạy check-roles với manifest giả. Khi ambiguous send/receipt, giữ nguyên journal/source/chain, reconcile bằng hash local + sender + nonce + canonical receipt với custodian; không tự resend, resume hoặc rerun. Partial renounce không có guarantee phục hồi tổng quát; có thể phải redeploy sau quyết định mới.

## Deployment và privilege transitions

- [ ] GOV(A,B,C,D) → BUD(funding) → Treasury(BUD,deployer) → Timelock(120,[],[],deployer) → Governor(GOV,Treasury,Timelock).
- [ ]5grants: Treasury spender/admin cho Timelock; Timelock proposer/executor/canceller cho Governor. Deployer ban đầu chỉ bootstrap admin; không tự có spending/proposing/executing role.
- [ ] Pre-renounce full role/operation/receipt/history audit ở H=head−2 và tip; persist report; lặp toàn gate ngay trước first renounce. Treasury chưa seed, không có bootstrap operation kể cả đã canceled/Done. Không chỉ kiểm hasRole positive.
- [ ]2renounces của deployer: Treasury DEFAULT_ADMIN_ROLE và Timelock DEFAULT_ADMIN_ROLE; receipts đúng identity/status/K2.
- [ ] Final pre-funding audit;4self-delegations; audit lại; funding.transfer10000BUD; final audit K2 + tip. Không mô tả revoke/cleanup đã chạy: code dừng khi history/role bất thường, không tự sửa để vượt gate.
- [ ]17bootstrap receipts và journal records CONFIRMED_K2; manifest DEPLOYED_K2/modeSEPOLIA. Canonical recheck giữ anchor.

## Scenario A — Executed (5transactions)

- [ ] Cùng actual deployment, source/config/roles đã nhận. A/B self-delegated và không có GOV transfer/delegation ngoài kế hoạch làm sai expected snapshot weights.
- [ ] A propose một Treasury.disburse(requestId,recipient,1000×10^18), target đúng Treasury, native values=[0]. requestId unique với khoản chi trước; giữ nguyên exact UTF8 description bytes/Unicode/whitespace.
- [ ] Dựng lại descriptionHash=keccak256(UTF8(description)); proposalId=uint256(keccak256(abi.encode(address[],uint256[],bytes[],bytes32))). Đối chiếu hashProposal và ProposalCreated.
- [ ] Ghi snapshotS và deadlineD từ contract/events. Active chỉ khi clock>S và clock<=D. Chờ thời gian thật; không warp.
- [ ] Tại snapshotS: getPastVotes(A,S)=400GOV, B=300GOV; getPastTotalSupply(S)=1000GOV. Tính independent quorum từ historical supply×quorumNumerator(S)/quorumDenominator, rồi so Governor.quorum(S)=200GOV; không dùng quorum cần kiểm làm oracle.
- [ ] A For + B For,2vote receipts/weights; For700,Against0,Abstain0. Sau clock>D: stateSucceeded, For+Abstain>=200 và For>Against.
- [ ] Caller queue qua Governor; salt=bytes20(Governor) right-pad12zero XOR descriptionHash; predecessorZeroHash; operationId=hashOperationBatch(targets,values,calldatas,predecessor,salt). Nối ProposalQueued/CallScheduled/CallSalt, ETA=queue block.timestamp+120.
- [ ] Chờ actual timestamp>=ETA. Timelock Ready vẫn khác Governor Queued. Caller execute qua Governor; receipt status1,K2 và membership canonical; stateExecuted, operationDone, requestPaid=true.
- [ ] Đối chiếu Treasury balance tại anchored before/after:10000→9000BUD; recipient delta+1000BUD. BudgetDisbursed và BUD Transfer cùng tx/request/recipient/amount chỉ biểu diễn **một khoản chi**. Không cộng thêm debit từ BudgetDisbursed.

## Scenario B — Defeated (2transactions)

- [ ] D có100GOV delegated và historical threshold50 để propose payload hợp lệ với requestId khác. Ghi exact description, calldata, IDs, S/D.
- [ ] Chờ Active; D voteFor100GOV theo snapshot. Historical supply/numerator/denominator độc lập cho quorum200; For+Abstain100<200 dù For>Against0.
- [ ] Sau deadline thật: stateDefeated. Không có receipt tự động đổi state; evidence là create/vote receipts + historical state/votes/quorum observations ở canonical H/hash sau deadline.
- [ ] Không queue/execute transaction; không operation scheduled, không payout, paidRequests(requestId)=false. Treasury/recipient before-after unchanged. Nếu thực hiện sauA thì Treasury vẫn9000BUD.
- [ ] Negative eth_call mô phỏng queue/execute/direct Treasury/Timelock chỉ khi authorization bổ sung cho methods này phù hợp. Không gửi revert transaction để làm evidence hoặc tiêu budget ngoài scope.

## Evidence schema của mỗi scenario

Tách `expected` và `observed`; hiện toàn bộ observed là **MISSING**. Required fields:

| Nhóm | Public fields cần nhận |
|---|---|
| Scope | chainId, authorizedSource, publicMapSha256, deploymentName/id, Governor/Treasury/GOV/BUD/Timelock addresses |
| Proposal | proposalId decimal string, requestId bytes32, exact description/UTF8 bytes, targets/values/calldatas, descriptionHash, snapshotS, deadlineD |
| Transaction | action, sender, txHash, receipt status, blockNumber/hash/timestamp, transactionIndex, K2 observation head, canonical membership |
| Raw log | contract address, txHash, blockNumber/hash, transactionIndex, logIndex, topics, data, removed=false |
| Voting | historical supply/numerator/denominator, independently expected quorum, archived Governor quorum, For/Against/Abstain, historical voter weights |
| Operation | computed operationId, whether actually scheduled, predecessor, salt, queue timestamp, ETA, Timelock status, Governor state |
| Ledger | Treasury/recipient BUD balances before-after, base units, paid flag, Transfer/BudgetDisbursed correlation and one-debit result |
| Observation | read-only method/params allowed by grant, canonical H/hash/timestamp and recheck; S differs from publicationH and ETA |

Không đổi monetary/uint256 quantities sang JavaScript Number; dùng decimal integer strings và BigInt/ABI coding. K2 là2descendants, không consensus finality. Observations tại một H cần cùng block hash; before/after snapshots có anchors riêng rõ ràng.

## Manifest checklist

- [ ] Actual schema `dao-budget-sepolia-governance-v1`, modeSEPOLIA/statusDEPLOYED_K2; chain11155111, fixed network/genesis/K2, exact source và10testnet-module hashes/provenance.
- [ ] Exact account map embed và checksums đối chiếu execution packet. Script kiểm map deep equality, **không tự lưu raw account-map SHA256 field**; seal/checksum ở sidecar authorization/evidence phải do owner/TV1 xác nhận. Không nói checksum gate đã tự động được script chứng minh.
- [ ] Five contracts distinct/nonzero, match creation receipt/address/deployer/initcode+constructor/value0; deployment blocks/tx hashes/canonical receipts/status1/K2, scanFromBlock đúng min deployment block.
- [ ] ABI versions/artifact hashes/compiler settings/source closure đúng artifact inventory. Compare code ngoài đúng immutable ranges, kiểm immutable getters thực tế, retain compiler metadata. Runtime template hash không là actual deployed runtime hash.
- [ ] Config, timestamp clocks, supply/decimals, threshold/quorum/timing, contract links đúng. preRenounceRoleCheck/preFundingRoleCheck/finalroleCheck và operation history không còn bootstrap privilege/operations; kiểm H−K và tip.
- [ ]17transaction records/lifecycle identities nhất quán; source/map/journal/manifest public sanitized checksum seal. Deployment name/id do nhóm/TV2 chốt trong sidecar/DB metadata; deployment script không tự tạo DB deployment_id.

## TV2 handoff

TV4 bàn giao actual manifest, map checksum, complete canonical receipts/raw logs/block anchors, scanFromBlock, full compiler ABIs + hashes, versions, configuration và K2. TV2 đăng ký tên deployment và **actual returned numeric deployment_id** trong DB, không đoán ID từ file hoặc frontend name.

Raw worker config hỗ trợ4roles: governor / timelock / treasury / budget_token (đọc `indexer/config.ts:26–83`, ABI registry). GOV ABI/contract metadata vẫn phải cấp để API/projection kiểm supply/voting/config; không tự thêm GOV vào4raw-log roles. Existing `export_local_handoff.mjs:17–21` giữ local loopback guard; **không chạy hoặc sửa nó thành exporter Sepolia**. TV2/TV4 tạo public sidecar/config từ actual manifest theo pipeline đã có, xác minh trước launch. Chưa claim raw-manifest drop-in consumer compatibility hoặc actual API publicationPASS.

TV2 phụ trách receipt→indexer→SQL→API, K/reorg/recovery và sameH; TV1 đối chiếu governance/quorum/ledger. API publicationH/hash/revision phải match registered deployment; không dùng sample fixture responses thành actual chain data.

## TV3 handoff

Public chain11155111, RPC PublicNode, deploymentName/API scope doTV2chốt, five actual addresses/ABIs, explorer https://sepolia.etherscan.io, actual proposal IDs/txHashes và expected balances/states sau acceptance. `frontend/src/chain/config.ts` đọc VITE_CHAIN_ID/RPC/API_BASE_URL/DEPLOYMENT_ID/GOVERNOR_ADDRESS/TREASURY_ADDRESS/GOV_TOKEN_ADDRESS/BUD_TOKEN_ADDRESS/TIMELOCK_ADDRESS/EXPLORER_URL; source hỗ trợ generic chain config. Đây chỉ static interface review, không live FE acceptance.

TV3 cập nhật runtime config của deployment được cấp quyền riêng; không sửa receiver hiện có hoặc lấy fixture/Anvil addresses thay Sepolia. TV1 không sửa frontend/production API/indexer implementation trong lượt này.
