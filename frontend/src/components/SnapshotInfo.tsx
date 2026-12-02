import type { FixtureContext } from "../data/proposals";

type SnapshotInfoProps = {
  context: FixtureContext;
  variant: "sidebar" | "wide";
  onRefresh?: () => void;
};

// QA07 consumers read canonical hash/revision code text; keep presentation out of those values.
export default function SnapshotInfo({ context, variant, onRefresh }: SnapshotInfoProps) {
  const sync = context.sync;
  const stale = sync?.status === "lagging" || (sync?.lagSeconds != null && BigInt(sync.lagSeconds) > 30n);
  return <section className={`snapshot-info snapshot-info--${variant} card${variant === "sidebar" ? " side-card" : ""}`} aria-label="Thông tin snapshot">
    <h2 className="snapshot-info__title heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 10 5-10 5-10-5zM2 12l10 5 10-5M2 16l10 5 10-5" /></svg>Thông tin snapshot</h2>
    <p className="snapshot-info__summary sr-only">
      {context.dataKind === "chain" ? "API" : "Fixture"} · Block {context.asOfBlock} · Snapshot
      {" · Chain ID: "}{context.chainId}{" · Deployment ID: "}{context.deploymentId}
      {context.dataKind === "chain" && <> · Đồng bộ lúc tải: {sync?.status ?? "chưa xác định"}</>}
    </p>
    <dl className="snapshot-info__metadata">
      <div className="snapshot-row"><dt>Block (H) </dt><dd><b className="snapshot-info__block">{context.asOfBlock}</b></dd></div>
      <div className="snapshot-row"><dt>Nguồn dữ liệu </dt><dd><b className="snapshot-info__source source" title={context.deploymentId}>{context.dataKind === "chain" ? "API" : "Dữ liệu mô phỏng"}</b></dd></div>
      <div className="snapshot-row"><dt>Block hash </dt><dd><code className="sr-only">{context.asOfBlockHash}</code><b className="snapshot-info__hash" title={context.asOfBlockHash} aria-hidden="true">{context.asOfBlockHash.slice(0, 8)}…{context.asOfBlockHash.slice(-4)}</b></dd></div>
      <div className="snapshot-row"><dt>Revision </dt><dd><b><code>{context.snapshotRevision}</code></b></dd></div>
    </dl>
    {sync?.status === "not_ready" ? <p className="snapshot-info__warning wallet-error" role="alert">API chưa sẵn sàng. Tải snapshot canonical mới để cập nhật số liệu.</p> :
      stale && <p className="snapshot-info__warning notice" role="alert">Indexer đang đồng bộ chậm; số liệu có thể cũ.{sync?.lagSeconds != null && <> Độ trễ: {sync.lagSeconds} giây.</>}</p>}
    {onRefresh && <button type="button" className="button-secondary snapshot-info__refresh refresh" onClick={onRefresh}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6" /></svg>Tải dữ liệu mới nhất</button>}
  </section>;
}
