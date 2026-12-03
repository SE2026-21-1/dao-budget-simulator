import type { Transfer } from "../data/api";
import { exactTokenDecimal, formatTokenAmount } from "../data/formatBUD";

export type TreasuryPoint = {
  kind: "start" | "transfer" | "snapshot";
  block: bigint;
  balance: bigint;
  transfer?: Transfer;
};
export type TreasuryHistory = {
  points: TreasuryPoint[];
  firstBlock: bigint;
  lastBlock: bigint;
  low: bigint;
  high: bigint;
};
export type TreasuryHistoryResult = { history: TreasuryHistory; error?: never } | { history?: never; error: string };

const precision = 1_000_000n;
const compare = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0;
const unsigned = (raw: string) => {
  if (!/^\d+$/.test(raw)) throw new Error("Invalid unsigned integer");
  return BigInt(raw);
};

/** Financial values and canonical chain ordering stay bigint through reconciliation. */
export function buildTreasuryHistory(balance: string, asOfBlock: string, transfers: Transfer[]): TreasuryHistoryResult {
  try {
    const finalBalance = unsigned(balance);
    const lastBlock = unsigned(asOfBlock);
    const ordered = transfers.map(transfer => {
      const block = unsigned(transfer.blockNumber);
      if (block > lastBlock || !["in", "out", "self"].includes(transfer.direction)) throw new Error("Invalid transfer");
      const amount = unsigned(transfer.amount);
      return {
        transfer, block, transaction: unsigned(transfer.transactionIndex), log: unsigned(transfer.logIndex),
        delta: transfer.direction === "in" ? amount : transfer.direction === "out" ? -amount : 0n,
      };
    }).sort((a, b) => compare(a.block, b.block) || compare(a.transaction, b.transaction) || compare(a.log, b.log));
    const net = ordered.reduce((sum, transfer) => sum + transfer.delta, 0n);
    let current = finalBalance - net;
    if (current < 0n) throw new Error("Negative starting balance");
    const firstTransferBlock = ordered[0]?.block ?? lastBlock;
    const firstBlock = ordered.length && firstTransferBlock > 0n ? firstTransferBlock - 1n : firstTransferBlock;
    const points: TreasuryPoint[] = [{ kind: "start", block: firstBlock, balance: current }];
    let low = current;
    let high = current;
    for (const item of ordered) {
      current += item.delta;
      if (current < 0n) throw new Error("Negative intermediate balance");
      points.push({ kind: "transfer", block: item.block, balance: current, transfer: item.transfer });
      if (current < low) low = current;
      if (current > high) high = current;
    }
    if (current !== finalBalance) throw new Error("Snapshot reconciliation failed");
    // A snapshot is never a fabricated Transfer, including at a tied final block.
    points.push({ kind: "snapshot", block: lastBlock, balance: finalBalance });
    if (low === high) {
      low = low > 0n ? low - 1n : 0n;
      high += 1n;
    }
    return { history: { points, firstBlock, lastBlock, low, high } };
  } catch {
    return { error: "Không thể dựng biểu đồ: dữ liệu Transfer không khớp số dư hoặc block snapshot." };
  }
}

/** Only this bounded, dimensionless coordinate is converted to Number. */
export function normalizedCoordinate(value: bigint, low: bigint, high: bigint): number {
  if (high === low) return 0.5;
  const bounded = value < low ? low : value > high ? high : value;
  return Number((bounded - low) * precision / (high - low)) / Number(precision);
}

export function integerTicks(low: bigint, high: bigint, intervals: number): bigint[] {
  const ticks: bigint[] = [];
  for (let index = 0; index <= intervals; index++) {
    const tick = low + (high - low) * BigInt(index) / BigInt(intervals);
    if (ticks.at(-1) !== tick) ticks.push(tick);
  }
  return ticks;
}

/** Pointer ties prefer a later block, then the last canonical Transfer at that block. */
export function pointAtRatio(history: TreasuryHistory, ratio: number): number {
  const target = BigInt(Math.round(Math.max(0, Math.min(1, ratio)) * Number(precision)));
  const span = history.lastBlock - history.firstBlock;
  let selected = 0;
  let bestDistance: bigint | undefined;
  history.points.forEach((point, index) => {
    const offset = (point.block - history.firstBlock) * precision - span * target;
    const distance = offset < 0n ? -offset : offset;
    const previous = history.points[selected];
    if (bestDistance === undefined || distance < bestDistance || (distance === bestDistance && (
      point.block > previous.block || (point.block === previous.block && (
        point.kind === "transfer" || (point.kind === "snapshot" && previous.kind === "start")
      ))
    ))) {
      selected = index;
      bestDistance = distance;
    }
  });
  return selected;
}

export function axisAmountLabel(amount: bigint): string {
  if (amount !== 0n && amount <= 99_999n) return `${amount} wei`;
  const exact = exactTokenDecimal(amount);
  if (amount >= 10n ** 18n) {
    const compact = formatTokenAmount(amount).replace(/ BUD$/, "");
    if (compact.length <= 9) return compact;
    const whole = ((amount + 5n * 10n ** 17n) / (10n ** 18n)).toLocaleString("vi-VN");
    if (whole.length <= 9) return whole;
  }
  if (exact.length <= 9) return exact.replace(".", ",");
  const digits = amount.toString();
  const fraction = digits.slice(1, 3).replace(/0+$/, "");
  return `${digits[0]}${fraction ? `,${fraction}` : ""}e${digits.length - 19 >= 0 ? "+" : ""}${digits.length - 19}`;
}

export function axisBlockLabel(block: bigint): string {
  const digits = block.toString();
  return digits.length <= 6 ? digits : `${digits[0]},${digits.slice(1, 3)}e+${digits.length - 1}`;
}
