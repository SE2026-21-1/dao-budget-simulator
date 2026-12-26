import { describe, expect, it } from "vitest";
import { loadProposalFixtures } from "../data/proposals";
import { proposalTimeline } from "./proposalTimeline";

const proposals = (await loadProposalFixtures()).proposals;

describe("proposal timeline from BE01 snapshots", () => {
  for (const state of ["Pending", "Active", "Succeeded", "Defeated", "Queued", "Executed", "Canceled"] as const) {
    it(`${state} only completes milestones evidenced by its snapshot`, () => {
      const proposal = proposals.find((item) => item.state === state);
      expect(proposal).toBeDefined();
      const timeline = proposalTimeline(proposal!);
      const complete = timeline.filter((item) => item.phase === "complete").map((item) => item.label);
      expect(complete).toContain("Khởi tạo");
      expect(complete.includes("Bỏ phiếu")).toBe(["Succeeded", "Defeated", "Queued", "Executed"].includes(state));
      expect(complete.includes("Thông qua")).toBe(["Succeeded", "Queued", "Executed"].includes(state));
      expect(complete.includes("Xếp hàng")).toBe(["Queued", "Executed"].includes(state));
      expect(complete.includes("Thực thi")).toBe(state === "Executed");
      expect(timeline.some((item) => item.label === "Không thông qua" && item.phase === "terminal")).toBe(state === "Defeated");
      expect(timeline.some((item) => item.label === "Đã hủy" && item.phase === "terminal")).toBe(state === "Canceled");
      expect(timeline.some((item) => item.phase === "complete" && item.detail.startsWith("Chưa"))).toBe(false);
    });
  }
});

it("uses queuedAt, never ETA minus delay, and does not turn Governor Queued into Ready", () => {
  const proposal = proposals.find(item => item.state === "Queued")!;
  const operation = { ...proposal.operation!, queuedAt: "0", eta: "1792299960", status: "Ready" as const };
  const timeline = proposalTimeline({ ...proposal, operation });
  expect(timeline).toHaveLength(5);
  expect(timeline[3].detail).toContain("07:00:00");
  expect(timeline[3].detail).toContain("1970");
  expect(timeline[4].detail).toContain("Timelock Ready");
  expect(timeline[4].phase).toBe("current");
});

it("shows unknown queue time when canonical operation is missing", () => {
  const proposal = proposals.find(item => item.state === "Queued")!;
  expect(proposalTimeline({ ...proposal, operation: null })[3].detail).toContain("thời điểm chưa xác định");
});
