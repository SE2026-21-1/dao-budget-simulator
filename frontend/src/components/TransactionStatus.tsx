import { transactionUrl } from "../chain/config";
import type { TransactionPhase } from "../chain/transactions";

const labels: Record<TransactionPhase, string> = {
  idle: "", signing: "Đang chờ ký trong ví…", submitted: "Đã gửi giao dịch…",
  confirming: "Đang chờ xác nhận trên chain…", success: "Giao dịch đã được xác nhận.",
  rejected: "Bạn đã từ chối ký.", reverted: "Giao dịch bị revert.",
  replaced: "Giao dịch đã bị thay thế; intent ban đầu chưa được xác nhận.",
  unresolved: "Chưa xác định kết quả giao dịch.", error: "Chưa nhận được mã giao dịch.",
};

export default function TransactionStatus({ phase, hash, error, recheck }: { phase: TransactionPhase; hash: string | null; error: string | null; recheck?: () => Promise<unknown> }) {
  if (phase === "idle") return null;
  const url = hash ? transactionUrl(hash) : null;
  return <div className={`transaction-status transaction-status--${phase}`} role="status" aria-live="polite">
    <strong className="transaction-status__title">{labels[phase]}</strong>
    {error && <p className="transaction-status__error">{error}</p>}
    {hash && <p className="transaction-status__metadata">Tx: {url ? <a href={url} target="_blank" rel="noreferrer" title={hash}>{hash}</a> : <code title={hash}>{hash}</code>}</p>}
    {phase === "success" && <p>Đã xác nhận trên chain. Backend có thể chưa đồng bộ; tải dữ liệu mới nhất để kiểm tra số dư và lịch sử.</p>}
    {(phase === "unresolved" || phase === "replaced") && <p>Giữ nguyên hash; không gửi lại khi chưa rõ kết quả.{recheck && <> <button type="button" className="button-secondary" onClick={() => void recheck()}>Kiểm tra lại receipt</button></>}</p>}
  </div>;
}
