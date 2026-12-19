import { useEffect, useRef } from "react";
import { stringifySimulation, type ScenarioComparison, type SimulationResult, type StepTrace } from "../../../simulator/index.ts";
import { formatWhatIfBUD } from "../data/whatIfFormatting";
import GovernanceAddress from "./GovernanceAddress";

const outcomeLabels: Record<StepTrace["outcome"], string> = {
  executed: "Thực thi thành công trong mô phỏng",
  "not-eligible": "Không đủ điều kiện giả định",
  "proposal-already-executed": "Đề xuất đã thực thi",
  "request-already-paid": "Request ID đã thanh toán",
  "insufficient-budget": "Thiếu ngân sách",
  applied: "Đã nạp thêm trong mô phỏng",
  "balance-overflow": "Vượt giới hạn uint256",
};

function Outcome({ outcome }: { outcome: StepTrace["outcome"] | null }) {
  return outcome === null ? <span>Chưa thử thực thi</span> : <span className="what-if-outcome" data-outcome={outcome}>{outcomeLabels[outcome]}</span>;
}

function IdList({ title, ids, requests = false }: { title: string; ids: readonly string[]; requests?: boolean }) {
  return <section className="what-if-id-list" aria-label={title}>
    <h4>{title} ({ids.length})</h4>
    {ids.length === 0 ? <p>Không có.</p> : <ul>{ids.map(id => <li key={id}>{requests
      ? <GovernanceAddress address={id} label="Request ID" />
      : <code>{id}</code>}</li>)}</ul>}
  </section>;
}

function VariantResult({ name, baseline, result }: { name: string; baseline: boolean; result: SimulationResult }) {
  return <article className="what-if-variant" aria-label={`Kết quả ${name}`}>
    <header className="what-if-section-heading"><h3>{name}</h3>{baseline && <span className="what-if-baseline">Kịch bản gốc</span>}</header>
    <div className="what-if-treasury"><span>Địa chỉ ngân quỹ</span><GovernanceAddress address={result.treasuryAddress} label="địa chỉ ngân quỹ" /></div>
    <dl className="what-if-kpis">
      <div className="what-if-kpi" data-kpi="initialBalance"><dt>Số dư ban đầu</dt><dd>{formatWhatIfBUD(result.initialBalance)}</dd></div>
      <div className="what-if-kpi" data-kpi="totalTopUps"><dt>Tổng nạp thêm</dt><dd>{formatWhatIfBUD(result.totalTopUps)}</dd></div>
      <div className="what-if-kpi" data-kpi="totalDisbursed"><dt>Tổng giải ngân</dt><dd>{formatWhatIfBUD(result.totalDisbursed)}</dd></div>
      <div className="what-if-kpi" data-kpi="finalBalance"><dt>Số dư cuối</dt><dd>{formatWhatIfBUD(result.finalBalance)}</dd></div>
      <div className="what-if-kpi" data-kpi="executedProposalCount"><dt>Số đề xuất đã thực thi</dt><dd>{result.executedProposalIds.length}</dd></div>
    </dl>
    <div className="what-if-id-lists">
      <IdList title="Đề xuất đã thực thi" ids={result.executedProposalIds} />
      <IdList title="Đề xuất thất bại, chưa từng thành công" ids={result.failedProposalIds} />
      <IdList title="Đề xuất chưa thử thực thi" ids={result.unattemptedProposalIds} />
      <IdList title="Request ID đã thanh toán" ids={result.paidRequestIds} requests />
    </div>
    <div className="what-if-table-scroll" role="region" aria-label={`Tổng hợp đề xuất — ${name}`} tabIndex={0}><table className="what-if-table what-if-proposals">
      <caption>Tổng hợp đề xuất — {name}</caption>
      <thead><tr><th scope="col">Proposal ID</th><th scope="col">Request ID</th><th scope="col">Số lần thử</th><th scope="col">Kết quả lần cuối</th><th scope="col">Đã từng thực thi</th></tr></thead>
      <tbody>{result.proposals.map(proposal => <tr key={proposal.proposalId}>
        <th scope="row"><code>{proposal.proposalId}</code></th>
        <td><GovernanceAddress address={proposal.requestId} label="Request ID" /></td>
        <td>{proposal.attempts}</td><td><Outcome outcome={proposal.lastOutcome} /></td><td>{proposal.executed ? "Có" : "Không"}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="what-if-table-scroll" role="region" aria-label={`Toàn bộ bước mô phỏng — ${name}`} tabIndex={0}><table className="what-if-table what-if-trace">
      <caption>Toàn bộ bước mô phỏng — {name}</caption>
      <thead><tr><th scope="col">Bước (từ 0)</th><th scope="col">Loại bước</th><th scope="col">Proposal ID</th><th scope="col">Request ID</th><th scope="col">Người nhận</th><th scope="col">Số tiền</th><th scope="col">Kết quả</th><th scope="col">Số dư trước</th><th scope="col">Số dư sau</th></tr></thead>
      <tbody>{result.trace.map(step => <tr key={step.stepIndex}>
        <th scope="row">{step.stepIndex}</th><td><code>{step.kind}</code></td>
        <td>{step.kind === "execute" ? <code>{step.proposalId}</code> : "—"}</td>
        <td>{step.kind === "execute" ? <GovernanceAddress address={step.requestId} label="Request ID" /> : "—"}</td>
        <td>{step.kind === "execute" ? <GovernanceAddress address={step.recipient} label="người nhận" /> : "—"}</td>
        <td>{formatWhatIfBUD(step.amount)}</td><td><Outcome outcome={step.outcome} /></td>
        <td>{formatWhatIfBUD(step.balanceBefore)}</td><td>{formatWhatIfBUD(step.balanceAfter)}</td>
      </tr>)}</tbody>
    </table>{result.trace.length === 0 && <p>Không có bước mô phỏng.</p>}</div>
  </article>;
}

export default function WhatIfResults({ comparison }: { comparison: ScenarioComparison }) {
  const downloads = useRef(new Map<string, number>());
  useEffect(() => {
    const pending = downloads.current;
    return () => {
      for (const [url, timer] of pending) { window.clearTimeout(timer); URL.revokeObjectURL(url); }
      pending.clear();
    };
  }, []);

  function download() {
    const url = URL.createObjectURL(new Blob([stringifySimulation(comparison)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "what-if-comparison.json";
    document.body.appendChild(anchor);
    try { anchor.click(); } finally {
      anchor.remove();
      const timer = window.setTimeout(() => { URL.revokeObjectURL(url); downloads.current.delete(url); }, 1000);
      downloads.current.set(url, timer);
    }
  }

  return <section className="what-if-results" aria-label="Kết quả mô phỏng giả định">
    <header className="what-if-section-heading"><p>Đã mô phỏng {comparison.variants.length} kế hoạch độc lập.</p><button type="button" className="what-if-download" onClick={download}>Tải JSON kết quả</button></header>
    <p>Kết quả giả định từ SDK, không phải giao dịch hay bảo đảm thực thi trên chuỗi.</p>
    {comparison.variants.map(variant => <VariantResult key={variant.name} name={variant.name} baseline={variant.name === comparison.baselineName} result={variant.result} />)}
    <section className="what-if-differences" aria-label="So sánh với kịch bản gốc">
      <h3>So sánh với kịch bản gốc: {comparison.baselineName}</h3>
      <p>Chênh lệch có dấu = kịch bản thay thế − kịch bản gốc.</p>
      {comparison.differences.length === 0 && <p>Chưa có kịch bản thay thế để so sánh.</p>}
      {comparison.differences.map(difference => <article className="what-if-difference" key={difference.name} aria-label={`Chênh lệch ${difference.name}`}>
        <h4>{difference.name}</h4>
        <dl className="what-if-kpis">
          <div className="what-if-kpi" data-delta="totalDisbursed"><dt>Chênh lệch giải ngân</dt><dd>{formatWhatIfBUD(difference.totalDisbursedDelta, true)}</dd></div>
          <div className="what-if-kpi" data-delta="totalTopUps"><dt>Chênh lệch nạp thêm</dt><dd>{formatWhatIfBUD(difference.totalTopUpsDelta, true)}</dd></div>
          <div className="what-if-kpi" data-delta="finalBalance"><dt>Chênh lệch số dư cuối</dt><dd>{formatWhatIfBUD(difference.finalBalanceDelta, true)}</dd></div>
        </dl>
        <div className="what-if-id-lists"><IdList title="Đề xuất mới được thực thi" ids={difference.newlyExecutedProposalIds} /><IdList title="Đề xuất không còn được thực thi" ids={difference.noLongerExecutedProposalIds} /></div>
        {difference.totalTopUpsDelta !== 0n && <p className="what-if-caveat">Tổng nạp thêm khác nhau: chênh lệch này không chỉ do thứ tự thực thi.</p>}
      </article>)}
    </section>
  </section>;
}
