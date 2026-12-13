import assert from 'node:assert/strict';
import { Interface } from 'ethers';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';

export { fixture, SOURCE, hash, encode, blockHash, ChainRpc, addresses, BASE_TIME };
// SYNTHETIC public JSON only. These internally consistent records are NOT a
// source audit, signature, actual receipt/manifest or deployment acceptance.
const SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf';
const specs = {
  GOV: ['GovernanceToken', 'sc02-governance-token-v1'], BUD: ['BudgetToken', 'oz-5.4.0-erc20'],
  Treasury: ['Treasury', 'sc01-itreasury-v1'], Timelock: ['TimelockController', 'oz-5.4.0-timelock'],
  Governor: ['BudgetGovernor', 'oz-5.4.0-governor'],
} as const;
const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const encode = (value: unknown) => Buffer.from(JSON.stringify(value));
const blockHash = (n: number) => `0x${n.toString(16).padStart(64, '0')}`;
const flags = { canSign: false, canSend: false, canResume: false };
type SyntheticContract = { address: string; abiVersion: string; deploymentBlock: string; transactionHash: string };

const BASE_TIME = 1_800_000_000n;
const GENESIS = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const addresses = {
  treasury: '0x1111111111111111111111111111111111111111',
  governor: '0x2222222222222222222222222222222222222222',
  timelock: '0x3333333333333333333333333333333333333333',
  budget_token: '0x4444444444444444444444444444444444444444',
  gov: '0x5555555555555555555555555555555555555555',
};
type SyntheticReceipt = {
  transactionHash: string; status: string; blockNumber: string; blockHash: string; transactionIndex: string;
  contractAddress: string | null; from: string; to: string | null; logs: unknown[];
};
const abi = new Interface([
  'function CLOCK_MODE() view returns (string)', 'function clock() view returns (uint48)',
  'function token() view returns (address)', 'function treasury() view returns (address)', 'function timelock() view returns (address)',
  'function proposalThreshold() view returns (uint256)', 'function votingDelay() view returns (uint256)',
  'function votingPeriod() view returns (uint256)', 'function quorumNumerator() view returns (uint256)',
  'function quorumDenominator() view returns (uint256)', 'function budgetToken() view returns (address)',
  'function getMinDelay() view returns (uint256)', 'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)', 'function state(uint256) view returns (uint8)',
  'function quorum(uint256) view returns (uint256)', 'function proposalVotes(uint256) view returns (uint256,uint256,uint256)',
  'function getTimestamp(bytes32) view returns (uint256)',
]);

// Original native-test Anvil defaults remain unchanged; verified bundle cases
// explicitly supply public synthetic Sepolia identities and receipt membership.
class ChainRpc {
  head: bigint;
  governanceToken: string;
  readonly chainId: bigint;
  readonly atBlock: bigint;
  readonly contracts: typeof addresses;
  readonly receipts: SyntheticReceipt[];
  calls: { method: string; params: unknown[] }[] = [];
  constructor({ chainId = 31337n, atBlock = 10n, contracts = addresses, receipts = [] }: {
    chainId?: bigint; atBlock?: bigint; contracts?: typeof addresses; receipts?: SyntheticReceipt[];
  } = {}) {
    this.chainId = chainId; this.atBlock = atBlock; this.contracts = contracts;
    this.head = atBlock + 2n; this.governanceToken = contracts.gov;
    this.receipts = structuredClone(receipts);
  }
  private header(number: bigint) {
    const hash = (n: bigint) => this.chainId === 11155111n && n === 0n ? GENESIS : blockHash(Number(n));
    return { number: `0x${number.toString(16)}`, hash: hash(number),
      parentHash: number === 0n ? blockHash(0) : hash(number - 1n), timestamp: `0x${(BASE_TIME + number).toString(16)}`,
      transactions: this.receipts.filter(receipt => BigInt(receipt.blockNumber) === number)
        .sort((a, b) => Number(BigInt(a.transactionIndex) - BigInt(b.transactionIndex))).map(receipt => receipt.transactionHash) };
  }
  async call(method: string, params: unknown[]): Promise<unknown> {
    this.calls.push({ method, params });
    if (method === 'eth_chainId') return `0x${this.chainId.toString(16)}`;
    if (method === 'eth_blockNumber') return `0x${this.head.toString(16)}`;
    if (method === 'eth_getBlockByNumber') return this.header(BigInt(String(params[0])));
    if (method === 'eth_getBlockByHash') {
      const hash = String(params[0]), number = hash === GENESIS ? 0n : BigInt(hash);
      return number <= this.head && this.header(number).hash === hash ? this.header(number) : null;
    }
    if (method === 'eth_getTransactionReceipt') return structuredClone(this.receipts.find(receipt => receipt.transactionHash === params[0]) ?? null);
    if (method === 'eth_getLogs') return [];
    if (method === 'eth_getCode') return '0x60006000';
    if (method === 'eth_call') {
      const transaction = params[0];
      assert.ok(transaction && typeof transaction === 'object' && 'data' in transaction);
      const parsed = abi.parseTransaction({ data: String(transaction.data) });
      assert.ok(parsed, 'Unexpected synthetic calldata');
      const results: Record<string, unknown[]> = {
        CLOCK_MODE: ['mode=timestamp'], clock: [BASE_TIME + this.atBlock], token: [this.governanceToken],
        treasury: [this.contracts.treasury], timelock: [this.contracts.timelock],
        proposalThreshold: [50n], votingDelay: [60n], votingPeriod: [300n],
        quorumNumerator: [20n], quorumDenominator: [100n], budgetToken: [this.contracts.budget_token],
        getMinDelay: [120n], totalSupply: [2_000n], balanceOf: [0n], state: [0n], quorum: [200n],
        proposalVotes: [0n, 0n, 0n], getTimestamp: [0n],
      };
      return abi.encodeFunctionResult(parsed.fragment, results[parsed.name]!);
    }
    throw new Error(`Unexpected synthetic RPC method ${method}`);
  }
}

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'be06-public-SYNTHETIC-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'abi'));
  const files = new Map<string, Buffer>();
  const bindings = { caseId: 'SYNTHETIC-NOT-DEPLOYED', campaignId: 'PUBLIC-IO-TEST', profileSha256: '1'.repeat(64),
    accountsSha256: '2'.repeat(64), fundingJournalSha256: '3'.repeat(64), historySha256: '4'.repeat(64),
    helperSha: '5'.repeat(40), sourceCommit: SOURCE, prefixProofSha256: '6'.repeat(64) };
  const contracts: Record<string, SyntheticContract> = {};
  const artifacts: Record<string, { abiSha256: string }> = {};
  const identities: Record<string, SyntheticContract & { abiSha256: string }> = {};
  const records = Array.from({ length: 17 }, (_, index) => {
    const receipt: SyntheticReceipt = { transactionHash: blockHash(100 + index), status: '0x1', blockNumber: `0x${(index + 1).toString(16)}`,
      blockHash: blockHash(index + 1), transactionIndex: '0x0', from: '0x0000000000000000000000000000000000000100',
      to: index < 5 ? null : '0x000000000000000000000000000000000000000c',
      contractAddress: index < 5 ? `0x${(index + 10).toString(16).padStart(40, '0')}` : null, logs: [] };
    return { operationId: `synthetic.${index}`, status: 'CONFIRMED_K2', transactionHash: receipt.transactionHash, receipt,
      unsigned: { from: receipt.from, to: receipt.to, nonce: String(index) } };
  });
  for (const [index, [key, [name, abiVersion]]] of Object.entries(specs).entries()) {
    const abi = JSON.parse(await readFile(new URL(`../../shared/abi/${name}.json`, import.meta.url), 'utf8'));
    const abiBytes = encode(abi);
    files.set(`abi/${key}.json`, abiBytes);
    const receipt = records[index]!.receipt;
    contracts[key] = { address: receipt.contractAddress!, abiVersion, deploymentBlock: String(index + 1), transactionHash: receipt.transactionHash };
    artifacts[key] = { abiSha256: hash(abiBytes) };
    identities[key] = { ...contracts[key]!, abiSha256: hash(abiBytes) };
  }
  const originalAudit = { stage: 'final', chainId: '11155111', sourceCommit: SOURCE, height: '20', blockHash: blockHash(20),
    timestamp: '1800000020', tipCheck: { height: '22', blockHash: blockHash(22) }, identities };
  const bootstrapAudit = { stage: 'bootstrap', chainId: '11155111', sourceCommit: SOURCE, height: '10', blockHash: blockHash(10),
    timestamp: String(BASE_TIME + 10n), tipCheck: { height: '12', blockHash: blockHash(12) } };
  const roleCheck = { ...originalAudit, anchorRecheck: { height: '20', blockHash: blockHash(20) },
    tipAnchorRecheck: { height: '22', blockHash: blockHash(22) } };
  const bootstrapProof = { ...flags, status: 'NOT_AUTHORIZED', confirmedPrefix: 17, signedTail: false,
    remainingProposalBlocked: false, remaining: [], caseId: bindings.caseId, profileSha256: bindings.profileSha256,
    accountsSha256: bindings.accountsSha256, sourceCommit: SOURCE,
    sourceAuditApplicability: 'ORIGINAL_SOURCE_GATE_REQUIRED_AND_PASSED',
    anchor: { number: '20', hash: blockHash(20) }, tipAnchor: { number: '22', hash: blockHash(22) },
    sourceAudits: [bootstrapAudit, originalAudit], confirmedOperationIds: records.map(row => row.operationId),
    receiptLinks: records.map(row => ({ operationId: row.operationId, transactionHash: row.transactionHash,
      signer: row.receipt.from, nonce: row.unsigned.nonce,
      blockNumber: String(BigInt(row.receipt.blockNumber)), blockHash: row.receipt.blockHash, transactionIndex: '0',
      contractAddress: row.receipt.contractAddress, k2: true })) };
  const manifest = { format: 'dao-budget-sepolia-governance-v1', mode: 'SEPOLIA', status: 'DEPLOYED_K2',
    sourceCommit: SOURCE, chainId: '11155111', confirmations: '2', scanFromBlock: '1',
    network: { chainId: '11155111', confirmations: '2', rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
      genesisHash: '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9', format: 'dao-budget-sepolia-governance-v1' },
    contracts, provenance: { sourceCommit: SOURCE, artifacts }, exportProvenance: bindings,
    roleCheck, preRenounceRoleCheck: bootstrapAudit, transactions: records.map(row => ({ transactionHash: row.transactionHash })),
    receipts: records.map(row => ({ ...row.receipt, label: 'SYNTHETIC IO ONLY' })) };
  const proof = { ...flags, status: 'COMPLETE_K2', confirmedPrefix: 17, records,
    historySha256: bindings.historySha256, prefixProofSha256: bindings.prefixProofSha256, proof: { bootstrapProof } };
  const provenance = { format: 'dao-budget-sc10-manifest-export-v1', ...bindings, ...flags, outputs: {},
    sourceAudit: { height: roleCheck.height, blockHash: roleCheck.blockHash, timestamp: roleCheck.timestamp, tipCheck: roleCheck.tipCheck },
    adapterAnchor: bootstrapProof.anchor, completion: 'Accept this bundle only with complete.json and matching byte digests. No DB, serving, demo or release acceptance.' };
  let approved = '';
  async function publish() {
    files.set('manifest.json', encode(manifest)); files.set('proof.json', encode(proof));
    const descriptors = Object.fromEntries([...files].filter(([name]) => name !== 'provenance.json')
      .map(([name, bytes]) => [name, { sha256: hash(bytes), bytes: bytes.length }]));
    provenance.outputs = descriptors;
    const provenanceBytes = encode(provenance);
    files.set('provenance.json', provenanceBytes); approved = hash(provenanceBytes);
    for (const [name, bytes] of files) await writeFile(join(directory, name), bytes);
    await writeFile(join(directory, 'complete.json'), encode({ format: 'dao-budget-sc10-manifest-export-complete-v1',
      status: 'COMPLETE', provenanceSha256: approved,
      outputs: { ...descriptors, 'provenance.json': { sha256: approved, bytes: provenanceBytes.length } } }));
    return approved;
  }
  await publish();
  const chainRpc = () => new ChainRpc({ chainId: 11155111n, atBlock: 20n, receipts: records.map(row => row.receipt),
    contracts: { governor: contracts.Governor!.address, timelock: contracts.Timelock!.address,
      treasury: contracts.Treasury!.address, budget_token: contracts.BUD!.address, gov: contracts.GOV!.address } });
  return { directory, manifest, proof, provenance, files, publish, approved, chainRpc };
}
