// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Vote } from "../data/api";
import ProposalVoteHistory from "./ProposalVoteHistory";
let root: Root;
let container: HTMLDivElement;
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); container = document.body.appendChild(document.createElement("div")); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const votes: Vote[] = Array.from({ length: 11 }, (_, index) => ({ proposalId: "1", voter: `0x${String(index + 1).padStart(40, "0")}`, support: index % 3, weight: "1000000000000000001", reason: `Reason ${index + 1}\nFull reason`, blockNumber: "9007199254740993", blockHash: `0x${"a".repeat(64)}`, transactionHash: `0x${String(index + 1).padStart(64, "0")}`, transactionIndex: "0", logIndex: String(index) }));
it("paginates ten reconciled votes, preserves reason and one wei, copies full voter/hash", async () => {
  const clipboard = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
  await act(async () => root.render(<ProposalVoteHistory votes={votes} status="verified" transactionHref={() => undefined} />));
  expect(container.querySelectorAll("tbody tr")).toHaveLength(10);
  expect(container.textContent).toContain("Reason 1\nFull reason");
  expect(container.textContent).toContain("9007199254740993");
  expect(container.textContent).not.toContain("1970");
  const controls = container.querySelectorAll<HTMLButtonElement>("tbody tr:first-child .governance-copy");
  await act(async () => controls[0].click());
  expect(clipboard).toHaveBeenLastCalledWith(votes[0].voter);
  await act(async () => controls[1].click());
  expect(clipboard).toHaveBeenLastCalledWith(votes[0].transactionHash);
  await act(async () => container.querySelector<HTMLElement>(".token-amount")!.focus());
  expect(document.querySelector('[role="dialog"]')!.textContent).toContain("1,000000000000000001 GOV");
  await act(async () => [...container.querySelectorAll("button")].find(b => b.textContent === "Trang sau")!.click());
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(container.textContent).toContain("Reason 11");
  expect(container.textContent).toContain("Trang 2 / 2");
});
it.each([
  ["fixture", "không có lịch sử từng người bỏ phiếu"],
  ["loading", "Đang đối chiếu lịch sử bỏ phiếu"],
  ["error", "Lỗi tải lịch sử: Offline"],
  ["verified", "Đã tải và xác thực lịch sử: chưa có phiếu."],
] as const)("distinguishes %s history", async (status, message) => {
  await act(async () => root.render(<ProposalVoteHistory votes={[]} status={status} error="Offline" transactionHref={() => undefined} />));
  expect(container.textContent).toContain(message);
  expect(container.querySelector("tbody")).toBeNull();
});
