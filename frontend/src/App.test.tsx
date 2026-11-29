// @vitest-environment happy-dom
import { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";

const session = vi.hoisted(() => ({ mounts: 0, unmounts: 0, connect: vi.fn(), discover: vi.fn() }));
vi.mock("./chain/config", () => ({ apiBaseUrl: "", configurationError: null, deployment: null, transactionUrl: () => null }));
vi.mock("./chain/wallet", () => ({
  useWallet: () => ({ account: null, chainId: null, wallets: [], busy: false, connect: session.connect, discover: session.discover }),
}));
// Stateful seam detects a user-visible draft reset if the persistent wallet is remounted.
vi.mock("./components/WalletPanel", () => ({ default: function WalletDraft() {
  const [draft, setDraft] = useState("");
  useEffect(() => { session.mounts++; return () => { session.unmounts++; }; }, []);
  return <label>Test wallet draft<input value={draft} onInput={(event) => setDraft(event.currentTarget.value)} /></label>;
} }));
vi.mock("./components/ApiHealth", () => ({ default: () => null }));
vi.mock("./pages/DashboardPage", () => ({ default: () => <h1>Overview fixture</h1> }));
vi.mock("./pages/ProposalListPage", () => ({ default: () => <h1>Proposals fixture</h1> }));
vi.mock("./pages/ProposalDetailPage", () => ({ default: () => <h1>Proposal detail fixture</h1> }));
vi.mock("./pages/CreateProposalPage", () => ({ default: () => <h1>Create fixture</h1> }));
vi.mock("./pages/TreasuryPage", () => ({ default: () => <h1>Treasury fixture</h1> }));
vi.mock("./pages/GovernancePage", () => ({ default: () => <h1>Governance fixture</h1> }));
let root: Root;
let container: HTMLDivElement;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState(null, "", "/");
  session.mounts = 0; session.unmounts = 0; session.connect.mockReset(); session.discover.mockReset();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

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
  for (const [route, heading] of [["/proposals", "Proposals fixture"], ["/proposals/new", "Create fixture"], ["/treasury", "Treasury fixture"], ["/governance", "Governance fixture"], ["/", "Overview fixture"]]) {
    const menu = container.querySelector<HTMLButtonElement>('button[aria-controls="primary-navigation"]')!;
    await act(async () => menu.click());
    const link = container.querySelector<HTMLAnchorElement>(`#primary-navigation a[href="${route}"]`)!;
    await act(async () => link.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 })));
    expect(container.querySelector("h1")?.textContent).toBe(heading);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
    expect(container.querySelector("input")).toBe(draft); expect(draft.value).toBe("retained across routes");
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
