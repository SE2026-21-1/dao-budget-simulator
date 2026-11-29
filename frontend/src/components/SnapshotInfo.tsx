import type { FixtureContext } from "../data/proposals";

export default function SnapshotInfo({ context }: { context: FixtureContext }) {
  return <details className="snapshot-info" aria-label="Thông tin snapshot">
    <summary className="snapshot-info__summary">
      {context.dataKind === "chain" ? "API" : "Fixture"} · Block {context.asOfBlock} · <span>Thông tin snapshot</span>
      {context.dataKind === "chain" && <> · Đồng bộ lúc tải: {context.sync?.status ?? "chưa xác định"}</>}
    </summary>
    <div className="snapshot-info__metadata">
      <p>H: <code>{context.asOfBlock}</code></p>
      <p>Hash <code>{context.asOfBlockHash}</code></p>
      <p>Revision <code>{context.snapshotRevision}</code></p>
    </div>
  </details>;
}
