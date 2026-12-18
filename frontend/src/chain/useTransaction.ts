import { useRef, useState } from "react";
import type { Hash, TransactionReceipt } from "viem";
import { isWalletRejection, ReceiptRevertedError, transactionErrorMessage, waitForReceipt, type TransactionPhase } from "./transactions";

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

export function useTransaction(): TransactionController {
  const [phase, setPhase] = useState<TransactionPhase>("idle");
  const [hash, setHash] = useState<Hash | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  // Retain the original intent across RPC failures; recheck never calls send.
  const unresolved = useRef<{
    hash: Hash;
    afterReceipt?: (receipt: TransactionReceipt) => Promise<void> | void;
    verifyReceipt?: (receipt: TransactionReceipt) => Promise<void> | void;
  } | null>(null);
  const busy = phase === "signing" || phase === "submitted" || phase === "confirming" || phase === "unresolved";

  const confirm = async () => {
    const attempt = unresolved.current;
    if (!attempt) return null;
    setPhase("confirming"); setError(null);
    let receipt: TransactionReceipt | undefined;
    try {
      receipt = await waitForReceipt(attempt.hash);
      setHash(receipt.transactionHash);
      if (receipt.status === "reverted") throw new ReceiptRevertedError(receipt);
      if (receipt.status !== "success") throw new Error("Receipt chưa xác định kết quả.");
      await attempt.verifyReceipt?.(receipt);
      unresolved.current = null;
      setPhase("success");
      try { await attempt.afterReceipt?.(receipt); }
      catch { setError("Đã xác nhận trên chain; chưa tải được dữ liệu Backend. Hãy tải dữ liệu mới nhất, không gửi lại giao dịch."); }
      return receipt;
    } catch (cause) {
      if (cause instanceof ReceiptRevertedError) {
        setHash(cause.receipt.transactionHash);
        unresolved.current = null;
        setPhase("reverted");
        setError(cause.message);
      } else {
        setPhase("unresolved");
        setError(receipt?.status === "success"
          ? `Receipt thành công; chưa xác minh được kết quả thao tác. ${transactionErrorMessage(cause)}`
          : "Chưa đọc được receipt xác nhận kết quả. Kiểm tra lại hoặc xem explorer; không gửi lại giao dịch.");
        if (receipt) {
          try { await attempt.afterReceipt?.(receipt); } catch { /* A refresh is not transaction evidence. */ }
        }
      }
      return null;
    }
  };

  const recheck = async () => {
    if (running.current || !unresolved.current) return null;
    running.current = true;
    try { return await confirm(); }
    finally { running.current = false; }
  };

  const run: TransactionController["run"] = async (send, afterReceipt, verifyReceipt) => {
    if (running.current || unresolved.current) return null;
    running.current = true;
    setPhase("signing"); setHash(null); setError(null);
    try {
      const submitted = await send();
      unresolved.current = { hash: submitted, afterReceipt, verifyReceipt };
      setHash(submitted); setPhase("submitted");
      return await confirm();
    } catch (cause) {
      setError(transactionErrorMessage(cause));
      setPhase(isWalletRejection(cause) ? "rejected" : "error");
      return null;
    }
    finally { running.current = false; }
  };
  return { phase, hash, error, busy, run, recheck };
}
