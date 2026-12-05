import { useEffect, useState } from "react";
import { deployment, explorerUrl } from "../chain/config";
import type { TransactionController } from "../chain/useTransaction";
import GovernanceAddress from "../components/GovernanceAddress";
import TokenAmount from "../components/TokenAmount";
import WalletPanel from "../components/WalletPanel";
import { loadSummary, type Summary } from "../data/api";
import { formatGovernanceDuration, formatQuorum, governanceClock } from "../data/governance";

const ruleIcons = {
  supply: "M4 7c0-5 16-5 16 0s-16 5-16 0v5c0 5 16 5 16 0V7 M4 12v5c0 5 16 5 16 0v-5",
  threshold: "M14 2H6v20h12V6z M14 2v5h4 M8 14h8 M12 10v8",
  quorum: "M16 21v-3c0-4-12-4-12 0v3 M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M17 4a4 4 0 0 1 0 7 M19 15c2 1 3 2 3 6",
  delay: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2",
  period: "M4 11h16l2 9H2z M8 11l-2-5 8-3 3 8 M7 16h10",
  timelock: "M5 10h14v11H5z M8 10V6a4 4 0 0 1 8 0v4",
};

function RuleIcon({ name }: { name: keyof typeof ruleIcons }) {
  return <span className="governance-iconbox"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ruleIcons[name]} /></svg></span>;
}

function GovernanceParameters({ summary, onRefresh }: { summary: Summary; onRefresh: () => void }) {
  const { governance, context } = summary;
  const clock = governanceClock(governance.clockMode);
  const votingUnit = clock === "timestamp" ? "giây" : clock === "blocknumber" ? "block" : "đơn vị clock (chưa hỗ trợ)";
  const votingDuration = (value: string) => clock === "timestamp" ? formatGovernanceDuration(value) : `${value} ${votingUnit}`;
  const sync = context.sync;
  const stale = sync?.status === "lagging" || (sync?.lagSeconds != null && BigInt(sync.lagSeconds) > 30n);
  return <>
    <div className="governance-rules">
      <div className="governance-rule"><RuleIcon name="supply" /><span className="governance-label">Tổng cung GOV</span><strong><TokenAmount rawAmount={governance.totalSupply} symbol="GOV" /></strong><span className="governance-muted">Tổng lượng token quản trị</span></div>
      <div className="governance-rule"><RuleIcon name="threshold" /><span className="governance-label">Ngưỡng tạo đề xuất</span><strong><TokenAmount rawAmount={governance.proposalThreshold} symbol="GOV" /></strong><span className="governance-muted">Quyền biểu quyết tại checkpoint</span></div>
      <div className="governance-rule"><RuleIcon name="quorum" /><span className="governance-label">Quorum</span><strong>{formatQuorum(governance.quorumNumerator, governance.quorumDenominator)}</strong><span className="governance-muted">For + Abstain · tỷ lệ cấu hình; quorum từng đề xuất lấy tại snapshot</span></div>
      <div className="governance-rule"><RuleIcon name="delay" /><span className="governance-label">Thời gian chờ bỏ phiếu</span><strong aria-label={`${governance.votingDelay} ${votingUnit}`}>{votingDuration(governance.votingDelay)}</strong><span className="governance-muted">Voting delay · {governance.votingDelay} {votingUnit}</span></div>
      <div className="governance-rule"><RuleIcon name="period" /><span className="governance-label">Thời gian bỏ phiếu</span><strong aria-label={`${governance.votingPeriod} ${votingUnit}`}>{votingDuration(governance.votingPeriod)}</strong><span className="governance-muted">Voting period · {governance.votingPeriod} {votingUnit}</span></div>
      <div className="governance-rule"><RuleIcon name="timelock" /><span className="governance-label">Thời gian Timelock</span><strong aria-label={`${governance.timelockDelay} giây`}>{formatGovernanceDuration(governance.timelockDelay)}</strong><span className="governance-muted">Timelock delay · {governance.timelockDelay} giây</span></div>
    </div>
    {clock === "unsupported" && <p className="governance-ruletext" role="note">Clock mode chưa được hỗ trợ: <code>{governance.clockMode}</code>. Không quy đổi thời gian bỏ phiếu sang giây.</p>}
    <footer className="governance-source" aria-label="Thông tin snapshot">
      <p>{context.dataKind === "chain" ? "API" : "Dữ liệu mô phỏng"} · Block #<code>{context.asOfBlock}</code> · Revision <code>{context.snapshotRevision}</code></p>
      <p>Block hash: <code>{context.asOfBlockHash}</code></p>
      <p>Chain ID: <code>{context.chainId}</code> · Deployment ID: <code>{context.deploymentId}</code> · Clock: <code>{governance.clockMode}</code></p>
      {context.dataKind === "chain" && <p>Đồng bộ lúc tải: {sync?.status ?? "chưa xác định"}</p>}
      {sync?.status === "not_ready" ? <p role="alert">API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu.</p> :
        stale && <p role="alert">Indexer đang đồng bộ chậm; số liệu có thể cũ.{sync?.lagSeconds != null && <> Độ trễ: {sync.lagSeconds} giây.</>}</p>}
      <button type="button" className="button-secondary" onClick={onRefresh}>Tải dữ liệu mới nhất</button>
    </footer>
  </>;
}

function contractExplorer(summary: Summary): string | undefined {
  const { context, governance, treasury } = summary;
  return explorerUrl && deployment && context.dataKind === "chain" &&
    context.chainId === String(deployment.chainId) && context.deploymentId === deployment.deploymentId &&
    governance.governor.toLowerCase() === deployment.governor.toLowerCase() &&
    governance.timelock.toLowerCase() === deployment.timelock.toLowerCase() &&
    governance.govToken.address.toLowerCase() === deployment.govToken.toLowerCase() &&
    treasury.address.toLowerCase() === deployment.treasury.toLowerCase() &&
    treasury.token.address.toLowerCase() === deployment.budToken.toLowerCase()
    ? explorerUrl : undefined;
}

export default function GovernancePage({ transaction }: { transaction: TransactionController }) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; summary?: Summary; error?: string }>();
  const summary = loaded?.attempt === attempt ? loaded.summary : undefined;
  const error = loaded?.attempt === attempt ? loaded.error : undefined;
  const refresh = () => setAttempt(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    loadSummary(undefined, controller.signal).then(
      value => { if (!controller.signal.aborted) setLoaded({ attempt, summary: value }); },
      (cause: unknown) => { if (!controller.signal.aborted) setLoaded({ attempt, error: cause instanceof Error ? cause.message : "Không tải được thông số quản trị." }); },
    );
    return () => controller.abort();
  }, [attempt]);
  const explorer = summary ? contractExplorer(summary) : undefined;
  const contracts = summary ? [
    { label: "Governance Token", address: summary.governance.govToken.address },
    { label: "Governor", address: summary.governance.governor },
    { label: "TimelockController", address: summary.governance.timelock },
  ] : [];
  return <div className="editorial-page-view explorer-governance-page">
    <header className="editorial-page-header governance-heading"><div><h1 className="editorial-title">Quản trị DAO</h1><p className="editorial-description">Quản lý quyền biểu quyết và theo dõi các quy tắc quản trị của DAO.</p></div></header>
    <div className="governance">
      <section className="governance-card" id="wallet-panel" aria-labelledby="governance-wallet-heading" tabIndex={-1}>
        <div className="governance-cardhead"><h2 id="governance-wallet-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h17v14H3z M3 6l13-3v3 M20 11h-6v5h6" /></svg>Tài khoản quản trị</h2></div>
        <WalletPanel transaction={transaction} />
      </section>
      <section className="governance-card" aria-labelledby="governance-parameters-heading" aria-busy={!summary && !error}>
        <div className="governance-cardhead"><h2 id="governance-parameters-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4" /></svg>Thông số quản trị DAO</h2>{summary && <span className="governance-muted">Snapshot #{summary.context.asOfBlock}</span>}</div>
        {summary ? <GovernanceParameters summary={summary} onRefresh={refresh} /> : error
          ? <div><p className="wallet-error" role="alert">{error}</p><button type="button" className="button-secondary" onClick={refresh}>Thử lại</button></div>
          : <p className="governance-muted" role="status">Đang tải thông số quản trị…</p>}
      </section>
      <section className="governance-card" aria-labelledby="governance-process-heading">
        <div className="governance-cardhead"><h2 id="governance-process-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h4v4H4z M10 7h4 M16 5h4v4h-4z M18 11v4 M16 17h4v4h-4z M14 19h-4 M4 17h4v4H4z M6 15v-4" /></svg>Quy trình quản trị</h2></div>
        <ol className="governance-flow">{["Đề xuất", "Bỏ phiếu", "Thông qua", "Timelock", "Thực thi"].map((step, index) => <li className="governance-step" key={step}><span className="governance-number" aria-hidden="true">{index + 1}</span><span>{step}</span></li>)}</ol>
        <p className="governance-ruletext">Sau khi kết thúc bỏ phiếu, đề xuất phải đạt quorum (For + Abstain) và For &gt; Against. Đề xuất thông qua cần được xếp hàng. Chỉ thực thi khi operation của Timelock ở trạng thái Ready và các điều kiện thực thi khác vẫn hợp lệ. Trạng thái đề xuất của Governor khác trạng thái operation của Timelock. Sơ đồ chỉ giải thích quy trình, không quyết định điều kiện giao dịch hoặc bảo đảm giải ngân thành công.</p>
      </section>
      <section className="governance-card" aria-labelledby="governance-contracts-heading">
        <div className="governance-cardhead"><h2 id="governance-contracts-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5-6 7 6 7 M16 5l6 7-6 7 M14 3l-4 18" /></svg>Smart Contracts</h2>{summary && <span className="governance-muted">{summary.context.dataKind === "synthetic" ? "Địa chỉ mô phỏng" : explorer ? "Địa chỉ khớp deployment đã cấu hình" : "Địa chỉ từ API"}</span>}</div>
        {summary ? <div className="governance-contracts">{contracts.map(contract => <div className="governance-contract" key={contract.label}><h3>{contract.label}</h3><GovernanceAddress {...contract} href={explorer ? `${explorer}/address/${contract.address}` : undefined} /></div>)}</div>
          : <p className="governance-muted">{error ? "Không có địa chỉ contract đã xác thực. Thử tải lại thông số quản trị." : "Đang tải địa chỉ contract…"}</p>}
      </section>
    </div>
  </div>;
}
