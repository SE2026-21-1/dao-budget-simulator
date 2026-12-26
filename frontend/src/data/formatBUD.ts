export function formatBUD(rawAmount: string): string {
  return formatTokenAmount(rawAmount, "BUD", 18, false);
}

export function exactTokenDecimal(rawAmount: string | bigint, decimals = 18): string {
  return decimalAmount(BigInt(rawAmount), decimals, false);
}

function decimalAmount(amount: bigint, decimals: number, localized: boolean): string {
  const negative = amount < 0n;
  const magnitude = negative ? -amount : amount;
  const base = 10n ** BigInt(decimals);
  const whole = magnitude / base;
  const fraction = (magnitude % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${localized ? whole.toLocaleString("vi-VN") : whole.toString()}${fraction ? `${localized ? "," : "."}${fraction}` : ""}`;
}

export function formatTokenAmount(
  rawAmount: string | bigint,
  symbol = "BUD",
  decimals = 18,
  compact = true,
): string {
  const amount = BigInt(rawAmount);
  if (!compact || decimals <= 3) {
    return `${decimalAmount(amount, decimals, true)} ${symbol}`;
  }

  const divisor = 10n ** BigInt(decimals - 3);
  const magnitude = amount < 0n ? -amount : amount;
  // Round half up using only integer arithmetic, including the carry into whole units.
  const rounded = (magnitude + divisor / 2n) / divisor;
  if (amount > 0n && rounded === 0n) return `< 0,001 ${symbol}`;
  return `${decimalAmount(amount < 0n ? -rounded : rounded, 3, true)} ${symbol}`;
}

export function formatCompactBUD(rawAmount: string): string {
  return formatTokenAmount(rawAmount);
}
