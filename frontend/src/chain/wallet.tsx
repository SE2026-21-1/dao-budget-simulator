import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPublicClient, createWalletClient, custom, encodeFunctionData, formatUnits, http, isAddress, parseAbi, type Address, type Hash, type Hex } from "viem";
import { deployment } from "./config";
import { discoverWallets, parseWalletChain, revokeWalletAccountPermission, switchWalletNetwork, walletErrorMessage, type InjectedProvider, type WalletDiscovery, type WalletOption } from "./walletProviders";

// A client is bound to the selected wallet session, not whichever provider is active later.
let activeWalletSession: { provider: InjectedProvider; account: Address | null; chainId: number | null } | null = null;

const disconnectPreference = "dao-budget:wallet-disconnected";
const manualPermissionInstructions = "Để thu hồi quyền, mở tiện ích ví → các trang đã kết nối/quyền của trang → ngắt kết nối trang này.";
const pendingSignatureNotice = "Thao tác này không hủy yêu cầu ký đang chờ trong ví.";

function readDisconnectPreference() {
  try {
    return { disconnected: localStorage.getItem(disconnectPreference) === "1", warning: null as string | null };
  } catch {
    return {
      disconnected: true,
      warning: "Không đọc được lựa chọn kết nối do trình duyệt chặn lưu trữ. Ví không tự khôi phục trong phiên này; lựa chọn ngắt kết nối có thể không được giữ sau khi tải lại.",
    };
  }
}

const tokenAbi = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function delegates(address account) view returns (address)",
  "function getVotes(address account) view returns (uint256)",
  "function getPastVotes(address account,uint256 timepoint) view returns (uint256)",
  "function delegate(address delegatee)",
  "function transfer(address to,uint256 value) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event DelegateChanged(address indexed delegator, address indexed fromDelegate, address indexed toDelegate)",
]);

export const publicClient = deployment ? createPublicClient({ chain: deployment.chain, transport: http(deployment.rpcUrl) }) : null;
export { tokenAbi };

export type WalletState = {
  account: Address | null;
  chainId: number | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
  disconnecting: boolean;
  balance: bigint | null;
  delegatee: Address | null;
  votingPower: bigint | null;
  wallets: WalletOption[];
  selectedWalletId: string | null;
  selectWallet: (id: string) => void;
  discover: () => void;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  switchNetwork: () => Promise<void>;
  refresh: () => Promise<void>;
};

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [preference] = useState(readDisconnectPreference);
  const intentionallyDisconnected = useRef(preference.disconnected);
  const storageWarning = useRef(preference.warning);
  const [account, setAccount] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(preference.warning ?? (preference.disconnected ? "Trang đang giữ lựa chọn ngắt kết nối. Bấm Kết nối ví khi bạn muốn dùng lại." : null));
  const [disconnecting, setDisconnecting] = useState(false);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [delegatee, setDelegatee] = useState<Address | null>(null);
  const [votingPower, setVotingPower] = useState<bigint | null>(null);
  const readGeneration = useRef(0);
  const activeSelection = useRef<{ account: Address | null; chainId: number | null }>({ account: null, chainId: null });
  const observedSelection = useRef<{ account: Address | null; chainId: number | null }>({ account: null, chainId: null });
  const accountEvents = useRef(0);
  const chainEvents = useRef(0);
  const sessionGeneration = useRef(0);
  const operation = useRef<object | null>(null);
  const pendingAuthorization = useRef<{ provider: InjectedProvider; promise: Promise<unknown> } | null>(null);
  const revocation = useRef<Promise<void> | null>(null);
  const selectedProvider = useRef<InjectedProvider | undefined>(undefined);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const discovery = useRef<WalletDiscovery | null>(null);
  const selectedWallet = wallets.find((wallet) => wallet.id === selectedId) ?? wallets[0];
  const provider = selectedWallet?.provider;
  const invalidateSession = useCallback(() => { sessionGeneration.current++; activeWalletSession = null; }, []);
  const clearReads = useCallback(() => {
    readGeneration.current++;
    setBalance(null); setDelegatee(null); setVotingPower(null); setError(null);
  }, []);
  const clearSelection = useCallback(() => {
    invalidateSession();
    operation.current = null;
    activeSelection.current = { account: null, chainId: null };
    observedSelection.current = { account: null, chainId: null };
    setAccount(null); setChainId(null); setBusy(false); clearReads();
  }, [clearReads, invalidateSession]);
  const applySelection = useCallback((walletProvider: InjectedProvider, nextAccount: Address | null, nextChain: number | null) => {
    if (intentionallyDisconnected.current || selectedProvider.current !== walletProvider) return;
    if (nextAccount !== activeSelection.current.account || nextChain !== activeSelection.current.chainId) {
      clearReads();
      activeSelection.current = { account: nextAccount, chainId: nextChain };
      activeWalletSession = nextAccount ? { provider: walletProvider, account: nextAccount, chainId: nextChain } : null;
      setAccount(nextAccount); setChainId(nextChain);
    } else if (nextAccount && !activeWalletSession) {
      activeWalletSession = { provider: walletProvider, account: nextAccount, chainId: nextChain };
    }
  }, [clearReads]);

  const persistIntent = (disconnected: boolean) => {
    intentionallyDisconnected.current = disconnected;
    try {
      if (disconnected) localStorage.setItem(disconnectPreference, "1");
      else localStorage.removeItem(disconnectPreference);
      storageWarning.current = null;
    } catch {
      storageWarning.current = disconnected
        ? "Không lưu được lựa chọn ngắt kết nối. Tải lại trang có thể tự khôi phục ví; hãy thu hồi quyền của trang trong tiện ích ví."
        : "Đã kết nối trong phiên này nhưng không xóa được lựa chọn ngắt kết nối đã lưu. Sau khi tải lại, bạn có thể cần bấm Kết nối ví lần nữa.";
    }
  };
  const withStorageWarning = (message: string) => storageWarning.current ? `${message} ${storageWarning.current}` : message;

  useLayoutEffect(() => {
    if (selectedProvider.current !== provider) {
      selectedProvider.current = provider;
      clearSelection();
    }
  }, [provider, clearSelection]);
  useEffect(() => {
    const listener = discoverWallets(setWallets);
    discovery.current = listener;
    return () => { listener.stop(); discovery.current = null; };
  }, []);

  useEffect(() => {
    if (!provider) return;
    let mounted = true;
    let accountEvent = false;
    let chainEvent = false;
    const generation = sessionGeneration.current;
    const currentProvider = () => mounted && selectedProvider.current === provider;
    const accountsChanged = (...args: unknown[]) => {
      if (!currentProvider()) return;
      accountEvent = true;
      accountEvents.current++;
      const next = Array.isArray(args[0]) && typeof args[0][0] === "string" && isAddress(args[0][0]) ? args[0][0] as Address : null;
      observedSelection.current = { ...observedSelection.current, account: next };
      applySelection(provider, next, activeSelection.current.chainId);
    };
    const chainChanged = (...args: unknown[]) => {
      if (!currentProvider()) return;
      chainEvent = true;
      chainEvents.current++;
      const next = parseWalletChain(args[0]);
      observedSelection.current = { ...observedSelection.current, chainId: next };
      applySelection(provider, activeSelection.current.account, next);
    };
    const disconnected = () => {
      if (currentProvider() && !intentionallyDisconnected.current) clearSelection();
    };
    // Discovery and passive events never override an intentional disconnect or prompt.
    if (!intentionallyDisconnected.current) {
      Promise.all([provider.request({ method: "eth_accounts" }), provider.request({ method: "eth_chainId" })])
        .then(([accounts, chain]) => {
          if (currentProvider() && !intentionallyDisconnected.current && generation === sessionGeneration.current) {
            if (!accountEvent) accountsChanged(accounts);
            if (!chainEvent) chainChanged(chain);
          }
        }).catch(() => {});
    }
    provider.on?.("accountsChanged", accountsChanged);
    provider.on?.("chainChanged", chainChanged);
    provider.on?.("disconnect", disconnected);
    return () => {
      mounted = false;
      if (selectedProvider.current === provider) invalidateSession();
      provider.removeListener?.("accountsChanged", accountsChanged);
      provider.removeListener?.("chainChanged", chainChanged);
      provider.removeListener?.("disconnect", disconnected);
    };
  }, [provider, applySelection, clearSelection, invalidateSession]);

  const refresh = useCallback(async () => {
    if (intentionallyDisconnected.current || activeSelection.current.account !== account || activeSelection.current.chainId !== chainId) return;
    clearReads();
    const generation = readGeneration.current;
    if (!account || !deployment || !publicClient || chainId !== deployment.chainId) return;
    try {
      const [nextBalance, nextDelegatee, nextVotes] = await Promise.all([
        publicClient.readContract({ address: deployment.govToken, abi: tokenAbi, functionName: "balanceOf", args: [account] }),
        publicClient.readContract({ address: deployment.govToken, abi: tokenAbi, functionName: "delegates", args: [account] }),
        publicClient.readContract({ address: deployment.govToken, abi: tokenAbi, functionName: "getVotes", args: [account] }),
      ]);
      if (generation === readGeneration.current) {
        setBalance(nextBalance); setDelegatee(nextDelegatee); setVotingPower(nextVotes);
      }
    } catch { if (generation === readGeneration.current) setError("Không đọc được thông tin GOV từ RPC. Thử lại sau."); }
  }, [account, chainId, clearReads]);
  useEffect(() => { void refresh(); }, [refresh]);

  const connect = async () => {
    const walletProvider = selectedProvider.current;
    if (!walletProvider) { setError("Trang chưa nhận được ví. Hãy mở web trong trình duyệt đã cài và bật tiện ích ví EVM, rồi bấm Tìm lại ví."); return; }
    if (revocation.current) {
      setNotice(withStorageWarning("Đang xử lý thu hồi quyền. Chờ hoàn tất rồi bấm Kết nối ví lần nữa."));
      return;
    }
    if (operation.current) return;
    if (pendingAuthorization.current) {
      setNotice(withStorageWarning("Yêu cầu kết nối trước vẫn đang chờ trong ví. Mở tiện ích ví để xác nhận hoặc hủy, rồi bấm Kết nối ví lần nữa."));
      return;
    }
    const currentOperation = {};
    operation.current = currentOperation;
    const generation = ++sessionGeneration.current;
    const accountVersion = accountEvents.current;
    const chainVersion = chainEvents.current;
    const isCurrent = () => operation.current === currentOperation && generation === sessionGeneration.current && selectedProvider.current === walletProvider;
    setBusy(true); setError(null);
    try {
      const authorization = { provider: walletProvider, promise: walletProvider.request({ method: "eth_requestAccounts" }) };
      pendingAuthorization.current = authorization;
      let accounts: unknown;
      try { accounts = await authorization.promise; }
      finally { if (pendingAuthorization.current === authorization) pendingAuthorization.current = null; }
      if (!isCurrent()) return;
      const address = Array.isArray(accounts) ? accounts[0] : null;
      if (typeof address !== "string" || !isAddress(address)) throw new Error("Ví không trả địa chỉ hợp lệ.");
      const nextChain = parseWalletChain(await walletProvider.request({ method: "eth_chainId" }));
      if (!isCurrent()) return;
      const nextAccount = accountVersion === accountEvents.current ? address as Address : observedSelection.current.account;
      const acceptedChain = chainVersion === chainEvents.current ? nextChain : observedSelection.current.chainId;
      if (!nextAccount || !acceptedChain) throw new Error("Ví không trả tài khoản hoặc mã mạng hợp lệ. Hãy kết nối lại.");
      // Only a complete, still-current explicit connect removes the persistent opt-out.
      persistIntent(false);
      applySelection(walletProvider, nextAccount, acceptedChain);
      setNotice(storageWarning.current);
    } catch (cause) {
      if (isCurrent()) setError(walletErrorMessage(cause, "Không kết nối được ví."));
    } finally {
      if (operation.current === currentOperation) {
        operation.current = null;
        setBusy(false);
      }
    }
  };

  const disconnect = (): Promise<void> => {
    // Refs invalidate signing and in-flight work before React can render this change.
    if (revocation.current) return revocation.current;
    persistIntent(true);
    clearSelection();
    const walletProvider = selectedProvider.current;
    const localNotice = `Đã ngắt kết nối trên trang. ${pendingSignatureNotice}`;
    if (!walletProvider?.isMetaMask) {
      setNotice(withStorageWarning(`${localNotice} Ví này chưa có cách thu hồi quyền được hỗ trợ trên trang. ${manualPermissionInstructions}`));
      return Promise.resolve();
    }
    const authorization = pendingAuthorization.current;
    setDisconnecting(true);
    setNotice(withStorageWarning(`${localNotice} Đang kiểm tra thu hồi quyền tài khoản trong MetaMask.`));
    const pending = Promise.resolve().then(async () => {
      // A late approval must settle before revoking, or it could grant permission again.
      if (authorization?.provider === walletProvider) await authorization.promise.catch(() => {});
      try {
        if (!await revokeWalletAccountPermission(walletProvider)) throw new Error("Ví này chưa hỗ trợ thu hồi quyền trên trang.");
        if (intentionallyDisconnected.current && revocation.current === pending) {
          setNotice(withStorageWarning(`${localNotice} Đã xác minh MetaMask không còn cấp quyền tài khoản cho trang này.`));
        }
      } catch (cause) {
        if (intentionallyDisconnected.current && revocation.current === pending) {
          setNotice(withStorageWarning(`${localNotice} Chưa xác minh được việc thu hồi quyền: ${walletErrorMessage(cause, "Không thu hồi được quyền trong ví.")} ${manualPermissionInstructions}`));
        }
      }
    }).finally(() => {
      if (revocation.current === pending) {
        revocation.current = null;
        setDisconnecting(false);
      }
    });
    revocation.current = pending;
    return pending;
  };
  const selectWallet = (id: string) => {
    const next = wallets.find((wallet) => wallet.id === id);
    if (operation.current || !next || selectedProvider.current === next.provider) return;
    selectedProvider.current = next.provider;
    clearSelection();
    setSelectedId(id);
  };
  const discover = () => { setError(null); discovery.current?.scan(); };
  const switchNetwork = async () => {
    const walletProvider = selectedProvider.current;
    if (!walletProvider || !deployment || intentionallyDisconnected.current || operation.current || revocation.current) return;
    const currentOperation = {};
    operation.current = currentOperation;
    const generation = ++sessionGeneration.current;
    const chainVersion = chainEvents.current;
    setBusy(true); setError(null);
    try {
      await switchWalletNetwork(walletProvider, { chainId: deployment.chainId, name: deployment.chain.name, rpcUrl: deployment.rpcUrl });
      if (operation.current !== currentOperation || generation !== sessionGeneration.current) return;
      if (chainVersion === chainEvents.current) applySelection(walletProvider, activeSelection.current.account, deployment.chainId);
    } catch (cause) {
      if (operation.current === currentOperation && generation === sessionGeneration.current) setError(walletErrorMessage(cause, "Không chuyển được mạng. Kiểm tra RPC và xác nhận trong tiện ích ví."));
    } finally {
      if (operation.current === currentOperation) {
        operation.current = null;
        setBusy(false);
      }
    }
  };

  return <WalletContext.Provider value={{ account, chainId, busy, error, notice, disconnecting, balance, delegatee, votingPower, wallets, selectedWalletId: selectedWallet?.id ?? null, selectWallet, discover, connect, disconnect, switchNetwork, refresh }}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("WalletProvider is missing");
  return context;
}

export interface WalletSession {
  send: (to: Address, data: Hex) => Promise<Hash>;
}

export function walletSession(account: Address, snapshotSignal?: AbortSignal): WalletSession {
  const session = activeWalletSession;
  const assertSession = () => {
    snapshotSignal?.throwIfAborted();
    if (!deployment || !session || activeWalletSession !== session ||
        session.account?.toLowerCase() !== account.toLowerCase() || session.chainId !== deployment.chainId) {
      throw new Error("Ví, tài khoản hoặc mạng đã thay đổi. Hãy thử lại từ tài khoản hiện tại.");
    }
  };
  assertSession();
  const client = createWalletClient({
    chain: deployment!.chain,
    transport: custom({
      request: (args) => {
        assertSession();
        return session!.provider.request(args);
      },
    }),
  });
  return { send: (to, data) => {
    assertSession();
    return client.sendTransaction({ account, to, data });
  } };
}

export function formatGOV(value: bigint | null): string {
  return value === null ? "—" : `${formatUnits(value, 18)} GOV`;
}

export async function pastVotingPower(account: Address, snapshot: string): Promise<bigint> {
  if (!deployment || !publicClient) throw new Error("Thiếu cấu hình deployment.");
  return publicClient.readContract({ address: deployment.govToken, abi: tokenAbi, functionName: "getPastVotes", args: [account, BigInt(snapshot)] });
}

export async function sendTokenTransaction(session: WalletSession, functionName: "delegate" | "transfer", args: readonly [Address] | readonly [Address, bigint]): Promise<Hash> {
  if (!deployment || !publicClient) throw new Error("Thiếu cấu hình deployment.");
  const target = functionName === "delegate" ? deployment.govToken : deployment.budToken;
  const code = await publicClient.getBytecode({ address: target });
  if (await publicClient.getChainId() !== deployment.chainId || !code || code === "0x") {
    throw new Error("RPC hoặc token không khớp deployment đã cấu hình.");
  }
  const data = encodeFunctionData({ abi: tokenAbi, functionName, args });
  return session.send(target, data);
}
