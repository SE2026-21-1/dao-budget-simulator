// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BUD_UNIT, UINT256_MAX, compareExecutionOrders, compareScenarios, formatBUD, stringifySimulation, type HypotheticalProposal, type ScenarioComparison, type SimulationPlan, type SimulationResult } from "../../../simulator/index.ts";
import { formatWhatIfBUD } from "../data/whatIfFormatting";
import WhatIfResults from "./WhatIfResults";

const treasuryAddress = `0x${"A".repeat(40)}`;
const recipient = `0x${"B".repeat(40)}`;
const requestId = (hex: string) => `0x${hex.repeat(64)}`;
function proposal(proposalId: string, hex: string, amount: bigint, executionAllowed = true): HypotheticalProposal {
  return { proposalId, executionAllowed, request: { requestId: requestId(hex), recipient, amount } };
}
const labels = {
  executed: "Thực thi thành công trong mô phỏng",
  "not-eligible": "Không đủ điều kiện giả định",
  "proposal-already-executed": "Đề xuất đã thực thi",
  "request-already-paid": "Request ID đã thanh toán",
  "insufficient-budget": "Thiếu ngân sách",
  applied: "Đã nạp thêm trong mô phỏng",
  "balance-overflow": "Vượt giới hạn uint256",
};
let root: Root;
let container: HTMLDivElement;
let mounted: boolean;
const fetchRequest = vi.fn();
const walletRequest = vi.fn();
const NativeURL = URL;
const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fetchRequest.mockReset(); walletRequest.mockReset();
  vi.stubGlobal("fetch", fetchRequest);
  vi.stubGlobal("ethereum", { request: walletRequest });
  createObjectURL.mockReset().mockReturnValue("blob:what-if-test"); revokeObjectURL.mockReset();
  vi.stubGlobal("URL", class extends NativeURL { static createObjectURL = createObjectURL; static revokeObjectURL = revokeObjectURL; });
  container = document.body.appendChild(document.createElement("div")); root = createRoot(container); mounted = true;
});
afterEach(async () => {
  if (mounted) await act(async () => root.unmount());
  container.remove();
  expect(fetchRequest).not.toHaveBeenCalled(); expect(walletRequest).not.toHaveBeenCalled();
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
async function render(comparison: ScenarioComparison) { await act(async () => root.render(<WhatIfResults comparison={comparison} />)); }
function variant(name: string) { return container.querySelector<HTMLElement>(`.what-if-variant[aria-label="Kết quả ${name}"]`)!; }
function listIds(element: Element, title: string) {
  return [...element.querySelectorAll(`.what-if-id-list[aria-label="${title}"] li`)].map(li => li.querySelector("code")!.textContent);
}
function assertResult(name: string, result: SimulationResult) {
  const element = variant(name);
  for (const field of ["initialBalance", "totalTopUps", "totalDisbursed", "finalBalance"] as const) {
    expect(element.querySelector(`[data-kpi="${field}"] dd`)!.textContent).toBe(formatWhatIfBUD(result[field]));
  }
  expect(element.querySelector('[data-kpi="executedProposalCount"] dd')!.textContent).toBe(String(result.executedProposalIds.length));
  expect(listIds(element, "Đề xuất đã thực thi")).toEqual(result.executedProposalIds);
  expect(listIds(element, "Đề xuất thất bại, chưa từng thành công")).toEqual(result.failedProposalIds);
  expect(listIds(element, "Đề xuất chưa thử thực thi")).toEqual(result.unattemptedProposalIds);
  const paid = element.querySelector('.what-if-id-list[aria-label="Request ID đã thanh toán"]')!;
  expect([...paid.querySelectorAll("code")].map(code => code.title)).toEqual(result.paidRequestIds);
  const summaries = element.querySelectorAll(".what-if-proposals tbody tr");
  expect(summaries).toHaveLength(result.proposals.length);
  result.proposals.forEach((summary, index) => {
    const cells = summaries[index].children;
    expect(cells[0].textContent).toBe(summary.proposalId);
    expect(cells[1].querySelector("code")!.title).toBe(summary.requestId);
    expect(cells[2].textContent).toBe(String(summary.attempts));
    expect(cells[3].textContent).toBe(summary.lastOutcome === null ? "Chưa thử thực thi" : labels[summary.lastOutcome]);
    expect(cells[4].textContent).toBe(summary.executed ? "Có" : "Không");
  });
  const trace = element.querySelectorAll(".what-if-trace tbody tr");
  expect(trace).toHaveLength(result.trace.length);
  result.trace.forEach((step, index) => {
    const cells = trace[index].children;
    expect(cells[0].textContent).toBe(String(step.stepIndex)); expect(cells[1].textContent).toBe(step.kind);
    expect(cells[2].textContent).toBe(step.kind === "execute" ? step.proposalId : "—");
    if (step.kind === "execute") {
      expect(cells[3].querySelector("code")!.title).toBe(step.requestId);
      expect(cells[4].querySelector("code")!.title).toBe(step.recipient);
    } else { expect(cells[3].textContent).toBe("—"); expect(cells[4].textContent).toBe("—"); }
    expect(cells[5].textContent).toBe(`${formatBUD(step.amount)} BUD`);
    expect(cells[6].textContent).toBe(labels[step.outcome]);
    expect(cells[7].textContent).toBe(`${formatBUD(step.balanceBefore)} BUD`);
    expect(cells[8].textContent).toBe(`${formatBUD(step.balanceAfter)} BUD`);
  });
}

it("renders every SDK order/shared-request variant, all fields and signed SDK differences", async () => {
  const comparison = compareExecutionOrders({ treasuryAddress, initialBalance: 10n * BUD_UNIT, proposals: [
    proposal("A", "A", 7n * BUD_UNIT), proposal("B", "B", 5n * BUD_UNIT),
    proposal("Shared", "A", 3n * BUD_UNIT), proposal("Blocked", "D", BUD_UNIT, false),
  ] }, [
    { name: "Original", proposalIds: ["A", "B", "Shared", "Blocked"] },
    { name: "Reordered", proposalIds: ["B", "A", "Shared", "Blocked"] },
  ]);
  await render(comparison);
  expect(container.querySelectorAll(".what-if-variant")).toHaveLength(2);
  comparison.variants.forEach(({ name, result }) => assertResult(name, result));
  expect(variant("Original").querySelector(".what-if-baseline")!.textContent).toBe("Kịch bản gốc");
  expect(variant("Reordered").querySelector(".what-if-baseline")).toBeNull();
  const difference = container.querySelector(".what-if-difference")!;
  expect(difference.querySelector('[data-delta="totalDisbursed"] dd')!.textContent).toBe("+1 BUD");
  expect(difference.querySelector('[data-delta="totalTopUps"] dd')!.textContent).toBe("0 BUD");
  expect(difference.querySelector('[data-delta="finalBalance"] dd')!.textContent).toBe("-1 BUD");
  expect(listIds(difference, "Đề xuất mới được thực thi")).toEqual(comparison.differences[0].newlyExecutedProposalIds);
  expect(listIds(difference, "Đề xuất không còn được thực thi")).toEqual(comparison.differences[0].noLongerExecutedProposalIds);
  expect(container.querySelector(".what-if-caveat")).toBeNull();
  const copy = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
  const controls = variant("Original").querySelectorAll<HTMLButtonElement>(".governance-copy");
  await act(async () => controls[0].click());
  expect(copy).toHaveBeenLastCalledWith(comparison.variants[0].result.treasuryAddress);
  const requestCopy = variant("Original").querySelector<HTMLButtonElement>(`.what-if-trace button[aria-label="Sao chép Request ID: ${requestId("a")}"]`)!;
  await act(async () => requestCopy.click()); expect(copy).toHaveBeenLastCalledWith(requestId("a"));
  const recipientCopy = variant("Original").querySelector<HTMLButtonElement>(`.what-if-trace button[aria-label="Sao chép người nhận: ${recipient.toLowerCase()}"]`)!;
  await act(async () => recipientCopy.click()); expect(copy).toHaveBeenLastCalledWith(recipient.toLowerCase());
});

it("keeps one wei, retries, last outcomes and failed-versus-eventually-executed summaries distinct", async () => {
  const comparison = compareScenarios({ treasuryAddress, initialBalance: 1n, initialPaidRequestIds: [requestId("F")], proposals: [
    proposal("Retry", "A", 2n), proposal("Failure", "B", 3n), proposal("Untouched", "C", 1n),
  ] }, [
    { name: "Retried", steps: [{ kind: "execute", proposalId: "Retry" }, { kind: "top-up", amount: 1n }, { kind: "execute", proposalId: "Retry" }, { kind: "execute", proposalId: "Retry" }, { kind: "execute", proposalId: "Failure" }] },
    { name: "Failed", steps: [{ kind: "execute", proposalId: "Retry" }] },
  ]);
  await render(comparison);
  comparison.variants.forEach(({ name, result }) => assertResult(name, result));
  expect(variant("Retried").querySelector('[data-kpi="initialBalance"] dd')!.textContent).toBe("0.000000000000000001 BUD");
  expect(listIds(variant("Retried"), "Đề xuất thất bại, chưa từng thành công")).toEqual(["Failure"]);
  expect(listIds(variant("Failed"), "Đề xuất thất bại, chưa từng thành công")).toEqual(["Retry"]);
  expect(listIds(variant("Retried"), "Đề xuất chưa thử thực thi")).toEqual(["Untouched"]);
  const retrySummary = variant("Retried").querySelector(".what-if-proposals tbody tr")!;
  expect(retrySummary.children[2].textContent).toBe("3");
  expect(retrySummary.children[3].textContent).toBe("Đề xuất đã thực thi");
  expect(retrySummary.children[4].textContent).toBe("Có");
  expect(container.querySelector('[data-delta="totalDisbursed"] dd')!.textContent).toBe("-0.000000000000000002 BUD");
  expect(container.querySelector('[data-delta="totalTopUps"] dd')!.textContent).toBe("-0.000000000000000001 BUD");
  expect(container.querySelector('[data-delta="finalBalance"] dd')!.textContent).toBe("+0.000000000000000001 BUD");
  expect(container.querySelector(".what-if-caveat")!.textContent).toContain("không chỉ do thứ tự thực thi");
});

it("renders SDK cumulative totals and positive/negative deltas above uint256, including overflow traces", async () => {
  const definition = { treasuryAddress, initialBalance: UINT256_MAX, proposals: [proposal("First", "A", UINT256_MAX), proposal("Second", "B", UINT256_MAX), proposal("Third", "C", UINT256_MAX)] };
  const empty: SimulationPlan = { name: "Empty", steps: [] };
  const funded: SimulationPlan = { name: "Funded", steps: [
    { kind: "top-up", amount: 1n }, { kind: "execute", proposalId: "First" },
    { kind: "top-up", amount: UINT256_MAX }, { kind: "execute", proposalId: "Second" },
    { kind: "top-up", amount: UINT256_MAX }, { kind: "execute", proposalId: "Third" }, { kind: "top-up", amount: 1n },
  ] };
  for (const plans of [[empty, funded], [funded, empty]]) {
    const comparison = compareScenarios(definition, plans);
    await render(comparison);
    comparison.variants.forEach(({ name, result }) => assertResult(name, result));
    expect(variant("Funded").querySelector('[data-kpi="totalTopUps"] dd')!.textContent).toBe(formatWhatIfBUD(2n * UINT256_MAX + 1n));
    expect(variant("Funded").querySelector('[data-kpi="totalDisbursed"] dd')!.textContent).toBe(formatWhatIfBUD(3n * UINT256_MAX));
    for (const [field, amount] of [["totalDisbursed", comparison.differences[0].totalDisbursedDelta], ["totalTopUps", comparison.differences[0].totalTopUpsDelta], ["finalBalance", comparison.differences[0].finalBalanceDelta]] as const) {
      expect(container.querySelector(`[data-delta="${field}"] dd`)!.textContent).toBe(formatWhatIfBUD(amount, true));
    }
    expect(variant("Funded").querySelector('[data-outcome="balance-overflow"]')!.textContent).toBe("Vượt giới hạn uint256");
  }
});

function downloadableComparison() {
  return compareScenarios({ treasuryAddress, initialBalance: 1n, proposals: [proposal("One", "A", 1n)] }, [
    { name: "Paid", steps: [{ kind: "execute", proposalId: "One" }] }, { name: "Unpaid", steps: [] },
  ]);
}
it("downloads the entire SDK comparison as exact JSON offline, then revokes the URL", async () => {
  const comparison = downloadableComparison();
  await render(comparison); vi.useFakeTimers();
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await act(async () => container.querySelector<HTMLButtonElement>(".what-if-download")!.click());
  const blob = createObjectURL.mock.calls[0][0] as Blob;
  expect(await blob.text()).toBe(stringifySimulation(comparison));
  expect(JSON.parse(await blob.text()).differences[0].totalDisbursedDelta).toBe("-1");
  expect(blob.type).toBe("application/json");
  expect((clicked.mock.instances[0] as HTMLAnchorElement).download).toBe("what-if-comparison.json");
  expect((clicked.mock.instances[0] as HTMLAnchorElement).href).toBe("blob:what-if-test");
  expect(document.querySelector('a[download="what-if-comparison.json"]')).toBeNull();
  expect(revokeObjectURL).not.toHaveBeenCalled();
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:what-if-test");
});

it("revokes pending download URLs on unmount and cancels delayed cleanup", async () => {
  await render(downloadableComparison()); vi.useFakeTimers();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  await act(async () => container.querySelector<HTMLButtonElement>(".what-if-download")!.click());
  await act(async () => root.unmount()); mounted = false;
  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:what-if-test");
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(revokeObjectURL).toHaveBeenCalledTimes(1);
});
