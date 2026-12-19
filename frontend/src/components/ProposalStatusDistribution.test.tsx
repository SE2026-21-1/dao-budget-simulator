// @vitest-environment happy-dom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fixtureSummary from "../../../fixtures/api/summary.json";
import { loadProposalFixtures, type FixtureContext, type Proposal } from "../data/proposals";
import ProposalStatusDistribution from "./ProposalStatusDistribution";

const states = ["Pending", "Active", "Succeeded", "Queued", "Executed", "Defeated", "Canceled"] as const;
const labels = ["Chờ bỏ phiếu", "Đang bỏ phiếu", "Đã thông qua", "Đã xếp hàng", "Đã thực thi", "Không thông qua", "Đã hủy"];
const colors = ["#d97706", "#0284c7", "#0d9488", "#a16207", "#15803d", "#dc2626", "#64748b"];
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

async function render(proposals: readonly Proposal[], context: FixtureContext) {
  await act(async () => root.render(<StrictMode><ProposalStatusDistribution proposals={proposals} context={context} /></StrictMode>));
}
function rows() {
  return [...container.querySelectorAll<HTMLTableRowElement>(".distribution-legend tbody tr")];
}
function counts() {
  return rows().map((row) => Number(row.cells[1].textContent));
}
function percents() {
  return rows().map((row) => row.cells[2].textContent);
}
function chart() {
  return container.querySelector<SVGSVGElement>(".distribution-chart")!;
}

describe("proposal status distribution", () => {
  it("counts every proposal from all three BE01 pages and draws exact count-based segments", async () => {
    const collection = await loadProposalFixtures();
    expect(collection.pageSizes).toEqual([20, 20, 5]);
    expect(collection.proposals).toHaveLength(45);
    await render(collection.proposals, collection.context);

    const heading = container.querySelector("h2")!;
    expect(heading.textContent).toBe("Phân bố trạng thái đề xuất");
    expect(container.querySelector("section")?.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(container.querySelector(".distribution-sub")?.textContent).toBe("Tại cùng snapshot #9000");
    expect(rows()).toHaveLength(7);
    rows().forEach((row, index) => {
      expect(row.cells[0].textContent).toBe(`${labels[index]} (${states[index]})`);
      expect(row.querySelector<HTMLElement>(".distribution-dot")?.style.getPropertyValue("--state-color")).toBe(colors[index]);
    });
    const expected = states.map((state) => fixtureSummary.data.proposalCounts.byState[state]);
    expect(expected).toEqual([7, 7, 6, 6, 7, 6, 6]);
    expect(counts()).toEqual(expected);
    expect(counts().reduce((sum, count) => sum + count, 0)).toBe(collection.totalCount);
    expect(percents()).toEqual(["15,6%", "15,6%", "13,3%", "13,3%", "15,6%", "13,3%", "13,3%"]);
    expect(container.querySelector(".distribution-total")?.textContent).toBe("45");
    expect(chart().getAttribute("role")).toBe("img");
    expect(chart().getAttribute("aria-label")).toContain("45 đề xuất:");

    const arcs = [...chart().querySelectorAll("circle[pathLength]")];
    expect(arcs).toHaveLength(7);
    let offset = 0;
    arcs.forEach((arc, index) => {
      expect(arc.getAttribute("pathLength")).toBe("45");
      expect(arc.getAttribute("stroke-dasharray")).toBe(`${expected[index]} ${45 - expected[index]}`);
      expect(arc.getAttribute("stroke-dashoffset")).toBe(String(-offset));
      expect(arc.getAttribute("stroke")).toBe(colors[index]);
      expect(arc.getAttribute("transform")).toBe("rotate(-90 110 110)");
      expect(chart().getAttribute("aria-label")).toContain(`${labels[index]} (${states[index]}): ${expected[index]} (${percents()[index]})`);
      offset += expected[index];
    });
    expect(offset).toBe(45);
  });

  it("retains all seven rows including zero states and formats actual proportions to one Vietnamese decimal", async () => {
    const { proposals, context } = await loadProposalFixtures();
    const subset: Proposal[] = proposals.slice(0, 3).map((proposal, index) => ({ ...proposal, state: index < 2 ? "Pending" : "Active" }));
    await render(subset, context);
    expect(rows()).toHaveLength(7);
    expect(counts()).toEqual([2, 1, 0, 0, 0, 0, 0]);
    expect(percents()).toEqual(["66,7%", "33,3%", "0,0%", "0,0%", "0,0%", "0,0%", "0,0%"]);
    expect([...chart().querySelectorAll("circle[pathLength]")].map((arc) => [arc.getAttribute("pathLength"), arc.getAttribute("stroke-dasharray"), arc.getAttribute("stroke-dashoffset")])).toEqual([
      ["3", "2 1", "0"], ["3", "1 2", "-2"],
    ]);
  });

  it("renders an empty collection as a neutral donut with no invalid or colored segments", async () => {
    const { context } = await loadProposalFixtures();
    await render([], context);
    expect(rows()).toHaveLength(7);
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(percents()).toEqual(Array(7).fill("0,0%"));
    expect(container.querySelector(".distribution-total")?.textContent).toBe("0");
    expect(chart().querySelectorAll("circle")).toHaveLength(1);
    expect(chart().querySelector("circle")?.getAttribute("stroke")).toBe("#edf0f3");
    expect(chart().querySelector("circle[pathLength]")).toBeNull();
    expect(chart().getAttribute("aria-label")).toContain("0 đề xuất:");
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it("replaces counts and the exact block when a refreshed publication arrives", async () => {
    const collection = await loadProposalFixtures();
    await render(collection.proposals, collection.context);
    const context = { ...collection.context, asOfBlock: "9007199254740993", snapshotRevision: "refreshed", dataKind: "chain" };
    const proposals: Proposal[] = collection.proposals.slice(0, 2).map((proposal, index) => ({ ...proposal, state: index === 0 ? "Queued" : "Executed" }));
    await render(proposals, context);
    expect(container.querySelector(".distribution-sub")?.textContent).toBe("Tại cùng snapshot #9007199254740993");
    expect(container.querySelector(".distribution-total")?.textContent).toBe("2");
    expect(counts()).toEqual([0, 0, 0, 1, 1, 0, 0]);
    expect(percents()).toEqual(["0,0%", "0,0%", "0,0%", "50,0%", "50,0%", "0,0%", "0,0%"]);
    expect(chart().querySelectorAll("circle[pathLength]")).toHaveLength(2);
    expect(chart().getAttribute("aria-label")).toContain("2 đề xuất:");
  });

  it("does not accumulate or double-count a validated collection across repeated renders", async () => {
    const collection = await loadProposalFixtures();
    const expected = [7, 7, 6, 6, 7, 6, 6];
    for (const proposals of [collection.proposals, collection.proposals, [...collection.proposals]]) {
      await render(proposals, collection.context);
      expect(counts()).toEqual(expected);
      expect(container.querySelector(".distribution-total")?.textContent).toBe("45");
      expect(chart().querySelectorAll("circle[pathLength]")).toHaveLength(7);
    }
  });

  it("counts a Ready operation as Queued rather than an eighth Governor state", async () => {
    const { proposals, context } = await loadProposalFixtures();
    const ready: Proposal = { ...proposals[0], state: "Queued", operation: { operationId: `0x${"01".repeat(32)}`, queuedAt: "0", eta: "1", status: "Ready", predecessor: `0x${"00".repeat(32)}`, salt: `0x${"02".repeat(32)}` } };
    const waiting: Proposal = { ...proposals[1], state: "Queued", operation: { operationId: `0x${"01".repeat(32)}`, queuedAt: "0", eta: "9999999999", status: "Waiting", predecessor: `0x${"00".repeat(32)}`, salt: `0x${"02".repeat(32)}` } };
    await render([ready, waiting], context);
    expect(rows()).toHaveLength(7);
    expect(counts()).toEqual([0, 0, 0, 2, 0, 0, 0]);
    expect(percents()[3]).toBe("100,0%");
    expect(container.querySelector("tbody")?.textContent).not.toContain("Ready");
    expect(chart().getAttribute("aria-label")).not.toContain("Ready");
    expect(chart().querySelector("circle[pathLength]")?.getAttribute("stroke-dasharray")).toBe("2 0");
    expect(container.querySelector(".distribution-foot")?.textContent).toBe("7 trạng thái Governor · Ready thuộc Queued, không phải một trạng thái riêng.");
  });
});

it("formats large totals and state counts with Vietnamese grouping without rounding the donut geometry", async () => {
  const collection = await loadProposalFixtures();
  const proposals = Array.from({ length: 1234 }, (_, index) => ({ ...collection.proposals[0], proposalId: String(index + 1), state: "Active" as const }));
  await render(proposals, collection.context);
  expect(container.querySelector(".distribution-total")?.textContent).toBe("1.234");
  const active = rows()[1];
  expect(active.cells[1].textContent).toBe("1.234");
  expect(active.cells[2].textContent).toBe("100,0%");
  expect(chart().querySelector("circle[pathLength]")?.getAttribute("pathLength")).toBe("1234");
});
