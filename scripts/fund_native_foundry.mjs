#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRpc } from './governance_local.mjs';
import { SEPOLIA, assertBeforeExpiry, keystoreSigners, preflightSepolia, requireSepolia, submitSignedTransaction, validateRoleMap, waitConfirmed } from './governance_sepolia.mjs';
import { journal, options } from './sepolia_cli.mjs';

const ROWS = Object.freeze([
  ['A', '484175500000000'], ['B', '308821000000000'], ['C', '214547000000000'],
  ['D', '484175500000000'], ['funding', '85199500000000'], ['caller', '461834500000000'],
]);
const GAS_LIMIT = 248870n;
const usage = 'node scripts/fund_native_foundry.mjs --accounts MAP --keystores CONFIG --output JOURNAL --approve-chain 11155111 --approve-source HEAD --max-fee-wei CAP --max-total-cost-wei FUNDING_CAP --core-cap-wei CORE_CAP --followup-cap-wei FOLLOWUP_CAP --campaign-cap-wei CAMPAIGN_CAP --reserve-wei RESERVE --valid-until ISO --authorization-ref REF';

try {
  const args = options(process.argv.slice(2), ['--accounts', '--keystores', '--output', '--approve-chain', '--approve-source', '--max-fee-wei', '--max-total-cost-wei', '--core-cap-wei', '--followup-cap-wei', '--campaign-cap-wei', '--reserve-wei', '--valid-until', '--authorization-ref']);
  const root = fileURLToPath(new URL('../', import.meta.url));
  const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(args['--approve-chain'], SEPOLIA.chainId, 'CHAIN_BINDING');
  assert.equal(args['--approve-source'], source, 'SOURCE_BINDING');
  const feeCap = BigInt(args['--max-fee-wei']), fundingCap = BigInt(args['--max-total-cost-wei']);
  const coreCap = BigInt(args['--core-cap-wei']), followupCap = BigInt(args['--followup-cap-wei']);
  const campaignCap = BigInt(args['--campaign-cap-wei']), reserve = BigInt(args['--reserve-wei']);
  assert.equal(feeCap > 0n && fundingCap > 0n && coreCap > 0n && followupCap >= 0n
    && campaignCap === fundingCap + coreCap + followupCap, true, 'AUTHORIZATION_ARITHMETIC');
  assert.ok(Date.parse(args['--valid-until']) > Date.now(), 'AUTHORIZATION_EXPIRED');
  assert.ok(args['--authorization-ref'].trim() === args['--authorization-ref'], 'AUTHORIZATION_REF');
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], { cwd: root });
  const roleMap = JSON.parse(await readFile(args['--accounts'], 'utf8'));
  const accounts = validateRoleMap(roleMap, source);
  const rpc = createRpc(SEPOLIA.rpc);
  await requireSepolia(rpc);
  const operations = ROWS.map(([role, valueWei], nonce) => ({ from: accounts.deployer, to: accounts[role], nonce: String(nonce), value: `0x${BigInt(valueWei).toString(16)}`, data: '0x' }));
  const preflight = await preflightSepolia(rpc, { accounts, maxFeePerGas: String(feeCap), maxTotalCost: String(fundingCap), operations });
  const deployerBalance = BigInt(await rpc('eth_getBalance', [accounts.deployer, 'pending']));
  assert.ok(deployerBalance >= fundingCap + coreCap + reserve, 'CAMPAIGN_RESERVE_UNAFFORDABLE');
  for (const [index, row] of preflight.operations.entries()) {
    assert.ok(BigInt(row.gasLimit) <= GAS_LIMIT, `GAS_${index}`);
    assert.equal(row.nonce, String(index), `NONCE_${index}`);
  }
  const persist = await journal(args['--output']);
  await persist({ format: 'sc10-native-funding-foundry-v1', status: 'RESERVED', sourceCommit: source,
    authorizationRef: args['--authorization-ref'], validUntil: args['--valid-until'], chainId: SEPOLIA.chainId,
    feeCapWei: String(feeCap), outflowCapWei: String(fundingCap), coreCapWei: String(coreCap),
    followupCapWei: String(followupCap), campaignCapWei: String(campaignCap), reserveWei: String(reserve), preflight });
  const sign = await keystoreSigners(JSON.parse(await readFile(args['--keystores'], 'utf8')), accounts);
  const records = [];
  for (const [index, [role, valueWei]] of ROWS.entries()) {
    assertBeforeExpiry(args['--valid-until']);
    const quote = BigInt(await rpc('eth_gasPrice'));
    assert.ok(quote <= feeCap, 'FEE_CAP_EXCEEDED');
    const latest = await rpc('eth_getTransactionCount', [accounts.deployer, 'latest']);
    const pending = await rpc('eth_getTransactionCount', [accounts.deployer, 'pending']);
    assert.equal(BigInt(latest), BigInt(index), 'NONCE_DRIFT_LATEST');
    assert.equal(BigInt(pending), BigInt(index), 'NONCE_DRIFT_PENDING');
    const tx = { from: accounts.deployer, to: accounts[role], value: `0x${BigInt(valueWei).toString(16)}`, data: '0x', chainId: SEPOLIA.chainId, nonce: index, gasLimit: `0x${GAS_LIMIT.toString(16)}`, gasPrice: `0x${quote.toString(16)}`, type: 0 };
    const record = { index, role, transaction: tx, status: 'INTENT' };
    records.push(record); await persist({ status: 'INTENT', records, authorizationRef: args['--authorization-ref'] });
    assertBeforeExpiry(args['--valid-until']);
    const signed = await sign(tx);
    assertBeforeExpiry(args['--valid-until']);
    const hash = await submitSignedTransaction(rpc, signed, async expectedHash => {
      assertBeforeExpiry(args['--valid-until']);
      record.transactionHash = expectedHash; record.status = 'SIGNED';
      await persist({ status: 'SIGNED', records, authorizationRef: args['--authorization-ref'] });
    });
    record.transactionHash = hash; record.status = 'SUBMITTED'; await persist({ status: 'SUBMITTED', records, authorizationRef: args['--authorization-ref'] });
    const receipt = await waitConfirmed(rpc, hash); record.receipt = receipt; record.status = 'CONFIRMED_K2'; await persist({ status: 'CONFIRMED_K2', records, authorizationRef: args['--authorization-ref'] });
  }
  console.log(JSON.stringify({ status: 'NATIVE_FUNDING_CONFIRMED_K2', rows: records.length, journal: args['--output'], sourceCommit: source }));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL_STOP', code: error?.message ?? 'UNKNOWN', recovery: 'Preserve journal; reconcile before any retry or resend.' }));
  process.exitCode = 1;
}
