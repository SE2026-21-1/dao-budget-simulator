import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { isAddress } from "viem";
import { deployment, transactionUrl } from "../chain/config";
import { useWallet, sendTokenTransaction, walletSession } from "../chain/wallet";
import { useTransaction } from "../chain/useTransaction";
import { assertWritable, parseBUD, verifyDeployment, verifyTokenOutcome } from "../chain/transactions";
import TreasuryTrend from "./TreasuryTrend";
import TokenAmount from "./TokenAmount";
import { loadTreasurySnapshot, type Summary, type Transfer } from "../data/api";
import type { FixtureContext } from "../data/proposals";
import TransactionStatus from "./TransactionStatus";

function CopyValue({ value, label, context, showLabel = false }: { value: string; label: string; context: FixtureContext; showLabel?: boolean }) {
  const request = useRef(0);
  const [copied, setCopied] = useState<{ value: string; context: FixtureContext; message: string } | null>(null);
  const feedback = copied?.value === value && copied.context === context ? copied.message : "";
  useEffect(() => () => { request.current++; }, [value, context]);

  async function copy() {
    const current = ++request.current;
    setCopied(null);
    try {
      await navigator.clipboard.writeText(value);
      if (current === request.current) setCopied({ value, context, message: `Đã sao chép ${label}.` });
    } catch {
      if (current === request.current) setCopied({ value, context, message: "Không thể sao chép. Vui lòng thử lại." });
    }
  }

  return <>
    <button type="button" className="treasury-copy" aria-label={`Sao chép ${label} ${value}`} onClick={copy}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5H5v11h3" /></svg>
      {showLabel && <span>Sao chép</span>}
    </button>
    <span className="treasury-copy-feedback" role="status" aria-atomic="true">{feedback}</span>
  </>;
}

function ShortValue({ value, treasury }: { value: string; treasury?: string }) {
  const isTreasury = treasury !== undefined && value.toLowerCase() === treasury.toLowerCase();
  return <span className="treasury-address" title={value}>
    <span aria-hidden="true">{isTreasury ? "Treasury" : <code>{value.slice(0, 10)}…{value.slice(-6)}</code>}</span>
    <span className="sr-only">{isTreasury ? `Treasury: ${value}` : value}</span>
  </span>;
}

type DirectionFilter = "all" | "in" | "out" | "self";

export default function TreasurySection({ context, snapshotSignal, onConfirmed, onSnapshotError }: { context: FixtureContext; snapshotSignal: AbortSignal; onConfirmed: () => void; onSnapshotError: (error: unknown) => void }) {
  const wallet = useWallet();
  const transaction = useTransaction("treasury-deposit", {
    scope: `${context.dataKind}:${context.chainId}:${context.deploymentId}:${deployment?.chainId}:${deployment?.deploymentId}:${deployment?.treasury}:${deployment?.budToken}:${wallet.account?.toLowerCase()}:${wallet.chainId}`,
    onReceipt: onConfirmed,
  });
  const [loaded, setLoaded] = useState<{ context: FixtureContext; summary?: Summary; transfers?: Transfer[]; signal?: AbortSignal; error?: string }>();
  const [amount, setAmount] = useState("");
  const [historyState, setHistoryState] = useState<{ context: FixtureContext; page: number; direction: DirectionFilter }>({ context, page: 0, direction: "all" });
  const [depositError, setDepositError] = useState<string | null>(null);
  const summary = loaded?.context === context ? loaded.summary ?? null : null;
  const transfers = loaded?.context === context ? loaded.transfers ?? [] : [];
  const error = loaded?.context === context ? loaded.error ?? null : null;
  const page = historyState.context === context ? historyState.page : 0;
  const direction = historyState.context === context ? historyState.direction : "all";
  const setPage = (value: number) => setHistoryState({ context, page: value, direction });
  const filteredTransfers = direction === "all" ? transfers : transfers.filter((transfer) => transfer.direction === direction);
  const pageCount = Math.max(1, Math.ceil(filteredTransfers.length / 10));
  const depositDisabledReason = snapshotSignal.aborted
    ? "Snapshot không còn dùng để ký giao dịch. Tải dữ liệu canonical mới để nạp quỹ."
    : context.sync?.status === "not_ready"
      ? "API chưa sẵn sàng. Tải dữ liệu canonical mới trước khi nạp quỹ."
      : context.dataKind !== "chain"
        ? "Chưa thể nạp quỹ trong dữ liệu mô phỏng."
        : !deployment
          ? "Chưa cấu hình deployment thật để nạp quỹ."
          : !wallet.account
            ? "Kết nối ví để nạp BUD vào quỹ."
            : wallet.chainId !== deployment.chainId
              ? "Ví đang ở sai mạng. Chuyển sang mạng deployment để nạp quỹ."
              : context.chainId !== String(deployment.chainId) || context.deploymentId !== deployment.deploymentId
                ? "Dữ liệu API không khớp deployment đã cấu hình."
                : !summary
                  ? "Cần tải snapshot Treasury hợp lệ trước khi nạp quỹ."
                  : !isAddress(summary.treasury.address) || summary.treasury.address.toLowerCase() !== deployment.treasury.toLowerCase()
                    ? "Treasury API không khớp deployment."
                    : transaction.busy ? "Giao dịch đang được xử lý." : null;

  useEffect(() => {
    const controller = new AbortController();
    loadTreasurySnapshot(context, controller.signal).then(
      ({ summary, transfers }) => { if (!controller.signal.aborted) setLoaded({ context, summary, transfers, signal: controller.signal }); },
      (cause: unknown) => { if (!controller.signal.aborted) { onSnapshotError(cause); setLoaded({ context, error: cause instanceof Error ? cause.message : "Không tải được Treasury." }); } },
    );
    return () => controller.abort();
  }, [context, onSnapshotError]);

  const deposit = async () => {
    setDepositError(null);
    try {
      assertWritable(wallet.account, wallet.chainId, context, snapshotSignal);
      if (!deployment || !summary || !isAddress(summary.treasury.address) || summary.treasury.address.toLowerCase() !== deployment.treasury.toLowerCase()) throw new Error("Treasury API không khớp deployment.");
      const parsed = parseBUD(amount);
      const treasuryAddress = deployment.treasury;
      const intent = { kind: "transfer" as const, token: deployment.budToken, account: wallet.account!, recipient: treasuryAddress, amount: parsed };
      await transaction.run(async () => {
        const session = walletSession(wallet.account!, AbortSignal.any([snapshotSignal, loaded!.signal!]));
        await verifyDeployment();
        return sendTokenTransaction(session, "transfer", [treasuryAddress, parsed]);
      }, undefined, (receipt) => verifyTokenOutcome(receipt, intent));
    } catch (cause) { setDepositError(cause instanceof Error ? cause.message : "Không gửi được BUD."); }
  };

  return <div className="treasury-section" aria-label="Ngân quỹ Treasury">
    {error && <div className="panel"><p className="wallet-error" role="alert">{error}</p><button type="button" className="button-secondary" onClick={onConfirmed}>Tải dữ liệu mới nhất</button></div>}
    {!summary && !error && <p role="status">Đang tải dữ liệu Treasury…</p>}
    {(snapshotSignal.aborted || context.sync?.status === "not_ready") && <p className="wallet-error" role="alert">Snapshot không còn dùng để ký giao dịch hoặc API chưa sẵn sàng. Receipt/hash vẫn được giữ; tải snapshot canonical mới để nạp quỹ.</p>}
    {summary && <section className="panel treasury-summary" aria-label="Tổng quan Treasury">
      {context.sync?.status === "lagging" && <p className="notice">Indexer đang đồng bộ chậm; số liệu có thể cũ.</p>}
      <div className="treasury-address-line"><span>Địa chỉ Treasury</span><code title={summary.treasury.address}>{summary.treasury.address}</code><CopyValue value={summary.treasury.address} label="địa chỉ Treasury" context={context} showLabel /></div>
      <div className="treasury-stats">
        <div className="treasury-stat treasury-stat--balance"><span>Số dư ngân quỹ</span><strong><TokenAmount rawAmount={summary.treasury.balance} /></strong><small>Tại block {context.asOfBlock}</small></div>
        <div className="treasury-stat"><span>Tổng nhận</span><strong><TokenAmount rawAmount={summary.treasury.totalIn} /></strong><small>Tổng Transfer vào</small></div>
        <div className="treasury-stat"><span>Tổng chi</span><strong><TokenAmount rawAmount={summary.treasury.totalOut} /></strong><small>Tổng Transfer ra</small></div>
      </div>
      <p className="treasury-rounding-note">Số liệu hiển thị có thể được làm tròn.</p>
    </section>}
    {summary && <TreasuryTrend context={context} summary={summary} transfers={transfers} />}
    <section className="panel treasury-deposit" aria-labelledby="treasury-deposit-heading">
      <h2 id="treasury-deposit-heading">Nạp BUD vào quỹ</h2>
      <p id="deposit-amount-help">Chuyển BUD từ ví của bạn tới Treasury.</p>
      <div className="treasury-deposit__row">
        <div className="treasury-deposit__field"><label className="field-label" htmlFor="deposit-amount">Số BUD</label><input id="deposit-amount" className="field-control" aria-describedby="deposit-amount-help deposit-guard-help" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="100" /></div>
        <button type="button" className="button-primary" disabled={depositDisabledReason !== null} onClick={() => void deposit()}>Nạp quỹ</button>
      </div>
      <p id="deposit-guard-help" className="treasury-deposit__explanation">{depositDisabledReason ?? "Sau receipt, giao diện tải snapshot mới nhất đã xuất bản; nếu indexer chưa bắt kịp, bấm Tải dữ liệu mới nhất sau khi index."}</p>
      {depositError && <p className="wallet-error" role="alert">{depositError}</p>}
      <TransactionStatus {...transaction} />
    </section>
    {summary && <section className="panel treasury-history" aria-labelledby="treasury-history-heading">
      <header className="treasury-history__header"><div><h2 id="treasury-history-heading">Lịch sử dòng tiền</h2><p>{filteredTransfers.length} Transfer BUD · snapshot #{context.asOfBlock}</p></div>
        <div className="treasury-history__filter"><label className="sr-only" htmlFor="treasury-direction">Hướng giao dịch</label><select id="treasury-direction" value={direction} onChange={(event) => setHistoryState({ context, page: 0, direction: event.target.value as DirectionFilter })}><option value="all">Tất cả dòng tiền</option><option value="in">Nạp</option><option value="out">Chi</option><option value="self">Nội bộ</option></select></div>
      </header>
      <div className="treasury-history__list explorer-transfer-table-wrap" tabIndex={0} role="region" aria-label="Cuộn bảng Transfer BUD">
        <table className="explorer-transfer-table" role="table" aria-label="Lịch sử Transfer BUD">
          <colgroup><col className="treasury-col--hash" /><col className="treasury-col--block" /><col className="treasury-col--from" /><col className="treasury-col--direction" /><col className="treasury-col--to" /><col className="treasury-col--amount" /></colgroup>
          <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Giao dịch</th><th role="columnheader" scope="col">Block</th><th role="columnheader" scope="col">Người gửi</th><th role="columnheader" scope="col">Hướng</th><th role="columnheader" scope="col">Người nhận</th><th role="columnheader" scope="col">Số tiền</th></tr></thead>
          <tbody role="rowgroup">{filteredTransfers.slice(page * 10, page * 10 + 10).map((transfer) => {
            const url = context.dataKind === "chain" ? transactionUrl(transfer.transactionHash) : null;
            return <tr role="row" key={`${context.snapshotRevision}-${context.asOfBlockHash}-${transfer.transactionHash}-${transfer.logIndex}`}>
              <td role="cell" data-label="Giao dịch"><div className="treasury-hash-line">{url ? <a href={url} target="_blank" rel="noreferrer" aria-label={`Giao dịch ${transfer.transactionHash}`}><ShortValue value={transfer.transactionHash} /></a> : <ShortValue value={transfer.transactionHash} />}<CopyValue value={transfer.transactionHash} label="hash" context={context} /></div>{transfer.proposalId !== null && <Link className="treasury-proposal-link" to={`/proposals/${transfer.proposalId}`} title={`Proposal ${transfer.proposalId}`}>Xem đề xuất<span className="sr-only"> {transfer.proposalId}</span></Link>}</td>
              <td role="cell" data-label="Block">{transfer.blockNumber}</td>
              <td role="cell" data-label="Người gửi"><ShortValue value={transfer.from} treasury={summary.treasury.address} /></td>
              <td role="cell" data-label="Hướng"><span className={`transfer-direction transfer-direction--${transfer.direction}`}>{transfer.direction === "in" ? "Nạp" : transfer.direction === "out" ? "Chi" : "Nội bộ"}</span></td>
              <td role="cell" data-label="Người nhận"><ShortValue value={transfer.to} treasury={summary.treasury.address} /></td>
              <td role="cell" data-label="Số tiền"><strong><TokenAmount rawAmount={transfer.amount} /></strong></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {filteredTransfers.length === 0 && <p>{transfers.length === 0 ? "Chưa có Transfer BUD." : "Không có Transfer BUD theo hướng đã chọn."}</p>}
      <nav className="pagination" aria-label="Phân trang lịch sử"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button><span aria-live="polite">{page + 1} / {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>Sau</button></nav>
    </section>}
  </div>;
}
