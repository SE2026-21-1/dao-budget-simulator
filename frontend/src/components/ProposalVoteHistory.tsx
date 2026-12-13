import { useState } from "react";
import type { Vote } from "../data/api";
import GovernanceAddress from "./GovernanceAddress";
import TokenAmount from "./TokenAmount";

export default function ProposalVoteHistory({ votes, status, error, transactionHref }: {
  votes: Vote[]; status: "fixture" | "loading" | "error" | "verified"; error?: string;
  transactionHref: (hash: string) => string | undefined;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(votes.length / 10));
  const current = Math.min(page, pages - 1);
  return <section className="proposal-card" aria-label="Lịch sử bỏ phiếu">
    <h2>Lịch sử bỏ phiếu</h2>
    {status === "fixture" ? <p className="notice">Fixture hiện tại chỉ cung cấp tổng phiếu, không có lịch sử từng người bỏ phiếu. Không suy diễn voter từ tổng phiếu.</p> :
      <>
        {status === "loading" && <p role="status">Đang đối chiếu lịch sử bỏ phiếu tại cùng snapshot…</p>}
        {status === "error" && <p role="alert" className="wallet-error">Lỗi tải lịch sử: {error}</p>}
        {status === "verified" && votes.length === 0 && <p>Đã tải và xác thực lịch sử: chưa có phiếu.</p>}
        {votes.length > 0 && <>
          <table className="proposal-vote-table"><thead><tr><th>Người bỏ phiếu</th><th>Lựa chọn</th><th>Quyền biểu quyết (GOV)</th><th>Block</th><th>Transaction hash</th></tr></thead>
            <tbody>{votes.slice(current * 10, current * 10 + 10).map(vote => <tr key={`${vote.blockHash}:${vote.logIndex}`}>
              <td data-label="Người bỏ phiếu"><GovernanceAddress address={vote.voter} label="địa chỉ người bỏ phiếu" />{vote.reason && <p className="proposal-vote-reason">{vote.reason}</p>}</td>
              <td data-label="Lựa chọn">{["Phản đối", "Tán thành", "Phiếu trắng"][vote.support]}</td>
              <td data-label="Quyền biểu quyết (GOV)" className="proposal-vote-weight"><TokenAmount rawAmount={vote.weight} symbol="GOV" /></td>
              <td data-label="Block">{vote.blockNumber}</td>
              <td data-label="Transaction hash"><GovernanceAddress address={vote.transactionHash} label="hash giao dịch bỏ phiếu" href={transactionHref(vote.transactionHash)} /></td>
            </tr>)}</tbody>
          </table>
          {pages > 1 && <nav className="proposal-history-pagination" aria-label="Phân trang lịch sử bỏ phiếu"><button type="button" className="button-secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>Trang trước</button><span>Trang {current + 1} / {pages}</span><button type="button" className="button-secondary" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Trang sau</button></nav>}
        </>}
      </>}
  </section>;
}
