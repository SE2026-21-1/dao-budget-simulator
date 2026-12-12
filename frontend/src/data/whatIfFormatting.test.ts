import { expect, it } from "vitest";
import { BUD_UNIT, UINT256_MAX, formatBUD } from "../../../simulator/index.ts";
import { formatWhatIfBUD } from "./whatIfFormatting";

it("uses exact SDK formatting for uint256 amounts, including one wei", () => {
  for (const amount of [0n, 1n, BUD_UNIT + 1n, UINT256_MAX]) {
    expect(formatWhatIfBUD(amount)).toBe(`${formatBUD(amount)} BUD`);
  }
  expect(formatWhatIfBUD(1n)).toBe("0.000000000000000001 BUD");
});

it("formats cumulative totals and signed deltas beyond uint256 without rounding", () => {
  const huge = 10n ** 80n * BUD_UNIT + 1n;
  expect(formatWhatIfBUD(huge)).toBe(`1${"0".repeat(80)}.000000000000000001 BUD`);
  expect(formatWhatIfBUD(huge, true)).toBe(`+1${"0".repeat(80)}.000000000000000001 BUD`);
  expect(formatWhatIfBUD(-huge, true)).toBe(`-1${"0".repeat(80)}.000000000000000001 BUD`);
  expect(formatWhatIfBUD(10n ** 80n * BUD_UNIT)).toBe(`1${"0".repeat(80)} BUD`);
  expect(formatWhatIfBUD(-1n, true)).toBe("-0.000000000000000001 BUD");
  expect(formatWhatIfBUD(0n, true)).toBe("0 BUD");
});
