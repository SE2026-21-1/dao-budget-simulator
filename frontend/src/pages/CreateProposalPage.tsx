import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { keccak256, toHex, type Address } from "viem";
import { deployment } from "../chain/config";
import { useWallet, walletSession } from "../chain/wallet";
import { assertCanPropose, assertWritable, buildProposal, newRequestId, proposalIdForActions, proposalIdFromReceipt, sendGovernor, validateProposalForm } from "../chain/transactions";
import { useTransaction } from "../chain/useTransaction";
import TransactionStatus from "../components/TransactionStatus";
import { loadSummary, type Summary } from "../data/api";

function CreateProposalPage() {
  const wallet = useWallet();
  const transaction = useTransaction();
  const [loadedSummary, setLoadedSummary] = useState<{ attempt: number; summary?: Summary; signal?: AbortSignal; error?: string }>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [requestId] = useState(newRequestId);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const summary = loadedSummary?.attempt === loadAttempt ? loadedSummary.summary ?? null : null;
  const loadError = loadedSummary?.attempt === loadAttempt ? loadedSummary.error ?? null : null;

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    loadSummary(undefined, controller.signal).then(
      (value) => { if (mounted) setLoadedSummary({ attempt: loadAttempt, summary: value, signal: controller.signal }); },
      (cause: unknown) => { if (mounted) setLoadedSummary({ attempt: loadAttempt, error: cause instanceof Error ? cause.message : "Không tải được summary." }); },
    );
    return () => { mounted = false; controller.abort(); };
  }, [loadAttempt]);

  const validation = validateProposalForm(title, body, recipient, amount, deployment?.treasury);
  const ready = Boolean(summary?.context.dataKind === "chain" && summary.context.sync?.status !== "not_ready" && !loadedSummary?.signal?.aborted && deployment && wallet.account && wallet.chainId === deployment.chainId);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setFormError(null); setSubmittedId(null);
    try {
      if (!reviewing) throw new Error("Hãy xem lại nội dung trước khi ký.");
      assertWritable(wallet.account, wallet.chainId, summary?.context, loadedSummary?.signal);
      if (validation) throw new Error(validation);
      const payload = buildProposal(title, body, recipient as Address, amount, requestId, deployment!.treasury);
      const expectedId = proposalIdForActions(payload.targets, payload.values, payload.calldatas, keccak256(toHex(payload.description)));
      await transaction.run(
        async () => {
          const session = walletSession(wallet.account!, loadedSummary?.signal);
          await assertCanPropose(wallet.account!);
          return sendGovernor(session, "propose", [payload.targets, payload.values, payload.calldatas, payload.description]);
        },
        (receipt) => {
          setSubmittedId(receipt.to?.toLowerCase() === deployment!.governor.toLowerCase()
            ? proposalIdFromReceipt(receipt.logs, deployment!.governor, expectedId) : null);
          setLoadAttempt((value) => value + 1);
        },
        (receipt) => {
          if (receipt.to?.toLowerCase() !== deployment!.governor.toLowerCase() ||
              proposalIdFromReceipt(receipt.logs, deployment!.governor, expectedId) === null)
            throw new Error("Receipt không xác nhận ProposalCreated đúng Governor và payload đã gửi.");
        },
      );
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Không thể tạo đề xuất."); }
  };

  return <div className="editorial-page-view explorer-create-proposal">
    <Link to="/proposals" className="back-link">← Danh sách đề xuất</Link>
    <div className="page-heading"><div><p className="page-heading__eyebrow">Quản trị DAO · Tạo đề xuất</p><h1>Đề xuất chi ngân sách</h1><p className="page-heading__description">Một đề xuất tương ứng với một khoản chi BUD tới một địa chỉ nhận.</p></div></div>
    <form className="panel proposal-form" onSubmit={(event) => void submit(event)}>
      <div className="panel__header"><h2>Thông tin khoản chi</h2></div>
      {loadError && <p className="wallet-error" role="alert">{loadError}</p>}
      <button type="button" className="button-secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Tải dữ liệu mới nhất</button>
      {!ready && <p className="notice">Có thể chuẩn bị nội dung tại đây. Để gửi proposal, cần API dữ liệu chain, deployment thật và ví ở đúng mạng.</p>}
      {summary?.context.sync?.status === "not_ready" && <p className="wallet-error" role="alert">API chưa sẵn sàng; tải snapshot canonical mới trước khi gửi đề xuất.</p>}
      {(summary?.context.sync?.status === "lagging" || (summary?.context.sync?.lagSeconds != null && BigInt(summary.context.sync.lagSeconds) > 30n)) && <p className="notice" role="alert">Indexer đang đồng bộ chậm; số liệu có thể cũ.</p>}
      <div className="explorer-form-field">
        <label className="field-label" htmlFor="proposal-title">Tiêu đề · 5–120 ký tự</label>
        <input id="proposal-title" className="field-control" aria-describedby="proposal-title-help" value={title} onChange={(event) => { setTitle(event.target.value); setReviewing(false); }} required />
        <p id="proposal-title-help" className="explorer-field-help">Tên ngắn gọn để nhận diện khoản chi trong danh sách đề xuất.</p>
      </div>
      <div className="explorer-form-field">
        <label className="field-label" htmlFor="proposal-body">Mô tả · 20–2.000 ký tự</label>
        <textarea id="proposal-body" className="field-control" aria-describedby="proposal-body-help" value={body} onChange={(event) => { setBody(event.target.value); setReviewing(false); }} required rows={6} />
        <p id="proposal-body-help" className="explorer-field-help">Nêu mục đích sử dụng ngân sách và nội dung để thành viên DAO xem xét.</p>
      </div>
      <div className="explorer-form-row">
        <div className="explorer-form-field">
          <label className="field-label" htmlFor="proposal-recipient">Địa chỉ nhận</label>
          <input id="proposal-recipient" className="field-control" aria-describedby="proposal-recipient-help" value={recipient} onChange={(event) => { setRecipient(event.target.value); setReviewing(false); }} autoComplete="off" spellCheck={false} required />
          <p id="proposal-recipient-help" className="explorer-field-help">Kiểm tra đầy đủ địa chỉ nhận BUD trước khi xem lại.</p>
        </div>
        <div className="explorer-form-field">
          <label className="field-label" htmlFor="proposal-amount">Số tiền BUD</label>
          <input id="proposal-amount" className="field-control" aria-describedby="proposal-amount-help" value={amount} onChange={(event) => { setAmount(event.target.value); setReviewing(false); }} inputMode="decimal" placeholder="1000.5" required />
          <p id="proposal-amount-help" className="explorer-field-help">Đơn vị BUD. Dùng dấu chấm cho phần thập phân, ví dụ 1000.5.</p>
        </div>
      </div>
      {validation && (title || body || recipient || amount) && <p className="wallet-error" role="status">{validation}</p>}
      {!reviewing ? <button type="button" className="button-secondary" disabled={Boolean(validation) || !title || !body || !recipient || !amount} onClick={() => setReviewing(true)}>Tiếp tục: xem lại</button> :
        <div className="proposal-review" role="region" aria-label="Xem lại đề xuất"><h3>Kiểm tra trước khi ký</h3><p>Tiêu đề: <strong>{title}</strong></p><p>Mô tả: {body}</p><p>Người nhận: <code>{recipient}</code></p><p>Số tiền: {amount} BUD</p><p>Request ID: <code>{requestId}</code></p><p>Native value: 0 ETH</p><p>Phí gas được ví hiển thị trước khi bạn xác nhận chữ ký.</p><button type="button" className="button-secondary" onClick={() => setReviewing(false)}>Chỉnh sửa</button></div>}
      {formError && <p className="wallet-error" role="alert">{formError}</p>}
      {submittedId && <p className="proposal-full-id" role="status">Proposal ID: <Link to={`/proposals/${submittedId}`}>{submittedId}</Link>. API có thể cần thời gian để index giao dịch.</p>}
      <TransactionStatus {...transaction} />
      {reviewing && <button className="button-primary" type="submit" disabled={!ready || Boolean(validation) || transaction.busy || submittedId !== null}>Ký và tạo đề xuất</button>}
    </form>
  </div>;
}

export default CreateProposalPage;
