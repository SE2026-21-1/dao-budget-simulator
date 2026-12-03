// Governance clock values are Unix seconds; presentation is fixed to UTC+7.
export function proposalTime(raw?: string | null): string {
  if (raw == null) return "Chưa xác định";
  const seconds = BigInt(raw);
  // Date's supported range is narrower than uint256. Never round an unsafe value.
  if (seconds > 8640000000000n) return "Chưa xác định";
  return `${new Date(Number(seconds) * 1000).toLocaleString("vi-VN", { timeZone: "Etc/GMT-7", hour12: false })} (UTC+7)`;
}
