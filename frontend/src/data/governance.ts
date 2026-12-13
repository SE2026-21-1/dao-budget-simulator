export function governanceClock(clockMode: string): "timestamp" | "blocknumber" | "unsupported" {
  const modes = new URLSearchParams(clockMode).getAll("mode");
  return modes.length === 1 && (modes[0] === "timestamp" || modes[0] === "blocknumber") ? modes[0] : "unsupported";
}

export function formatGovernanceDuration(rawSeconds: string): string {
  let remaining = BigInt(rawSeconds);
  const parts: string[] = [];
  for (const [size, unit] of [[86400n, "ngày"], [3600n, "giờ"], [60n, "phút"], [1n, "giây"]] as const) {
    const value = remaining / size;
    if (value > 0n) parts.push(`${value} ${unit}`);
    remaining %= size;
  }
  return parts.length ? parts.join(" ") : "0 giây";
}

// Never round quorum: finite decimals are exact; recurring values retain their ratio.
export function formatQuorum(rawNumerator: string, rawDenominator: string): string {
  const numerator = BigInt(rawNumerator);
  const denominator = BigInt(rawDenominator);
  if (denominator === 0n || numerator > denominator) throw new Error("Tỷ lệ quorum không hợp lệ.");
  let a = numerator * 100n;
  let b = denominator;
  while (b !== 0n) [a, b] = [b, a % b];
  let reduced = denominator / a;
  while (reduced % 2n === 0n) reduced /= 2n;
  while (reduced % 5n === 0n) reduced /= 5n;
  if (reduced !== 1n) return `${rawNumerator}/${rawDenominator} × 100% (tỷ lệ chính xác)`;
  const percent = numerator * 100n;
  let remainder = percent % denominator;
  let fraction = "";
  while (remainder !== 0n) {
    remainder *= 10n;
    fraction += (remainder / denominator).toString();
    remainder %= denominator;
  }
  return `${percent / denominator}${fraction ? `,${fraction}` : ""}%`;
}
