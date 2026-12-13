import { describe, expect, it } from "vitest";
import type { Transfer } from "../data/api";
import { axisAmountLabel, axisBlockLabel, buildTreasuryHistory, integerTicks, normalizedCoordinate, pointAtRatio } from "./treasuryTrendData";

function transfer(overrides: Partial<Transfer> = {}): Transfer {
  return { from: "0x1111111111111111111111111111111111111111", to: "0x2222222222222222222222222222222222222222", amount: "1", direction: "in", blockNumber: "10", transactionIndex: "0", logIndex: "0", transactionHash: `0x${"ab".repeat(32)}`, proposalId: null, ...overrides };
}

function history(balance: string, block: string, transfers: Transfer[]) {
  const result = buildTreasuryHistory(balance, block, transfers);
  expect(result.error).toBeUndefined();
  if (!result.history) throw new Error(result.error);
  return result.history;
}

const uint256 = (1n << 256n) - 1n;

describe("exact treasury step data", () => {
  it("sorts every canonical tuple component as bigint and reconstructs forward from final minus net", () => {
    const huge = "99999999999999999999999999999999999";
    const transfers = [
      transfer({ transactionIndex: huge, logIndex: "0", amount: "30", direction: "out" }),
      transfer({ transactionIndex: "2", logIndex: huge, amount: "10" }),
      transfer({ blockNumber: "9", amount: "100" }),
      transfer({ transactionIndex: "2", logIndex: "1", amount: "40" }),
    ];
    const original = [...transfers];
    const data = history("125", "12", transfers);
    expect(data.points.map(point => point.balance)).toEqual([5n, 105n, 145n, 155n, 125n, 125n]);
    expect(data.points.slice(1, -1).map(point => point.transfer)).toEqual([transfers[2], transfers[3], transfers[1], transfers[0]]);
    expect(data.firstBlock).toBe(8n);
    expect(data.lastBlock).toBe(12n);
    expect(transfers).toEqual(original);
    expect(data.points[0].transfer).toBeUndefined();
    expect(data.points.at(-1)).toEqual({ kind: "snapshot", block: 12n, balance: 125n });
  });

  it("keeps self and zero transfers as real metadata points without changing balances", () => {
    const self = transfer({ direction: "self", amount: uint256.toString() });
    const zero = transfer({ direction: "out", amount: "0", transactionIndex: "1" });
    const data = history("1", "10", [zero, self]);
    expect(data.points.map(point => point.balance)).toEqual([1n, 1n, 1n, 1n]);
    expect(data.points[1].transfer).toBe(self);
    expect(data.points[2].transfer).toBe(zero);
    expect(data.low).toBe(0n);
    expect(data.high).toBe(2n);
  });

  it.each(["0", "1", uint256.toString()])("handles empty constant history at balance %s and block zero", balance => {
    const data = history(balance, "0", []);
    expect(data.points.map(point => point.kind)).toEqual(["start", "snapshot"]);
    expect(data.points.every(point => point.block === 0n && point.balance === BigInt(balance))).toBe(true);
    expect(data.high > data.low).toBe(true);
    expect(normalizedCoordinate(0n, 0n, 0n)).toBe(0.5);
    expect(pointAtRatio(data, 0)).toBe(1);
  });

  it("retains a one-wei change at uint256 scale and converts only a bounded ratio", () => {
    const data = history(uint256.toString(), "10", [transfer()]);
    expect(data.points.map(point => point.balance)).toEqual([uint256 - 1n, uint256, uint256]);
    expect(normalizedCoordinate(uint256 - 1n, data.low, data.high)).toBe(0);
    expect(normalizedCoordinate(uint256, data.low, data.high)).toBe(1);
    expect(integerTicks(data.low, data.high, 4)).toEqual([uint256 - 1n, uint256]);
    expect(axisAmountLabel(1n)).toBe("1 wei");
  });

  it("spaces irregular and uint256-wide blocks by their actual magnitude", () => {
    const data = history("3", uint256.toString(), [transfer({ blockNumber: "1" }), transfer({ blockNumber: (uint256 / 4n).toString() }), transfer({ blockNumber: (uint256 - 1n).toString() })]);
    expect(normalizedCoordinate(data.points[2].block, data.firstBlock, data.lastBlock)).toBeCloseTo(0.25, 5);
    expect(normalizedCoordinate(data.points[3].block, data.firstBlock, data.lastBlock)).toBeGreaterThan(0.99);
    expect(integerTicks(0n, uint256, 2)).toEqual([0n, uint256 / 2n, uint256]);
    expect(axisBlockLabel(uint256).length).toBeLessThanOrEqual(9);
    expect(integerTicks(0n, 1n, 5)).toEqual([0n, 1n]);
  });

  it("uses last canonical Transfer for pointer ties, but keeps the tied snapshot separately selectable", () => {
    const data = history("2", "10", [transfer({ transactionIndex: "2" }), transfer({ transactionIndex: "1" })]);
    expect(pointAtRatio(data, 1)).toBe(2);
    expect(data.points[2].transfer?.transactionIndex).toBe("2");
    expect(data.points[3].kind).toBe("snapshot");
    expect(pointAtRatio(data, -2)).toBe(0);
    expect(pointAtRatio(data, 3)).toBe(2);
    const zeroBlock = history("1", "0", [transfer({ blockNumber: "0" })]);
    expect(zeroBlock.points.map(point => point.block)).toEqual([0n, 0n, 0n]);
    expect(pointAtRatio(zeroBlock, 0.5)).toBe(1);
  });

  it.each([
    ["0", "10", [transfer()]],
    ["0", "10", [transfer({ direction: "out", blockNumber: "1", amount: "10" }), transfer({ blockNumber: "2", amount: "10" })]],
    ["1", "9", [transfer()]],
    ["1", "10", [transfer({ amount: "-1" })]],
    ["1", "10", [transfer({ transactionIndex: "1.5" })]],
    ["1", "10", [transfer({ direction: "unknown" })]],
    ["-1", "10", []],
  ] as [string, string, Transfer[]][]) ("returns a controlled error for inconsistent data %#", (balance, block, transfers) => {
    expect(buildTreasuryHistory(balance, block, transfers)).toEqual({ error: expect.stringContaining("Không thể dựng biểu đồ") });
  });
});

describe("bounded exact-axis display", () => {
  it.each([0n, 1n, 99_999n, 100_001n, 999_999_999_999_999n, 10n ** 18n, uint256])("keeps tick labels bounded at %s without converting quantities to Number", value => {
    expect(axisAmountLabel(value).length).toBeLessThanOrEqual(9);
    expect(axisBlockLabel(value).length).toBeLessThanOrEqual(9);
  });
  it("keeps ordinary BUD ticks readable without scientific notation or losing exact data", () => {
    expect(axisAmountLabel(2975593750000000000000n)).toBe("2.975,594");
    expect(axisAmountLabel(11902375000000000000000n)).toBe("11.902");
  });
});
