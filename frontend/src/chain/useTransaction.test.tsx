// @vitest-environment happy-dom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hash, TransactionReceipt } from "viem";
import { useTransaction, type TransactionController } from "./useTransaction";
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
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  rpc.wait.mockReset().mockResolvedValue(receipt());
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });

describe("FR12 transaction evidence", () => {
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

  it("keeps a changed-action replacement unresolved rather than attributing its success to the original intent", async () => {
    rpc.wait.mockImplementationOnce(async ({ onReplaced }: { onReplaced: (value: { reason: string }) => void }) => { onReplaced({ reason: "cancelled" }); return receipt(); });
    const send = vi.fn().mockResolvedValue(hash);
    await act(async () => { await controller.run(send); });
    expect(controller.phase).toBe("unresolved");
    expect(controller.hash).toBe(hash);
    expect(container.textContent).not.toContain("Giao dịch đã được xác nhận");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
