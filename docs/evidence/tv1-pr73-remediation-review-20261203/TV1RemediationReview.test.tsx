// @vitest-environment happy-dom
// Temporary independent TV1 remediation review; real page, conversion, and SDK.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ScenarioValidationError, stringifySimulation } from "../../../simulator/index";
import { scenarioInputs, scenarioPreset, simulateDraft } from "../data/whatIf";
import WhatIfPage from "./WhatIfPage";

let root: Root;
let container: HTMLDivElement;
const network = vi.fn(() => { throw new Error("Unexpected network access"); });
const wallet = vi.fn(() => { throw new Error("Unexpected wallet access"); });
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  network.mockClear(); wallet.mockClear();
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("ethereum", { request: wallet });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<WhatIfPage />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  expect(network).not.toHaveBeenCalled();
  expect(wallet).not.toHaveBeenCalled();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const plans = () => [...container.querySelectorAll<HTMLElement>(".what-if-plan")];
const names = () => plans().map(plan => plan.querySelector<HTMLInputElement>("input")!.value);
const variants = () => [...container.querySelectorAll<HTMLElement>(".what-if-variant")];
function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === label || node.getAttribute("aria-label") === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
async function click(label: string, scope: ParentNode = container) {
  await act(async () => button(label, scope).click());
}
async function enter(node: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function input(selector: string, value: string) {
  const node = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!node) throw new Error(`Missing input: ${selector}`);
  await enter(node, value);
}
async function rename(index: number, value: string) { await enter(plans()[index].querySelector<HTMLInputElement>("input")!, value); }
async function choose(node: HTMLSelectElement, value: string) {
  await act(async () => { node.value = value; node.dispatchEvent(new Event("change", { bubbles: true })); });
}
function kpi(index: number, field: string) { return variants()[index]?.querySelector(`[data-kpi="${field}"] dd`)?.textContent; }
function outcomes(index: number) { return [...variants()[index].querySelectorAll(".what-if-trace [data-outcome]")].map(node => node.getAttribute("data-outcome")); }
function traceIds(index: number) { return [...variants()[index].querySelectorAll(".what-if-trace tbody tr")].map(row => row.children[2].textContent); }
function unique() { expect(new Set(names()).size).toBe(names().length); }
function invalidated() { expect(container.querySelector(".what-if-results")).toBeNull(); expect(container.querySelector('.what-if-empty[role="status"]')?.textContent).toContain("Chưa có kết quả"); }
async function run(count: number) {
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(variants()).toHaveLength(count);
  expect(variants().map(node => node.querySelector("h3")?.textContent)).toEqual(names());
}
async function addTo(count: number) { while (plans().length < count) await click("+ Thêm kế hoạch"); }
async function batchAdds(count: number) { await act(async () => { const add = button("+ Thêm kế hoạch"); for (let i = 0; i < count; i++) add.click(); }); }

it("A: exact order preset -> Add -> delete first -> Add -> Run retains real outputs", async () => {
  await click("1. Đảo thứ tự");
  expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
  await click("+ Thêm kế hoạch"); invalidated();
  const survivor = plans()[2];
  await click("Xóa kế hoạch 1");
  await click("+ Thêm kế hoạch");
  expect(names()).toEqual(["B trước", "Kế hoạch 3", "Kế hoạch 4"]); unique();
  expect(plans()[1]).toBe(survivor);
  await run(3);
  expect(kpi(0, "totalDisbursed")).toBe("400 BUD");
  expect(kpi(0, "finalBalance")).toBe("600 BUD");
  expect(traceIds(0)).toEqual(["B", "A"]);
  expect(outcomes(0)).toEqual(["executed", "insufficient-budget"]);
  expect(kpi(1, "finalBalance")).toBe("1000 BUD");
  expect(kpi(2, "totalDisbursed")).toBe("0 BUD");
  expect(container.querySelector('[data-delta="totalDisbursed"] dd')?.textContent).toBe("-400 BUD");
});

it("B: skips a chain of manually occupied next generated names without editing them", async () => {
  await rename(0, "Kế hoạch 3"); await rename(1, "Kế hoạch 4");
  const first = plans()[0].querySelector("input");
  await click("+ Thêm kế hoạch");
  expect(names()).toEqual(["Kế hoạch 3", "Kế hoạch 4", "Kế hoạch 5"]); unique();
  expect(plans()[0].querySelector("input")).toBe(first);
  await run(3); expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
});

it("C: rename -> add preserves manual values and reuses an available generated name", async () => {
  await click("+ Thêm kế hoạch");
  const kept = plans()[2];
  await click("+ Bước thực thi", kept);
  const step = kept.querySelector("select");
  await rename(2, "Manual 🧪 exact  value");
  await click("Xóa kế hoạch 1"); await click("+ Thêm kế hoạch");
  expect(names()).toEqual(["B trước", "Manual 🧪 exact  value", "Kế hoạch 3"]); unique();
  expect(plans()[1]).toBe(kept); expect(kept.querySelector("select")).toBe(step);
  expect(step?.value).toBe("A");
  await run(3); expect(kpi(1, "totalDisbursed")).toBe("800 BUD");
});

it("D: batched rapid adds use current names and distinct stable DOM IDs", async () => {
  await run(2); await batchAdds(5); invalidated();
  expect(names()).toEqual(["A trước", "B trước", "Kế hoạch 3", "Kế hoạch 4", "Kế hoạch 5", "Kế hoạch 6", "Kế hoạch 7"]); unique();
  const ids = plans().map(plan => plan.querySelector("input")!.id);
  expect(new Set(ids).size).toBe(7);
  await run(7);
  expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
  for (let i = 2; i < 7; i++) { expect(kpi(i, "finalBalance")).toBe("1000 BUD"); expect(outcomes(i)).toEqual([]); }
});

it.each([0, 2, 4])("E: delete index %i (first/middle/last) then add preserves every survivor", async index => {
  await addTo(5);
  const before = plans();
  const survivors = before.filter((_, i) => i !== index);
  const survivorNames = survivors.map(plan => plan.querySelector<HTMLInputElement>("input")!.value);
  await click(`Xóa kế hoạch ${index + 1}`); await click("+ Thêm kế hoạch"); unique();
  expect(plans().slice(0, 4)).toEqual(survivors);
  expect(names().slice(0, 4)).toEqual(survivorNames);
  expect(names()[4]).toBe(index === 4 ? "Kế hoạch 5" : "Kế hoạch 6");
  await run(5);
  expect(kpi(0, "totalDisbursed")).toBe(index === 0 ? "400 BUD" : "800 BUD");
});

it("F: repeated add/delete/rename cycles preserve a manual survivor and its execute reference", async () => {
  await rename(1, "Permanent manual");
  const survivor = plans()[1]; const step = survivor.querySelector("select")!;
  for (let cycle = 0; cycle < 5; cycle++) {
    await click("+ Thêm kế hoạch"); await rename(plans().length - 1, `Manual cycle ${cycle}`);
    await click("Xóa kế hoạch 1"); await batchAdds(2);
    while (plans().length > 3) await click(`Xóa kế hoạch ${plans().length}`);
    unique(); expect(names()).toContain("Permanent manual");
    expect(plans().includes(survivor)).toBe(true); expect(survivor.querySelector("select")).toBe(step); expect(step.value).toBe("B");
    await run(3);
    expect(kpi(plans().indexOf(survivor), "totalDisbursed")).toBe("400 BUD");
    if (plans()[0] === survivor) await click(`Đặt ${names()[1]} làm baseline`);
  }
});

it("G: manually duplicated names remain untouched and are rejected by the real SDK", async () => {
  await rename(0, "Manual duplicate"); await rename(1, "Manual duplicate");
  await click("+ Thêm kế hoạch");
  expect(names()).toEqual(["Manual duplicate", "Manual duplicate", "Kế hoạch 3"]);
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("alternatives[1].name · INVALID_SHAPE");
  expect(container.querySelector(".what-if-results")).toBeNull();
  const draft = scenarioPreset("order"); draft.plans[1].name = draft.plans[0].name;
  expect(() => simulateDraft(draft)).toThrowError(ScenarioValidationError);
  try { simulateDraft(draft); } catch (error) { expect(error).toMatchObject({ code: "INVALID_SHAPE", path: "alternatives[1].name" }); }
});

it.each([
  ["case sensitive", "Plan", "plan"],
  ["Unicode normalization is not applied", "é", "e\u0301"],
  ["internal whitespace is preserved", "Manual  Plan", "Manual Plan"],
  ["zero width is not trim whitespace", "\u200bKế hoạch 3", "Kế hoạch 3\u200b"],
  ["128 UTF-16 units accepted", "x".repeat(128), "🧪".repeat(64)],
])("H: exact name contract: %s", async (_label, first, second) => {
  await rename(0, first); await rename(1, second); await click("+ Thêm kế hoạch");
  expect(names()).toEqual([first, second, "Kế hoạch 3"]); unique();
  await run(3); expect(kpi(0, "totalDisbursed")).toBe("800 BUD"); expect(kpi(1, "finalBalance")).toBe("600 BUD");
  const draft = scenarioPreset("order"); draft.plans[0].name = first; draft.plans[1].name = second;
  expect(scenarioInputs(draft).plans.map(plan => plan.name)).toEqual([first, second]);
  expect(simulateDraft(draft).variants.map(plan => plan.name)).toEqual([first, second]);
});

it.each(["", " ", " Kế hoạch 3", "Kế hoạch 3 ", "\tPlan", "Plan\n", "\u00a0Plan", "Plan\u00a0", "x".repeat(129), "🧪".repeat(65)])("H: rejects invalid raw name %j without trimming or rewriting it", async name => {
  await rename(0, name); await click("+ Thêm kế hoạch");
  expect(names()).toEqual([name.replace(/\n/g, ""), "B trước", "Kế hoạch 3"]);
  await click("Chạy mô phỏng");
  // Native text inputs strip line breaks before React sees the value; test SDK newline separately below.
  if (name.includes("\n")) {
    expect(variants()).toHaveLength(3);
  } else {
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("alternatives[0].name · INVALID_PROPOSAL_ID");
    expect(container.querySelector(".what-if-results")).toBeNull();
  }
  const draft = scenarioPreset("order"); draft.plans[0].name = name;
  expect(() => simulateDraft(draft)).toThrowError(ScenarioValidationError);
  try { simulateDraft(draft); } catch (error) { expect(error).toMatchObject({ code: "INVALID_PROPOSAL_ID", path: "alternatives[0].name" }); }
});

it("I: plan/step/proposal DOM identities and references survive rename, add, delete, reorder and promotion", async () => {
  const first = plans()[0]; const kept = plans()[1];
  const keptName = kept.querySelector<HTMLInputElement>("input")!;
  const steps = [...kept.querySelectorAll(".what-if-step")];
  const selects = [...kept.querySelectorAll("select")];
  const ids = selects.map(node => node.id);
  const proposalInput = container.querySelector<HTMLInputElement>("#proposal-A-id")!;
  await enter(proposalInput, "A renamed exact"); await enter(keptName, "Manual identity");
  await batchAdds(2); await click("Xóa kế hoạch 1");
  expect(first.isConnected).toBe(false); expect(plans()[0]).toBe(kept);
  expect(kept.querySelector("input")).toBe(keptName);
  expect([...kept.querySelectorAll(".what-if-step")]).toEqual(steps);
  expect([...kept.querySelectorAll("select")]).toEqual(selects);
  expect(selects.map(node => node.value)).toEqual(["B", "A"]);
  expect(selects[1].selectedOptions[0].textContent).toBe("A renamed exact");
  expect(selects.map(node => node.id)).toEqual(ids);
  expect(container.querySelector("#proposal-A-id")).toBe(proposalInput);
  await click("Di chuyển bước 1 xuống trong kế hoạch 1");
  expect([...kept.querySelectorAll(".what-if-step")]).toEqual([steps[1], steps[0]]);
  await click("Đặt Kế hoạch 3 làm baseline");
  expect(plans()[1]).toBe(kept); expect(kept.querySelector("input")).toBe(keptName);
  await run(3); expect(traceIds(1)).toEqual(["A renamed exact", "B"]); expect(kpi(1, "totalDisbursed")).toBe("800 BUD");
  const allIds = [...container.querySelectorAll("[id]")].map(node => node.id);
  expect(new Set(allIds).size).toBe(allIds.length);
});

type Mutation = [string, () => Promise<void>];
const mutations: Mutation[] = [
  ["initial balance", () => input("#what-if-balance", "1001")],
  ["treasury", () => input("#what-if-treasury", "0x3333333333333333333333333333333333333333")],
  ["initial paid IDs", () => input("#what-if-paid", `0x${"03".repeat(32)}`)],
  ["proposal name", () => input("#proposal-A-id", "renamed")],
  ["proposal recipient", () => input("#proposal-A-recipient", "0x3333333333333333333333333333333333333333")],
  ["proposal amount", () => input("#proposal-A-amount", "801")],
  ["proposal request", () => input("#proposal-A-request", `0x${"03".repeat(32)}`)],
  ["proposal eligibility", async () => { await act(async () => container.querySelector<HTMLInputElement>('.what-if-proposal input[type="checkbox"]')!.click()); }],
  ["add proposal", () => click("+ Thêm đề xuất")],
  ["delete proposal", () => click("Xóa đề xuất 1")],
  ["plan rename", () => rename(0, "New manual name")],
  ["add plan", () => click("+ Thêm kế hoạch")],
  ["delete first plan", () => click("Xóa kế hoạch 1")],
  ["delete last plan", () => click("Xóa kế hoạch 2")],
  ["baseline promotion", () => click("Đặt B trước làm baseline")],
  ["step proposal selection", () => choose(plans()[0].querySelector("select")!, "B")],
  ["step move down", () => click("Di chuyển bước 1 xuống trong kế hoạch 1")],
  ["step move up", () => click("Di chuyển bước 2 lên trong kế hoạch 1")],
  ["delete step", () => click("Xóa bước 1 trong kế hoạch 1")],
  ["add execute step", () => click("+ Bước thực thi", plans()[0])],
  ["add top-up step", () => click("+ Bước nạp thêm", plans()[0])],
  ["successful import", async () => {
    const { definition, plans: imported } = scenarioInputs(scenarioPreset("retry"));
    await input("#what-if-json", stringifySimulation({ ...definition, steps: imported[0].steps }));
    await click("Nhập kịch bản");
  }],
];
it.each(mutations)("J: %s invalidates prior comparison immediately", async (_name, mutate) => {
  await run(2); expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
  await mutate(); invalidated();
});

it("J: editing a valid top-up invalidates and recomputes real balances", async () => {
  await click("2. Nạp thêm và retry"); expect(kpi(0, "totalDisbursed")).toBe("1000 BUD");
  await input("#step-retry-2-value", "1000"); invalidated();
  await run(1); expect(kpi(0, "totalTopUps")).toBe("1000 BUD"); expect(kpi(0, "finalBalance")).toBe("100 BUD");
});

it("J: replacing presets produces new real results instead of retaining a stale comparison", async () => {
  await run(2); await click("2. Nạp thêm và retry");
  expect(variants()).toHaveLength(1); expect(kpi(0, "finalBalance")).toBe("0 BUD");
  expect(outcomes(0)).toEqual(["insufficient-budget", "applied", "executed", "proposal-already-executed"]);
  await click("3. Shared Request ID");
  expect(variants()).toHaveLength(2); expect(kpi(0, "finalBalance")).toBe("1200 BUD");
  expect(outcomes(1)).toEqual(["executed", "request-already-paid"]);
});

it("K: sequential adds stop at 16, delete/add recovers, and SDK rejects 17 consumer plans", async () => {
  await addTo(16); unique(); expect(button("+ Thêm kế hoạch").disabled).toBe(true);
  await click("+ Thêm kế hoạch"); expect(plans()).toHaveLength(16); await run(16);
  await click("Xóa kế hoạch 8"); expect(button("+ Thêm kế hoạch").disabled).toBe(false);
  await click("+ Thêm kế hoạch"); expect(plans()).toHaveLength(16); unique(); await run(16);
  expect(kpi(15, "finalBalance")).toBe("1000 BUD");
  const draft = scenarioPreset("order");
  draft.plans = Array.from({ length: 17 }, (_, index) => ({ key: `consumer-${index}`, name: `Consumer ${index}`, steps: [] }));
  expect(() => simulateDraft(draft)).toThrowError(ScenarioValidationError);
  try { simulateDraft(draft); } catch (error) { expect(error).toMatchObject({ code: "LIMIT_EXCEEDED", path: "alternatives" }); }
});

it("K: rapid adds near the limit stay bounded at 16 and leave a runnable comparison", async () => {
  await addTo(15); await run(15); await batchAdds(3); invalidated(); unique();
  await click("Chạy mô phỏng");
  console.info("TV1_K_RAPID_BOUNDARY", JSON.stringify({ count: plans().length, names: names(), alert: container.querySelector('[role="alert"]')?.textContent ?? null, variants: variants().length }));
  expect.soft(plans()).toHaveLength(16);
  expect.soft(container.querySelector('[role="alert"]')).toBeNull();
  expect(variants()).toHaveLength(16);
});

it("L: deleting baseline promotes its successor; explicit promotion reverses signed differences", async () => {
  await run(2); const successor = plans()[1]; await click("Xóa kế hoạch 1"); invalidated();
  expect(plans()[0]).toBe(successor); expect(successor.querySelector(".what-if-baseline")?.textContent).toBe("Baseline");
  await run(1); expect(kpi(0, "totalDisbursed")).toBe("400 BUD");
  expect(container.querySelectorAll(".what-if-difference")).toHaveLength(0);
  await click("1. Đảo thứ tự"); await click("Đặt B trước làm baseline"); invalidated(); await run(2);
  expect(names()).toEqual(["B trước", "A trước"]);
  expect(container.querySelector('[data-delta="totalDisbursed"] dd')?.textContent).toBe("+400 BUD");
  expect(container.querySelector('[data-delta="finalBalance"] dd')?.textContent).toBe("-400 BUD");
});

it("L: complete deletion rejects zero plans and readd creates a valid independent baseline", async () => {
  await run(2); await click("Xóa kế hoạch 1"); await click("Xóa kế hoạch 1"); invalidated();
  expect(plans()).toHaveLength(0); expect(container.textContent).toContain("Thêm ít nhất một kế hoạch");
  await click("Chạy mô phỏng");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("alternatives · INVALID_SHAPE");
  await click("+ Thêm kế hoạch"); expect(names()).toEqual(["Kế hoạch 1"]);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  await run(1); expect(kpi(0, "finalBalance")).toBe("1000 BUD"); expect(outcomes(0)).toEqual([]);
  expect(variants()[0].querySelector('[aria-label="Đề xuất chưa thử thực thi"]')?.textContent).toContain("A");
  await click("+ Bước thực thi", plans()[0]); invalidated(); await run(1);
  expect(traceIds(0)).toEqual(["A"]); expect(kpi(0, "totalDisbursed")).toBe("800 BUD");
});
