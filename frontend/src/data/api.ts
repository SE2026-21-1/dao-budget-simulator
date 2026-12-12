import { isAddress } from "viem";
import { apiBaseUrl, apiScope, configurationError, deployment } from "../chain/config";
import { loadProposalFixtures, proposalStatuses, type FixtureContext, type ProposalCollection } from "./proposals";
import summaryFixture from "../../../fixtures/api/summary.json";
import transfersPage1 from "../../../fixtures/api/transfers-page-1.json";
import transfersPage2 from "../../../fixtures/api/transfers-page-2.json";

export interface Summary {
  context: FixtureContext;
  treasury: { address: string; token: { address: string }; balance: string; totalIn: string; totalOut: string };
  proposalCounts: { total: number; byState: Record<string, number> };
  governance: {
    governor: string;
    timelock: string;
    govToken: { address: string };
    proposalThreshold: string;
    totalSupply: string;
    votingDelay: string;
    votingPeriod: string;
    timelockDelay: string;
    quorumNumerator: string;
    quorumDenominator: string;
    clockMode: string;
  };
  recentActivity: Transfer[];
}

export interface Transfer {
  from: string; to: string; amount: string; direction: string;
  transactionHash: string; transactionIndex: string; logIndex: string; blockNumber: string; proposalId: string | null;
  requestId?: string | null; blockHash?: string;
}

export interface Vote {
  proposalId: string; voter: string; support: number; weight: string; reason: string;
  transactionHash: string; transactionIndex: string; logIndex: string; blockNumber: string; blockHash: string;
}

export type ProposalFilters = { state?: (typeof proposalStatuses)[number]; proposalId?: string; context?: FixtureContext };
export type TransferFilters = { direction?: "in" | "out" | "self"; proposalId?: string };

export interface Health {
  context: (Omit<FixtureContext, "asOfBlock" | "asOfBlockHash"> & { asOfBlock: string | null; asOfBlockHash: string | null }) | null;
  data: {
    status: "ok" | "degraded" | "unavailable";
    database: string; indexer: string; publication: string;
    projectionStatus?: string; projectionLagBlocks?: string | null;
    rawDecodeComplete?: boolean;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(`${code}: ${message}`);
    this.status = status;
    this.code = code;
  }
}

function snapshotQuery(context?: FixtureContext) {
  if (configurationError) throw new Error(configurationError);
  if (!apiScope) throw new Error("Thiếu cấu hình deployment API.");
  const query = new URLSearchParams({ chainId: String(apiScope.chainId), deploymentId: apiScope.deploymentId });
  if (context) { query.set("asOfBlock", context.asOfBlock); query.set("asOfBlockHash", context.asOfBlockHash); }
  return query;
}

async function request(path: string, query: URLSearchParams, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(`${apiBaseUrl}/api/${path}?${query}`, { signal });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new Error("Không kết nối được API. Kiểm tra dịch vụ và cấu hình mạng rồi thử lại.", { cause });
  }
}

async function get(path: string, query: URLSearchParams, signal?: AbortSignal): Promise<unknown> {
  const response = await request(path, query, signal);
  if (!response.ok) {
    let body: unknown;
    try { body = await response.json(); } catch { /* HTTP status remains authoritative for non-JSON proxy errors. */ }
    const error = body && typeof body === "object" && "error" in body ? body.error : undefined;
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : `HTTP_${response.status}`;
    const message = error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : "Không tải được dữ liệu.";
    throw new ApiError(response.status, code, message);
  }
  return response.json();
}

function assertScope(context: Pick<FixtureContext, "chainId" | "deploymentId" | "dataKind">) {
  if (!apiScope || !context || context.dataKind !== "chain" || context.chainId !== String(apiScope.chainId) || context.deploymentId !== apiScope.deploymentId) {
    throw new Error("Dữ liệu API không khớp chain/deployment đã cấu hình.");
  }
}

function assertSync(sync: FixtureContext["sync"]) {
  if (sync && (!["synced", "lagging", "not_ready"].includes(sync.status) ||
      (sync.lagSeconds !== null && (typeof sync.lagSeconds !== "string" || !/^(0|[1-9]\d*)$/.test(sync.lagSeconds))) ||
      (sync.lagBlocks != null && (typeof sync.lagBlocks !== "string" || !/^(0|[1-9]\d*)$/.test(sync.lagBlocks))))) {
    throw new Error("Thông tin đồng bộ API sai cấu trúc.");
  }
}

function assertContext(context: FixtureContext, pinned?: FixtureContext) {
  assertScope(context);
  assertSync(context.sync);
  if (typeof context.asOfBlock !== "string" || !/^(0|[1-9]\d*)$/.test(context.asOfBlock) ||
      !isHash32(context.asOfBlockHash) || typeof context.snapshotRevision !== "string" || !context.snapshotRevision ||
      (pinned && (context.asOfBlock !== pinned.asOfBlock || context.asOfBlockHash !== pinned.asOfBlockHash || context.snapshotRevision !== pinned.snapshotRevision))) {
    throw new Error("Snapshot API không khớp hoặc đã thay đổi khi phân trang. Tải lại từ trang đầu.");
  }
}

function assertProposalId(id: string) {
  if (!isUint256(id)) throw new Error("Proposal ID phải là uint256 thập phân canonical.");
}

function isHash32(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
}

function isProposalAddress(value: unknown): value is string {
  return typeof value === "string" && isAddress(value, { strict: false }) && !/^0x0{40}$/i.test(value);
}

function isCreatedProvenance(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { blockNumber, blockHash, transactionHash, transactionIndex, logIndex } = value as Record<string, unknown>;
  return Object.keys(value).length === 5 && isHash32(blockHash) && isHash32(transactionHash) &&
    [blockNumber, transactionIndex, logIndex].every(field => typeof field === "string" && /^(0|[1-9][0-9]*)$/.test(field));
}

function assertProposal(value: unknown, source: "chain" | "fixture", prefix = ""): asserts value is ProposalCollection["proposals"][number] {
  const invalid = () => { throw new Error(prefix + "Proposal API sai cấu trúc."); };
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const proposal = value as ProposalCollection["proposals"][number];
  if (!isUint256(proposal.proposalId) || !isHash32(proposal.requestId) ||
      !isProposalAddress(proposal.proposer) || !isProposalAddress(proposal.recipient) ||
      !isUint256(proposal.amount) || proposal.amount === "0" ||
      typeof proposal.description !== "string" || !isHash32(proposal.descriptionHash) ||
      (proposal.title !== null && typeof proposal.title !== "string") ||
      (proposal.body !== null && typeof proposal.body !== "string") ||
      !proposalStatuses.includes(proposal.state) ||
      !isUint256(proposal.snapshot) || !isUint256(proposal.deadline) || BigInt(proposal.deadline) < BigInt(proposal.snapshot)) return invalid();

  if (!Array.isArray(proposal.targets) || proposal.targets.length !== 1 || !proposal.targets.every(isProposalAddress) ||
      !Array.isArray(proposal.values) || proposal.values.length !== 1 || proposal.values[0] !== "0" ||
      !Array.isArray(proposal.calldatas) || proposal.calldatas.length !== 1 ||
      typeof proposal.calldatas[0] !== "string" || !/^0x[0-9a-f]{200}$/i.test(proposal.calldatas[0])) return invalid();

  const votes = proposal.votes;
  if (!votes || typeof votes !== "object" || Array.isArray(votes) ||
      !isUint256(votes.against) || !isUint256(votes.for) || !isUint256(votes.abstain) ||
      (votes.quorum !== null && !isUint256(votes.quorum))) return invalid();
  const operation = proposal.operation;
  if (operation !== null && (!operation || typeof operation !== "object" || Array.isArray(operation) ||
      !isUint256(operation.eta) || !("queuedAt" in operation) || !isUint256(operation.queuedAt) ||
      !("operationId" in operation) || !isHash32(operation.operationId) ||
      !("predecessor" in operation) || !isHash32(operation.predecessor) || !("salt" in operation) || !isHash32(operation.salt) ||
      !["Waiting", "Ready", "Done", "Canceled"].includes(operation.status))) return invalid();
  const transactions = proposal.transactions;
  const transactionKinds = ["created", "queued", "executed", "canceled"];
  if (!transactions || typeof transactions !== "object" || Array.isArray(transactions) ||
      transactionKinds.some((key) => !(key in transactions)) ||
      Object.entries(transactions).some(([key, hash]) => !transactionKinds.includes(key) || (hash !== null && !isHash32(hash)))) return invalid();

  // The loader selects the source. A response cannot opt out by claiming synthetic provenance.
  if (source === "chain") {
    const payload = value as Record<string, unknown>;
    if (payload.stateSource !== "contract" || !isCreatedProvenance(payload.created) ||
        !isHash32(transactions.created)) return invalid();
  }
}

function assertTransfer(item: Transfer) {
  if (!item || typeof item.from !== "string" || !isAddress(item.from) || typeof item.to !== "string" || !isAddress(item.to) ||
      !["in", "out", "self"].includes(item.direction) || !isUint256(item.amount) ||
      [item.blockNumber, item.logIndex, item.transactionIndex].some((value) => typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) ||
      !isHash32(item.transactionHash) || (item.proposalId !== null && !isUint256(item.proposalId)) ||
      (item.requestId != null && !isHash32(item.requestId)) ||
      (item.blockHash !== undefined && !isHash32(item.blockHash))) throw new Error("Transfer API sai cấu trúc.");
}

function assertVote(item: Vote, proposalId: string) {
  if (!item || item.proposalId !== proposalId || typeof item.voter !== "string" || !isAddress(item.voter) ||
      ![0, 1, 2].includes(item.support) || !isUint256(item.weight) ||
      [item.blockNumber, item.transactionIndex, item.logIndex].some((value) => typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) ||
      !isHash32(item.blockHash) || !isHash32(item.transactionHash) ||
      typeof item.reason !== "string") throw new Error("Phiếu API sai cấu trúc.");
}

export async function loadHealth(signal?: AbortSignal): Promise<Health> {
  const response = await request("health", snapshotQuery(), signal);
  const body = await response.json() as Health & { error?: { code: string; message: string } };
  if (body.error) throw new ApiError(response.status, body.error.code, body.error.message);
  // BE05 intentionally returns the health data envelope with 503 when unavailable.
  if (!body.data || !["ok", "degraded", "unavailable"].includes(body.data.status) ||
      [body.data.database, body.data.indexer, body.data.publication].some((value) => value !== undefined && typeof value !== "string") ||
      (body.data.projectionLagBlocks != null && (typeof body.data.projectionLagBlocks !== "string" || !/^(0|[1-9]\d*)$/.test(body.data.projectionLagBlocks))))
    throw new Error("Health API sai cấu trúc.");
  if (body.context) {
    assertScope(body.context);
    assertSync(body.context.sync);
    if (body.context.asOfBlock === null || body.context.asOfBlockHash === null) {
      if (body.context.asOfBlock !== null || body.context.asOfBlockHash !== null || body.data.status !== "unavailable")
        throw new Error("Health API có snapshot H/hash không nhất quán.");
    } else assertContext(body.context as FixtureContext);
  }
  return body;
}

export async function loadProposals(signal?: AbortSignal, filters: ProposalFilters = {}): Promise<ProposalCollection> {
  if (filters.proposalId !== undefined) assertProposalId(filters.proposalId);
  if (filters.state !== undefined && !proposalStatuses.includes(filters.state)) throw new Error("State proposal không hợp lệ.");
  if (!apiBaseUrl) {
    const fixture = await loadProposalFixtures();
    fixture.proposals.forEach(item => assertProposal(item, "fixture"));
    if (!filters.state && !filters.proposalId) return fixture;
    const proposals = fixture.proposals.filter((item) => (!filters.state || item.state === filters.state) && (!filters.proposalId || item.proposalId === filters.proposalId));
    return { ...fixture, proposals, totalCount: proposals.length, pageSizes: [proposals.length] };
  }
  const all: ProposalCollection["proposals"] = [];
  const pageSizes: number[] = [];
  const cursors = new Set<string>();
  let context: FixtureContext | undefined = filters.context;
  let cursor: string | null = null;
  let totalCount: number | undefined;
  do {
    const query = snapshotQuery(context);
    query.set("limit", "20");
    if (filters.state) query.set("state", filters.state);
    if (filters.proposalId) query.set("proposalId", filters.proposalId);
    if (cursor) query.set("cursor", cursor);
    const page = await get("proposals", query, signal) as { context: FixtureContext; data: ProposalCollection["proposals"]; pagination: { totalCount: number; nextCursor: string | null } };
    assertContext(page.context, context);
    if (!Array.isArray(page.data) || !page.pagination || page.data.length > 20 || !Number.isSafeInteger(page.pagination.totalCount) || page.pagination.totalCount < 0) {
      throw new Error("Trang API proposal sai cấu trúc.");
    }
    page.data.forEach(item => assertProposal(item, "chain", "Trang API proposal sai cấu trúc. "));
    context ??= page.context;
    totalCount ??= page.pagination.totalCount;
    if (page.pagination.totalCount !== totalCount) throw new Error("Tổng số proposal thay đổi giữa các trang.");
    all.push(...page.data);
    pageSizes.push(page.data.length);
    cursor = page.pagination.nextCursor;
    if (cursor && (typeof cursor !== "string" || cursors.has(cursor) || page.data.length === 0)) throw new Error("Cursor proposal bị lặp hoặc không tiến tới trang tiếp theo.");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  if (new Set(all.map((item) => item.proposalId)).size !== all.length || all.length !== totalCount ||
      all.some((item) => (filters.state && item.state !== filters.state) || (filters.proposalId && item.proposalId !== filters.proposalId)))
    throw new Error("Proposal API bị trùng hoặc thiếu mục hoặc sai bộ lọc.");
  return { context: context!, proposals: all, totalCount, pageSizes };
}

export async function loadProposalDetail(id: string, context: FixtureContext, signal?: AbortSignal): Promise<ProposalCollection["proposals"][number]> {
  assertProposalId(id);
  if (!apiBaseUrl) {
    const fixture = await loadProposalFixtures();
    const proposal = fixture.proposals.find((item) => item.proposalId === id);
    if (!proposal) throw new ApiError(404, "PROPOSAL_NOT_FOUND", "Proposal không tồn tại.");
    assertProposal(proposal, "fixture");
    return proposal;
  }
  const response = await get(`proposals/${id}`, snapshotQuery(context), signal) as { context: FixtureContext; data: ProposalCollection["proposals"][number] };
  assertContext(response.context, context);
  assertProposal(response.data, "chain", "Chi tiết proposal API sai cấu trúc. ");
  if (response.data.proposalId !== id) throw new Error("Chi tiết proposal API sai cấu trúc.");
  return response.data;
}

export async function loadVotes(id: string, context: FixtureContext, signal?: AbortSignal): Promise<Vote[]> {
  assertProposalId(id);
  if (!apiBaseUrl) throw new Error("Lịch sử phiếu BE05 chỉ có ở chế độ API.");
  const votes: Vote[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  let count: number | undefined;
  do {
    const query = snapshotQuery(context);
    query.set("limit", "20");
    if (cursor) query.set("cursor", cursor);
    const page = await get(`proposals/${id}/votes`, query, signal) as { context: FixtureContext; data: Vote[]; pagination: { totalCount: number; nextCursor: string | null } };
    assertContext(page.context, context);
    if (!Array.isArray(page.data) || page.data.length > 20 || !page.pagination || !Number.isSafeInteger(page.pagination.totalCount) || page.pagination.totalCount < 0) throw new Error("Trang phiếu API sai cấu trúc.");
    page.data.forEach((vote) => assertVote(vote, id));
    count ??= page.pagination.totalCount;
    if (count !== page.pagination.totalCount) throw new Error("Tổng số phiếu thay đổi giữa các trang.");
    votes.push(...page.data);
    cursor = page.pagination.nextCursor;
    if (cursor && (typeof cursor !== "string" || cursors.has(cursor) || page.data.length === 0)) throw new Error("Cursor phiếu bị lặp hoặc không tiến tới trang tiếp theo.");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  if (votes.length !== count || new Set(votes.map((vote) => `${vote.blockHash}:${vote.logIndex}`)).size !== votes.length ||
      new Set(votes.map((vote) => vote.voter.toLowerCase())).size !== votes.length) throw new Error("Phiếu API bị trùng hoặc thiếu mục.");
  return votes;
}

export async function loadProposalSnapshot(listItem: ProposalCollection["proposals"][number], context: FixtureContext, signal?: AbortSignal) {
  const [detail, votes, transfers] = await Promise.all([
    loadProposalDetail(listItem.proposalId, context, signal),
    loadVotes(listItem.proposalId, context, signal),
    loadTransfers(context, signal, { proposalId: listItem.proposalId }),
  ]);
  if (JSON.stringify(detail) !== JSON.stringify(listItem)) throw new Error("Chi tiết proposal không khớp danh sách tại cùng snapshot.");
  const totals = [0n, 0n, 0n];
  for (const vote of votes) totals[vote.support] += BigInt(vote.weight);
  if (!detail.votes || totals[0].toString() !== detail.votes.against || totals[1].toString() !== detail.votes.for || totals[2].toString() !== detail.votes.abstain)
    throw new Error("Tổng phiếu detail không khớp lịch sử phiếu tại cùng snapshot.");
  if (transfers.some((item) => item.proposalId !== detail.proposalId || (item.requestId != null && item.requestId !== detail.requestId)))
    throw new Error("Transfer không khớp proposal tại cùng snapshot.");
  return { proposal: detail, votes, transfers };
}

function isUint256(value: unknown): value is string {
  return typeof value === "string" && /^(0|[1-9]\d*)$/.test(value) && value.length <= 78 && BigInt(value) < 1n << 256n;
}

export async function loadSummary(context?: FixtureContext, signal?: AbortSignal): Promise<Summary> {
  const response = apiBaseUrl
    ? await get("summary", snapshotQuery(context), signal) as { context: FixtureContext; data: Omit<Summary, "context"> }
    : summaryFixture;
  if (apiBaseUrl) assertContext(response.context, context);
  const data = response.data;
  const governance = data?.governance;
  if (!data?.treasury?.token || !governance?.govToken || !data.proposalCounts?.byState ||
      [data.treasury.address, data.treasury.token.address, governance.governor, governance.timelock, governance.govToken.address]
        .some((value) => typeof value !== "string" || !isAddress(value)) ||
      !Array.isArray(data.recentActivity) || !Number.isSafeInteger(data.proposalCounts.total) ||
      [data.treasury.balance, data.treasury.totalIn, data.treasury.totalOut]
        .some((value) => typeof value !== "string" || !/^(0|[1-9]\d*)$/.test(value)) ||
      [governance.proposalThreshold, governance.totalSupply, governance.votingDelay, governance.votingPeriod,
        governance.timelockDelay, governance.quorumNumerator, governance.quorumDenominator].some((value) => !isUint256(value)) ||
      typeof governance.clockMode !== "string" || !governance.clockMode.trim() ||
      BigInt(governance.quorumDenominator) === 0n || BigInt(governance.quorumNumerator) > BigInt(governance.quorumDenominator))
    throw new Error("Summary API sai cấu trúc.");
  data.recentActivity.forEach(assertTransfer);
  if (apiBaseUrl && deployment && (data.treasury.address.toLowerCase() !== deployment.treasury.toLowerCase() ||
      response.data.treasury.token.address.toLowerCase() !== deployment.budToken.toLowerCase() ||
      response.data.governance.governor.toLowerCase() !== deployment.governor.toLowerCase() ||
      response.data.governance.timelock.toLowerCase() !== deployment.timelock.toLowerCase() ||
      response.data.governance.govToken.address.toLowerCase() !== deployment.govToken.toLowerCase())) {
    throw new Error("Địa chỉ contract trong API không khớp deployment đã cấu hình.");
  }
  return { context: response.context, ...response.data };
}

export async function loadTransfers(context?: FixtureContext, signal?: AbortSignal, filters: TransferFilters = {}): Promise<Transfer[]> {
  if (filters.proposalId !== undefined) assertProposalId(filters.proposalId);
  if (filters.direction !== undefined && !["in", "out", "self"].includes(filters.direction)) throw new Error("Direction Transfer không hợp lệ.");
  if (!apiBaseUrl) {
    return [...transfersPage1.data, ...transfersPage2.data].filter((item) => (!filters.direction || item.direction === filters.direction) && (!filters.proposalId || item.proposalId === filters.proposalId));
  }
  const all: Transfer[] = [];
  const cursors = new Set<string>();
  let pinned = context;
  let cursor: string | null = null;
  let count: number | undefined;
  do {
    const query = snapshotQuery(pinned);
    query.set("limit", "20");
    if (filters.direction) query.set("direction", filters.direction);
    if (filters.proposalId) query.set("proposalId", filters.proposalId);
    if (cursor) query.set("cursor", cursor);
    const response = await get("treasury/transfers", query, signal) as { context: FixtureContext; data: Transfer[]; pagination: { totalCount: number; nextCursor: string | null } };
    assertContext(response.context, pinned);
    pinned ??= response.context;
    if (!Array.isArray(response.data) || response.data.length > 20 || !response.pagination || !Number.isSafeInteger(response.pagination.totalCount) || response.pagination.totalCount < 0) throw new Error("Lịch sử Treasury sai cấu trúc.");
    response.data.forEach(assertTransfer);
    count ??= response.pagination.totalCount;
    if (response.pagination.totalCount !== count) throw new Error("Tổng Transfer thay đổi giữa các trang.");
    all.push(...response.data);
    cursor = response.pagination.nextCursor;
    if (cursor && (typeof cursor !== "string" || cursors.has(cursor) || response.data.length === 0)) throw new Error("Cursor Transfer bị lặp hoặc không tiến tới trang tiếp theo.");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  if (new Set(all.map((item) => `${item.blockNumber}:${item.logIndex}`)).size !== all.length || all.length !== count ||
      all.some((item) => (filters.direction && item.direction !== filters.direction) || (filters.proposalId && item.proposalId !== filters.proposalId)))
    throw new Error("Lịch sử Treasury bị trùng, thiếu hoặc sai bộ lọc.");
  return all;
}

export async function loadTreasurySnapshot(context: FixtureContext, signal?: AbortSignal) {
  const [summary, transfers] = await Promise.all([loadSummary(context, signal), loadTransfers(context, signal)]);
  const incoming = transfers.filter((item) => item.direction === "in").reduce((sum, item) => sum + BigInt(item.amount), 0n);
  const outgoing = transfers.filter((item) => item.direction === "out").reduce((sum, item) => sum + BigInt(item.amount), 0n);
  if (incoming.toString() !== summary.treasury.totalIn || outgoing.toString() !== summary.treasury.totalOut ||
      JSON.stringify(summary.recentActivity.map((item) => [item.transactionHash, item.logIndex])) !==
      JSON.stringify(transfers.slice(0, 5).map((item) => [item.transactionHash, item.logIndex])))
    throw new Error("Summary Treasury không khớp lịch sử Transfer tại cùng snapshot.");
  return { summary, transfers };
}
