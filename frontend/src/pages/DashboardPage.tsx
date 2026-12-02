import { useEffect, useState } from "react";
import { Link } from "react-router";
import FixtureLoadState from "../components/FixtureLoadState";
import TokenAmount from "../components/TokenAmount";
import type { Proposal } from "../data/proposals";
import { useProposalFixtures } from "../data/useProposalFixtures";
import TreasuryTrend from "../components/TreasuryTrend";
import ProposalStatusDistribution from "../components/ProposalStatusDistribution";
import SnapshotInfo from "../components/SnapshotInfo";
import { loadTreasurySnapshot, type Summary, type Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";

const shortId = (id: string) => `${id.slice(0, 8)}…${id.slice(-5)}`;

function DashboardContent({ proposals, context, onSnapshotError }: { proposals: Proposal[]; context: FixtureContext; onSnapshotError: (error: unknown) => void }) {
  const asOfBlock = context.asOfBlock;
  const [treasury, setTreasury] = useState<{ context: FixtureContext; summary?: Summary; transfers?: Transfer[]; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    loadTreasurySnapshot(context, controller.signal).then(
      ({ summary, transfers }) => { if (!controller.signal.aborted) setTreasury({ context, summary, transfers }); },
      (cause: unknown) => { if (!controller.signal.aborted) { onSnapshotError(cause); setTreasury({ context, error: cause instanceof Error ? cause.message : "Không tải được số dư Treasury." }); } },
    );
    return () => controller.abort();
  }, [context, onSnapshotError]);
  const currentTreasury = treasury?.context === context ? treasury : undefined;
  const active = proposals.filter((proposal) => proposal.state === "Active").length;
  const executed = proposals.filter((proposal) => proposal.state === "Executed").length;
  const recent = proposals.slice(0, 5);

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
      <div className="editorial-card__header section-head"><div><h2 id="recent-heading" className="editorial-card__title heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" /></svg> Đề xuất gần đây</h2>
        <p className="editorial-card__subtitle">Thứ tự mới nhất tại snapshot #{asOfBlock}</p></div>
        <Link to="/proposals" className="editorial-card__action link">Xem tất cả <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg></Link></div>
      {recent.length === 0 ? <p className="empty-state">Chưa có đề xuất.</p> :
        <div className="editorial-table-wrap table-wrap" role="region" aria-label="Bảng đề xuất gần đây" tabIndex={0}><table className="editorial-table" aria-labelledby="recent-heading"><thead><tr>
          <th scope="col" style={{ width: "39%" }}>Đề xuất</th><th scope="col" style={{ width: "25%" }}>Người nhận</th><th scope="col" style={{ textAlign: "right", width: "17%" }}>Ngân sách</th><th scope="col" style={{ width: "15%" }}>Trạng thái</th><th scope="col"><span className="sr-only">Chi tiết</span></th>
        </tr></thead><tbody>{recent.map((proposal) => <tr key={proposal.proposalId}>
          <td className="editorial-table__proposal"><strong><Link className="editorial-table__title-link" to={`/proposals/${proposal.proposalId}`}>{proposal.title || "Đề xuất không có tiêu đề"}</Link></strong>
            <span className="editorial-table__proposal-id id" title={proposal.proposalId}><code aria-hidden="true">#{shortId(proposal.proposalId)}</code><span className="sr-only">{proposal.proposalId}</span></span></td>
          <td className="editorial-table__recipient address" title={proposal.recipient}><code aria-hidden="true">{shortId(proposal.recipient)}</code><span className="sr-only">{proposal.recipient}</span></td>
          <td className="editorial-table__amount amount"><TokenAmount rawAmount={proposal.amount} /></td>
          <td><span className={`status status-pill status-pill--${proposal.state.toLowerCase()}`}>{proposal.state}</span></td>
          <td className="end"><Link className="editorial-table__detail" to={`/proposals/${proposal.proposalId}`} aria-label={`Chi tiết ${proposal.title || `đề xuất ${proposal.proposalId}`}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></Link></td>
        </tr>)}</tbody></table></div>}
    </section>
    <ProposalStatusDistribution proposals={proposals} context={context} />
    {currentTreasury?.summary && currentTreasury.transfers ? <TreasuryTrend context={context} summary={currentTreasury.summary} transfers={currentTreasury.transfers} standalone /> :
      <section className="dashboard-budget-trend card section" aria-label="Biến động ngân sách">
        <header className="section-head"><h2 className="heading">Biến động ngân sách</h2><Link className="link" to="/treasury">Xem chi tiết ngân quỹ →</Link></header>
        <p role={currentTreasury?.error ? "alert" : "status"}>{currentTreasury?.error ?? "Đang tải dữ liệu Treasury…"}</p>
      </section>}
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
    {state.status === "success" && state.collection.context.sync?.status === "lagging" && <p className="notice dashboard-notice">Indexer đang đồng bộ chậm; số liệu có thể cũ.</p>}
    {state.status === "success" && (snapshotSignal?.aborted || state.collection.context.sync?.status === "not_ready") && <p className="wallet-error dashboard-notice" role="alert">Snapshot không còn hợp lệ hoặc API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu.</p>}
    {state.status === "success" && <div className="dashboard-snapshot"><SnapshotInfo context={state.collection.context} onRefresh={retry} /></div>}
    {state.status === "success" ? <DashboardContent proposals={state.collection.proposals} context={state.collection.context} onSnapshotError={invalidateSnapshot} /> :
      <FixtureLoadState status={state.status} message={state.status === "error" ? state.message : undefined} retry={retry} simulateError={simulateError} />}
  </div>;
}
