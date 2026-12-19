import { useEffect, useState } from "react";
import { Link } from "react-router";
import FixtureLoadState from "../components/FixtureLoadState";
import TokenAmount from "../components/TokenAmount";
import type { Proposal } from "../data/proposals";
import { useProposalFixtures } from "../data/useProposalFixtures";
import ProposalStatusDistribution from "../components/ProposalStatusDistribution";
import SnapshotInfo from "../components/SnapshotInfo";
import { loadTreasurySnapshot, type Summary } from "../data/api";
import type { FixtureContext } from "../data/proposals";
import GovernanceAddress from "../components/GovernanceAddress";


function DashboardContent({ proposals, context, onSnapshotError }: { proposals: Proposal[]; context: FixtureContext; onSnapshotError: (error: unknown) => void }) {
  const asOfBlock = context.asOfBlock;
  const [treasury, setTreasury] = useState<{ context: FixtureContext; summary?: Summary; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    loadTreasurySnapshot(context, controller.signal).then(
      ({ summary }) => { if (!controller.signal.aborted) setTreasury({ context, summary }); },
      (cause: unknown) => { if (!controller.signal.aborted) { onSnapshotError(cause); setTreasury({ context, error: cause instanceof Error ? cause.message : "Không tải được số dư Treasury." }); } },
    );
    return () => controller.abort();
  }, [context, onSnapshotError]);
  const currentTreasury = treasury?.context === context ? treasury : undefined;
  const active = proposals.filter((proposal) => proposal.state === "Active").length;
  const executed = proposals.filter((proposal) => proposal.state === "Executed").length;
  const recent = currentTreasury?.summary?.recentActivity;

  return <div className="editorial-dashboard-content">
    <section className="dashboard-summary card hero" aria-label={`Chỉ số đề xuất tại block ${asOfBlock}`}>
      <div className="dashboard-treasury-hero treasury">
        <div className="dashboard-treasury-hero__label eyebrow">SỐ DƯ NGÂN QUỸ <span className="dashboard-treasury-hero__badge bud">BUD</span></div>
        <div className="dashboard-treasury-hero__balance balance">{currentTreasury?.summary ? <TokenAmount rawAmount={currentTreasury.summary.treasury.balance} /> : "—"}</div>
        <div className="dashboard-treasury-hero__hint sub">{currentTreasury?.error ?? (currentTreasury?.summary ? `Số dư tại snapshot #${asOfBlock}` : "Đang đối chiếu số dư…")}</div>
        <div className="dashboard-treasury-hero__flows cashflow">
          <div><span>Tổng nhận</span><strong>{currentTreasury?.summary ? <TokenAmount rawAmount={currentTreasury.summary.treasury.totalIn} /> : "—"}</strong></div>
          <div><span>Tổng chi</span><strong>{currentTreasury?.summary ? <TokenAmount rawAmount={currentTreasury.summary.treasury.totalOut} /> : "—"}</strong></div>
        </div>
        <p className="muted amount-rounding-note">Số liệu hiển thị có thể được làm tròn.</p>
      </div>
      <div className="dashboard-kpis metrics">
        <div className="editorial-stat-card metric">
          <div className="editorial-stat-card__icon-wrap metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" /></svg></div>
          <div className="editorial-stat-card__label metric-label">Tổng đề xuất</div>
          <strong className="editorial-stat-card__value">{proposals.length}</strong>
          <span className="editorial-stat-card__sub-hint sub">Tại cùng snapshot</span>
        </div>
        <div className="editorial-stat-card metric">
          <div className="editorial-stat-card__icon-wrap metric-icon blue"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 13 8-13 8z" /></svg></div>
          <div className="editorial-stat-card__label metric-label">Đang bỏ phiếu</div>
          <strong className="editorial-stat-card__value">{active}</strong>
          <span className="editorial-stat-card__sub-hint sub">Active</span>
        </div>
        <div className="editorial-stat-card metric">
          <div className="editorial-stat-card__icon-wrap metric-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg></div>
          <div className="editorial-stat-card__label metric-label">Đã thực thi</div>
          <strong className="editorial-stat-card__value">{executed}</strong>
          <span className="editorial-stat-card__sub-hint sub">Executed</span>
        </div>
      </div>
    </section>

    <section className="editorial-card recent-proposals-card card section" aria-labelledby="recent-heading">
      <div className="editorial-card__header section-head"><div><h2 id="recent-heading" className="editorial-card__title heading">Hoạt động gần đây</h2>
        <p className="editorial-card__subtitle">Transfer BUD tại cùng snapshot #{asOfBlock} · revision {context.snapshotRevision}</p></div>
        <Link to="/treasury" className="editorial-card__action link">Xem lịch sử ngân quỹ →</Link></div>
      {currentTreasury?.error ? <p className="wallet-error" role="alert">Không tải được hoạt động gần đây: {currentTreasury.error}</p> :
        !recent ? <p role="status">Đang đối chiếu hoạt động gần đây…</p> :
        recent.length === 0 ? <p className="empty-state">Chưa có hoạt động Transfer BUD tại snapshot này.</p> :
        <div className="editorial-table-wrap table-wrap" role="region" aria-label="Bảng hoạt động gần đây" tabIndex={0}><table className="editorial-table" aria-labelledby="recent-heading"><thead><tr>
          <th scope="col">Hoạt động</th><th scope="col">Giao dịch / log</th><th scope="col">Số tiền</th><th scope="col">Block</th><th scope="col">Đề xuất</th>
        </tr></thead><tbody>{recent.map((transfer) => <tr key={`${transfer.transactionHash}:${transfer.logIndex}`}>
          <td>{transfer.direction === "in" ? "Nạp" : transfer.direction === "out" ? "Chi" : "Nội bộ"}</td>
          <td><GovernanceAddress address={transfer.transactionHash} label="hash giao dịch hoạt động" /><small>Log #{transfer.logIndex}</small></td>
          <td className="editorial-table__amount amount"><TokenAmount rawAmount={transfer.amount} /></td>
          <td>#{transfer.blockNumber}</td>
          <td>{transfer.proposalId !== null ? <Link to={`/proposals/${transfer.proposalId}`} aria-label={`Đề xuất #${transfer.proposalId}`} title={transfer.proposalId}>Đề xuất #{transfer.proposalId.slice(0, 8)}…{transfer.proposalId.slice(-5)}</Link> : "Không gắn đề xuất"}</td>
        </tr>)}</tbody></table></div>}
    </section>
    <ProposalStatusDistribution proposals={proposals} context={context} />
  </div>;
}

export default function DashboardPage() {
  const { state, retry, simulateError, refreshing, refreshError, snapshotSignal, invalidateSnapshot } = useProposalFixtures();
  return <div className="editorial-page-view dashboard-page">
    <header className="editorial-page-header dashboard-page-header intro"><div className="editorial-page-header__left">
      <h1 className="editorial-title">Tổng quan</h1>
      <p className="editorial-description">Theo dõi ngân sách và hoạt động quản trị của DAO.</p>
    </div><div className="explorer-page-actions">
      {state.status !== "success" && <button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button>}
      <Link to="/proposals/new" className="button-primary btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg> Tạo đề xuất</Link>
    </div></header>
    {refreshing && <p className="dashboard-notice" role="status">Đang tải snapshot mới nhất; số liệu hiện tại vẫn ở block đã ghi.</p>}
    {refreshError && <p className="wallet-error dashboard-notice" role="alert">Không tải được snapshot mới: {refreshError}</p>}
    {state.status === "success" && snapshotSignal?.aborted && <p className="wallet-error dashboard-notice" role="alert">Snapshot không còn hợp lệ hoặc API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu.</p>}
    {state.status === "success" && <div className="dashboard-snapshot"><SnapshotInfo variant="sidebar" context={state.collection.context} onRefresh={retry} /></div>}
    {state.status === "success" ? <DashboardContent proposals={state.collection.proposals} context={state.collection.context} onSnapshotError={invalidateSnapshot} /> :
      <FixtureLoadState status={state.status} message={state.status === "error" ? state.message : undefined} retry={retry} simulateError={simulateError} />}
  </div>;
}
