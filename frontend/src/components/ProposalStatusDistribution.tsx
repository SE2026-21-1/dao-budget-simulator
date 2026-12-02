import { useId, type CSSProperties } from "react";
import type { FixtureContext, Proposal, ProposalStatus } from "../data/proposals";

const states = [
  { state: "Pending", label: "Chờ bỏ phiếu", color: "#d97706" },
  { state: "Active", label: "Đang bỏ phiếu", color: "#0284c7" },
  { state: "Succeeded", label: "Đã thông qua", color: "#0d9488" },
  { state: "Queued", label: "Đã xếp hàng", color: "#a16207" },
  { state: "Executed", label: "Đã thực thi", color: "#15803d" },
  { state: "Defeated", label: "Không thông qua", color: "#dc2626" },
  { state: "Canceled", label: "Đã hủy", color: "#64748b" },
] as const satisfies readonly { state: ProposalStatus; label: string; color: string }[];

const percentage = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat("vi-VN");

export default function ProposalStatusDistribution({ proposals, context }: {
  proposals: readonly Proposal[];
  context: FixtureContext;
}) {
  const headingId = useId();
  const counts: Record<ProposalStatus, number> = {
    Pending: 0, Active: 0, Succeeded: 0, Queued: 0, Executed: 0, Defeated: 0, Canceled: 0,
  };
  for (const proposal of proposals) counts[proposal.state] += 1;
  const total = proposals.length;
  let offset = 0;
  const distribution = [];
  for (const state of states) {
    const count = counts[state.state];
    distribution.push({
      ...state, count, offset,
      percent: `${percentage.format(total === 0 ? 0 : count / total * 100)}%`,
    });
    offset += count;
  }
  const description = `${countFormat.format(total)} đề xuất: ${distribution.map(({ state, label, count, percent }) => `${label} (${state}): ${countFormat.format(count)} (${percent})`).join(", ")}`;

  return <section className="card proposal-distribution" aria-labelledby={headingId}>
    <header className="distribution-head">
      <div>
        <h2 id={headingId} className="distribution-heading">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18M7 16v-5M12 16V7M17 16V4" /></svg>
          Phân bố trạng thái đề xuất
        </h2>
        <p className="distribution-sub">Tại cùng snapshot #{context.asOfBlock}</p>
      </div>
    </header>
    <div className="distribution-body">
      <svg className="distribution-chart" viewBox="0 0 220 220" role="img" aria-label={description}>
        <circle cx="110" cy="110" r="83" fill="none" stroke="#edf0f3" strokeWidth="24" />
        {distribution.map(({ state, color, count, offset: start }) => count > 0 ? <circle
          key={state} cx="110" cy="110" r="83" pathLength={total} fill="none" stroke={color} strokeWidth="24"
          strokeDasharray={`${count} ${total - count}`} strokeDashoffset={-start} transform="rotate(-90 110 110)"
        /> : null)}
        <text x="110" y="109" className="distribution-total" textAnchor="middle">{countFormat.format(total)}</text>
        <text x="110" y="129" className="distribution-unit" textAnchor="middle">Tổng đề xuất</text>
      </svg>
      <table className="distribution-legend">
        <thead><tr><th scope="col">Trạng thái</th><th scope="col">Số lượng</th><th scope="col">Tỷ lệ</th></tr></thead>
        <tbody>{distribution.map(({ state, label, color, count, percent }) => <tr key={state}>
          <td><span className="distribution-label">
            <span className="distribution-dot" style={{ "--state-color": color } as CSSProperties} aria-hidden="true" />
            {label} <span className="distribution-state">({state})</span>
          </span></td>
          <td className="distribution-count">{countFormat.format(count)}</td>
          <td className="distribution-percent">{percent}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="distribution-foot">7 trạng thái Governor · Ready thuộc Queued, không phải một trạng thái riêng.</p>
  </section>;
}
