import { useEffect, useState } from "react";
import { apiBaseUrl, apiScope, deployment } from "../chain/config";
import { useWallet } from "../chain/wallet";
import { loadHealth, type Health } from "../data/api";

const healthLabels: Record<string, string> = {
  Database: "Cơ sở dữ liệu", Publication: "Công bố dữ liệu", Wallet: "Ví", Network: "Mạng",
};

export default function ApiHealth() {
  const { account, chainId } = useWallet();
  const [attempt, setAttempt] = useState(0);
  const scope = `${apiBaseUrl}:${apiScope?.chainId}:${apiScope?.deploymentId}:${account}:${chainId}`;
  const [result, setResult] = useState<{ scope: string; attempt: number; health?: Health; error?: string }>();
  useEffect(() => {
    if (!apiBaseUrl) return;
    let disposed = false;
    let controller: AbortController | undefined;
    let timer: number | undefined;
    async function refresh() {
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10_000);
      try {
        const health = await loadHealth(controller.signal);
        if (!disposed) setResult({ scope, attempt, health });
      } catch (cause) {
        if (!disposed) setResult({ scope, attempt, error: cause instanceof Error ? cause.message : "Không đọc được health API." });
      } finally {
        clearTimeout(timeout);
        if (!disposed) timer = window.setTimeout(() => { void refresh(); }, 5000);
      }
    }
    void refresh();
    return () => { disposed = true; controller?.abort(); clearTimeout(timer); };
  }, [attempt, scope]);
  const current = result?.attempt === attempt && result.scope === scope ? result : undefined;
  const health = current?.health;
  const sync = health?.context?.sync;
  const stale = sync?.status === "lagging" || (sync?.lagSeconds != null && BigInt(sync.lagSeconds) > 30n);
  const entries = [
    { label: "API", value: !apiBaseUrl ? "Không cấu hình" : current?.error ? "Unavailable" : health?.data.status === "ok" ? "Connected" : health?.data.status === "degraded" ? "Degraded" : health?.data.status === "unavailable" ? "Unavailable" : "Đang kiểm tra", kind: !apiBaseUrl ? "neutral" : current?.error || health?.data.status === "unavailable" ? "bad" : health?.data.status === "ok" ? "good" : health?.data.status === "degraded" ? "warn" : "neutral" },
    { label: "Database", value: health?.data.database ?? "Chưa xác định", kind: health?.data.database === "up" ? "good" : health?.data.database === "down" ? "bad" : "neutral" },
    { label: "Indexer", value: sync?.status ?? health?.data.indexer ?? "Chưa xác định", kind: sync?.status === "synced" ? "good" : sync?.status === "lagging" ? "warn" : sync?.status === "not_ready" ? "bad" : "neutral" },
    { label: "Publication", value: health?.data.publication ?? "Chưa xác định", kind: health?.data.publication === "ready" ? "good" : health?.data.publication ? "bad" : "neutral" },
    { label: "Wallet", value: account ? "Connected" : "Chưa kết nối", kind: account ? "good" : "neutral" },
    { label: "Network", value: !deployment ? "Chưa cấu hình" : !account ? "Chưa kiểm tra" : chainId === deployment.chainId ? "Correct" : "Wrong network", kind: !deployment || !account ? "neutral" : chainId === deployment.chainId ? "good" : "bad" },
  ];
  const bannerKind = entries.some((entry) => entry.kind === "bad") ? "bad"
    : !apiBaseUrl || stale || entries.some((entry) => entry.kind === "warn") ? "warn"
    : entries.every((entry) => entry.kind === "good") ? "good" : "neutral";
  const bannerText = bannerKind === "bad" ? "Hệ thống cần kiểm tra"
    : !apiBaseUrl ? "API chưa cấu hình"
    : bannerKind === "warn" ? "Hệ thống có cảnh báo"
    : bannerKind === "good" ? "Hệ thống hoạt động"
    : "Chưa đủ tín hiệu trạng thái";
  return <section className="api-health api-health--compact card side-card" aria-label="Tình trạng hệ thống">
    <h2 className="heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 10 5-10 5-10-5zM2 12l10 5 10-5M2 16l10 5 10-5" /></svg>Trạng thái hệ thống</h2>
    <p className="api-health__description sr-only">API, dữ liệu xuất bản và kết nối ví</p>
    <div className="health-top">
      <p className={`api-health__banner api-health__banner--${bannerKind} health-badge`} role="status"><i className="dot" aria-hidden="true" />{bannerText}</p>
      <details className="api-health__details"><summary className="link">Chi tiết <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg></summary>
        <p>{apiBaseUrl ? `API: ${apiBaseUrl}` : "Chế độ fixture; API chưa cấu hình."}</p>
        <p>Mạng đích: {deployment?.chain.name ?? "Chưa cấu hình"}</p>
        {apiBaseUrl && <button type="button" className="button-secondary" onClick={() => setAttempt((value) => value + 1)}>Kiểm tra lại</button>}
      </details>
    </div>
    <dl className="api-health__grid">{entries.map((entry) => <div key={entry.label} className="api-health__item health-row"><dt><svg viewBox="0 0 24 24" aria-hidden="true">
      {entry.label === "Database" ? <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0" /></>
        : entry.label === "Indexer" ? <><rect x="3" y="3" width="18" height="7" rx="1" /><rect x="3" y="14" width="18" height="7" rx="1" /><path d="M7 6h1M7 17h1" /></>
        : entry.label === "Publication" ? <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6" />
        : entry.label === "Wallet" ? <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 8V5l13-3v3M21 11h-6v5h6" /></>
        : <><rect x="9" y="2" width="6" height="5" rx="1" /><rect x="2" y="17" width="6" height="5" rx="1" /><rect x="16" y="17" width="6" height="5" rx="1" /><path d="M12 7v5M5 17v-5h14v5" /></>}
    </svg>{healthLabels[entry.label] ?? entry.label}</dt><dd className={`system-state system-state--${entry.kind} value`}>{entry.value}</dd></div>)}</dl>
    {current?.error && <p className="wallet-error" role="alert">{current.error}</p>}
    {!apiBaseUrl && <p className="muted health-note">Chưa có tín hiệu health từ API, database hoặc indexer.</p>}
    {health?.context?.sync?.lagBlocks != null && <p>Độ trễ indexer: {health.context.sync.lagBlocks} block. Độ trễ projection: {health.data.projectionLagBlocks ?? "chưa xác định"} block.</p>}
    {stale && <p className="notice" role="alert">Dữ liệu có thể đã cũ: pipeline chưa xác minh hoặc publication đang trễ. Độ trễ theo dõi: {sync?.lagSeconds ?? "chưa xác định"} giây. Trang tự kiểm tra lại để cập nhật khi indexer phục hồi.</p>}
    {health?.data.rawDecodeComplete === false && <p className="notice">Có raw event chưa giải mã đầy đủ; kiểm tra indexer trước khi dùng số liệu.</p>}
    {health?.data.status === "degraded" && <p className="notice">Dữ liệu có thể chậm hơn blockchain vài block. Số liệu đang xem đúng tại block ghi trong Thông tin snapshot.</p>}
  </section>;
}
