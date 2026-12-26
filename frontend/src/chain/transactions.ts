import { decodeErrorResult, decodeEventLog, decodeFunctionData, encodeAbiParameters, encodeFunctionData, isAddress, keccak256, parseAbiParameters, parseUnits, toHex, type Abi, type Address, type Hash, type Hex, type TransactionReceipt } from "viem";
import governorAbiJson from "../abi/BudgetGovernor.json";
import treasuryAbiJson from "../abi/Treasury.json";
import type { Proposal, FixtureContext } from "../data/proposals";
import { deployment } from "./config";
import { publicClient, tokenAbi } from "./wallet";
import type { WalletSession } from "./wallet";
import { walletErrorCode } from "./walletProviders";

export const governorAbi = governorAbiJson as Abi;
export const treasuryAbi = treasuryAbiJson as Abi;

export const UINT256_MAX = (1n << 256n) - 1n;

export function parseBUD(amount: string): bigint {
  if (!/^(0|[1-9]\d*)(\.\d{1,18})?$/.test(amount)) throw new Error("Số BUD cần tối đa 18 chữ số thập phân, không dùng ký hiệu khoa học.");
  const value = parseUnits(amount, 18);
  if (value <= 0n) throw new Error("Số BUD phải lớn hơn 0.");
  if (value > UINT256_MAX) throw new Error("Số BUD vượt giới hạn uint256.");
  return value;
}
export type TransactionPhase = "idle" | "signing" | "submitted" | "confirming" | "success" | "rejected" | "reverted" | "replaced" | "unresolved" | "error";

export class ReceiptRevertedError extends Error {
  readonly receipt: TransactionReceipt;
  constructor(receipt: TransactionReceipt) {
    super("Giao dịch đã lên chain nhưng bị revert.");
    this.receipt = receipt;
  }
}

export class TransactionReplacedError extends Error {
  constructor() { super("Giao dịch đã bị hủy hoặc thay bằng thao tác khác trong ví. Chưa xác nhận intent ban đầu; không gửi lại."); }
}

export function isWalletRejection(cause: unknown): boolean {
  let current = cause;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const error = current as { code?: number; cause?: unknown; shortMessage?: string; message?: string };
    if (walletErrorCode(error) === 4001 || /user rejected|user denied/i.test(error.shortMessage ?? error.message ?? "")) return true;
    current = error.cause;
  }
  return false;
}

export function assertWritable(account: Address | null, chainId: number | null, context?: FixtureContext, snapshotSignal?: AbortSignal) {
  snapshotSignal?.throwIfAborted();
  if (context?.sync?.status === "not_ready") throw new Error("API chưa sẵn sàng. Tải dữ liệu canonical mới trước khi thao tác.");
  if (!deployment || !publicClient) throw new Error("Chưa cấu hình deployment thật trong .env.");
  if (!account) throw new Error("Hãy kết nối ví trước.");
  if (chainId !== deployment.chainId) throw new Error("Ví đang ở sai mạng.");
  if (!context || context.dataKind !== "chain") throw new Error("Dữ liệu fixture không cho phép gửi giao dịch.");
  if (context.chainId !== String(deployment.chainId) || context.deploymentId !== deployment.deploymentId) {
    throw new Error("Dữ liệu API không khớp deployment đã cấu hình.");
  }
}

export async function sendGovernor(session: WalletSession, functionName: string, args: readonly unknown[]): Promise<Hash> {
  await verifyDeployment();
  if (!deployment) throw new Error("Thiếu cấu hình deployment.");
  const data = encodeFunctionData({ abi: governorAbi, functionName, args });
  return session.send(deployment.governor, data);
}

export async function verifyDeployment(): Promise<void> {
  if (!deployment || !publicClient) throw new Error("Thiếu cấu hình deployment.");
  const [rpcChainId, governorCode, treasuryCode, govCode, budCode, timelockCode, governorTreasury, governorToken, governorTimelock, treasuryToken] = await Promise.all([
    publicClient.getChainId(),
    publicClient.getBytecode({ address: deployment.governor }),
    publicClient.getBytecode({ address: deployment.treasury }),
    publicClient.getBytecode({ address: deployment.govToken }),
    publicClient.getBytecode({ address: deployment.budToken }),
    publicClient.getBytecode({ address: deployment.timelock }),
    publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "treasury" }),
    publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "token" }),
    publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "timelock" }),
    publicClient.readContract({ address: deployment.treasury, abi: treasuryAbi, functionName: "budgetToken" }),
  ]);
  if (rpcChainId !== deployment.chainId || !governorCode || governorCode === "0x" || !treasuryCode || treasuryCode === "0x" || !govCode || govCode === "0x" || !budCode || budCode === "0x" || !timelockCode || timelockCode === "0x" ||
      String(governorTreasury).toLowerCase() !== deployment.treasury.toLowerCase() ||
      String(governorToken).toLowerCase() !== deployment.govToken.toLowerCase() ||
      String(governorTimelock).toLowerCase() !== deployment.timelock.toLowerCase() ||
      String(treasuryToken).toLowerCase() !== deployment.budToken.toLowerCase()) {
    throw new Error("RPC hoặc địa chỉ contract không khớp deployment đã cấu hình.");
  }
}

export async function waitForReceipt(hash: Hash, client = publicClient, onEffectiveHash?: (hash: Hash) => void): Promise<TransactionReceipt> {
  if (!client) throw new Error("Thiếu RPC để kiểm tra giao dịch.");
  let effectiveHash = hash;
  let changedAction = false;
  let invalidReplacement = false;
  const receipt = await client.waitForTransactionReceipt({
    hash,
    onReplaced: ({ reason, replacedTransaction, transaction, transactionReceipt }) => {
      if (reason !== "repriced") { changedAction = true; return; }
      // A fee bump is the same intent only if its transaction identity
      // matches. The reason string alone is not evidence.
      if (changedAction || invalidReplacement
        || replacedTransaction?.hash?.toLowerCase() !== effectiveHash.toLowerCase()
        || !transaction?.hash || transactionReceipt?.transactionHash?.toLowerCase() !== transaction.hash.toLowerCase()
        || !transaction.from || transaction.from.toLowerCase() !== replacedTransaction.from?.toLowerCase()
        || transaction.to?.toLowerCase() !== replacedTransaction.to?.toLowerCase()
        || transaction.input === undefined || transaction.input !== replacedTransaction.input
        || transaction.value === undefined || transaction.value !== replacedTransaction.value
        || transaction.nonce === undefined || transaction.nonce !== replacedTransaction.nonce) {
        invalidReplacement = true;
        return;
      }
      effectiveHash = transaction.hash;
      onEffectiveHash?.(effectiveHash);
    },
  });
  if (changedAction) throw new TransactionReplacedError();
  if (invalidReplacement || receipt.transactionHash.toLowerCase() !== effectiveHash.toLowerCase()) {
    throw new Error("Receipt hoặc replacement không xác minh được cùng giao dịch và intent.");
  }
  if (receipt.status === "reverted") throw new ReceiptRevertedError(receipt);
  if (receipt.status !== "success") throw new Error("Receipt chưa xác định kết quả giao dịch.");
  return receipt;
}

export function receiptHasEvent(receipt: { logs: readonly { address: Address; data: Hex; topics: readonly Hex[] }[] }, emitter: Address, abi: Abi, name: string, matches: (args: Record<string, unknown>) => boolean) {
  return receipt.logs.some((log) => {
    if (log.address.toLowerCase() !== emitter.toLowerCase()) return false;
    try {
      const event = decodeEventLog({ abi, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
      return event.eventName === name && event.args !== undefined && !Array.isArray(event.args) && matches(event.args as unknown as Record<string, unknown>);
    } catch { return false; }
  });
}

type TokenIntent = { token: Address; account: Address } & (
  { kind: "transfer"; recipient: Address; amount: bigint } | { kind: "delegate"; delegatee: Address }
);

export function verifyTokenOutcome(receipt: Pick<TransactionReceipt, "status" | "to" | "from" | "logs">, intent: TokenIntent) {
  if (receipt.status !== "success") throw new Error("Giao dịch đã lên chain nhưng bị revert.");
  if (receipt.to?.toLowerCase() !== intent.token.toLowerCase() || receipt.from.toLowerCase() !== intent.account.toLowerCase())
    throw new Error("Receipt không thuộc token và tài khoản đã gửi.");
  const matches = intent.kind === "transfer"
    ? receiptHasEvent(receipt, intent.token, tokenAbi, "Transfer", (args) =>
      String(args.from).toLowerCase() === intent.account.toLowerCase() && String(args.to).toLowerCase() === intent.recipient.toLowerCase() && args.value === intent.amount)
    : receiptHasEvent(receipt, intent.token, tokenAbi, "DelegateChanged", (args) =>
      String(args.delegator).toLowerCase() === intent.account.toLowerCase() && String(args.toDelegate).toLowerCase() === intent.delegatee.toLowerCase());
  if (!matches) throw new Error(intent.kind === "transfer"
    ? "Receipt thiếu Transfer khớp token, ví, người nhận và số BUD."
    : "Receipt thiếu DelegateChanged khớp token, ví và delegatee.");
}

export interface ProposalEligibility {
  clock: bigint;
  timepoint: bigint;
  threshold: bigint;
  votes: bigint;
  eligible: boolean;
}

export async function readProposalEligibility(account: Address): Promise<ProposalEligibility> {
  await verifyDeployment();
  if (!publicClient || !deployment) throw new Error("Thiếu cấu hình deployment.");
  const [rawClock, rawThreshold] = await Promise.all([
    publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "clock" }),
    publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "proposalThreshold" }),
  ]);
  const clock = BigInt(String(rawClock));
  const threshold = BigInt(String(rawThreshold));
  if (clock === 0n) throw new Error("Chưa có checkpoint quá khứ để kiểm tra voting power.");
  const timepoint = clock - 1n;
  const rawVotes = await publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "getVotes", args: [account, timepoint] });
  const votes = BigInt(String(rawVotes));
  return { clock, timepoint, threshold, votes, eligible: votes >= threshold };
}

export async function assertCanPropose(account: Address): Promise<void> {
  const { eligible } = await readProposalEligibility(account);
  if (!eligible) throw new Error("Chưa đủ voting power đã delegate tại checkpoint quá khứ để tạo proposal.");
}

export function proposalIdForActions(targets: readonly Address[], values: readonly bigint[], calldatas: readonly Hex[], descriptionHash: Hex): string {
  return BigInt(keccak256(encodeAbiParameters(
    parseAbiParameters("address[], uint256[], bytes[], bytes32"),
    [targets, values, calldatas, descriptionHash],
  ))).toString();
}

export function originalActions(proposal: Proposal, treasury: Address): [Address[], bigint[], Hex[], Hex] {
  if (proposal.targets?.length !== 1 || proposal.values?.length !== 1 || proposal.calldatas?.length !== 1 ||
      !isAddress(proposal.targets[0]) || proposal.targets[0].toLowerCase() !== treasury.toLowerCase() ||
      proposal.values[0] !== "0" || !/^0x[0-9a-f]{200}$/i.test(proposal.calldatas[0]) ||
      proposal.descriptionHash !== keccak256(toHex(proposal.description))) {
    throw new Error("Payload proposal không khớp Treasury/description gốc. Không thể gửi giao dịch.");
  }
  try {
    const decoded = decodeFunctionData({ abi: treasuryAbi, data: proposal.calldatas[0] as Hex });
    if (decoded.functionName !== "disburse" || !decoded.args || String(decoded.args[0]).toLowerCase() !== proposal.requestId.toLowerCase() ||
        String(decoded.args[1]).toLowerCase() !== proposal.recipient.toLowerCase() || String(decoded.args[2]) !== proposal.amount) {
      throw new Error("Payload disburse không khớp proposal.");
    }
  } catch { throw new Error("Payload disburse không khớp proposal."); }
  const id = proposalIdForActions([proposal.targets[0]], [0n], [proposal.calldatas[0] as Hex], proposal.descriptionHash as Hex);
  if (id !== proposal.proposalId) throw new Error("Proposal ID không khớp payload gốc.");
  return [[proposal.targets[0]], [0n], [proposal.calldatas[0] as Hex], proposal.descriptionHash as Hex];
}

export function validateProposalFields(title: string, body: string, recipient: string, amount: string, treasury?: string): { title: string | null; body: string | null; recipient: string | null; amount: string | null } {
  const titleLength = Array.from(title).length;
  const bodyLength = Array.from(body).length;
  let amountError: string | null = null;
  try { parseBUD(amount); }
  catch (cause) { amountError = cause instanceof Error ? cause.message : "Số BUD không hợp lệ."; }
  return {
    title: titleLength < 5 || titleLength > 120 ? "Tiêu đề cần 5–120 ký tự." : null,
    body: bodyLength < 20 || bodyLength > 2000 ? "Mô tả cần 20–2.000 ký tự." : null,
    recipient: !isAddress(recipient) || /^0x0{40}$/i.test(recipient) || recipient.toLowerCase() === treasury?.toLowerCase() ? "Địa chỉ nhận không hợp lệ." : null,
    amount: amountError,
  };
}

export function validateProposalForm(title: string, body: string, recipient: string, amount: string, treasury?: string): string | null {
  const errors = validateProposalFields(title, body, recipient, amount, treasury);
  return errors.title ?? errors.body ?? errors.recipient ?? errors.amount;
}

export function buildProposal(title: string, body: string, recipient: Address, amount: string, requestId: Hex, treasury: Address) {
  const error = validateProposalForm(title, body, recipient, amount, treasury);
  if (error) throw new Error(error);
  if (!/^0x[0-9a-f]{64}$/i.test(requestId)) throw new Error("Request ID phải là bytes32.");
  const description = JSON.stringify({ version: 1, title, body });
  const calldata = encodeFunctionData({ abi: treasuryAbi, functionName: "disburse", args: [requestId, recipient, parseBUD(amount)] });
  return { targets: [treasury], values: [0n], calldatas: [calldata], description };
}

export function newRequestId(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export function proposalIdFromReceipt(logs: readonly { address: Address; data: Hex; topics: readonly Hex[] }[], governor: Address, expectedId: string): string | null {
  for (const log of logs) {
    if (log.address.toLowerCase() !== governor.toLowerCase()) continue;
    try {
      const event = decodeEventLog({ abi: governorAbi, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
      if (event.eventName === "ProposalCreated" && event.args && typeof event.args === "object" && "proposalId" in event.args) {
        if (String(event.args.proposalId) === expectedId) return expectedId;
      }
    } catch { /* Unrelated contract log. */ }
  }
  return null;
}

export function transactionErrorMessage(cause: unknown): string {
  if (isWalletRejection(cause)) return "Bạn đã từ chối ký trong ví. Nội dung form vẫn được giữ lại.";
  let current: unknown = cause;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const error = current as { code?: number; data?: unknown; cause?: unknown; shortMessage?: string; message?: string };
    if (typeof error.data === "string" && /^0x[0-9a-f]{8,}$/i.test(error.data)) {
      try {
        const decoded = decodeErrorResult({ abi: [...governorAbi, ...treasuryAbi], data: error.data as Hex });
        const messages: Record<string, string> = {
          InvalidTarget: "Proposal phải gửi tới Treasury đã cấu hình.",
          InvalidNativeValue: "Proposal không được gửi native token.",
          InvalidCalldata: "Calldata disburse không hợp lệ.",
          InvalidRecipient: "Địa chỉ nhận không hợp lệ.",
          InvalidAmount: "Số BUD không hợp lệ.",
          InsufficientBudget: "Treasury chưa đủ BUD. Có thể nạp thêm rồi thử lại.",
          RequestAlreadyPaid: "Khoản chi này đã được thanh toán.",
        };
        return messages[decoded.errorName] ?? `Contract từ chối giao dịch: ${decoded.errorName}.`;
      } catch { /* The wallet may return an undecodable provider error. */ }
    }
    current = error.cause;
  }
  const error = cause as { shortMessage?: string; message?: string } | null;
  return error?.shortMessage ?? error?.message ?? "Giao dịch không thành công.";
}
