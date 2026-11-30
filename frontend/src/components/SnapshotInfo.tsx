import type { FixtureContext } from "../data/proposals";

// QA07 consumers read canonical hash/revision code text; keep presentation out of those values.
export default function SnapshotInfo({ context, onRefresh }: { context: FixtureContext; onRefresh?: () => void }) {
  return <section className="snapshot-info" aria-label="Thông tin snapshot">
    <header className="snapshot-info__header"><h2 className="snapshot-info__title">Thông tin snapshot</h2></header>
    <p className="snapshot-info__summary sr-only">
      {context.dataKind === "chain" ? "API" : "Fixture"} · Block {context.asOfBlock} · Snapshot
      {context.dataKind === "chain" && <> · Đồng bộ lúc tải: {context.sync?.status ?? "chưa xác định"}</>}
    </p>
    <dl className="snapshot-info__metadata">
      <div><dt>Snapshot </dt><dd>#{context.asOfBlock}</dd></div>
      <div><dt>Nguồn dữ liệu </dt><dd><span className="snapshot-info__source" title={context.deploymentId}>{context.dataKind === "chain" ? "API" : "Fixture"}</span></dd></div>
      <div><dt>H: </dt><dd><span className="snapshot-info__block">{context.asOfBlock}</span></dd></div>
      <div><dt>Hash </dt><dd><code className="sr-only">{context.asOfBlockHash}</code><span className="snapshot-info__hash" title={context.asOfBlockHash} aria-hidden="true">{context.asOfBlockHash.slice(0, 8)}…{context.asOfBlockHash.slice(-4)}</span></dd></div>
      <div><dt>Revision </dt><dd><code>{context.snapshotRevision}</code></dd></div>
    </dl>
    {onRefresh && <button type="button" className="button-secondary snapshot-info__refresh" onClick={onRefresh}>Tải dữ liệu mới nhất</button>}
  </section>;
}
