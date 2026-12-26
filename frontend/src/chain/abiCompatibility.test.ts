import { describe, expect, it } from "vitest";
import { decodeEventLog, decodeFunctionData, encodeFunctionData, formatUnits, type Abi, type Address, type Hex } from "viem";
import canonicalGovernor from "../../../shared/abi/BudgetGovernor.json";
import canonicalTreasury from "../../../shared/abi/Treasury.json";
import canonicalGOV from "../../../shared/abi/GovernanceToken.json";
import canonicalBUD from "../../../shared/abi/BudgetToken.json";
import canonicalTimelock from "../../../shared/abi/TimelockController.json";
import { governorAbi, parseBUD, treasuryAbi } from "./transactions";
import { tokenAbi } from "./wallet";
import manifest from "../test/synthetic-deployment.json";
import vectors from "./sc06-v1.vectors.json";

function signature(item: Abi[number]) {
  if (item.type === "function") return {
    type: item.type, name: item.name, stateMutability: item.stateMutability,
    inputs: item.inputs.map(input => input.type), outputs: item.outputs.map(output => output.type),
  };
  if (item.type === "event") return {
    type: item.type, name: item.name, anonymous: item.anonymous ?? false,
    inputs: item.inputs.map(input => ({ type: input.type, indexed: input.indexed ?? false })),
  };
  throw new Error(`Unexpected ABI item: ${item.type}`);
}

describe("frontend ABI compatibility with the reviewed contract source", () => {
  it("keeps the bundled Governor and Treasury ABIs identical to the shared contract artifacts", () => {
    expect(governorAbi).toEqual(canonicalGovernor);
    expect(treasuryAbi).toEqual(canonicalTreasury);
  });

  it.each([
    { role: "GOV", abi: canonicalGOV as Abi, names: ["balanceOf", "delegates", "getVotes", "getPastVotes", "delegate", "Transfer", "DelegateChanged"] },
    { role: "BUD", abi: canonicalBUD as Abi, names: ["balanceOf", "transfer", "Transfer"] },
  ])("matches every used $role function, output type and receipt event", ({ abi, names }) => {
    for (const name of names) {
      const actual = tokenAbi.find(item => "name" in item && item.name === name);
      const canonical = abi.find(item => "name" in item && item.name === name);
      expect(actual, name).toBeDefined();
      expect(canonical, name).toBeDefined();
      expect(signature(actual!)).toEqual(signature(canonical!));
    }
  });

  it("keeps delegate and one-wei transfer selectors compatible with GOV/BUD", () => {
    const recipient = manifest.contracts.Treasury.address as Address;
    expect(manifest.synthetic).toBe(true);
    expect(manifest.contracts.GOV.decimals).toBe(18);
    expect(manifest.contracts.BUD.decimals).toBe(18);
    const raw = parseBUD("0.000000000000000001");
    expect(raw).toBe(1n);
    expect(formatUnits(raw, manifest.contracts.BUD.decimals)).toBe("0.000000000000000001");
    const transfer = encodeFunctionData({ abi: tokenAbi, functionName: "transfer", args: [recipient, raw] });
    const delegate = encodeFunctionData({ abi: tokenAbi, functionName: "delegate", args: [recipient] });
    expect(transfer.slice(0, 10)).toBe("0xa9059cbb");
    expect(delegate.slice(0, 10)).toBe("0x5c19a95c");
    expect(decodeFunctionData({ abi: canonicalBUD as Abi, data: transfer })).toMatchObject({ functionName: "transfer", args: [recipient, 1n] });
    expect(decodeFunctionData({ abi: canonicalGOV as Abi, data: delegate })).toMatchObject({ functionName: "delegate", args: [recipient] });
    expect(manifest.contracts.BUD.address).not.toBe(manifest.contracts.GOV.address);
  });

  it("decodes canonical Timelock queue/execute receipts with the published ABI and original Treasury calldata", () => {
    const { queue, execute } = vectors.proposals[0].receipts;
    if (!queue || !execute) throw new Error("SC06 queue/execute receipts are required.");
    const scheduled = queue.logs.filter(log => log.address.toLowerCase() === vectors.timelock.toLowerCase())
      .map(log => decodeEventLog({ abi: canonicalTimelock as Abi, data: log.data as Hex, topics: log.topics as [Hex, ...Hex[]] }));
    const executed = execute.logs.filter(log => log.address.toLowerCase() === vectors.timelock.toLowerCase())
      .map(log => decodeEventLog({ abi: canonicalTimelock as Abi, data: log.data as Hex, topics: log.topics as [Hex, ...Hex[]] }));
    expect(scheduled.map(event => event.eventName)).toEqual(["CallScheduled", "CallSalt"]);
    expect(executed.map(event => event.eventName)).toEqual(["CallExecuted"]);
    for (const event of [...scheduled.filter(event => event.eventName === "CallScheduled"), ...executed]) {
      expect(event.args).toMatchObject({
        id: vectors.proposals[0].operationId, index: 0n,
        target: expect.stringMatching(new RegExp(`^${vectors.treasury}$`, "i")),
        value: 0n, data: vectors.proposals[0].calldata,
      });
    }
  });
});
