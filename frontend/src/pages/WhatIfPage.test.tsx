// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stringifySimulation } from "../../../simulator/index";
import { importScenario, scenarioInputs, scenarioPreset, simulateDraft } from "../data/whatIf";
import { deferred } from "../test/deferred";
import WhatIfPage from "./WhatIfPage";

let root: Root;
let container: HTMLDivElement;
const fetchRequest = vi.fn();
const walletRequest = vi.fn();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fetchRequest.mockReset(); walletRequest.mockReset();
  vi.stubGlobal("fetch", fetchRequest); vi.stubGlobal("ethereum", { request: walletRequest });
  container = document.body.appendChild(document.createElement("div")); root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount()); container.remove();
  expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});
async function render() { await act(async () => root.render(<WhatIfPage />)); }
function button(label: string, within: ParentNode = container) {
  const result = [...within.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent === label || element.getAttribute("aria-label") === label);
  if (!result) throw new Error(`Missing button ${label}`);
  return result;
}
async function click(label: string, within: ParentNode = container) { await act(async () => button(label, within).click()); }
async function input(selector: string, value: string) {
  await act(async () => {
    const element = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const text = () => container.textContent ?? "";
function kpi(index: number, field: string) { return container.querySelectorAll(`.what-if-variant [data-kpi="${field}"] dd`)[index]?.textContent; }

it("starts as an editable local draft, no wallet/API request or fabricated result", async () => {
  await render();
  expect(container.querySelector("h1")?.textContent).toBe("What-if Budget Simulator");
  expect(container.querySelector(".what-if-results")).toBeNull();
  expect(text()).toContain("không phải quyền thực thi thực tế trên blockchain");
  expect(text()).toContain("Hai đề xuất được phép dùng chung Request ID");
  expect(container.querySelectorAll('input[type="number"]')).toHaveLength(0);
  await click("Chạy mô phỏng");
  expect(kpi(0, "totalDisbursed")).toBe("800 BUD"); expect(kpi(1, "finalBalance")).toBe("600 BUD");
  expect(container.querySelector('[data-delta="totalDisbursed"] dd')?.textContent).toBe("-400 BUD");
});
it("runs the actual retry and shared-ID presets without fixture outcomes", async () => {
  await render(); await click("2. Nạp thêm và retry");
  expect(kpi(0, "totalDisbursed")).toBe("1000 BUD"); expect(kpi(0, "finalBalance")).toBe("0 BUD");
  expect(kpi(0, "executedProposalCount")).toBe("1");
  expect([...container.querySelectorAll(".what-if-trace [data-outcome]")].map(element => element.getAttribute("data-outcome"))).toEqual([
    "insufficient-budget", "applied", "executed", "proposal-already-executed",
  ]);
  await click("3. Shared Request ID");
  expect(kpi(0, "finalBalance")).toBe("1200 BUD"); expect(kpi(1, "finalBalance")).toBe("1600 BUD");
  expect([...container.querySelectorAll(".what-if-trace [data-outcome]")].map(element => element.getAttribute("data-outcome"))).toEqual([
    "executed", "request-already-paid", "executed", "request-already-paid",
  ]);
});
it("invalidates results on edit and safely renames all step references", async () => {
  await render(); await click("1. Đảo thứ tự");
  await input('[id="proposal-A-id"]', "A 🧪 mới");
  expect(container.querySelector(".what-if-results")).toBeNull();
  expect([...container.querySelectorAll<HTMLSelectElement>(".what-if-steps select")].map(select => select.selectedOptions[0].textContent)).toEqual(["A 🧪 mới", "B", "B", "A 🧪 mới"]);
  await click("Chạy mô phỏng");
  expect(container.querySelector(".what-if-variant .what-if-proposals tbody th")?.textContent).toBe("A 🧪 mới");
  expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
  await input("#what-if-balance", "1e3"); await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("INVALID_UINT256");
  expect(container.querySelector(".what-if-results")).toBeNull();
  await input("#what-if-balance", "0");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  await click("Chạy mô phỏng"); expect(kpi(0, "finalBalance")).toBe("0 BUD");
});
it("keeps deleted proposal references visibly invalid instead of executing a different proposal", async () => {
  await render(); await click("Xóa đề xuất 1");
  expect([...container.querySelectorAll<HTMLSelectElement>(".what-if-steps select")].some(select => select.selectedOptions[0].textContent?.includes("Đề xuất đã xóa"))).toBe(true);
  await click("Chạy mô phỏng"); expect(container.querySelector('[role="alert"]')?.textContent).toContain("UNKNOWN_PROPOSAL");
  expect(container.querySelector(".what-if-results")).toBeNull();
});
it("reorders steps and explicitly selects a new baseline without inserting retries", async () => {
  await render(); await click("Di chuyển bước 1 xuống trong kế hoạch 1");
  await click("Chạy mô phỏng"); expect(kpi(0, "totalDisbursed")).toBe("400 BUD");
  expect([...container.querySelector(".what-if-variant")!.querySelectorAll(".what-if-trace tbody tr")].map(row => row.children[2].textContent)).toEqual(["B", "A"]);
  await click("Đặt B trước làm baseline"); await click("Chạy mô phỏng");
  expect(container.querySelector(".what-if-variant h3")?.textContent).toBe("B trước");
  await click("+ Thêm kế hoạch");
  expect(container.querySelectorAll(".what-if-plan")).toHaveLength(3);
  await click("Chạy mô phỏng");
  expect(kpi(2, "totalDisbursed")).toBe("0 BUD"); expect(kpi(2, "finalBalance")).toBe("1000 BUD");
  expect(container.querySelectorAll(".what-if-variant")[2].querySelectorAll(".what-if-trace tbody tr")).toHaveLength(0);
});
it("adds after deletion without colliding with surviving names or changing their identity", async () => {
  await render(); await click("1. Đảo thứ tự");
  await click("+ Thêm kế hoạch");
  expect(container.querySelector(".what-if-results")).toBeNull();
  const survivor = container.querySelectorAll(".what-if-plan")[2];
  const survivorInput = survivor.querySelector<HTMLInputElement>("input")!;
  await click("Xóa kế hoạch 1"); await click("+ Thêm kế hoạch");
  expect([...container.querySelectorAll<HTMLInputElement>('.what-if-plan > .what-if-field input')].map(element => element.value)).toEqual(["B trước", "Kế hoạch 3", "Kế hoạch 4"]);
  expect(container.querySelectorAll(".what-if-plan")[1]).toBe(survivor);
  expect(survivor.querySelector("input")).toBe(survivorInput);
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelectorAll(".what-if-variant")).toHaveLength(3);
});
it("skips manually occupied generated names and still rejects manual duplicates", async () => {
  await render();
  await input('.what-if-plan:first-child input', "Kế hoạch 3");
  await click("+ Thêm kế hoạch");
  expect(container.querySelectorAll<HTMLInputElement>('.what-if-plan > .what-if-field input')[2].value).toBe("Kế hoạch 4");
  await input('.what-if-plan:last-child input', "Kế hoạch 3");
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("INVALID_SHAPE");
  expect(container.querySelector(".what-if-results")).toBeNull();
});
it("uses current state for rapid repeated adds and keeps every internal identity distinct", async () => {
  await render(); await click("Chạy mô phỏng");
  await act(async () => {
    const add = button("+ Thêm kế hoạch");
    add.click(); add.click(); add.click();
  });
  const inputs = [...container.querySelectorAll<HTMLInputElement>('.what-if-plan > .what-if-field input')];
  expect(inputs.map(element => element.value)).toEqual(["A trước", "B trước", "Kế hoạch 3", "Kế hoạch 4", "Kế hoạch 5"]);
  expect(new Set(inputs.map(element => element.id)).size).toBe(5);
  expect(container.querySelector(".what-if-results")).toBeNull();
  await click("Chạy mô phỏng");
  expect(container.querySelectorAll(".what-if-variant")).toHaveLength(5);
});
it("reuses a renamed-away default name without retargeting the renamed plan or steps", async () => {
  await render(); await click("+ Thêm kế hoạch");
  const plan = container.querySelectorAll(".what-if-plan")[2];
  const name = plan.querySelector<HTMLInputElement>("input")!;
  await click("+ Bước thực thi", plan);
  const step = plan.querySelector("select");
  await input(`[id="${name.id}"]`, "Renamed");
  await click("Chạy mô phỏng");
  await click("Xóa kế hoạch 1"); await click("+ Thêm kế hoạch");
  expect(container.querySelectorAll<HTMLInputElement>('.what-if-plan > .what-if-field input')[2].value).toBe("Kế hoạch 3");
  expect(container.querySelectorAll(".what-if-plan")[1]).toBe(plan);
  expect(plan.querySelector("select")).toBe(step);
  expect(name.value).toBe("Renamed");
  expect(container.querySelector(".what-if-results")).toBeNull();
  await click("Chạy mô phỏng");
  expect(kpi(1, "totalDisbursed")).toBe("800 BUD");
});
it("supports explicit execute/top-up controls and rejects an unselected execute", async () => {
  await render(); const plan = container.querySelector(".what-if-plan")!;
  await click("+ Bước thực thi", plan); await click("+ Bước nạp thêm", plan);
  expect(plan.querySelectorAll(".what-if-step")).toHaveLength(4);
  await input('.what-if-plan:first-child .what-if-steps li:last-child input', "0.000000000000000001");
  await click("Chạy mô phỏng"); expect(kpi(0, "totalTopUps")).toBe("0.000000000000000001 BUD");
  await act(async () => { const select = plan.querySelector<HTMLSelectElement>("select")!; select.value = ""; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await click("Chạy mô phỏng"); expect(container.querySelector('[role="alert"]')?.textContent).toContain("UNKNOWN_PROPOSAL");
});
it("copies full entered casing only after clipboard success, discarding stale completion and handling rejection", async () => {
  await render(); const address = "0x52908400098527886E0F7030069857D2E4169EE7";
  await input('[id="proposal-A-recipient"]', address);
  const pending = deferred<void>(); const copy = vi.fn().mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error("denied"));
  vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
  await click(`Sao chép người nhận đề xuất 1: ${address}`);
  expect(copy).toHaveBeenCalledExactlyOnceWith(address);
  expect(text()).not.toContain("Đã sao chép địa chỉ đầy đủ.");
  const newAddress = "0x3333333333333333333333333333333333333333";
  await input('[id="proposal-A-recipient"]', newAddress);
  await act(async () => pending.resolve()); expect(text()).not.toContain("Đã sao chép địa chỉ đầy đủ.");
  await click(`Sao chép người nhận đề xuất 1: ${newAddress}`);
  expect(text()).toContain("Không sao chép được"); expect(text()).not.toContain("Đã sao chép địa chỉ đầy đủ.");
  copy.mockResolvedValueOnce(undefined);
  await click(`Sao chép người nhận đề xuất 1: ${newAddress}`); expect(copy).toHaveBeenLastCalledWith(newAddress);
  expect(text()).toContain("Đã sao chép địa chỉ đầy đủ.");
});
it("imports exact SDK wire JSON without running it, and retains the current draft on invalid import", async () => {
  await render(); const { definition, plans } = scenarioInputs(scenarioPreset("retry"));
  await input("#what-if-json", stringifySimulation({ ...definition, initialBalance: 1n, steps: plans[0].steps }));
  await click("Nhập kịch bản"); expect(container.querySelector<HTMLInputElement>("#what-if-balance")?.value).toBe("0.000000000000000001");
  expect(container.querySelector(".what-if-results")).toBeNull();
  await input("#what-if-json", "{"); await click("Nhập kịch bản"); expect(text()).toContain("INVALID_JSON");
  expect(container.querySelector<HTMLInputElement>("#what-if-balance")?.value).toBe("0.000000000000000001");
  await click("Chạy mô phỏng"); expect(kpi(0, "totalTopUps")).toBe("900 BUD");
});

function scaledScenario() {
  const { definition } = scenarioInputs(scenarioPreset("order"));
  return {
    ...definition,
    initialBalance: 100n,
    proposals: Array.from({ length: 12 }, (_, index) => ({
      ...definition.proposals[0],
      proposalId: `P${index}`,
      request: { ...definition.proposals[0].request, requestId: `0x${(index + 1).toString(16).padStart(64, "0")}`, amount: 1n },
    })),
    steps: Array.from({ length: 13 }, (_, index) => ({ kind: "execute" as const, proposalId: `P${index % 12}` })),
  };
}

it("bounds imported editor rows and choices while searching, paging and exporting the complete SDK result", async () => {
  await render();
  const wire = stringifySimulation(scaledScenario());
  await input("#what-if-json", wire); await click("Nhập kịch bản");
  const bounded = () => {
    expect(container.querySelectorAll(".what-if-proposal")).toHaveLength(5);
    expect(container.querySelectorAll(".what-if-step")).toHaveLength(5);
    expect(container.querySelectorAll(".what-if-steps select")).toHaveLength(5);
    expect(container.querySelectorAll(".what-if-steps option").length).toBeLessThanOrEqual(35);
    for (const select of container.querySelectorAll<HTMLSelectElement>(".what-if-steps select")) expect(select.options.length).toBeLessThanOrEqual(7);
  };
  bounded();
  const first = container.querySelector<HTMLSelectElement>("#step-import-step-0-value")!;
  await click("Lựa chọn · bước 1 · kế hoạch 1: sau");
  await click("Lựa chọn · bước 1 · kế hoạch 1: sau");
  expect(first.value).toBe("import-proposal-0");
  expect([...first.options].map(option => option.textContent)).toContain("P11");
  bounded();
  await input('[aria-label="Tìm đề xuất · bước 1 · kế hoạch 1"]', "P11");
  await act(async () => { first.value = "import-proposal-11"; first.dispatchEvent(new Event("change", { bubbles: true })); });
  await input('[aria-label="Tìm đề xuất · bước 1 · kế hoạch 1"]', "no match");
  expect(first.selectedOptions[0].textContent).toBe("P11");
  expect(text()).toContain("Không có đề xuất phù hợp");
  await input('[aria-label="Tìm đề xuất · bước 1 · kế hoạch 1"]', "");
  bounded();
  await click("Bước · kế hoạch 1: sau"); bounded();
  await click("Bước · kế hoạch 1: sau");
  expect(container.querySelectorAll(".what-if-step")).toHaveLength(3);
  expect(container.querySelector<HTMLSelectElement>("#step-import-step-12-value")?.value).toBe("import-proposal-0");
  await click("Chạy mô phỏng");
  expect(container.querySelectorAll(".what-if-trace tbody tr")).toHaveLength(13);
  expect(container.querySelectorAll(".what-if-variant .what-if-proposals tbody tr")).toHaveLength(12);
  const expected = importScenario(wire);
  expected.plans[0].steps[0] = { key: expected.plans[0].steps[0].key, kind: "execute", proposalKey: "import-proposal-11" };
  const nativeURL = URL;
  const createObjectURL = vi.fn().mockReturnValue("blob:bounded-editor");
  vi.stubGlobal("URL", class extends nativeURL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn(); });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await click("Tải JSON kết quả");
  const blob = createObjectURL.mock.calls[0][0] as Blob;
  expect(await blob.text()).toBe(stringifySimulation(simulateDraft(expected)));
  const exported = JSON.parse(await blob.text());
  expect(exported.variants[0].result.trace).toHaveLength(13);
  expect(exported.variants[0].result.proposals).toHaveLength(12);
});

it("preserves keyed references and diagnostics across page-boundary moves, deletion and appended steps", async () => {
  await render();
  await input("#what-if-json", stringifySimulation(scaledScenario())); await click("Nhập kịch bản");
  await click("Đề xuất: sau"); await click("Đề xuất: sau");
  const survivor = container.querySelector("#proposal-import-proposal-10-id");
  await input("#proposal-import-proposal-11-id", "Renamed last");
  await click("Bước · kế hoạch 1: sau"); await click("Bước · kế hoạch 1: sau");
  expect(container.querySelector<HTMLSelectElement>("#step-import-step-11-value")?.selectedOptions[0].textContent).toBe("Renamed last");
  await click("Xóa đề xuất 12");
  expect(container.querySelector("#proposal-import-proposal-10-id")).toBe(survivor);
  expect(container.querySelector<HTMLSelectElement>("#step-import-step-11-value")?.selectedOptions[0].textContent).toContain("Đề xuất đã xóa");
  const moved = container.querySelector("#step-import-step-10-value");
  await click("Di chuyển bước 11 lên trong kế hoạch 1");
  expect(container.querySelector("#step-import-step-10-value")).toBe(moved);
  expect(container.querySelectorAll(".what-if-step")).toHaveLength(5);
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("alternatives[0].steps[11].proposalId");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("UNKNOWN_PROPOSAL");
  await click("Bước · kế hoạch 1: sau");
  await click("Xóa bước 12 trong kế hoạch 1");
  await click("+ Bước nạp thêm");
  const added = container.querySelector<HTMLInputElement>(".what-if-steps input[id$='-value']")!;
  await input(`[id="${added.id}"]`, "0.000000000000000001");
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(kpi(0, "totalTopUps")).toBe("0.000000000000000001 BUD");
  const trace = [...container.querySelectorAll(".what-if-trace tbody tr")];
  expect(trace).toHaveLength(13);
  expect(trace.slice(8, 12).map(row => row.children[2].textContent)).toEqual(["P8", "P10", "P9", "P0"]);
  expect(trace[12].querySelector("[data-outcome]")?.getAttribute("data-outcome")).toBe("applied");
  await click("+ Thêm đề xuất");
  expect(container.querySelectorAll(".what-if-proposal")).toHaveLength(2);
  const replacement = container.querySelector<HTMLInputElement>(".what-if-proposal:last-child input")!;
  expect(replacement.id).not.toBe("proposal-import-proposal-11-id");
  expect(replacement.value).toBe("");
  await click("1. Đảo thứ tự");
  expect(container.querySelectorAll(".what-if-proposal")).toHaveLength(2);
  expect(container.querySelectorAll(".what-if-steps select")).toHaveLength(4);
  expect(container.querySelector('nav[aria-label="Đề xuất"]')).toBeNull();
});
