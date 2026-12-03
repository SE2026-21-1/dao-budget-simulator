import { BUD_UNIT, UINT256_MAX, formatBUD } from "../../../simulator/index.ts";

/** SDK amounts are uint256; cumulative totals and signed differences need a wider UI boundary. */
export function formatWhatIfBUD(value: bigint, signed = false): string {
  const magnitude = value < 0n ? -value : value;
  const decimal = magnitude <= UINT256_MAX
    ? formatBUD(magnitude)
    : `${magnitude / BUD_UNIT}${formatBUD(magnitude % BUD_UNIT).slice(1)}`;
  return `${value < 0n ? "-" : signed && value > 0n ? "+" : ""}${decimal} BUD`;
}
