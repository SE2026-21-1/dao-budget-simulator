#!/usr/bin/env node
// One missing QA05 combination; owns a new unforked loopback Anvil, never accepts RPC URLs or keys.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Interface, ZeroHash, id, toQuantity } from 'ethers';
import { createRpc, deployGovernance } from './governance_local.mjs';
import { createSmokeLifecycle } from './smoke_lifecycle.mjs';
import { assertReceiptStatus, waitForReceipt } from './receipt.mjs';

assert.equal(process.argv.length, 3, 'Usage: node scripts/check_qa05_zero_reverse.mjs NEW_OUTPUT.json; forge build first');
const output = resolve(process.argv[2]);
const root = fileURLToPath(new URL('../', import.meta.url));
const lifecycle = createSmokeLifecycle();
const U = 10n ** 18n;
const report = { scope: 'QA05 zero request/P2-first: actual local receipts and pinned contract state only. API/UI SKIP; no testnet, receiver, personal campaign or full QA acceptance.', receipts: [], sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), node: process.version };
try {
  report.toolingSha256 = createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex');
  report.anvilVersion = execFileSync('anvil', ['--version'], { encoding: 'utf8' }).trim();
  const reservation = createServer();
  await new Promise((done, reject) => { reservation.once('error', reject); reservation.listen(0, '127.0.0.1', done); });
  const port = reservation.address().port;
  await new Promise((done, reject) => reservation.close(error => error ? reject(error) : done()));
  const child = lifecycle.spawn('anvil', ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337', '--hardfork', 'osaka', '--timestamp', '1800000000', '--silent'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let diagnostics = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { diagnostics += data; });
  const rpc = createRpc(`http://127.0.0.1:${port}`);
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    lifecycle.throwIfInterrupted();
    assert.equal(child.exitCode, null, `Owned Anvil exited: ${diagnostics}`);
    try { ready = await rpc('eth_chainId') === '0x7a69'; } catch { /* owned startup only; never resend transactions */ }
    if (ready) break;
    await new Promise(done => setTimeout(done, 50));
  }
  assert.ok(ready, 'Owned Anvil did not start');
  const raw = await rpc('eth_accounts');
  const accounts = Object.fromEntries(['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider'].map((name, index) => [name, raw[index]]));
  const recipient2 = raw[9];
  const { manifest, abis } = await deployGovernance(rpc, { root, accounts });
  report.manifest = manifest;
  report.recipient2 = recipient2;
  const abi = Object.fromEntries(Object.entries(abis).map(([name, value]) => [name, new Interface(value)]));
  const address = Object.fromEntries(Object.entries(manifest.contracts).map(([name, value]) => [name, value.address]));
  const one = async (name, method, args = [], block = 'latest') => abi[name].decodeFunctionResult(method, await rpc('eth_call', [{ to: address[name], data: abi[name].encodeFunctionData(method, args) }, block]))[0];
  const send = async (label, from, method, args, at, success = true) => {
    if (at !== undefined) await rpc('evm_setNextBlockTimestamp', [Number(at)]);
    const hash = await rpc('eth_sendTransaction', [{ from, to: address.Governor, data: abi.Governor.encodeFunctionData(method, args), gas: toQuantity(8_000_000) }]);
    const receipt = await waitForReceipt(rpc, hash, { step: label });
    assertReceiptStatus(receipt, hash, label, success);
    report.receipts.push({ label, ...receipt });
    return receipt;
  };
  const proposals = [];
  for (const [recipient, amount, description] of [[accounts.recipient, 1000n * U, 'QA05 zero request P1'], [recipient2, 2000n * U, 'QA05 zero request P2']]) {
    const targets = [address.Treasury], values = ['0'];
    const calldatas = [abi.Treasury.encodeFunctionData('disburse', [ZeroHash, recipient, amount])];
    const receipt = await send('propose', accounts.A, 'propose', [targets, values, calldatas, description]);
    const created = receipt.logs.filter(log => log.address.toLowerCase() === address.Governor.toLowerCase()).map(log => abi.Governor.parseLog(log)).find(event => event?.name === 'ProposalCreated');
    assert.ok(created);
    const proposalId = created.args.proposalId;
    proposals.push({ proposalId, targets, values, calldatas, descriptionHash: id(description), snapshot: await one('Governor', 'proposalSnapshot', [proposalId]), deadline: await one('Governor', 'proposalDeadline', [proposalId]) });
  }
  const [p1, p2] = proposals;
  assert.notEqual(p1.proposalId, p2.proposalId);
  await rpc('evm_setNextBlockTimestamp', [Number((p1.snapshot > p2.snapshot ? p1.snapshot : p2.snapshot) + 1n)]);
  for (const proposal of proposals) for (const voter of [accounts.A, accounts.B]) await send('vote', voter, 'castVote', [proposal.proposalId, 1]);
  await rpc('evm_setNextBlockTimestamp', [Number((p1.deadline > p2.deadline ? p1.deadline : p2.deadline) + 1n)]);
  for (const proposal of proposals) {
    const receipt = await send('queue', accounts.caller, 'queue', [proposal.targets, proposal.values, proposal.calldatas, proposal.descriptionHash]);
    const scheduled = receipt.logs.filter(log => log.address.toLowerCase() === address.Timelock.toLowerCase()).map(log => abi.Timelock.parseLog(log)).find(event => event?.name === 'CallScheduled');
    assert.ok(scheduled);
    proposal.operationId = scheduled.args.id;
    proposal.eta = await one('Governor', 'proposalEta', [proposal.proposalId]);
  }
  assert.notEqual(p1.operationId, p2.operationId);
  const execute = proposal => [proposal.targets, proposal.values, proposal.calldatas, proposal.descriptionHash];
  const winner = await send('execute P2 first', accounts.caller, 'execute', execute(p2), p1.eta > p2.eta ? p1.eta : p2.eta);
  const loser = await send('execute P1 already paid', accounts.caller, 'execute', execute(p1), undefined, false);
  assert.deepEqual(loser.logs, []);
  const trace = await rpc('debug_traceTransaction', [loser.transactionHash, { disableStorage: true, disableStack: true, enableMemory: false }]);
  const error = abi.Treasury.parseError(trace.returnValue.startsWith('0x') ? trace.returnValue : `0x${trace.returnValue}`);
  assert.equal(error.name, 'RequestAlreadyPaid');
  assert.equal(error.args[0], ZeroHash);
  report.loserError = { name: error.name, requestId: error.args[0], rawReturnValue: trace.returnValue };
  const final = await rpc('eth_getBlockByNumber', ['latest', false]);
  const at = final.number;
  assert.equal(await one('Governor', 'state', [p1.proposalId], at), 5n);
  assert.equal(await one('Governor', 'state', [p2.proposalId], at), 7n);
  assert.equal(await one('Timelock', 'isOperationReady', [p1.operationId], at), true);
  assert.equal(await one('Timelock', 'isOperationDone', [p1.operationId], at), false);
  assert.equal(await one('Timelock', 'isOperationDone', [p2.operationId], at), true);
  assert.equal(await one('Treasury', 'paidRequests', [ZeroHash], at), true);
  const balances = {};
  for (const [name, holder, expected] of [['Treasury', address.Treasury, 8000n * U], ['recipient', accounts.recipient, 0n], ['recipient2', recipient2, 2000n * U]]) {
    const actual = await one('BUD', 'balanceOf', [holder], at);
    assert.equal(actual, expected, name);
    balances[name] = String(actual);
  }
  const transfers = winner.logs.filter(log => log.address.toLowerCase() === address.BUD.toLowerCase()).map(log => abi.BUD.parseLog(log)).filter(event => event?.name === 'Transfer' && event.args.from.toLowerCase() === address.Treasury.toLowerCase());
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].args.to.toLowerCase(), recipient2.toLowerCase());
  assert.equal(transfers[0].args.value, 2000n * U);
  assert.equal((await rpc('eth_getBlockByNumber', [at, false])).hash, final.hash);
  report.proposals = proposals.map(proposal => ({ ...proposal, proposalId: String(proposal.proposalId), snapshot: String(proposal.snapshot), deadline: String(proposal.deadline), eta: String(proposal.eta) }));
  report.final = { block: String(BigInt(at)), hash: final.hash, balances, paid: true, winner: String(p2.proposalId), loser: String(p1.proposalId), winnerOperation: p2.operationId, loserOperation: p1.operationId, loserState: 'Queued/Ready/notDone', winnerState: 'Executed/Done' };
  await lifecycle.stopChildren();
  report.cleanup = { ownedAnvilPid: child.pid, exitCode: child.exitCode, signalCode: child.signalCode };
  await lifecycle.complete(output, report, 'QA05_ZERO_REVERSE PASS: one local case; winner receipt1/loser receipt0+RequestAlreadyPaid; pinned state/one BUD transfer; owned cleanup. API/UI SKIP.');
} finally {
  await lifecycle.cleanup();
  lifecycle.dispose();
}
