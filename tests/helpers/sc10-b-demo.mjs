import assert from 'node:assert/strict';
import { AbiCoder, getAddress, id, Interface, keccak256, toBeHex, toQuantity, ZeroHash } from 'ethers';

const unit = 10n ** 18n;
const types = ['address[]', 'uint256[]', 'bytes[]', 'bytes32'];
const encode = (types, args) => keccak256(AbiCoder.defaultAbiCoder().encode(types, args));

function decodeProposal(governor, op) {
  const [targets, values, data, description] = governor.decodeFunctionData('propose', op.data);
  const args = [[...targets], [...values], [...data], id(description)];
  return { args, description, proposalId: encode(types, args), requestId: id(`${description} | requestId`), proposer: op.from };
}

function verifyDemoEvents(profile, abi, contracts, index, receipt, block, proposal) {
  const { config, accounts } = profile.manifestTemplate;
  const { args, description, proposalId, requestId, proposer } = proposal;
  const [targets, values, data, descriptionHash] = args;
  const event = (key, name, ...fields) => ({ address: contracts[key], ...abi[key].encodeEventLog(name, fields) });
  const expected = [];
  if (index === 0 || index === 5) {
    const start = BigInt(block.timestamp) + BigInt(config.votingDelay);
    expected.push(event('Governor', 'ProposalCreated', proposalId, proposer, targets, values, [''], data,
      start, start + BigInt(config.votingPeriod), description));
  } else if (index === 3 || index === 4) {
    const salt = toBeHex((BigInt(contracts.Governor) << 96n) ^ BigInt(descriptionHash), 32);
    const operation = encode([...types, 'bytes32'], [targets, values, data, ZeroHash, salt]);
    const call = [operation, 0, targets[0], values[0], data[0]];
    if (index === 3) {
      expected.push(event('Timelock', 'CallScheduled', ...call, ZeroHash, config.minDelay),
        event('Timelock', 'CallSalt', operation, salt),
        event('Governor', 'ProposalQueued', proposalId, BigInt(block.timestamp) + BigInt(config.minDelay)));
    } else {
      const amount = 1000n * unit;
      expected.push(event('BUD', 'Transfer', contracts.Treasury, accounts.recipient, amount),
        event('Treasury', 'BudgetDisbursed', requestId, accounts.recipient, amount),
        event('Timelock', 'CallExecuted', ...call), event('Governor', 'ProposalExecuted', proposalId));
    }
  } else {
    const weight = { 1: 400n, 2: 300n, 6: 100n }[index];
    expected.push(event('Governor', 'VoteCast', profile.demo[index].from, proposalId, 1, weight * unit, ''));
  }
  assert.deepEqual(receipt.logs.map(log => {
    assert.equal(log.removed, false);
    assert.equal(log.transactionHash, receipt.transactionHash);
    assert.equal(log.blockHash, block.hash);
    assert.equal(log.blockNumber, block.number);
    return { address: getAddress(log.address), topics: log.topics, data: log.data };
  }), expected, `D${index + 1} events`);
}

export function demoChecks(profile, source) {
  const contracts = Object.fromEntries(profile.creates.map(c => [c.role, c.address]));
  const abi = Object.fromEntries(['Governor', 'Treasury', 'BUD', 'Timelock'].map(k => [k, new Interface(source.artifacts[k].abi)]));
  const plans = [0, 5].map(i => decodeProposal(abi.Governor, profile.demo[i]));
  return { contracts, abi, plans, effect: i => (receipt, block) =>
    verifyDemoEvents(profile, abi, contracts, i, receipt, block, plans[i < 5 ? 0 : 1]) };
}

function headers(rpc) {
  const header = async number => {
    const block = await rpc('eth_getBlockByNumber', [number, false]);
    assert.equal(block.number, number);
    assert.match(block.hash, /^0x[0-9a-f]{64}$/);
    return block;
  };
  return header;
}

export async function governance({ profile, accounts, source, rpc, mine, execute }) {
  const checks = demoChecks(profile, source);
  const { contracts, effect } = checks;
  const header = headers(rpc);
  assert.equal(profile.demo.length, 7);
  assert.deepEqual(profile.manifestTemplate.accounts, accounts);
  const transactions = [];
  for (const [i, op] of profile.demo.entries()) {
    assert.equal(op.from, accounts[op.role]);
    assert.equal(op.to, contracts.Governor);
    assert.equal(BigInt(op.valueWei), 0n);
    const blocks = [0, 63, 0, 303, 123, 0, 63][i];
    if (blocks) await mine(blocks);
    const { transactionHash: hash, receipt, operationId, status } = await execute(i, effect(i));
    assert.equal(status, 'CONFIRMED_K2');
    assert.equal(operationId, op.id);
    assert.equal(receipt.transactionHash, hash);
    const block = await header(receipt.blockNumber);
    assert.equal(block.hash, receipt.blockHash);
    const fee = BigInt(receipt.gasUsed) * BigInt(receipt.effectiveGasPrice);
    transactions.push({ operationId, hash, block: String(BigInt(block.number)), blockHash: block.hash, feeWei: String(fee) });
  }
  await mine(304);
  return verifyGovernance(checks, accounts, rpc, transactions);
}

export async function verifyGovernance({ contracts, abi, plans }, accounts, rpc, transactions) {
  assert.equal(transactions.length, 7);
  const header = headers(rpc);
  const at = toQuantity(BigInt(await rpc('eth_blockNumber')) - 2n);
  const anchor = await header(at);
  const call = async (role, name, args) => {
    const result = await rpc('eth_call', [{ to: contracts[role], data: abi[role].encodeFunctionData(name, args) }, at]);
    return abi[role].decodeFunctionResult(name, result);
  };
  const proposals = [];
  for (const [i, state, weight] of [[0, 'Executed', 700n], [1, 'Defeated', 100n]]) {
    const { args, proposalId, requestId } = plans[i];
    const [proposal] = await call('Governor', 'hashProposal', args);
    assert.equal(proposal, BigInt(proposalId));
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
  for (const tx of transactions) {
    assert.equal((await header(toQuantity(BigInt(tx.block)))).hash, tx.blockHash);
  }
  assert.equal((await header(at)).hash, anchor.hash);
  return { transactions, proposals, at, treasuryBUD: String(treasury / unit), recipientBUD: String(recipient / unit) };
}
