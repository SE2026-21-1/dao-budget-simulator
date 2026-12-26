import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { packageFoundryManifestBundle } from '../../indexer/be06/foundry-bundle.js';
import { BASE_TIME, ChainRpc, blockHash, encode, hash } from './be06-bundle-synthetic.js';

export const FOUNDRY_SOURCE = 'b5df5ae6f4cac414bb559b9352dd7e16f55b6d47';
export const FOUNDRY_EXPORTER = 'e'.repeat(40);
const GENESIS = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const SPECS = {
  GOV: ['GovernanceToken', 'sc02-governance-token-v1'],
  BUD: ['BudgetToken', 'oz-5.4.0-erc20'],
  Treasury: ['Treasury', 'sc01-itreasury-v1'],
  Timelock: ['TimelockController', 'oz-5.4.0-timelock'],
  Governor: ['BudgetGovernor', 'oz-5.4.0-governor'],
} as const;

export const SYNTHETIC_ACCOUNTS = {
  A: '0xE4448032792bCb5D413449b9DF7EC7386600aa46',
  B: '0xBd0200bb563f02fd26B4b65Da60EE0a22442D9A4',
  C: '0xD4c2eAbdDf941D468D80774d87cD64066D66824F',
  D: '0x4dA69F514126cd546Ec765D59c8340C22DBa3E72',
  funding: '0xc6c45af390Ed5E12eEf809d3960bb9F5e45A6f40',
  deployer: '0xdB7143a3FA1cdb07C0177f87B4894003c8EEE0FD',
  caller: '0x23baCA68F16BAce1e76A4320213F430B0769823A',
  recipient: '0x9999999999999999999999999999999999999901',
  outsider: '0x9999999999999999999999999999999999999902',
} as const;

export const SYNTHETIC_CONTRACTS = {
  GOV: '0x5f0DcCE22fEFBc7F1b38A8Ae858cefa4CcBeF503',
  BUD: '0x731948d3aBC97a53aA22d8b64873925cb4f20ca6',
  Treasury: '0xF4A566d127116304da4906C46C5a5807a9531D69',
  Timelock: '0xEdD0a76201169480AD297bBF9F75AA32A02929Ff',
  Governor: '0xfFBcb065887238ba56A37b7fA09Db8baeccB9E73',
} as const;

const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export async function foundryManifestFixture(sourceCommit = FOUNDRY_SOURCE) {
  const abi: Record<string, unknown[]> = {};
  const artifacts: Record<string, Record<string, unknown>> = {};
  const contracts: Record<string, Record<string, unknown>> = {};
  const identities: Record<string, Record<string, unknown>> = {};
  const transactions: Record<string, unknown>[] = [];
  const receipts: {
    transactionHash: string;
    status: string;
    blockNumber: string;
    blockHash: string;
    transactionIndex: string;
    contractAddress: string | null;
    from: string;
    to: string | null;
    logs: unknown[];
  }[] = [];

  const keys = Object.keys(SPECS) as (keyof typeof SPECS)[];
  // Rows 0..4: 5 CREATE transactions by deployer (blocks 1..5)
  for (const [index, key] of keys.entries()) {
    const [name, abiVersion] = SPECS[key];
    const parsedAbi = JSON.parse(await readFile(new URL(`../../shared/abi/${name}.json`, import.meta.url), 'utf8'));
    const compactAbi = JSON.stringify(parsedAbi);
    const abiSha256 = sha(compactAbi);
    const txHash = `0x${(index + 1).toString(16).padStart(64, 'a')}`;
    const blockNum = index + 1;
    const contractAddr = SYNTHETIC_CONTRACTS[key];

    abi[key] = parsedAbi;
    artifacts[key] = {
      path: `out/${name}.sol/${name}.json`,
      sha256: sha(`synthetic-artifact-${name}`),
      abiSha256,
      creationBytecodeSha256: sha(`synthetic-creation-${name}`),
      runtimeBytecodeSha256: sha(`synthetic-runtime-${name}`),
    };
    contracts[key] = {
      address: contractAddr,
      deploymentBlock: String(blockNum),
      transactionHash: txHash,
      abiVersion,
      artifactSha256: sha(`synthetic-artifact-${name}`),
    };
    identities[key] = {
      address: contractAddr,
      deploymentBlock: String(blockNum),
      transactionHash: txHash,
      runtimeSha256: sha(`synthetic-runtime-${name}`),
      normalizedRuntimeSha256: sha(`synthetic-norm-${name}`),
      abiSha256,
    };
    transactions.push({
      hash: txHash,
      transactionHash: txHash,
      transactionType: 'CREATE',
      contractName: name,
      contractAddress: contractAddr,
    });
    receipts.push({
      transactionHash: txHash,
      status: '0x1',
      blockNumber: `0x${blockNum.toString(16)}`,
      blockHash: blockHash(blockNum),
      transactionIndex: '0x0',
      contractAddress: contractAddr,
      from: SYNTHETIC_ACCOUNTS.deployer.toLowerCase(),
      to: null,
      logs: [],
    });
  }

  // Rows 5..11: 7 role/bootstrap calls by deployer (5 grantRole + 2 renounceRole, blocks 6..12)
  const coreCalls = [
    { to: SYNTHETIC_CONTRACTS.Treasury, fn: 'grantRole(SPENDER_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Treasury, fn: 'grantRole(DEFAULT_ADMIN_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Timelock, fn: 'grantRole(PROPOSER_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Timelock, fn: 'grantRole(EXECUTOR_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Timelock, fn: 'grantRole(CANCELLER_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Treasury, fn: 'renounceRole(DEFAULT_ADMIN_ROLE)' },
    { to: SYNTHETIC_CONTRACTS.Timelock, fn: 'renounceRole(DEFAULT_ADMIN_ROLE)' },
  ];
  for (const [offset, call] of coreCalls.entries()) {
    const index = 5 + offset;
    const txHash = `0x${(index + 1).toString(16).padStart(64, 'a')}`;
    const blockNum = index + 1;
    transactions.push({
      hash: txHash,
      transactionHash: txHash,
      transactionType: 'CALL',
      function: call.fn,
    });
    receipts.push({
      transactionHash: txHash,
      status: '0x1',
      blockNumber: `0x${blockNum.toString(16)}`,
      blockHash: blockHash(blockNum),
      transactionIndex: '0x0',
      contractAddress: null,
      from: SYNTHETIC_ACCOUNTS.deployer.toLowerCase(),
      to: call.to.toLowerCase(),
      logs: [],
    });
  }

  // Rows 12..16: 5 follow-up cast transactions (4 GOV.delegate + 1 BUD.transfer, blocks 13..17)
  const followups = [
    { label: 'delegate.A', from: SYNTHETIC_ACCOUNTS.A, to: SYNTHETIC_CONTRACTS.GOV },
    { label: 'delegate.B', from: SYNTHETIC_ACCOUNTS.B, to: SYNTHETIC_CONTRACTS.GOV },
    { label: 'delegate.C', from: SYNTHETIC_ACCOUNTS.C, to: SYNTHETIC_CONTRACTS.GOV },
    { label: 'delegate.D', from: SYNTHETIC_ACCOUNTS.D, to: SYNTHETIC_CONTRACTS.GOV },
    { label: 'seed.BUD', from: SYNTHETIC_ACCOUNTS.funding, to: SYNTHETIC_CONTRACTS.BUD },
  ];
  for (const [offset, step] of followups.entries()) {
    const index = 12 + offset;
    const txHash = `0x${(index + 1).toString(16).padStart(64, 'a')}`;
    const blockNum = index + 1;
    transactions.push({
      label: step.label,
      transactionHash: txHash,
    });
    receipts.push({
      transactionHash: txHash,
      status: '0x1',
      blockNumber: `0x${blockNum.toString(16)}`,
      blockHash: blockHash(blockNum),
      transactionIndex: '0x0',
      contractAddress: null,
      from: step.from.toLowerCase(),
      to: step.to.toLowerCase(),
      logs: [],
    });
  }

  const manifest = {
    format: 'dao-budget-sepolia-governance-v1',
    mode: 'SEPOLIA',
    status: 'DEPLOYED_K2',
    chainId: '11155111',
    network: {
      chainId: '11155111',
      confirmations: '2',
      rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
      genesisHash: GENESIS,
      format: 'dao-budget-sepolia-governance-v1',
    },
    confirmations: '2',
    sourceCommit,
    exporterSourceCommit: FOUNDRY_EXPORTER,
    roleMap: {
      format: 'dao-budget-sepolia-accounts-v1',
      chainId: '11155111',
      approvedSourceCommit: sourceCommit,
      signerOwner: 'dung0611',
      accounts: { ...SYNTHETIC_ACCOUNTS },
    },
    accounts: { ...SYNTHETIC_ACCOUNTS },
    config: {
      proposalThreshold: '50000000000000000000',
      quorumNumerator: '20',
      quorumDenominator: '100',
      votingDelay: '60',
      votingPeriod: '300',
      minDelay: '120',
      clockMode: 'mode=timestamp',
      govSupply: '1000000000000000000000',
      budSupply: '20000000000000000000000',
      treasurySeed: '10000000000000000000000',
    },
    provenance: {
      sourceCommit,
      sourceHashes: {},
      artifacts,
    },
    testnetScripts: {},
    contracts,
    abi,
    transactions,
    receipts,
    scanFromBlock: '1',
    roleCheck: {
      stage: 'final',
      height: '20',
      blockHash: blockHash(20),
      timestamp: String(BASE_TIME + 20n),
      chainId: '11155111',
      sourceCommit,
      confirmations: '2',
      finality: 'K=2 descendants, not consensus finality',
      tipCheck: {
        height: '22',
        blockHash: blockHash(22),
      },
      identities,
    },
  };

  return {
    manifest,
    receipts,
    chainRpc: (atBlock = 20n) => new ChainRpc({
      chainId: 11155111n,
      atBlock,
      receipts,
      contracts: {
        governor: SYNTHETIC_CONTRACTS.Governor.toLowerCase(),
        timelock: SYNTHETIC_CONTRACTS.Timelock.toLowerCase(),
        treasury: SYNTHETIC_CONTRACTS.Treasury.toLowerCase(),
        budget_token: SYNTHETIC_CONTRACTS.BUD.toLowerCase(),
        gov: SYNTHETIC_CONTRACTS.GOV.toLowerCase(),
      },
    }),
  };
}

export async function packagedFoundryFixture(t: TestContext, sourceCommit = FOUNDRY_SOURCE) {
  const workDir = await mkdtemp(join(tmpdir(), 'be06-foundry-synth-'));
  t.after(() => rm(workDir, { recursive: true, force: true }));
  const built = await foundryManifestFixture(sourceCommit);
  const manifestPath = join(workDir, 'foundry-manifest.json');
  const bundleDir = join(workDir, 'bundle');
  const manifestBytes = encode(built.manifest);
  await writeFile(manifestPath, manifestBytes);
  const summary = await packageFoundryManifestBundle({
    manifestPath,
    outputDir: bundleDir,
    expectedSourceCommit: sourceCommit,
    expectedManifestSha256: hash(manifestBytes),
  });
  return {
    workDir,
    manifestPath,
    bundleDir,
    manifest: built.manifest,
    receipts: built.receipts,
    summary,
    chainRpc: built.chainRpc,
  };
}
