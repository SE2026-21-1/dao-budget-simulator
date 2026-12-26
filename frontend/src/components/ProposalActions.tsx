import { useEffect, useState } from "react";
import { parseAbi, type Address } from "viem";
import { deployment } from "../chain/config";
import { useWallet, pastVotingPower, publicClient, walletSession } from "../chain/wallet";
import TokenAmount from "./TokenAmount";
import { assertWritable, governorAbi, sendGovernor, treasuryAbi } from "../chain/transactions";
import { preflightGovernanceAction, verifyGovernanceOutcome, type GovernanceAction, type GovernanceReads } from "../chain/governanceActions";
import { useTransaction } from "../chain/useTransaction";
import type { FixtureContext, Proposal } from "../data/proposals";
import TransactionStatus from "./TransactionStatus";

const timelockAbi = parseAbi([
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function getOperationState(bytes32 operationId) view returns (uint8)",
  "function getTimestamp(bytes32 operationId) view returns (uint256)",
]);

const reads: GovernanceReads = {
  state: async (id, blockNumber) => Number(await publicClient!.readContract({ address: deployment!.governor, abi: governorAbi, functionName: "state", args: [id], blockNumber })),
  hasVoted: async (id, account, blockNumber) => Boolean(await publicClient!.readContract({ address: deployment!.governor, abi: governorAbi, functionName: "hasVoted", args: [id, account], blockNumber })),
  votingPower: (account, snapshot) => pastVotingPower(account, String(snapshot)),
  timestamp: async () => (await publicClient!.getBlock()).timestamp,
  role: async (contract, role, account) => Boolean(await publicClient!.readContract({ address: deployment![contract], abi: contract === "treasury" ? treasuryAbi : timelockAbi, functionName: "hasRole", args: [role, account] })),
  operationState: async (id, blockNumber) => Number(await publicClient!.readContract({ address: deployment!.timelock, abi: timelockAbi, functionName: "getOperationState", args: [id], blockNumber })),
  operationTimestamp: async (id, blockNumber) => BigInt(String(await publicClient!.readContract({ address: deployment!.timelock, abi: timelockAbi, functionName: "getTimestamp", args: [id], blockNumber }))),
  proposalEta: async (id, blockNumber) => BigInt(String(await publicClient!.readContract({ address: deployment!.governor, abi: governorAbi, functionName: "proposalEta", args: [id], blockNumber }))),
  paid: async (id, blockNumber) => Boolean(await publicClient!.readContract({ address: deployment!.treasury, abi: treasuryAbi, functionName: "paidRequests", args: [id], blockNumber })),
};

export default function ProposalActions({ proposal, context, snapshotSignal, onConfirmed }: { proposal: Proposal; context: FixtureContext; snapshotSignal: AbortSignal; onConfirmed: () => void }) {
  const wallet = useWallet();
  const transaction = useTransaction(`proposal:${context.chainId}:${context.deploymentId}:${proposal.proposalId}`, {
    scope: `${context.dataKind}:${context.chainId}:${context.deploymentId}:${deployment?.chainId}:${deployment?.deploymentId}:${deployment?.governor}:${wallet.account?.toLowerCase()}:${wallet.chainId}`,
    onReceipt: onConfirmed,
  });
  const [support, setSupport] = useState("1");
  const [eligibility, setEligibility] = useState<{ key: string; voted: boolean | null; power: bigint | null; error: string | null }>();
  const writable = Boolean(!snapshotSignal.aborted && context.sync?.status !== "not_ready" && context.dataKind === "chain" && deployment && context.chainId === String(deployment.chainId) && context.deploymentId === deployment.deploymentId && wallet.account && wallet.chainId === deployment.chainId);
  const readKey = `${wallet.account}:${wallet.chainId}:${proposal.proposalId}:${proposal.snapshot}:${context.asOfBlock}:${context.asOfBlockHash}:${context.snapshotRevision}:${transaction.phase === "success" ? transaction.hash : ""}:${writable}`;
  const hasVoted = eligibility?.key === readKey ? eligibility.voted : null;
  const snapshotPower = eligibility?.key === readKey ? eligibility.power : null;
  const readError = eligibility?.key === readKey ? eligibility.error : null;

  useEffect(() => {
    if (!writable || !deployment || !publicClient || !wallet.account) return;
    let active = true;
    Promise.all([
      publicClient.readContract({ address: deployment.governor, abi: governorAbi, functionName: "hasVoted", args: [BigInt(proposal.proposalId), wallet.account] }) as Promise<boolean>,
      publicClient.getBlock(),
    ]).then(async ([voted, block]) => {
      const power = block.timestamp > BigInt(proposal.snapshot) ? await pastVotingPower(wallet.account as Address, proposal.snapshot) : null;
      if (active) setEligibility({ key: readKey, voted, power, error: null });
    }).catch(() => { if (active) setEligibility({ key: readKey, voted: null, power: null, error: "Không đọc được quyền biểu quyết tại snapshot. Kiểm tra RPC rồi tải dữ liệu mới nhất." }); });
    return () => { active = false; };
  }, [writable, wallet.account, proposal.proposalId, proposal.snapshot, readKey]);

  const act = async (kind: GovernanceAction) => {
    const account = wallet.account!;
    const selectedSupport = support;
    await transaction.run(async () => {
      assertWritable(wallet.account, wallet.chainId, context, snapshotSignal);
      const session = walletSession(wallet.account!, snapshotSignal);
      const action = await preflightGovernanceAction(kind, proposal, account, selectedSupport, deployment!, reads);
      return sendGovernor(session, action.functionName, action.args);
    }, undefined, (receipt) => verifyGovernanceOutcome(kind, proposal, account, selectedSupport, deployment!, reads, receipt));
  };

  return <div className="proposal-actions proposal-action-card">
    <h2>Thao tác quản trị</h2>
    <p className="muted">Quyền biểu quyết của ví tại snapshot: {snapshotPower !== null ? <TokenAmount rawAmount={snapshotPower} symbol="GOV" /> : "—"}{hasVoted === true ? " · Đã bỏ phiếu" : ""}</p>
    {readError && <p className="wallet-error" role="alert">{readError}</p>}
    {(snapshotSignal.aborted || context.sync?.status === "not_ready") && <p className="wallet-error" role="alert">Snapshot không còn dùng để ký giao dịch hoặc API chưa sẵn sàng. Receipt/hash vẫn được giữ; tải snapshot canonical mới để thao tác tiếp.</p>}
    {!writable && <p className="notice">{context.dataKind === "chain" ? "Cần kết nối ví, chọn đúng mạng và có dữ liệu mới để thao tác." : "Dữ liệu mô phỏng không gửi được giao dịch."}</p>}
    {proposal.state === "Active" && <div className="action-row">
      <fieldset className="proposal-vote-choices">
        <legend>Lựa chọn phiếu</legend>
        <label><input type="radio" name="vote-support" value="1" checked={support === "1"} onChange={(event) => setSupport(event.target.value)} />Tán thành</label>
        <label><input type="radio" name="vote-support" value="0" checked={support === "0"} onChange={(event) => setSupport(event.target.value)} />Phản đối</label>
        <label><input type="radio" name="vote-support" value="2" checked={support === "2"} onChange={(event) => setSupport(event.target.value)} />Phiếu trắng</label>
      </fieldset>
      <button className="button-primary" type="button" disabled={!writable || hasVoted !== false || snapshotPower === null || snapshotPower === 0n || transaction.busy} onClick={() => void act("vote")}>Xác nhận bỏ phiếu</button>
    </div>}
    {proposal.state === "Pending" && <button className="button-secondary" type="button" disabled={!writable || transaction.busy || proposal.proposer.toLowerCase() !== wallet.account?.toLowerCase()} onClick={() => void act("cancel")}>Hủy đề xuất</button>}
    {proposal.state === "Succeeded" && <button className="button-primary" type="button" disabled={!writable || transaction.busy} onClick={() => void act("queue")}>Xếp hàng</button>}
    {proposal.state === "Queued" && <button className="button-primary" type="button" disabled={!writable || transaction.busy || proposal.operation?.status !== "Ready"} onClick={() => void act("execute")}>Thực thi</button>}
    <TransactionStatus {...transaction} />
    <p className="notice">Sau khi giao dịch được xác nhận, trang sẽ tự tải số liệu mới. Nếu chưa thấy thay đổi, bấm Tải dữ liệu mới nhất.</p>
  </div>;
}
