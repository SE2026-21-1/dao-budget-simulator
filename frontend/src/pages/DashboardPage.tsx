import { useEffect, useState } from "react";
import { Link } from "react-router";
import FixtureLoadState from "../components/FixtureLoadState";
import { formatCompactBUD, formatBUD } from "../data/formatBUD";
import type { Proposal } from "../data/proposals";
import { useProposalFixtures } from "../data/useProposalFixtures";
import TreasurySection from "../components/TreasurySection";
import SnapshotInfo from "../components/SnapshotInfo";
import { IconDocument } from "../components/EditorialIcons";
import { loadSummary, type Summary } from "../data/api";
import type { FixtureContext } from "../data/proposals";

const shortId = (id: string) => `${id.slice(0, 8)}…${id.slice(-5)}`;

function DashboardContent({ proposals, context, onSnapshotError }: { proposals: Proposal[]; context: FixtureContext; onSnapshotError: (error: unknown) => void }) {
  const asOfBlock = context.asOfBlock;
  const [treasury, setTreasury] = useState<{ context: FixtureContext; summary?: Summary; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    loadSummary(context, controller.signal).then(
      (summary) => { if (!controller.signal.aborted) setTreasury({ context, summary }); },
      (cause: unknown) => { if (!controller.signal.aborted) { onSnapshotError(cause); setTreasury({ context, error: cause instanceof Error ? cause.message : "Không tải được số dư Treasury." }); } },
    );
    return () => controller.abort();
  }, [context, onSnapshotError]);
  const currentTreasury = treasury?.context === context ? treasury : undefined;
  const active = proposals.filter((proposal) => proposal.state === "Active").length;
  const executed = proposals.filter((proposal) => proposal.state === "Executed").length;
  const recent = proposals.slice(0, 5);

  return <div className="editorial-dashboard-content">
    <section className="dashboard-summary" aria-label={`Chỉ số đề xuất tại block ${asOfBlock}`}>
      <div className="dashboard-treasury-hero">
        <p className="dashboard-treasury-hero__label">Số dư ngân quỹ <span className="dashboard-treasury-hero__badge">BUD</span></p>
        <strong className="dashboard-treasury-hero__balance" title={currentTreasury?.summary ? formatBUD(currentTreasury.summary.treasury.balance) : undefined}>{currentTreasury?.summary ? formatCompactBUD(currentTreasury.summary.treasury.balance) : "—"}</strong>
        <p className="dashboard-treasury-hero__hint">{currentTreasury?.error ?? (currentTreasury?.summary ? `Số dư tại snapshot #${asOfBlock}` : "Đang đối chiếu số dư…")}</p>
        <dl className="dashboard-treasury-hero__flows">
          <div><dt>Tổng nhận</dt><dd title={currentTreasury?.summary ? formatBUD(currentTreasury.summary.treasury.totalIn) : undefined}>{currentTreasury?.summary ? formatCompactBUD(currentTreasury.summary.treasury.totalIn) : "—"}</dd></div>
          <div><dt>Tổng chi</dt><dd title={currentTreasury?.summary ? formatBUD(currentTreasury.summary.treasury.totalOut) : undefined}>{currentTreasury?.summary ? formatCompactBUD(currentTreasury.summary.treasury.totalOut) : "—"}</dd></div>
        </dl>
      </div>
      <div className="dashboard-kpis">
      <div className="editorial-stat-card"><div className="editorial-stat-card__top">
        <div className="editorial-stat-card__icon-wrap"><IconDocument /></div>
        <div className="editorial-stat-card__meta"><span className="editorial-stat-card__label">Tổng đề xuất</span>
          <div className="editorial-stat-card__val-row"><strong className="editorial-stat-card__value">{proposals.length}</strong></div>
          <span className="editorial-stat-card__sub-hint">Tại cùng snapshot</span></div>
      </div></div>
      <div className="editorial-stat-card"><div className="editorial-stat-card__top">
        <div className="editorial-stat-card__icon-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m8 4 12 8-12 8Z" /></svg></div>
        <div className="editorial-stat-card__meta"><span className="editorial-stat-card__label">Đang bỏ phiếu</span>
          <div className="editorial-stat-card__val-row"><strong className="editorial-stat-card__value">{active}</strong></div>
          <span className="editorial-stat-card__sub-hint">Trạng thái Active</span></div>
      </div></div>
      <div className="editorial-stat-card"><div className="editorial-stat-card__top">
        <div className="editorial-stat-card__icon-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m7 12 3 3 7-7" /></svg></div>
        <div className="editorial-stat-card__meta"><span className="editorial-stat-card__label">Đã thực thi</span>
          <div className="editorial-stat-card__val-row"><strong className="editorial-stat-card__value">{executed}</strong></div>
          <span className="editorial-stat-card__sub-hint">Trạng thái Executed</span></div>
      </div></div>
      </div>
    </section>


    <section className="editorial-card recent-proposals-card" aria-labelledby="recent-heading">
      <div className="editorial-card__header"><div><h2 id="recent-heading" className="editorial-card__title"><IconDocument /> Đề xuất gần đây</h2>
        <p className="editorial-card__subtitle">Thứ tự mới nhất tại snapshot #{asOfBlock}</p></div>
        <Link to="/proposals" className="editorial-card__action">Xem tất cả <span aria-hidden="true">→</span></Link></div>
      {recent.length === 0 ? <p className="empty-state">Chưa có đề xuất.</p> :
        <div className="editorial-table-wrap"><table className="editorial-table" aria-labelledby="recent-heading"><thead><tr>
          <th scope="col">Đề xuất</th><th scope="col">Người nhận</th><th scope="col">Ngân sách</th><th scope="col">Trạng thái</th><th scope="col"><span className="sr-only">Chi tiết</span></th>
        </tr></thead><tbody>{recent.map((proposal) => <tr key={proposal.proposalId}>
          <td className="editorial-table__proposal"><Link className="editorial-table__title-link" to={`/proposals/${proposal.proposalId}`}>{proposal.title || "Đề xuất không có tiêu đề"}</Link>
            <span className="editorial-table__proposal-id" title={proposal.proposalId}><code aria-hidden="true">#{shortId(proposal.proposalId)}</code><span className="sr-only">{proposal.proposalId}</span></span></td>
          <td className="editorial-table__recipient" title={proposal.recipient}><code aria-hidden="true">{shortId(proposal.recipient)}</code><span className="sr-only">{proposal.recipient}</span></td>
          <td className="editorial-table__amount" title={formatBUD(proposal.amount)}>{formatCompactBUD(proposal.amount)}</td>
          <td><span className={`status-pill status-pill--${proposal.state.toLowerCase()}`}>{proposal.state}</span></td>
          <td><Link className="editorial-table__detail" to={`/proposals/${proposal.proposalId}`} aria-label={`Chi tiết ${proposal.title || `đề xuất ${proposal.proposalId}`}`}><span aria-hidden="true">↗</span></Link></td>
        </tr>)}</tbody></table></div>}
    </section>
  </div>;
}

export default function DashboardPage() {
  const { state, retry, simulateError, refreshing, refreshError, snapshotSignal, invalidateSnapshot } = useProposalFixtures();
  return <div className="editorial-page-view dashboard-page">
    <header className="editorial-page-header dashboard-page-header"><div className="editorial-page-header__left">
      <h1 className="editorial-title">Tổng quan</h1>
      <p className="editorial-description">Theo dõi ngân sách và hoạt động quản trị của DAO.</p>
    </div><div className="explorer-page-actions">
      {state.status !== "success" && <button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button>}
      <Link to="/proposals/new" className="button-primary"><span aria-hidden="true">+</span> Tạo đề xuất</Link>
    </div></header>
    {refreshing && <p className="dashboard-notice" role="status">Đang tải snapshot mới nhất; số liệu hiện tại vẫn ở block đã ghi.</p>}
    {refreshError && <p className="wallet-error dashboard-notice" role="alert">Không tải được snapshot mới: {refreshError}</p>}
    {state.status === "success" && <div className="dashboard-snapshot"><SnapshotInfo context={state.collection.context} onRefresh={retry} /></div>}
    {state.status === "success" ? <>
      <DashboardContent proposals={state.collection.proposals} context={state.collection.context} onSnapshotError={invalidateSnapshot} />
      <div id="treasury" className="mt-8 dashboard-treasury"><TreasurySection context={state.collection.context} snapshotSignal={snapshotSignal!} onConfirmed={retry} onSnapshotError={invalidateSnapshot} /></div>
    </> : <FixtureLoadState status={state.status} message={state.status === "error" ? state.message : undefined} retry={retry} simulateError={simulateError} />}
  </div>;
}
