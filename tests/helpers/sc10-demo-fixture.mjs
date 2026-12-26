import { AbiCoder, Interface, id, keccak256 } from 'ethers';
import { SOURCE, sha256, validateCaseProfile } from '../../scripts/sc10_case_profile.mjs';
import { fundingFixture, encode } from './sc10-funding-synthetic.mjs';

// Public deterministic synthetic map; no historical/live Sepolia payload is reused.
export function demoFixture({ amount = 1000n * 10n ** 18n, rawDescription } = {}) {
  const fixture = fundingFixture(2, 'dao-budget-sc10-case-profile-v2', { caseId: 'sc10-demo-synthetic' });
  const profile = structuredClone(fixture.profile), contracts = Object.fromEntries(profile.creates.map(row => [row.role, row.address]));
  const governor = new Interface(['function propose(address[],uint256[],bytes[],string)', 'function castVote(uint256,uint8)', 'function queue(address[],uint256[],bytes[],bytes32)', 'function execute(address[],uint256[],bytes[],bytes32)']);
  const treasury = new Interface(['function disburse(bytes32,address,uint256)']);
  const coder = AbiCoder.defaultAbiCoder();
  const proposals = ['TC01: Chi ngân sách', 'TC02: Kiểm tra quorum'].map((title, index) => {
    const body = `${profile.caseId} | source=${SOURCE} | map=${profile.accountsSha256}`;
    const description = rawDescription ? rawDescription({ version: 1, title, body }, index) : JSON.stringify({ version: 1, title, body });
    const requestId = id(description + ' | requestId');
    const targets = [contracts.Treasury], values = ['0'];
    const calldatas = [treasury.encodeFunctionData('disburse', [requestId, fixture.accounts.recipient, amount])];
    const descriptionHash = id(description);
    const proposalId = BigInt(keccak256(coder.encode(['address[]', 'uint256[]', 'bytes[]', 'bytes32'], [targets, values, calldatas, descriptionHash]))).toString();
    return { description, requestId, descriptionHash, proposalId, targets, values, calldatas };
  });
  const [executed, defeated] = proposals;
  const calls = [
    ['propose', [executed.targets, executed.values, executed.calldatas, executed.description]],
    ['castVote', [executed.proposalId, 1]], ['castVote', [executed.proposalId, 1]],
    ['queue', [executed.targets, executed.values, executed.calldatas, executed.descriptionHash]],
    ['execute', [executed.targets, executed.values, executed.calldatas, executed.descriptionHash]],
    ['propose', [defeated.targets, defeated.values, defeated.calldatas, defeated.description]],
    ['castVote', [defeated.proposalId, 1]],
  ];
  calls.forEach(([name, args], index) => { profile.demo[index].data = governor.encodeFunctionData(name, args); });
  const profileBytes = encode(profile), input = { ...fixture.options, profileBytes, approvedProfileSha256: sha256(profileBytes) };
  validateCaseProfile(input);
  return { profile, input, proposals, governor, treasury, saved: fixture.saved };
}
