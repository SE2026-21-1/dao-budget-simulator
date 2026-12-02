// @vitest-environment happy-dom
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";

const session = vi.hoisted(() => ({ mounts: 0, unmounts: 0, account: null as string | null, connect: vi.fn(), discover: vi.fn(), disconnect: vi.fn() }));
vi.mock("./chain/config", () => ({ apiBaseUrl: "", configurationError: null, deployment: null, transactionUrl: () => null }));
vi.mock("./chain/wallet", () => ({
  useWallet: () => ({ account: session.account, chainId: 1, wallets: [{ id: "test", name: "Test wallet" }], selectedWalletId: "test", busy: false, disconnecting: false, notice: null, connect: session.connect, discover: session.discover, disconnect: session.disconnect }),
}));
// Stateful seam detects a user-visible draft reset if the persistent wallet is remounted.
vi.mock("./components/WalletPanel", () => ({ default: function WalletDraft() {
  const [draft, setDraft] = useState("");
  useEffect(() => { session.mounts++; return () => { session.unmounts++; }; }, []);
  return <div className="wallet-panel"><label>Test wallet draft<input value={draft} onInput={(event) => setDraft(event.currentTarget.value)} /></label></div>;
} }));
vi.mock("./components/ApiHealth", () => ({ default: () => null }));
vi.mock("./pages/DashboardPage", () => ({ default: () => <h1>Overview fixture</h1> }));
vi.mock("./pages/ProposalListPage", () => ({ default: () => <h1>Proposals fixture</h1> }));
vi.mock("./pages/ProposalDetailPage", () => ({ default: () => <h1>Proposal detail fixture</h1> }));
vi.mock("./pages/CreateProposalPage", () => ({ default: () => <h1>Create fixture</h1> }));
vi.mock("./pages/TreasuryPage", () => ({ default: () => <h1>Treasury fixture</h1> }));
let root: Root;
let container: HTMLDivElement;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/");
  session.mounts = 0; session.unmounts = 0; session.account = null; session.connect.mockReset(); session.discover.mockReset(); session.disconnect.mockReset().mockResolvedValue(undefined);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

it("renders the disconnected shell without requesting wallet access", () => {
  expect(container.querySelector(".wallet-account-menu__trigger")).toBeNull();
  expect(container.querySelector(".header-wallet")?.textContent).toContain("Kết nối ví");
  expect(container.querySelectorAll(".wallet-panel")).toHaveLength(1);
  expect(container.querySelectorAll("#wallet-panel")).toHaveLength(1);
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
});

it("closes the keyboard menu with Escape, returns focus, and retains the wallet draft", async () => {
  const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
  const draft = container.querySelector<HTMLInputElement>("input")!;
  await act(async () => { draft.value = "keep my delegation draft"; draft.dispatchEvent(new Event("input", { bubbles: true })); });
  await act(async () => menu.click());
  expect(menu.getAttribute("aria-expanded")).toBe("true");
  const nav = container.querySelector("#primary-navigation")!;
  await act(async () => nav.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(menu.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(menu);
  expect(container.querySelector("input")).toBe(draft);
  expect(draft.value).toBe("keep my delegation draft");
  expect(session.mounts).toBe(1); expect(session.unmounts).toBe(0);
});

it("keeps every original route reachable without resetting persistent wallet state or invoking connection", async () => {
  const draft = container.querySelector<HTMLInputElement>("input")!;
  await act(async () => { draft.value = "retained across routes"; draft.dispatchEvent(new Event("input", { bubbles: true })); });
  for (const [route, heading] of [["/proposals", "Proposals fixture"], ["/proposals/new", "Create fixture"], ["/treasury", "Treasury fixture"], ["/governance", "Governance"], ["/", "Overview fixture"]]) {
    const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
    await act(async () => menu.click());
    const link = container.querySelector<HTMLAnchorElement>(`#primary-navigation a[href="${route}"]`)!;
    await act(async () => link.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 })));
    expect(container.querySelector("h1")?.textContent).toBe(heading);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
    expect(container.querySelector("input")).toBe(draft); expect(draft.value).toBe("retained across routes");
    expect(container.querySelectorAll(".wallet-panel")).toHaveLength(1);
    expect(container.querySelectorAll("#wallet-panel")).toHaveLength(1);
  }
  await act(async () => {
    window.history.pushState(null, "", "/proposals/42");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(container.querySelector("h1")?.textContent).toBe("Proposal detail fixture");
  expect(container.querySelector("input")).toBe(draft);
  expect(session.mounts).toBe(1); expect(session.unmounts).toBe(0);
  expect(session.connect).not.toHaveBeenCalled(); expect(session.discover).not.toHaveBeenCalled();
});

it("opens connected account management at the real governance route without duplicating or resetting the persistent wallet", async () => {
  const draft = container.querySelector<HTMLInputElement>("input")!;
  await act(async () => {
    draft.value = "keep the original delegation draft";
    draft.dispatchEvent(new Event("input", { bubbles: true }));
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
  expect(container.querySelector("h1")?.textContent).toBe("Governance");
  expect(document.querySelector(".wallet-account-menu__panel")).toBeNull();
  expect(document.activeElement).toBe(container.querySelector("#wallet-panel"));
  expect(container.querySelectorAll(".wallet-panel")).toHaveLength(1);
  expect(container.querySelectorAll("#wallet-panel")).toHaveLength(1);
  expect(container.querySelector("input")).toBe(draft);
  expect(draft.value).toBe("keep the original delegation draft");
  expect(session.mounts).toBe(1);
  expect(session.unmounts).toBe(0);
  await act(async () => trigger.click());
  await act(async () => {
    window.history.pushState(null, "", "/proposals");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(document.querySelector(".wallet-account-menu__panel")).toBeNull();
  expect(container.querySelector("input")).toBe(draft);
  expect(draft.value).toBe("keep the original delegation draft");
  expect(session.mounts).toBe(1);
  expect(session.unmounts).toBe(0);
  expect(session.connect).not.toHaveBeenCalled();
  expect(session.discover).not.toHaveBeenCalled();
  expect(session.disconnect).not.toHaveBeenCalled();
});
