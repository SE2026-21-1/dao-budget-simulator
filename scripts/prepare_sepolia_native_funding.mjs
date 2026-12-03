#!/usr/bin/env node
// Public inputs + allowlisted read-only RPC only. This program cannot sign or send.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAddress, getCreateAddress, toQuantity } from 'ethers';
import { loadProject } from './governance_local.mjs';
import { SEPOLIA, requireSepolia, validateRoleMap } from './governance_sepolia.mjs';
import { options } from './sepolia_cli.mjs';

const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const MAP_SHA = 'edfcd6e5de9d3368fd5e07190b4f47639829656e329da4e03fe604df19a9c87d';
const BASIS_COMMIT = '3ef7e788dfd43764c7f9236a9d0467e03545ae51';
const BASIS_PATH = 'docs/evidence/sc10-full-fork-budget-20261203/run-20261203T153531260Z';
const CAP = 500000000n;
const ORDER = ['A', 'B', 'C', 'D', 'funding', 'caller'];
const ALLOWED = new Set(['web3_clientVersion', 'eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber',
  'eth_getBalance', 'eth_getTransactionCount', 'eth_getCode', 'eth_gasPrice', 'eth_call', 'eth_estimateGas']);
const sha = value => createHash('sha256').update(value).digest('hex');
const padded = gas => (BigInt(gas) * 120n + 99n) / 100n;
const help = 'Usage: node scripts/prepare_sepolia_native_funding.mjs --deployment-root <exact-e17-checkout-with-artifacts> --accounts <authorized-public-accounts.json> --basis <full-fork-success-run-directory> --output <NEW-public-directory>\nREAD-ONLY only; fixed0.5gwei proposal, no spend authority. Existing output is refused. Source/map/gas drift fails closed; no automatic cap or gas adjustment.';

export async function prepareNativeFunding({ deploymentRoot, accountsPath, basis, output }) {
  assert.equal(process.versions.node, '24.15.0', 'Use pinned Node24.15.0');
  deploymentRoot = resolve(deploymentRoot); basis = resolve(basis); output = resolve(output);
  // Nonrecursive exclusive directory reservation preserves partial failures for reconciliation.
  await mkdir(output, { mode: 0o755 });
  const save = (name, value) => writeFile(join(output, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  const report = { format: 'dao-budget-half-gwei-refresh-v1', status: 'PREPARING_READ_ONLY', startedAt: new Date().toISOString(),
    deploymentSource: SOURCE, accountsSha256: MAP_SHA, endpoint: SEPOLIA.rpc, feeCapWei: String(CAP), remoteMutations: 0,
    scope: 'Preparation/explicit hypothetical state execution; not mempool inclusion, actual funding/deployment or spending authority.' };
  let requestId = 0;
  const rpc = async (method, params = []) => {
    assert.ok(ALLOWED.has(method), 'Remote method not permitted');
    const request = { jsonrpc: '2.0', id: ++requestId, method, params };
    const wire = JSON.stringify(request), startedAt = new Date().toISOString();
    const response = await fetch(SEPOLIA.rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: wire, redirect: 'error', signal: AbortSignal.timeout(15000) });
    const payload = await response.json();
    await appendFile(join(output, 'remote-exchanges.jsonl'), JSON.stringify({ endpoint: SEPOLIA.rpc, startedAt,
      finishedAt: new Date().toISOString(), request, response: payload, httpStatus: response.status, wireRequestSha256: sha(wire) }) + '\n');
    assert.equal(response.status, 200, 'Read-only RPC HTTP failure');
    assert.equal(payload.jsonrpc, '2.0'); assert.equal(payload.id, request.id);
    assert.ok(!payload.error && Object.hasOwn(payload, 'result'), 'Read-only RPC rejected request; inspect public evidence');
    return payload.result;
  };
  try {
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: deploymentRoot, encoding: 'utf8' }).trim(), SOURCE);
    execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], { cwd: deploymentRoot });
    const raw = await readFile(accountsPath); assert.equal(sha(raw), MAP_SHA);
    const map = JSON.parse(raw), accounts = validateRoleMap(map, SOURCE);
    assert.equal(map.signerOwner, 'dung0611');
    await writeFile(join(output, 'accounts.json'), raw, { flag: 'wx' });
    const project = await loadProject(deploymentRoot);
    // The caller cannot substitute a claimed PASS report with different gas/calldata/provenance.
    for (const name of ['artifact-provenance.json', 'report.json']) {
      const approved = execFileSync('git', ['show', `${BASIS_COMMIT}:${BASIS_PATH}/${name}`],
        { cwd: fileURLToPath(new URL('../', import.meta.url)) });
      assert.ok(approved.equals(await readFile(join(basis, name))), 'Basis differs from immutable full-fork packet');
    }
    const provenance = JSON.parse(await readFile(join(basis, 'artifact-provenance.json')));
    assert.equal(project.provenance.sourceCommit, SOURCE);
    assert.deepEqual(project.provenance.sourceHashes, provenance.sourceHashes);
    for (const [name, prior] of Object.entries(provenance.artifacts)) {
      assert.equal(project.provenance.artifacts[name].sha256, prior.sha256);
    }
    await save('artifact-provenance.json', project.provenance);
    const prior = JSON.parse(await readFile(join(basis, 'report.json')));
    assert.equal(prior.status, 'FULL_DISPOSABLE_FORK_SIMULATION_COMPLETE_NOT_ACTUAL_TESTNET_ACCEPTANCE');
    assert.equal(prior.sourceCommit, SOURCE); assert.equal(prior.accountsFileSha256, MAP_SHA);
    assert.equal(prior.steps.length, 30);
    for (const step of prior.steps) assert.equal(String(padded(step.remoteEstimate)), step.paddedGas);
    const steps = prior.steps.filter(s => s.category === 'BOOTSTRAP' || s.category === 'DEMO');
    const senderReserves = Object.fromEntries(Object.entries(accounts).map(([role, address]) => {
      const selected = steps.filter(s => s.request.from.toLowerCase() === address.toLowerCase());
      const gas = selected.reduce((n, s) => n + BigInt(s.paddedGas), 0n);
      return [role, { address, transactions: selected.length, paddedGas: String(gas), reserveWei: String(gas * CAP) }];
    }));
    assert.equal(Object.values(senderReserves).reduce((n, s) => n + BigInt(s.paddedGas), 0n), 75786615n);
    await requireSepolia(rpc);
    report.clientVersion = await rpc('web3_clientVersion');
    const tip = BigInt(await rpc('eth_blockNumber')), tag = toQuantity(tip - 2n);
    const anchor = await rpc('eth_getBlockByNumber', [tag, false]);
    assert.equal(BigInt(anchor.number), tip - 2n); assert.match(anchor.hash, /^0x[0-9a-f]{64}$/i);
    report.anchor = { number: String(BigInt(anchor.number)), hash: anchor.hash, timestamp: String(BigInt(anchor.timestamp)),
      gasLimit: String(BigInt(anchor.gasLimit)), baseFeePerGas: String(BigInt(anchor.baseFeePerGas)) };
    report.observedTip = String(tip);
    report.measurements = [];
    for (const [role, address] of Object.entries(accounts)) {
      const balanceWei = String(BigInt(await rpc('eth_getBalance', [address, tag])));
      const latestBalanceWei = String(BigInt(await rpc('eth_getBalance', [address, 'latest'])));
      const anchorNonce = String(BigInt(await rpc('eth_getTransactionCount', [address, tag])));
      const latest = String(BigInt(await rpc('eth_getTransactionCount', [address, 'latest'])));
      const pending = String(BigInt(await rpc('eth_getTransactionCount', [address, 'pending'])));
      const code = await rpc('eth_getCode', [address, tag]);
      const latestCode = await rpc('eth_getCode', [address, 'latest']);
      report.measurements.push({ role, address, balanceWei, latestBalanceWei, anchorNonce, latest, pending, code, latestCode,
        observedAt: new Date().toISOString(), limit: 'Balance/code at canonical H and independent latest reads; pending nonce is this provider view, not a global mempool guarantee.' });
      assert.equal(code, '0x'); assert.equal(latestCode, '0x');
      assert.equal(anchorNonce, '0'); assert.equal(latest, '0'); assert.equal(pending, '0');
      assert.equal(balanceWei, latestBalanceWei, 'Balance drift requires reconciled public packet');
      assert.equal(balanceWei, role === 'deployer' ? '50000000000000000' : '0', 'Balance drift: do not silently change funding values');
    }
    report.createPlan = [];
    for (const [index, name] of ['GOV', 'BUD', 'Treasury', 'Timelock', 'Governor'].entries()) {
      const nonce = 6 + index, address = getCreateAddress({ from: accounts.deployer, nonce });
      assert.equal(address, prior.contracts[name].address);
      const code = await rpc('eth_getCode', [address, tag]);
      const balance = await rpc('eth_getBalance', [address, tag]);
      const accountNonce = await rpc('eth_getTransactionCount', [address, tag]);
      assert.equal(code, '0x'); assert.equal(BigInt(balance), 0n); assert.equal(BigInt(accountNonce), 0n);
      report.createPlan.push({ contract: name, nonce: String(nonce), address, actualCodeAtH: code, classification: 'CONDITIONAL_NOT_ACTUAL_MANIFEST' });
    }
    const initialBalance = BigInt(report.measurements.find(m => m.role === 'deployer').balanceWei);
    let projectedBalance = initialBalance;
    const override = {}, transfers = [];
    report.fundingChecks = [];
    for (const [index, role] of ORDER.entries()) {
      const value = BigInt(senderReserves[role].reserveWei);
      const request = { from: accounts.deployer, to: accounts[role], value: toQuantity(value), nonce: toQuantity(index), gasPrice: toQuantity(CAP), data: '0x' };
      const state = structuredClone(override);
      const params = [request, tag, state];
      const estimate = BigInt(await rpc('eth_estimateGas', params));
      assert.equal(estimate, 207391n, 'Gas changed: preserve old gas limits and stop for review, do not adjust automatically');
      const gas = 248870n; assert.equal(padded(estimate), gas); assert.ok(gas <= BigInt(anchor.gasLimit));
      assert.equal(await rpc('eth_call', [{ ...request, gas: toQuantity(gas) }, tag, state]), '0x');
      const row = { role, from: accounts.deployer, to: accounts[role], valueWei: String(value), nonce: String(index), gasLimit: String(gas), gasEstimate: String(estimate) };
      transfers.push(row);
      report.fundingChecks.push({ ...row, paddedCall: 'PASS', projectedBalanceBeforeWei: String(projectedBalance),
        overrides: state, assumption: 'Independent read-only prefix simulation; prior recipient reserves and sender nonce/balance reflect hypothetical completed transfers at worst-case capped fee. No remote funding occurred.' });
      projectedBalance -= value + gas * CAP;
      override[accounts.deployer] = { balance: toQuantity(projectedBalance), nonce: toQuantity(index + 1) };
      override[accounts[role]] = { balance: toQuantity(value) };
    }
    // Only Governor needs a refreshed heavy-call/admission check. Reuse the old audited prestate,
    // replacing synthetic ETH balances with the new conservative funded prefix; do not rerun24tx.
    const gov = prior.steps.find(s => s.category === 'BOOTSTRAP' && s.paddedGas === '35325107');
    const govStateBytes = await readFile(join(basis, gov.stateOverrideRef));
    assert.equal(gov.stateOverrideRef, 'overrides/' + sha(govStateBytes) + '.json');
    const govState = JSON.parse(govStateBytes);
    const firstFour = prior.steps.filter(s => s.category === 'BOOTSTRAP').slice(0, 4).reduce((n, s) => n + BigInt(s.paddedGas), 0n);
    for (const role of ['deployer', ...ORDER]) {
      const key = Object.keys(govState).find(a => a.toLowerCase() === accounts[role].toLowerCase());
      assert.ok(key, 'Expected existing actor override');
      govState[key].balance = toQuantity(role === 'deployer' ? projectedBalance - firstFour * CAP : BigInt(senderReserves[role].reserveWei));
      govState[key].nonce = toQuantity(role === 'deployer' ? 10 : 0);
      assert.equal(govState[key].code, '0x');
    }
    const govRequest = { ...gov.request, nonce: '0xa', gasPrice: toQuantity(CAP) };
    const governorEstimate = BigInt(await rpc('eth_estimateGas', [govRequest, tag, govState]));
    assert.equal(governorEstimate, BigInt(gov.remoteEstimate), 'Governor gas drift needs reviewed addendum, not a lower headroom');
    const runtime = await rpc('eth_call', [{ ...govRequest, gas: toQuantity(BigInt(gov.paddedGas)) }, tag, govState]);
    assert.equal(runtime, gov.remoteCallResult, 'Governor runtime drift');
    report.governorCheck = { gasEstimate: String(governorEstimate), paddedGas: gov.paddedGas, paddedCall: 'PASS',
      runtimeSha256: sha(runtime), runtimeMatchesPriorFork: true, initcodeBytes: (govRequest.data.length - 2) / 2,
      runtimeBytes: (runtime.length - 2) / 2, overrideSource: gov.stateOverrideRef,
      stateAssumptions: 'Four original full contract code/storage overrides reused unchanged; actor ETH replaced by0.5gwei reserves and worst-case prior native/4constructor fees. Actor nonce10. New confirmedH context, no time/block overrides. Full request recorded. Not actual remote contracts/funds.',
      admission: 'Declared gas35325107<=actual header block gas limit and2^32-1; execution dimension2^24 is not the declared gas cap. Successful eth_call is not txpool/inclusion proof.' };
    assert.ok(BigInt(gov.paddedGas) <= BigInt(anchor.gasLimit)); assert.ok(BigInt(gov.paddedGas) <= 4294967295n);
    assert.equal(BigInt(await rpc('eth_call', [{ data: '0x60011e60005260206000f3' }, tag])), 255n);
    const latestHeader = await rpc('eth_getBlockByNumber', ['latest', false]);
    const pendingHeader = await rpc('eth_getBlockByNumber', ['pending', false]);
    const quote = BigInt(await rpc('eth_gasPrice'));
    const quoteAt = new Date();
    report.network = { latestNumber: String(BigInt(latestHeader.number)), latestHash: latestHeader.hash,
      latestGasLimit: String(BigInt(latestHeader.gasLimit)), latestBaseFeeWei: String(BigInt(latestHeader.baseFeePerGas)),
      pendingGasLimit: String(BigInt(pendingHeader.gasLimit)), pendingBaseFeeWei: String(BigInt(pendingHeader.baseFeePerGas)),
      gasPriceWei: String(quote), quoteObservedAt: quoteAt.toISOString() };
    assert.ok(quote <= CAP && BigInt(pendingHeader.baseFeePerGas) <= CAP, 'Fresh network quote/base fee does not fit0.5gwei; never raise cap');
    assert.ok(BigInt(gov.paddedGas) <= BigInt(pendingHeader.gasLimit));
    assert.equal((await rpc('eth_getBlockByNumber', [tag, false])).hash, anchor.hash);
    await requireSepolia(rpc);
    const fundingFees = transfers.reduce((n, t) => n + BigInt(t.gasLimit) * CAP, 0n);
    const values = transfers.reduce((n, t) => n + BigInt(t.valueWei), 0n);
    const ownReserve = BigInt(senderReserves.deployer.reserveWei), gross = values + fundingFees;
    assert.equal(gross + ownReserve, 38639917500000000n);
    const packet = { format: 'dao-budget-sepolia-native-funding-v1', status: 'PROPOSED_UNSIGNED_NOT_AUTHORIZED',
      deploymentSource: SOURCE, accountsSha256: MAP_SHA, owner: map.signerOwner, chainId: SEPOLIA.chainId, endpoint: SEPOLIA.rpc,
      feeCapWei: String(CAP), totalFundingOutflowCapWei: String(gross), preserveDeployerReserveWei: String(ownReserve),
      totalCampaignReserveWei: String(gross + ownReserve), validity: { createdAt: quoteAt.toISOString(), expiresAt: new Date(+quoteAt + 300000).toISOString(), maxAgeSeconds: 300 },
      anchor: { number: report.anchor.number, hash: anchor.hash }, startingNonce: '0',
      initialBalancesWei: Object.fromEntries(report.measurements.map(m => [m.role, m.balanceWei])),
      expectedActorNonces: Object.fromEntries(report.measurements.map(m => [m.role, { latest: m.latest, pending: m.pending }])),
      transactions: transfers, senderReserves, predecessor: '3ef7e788dfd43764c7f9236a9d0467e03545ae51',
      classification: 'PUBLIC_UNSIGNED_PROPOSAL_ONLY; explicit separate human authority required' };
    await save('funding-proposal.json', packet);
    report.budget = { fundingValueWei: String(values), fundingFeeReserveWei: String(fundingFees), fundingOutflowCapWei: String(gross),
      deployerBootstrapReserveWei: String(ownReserve), totalGasReserveWei: String(gross + ownReserve), paddedGas: '77279835',
      deployerRemainderAfterFundingWorstCaseWei: String(initialBalance - gross),
      deployerRemainderAfterWholeCampaignReserveWei: String(initialBalance - gross - ownReserve),
      bootstrap17ReserveWei: String(73595884n * CAP), demo7ReserveWei: String(2190731n * CAP),
      totalCostAtQuoteArithmeticOnlyWei: String(77279835n * quote), sourceOfNativeETH: 'Existing deployer0.05ETH faucet balance; role funding is BUD holder, not native funder',
      noDoubleCount: 'Values redistribute other senders gas reserves; total economic gas=24campaign fees+6funding fees, not that sum plus transfer values.' };
    report.reused = { baseline: '3ef7e788dfd43764c7f9236a9d0467e03545ae51', unchangedPaddedGas: true, all17BootstrapAnd7DemoAuditsReused: true,
      reason: 'Fee cap/native prefund amounts changed, not actors/nonces/CREATE/contract calldata/roles/proposals or source. Six native estimates/calls and Governor constructor refreshed; no repeat full fork or historical campaign.' };
    report.humanPending = { spending: 'NOT_GRANTED', offMachineBackup: 'PENDING', exclusiveUse: 'PENDING',
      localBackup: 'BACKUP_VERIFIED_HUMAN_REPORTED', selectedCapBudgetScenarioApproval: 'PENDING', proposalContextsReview: 'PENDING' };
    report.status = 'HALF_GWEI_PREPARATION_PASS_NOT_AUTHORIZED';
    report.packetSha256 = sha(await readFile(join(output, 'funding-proposal.json')));
    return report;
  } catch (error) {
    report.status = 'HALF_GWEI_PREPARATION_FAIL_STOP';
    report.error = error.message;
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString(); report.remoteRequests = requestId;
    await save('refresh-report.json', report);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.slice(2).join(' ') === '--help') console.log(help);
  else {
    try {
      const args = options(process.argv.slice(2), ['--deployment-root', '--accounts', '--basis', '--output']);
      const report = await prepareNativeFunding({ deploymentRoot: args['--deployment-root'], accountsPath: args['--accounts'], basis: args['--basis'], output: args['--output'] });
      console.log(JSON.stringify({ status: report.status, output: args['--output'], packetSha256: report.packetSha256, remoteMutations: 0 }));
    } catch { console.error(JSON.stringify({ status: 'HALF_GWEI_PREPARATION_FAIL_STOP', notice: 'Preserve public output for reconciliation; no signing/sending occurred.' })); process.exitCode = 1; }
  }
}
