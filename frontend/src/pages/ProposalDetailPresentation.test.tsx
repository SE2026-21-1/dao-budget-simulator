// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadProposalFixtures, proposalStatuses, type ProposalCollection } from "../data/proposals";
import ProposalDetailPage from "./ProposalDetailPage";
import { proposalTime } from "./proposalTime";
import { deferred } from "../test/deferred";

const mocks = vi.hoisted(() => ({ collection: undefined as ProposalCollection | undefined, api: "", snapshot: vi.fn(), retry: vi.fn(), signal: new AbortController().signal }));
vi.mock("../data/useProposalFixtures", () => ({ useProposalFixtures: () => ({ state: { status: "success", collection: mocks.collection }, retry: mocks.retry, snapshotSignal: mocks.signal }) }));
vi.mock("../chain/config", () => ({ get apiBaseUrl() { return mocks.api; }, deployment: null, transactionUrl: () => "https://unverified.invalid" }));
vi.mock("../data/api", () => ({ loadProposalSnapshot: mocks.snapshot }));
vi.mock("../components/ProposalActions", () => ({ default: () => <h2>Thao tác quản trị</h2> }));
let root: Root;
let container: HTMLDivElement;
const fixture = await loadProposalFixtures();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.collection = structuredClone(fixture);
  mocks.api = "";
  mocks.snapshot.mockReset();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
async function render() {
  await act(async () => root.render(<MemoryRouter initialEntries={[`/proposals/${mocks.collection!.proposals[0].proposalId}`]}><Routes><Route path="/proposals/:id" element={<ProposalDetailPage />} /></Routes></MemoryRouter>));
}
function copyButton(label: string) { return container.querySelector<HTMLButtonElement>(`button[aria-label^="Sao chép ${label}:"]`)!; }

describe("proposal reference presentation", () => {
  it("copies full proposer and recipient preserving casing, only after clipboard success", async () => {
    const p = mocks.collection!.proposals[0];
    p.proposer = "0xAbCdEf0123456789AbCdEf0123456789AbCdEf01";
    p.recipient = "0x0123456789aBcDeF0123456789aBcDeF01234567";
    const pending = deferred<void>();
    const clipboard = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
    await render();
    await act(async () => copyButton("địa chỉ người đề xuất").click());
    expect(clipboard).toHaveBeenCalledWith(p.proposer);
    expect(container.textContent).not.toContain("Đã sao chép địa chỉ đầy đủ.");
    await act(async () => pending.resolve());
    expect(container.textContent).toContain("Đã sao chép địa chỉ đầy đủ.");
    await act(async () => copyButton("địa chỉ người nhận").click());
    expect(clipboard).toHaveBeenLastCalledWith(p.recipient);
    expect(p.proposer).toHaveLength(42);
    expect(p.recipient).toHaveLength(42);
  });
  it("reports clipboard failure without claiming success", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    await render();
    await act(async () => copyButton("địa chỉ người nhận").click());
    expect(container.textContent).toContain("Không sao chép được.");
    expect(container.textContent).not.toContain("Đã sao chép");
  });
  it("uses full uint256 fallback title, preserves multiline body, and copies decimal ID and zero Request ID", async () => {
    const p = mocks.collection!.proposals[0];
    p.proposalId = ((1n << 256n) - 1n).toString(); p.title = " "; p.body = "First line\nSecond line"; p.requestId = `0x${"0".repeat(64)}`;
    const clipboard = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
    await render();
    expect(container.querySelector("h1")!.textContent).toBe(`Proposal ${p.proposalId}`);
    expect(container.querySelector(".proposal-description p")!.textContent).toBe(p.body);
    await act(async () => copyButton("Proposal ID").click());
    expect(clipboard).toHaveBeenLastCalledWith(p.proposalId);
    await act(async () => copyButton("Request ID").click());
    expect(clipboard).toHaveBeenLastCalledWith(p.requestId);
    expect(container.querySelectorAll('a[href^="https://unverified"]')).toHaveLength(0);
  });
  it.each(proposalStatuses)("renders %s canonical badge with five timeline steps", async state => {
    mocks.collection!.proposals[0].state = state;
    await render();
    const labels = ["Chờ bỏ phiếu", "Đang bỏ phiếu", "Đã thông qua", "Không thông qua", "Đã xếp hàng", "Đã thực thi", "Đã hủy"];
    expect(container.querySelector(".status-pill")!.textContent).toBe(labels[proposalStatuses.indexOf(state)]);
    expect(container.querySelectorAll(".proposal-timeline li")).toHaveLength(5);
    const overview = container.querySelector(".proposal-overview")!;
    const proposal = mocks.collection!.proposals[0];
    expect([...overview.querySelectorAll("dt")].map(node => node.textContent)).toContain("Voting snapshot (mốc chốt quyền biểu quyết)");
    expect(overview.textContent).toContain(proposalTime(proposal.snapshot));
    expect(overview.textContent).toContain(proposalTime(proposal.deadline));
    expect(container.querySelector('[aria-label="Thông tin snapshot"]')?.textContent).toContain(mocks.collection!.context.asOfBlock);
  });
  it.each([
    { quorum: null, for: "400", abstain: "100", label: "Chưa xác định", width: "0%" },
    { quorum: "0", for: "0", abstain: "0", label: "Không yêu cầu quorum (0 GOV)", width: "100%" },
    { quorum: "200", for: "40", abstain: "10", label: "25% yêu cầu", width: "25%" },
    { quorum: "200", for: "100", abstain: "100", label: "100% yêu cầu", width: "100%" },
    { quorum: "200", for: "400", abstain: "100", label: "250% yêu cầu", width: "100%" },
  ])("handles snapshot quorum $quorum / $for + $abstain", async example => {
    const p = mocks.collection!.proposals[0]; p.state = "Defeated";
    p.votes = { for: example.for, abstain: example.abstain, against: "1000", quorum: example.quorum };
    await render();
    expect(container.querySelector(".proposal-quorum")!.textContent).toContain(example.label);
    expect(container.querySelector<HTMLElement>(".proposal-quorum .proposal-vote-bar span")!.style.width).toBe(example.width);
    expect(container.querySelector(".status-pill")!.textContent).toBe("Không thông qua");
    expect(container.querySelectorAll(".proposal-timeline .is-complete")).toHaveLength(2);
  });
  it("keeps zero total vote geometry finite and distinguishes unavailable fixture history", async () => {
    mocks.collection!.proposals[0].votes = { for: "0", against: "0", abstain: "0", quorum: null };
    await render();
    expect([...container.querySelectorAll<HTMLElement>(".proposal-vote-kpis + .proposal-vote-bar span")].map(e => e.style.width)).toEqual(["0%", "0%", "0%"]);
    expect(container.textContent).toContain("không có lịch sử từng người bỏ phiếu");
    expect(container.textContent).not.toContain("Đã tải và xác thực lịch sử");
  });
  it.each(["Waiting", "Ready", "Done", "Canceled"] as const)("shows operation %s and copies operation ID with queuedAt only in timeline", async status => {
    const p = mocks.collection!.proposals[0];
    p.operation = { operationId: `0x${"ab".repeat(32)}`, queuedAt: "100", eta: "200", status, predecessor: `0x${"0".repeat(64)}`, salt: `0x${"0".repeat(64)}` }; p.state = "Queued";
    const clipboard = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText: clipboard } });
    await render();
    expect(container.querySelector('[aria-label="Thông tin thực thi"]')!.textContent).toContain(status);
    expect(container.querySelector(".proposal-timeline")!.textContent).toContain(proposalTime("100"));
    expect(container.querySelector('[aria-label="Thông tin thực thi"]')!.textContent).not.toContain(proposalTime("100"));
    await act(async () => copyButton("Operation ID").click());
    expect(clipboard).toHaveBeenCalledWith(p.operation.operationId);
  });
});

it("formats Unix seconds in explicit UTC+7 including epoch and unsafe range", () => {
  expect(proposalTime("0")).toContain("07:00:00 1/1/1970");
  expect(proposalTime("0")).toContain("UTC+7");
  expect(proposalTime(null)).toBe("Chưa xác định");
  expect(proposalTime(((1n << 256n) - 1n).toString())).toBe("Chưa xác định");
});
