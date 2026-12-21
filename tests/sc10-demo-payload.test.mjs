import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AbiCoder, JsonRpcProvider, Wallet, id, keccak256 } from 'ethers';
import { prepareDemoPayload, verifyDemoTransaction, main } from '../scripts/sc10_demo_payload.mjs';
import { sha256 } from '../scripts/sc10_case_profile.mjs';
import { demoFixture } from './helpers/sc10-demo-fixture.mjs';
const encode = value => Buffer.from(JSON.stringify(value));

test('D1 and D6 reproduce exact profile transaction bytes and independently derived proposal identity', () => {
  const { input, profile, proposals, governor, treasury } = demoFixture();
  for (const [action, index, candidate] of [['D1', 0, proposals[0]], ['D6', 5, proposals[1]]]) {
    const result = prepareDemoPayload(input, action), operation = profile.demo[index];
    assert.equal(result.transaction.to, operation.to);
    assert.equal(result.transaction.from, operation.from);
    assert.equal(result.transaction.chainId, '0xaa36a7');
    assert.equal(result.transaction.value, '0x0');
    assert.equal(BigInt(result.transaction.nonce).toString(), operation.nonce);
    assert.equal(BigInt(result.transaction.gas).toString(), operation.gasLimit);
    assert.deepEqual(Buffer.from(result.transaction.data.slice(2), 'hex'), Buffer.from(operation.data.slice(2), 'hex'));
    assert.deepEqual(result.proposal.targets, candidate.targets);
    assert.deepEqual(result.proposal.values, ['0']);
    assert.deepEqual(result.proposal.calldatas, candidate.calldatas);
    assert.equal(result.proposal.description, candidate.description);
    assert.equal(result.proposal.descriptionHash, id(candidate.description));
    assert.equal(result.proposal.requestId, id(candidate.description + ' | requestId'));
    assert.equal(result.proposal.proposalId, candidate.proposalId);
    const call = governor.decodeFunctionData('propose', result.transaction.data);
    const payment = treasury.decodeFunctionData('disburse', call[2][0]);
    assert.equal(payment[0], result.proposal.requestId);
    assert.equal(payment[1], result.proposal.recipient);
    assert.equal(payment[2], 1000n * 10n ** 18n);
    const abiHash = keccak256(AbiCoder.defaultAbiCoder().encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], [call[0], call[1], call[2], id(call[3])]));
    assert.equal(BigInt(abiHash).toString(), result.proposal.proposalId);
    assert.deepEqual(governor.encodeFunctionData('propose', Array.from(call)), operation.data);
    assert.equal(result.runtimeBindings.contracts.Governor, operation.to);
    assert.equal(result.runtimeBindings.contracts.Treasury, candidate.targets[0]);
    assert.equal(verifyDemoTransaction(input, action, encode(result.transaction)).status, 'OFFLINE_PROFILE_MATCH_NOT_AUTHORIZATION');
  }
  assert.notEqual(proposals[0].proposalId, proposals[1].proposalId);
  assert.notEqual(proposals[0].requestId, proposals[1].requestId);
});

test('raw FR03 Unicode, key order and whitespace are preserved rather than reserialized', () => {
  const { input, proposals } = demoFixture({ rawDescription: value => ` { "body":${JSON.stringify(value.body + ' 🌿')}, "title":${JSON.stringify(value.title)}, "version":1 }\n` });
  for (const [index, action] of ['D1', 'D6'].entries()) {
    const result = prepareDemoPayload(input, action);
    assert.equal(result.proposal.description, proposals[index].description);
    assert.equal(result.proposal.descriptionUtf8Hex, '0x' + Buffer.from(proposals[index].description).toString('hex'));
    assert.equal(result.proposal.descriptionHash, keccak256(result.proposal.descriptionUtf8Hex));
    assert.notEqual(result.proposal.descriptionHash, id(JSON.stringify(JSON.parse(proposals[index].description))));
  }
});

test('every pinned transaction field, action swap, trailing bytes and extra signing fields reject', () => {
  const { input } = demoFixture();
  const expected = prepareDemoPayload(input, 'D1').transaction;
  for (const [key, value] of [
    ['chainId', '0x1'], ['from', '0x1111111111111111111111111111111111111111'],
    ['to', '0x2222222222222222222222222222222222222222'], ['value', '0x1'],
    ['data', expected.data + '00'], ['nonce', '0x0'], ['gas', '0x1'],
  ]) assert.throws(() => verifyDemoTransaction(input, 'D1', encode({ ...expected, [key]: value })), new RegExp(`TRANSACTION_${key}_MISMATCH`));
  for (const key of Object.keys(expected)) {
    const draft = { ...expected }; delete draft[key];
    assert.throws(() => verifyDemoTransaction(input, 'D1', encode(draft)), /FIELDS_MISMATCH/);
  }
  for (const key of ['gasPrice', 'maxFeePerGas', 'privateKey', 'r', 'signature', 'method']) {
    assert.throws(() => verifyDemoTransaction(input, 'D1', encode({ ...expected, [key]: '0x1' })), /FIELDS_MISMATCH/);
  }
  const duplicate = JSON.stringify(expected).replace('"value":"0x0"', '"value":"0x1","value":"0x0"');
  assert.throws(() => verifyDemoTransaction(input, 'D1', Buffer.from(duplicate)), /Duplicate public JSON/);
  assert.throws(() => verifyDemoTransaction(input, 'D6', encode(expected)));
  assert.throws(() => prepareDemoPayload(input, 'D2'), /D1_OR_D6/);
  const lower = { ...expected, from: expected.from.toLowerCase(), to: expected.to.toLowerCase() };
  assert.equal(verifyDemoTransaction(input, 'D1', encode(lower)).status, 'OFFLINE_PROFILE_MATCH_NOT_AUTHORIZATION');
});

test('profile/map digest drift, recipient/request edits, and non-packet amounts cannot get a prepared wallet payload', () => {
  const { input, profile, governor, treasury, proposals } = demoFixture();
  for (const key of ['approvedProfileSha256', 'approvedAccountsSha256']) {
    assert.throws(() => prepareDemoPayload({ ...input, [key]: '0'.repeat(64) }, 'D1'), /INVALID_CASE_PROFILE/);
  }
  for (const payment of [
    ['0x' + '11'.repeat(32), proposals[0].targets[0], 1000n * 10n ** 18n],
    [proposals[0].requestId, '0x1111111111111111111111111111111111111111', 1000n * 10n ** 18n],
  ]) {
    const changed = structuredClone(profile);
    changed.demo[0].data = governor.encodeFunctionData('propose', [proposals[0].targets, ['0'], [treasury.encodeFunctionData('disburse', payment)], proposals[0].description]);
    const profileBytes = encode(changed);
    assert.throws(() => prepareDemoPayload({ ...input, profileBytes, approvedProfileSha256: sha256(profileBytes) }, 'D1'), /INVALID_CASE_PROFILE/);
  }
  assert.throws(() => prepareDemoPayload(demoFixture({ amount: 1n }).input, 'D1'), /PACKET_REQUIRES_1000_BUD/);
});

test('prepare/verify CLI creates usable unsigned JSON exclusively, without network, signer or provider calls', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'sc10-demo-offline-'));
  const { input, saved } = demoFixture();
  const original = { fetch: globalThis.fetch, ethereum: globalThis.ethereum, sign: Wallet.prototype.signTransaction, send: JsonRpcProvider.prototype.send };
  const calls = [];
  const deny = name => () => { calls.push(name); throw new Error(`Forbidden ${name}`); };
  globalThis.fetch = deny('fetch'); globalThis.ethereum = { request: deny('wallet') };
  Wallet.prototype.signTransaction = deny('sign'); JsonRpcProvider.prototype.send = deny('rpc');
  try {
    const profile = join(directory, 'profile.json'), accounts = join(directory, 'accounts.json');
    await writeFile(profile, input.profileBytes); await writeFile(accounts, input.accountsBytes);
    const common = ['--profile', profile, '--approve-profile-sha256', input.approvedProfileSha256,
      '--accounts', accounts, '--approve-accounts-sha256', input.approvedAccountsSha256];
    for (const action of ['D1', 'D6']) {
      const output = join(directory, `${action}-transaction.json`), review = join(directory, `${action}-review.json`);
      assert.equal(await main(['prepare', ...common, '--action', action, '--output', output, '--review-output', review]), 0);
      const unsigned = JSON.parse(await readFile(output));
      assert.deepEqual(unsigned, prepareDemoPayload(input, action).transaction);
      assert.deepEqual(Object.keys(unsigned).sort(), ['chainId', 'data', 'from', 'gas', 'nonce', 'to', 'value']);
      const reviewed = JSON.parse(await readFile(review));
      assert.equal(reviewed.status, 'OFFLINE_ONLY_NOT_AUTHORIZED');
      const verified = join(directory, `${action}-verified.json`);
      assert.equal(await main(['verify', ...common, '--action', action, '--transaction', output, '--output', verified]), 0);
      assert.equal(JSON.parse(await readFile(verified)).status, 'OFFLINE_PROFILE_MATCH_NOT_AUTHORIZATION');
      assert.equal(await main(['prepare', ...common, '--action', action, '--output', output, '--review-output', review]), 1);
    }
    assert.deepEqual(calls, []);
    assert.deepEqual([saved.loads, saved.signs, saved.sends, saved.rpc.length], [0, 0, 0, 0]);
    assert.equal(await main(['send', ...common]), 1);
  } finally {
    globalThis.fetch = original.fetch; globalThis.ethereum = original.ethereum;
    Wallet.prototype.signTransaction = original.sign; JsonRpcProvider.prototype.send = original.send;
    await rm(directory, { recursive: true, force: true });
  }
});
