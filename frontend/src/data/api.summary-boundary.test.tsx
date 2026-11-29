// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import summaryFixture from "../../../fixtures/api/summary.json";
import { loadSummary } from "./api";
import type { FixtureContext } from "./proposals";
import TreasurySection from "../components/TreasurySection";
import { WalletProvider } from "../chain/wallet";

vi.mock("../chain/config", () => ({
  apiBaseUrl: "http://summary-boundary.test",
  apiScope: { chainId: 31337, deploymentId: "summary-boundary" },
  configurationError: null, deployment: null, transactionUrl: () => null,
}));
const context = { ...summaryFixture.context, deploymentId: "summary-boundary", dataKind: "chain" } as FixtureContext;
const data = { ...summaryFixture.data, treasury: { ...summaryFixture.data.treasury, balance: "0", totalIn: "0", totalOut: "0" }, recentActivity: [] };
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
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

describe("read-only summary identity before Treasury rendering", () => {
  it.each([null, undefined, 123, false, [], { address: "not a scalar" }, "not-an-address"])(
    "rejects malformed Treasury address %j before successful loading", async (address) => {
      vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...data, treasury: { ...data.treasury, address } } })));
      await expect(loadSummary()).rejects.toThrow("Summary API sai cấu trúc.");
    },
  );

  it("preserves the exact valid Treasury address in read-only mode", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data })));
    expect((await loadSummary()).treasury.address).toBe(summaryFixture.data.treasury.address);
  });

  it("shows a controlled Treasury error and recovers through its real reload button", async () => {
    let malformed = true;
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      if (new URL(input).pathname === "/api/summary") return response({ context, data: {
        ...data, treasury: { ...data.treasury, address: malformed ? { unexpected: "object" } : data.treasury.address },
      } });
      return response({ context, data: [], pagination: { totalCount: 0, nextCursor: null } });
    }));
    const onSnapshotError = vi.fn();
    const freshSnapshot = () => ({ context: { ...context }, signal: new AbortController().signal });
    function Harness() {
      const [snapshot, reload] = useState(freshSnapshot);
      return <WalletProvider><TreasurySection context={snapshot.context} snapshotSignal={snapshot.signal}
        onConfirmed={() => reload(freshSnapshot())} onSnapshotError={onSnapshotError} /></WalletProvider>;
    }
    await act(async () => root.render(<Harness />));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Summary API sai cấu trúc.");
    expect(onSnapshotError).toHaveBeenCalledWith(expect.objectContaining({ message: "Summary API sai cấu trúc." }));
    expect(container.textContent).toContain("Treasury BUD");
    malformed = false;
    const button = [...container.querySelectorAll("button")].find(element => element.textContent === "Tải dữ liệu mới nhất");
    expect(button).toBeDefined();
    await act(async () => button!.click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain(data.treasury.address);
    expect(container.textContent).toContain("Chưa có Transfer BUD.");
  });
});
