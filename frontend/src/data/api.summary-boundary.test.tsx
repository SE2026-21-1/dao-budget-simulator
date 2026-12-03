// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import summaryFixture from "../../../fixtures/api/summary.json";
import { loadSummary } from "./api";
import type { FixtureContext } from "./proposals";
import TreasurySection from "../components/TreasurySection";
import { WalletProvider } from "../chain/wallet";
import TreasuryPage from "../pages/TreasuryPage";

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
    malformed = false;
    const button = [...container.querySelectorAll("button")].find(element => element.textContent === "Tải dữ liệu mới nhất");
    expect(button).toBeDefined();
    await act(async () => button!.click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain(data.treasury.address);
    expect(container.textContent).toContain("Chưa có Transfer BUD.");
  });
});

describe("canonical Treasury consumer recovery", () => {
  it.each([
    { snapshotRevision: undefined }, { snapshotRevision: null }, { snapshotRevision: 0 },
    { snapshotRevision: false }, { snapshotRevision: [] }, { snapshotRevision: {} }, { snapshotRevision: "" },
    { asOfBlock: 0 }, { asOfBlock: 9007199254740992 }, { asOfBlock: [] },
  ])("rejects malformed publication identity %j and retries before rendering snapshot metadata", async (invalid) => {
    let malformed = true;
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const publication = malformed ? { ...context, ...invalid } : context;
      if (new URL(input).pathname === "/api/summary") return response({ context: publication, data });
      return response({ context: publication, data: [], pagination: { totalCount: 0, nextCursor: null } });
    }));
    await act(async () => root.render(<MemoryRouter><WalletProvider><TreasuryPage /></WalletProvider></MemoryRouter>));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Snapshot API không khớp");
    expect(container.querySelector('[aria-label="Thông tin snapshot"]')).toBeNull();
    malformed = false;
    const retry = [...container.querySelectorAll("button")].find(element => element.textContent === "Thử lại")!;
    await act(async () => retry.click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect([...container.querySelectorAll('[aria-label="Thông tin snapshot"] code')].map(element => element.textContent))
      .toEqual([context.asOfBlockHash, context.snapshotRevision]);
    expect(container.textContent).toContain("Chưa có Transfer BUD.");
  });

  it("rejects an already-rounded JSON Transfer amount and recovers the exact fractional value through native reload", async () => {
    let malformed = true;
    const transfer = {
      ...summaryFixture.data.recentActivity[0],
      from: data.treasury.address, to: data.treasury.address, direction: "self",
      amount: "9007199254740993", proposalId: null, requestId: null,
    };
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const item = { ...transfer, amount: malformed ? 9007199254740992 : transfer.amount };
      if (new URL(input).pathname === "/api/summary") return response({ context, data: { ...data, recentActivity: [item] } });
      return response({ context, data: [item], pagination: { totalCount: 1, nextCursor: null } });
    }));
    const freshSnapshot = () => ({ context: { ...context }, signal: new AbortController().signal });
    function Harness() {
      const [snapshot, reload] = useState(freshSnapshot);
      return <MemoryRouter><WalletProvider><TreasurySection context={snapshot.context} snapshotSignal={snapshot.signal}
        onConfirmed={() => reload(freshSnapshot())} onSnapshotError={() => {}} /></WalletProvider></MemoryRouter>;
    }
    await act(async () => root.render(<Harness />));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Transfer API sai cấu trúc.");
    expect(container.querySelector(".treasury-summary")).toBeNull();
    malformed = false;
    const reload = [...container.querySelectorAll("button")].find(element => element.textContent === "Tải dữ liệu mới nhất")!;
    await act(async () => reload.click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    const amount = container.querySelector<HTMLSpanElement>(".treasury-history .token-amount")!;
    await act(async () => amount.focus());
    expect(document.body.querySelector(".token-amount-popover__value")?.textContent).toBe("0,009007199254740993 BUD");
  });
});
