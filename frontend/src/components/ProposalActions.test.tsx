// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FixtureContext, Proposal } from "../data/proposals";
import ProposalActions from "./ProposalActions";

const state = vi.hoisted(() => ({
  account: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  chainId: 31337,
  busy: false,
  voted: false,
  power: 10n ** 18n,
  readContract: vi.fn(),
  pastVotingPower: vi.fn(),
  preflight: vi.fn(),
  send: vi.fn(),
  run: vi.fn(),
  view: vi.fn(),
}));
vi.mock("../chain/config", () => ({ deployment: { chainId: 31337, deploymentId: "test", governor: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }, transactionUrl: vi.fn() }));
vi.mock("../chain/wallet", () => ({
  useWallet: () => ({ account: state.account, chainId: state.chainId }),
  walletSession: vi.fn(() => ({})),
  pastVotingPower: state.pastVotingPower,
  publicClient: { readContract: state.readContract, getBlock: async () => ({ timestamp: 100n }) },
}));
vi.mock("../chain/transactions", () => ({ assertWritable: vi.fn(), governorAbi: [], treasuryAbi: [], sendGovernor: state.send }));
vi.mock("../chain/governanceActions", () => ({ preflightGovernanceAction: state.preflight, verifyGovernanceOutcome: vi.fn() }));
vi.mock("../chain/useTransaction", () => ({ useTransaction: (key: string, view: unknown) => {
  state.view(key, view);
  return { busy: state.busy, phase: "idle", hash: null, error: null, run: state.run };
} }));

const account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const proposal: Proposal = { proposalId: "1", requestId: "2", title: "Proposal", body: null, description: "Description", amount: "1", state: "Active", proposer: account, recipient: account, snapshot: "10", deadline: "200" };
const context: FixtureContext = { chainId: "31337", deploymentId: "test", snapshotRevision: "1", asOfBlock: "20", asOfBlockHash: "0xabc", dataKind: "chain" };
let root: Root;
let container: HTMLDivElement;
let controller: AbortController;
const confirmed = vi.fn();
async function render(changes: Partial<Proposal> = {}, contextChanges: Partial<FixtureContext> = {}) {
  await act(async () => { root.render(<ProposalActions proposal={{ ...proposal, ...changes }} context={{ ...context, ...contextChanges }} snapshotSignal={controller.signal} onConfirmed={confirmed} />); });
}
function button() { return container.querySelector<HTMLButtonElement>("button.button-primary, button.button-secondary")!; }

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, { account, chainId: 31337, busy: false, voted: false, power: 10n ** 18n });
  state.readContract.mockImplementation(async () => state.voted);
  state.pastVotingPower.mockImplementation(async () => state.power);
  state.preflight.mockResolvedValue({ functionName: "castVote", args: [1n, 1] });
  state.run.mockImplementation(async (work: () => Promise<unknown>) => work());
  controller = new AbortController();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

describe("proposal action presentation", () => {
  it.each([["Tán thành", "1"], ["Phản đối", "0"], ["Phiếu trắng", "2"]])("maps %s to Governor support %s", async (label, support) => {
    await render();
    expect(container.querySelector("h2")?.textContent).toBe("Thao tác quản trị");
    const radios = container.querySelectorAll<HTMLInputElement>(".proposal-vote-choices input[type=radio]");
    expect(radios).toHaveLength(3);
    expect(radios[0].checked).toBe(true);
    const radio = Array.from(radios).find((input) => input.parentElement?.textContent === label)!;
    await act(async () => radio.click());
    expect(radio.value).toBe(support);
    expect(radio.checked).toBe(true);
    expect(button().textContent).toBe("Xác nhận bỏ phiếu");
    await act(async () => button().click());
    expect(state.preflight).toHaveBeenCalledWith("vote", expect.objectContaining({ proposalId: "1" }), account, support, expect.anything(), expect.anything());
    expect(state.run.mock.calls[0][1]).toBeUndefined();
    expect(state.view).toHaveBeenLastCalledWith("proposal:31337:test:1", expect.objectContaining({ scope: expect.any(String), onReceipt: confirmed }));
    expect(state.pastVotingPower).toHaveBeenCalledWith(account, "10");
  });

  it.each(["voted", "zero power", "busy", "wrong network", "fixture", "invalidated"])("disables voting for %s", async (guard) => {
    if (guard === "voted") state.voted = true;
    if (guard === "zero power") state.power = 0n;
    if (guard === "busy") state.busy = true;
    if (guard === "wrong network") state.chainId = 1;
    if (guard === "invalidated") controller.abort();
    await render({}, guard === "fixture" ? { dataKind: "fixture" } : {});
    expect(button().disabled).toBe(true);
    await act(async () => button().click());
    expect(state.run).not.toHaveBeenCalled();
  });

  it("keeps cancellation restricted to the proposer", async () => {
    await render({ state: "Pending" });
    expect(button().textContent).toBe("Hủy đề xuất");
    expect(button().disabled).toBe(false);
    await render({ state: "Pending", proposer: "0xcccccccccccccccccccccccccccccccccccccccc" });
    expect(button().disabled).toBe(true);
  });

  it("labels queue and only enables execution for Ready operations", async () => {
    await render({ state: "Succeeded" });
    expect(button().textContent).toBe("Xếp hàng");
    expect(button().disabled).toBe(false);
    const operation = { operationId: `0x${"ab".repeat(32)}`, queuedAt: "80", eta: "100", predecessor: `0x${"0".repeat(64)}`, salt: `0x${"0".repeat(64)}` };
    await render({ state: "Queued", operation: { ...operation, status: "Waiting" } });
    expect(button().textContent).toBe("Thực thi");
    expect(button().disabled).toBe(true);
    await render({ state: "Queued", operation: { ...operation, status: "Ready" } });
    expect(button().disabled).toBe(false);
    for (const status of ["Done", "Canceled"] as const) {
      await render({ state: "Queued", operation: { ...operation, status } });
      expect(button().disabled).toBe(true);
    }
    await render({ state: "Queued", operation: null });
    expect(button().disabled).toBe(true);
  });
});
