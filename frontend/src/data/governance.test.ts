import { describe, expect, it } from "vitest";
import { formatGovernanceDuration, formatQuorum, governanceClock } from "./governance";

describe("exact governance presentation", () => {
  it.each([
    ["20", "100", "20%"], ["1", "8", "12,5%"], ["0", "100", "0%"], ["100", "100", "100%"],
    ["1", "3", "1/3 × 100% (tỷ lệ chính xác)"],
    ["9007199254740993", "10000000000000000", "90,07199254740993%"],
    ["1", "100000000000000000000", "0,000000000000000001%"],
  ])("formats quorum %s/%s without floating point", (numerator, denominator, expected) => {
    expect(formatQuorum(numerator, denominator)).toBe(expected);
  });
  it("rejects invalid quorum instead of substituting zero", () => {
    expect(() => formatQuorum("1", "0")).toThrow();
    expect(() => formatQuorum("101", "100")).toThrow();
  });
  it.each([
    ["0", "0 giây"], ["60", "1 phút"], ["300", "5 phút"], ["120", "2 phút"],
    ["90061", "1 ngày 1 giờ 1 phút 1 giây"],
    ["9007199254740993", "104249991374 ngày 7 giờ 36 phút 33 giây"],
  ])("formats %s seconds using integer arithmetic", (value, expected) => {
    expect(formatGovernanceDuration(value)).toBe(expected);
  });
  it.each([
    ["mode=timestamp", "timestamp"], ["mode=blocknumber&from=default", "blocknumber"],
    ["mode=custom", "unsupported"], ["timestamp", "unsupported"], ["mode=timestamp&mode=blocknumber", "unsupported"],
  ])("identifies clock %s honestly", (value, expected) => {
    expect(governanceClock(value)).toBe(expected);
  });
});
