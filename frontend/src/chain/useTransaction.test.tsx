// @vitest-environment happy-dom
import { act, StrictMode, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hash, TransactionReceipt } from "viem";
import { TransactionProvider, useTransaction, type TransactionController } from "./useTransaction";
import TransactionStatus from "../components/TransactionStatus";
import { deferred } from "../test/deferred";

const rpc = vi.hoisted(() => ({ wait: vi.fn() }));
vi.mock("./wallet", () => ({ publicClient: { waitForTransactionReceipt: rpc.wait }, tokenAbi: [] }));
vi.mock("./config", () => ({ deployment: null, transactionUrl: (hash: string) => `https://explorer.example/tx/${hash}` }));
const hash = `0x${"ab".repeat(32)}` as Hash;
const receipt = (status = "success") => ({ status, transactionHash: hash, logs: [] }) as unknown as TransactionReceipt;
let controller: TransactionController;
let root: Root;
let container: HTMLDivElement;
function Harness() {
  const transaction = useTransaction();
  useLayoutEffect(() => { controller = transaction; }, [transaction]);
  return <TransactionStatus {...transaction} />;
}
function RetainedHarness({ visible, intent }: { visible: boolean; intent: string }) {
  return <TransactionProvider>{visible && <IntentHarness intent={intent} />}</TransactionProvider>;
}
function IntentHarness({ intent }: { intent: string }) {
  const transaction = useTransaction(intent);
  useLayoutEffect(() => { controller = transaction; }, [transaction]);
  return <TransactionStatus {...transaction} />;
}
function MountedView({ scope, onReceipt }: { scope: string; onReceipt: (receipt: TransactionReceipt) => void | Promise<void> }) {
  const transaction = useTransaction("mounted-view", { scope, onReceipt });
  useLayoutEffect(() => { controller = transaction; }, [transaction]);
  return <TransactionStatus {...transaction} />;
}
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  rpc.wait.mockReset().mockResolvedValue(receipt());
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

describe("FR12 transaction evidence", () => {
  it("notifies only the latest mounted view after the original verifier succeeds, without replay", async () => {
    const originalView = vi.fn();
    const currentView = vi.fn();
    const durable = vi.fn();
    const verify = vi.fn().mockRejectedValueOnce(new Error("Missing original intent event")).mockResolvedValue(undefined);
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => root.render(<StrictMode><TransactionProvider><MountedView scope="account:chain:deployment" onReceipt={originalView} /></TransactionProvider></StrictMode>));
    await act(async () => { await controller.run(send, durable, verify); });
    expect(controller.phase).toBe("unresolved");
    expect(originalView).not.toHaveBeenCalled();
    await act(async () => root.render(<StrictMode><TransactionProvider>{null}</TransactionProvider></StrictMode>));
    await act(async () => root.render(<StrictMode><TransactionProvider><MountedView scope="account:chain:deployment" onReceipt={currentView} /></TransactionProvider></StrictMode>));
    expect(controller.hash).toBe(hash);
    await act(async () => { await Promise.all([controller.recheck(), controller.recheck()]); });
    expect(controller.phase).toBe("success");
    expect(verify).toHaveBeenCalledTimes(2);
    expect(originalView).not.toHaveBeenCalled();
    expect(currentView).toHaveBeenCalledExactlyOnceWith(receipt());
    expect(durable).toHaveBeenLastCalledWith(receipt());
    await act(async () => root.render(<StrictMode><TransactionProvider>{null}</TransactionProvider></StrictMode>));
    await act(async () => root.render(<StrictMode><TransactionProvider><MountedView scope="account:chain:deployment" onReceipt={currentView} /></TransactionProvider></StrictMode>));
    await act(async () => { await controller.recheck(); });
    expect(currentView).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(rpc.wait).toHaveBeenCalledTimes(2);
  });

  it.each(["other-account:chain:deployment", "account:other-chain:deployment", "account:chain:other-deployment"])("keeps original verification without refreshing a mismatched %s view", async scope => {
    const originalView = vi.fn();
    const otherView = vi.fn();
    const verification = deferred<void>();
    const verify = vi.fn(() => verification.promise);
    const durable = vi.fn();
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => root.render(<TransactionProvider><MountedView scope="account:chain:deployment" onReceipt={originalView} /></TransactionProvider>));
    let result: Promise<TransactionReceipt | null>;
    await act(async () => { result = controller.run(send, durable, verify); });
    await act(async () => root.render(<TransactionProvider><MountedView scope={scope} onReceipt={otherView} /></TransactionProvider>));
    await act(async () => { verification.resolve(); await result; });
    expect(controller.phase).toBe("success");
    expect(originalView).not.toHaveBeenCalled();
    expect(otherView).not.toHaveBeenCalled();
    expect(durable).toHaveBeenCalledExactlyOnceWith(receipt());
    expect(verify).toHaveBeenCalledExactlyOnceWith(receipt());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("captures origin scope before a pending signature and rechecks with its original verifier", async () => {
    const onReceipt = vi.fn();
    const signature = deferred<Hash>();
    const verify = vi.fn().mockRejectedValueOnce(new Error("Missing event")).mockResolvedValue(undefined);
    const send = vi.fn(() => signature.promise);
    await act(async () => root.render(<TransactionProvider><MountedView scope="origin" onReceipt={onReceipt} /></TransactionProvider>));
    let result: Promise<TransactionReceipt | null>;
    await act(async () => { result = controller.run(send, undefined, verify); });
    await act(async () => root.render(<TransactionProvider><MountedView scope="other" onReceipt={onReceipt} /></TransactionProvider>));
    await act(async () => { signature.resolve(hash); await result; });
    await act(async () => { await controller.recheck(); });
    expect(controller.phase).toBe("success");
    expect(onReceipt).not.toHaveBeenCalled();
    expect(verify).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("preserves verified success when the current refresh fails and never retries it automatically", async () => {
    const refresh = vi.fn().mockRejectedValue(new Error("Backend unavailable"));
    const durable = vi.fn();
    await act(async () => root.render(<TransactionProvider><MountedView scope="origin" onReceipt={refresh} /></TransactionProvider>));
    await act(async () => { await controller.run(async () => hash, durable); });
    expect(controller.phase).toBe("success");
    expect(controller.error).toContain("chưa tải được dữ liệu Backend");
    expect(durable).toHaveBeenCalledExactlyOnceWith(receipt());
    await act(async () => { await controller.recheck(); });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(rpc.wait).toHaveBeenCalledTimes(1);
  });

  it.each([
    { cause: { code: 4001 } },
    { code: -32603, data: { originalError: { code: 4001 } } },
    { cause: { code: -32603, data: { originalError: { code: 4001 } } } },
  ])("separates wrapped wallet rejection %j from RPC failure before a hash and allows an explicit retry", async rejection => {
    const send = vi.fn().mockRejectedValueOnce(rejection).mockRejectedValueOnce(new Error("RPC unavailable"));
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("rejected");
    expect(container.textContent).toContain("từ chối ký");
    expect(controller.hash).toBeNull();
    expect(rpc.wait).not.toHaveBeenCalled();
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("error");
    expect(container.textContent).toContain("Chưa nhận được mã giao dịch");
    expect(controller.busy).toBe(false);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("retains hash/explorer on timeout, blocks resend, and only reads the receipt on explicit recovery", async () => {
    rpc.wait.mockRejectedValueOnce(new Error("RPC timeout"));
    const send = vi.fn().mockResolvedValue(hash);
    const verify = vi.fn();
    const refresh = vi.fn();
    await act(async () => { await controller.run(send, refresh, verify); });
    expect(controller.phase).toBe("unresolved");
    expect(controller.busy).toBe(true);
    expect(container.querySelector("a")?.href).toBe(`https://explorer.example/tx/${hash}`);
    expect(container.textContent).not.toContain("Giao dịch bị revert");
    expect(container.textContent).not.toContain("Giao dịch đã được xác nhận");
    expect(verify).not.toHaveBeenCalled();
    await act(async () => { await controller.run(send); });
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => { container.querySelector<HTMLButtonElement>("button")!.click(); });
    expect(controller.phase).toBe("success");
    expect(refresh).toHaveBeenCalledWith(receipt());
    expect(verify).toHaveBeenCalledWith(receipt());
    expect(send).toHaveBeenCalledTimes(1);
    expect(rpc.wait).toHaveBeenCalledTimes(2);
  });

  it("does not mistake RPC error wording or rejection after hash for an on-chain revert", async () => {
    rpc.wait.mockRejectedValueOnce(new Error("execution reverted while querying RPC")).mockRejectedValueOnce({ code: 4001 });
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("unresolved");
    await act(async () => { await controller.recheck(); });
    expect(controller.phase).toBe("unresolved");
    expect(controller.hash).toBe(hash);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("requires a successful receipt plus intent verification before reporting success", async () => {
    const pending = deferred<TransactionReceipt>();
    rpc.wait.mockReturnValueOnce(pending.promise);
    const send = vi.fn().mockResolvedValue(hash);
    let result: Promise<TransactionReceipt | null>;
    await act(async () => { result = controller.run(send); });
    expect(controller.phase).toBe("confirming");
    expect(container.textContent).not.toContain("Giao dịch đã được xác nhận");
    await act(async () => { pending.resolve(receipt()); await result; });
    expect(controller.phase).toBe("success");
    expect(container.textContent).toContain("Backend có thể chưa đồng bộ");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps receipt success distinct from failed intent verification and supports read-only recheck", async () => {
    const verify = vi.fn().mockRejectedValueOnce(new Error("RPC cannot read state")).mockResolvedValue(undefined);
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send, undefined, verify); });
    expect(controller.phase).toBe("unresolved");
    expect(container.textContent).toContain("Receipt thành công; chưa xác minh");
    await act(async () => { await controller.recheck(); });
    expect(controller.phase).toBe("success");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("reports confirmed revert, preserves hash, and permits only a new user-triggered attempt", async () => {
    rpc.wait.mockResolvedValueOnce(receipt("reverted"));
    const send = vi.fn().mockResolvedValue(hash);
    const verify = vi.fn();
    await act(async () => { await controller.run(send, undefined, verify); });
    expect(controller.phase).toBe("reverted");
    expect(controller.hash).toBe(hash);
    expect(controller.busy).toBe(false);
    expect(verify).not.toHaveBeenCalled();
    await act(async () => { await controller.recheck(); });
    expect(send).toHaveBeenCalledTimes(1);
    expect(rpc.wait).toHaveBeenCalledTimes(1);
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("success");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("retains a confirmed result when Backend publication/refresh fails without resending", async () => {
    const send = vi.fn().mockResolvedValue(hash);
    const refresh = vi.fn().mockRejectedValue(new Error("API publication delayed"));
    await act(async () => { await controller.run(send, refresh); });
    expect(controller.phase).toBe("success");
    expect(controller.hash).toBe(hash);
    expect(container.textContent).toContain("chưa tải được dữ liệu Backend");
    expect(send).toHaveBeenCalledTimes(1);
    expect(rpc.wait).toHaveBeenCalledTimes(1);
  });

  it("distinguishes a changed-action replacement while leaving the original intent locked", async () => {
    rpc.wait.mockImplementationOnce(async ({ onReplaced }: { onReplaced: (value: { reason: string }) => void }) => { onReplaced({ reason: "cancelled" }); return receipt(); });
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("replaced");
    expect(controller.hash).toBe(hash);
    expect(container.textContent).not.toContain("Giao dịch đã được xác nhận");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("rechecks the verified repriced hash after its successful receipt lacks intent evidence", async () => {
    const replacement = `0x${"cd".repeat(32)}` as Hash;
    const original = { hash, from: "0x1111111111111111111111111111111111111111", to: "0x2222222222222222222222222222222222222222", input: "0xa9059cbb", value: 0n, nonce: 7 };
    const repriced = { ...original, hash: replacement };
    const mined = { ...receipt(), transactionHash: replacement };
    rpc.wait.mockImplementationOnce(async ({ onReplaced }) => {
      onReplaced({ reason: "repriced", replacedTransaction: original, transaction: repriced, transactionReceipt: mined });
      return mined;
    }).mockResolvedValueOnce(mined);
    const send = vi.fn().mockResolvedValue(hash);
    const verify = vi.fn().mockRejectedValueOnce(new Error("Missing Transfer")).mockResolvedValueOnce(undefined);
    await act(async () => { await controller.run(send, undefined, verify); });
    expect(controller.phase).toBe("unresolved");
    expect(controller.hash).toBe(replacement);
    await act(async () => { await controller.recheck(); });
    expect(rpc.wait.mock.calls.map(([options]) => options.hash)).toEqual([hash, replacement]);
    expect(controller.phase).toBe("success");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(["reverted", "success"])("does not accept an unrelated %s receipt or unlock resend", async status => {
    rpc.wait.mockResolvedValue({ ...receipt(status), transactionHash: `0x${"cd".repeat(32)}` });
    const send = vi.fn().mockResolvedValue(hash);
    const verify = vi.fn();
    await act(async () => { await controller.run(send, undefined, verify); });
    expect(controller.phase).toBe("unresolved");
    expect(controller.hash).toBe(hash);
    expect(controller.busy).toBe(true);
    expect(verify).not.toHaveBeenCalled();
    await act(async () => { await controller.run(send); await controller.recheck(); });
    expect(controller.phase).toBe("unresolved");
    expect(send).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain("Giao dịch bị revert.");
    expect(container.textContent).not.toContain("Giao dịch đã được xác nhận.");
  });

  it.each(["treasury-deposit", "create-proposal", "self-delegate", "proposal:31337:local:42"])("retains signing and unresolved intent %s when its route unmounts", async intent => {
    await act(async () => root.render(<RetainedHarness visible intent={intent} />));
    const signing = deferred<Hash>();
    const send = vi.fn().mockReturnValue(signing.promise);
    const verify = vi.fn();
    let result: Promise<TransactionReceipt | null>;
    await act(async () => { result = controller.run(send, undefined, verify); });
    await act(async () => root.render(<RetainedHarness visible={false} intent={intent} />));
    rpc.wait.mockRejectedValueOnce(new Error("receipt timeout"));
    await act(async () => { signing.resolve(hash); await result; });
    await act(async () => root.render(<RetainedHarness visible intent={intent} />));
    expect(controller.phase).toBe("unresolved");
    expect(controller.hash).toBe(hash);
    await act(async () => { await controller.run(send); });
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => { await controller.recheck(); });
    expect(controller.phase).toBe("success");
    expect(verify).toHaveBeenCalledExactlyOnceWith(receipt());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("retains verified B on a receipt timeout after replacement and rechecks only B", async () => {
    const replacement = `0x${"cd".repeat(32)}` as Hash;
    const original = { hash, from: "0x1111111111111111111111111111111111111111", to: "0x2222222222222222222222222222222222222222", input: "0x", value: 0n, nonce: 1 };
    const mined = { ...receipt(), transactionHash: replacement };
    rpc.wait.mockImplementationOnce(async ({ onReplaced }) => {
      onReplaced({ reason: "repriced", replacedTransaction: original, transaction: { ...original, hash: replacement }, transactionReceipt: mined });
      throw new Error("RPC timeout");
    }).mockResolvedValueOnce(mined);
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send); });
    expect(controller.hash).toBe(replacement);
    expect(controller.phase).toBe("unresolved");
    await act(async () => { await controller.recheck(); });
    expect(rpc.wait.mock.calls.map(([options]) => options.hash)).toEqual([hash, replacement]);
    expect(controller.phase).toBe("success");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not reuse a settled controller when a mounted view starts a distinct request", async () => {
    await act(async () => root.render(<RetainedHarness visible intent="request-A" />));
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("success");
    await act(async () => root.render(<RetainedHarness visible intent="request-B" />));
    expect(controller.phase).toBe("idle");
    expect(controller.hash).toBeNull();
    await act(async () => root.render(<RetainedHarness visible intent="request-A" />));
    expect(controller.phase).toBe("success");
    expect(controller.hash).toBe(hash);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
