// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import page from "../../../fixtures/api/proposals-page-1.json";
import { loadProposalDetail, loadProposals } from "./api";
import ProposalListPage from "../pages/ProposalListPage";
import ProposalDetailPage from "../pages/ProposalDetailPage";
import { WalletProvider } from "../chain/wallet";

vi.mock("../chain/config", () => ({
  apiBaseUrl: "http://proposal-boundary.test",
  apiScope: { chainId: 31337, deploymentId: "proposal-boundary" },
  configurationError: null,
  deployment: null,
  transactionUrl: () => null,
}));

const context = { ...page.context, deploymentId: "proposal-boundary", dataKind: "chain" };
// Replay a schema-shaped chain DTO with the fixture’s existing synthetic event coordinates.
const proposal = { ...page.data[0], stateSource: "contract" };
const uint256Overflow = (1n << 256n).toString();
const operation = {
  operationId: proposal.requestId, queuedAt: "1792300400", eta: "1792300500",
  status: "Ready", predecessor: `0x${"00".repeat(32)}`, salt: proposal.descriptionHash,
};
const invalidFields: [string, Record<string, unknown>][] = [
  ["numeric proposal ID", { proposalId: 1 }],
  ["noncanonical proposal ID", { proposalId: "01" }],
  ["overflow proposal ID", { proposalId: uint256Overflow }],
  ["missing request ID", { requestId: undefined }],
  ["malformed request ID", { requestId: "0x12" }],
  ["null proposer (F43-TV3-01)", { proposer: null }],
  ["object proposer", { proposer: {} }],
  ["zero proposer", { proposer: `0x${"0".repeat(40)}` }],
  ["invalid recipient", { recipient: "not-an-address" }],
  ["null recipient", { recipient: null }],
  ["zero recipient", { recipient: `0x${"0".repeat(40)}` }],
  ["numeric amount", { amount: 1 }],
  ["noncanonical amount", { amount: "01" }],
  ["negative amount", { amount: "-1" }],
  ["zero amount", { amount: "0" }],
  ["overflow amount", { amount: uint256Overflow }],
  ["unknown state", { state: "Expired" }],
  ["null state", { state: null }],
  ["object title", { title: {} }],
  ["missing title", { title: undefined }],
  ["array body", { body: [] }],
  ["missing body", { body: undefined }],
  ["null description", { description: null }],
  ["object description", { description: {} }],
  ["invalid description hash", { descriptionHash: "0x12" }],
  ["numeric snapshot", { snapshot: 1792300060 }],
  ["negative snapshot", { snapshot: "-1" }],
  ["noninteger deadline (F43-TV3-01)", { deadline: "not-an-integer" }],
  ["fractional deadline", { deadline: "1792300360.5" }],
  ["numeric deadline", { deadline: 1792300360 }],
  ["uint256-overflow deadline", { deadline: uint256Overflow }],
  ["deadline before snapshot", { deadline: "1" }],
  ["missing targets", { targets: undefined }],
  ["invalid target", { targets: [null] }],
  ["extra target", { targets: [proposal.targets[0], proposal.targets[0]] }],
  ["numeric native value", { values: [0] }],
  ["nonzero native value", { values: ["1"] }],
  ["missing calldata", { calldatas: [] }],
  ["non-byte calldata", { calldatas: ["0x1"] }],
  ["object calldata", { calldatas: [{}] }],
  ["missing votes", { votes: undefined }],
  ["null votes", { votes: null }],
  ["array votes", { votes: [] }],
  ["object For weight", { votes: { ...proposal.votes, for: {} } }],
  ["numeric Against weight", { votes: { ...proposal.votes, against: 0 } }],
  ["noncanonical Abstain weight", { votes: { ...proposal.votes, abstain: "00" } }],
  ["overflow vote weight", { votes: { ...proposal.votes, for: uint256Overflow } }],
  ["missing quorum", { votes: { ...proposal.votes, quorum: undefined } }],
  ["invalid quorum", { votes: { ...proposal.votes, quorum: "bad" } }],
  ["missing operation", { operation: undefined }],
  ["array operation", { operation: [] }],
  ["invalid operation ETA", { operation: { ...operation, eta: "bad" } }],
  ["uint256-overflow operation ETA", { operation: { ...operation, eta: uint256Overflow } }],
  ["numeric operation queuedAt", { operation: { ...operation, queuedAt: 1 } }],
  ["unknown operation status", { operation: { ...operation, status: "Unknown" } }],
  ["invalid operation ID", { operation: { ...operation, operationId: null } }],
  ["invalid predecessor", { operation: { ...operation, predecessor: "0x00" } }],
  ["invalid salt", { operation: { ...operation, salt: {} } }],
  ["missing transactions", { transactions: undefined }],
  ["null transactions", { transactions: null }],
  ["array transactions", { transactions: [] }],
  ["invalid transaction hash", { transactions: { ...proposal.transactions, created: {} } }],
  ["missing transaction kind", { transactions: { ...proposal.transactions, queued: undefined } }],
  ["unexpected rendered transaction field", { transactions: { ...proposal.transactions, extra: {} } }],
];

const provenanceCases: [string, Record<string, unknown>][] = [
  ["missing stateSource and created", { stateSource: undefined, created: undefined }],
  ["missing stateSource", { stateSource: undefined }],
  ["null stateSource", { stateSource: null }],
  ["object stateSource", { stateSource: {} }],
  ["synthetic stateSource in an API response", { stateSource: "synthetic" }],
  ["missing created", { created: undefined }],
  ["null created", { created: null }],
  ["array created", { created: [] }],
  ["extra created property", { created: { ...proposal.created, unexpected: true } }],
  ...(["blockNumber", "transactionIndex", "logIndex"] as const).flatMap((field): [string, Record<string, unknown>][] => [
    [`missing created.${field}`, { created: { ...proposal.created, [field]: undefined } }],
    [`numeric created.${field}`, { created: { ...proposal.created, [field]: 1 } }],
    [`noncanonical created.${field}`, { created: { ...proposal.created, [field]: "01" } }],
    [`negative created.${field}`, { created: { ...proposal.created, [field]: "-1" } }],
  ]),
  ...(["blockHash", "transactionHash"] as const).flatMap((field): [string, Record<string, unknown>][] => [
    [`missing created.${field}`, { created: { ...proposal.created, [field]: undefined } }],
    [`malformed created.${field}`, { created: { ...proposal.created, [field]: "0x1234" } }],
  ]),
  ["missing transactions.created", { transactions: { ...proposal.transactions, created: undefined } }],
  ["null transactions.created", { transactions: { ...proposal.transactions, created: null } }],
  ["malformed transactions.created", { transactions: { ...proposal.transactions, created: "0x1234" } }],
];

function response(data: unknown, list = true) {
  return new Response(JSON.stringify({ context, data: list ? [data] : data,
    ...(list ? { pagination: { totalCount: 1, nextCursor: null } } : {}) }),
  { status: 200, headers: { "Content-Type": "application/json" } });
}

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function mount(detail = false) {
  await act(async () => {
    root.render(<WalletProvider><MemoryRouter initialEntries={[detail ? `/proposals/${proposal.proposalId}` : "/proposals"]}>
      <Routes><Route path="/proposals" element={<ProposalListPage />} /><Route path="/proposals/:id" element={<ProposalDetailPage />} /></Routes>
    </MemoryRouter></WalletProvider>);
  });
}
async function retry(label = "Thử lại") {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  expect(button).toBeDefined();
  await act(async () => button!.click());
}

describe.each([
  { endpoint: "list", list: true, load: () => loadProposals() },
  { endpoint: "detail", list: false, load: () => loadProposalDetail(proposal.proposalId, context) },
])("F70-TV3-03 chain provenance at $endpoint", ({ list, load }) => {
  it.each(provenanceCases)("rejects %s", async (_name, patch) => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ ...proposal, ...patch }, list)));
    await expect(load()).rejects.toThrow("Proposal API sai cấu trúc.");
  });

  it("accepts complete provenance and nullable queued/executed/canceled hashes", async () => {
    const valid = { ...proposal, transactions: { ...proposal.transactions, queued: null, executed: null, canceled: null } };
    vi.stubGlobal("fetch", vi.fn(async () => response(valid, list)));
    const result = await load();
    expect("proposals" in result ? result.proposals[0] : result).toEqual(valid);
  });

  it("rejects a synthetic response context instead of selecting fixture mode", async () => {
    const body = await response(proposal, list).json();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      ...body, context: { ...context, dataKind: "synthetic" },
    }))));
    await expect(load()).rejects.toThrow("Dữ liệu API không khớp chain/deployment");
  });
});

describe("proposal runtime boundary before list/detail success", () => {
  it.each(invalidFields)("rejects %s at both loaders", async (_name, patch) => {
    const malformed = { ...proposal, ...patch };
    vi.stubGlobal("fetch", vi.fn(async () => response(malformed)));
    await expect(loadProposals()).rejects.toThrow("Proposal API sai cấu trúc.");
    vi.stubGlobal("fetch", vi.fn(async () => response(malformed, false)));
    await expect(loadProposalDetail(proposal.proposalId, context)).rejects.toThrow("Proposal API sai cấu trúc.");
  });

  it.each([null, [], "proposal", 123])("rejects a non-object proposal %j", async (malformed) => {
    vi.stubGlobal("fetch", vi.fn(async () => response(malformed)));
    await expect(loadProposals()).rejects.toThrow("Proposal API sai cấu trúc.");
    vi.stubGlobal("fetch", vi.fn(async () => response(malformed, false)));
    await expect(loadProposalDetail(proposal.proposalId, context)).rejects.toThrow("Proposal API sai cấu trúc.");
  });

  it("preserves exact valid strings, uint256 maximum, nullable text/quorum and Date limits", async () => {
    const valid = { ...proposal, proposalId: ((1n << 256n) - 1n).toString(),
      amount: ((1n << 256n) - 1n).toString(), title: null, body: null,
      description: "  nguyên văn\n", snapshot: "0", deadline: ((1n << 256n) - 1n).toString(),
      votes: { against: "0", for: ((1n << 256n) - 1n).toString(), abstain: "0", quorum: null }, operation };
    vi.stubGlobal("fetch", vi.fn(async () => response(valid)));
    expect((await loadProposals()).proposals).toEqual([valid]);
    vi.stubGlobal("fetch", vi.fn(async () => response(valid, false)));
    expect(await loadProposalDetail(valid.proposalId, context)).toEqual(valid);
  });

  it.each([...invalidFields, ...provenanceCases].filter(([name]) => ["missing stateSource and created", "null transactions.created", "null proposer (F43-TV3-01)", "noninteger deadline (F43-TV3-01)",
    "object title", "object For weight", "invalid operation ETA", "unexpected rendered transaction field"].includes(name)))(
    "shows controlled list error for %s and recovers through its real retry control", async (_name, patch) => {
      let malformed = true;
      vi.stubGlobal("fetch", vi.fn(async () => response(malformed ? { ...proposal, ...patch } : proposal)));
      await mount();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("Proposal API sai cấu trúc.");
      expect(container.querySelector("tbody")).toBeNull();
      malformed = false;
      await retry();
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
      expect(container.textContent).toContain(proposal.title);
    },
  );

  it.each(["missing stateSource and created", "null transactions.created", "null proposer (F43-TV3-01)",
    "noninteger deadline (F43-TV3-01)", "object For weight", "invalid operation ETA", "unexpected rendered transaction field"])(
    "shows detail verification error for %s and recovers without rendering malformed fields", async (name) => {
      const patch = [...invalidFields, ...provenanceCases].find(([candidate]) => candidate === name)![1];
      let malformed = true;
      vi.stubGlobal("fetch", vi.fn(async (input: string) => {
        const path = new URL(input).pathname;
        if (path === "/api/proposals") return response(proposal);
        if (path === `/api/proposals/${proposal.proposalId}`) return response(malformed ? { ...proposal, ...patch } : proposal, false);
        if (path.endsWith("/votes") || path === "/api/treasury/transfers") return new Response(JSON.stringify({
          context, data: [], pagination: { totalCount: 0, nextCursor: null },
        }));
        throw new Error(`Unexpected route: ${path}`);
      }));
      await mount(true);
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("Proposal API sai cấu trúc.");
      expect(container.querySelector(".proposal-description")).toBeNull();
      malformed = false;
      await retry("Tải dữ liệu mới nhất");
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(container.querySelector(".proposal-description")).not.toBeNull();
      expect(container.textContent).toContain(proposal.body);
      expect(container.textContent).not.toContain("Invalid Date");
    },
  );
});
