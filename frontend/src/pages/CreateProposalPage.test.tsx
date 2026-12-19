// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeFunctionData, encodeAbiParameters, keccak256, parseAbiParameters, toHex } from "viem";
import type { Address, Hex, TransactionReceipt } from "viem";
import CreateProposalPage from "./CreateProposalPage";
import type { Summary } from "../data/api";
import type * as Api from "../data/api";
import type * as Transactions from "../chain/transactions";
import { proposalIdForActions, treasuryAbi } from "../chain/transactions";
import { deferred } from "../test/deferred";
import { TransactionProvider } from "../chain/useTransaction";
import { CreateProposalDraftProvider, useCreateProposalDraft, type CreateProposalDraft } from "./createProposalDraft";

const state = vi.hoisted(() => ({
  account: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as string | null,
  chainId: 31337,
  deployment: {
    chainId: 31337, deploymentId: "create-proposal-test",
    governor: "0x1111111111111111111111111111111111111111",
    treasury: "0x2222222222222222222222222222222222222222",
    govToken: "0x3333333333333333333333333333333333333333",
    budToken: "0x4444444444444444444444444444444444444444",
    timelock: "0x5555555555555555555555555555555555555555",
    chain: { id: 31337, name: "Local" },
  },
  loadSummary: vi.fn(), eligibility: vi.fn(), preflight: vi.fn(), send: vi.fn(), receipt: vi.fn(),
  readClipboard: vi.fn(), writeClipboard: vi.fn(),
  receiptMismatch: "" as "" | "target" | "emitter" | "proposal",
}));

vi.mock("../chain/config", () => ({ deployment: state.deployment, transactionUrl: () => null }));
vi.mock("../chain/wallet", () => ({
  useWallet: () => ({
    account: state.account, chainId: state.chainId, balance: 400n * 10n ** 18n,
    votingPower: 400n * 10n ** 18n, delegatee: state.account, busy: false,
    disconnecting: false, wallets: [], selectedWalletId: null,
    connect: vi.fn(), discover: vi.fn(), switchNetwork: vi.fn(), refresh: vi.fn(), disconnect: vi.fn(),
  }),
  walletSession: () => ({}),
  publicClient: { readContract: vi.fn() },
  tokenAbi: [],
}));
vi.mock("../data/api", async (original) => ({
  ...await original<typeof Api>(), loadSummary: state.loadSummary,
}));
vi.mock("../chain/transactions", async (original) => ({
  ...await original<typeof Transactions>(),
  readProposalEligibility: state.eligibility,
  assertCanPropose: state.preflight,
  sendGovernor: state.send,
  waitForReceipt: state.receipt,
}));

type Eligibility = { clock: bigint; timepoint: bigint; threshold: bigint; votes: bigint; eligible: boolean };
const account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const otherAccount = "0xcccccccccccccccccccccccccccccccccccccccc";
const recipient = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const hash = `0x${"ab".repeat(32)}` as Hex;
const title = "Khoản chi cộng đồng";
const body = "Hỗ trợ hoạt động cộng đồng và báo cáo kết quả công khai.";
const amount = "10.000000000000000001";
const eligible: Eligibility = { clock: 1000n, timepoint: 999n, threshold: 50n * 10n ** 18n, votes: 400n * 10n ** 18n, eligible: true };

function summary(context: Partial<Summary["context"]> = {}): Summary {
  return {
    context: {
      chainId: "31337", deploymentId: state.deployment.deploymentId, dataKind: "chain",
      asOfBlock: "9000", asOfBlockHash: `0x${"12".repeat(32)}`, snapshotRevision: "revision-1", ...context,
    },
    treasury: { address: state.deployment.treasury, token: { address: state.deployment.budToken }, balance: (100n * 10n ** 18n).toString(), totalIn: "0", totalOut: "0" },
    proposalCounts: { total: 0, byState: {} },
    governance: {
      governor: state.deployment.governor, timelock: state.deployment.timelock,
      govToken: { address: state.deployment.govToken }, proposalThreshold: eligible.threshold.toString(),
      totalSupply: (10000n * 10n ** 18n).toString(), votingDelay: "60", votingPeriod: "300",
      timelockDelay: "120", quorumNumerator: "4", quorumDenominator: "100", clockMode: "mode=timestamp",
    },
    recentActivity: [],
  };
}

function sentPayload() {
  const [targets, values, calldatas, description] = state.send.mock.calls.at(-1)![2] as [Address[], bigint[], Hex[], string];
  return { targets, values, calldatas, description, id: proposalIdForActions(targets, values, calldatas, keccak256(toHex(description))) };
}

// Keep the real receipt decoder and ID calculation: an RPC success status alone must not confirm a proposal.
function confirmedReceipt(): TransactionReceipt {
  const payload = sentPayload();
  const proposalId = BigInt(payload.id) + (state.receiptMismatch === "proposal" ? 1n : 0n);
  const log = {
    address: (state.receiptMismatch === "emitter" ? recipient : state.deployment.governor) as Address,
    topics: [keccak256(toHex("ProposalCreated(uint256,address,address[],uint256[],string[],bytes[],uint256,uint256,string)"))],
    data: encodeAbiParameters(
      parseAbiParameters("uint256,address,address[],uint256[],string[],bytes[],uint256,uint256,string"),
      [proposalId, account as Address, payload.targets, payload.values, [""], payload.calldatas, 1000n, 1300n, payload.description],
    ),
  };
  return {
    status: "success", transactionHash: hash, blockNumber: 9001n,
    to: (state.receiptMismatch === "target" ? recipient : state.deployment.governor) as Address,
    logs: [log],
  } as unknown as TransactionReceipt;
}

let root: Root;
let container: HTMLDivElement;
const text = () => container.textContent ?? "";
function button(label: string): HTMLButtonElement {
  const result = [...container.querySelectorAll<HTMLButtonElement>("button")].find((candidate) =>
    candidate.getAttribute("aria-label")?.toLocaleLowerCase() === label.toLocaleLowerCase() ||
    candidate.getAttribute("aria-label")?.toLocaleLowerCase().startsWith(`${label.toLocaleLowerCase()}: `) ||
    candidate.textContent?.trim() === label);
  if (!result) throw new Error(`Missing button: ${label}`);
  return result;
}
function field(name: "title" | "body" | "recipient" | "amount") {
  const result = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#proposal-${name}`);
  if (!result) throw new Error(`Missing field: ${name}`);
  return result;
}
let observedDraft: CreateProposalDraft;
function DraftObserver() {
  const scope = JSON.stringify([state.account?.toLowerCase(), state.chainId, null, state.deployment.chainId, state.deployment.deploymentId, state.deployment.governor, state.deployment.treasury]);
  const { draft } = useCreateProposalDraft(scope);
  useLayoutEffect(() => { observedDraft = draft; }, [draft]);
  return null;
}
function TestApp() {
  return <MemoryRouter initialEntries={["/proposals/new"]}><TransactionProvider><CreateProposalDraftProvider>
    <DraftObserver />
    <Link to="/proposals">Danh sách thử nghiệm</Link><Link to="/proposals/new">Tạo đề xuất thử nghiệm</Link>
    <Routes><Route path="/proposals/new" element={<CreateProposalPage />} /><Route path="/proposals" element={<h1>Danh sách</h1>} /></Routes>
  </CreateProposalDraftProvider></TransactionProvider></MemoryRouter>;
}
async function render() {
  await act(async () => { root.render(<TestApp />); });
}
async function leaveAndReturn() {
  await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals"]')!.click());
  await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals/new"]')!.click());
}
async function click(label: string) {
  await act(async () => { button(label).click(); });
}
function change(name: Parameters<typeof field>[0], value: string) {
  const input = field(name);
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
async function fill(values: Partial<Record<Parameters<typeof field>[0], string>> = {}) {
  await act(async () => {
    for (const [name, value] of Object.entries({ title, body, recipient, amount, ...values })) {
      change(name as Parameters<typeof field>[0], value);
    }
  });
}
async function enterFromAmount() {
  await act(async () => {
    const enter = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
    field("amount").dispatchEvent(enter);
    // happy-dom does not perform implicit submission; reproduce the browser default when not prevented.
    if (!enter.defaultPrevented) container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}
function requestId() {
  const request = button("Sao chép Request ID").parentElement?.querySelector("code")?.getAttribute("title");
  if (!request || !/^0x[\da-f]{64}$/i.test(request)) throw new Error("Missing full request ID in review");
  return request;
}
function proposalLink() {
  return container.querySelector<HTMLAnchorElement>('.create-submitted a');
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(state, { account, chainId: 31337, receiptMismatch: "" });
  state.loadSummary.mockReset().mockResolvedValue(summary());
  state.eligibility.mockReset().mockResolvedValue(eligible);
  state.preflight.mockReset().mockResolvedValue(undefined);
  state.send.mockReset().mockResolvedValue(hash);
  state.receipt.mockReset().mockImplementation(async () => confirmedReceipt());
  state.readClipboard.mockReset().mockResolvedValue(recipient);
  state.writeClipboard.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", Object.create(navigator, {
    clipboard: { configurable: true, value: { readText: state.readClipboard, writeText: state.writeClipboard } },
  }));
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
});

describe("create proposal preparation and review", () => {
  it("requires a deliberate review and explicit signing click; Enter never sends", async () => {
    await render();
    expect(container.querySelector("h1")?.textContent).toBe("Tạo đề xuất");
    await fill();
    await enterFromAmount();
    expect(state.send).not.toHaveBeenCalled();
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    expect(text()).toContain(title);
    expect(text()).toContain(body);
    expect(text()).toContain(recipient);
    expect(text()).toContain(amount);
    expect(text()).toMatch(/0 ETH/);
    expect(state.send).not.toHaveBeenCalled();
    await enterFromAmount();
    expect(state.send).not.toHaveBeenCalled();
    await click("Chỉnh sửa");
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
    expect(field("title").value).toBe(title);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("counts Unicode code points and preserves raw title/body in the signed payload", async () => {
    const rawTitle = "  💰💰💰  ";
    const rawBody = "  <b>Không phải HTML</b>\n💰💰💰 và khoảng trắng  ";
    await render();
    await fill({ title: "💰".repeat(4), body: rawBody });
    expect(text()).toMatch(/4\s*\/\s*120/);
    expect(button("Tiếp tục: xem lại").disabled).toBe(true);
    await act(async () => { change("title", rawTitle); });
    expect(text()).toMatch(new RegExp(`${Array.from(rawTitle).length}\\s*\\/\\s*120`));
    expect(text()).toMatch(new RegExp(`${Array.from(rawBody).length}\\s*\\/\\s*2[.,]?000`));
    await click("Tiếp tục: xem lại");
    expect(text()).toContain(rawTitle);
    expect(text()).toContain(rawBody);
    expect([...container.querySelectorAll("b")].some((element) => element.textContent === "Không phải HTML")).toBe(false);
    await click("Ký và tạo đề xuất");
    expect(JSON.parse(sentPayload().description)).toEqual({ version: 1, title: rawTitle, body: rawBody });
    const decoded = decodeFunctionData({ abi: treasuryAbi, data: sentPayload().calldatas[0] });
    expect(decoded.functionName).toBe("disburse");
    expect(String(decoded.args?.[1]).toLowerCase()).toBe(recipient);
    expect(decoded.args?.[2]).toBe(10000000000000000001n);
  });

  it("shows field-specific errors after blur and clears them when the raw values become valid", async () => {
    await render();
    expect(field("title").getAttribute("aria-invalid")).not.toBe("true");
    await fill({ title: "💰💰💰💰", body: "Quá ngắn", recipient: state.deployment.treasury, amount: "0" });
    await act(async () => {
      for (const name of ["title", "body", "recipient", "amount"] as const) {
        field(name).dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      }
    });
    for (const name of ["title", "body", "recipient", "amount"] as const) {
      expect(field(name).getAttribute("aria-invalid")).toBe("true");
      const descriptions = (field(name).getAttribute("aria-describedby") ?? "").split(/\s+/);
      expect(descriptions.some((id) => Boolean(document.getElementById(id)?.textContent))).toBe(true);
    }
    expect(text()).toContain("Tiêu đề cần 5–120 ký tự.");
    expect(text()).toContain("Mô tả cần 20–2.000 ký tự.");
    expect(text()).toContain("Địa chỉ nhận không hợp lệ.");
    expect(button("Tiếp tục: xem lại").disabled).toBe(true);
    await fill();
    for (const name of ["title", "body", "recipient", "amount"] as const) {
      expect(field(name).getAttribute("aria-invalid")).not.toBe("true");
    }
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
  });

  it("keeps manual entry available after clipboard denial and copies the full preview address", async () => {
    state.readClipboard.mockRejectedValueOnce(new Error("Permission denied"));
    await render();
    await fill();
    await click("Dán địa chỉ người nhận");
    expect(field("recipient").value).toBe(recipient);
    expect(text()).toMatch(/clipboard|Ctrl\s*\+\s*V/i);
    await click("Sao chép địa chỉ người nhận");
    expect(state.writeClipboard).toHaveBeenLastCalledWith(recipient);
    expect(text()).toMatch(/đã sao chép/i);
    await click("Tiếp tục: xem lại");
    await click("Sao chép Request ID");
    expect(state.writeClipboard).toHaveBeenLastCalledWith(requestId());
    expect(state.send).not.toHaveBeenCalled();
  });

  it("pastes the exact clipboard value through normal validation and invalidates review", async () => {
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    state.readClipboard.mockResolvedValueOnce("not an address");
    await click("Dán địa chỉ người nhận");
    expect(field("recipient").value).toBe("not an address");
    expect(button("Tiếp tục: xem lại").disabled).toBe(true);
    expect(text()).toMatch(/địa chỉ.*không hợp lệ/i);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("refreshes snapshot and eligibility without losing form values or request ID, but requires review again", async () => {
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    const originalRequest = requestId();
    const pending = deferred<Summary>();
    state.loadSummary.mockReturnValueOnce(pending.promise);
    await click("Tải dữ liệu mới nhất");
    expect(field("title").value).toBe(title);
    expect(field("body").value).toBe(body);
    expect(field("recipient").value).toBe(recipient);
    expect(field("amount").value).toBe(amount);
    expect(container.querySelector('button[type="submit"]')?.hasAttribute("disabled") ?? true).toBe(true);
    await act(async () => { pending.resolve(summary({ snapshotRevision: "revision-2" })); });
    expect(text()).toContain("revision-2");
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(originalRequest);
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("retains the last snapshot on refresh failure without permitting stale signing", async () => {
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    const originalRequest = requestId();
    state.loadSummary.mockRejectedValueOnce(new Error("Snapshot API unavailable"));
    await click("Tải dữ liệu mới nhất");
    expect(text()).toContain("revision-1");
    expect(text()).toContain("Snapshot API unavailable");
    expect(field("title").value).toBe(title);
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(originalRequest);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(state.send).not.toHaveBeenCalled();
    await click("Tải dữ liệu mới nhất");
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
  });

  it("warns about the snapshot budget without disabling review or signing", async () => {
    await render();
    await fill({ amount: "101.000000000000000001" });
    expect(text()).toMatch(/vượt.*số dư/i);
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    expect(state.send).not.toHaveBeenCalled();
  });
});

describe("checkpoint eligibility and writable snapshot guards", () => {
  it("does not infer eligibility from current wallet voting power", async () => {
    state.eligibility.mockResolvedValue({ ...eligible, votes: 20n * 10n ** 18n, eligible: false });
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    expect(text()).toMatch(/(?:chưa|không) đủ quyền|chưa đủ voting power/i);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("keeps unresolved eligibility unknown and does not reuse a stale account result", async () => {
    const oldRead = deferred<Eligibility>();
    const newRead = deferred<Eligibility>();
    state.eligibility.mockImplementation((address: string) => address === account ? oldRead.promise : newRead.promise);
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    state.account = otherAccount;
    await render();
    await fill();
    await act(async () => { oldRead.resolve(eligible); });
    // Account changes may also invalidate review, so explicitly review for the new account.
    const review = [...container.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === "Tiếp tục: xem lại");
    if (review) await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    await act(async () => { newRead.resolve({ ...eligible, votes: 0n, eligible: false }); });
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(text()).toMatch(/(?:chưa|không) đủ quyền|chưa đủ voting power/i);
    expect(state.send).not.toHaveBeenCalled();
  });

  it.each([
    { message: "RPC unavailable", expected: /RPC unavailable/i },
    { message: "Governor clock không hợp lệ.", expected: /clock không hợp lệ/i },
  ])("shows an unknown result on $message rather than allowing signing", async ({ message, expected }) => {
    state.eligibility.mockRejectedValue(new Error(message));
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    expect(text()).toMatch(expected);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(state.send).not.toHaveBeenCalled();
  });

  it.each([
    { name: "wrong wallet network", chainId: 1, context: {}, warning: /sai mạng|chuyển.*mạng/i },
    { name: "fixture data", chainId: 31337, context: { dataKind: "fixture" as const }, warning: /mô phỏng|fixture/i },
    { name: "mismatched deployment", chainId: 31337, context: { deploymentId: "other-deployment" }, warning: /deployment.*không khớp|không khớp deployment/i },
    { name: "mismatched chain", chainId: 31337, context: { chainId: "1" }, warning: /deployment.*không khớp|không khớp deployment/i },
    { name: "not-ready snapshot", chainId: 31337, context: { sync: { status: "not_ready", lagSeconds: null } }, warning: /chưa sẵn sàng/i },
  ])("allows preparation but blocks signing with $name", async ({ chainId, context, warning }) => {
    state.chainId = chainId;
    state.loadSummary.mockResolvedValue(summary(context));
    await render();
    await fill();
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
    await click("Tiếp tục: xem lại");
    expect(text()).toMatch(warning);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("reports a final checkpoint preflight failure without sending", async () => {
    state.preflight.mockRejectedValue(new Error("Chưa đủ voting power đã delegate tại checkpoint quá khứ để tạo proposal."));
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    await click("Ký và tạo đề xuất");
    expect(text()).toMatch(/chưa đủ voting power/i);
    expect(state.send).not.toHaveBeenCalled();
    expect(proposalLink()).toBeNull();
  });
});

describe("verified proposal confirmation", () => {
  it("keeps the verified submitted ID stable through refresh and editing, preventing duplicate signing", async () => {
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    const originalRequest = requestId();
    await click("Ký và tạo đề xuất");
    const expectedId = sentPayload().id;
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${expectedId}`);
    expect(text()).toContain("Giao dịch đã được xác nhận.");
    await click("Tải dữ liệu mới nhất");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${expectedId}`);
    expect(text()).toContain(expectedId);
    await act(async () => { change("title", `${title} cập nhật`); });
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${expectedId}`);
    expect(text()).toContain(expectedId);
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(originalRequest);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    await click("Ký và tạo đề xuất");
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it("retains the draft and request ID after receipt timeout and recovers without resending", async () => {
    state.receipt.mockRejectedValueOnce(new Error("RPC timeout"));
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    const originalRequest = requestId();
    await click("Ký và tạo đề xuất");
    expect(text()).toContain("Chưa xác định kết quả giao dịch.");
    expect(text()).not.toContain("Giao dịch đã được xác nhận.");
    expect(field("title").value).toBe(title);
    expect(field("body").value).toBe(body);
    expect(field("recipient").value).toBe(recipient);
    expect(field("amount").value).toBe(amount);
    expect(requestId()).toBe(originalRequest);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    await click("Kiểm tra lại receipt");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it.each(["target", "emitter", "proposal"] as const)("rejects a successful receipt with the wrong %s", async (mismatch) => {
    state.receiptMismatch = mismatch;
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    await click("Ký và tạo đề xuất");
    expect(proposalLink()).toBeNull();
    expect(text()).toMatch(/receipt.*không xác nhận/i);
    expect(text()).not.toContain("Giao dịch đã được xác nhận.");
    expect(state.send).toHaveBeenCalledTimes(1);
  });
});

describe("create intent race protection", () => {
  it("never revives old review or eligibility after account A → B → A", async () => {
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    state.account = otherAccount;
    await render();
    state.account = account;
    const pending = deferred<Eligibility>();
    state.eligibility.mockReturnValueOnce(pending.promise);
    await render();
    expect(button("Tiếp tục: xem lại").disabled).toBe(false);
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    expect(text()).toContain("Đang kiểm tra quyền");
    await act(async () => pending.resolve(eligible));
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("discards a clipboard result after manual recipient entry", async () => {
    const paste = deferred<string>();
    state.readClipboard.mockReturnValueOnce(paste.promise);
    await render();
    await fill();
    await click("Dán địa chỉ người nhận");
    await act(async () => change("recipient", otherAccount));
    await act(async () => paste.resolve(recipient));
    expect(field("recipient").value).toBe(otherAccount);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("blocks duplicate submit and edits while signing; refresh aborts the captured send", async () => {
    const pending = deferred<void>();
    state.preflight.mockReturnValueOnce(pending.promise);
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    await act(async () => { button("Ký và tạo đề xuất").click(); button("Ký và tạo đề xuất").click(); });
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    expect(text()).toContain("Đang chờ ký trong ví");
    expect(state.preflight).toHaveBeenCalledTimes(1);
    await click("Tải dữ liệu mới nhất");
    await act(async () => pending.resolve());
    expect(state.send).not.toHaveBeenCalled();
    expect(field("title").value).toBe(title);
    expect(proposalLink()).toBeNull();
  });

  it("retains raw form after rejected signature and allows deliberate retry", async () => {
    state.send.mockRejectedValueOnce({ code: 4001, message: "User rejected" });
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    await click("Ký và tạo đề xuất");
    expect(text()).toContain("Bạn đã từ chối ký");
    expect(field("title").value).toBe(title);
    expect(field("body").value).toBe(body);
    expect(field("amount").value).toBe(amount);
    expect(proposalLink()).toBeNull();
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    await click("Ký và tạo đề xuất");
    expect(state.send).toHaveBeenCalledTimes(2);
    expect(text()).toContain("Giao dịch đã được xác nhận.");
  });

  it("does not convert block-number voting durations into seconds", async () => {
    const data = summary();
    data.governance.clockMode = "mode=blocknumber&from=default";
    state.loadSummary.mockResolvedValue(data);
    await render();
    const preview = container.querySelector(".create-previewgrid")!;
    expect(preview.textContent).toContain("60 block");
    expect(preview.textContent).toContain("300 block");
    expect(preview.textContent).toContain("2 phút");
  });
});

describe("retained create request reconciliation", () => {
  it.each(["before", "after"])("retains four fields and request identity when wallet rejection arrives %s route navigation", async timing => {
    const signature = deferred<Hex>();
    state.send.mockReturnValueOnce(signature.promise);
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Ký và tạo đề xuất");
    if (timing === "before") await act(async () => signature.reject({ code: 4001 }));
    await leaveAndReturn();
    if (timing === "after") await act(async () => signature.reject({ code: 4001 }));
    expect(text()).toContain("Bạn đã từ chối ký");
    for (const [name, value] of Object.entries({ title, body, recipient, amount })) {
      expect(field(name as Parameters<typeof field>[0]).value).toBe(value);
    }
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(original);
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.receipt).not.toHaveBeenCalled();
  });

  it("reconciles a confirmed receipt into the current route, restores its proposal link and refreshes API without resending", async () => {
    state.receipt.mockImplementationOnce(async () => ({ ...confirmedReceipt(), logs: [] }));
    await render();
    await fill();
    await click("Tiếp tục: xem lại");
    await click("Ký và tạo đề xuất");
    expect(text()).toContain("Chưa xác định kết quả giao dịch.");
    await leaveAndReturn();
    const reads = state.loadSummary.mock.calls.length;
    await click("Kiểm tra lại receipt");
    expect(text()).toContain("Giao dịch đã được xác nhận.");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    expect(state.loadSummary).toHaveBeenCalledTimes(reads + 1);
    await leaveAndReturn();
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    expect(state.send).toHaveBeenCalledTimes(1);
  });
});

describe("create request lifecycle boundaries", () => {
  it("retries a rejected request with the same calldata identity after returning", async () => {
    state.send.mockRejectedValueOnce({ code: 4001 });
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Ký và tạo đề xuất");
    const rejected = sentPayload();
    await leaveAndReturn(); await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(original);
    await click("Ký và tạo đề xuất");
    expect(sentPayload()).toEqual(rejected);
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${rejected.id}`);
    expect(state.send).toHaveBeenCalledTimes(2);
  });

  it.each([
    { name: "title" as const, value: `${title} mới` },
    { name: "body" as const, value: `${body} Nội dung mới.` },
    { name: "recipient" as const, value: otherAccount },
    { name: "amount" as const, value: "11" },
  ])("assigns a new request identity when reviewed $name changes", async ({ name, value }) => {
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Chỉnh sửa");
    await act(async () => change(name, value));
    await click("Tiếp tục: xem lại");
    expect(requestId()).not.toBe(original);
    await click("Ký và tạo đề xuất");
    const decoded = decodeFunctionData({ abi: treasuryAbi, data: sentPayload().calldatas[0] });
    expect(decoded.args?.[0]).not.toBe(original);
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it.each(["account", "network"] as const)("isolates drafts across a %s switch and never restores review authority", async kind => {
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    if (kind === "account") state.account = otherAccount;
    else state.chainId = 1;
    await render();
    for (const name of ["title", "body", "recipient", "amount"] as const) expect(field(name).value).toBe("");
    await fill({ title: `${title} khác` }); await click("Tiếp tục: xem lại");
    expect(requestId()).not.toBe(original);
    state.account = account; state.chainId = 31337;
    await render();
    for (const [name, value] of Object.entries({ title, body, recipient, amount })) expect(field(name as Parameters<typeof field>[0]).value).toBe(value);
    expect(container.querySelector("#create-proposal-submit")).toBeNull();
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(original);
    expect(state.send).not.toHaveBeenCalled();
  });

  it.each(["rejected", "success"])("allows an explicit new draft after %s without reusing identity or stale feedback", async outcome => {
    if (outcome === "rejected") state.send.mockRejectedValueOnce({ code: 4001 });
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Ký và tạo đề xuất"); await click("Tạo đề xuất mới");
    for (const name of ["title", "body", "recipient", "amount"] as const) expect(field(name).value).toBe("");
    expect(proposalLink()).toBeNull();
    expect(container.querySelector(".transaction-status")).toBeNull();
    await fill(); await click("Tiếp tục: xem lại");
    expect(requestId()).not.toBe(original);
    await click("Ký và tạo đề xuất");
    expect(state.send).toHaveBeenCalledTimes(2);
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
  });

  it("keeps pending and unknown outcomes locked through remount, recheck failure and forced duplicate submission", async () => {
    const mined = deferred<TransactionReceipt>();
    state.receipt.mockReturnValueOnce(mined.promise).mockRejectedValueOnce(new Error("RPC unavailable"));
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Ký và tạo đề xuất"); await leaveAndReturn();
    expect(text()).toContain(hash);
    expect(text()).toContain("Đang chờ xác nhận");
    expect(button("Tạo đề xuất mới").disabled).toBe(true);
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    await act(async () => mined.reject(new Error("RPC timeout")));
    await click("Kiểm tra lại receipt");
    expect(text()).toContain("Chưa xác định kết quả giao dịch.");
    expect(button("Tạo đề xuất mới").disabled).toBe(true);
    await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(state.send).toHaveBeenCalledTimes(1);
    await click("Kiểm tra lại receipt");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(original);
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
  });

  it("publishes a verified proposal while its page is absent and displays it on return", async () => {
    const mined = deferred<TransactionReceipt>();
    state.receipt.mockReturnValueOnce(mined.promise);
    await render(); await fill(); await click("Tiếp tục: xem lại"); await click("Ký và tạo đề xuất");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals"]')!.click());
    await act(async () => mined.resolve(confirmedReceipt()));
    const reads = state.loadSummary.mock.calls.length;
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals/new"]')!.click());
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    expect(state.loadSummary).toHaveBeenCalledTimes(reads + 1);
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it("retains confirmed evidence when API refresh fails and recovers API independently of signing", async () => {
    state.receipt.mockRejectedValueOnce(new Error("receipt timeout"));
    await render(); await fill(); await click("Tiếp tục: xem lại"); await click("Ký và tạo đề xuất");
    await leaveAndReturn();
    state.loadSummary.mockRejectedValueOnce(new Error("Snapshot API unavailable"));
    await click("Kiểm tra lại receipt");
    const id = sentPayload().id;
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${id}`);
    expect(text()).toContain("Giao dịch đã được xác nhận.");
    expect(text()).toContain("Snapshot API unavailable");
    await click("Tiếp tục: xem lại");
    expect(button("Ký và tạo đề xuất").disabled).toBe(true);
    await click("Tải dữ liệu mới nhất");
    expect(text()).not.toContain("Snapshot API unavailable");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${id}`);
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it("permits a deliberate retry with the original request after a confirmed revert", async () => {
    state.receipt.mockResolvedValueOnce({ status: "reverted", transactionHash: hash });
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Ký và tạo đề xuất");
    expect(text()).toContain("Giao dịch bị revert.");
    await leaveAndReturn(); await click("Tiếp tục: xem lại");
    expect(requestId()).toBe(original);
    expect(button("Ký và tạo đề xuất").disabled).toBe(false);
    await click("Ký và tạo đề xuất");
    expect(state.send).toHaveBeenCalledTimes(2);
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
  });
});

describe("clipboard lifetime transaction safety", () => {
  it("ignores an old mount's clipboard after remount with an unresolved transaction, preserving the request and read-only recovery", async () => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    state.receipt.mockImplementationOnce(async () => ({ ...confirmedReceipt(), logs: [] }));
    await render();
    await click("Dán địa chỉ người nhận");
    await leaveAndReturn();
    await fill();
    await click("Tiếp tục: xem lại");
    const originalRequest = requestId();
    await click("Ký và tạo đề xuất");
    expect(text()).toContain("Chưa xác định kết quả giao dịch.");
    expect(text()).toContain(hash);
    expect(button("Tạo đề xuất mới").disabled).toBe(true);
    await act(async () => clipboard.resolve(otherAccount));
    for (const [name, value] of Object.entries({ title, body, recipient, amount })) {
      expect(field(name as Parameters<typeof field>[0]).value).toBe(value);
    }
    expect(observedDraft.requestId).toBe(originalRequest);
    expect(text()).toContain(hash);
    expect(text()).toContain("Chưa xác định kết quả giao dịch.");
    expect(button("Tạo đề xuất mới").disabled).toBe(true);
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    await act(async () => container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(state.send).toHaveBeenCalledTimes(1);
    await click("Kiểm tra lại receipt");
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
    expect(observedDraft.requestId).toBe(originalRequest);
    expect(state.send).toHaveBeenCalledTimes(1);
    await click("Tạo đề xuất mới");
    expect(field("recipient").value).toBe("");
    expect(container.querySelector(".transaction-status")).toBeNull();
  });

  it("does not publish a clipboard result after unmount while the page remains absent", async () => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    await render(); await fill();
    await click("Dán địa chỉ người nhận");
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals"]')!.click());
    await act(async () => clipboard.resolve(otherAccount));
    expect(observedDraft.recipient).toBe(recipient);
    await act(async () => container.querySelector<HTMLAnchorElement>('a[href="/proposals/new"]')!.click());
    expect(field("recipient").value).toBe(recipient);
    expect(state.send).not.toHaveBeenCalled();
  });
});

describe("current clipboard ownership", () => {
  it.each(["title", "body", "recipient", "amount"] as const)("invalidates pending paste after a manual %s edit", async name => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    await render(); await fill(); await click("Tiếp tục: xem lại");
    await click("Chỉnh sửa"); await click("Dán địa chỉ người nhận");
    const replacement = name === "amount" ? "3" : name === "recipient" ? otherAccount : `${name === "title" ? title : body} mới`;
    await act(async () => change(name, replacement));
    const current = observedDraft;
    await act(async () => clipboard.resolve("0x7777777777777777777777777777777777777777"));
    expect(observedDraft).toBe(current);
    expect(field(name).value).toBe(replacement);
    expect(field("recipient").value).toBe(name === "recipient" ? otherAccount : recipient);
    expect(state.send).not.toHaveBeenCalled();
  });

  it.each(["account", "network"] as const)("discards a pending clipboard through a %s round trip", async kind => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    await render(); await fill();
    await click("Dán địa chỉ người nhận");
    if (kind === "account") state.account = otherAccount;
    else state.chainId = 1;
    await render();
    await fill({ recipient: otherAccount });
    await act(async () => clipboard.resolve("0x7777777777777777777777777777777777777777"));
    expect(field("recipient").value).toBe(otherAccount);
    state.account = account; state.chainId = 31337;
    await render();
    expect(field("recipient").value).toBe(recipient);
    expect(state.send).not.toHaveBeenCalled();
  });

  it("lets only the newest clipboard request publish when promises finish out of order", async () => {
    const first = deferred<string>(), second = deferred<string>();
    state.readClipboard.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await render(); await fill();
    await click("Dán địa chỉ người nhận"); await click("Dán địa chỉ người nhận");
    await act(async () => second.resolve(otherAccount));
    expect(field("recipient").value).toBe(otherAccount);
    const current = observedDraft;
    await act(async () => first.resolve("0x7777777777777777777777777777777777777777"));
    expect(observedDraft).toBe(current);
    expect(field("recipient").value).toBe(otherAccount);
    expect(text()).toContain("Đã dán.");
  });

  it("ignores late clipboard rejection after unmount without replacing current feedback", async () => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    await render(); await fill();
    await click("Dán địa chỉ người nhận");
    await leaveAndReturn();
    await act(async () => clipboard.reject(new Error("Clipboard denied")));
    expect(field("recipient").value).toBe(recipient);
    expect(text()).not.toContain("Không đọc được clipboard");
    expect(state.send).not.toHaveBeenCalled();
  });

  it("keeps valid clipboard input functional and signs only the reviewed new recipient", async () => {
    const clipboard = deferred<string>();
    state.readClipboard.mockReturnValueOnce(clipboard.promise);
    await render(); await fill(); await click("Tiếp tục: xem lại");
    const original = requestId();
    await click("Chỉnh sửa"); await click("Dán địa chỉ người nhận");
    await act(async () => clipboard.resolve(otherAccount));
    expect(field("recipient").value).toBe(otherAccount);
    expect(text()).toContain("Đã dán.");
    await click("Tiếp tục: xem lại");
    expect(requestId()).not.toBe(original);
    await click("Ký và tạo đề xuất");
    const decoded = decodeFunctionData({ abi: treasuryAbi, data: sentPayload().calldatas[0] });
    expect(String(decoded.args?.[1]).toLowerCase()).toBe(otherAccount);
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(proposalLink()?.getAttribute("href")).toBe(`/proposals/${sentPayload().id}`);
  });
});
