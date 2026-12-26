import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeFunctionData, type Address, type Hex } from "viem";
import { assertWritable, governorAbi, sendGovernor, verifyDeployment } from "./transactions";
import type { FixtureContext } from "../data/proposals";
import manifest from "../test/synthetic-deployment.json";
import { deferred } from "../test/deferred";

const rpc = vi.hoisted(() => ({ getChainId: vi.fn(), getBytecode: vi.fn(), readContract: vi.fn() }));
const deployment = {
  chainId: Number(manifest.chainId), deploymentId: manifest.deploymentId,
  governor: manifest.contracts.Governor.address as Address,
  treasury: manifest.contracts.Treasury.address as Address,
  govToken: manifest.contracts.GOV.address as Address,
  budToken: manifest.contracts.BUD.address as Address,
  timelock: manifest.contracts.Timelock.address as Address,
};
vi.mock("./config", () => ({ get deployment() { return deployment; } }));
vi.mock("./wallet", () => ({ publicClient: rpc, tokenAbi: [] }));

const account = "0x6666666666666666666666666666666666666666" as Address;
const hash = `0x${"ab".repeat(32)}` as Hex;
const context: FixtureContext = {
  chainId: manifest.chainId, deploymentId: manifest.deploymentId, dataKind: "chain",
  asOfBlock: "20", asOfBlockHash: `0x${"cd".repeat(32)}`, snapshotRevision: "synthetic-1",
};
const wiring = {
  treasury: deployment.treasury, token: deployment.govToken,
  timelock: deployment.timelock, budgetToken: deployment.budToken,
};
const contracts = ["governor", "treasury", "govToken", "budToken", "timelock"] as const;

beforeEach(() => {
  vi.resetAllMocks();
  rpc.getChainId.mockResolvedValue(deployment.chainId);
  rpc.getBytecode.mockResolvedValue("0x6000");
  rpc.readContract.mockImplementation(async ({ functionName }: { functionName: keyof typeof wiring }) => {
    if (!(functionName in wiring)) throw new Error(`Unexpected read: ${functionName}`);
    return wiring[functionName];
  });
});

describe("synthetic five-contract deployment readiness", () => {
  it("checks every contract and its configured wiring before sending exact Governor calldata", async () => {
    const session = { send: vi.fn().mockResolvedValue(hash) };
    await expect(sendGovernor(session, "castVote", [123n, 2])).resolves.toBe(hash);
    expect(rpc.getBytecode.mock.calls.map(([request]) => request.address).sort())
      .toEqual(contracts.map(role => deployment[role]).sort());
    expect(rpc.readContract.mock.calls.map(([request]) => [request.address, request.functionName])).toEqual([
      [deployment.governor, "treasury"], [deployment.governor, "token"],
      [deployment.governor, "timelock"], [deployment.treasury, "budgetToken"],
    ]);
    expect(session.send).toHaveBeenCalledExactlyOnceWith(deployment.governor,
      encodeFunctionData({ abi: governorAbi, functionName: "castVote", args: [123n, 2] }));
  });

  it.each(contracts.flatMap(role => [undefined, "0x"].map(code => ({ role, code }))))(
    "refuses signing when $role has missing code ($code)", async ({ role, code }) => {
      rpc.getBytecode.mockImplementation(async ({ address }: { address: Address }) => address === deployment[role] ? code : "0x6000");
      const session = { send: vi.fn() };
      await expect(sendGovernor(session, "castVote", [123n, 1])).rejects.toThrow(/không khớp deployment/);
      expect(session.send).not.toHaveBeenCalled();
    },
  );

  it.each(Object.keys(wiring) as (keyof typeof wiring)[])("refuses signing when %s points to another contract", async functionName => {
    rpc.readContract.mockImplementation(async (request: { functionName: keyof typeof wiring }) =>
      request.functionName === functionName ? account : wiring[request.functionName]);
    const session = { send: vi.fn() };
    await expect(sendGovernor(session, "castVote", [123n, 1])).rejects.toThrow(/không khớp deployment/);
    expect(session.send).not.toHaveBeenCalled();
  });

  it("rejects a mismatched RPC chain even when wallet and API scope match", async () => {
    expect(() => assertWritable(account, deployment.chainId, context)).not.toThrow();
    rpc.getChainId.mockResolvedValue(1);
    const session = { send: vi.fn() };
    await expect(sendGovernor(session, "castVote", [123n, 1])).rejects.toThrow(/không khớp deployment/);
    expect(session.send).not.toHaveBeenCalled();
  });

  it.each(["ABI decoding failed", "RPC unavailable"])("fails closed on a contract read failure: %s", async message => {
    rpc.readContract.mockRejectedValueOnce(new Error(message));
    const session = { send: vi.fn() };
    await expect(sendGovernor(session, "castVote", [123n, 1])).rejects.toThrow(message);
    expect(session.send).not.toHaveBeenCalled();
  });

  it("does not cache an earlier successful verification", async () => {
    await verifyDeployment();
    rpc.getBytecode.mockResolvedValue("0x");
    const session = { send: vi.fn() };
    await expect(sendGovernor(session, "castVote", [123n, 1])).rejects.toThrow(/không khớp deployment/);
    expect(session.send).not.toHaveBeenCalled();
  });

  it("does not request a signature before the last contract check resolves", async () => {
    const code = deferred<Hex>();
    rpc.getBytecode.mockImplementation(async ({ address }: { address: Address }) => address === deployment.timelock ? code.promise : "0x6000");
    const session = { send: vi.fn().mockResolvedValue(hash) };
    const pending = sendGovernor(session, "castVote", [123n, 1]);
    await Promise.resolve();
    expect(session.send).not.toHaveBeenCalled();
    code.resolve("0x6000");
    await expect(pending).resolves.toBe(hash);
    expect(session.send).toHaveBeenCalledTimes(1);
  });
});

describe("API and wallet write scope", () => {
  it.each([
    { ...context, chainId: "1" },
    { ...context, deploymentId: "other-deployment" },
    { ...context, dataKind: "fixture" as const },
    { ...context, sync: { status: "not_ready" as const, lagSeconds: null } },
  ])("rejects an incompatible API context %o", invalid => {
    expect(() => assertWritable(account, deployment.chainId, invalid)).toThrow();
  });

  it("rejects disconnected wallets, wrong wallet networks, missing context and invalidated snapshots", () => {
    expect(() => assertWritable(null, deployment.chainId, context)).toThrow(/kết nối ví/);
    expect(() => assertWritable(account, 1, context)).toThrow(/sai mạng/);
    expect(() => assertWritable(account, deployment.chainId)).toThrow(/fixture/);
    const snapshot = new AbortController();
    snapshot.abort(new Error("Snapshot invalidated"));
    expect(() => assertWritable(account, deployment.chainId, context, snapshot.signal)).toThrow("Snapshot invalidated");
  });
});
