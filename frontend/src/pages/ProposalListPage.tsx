import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import FixtureLoadState from "../components/FixtureLoadState";
import TokenAmount from "../components/TokenAmount";
import { proposalStatuses } from "../data/proposals";
import { useProposalFixtures } from "../data/useProposalFixtures";
import SnapshotInfo from "../components/SnapshotInfo";

const PAGE_SIZE = 20;

function ProposalId({ value }: { value: string }) {
  const request = useRef(0);
  const [feedback, setFeedback] = useState("");
  useEffect(() => () => { request.current++; }, [value]);

  async function copy() {
    const current = ++request.current;
    setFeedback("");
    try {
      await navigator.clipboard.writeText(value);
      if (current === request.current) setFeedback("Đã sao chép Proposal ID.");
    } catch {
      if (current === request.current) setFeedback("Không thể sao chép. Vui lòng thử lại.");
    }
  }

  return <div className="proposal-table__id">
    <span title={value}><span aria-hidden="true">#{value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-5)}` : value}</span><span className="sr-only">Proposal ID: {value}</span></span>
    <button type="button" className="proposal-table__copy" aria-label={`Sao chép Proposal ID ${value}`} onClick={copy}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5H5v11h3" /></svg>
    </button>
    <span className="proposal-table__copy-feedback" role="status" aria-atomic="true">{feedback}</span>
  </div>;
}

function ProposalListPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const { state, retry, simulateError, refreshing, refreshError, snapshotSignal } = useProposalFixtures();

  const filteredProposals = state.status === "success" ? state.collection.proposals.filter((proposal) =>
    (search.trim() === "" || [proposal.proposalId, proposal.title ?? "", proposal.body ?? "", proposal.description, proposal.proposer, proposal.recipient].some((value) => value.toLowerCase().includes(search.trim().toLowerCase()))) &&
    (status === "ALL" || proposal.state === status)
  ) : [];
  const totalPages = Math.max(1, Math.ceil(filteredProposals.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const currentProposals = filteredProposals.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="editorial-page-view explorer-proposals-page">
      <div className="page-heading">
        <div>
          <p className="page-heading__eyebrow">Quản trị DAO · Đề xuất</p>
          <h1>Danh sách đề xuất</h1>
          <p className="page-heading__description">Tra cứu các yêu cầu chi BUD theo mã và trạng thái.</p>
        </div>
        <div className="explorer-page-actions">
          <button type="button" className="button-secondary" onClick={retry}>Tải dữ liệu mới nhất</button>
          <Link to="/proposals/new" className="button-primary">Tạo đề xuất</Link>
        </div>
      </div>

      <section className="panel" aria-label="Bộ lọc đề xuất">
        <div className="filters">
          <div>
            <label className="field-label" htmlFor="proposal-search">Tìm đề xuất</label>
            <input id="proposal-search" className="field-control" type="search" placeholder="ID, nội dung, người tạo hoặc người nhận"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          <div>
            <label className="field-label" htmlFor="proposal-status">Trạng thái</label>
            <select id="proposal-status" className="field-control" value={status}
              onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="ALL">Tất cả trạng thái</option>
              {proposalStatuses.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>
      </section>

      {refreshing && <p role="status">Đang tải snapshot mới nhất; số liệu hiện tại vẫn ở block đã ghi.</p>}
      {refreshError && <p className="wallet-error" role="alert">{refreshError}</p>}
      {state.status === "success" && snapshotSignal?.aborted && <p className="wallet-error" role="alert">Snapshot không còn hợp lệ hoặc API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu.</p>}
      {state.status === "success" && <p className="result-count" aria-live="polite">
        {filteredProposals.length} đề xuất · {state.collection.context.dataKind === "chain" ? "Dữ liệu API" : "Dữ liệu mô phỏng"} · Block {state.collection.context.asOfBlock}
      </p>}
      {state.status === "success" && <SnapshotInfo context={state.collection.context} variant="wide" />}
      {state.status !== "success" ? <FixtureLoadState status={state.status} message={state.status === "error" ? state.message : undefined} retry={retry} simulateError={simulateError} /> : <>
      {currentProposals.length === 0 ? <div className="empty-state">Không tìm thấy đề xuất phù hợp. Thử từ khóa hoặc trạng thái khác.</div> :
        <div className="proposal-table-wrap" tabIndex={0} role="region" aria-label="Danh sách đề xuất">
          <table className="proposal-table" role="table" aria-label="Danh sách đề xuất tại snapshot đang xem">
            <colgroup>
              <col className="proposal-table__col--title" />
              <col className="proposal-table__col--proposer" />
              <col className="proposal-table__col--recipient" />
              <col className="proposal-table__col--amount" />
              <col className="proposal-table__col--deadline" />
              <col className="proposal-table__col--status" />
            </colgroup>
            <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Đề xuất</th><th role="columnheader" scope="col">Người tạo</th><th role="columnheader" scope="col">Người nhận</th><th role="columnheader" scope="col" className="proposal-table__amount">Số tiền</th><th role="columnheader" scope="col">Hạn bỏ phiếu</th><th role="columnheader" scope="col">Trạng thái</th></tr></thead>
            <tbody role="rowgroup">
              {currentProposals.map((proposal) => {
                const deadline = new Date(Number(BigInt(proposal.deadline)) * 1000);
                return <tr role="row" key={proposal.proposalId}>
                  <td role="cell" data-label="Đề xuất">
                    <Link to={`/proposals/${proposal.proposalId}`} className="proposal-table__title">{proposal.title || `Proposal ${proposal.proposalId}`}</Link>
                    <ProposalId key={state.collection.context.snapshotRevision} value={proposal.proposalId} />
                  </td>
                  <td role="cell" data-label="Người tạo" title={proposal.proposer}><code className="proposal-table__address" aria-hidden="true">{proposal.proposer.slice(0, 7)}…{proposal.proposer.slice(-5)}</code><span className="sr-only">{proposal.proposer}</span></td>
                  <td role="cell" data-label="Người nhận" title={proposal.recipient}><code className="proposal-table__address" aria-hidden="true">{proposal.recipient.slice(0, 7)}…{proposal.recipient.slice(-5)}</code><span className="sr-only">{proposal.recipient}</span></td>
                  <td role="cell" data-label="Số tiền" className="proposal-table__amount"><TokenAmount rawAmount={proposal.amount} /></td>
                  <td role="cell" data-label="Hạn bỏ phiếu" title={proposal.deadline}><div><span className="proposal-table__date">{deadline.toLocaleDateString("vi-VN")}</span><span className="proposal-table__time">{deadline.toLocaleTimeString("vi-VN")}</span></div></td>
                  <td role="cell" data-label="Trạng thái"><span className={`status-pill proposal-table__status status-pill--${proposal.state.toLowerCase()}`}>{proposal.state}</span></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>}

      <nav className="pagination" aria-label="Phân trang đề xuất">
        <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
        <span aria-live="polite">Trang {currentPage} / {totalPages}</span>
        <button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
      </nav>
      </>}
    </div>
  );
}

export default ProposalListPage;
