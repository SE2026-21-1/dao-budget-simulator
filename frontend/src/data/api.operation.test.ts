import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "../../../fixtures/api/proposals-search-sc01.json";
import { loadProposalDetail, loadProposals } from "./api";

vi.mock("../chain/config", () => ({
  apiBaseUrl: "http://operation.test",
  apiScope: { chainId: 31337, deploymentId: "operation-test" },
  configurationError: null,
  deployment: null,
}));

const context = { ...fixture.context, deploymentId: "operation-test", dataKind: "chain" };
const proposal = { ...fixture.data[0], stateSource: "contract" };
const operation = proposal.operation;
const zeroHash = `0x${"0".repeat(64)}`;
const maximum = ((1n << 256n) - 1n).toString();
const endpoints = ["list", "detail"] as const;
type Endpoint = (typeof endpoints)[number];
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function serveProposal(data: unknown) {
  vi.stubGlobal("fetch", vi.fn(async (input: string) => response({
    context,
    data: new URL(input).pathname === "/api/proposals" ? [data] : data,
    pagination: { totalCount: 1, nextCursor: null },
  })));
}

async function load(endpoint: Endpoint) {
  return endpoint === "list"
    ? (await loadProposals(undefined, { context })).proposals[0]
    : loadProposalDetail(proposal.proposalId, context);
}

const errorMessage = (endpoint: Endpoint) => endpoint === "list" ? "Trang API proposal sai cấu trúc." : "Chi tiết proposal API sai cấu trúc.";

afterEach(() => vi.unstubAllGlobals());

describe.each(endpoints)("%s proposal operation contract", (endpoint) => {
  it("preserves nullable operations and an all-zero requestId", async () => {
    const data = { ...proposal, requestId: zeroHash, title: null, body: null, description: "Plain description", operation: null };
    serveProposal(data);
    expect(await load(endpoint)).toEqual(data);
  });

  it.each(["Waiting", "Ready", "Done", "Canceled"])("preserves every required field for %s operations", async (status) => {
    const data = { ...proposal, operation: { ...operation, status } };
    serveProposal(data);
    expect((await load(endpoint)).operation).toEqual(data.operation);
  });

  it("preserves uint256 seconds and hashes without number conversion or inferred status", async () => {
    const data = {
      ...proposal,
      operation: {
        ...operation,
        operationId: `0x${"AB".repeat(32)}`,
        queuedAt: "0",
        eta: maximum,
        predecessor: zeroHash,
        salt: zeroHash,
        status: "Waiting",
      },
    };
    serveProposal(data);
    expect((await load(endpoint)).operation).toEqual(data.operation);
  });

  it("rejects a missing operation instead of treating it as null", async () => {
    serveProposal({ ...proposal, operation: undefined });
    await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
  });

  it.each(["operationId", "predecessor", "salt"])("rejects missing, null and malformed %s", async (field) => {
    for (const value of [undefined, null, 0, false, {}, [], "", "0x", `0x${"a".repeat(63)}`, `0x${"a".repeat(65)}`, `0x${"g".repeat(64)}`, `0X${"a".repeat(64)}`]) {
      serveProposal({ ...proposal, operation: { ...operation, [field]: value } });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it.each(["queuedAt", "eta"])("rejects missing, null, noncanonical and overflowing %s", async (field) => {
    for (const value of [undefined, null, 0, false, {}, [], "", "00", "01", "-1", "1.5", "1e2", " 1", "1 ", "0x1", (1n << 256n).toString()]) {
      serveProposal({ ...proposal, operation: { ...operation, [field]: value } });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it("rejects missing, null and unknown operation statuses", async () => {
    for (const status of [undefined, null, 0, false, {}, [], "", "ready", "Unset", "Executed"]) {
      serveProposal({ ...proposal, operation: { ...operation, status } });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it("rejects operations that are not objects", async () => {
    for (const operation of [false, 0, "Ready", []]) {
      serveProposal({ ...proposal, operation });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it("rejects malformed request IDs, not valid zero hashes", async () => {
    for (const requestId of [undefined, null, 0, "0", "", "0x1234", `0x${"g".repeat(64)}`]) {
      serveProposal({ ...proposal, requestId });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it.each(["proposalId", "amount", "snapshot", "deadline"])("rejects unsafe display integer %s", async (field) => {
    for (const value of [undefined, null, 0, {}, "01", "-1", (1n << 256n).toString()]) {
      serveProposal({ ...proposal, [field]: value });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it("rejects malformed display text, addresses and optional detail structures", async () => {
    for (const fields of [
      { title: {} }, { title: undefined }, { body: [] }, { body: undefined }, { description: null },
      { proposer: null }, { proposer: "0x1234" }, { recipient: {} }, { recipient: "0x1234" },
      { descriptionHash: null }, { descriptionHash: "0x1234" },
      { targets: null }, { targets: [null] }, { values: null }, { values: ["01"] },
      { calldatas: null }, { calldatas: ["0x1"] },
      { votes: null }, { votes: { ...proposal.votes, for: null } }, { votes: { ...proposal.votes, quorum: undefined } },
      { transactions: null }, { transactions: { ...proposal.transactions, queued: {} } },
    ]) {
      serveProposal({ ...proposal, ...fields });
      await expect(load(endpoint)).rejects.toThrow(errorMessage(endpoint));
    }
  });

  it("accepts nullable quorum, empty text and contract-valid mixed-case addresses", async () => {
    const data = {
      ...proposal,
      title: "",
      body: "",
      description: "",
      proposer: `0x${"aAbB".repeat(10)}`,
      votes: { ...proposal.votes, quorum: null },
    };
    serveProposal(data);
    expect(await load(endpoint)).toEqual(data);
  });

  it("retains pinned snapshot validation before accepting operation data", async () => {
    for (const changed of [{ asOfBlock: "9001" }, { asOfBlockHash: zeroHash }, { snapshotRevision: "changed" }]) {
      vi.stubGlobal("fetch", vi.fn(async () => response({
        context: { ...context, ...changed },
        data: endpoint === "list" ? [proposal] : proposal,
        pagination: { totalCount: 1, nextCursor: null },
      })));
      await expect(load(endpoint)).rejects.toThrow("Snapshot API không khớp");
    }
  });

  it("preserves structured errors and network failures without fallback", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ error: { code: "DATA_NOT_READY", message: "Operation unavailable" } }, 503)));
    await expect(load(endpoint)).rejects.toMatchObject({ status: 503, code: "DATA_NOT_READY" });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(load(endpoint)).rejects.toThrow("Không kết nối được API");
  });
});
