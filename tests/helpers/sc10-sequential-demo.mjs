// Test-only E: one owned, manually mined node and public synthetic actors.
// Session and exact approvals are synthetic. No production grant or route.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { outputNew } from '../../scripts/sc10_case_cli.mjs';
import { createWitness } from './sc10-e-recovery.mjs';
import { admissionWindow } from './sc10-e-admission.mjs';
import { planWindow } from './sc10-e-timing.mjs';
import { AbiCoder, getAddress, id, Interface, keccak256, toBeHex, toQuantity, Transaction, ZeroHash } from 'ethers';
import { PROFILE_TTL480 } from '../../scripts/sc10_authority_policy.mjs';
import { readLogPages } from '../../scripts/sc10_log_pages.mjs';
import { buildSyntheticCase, createOfflineCase } from './sc10-case-fork.mjs';
import { verifyReceipt } from './sc10-checkpoint.mjs';
import { prepareGate } from './sc10-academic-gates.mjs';
import { guardDispatch, signFloor, syntheticSession } from './sc10-sequential-guard.mjs';
import { openLedger } from './sc10-academic-ledger.mjs';
import { anchor, audit, confirmed, digest, header, reconcile, transaction } from './sc10-academic-proof.mjs';
import { createState } from './sc10-academic-state.mjs';
import { meter, summarize } from './sc10-academic-transport.mjs';

const milestones = new Set([6, 11, 16, 17, 18, 22, 23]);

export async function sign(wallet, op, price) {
  assert.equal(wallet.address, op.from);
  const request = transaction(op, price);
  const raw = await wallet.signTransaction(request);
  const started = performance.now();
  const signed = Transaction.from(raw);
  assert.equal(signed.unsignedHash, Transaction.from(request).unsignedHash);
  assert.equal(signed.from, op.from);
  return { raw, hash: signed.hash, started };
}

// The owned transport calls admission after verifying its process and socket.
// Any error, including a lost acknowledgement, stops the run without retry.
export async function dispatch(node, op, { raw, hash }, admit) {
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
  const { rpc, context, authority } = env;
  const gate = prepareGate(env, await reopen());
  const { index, op, scope } = gate;
  const { admission, timing } = env.trace;
  const forecast = (pace, now, atQuote) => {
    const row = timing.rows[index];
    assert.equal(row.row, index < 6 ? `F${index + 1}` : `B${index - 5}`);
    return planWindow(row, timing.rtt, 20000, timing.phase, timing.lag ?? 0,
      { pace, now, atQuote, expires: now + (authority.session.expires - performance.now()) });
  };
  if (admission) await admission.beforePreflight(forecast);
  authority.prepare(scope, index, op, wallet);
  await gate.prime(rpc);
  await gate.observe(rpc);
  admission?.openQuote(forecast);
  env.trace.mark('quote');
  const q = performance.now(), deadline = q + 60000;
  const price = await gate.offer(rpc);
  const intent = { scope, op, session: authority.session, chain: context.profile.chainId, q, deadline, price: String(price), tip: 1,
    maximumWei: String(BigInt(op.valueWei) + BigInt(op.gasLimit) * price),
    create: op.createdRole ? context.profile.creates[index - 6].address : null };
  if (admission) {
    // Synthetic test clock only. Hold early input until the predeclared
    // review slot, not until quota recovers. No permit exists at this point.
    const release = timing.now() + 20000;
    await timing.sleep(Math.max(20000, timing.human));
    assert.ok(timing.now() >= release, 'EARLY_APPROVAL');
    authority.live(deadline, 20000);
  }
  env.trace.mark('approval');
  await ledger.append(authority.issue(scope, index, intent));
  await env.record('APPROVED');
  const approval = (await reopen()).entries.at(-1);
  authority.live(deadline, 20000);
  env.trace.mark('prime');
  const primed = await gate.prime(rpc);
  if (env.trace.admission) await env.trace.admission.align(primed, () => {
    authority.live(deadline, 20000);
    return header(rpc, 'latest');
  });
  authority.live(deadline, 20000);
  env.trace.mark('preSign');
  const start = performance.now();
  const frame = await gate.observe(rpc, price);
  authority.check(approval, index, intent);
  env.trace.admission?.beforeSign(frame.tip, index < 6);
  authority.live(deadline, signFloor(performance.now() - start));
  env.trace.mark('sign');
  const signed = await sign(wallet, op, price);
  const { started } = signed;
  env.trace.mark('persistence', started);
  await ledger.append({ index, phase: 'SIGNED', transactionHash: signed.hash });
  await env.record('SIGNED');
  const seal = ledger.seal;
  env.trace.mark('guard');
  await dispatch(node, op, signed, async () => {
    await guardDispatch({ ...env, offer: gate.offer }, reopen, intent, frame, signed, seal, started);
    env.trace.admission?.beforeSend(frame.tip);
    authority.live(deadline, 3000);
    env.trace.mark('submit');
    assert.ok(performance.now() - started < 10000, 'GUARD_DEADLINE');
  });
}

// Separate, non-authorizing governance simulation, using the seven case
// operations and local voting/timelock intervals of the option C fixture.
function verifyDemoEvents(profile, abi, contracts, index, receipt, block) {
  const { config, accounts } = profile.manifestTemplate;
  const proposal = profile.demo[index < 5 ? 0 : 5];
  const [targets, values, data, description] = abi.Governor.decodeFunctionData('propose', proposal.data);
  const encode = (types, args) => keccak256(AbiCoder.defaultAbiCoder().encode(types, args));
  const types = ['address[]', 'uint256[]', 'bytes[]', 'bytes32'];
  const args = [targets, values, data];
  const proposalId = encode(types, [...args, id(description)]);
  const event = (key, name, ...fields) => ({ address: contracts[key], ...abi[key].encodeEventLog(name, fields) });
  const expected = [];
  if (index === 0 || index === 5) {
    const start = BigInt(block.timestamp) + BigInt(config.votingDelay);
    expected.push(event('Governor', 'ProposalCreated', proposalId, proposal.from, targets, values, [''], data,
      start, start + BigInt(config.votingPeriod), description));
  } else if (index === 3 || index === 4) {
    const salt = toBeHex((BigInt(contracts.Governor) << 96n) ^ BigInt(id(description)), 32);
    const operation = encode([...types, 'bytes32'], [...args, ZeroHash, salt]);
    const call = [operation, 0, targets[0], values[0], data[0]];
    if (index === 3) {
      expected.push(event('Timelock', 'CallScheduled', ...call, ZeroHash, config.minDelay),
        event('Timelock', 'CallSalt', operation, salt),
        event('Governor', 'ProposalQueued', proposalId, BigInt(block.timestamp) + BigInt(config.minDelay)));
    } else {
      const amount = 1000n * 10n ** 18n;
      expected.push(event('BUD', 'Transfer', contracts.Treasury, accounts.recipient, amount),
        event('Treasury', 'BudgetDisbursed', id(`${description} | requestId`), accounts.recipient, amount),
        event('Timelock', 'CallExecuted', ...call), event('Governor', 'ProposalExecuted', proposalId));
    }
  } else {
    const weight = { 1: 400n, 2: 300n, 6: 100n }[index];
    expected.push(event('Governor', 'VoteCast', profile.demo[index].from, proposalId, 1, weight * 10n ** 18n, ''));
  }
  assert.deepEqual(receipt.logs.map(log => {
    assert.equal(log.removed, false);
    assert.equal(log.transactionHash, receipt.transactionHash);
    assert.equal(log.blockHash, block.hash);
    return { address: getAddress(log.address), topics: log.topics, data: log.data };
  }), expected, `D${index + 1} events`);
}

export async function governance(node, rpc, { profile, accounts, wallets, source }, admission) {
  const contracts = Object.fromEntries(profile.creates.map(c => [c.role, c.address]));
  const abi = Object.fromEntries(['Governor', 'Treasury', 'BUD', 'Timelock'].map(k => [k, new Interface(source.artifacts[k].abi)]));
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
    if (admission) await admission.wave(50);
    const signed = await sign(wallets[op.role], op, price);
    const { hash } = signed;
    await dispatch(node, op, signed, () => assert.equal(node.report.sends.length, 23 + i));
    const receipt = await rpc('eth_getTransactionReceipt', [hash]);
    const block = await header(rpc, receipt.blockNumber);
    const fee = verifyReceipt(op, hash, await rpc('eth_getTransactionByHash', [hash]), receipt,
      block, await rpc('eth_blockNumber'),
      await rpc('eth_getTransactionReceipt', [hash]), price);
    verifyDemoEvents(profile, abi, contracts, i, receipt, block);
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

export async function sequentialDemo({ timing, reviewSegment }) {
  const start = performance.now();
  const node = await createOfflineCase();
  try {
    assert.equal(node.report.endpoint, null);
    assert.equal(node.report.classification, 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET');
    const trace = { waves: [], stage: 'setup', timing, admission: timing && admissionWindow(timing) };
    const phases = [];
    trace.mark = (name, rawAt) => phases.push({ name, at: performance.now(), offset: trace.waves.length,
      ...(rawAt === undefined ? {} : { rawAt }) });
    const read = meter(node.rpc, trace);
    const rpc = (method, params) => method === 'eth_getLogs' ? readLogPages(read, params) : read(method, params);
    const fixture = await buildSyntheticCase({ save: node.save, rpc: (method, params) =>
      method.startsWith('anvil_') ? node.rpc(method, params) : rpc(method, params) }, PROFILE_TTL480);
    const { context, source, wallets } = fixture;
    const { profile } = context;
    const plan = Object.freeze([...profile.funding, ...profile.bootstrap]);
    const binding = { chainId: profile.chainId, genesis: source.SEPOLIA.genesisHash, localGenesis: node.anchor.hash,
      caseId: profile.caseId, source: profile.deploymentSource, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, policy: 'OFFLINE_SEQUENTIAL_E_ONLY', config: digest(profile.manifestTemplate),
      addresses: profile.creates.map(c => c.address), start: anchor(await header(rpc, 'latest')) };
    const claims = new Set();
    const env = { context, plan, state: await createState(profile, source), binding, rpc, trace };
    const directory = join(node.directory, 'sequential-ledger');
    let ledger = await openLedger(directory, binding, null);
    const reopen = () => openLedger(directory, binding, ledger.seal);
    const witness = await createWitness(join(node.directory, 'witness'), binding);
    const reviewer = await mkdtemp(join(tmpdir(), 'sc10-e-reviewer-'));
    let ordinal = 0;
    env.record = async event => {
      const pin = await witness.record(ledger, event);
      await outputNew(join(reviewer, `${ordinal++}.pin`), pin);
    };
    await env.record('START');
    let proof = await audit(env, ledger);
    const audits = [];
    const planHash = digest(plan);
    const deploymentStart = performance.now();
    for (const [index, op] of plan.entries()) {
      if (!env.authority) {
        ledger = await reopen();
        assert.equal(ledger.entries.length, index * 3, 'UNRESOLVED_TAIL');
        const point = { start: index, end: [...milestones].find(end => end > index), seal: ledger.seal,
          deployment: digest(binding), plan: planHash, audit: digest(proof) };
        const grant = await reviewSegment(Object.freeze(point));
        assert.equal(grant.point, digest(point), 'STALE_PREFIX');
        assert.ok(typeof grant.claim === 'string' && grant.claim && !claims.has(grant.claim), 'SESSION_CLAIM');
        claims.add(grant.claim);
        env.authority = syntheticSession(context, binding, { ...point, claim: grant.claim });
      }
      trace.stage = 'decision';
      trace.mark('preflight');
      await decide(node, env, ledger, reopen, wallets[op.role]);
      if (milestones.has(index + 1)) {
        env.authority.close();
        delete env.authority;
      }
      trace.stage = 'reconcile';
      trace.mark('reconcile');
      await reconcile(env, ledger);
      await env.record('CONFIRMED');
      assert.equal(node.report.sends.length, index + 1);
      if (milestones.has(index + 1)) {
        trace.stage = 'audit';
        trace.mark('audit');
        ledger = await reopen();
        const first = trace.waves.length;
        proof = await audit(env, ledger, { warm: true });
        audits.push({ count: index + 1, seal: ledger.seal, proof: digest(proof),
          session: ledger.entries.at(-3).intent.session.id, ...totals(trace.waves.slice(first)) });
      }
      trace.mark('end');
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
    await node.save('timing.json', { phases, waves: trace.waves });
    return { metrics, demo, audits, directory: node.directory, reviewer, seal: ledger.seal };
  } finally { await node.close(); }
}
