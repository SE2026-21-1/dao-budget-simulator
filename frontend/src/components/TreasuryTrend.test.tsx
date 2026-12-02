// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TreasuryTrend from "./TreasuryTrend";
import type { Summary, Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";

const context: FixtureContext = { chainId: "31337", deploymentId: "trend", dataKind: "chain", snapshotRevision: "1", asOfBlock: "20", asOfBlockHash: `0x${"01".repeat(32)}` };
const summary: Summary = {
  context,
  treasury: { address: "0x1111111111111111111111111111111111111111", token: { address: "0x2222222222222222222222222222222222222222" }, balance: "120", totalIn: "150", totalOut: "30" },
  proposalCounts: { total: 0, byState: {} },
  governance: { governor: "0x3333333333333333333333333333333333333333", timelock: "0x4444444444444444444444444444444444444444", govToken: { address: "0x5555555555555555555555555555555555555555" }, proposalThreshold: "1" },
  recentActivity: [],
};
function transfer(direction: string, amount: string, blockNumber: string, logIndex = "0"): Transfer {
  return { from: summary.treasury.address, to: summary.treasury.address, amount, direction, blockNumber, logIndex, transactionIndex: "0", transactionHash: `0x${"ab".repeat(32)}`, proposalId: null };
}
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("TreasuryTrend", () => {
  it("reconstructs exact chronological points using block and log ordering without mutating transfers", async () => {
    const transfers = [transfer("out", "30", "20", "2"), transfer("in", "100", "19"), transfer("in", "50", "20", "1")];
    const original = [...transfers];
    await act(async () => root.render(<TreasuryTrend context={context} summary={summary} transfers={transfers} />));
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("0.00,84.00 33.33,39.00 66.67,16.00 100.00,30.00");
    expect(transfers).toEqual(original);
    expect(container.querySelector("h3")?.textContent).toBe("Biến động ngân sách");
    expect(container.textContent).toContain("3 Transfer BUD, kết thúc tại block 20");
    expect(container.querySelector("a")).toBeNull();
  });

  it("keeps self transfers net zero", async () => {
    await act(async () => root.render(<TreasuryTrend context={context} summary={summary} transfers={[transfer("self", "999999999999999999999999999999", "20")]} />));
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("0.00,84.00 100.00,84.00");
  });

  it("normalizes huge BigInt balances without losing small transfer changes", async () => {
    const huge = 10n ** 100n;
    await act(async () => root.render(<TreasuryTrend context={context} summary={{ ...summary, treasury: { ...summary.treasury, balance: (huge + 2n).toString() } }} transfers={[transfer("in", "1", "20"), transfer("in", "1", "19")]} />));
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("0.00,84.00 50.00,50.00 100.00,16.00");
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toContain("Biến động số dư Treasury, hiện tại");
  });

  it("renders no embedded chart for zero transfers", async () => {
    await act(async () => root.render(<TreasuryTrend context={context} summary={summary} transfers={[]} />));
    expect(container.innerHTML).toBe("");
  });

  it("renders the standalone title, Treasury route and truthful zero-transfer state without a fabricated chart", async () => {
    await act(async () => root.render(<MemoryRouter><TreasuryTrend context={context} summary={summary} transfers={[]} standalone /></MemoryRouter>));
    expect(container.querySelector("section.dashboard-budget-trend.card")).not.toBeNull();
    expect(container.querySelector("h2")?.textContent).toBe("Biến động ngân sách");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/treasury");
    expect(container.querySelector("a")?.textContent).toBe("Xem chi tiết ngân quỹ →");
    expect(container.textContent).toContain("Chưa có Transfer BUD để dựng biến động ngân sách tại block 20.");
    expect(container.querySelector(".amount-rounding-note")?.textContent).toBe("Số liệu hiển thị có thể được làm tròn.");
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("input, button")).toBeNull();
  });

  it("renders the same reconstructed chart in the standalone card", async () => {
    await act(async () => root.render(<MemoryRouter><TreasuryTrend context={context} summary={summary} transfers={[transfer("in", "120", "20")]} standalone /></MemoryRouter>));
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("0.00,84.00 100.00,16.00");
    expect(container.querySelector("h3")).toBeNull();
    expect(container.textContent).toContain("1 Transfer BUD, kết thúc tại block 20.");
  });
});
