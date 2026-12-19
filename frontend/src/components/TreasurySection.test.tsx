// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TreasurySection from "./TreasurySection";
import TreasuryPage from "../pages/TreasuryPage";
import type { FixtureContext, ProposalCollection } from "../data/proposals";
import { ApiError, type Summary } from "../data/api";
import type * as Api from "../data/api";
import type * as Viem from "viem";
import { encodeAbiParameters, encodeEventTopics, parseAbiParameters, type Address, type Hex } from "viem";
import type * as Wallet from "../chain/wallet";
import { tokenAbi, WalletProvider } from "../chain/wallet";
import type * as Transactions from "../chain/transactions";
import { deferred } from "../test/deferred";
import { TransactionProvider } from "../chain/useTransaction";
import type * as TreasuryChart from "./TreasuryTrend";
import summaryFixture from "../../../fixtures/api/summary.json";
import transfersPage1 from "../../../fixtures/api/transfers-page-1.json";
import transfersPage2 from "../../../fixtures/api/transfers-page-2.json";

const state = vi.hoisted(() => ({
  account: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  walletAccount: null as Address | null, walletChainId: 31337,
  hash: `0x${"ab".repeat(32)}`,
  deployment: {
    chainId: 31337, deploymentId: "receipt-lifecycle", rpcUrl: "http://127.0.0.1:8545",
    treasury: "0x1111111111111111111111111111111111111111",
    budToken: "0x2222222222222222222222222222222222222222",
    governor: "0x3333333333333333333333333333333333333333",
    timelock: "0x4444444444444444444444444444444444444444",
    govToken: "0x5555555555555555555555555555555555555555",
    chain: { id: 31337, name: "Local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } } },
  },
  sendTokenTransaction: vi.fn(), walletSession: vi.fn(), verifyDeployment: vi.fn(), waitForReceipt: vi.fn(),
  loadSummary: vi.fn(), loadTransfers: vi.fn(), loadProposals: vi.fn(), trendProps: vi.fn(), transactionUrl: vi.fn(),
  rpc: { readContract: vi.fn(), getBytecode: vi.fn(), getChainId: vi.fn() },
}));
vi.mock("../chain/config", () => ({ deployment: state.deployment, apiBaseUrl: "http://api.local", transactionUrl: state.transactionUrl }));
vi.mock("viem", async (original) => ({ ...await original<typeof Viem>(), createPublicClient: () => state.rpc }));
vi.mock("../chain/wallet", async (original) => ({
  ...await original<typeof Wallet>(),
  useWallet: () => ({ account: state.walletAccount, chainId: state.walletChainId }),
  sendTokenTransaction: state.sendTokenTransaction, walletSession: state.walletSession,
}));
vi.mock("../chain/transactions", async (original) => ({
  ...await original<typeof Transactions>(), verifyDeployment: state.verifyDeployment, waitForReceipt: state.waitForReceipt,
}));
vi.mock("../data/api", async (original) => ({
  ...await original<typeof Api>(),
  loadSummary: state.loadSummary, loadTransfers: state.loadTransfers, loadProposals: state.loadProposals,
  loadTreasurySnapshot: async (context: FixtureContext, signal: AbortSignal) => {
    const [summary, transfers] = await Promise.all([state.loadSummary(context, signal), state.loadTransfers(context, signal)]);
    return { summary, transfers };
  },
}));
vi.mock("./TreasuryTrend", async (original) => {
  const { default: Trend } = await original<typeof TreasuryChart>();
  return { default: (props: Parameters<typeof Trend>[0]) => {
    state.trendProps(props);
    return <Trend {...props} />;
  } };
});

let root: Root;
let container: HTMLDivElement;
let removeAnnouncements: (() => void) | undefined;
let clipboardDescriptor: PropertyDescriptor | undefined;
const writeText = vi.fn<Clipboard["writeText"]>();
const context: FixtureContext = { chainId: "31337", deploymentId: "receipt-lifecycle", dataKind: "chain", snapshotRevision: "1", asOfBlock: "10", asOfBlockHash: `0x${"01".repeat(32)}` };
const summary: Summary = {
  context,
  treasury: { address: state.deployment.treasury, token: { address: "0x2222222222222222222222222222222222222222" }, balance: "1000000000000000000", totalIn: "1000000000000000000", totalOut: "0" },
  proposalCounts: { total: 0, byState: {} },
  governance: { governor: "0x3333333333333333333333333333333333333333", timelock: "0x4444444444444444444444444444444444444444", govToken: { address: "0x5555555555555555555555555555555555555555" }, proposalThreshold: "1", totalSupply: "1000", votingDelay: "60", votingPeriod: "300", timelockDelay: "120", quorumNumerator: "20", quorumDenominator: "100", clockMode: "mode=timestamp" },
  recentActivity: [],
};
const collection: ProposalCollection = { context, proposals: [], totalCount: 0, pageSizes: [0] };
const fixtureContext: FixtureContext = summaryFixture.context;
const fixtureSummary: Summary = { context: fixtureContext, ...summaryFixture.data };
const fixtureTransfers: Api.Transfer[] = [...transfersPage1.data, ...transfersPage2.data];
const rows = () => [...container.querySelectorAll<HTMLTableRowElement>(".explorer-transfer-table tbody tr")];
const historyPagination = () => container.querySelector('[aria-label="Phân trang lịch sử"]')!;

async function filterDirection(value: string) {
  await act(async () => {
    const select = container.querySelector<HTMLSelectElement>("#treasury-direction")!;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function renderFixture() {
  state.loadSummary.mockResolvedValue(fixtureSummary);
  state.loadTransfers.mockResolvedValue(fixtureTransfers);
  await act(async () => root.render(<MemoryRouter><TreasurySection context={fixtureContext} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
}

function transferLog(from = state.account, to = state.deployment.treasury, amount = 2n * 10n ** 18n, address = state.deployment.budToken) {
  return {
    address,
    topics: encodeEventTopics({ abi: tokenAbi, eventName: "Transfer", args: { from: from as Address, to: to as Address } }),
    data: encodeAbiParameters(parseAbiParameters("uint256"), [amount]),
  };
}
const depositReceipt = () => ({
  transactionHash: state.hash, status: "success", from: state.account, to: state.deployment.budToken, logs: [transferLog()],
});

function button(label: string) {
  return [...container.querySelectorAll("button")].find((element) => element.textContent === label)!;
}
async function deposit() {
  await act(async () => {
    const input = container.querySelector<HTMLInputElement>("#deposit-amount")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "2");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { button("Nạp quỹ").click(); });
  expect(state.sendTokenTransaction).toHaveBeenCalledWith(expect.objectContaining({ send: expect.any(Function) }), "transfer", [state.deployment.treasury, 2n * 10n ** 18n]);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  state.walletAccount = state.account as Address;
  state.walletChainId = 31337;
  state.sendTokenTransaction.mockReset().mockResolvedValue(state.hash);
  state.walletSession.mockReset().mockReturnValue({ send: vi.fn() });
  state.rpc.readContract.mockReset().mockResolvedValue(1n);
  state.rpc.getBytecode.mockReset().mockResolvedValue("0x6000");
  state.rpc.getChainId.mockReset().mockResolvedValue(31337);
  state.verifyDeployment.mockReset().mockResolvedValue(undefined);
  state.waitForReceipt.mockReset().mockResolvedValue(depositReceipt());
  state.loadSummary.mockReset().mockResolvedValue(summary);
  state.loadTransfers.mockReset().mockResolvedValue([]);
  state.loadProposals.mockReset().mockResolvedValue(collection);
  state.trendProps.mockClear();
  state.transactionUrl.mockReset().mockImplementation((hash: string) => `https://explorer.example/tx/${hash}`);
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  removeAnnouncements?.();
  removeAnnouncements = undefined;
  container.remove();
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
});

describe("Treasury history pagination", () => {
  it("keeps all 29 fixture transfers accessible in 10/10/9 rows", async () => {
    await renderFixture();
    expect(fixtureTransfers).toHaveLength(29);
    expect(rows()).toHaveLength(10);
    expect(rows()[0].cells[3].textContent).toBe("Nội bộ");
    expect(rows()[1].cells[3].textContent).toBe("Nạp");
    expect(rows()[2].cells[3].textContent).toBe("Chi");
    expect([...container.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual(["Giao dịch", "Block", "Người gửi", "Hướng", "Người nhận", "Số tiền"]);
    expect(button("Trước").disabled).toBe(true);
    expect(button("Sau").disabled).toBe(false);
    expect(historyPagination().textContent).toContain("1 / 3");
    const seen = rows().map((row) => row.cells[1].textContent);
    await act(async () => button("Sau").click());
    expect(rows()).toHaveLength(10);
    expect(historyPagination().textContent).toContain("2 / 3");
    expect(button("Trước").disabled).toBe(false);
    seen.push(...rows().map((row) => row.cells[1].textContent));
    await act(async () => button("Sau").click());
    expect(rows()).toHaveLength(9);
    expect(historyPagination().textContent).toContain("3 / 3");
    expect(button("Sau").disabled).toBe(true);
    seen.push(...rows().map((row) => row.cells[1].textContent));
    expect(seen).toEqual(fixtureTransfers.map((transfer) => transfer.blockNumber));
    await act(async () => button("Trước").click());
    expect(historyPagination().textContent).toContain("2 / 3");
    expect(rows()[0].cells[1].textContent).toBe(fixtureTransfers[10].blockNumber);
    expect(container.querySelector('[aria-label="Cuộn bảng Transfer BUD"]')?.getAttribute("tabindex")).toBe("0");
  });

  it("filters only the table, resets its page and keeps summary and chart inputs complete", async () => {
    await renderFixture();
    const summaryMarkup = container.querySelector(".treasury-summary")!.innerHTML;
    await act(async () => button("Sau").click());
    await filterDirection("in");
    const incoming = fixtureTransfers.filter((transfer) => transfer.direction === "in");
    expect(rows()).toHaveLength(10);
    expect(rows().map((row) => row.cells[1].textContent)).toEqual(incoming.slice(0, 10).map((transfer) => transfer.blockNumber));
    expect(historyPagination().textContent).toContain("1 / 3");
    await act(async () => button("Sau").click());
    expect(rows()).toHaveLength(10);
    await act(async () => button("Sau").click());
    expect(rows()).toHaveLength(1);
    expect(button("Sau").disabled).toBe(true);
    await filterDirection("out");
    expect(rows()).toHaveLength(7);
    expect(rows().every((row) => row.cells[3].textContent === "Chi")).toBe(true);
    expect(historyPagination().textContent).toContain("1 / 1");
    expect(button("Trước").disabled).toBe(true);
    await filterDirection("self");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].cells[3].textContent).toBe("Nội bộ");
    await filterDirection("all");
    expect(rows()).toHaveLength(10);
    expect(container.querySelector(".treasury-summary")!.innerHTML).toBe(summaryMarkup);
    for (const [props] of state.trendProps.mock.calls) {
      expect(props.context).toBe(fixtureContext);
      expect(props.summary).toBe(fixtureSummary);
      expect(props.transfers).toBe(fixtureTransfers);
    }
    expect(state.loadSummary).toHaveBeenCalledTimes(1);
    expect(state.loadTransfers).toHaveBeenCalledTimes(1);
  });

  it("shows a chart with the complete empty history and a bounded empty filter", async () => {
    state.loadTransfers.mockResolvedValue([]);
    await act(async () => root.render(<MemoryRouter><TreasurySection context={context} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
    expect(state.trendProps).toHaveBeenLastCalledWith({ context, summary, transfers: [] });
    expect(container.textContent).toContain("Chưa có Transfer BUD.");
    await filterDirection("out");
    expect(rows()).toHaveLength(0);
    expect(historyPagination().textContent).toContain("1 / 1");
    expect(button("Trước").disabled).toBe(true);
    expect(button("Sau").disabled).toBe(true);
    expect(state.trendProps).toHaveBeenLastCalledWith({ context, summary, transfers: [] });
  });

  it("resets direction and pagination for a new context without reviving a stale snapshot", async () => {
    const onSnapshotError = vi.fn();
    const onConfirmed = vi.fn();
    const signal = new AbortController().signal;
    const render = (value: FixtureContext) => root.render(<MemoryRouter><TreasurySection context={value} snapshotSignal={signal} onConfirmed={onConfirmed} onSnapshotError={onSnapshotError} /></MemoryRouter>);
    state.loadSummary.mockResolvedValue(fixtureSummary);
    state.loadTransfers.mockResolvedValue(fixtureTransfers);
    await act(async () => render(fixtureContext));
    await filterDirection("in");
    await act(async () => button("Sau").click());
    const stale = { ...fixtureContext, snapshotRevision: "stale" };
    const pending = deferred<Summary>();
    state.loadSummary.mockReturnValueOnce(pending.promise);
    await act(async () => render(stale));
    expect(rows()).toHaveLength(0);
    const canonical = { ...fixtureContext, snapshotRevision: "canonical" };
    const canonicalSummary = { ...fixtureSummary, context: canonical };
    state.loadSummary.mockResolvedValueOnce(canonicalSummary);
    await act(async () => render(canonical));
    expect(container.querySelector<HTMLSelectElement>("#treasury-direction")!.value).toBe("all");
    expect(historyPagination().textContent).toContain("1 / 3");
    expect(rows()[0].cells[1].textContent).toBe(fixtureTransfers[0].blockNumber);
    await act(async () => pending.reject(new ApiError(409, "SNAPSHOT_INVALIDATED", "Old publication")));
    expect(onSnapshotError).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Old publication");
    expect(state.trendProps).toHaveBeenLastCalledWith({ context: canonical, summary: canonicalSummary, transfers: fixtureTransfers });
  });

  it("uses actual from/to values and labels Treasury only for a case-insensitive verified address match", async () => {
    const treasury = `0x${"Ab".repeat(20)}`;
    const other = `0x${"Cd".repeat(20)}`;
    state.loadSummary.mockResolvedValue({ ...summary, treasury: { ...summary.treasury, address: treasury } });
    state.loadTransfers.mockResolvedValue([
      { ...fixtureTransfers[0], from: treasury.toLowerCase(), to: other, direction: "out" },
      { ...fixtureTransfers[1], from: other, to: treasury.toUpperCase(), direction: "in" },
    ]);
    await act(async () => root.render(<MemoryRouter><TreasurySection context={context} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
    expect(rows()[0].cells[2].querySelector('[aria-hidden="true"]')!.textContent).toBe("Treasury");
    expect(rows()[0].cells[2].querySelector("[title]")!.getAttribute("title")).toBe(treasury.toLowerCase());
    expect(rows()[0].cells[4].textContent).not.toContain("Treasury");
    expect(rows()[0].cells[4].querySelector(".sr-only")!.textContent).toBe(other);
    expect(rows()[1].cells[2].textContent).not.toContain("Treasury");
    expect(rows()[1].cells[4].querySelector(".sr-only")!.textContent).toBe(`Treasury: ${treasury.toUpperCase()}`);
    expect(container.querySelector(".treasury-address-line [title]")!.getAttribute("title")).toBe(treasury);
    expect(container.querySelector(".treasury-address-line code")!.textContent).toBe(treasury);
  });

  it("links only real chain transactions and proposals with a validated relationship", async () => {
    await renderFixture();
    expect(container.querySelectorAll('.treasury-history a[target="_blank"]')).toHaveLength(0);
    expect(state.transactionUrl).not.toHaveBeenCalled();
    expect(rows()[0].querySelector(".treasury-proposal-link")).toBeNull();
    expect(rows()[1].querySelector(".treasury-proposal-link")).toBeNull();
    expect(rows()[2].querySelector(".treasury-proposal-link")!.getAttribute("href")).toBe(`/proposals/${fixtureTransfers[2].proposalId}`);
    const chainContext = { ...context, asOfBlock: "9000" };
    state.loadSummary.mockResolvedValue({ ...fixtureSummary, context: chainContext });
    await act(async () => root.render(<MemoryRouter><TreasurySection context={chainContext} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
    expect(rows()[0].querySelector('a[target="_blank"]')!.getAttribute("href")).toBe(`https://explorer.example/tx/${fixtureTransfers[0].transactionHash}`);
    expect(rows()[0].querySelector('a[target="_blank"]')!.getAttribute("aria-label")).toContain(fixtureTransfers[0].transactionHash);
    state.transactionUrl.mockReturnValue(null);
    await filterDirection("self");
    expect(container.querySelectorAll('.treasury-history a[target="_blank"]')).toHaveLength(0);
  });

  it.each(["address", "hash"] as const)("copies the full %s only after the asynchronous clipboard succeeds and reports rejection", async (kind) => {
    await renderFixture();
    const value = kind === "address" ? fixtureSummary.treasury.address : fixtureTransfers[0].transactionHash;
    const copy = () => container.querySelector<HTMLButtonElement>(kind === "address" ? ".treasury-address-line .treasury-copy" : ".treasury-hash-line .treasury-copy")!;
    const feedback = () => copy().parentElement!.querySelector('[role="status"]')!.textContent;
    expect(copy().getAttribute("aria-label")).toContain(value);
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await act(async () => copy().click());
    expect(writeText).toHaveBeenCalledWith(value);
    expect(feedback()).toBe("");
    await act(async () => pending.resolve());
    expect(feedback()).toContain("Đã sao chép");
    writeText.mockRejectedValueOnce(new Error("Clipboard denied"));
    await act(async () => copy().click());
    expect(feedback()).toBe("Không thể sao chép. Vui lòng thử lại.");
    expect(feedback()).not.toContain("Đã sao chép");
  });

  it.each(["address", "hash"] as const)("ignores superseded %s clipboard results and completion after snapshot replacement", async (kind) => {
    await renderFixture();
    const copy = () => container.querySelector<HTMLButtonElement>(kind === "address" ? ".treasury-address-line .treasury-copy" : ".treasury-hash-line .treasury-copy")!;
    const feedback = () => copy().parentElement!.querySelector('[role="status"]')!.textContent;
    const first = deferred<void>();
    const second = deferred<void>();
    writeText.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await act(async () => copy().click());
    await act(async () => copy().click());
    await act(async () => second.reject(new Error("New request denied")));
    await act(async () => first.resolve());
    expect(feedback()).toBe("Không thể sao chép. Vui lòng thử lại.");
    const stale = deferred<void>();
    writeText.mockReturnValueOnce(stale.promise);
    await act(async () => copy().click());
    const nextContext = { ...fixtureContext, snapshotRevision: "new-copy-context" };
    state.loadSummary.mockResolvedValueOnce({ ...fixtureSummary, context: nextContext });
    await act(async () => root.render(<MemoryRouter><TreasurySection context={nextContext} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
    await act(async () => stale.resolve());
    expect(feedback()).toBe("");
    const unmounted = deferred<void>();
    writeText.mockReturnValueOnce(unmounted.promise);
    await act(async () => copy().click());
    await act(async () => root.render(<MemoryRouter><p>Đã rời Treasury</p></MemoryRouter>));
    await act(async () => unmounted.reject(new Error("Late rejection")));
    expect(container.textContent).toBe("Đã rời Treasury");
  });

  it.each([
    ["synthetic", "Chưa thể nạp quỹ trong dữ liệu mô phỏng."],
    ["disconnected", "Kết nối ví để nạp BUD vào quỹ."],
    ["wrong chain", "Ví đang ở sai mạng."],
    ["not ready", "API chưa sẵn sàng."],
    ["aborted", "Snapshot không còn dùng để ký giao dịch."],
    ["deployment mismatch", "Dữ liệu API không khớp deployment"],
    ["treasury mismatch", "Treasury API không khớp deployment."],
  ])("explains the current %s deposit guard without starting a transaction", async (guard, explanation) => {
    let guardedContext = context;
    const controller = new AbortController();
    if (guard === "synthetic") guardedContext = fixtureContext;
    if (guard === "disconnected") state.walletAccount = null;
    if (guard === "wrong chain") state.walletChainId = 1;
    if (guard === "not ready") guardedContext = { ...context, sync: { ...fixtureContext.sync!, status: "not_ready" } };
    if (guard === "aborted") controller.abort();
    if (guard === "deployment mismatch") guardedContext = { ...context, deploymentId: "different-deployment" };
    if (guard === "treasury mismatch") state.loadSummary.mockResolvedValue({ ...summary, treasury: { ...summary.treasury, address: state.account } });
    await act(async () => root.render(<MemoryRouter><TreasurySection context={guardedContext} snapshotSignal={controller.signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>));
    expect(button("Nạp quỹ").disabled).toBe(true);
    expect(container.querySelector("#deposit-guard-help")!.textContent).toContain(explanation);
    expect(state.sendTokenTransaction).not.toHaveBeenCalled();
    expect(state.walletSession).not.toHaveBeenCalled();
  });
});

describe("Treasury receipt lifecycle", () => {
  it.each([
    { repriced: true, activation: "button" },
    { repriced: true, activation: "Enter" },
    { repriced: false, activation: "button" },
    { repriced: false, activation: "Enter" },
  ])("refreshes the mounted TreasuryPage after $activation rechecks a verified receipt (repriced=$repriced)", async ({ repriced, activation }) => {
    const effectiveHash = repriced ? `0x${"cd".repeat(32)}` : state.hash;
    state.waitForReceipt.mockImplementationOnce(async (_hash, _client, onHash) => {
      if (repriced) onHash(effectiveHash);
      return { ...depositReceipt(), transactionHash: effectiveHash, logs: [] };
    });
    await act(async () => root.render(<MemoryRouter initialEntries={["/treasury"]}><TransactionProvider>
      <Link to="/proposals">Leave Treasury</Link><Link to="/treasury">Return Treasury</Link>
      <Routes><Route path="/treasury" element={<TreasuryPage />} /><Route path="/proposals" element={<p>Proposals</p>} /></Routes>
    </TransactionProvider></MemoryRouter>));
    await deposit();
    expect(container.textContent).toContain("Receipt thành công; chưa xác minh");
    expect(container.textContent).toContain(effectiveHash);
    for (let index = 0; index < 2; index++) {
      await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Leave Treasury")!.click(); });
      await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Return Treasury")!.click(); });
      expect(container.textContent).toContain(effectiveHash);
      expect(button("Nạp quỹ").disabled).toBe(true);
    }
    const apiReads = state.loadProposals.mock.calls.length;
    const summaryReads = state.loadSummary.mock.calls.length;
    const nextContext = { ...context, snapshotRevision: "2", asOfBlock: "11", asOfBlockHash: `0x${"02".repeat(32)}` };
    state.loadProposals.mockResolvedValue({ ...collection, context: nextContext });
    state.loadSummary.mockResolvedValue({ ...summary, context: nextContext, treasury: { ...summary.treasury, balance: "3000000000000000000" } });
    state.waitForReceipt.mockResolvedValueOnce({ ...depositReceipt(), transactionHash: effectiveHash });
    await act(async () => {
      const recheck = button("Kiểm tra lại receipt");
      if (activation === "Enter") {
        recheck.focus();
        recheck.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        // happy-dom has no keyboard default actions; emit the browser's activation click.
        recheck.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
        recheck.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
      } else recheck.click();
    });
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(state.loadProposals).toHaveBeenCalledTimes(apiReads + 1);
    expect(state.loadSummary).toHaveBeenCalledTimes(summaryReads + 1);
    expect(state.loadSummary).toHaveBeenLastCalledWith(nextContext, expect.any(AbortSignal));
    expect(container.querySelector(".treasury-stats strong")?.textContent).toBe("3 BUD");
    expect(container.querySelector('[aria-label="Thông tin snapshot"]')?.textContent).toContain("Block 11");
    expect(state.waitForReceipt.mock.calls.map(([hash]) => hash)).toEqual([state.hash, effectiveHash]);
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
    expect(state.walletSession).toHaveBeenCalledTimes(1);
    expect(state.verifyDeployment).toHaveBeenCalledTimes(1);
    // A later remount reads normally, without replaying the completion as a refresh loop.
    const settledReads = state.loadProposals.mock.calls.length;
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Leave Treasury")!.click(); });
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Return Treasury")!.click(); });
    expect(state.loadProposals).toHaveBeenCalledTimes(settledReads + 1);
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
  });

  it.each(["account", "chain", "deployment"] as const)("keeps read-only receipt recovery but does not refresh a different %s snapshot", async change => {
    state.waitForReceipt.mockResolvedValueOnce({ ...depositReceipt(), logs: [] });
    await act(async () => root.render(<MemoryRouter initialEntries={["/treasury"]}><TransactionProvider>
      <Link to="/other">Leave Treasury</Link><Link to="/treasury">Return Treasury</Link>
      <Routes><Route path="/treasury" element={<TreasuryPage />} /><Route path="/other" element={<p>Other page</p>} /></Routes>
    </TransactionProvider></MemoryRouter>));
    await deposit();
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Leave Treasury")!.click(); });
    const otherContext = change === "deployment" ? { ...context, deploymentId: "other-deployment" } : context;
    if (change === "account") state.walletAccount = state.deployment.governor as Address;
    if (change === "chain") state.walletChainId = 1;
    state.loadProposals.mockResolvedValue({ ...collection, context: otherContext });
    state.loadSummary.mockResolvedValue({ ...summary, context: otherContext });
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Return Treasury")!.click(); });
    const apiReads = state.loadProposals.mock.calls.length;
    const summaryReads = state.loadSummary.mock.calls.length;
    await act(async () => { button("Kiểm tra lại receipt").click(); });
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(state.loadProposals).toHaveBeenCalledTimes(apiReads);
    expect(state.loadSummary).toHaveBeenCalledTimes(summaryReads);
    expect(container.querySelector(".treasury-stats strong")?.textContent).toBe("1 BUD");
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
    expect(state.walletSession).toHaveBeenCalledTimes(1);
  });

  it("keeps a remounted verified repriced deposit when the current API is unavailable, then recovers manually", async () => {
    const replacement = `0x${"cd".repeat(32)}`;
    state.waitForReceipt.mockImplementationOnce(async (_hash, _client, onHash) => {
      onHash(replacement);
      return { ...depositReceipt(), transactionHash: replacement, logs: [] };
    });
    await act(async () => root.render(<MemoryRouter initialEntries={["/treasury"]}><TransactionProvider>
      <Link to="/other">Leave Treasury</Link><Link to="/treasury">Return Treasury</Link>
      <Routes><Route path="/treasury" element={<TreasuryPage />} /><Route path="/other" element={<p>Other page</p>} /></Routes>
    </TransactionProvider></MemoryRouter>));
    await deposit();
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Leave Treasury")!.click(); });
    await act(async () => { [...container.querySelectorAll("a")].find(link => link.textContent === "Return Treasury")!.click(); });
    const reads = state.loadProposals.mock.calls.length;
    state.loadProposals.mockRejectedValueOnce(new ApiError(503, "SNAPSHOT_NOT_READY", "Publication unavailable"));
    state.waitForReceipt.mockResolvedValueOnce({ ...depositReceipt(), transactionHash: replacement });
    await act(async () => { button("Kiểm tra lại receipt").click(); });
    expect(state.loadProposals).toHaveBeenCalledTimes(reads + 1);
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(replacement);
    expect(container.textContent).toContain("Publication unavailable");
    expect(button("Nạp quỹ").disabled).toBe(true);
    expect(container.querySelector(".treasury-stats strong")?.textContent).toBe("1 BUD");
    const nextContext = { ...context, snapshotRevision: "2", asOfBlock: "11" };
    state.loadProposals.mockResolvedValueOnce({ ...collection, context: nextContext });
    state.loadSummary.mockResolvedValueOnce({ ...summary, context: nextContext, treasury: { ...summary.treasury, balance: "3000000000000000000" } });
    await act(async () => { button("Tải dữ liệu mới nhất").click(); });
    expect(container.querySelector(".treasury-stats strong")?.textContent).toBe("3 BUD");
    expect(container.textContent).not.toContain("Publication unavailable");
    expect(state.loadProposals).toHaveBeenCalledTimes(reads + 2);
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
    expect(state.walletSession).toHaveBeenCalledTimes(1);
    expect(state.waitForReceipt.mock.calls.map(([hash]) => hash)).toEqual([state.hash, replacement]);
  });

  it("rounds the summary without rounding a fractional deposit or its receipt", async () => {
    const raw = 60999999999999999999n;
    state.loadSummary.mockResolvedValue({ ...summary, treasury: { ...summary.treasury, balance: raw.toString() } });
    state.waitForReceipt.mockResolvedValue({ ...depositReceipt(), logs: [transferLog(state.account, state.deployment.treasury, raw)] });
    const onConfirmed = vi.fn();
    await act(async () => root.render(<MemoryRouter><TreasurySection context={context} snapshotSignal={new AbortController().signal} onConfirmed={onConfirmed} onSnapshotError={vi.fn()} /></MemoryRouter>));
    expect(container.querySelector(".treasury-stats strong")?.textContent).toBe("61 BUD");
    const input = container.querySelector<HTMLInputElement>("#deposit-amount")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "60.999999999999999999");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("Nạp quỹ").click());
    expect(input.value).toBe("60.999999999999999999");
    expect(state.sendTokenTransaction).toHaveBeenCalledWith(expect.objectContaining({ send: expect.any(Function) }), "transfer", [state.deployment.treasury, raw]);
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it.each(["missing", "emitter", "sender", "recipient", "amount", "target", "transaction sender", "malformed"] as const)(
    "does not report a successful deposit for a mined receipt with the wrong %s outcome", async (mismatch) => {
      const receipt = depositReceipt();
      if (mismatch === "missing") receipt.logs = [];
      if (mismatch === "emitter") receipt.logs = [transferLog(state.account, state.deployment.treasury, 2n * 10n ** 18n, state.deployment.govToken)];
      if (mismatch === "sender") receipt.logs = [transferLog(state.deployment.governor)];
      if (mismatch === "recipient") receipt.logs = [transferLog(state.account, state.deployment.governor)];
      if (mismatch === "amount") receipt.logs = [transferLog(state.account, state.deployment.treasury, 1n)];
      if (mismatch === "target") receipt.to = state.deployment.govToken;
      if (mismatch === "transaction sender") receipt.from = state.deployment.governor;
      if (mismatch === "malformed") receipt.logs[0].data = "0x";
      state.waitForReceipt.mockResolvedValueOnce(receipt);
      await act(async () => { root.render(<MemoryRouter><TreasurySection context={context} snapshotSignal={new AbortController().signal} onConfirmed={vi.fn()} onSnapshotError={vi.fn()} /></MemoryRouter>); });
      await deposit();
      expect(container.textContent).not.toContain("Giao dịch đã được xác nhận.");
      expect(container.textContent).toContain("Receipt");
      expect(container.textContent).toContain(state.hash);
      expect(container.querySelector<HTMLInputElement>("#deposit-amount")!.value).toBe("2");
    },
  );

  it("keeps a confirmed deposit visible when the automatic proposal refresh fails, then recovers", async () => {
    state.loadProposals.mockResolvedValueOnce(collection).mockRejectedValueOnce(new Error("Publication unavailable"));
    await act(async () => { root.render(<MemoryRouter><TreasuryPage /></MemoryRouter>); });
    await deposit();
    expect(container.textContent).toContain("Publication unavailable");
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(button("Nạp quỹ").disabled).toBe(false);
    expect(container.textContent).toContain(state.hash);
    expect(container.querySelector<HTMLInputElement>("#deposit-amount")!.value).toBe("2");
    const nextContext = { ...context, snapshotRevision: "2", asOfBlock: "11", asOfBlockHash: `0x${"02".repeat(32)}` };
    state.loadProposals.mockResolvedValueOnce({ ...collection, context: nextContext });
    state.loadSummary.mockResolvedValueOnce({ ...summary, context: nextContext });
    await act(async () => { button("Tải dữ liệu mới nhất").click(); });
    expect(container.textContent).not.toContain("Publication unavailable");
    expect(container.textContent).toContain("block 11");
    expect(container.textContent).toContain(state.hash);
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
  });

  it.each([
    { status: 409, code: "SNAPSHOT_INVALIDATED" },
    { status: 503, code: "SNAPSHOT_NOT_READY" },
  ])("retains a confirmed deposit but blocks stale signing after collection refresh $status until canonical recovery", async ({ status, code }) => {
    state.loadProposals.mockResolvedValueOnce(collection).mockRejectedValueOnce(new ApiError(status, code, "Snapshot unavailable"));
    await act(async () => { root.render(<MemoryRouter><TreasuryPage /></MemoryRouter>); });
    const input = container.querySelector<HTMLInputElement>("#deposit-amount")!;
    await deposit();
    expect(container.textContent).toContain(`${code}: Snapshot unavailable`);
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    expect(container.querySelector("#deposit-amount")).toBe(input);
    expect(input.value).toBe("2");
    expect(button("Nạp quỹ").disabled).toBe(true);
    const staleSnapshot = container.querySelector('[aria-label="Thông tin snapshot"]')!;
    expect(staleSnapshot.textContent).toContain("Block 10");
    expect(staleSnapshot.textContent).toContain(context.asOfBlockHash);
    expect(staleSnapshot.textContent).toContain("Revision 1");

    const failedRetry = deferred<ProposalCollection>();
    state.loadProposals.mockReturnValueOnce(failedRetry.promise);
    await act(async () => { button("Tải dữ liệu mới nhất").click(); });
    expect(button("Nạp quỹ").disabled).toBe(true);
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    await act(async () => { failedRetry.reject(new Error("Network still unavailable")); });
    expect(container.textContent).toContain("Network still unavailable");
    expect(button("Nạp quỹ").disabled).toBe(true);
    expect(container.querySelector("#deposit-amount")).toBe(input);

    const canonicalRetry = deferred<ProposalCollection>();
    const nextContext = { ...context, snapshotRevision: "2", asOfBlock: "11", asOfBlockHash: `0x${"02".repeat(32)}` };
    state.loadProposals.mockReturnValueOnce(canonicalRetry.promise);
    state.loadSummary.mockResolvedValueOnce({ ...summary, context: nextContext });
    await act(async () => { button("Tải dữ liệu mới nhất").click(); });
    expect(button("Nạp quỹ").disabled).toBe(true);
    expect(container.textContent).toContain(state.hash);
    await act(async () => { canonicalRetry.resolve({ ...collection, context: nextContext }); });
    expect(button("Nạp quỹ").disabled).toBe(false);
    expect(container.textContent).not.toContain("Network still unavailable");
    const recoveredSnapshot = container.querySelector('[aria-label="Thông tin snapshot"]')!;
    expect(recoveredSnapshot.textContent).toContain("Block 11");
    expect(recoveredSnapshot.textContent).toContain(nextContext.asOfBlockHash);
    expect(recoveredSnapshot.textContent).toContain("Revision 2");
    expect(state.loadSummary).toHaveBeenLastCalledWith(nextContext, expect.any(AbortSignal));
    expect(container.querySelector<HTMLInputElement>("#deposit-amount")!.value).toBe("2");
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    expect(state.sendTokenTransaction).toHaveBeenCalledTimes(1);
  });

  it("shows the receipt while Treasury loads a newer context and after that read fails", async () => {
    const onConfirmed = vi.fn();
    const onSnapshotError = vi.fn();
    const snapshotSignal = new AbortController().signal;
    await act(async () => { root.render(<MemoryRouter><TreasurySection context={context} snapshotSignal={snapshotSignal} onConfirmed={onConfirmed} onSnapshotError={onSnapshotError} /></MemoryRouter>); });
    await deposit();
    const pending = deferred<Summary>();
    state.loadSummary.mockReturnValueOnce(pending.promise);
    await act(async () => { root.render(<MemoryRouter><TreasurySection context={{ ...context, asOfBlock: "11" }} snapshotSignal={snapshotSignal} onConfirmed={onConfirmed} onSnapshotError={onSnapshotError} /></MemoryRouter>); });
    expect(container.textContent).toContain("Đang tải dữ liệu Treasury");
    expect(container.textContent).toContain(state.hash);
    await act(async () => { pending.reject(new Error("Snapshot invalidated")); });
    expect(container.textContent).toContain("Snapshot invalidated");
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(onSnapshotError).toHaveBeenCalledWith(expect.objectContaining({ message: "Snapshot invalidated" }));
  });

  it.each(["snapshot lease", "Treasury context"])("never sends a deposit invalidated by %s during token RPC prerequisites", async (invalidation) => {
    const actualWallet = await vi.importActual<typeof Wallet>("../chain/wallet");
    state.walletSession.mockImplementation(actualWallet.walletSession);
    state.sendTokenTransaction.mockImplementation(actualWallet.sendTokenTransaction);
    const request = vi.fn(async ({ method }: { method: string }) => {
      if (method === "eth_accounts" || method === "eth_requestAccounts") return [state.account];
      if (method === "eth_chainId") return "0x7a69";
      if (method === "eth_sendTransaction") return state.hash;
      throw new Error(`Unexpected wallet request: ${method}`);
    });
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
      detail: { info: { uuid: "deposit-wallet", name: "Deposit wallet" }, provider: { request } },
    }));
    window.addEventListener("eip6963:requestProvider", announce);
    removeAnnouncements = () => window.removeEventListener("eip6963:requestProvider", announce);
    const controller = new AbortController();
    const onConfirmed = vi.fn();
    const onSnapshotError = vi.fn();
    await act(async () => { root.render(<MemoryRouter><WalletProvider><TreasurySection context={context} snapshotSignal={controller.signal} onConfirmed={onConfirmed} onSnapshotError={onSnapshotError} /></WalletProvider></MemoryRouter>); });
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    await deposit();
    expect(state.rpc.getBytecode).toHaveBeenCalledWith({ address: state.deployment.budToken });
    expect(request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
    await act(async () => {
      if (invalidation === "snapshot lease") controller.abort();
      else root.render(<MemoryRouter><WalletProvider><TreasurySection context={{ ...context, snapshotRevision: "2", asOfBlock: "11", asOfBlockHash: `0x${"02".repeat(32)}` }} snapshotSignal={controller.signal} onConfirmed={onConfirmed} onSnapshotError={onSnapshotError} /></WalletProvider></MemoryRouter>);
    });
    await act(async () => { bytecode.resolve("0x6000"); });
    expect(request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
    expect(state.waitForReceipt).not.toHaveBeenCalled();
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(controller.signal.aborted).toBe(invalidation === "snapshot lease");
    if (invalidation === "snapshot lease") expect(button("Nạp quỹ").disabled).toBe(true);
  });
});
