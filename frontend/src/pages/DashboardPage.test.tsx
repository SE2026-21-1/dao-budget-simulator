// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../App";
import { WalletProvider } from "../chain/wallet";
import { ApiError } from "../data/api";
import type * as Api from "../data/api";
import { loadProposalFixtures, type ProposalCollection } from "../data/proposals";
import { deferred } from "../test/deferred";

const reads = vi.hoisted(() => ({ proposals: vi.fn(), treasury: vi.fn() }));
vi.mock("../chain/config", () => ({ apiBaseUrl: "", apiScope: null, configurationError: null, deployment: null, transactionUrl: () => null }));
vi.mock("../data/api", async (original) => ({ ...await original<typeof Api>(), loadProposals: reads.proposals, loadTreasurySnapshot: reads.treasury }));

let root: Root;
let container: HTMLDivElement;
let fixtures: ProposalCollection;
let api: typeof Api;
const render = async () => { await act(async () => root.render(<WalletProvider><App /></WalletProvider>)); };
const distributionTotal = () => container.querySelector(".distribution-total")?.textContent;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/");
  fixtures = await loadProposalFixtures();
  api = await vi.importActual<typeof Api>("../data/api");
  reads.proposals.mockReset().mockImplementation(api.loadProposals);
  reads.treasury.mockReset().mockImplementation(api.loadTreasurySnapshot);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("renders the complete fixture overview once, without detailed Treasury controls or duplicate wallet/financial cards", async () => {
  await render();
  expect(container.querySelector("h1")?.textContent).toBe("Tổng quan");
  expect(container.querySelector('.dashboard-page-header a[href="/proposals/new"]')).not.toBeNull();
  const hero = container.querySelector(".dashboard-treasury-hero")!;
  expect(hero.textContent).toContain("10.635,125 BUD");
  expect(hero.textContent).toContain("11.902,375 BUD");
  expect(hero.textContent).toContain("1.267,25 BUD");
  expect([...container.querySelectorAll(".dashboard-kpis .metric strong")].map(node => node.textContent)).toEqual(["45", "7", "7"]);
  expect(container.querySelectorAll(".recent-proposals-card tbody tr")).toHaveLength(5);
  const summary = (await api.loadTreasurySnapshot(fixtures.context)).summary;
  const activityRows = [...container.querySelectorAll(".recent-proposals-card tbody tr")];
  expect(activityRows.map(row => row.querySelector("td")?.textContent)).toEqual(["Nội bộ", "Nạp", "Chi", "Chi", "Chi"]);
  expect(activityRows.map(row => row.textContent)).toEqual(summary.recentActivity.map(item => expect.stringContaining(`Log #${item.logIndex}`)));
  expect(container.querySelector(".recent-proposals-card")?.textContent).toContain("Không gắn đề xuất");
  for (const item of summary.recentActivity.filter(item => item.proposalId !== null)) {
    expect(container.querySelector(`.recent-proposals-card a[href="/proposals/${item.proposalId}"]`)).not.toBeNull();
  }
  expect(distributionTotal()).toBe("45");
  expect([...container.querySelectorAll(".distribution-count")].reduce((sum, node) => sum + Number(node.textContent), 0)).toBe(45);
  expect(container.querySelectorAll(".distribution-legend tbody tr")).toHaveLength(7);
  expect(container.querySelector(".dashboard-budget-trend,.treasury-trend")).toBeNull();
  expect(container.textContent).not.toContain("Biến động ngân sách");
  expect(hero.querySelector(".amount-rounding-note")?.textContent).toBe("Số liệu hiển thị có thể được làm tròn.");
  const sections = [...container.querySelector(".editorial-dashboard-content")!.children];
  expect(sections.map(node => node.className)).toEqual([
    expect.stringContaining("dashboard-summary"), expect.stringContaining("recent-proposals-card"),
    expect.stringContaining("proposal-distribution"),
  ]);
  expect(container.querySelectorAll(".treasury-section,.treasury-stats,.treasury-contract,.treasury-history,.treasury-deposit,#deposit-amount")).toHaveLength(0);
  expect(container.textContent).not.toContain("Lịch sử dòng tiền");
  expect(container.textContent).not.toContain("Nạp BUD vào quỹ");
  expect(container.querySelectorAll(".dashboard-summary")).toHaveLength(1);
  expect(container.querySelectorAll(".wallet-panel,#wallet-panel")).toHaveLength(0);
  expect(container.querySelector('[aria-label="Thông tin snapshot"]')?.textContent).toContain(fixtures.context.asOfBlockHash);
  expect(container.querySelector('[aria-label="Trạng thái hệ thống"]')).not.toBeNull();
  expect(reads.proposals).toHaveBeenCalledTimes(1);
  expect(reads.treasury).toHaveBeenCalledTimes(1);
  expect(reads.treasury).toHaveBeenCalledWith(fixtures.context, expect.any(AbortSignal));
});

it("opens the full Treasury page through navigation while keeping its trend and financial controls", async () => {
  await render();
  await act(async () => container.querySelector<HTMLAnchorElement>('nav a[href="/treasury"]')!.click());
  expect(window.location.pathname).toBe("/treasury");
  expect(container.querySelector("h1")?.textContent).toBe("Ngân quỹ");
  expect(container.querySelector(".treasury-address-line")?.textContent).toContain("0x1111111111111111111111111111111111111111");
  expect(container.querySelectorAll(".treasury-stats")).toHaveLength(1);
  expect(container.querySelector(".treasury-trend svg")).not.toBeNull();
  expect(container.querySelector("#deposit-amount")).not.toBeNull();
  expect(container.querySelector(".treasury-deposit")?.textContent).toContain("Nạp BUD vào quỹ");
  expect(container.querySelector('.treasury-history table[aria-label="Lịch sử Transfer BUD"]')).not.toBeNull();
  expect(container.querySelector('.treasury-history nav[aria-label="Phân trang lịch sử"]')).not.toBeNull();
  expect(container.querySelector(".proposal-distribution")).toBeNull();
  expect(container.querySelectorAll(".wallet-panel")).toHaveLength(0);
});

it("refreshes distribution and financial data against the new context without displaying old Treasury values", async () => {
  await render();
  const nextContext = { ...fixtures.context, asOfBlock: "9001", asOfBlockHash: `0x${"02".repeat(32)}`, snapshotRevision: "fixture-next" };
  const nextCollection = { ...fixtures, context: nextContext, proposals: [{ ...fixtures.proposals[0], state: "Active" as const }], totalCount: 1, pageSizes: [1] };
  const proposals = deferred<ProposalCollection>();
  const treasury = deferred<{ summary: Api.Summary; transfers: Api.Transfer[] }>();
  reads.proposals.mockReturnValueOnce(proposals.promise);
  reads.treasury.mockReturnValueOnce(treasury.promise);
  await act(async () => container.querySelector<HTMLButtonElement>(".snapshot-info__refresh")!.click());
  expect(distributionTotal()).toBe("45");
  expect(container.querySelector(".distribution-sub")?.textContent).toContain("9000");
  expect(container.textContent).toContain("Đang tải snapshot mới nhất");
  await act(async () => proposals.resolve(nextCollection));
  expect(distributionTotal()).toBe("1");
  expect(container.querySelector(".distribution-sub")?.textContent).toContain("9001");
  expect(container.querySelector(".recent-proposals-card tbody")).toBeNull();
  expect(container.querySelector(".recent-proposals-card")?.textContent).toContain("Đang đối chiếu hoạt động");
  expect(container.querySelector(".dashboard-treasury-hero__balance")?.textContent).toBe("—");
  expect(container.querySelector(".dashboard-treasury-hero__hint")?.textContent).toBe("Đang đối chiếu số dư…");
  const original = await api.loadTreasurySnapshot(fixtures.context);
  const nextSummary = { ...original.summary, context: nextContext, recentActivity: [], treasury: { ...original.summary.treasury, balance: "2000000000000000000", totalIn: "2000000000000000000", totalOut: "0" } };
  await act(async () => treasury.resolve({ summary: nextSummary, transfers: [] }));
  expect(container.querySelector(".dashboard-treasury-hero__balance")?.textContent).toBe("2 BUD");
  expect(container.querySelector(".dashboard-treasury-hero__hint")?.textContent).toContain("9001");
  expect(container.querySelector('[aria-label="Thông tin snapshot"]')?.textContent).toContain("fixture-next");
  expect(reads.treasury).toHaveBeenLastCalledWith(nextContext, expect.any(AbortSignal));
  expect(container.querySelector(".recent-proposals-card")?.textContent).toContain("Chưa có hoạt động Transfer BUD");
  expect(container.querySelector(".recent-proposals-card")?.textContent).toContain("fixture-next");
  expect([...container.querySelectorAll(".distribution-count")].map(node => Number(node.textContent))).toEqual([0, 1, 0, 0, 0, 0, 0]);
});

it("keeps the seven zero states for an empty validated proposal collection", async () => {
  reads.proposals.mockResolvedValueOnce({ ...fixtures, proposals: [], totalCount: 0, pageSizes: [0] });
  const original = await api.loadTreasurySnapshot(fixtures.context);
  reads.treasury.mockResolvedValueOnce({ ...original, summary: { ...original.summary, recentActivity: [] } });
  await render();
  expect(distributionTotal()).toBe("0");
  expect(container.querySelectorAll(".distribution-legend tbody tr")).toHaveLength(7);
  expect([...container.querySelectorAll(".distribution-count")].map(node => node.textContent)).toEqual(Array(7).fill("0"));
  expect(container.querySelector(".recent-proposals-card")?.textContent).toContain("Chưa có hoạt động Transfer BUD");
  expect(container.textContent).not.toContain("NaN");
});

it("preserves financial loading/error and snapshot invalidation warnings without introducing transaction controls", async () => {
  const pending = deferred<{ summary: Api.Summary; transfers: Api.Transfer[] }>();
  reads.treasury.mockReturnValueOnce(pending.promise);
  await render();
  expect(distributionTotal()).toBe("45");
  expect(container.querySelector(".dashboard-treasury-hero__hint")?.textContent).toBe("Đang đối chiếu số dư…");
  expect(container.querySelector(".recent-proposals-card [role='status']")?.textContent).toContain("Đang đối chiếu");
  expect(container.querySelector(".dashboard-budget-trend,.treasury-trend")).toBeNull();
  await act(async () => pending.reject(new ApiError(409, "SNAPSHOT_INVALIDATED", "Snapshot unavailable")));
  expect(container.querySelector(".dashboard-treasury-hero__hint")?.textContent).toContain("SNAPSHOT_INVALIDATED");
  expect(container.querySelector(".recent-proposals-card [role='alert']")?.textContent).toContain("SNAPSHOT_INVALIDATED");
  expect(container.querySelector(".recent-proposals-card tbody")).toBeNull();
  expect(container.textContent).toContain("Snapshot không còn hợp lệ hoặc API chưa sẵn sàng");
  expect(container.querySelector('[aria-label="Thông tin snapshot"]')?.textContent).toContain(fixtures.context.asOfBlockHash);
  expect(container.querySelector("#deposit-amount")).toBeNull();
});

it.each([
  "Summary API sai cấu trúc.",
  "Địa chỉ contract trong API không khớp deployment đã cấu hình.",
  "Summary Treasury không khớp lịch sử Transfer tại cùng snapshot.",
])("does not display unvalidated hero amounts when the snapshot loader rejects: %s", async (message) => {
  reads.treasury.mockRejectedValueOnce(new Error(message));
  await render();
  expect(reads.treasury).toHaveBeenCalledWith(fixtures.context, expect.any(AbortSignal));
  expect(container.querySelector(".dashboard-treasury-hero__balance")?.textContent).toBe("—");
  expect([...container.querySelectorAll(".dashboard-treasury-hero__flows strong")].map(node => node.textContent)).toEqual(["—", "—"]);
  expect(container.querySelector(".dashboard-treasury-hero__hint")?.textContent).toBe(message);
  expect(distributionTotal()).toBe("45");
  expect(container.querySelector(".dashboard-budget-trend,.treasury-trend")).toBeNull();
});

it("keeps initial collection errors retryable and synchronization warnings visible", async () => {
  reads.proposals.mockRejectedValueOnce(new Error("Collection unavailable"));
  await render();
  expect(container.querySelector("h1")?.textContent).toBe("Tổng quan");
  expect(container.querySelector(".fixture-load-state")?.textContent).toContain("Collection unavailable");
  expect(container.querySelector(".proposal-distribution")).toBeNull();
  reads.proposals.mockResolvedValueOnce({ ...fixtures, context: { ...fixtures.context, sync: { status: "lagging", lagSeconds: "1" } } });
  await act(async () => [...container.querySelectorAll("button")].find(button => button.textContent === "Thử lại")!.click());
  expect(distributionTotal()).toBe("45");
  expect(container.textContent).toContain("Indexer đang đồng bộ chậm");
});
