import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import summaryFixture from "../../../fixtures/api/summary.json";
import { loadSummary } from "./api";
import type { FixtureContext } from "./proposals";

const settings = vi.hoisted(() => ({ apiBaseUrl: "http://governance.test" }));
vi.mock("../chain/config", () => ({
  get apiBaseUrl() { return settings.apiBaseUrl; },
  apiScope: { chainId: 31337, deploymentId: "governance-test" },
  configurationError: null, deployment: null,
}));
const context = { ...summaryFixture.context, deploymentId: "governance-test", dataKind: "chain" } as FixtureContext;
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const numericFields = ["proposalThreshold", "totalSupply", "votingDelay", "votingPeriod", "timelockDelay", "quorumNumerator", "quorumDenominator"] as const;

beforeEach(() => { settings.apiBaseUrl = "http://governance.test"; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("required governance summary metadata", () => {
  it("reads every fixture parameter without API or RPC in fixture mode", async () => {
    settings.apiBaseUrl = "";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await loadSummary()).governance).toEqual(summaryFixture.data.governance);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(numericFields)("rejects missing, noncanonical and out-of-range %s", async field => {
    for (const value of [undefined, null, 0, false, {}, "", "01", "-1", "1.5", "1e2", " 1", (1n << 256n).toString()]) {
      vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, [field]: value } } })));
      await expect(loadSummary()).rejects.toThrow("Summary API sai cấu trúc.");
    }
  });

  it.each(["governor", "timelock", "govToken"])("rejects malformed governance address %s without a configured deployment", async field => {
    for (const value of [undefined, null, 42, {}, "bad-address"]) {
      const governance = { ...summaryFixture.data.governance, [field]: field === "govToken" ? { address: value } : value };
      vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance } })));
      await expect(loadSummary()).rejects.toThrow("Summary API sai cấu trúc.");
    }
  });

  it.each([
    { quorumDenominator: "0" }, { quorumNumerator: "101" },
    { clockMode: undefined }, { clockMode: null }, { clockMode: 0 }, { clockMode: "" }, { clockMode: "   " },
  ])("rejects invalid governance metadata %j", async invalid => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, ...invalid } } })));
    await expect(loadSummary()).rejects.toThrow("Summary API sai cấu trúc.");
  });

  it.each(["mode=timestamp", "mode=blocknumber&from=default", "mode=custom"])("preserves clock mode %s for honest presentation", async clockMode => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, clockMode } } })));
    expect((await loadSummary()).governance.clockMode).toBe(clockMode);
  });

  it("accepts uint256 boundaries without number conversion", async () => {
    const maximum = ((1n << 256n) - 1n).toString();
    const governance = Object.assign({}, summaryFixture.data.governance, Object.fromEntries(numericFields.map(field => [field, maximum])));
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance } })));
    expect((await loadSummary()).governance.totalSupply).toBe(maximum);
  });

  it("preserves exact cumulative Treasury totals beyond a single uint256 token balance", async () => {
    const total = ((1n << 256n) * 2n).toString();
    const treasury = { ...summaryFixture.data.treasury, totalIn: total, totalOut: total };
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, treasury } })));
    expect((await loadSummary()).treasury).toEqual(treasury);
  });

  it("preserves pinned scope, hash and revision validation on the summary endpoint alone", async () => {
    const fetch = vi.fn(async (input: string) => {
      expect(new URL(input).pathname).toBe("/api/summary");
      return response({ context, data: summaryFixture.data });
    });
    vi.stubGlobal("fetch", fetch);
    expect((await loadSummary(context)).context).toEqual(context);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.pathname).toBe("/api/summary");
    expect(Object.fromEntries(url.searchParams)).toEqual({ chainId: "31337", deploymentId: "governance-test", asOfBlock: context.asOfBlock, asOfBlockHash: context.asOfBlockHash });
    for (const changed of [{ asOfBlock: "9001" }, { asOfBlockHash: `0x${"ab".repeat(32)}` }, { snapshotRevision: "changed" }, { chainId: "1" }, { deploymentId: "other" }]) {
      vi.stubGlobal("fetch", vi.fn(async () => response({ context: { ...context, ...changed }, data: summaryFixture.data })));
      await expect(loadSummary(context)).rejects.toThrow();
    }
  });

  it("surfaces publication errors and network errors without fixture fallback", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ error: { code: "DATA_NOT_READY", message: "Governance metadata chưa sẵn sàng" } }, 503)));
    await expect(loadSummary()).rejects.toMatchObject({ status: 503, code: "DATA_NOT_READY" });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(loadSummary()).rejects.toThrow("Không kết nối được API");
  });
});
