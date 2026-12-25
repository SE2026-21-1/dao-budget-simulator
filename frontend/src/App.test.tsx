// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { encodeEventTopics, type Address, type Hex, type TransactionReceipt } from "viem";
import type * as Transactions from "./chain/transactions";
import type * as Wallet from "./chain/wallet";
import { tokenAbi } from "./chain/wallet";
import { deferred } from "./test/deferred";
import App from "./App";
import { useTransaction, type TransactionController } from "./chain/useTransaction";
import TransactionStatus from "./components/TransactionStatus";

const session = vi.hoisted(() => ({
  account: null as string | null, chainId: 31337,
  error: null as string | null, notice: null as string | null,
  token: "0x1111111111111111111111111111111111111111",
  other: "0x2222222222222222222222222222222222222222",
  hash: `0x${"ab".repeat(32)}`,
  deployment: null as { chainId: number; govToken: string; chain: { name: string } } | null,
  apiBaseUrl: "",
  connect: vi.fn(), discover: vi.fn(), disconnect: vi.fn(), refresh: vi.fn(),
  send: vi.fn(), walletSession: vi.fn(), waitForReceipt: vi.fn(),
  treasuryTransaction: null as TransactionController | null,
}));
vi.mock("./chain/config", () => ({
  get apiBaseUrl() { return session.apiBaseUrl; }, apiScope: null, configurationError: null, explorerUrl: "", get deployment() { return session.deployment; }, transactionUrl: () => null,
}));
vi.mock("./chain/wallet", async (original) => {
  return {
    ...await original<typeof Wallet>(),
    useWallet: () => ({
      account: session.account, chainId: session.chainId, wallets: [{ id: "test", name: "Test wallet" }],
      selectedWalletId: "test", busy: false, disconnecting: false, error: session.error, notice: session.notice,
      balance: 1n, votingPower: 0n, delegatee: session.other,
      connect: session.connect, discover: session.discover, disconnect: session.disconnect, refresh: session.refresh,
    }),
    sendTokenTransaction: session.send, walletSession: session.walletSession,
  };
});
vi.mock("./chain/transactions", async (original) => ({
  ...await original<typeof Transactions>(), waitForReceipt: session.waitForReceipt,
}));
vi.mock("./components/ApiHealth", () => ({ default: () => null }));
vi.mock("./pages/DashboardPage", () => ({ default: () => <h1>Overview fixture</h1> }));
vi.mock("./pages/ProposalListPage", () => ({ default: () => <h1>Proposals fixture</h1> }));
vi.mock("./pages/ProposalDetailPage", () => ({ default: () => <h1>Proposal detail fixture</h1> }));
vi.mock("./pages/CreateProposalPage", () => ({ default: () => <h1>Create fixture</h1> }));
vi.mock("./pages/TreasuryPage", () => ({ default: function TreasuryFixture() {
    const transaction = useTransaction("treasury-deposit");
    session.treasuryTransaction = transaction;
    return <><h1>Treasury fixture</h1><button disabled={transaction.busy} onClick={() => void transaction.run(session.send)}>Synthetic deposit</button><TransactionStatus {...transaction} /></>;
} }));

let root: Root;
let container: HTMLDivElement;
async function navigate(route: string) {
  await act(async () => container.querySelector<HTMLAnchorElement>(`#primary-navigation a[href="${route}"]`)!.click());
}
const delegateButton = () => container.querySelector<HTMLButtonElement>(".governance-delegate > button")!;
function receipt(): TransactionReceipt {
  return {
    transactionHash: session.hash, status: "success", from: session.account, to: session.token,
    logs: [{
      address: session.token, data: "0x" as Hex,
      topics: encodeEventTopics({ abi: tokenAbi, eventName: "DelegateChanged", args: {
        delegator: session.account as Address, fromDelegate: session.other as Address, toDelegate: session.account as Address,
      } }),
    }],
  } as TransactionReceipt;
}
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/");
  session.account = null; session.chainId = 31337; session.deployment = null; session.error = null; session.notice = null;
  session.apiBaseUrl = "";
  session.connect.mockReset(); session.discover.mockReset(); session.disconnect.mockReset().mockResolvedValue(undefined);
  session.refresh.mockReset().mockResolvedValue(undefined);
  session.send.mockReset().mockResolvedValue(session.hash);
  session.walletSession.mockReset().mockReturnValue({ send: vi.fn() });
  session.waitForReceipt.mockReset();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

it("renders the disconnected shell without a global wallet panel or requesting access", () => {
  expect(container.querySelector(".wallet-account-menu__trigger")).toBeNull();
  expect(container.querySelector(".header-wallet")?.textContent).toContain("Kết nối ví");
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(container.querySelector("#wallet-panel")).toBeNull();
  expect(container.querySelector(".network-indicator")).toBeNull();
  expect(container.querySelector(".editorial-topbar")?.textContent).not.toContain("Fixture BE01");
  expect(container.querySelector(".editorial-footer")?.textContent).not.toContain("Fixture BE01");
  expect(container.querySelector(".demo-banner")?.textContent).toContain("Dữ liệu mô phỏng");
  expect(container.querySelector(".demo-banner")?.textContent).toContain("bị khóa");
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
});

it.each([
  { api: "", chainId: null, label: "Fixture ngoại tuyến", source: "Dữ liệu mô phỏng (fixture)" },
  { api: "https://api.example.test", chainId: null, label: "chưa xác minh (API chỉ đọc)", source: "Dữ liệu API" },
  { api: "http://localhost:3000", chainId: 31337, label: "Local testnet (31337)", source: "Dữ liệu API" },
  { api: "https://api.example.test", chainId: 11155111, label: "Sepolia testnet", source: "Dữ liệu API" },
  { api: "https://api.example.test", chainId: 1, label: "chưa xác minh testnet", source: "Dữ liệu API" },
])("separates testnet warning and data source: $label", async ({ api, chainId, label, source }) => {
  session.apiBaseUrl = api;
  session.deployment = chainId === null ? null : { chainId, govToken: session.token, chain: { name: "Configured network" } };
  await act(async () => root.render(<App />));
  const banner = container.querySelector(".demo-banner[role='note']")!;
  expect(banner.textContent).toContain("Mô phỏng trên mạng thử nghiệm — không dùng tài sản thật.");
  expect(banner.textContent).toContain(label);
  expect(banner.textContent).toContain(`Nguồn: ${source}`);
  if (chainId !== 11155111) expect(banner.textContent).not.toContain("Sepolia");
  expect(session.send).not.toHaveBeenCalled();
  expect(session.connect).not.toHaveBeenCalled();
});

it("closes the keyboard menu with Escape, returns focus, and leaves the governance section mounted", async () => {
  await navigate("/governance");
  const panel = container.querySelector("#wallet-panel");
  const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
  await act(async () => menu.click());
  expect(menu.getAttribute("aria-expanded")).toBe("true");
  const nav = container.querySelector("#primary-navigation")!;
  await act(async () => nav.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(container.querySelector("#wallet-panel")).toBe(panel);
});

it("keeps every original route reachable with wallet management only in Governance and no connection side effects", async () => {
  for (const [route, heading] of [["/proposals", "Proposals fixture"], ["/proposals/new", "Create fixture"], ["/treasury", "Treasury fixture"], ["/governance", "Quản trị DAO"], ["/", "Overview fixture"]]) {
    const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
    await act(async () => menu.click());
    await navigate(route);
    expect(container.querySelector("h1")?.textContent).toBe(heading);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
    expect(container.querySelectorAll(".wallet-panel")).toHaveLength(route === "/governance" ? 1 : 0);
    expect(container.querySelectorAll("#wallet-panel")).toHaveLength(route === "/governance" ? 1 : 0);
    expect(container.querySelectorAll(".app-status-sidebar")).toHaveLength(route === "/" ? 1 : 0);
    if (route === "/governance") {
      expect(container.querySelectorAll(".governance-metrics")).toHaveLength(0);
      expect(container.querySelector(".governance-empty")?.textContent).toContain("Bạn chưa kết nối ví");
    }
  }
  await act(async () => {
    window.history.pushState(null, "", "/proposals/42");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(container.querySelector("h1")?.textContent).toBe("Proposal detail fixture");
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(session.connect).not.toHaveBeenCalled(); expect(session.discover).not.toHaveBeenCalled();
});

it("opens read-only API docs after the simulator tab without endpoint requests or wallet prompts", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  session.apiBaseUrl = "https://api.example.test";
  await act(async () => root.render(<App />));
  const nav = container.querySelector("#primary-navigation")!;
  expect([...nav.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
    "/", "/proposals", "/proposals/new", "/treasury", "/governance", "/what-if", "/api-docs",
  ]);
  const link = nav.querySelector<HTMLAnchorElement>('a[href="/api-docs"]')!;
  expect(link.previousElementSibling?.textContent).toContain("Mô phỏng");
  expect(link.previousElementSibling?.getAttribute("href")).toBe("/what-if");
  expect(link.previousElementSibling?.textContent).not.toContain("Sắp có");
  expect(link.textContent).not.toContain("Sắp có");
  const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
  await act(async () => menu.click());
  await navigate("/api-docs");
  expect(window.location.pathname).toBe("/api-docs");
  expect(link.getAttribute("aria-current")).toBe("page");
  expect(link.classList.contains("active")).toBe(true);
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(container.querySelector("#main-content h1")).not.toBeNull();
  expect(container.querySelector("#main-content h1")?.textContent).not.toBe("Không tìm thấy trang");
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(container.querySelector("#main-content > .notice")).toBeNull();
  expect(container.querySelector(".demo-banner")?.textContent).toContain("ngoại tuyến");
  expect(container.querySelector(".demo-banner")?.textContent).toContain("Chưa xác minh");
  expect(container.querySelector(".demo-banner")?.textContent).not.toContain("Số liệu lấy từ hợp đồng");
  await act(async () => menu.click());
  await act(async () => nav.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(fetch).not.toHaveBeenCalled();
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.send).not.toHaveBeenCalled();
});

it("supports a direct API docs route without deployment or transaction-network warnings", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  session.chainId = 1;
  session.deployment = { chainId: 31337, govToken: session.token, chain: { name: "Configured test network" } };
  await act(async () => {
    window.history.replaceState(null, "", "/api-docs");
    root.render(<App />);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(container.querySelector('#primary-navigation a[aria-current="page"]')?.getAttribute("href")).toBe("/api-docs");
  expect(container.querySelector("#main-content > .notice")).toBeNull();
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.send).not.toHaveBeenCalled();
});

it("opens What-if through the mobile menu with active navigation and no API or wallet requests", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  session.apiBaseUrl = "https://api.example.test";
  await act(async () => root.render(<App />));
  const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
  await act(async () => menu.click());
  await navigate("/what-if");
  const link = container.querySelector<HTMLAnchorElement>('#primary-navigation a[href="/what-if"]')!;
  expect(window.location.pathname).toBe("/what-if");
  expect(link.getAttribute("aria-current")).toBe("page");
  expect(link.classList.contains("active")).toBe(true);
  expect(link.querySelector(".nav-icon path")?.getAttribute("d")).toBe("M4 19V9M10 19V4M16 19v-6M22 19V7");
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(container.querySelector("#main-content h1")).not.toBeNull();
  expect(container.querySelector("#main-content h1")?.textContent).not.toBe("Không tìm thấy trang");
  expect(container.querySelector(".demo-banner")?.textContent).toBe("Mô phỏng giả định — Không thay đổi trạng thái blockchain, không yêu cầu kết nối ví.");
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(container.querySelector("#main-content > .notice")).toBeNull();
  await act(async () => menu.click());
  await act(async () => container.querySelector("#primary-navigation")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(fetch).not.toHaveBeenCalled();
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.send).not.toHaveBeenCalled();
});

it.each([false, true].flatMap(configured => ["/what-if", "/what-if/", "/WHAT-IF", "/WHAT-IF/?mode=offline#editor", "/what%2Dif", "/WHAT%2dIF/?mode=offline#editor"].map(path => ({ configured, path }))))("supports direct What-if $path with transaction warnings hidden (deployment: $configured)", async ({ configured, path }) => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  session.apiBaseUrl = "https://api.example.test";
  session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  session.chainId = 1;
  session.deployment = configured ? { chainId: 31337, govToken: session.token, chain: { name: "Configured test network" } } : null;
  await act(async () => {
    window.history.replaceState(null, "", path);
    root.render(<App />);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(container.querySelector('#primary-navigation a[aria-current="page"]')?.getAttribute("href")).toBe("/what-if");
  expect(container.querySelector('#primary-navigation a[href="/what-if"]')?.classList.contains("active")).toBe(true);
  expect(container.querySelector(".demo-banner")?.textContent).toBe("Mô phỏng giả định — Không thay đổi trạng thái blockchain, không yêu cầu kết nối ví.");
  expect(container.querySelector("#main-content h1")?.textContent).toContain("What-if");
  expect(container.querySelector("#main-content > .notice")).toBeNull();
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.send).not.toHaveBeenCalled();
});

it.each(["/what-if-extra", "/what-if/child"])("does not label unmatched route %s as offline What-if", async (path) => {
  await act(async () => {
    window.history.replaceState(null, "", path);
    root.render(<App />);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  const link = container.querySelector<HTMLAnchorElement>('#primary-navigation a[href="/what-if"]')!;
  expect(link.hasAttribute("aria-current")).toBe(false);
  expect(link.classList.contains("active")).toBe(false);
  expect(container.querySelector("#main-content h1")?.textContent).toBe("Không tìm thấy trang");
  expect(container.querySelector(".demo-banner")?.textContent).toContain("Mô phỏng trên mạng thử nghiệm");
  expect(container.querySelector(".demo-banner")?.textContent).toContain("Nguồn: Dữ liệu mô phỏng (fixture)");
});

it("opens account management at the real focusable Governance section without duplicating account or GOV state", async () => {
  await act(async () => {
    session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    root.render(<App />);
  });
  const trigger = container.querySelector<HTMLButtonElement>(".wallet-account-menu__trigger")!;
  expect(trigger.textContent).toContain("0xaaaa…aaaa");
  await act(async () => trigger.click());
  const manage = document.querySelector<HTMLAnchorElement>('.wallet-account-menu__panel a[href="/governance#wallet-panel"]')!;
  expect(manage).not.toBeNull();
  await act(async () => manage.click());
  expect(window.location.pathname).toBe("/governance");
  expect(window.location.hash).toBe("#wallet-panel");
  expect(container.querySelector("h1")?.textContent).toBe("Quản trị DAO");
  expect(document.querySelector(".wallet-account-menu__panel")).toBeNull();
  expect(document.activeElement).toBe(container.querySelector("#wallet-panel"));
  expect(container.querySelector("#wallet-panel")?.tagName).toBe("SECTION");
  expect(container.querySelectorAll(".wallet-panel")).toHaveLength(1);
  expect(container.querySelectorAll("#wallet-panel")).toHaveLength(1);
  expect(container.querySelectorAll(".governance-metrics")).toHaveLength(1);
  expect(container.querySelector("#wallet-panel .governance-address")?.getAttribute("title")).toBe(session.account);
  await act(async () => trigger.click());
  await navigate("/proposals");
  expect(document.querySelector(".wallet-account-menu__panel")).toBeNull();
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(trigger.textContent).toContain("0xaaaa…aaaa");
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.disconnect).not.toHaveBeenCalled();
});

it.each(["/", "/proposals", "/governance", "/what-if", "/api-docs"])("announces wallet errors and disconnect notices in the global notification surface on %s", async (route) => {
  session.error = "Không kết nối được ví.";
  session.notice = "Đã ngắt kết nối trên trang. Thao tác này không hủy yêu cầu ký đang chờ trong ví.";
  await act(async () => root.render(<App />));
  await navigate(route);
  const feedback = container.querySelector(".wallet-feedback")!;
  expect(feedback.querySelector('[role="alert"]')?.textContent).toBe(session.error);
  expect(feedback.querySelector('[role="status"]')?.textContent).toBe(session.notice);
  expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1);
  expect(document.querySelector(".wallet-account-menu__panel")).toBeNull();
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
});

it("retains self-delegate signing, hash, duplicate guard and verified completion across route unmounts", async () => {
  session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  session.deployment = { chainId: 31337, govToken: session.token, chain: { name: "Configured test network" } };
  const signing = deferred<string>();
  const confirmation = deferred<TransactionReceipt>();
  session.send.mockReturnValueOnce(signing.promise);
  session.waitForReceipt.mockReturnValueOnce(confirmation.promise);
  await act(async () => root.render(<App />));
  expect(container.querySelector(".network-indicator")?.textContent).toBe("Configured test network");
  await navigate("/governance");
  await act(async () => { delegateButton().click(); delegateButton().click(); });
  expect(session.send).toHaveBeenCalledTimes(1);
  expect(session.send).toHaveBeenCalledWith(expect.objectContaining({ send: expect.any(Function) }), "delegate", [session.account]);
  expect(container.textContent).toContain("Đang chờ ký trong ví");
  expect(session.waitForReceipt).not.toHaveBeenCalled();
  await navigate("/what-if");
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(container.querySelector(".wallet-feedback .transaction-status")?.textContent).toContain("Đang chờ ký trong ví");
  await navigate("/governance");
  expect(container.textContent).toContain("Đang chờ ký trong ví");
  expect(delegateButton().disabled).toBe(true);
  await act(async () => delegateButton().click());
  expect(session.send).toHaveBeenCalledTimes(1);
  await navigate("/treasury");
  await act(async () => signing.resolve(session.hash));
  expect(session.waitForReceipt).toHaveBeenCalledExactlyOnceWith(session.hash, undefined, expect.any(Function));
  expect(container.querySelector(".wallet-feedback .transaction-status")?.textContent).toContain(session.hash);
  await navigate("/governance");
  expect(container.textContent).toContain("Đang chờ xác nhận");
  expect(container.textContent).toContain(session.hash);
  expect(delegateButton().disabled).toBe(true);
  await act(async () => delegateButton().click());
  expect(session.send).toHaveBeenCalledTimes(1);
  await navigate("/");
  await act(async () => confirmation.resolve(receipt()));
  expect(session.refresh).toHaveBeenCalledTimes(1);
  expect(container.querySelector(".wallet-transaction-feedback")).toBeNull();
  await navigate("/governance");
  expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
  expect(container.textContent).toContain(session.hash);
  expect(delegateButton().disabled).toBe(false);
  await navigate("/proposals");
  await navigate("/governance");
  expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
  expect(container.textContent).toContain(session.hash);
  expect(session.send).toHaveBeenCalledTimes(1);
  expect(session.waitForReceipt).toHaveBeenCalledTimes(1);
  expect(session.walletSession).toHaveBeenCalledTimes(1);
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.disconnect).not.toHaveBeenCalled();
});

it("retains an unresolved deposit across internal navigation and never sends it twice", async () => {
  session.waitForReceipt.mockRejectedValue(new Error("receipt timeout"));
  await navigate("/treasury");
  await act(async () => [...container.querySelectorAll("button")].find(button => button.textContent === "Synthetic deposit")!.click());
  expect(session.treasuryTransaction!.phase).toBe("unresolved");
  expect(container.textContent).toContain(session.hash);
  await navigate("/proposals");
  await navigate("/treasury");
  expect(session.treasuryTransaction!.phase).toBe("unresolved");
  expect(session.treasuryTransaction!.hash).toBe(session.hash);
  expect([...container.querySelectorAll("button")].find(button => button.textContent === "Synthetic deposit")!.disabled).toBe(true);
  await act(async () => { await session.treasuryTransaction!.run(session.send); });
  expect(session.send).toHaveBeenCalledTimes(1);
  await act(async () => { await session.treasuryTransaction!.recheck(); });
  expect(session.waitForReceipt).toHaveBeenCalledTimes(2);
  expect(session.send).toHaveBeenCalledTimes(1);
});

it("reattaches one status observer and updates snapshot positioning after returning to Overview", async () => {
  await navigate("/proposals");
  const observers: StatusObserver[] = [];
  class StatusObserver {
    measure: () => void;
    observe = vi.fn();
    disconnect = vi.fn();
    constructor(measure: () => void) { this.measure = measure; observers.push(this); }
  }
  vi.stubGlobal("ResizeObserver", StatusObserver);
  await navigate("/");
  const first = container.querySelector<HTMLElement>(".app-status-sidebar")!;
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue({ height: 420 } as DOMRect);
  observers[0].measure();
  expect(observers[0].observe).toHaveBeenCalledExactlyOnceWith(first);
  expect(container.querySelector<HTMLElement>(".app-route-layout")?.style.getPropertyValue("--system-status-height")).toBe("420px");
  await navigate("/treasury");
  expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  await navigate("/");
  const second = container.querySelector<HTMLElement>(".app-status-sidebar")!;
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue({ height: 480 } as DOMRect);
  observers[1].measure();
  expect(observers).toHaveLength(2);
  expect(observers[1].observe).toHaveBeenCalledExactlyOnceWith(second);
  expect(observers[1].disconnect).not.toHaveBeenCalled();
  expect(container.querySelector<HTMLElement>(".app-route-layout")?.style.getPropertyValue("--system-status-height")).toBe("480px");
});

it.each(["/proposals", "/proposals/new", "/treasury", "/governance"])("keeps network and missing-deployment warnings accessible without a system sidebar on %s", async (route) => {
  await navigate(route);
  expect(container.querySelector(".app-status-sidebar")).toBeNull();
  expect([...container.querySelectorAll('[role="status"]')].some((node) => node.textContent?.includes("Chưa cấu hình deployment"))).toBe(true);
  session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  session.chainId = 1;
  session.deployment = { chainId: 31337, govToken: session.token, chain: { name: "Configured test network" } };
  await act(async () => root.render(<App />));
  const alert = [...container.querySelectorAll('[role="alert"]')].find((node) => node.textContent?.includes("sai mạng"));
  expect(alert?.textContent).toContain("Configured test network");
  expect(alert?.querySelector("a")?.getAttribute("href")).toBe("/governance#wallet-panel");
  expect(session.connect).not.toHaveBeenCalled();
});

it("dismisses only the notice presentation without clearing disconnect preference or hiding errors", async () => {
  const key = "dao-budget:wallet-disconnected";
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, "1");
  try {
    session.notice = "Trang đang giữ lựa chọn ngắt kết nối. Bấm Kết nối ví khi bạn muốn dùng lại.";
    session.error = "Không đọc được thông tin GOV từ RPC.";
    await act(async () => root.render(<App />));
    await act(async () => container.querySelector<HTMLButtonElement>(".wallet-notice-dismiss")!.click());
    expect(container.querySelector(".wallet-notice")).toBeNull();
    expect(container.querySelector(".wallet-feedback [role=alert]")?.textContent).toBe(session.error);
    expect(localStorage.getItem(key)).toBe("1");
    expect(session.notice).not.toBeNull();
    await navigate("/governance");
    expect(container.querySelector(".wallet-notice")).toBeNull();
    session.notice = null;
    await act(async () => root.render(<App />));
    session.notice = "Đã ngắt kết nối trên trang. Đã xác minh quyền.";
    await act(async () => root.render(<App />));
    expect(container.querySelector(".wallet-notice [role=status]")?.textContent).toBe(session.notice);
    expect(session.connect).not.toHaveBeenCalled();
    expect(session.disconnect).not.toHaveBeenCalled();
    expect(session.send).not.toHaveBeenCalled();
  } finally {
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
  }
});

it("announces a delegation rejection off-route and returns to the same accessible failure", async () => {
  session.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  session.deployment = { chainId: 31337, govToken: session.token, chain: { name: "Configured test network" } };
  const signing = deferred<string>();
  session.send.mockReturnValueOnce(signing.promise);
  await act(async () => root.render(<App />));
  await navigate("/governance");
  await act(async () => delegateButton().click());
  await navigate("/what-if");
  await act(async () => signing.reject(new Error("Mock wallet signature rejected")));
  expect(container.querySelector(".wallet-feedback .transaction-status--error")?.textContent).toContain("Mock wallet signature rejected");
  expect(container.querySelector(".wallet-panel")).toBeNull();
  expect(container.textContent).not.toContain("Giao dịch đã được xác nhận.");
  expect(session.send).toHaveBeenCalledTimes(1);
  expect(session.waitForReceipt).not.toHaveBeenCalled();
  await act(async () => container.querySelector<HTMLAnchorElement>('.wallet-transaction-feedback a[href="/governance#wallet-panel"]')!.click());
  expect(document.activeElement).toBe(container.querySelector("#wallet-panel"));
  expect(container.querySelector("#wallet-panel .transaction-status--error")?.textContent).toContain("Mock wallet signature rejected");
  expect(container.querySelector(".wallet-transaction-feedback")).toBeNull();
  expect(session.send).toHaveBeenCalledTimes(1);
});
