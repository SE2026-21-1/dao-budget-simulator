// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import healthFixture from "../../../fixtures/api/health-synced.json";
import { WalletProvider } from "../chain/wallet";
import ApiHealth from "./ApiHealth";

vi.mock("../chain/config", () => ({
  apiBaseUrl: "http://health-boundary.test",
  apiScope: { chainId: 31337, deploymentId: "health-boundary" },
  configurationError: null, deployment: null, transactionUrl: () => null,
}));
const context = { ...healthFixture.context, dataKind: "chain", deploymentId: "health-boundary" };
const data = { ...healthFixture.data, publication: "ready", projectionLagBlocks: "0" };
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it.each(["database", "indexer", "publication", "projectionLagBlocks"])(
  "keeps malformed health %s out of React children and recovers through native retry", async field => {
    let malformed = true;
    const fetch = vi.fn(async () => new Response(JSON.stringify({
      context, data: malformed ? { ...data, [field]: { unexpected: "object" } } : data,
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    await act(async () => root.render(<WalletProvider><ApiHealth /></WalletProvider>));
    expect(container.querySelector('[role="alert"]')?.textContent).toBe("Health API sai cấu trúc.");
    expect(container.querySelector(".api-health__banner")?.textContent).toContain("Hệ thống cần kiểm tra");
    malformed = false;
    await act(async () => container.querySelector("summary")!.click());
    await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect([...container.querySelectorAll(".system-state")].map(element => element.textContent))
      .toEqual(["Connected", "up", "synced", "ready", "Chưa kết nối", "Chưa cấu hình"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);

it("preserves an unavailable health envelope with absent publication metadata", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    context: null, data: { status: "unavailable", database: "up", indexer: "not_ready" },
  }), { status: 503, headers: { "Content-Type": "application/json" } })));
  await act(async () => root.render(<WalletProvider><ApiHealth /></WalletProvider>));
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect([...container.querySelectorAll(".system-state")].map(element => element.textContent))
    .toEqual(["Unavailable", "up", "not_ready", "Chưa xác định", "Chưa kết nối", "Chưa cấu hình"]);
});
