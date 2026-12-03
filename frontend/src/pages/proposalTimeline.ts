import type { Proposal } from "../data/proposals";

export interface TimelineMilestone {
  label: string;
  detail: string;
  phase: "complete" | "current" | "upcoming" | "terminal";
}

import { proposalTime } from "./proposalTime";

export function proposalTimeline(proposal: Proposal): TimelineMilestone[] {
  const { state, transactions, operation } = proposal;
  // Governor state is canonical; quorum or the local clock never advance it.
  const voteClosed = ["Succeeded", "Defeated", "Queued", "Executed"].includes(state);
  const succeeded = ["Succeeded", "Queued", "Executed"].includes(state);
  const queued = ["Queued", "Executed"].includes(state);
  const canceled = state === "Canceled";
  return [
    { label: "Khởi tạo", detail: transactions?.created ? "Đã ghi nhận giao dịch tạo đề xuất" : "Chưa xác định giao dịch tạo", phase: transactions?.created ? "complete" : "upcoming" },
    { label: canceled ? "Đã hủy" : "Bỏ phiếu", detail: canceled ? transactions?.canceled ? "Đã ghi nhận giao dịch hủy" : "Governor đã hủy; chưa xác định giao dịch" : state === "Pending" ? `Chờ mở · ${proposalTime(proposal.snapshot)}` : state === "Active" ? `Đang diễn ra · ${proposalTime(proposal.deadline)}` : voteClosed ? `Đã kết thúc · ${proposalTime(proposal.deadline)}` : "Chưa xác định", phase: canceled ? "terminal" : voteClosed ? "complete" : ["Pending", "Active"].includes(state) ? "current" : "upcoming" },
    { label: state === "Defeated" ? "Không thông qua" : "Thông qua", detail: state === "Defeated" ? "Governor không thông qua" : succeeded ? "Governor đã thông qua" : "Chưa có kết quả thông qua", phase: state === "Defeated" ? "terminal" : succeeded ? "complete" : "upcoming" },
    { label: "Xếp hàng", detail: operation?.queuedAt != null ? proposalTime(operation.queuedAt) : queued ? "Đã xếp hàng · thời điểm chưa xác định" : "Chưa xếp hàng", phase: queued ? "complete" : state === "Succeeded" ? "current" : "upcoming" },
    { label: "Thực thi", detail: state === "Executed" ? transactions?.executed ? "Đã ghi nhận giao dịch thực thi" : "Governor đã thực thi; chưa xác định giao dịch" : state === "Queued" ? `Chờ giao dịch · Timelock ${operation?.status ?? "chưa xác định"}` : "Chưa thực thi", phase: state === "Executed" ? "complete" : state === "Queued" ? "current" : "upcoming" },
  ];
}
