import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { exactTokenDecimal, formatBUD } from "../data/formatBUD";
import type { Summary, Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";
import TokenAmount from "./TokenAmount";
import { axisAmountLabel, axisBlockLabel, buildTreasuryHistory, integerTicks, normalizedCoordinate, pointAtRatio, type TreasuryPoint } from "./treasuryTrendData";

const directionLabels: Record<string, string> = { in: "Nạp", out: "Chi", self: "Nội bộ" };

function pointDescription(point: TreasuryPoint): string {
  const transfer = point.transfer;
  return `Block #${point.block} · ${transfer
    ? `${directionLabels[transfer.direction]} · transactionIndex ${transfer.transactionIndex} · logIndex ${transfer.logIndex}`
    : point.kind === "start" ? "Mốc đầu (không phải Transfer)" : "Snapshot (không phải Transfer)"}`;
}

export default function TreasuryTrend({ context, summary, transfers }: { context: FixtureContext; summary: Summary; transfers: Transfer[] }) {
  const publication = `${context.chainId}:${context.deploymentId}:${context.dataKind}:${context.asOfBlock}:${context.asOfBlockHash}:${context.snapshotRevision}`;
  const model = useMemo(() => buildTreasuryHistory(summary.treasury.balance, context.asOfBlock, transfers),
    [summary.treasury.balance, context.asOfBlock, transfers]);
  const [selection, setSelection] = useState<{ model: typeof model; publication: string; index: number } | null>(null);
  const [size, setSize] = useState({ width: 900, height: 280 });
  const svg = useRef<SVGSVGElement>(null);
  const rangeId = useId();
  const descriptionId = useId();
  const history = model.history;
  const hasHistory = Boolean(history);
  const selectedIndex = history ? selection?.model === model && selection.publication === publication ? selection.index : history.points.length - 1 : 0;
  const selected = history?.points[selectedIndex];
  const layout = useMemo(() => {
    if (!history) return null;
    const { width, height } = size;
    const left = width < 500 ? 72 : 88;
    const right = width - 16;
    const top = 26;
    const bottom = height - 40;
    const x = (block: bigint) => left + normalizedCoordinate(block, history.firstBlock, history.lastBlock) * (right - left);
    const y = (balance: bigint) => bottom - normalizedCoordinate(balance, history.low, history.high) * (bottom - top);
    const first = history.points[0];
    // H then V preserves block spacing; a single-block domain has no invented block interval.
    const path = `M${left},${y(first.balance)} ${history.points.map(point => `H${x(point.block)} V${y(point.balance)}`).join(" ")} H${right}`;
    return {
      left, right, top, bottom, x, y, path,
      area: `${path} V${bottom} H${left} Z`,
      blockTicks: integerTicks(history.firstBlock, history.lastBlock, width < 380 ? 1 : width < 500 ? 2 : 5),
      balanceTicks: integerTicks(history.low, history.high, 4),
      offsetAxis: history.low > 0n && (history.high - history.low) * 1000n < history.low,
      offsetBlocks: history.lastBlock.toString().length > 8,
    };
  }, [history, size]);

  useEffect(() => {
    const element = svg.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    let active = true;
    const observer = new ResizeObserver(entries => {
      const rectangle = entries[0]?.contentRect;
      if (!active || !rectangle || rectangle.width <= 0) return;
      const width = Math.max(260, rectangle.width);
      const height = Math.max(180, rectangle.height || 280);
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); };
  }, [hasHistory]);

  function choose(index: number) {
    if (history) setSelection({ model, publication, index: Math.max(0, Math.min(history.points.length - 1, index)) });
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (!history) return;
    const next = event.key === "Home" ? 0
      : event.key === "End" ? history.points.length - 1
        : event.key === "ArrowLeft" || event.key === "ArrowDown" ? selectedIndex - 1
          : event.key === "ArrowRight" || event.key === "ArrowUp" ? selectedIndex + 1
            : event.key === "PageDown" ? selectedIndex - 10
              : event.key === "PageUp" ? selectedIndex + 10 : null;
    if (next !== null) { event.preventDefault(); choose(next); }
  }

  function handlePointer(event: PointerEvent<SVGSVGElement>) {
    if (!history || !layout) return;
    const rectangle = event.currentTarget.getBoundingClientRect();
    if (rectangle.width <= 0) return;
    const viewX = (event.clientX - rectangle.left) / rectangle.width * size.width;
    choose(pointAtRatio(history, (viewX - layout.left) / (layout.right - layout.left)));
  }

  return <section className="treasury-trend treasury-card" aria-label="Biến động ngân sách">
    <header className="section-head">
      <div><h2>Biến động ngân sách</h2><p className="muted" id={descriptionId}>Số dư dựng lại từ {transfers.length} Transfer BUD, kết thúc tại block {context.asOfBlock}.</p></div>
      <span className="muted">Theo block thực tế · chọn từng Transfer bằng bàn phím</span>
    </header>
    {!history || !selected || !layout ? <p className="chart-error" role="status">{model.error}</p> : <>
      <div className="chart-selected" aria-live="polite" aria-atomic="true">
        <div><span className="muted">{pointDescription(selected)}</span><strong><TokenAmount rawAmount={selected.balance} /></strong></div>
        <div className="chart-transfer-detail">
          {selected.transfer ? <>
            <span className="muted">Giá trị Transfer · {directionLabels[selected.transfer.direction]}</span>
            <TokenAmount rawAmount={selected.transfer.amount} />
            <div>Hash: <code title={selected.transfer.transactionHash}><span aria-hidden="true">{selected.transfer.transactionHash.slice(0, 10)}…{selected.transfer.transactionHash.slice(-6)}</span><span className="sr-only">{selected.transfer.transactionHash}</span></code></div>
            <div className="sr-only">
              <div>Từ: {selected.transfer.from} · Đến: {selected.transfer.to}</div>
              {selected.transfer.blockHash && <div>Block hash: {selected.transfer.blockHash}</div>}
              {selected.transfer.proposalId != null && <div>Proposal: {selected.transfer.proposalId}</div>}
              {selected.transfer.requestId != null && <div>Request: {selected.transfer.requestId}</div>}
            </div>
          </> : <span className="muted">{selected.kind === "start" && transfers.length === 0
            ? "Mốc đầu · không có Transfer trong dữ liệu"
            : "Mốc số dư · không phát sinh giao dịch tại mốc này"}</span>}
        </div>
      </div>
      {layout.offsetAxis && <p className="muted chart-axis-note">Trục số dư hiển thị phần chênh lệch so với <TokenAmount rawAmount={history.low} />.<span className="sr-only"> Gốc chính xác: {exactTokenDecimal(history.low)} BUD · {history.low.toString()} base units.</span></p>}
      {layout.offsetBlocks && <p className="muted chart-axis-note">Trục block hiển thị khoảng cách (+) từ block #<code>{history.firstBlock.toString()}</code>; giá trị block đầy đủ có trong từng nhãn và mốc đã chọn.</p>}
      <svg ref={svg} className="chart-svg" viewBox={`0 0 ${size.width} ${size.height}`} role="img"
        aria-label={`Biến động số dư Treasury, hiện tại ${formatBUD(summary.treasury.balance)}`}
        aria-describedby={descriptionId} onPointerDown={handlePointer}
        onPointerMove={event => { if (event.pointerType === "mouse" || event.buttons === 1) handlePointer(event); }}>
        <title>Biểu đồ bậc thang số dư BUD theo block</title>
        <text className="chart-axis-label" x="4" y="14">{layout.offsetAxis ? "Δ BUD" : "BUD"}</text>
        {layout.balanceTicks.map(tick => <g key={tick.toString()} className="chart-balance-tick" data-value={tick.toString()}>
          <line x1={layout.left} x2={layout.right} y1={layout.y(tick)} y2={layout.y(tick)} stroke="#e5e8ed" strokeDasharray="3 4" />
          <text x={layout.left - 8} y={layout.y(tick) + 4} textAnchor="end">
            <title>{exactTokenDecimal(tick)} BUD · {tick.toString()} base units</title>
            {layout.offsetAxis ? `+${axisAmountLabel(tick - history.low)}` : axisAmountLabel(tick)}
          </text>
        </g>)}
        {layout.blockTicks.map((block, index) => <g key={block.toString()} className="chart-block-tick" data-value={block.toString()}>
          <line x1={layout.x(block)} x2={layout.x(block)} y1={layout.top} y2={layout.bottom} stroke="#edf0f2" />
          <text x={layout.x(block)} y={size.height - 19} textAnchor={index === 0 ? "start" : index === layout.blockTicks.length - 1 ? "end" : "middle"}>
            <title>Block #{block.toString()}</title>{layout.offsetBlocks ? `+${axisBlockLabel(block - history.firstBlock)}` : block.toString()}
          </text>
        </g>)}
        <text className="chart-axis-label" x={layout.right} y={size.height - 2} textAnchor="end">Block</text>
        <path className="chart-area" d={layout.area} fill="#006b50" opacity=".07" />
        <path className="chart-line" d={layout.path} fill="none" stroke="#006b50" strokeWidth="2" strokeLinejoin="round" />
        <line className="chart-crosshair" x1={layout.x(selected.block)} x2={layout.x(selected.block)} y1={layout.top} y2={layout.bottom} stroke="#006b50" strokeDasharray="4 4" />
        <circle className="chart-indicator" cx={layout.x(selected.block)} cy={layout.y(selected.balance)} r="5" fill="#006b50" stroke="white" strokeWidth="2" />
      </svg>
      <label className="muted chart-selection-label" htmlFor={rangeId}>Chọn mốc dữ liệu (bàn phím hoặc chạm)</label>
      <input id={rangeId} className="chart-range" type="range" min="0" max={history.points.length - 1} step="1" value={selectedIndex}
        aria-valuetext={`${pointDescription(selected)} · ${exactTokenDecimal(selected.balance)} BUD · ${selected.balance.toString()} base units${selected.transfer ? ` · Transfer ${exactTokenDecimal(selected.transfer.amount)} BUD · ${selected.transfer.transactionHash}` : ""}`}
        onInput={event => choose(Number(event.currentTarget.value))} onChange={event => choose(Number(event.currentTarget.value))} onKeyDown={handleKey} />
    </>}
  </section>;
}
