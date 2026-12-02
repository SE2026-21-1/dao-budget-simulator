import { Link } from "react-router";
import { formatBUD } from "../data/formatBUD";
import type { Summary, Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";

function balancePath(balance: string, transfers: Transfer[]) {
  const ordered = [...transfers].sort((a, b) => BigInt(a.blockNumber) === BigInt(b.blockNumber)
    ? Number(BigInt(b.logIndex) - BigInt(a.logIndex)) : BigInt(a.blockNumber) > BigInt(b.blockNumber) ? -1 : 1);
  let value = BigInt(balance);
  const history = [value];
  for (const transfer of ordered) {
    if (transfer.direction === "in") value -= BigInt(transfer.amount);
    if (transfer.direction === "out") value += BigInt(transfer.amount);
    history.push(value);
  }
  history.reverse();
  const low = history.reduce((a, b) => a < b ? a : b);
  const high = history.reduce((a, b) => a > b ? a : b);
  const span = high - low || 1n;
  return history.map((amount, index) => `${(index * 100 / Math.max(1, history.length - 1)).toFixed(2)},${(84 - Number((amount - low) * 68n / span)).toFixed(2)}`).join(" ");
}

export default function TreasuryTrend({ context, summary, transfers, standalone = false }: { context: FixtureContext; summary: Summary; transfers: Transfer[]; standalone?: boolean }) {
  const chart = transfers.length > 0 ? <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Biến động số dư Treasury, hiện tại ${formatBUD(summary.treasury.balance)}`}><line x1="0" y1="84" x2="100" y2="84" stroke="#dce6de" strokeWidth=".6" /><line x1="0" y1="50" x2="100" y2="50" stroke="#e6ece8" strokeWidth=".6" /><polyline fill="none" stroke="#087f5b" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={balancePath(summary.treasury.balance, transfers)} /></svg> : null;
  const description = <p>Số dư dựng lại từ {transfers.length} Transfer BUD, kết thúc tại block {context.asOfBlock}.</p>;
  if (standalone) return <section className="dashboard-budget-trend card section" aria-label="Biến động ngân sách">
    <header className="section-head"><h2 className="heading">Biến động ngân sách</h2><Link className="link" to="/treasury">Xem chi tiết ngân quỹ →</Link></header>
    {chart ? <div className="treasury-trend">{description}{chart}</div> : <p>Chưa có Transfer BUD để dựng biến động ngân sách tại block {context.asOfBlock}.</p>}
    <p className="muted amount-rounding-note">Số liệu hiển thị có thể được làm tròn.</p>
  </section>;
  if (!chart) return null;
  return <div className="treasury-trend"><div><h3>Biến động ngân sách</h3>{description}</div>{chart}</div>;
}
