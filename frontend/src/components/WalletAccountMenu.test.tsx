// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrowserRouter, Link } from "react-router";
import { afterEach, beforeEach, expect, it, vi, type Mock } from "vitest";
import WalletAccountMenu from "./WalletAccountMenu";

const state = vi.hoisted(() => ({
  account: "0x1234567890123456789012345678901234567890" as string | null,
  chainId: 1 as number | null,
  selectedWalletId: "second",
  wallets: [{ id: "first", name: "Other wallet" }, { id: "second", name: "Selected wallet" }],
  busy: false, disconnecting: false,
  connect: vi.fn(), discover: vi.fn(), disconnect: vi.fn(), request: vi.fn(),
  deployment: null as { chainId: number; chain: { name: string } } | null,
}));
vi.mock("../chain/wallet", () => ({ useWallet: () => ({ ...state, wallets: state.wallets.map((wallet) => ({ ...wallet, provider: { request: state.request } })) }) }));
vi.mock("../chain/config", () => ({ get deployment() { return state.deployment; } }));

let container: HTMLDivElement;
let root: Root;
let writeText: Mock<Clipboard["writeText"]>;
const panel = () => document.querySelector<HTMLDivElement>(".wallet-account-menu__panel");
const trigger = () => container.querySelector<HTMLButtonElement>(".header-wallet")!;
const copy = () => panel()!.querySelector<HTMLButtonElement>('button[aria-label="Sao chép địa chỉ ví"]')!;
const status = () => panel()!.querySelector('[role="status"]')!;
const action = (label: string) => [...panel()!.querySelectorAll("button")].find((button) => button.textContent === label)!;
async function render() {
  await act(async () => root.render(<BrowserRouter><WalletAccountMenu /><Link to="/next">Next route</Link><button type="button">Outside</button></BrowserRouter>));
}
async function open() { await act(async () => trigger().click()); }

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", undefined);
  window.history.replaceState(null, "", "/");
  state.account = "0x1234567890123456789012345678901234567890";
  state.chainId = 1;
  state.selectedWalletId = "second";
  state.wallets = [{ id: "first", name: "Other wallet" }, { id: "second", name: "Selected wallet" }];
  state.busy = false; state.disconnecting = false; state.deployment = null;
  state.connect.mockReset().mockResolvedValue(undefined);
  state.discover.mockReset(); state.disconnect.mockReset().mockResolvedValue(undefined); state.request.mockReset();
  writeText = vi.fn<Clipboard["writeText"]>().mockResolvedValue(undefined);
  vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText } as unknown as Clipboard);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await render();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

it("renders the connected disclosure with selected provider and real unconfigured chain, without wallet requests", async () => {
  expect(trigger().tagName).toBe("BUTTON");
  expect(trigger().type).toBe("button");
  expect(trigger().textContent).toBe("0x1234…7890");
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(panel()).toBeNull();
  await open();
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
  expect(trigger().getAttribute("aria-controls")).toBe(panel()!.id);
  expect(panel()!.parentElement).toBe(document.body);
  expect(panel()!.getAttribute("role")).toBe("group");
  expect(panel()!.getAttribute("aria-label")).toBe("Quản lý ví");
  expect(panel()!.textContent).toContain("Selected wallet");
  expect(panel()!.textContent).not.toContain("Other wallet");
  expect(panel()!.textContent).toContain("Chain 1 · Chưa cấu hình mạng đích");
  expect(panel()!.querySelector("code")?.textContent).toBe("0x12345…67890");
  expect(panel()!.querySelector("code")?.title).toBe(state.account);
  expect(panel()!.querySelector("a")?.getAttribute("href")).toBe("/governance#wallet-panel");
  expect([...panel()!.querySelectorAll("svg")].every((icon) => icon.getAttribute("aria-hidden") === "true")).toBe(true);
  expect(state.connect).not.toHaveBeenCalled(); expect(state.discover).not.toHaveBeenCalled(); expect(state.request).not.toHaveBeenCalled();
  await open();
  expect(panel()).toBeNull();
});

it("retains native button keyboard activation and Tab controls, closes on Escape and returns focus", async () => {
  for (const key of ["Enter", " "]) {
    const press = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    await act(async () => trigger().dispatchEvent(press));
    expect(press.defaultPrevented).toBe(false);
  }
  // happy-dom does not synthesize the browser's button click from a key press.
  await open();
  expect(document.activeElement).toBe(copy());
  const backward = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
  await act(async () => copy().dispatchEvent(backward));
  expect(document.activeElement).toBe(trigger());
  await act(async () => trigger().dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
  expect(document.activeElement).toBe(copy());
  const forward = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
  await act(async () => copy().dispatchEvent(forward));
  expect(forward.defaultPrevented).toBe(false);
  const switchAccount = action("Đổi tài khoản");
  await act(async () => switchAccount.focus());
  expect(document.activeElement).toBe(switchAccount);
  await act(async () => switchAccount.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  expect(panel()).toBeNull();
  expect(trigger().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger());
});

it("closes on outside click, outside focus and route navigation without connection side effects", async () => {
  await open();
  await act(async () => document.body.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  expect(panel()).toBeNull();
  await open();
  await act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === "Outside")!.focus());
  expect(panel()).toBeNull();
  await open();
  await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/next"]')!.click());
  expect(window.location.pathname).toBe("/next");
  expect(panel()).toBeNull();
  expect(state.connect).not.toHaveBeenCalled(); expect(state.discover).not.toHaveBeenCalled(); expect(state.request).not.toHaveBeenCalled();
});

it("copies the full address and announces success only after clipboard completion", async () => {
  let resolve!: () => void;
  writeText.mockReturnValueOnce(new Promise<void>((done) => { resolve = done; }));
  await open();
  expect(status().getAttribute("aria-live")).toBe("polite");
  await act(async () => copy().click());
  expect(writeText).toHaveBeenCalledWith(state.account);
  expect(status().textContent).toBe("");
  await act(async () => resolve());
  expect(status().textContent).toBe("Đã sao chép địa chỉ ví.");
});

it.each(["rejected", "unavailable"])("announces actual clipboard failure when %s", async (failure) => {
  if (failure === "rejected") writeText.mockRejectedValueOnce(new Error("denied"));
  else vi.spyOn(navigator, "clipboard", "get").mockReturnValue(undefined as unknown as Clipboard);
  await open();
  await act(async () => copy().click());
  expect(status().textContent).toContain("Không sao chép được địa chỉ ví.");
  expect(status().textContent).not.toContain("Đã sao chép");
});

it.each(["close", "account"])("ignores a late clipboard completion after %s changes", async (change) => {
  let resolve!: () => void;
  writeText.mockReturnValueOnce(new Promise<void>((done) => { resolve = done; }));
  await open();
  await act(async () => copy().click());
  if (change === "close") await open();
  else { state.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"; await render(); }
  expect(panel()).toBeNull();
  await open();
  await act(async () => resolve());
  expect(status().textContent).toBe("");
});

it("gives selected-extension site-authorization instructions without fabricating an account switch", async () => {
  await open();
  await act(async () => action("Đổi tài khoản").click());
  expect(panel()).not.toBeNull();
  expect(status().textContent).toContain("Mở tiện ích Selected wallet");
  expect(status().textContent).toContain("tài khoản đã được cấp quyền cho trang này");
  expect(status().textContent).toContain("Chỉ đổi tài khoản đang chọn trong tiện ích có thể chưa đổi tài khoản của trang");
  expect(status().textContent).not.toContain("Đã đổi");
  expect(state.account).toBe("0x1234567890123456789012345678901234567890");
  expect(state.connect).not.toHaveBeenCalled(); expect(state.discover).not.toHaveBeenCalled(); expect(state.request).not.toHaveBeenCalled();
});

it("displays configured network truth, including mismatches and unknown chain", async () => {
  state.deployment = { chainId: 31337, chain: { name: "Configured test network" } };
  await open();
  expect(panel()!.textContent).toContain("Chain 1 · Configured test network (Chain 31337) · Sai mạng");
  state.chainId = 31337; await render();
  expect(panel()!.textContent).toContain("Chain 31337 · Configured test network (Chain 31337) · Đúng mạng");
  state.chainId = null; await render();
  expect(panel()!.textContent).toContain("Chain chưa đọc được");
});

it("invokes shared intentional disconnect once and closes the disclosure", async () => {
  await open();
  await act(async () => action("Ngắt kết nối ví").click());
  expect(state.disconnect).toHaveBeenCalledTimes(1);
  expect(panel()).toBeNull();
  expect(state.connect).not.toHaveBeenCalled(); expect(state.discover).not.toHaveBeenCalled();
  state.account = null; state.disconnecting = true; await render();
  expect(trigger().disabled).toBe(true);
  expect(trigger().textContent).toContain("Đang ngắt kết nối…");
  await act(async () => trigger().click());
  expect(state.connect).not.toHaveBeenCalled();
});

it("renders a disconnected connect button and only connects or discovers after intentional activation", async () => {
  state.account = null; await render();
  expect(trigger().textContent).toContain("Kết nối ví");
  expect(trigger().hasAttribute("aria-expanded")).toBe(false);
  expect(panel()).toBeNull();
  expect(state.connect).not.toHaveBeenCalled(); expect(state.discover).not.toHaveBeenCalled();
  await act(async () => trigger().click());
  expect(state.connect).toHaveBeenCalledTimes(1);
  state.wallets = []; await render();
  await act(async () => trigger().click());
  expect(state.discover).toHaveBeenCalledTimes(1);
  state.busy = true; await render();
  expect(trigger().disabled).toBe(true);
  expect(trigger().textContent).toContain("Đang chờ ví…");
});

it("clamps measured portal placement to fourteen-pixel viewport margins and tracks resize and scroll", async () => {
  vi.stubGlobal("innerWidth", 320); vi.stubGlobal("innerHeight", 600);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const isPanel = this.classList.contains("wallet-account-menu__panel");
    return { x: 0, y: 0, left: 0, right: isPanel ? 290 : 310, top: 0, bottom: isPanel ? 320 : 60, width: isPanel ? Math.min(290, window.innerWidth - 28) : 120, height: isPanel ? 320 : 36, toJSON: () => ({}) };
  });
  await open();
  expect(panel()!.style.left).toBe("16px");
  expect(panel()!.style.top).toBe("68px");
  vi.stubGlobal("innerWidth", 280); vi.stubGlobal("innerHeight", 350);
  await act(async () => window.dispatchEvent(new Event("resize")));
  expect(panel()!.style.left).toBe("14px");
  expect(panel()!.style.top).toBe("16px");
  vi.stubGlobal("innerHeight", 600);
  await act(async () => window.dispatchEvent(new Event("scroll")));
  expect(panel()!.style.top).toBe("68px");
});
