import { createContext, createElement, useCallback, useContext, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Hash, TransactionReceipt } from "viem";
import { isWalletRejection, ReceiptRevertedError, TransactionReplacedError, transactionErrorMessage, waitForReceipt, type TransactionPhase } from "./transactions";

export interface TransactionController {
  phase: TransactionPhase;
  hash: Hash | null;
  error: string | null;
  busy: boolean;
  recheck: () => Promise<TransactionReceipt | null>;
  run: (
    send: () => Promise<Hash>,
    afterReceipt?: (receipt: TransactionReceipt) => Promise<void> | void,
    verifyReceipt?: (receipt: TransactionReceipt) => Promise<void> | void,
  ) => Promise<TransactionReceipt | null>;
}

interface TransactionView {
  scope: string;
  onReceipt: (receipt: TransactionReceipt) => Promise<void> | void;
}

type Snapshot = Pick<TransactionController, "phase" | "hash" | "error">;
interface TransactionStore {
  getSnapshot: () => Snapshot;
  subscribe: (listener: () => void) => () => void;
  run: (
    send: () => Promise<Hash>,
    afterReceipt?: (receipt: TransactionReceipt) => Promise<void> | void,
    verifyReceipt?: (receipt: TransactionReceipt) => Promise<void> | void,
    scope?: string,
  ) => Promise<TransactionReceipt | null>;
  recheck: TransactionController["recheck"];
  subscribeReceipt: (view: TransactionView) => () => void;
}

// App-lifetime receipt tracking only: never store send, a wallet session, or
// signing permission. Reload/closing the tab deliberately clears this registry.
function createTransactionStore(): TransactionStore {
  let snapshot: Snapshot = { phase: "idle", hash: null, error: null };
  const listeners = new Set<() => void>();
  const receiptListeners = new Set<TransactionView>();
  const update = (patch: Partial<Snapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach(listener => listener());
  };
  let running = false;
  let unresolved: {
    hash: Hash;
    afterReceipt?: (receipt: TransactionReceipt) => Promise<void> | void;
    verifyReceipt?: (receipt: TransactionReceipt) => Promise<void> | void;
    scope?: string;
  } | null = null;

  const confirm = async () => {
    const attempt = unresolved;
    if (!attempt) return null;
    update({ phase: "confirming", error: null });
    let receipt: TransactionReceipt | undefined;
    try {
      receipt = await waitForReceipt(attempt.hash, undefined, effectiveHash => {
        attempt.hash = effectiveHash;
        update({ hash: effectiveHash });
      });
      // Recheck B, not superseded A, even if intent verification fails.
      attempt.hash = receipt.transactionHash;
      update({ hash: attempt.hash });
      if (receipt.status === "reverted") throw new ReceiptRevertedError(receipt);
      if (receipt.status !== "success") throw new Error("Receipt chưa xác định kết quả.");
      await attempt.verifyReceipt?.(receipt);
      unresolved = null;
      update({ phase: "success" });
      // Durable publication belongs to the original request. UI invalidation
      // belongs only to the currently mounted view of that request's scope.
      try { await attempt.afterReceipt?.(receipt); }
      catch { update({ error: "Đã xác nhận trên chain; chưa tải được dữ liệu Backend. Hãy tải dữ liệu mới nhất, không gửi lại giao dịch." }); }
      for (const view of Array.from(receiptListeners)) {
        if (!receiptListeners.has(view) || view.scope !== attempt.scope) continue;
        try { await view.onReceipt(receipt); }
        catch { update({ error: "Đã xác nhận trên chain; chưa tải được dữ liệu Backend. Hãy tải dữ liệu mới nhất, không gửi lại giao dịch." }); }
      }
      return receipt;
    } catch (cause) {
      if (cause instanceof ReceiptRevertedError) {
        unresolved = null;
        update({ hash: cause.receipt.transactionHash, phase: "reverted", error: cause.message });
      } else {
        update({
          phase: cause instanceof TransactionReplacedError ? "replaced" : "unresolved",
          error: cause instanceof TransactionReplacedError ? cause.message
            : receipt?.status === "success"
              ? `Receipt thành công; chưa xác minh được kết quả thao tác. ${transactionErrorMessage(cause)}`
              : "Chưa đọc được receipt xác nhận kết quả. Kiểm tra lại hoặc xem explorer; không gửi lại giao dịch.",
        });
        if (receipt) {
          try { await attempt.afterReceipt?.(receipt); } catch { /* A refresh is not transaction evidence. */ }
        }
      }
      return null;
    }
  };

  const recheck = async () => {
    if (running || !unresolved) return null;
    running = true;
    try { return await confirm(); }
    finally { running = false; }
  };

  const run: TransactionStore["run"] = async (send, afterReceipt, verifyReceipt, scope) => {
    if (running || unresolved) return null;
    running = true;
    update({ phase: "signing", hash: null, error: null });
    try {
      const submitted = await send();
      unresolved = { hash: submitted, afterReceipt, verifyReceipt, scope };
      update({ hash: submitted, phase: "submitted" });
      return await confirm();
    } catch (cause) {
      update({ error: transactionErrorMessage(cause), phase: isWalletRejection(cause) ? "rejected" : "error" });
      return null;
    }
    finally { running = false; }
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    subscribeReceipt: view => { receiptListeners.add(view); return () => { receiptListeners.delete(view); }; },
    run, recheck,
  };
}

const TransactionContext = createContext<Map<string, TransactionStore> | null>(null);

export function TransactionProvider({ children }: { children: ReactNode }) {
  const [stores] = useState(() => new Map<string, TransactionStore>());
  return createElement(TransactionContext.Provider, { value: stores }, children);
}

export function useTransaction(key?: string, view?: TransactionView): TransactionController {
  const stores = useContext(TransactionContext);
  const [local] = useState(() => new Map<string, TransactionStore>());
  const registry = stores && key ? stores : local;
  const storeKey = key ?? "";
  let store = registry.get(storeKey);
  if (!store) {
    store = createTransactionStore();
    registry.set(storeKey, store);
  }
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const scope = view?.scope;
  const onReceipt = view?.onReceipt;
  useLayoutEffect(() => {
    if (scope === undefined || !onReceipt) return;
    return store.subscribeReceipt({ scope, onReceipt });
  }, [store, scope, onReceipt]);
  const run = useCallback<TransactionController["run"]>((send, afterReceipt, verifyReceipt) => store.run(send, afterReceipt, verifyReceipt, scope), [store, scope]);
  const busy = snapshot.phase === "signing" || snapshot.phase === "submitted" || snapshot.phase === "confirming" || snapshot.phase === "unresolved" || snapshot.phase === "replaced";
  return { ...snapshot, busy, run, recheck: store.recheck };
}
