// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProposalListPage from "./ProposalListPage";
import { ApiError } from "../data/api";
import type * as Api from "../data/api";
import { loadProposalFixtures, proposalStatuses, type Proposal, type ProposalCollection } from "../data/proposals";
import { deferred } from "../test/deferred";

const reads = vi.hoisted(() => ({ proposals: vi.fn() }));
vi.mock("../chain/config", () => ({ apiBaseUrl: "", apiScope: null, configurationError: null, deployment: null, transactionUrl: () => null }));
vi.mock("../data/api", async (original) => ({ ...await original<typeof Api>(), loadProposals: reads.proposals }));

const maxUint256 = ((1n << 256n) - 1n).toString();
const headers = ["Đề xuất", "Người tạo", "Người nhận", "Số tiền", "Hạn bỏ phiếu", "Trạng thái"];
const writeText = vi.fn<(text: string) => Promise<void>>();
let root: Root;
let container: HTMLDivElement;
let fixtures: ProposalCollection;
let clipboardDescriptor: PropertyDescriptor | undefined;

function collection(proposals: Proposal[], context = fixtures.context): ProposalCollection {
  return { ...fixtures, context, proposals, totalCount: proposals.length, pageSizes: [proposals.length] };
}
const rows = () => [...container.querySelectorAll<HTMLTableRowElement>(".proposal-table tbody tr")];
const feedback = () => container.querySelector('[class="proposal-table__copy-feedback"]')?.textContent;
function button(label: string) {
  const found = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
const click = (label: string) => act(async () => button(label).click());
const copy = (row = rows()[0]) => act(async () => row.querySelector<HTMLButtonElement>(".proposal-table__copy")!.click());
const mount = () => act(async () => root.render(<MemoryRouter initialEntries={["/proposals"]}><ProposalListPage /></MemoryRouter>));
async function search(value: string) {
  const input = container.querySelector<HTMLInputElement>("#proposal-search")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function filter(value: string) {
  const select = container.querySelector<HTMLSelectElement>("#proposal-status")!;
  await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixtures = await loadProposalFixtures();
  reads.proposals.mockReset().mockResolvedValue(fixtures);
  writeText.mockReset().mockResolvedValue(undefined);
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("proposal explorer table", () => {
  it("renders six scoped headers, mobile semantic fields, real links and a focusable table region", async () => {
    await mount();
    expect([...container.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual(headers);
    expect([...container.querySelectorAll("th")].every((cell) => cell.scope === "col")).toBe(true);
    expect(container.querySelectorAll("colgroup col")).toHaveLength(6);
    const region = container.querySelector<HTMLDivElement>('[role="region"][aria-label="Danh sách đề xuất"]')!;
    expect(region.querySelector("table")?.getAttribute("role")).toBe("table");
    expect(region.querySelectorAll('[role="columnheader"]')).toHaveLength(6);
    expect(region.querySelectorAll('[role="rowgroup"]')).toHaveLength(2);
    expect(rows().every((row) => row.getAttribute("role") === "row" && [...row.cells].every((cell) => cell.getAttribute("role") === "cell"))).toBe(true);
    expect(region.tabIndex).toBe(0);
    region.focus();
    expect(document.activeElement).toBe(region);
    const row = rows()[0];
    expect([...row.cells].map((cell) => cell.dataset.label)).toEqual(headers);
    const proposal = fixtures.proposals[0];
    expect(row.querySelector("a")?.getAttribute("href")).toBe(`/proposals/${proposal.proposalId}`);
    expect(container.querySelector('a[href="/proposals/new"]')?.textContent).toBe("Tạo đề xuất");
    expect(row.querySelector(".proposal-table__id [title]")?.getAttribute("title")).toBe(proposal.proposalId);
    expect(row.querySelector(".proposal-table__id .sr-only")?.textContent).toBe(`Proposal ID: ${proposal.proposalId}`);
    for (const [index, address] of [[1, proposal.proposer], [2, proposal.recipient]] as const) {
      expect(row.cells[index].title).toBe(address);
      expect(row.cells[index].querySelector(".sr-only")?.textContent).toBe(address);
      expect(row.cells[index].querySelector("code")?.getAttribute("aria-hidden")).toBe("true");
    }
    expect(container.querySelector(".snapshot-info--wide")).not.toBeNull();
    expect(container.querySelector(".result-count")?.textContent).toContain("45 đề xuất · Dữ liệu mô phỏng");
    expect(container.querySelector(".result-count")?.textContent).not.toContain("Fixture");
  });

  it.each([null, "", " \n "])("keeps the complete max uint256 fallback title and original ID clipboard string for title %j", async (fallbackTitle) => {
    reads.proposals.mockResolvedValue(collection([{ ...fixtures.proposals[0], proposalId: maxUint256, title: fallbackTitle }]));
    await mount();
    const title = rows()[0].querySelector("a")!;
    expect(title.textContent).toBe(`Proposal ${maxUint256}`);
    expect(title.getAttribute("href")).toBe(`/proposals/${maxUint256}`);
    expect(rows()[0].querySelector(".proposal-table__copy")?.getAttribute("aria-label")).toBe(`Sao chép Proposal ID ${maxUint256}`);
    await copy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(maxUint256);
    expect(feedback()).toBe("Đã sao chép Proposal ID.");
    expect(rows()[0].querySelector(".proposal-table__copy-feedback")?.getAttribute("role")).toBe("status");
  });

  it("paginates the real 45 proposals as 20/20/5 without missing or repeated IDs", async () => {
    await mount();
    const ids: string[] = [];
    for (const [index, count] of [20, 20, 5].entries()) {
      expect(rows()).toHaveLength(count);
      expect(container.querySelector(".pagination span")?.textContent).toBe(`Trang ${index + 1} / 3`);
      ids.push(...rows().map((row) => row.querySelector("a")!.getAttribute("href")!.split("/").at(-1)!));
      if (index < 2) await click("Trang sau");
    }
    expect(button("Trang sau").disabled).toBe(true);
    expect(ids).toEqual(fixtures.proposals.map((proposal) => proposal.proposalId));
    expect(new Set(ids).size).toBe(45);
    await click("Trang trước");
    expect(rows()).toHaveLength(20);
    await filter("Active");
    expect(container.querySelector(".pagination span")?.textContent).toBe("Trang 1 / 1");
    expect(button("Trang trước").disabled).toBe(true);
  });

  it("retains all seven badge states and applies the state filter", async () => {
    await mount();
    expect([...container.querySelectorAll("#proposal-status option")].map((option) => option.textContent)).toEqual(["Tất cả trạng thái", ...proposalStatuses]);
    for (const status of proposalStatuses) {
      await filter(status);
      const expected = fixtures.proposals.filter((proposal) => proposal.state === status);
      expect(rows()).toHaveLength(expected.length);
      expect(rows().every((row) => row.querySelector(`.status-pill--${status.toLowerCase()}`)?.textContent === status)).toBe(true);
    }
  });

  it("searches ID, title, body, description and both full addresses, combined with state", async () => {
    const proposal = { ...fixtures.proposals[0], title: "Distinctive title", body: "Unique body", description: "Exclusive description" };
    reads.proposals.mockResolvedValue(collection([proposal, { ...fixtures.proposals[1], proposer: "0x1111111111111111111111111111111111111111", recipient: "0x2222222222222222222222222222222222222222" }]));
    await mount();
    for (const query of [proposal.proposalId, "  DISTINCTIVE TITLE  ", "unique body", "exclusive description", proposal.proposer, proposal.recipient]) {
      await search(query);
      expect(rows()).toHaveLength(1);
      expect(rows()[0].querySelector("a")?.textContent).toBe("Distinctive title");
    }
    await filter(proposal.state === "Active" ? "Pending" : "Active");
    expect(rows()).toHaveLength(0);
    expect(container.querySelector(".empty-state")?.textContent).toContain("Không tìm thấy đề xuất phù hợp");
    await filter("ALL");
    await search("");
    expect(rows()).toHaveLength(2);
  });

  it("passes the exact raw financial uint256 to TokenAmount without rounding", async () => {
    reads.proposals.mockResolvedValue(collection([{ ...fixtures.proposals[0], amount: maxUint256 }]));
    await mount();
    const amount = rows()[0].querySelector<HTMLSpanElement>(".token-amount")!;
    await act(async () => amount.focus());
    const dialog = document.body.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector(".token-amount-popover__value")?.textContent).toBe("115.792.089.237.316.195.423.570.985.008.687.907.853.269.984.665.640.564.039.457,584007913129639935 BUD");
    await act(async () => dialog.querySelector<HTMLButtonElement>("button")!.click());
    expect(writeText).toHaveBeenCalledExactlyOnceWith("115792089237316195423570985008687907853269984665640564039457.584007913129639935");
  });

  it.each(["0", "1792325560"])("formats deadline %s in explicit UTC+7 consistently with proposal detail", async (deadline) => {
    reads.proposals.mockResolvedValue(collection([{ ...fixtures.proposals[0], deadline }]));
    await mount();
    const cell = rows()[0].cells[4];
    const expected = new Date(Number(BigInt(deadline)) * 1000).toLocaleString("vi-VN", { timeZone: "Etc/GMT-7", hour12: false });
    expect(cell.title).toBe(deadline);
    expect(cell.textContent).toBe(`${expected} (UTC+7)`);
  });

  it("keeps the exact raw uint256 deadline when its date cannot be represented", async () => {
    reads.proposals.mockResolvedValue(collection([{ ...fixtures.proposals[0], deadline: maxUint256 }]));
    await mount();
    const cell = rows()[0].cells[4];
    expect(cell.title).toBe(maxUint256);
    expect(cell.textContent).toBe("Chưa xác định");
  });
});

describe("proposal ID clipboard feedback", () => {
  it("does not announce success before the clipboard promise succeeds", async () => {
    const pending = deferred<void>();
    writeText.mockReturnValue(pending.promise);
    await mount();
    await copy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(fixtures.proposals[0].proposalId);
    expect(feedback()).toBe("");
    await act(async () => pending.resolve(undefined));
    expect(feedback()).toBe("Đã sao chép Proposal ID.");
  });

  it("announces rejection and unavailable clipboard without a false success", async () => {
    writeText.mockRejectedValueOnce(new Error("Clipboard denied"));
    await mount();
    await copy();
    expect(feedback()).toBe("Không thể sao chép. Vui lòng thử lại.");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    await copy();
    expect(feedback()).toBe("Không thể sao chép. Vui lòng thử lại.");
  });

  it("ignores an older clipboard completion after a newer request", async () => {
    const first = deferred<void>();
    writeText.mockReturnValueOnce(first.promise);
    await mount();
    await copy();
    await copy();
    expect(feedback()).toBe("Đã sao chép Proposal ID.");
    await act(async () => first.reject(new Error("Late rejection")));
    expect(feedback()).toBe("Đã sao chép Proposal ID.");
  });

  it("ignores completion after filtering the copied row out", async () => {
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await mount();
    const removedFeedback = rows()[0].querySelector(".proposal-table__copy-feedback")!;
    await copy();
    await search("no-matching-proposal");
    await act(async () => pending.resolve(undefined));
    expect(removedFeedback.textContent).toBe("");
    expect(container.querySelector(".proposal-table__copy-feedback")).toBeNull();
    await search("");
    expect(feedback()).toBe("");
  });

  it("ignores completion after route unmount", async () => {
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await mount();
    const removedFeedback = rows()[0].querySelector(".proposal-table__copy-feedback")!;
    await copy();
    await act(async () => root.render(<div>Other route</div>));
    await act(async () => pending.reject(new Error("Late failure")));
    expect(removedFeedback.textContent).toBe("");
    expect(container.textContent).toBe("Other route");
  });

  it("invalidates pending clipboard feedback when a new snapshot replaces the row", async () => {
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await mount();
    await copy();
    reads.proposals.mockResolvedValue(collection(fixtures.proposals, { ...fixtures.context, snapshotRevision: "next-revision" }));
    await click("Tải dữ liệu mới nhất");
    await act(async () => pending.resolve(undefined));
    expect(feedback()).toBe("");
  });
});

describe("proposal list loading and snapshot notices", () => {
  it("shows loading and a retryable initial error, then recovers", async () => {
    const initial = deferred<ProposalCollection>();
    reads.proposals.mockReturnValueOnce(initial.promise);
    await mount();
    expect(container.querySelector('[role="status"][aria-label="Đang tải dữ liệu đề xuất"]')).not.toBeNull();
    expect(rows()).toHaveLength(0);
    await act(async () => initial.reject(new Error("Network unavailable")));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Network unavailable");
    await click("Thử lại");
    expect(rows()).toHaveLength(20);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("supports an empty collection and refresh recovery", async () => {
    reads.proposals.mockResolvedValueOnce(collection([]));
    await mount();
    expect(container.querySelector(".result-count")?.textContent).toContain("0 đề xuất");
    expect(container.querySelector(".empty-state")?.textContent).toContain("Không tìm thấy đề xuất phù hợp");
    expect(button("Trang trước").disabled).toBe(true);
    expect(button("Trang sau").disabled).toBe(true);
    await click("Tải dữ liệu mới nhất");
    expect(rows()).toHaveLength(20);
  });

  it("retains the current rows during refresh, warns on invalidation and recovers with a canonical snapshot", async () => {
    await mount();
    const currentIds = rows().map((row) => row.querySelector("a")!.getAttribute("href"));
    const pending = deferred<ProposalCollection>();
    reads.proposals.mockReturnValueOnce(pending.promise);
    await click("Tải dữ liệu mới nhất");
    expect(container.textContent).toContain("Đang tải snapshot mới nhất");
    expect(rows().map((row) => row.querySelector("a")!.getAttribute("href"))).toEqual(currentIds);
    await act(async () => pending.reject(new ApiError(409, "SNAPSHOT_INVALIDATED", "Snapshot replaced")));
    expect(container.textContent).toContain("Snapshot replaced");
    expect(container.textContent).toContain("Snapshot không còn hợp lệ hoặc API chưa sẵn sàng");
    expect(rows()).toHaveLength(20);
    reads.proposals.mockResolvedValue(collection(fixtures.proposals, { ...fixtures.context, asOfBlock: "9001", snapshotRevision: "canonical" }));
    await click("Tải dữ liệu mới nhất");
    expect(container.querySelector(".result-count")?.textContent).toContain("Block 9001");
    expect(container.textContent).not.toContain("Snapshot không còn hợp lệ hoặc API chưa sẵn sàng");
    expect(container.textContent).not.toContain("Snapshot replaced");
  });

  it.each([
    ["lagging", "Indexer đang đồng bộ chậm; số liệu có thể cũ."],
    ["not_ready", "API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu."],
  ])("preserves the %s synchronization warning", async (status, message) => {
    reads.proposals.mockResolvedValue(collection(fixtures.proposals, { ...fixtures.context, sync: { status, lagSeconds: "12" } }));
    await mount();
    expect(container.textContent).toContain(message);
    expect(rows()).toHaveLength(20);
  });
});
