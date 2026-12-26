#!/usr/bin/env node
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AbiCoder, Interface, id, keccak256, toQuantity } from 'ethers';
import { validateCaseProfile } from './sc10_case_profile.mjs';
import { flags, readPublic, outputNew } from './sc10_case_cli.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';

const governor = new Interface(['function propose(address[],uint256[],bytes[],string)']);
const treasury = new Interface(['function disburse(bytes32,address,uint256)']);
const coder = AbiCoder.defaultAbiCoder();
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const keys = ['chainId', 'from', 'to', 'value', 'data', 'nonce', 'gas'];
const commonFlags = ['--profile', '--approve-profile-sha256', '--accounts', '--approve-accounts-sha256', '--action'];
const help = `Offline D1/D6 preparation ONLY: no wallet, secret, signing, RPC or sending.
prepare ${commonFlags.join(' <value> ')} <value> --output <NEW unsigned-transaction.json> --review-output <NEW review.json>
verify ${commonFlags.join(' <value> ')} <value> --transaction <unsigned-transaction.json> --output <NEW review.json>
--action is D1 or D6. Pin the independently approved profile/accounts SHA-256.
The transaction file is an unsigned EIP-1193 transaction object (not a request).
Only compare/import its seven fields in a separately approved operator wallet's
UNSIGNED preparation view. Never paste into a provider console or auto-send API.
Export those same seven unsigned fields for verify; fee/signature fields are not
accepted. A match is NOT runtime preflight, an approved wallet route or permission
to sign/send. If that wallet cannot preview/export exact calldata, HOLD.`;

/** Exact unsigned wallet input; preserves the profile's raw description bytes. */
export function prepareDemoPayload(input, action) {
  assert.ok(action === 'D1' || action === 'D6', 'DEMO_ACTION_MUST_BE_D1_OR_D6');
  const { profile, accounts, profileSha256, accountsSha256 } = validateCaseProfile(input);
  const operation = profile.demo[action === 'D1' ? 0 : 5];
  const decoded = governor.decodeFunctionData('propose', operation.data);
  const [targets, values, calldatas, description] = decoded;
  // This tool supports the packet's FR03/1,000 BUD scenario, not a new profile policy.
  const fr03 = parsePublicJson(description);
  assert.deepEqual(Object.keys(fr03).sort(), ['body', 'title', 'version']);
  assert.equal(fr03.version, 1);
  assert.equal(typeof fr03.title, 'string');
  assert.equal(typeof fr03.body, 'string');
  assert.ok(Array.from(fr03.title).length >= 5 && Array.from(fr03.title).length <= 120);
  assert.ok(Array.from(fr03.body).length >= 20 && Array.from(fr03.body).length <= 2000);
  const [requestId, recipient, amount] = treasury.decodeFunctionData('disburse', calldatas[0]);
  assert.equal(amount, 1000n * 10n ** 18n, 'PACKET_REQUIRES_1000_BUD');
  assert.equal(requestId, id(description + ' | requestId'));
  const descriptionHash = id(description);
  const proposalId = BigInt(keccak256(coder.encode(
    ['address[]', 'uint256[]', 'bytes[]', 'bytes32'],
    [targets, values, calldatas, descriptionHash],
  ))).toString();
  const data = governor.encodeFunctionData('propose', [targets, values, calldatas, description]);
  assert.equal(data, operation.data, 'PROFILE_CALLDATA_NOT_BYTE_EXACT');
  return {
    format: 'dao-budget-sc10-demo-payload-v1', status: 'OFFLINE_ONLY_NOT_AUTHORIZED',
    action, operationId: operation.id, caseId: profile.caseId, role: operation.role,
    profileSha256, accountsSha256, deploymentSource: profile.deploymentSource,
    transaction: {
      chainId: toQuantity(BigInt(profile.chainId)), from: operation.from, to: operation.to,
      value: toQuantity(BigInt(operation.valueWei)), data,
      nonce: toQuantity(BigInt(operation.nonce)), gas: toQuantity(BigInt(operation.gasLimit)),
    },
    proposal: {
      targets: Array.from(targets), values: values.map(String), calldatas: Array.from(calldatas),
      description, descriptionUtf8Hex: '0x' + Buffer.from(description, 'utf8').toString('hex'),
      descriptionHash, requestId, proposalId, recipient, amount: amount.toString(),
    },
    runtimeBindings: {
      chainId: profile.chainId, rpcUrl: profile.endpoint,
      contracts: Object.fromEntries(profile.creates.map(row => [row.role, row.address])),
      signer: accounts[operation.role], plannedNonce: operation.nonce,
      plannedGasLimit: operation.gasLimit, feeCapWei: profile.policy.feeCapWei,
      confirmations: profile.policy.confirmations,
    },
    unresolvedRuntimeRequirements: [
      'TV1/TV4-approved operator wallet, installed source and separate DEMO authorization',
      'B17 K2 deployment, canonical contract code/linkage/roles and exact wallet chain/account',
      'Current latest/pending nonce, balance, eligibility/delegated voting power and proposal absence',
      'Current simulation/estimate, approved fee quote/cap, gas and maximum debit review',
      'Live deployment name, API/manifest/runtime addresses and publication H/hash/revision match',
      'Separate human wallet confirmation for every D action; no signing or sending by this tool',
    ],
  };
}

/** Compare only public, unsigned wallet intent. No fee or runtime authority is inferred. */
export function verifyDemoTransaction(input, action, transactionBytes) {
  const result = prepareDemoPayload(input, action);
  const transaction = parsePublicJson(transactionBytes);
  assert.ok(transaction && typeof transaction === 'object' && !Array.isArray(transaction));
  assert.deepEqual(Object.keys(transaction).sort(), [...keys].sort(), 'UNSIGNED_TRANSACTION_FIELDS_MISMATCH');
  for (const key of keys) {
    assert.equal(typeof transaction[key], 'string', `TRANSACTION_${key}_MISMATCH`);
    // Address casing changes presentation, not the 20 bytes sent to the wallet.
    const actual = key === 'from' || key === 'to' ? transaction[key].toLowerCase() : transaction[key];
    const expected = key === 'from' || key === 'to' ? result.transaction[key].toLowerCase() : result.transaction[key];
    assert.equal(actual, expected, `TRANSACTION_${key}_MISMATCH`);
  }
  return { ...result, status: 'OFFLINE_PROFILE_MATCH_NOT_AUTHORIZATION' };
}

export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') { console.log(help); return 0; }
    const [command, ...rest] = argv;
    assert.ok(command === 'prepare' || command === 'verify', 'EXPECTED_PREPARE_OR_VERIFY');
    const args = flags(rest, [...commonFlags, '--output', ...(command === 'prepare' ? ['--review-output'] : ['--transaction'])]);
    const input = {
      profileBytes: await readPublic(args['--profile']), accountsBytes: await readPublic(args['--accounts']),
      approvedProfileSha256: args['--approve-profile-sha256'], approvedAccountsSha256: args['--approve-accounts-sha256'],
    };
    const result = command === 'prepare' ? prepareDemoPayload(input, args['--action'])
      : verifyDemoTransaction(input, args['--action'], await readPublic(args['--transaction']));
    if (command === 'prepare') {
      await outputNew(args['--output'], encode(result.transaction));
      await outputNew(args['--review-output'], encode(result));
    } else await outputNew(args['--output'], encode(result));
    console.log(JSON.stringify({ status: result.status, action: result.action, proposalId: result.proposal.proposalId }));
    return 0;
  } catch (error) {
    console.error('OFFLINE_DEMO_REJECTED:', error.code ?? error.message);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
