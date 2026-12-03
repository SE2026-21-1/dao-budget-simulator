import { describe, expect, it } from "vitest";
import { exactTokenDecimal, formatBUD, formatCompactBUD, formatTokenAmount } from "./formatBUD";

// Translate human-readable fixtures to exact base units without floating point.
function units(value: string, decimals = 18): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

describe("compact token amounts", () => {
  it.each([
    ["10000", "10.000 BUD"],
    ["60.999999999999999999", "61 BUD"],
    ["54.125000000000000000", "54,125 BUD"],
    ["10635.123789456123789456", "10.635,124 BUD"],
    ["1267.250000000000000001", "1.267,25 BUD"],
    ["99.9999", "100 BUD"],
    ["1234567.123456789", "1.234.567,123 BUD"],
    ["12.345499999999999999", "12,345 BUD"],
    ["12.3455", "12,346 BUD"],
    ["999.999499999999999999", "999,999 BUD"],
    ["999.9995", "1.000 BUD"],
    ["1.2", "1,2 BUD"],
    ["1.0004", "1 BUD"],
    ["0", "0 BUD"],
    ["0.000000000000000001", "< 0,001 BUD"],
    ["0.000499999999999999", "< 0,001 BUD"],
    ["0.0005", "0,001 BUD"],
    ["0.001", "0,001 BUD"],
  ])("formats %s with half-up precision", (human, expected) => {
    const raw = units(human);
    expect(formatTokenAmount(raw)).toBe(expected);
    expect(formatCompactBUD(raw.toString())).toBe(expected);
  });

  it("retains uint256 precision and grouping", () => {
    const raw = (2n ** 256n - 1n).toString();
    expect(formatCompactBUD(raw)).toBe("115.792.089.237.316.195.423.570.985.008.687.907.853.269.984.665.640.564.039.457,584 BUD");
    expect(exactTokenDecimal(raw)).toBe("115792089237316195423570985008687907853269984665640564039457.584007913129639935");
  });

  it.each([
    ["1234", 0, "1.234 COIN"],
    ["0", 0, "0 COIN"],
    ["0.1", 1, "0,1 COIN"],
    ["0.01", 2, "0,01 COIN"],
    ["0.001", 3, "0,001 COIN"],
    ["1234.567499", 6, "1.234,567 COIN"],
    ["1234.5675", 6, "1.234,568 COIN"],
    ["0.000001", 6, "< 0,001 COIN"],
    ["0.0005", 6, "0,001 COIN"],
  ])("supports %s with %i decimals", (human, decimals, expected) => {
    expect(formatTokenAmount(units(human, decimals), "COIN", decimals)).toBe(expected);
  });
});

describe("exact token amounts", () => {
  it("preserves the existing exact BUD display", () => {
    const raw = units("1234567.123456789012345678").toString();
    expect(formatBUD(raw)).toBe("1.234.567,123456789012345678 BUD");
    expect(formatTokenAmount(raw, "BUD", 18, false)).toBe(formatBUD(raw));
    expect(formatBUD("0")).toBe("0 BUD");
  });

  it.each([
    ["0", 18, "0"],
    ["1", 18, "0.000000000000000001"],
    ["1234500000000000000000", 18, "1234.5"],
    ["1234567", 6, "1.234567"],
    ["1200000", 6, "1.2"],
    ["1234", 0, "1234"],
  ])("copies canonical %s at %i decimals", (raw, decimals, expected) => {
    expect(exactTokenDecimal(raw, decimals)).toBe(expected);
    expect(exactTokenDecimal(BigInt(raw), decimals)).toBe(expected);
  });

  it("keeps all precision when compact formatting is disabled", () => {
    expect(formatTokenAmount("1", "USDC", 6, false)).toBe("0,000001 USDC");
    expect(formatTokenAmount("1234567890", "USDC", 6, false)).toBe("1.234,56789 USDC");
  });

  it.each(["invalid", "1.5", "1e18", "NaN"])("rejects invalid raw amount %s", (raw) => {
    expect(() => formatBUD(raw)).toThrow();
    expect(() => formatCompactBUD(raw)).toThrow();
    expect(() => formatTokenAmount(raw)).toThrow();
    expect(() => exactTokenDecimal(raw)).toThrow();
  });
});
