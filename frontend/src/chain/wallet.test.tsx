// @vitest-environment happy-dom
import { act, StrictMode, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import type { Address, Hex } from "viem";
import type * as Viem from "viem";
import { WalletProvider, sendTokenTransaction, useWallet, walletSession } from "./wallet";
import type { WalletState } from "./wallet";
import WalletPanel from "../components/WalletPanel";
import TransactionStatus from "../components/TransactionStatus";
import { useTransaction } from "./useTransaction";
import { sendGovernor } from "./transactions";
import type { InjectedProvider } from "./walletProviders";
import { deferred } from "../test/deferred";
import { useProposalFixtures } from "../data/useProposalFixtures";
import type * as Api from "../data/api";

const state = vi.hoisted(() => ({
  deployment: {
    chainId: 31337, deploymentId: "wallet-regression", rpcUrl: "http://127.0.0.1:8545",
    governor: "0x1111111111111111111111111111111111111111",
    treasury: "0x2222222222222222222222222222222222222222",
    govToken: "0x3333333333333333333333333333333333333333",
    budToken: "0x4444444444444444444444444444444444444444",
    timelock: "0x5555555555555555555555555555555555555555",
    chain: { id: 31337, name: "Local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } } },
  },
  rpc: { readContract: vi.fn(), getBytecode: vi.fn(), getChainId: vi.fn(), waitForTransactionReceipt: vi.fn() },
  loadProposals: vi.fn(),
}));
vi.mock("./config", () => ({
  deployment: state.deployment, apiBaseUrl: "http://api.local",
  apiScope: { chainId: 31337, deploymentId: "wallet-regression" }, configurationError: null,
  transactionUrl: () => null,
}));
vi.mock("../data/api", async (original) => ({ ...await original<typeof Api>(), loadProposals: state.loadProposals }));
vi.mock("viem", async (original) => ({ ...await original<typeof Viem>(), createPublicClient: () => state.rpc }));
const accountA = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as Address;
const accountB = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as Address;
const hash = `0x${"ab".repeat(32)}` as Hex;
const disconnectPreference = "dao-budget:wallet-disconnected";
let root: Root;
let wallet: WalletState;
let removeAnnouncements: (() => void) | undefined;
let routeNavigate: ReturnType<typeof useNavigate> | undefined;

interface TestWallet {
  provider: InjectedProvider;
  request: Mock<({ method }: { method: string; params?: unknown }) => Promise<unknown>>;
  emit: (event: string, value: unknown) => void;
}
function injected(accounts: Address[]) {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const request = vi.fn(async ({ method }: { method: string; params?: unknown }): Promise<unknown> => {
    if (method === "eth_accounts" || method === "eth_requestAccounts") return accounts;
    if (method === "eth_chainId") return "0x7a69";
    if (method === "eth_sendTransaction") return hash;
    throw new Error(`Unexpected wallet request: ${method}`);
  });
  const provider = {
    request,
    on: (event: string, listener: (...args: unknown[]) => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
    },
    removeListener: (event: string, listener: (...args: unknown[]) => void) => { listeners.get(event)?.delete(listener); },
  } as unknown as InjectedProvider;
  return { provider, request, emit: (event: string, value: unknown) => { listeners.get(event)?.forEach((listener) => listener(value)); } };
}

async function mount(...providers: TestWallet[]) {
  const announce = () => providers.forEach(({ provider }, index) => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
    detail: { info: { uuid: `wallet-${index}`, name: `Wallet ${index}` }, provider },
  })));
  window.addEventListener("eip6963:requestProvider", announce);
  removeAnnouncements = () => window.removeEventListener("eip6963:requestProvider", announce);
  function Probe() {
    const current = useWallet();
    useLayoutEffect(() => { wallet = current; }, [current]);
    return <span>{current.account}:{current.chainId}</span>;
  }
  await act(async () => { root.render(<WalletProvider><Probe /></WalletProvider>); });
}

async function mountRoutes(path: string, ...providers: TestWallet[]) {
  const announce = () => providers.forEach(({ provider }, index) => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
    detail: { info: { uuid: `wallet-${index}`, name: `Wallet ${index}` }, provider },
  })));
  window.addEventListener("eip6963:requestProvider", announce);
  removeAnnouncements = () => window.removeEventListener("eip6963:requestProvider", announce);
  state.rpc.readContract.mockImplementation(async ({ functionName, args }) => functionName === "delegates"
    ? "0x0000000000000000000000000000000000000000"
    : args?.[0] === accountB ? 2n : 1n);
  await act(async () => {
    root.render(<StrictMode><MemoryRouter initialEntries={[path]}><WalletProvider><RouteWalletHarness /></WalletProvider></MemoryRouter></StrictMode>);
  });
}

function RouteWalletHarness() {
  const transaction = useTransaction();
  const navigate = useNavigate();
  useLayoutEffect(() => { routeNavigate = navigate; }, [navigate]);
  return <>
    <Routes>
      <Route path="/governance" element={<WalletPanel transaction={transaction} />} />
      <Route path="/proposals" element={<p>Proposal list</p>} />
    </Routes>
    <TransactionStatus {...transaction} />
    <button type="button" onClick={() => navigate("/proposals")}>Leave Governance</button>
  </>;
}

async function reload(...providers: TestWallet[]) {
  await act(async () => { root.unmount(); });
  removeAnnouncements?.();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await mount(...providers);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  state.loadProposals.mockReset();
  state.rpc.getBytecode.mockReset().mockResolvedValue("0x6000");
  state.rpc.getChainId.mockReset().mockResolvedValue(31337);
  state.rpc.waitForTransactionReceipt.mockReset();
  state.rpc.readContract.mockReset().mockImplementation(async ({ functionName, args }) => {
    const addresses: Record<string, string> = { treasury: state.deployment.treasury, token: state.deployment.govToken, timelock: state.deployment.timelock, budgetToken: state.deployment.budToken };
    if (functionName in addresses) return addresses[functionName];
    if (functionName === "delegates") return args[0];
    return args[0] === accountB ? 2n : 1n;
  });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  removeAnnouncements?.();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("wallet session lifecycle", () => {
  it("keeps GOV reads after repeated unchanged account and chain events", async () => {
    const provider = injected([accountA]);
    state.rpc.readContract.mockImplementation(async ({ functionName }) => functionName === "delegates" ? accountA : 0n);
    await mount(provider);
    expect(wallet.balance).toBe(0n);
    expect(wallet.votingPower).toBe(0n);
    expect(wallet.delegatee).toBe(accountA);
    await act(async () => { provider.emit("accountsChanged", [accountA]); provider.emit("chainChanged", "0x7a69"); });
    expect(wallet.balance).toBe(0n);
    expect(wallet.votingPower).toBe(0n);
    expect(wallet.delegatee).toBe(accountA);
  });
  it("does not overwrite newer account or chain events with a delayed connect response", async () => {
    const provider = injected([]);
    await mount(provider);
    const accounts = deferred<Address[]>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      if (method === "eth_chainId") return chain.promise;
      throw new Error(`Unexpected request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => { connecting = wallet.connect(); accounts.resolve([accountA]); });
    await act(async () => { provider.emit("accountsChanged", [accountB]); provider.emit("chainChanged", "0x1"); });
    await act(async () => { chain.resolve("0x7a69"); await connecting; });
    expect(wallet.account).toBe(accountB);
    expect(wallet.chainId).toBe(1);
  });

  it("preserves GOV reads loaded by newer events while connect is pending", async () => {
    const provider = injected([]);
    await mount(provider);
    const accounts = deferred<Address[]>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      if (method === "eth_chainId") return chain.promise;
      throw new Error(`Unexpected request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => { connecting = wallet.connect(); accounts.resolve([accountA]); });
    await act(async () => { provider.emit("accountsChanged", [accountB]); provider.emit("chainChanged", "0x7a69"); });
    expect(wallet.balance).toBe(2n);
    expect(wallet.delegatee).toBe(accountB);
    expect(wallet.votingPower).toBe(2n);
    await act(async () => { chain.resolve("0x7a69"); await connecting; });
    expect(wallet.account).toBe(accountB);
    expect(wallet.chainId).toBe(31337);
    expect(wallet.balance).toBe(2n);
    expect(wallet.delegatee).toBe(accountB);
    expect(wallet.votingPower).toBe(2n);
  });

  it("preserves GOV reads loaded by a newer chain event while switching is pending", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { provider.emit("chainChanged", "0x1"); });
    expect(wallet.balance).toBeNull();
    const switched = deferred<Hex>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "wallet_switchEthereumChain") return switched.promise;
      if (method === "eth_chainId") return "0x7a69";
      throw new Error(`Unexpected request: ${method}`);
    });
    let switching: Promise<void>;
    await act(async () => { switching = wallet.switchNetwork(); });
    await act(async () => { provider.emit("chainChanged", "0x7a69"); });
    expect(wallet.balance).toBe(1n);
    expect(wallet.delegatee).toBe(accountA);
    expect(wallet.votingPower).toBe(1n);
    await act(async () => { switched.resolve("0x"); await switching; });
    expect(wallet.chainId).toBe(31337);
    expect(wallet.balance).toBe(1n);
    expect(wallet.delegatee).toBe(accountA);
    expect(wallet.votingPower).toBe(1n);
  });

  it.each(["connect", "switchNetwork"] as const)("preserves zero GOV reads when %s completes without a selection change", async (action) => {
    const provider = injected([accountA]);
    state.rpc.readContract.mockImplementation(async ({ functionName }) => functionName === "delegates" ? accountA : 0n);
    await mount(provider);
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") return [accountA];
      if (method === "wallet_switchEthereumChain") return "0x";
      if (method === "eth_chainId") return "0x7a69";
      throw new Error(`Unexpected request: ${method}`);
    });
    await act(async () => { await wallet[action](); });
    expect(wallet.balance).toBe(0n);
    expect(wallet.delegatee).toBe(accountA);
    expect(wallet.votingPower).toBe(0n);
  });

  it("applies a current connect chain response while retaining a newer account event", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { provider.emit("chainChanged", "0x1"); });
    const chain = deferred<Hex>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") return [accountA];
      if (method === "eth_chainId") return chain.promise;
      throw new Error(`Unexpected request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => { connecting = wallet.connect(); });
    await act(async () => { provider.emit("accountsChanged", [accountB]); });
    await act(async () => { chain.resolve("0x7a69"); await connecting; });
    expect(wallet.account).toBe(accountB);
    expect(wallet.chainId).toBe(31337);
    expect(wallet.balance).toBe(2n);
    expect(wallet.delegatee).toBe(accountB);
    expect(wallet.votingPower).toBe(2n);
  });

  it("never sends through another provider when selection changes during deployment checks", async () => {
    const first = injected([accountA]);
    const second = injected([accountA]);
    await mount(first, second);
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    const pending = sendGovernor(walletSession(accountA), "castVote", [1n, 1]).catch((error: unknown) => error);
    await act(async () => { wallet.selectWallet("wallet-1"); });
    expect(wallet.account).toBe(accountA);
    bytecode.resolve("0x6000");
    expect(await pending).toMatchObject({ message: expect.stringMatching(/đã thay đổi/) });
    expect(first.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
    expect(second.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it("blocks governor signing when its snapshot is invalidated during deployment RPC checks", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const snapshot = new AbortController();
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    const pending = sendGovernor(walletSession(accountA, snapshot.signal), "castVote", [1n, 1]).catch((error: unknown) => error);
    snapshot.abort();
    bytecode.resolve("0x6000");
    expect(await pending).toBeInstanceOf(Error);
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it.each(["deployment RPC", "wallet chain check"] as const)("revokes a route-owned signing lease on unmount during %s", async (stage) => {
    const provider = injected([accountA]);
    await mount(provider);
    state.loadProposals.mockResolvedValue({
      context: { chainId: "31337", deploymentId: "wallet-regression", dataKind: "chain", asOfBlock: "1", asOfBlockHash: hash, snapshotRevision: "1" },
      proposals: [], totalCount: 0, pageSizes: [0],
    });
    let signal: AbortSignal | undefined;
    function SnapshotOwner() {
      const snapshot = useProposalFixtures();
      useLayoutEffect(() => { signal = snapshot.snapshotSignal; }, [snapshot.snapshotSignal]);
      return null;
    }
    await act(async () => { root.render(<WalletProvider><MemoryRouter><SnapshotOwner /></MemoryRouter></WalletProvider>); });
    expect(signal).toBeDefined();
    expect(signal!.aborted).toBe(false);
    const response = deferred<Hex>();
    const chainRequested = deferred<void>();
    if (stage === "deployment RPC") state.rpc.getBytecode.mockReturnValueOnce(response.promise);
    else provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_chainId") { chainRequested.resolve(); return response.promise; }
      if (method === "eth_sendTransaction") return hash;
      throw new Error(`Unexpected wallet request: ${method}`);
    });
    const pending = sendGovernor(walletSession(accountA, signal), "castVote", [1n, 1]).catch((cause: unknown) => cause);
    if (stage === "wallet chain check") await chainRequested.promise;
    await act(async () => { root.render(<WalletProvider><MemoryRouter /></WalletProvider>); });
    expect(signal!.aborted).toBe(true);
    expect(walletSession(accountA)).toBeDefined();
    response.resolve(stage === "deployment RPC" ? "0x6000" : "0x7a69");
    expect(await pending).toBeInstanceOf(Error);
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it("rechecks snapshot validity after an awaited wallet provider check before sending", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const chainRequested = deferred<void>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_chainId") {
        chainRequested.resolve();
        return chain.promise;
      }
      if (method === "eth_accounts") return [accountA];
      if (method === "eth_sendTransaction") return hash;
      throw new Error(`Unexpected wallet request: ${method}`);
    });
    const snapshot = new AbortController();
    const pending = sendGovernor(walletSession(accountA, snapshot.signal), "castVote", [1n, 1]).catch((error: unknown) => error);
    await chainRequested.promise;
    snapshot.abort();
    chain.resolve("0x7a69");
    expect(await pending).toBeInstanceOf(Error);
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it("sends the governor action when its provided snapshot signal remains live", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const snapshot = new AbortController();
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    const pending = sendGovernor(walletSession(accountA, snapshot.signal), "castVote", [1n, 1]);
    bytecode.resolve("0x6000");
    expect(await pending).toBe(hash);
    expect(snapshot.signal.aborted).toBe(false);
    const sends = provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction");
    expect(sends).toHaveLength(1);
    const sent = sends[0][0] as unknown as { params: [{ from: string; to: string; data: string }] };
    expect(sent.params[0]).toMatchObject({ from: accountA, to: state.deployment.governor, data: expect.stringMatching(/^0x[0-9a-f]+$/) });
  });

  it("invalidates token signing immediately on an account event, before React commits", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    const pending = sendTokenTransaction(walletSession(accountA), "delegate", [accountA]).catch((error: unknown) => error);
    await act(async () => { provider.emit("accountsChanged", [accountB]); bytecode.resolve("0x6000"); });
    expect(await pending).toMatchObject({ message: expect.stringMatching(/đã thay đổi/) });
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
    expect(wallet.account).toBe(accountB);
  });

  it("still sends the exact token action after a repeated same-account event", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const bytecode = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(bytecode.promise);
    const pending = sendTokenTransaction(walletSession(accountA), "delegate", [accountA]);
    await act(async () => { provider.emit("accountsChanged", [accountA]); provider.emit("chainChanged", "0x7a69"); bytecode.resolve("0x6000"); });
    expect(await pending).toBe(hash);
    const sent = provider.request.mock.calls.find(([args]) => args.method === "eth_sendTransaction")?.[0] as unknown as { params: [{ from: string; to: string; data: string }] };
    expect(sent.params[0]).toMatchObject({ from: accountA, to: state.deployment.govToken, data: `0x5c19a95c${accountA.slice(2).padStart(64, "0")}` });
  });

  it("does not let an old receipt callback refresh the account replaced in the same event turn", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const oldRefresh = wallet.refresh;
    state.rpc.readContract.mockClear();
    await act(async () => { provider.emit("accountsChanged", [accountB]); await oldRefresh(); });
    expect(state.rpc.readContract.mock.calls.every(([args]) => args.args[0] === accountB)).toBe(true);
    expect(wallet.balance).toBe(2n);
    expect(wallet.delegatee).toBe(accountB);
    expect(wallet.votingPower).toBe(2n);
  });
});

describe("intentional disconnect lifecycle (mock providers, not extension evidence)", () => {
  it("clears the signer synchronously and clears all account, chain and GOV state", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const session = walletSession(accountA);
    const refresh = wallet.refresh;
    provider.request.mockClear();
    state.rpc.readContract.mockClear();
    await act(async () => {
      const pending = wallet.disconnect();
      expect(() => walletSession(accountA)).toThrow(/đã thay đổi/);
      expect(() => session.send(state.deployment.govToken as Address, "0x")).toThrow(/đã thay đổi/);
      await refresh();
      await pending;
    });
    expect(wallet).toMatchObject({ account: null, chainId: null, balance: null, delegatee: null, votingPower: null, busy: false, disconnecting: false });
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    expect(provider.request).not.toHaveBeenCalled();
    expect(state.rpc.readContract).not.toHaveBeenCalled();
    expect(wallet.notice).toContain("không hủy yêu cầu ký");
    expect(wallet.notice).toContain("các trang đã kết nối");
  });

  it("keeps passive events, discovery, focus and provider switches disconnected without prompting", async () => {
    const first = injected([accountA]);
    const second = injected([accountB]);
    await mount(first, second);
    await act(async () => { await wallet.disconnect(); });
    first.request.mockClear();
    second.request.mockClear();
    state.rpc.readContract.mockClear();
    await act(async () => {
      first.emit("accountsChanged", [accountB]);
      first.emit("chainChanged", "0x1");
      first.emit("disconnect", {});
      wallet.discover();
      window.dispatchEvent(new Event("focus"));
      wallet.selectWallet("wallet-1");
      first.emit("accountsChanged", [accountA]);
    });
    await act(async () => { second.emit("accountsChanged", [accountB]); second.emit("chainChanged", "0x7a69"); await wallet.switchNetwork(); });
    expect(wallet).toMatchObject({ account: null, chainId: null, balance: null, selectedWalletId: "wallet-1" });
    expect(first.request).not.toHaveBeenCalled();
    expect(second.request).not.toHaveBeenCalled();
    expect(state.rpc.readContract).not.toHaveBeenCalled();
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
  });

  it("persists the opt-out through a mock reload without passive restoration or permission requests", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { await wallet.disconnect(); });
    provider.request.mockClear();
    await reload(provider);
    expect(wallet).toMatchObject({ account: null, chainId: null, balance: null });
    expect(provider.request).not.toHaveBeenCalled();
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
  });

  it("ignores a restoration response that arrives after disconnect", async () => {
    const provider = injected([]);
    const accounts = deferred<Address[]>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(({ method }) => method === "eth_accounts" ? accounts.promise : chain.promise);
    await mount(provider);
    await act(async () => { await wallet.disconnect(); });
    await act(async () => { accounts.resolve([accountA]); chain.resolve("0x7a69"); });
    expect(wallet).toMatchObject({ account: null, chainId: null, balance: null });
    expect(() => walletSession(accountA)).toThrow(/đã thay đổi/);
  });

  it("discards GOV reads that finish after disconnect", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const read = deferred<bigint>();
    state.rpc.readContract.mockReturnValue(read.promise);
    let refreshing: Promise<void>;
    await act(async () => { refreshing = wallet.refresh(); });
    await act(async () => { await wallet.disconnect(); read.resolve(9n); await refreshing; });
    expect(wallet).toMatchObject({ account: null, chainId: null, balance: null, delegatee: null, votingPower: null });
  });

  it.each(["rejection", "empty accounts", "chain failure", "invalid chain"] as const)("retains the opt-out after reconnect %s, including a mock reload", async (failure) => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { await wallet.disconnect(); });
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") {
        if (failure === "rejection") throw { code: 4001 };
        return failure === "empty accounts" ? [] : [accountA];
      }
      if (method === "eth_chainId") {
        if (failure === "chain failure") throw new Error("chain unavailable");
        return "invalid";
      }
      throw new Error(`Unauthorized request: ${method}`);
    });
    await act(async () => { await wallet.connect(); provider.emit("accountsChanged", [accountB]); provider.emit("chainChanged", "0x7a69"); });
    expect(wallet.account).toBeNull();
    expect(wallet.chainId).toBeNull();
    expect(wallet.error).not.toBeNull();
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    provider.request.mockClear();
    await reload(provider);
    expect(wallet.account).toBeNull();
    expect(provider.request).not.toHaveBeenCalled();
  });

  it("unblocks only a successful explicit reconnect and accepts its newest account and chain events", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { await wallet.disconnect(); });
    const accounts = deferred<Address[]>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      if (method === "eth_chainId") return chain.promise;
      throw new Error(`Unauthorized request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => { connecting = wallet.connect(); accounts.resolve([accountA]); });
    await act(async () => { provider.emit("accountsChanged", [accountB]); provider.emit("chainChanged", "0x7a69"); });
    expect(wallet.account).toBeNull();
    expect(wallet.chainId).toBeNull();
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    await act(async () => { chain.resolve("0x1"); await connecting; });
    expect(wallet).toMatchObject({ account: accountB, chainId: 31337, balance: 2n, notice: null, busy: false });
    expect(localStorage.getItem(disconnectPreference)).toBeNull();
    expect(walletSession(accountB)).toBeDefined();
  });

  it("guards duplicate connect calls and disconnect during a pending account request before React renders", async () => {
    const provider = injected([]);
    await mount(provider);
    const accounts = deferred<Address[]>();
    provider.request.mockImplementation(({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      throw new Error(`Unauthorized request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => {
      connecting = wallet.connect();
      await wallet.connect();
      await wallet.disconnect();
      await wallet.connect();
    });
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_requestAccounts")).toHaveLength(1);
    await act(async () => { accounts.resolve([accountA]); await connecting; });
    expect(wallet).toMatchObject({ account: null, chainId: null, busy: false });
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_chainId")).toHaveLength(1);
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    provider.request.mockImplementation(async ({ method }) => method === "eth_requestAccounts" ? [accountB] : "0x7a69");
    await act(async () => { await wallet.connect(); });
    expect(wallet.account).toBe(accountB);
  });

  it("does not let a stale connect finally clear a newer reconnect operation", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const oldChain = deferred<Hex>();
    const newAccounts = deferred<Address[]>();
    let accountRequests = 0;
    let chainRequests = 0;
    provider.request.mockImplementation(({ method }) => {
      if (method === "eth_requestAccounts") return ++accountRequests === 1 ? Promise.resolve([accountA]) : newAccounts.promise;
      if (method === "eth_chainId") return ++chainRequests === 1 ? oldChain.promise : Promise.resolve("0x7a69");
      throw new Error(`Unauthorized request: ${method}`);
    });
    let oldConnect: Promise<void>;
    let newConnect: Promise<void>;
    await act(async () => { oldConnect = wallet.connect(); });
    await act(async () => { await wallet.disconnect(); newConnect = wallet.connect(); });
    await act(async () => { oldChain.resolve("0x1"); await oldConnect; });
    expect(wallet).toMatchObject({ account: null, chainId: null, busy: true });
    await act(async () => { newAccounts.resolve([accountB]); await newConnect; });
    expect(wallet).toMatchObject({ account: accountB, chainId: 31337, busy: false });
  });

  it("connects only the explicitly selected provider after switching while disconnected", async () => {
    const first = injected([accountA]);
    const second = injected([accountB]);
    await mount(first, second);
    await act(async () => {
      await wallet.disconnect();
      wallet.selectWallet("wallet-1");
      await wallet.connect();
    });
    expect(wallet).toMatchObject({ account: accountB, chainId: 31337, selectedWalletId: "wallet-1" });
    expect(first.request.mock.calls.some(([args]) => args.method === "eth_requestAccounts")).toBe(false);
    expect(second.request.mock.calls.filter(([args]) => args.method === "eth_requestAccounts")).toHaveLength(1);
    expect(localStorage.getItem(disconnectPreference)).toBeNull();
  });

  it("waits for documented MetaMask revocation verification and prevents reconnect races across provider switches", async () => {
    const first = injected([accountA]);
    const second = injected([accountB]);
    first.provider.isMetaMask = true;
    await mount(first, second);
    const revoked = deferred<null>();
    const permissions = deferred<unknown[]>();
    first.request.mockImplementation(({ method }) => {
      if (method === "wallet_revokePermissions") return revoked.promise;
      if (method === "wallet_getPermissions") return permissions.promise;
      throw new Error(`Unauthorized request: ${method}`);
    });
    let disconnecting: Promise<void>;
    await act(async () => { disconnecting = wallet.disconnect(); await wallet.connect(); });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: true });
    expect(wallet.notice).not.toContain("Đã xác minh");
    await act(async () => { revoked.resolve(null); });
    expect(wallet.disconnecting).toBe(true);
    expect(first.request).toHaveBeenCalledWith({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    await act(async () => { wallet.selectWallet("wallet-1"); await wallet.connect(); });
    expect(second.request).not.toHaveBeenCalled();
    await act(async () => { permissions.resolve([]); await disconnecting; });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: false });
    await act(async () => { await wallet.connect(); });
    expect(wallet).toMatchObject({ account: accountB, notice: null });
  });

  it("confirms revocation only after MetaMask returns a permission list without eth_accounts", async () => {
    const provider = injected([accountA]);
    provider.provider.isMetaMask = true;
    await mount(provider);
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "wallet_revokePermissions") return null;
      if (method === "wallet_getPermissions") return [{ parentCapability: "other_permission" }];
      throw new Error(`Unauthorized request: ${method}`);
    });
    await act(async () => { await wallet.disconnect(); });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: false });
    expect(wallet.notice).toContain("Đã xác minh MetaMask không còn cấp quyền tài khoản");
    expect(wallet.notice).toContain("không hủy yêu cầu ký");
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
  });

  it("settles a pending MetaMask account approval before revoking its permission", async () => {
    const provider = injected([]);
    provider.provider.isMetaMask = true;
    await mount(provider);
    const accounts = deferred<Address[]>();
    provider.request.mockClear().mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      if (method === "wallet_revokePermissions") return null;
      if (method === "wallet_getPermissions") return [];
      throw new Error(`Unauthorized request: ${method}`);
    });
    let connecting: Promise<void>;
    let disconnecting: Promise<void>;
    await act(async () => { connecting = wallet.connect(); disconnecting = wallet.disconnect(); await wallet.connect(); });
    expect(provider.request.mock.calls.map(([args]) => args.method)).toEqual(["eth_requestAccounts"]);
    expect(wallet.disconnecting).toBe(true);
    await act(async () => { accounts.resolve([accountA]); await connecting; await disconnecting; });
    expect(provider.request.mock.calls.map(([args]) => args.method)).toEqual(["eth_requestAccounts", "wallet_revokePermissions", "wallet_getPermissions"]);
    expect(wallet).toMatchObject({ account: null, chainId: null, busy: false, disconnecting: false });
    expect(wallet.notice).toContain("Đã xác minh");
  });

  it.each([
    ["user rejection", { code: 4001 }],
    ["unsupported method", { code: -32601 }],
    ["unsupported operation", { code: 4200 }],
    ["provider failure", new Error("provider unavailable")],
  ])("keeps a local disconnect and manual instructions after revocation %s", async (_label, cause) => {
    const provider = injected([accountA]);
    provider.provider.isMetaMask = true;
    await mount(provider);
    provider.request.mockRejectedValue(cause);
    await act(async () => { await wallet.disconnect(); provider.emit("accountsChanged", [accountA]); provider.emit("chainChanged", "0x7a69"); });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: false });
    expect(wallet.notice).toContain("Chưa xác minh");
    expect(wallet.notice).toContain("các trang đã kết nối");
    expect(wallet.notice).not.toContain("Đã xác minh");
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    expect(provider.request.mock.calls.some(([args]) => args.method === "wallet_getPermissions")).toBe(false);
  });

  it.each([
    ["permission remains", [{ parentCapability: "eth_accounts" }]],
    ["malformed response", {}],
    ["malformed entry", [{}]],
  ])("does not claim revocation when verification reports %s", async (_label, permissions) => {
    const provider = injected([accountA]);
    provider.provider.isMetaMask = true;
    await mount(provider);
    provider.request.mockImplementation(async ({ method }) => method === "wallet_revokePermissions" ? null : permissions);
    await act(async () => { await wallet.disconnect(); });
    expect(wallet.account).toBeNull();
    expect(wallet.notice).toContain("Chưa xác minh");
    expect(wallet.notice).toContain("các trang đã kết nối");
    expect(wallet.notice).not.toContain("Đã xác minh");
  });

  it("warns accurately when saving the opt-out is blocked while still disconnecting locally", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const storage = localStorage;
    vi.stubGlobal("localStorage", {
      getItem: storage.getItem.bind(storage),
      setItem: () => { throw new Error("storage blocked"); },
      removeItem: storage.removeItem.bind(storage),
    });
    await act(async () => { await wallet.disconnect(); provider.emit("accountsChanged", [accountB]); });
    expect(wallet).toMatchObject({ account: null, chainId: null });
    expect(wallet.notice).toContain("Không lưu được lựa chọn ngắt kết nối");
    expect(wallet.notice).toContain("Tải lại trang có thể tự khôi phục ví");
    expect(() => walletSession(accountA)).toThrow();
  });

  it("does not restore a wallet when reading storage is blocked and explains the persistence limit", async () => {
    const provider = injected([accountA]);
    const storage = localStorage;
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("storage blocked"); },
      setItem: storage.setItem.bind(storage),
      removeItem: storage.removeItem.bind(storage),
    });
    await mount(provider);
    expect(wallet).toMatchObject({ account: null, chainId: null });
    expect(provider.request).not.toHaveBeenCalled();
    expect(wallet.notice).toContain("Không đọc được");
    expect(wallet.notice).toContain("có thể không được giữ");
  });

  it("warns when a successful reconnect cannot remove the stored opt-out", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    await act(async () => { await wallet.disconnect(); });
    const storage = localStorage;
    vi.stubGlobal("localStorage", {
      getItem: storage.getItem.bind(storage),
      setItem: storage.setItem.bind(storage),
      removeItem: () => { throw new Error("storage blocked"); },
    });
    await act(async () => { await wallet.connect(); });
    expect(wallet.account).toBe(accountA);
    expect(wallet.notice).toContain("không xóa được lựa chọn ngắt kết nối");
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    provider.request.mockClear();
    await reload(provider);
    expect(wallet.account).toBeNull();
    expect(provider.request).not.toHaveBeenCalled();
  });

  it.each(["token", "governor"] as const)("blocks a later %s send after disconnect during deployment checks", async (action) => {
    const provider = injected([accountA]);
    await mount(provider);
    const code = deferred<Hex>();
    state.rpc.getBytecode.mockReturnValueOnce(code.promise);
    const session = walletSession(accountA);
    const pending = (action === "token" ? sendTokenTransaction(session, "delegate", [accountA]) : sendGovernor(session, "castVote", [1n, 1])).catch((cause: unknown) => cause);
    await act(async () => { await wallet.disconnect(); code.resolve("0x6000"); });
    expect(await pending).toMatchObject({ message: expect.stringMatching(/đã thay đổi/) });
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it("blocks a later send after disconnect during an awaited wallet chain check", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const chainRequested = deferred<void>();
    const chain = deferred<Hex>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_chainId") { chainRequested.resolve(); return chain.promise; }
      if (method === "eth_sendTransaction") return hash;
      throw new Error(`Unauthorized request: ${method}`);
    });
    const pending = sendTokenTransaction(walletSession(accountA), "delegate", [accountA]).catch((cause: unknown) => cause);
    await chainRequested.promise;
    await act(async () => { await wallet.disconnect(); chain.resolve("0x7a69"); });
    expect(await pending).toBeInstanceOf(Error);
    expect(provider.request.mock.calls.some(([args]) => args.method === "eth_sendTransaction")).toBe(false);
  });

  it.each(["bytecode", "chain"] as const)("blocks Governance send after route unmount during deferred %s preflight", async (step) => {
    const provider = injected([accountA]);
    await mountRoutes("/governance", provider);
    const preflight = deferred<Hex | number>();
    const requested = deferred<void>();
    if (step === "bytecode") {
      state.rpc.getBytecode.mockImplementationOnce(() => { requested.resolve(); return preflight.promise; });
    } else {
      state.rpc.getChainId.mockImplementationOnce(() => { requested.resolve(); return preflight.promise; });
    }
    await act(async () => { document.querySelector<HTMLButtonElement>(".governance-delegate button")!.click(); });
    await requested.promise;
    await act(async () => { routeNavigate!("/proposals"); });
    expect(document.querySelector(".wallet-panel")).toBeNull();
    expect(document.body.textContent).toContain("Proposal list");
    await act(async () => { preflight.resolve(step === "bytecode" ? "0x6000" : 31337); });
    for (let index = 0; index < 8; index++) await act(async () => { await Promise.resolve(); });
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction")).toHaveLength(0);
  });

  it.each([
    ["accountsChanged", [accountB]],
    ["chainChanged", "0x1"],
  ] as const)("blocks a session send after %s while preflight is deferred", async (event, value) => {
    const provider = injected([accountA]);
    await mount(provider);
    const chainRequested = deferred<void>();
    const chain = deferred<number>();
    state.rpc.getChainId.mockImplementationOnce(() => { chainRequested.resolve(); return chain.promise; });
    const pending = sendTokenTransaction(walletSession(accountA), "delegate", [accountA]).catch((cause: unknown) => cause);
    await chainRequested.promise;
    await act(async () => { provider.emit(event, value); chain.resolve(31337); });
    expect(await pending).toBeInstanceOf(Error);
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction")).toHaveLength(0);
  });

  it("creates a fresh Governance lease after leaving and returning while the old preflight is pending", async () => {
    const provider = injected([accountA]);
    await mountRoutes("/governance", provider);
    const firstCheck = deferred<number>();
    const firstRequested = deferred<void>();
    let checks = 0;
    state.rpc.getChainId.mockImplementation(() => {
      checks++;
      if (checks === 1) { firstRequested.resolve(); return firstCheck.promise; }
      return Promise.resolve(31337);
    });
    state.rpc.waitForTransactionReceipt.mockRejectedValue(new Error("synthetic receipt polling stop"));
    await act(async () => { document.querySelector<HTMLButtonElement>(".governance-delegate button")!.click(); });
    await firstRequested.promise;
    await act(async () => { routeNavigate!("/proposals"); });
    await act(async () => { routeNavigate!("/governance"); });
    expect(document.querySelector(".wallet-panel")).not.toBeNull();
    firstCheck.resolve(31337);
    for (let index = 0; index < 8; index++) await act(async () => { await Promise.resolve(); });
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction")).toHaveLength(0);
    await act(async () => { document.querySelector<HTMLButtonElement>(".governance-delegate button")!.click(); });
    for (let index = 0; index < 8; index++) await act(async () => { await Promise.resolve(); });
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction")).toHaveLength(1);
  });

  it("continues receipt polling after Governance unmount once the provider accepted the send", async () => {
    const provider = injected([accountA]);
    await mountRoutes("/governance", provider);
    const signature = deferred<Hex>();
    const sent = deferred<void>();
    const receipt = deferred<unknown>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_accounts" || method === "eth_requestAccounts") return [accountA];
      if (method === "eth_chainId") return "0x7a69";
      if (method === "eth_sendTransaction") { sent.resolve(); return signature.promise; }
      throw new Error(`Unexpected wallet request: ${method}`);
    });
    state.rpc.waitForTransactionReceipt.mockImplementation(() => receipt.promise);
    await act(async () => { document.querySelector<HTMLButtonElement>(".governance-delegate button")!.click(); });
    await sent.promise;
    await act(async () => { routeNavigate!("/proposals"); });
    signature.resolve(hash);
    for (let index = 0; index < 8; index++) await act(async () => { await Promise.resolve(); });
    expect(state.rpc.waitForTransactionReceipt).toHaveBeenCalledWith(expect.objectContaining({ hash }));
    expect(document.body.textContent).toContain("Đang chờ xác nhận");
    receipt.resolve({ transactionHash: hash, status: "success", to: state.deployment.govToken, from: accountA, logs: [] });
    for (let index = 0; index < 8; index++) await act(async () => { await Promise.resolve(); });
    expect(document.body.textContent).toContain("thiếu DelegateChanged");
  });

  it("preserves the result of an already-dispatched send but refuses later app sends", async () => {
    const provider = injected([accountA]);
    await mount(provider);
    const sent = deferred<void>();
    const result = deferred<Hex>();
    provider.request.mockImplementation(async ({ method }) => {
      if (method === "eth_chainId") return "0x7a69";
      if (method === "eth_sendTransaction") { sent.resolve(); return result.promise; }
      throw new Error(`Unauthorized request: ${method}`);
    });
    const session = walletSession(accountA);
    const pending = sendTokenTransaction(session, "delegate", [accountA]);
    await sent.promise;
    await act(async () => { await wallet.disconnect(); });
    result.resolve(hash);
    expect(await pending).toBe(hash);
    expect(() => session.send(state.deployment.govToken as Address, "0x")).toThrow(/đã thay đổi/);
    expect(provider.request.mock.calls.filter(([args]) => args.method === "eth_sendTransaction")).toHaveLength(1);
  });

  it("deduplicates repeated disconnects while permission revocation is pending", async () => {
    const provider = injected([accountA]);
    provider.provider.isMetaMask = true;
    await mount(provider);
    const revoked = deferred<null>();
    provider.request.mockClear().mockImplementation(async ({ method }) => method === "wallet_revokePermissions" ? revoked.promise : []);
    let first: Promise<void>;
    let second: Promise<void>;
    await act(async () => { first = wallet.disconnect(); second = wallet.disconnect(); });
    expect(first!).toBe(second!);
    expect(provider.request).toHaveBeenCalledTimes(1);
    await act(async () => { revoked.resolve(null); await first; });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: false });
    expect(wallet.notice).toContain("Đã xác minh");
  });

  it("does not overlap an old provider's pending authorization with a new provider's connect", async () => {
    const first = injected([]);
    const second = injected([accountB]);
    await mount(first, second);
    const accounts = deferred<Address[]>();
    first.request.mockClear().mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      throw new Error(`Unauthorized request: ${method}`);
    });
    let connecting: Promise<void>;
    await act(async () => {
      connecting = wallet.connect();
      await wallet.disconnect();
      wallet.selectWallet("wallet-1");
      await wallet.connect();
    });
    expect(second.request).not.toHaveBeenCalled();
    await act(async () => { accounts.resolve([accountA]); await connecting; });
    expect(wallet).toMatchObject({ account: null, chainId: null, selectedWalletId: "wallet-1", busy: false });
    expect(first.request.mock.calls.map(([args]) => args.method)).toEqual(["eth_requestAccounts"]);
    await act(async () => { await wallet.connect(); });
    expect(wallet.account).toBe(accountB);
    expect(localStorage.getItem(disconnectPreference)).toBeNull();
  });

  it.each([false, true])("observes pending connection rejection after disconnect with MetaMask=%s", async (isMetaMask) => {
    const provider = injected([]);
    provider.provider.isMetaMask = isMetaMask;
    await mount(provider);
    const accounts = deferred<Address[]>();
    provider.request.mockClear().mockImplementation(async ({ method }) => {
      if (method === "eth_requestAccounts") return accounts.promise;
      if (method === "wallet_revokePermissions") return null;
      if (method === "wallet_getPermissions") return [];
      throw new Error(`Unauthorized request: ${method}`);
    });
    let connecting: Promise<void>;
    let disconnecting: Promise<void>;
    await act(async () => {
      connecting = wallet.connect();
      disconnecting = wallet.disconnect();
      provider.emit("accountsChanged", [accountA]);
      provider.emit("chainChanged", "0x7a69");
    });
    await act(async () => { accounts.reject({ code: 4001 }); await connecting; await disconnecting; });
    expect(wallet).toMatchObject({ account: null, chainId: null, busy: false, disconnecting: false, error: null });
    expect(localStorage.getItem(disconnectPreference)).toBe("1");
    expect(provider.request.mock.calls.map(([args]) => args.method)).toEqual(isMetaMask
      ? ["eth_requestAccounts", "wallet_revokePermissions", "wallet_getPermissions"]
      : ["eth_requestAccounts"]);
    provider.request.mockClear();
    await reload(provider);
    expect(wallet.account).toBeNull();
    expect(provider.request).not.toHaveBeenCalled();
  });

  it("settles revocation feedback accurately even when another provider is selected", async () => {
    const first = injected([accountA]);
    const second = injected([accountB]);
    first.provider.isMetaMask = true;
    await mount(first, second);
    const revoked = deferred<null>();
    first.request.mockImplementation(async ({ method }) => {
      if (method === "wallet_revokePermissions") return revoked.promise;
      throw new Error(`Unauthorized request: ${method}`);
    });
    let disconnecting: Promise<void>;
    await act(async () => { disconnecting = wallet.disconnect(); wallet.selectWallet("wallet-1"); await wallet.connect(); });
    expect(wallet.notice).toContain("Đang xử lý");
    await act(async () => { revoked.reject({ code: 4001 }); await disconnecting; });
    expect(wallet).toMatchObject({ account: null, chainId: null, disconnecting: false, selectedWalletId: "wallet-1" });
    expect(wallet.notice).toContain("Chưa xác minh");
    expect(wallet.notice).not.toContain("Đang xử lý");
    expect(wallet.notice).toContain("các trang đã kết nối");
    expect(second.request).not.toHaveBeenCalled();
  });
});
