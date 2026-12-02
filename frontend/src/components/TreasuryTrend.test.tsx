// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import TreasuryTrend from "./TreasuryTrend";
import type { Summary, Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";

const context: FixtureContext = { chainId: "31337", deploymentId: "trend", dataKind: "chain", snapshotRevision: "1", asOfBlock: "20", asOfBlockHash: `0x${"01".repeat(32)}` };
const summary: Summary = {
  context,
  treasury: { address: "0x1111111111111111111111111111111111111111", token: { address: "0x2222222222222222222222222222222222222222" }, balance: "120", totalIn: "150", totalOut: "30" },
  proposalCounts: { total: 0, byState: {} },
  governance: { governor: "0x3333333333333333333333333333333333333333", timelock: "0x4444444444444444444444444444444444444444", govToken: { address: "0x5555555555555555555555555555555555555555" }, proposalThreshold: "1", totalSupply: "1000", votingDelay: "60", votingPeriod: "300", timelockDelay: "120", quorumNumerator: "20", quorumDenominator: "100", clockMode: "mode=timestamp" },
  recentActivity: [],
};
function transfer(direction: string, amount: string, blockNumber: string, logIndex = "0", transactionIndex = "0"): Transfer {
  return { from: summary.treasury.address, to: "0x6666666666666666666666666666666666666666", amount, direction, blockNumber, logIndex, transactionIndex, transactionHash: `0x${"ab".repeat(32)}`, proposalId: null };
}
let root: Root;
let container: HTMLDivElement;
let resizeCallback: ResizeObserverCallback;
let observe: Mock;
let disconnect: Mock;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  observe = vi.fn();
  disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: ResizeObserverCallback) { resizeCallback = callback; }
    observe = observe;
    disconnect = disconnect;
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(transfers: Transfer[], currentSummary = summary, currentContext = context) {
  await act(async () => root.render(<TreasuryTrend context={currentContext} summary={currentSummary} transfers={transfers} />));
}
async function select(index: number) {
  const input = container.querySelector("input")!;
  await act(async () => {
    input.value = String(index);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function key(key: string) {
  await act(async () => container.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
}

describe("TreasuryTrend", () => {
  it("renders an independent block-spaced step card, real axes, area, and chronological metadata", async () => {
    const received = { ...transfer("in", "50", "20", "1"), transactionHash: `0x${"cd".repeat(32)}`, blockHash: `0x${"ef".repeat(32)}`, proposalId: "7", requestId: "42" };
    const transfers = [transfer("out", "30", "20", "2"), transfer("in", "100", "19"), received];
    const original = [...transfers];
    await render(transfers);
    expect(container.querySelector(".treasury-trend.treasury-card")).not.toBeNull();
    expect(container.querySelector("polyline")).toBeNull();
    expect(container.querySelector(".chart-line")?.getAttribute("d")).toMatch(/^M88,240 H88 V240 H486 V/);
    expect(container.querySelector(".chart-line")?.getAttribute("d")).not.toContain("L");
    expect(container.querySelector(".chart-area")?.getAttribute("d")).toMatch(/Z$/);
    expect([...container.querySelectorAll(".chart-block-tick")].map(tick => tick.getAttribute("data-value"))).toEqual(["18", "19", "20"]);
    expect([...container.querySelectorAll(".chart-balance-tick")].map(tick => tick.getAttribute("data-value"))).toEqual(["0", "37", "75", "112", "150"]);
    expect(transfers).toEqual(original);
    expect(container.querySelector("h2")?.textContent).toBe("Biến động ngân sách");
    expect(container.textContent).toContain("3 Transfer BUD, kết thúc tại block 20");
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector(".chart-selected")?.textContent).toContain("Snapshot (không phải Transfer)");
    expect(container.querySelector(".chart-selected")?.textContent).not.toContain(transfers[0].transactionHash);
    await select(2);
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain("150 base units");
    expect(container.querySelector(".chart-selected")?.textContent).toContain("transactionIndex 0 · logIndex 1");
    expect(container.querySelector(".chart-selected")?.textContent).toContain(transfers[2].transactionHash);
    expect(container.querySelector(".chart-selected")?.textContent).toContain(transfers[2].to);
    expect(container.querySelector(".chart-selected")?.textContent).toContain(received.blockHash);
    expect(container.querySelector(".chart-selected")?.textContent).toContain("Proposal: 7");
    expect(container.querySelector(".chart-selected")?.textContent).toContain("Request: 42");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain("Transfer 0.00000000000000005 BUD");
    expect(container.querySelector(".chart-selected .token-amount")).not.toBeNull();
  });

  it("keeps same-block transfers independently keyboard-selectable and the final snapshot distinct", async () => {
    const transfers = [transfer("out", "1", "20", "0", "99999999999999999999"), transfer("in", "2", "20", "99999999999999999999", "1"), transfer("self", "99", "20", "0", "2")];
    await render(transfers);
    const input = container.querySelector("input")!;
    expect(input.max).toBe("4");
    await act(async () => input.focus());
    expect(document.activeElement).toBe(input);
    await key("Home");
    expect(input.value).toBe("0");
    expect(input.getAttribute("aria-valuetext")).toContain("Mốc đầu (không phải Transfer)");
    expect(container.querySelector(".chart-selected")?.textContent).not.toContain(transfers[0].transactionHash);
    await key("ArrowRight");
    expect(input.getAttribute("aria-valuetext")).toContain("transactionIndex 1 · logIndex 99999999999999999999");
    expect(input.getAttribute("aria-valuetext")).toContain("121 base units");
    await key("ArrowUp");
    expect(input.getAttribute("aria-valuetext")).toContain("Nội bộ");
    expect(input.getAttribute("aria-valuetext")).toContain("121 base units");
    await key("ArrowRight");
    expect(input.getAttribute("aria-valuetext")).toContain("120 base units");
    await key("End");
    expect(input.getAttribute("aria-valuetext")).toContain("Snapshot");
    await key("ArrowRight");
    expect(input.value).toBe("4");
    await key("PageDown");
    expect(input.value).toBe("0");
    await key("ArrowLeft");
    expect(input.value).toBe("0");
  });

  it("selects the last transfer at a tied pointer block, including touch, instead of the snapshot", async () => {
    await render([transfer("in", "1", "19"), transfer("in", "1", "20", "0", "1"), transfer("self", "9", "20", "0", "2")]);
    const svg = container.querySelector("svg")!;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 900, bottom: 280, width: 900, height: 280, toJSON: () => ({}) });
    await act(async () => svg.dispatchEvent(new MouseEvent("pointerdown", { clientX: 884, bubbles: true })));
    expect(container.querySelector("input")?.value).toBe("3");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain("Nội bộ");
    const touch = new MouseEvent("pointerdown", { clientX: 486, bubbles: true });
    Object.defineProperty(touch, "pointerType", { value: "touch" });
    await act(async () => svg.dispatchEvent(touch));
    expect(container.querySelector("input")?.value).toBe("1");
    expect(container.querySelector(".chart-crosshair")?.getAttribute("x1")).toBe("486");
    expect(container.querySelector(".chart-indicator")?.getAttribute("cx")).toBe("486");
  });

  it.each(["0", "1", ((1n << 256n) - 1n).toString()])("renders finite constant/empty history at %s without invented transactions", async balance => {
    await render([], { ...summary, treasury: { ...summary.treasury, balance } }, { ...context, asOfBlock: "0" });
    expect(container.querySelector(".chart-line")?.getAttribute("d")).not.toMatch(/NaN|Infinity/);
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain(`${balance} base units`);
    expect(container.querySelector(".chart-selected")?.textContent).toContain("Snapshot");
    expect(container.querySelector(".chart-selected code")).toBeNull();
    expect(container.querySelectorAll(".chart-block-tick")).toHaveLength(1);
    await key("Home");
    expect(container.querySelector(".chart-selected")?.textContent).toContain("không có Transfer trong dữ liệu");
  });

  it("retains one-wei uint256 differences using exact offset ticks and an accessible full baseline", async () => {
    const huge = (1n << 256n) - 1n;
    await render([transfer("in", "1", "20")], { ...summary, treasury: { ...summary.treasury, balance: huge.toString() } });
    expect(container.querySelector(".chart-line")?.getAttribute("d")).toMatch(/V240.*V26/);
    const labels = [...container.querySelectorAll(".chart-balance-tick text")].map(text => text.lastChild?.textContent);
    expect(labels).toEqual(["+0", "+1 wei"]);
    expect(container.querySelector(".chart-axis-note .sr-only")?.textContent).toContain(`${huge - 1n} base units`);
    expect(container.querySelector("svg")?.getAttribute("aria-label")).toContain("Biến động số dư Treasury, hiện tại");
    await key("Home");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain(`${huge - 1n} base units`);
    await key("ArrowRight");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain(`${huge} base units`);
  });

  it("resizes through ResizeObserver with bounded huge-block labels and disconnects on unmount", async () => {
    const huge = (1n << 256n) - 1n;
    await render([transfer("in", "1", "1"), transfer("in", "1", (huge / 2n).toString())], summary, { ...context, asOfBlock: huge.toString() });
    expect(observe).toHaveBeenCalledWith(container.querySelector("svg"));
    await act(async () => resizeCallback([{ contentRect: { width: 360, height: 210 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 360 210");
    expect(container.querySelectorAll(".chart-block-tick")).toHaveLength(2);
    for (const label of container.querySelectorAll(".chart-block-tick text")) {
      expect(label.lastChild?.textContent?.length).toBeLessThanOrEqual(10);
      expect(label.querySelector("title")?.textContent).toContain("Block #");
    }
    expect(container.querySelector(".chart-axis-note")?.textContent).toContain("Trục block");
    await act(async () => root.unmount());
    expect(disconnect).toHaveBeenCalledOnce();
    root = createRoot(container);
  });

  it("shows exact huge-block baseline with small distinguishable offsets", async () => {
    const huge = (1n << 256n) - 1n;
    await render([transfer("in", "1", (huge - 1n).toString())], summary, { ...context, asOfBlock: huge.toString() });
    expect([...container.querySelectorAll(".chart-block-tick text")].map(text => text.lastChild?.textContent)).toEqual(["+0", "+1", "+2"]);
    expect(container.querySelector(".chart-axis-note code")?.textContent).toBe((huge - 2n).toString());
  });

  it("refreshes selection to the new final snapshot rather than retaining a stale transfer index", async () => {
    const transfers = [transfer("in", "100", "19")];
    await render(transfers);
    await select(1);
    expect(container.querySelector("input")?.value).toBe("1");
    await render(transfers, { ...summary }, { ...context });
    expect(container.querySelector("input")?.value).toBe("1");
    const refreshed = { ...context, asOfBlock: "21", snapshotRevision: "2", asOfBlockHash: `0x${"02".repeat(32)}` };
    await render([...transfers, transfer("in", "10", "21")], { ...summary, context: refreshed, treasury: { ...summary.treasury, balance: "130" } }, refreshed);
    expect(container.querySelector("input")?.value).toBe("3");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain("Block #21 · Snapshot");
    expect(container.querySelector("input")?.getAttribute("aria-valuetext")).toContain("130 base units");
  });

  it("contains inconsistent data errors within the chart without breaking unrelated finance", async () => {
    await act(async () => root.render(<><button>Nạp BUD vào quỹ</button><TreasuryTrend context={context} summary={summary} transfers={[transfer("in", "999", "21")]} /></>));
    expect(container.querySelector(".chart-error")?.getAttribute("role")).toBe("status");
    expect(container.textContent).toContain("Không thể dựng biểu đồ");
    expect(container.querySelector("button")?.textContent).toBe("Nạp BUD vào quỹ");
    expect(container.querySelector("svg")).toBeNull();
    await render([transfer("in", "121", "20")]);
    expect(container.querySelector(".chart-error")).not.toBeNull();
    await render([transfer("self", "999", "20")]);
    expect(container.querySelector(".chart-error")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
