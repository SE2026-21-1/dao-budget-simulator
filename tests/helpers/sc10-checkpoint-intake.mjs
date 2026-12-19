import assert from 'node:assert/strict';
import { Interface } from 'ethers';
import { isAncillaryTopic } from '../../indexer/ancillary-abi.ts';
import { assertBe06ManifestIntake, parseBe06Manifest } from '../../indexer/be06/manifest.ts';
import { readChainMetadata } from '../../indexer/be06/rebuild.ts';
import { parseConfig } from '../../indexer/config.ts';
import { canonical, reconcile } from '../../indexer/projection/chain.ts';
import { buildModel } from '../../indexer/projection/model.ts';
import { readBatch } from '../../indexer/reader.ts';
import { quantity } from '../../indexer/rpc.ts';

const roles = { Governor: 'governor', Timelock: 'timelock', Treasury: 'treasury', BUD: 'budget_token' };
const governor = new Interface(['function propose(address[],uint256[],bytes[],string)']);
// Required by the config parser only. All reads use the caller's owned transport.
const rpcUrl = 'http://127.0.0.1:0';

export async function checkCheckpointIntake({ manifest, receipts, rpc, profile }) {
  assert.equal(manifest.format, 'dao-budget-sepolia-governance-v1');
  assert.equal(manifest.mode, 'DISPOSABLE_FORK_NOT_TESTNET');
  assert.equal(manifest.status, 'DEPLOYED_K2');
  assert.equal(manifest.confirmations, '2');
  assert.equal(manifest.chainId, profile.chainId);
  assert.equal(manifest.sourceCommit, profile.deploymentSource);
  assert.deepEqual(manifest.config, profile.manifestTemplate.config);
  assert.equal(receipts.length, 30);
  const transport = { call: rpc };
  const h = quantity(await rpc('eth_blockNumber', []), 'head') - 2n;
  assert.ok(h >= BigInt(receipts.at(-1).blockNumber));
  assert.throws(() => parseBe06Manifest(manifest, rpcUrl, String(h)), {
    code: 'INVALID_CONFIG', message: /Sepolia handoff requires/,
  });

  // Build only a scanner scope, never a replacement deployment manifest.
  const { GOV, Treasury, Governor } = manifest.contracts;
  for (const { role, address } of profile.creates) {
    const contract = manifest.contracts[role];
    assert.equal(contract.address, address);
    assert.equal(contract.abiVersion, profile.manifestTemplate.contracts[role].abiVersion);
  }
  const config = parseConfig({
    chainId: manifest.chainId, deploymentId: '1', confirmations: 2, batchSize: '500',
    fromBlock: String(BigInt(receipts[0].blockNumber)), toBlock: String(h),
    contracts: Object.entries(roles).map(([key, role]) => ({ ...manifest.contracts[key], role })),
  }, { RPC_URL: rpcUrl });
  assert.throws(() => assertBe06ManifestIntake({ format: manifest.format, config }), { code: 'BE06_BUNDLE_REQUIRED' });
  const { batch, discardedOutsideDeployment } = await readBatch(config, transport, config.fromBlock, h);
  assert.equal(discardedOutsideDeployment, 0);
  const blockAt = number => batch.blocks[Number(BigInt(number) - config.fromBlock)];
  const operations = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  assert.equal(operations.length, receipts.length);
  assert.equal(new Set(receipts.map(r => r.transactionHash)).size, receipts.length);
  const expectedLogs = [];
  const indexed = new Set(Object.keys(roles).map(key => manifest.contracts[key].address.toLowerCase()));
  for (const [index, receipt] of receipts.entries()) {
    const op = operations[index];
    const block = blockAt(receipt.blockNumber);
    assert.equal(BigInt(receipt.status), 1n);
    assert.equal(receipt.blockHash, block.hash);
    assert.equal(block.transactions[Number(receipt.transactionIndex)], receipt.transactionHash);
    assert.equal(receipt.from, op.from.toLowerCase());
    assert.equal(receipt.to, op.to?.toLowerCase() ?? null);
    if (op.stage === 'BOOTSTRAP') assert.equal(manifest.transactions[index - profile.funding.length].transactionHash, receipt.transactionHash);
    if (op.createdRole) {
      const contract = manifest.contracts[op.createdRole];
      assert.equal(receipt.contractAddress, contract.address.toLowerCase());
      assert.equal(receipt.transactionHash, contract.transactionHash);
      assert.equal(String(block.number), contract.deploymentBlock);
    }
    // GOV is metadata, not one of the four indexed event sources.
    for (const log of receipt.logs) if (indexed.has(log.address)) expectedLogs.push(log);
  }
  assert.equal(batch.logs.length, expectedLogs.length);
  const events = [];
  for (const [index, { log, decode }] of batch.logs.entries()) {
    const expected = expectedLogs[index];
    for (const field of ['address', 'blockHash', 'transactionHash', 'logIndex', 'topics', 'data']) {
      assert.deepEqual(log.rawLog[field], expected[field]);
    }
    assert.equal(decode.status, 'decoded', `${log.contract.role}: ${decode.message}`);
    if (isAncillaryTopic(log.contract.role, log.topics[0])) continue;
    events.push({
      id: `${log.blockHash}:${log.logIndex}`, role: log.contract.role, address: log.contract.address,
      block: String(log.blockNumber), blockHash: log.blockHash, timestamp: String(blockAt(log.blockNumber).timestamp),
      tx: log.transactionHash, txIndex: String(log.transactionIndex), logIndex: String(log.logIndex),
      name: decode.eventName, payload: decode.payload,
    });
  }

  const { hash, timestamp } = blockAt(h);
  const metadata = await readChainMetadata(config, transport, h, hash, timestamp, {
    address: GOV.address.toLowerCase(), deploymentBlock: BigInt(GOV.deploymentBlock), abiVersion: GOV.abiVersion,
  });
  for (const [key, value] of Object.entries(metadata.governanceConfig)) assert.equal(value, manifest.config[key], key);
  const model = buildModel(events, Treasury.address.toLowerCase(), Governor.address.toLowerCase());
  const evaluated = await reconcile(config, transport, hash, timestamp, model);
  const proposals = model.proposals.map(p => evaluated.get(p.id).state);
  assert.deepEqual(proposals, ['Executed', 'Defeated']);
  for (const [index, p] of model.proposals.entries()) {
    const op = profile.demo[index === 0 ? 0 : 5];
    assert.equal(p.proposer, op.from.toLowerCase());
    assert.equal(governor.encodeFunctionData('propose', [p.targets, p.values, p.calldatas, p.description]), op.data);
  }
  assert.equal(model.votes.length, 3);
  for (const [i, demoIndex, proposalIndex, weight] of [[0, 1, 0, 400n], [1, 2, 0, 300n], [2, 6, 1, 100n]]) {
    const vote = model.votes[i];
    assert.equal(vote.proposal, model.proposals[proposalIndex]);
    assert.equal(vote.voter, profile.demo[demoIndex].from.toLowerCase());
    assert.equal(vote.support, 1);
    assert.equal(BigInt(vote.weight), weight * 10n ** 18n);
    assert.equal(vote.source.tx, receipts[profile.funding.length + profile.bootstrap.length + demoIndex].transactionHash);
  }
  assert.equal(model.disbursements.length, 1);
  assert.equal(model.disbursements[0].proposal, model.proposals[0]);
  assert.equal(model.disbursements[0].source.tx, model.proposals[0].executed.tx);
  assert.equal(BigInt(model.totalOut), 1000n * 10n ** 18n);
  assert.equal(BigInt(model.balance), 9000n * 10n ** 18n);
  assert.equal(String(model.totalIn), manifest.config.treasurySeed);
  assert.equal(String(model.totalOut), model.proposals[0].amount);
  assert.equal(String(model.balance), metadata.treasuryBalance);
  await canonical(config, transport, h, hash);
  assert.ok(quantity(await rpc('eth_blockNumber', []), 'final head') >= h + 2n);
  return {
    classification: 'OWNED_OFFLINE_ANVIL_ONLY_NOT_SEPOLIA_ACCEPTANCE',
    strictBe06: { forkManifest: 'INVALID_CONFIG', unverifiedIntake: 'BE06_BUNDLE_REQUIRED' },
    atBlock: String(h), blockHash: hash, contracts: Object.keys(metadata.contractCodeHashes).length,
    rawEvents: batch.logs.length, businessEvents: events.length, proposals,
    votes: model.votes.length, disbursements: model.disbursements.length,
    treasury: { totalIn: String(model.totalIn), totalOut: String(model.totalOut), balance: metadata.treasuryBalance },
  };
}
