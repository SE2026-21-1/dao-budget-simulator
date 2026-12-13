import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Address } from "viem";
import { assertCanPropose, governorAbi, readProposalEligibility } from "./transactions";

const mocks = vi.hoisted(() => ({
  deployment: {
    chainId: 31337,
    governor: "0x1111111111111111111111111111111111111111",
    treasury: "0x2222222222222222222222222222222222222222",
    govToken: "0x3333333333333333333333333333333333333333",
    budToken: "0x4444444444444444444444444444444444444444",
    timelock: "0x5555555555555555555555555555555555555555",
  },
  getChainId: vi.fn(),
  getBytecode: vi.fn(),
  readContract: vi.fn(),
}));
vi.mock("./config", () => ({ deployment: mocks.deployment }));
vi.mock("./wallet", () => ({ publicClient: mocks, tokenAbi: [] }));

const account = "0x6666666666666666666666666666666666666666" as Address;
let clock: bigint;
let threshold: bigint;
let votes: bigint;

beforeEach(() => {
  vi.resetAllMocks();
  clock = 1800000000n;
  threshold = 100000000000000000001n;
  votes = threshold;
  mocks.getChainId.mockResolvedValue(mocks.deployment.chainId);
  mocks.getBytecode.mockResolvedValue("0x6000");
  mocks.readContract.mockImplementation(async ({ functionName }: { functionName: string }) => {
    switch (functionName) {
      case "treasury": return mocks.deployment.treasury;
      case "token": return mocks.deployment.govToken;
      case "timelock": return mocks.deployment.timelock;
      case "budgetToken": return mocks.deployment.budToken;
      case "clock": return clock;
      case "proposalThreshold": return threshold;
      case "getVotes": return votes;
      default: throw new Error(`Unexpected read: ${functionName}`);
    }
  });
});

function eligibilityReads() {
  return mocks.readContract.mock.calls.map(([request]) => request)
    .filter(({ functionName }) => ["clock", "proposalThreshold", "getVotes"].includes(functionName));
}

describe("proposal eligibility", () => {
  it("uses Governor clock minus one, threshold and account getVotes with exact bigints", async () => {
    expect(await readProposalEligibility(account)).toEqual({ clock, timepoint: clock - 1n, threshold, votes, eligible: true });
    expect(eligibilityReads()).toEqual([
      { address: mocks.deployment.governor, abi: governorAbi, functionName: "clock" },
      { address: mocks.deployment.governor, abi: governorAbi, functionName: "proposalThreshold" },
      { address: mocks.deployment.governor, abi: governorAbi, functionName: "getVotes", args: [account, clock - 1n] },
    ]);
    expect(mocks.readContract.mock.calls.slice(0, 4).map(([request]) => request.functionName))
      .toEqual(["treasury", "token", "timelock", "budgetToken"]);
    await expect(assertCanPropose(account)).resolves.toBeUndefined();
  });

  it("reports below threshold and rereads rather than trusting earlier eligibility", async () => {
    expect((await readProposalEligibility(account)).eligible).toBe(true);
    votes = threshold - 1n;
    clock += 1n;
    expect((await readProposalEligibility(account)).eligible).toBe(false);
    await expect(assertCanPropose(account)).rejects.toThrow(/Chưa đủ voting power/);
    expect(eligibilityReads().filter(({ functionName }) => functionName === "getVotes")).toHaveLength(3);
    expect(eligibilityReads().at(-1)?.args).toEqual([account, clock - 1n]);
    expect(mocks.getChainId).toHaveBeenCalledTimes(3);
  });

  it("rejects clock zero without requesting negative getVotes timepoint", async () => {
    clock = 0n;
    await expect(readProposalEligibility(account)).rejects.toThrow(/checkpoint quá khứ/);
    expect(eligibilityReads().map(({ functionName }) => functionName)).toEqual(["clock", "proposalThreshold"]);
  });

  it("rejects mismatched RPC chain before eligibility reads", async () => {
    mocks.getChainId.mockResolvedValue(1);
    await expect(readProposalEligibility(account)).rejects.toThrow(/không khớp deployment/);
    expect(eligibilityReads()).toEqual([]);
  });

  it("rejects mismatched contract wiring before eligibility reads", async () => {
    mocks.readContract.mockImplementation(async () => account);
    await expect(readProposalEligibility(account)).rejects.toThrow(/không khớp deployment/);
    expect(eligibilityReads()).toEqual([]);
  });

  it("waits for deployment verification to finish before reading eligibility", async () => {
    mocks.getChainId.mockImplementation(async () => {
      expect(eligibilityReads()).toEqual([]);
      return mocks.deployment.chainId;
    });
    const pending = readProposalEligibility(account);
    expect(eligibilityReads()).toEqual([]);
    await expect(pending).resolves.toMatchObject({ eligible: true });
  });
});
