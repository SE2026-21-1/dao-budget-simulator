import assert from 'node:assert/strict';
import { id, Interface, toQuantity, Transaction } from 'ethers';
import { SOURCE_ROOT, syntheticActors } from './sc10-case-fork.mjs';
import { verifyReceipt } from './sc10-checkpoint.mjs';
import { checkIntake } from './sc10-option-c-intake.mjs';

// Separate simulation after bootstrap; no bootstrap authorization or operational signer is reused.
export async function runDemo({ fork, fixture, bundle, provenanceSha256 }) {
  const { profile, source } = fixture;
  const { accounts, wallets } = syntheticActors();
  assert.equal(fork.report.classification, 'OFFLINE_ANVIL_WITH_SEPOLIA_GENESIS_FIXTURE_NOT_TESTNET');
  assert.equal(fork.report.sends.length, 23);
  assert.deepEqual(profile.manifestTemplate.accounts, accounts);
  assert.equal(profile.demo.length, 7);
  await fork.verifyOwned();
  const { rpc } = fork;
  const contracts = Object.fromEntries(profile.creates.map(c => [c.role, c.address]));
  const abi = Object.fromEntries(['Governor', 'Treasury', 'BUD'].map(role => [role, new Interface(source.artifacts[role].abi)]));
  const price = BigInt(profile.policy.feeCapWei);
  const transactions = [];
  let expected;
  fork.beginScenario('option-c-synthetic-demo', signed => {
    assert.equal(signed.hash, expected);
    expected = undefined;
  });
  for (const [i, op] of profile.demo.entries()) {
    assert.equal(op.from, accounts[op.role]);
    assert.equal(op.to, contracts.Governor);
    assert.equal(BigInt(op.valueWei), 0n);
    const wait = [0, 63, 0, 303, 123, 0, 63][i];
    if (wait) await rpc('anvil_mine', [toQuantity(wait)]);
    assert.equal(BigInt(await rpc('eth_getTransactionCount', [op.from, 'pending'])), BigInt(op.nonce));
    const raw = await wallets[op.role].signTransaction({ chainId: 11155111, type: 0, to: op.to, data: op.data,
      nonce: Number(op.nonce), value: 0n, gasLimit: BigInt(op.gasLimit), gasPrice: price });
    const hash = Transaction.from(raw).hash;
    expected = hash;
    assert.equal(await rpc('eth_sendRawTransaction', [raw]), hash);
    const receipt = await rpc('eth_getTransactionReceipt', [hash]);
    const fee = verifyReceipt(op, hash, await rpc('eth_getTransactionByHash', [hash]), receipt,
      await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]), await rpc('eth_blockNumber'),
      await rpc('eth_getTransactionReceipt', [hash]), price);
    transactions.push({ operationId: op.id, hash, block: String(BigInt(receipt.blockNumber)), blockHash: receipt.blockHash, feeWei: String(fee) });
  }
  assert.equal(fork.report.sends.length, 30);
  await rpc('anvil_mine', ['0x130']);
  const at = toQuantity(BigInt(await rpc('eth_blockNumber')) - 2n);
  const call = async (role, name, args) => {
    const result = await rpc('eth_call', [{ to: contracts[role], data: abi[role].encodeFunctionData(name, args) }, at]);
    return abi[role].decodeFunctionResult(name, result);
  };
  const proposals = [], unit = 10n ** 18n;
  for (const [i, state, weight] of [[0, 'Executed', 700n], [5, 'Defeated', 100n]]) {
    const op = profile.demo[i];
    const [targets, values, data, description] = abi.Governor.decodeFunctionData('propose', op.data);
    const [proposal] = await call('Governor', 'hashProposal', [[...targets], [...values], [...data], id(description)]);
    const requestId = id(`${description} | requestId`);
    assert.equal((await call('Governor', 'state', [proposal]))[0], i === 0 ? 7n : 3n);
    assert.deepEqual([...await call('Governor', 'proposalVotes', [proposal])], [0n, weight * unit, 0n]);
    assert.equal((await call('Treasury', 'paidRequests', [requestId]))[0], i === 0);
    proposals.push({ proposal_id: String(proposal), request_id: requestId, proposer: op.from.toLowerCase(), state,
      for_votes: String(weight * unit), against_votes: '0', abstain_votes: '0', transaction_hash: transactions[i].hash });
  }
  assert.equal((await call('BUD', 'balanceOf', [contracts.Treasury]))[0], 9000n * unit);
  assert.equal((await call('BUD', 'balanceOf', [accounts.recipient]))[0], 1000n * unit);
  const receipts = await Promise.all(fork.report.sends.map(({ hash }) => rpc('eth_getTransactionReceipt', [hash])));
  const intake = await checkIntake({ bundle, provenanceSha256, rpcUrl: fork.report.firewallEndpoint, root: SOURCE_ROOT,
    postgresBin: process.env.SC10_PG_BIN, browserModule: process.env.QA07_PLAYWRIGHT_MODULE, chromeBin: process.env.QA07_CHROME_BIN,
    demo: { proposals, accounts, transactions, receipts, atBlock: String(BigInt(at)) } });
  return { classification: fork.report.classification, transactions, proposals, intake };
}
