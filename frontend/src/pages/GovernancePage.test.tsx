// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import summaryFixture from "../../../fixtures/api/summary.json";
import { WalletProvider } from "../chain/wallet";
import type { TransactionController } from "../chain/useTransaction";
import type { Summary } from "../data/api";
import { deferred } from "../test/deferred";
import GovernancePage from "./GovernancePage";

const settings = vi.hoisted(() => ({ apiBaseUrl: "", verified: false, explorerUrl: "https://explorer.dao.test" }));
vi.mock("../chain/config", () => ({
  get apiBaseUrl() { return settings.apiBaseUrl; },
  apiScope: { chainId: 31337, deploymentId: "governance-test" },
  configurationError: null,
  get explorerUrl() { return settings.explorerUrl; },
  get deployment() { return settings.verified ? {
    chainId: 31337, deploymentId: "governance-test", rpcUrl: "http://rpc.dao.test",
    governor: "0x3333333333333333333333333333333333333333", timelock: "0x4444444444444444444444444444444444444444",
    govToken: "0x5555555555555555555555555555555555555555", treasury: "0x1111111111111111111111111111111111111111",
    budToken: "0x6666666666666666666666666666666666666666", chain: { id: 31337, name: "Local DAO" },
  } : null; },
  transactionUrl: () => null,
}));
const transaction: TransactionController = { phase: "idle", hash: null, error: null, busy: false, run: vi.fn(async () => null), recheck: vi.fn(async () => null) };
const fixtureSummary: Summary = { context: summaryFixture.context, ...summaryFixture.data };
const context = { ...fixtureSummary.context, dataKind: "chain", deploymentId: "governance-test" };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
let root: Root;
let container: HTMLDivElement;
let clipboardDescriptor: PropertyDescriptor | undefined;
const writeText = vi.fn<Clipboard["writeText"]>();
const render = async () => { await act(async () => root.render(<MemoryRouter><WalletProvider><GovernancePage transaction={transaction} /></WalletProvider></MemoryRouter>)); };
const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent === label)!;
const copyButtons = () => [...container.querySelectorAll<HTMLButtonElement>(".governance-contract button")];
const parameters = () => container.querySelector('[aria-labelledby="governance-parameters-heading"]')!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  settings.apiBaseUrl = "";
  settings.verified = false;
  settings.explorerUrl = "https://explorer.dao.test";
  writeText.mockReset().mockResolvedValue(undefined);
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
});

describe("read-only DAO governance", () => {
  it("renders the four prototype sections and all six fixture parameters while disconnected without network reads", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await render();
    expect(container.querySelector("h1")?.textContent).toBe("Quản trị DAO");
    expect(container.textContent).toContain("Quản lý quyền biểu quyết và theo dõi các quy tắc quản trị của DAO.");
    expect([...container.querySelectorAll(".governance > section > .governance-cardhead h2")].map(element => element.textContent)).toEqual(["Tài khoản quản trị", "Thông số quản trị DAO", "Quy trình quản trị", "Smart Contracts"]);
    expect(container.querySelector("#wallet-panel")?.getAttribute("tabindex")).toBe("-1");
    expect(container.querySelector("#wallet-panel")?.textContent).toContain("Bạn chưa kết nối ví");
    const rules = [...container.querySelectorAll(".governance-rule")];
    expect(rules).toHaveLength(6);
    expect(rules[0].textContent).toContain("1.000 GOV");
    expect(rules[1].textContent).toContain("50 GOV");
    expect(rules[2].textContent).toContain("20%");
    expect(rules[3].textContent).toContain("1 phút");
    expect(rules[3].querySelector("strong")?.getAttribute("aria-label")).toBe("60 giây");
    expect(rules[4].textContent).toContain("5 phút");
    expect(rules[5].textContent).toContain("2 phút");
    expect([...container.querySelectorAll(".governance-step > span:last-child")].map(element => element.textContent)).toEqual(["Đề xuất", "Bỏ phiếu", "Thông qua", "Timelock", "Thực thi"]);
    const process = container.querySelector(".governance-ruletext")?.textContent;
    expect(process).toContain("For + Abstain");
    expect(process).toContain("For > Against");
    expect(process).toContain("Ready");
    expect(container.querySelectorAll(".governance-contract")).toHaveLength(3);
    expect(container.querySelectorAll(".governance-contract a")).toHaveLength(0);
    expect(container.textContent).toContain("Địa chỉ mô phỏng");
    const codes = [...container.querySelectorAll(".governance-source code")].map(element => element.textContent);
    expect(codes).toEqual([context.asOfBlock, context.snapshotRevision, context.asOfBlockHash, context.chainId, fixtureSummary.context.deploymentId, "mode=timestamp"]);
    expect(container.querySelector(".governance-source")?.textContent).toContain("Dữ liệu mô phỏng");
    expect(container.textContent).not.toMatch(/Sepolia|400 GOV/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the wallet and process visible during API loading and errors, then retries only summary", async () => {
    settings.apiBaseUrl = "http://governance.test";
    const pending = deferred<Response>();
    const fetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockReturnValueOnce(pending.promise)
      .mockImplementation(async () => response({ context, data: summaryFixture.data }));
    vi.stubGlobal("fetch", fetch);
    await render();
    expect(parameters().getAttribute("aria-busy")).toBe("true");
    expect(container.textContent).toContain("Đang tải thông số quản trị");
    expect(container.querySelector("#wallet-panel")?.textContent).toContain("Bạn chưa kết nối ví");
    expect(container.querySelectorAll(".governance-step")).toHaveLength(5);
    await act(async () => pending.resolve(response({ error: { code: "DATA_NOT_READY", message: "Metadata chưa sẵn sàng" } }, 503)));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Metadata chưa sẵn sàng");
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(0);
    expect(container.querySelectorAll(".governance-contract")).toHaveLength(0);
    expect(container.querySelector("#wallet-panel")).not.toBeNull();
    await act(async () => button("Thử lại").click());
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(6);
    expect(container.querySelector(".governance-source")?.textContent).toContain("API");
    expect(container.querySelectorAll(".governance-contract a")).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [input] of fetch.mock.calls) {
      const url = new URL(input);
      expect(url.pathname).toBe("/api/summary");
      expect(Object.fromEntries(url.searchParams)).toEqual({ chainId: "31337", deploymentId: "governance-test" });
    }
  });

  it.each([
    { totalSupply: undefined }, { quorumDenominator: "0" }, { quorumNumerator: "101" }, { governor: "not-an-address" },
  ])("does not render malformed metadata %j as bogus zero and recovers through retry", async invalid => {
    settings.apiBaseUrl = "http://governance.test";
    const fetch = vi.fn().mockResolvedValueOnce(response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, ...invalid } } }))
      .mockResolvedValueOnce(response({ context, data: summaryFixture.data }));
    vi.stubGlobal("fetch", fetch);
    await render();
    expect(container.textContent).toContain("Summary API sai cấu trúc.");
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(0);
    await act(async () => button("Thử lại").click());
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(6);
  });

  it.each([
    ["mode=blocknumber&from=default", "60 block", "300 block"],
    ["mode=custom", "60 đơn vị clock (chưa hỗ trợ)", "300 đơn vị clock (chưa hỗ trợ)"],
  ])("never calls voting units seconds for %s but always keeps timelock in seconds", async (clockMode, delay, period) => {
    settings.apiBaseUrl = "http://governance.test";
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, clockMode } } })));
    await render();
    const rules = [...container.querySelectorAll(".governance-rule")];
    expect(rules[3].querySelector("strong")?.textContent).toBe(delay);
    expect(rules[4].querySelector("strong")?.textContent).toBe(period);
    expect(rules[3].textContent).not.toContain("giây");
    expect(rules[4].textContent).not.toContain("giây");
    expect(rules[5].textContent).toContain("Timelock delay · 120 giây");
    if (clockMode === "mode=custom") expect(container.textContent).toContain("Không quy đổi thời gian bỏ phiếu sang giây.");
  });

  it.each([
    ["1", "8", "12,5%"], ["1", "3", "1/3 × 100% (tỷ lệ chính xác)"],
    ["9007199254740993", "10000000000000000", "90,07199254740993%"],
  ])("displays quorum %s/%s exactly, never as a rounded percentage", async (quorumNumerator, quorumDenominator, expected) => {
    settings.apiBaseUrl = "http://governance.test";
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, quorumNumerator, quorumDenominator } } })));
    await render();
    expect(container.querySelectorAll(".governance-rule strong")[2].textContent).toBe(expected);
  });

  it("replaces the entire pinned summary, contracts and provenance together on explicit refresh", async () => {
    settings.apiBaseUrl = "http://governance.test";
    const pending = deferred<Response>();
    const nextContext = { ...context, asOfBlock: "9005", asOfBlockHash: `0x${"ab".repeat(32)}`, snapshotRevision: "new-revision" };
    const fetch = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(response({ context, data: summaryFixture.data })).mockReturnValueOnce(pending.promise);
    vi.stubGlobal("fetch", fetch);
    await render();
    await act(async () => button("Tải dữ liệu mới nhất").click());
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(0);
    expect(container.querySelectorAll(".governance-contract")).toHaveLength(0);
    expect(container.querySelector(".governance-source")).toBeNull();
    expect(container.querySelector("#wallet-panel")).not.toBeNull();
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await act(async () => pending.resolve(response({ context: nextContext, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, totalSupply: "2000000000000000000000", governor: "0x7777777777777777777777777777777777777777" } } })));
    expect(container.querySelector(".governance-rule")?.textContent).toContain("2.000 GOV");
    expect(container.querySelector(".governance-source")?.textContent).toContain("new-revision");
    expect([...container.querySelectorAll(".governance-source code")].map(element => element.textContent)).toContain(nextContext.asOfBlockHash);
    expect(container.querySelectorAll(".governance-contract code")[1].textContent).toContain("0x7777777777777777777777777777777777777777");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(new URL(fetch.mock.calls[1][0]).searchParams.has("asOfBlock")).toBe(false);
  });

  it("links contracts only when API context and configured deployment match with an explorer", async () => {
    settings.apiBaseUrl = "http://governance.test";
    settings.verified = true;
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: summaryFixture.data })));
    await render();
    const links = [...container.querySelectorAll<HTMLAnchorElement>(".governance-contract a")];
    expect(links.map(element => element.href)).toEqual([summaryFixture.data.governance.govToken.address, summaryFixture.data.governance.governor, summaryFixture.data.governance.timelock].map(address => `https://explorer.dao.test/address/${address}`));
    expect(links.every(element => element.target === "_blank" && element.rel.includes("noreferrer"))).toBe(true);
    expect(links.every(element => element.getAttribute("aria-label")?.includes(element.title))).toBe(true);
    settings.explorerUrl = "";
    await act(async () => button("Tải dữ liệu mới nhất").click());
    expect(container.querySelectorAll(".governance-contract a")).toHaveLength(0);
  });

  it("does not create explorer links for synthetic data even with a configured deployment", async () => {
    settings.verified = true;
    await render();
    expect(container.querySelectorAll(".governance-contract a")).toHaveLength(0);
    expect(container.textContent).toContain("Địa chỉ mô phỏng");
  });

  it("rejects API contracts that do not match the configured deployment instead of linking them", async () => {
    settings.apiBaseUrl = "http://governance.test";
    settings.verified = true;
    vi.stubGlobal("fetch", vi.fn(async () => response({ context, data: { ...summaryFixture.data, governance: { ...summaryFixture.data.governance, governor: "0x7777777777777777777777777777777777777777" } } })));
    await render();
    expect(container.textContent).toContain("Địa chỉ contract trong API không khớp deployment đã cấu hình.");
    expect(container.querySelectorAll(".governance-contract a")).toHaveLength(0);
    expect(container.querySelectorAll(".governance-rule")).toHaveLength(0);
    expect(container.querySelector("#wallet-panel")).not.toBeNull();
  });

  it("waits for full-address copy success and reports rejection without claiming success", async () => {
    await render();
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await act(async () => copyButtons()[0].click());
    expect(writeText).toHaveBeenCalledWith(summaryFixture.data.governance.govToken.address);
    expect(container.querySelector(".governance-contract")?.textContent).not.toContain("Đã sao chép");
    await act(async () => pending.resolve());
    expect(container.querySelector(".governance-contract")?.textContent).toContain("Đã sao chép địa chỉ đầy đủ.");
    writeText.mockRejectedValueOnce(new Error("denied"));
    await act(async () => copyButtons()[1].click());
    expect(writeText).toHaveBeenLastCalledWith(summaryFixture.data.governance.governor);
    expect(container.querySelectorAll(".governance-contract")[1].textContent).toContain("Không sao chép được");
    expect(container.querySelectorAll(".governance-contract")[1].textContent).not.toContain("Đã sao chép");
    await act(async () => copyButtons()[2].click());
    expect(writeText).toHaveBeenLastCalledWith(summaryFixture.data.governance.timelock);
  });

  it("ignores an old pending contract copy after summary refresh", async () => {
    await render();
    const pending = deferred<void>();
    writeText.mockReturnValueOnce(pending.promise);
    await act(async () => copyButtons()[0].click());
    await act(async () => button("Tải dữ liệu mới nhất").click());
    await act(async () => pending.resolve());
    expect(container.querySelector(".governance-contract")?.textContent).not.toContain("Đã sao chép");
  });
});
