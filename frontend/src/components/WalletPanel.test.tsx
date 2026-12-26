// @vitest-environment happy-dom
import { act, StrictMode, useLayoutEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeEventTopics, type Address, type Hex } from "viem";
import type * as Viem from "viem";
import type * as Wallet from "../chain/wallet";
import type * as Transactions from "../chain/transactions";
import { tokenAbi } from "../chain/wallet";
import WalletPanel from "./WalletPanel";
import TransactionStatus from "./TransactionStatus";
import { deferred } from "../test/deferred";
import { useTransaction } from "../chain/useTransaction";

const state = vi.hoisted(() => ({
  account: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  connected: true,
  configured: true, chainId: 31337 as number | null,
  busy: false, disconnecting: false,
  balance: 1n as bigint | null, votingPower: 0n as bigint | null,
  delegatee: "0x2222222222222222222222222222222222222222" as string | null,
  wallets: [{ id: "wallet", name: "Test wallet" }],
  selectedWalletId: "wallet",
  connect: vi.fn(), discover: vi.fn(), selectWallet: vi.fn(), switchNetwork: vi.fn(),
  token: "0x1111111111111111111111111111111111111111",
  other: "0x2222222222222222222222222222222222222222",
  hash: `0x${"ab".repeat(32)}`,
  send: vi.fn(), session: vi.fn(), refresh: vi.fn(), waitForReceipt: vi.fn(),
}));
vi.mock("../chain/config", () => ({
  get deployment() { return state.configured ? { chainId: 31337, govToken: state.token, chain: { name: "Local DAO" } } : null; },
  transactionUrl: () => null,
}));
vi.mock("viem", async (original) => ({ ...await original<typeof Viem>(), createPublicClient: () => ({}) }));
vi.mock("../chain/wallet", async (original) => ({
  ...await original<typeof Wallet>(),
  useWallet: () => ({
    account: state.connected ? state.account : null, chainId: state.chainId, wallets: state.wallets,
    selectedWalletId: state.selectedWalletId, selectWallet: state.selectWallet,
    busy: state.busy, balance: state.balance, votingPower: state.votingPower, delegatee: state.delegatee, refresh: state.refresh,
    disconnecting: state.disconnecting, notice: null, error: null,
    connect: state.connect, discover: state.discover, switchNetwork: state.switchNetwork,
  }),
  sendTokenTransaction: state.send, walletSession: state.session,
}));
vi.mock("../chain/transactions", async (original) => ({
  ...await original<typeof Transactions>(), waitForReceipt: state.waitForReceipt,
}));

let root: Root;
let container: HTMLDivElement;
function delegationLog(delegator = state.account, delegatee = state.account, address = state.token) {
  return {
    address, data: "0x" as Hex,
    topics: encodeEventTopics({ abi: tokenAbi, eventName: "DelegateChanged", args: {
      delegator: delegator as Address, fromDelegate: state.other as Address, toDelegate: delegatee as Address,
    } }),
  };
}
const receipt = () => ({ transactionHash: state.hash, status: "success", from: state.account, to: state.token, logs: [delegationLog()] });
function WalletController() {
  const transaction = useTransaction();
  return <MemoryRouter><WalletPanel transaction={transaction} /></MemoryRouter>;
}
let routeNavigate: ReturnType<typeof useNavigate> | undefined;
function RouteOwnedWalletController() {
  const transaction = useTransaction();
  const navigate = useNavigate();
  useLayoutEffect(() => { routeNavigate = navigate; }, [navigate]);
  const [revision, setRevision] = useState(0);
  return <>
    <Routes>
      <Route path="/governance" element={<><WalletPanel transaction={transaction} /><button onClick={() => setRevision(value => value + 1)}>Rerender Governance</button><span>{revision}</span></>} />
      <Route path="/proposals" element={<p>Proposal list</p>} />
    </Routes>
    <TransactionStatus {...transaction} />
  </>;
}
async function renderPanel() {
  await act(async () => { root.render(<WalletController />); });
}
function button(label: string) {
  const found = [...container.querySelectorAll("button")].find((candidate) => candidate.textContent?.trim() === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
async function disconnectAccount() {
  await act(async () => {
    state.connected = false;
    root.render(<WalletController />);
  });
}
async function delegate() {
  await renderPanel();
  await act(async () => { button("Kích hoạt quyền biểu quyết").click(); });
  expect(state.send).toHaveBeenCalledWith(expect.objectContaining({ send: expect.any(Function) }), "delegate", [state.account]);
  expect(state.session).toHaveBeenCalledWith(state.account, expect.any(AbortSignal));
}
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  state.connected = true;
  state.account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  state.configured = true;
  state.chainId = 31337;
  state.busy = false;
  state.disconnecting = false;
  state.balance = 1n;
  state.votingPower = 0n;
  state.delegatee = state.other;
  state.wallets = [{ id: "wallet", name: "Test wallet" }];
  state.selectedWalletId = "wallet";
  state.connect.mockReset().mockResolvedValue(undefined);
  state.discover.mockReset();
  state.selectWallet.mockReset().mockImplementation((id: string) => { state.selectedWalletId = id; });
  state.switchNetwork.mockReset().mockResolvedValue(undefined);
  state.send.mockReset().mockResolvedValue(state.hash);
  state.session.mockReset().mockReturnValue({ send: vi.fn() });
  state.refresh.mockReset().mockResolvedValue(undefined);
  state.waitForReceipt.mockReset().mockResolvedValue(receipt());
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
});

describe("self-delegate receipt verification", () => {
  it("keeps provider-owned delegation refresh valid across repeated Governance remounts", async () => {
    state.waitForReceipt.mockResolvedValueOnce({ ...receipt(), logs: [] });
    await act(async () => root.render(<MemoryRouter initialEntries={["/governance"]}><RouteOwnedWalletController /></MemoryRouter>));
    await act(async () => { button("Kích hoạt quyền biểu quyết").click(); });
    expect(container.textContent).toContain("Receipt thành công; chưa xác minh");
    for (let index = 0; index < 2; index++) {
      await act(async () => { routeNavigate!("/proposals"); });
      await act(async () => { routeNavigate!("/governance"); });
      expect(container.textContent).toContain(state.hash);
    }
    state.refresh.mockClear();
    state.refresh.mockImplementation(async () => {
      state.delegatee = state.account;
      state.votingPower = 1n;
    });
    await act(async () => { button("Kiểm tra lại receipt").click(); });
    await act(async () => { button("Rerender Governance").click(); });
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain("Đã tự ủy quyền cho chính tài khoản này.");
    expect(state.refresh).toHaveBeenCalledTimes(1);
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.session).toHaveBeenCalledTimes(1);
    expect(state.waitForReceipt).toHaveBeenCalledTimes(2);
  });

  it("revokes Governance signing after a deferred token preflight and route unmount", async () => {
    const preflight = deferred<void>();
    let signal: AbortSignal | undefined;
    const providerSend = vi.fn().mockResolvedValue(state.hash);
    const sessionSend = vi.fn(async () => {
      signal?.throwIfAborted();
      return providerSend();
    });
    state.session.mockImplementation((_account: Address, routeSignal?: AbortSignal) => {
      signal = routeSignal;
      return { send: sessionSend };
    });
    state.send.mockImplementation(async (session: { send: () => Promise<string> }) => {
      await preflight.promise;
      return session.send();
    });
    await act(async () => {
      root.render(<StrictMode><MemoryRouter initialEntries={["/governance"]}><RouteOwnedWalletController /></MemoryRouter></StrictMode>);
    });
    await act(async () => { button("Kích hoạt quyền biểu quyết").click(); });
    expect(state.send).toHaveBeenCalledTimes(1);
    await act(async () => { routeNavigate!("/proposals"); });
    expect(container.querySelector(".wallet-panel")).toBeNull();
    expect(container.textContent).toContain("Proposal list");
    expect(signal?.aborted).toBe(true);
    const sendAttempt = state.send.mock.results[0]?.value as Promise<string>;
    await act(async () => { preflight.resolve(); await sendAttempt.catch(() => undefined); });
    expect(state.session).toHaveBeenCalledWith(state.account, expect.any(AbortSignal));
    expect(sessionSend).toHaveBeenCalledTimes(1);
    expect(providerSend).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Đang chờ xác nhận");
  });

  it("keeps the Governance lease through a same-route refresh render", async () => {
    const preflight = deferred<void>();
    let signal: AbortSignal | undefined;
    const providerSend = vi.fn().mockResolvedValue(state.hash);
    state.session.mockImplementation((_account: Address, routeSignal?: AbortSignal) => {
      signal = routeSignal;
      return { send: vi.fn(async () => { routeSignal?.throwIfAborted(); return providerSend(); }) };
    });
    state.send.mockImplementation(async (session: { send: () => Promise<string> }) => {
      await preflight.promise;
      return session.send();
    });
    await act(async () => {
      root.render(<StrictMode><MemoryRouter initialEntries={["/governance"]}><RouteOwnedWalletController /></MemoryRouter></StrictMode>);
    });
    await act(async () => { button("Kích hoạt quyền biểu quyết").click(); });
    const sendAttempt = state.send.mock.results[0]?.value as Promise<string>;
    const originalSignal = signal;
    await act(async () => { button("Rerender Governance").click(); });
    expect(signal).toBe(originalSignal);
    expect(signal?.aborted).toBe(false);
    await act(async () => { preflight.resolve(); await sendAttempt; });
    expect(providerSend).toHaveBeenCalledTimes(1);
  });

  it("keeps the App transaction controller monitoring a send already accepted before route unmount", async () => {
    const signature = deferred<string>();
    const providerSend = vi.fn().mockReturnValue(signature.promise);
    state.session.mockImplementation(() => ({ send: providerSend }));
    state.send.mockImplementation((session: { send: () => Promise<string> }) => session.send());
    await act(async () => {
      root.render(<StrictMode><MemoryRouter initialEntries={["/governance"]}><RouteOwnedWalletController /></MemoryRouter></StrictMode>);
    });
    await act(async () => { button("Kích hoạt quyền biểu quyết").click(); });
    expect(providerSend).toHaveBeenCalledTimes(1);
    await act(async () => { routeNavigate!("/proposals"); });
    expect(container.querySelector(".wallet-panel")).toBeNull();
    expect(container.textContent).toContain("Đang chờ ký");
    await act(async () => { signature.resolve(state.hash); });
    expect(state.waitForReceipt).toHaveBeenCalledWith(state.hash, undefined, expect.any(Function));
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
  });

  it("reports success and refreshes only after a matching GOV delegation event", async () => {
    await delegate();
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it.each(["missing", "emitter", "delegator", "delegatee", "target", "transaction sender", "malformed"] as const)(
    "retains the hash without reporting success for the wrong %s outcome", async (mismatch) => {
      const mined = receipt();
      if (mismatch === "missing") mined.logs = [];
      if (mismatch === "emitter") mined.logs = [delegationLog(state.account, state.account, state.other)];
      if (mismatch === "delegator") mined.logs = [delegationLog(state.other)];
      if (mismatch === "delegatee") mined.logs = [delegationLog(state.account, state.other)];
      if (mismatch === "target") mined.to = state.other;
      if (mismatch === "transaction sender") mined.from = state.other;
      if (mismatch === "malformed") mined.logs[0].topics = ["0x"];
      state.waitForReceipt.mockResolvedValueOnce(mined);
      await delegate();
      expect(container.textContent).not.toContain("Giao dịch đã được xác nhận.");
      expect(container.textContent).toContain("Receipt");
      expect(container.textContent).toContain(state.hash);
    },
  );

  it("keeps a submitted hash and receipt verification after mock application disconnection", async () => {
    const mined = receipt();
    const confirmation = deferred<typeof mined>();
    state.waitForReceipt.mockReturnValueOnce(confirmation.promise);
    await delegate();
    expect(container.textContent).toContain(state.hash);
    expect(container.textContent).toContain("Đang chờ xác nhận");
    await disconnectAccount();
    expect(container.querySelector(".governance-address")).toBeNull();
    expect(container.textContent).toContain(state.hash);
    expect(state.waitForReceipt).toHaveBeenCalledTimes(1);
    await act(async () => { confirmation.resolve(receipt()); });
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
  });

  it.each(["account", "network"] as const)("keeps the original delegation receipt after a pending %s change without resending", async (change) => {
    const mined = receipt();
    const confirmation = deferred<typeof mined>();
    state.waitForReceipt.mockReturnValueOnce(confirmation.promise);
    await delegate();
    if (change === "account") state.account = state.other;
    else state.chainId = 1;
    await renderPanel();
    expect(container.textContent).toContain(state.hash);
    expect(container.textContent).toContain("Đang chờ xác nhận");
    await act(async () => { confirmation.resolve(mined); });
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
    expect(state.send).toHaveBeenCalledTimes(1);
  });

  it("does not claim a pending mock wallet signature was cancelled on disconnect", async () => {
    const signing = deferred<string>();
    state.send.mockReturnValueOnce(signing.promise);
    await delegate();
    await disconnectAccount();
    expect(container.textContent).toContain("vẫn có thể đang chờ ký");
    expect(state.waitForReceipt).not.toHaveBeenCalled();
    await act(async () => { signing.resolve(state.hash); });
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.waitForReceipt).toHaveBeenCalledWith(state.hash, undefined, expect.any(Function));
    expect(container.textContent).toContain("Giao dịch đã được xác nhận.");
    expect(container.textContent).toContain(state.hash);
  });
});

it("reports an actual mock signature rejection after application disconnect without a receipt or false cancellation", async () => {
  const signing = deferred<string>();
  state.send.mockReturnValueOnce(signing.promise);
  await delegate();
  await disconnectAccount();
  await act(async () => { signing.reject({ code: 4001, message: "User rejected" }); });
  expect(container.textContent).toContain("Bạn đã từ chối ký trong ví");
  expect(container.textContent).not.toContain("Giao dịch đã được xác nhận.");
  expect(container.textContent).not.toContain(state.hash);
  expect(state.waitForReceipt).not.toHaveBeenCalled();
  expect(state.send).toHaveBeenCalledTimes(1);
});

describe("governance account states", () => {
  it("shows the disconnected empty state with a real connect action and no unavailable metrics", async () => {
    state.connected = false;
    await renderPanel();
    expect(container.textContent).toContain("Bạn chưa kết nối ví");
    expect(container.textContent).toContain("Test wallet");
    expect(container.querySelector(".governance-metrics")).toBeNull();
    expect(container.textContent).not.toContain("—");
    await act(async () => { button("Kết nối ví").click(); });
    expect(state.connect).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".wallet-disconnect")).toBeNull();
  });

  it("offers discovery from both connect and retry when no provider is available", async () => {
    state.connected = false;
    state.wallets = [];
    await renderPanel();
    expect(container.textContent).toContain("Chưa phát hiện ví");
    expect(container.textContent).toContain("tiện ích ví EVM");
    await act(async () => { button("Kết nối ví").click(); button("Tìm lại ví").click(); });
    expect(state.discover).toHaveBeenCalledTimes(2);
    expect(state.connect).not.toHaveBeenCalled();
    state.wallets = [{ id: "late-wallet", name: "Late EIP-6963 wallet" }];
    state.selectedWalletId = "late-wallet";
    await renderPanel();
    expect(container.textContent).not.toContain("Chưa phát hiện ví");
    await act(async () => { button("Kết nối ví").click(); });
    expect(state.connect).toHaveBeenCalledTimes(1);
  });

  it.each(["busy", "disconnecting"] as const)("disables connection while wallet %s", async (flag) => {
    state.connected = false;
    state[flag] = true;
    await renderPanel();
    expect(button(flag === "busy" ? "Đang chờ ví…" : "Đang kiểm tra quyền ví…").disabled).toBe(true);
    expect(state.connect).not.toHaveBeenCalled();
  });

  it("uses the selected provider name and retains a real EIP-6963 picker", async () => {
    state.wallets = [{ id: "wallet", name: "First provider" }, { id: "second", name: "Rabby announced name" }];
    state.selectedWalletId = "second";
    await renderPanel();
    expect(container.querySelector("h3")?.textContent).toBe("Rabby announced name");
    const select = container.querySelector("select")!;
    expect(select.value).toBe("second");
    await act(async () => {
      select.value = "wallet";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(state.selectWallet).toHaveBeenCalledWith("wallet");
    await renderPanel();
    expect(container.querySelector("h3")?.textContent).toBe("First provider");
    state.busy = true;
    await renderPanel();
    expect(container.querySelector("select")!.disabled).toBe(true);
    state.busy = false;
    state.disconnecting = true;
    await renderPanel();
    expect(container.querySelector("select")!.disabled).toBe(true);
  });

  it("copies the full actual account only after clipboard completion", async () => {
    const clipboard = deferred<void>();
    const writeText = vi.fn().mockReturnValue(clipboard.promise);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await renderPanel();
    const address = container.querySelector(".governance-address")!;
    expect(address.textContent).toContain("0xaaaaaa…aaaaaa");
    expect(address.getAttribute("title")).toBe(state.account);
    expect(address.querySelector(".sr-only")?.textContent).toBe(state.account);
    await act(async () => { container.querySelector<HTMLButtonElement>(`button[aria-label="Sao chép địa chỉ ví: ${state.account}"]`)!.click(); });
    expect(writeText).toHaveBeenCalledWith(state.account);
    expect(container.textContent).not.toContain("Đã sao chép địa chỉ đầy đủ.");
    await act(async () => { clipboard.resolve(); });
    expect(container.textContent).toContain("Đã sao chép địa chỉ đầy đủ.");
  });

  it("reports copy failure without claiming success", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    await renderPanel();
    await act(async () => { container.querySelector<HTMLButtonElement>(`button[aria-label="Sao chép địa chỉ ví: ${state.account}"]`)!.click(); });
    expect(container.textContent).toContain("Không sao chép được");
    expect(container.textContent).not.toContain("Đã sao chép địa chỉ đầy đủ.");
  });

  it("does not show a stale copy result after switching accounts", async () => {
    const clipboard = deferred<void>();
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockReturnValue(clipboard.promise) } });
    await renderPanel();
    await act(async () => { container.querySelector<HTMLButtonElement>(`button[aria-label="Sao chép địa chỉ ví: ${state.account}"]`)!.click(); });
    const originalAccount = state.account;
    try {
      state.account = state.other;
      await renderPanel();
      await act(async () => { clipboard.resolve(); });
      expect(container.textContent).not.toContain("Đã sao chép địa chỉ đầy đủ.");
    } finally {
      state.account = originalAccount;
    }
  });

  it("renders actual exact token amounts and distinguishes current from historical power", async () => {
    state.balance = 0n;
    state.votingPower = 0n;
    await renderPanel();
    expect([...container.querySelectorAll(".governance-metric dt")].map((label) => label.textContent)).toEqual(["Số dư GOV", "Quyền biểu quyết"]);
    expect([...container.querySelectorAll(".token-amount")].map((amount) => amount.textContent)).toEqual(["0 GOV", "0 GOV"]);
    expect(container.textContent).toContain("checkpoint lịch sử");
    expect(container.textContent).toContain("không thay đổi quyền trong quá khứ");
    expect(container.textContent).toContain("Bạn chưa có GOV");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(false);
    state.balance = 900719925474099312345678901234567890n;
    await renderPanel();
    expect(container.querySelectorAll(".token-amount")).toHaveLength(2);
  });

  it("labels missing values unavailable rather than substituting zero and offers refresh", async () => {
    state.balance = null;
    state.votingPower = null;
    state.delegatee = null;
    await renderPanel();
    expect(container.querySelector('[aria-label="Số dư GOV chưa khả dụng"]')?.textContent).toBe("—");
    expect(container.querySelector('[aria-label="Quyền biểu quyết chưa khả dụng"]')?.textContent).toBe("—");
    expect(container.querySelector(".token-amount")).toBeNull();
    expect(container.textContent).toContain("Dữ liệu ủy quyền chưa khả dụng");
    expect(container.textContent).not.toContain("Chưa ủy quyền.");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
    await act(async () => { button("Tải lại dữ liệu").click(); });
    expect(state.refresh).toHaveBeenCalledTimes(1);
    expect(state.send).not.toHaveBeenCalled();
  });

  it.each(["balance", "votingPower"] as const)("does not activate with unavailable %s", async (field) => {
    state[field] = null;
    await renderPanel();
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
    expect(button("Tải lại dữ liệu")).toBeDefined();
  });

  it("recognizes a zero-address delegate as no delegation without guessing from voting power", async () => {
    state.delegatee = "0x0000000000000000000000000000000000000000";
    state.votingPower = 10n ** 18n;
    await renderPanel();
    expect(container.textContent).toContain("Chưa ủy quyền.");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(false);
  });

  it("recognizes self-delegation case-insensitively even with zero voting power", async () => {
    state.delegatee = state.account.toUpperCase();
    state.balance = 0n;
    state.votingPower = 0n;
    await renderPanel();
    expect(container.textContent).toContain("Đã tự ủy quyền cho chính tài khoản này.");
    expect(button("Đã kích hoạt").disabled).toBe(true);
    expect(container.textContent).not.toContain("Chưa ủy quyền.");
    await act(async () => { button("Đã kích hoạt").click(); });
    expect(state.send).not.toHaveBeenCalled();
  });

  it("shows an actual other delegate and allows returning to self-delegation", async () => {
    await renderPanel();
    expect(container.textContent).toContain("Đang ủy quyền cho địa chỉ khác.");
    expect(container.querySelector(`.governance-address[title="${state.other}"]`)).not.toBeNull();
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(false);
  });

  it("keeps an unknown chain ID truthful and recovers through the real network action", async () => {
    state.chainId = 987654;
    await renderPanel();
    expect(container.textContent).toContain("Chain ID: 987654");
    expect(container.querySelector(".governance-accountstatus")?.textContent).not.toContain("Local DAO");
    expect(container.textContent).not.toContain("Sepolia");
    expect(container.textContent).not.toContain("MetaMask");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
    expect(container.querySelectorAll(".token-amount")).toHaveLength(0);
    await act(async () => { button("Chuyển sang Local DAO").click(); });
    expect(state.switchNetwork).toHaveBeenCalledTimes(1);
    state.chainId = 31337;
    await renderPanel();
    expect(container.textContent).toContain("Local DAO · Chain ID: 31337");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(false);
  });

  it("does not invent a network when its ID is unavailable", async () => {
    state.chainId = null;
    await renderPanel();
    expect(container.textContent).toContain("Chain ID: Chưa đọc được");
    expect(container.querySelector(".governance-accountstatus")?.textContent).not.toContain("Local DAO");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
  });

  it("keeps missing-deployment actions disabled and explains how to restore them", async () => {
    state.configured = false;
    await renderPanel();
    expect(container.textContent).toContain("Chưa cấu hình deployment");
    expect(container.textContent).toContain("Chain ID: 31337");
    expect(container.querySelector(".governance-accountstatus")?.textContent).not.toContain("Local DAO");
    expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
    expect([...container.querySelectorAll("button")].some((candidate) => candidate.textContent?.includes("Chuyển sang"))).toBe(false);
  });

  it("blocks activation while wallet data is being refreshed", async () => {
    state.busy = true;
    await renderPanel();
    expect(button("Đang tải dữ liệu…").disabled).toBe(true);
    expect(container.textContent).toContain("Đang cập nhật dữ liệu ủy quyền");
    expect(state.send).not.toHaveBeenCalled();
  });

  it("retains the controller duplicate-submit guard during signing and confirmation", async () => {
    const signing = deferred<string>();
    const mined = receipt();
    const confirmation = deferred<typeof mined>();
    state.send.mockReturnValueOnce(signing.promise);
    state.waitForReceipt.mockReturnValueOnce(confirmation.promise);
    await renderPanel();
    await act(async () => {
      const activate = button("Kích hoạt quyền biểu quyết");
      activate.click();
      activate.click();
    });
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(button("Đang chờ ký…").disabled).toBe(true);
    await act(async () => { signing.resolve(state.hash); });
    expect(button("Đang chờ xác nhận…").disabled).toBe(true);
    expect(container.textContent).toContain(state.hash);
    expect(state.waitForReceipt).toHaveBeenCalledTimes(1);
    await act(async () => { confirmation.resolve(receipt()); });
    expect(state.send).toHaveBeenCalledTimes(1);
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });
});

it("passes all raw GOV digits through the exact amount disclosure and copy action", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  state.balance = 900719925474099312345678901234567890n;
  await renderPanel();
  expect(container.querySelector(".wallet-disconnect")).toBeNull();
  await act(async () => { container.querySelector<HTMLElement>(".token-amount")!.click(); });
  const disclosure = document.body.querySelector('[role="dialog"]')!;
  expect(disclosure.textContent).toContain("Giá trị chính xác");
  await act(async () => { disclosure.querySelector<HTMLButtonElement>(".token-amount-popover__copy")!.click(); });
  expect(writeText).toHaveBeenCalledWith("900719925474099312.34567890123456789");
});

it("disables activation while disconnect permissions are being checked", async () => {
  await renderPanel();
  expect(container.querySelector(".wallet-panel")).not.toBeNull();
  state.disconnecting = true;
  await renderPanel();
  expect(button("Kích hoạt quyền biểu quyết").disabled).toBe(true);
  expect(state.send).not.toHaveBeenCalled();
});
