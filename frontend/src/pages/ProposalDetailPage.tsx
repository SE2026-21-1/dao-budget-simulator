import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import FixtureLoadState from "../components/FixtureLoadState";
import TokenAmount from "../components/TokenAmount";
import GovernanceAddress from "../components/GovernanceAddress";
import ProposalVoteHistory from "../components/ProposalVoteHistory";
import { useProposalFixtures } from "../data/useProposalFixtures";
import ProposalActions from "../components/ProposalActions";
import { apiBaseUrl, deployment, transactionUrl } from "../chain/config";
import { loadProposalSnapshot, type Vote, type Transfer } from "../data/api";
import SnapshotInfo from "../components/SnapshotInfo";
import { proposalTimeline } from "./proposalTimeline";

import { proposalTime } from "./proposalTime";

const stateLabels = {
  Pending: "Chờ bỏ phiếu", Active: "Đang bỏ phiếu", Succeeded: "Đã thông qua",
  Defeated: "Không thông qua", Queued: "Đã xếp hàng", Executed: "Đã thực thi", Canceled: "Đã hủy",
};

function ProposalDetailPage() {
  const { id } = useParams();
  const { state, retry, simulateError, refreshing, refreshError, snapshotSignal, invalidateSnapshot } = useProposalFixtures();
  const listProposal = state.status === "success" ? state.collection.proposals.find((item) => item.proposalId === id) : undefined;
  const context = state.status === "success" ? state.collection.context : undefined;
  const key = context && listProposal ? `${context.chainId}:${context.deploymentId}:${context.asOfBlock}:${context.asOfBlockHash}:${context.snapshotRevision}:${listProposal.proposalId}` : "";
  const [verified, setVerified] = useState<{ key: string; context?: typeof context; signal?: AbortSignal; data?: { proposal: typeof listProposal; votes: Vote[]; transfers: Transfer[] }; error?: string }>();
  const retained = verified?.data?.proposal?.proposalId === id ? verified : undefined;

  useEffect(() => {
    if (!apiBaseUrl || !context || !listProposal) return;
    const controller = new AbortController();
    loadProposalSnapshot(listProposal, context, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setVerified({ key, context, signal: snapshotSignal, data }); },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        invalidateSnapshot(cause);
        setVerified((previous) => {
          const prior = previous?.data?.proposal?.proposalId === id ? previous : undefined;
          return { ...prior, key: prior?.key ?? key, signal: prior?.signal ?? snapshotSignal,
            error: cause instanceof Error ? cause.message : "Không đối chiếu được chi tiết proposal." };
        });
      },
    );
    return () => controller.abort();
  }, [id, key, context, listProposal, snapshotSignal, invalidateSnapshot]);

  if (state.status !== "success") {
    return <FixtureLoadState status={state.status} message={state.status === "error" ? state.message : undefined} retry={retry} simulateError={simulateError} />;
  }

  if (!listProposal) {
    return (
      <div className="panel">
        <p className="page-heading__eyebrow">Đề xuất · Màn hình 03</p>
        <h1>Không tìm thấy đề xuất</h1>
        <p className="muted">Proposal ID này không tồn tại trong snapshot đang xem. Nếu vừa gửi giao dịch, hãy đợi indexer xuất bản dữ liệu mới.</p>
        <SnapshotInfo variant="wide" context={state.collection.context} />
        <button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button>
        {refreshError && <p className="wallet-error" role="alert">{refreshError}</p>}
        <Link to="/proposals" className="button-primary">Quay lại danh sách</Link>
      </div>
    );
  }

  const current = verified?.key === key && verified.signal === snapshotSignal ? verified : undefined;
  if (apiBaseUrl && !current?.data && !retained?.data) {
    return <div className="explorer-proposal-detail"><div className="proposal-card"><h1>Đối chiếu đề xuất</h1><SnapshotInfo variant="wide" context={state.collection.context} /><p role={current?.error ? "alert" : "status"}>{current?.error ?? "Đang đối chiếu detail, phiếu và Transfer tại cùng snapshot…"}</p>{refreshError && <p className="wallet-error" role="alert">{refreshError}</p>}<button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button></div><ProposalVoteHistory votes={[]} status={current?.error ? "error" : "loading"} error={current?.error} transactionHref={() => undefined} /></div>;
  }
  const proposal = current?.data?.proposal ?? retained?.data?.proposal ?? listProposal;
  const actionContext = current?.data ? context! : retained?.context ?? context!;
  const actionSignal = current?.data ? snapshotSignal! : retained?.signal ?? snapshotSignal!;
  const forVotes = BigInt(proposal.votes?.for ?? "0");
  const againstVotes = BigInt(proposal.votes?.against ?? "0");
  const abstainVotes = BigInt(proposal.votes?.abstain ?? "0");
  const totalVotes = forVotes + againstVotes + abstainVotes;
  const participation = forVotes + abstainVotes;
  const quorum = proposal.votes?.quorum == null ? null : BigInt(proposal.votes.quorum);
  const reached = quorum !== null && participation >= quorum;
  const progress = quorum !== null && quorum > 0n ? participation * 10000n / quorum : null;
  const progressText = progress === null ? quorum === 0n ? "Không yêu cầu quorum (0 GOV)" : "Chưa xác định" : `${progress / 100n}${progress % 100n ? `,${(progress % 100n).toString().padStart(2, "0")}` : ""}% yêu cầu`;
  const progressWidth = progress === null ? quorum === 0n ? 100 : 0 : Number(progress > 10000n ? 10000n : progress) / 100;
  const voteParts = [
    { label: "Tán thành", value: forVotes, className: "proposal-for" },
    { label: "Phản đối", value: againstVotes, className: "proposal-against" },
    { label: "Phiếu trắng", value: abstainVotes, className: "proposal-abstain" },
  ];
  const milestones = proposalTimeline(proposal);
  const verifiedData = current?.data ?? retained?.data;
  const explorerVerified = actionContext.dataKind === "chain" && deployment &&
    actionContext.chainId === String(deployment.chainId) && actionContext.deploymentId === deployment.deploymentId;
  const transactionHref = (hash: string) => explorerVerified ? transactionUrl(hash) ?? undefined : undefined;
  const transactionLabels = { created: "Tạo đề xuất", queued: "Xếp hàng", executed: "Thực thi", canceled: "Hủy" } as const;

  return (
    <div className="editorial-page-view explorer-proposal-detail">
      <Link to="/proposals" className="back-link">← Danh sách đề xuất</Link>
      <div className="proposal-heading">
        <div>
          <h1>{proposal.title?.trim() ? proposal.title : `Proposal ${proposal.proposalId}`}</h1>
          <div className="proposal-id-line"><span className="muted">Proposal ID:</span><GovernanceAddress address={proposal.proposalId} label="Proposal ID" /></div>
        </div>
        <div className="proposal-heading-actions"><span className={`status-pill status-pill--${proposal.state.toLowerCase()}`}>{stateLabels[proposal.state]}</span><button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button></div>
      </div>
      <SnapshotInfo variant="wide" context={actionContext} />
      {refreshing && <p role="status">Đang tải snapshot mới nhất; số liệu hiện tại vẫn ở block đã ghi.</p>}
      {refreshError && <p className="wallet-error" role="alert">{refreshError}</p>}
      {apiBaseUrl && !current?.data && <p role="status">Đang giữ chi tiết snapshot trước; thao tác chỉ mở lại sau khi đối chiếu canonical thành công.</p>}
      {retained?.error && <p className="wallet-error" role="alert">{retained.error}</p>}

      <section className="proposal-card" aria-label="Thông tin đề xuất">
        <h2>Thông tin đề xuất</h2>
        <dl className="proposal-overview">
          <div><dt>Số tiền đề nghị</dt><dd className="proposal-amount"><TokenAmount rawAmount={proposal.amount} /></dd></div>
          <div><dt>Người đề xuất</dt><dd><GovernanceAddress address={proposal.proposer} label="địa chỉ người đề xuất" /></dd></div>
          <div><dt>Người nhận</dt><dd><GovernanceAddress address={proposal.recipient} label="địa chỉ người nhận" /></dd></div>
          <div><dt>Voting snapshot (mốc chốt quyền biểu quyết)</dt><dd>{proposalTime(proposal.snapshot)}</dd></div>
          <div><dt>Hạn bỏ phiếu</dt><dd>{proposalTime(proposal.deadline)}</dd></div>
        </dl>
        <div className="proposal-description"><span className="muted">Mô tả</span><p>{proposal.body ?? proposal.description}</p></div>
      </section>

      <section className="proposal-card" aria-label="Vòng đời đề xuất">
        <h2>Vòng đời đề xuất</h2>
        <ol className="proposal-timeline">{milestones.map(({ label, phase, detail }, index) => <li key={index} className={`is-${phase}`} aria-current={phase === "current" ? "step" : undefined}><span className="proposal-step-dot" aria-hidden="true">{phase === "complete" ? "✓" : index + 1}</span><strong>{label}</strong><small>{detail}</small></li>)}</ol>
      </section>

      <div className="proposal-vote-split">
        <section className="proposal-card" aria-label="Kết quả bỏ phiếu">
          <h2>Kết quả bỏ phiếu</h2>
          {proposal.votes ? <>
            <div className="proposal-vote-kpis">{voteParts.map(({ label, value, className }) => <div key={label} className={className}><span className="muted">{label}</span><strong><TokenAmount rawAmount={value} symbol="GOV" /></strong></div>)}</div>
            <div className="proposal-vote-bar" role="img" aria-label="Tỷ lệ tổng trọng số Tán thành, Phản đối và Phiếu trắng">{voteParts.map(({ label, value, className }) => <span key={label} className={className} style={{ width: `${totalVotes ? Number(value * 10000n / totalVotes) / 100 : 0}%` }} />)}</div>
            <p className="muted">Tổng quyền biểu quyết đã sử dụng: <TokenAmount rawAmount={totalVotes} symbol="GOV" /></p>
          </> : <p>Chưa xác định kết quả bỏ phiếu.</p>}
          <div className="proposal-quorum">
            <div className="proposal-between"><strong>Quorum tại snapshot</strong><strong className={reached ? "proposal-for" : "muted"}>{quorum === null ? "Chưa xác định" : reached ? "Đã đạt" : "Chưa đạt"}</strong></div>
            <div className="proposal-between"><span><TokenAmount rawAmount={participation} symbol="GOV" /> / {quorum === null ? "Chưa xác định" : <TokenAmount rawAmount={quorum} symbol="GOV" />}</span><small>{progressText}</small></div>
            <div className="proposal-vote-bar" role="img" aria-label={`Tiến độ quorum: ${progressText}`}><span className="proposal-for" style={{ width: `${progressWidth}%` }} /></div>
            <p className="muted">Quorum = Tán thành + Phiếu trắng. Đạt quorum không đồng nghĩa đã thông qua; còn cần For &gt; Against và trạng thái canonical của Governor.</p>
          </div>
        </section>
        <section className="proposal-card" aria-label="Thao tác quản trị">
          <ProposalActions key={proposal.proposalId} proposal={proposal} context={actionContext} snapshotSignal={actionSignal} onConfirmed={retry} />
        </section>
      </div>

      <ProposalVoteHistory key={`${proposal.proposalId}:${actionContext.snapshotRevision}`} votes={verifiedData?.votes ?? []} status={!apiBaseUrl ? "fixture" : retained?.error ? "error" : current?.data ? "verified" : "loading"} error={retained?.error} transactionHref={transactionHref} />

      <section className="proposal-card" aria-label="Thông tin thực thi">
        <h2>Thông tin thực thi</h2>
        <dl className="proposal-execution">
          <div><dt>Request ID</dt><dd><GovernanceAddress address={proposal.requestId} label="Request ID" /></dd></div>
          <div><dt>Operation ID</dt><dd>{proposal.operation ? <GovernanceAddress address={proposal.operation.operationId} label="Operation ID" /> : "—"}</dd></div>
          <div><dt>Thời điểm có thể thực thi (ETA)</dt><dd>{proposal.operation ? proposalTime(proposal.operation.eta) : "—"}</dd></div>
          <div><dt>Trạng thái Timelock</dt><dd>{proposal.operation?.status ?? "—"}</dd></div>
        </dl>
      </section>

      <section className="proposal-card" aria-label="Giao dịch">
        <h2>Giao dịch</h2>
        <dl className="proposal-transactions">{(Object.keys(transactionLabels) as Array<keyof typeof transactionLabels>).map(kind => {
          const hash = proposal.transactions?.[kind];
          return <div key={kind}><dt>{transactionLabels[kind]}</dt><dd>{hash ? <GovernanceAddress address={hash} label={`hash giao dịch ${transactionLabels[kind].toLowerCase()}`} href={transactionHref(hash)} /> : "Chưa xác định"}</dd></div>;
        })}</dl>
      </section>
    </div>
  );
}

export default ProposalDetailPage;
