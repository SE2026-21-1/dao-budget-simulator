// Test-only E: one owned, manually mined node and public synthetic actors.
// Two observations, no post-sign observation or live grant. This deliberately
// provides different assurance and must not replace any operational gate.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { id, Interface, toQuantity, Transaction } from 'ethers';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { readLogPages } from '../../scripts/sc10_log_pages.mjs';
import { buildSyntheticCase, createOfflineCase } from './sc10-case-fork.mjs';
import { verifyReceipt } from './sc10-checkpoint.mjs';
import { approve, prepareGate, remaining } from './sc10-academic-gates.mjs';
import { openLedger } from './sc10-academic-ledger.mjs';
import { anchor, audit, confirmed, digest, header, reconcile, transaction } from './sc10-academic-proof.mjs';
import { createState } from './sc10-academic-state.mjs';
import { meter, summarize } from './sc10-academic-transport.mjs';

const milestones = new Set([6, 11, 16, 17, 18, 22, 23]);

async function sign(wallet, op, price) {
  assert.equal(wallet.address, op.from);
  const request = transaction(op, price);
  const raw = await wallet.signTransaction(request);
  const signed = Transaction.from(raw);
  assert.equal(signed.unsignedHash, Transaction.from(request).unsignedHash);
  assert.equal(signed.from, op.from);
  return { raw, hash: signed.hash };
}

// The owned transport calls admission after verifying its process and socket.
// Any error, including a lost acknowledgement, stops the run without retry.
async function dispatch(node, op, { raw, hash }, admit) {
  let consumed = false;
  node.beginScenario(op.id, async tx => {
    assert.equal(consumed, false);
    consumed = true;
    assert.equal(tx.hash, hash);
    await admit(hash);
  });
  assert.equal(await node.rpc('eth_sendRawTransaction', [raw]), hash, 'ACK_MISMATCH');
}

async function decide(node, env, ledger, reopen, wallet) {
  const { rpc, context } = env;
  const gate = prepareGate(env, ledger);
  const { index, op, scope } = gate;
  await gate.observe(rpc);
  const q = performance.now(), deadline = q + 60000;
  const price = await gate.offer(rpc);
  const intent = { scope, op, chain: context.profile.chainId, q, deadline, price: String(price), tip: 1,
    maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price),
    create: op.createdRole ? context.profile.creates[index - 6].address : null };
  const intentSha256 = approve(context, scope, index, intent);
  remaining(performance.now(), deadline, 20000);
  await ledger.append({ index, phase: 'APPROVED', intent, intentSha256 });
  await gate.observe(rpc, price);
  remaining(performance.now(), deadline, 13000);
  assert.equal(digest(intent), intentSha256);
  const signed = await sign(wallet, op, price);
  // append syncs the file and directory. Reopen against the external seal
  // inside admission, not just against the writer's in-memory entries.
  await ledger.append({ index, phase: 'SIGNED', transactionHash: signed.hash });
  await dispatch(node, op, signed, async hash => {
    const entries = (await reopen()).entries;
    assert.deepEqual(entries.at(-1), { index, phase: 'SIGNED', transactionHash: hash });
    assert.equal(entries.at(-2).intentSha256, intentSha256);
    remaining(performance.now(), deadline, 3000);
  });
}

// Separate, non-authorizing governance simulation, using the seven case
// operations and local voting/timelock intervals of the option C fixture.
async function governance(node, rpc, { profile, accounts, wallets, source }) {
  const contracts = Object.fromEntries(profile.creates.map(c => [c.role, c.address]));
  const abi = Object.fromEntries(['Governor', 'Treasury', 'BUD'].map(k => [k, new Interface(source.artifacts[k].abi)]));
  const price = BigInt(profile.policy.feeCapWei);
  const transactions = [];
  assert.equal(profile.demo.length, 7);
  for (const [i, op] of profile.demo.entries()) {
    assert.equal(op.from, accounts[op.role]);
    assert.equal(op.to, contracts.Governor);
    assert.equal(BigInt(op.valueWei), 0n);
    const blocks = [0, 63, 0, 303, 123, 0, 63][i];
    if (blocks) await node.rpc('anvil_mine', [toQuantity(blocks)]);
    assert.equal(BigInt(await rpc('eth_getTransactionCount', [op.from, 'pending'])), BigInt(op.nonce));
    const signed = await sign(wallets[op.role], op, price);
    const { hash } = signed;
    await dispatch(node, op, signed, () => assert.equal(node.report.sends.length, 23 + i));
    const receipt = await rpc('eth_getTransactionReceipt', [hash]);
    const fee = verifyReceipt(op, hash, await rpc('eth_getTransactionByHash', [hash]), receipt,
      await header(rpc, receipt.blockNumber), await rpc('eth_blockNumber'),
      await rpc('eth_getTransactionReceipt', [hash]), price);
    transactions.push({ operationId: op.id, hash, blockHash: receipt.blockHash, feeWei: String(fee) });
  }
  await node.rpc('anvil_mine', ['0x130']);
  const at = toQuantity(BigInt(await rpc('eth_blockNumber')) - 2n);
  const call = async (role, name, args) => {
    const result = await rpc('eth_call', [{ to: contracts[role], data: abi[role].encodeFunctionData(name, args) }, at]);
    return abi[role].decodeFunctionResult(name, result);
  };
  const proposals = [], unit = 10n ** 18n;
  for (const [i, state, weight] of [[0, 'Executed', 700n], [5, 'Defeated', 100n]]) {
    const [targets, values, data, description] = abi.Governor.decodeFunctionData('propose', profile.demo[i].data);
    const [proposal] = await call('Governor', 'hashProposal', [[...targets], [...values], [...data], id(description)]);
    const requestId = id(`${description} | requestId`);
    assert.equal((await call('Governor', 'state', [proposal]))[0], i === 0 ? 7n : 3n);
    assert.deepEqual([...await call('Governor', 'proposalVotes', [proposal])], [0n, weight * unit, 0n]);
    const [paid] = await call('Treasury', 'paidRequests', [requestId]);
    assert.equal(paid, i === 0);
    proposals.push({ proposalId: String(proposal), requestId, state, paid, forVotes: String(weight * unit) });
  }
  const [treasury] = await call('BUD', 'balanceOf', [contracts.Treasury]);
  const [recipient] = await call('BUD', 'balanceOf', [accounts.recipient]);
  assert.equal(treasury, 9000n * unit);
  assert.equal(recipient, 1000n * unit);
  return { transactions, proposals, at, treasuryBUD: String(treasury / unit), recipientBUD: String(recipient / unit) };
}

function totals(waves) {
  const { rpc, posts, cu } = summarize(waves);
  return { rpc, posts, tCU: cu };
}

export async function sequentialDemo() {
  const start = performance.now();
  const node = await createOfflineCase();
  try {
    assert.equal(node.report.endpoint, null);
    assert.equal(node.report.classification, 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET');
    const trace = { waves: [], stage: 'setup' };
    const read = meter(node.rpc, trace);
    const rpc = (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
    const fixture = await buildSyntheticCase({ save: node.save, rpc: (method, params) =>
      method.startsWith('anvil_') ? node.rpc(method, params) : rpc(method, params) }, PROFILE_TTL480);
    const { profile, context, source, wallets } = fixture;
    const plan = [...profile.funding, ...profile.bootstrap];
    const binding = { chainId: profile.chainId, genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash,
      caseId: profile.caseId, source: profile.deploymentSource, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, policy: 'OFFLINE_SEQUENTIAL_E_ONLY', config: digest(profile.manifestTemplate),
      addresses: profile.creates.map(c => c.address), start: anchor(await header(rpc, 'latest')) };
    const env = { context, plan, state: await createState(profile, source), binding, rpc, trace };
    const directory = join(node.directory, 'sequential-ledger');
    let ledger = await openLedger(directory, binding, null);
    const reopen = () => openLedger(directory, binding, ledger.seal);
    const audits = [];
    let proof;
    const deploymentStart = performance.now();
    for (const [index, op] of plan.entries()) {
      trace.stage = 'decision';
      await decide(node, env, ledger, reopen, wallets[op.role]);
      trace.stage = 'reconcile';
      await reconcile(env, ledger);
      assert.equal(node.report.sends.length, index + 1);
      if (milestones.has(index + 1)) {
        trace.stage = 'audit';
        ledger = await reopen();
        const first = trace.waves.length;
        proof = await audit(env, ledger);
        audits.push({ count: index + 1, seal: ledger.seal, proof: digest(proof), ...totals(trace.waves.slice(first)) });
      }
    }
    assert.equal(proof.confirmedPrefix, 17);
    assert.equal(proof.sourceAudits.at(-1).stage, 'final');
    assert.equal(proof.tokenState.seeded, true);
    assert.deepEqual(proof.tokenState.delegated, ['A', 'B', 'C', 'D']);
    const records = confirmed(ledger);
    const contracts = Object.fromEntries(profile.creates.map(({ role, address }, i) => [role, {
      ...profile.manifestTemplate.contracts[role], address, ...proof.identities[role],
      deploymentBlock: records[6 + i].receipt.blockNumber, transactionHash: records[6 + i].transactionHash }]));
    const classification = 'TEST_ONLY_SEQUENTIAL_E_OWNED_ANVIL_NOT_AUTHORIZED';
    await node.save('sequential-manifest.json', { classification, binding, contracts, accounts: context.accounts,
      ledger: ledger.seal, config: source.CONFIG, records, proof });
    await node.save('sequential-abis.json', Object.fromEntries(Object.entries(source.artifacts).map(([k, v]) => [k, v.abi])));
    const deploymentMs = Math.ceil(performance.now() - deploymentStart);
    trace.stage = 'demo';
    const demo = await governance(node, rpc, fixture);
    assert.equal(node.report.remoteMutations, 0);
    assert.equal(node.report.sends.length, 30);
    assert.equal(new Set(node.report.sends.map(tx => tx.hash)).size, 30);
    // Academic transport costs cover logical reads only. Count dispatches
    // separately; Anvil controls and internal harness checks are not workload.
    const reads = Object.fromEntries(['setup', 'decision', 'reconcile', 'audit', 'demo'].map(stage =>
      [stage, totals(trace.waves.filter(wave => wave.stage === stage))]));
    reads.total = totals(trace.waves);
    const metrics = { classification, reads, deploymentMs, finalAudit: audits.at(-1).tCU,
      sends: node.report.sends.length, elapsedMs: Math.ceil(performance.now() - start) };
    await node.save('sequential-evidence.json', { metrics, audits, demo, ledger: ledger.seal });
    return { metrics, demo, audits, directory: node.directory, seal: ledger.seal };
  } finally { await node.close(); }
}
