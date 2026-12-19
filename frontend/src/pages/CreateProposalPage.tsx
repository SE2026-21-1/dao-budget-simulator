import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { keccak256, toHex, type Address } from "viem";
import { deployment } from "../chain/config";
import { useWallet, walletSession } from "../chain/wallet";
import { assertCanPropose, assertWritable, buildProposal, newRequestId, parseBUD, proposalIdForActions, proposalIdFromReceipt, readProposalEligibility, sendGovernor, validateProposalFields, validateProposalForm, type ProposalEligibility } from "../chain/transactions";
import { useTransaction } from "../chain/useTransaction";
import TransactionStatus from "../components/TransactionStatus";
import SnapshotInfo from "../components/SnapshotInfo";
import TokenAmount from "../components/TokenAmount";
import GovernanceAddress from "../components/GovernanceAddress";
import { loadSummary, type Summary } from "../data/api";
import { formatGovernanceDuration, governanceClock } from "../data/governance";
import { emptyProposalDraft, useCreateProposalDraft, type CreateProposalDraft } from "./createProposalDraft";

function CreateIcon({ kind }: { kind: "shield" | "coin" | "file" | "paste" }) {
  const paths = {
    shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
    coin: "M4 7c0-5 16-5 16 0s-16 5-16 0v5c0 5 16 5 16 0V7 M4 12v5c0 5 16 5 16 0v-5",
    file: "M14 2H6v20h12V6z M14 2v5h4 M8 12h8 M8 16h8",
    paste: "M8 5H5v16h14V5h-3 M9 3h6v5H9z",
  };
  return <svg className="create-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[kind]} /></svg>;
}

function editDraftField(current: CreateProposalDraft, name: "title" | "body" | "recipient" | "amount", value: string): CreateProposalDraft {
  if (current[name] === value) return current;
  return { ...current, [name]: value, ...(current.identified ? { requestId: newRequestId(), identified: false } : {}) };
}

function CreateProposalPage() {
  const wallet = useWallet();
  // Identity, not just account text: A → B → A must not revive an old review.
  const walletScope = useMemo(() => ({ account: wallet.account, chainId: wallet.chainId, provider: wallet.selectedWalletId }), [wallet.account, wallet.chainId, wallet.selectedWalletId]);
  const draftScope = JSON.stringify([wallet.account?.toLowerCase(), wallet.chainId, wallet.selectedWalletId, deployment?.chainId, deployment?.deploymentId, deployment?.governor, deployment?.treasury]);
  const { draft, updateDraft } = useCreateProposalDraft(draftScope);
  const { title, body, recipient, amount, requestId, submittedId, refreshVersion } = draft;
  const transaction = useTransaction(`create-proposal:${draftScope}:${requestId}`);
  const [loadedSummary, setLoadedSummary] = useState<{ attempt: number; refreshVersion: number; summary?: Summary; signal?: AbortSignal; error?: string }>();
  const summaryController = useRef<AbortController | null>(null);
  const submitLock = useRef(false);
  const pasteRequest = useRef(0);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [formError, setFormError] = useState<string | null>(null);
  const [pasteStatus, setPasteStatus] = useState("");
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [review, setReview] = useState<{ key: string; signal?: AbortSignal; walletScope: typeof walletScope } | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [eligibility, setEligibility] = useState<{ key: string; walletScope: typeof walletScope; result?: ProposalEligibility; error?: string }>();
  // Retained values always retain their own canonical Summary context.
  const summary = loadedSummary?.summary;
  const loading = loadedSummary?.attempt !== loadAttempt || loadedSummary?.refreshVersion !== refreshVersion;
  const loadError = !loading ? loadedSummary?.error : undefined;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    summaryController.current = controller;
    loadSummary(undefined, controller.signal).then(
      value => { if (active) setLoadedSummary({ attempt: loadAttempt, refreshVersion, summary: value, signal: controller.signal }); },
      (cause: unknown) => {
        controller.abort();
        if (active) setLoadedSummary(previous => ({ attempt: loadAttempt, refreshVersion, summary: previous?.summary, signal: controller.signal, error: cause instanceof Error ? cause.message : "Không tải được summary." }));
      },
    );
    return () => { active = false; controller.abort(); };
  }, [loadAttempt, refreshVersion]);

  function refreshSummary() {
    // Revoke captured signing sessions synchronously, before React rerenders.
    summaryController.current?.abort();
    pasteRequest.current++;
    setReview(null);
    setLoadAttempt(value => value + 1);
  }

  function changeField(name: "title" | "body" | "recipient" | "amount", value: string) {
    if (transaction.busy || submitLock.current || submittedId !== null) return;
    pasteRequest.current++;
    updateDraft(current => current.submittedId === null ? editDraftField(current, name, value) : current);
    setReview(null);
  }

  function startNewDraft() {
    if (transaction.busy || submitLock.current) return;
    updateDraft(emptyProposalDraft);
    pasteRequest.current++;
    setReview(null);
    setTouched(new Set());
    setFormError(null);
    setPasteStatus("");
  }

  function updateRequest(update: (current: CreateProposalDraft) => CreateProposalDraft) {
    updateDraft(current => current.requestId === requestId ? update(current) : current);
  }

  const context = summary?.context;
  const snapshotValid = Boolean(summary && !loading && !loadError && loadedSummary?.signal && !loadedSummary.signal.aborted && context?.sync?.status !== "not_ready");
  const deploymentMatches = Boolean(deployment && context && context.chainId === String(deployment.chainId) && context.deploymentId === deployment.deploymentId &&
    summary!.treasury.address.toLowerCase() === deployment.treasury.toLowerCase() &&
    summary!.governance.governor.toLowerCase() === deployment.governor.toLowerCase() &&
    summary!.governance.timelock.toLowerCase() === deployment.timelock.toLowerCase() &&
    summary!.governance.govToken.address.toLowerCase() === deployment.govToken.toLowerCase() &&
    summary!.treasury.token.address.toLowerCase() === deployment.budToken.toLowerCase());
  const canReadEligibility = Boolean(snapshotValid && context?.dataKind === "chain" && deploymentMatches && wallet.account && wallet.chainId === deployment?.chainId);
  const contextKey = `${context?.chainId}:${context?.deploymentId}:${context?.asOfBlock}:${context?.asOfBlockHash}:${context?.snapshotRevision}`;
  const eligibilityKey = `${wallet.account}:${wallet.chainId}:${wallet.selectedWalletId}:${deployment?.governor}:${contextKey}:${loadAttempt}:${canReadEligibility}`;
  const currentEligibility = eligibility?.key === eligibilityKey && eligibility.walletScope === walletScope ? eligibility : undefined;
  const result = canReadEligibility ? currentEligibility?.result : undefined;

  useEffect(() => {
    if (!canReadEligibility || !wallet.account) return;
    let active = true;
    const signal = loadedSummary?.signal;
    readProposalEligibility(wallet.account).then(
      value => { if (active && !signal?.aborted) setEligibility({ key: eligibilityKey, walletScope, result: value }); },
      (cause: unknown) => { if (active && !signal?.aborted) setEligibility({ key: eligibilityKey, walletScope, error: cause instanceof Error ? cause.message : "Không đọc được quyền từ RPC." }); },
    );
    return () => { active = false; };
  }, [canReadEligibility, wallet.account, walletScope, eligibilityKey, loadedSummary?.signal]);

  const fieldErrors = validateProposalFields(title, body, recipient, amount, deployment?.treasury ?? summary?.treasury.address);
  const validation = fieldErrors.title ?? fieldErrors.body ?? fieldErrors.recipient ?? fieldErrors.amount;
  const rawAmount = fieldErrors.amount === null ? parseBUD(amount) : null;
  const aboveBudget = summary && rawAmount !== null && rawAmount > BigInt(summary.treasury.balance);
  const reviewKey = JSON.stringify([title, body, recipient, amount, requestId, wallet.account, wallet.chainId, wallet.selectedWalletId, deployment?.governor, deployment?.treasury, contextKey, loadAttempt, refreshVersion]);
  const reviewing = review?.key === reviewKey && review.signal === loadedSummary?.signal && review.walletScope === walletScope;
  const locked = transaction.busy;
  const pasteKey = `${reviewKey}:${locked}`;
  const currentPaste = useRef({ key: pasteKey, walletScope, scope: draftScope, draft, locked: locked || submittedId !== null });
  useLayoutEffect(() => {
    currentPaste.current = { key: pasteKey, walletScope, scope: draftScope, draft, locked: locked || submittedId !== null };
  }, [pasteKey, walletScope, draftScope, draft, locked, submittedId]);
  const ready = canReadEligibility && result?.eligible === true;

  async function pasteRecipient() {
    if (!mounted.current || currentPaste.current.locked || submitLock.current) return;
    const request = ++pasteRequest.current;
    const owner = currentPaste.current;
    const isCurrent = () => mounted.current && request === pasteRequest.current
      && owner.key === currentPaste.current.key && owner.walletScope === currentPaste.current.walletScope
      && owner.scope === currentPaste.current.scope && owner.draft === currentPaste.current.draft
      && !currentPaste.current.locked && !submitLock.current;
    setPasteStatus("");
    try {
      const value = await navigator.clipboard.readText();
      if (!isCurrent()) return;
      // Recheck ownership inside the retained store's functional update too:
      // a queued state change must not let old clipboard data edit a new intent.
      updateDraft(current => isCurrent() && current === owner.draft && current.submittedId === null
        ? editDraftField(current, "recipient", value) : current);
      setTouched(previous => new Set(previous).add("recipient"));
      setReview(null);
      setPasteStatus("Đã dán. Hãy kiểm tra địa chỉ.");
    } catch {
      if (isCurrent()) setPasteStatus("Không đọc được clipboard. Hãy dán bằng Ctrl+V hoặc thao tác dán thông thường.");
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current || transaction.busy || submittedId !== null) return;
    submitLock.current = true;
    pasteRequest.current++;
    setFormError(null);
    try {
      if (!reviewing || (event.nativeEvent as SubmitEvent).submitter?.id !== "create-proposal-submit") throw new Error("Hãy xem lại nội dung và chọn Ký và tạo đề xuất.");
      const submitValidation = validateProposalForm(title, body, recipient, amount, deployment?.treasury ?? summary?.treasury.address);
      if (submitValidation) throw new Error(submitValidation);
      assertWritable(wallet.account, wallet.chainId, context, loadedSummary?.signal);
      if (!ready) throw new Error("Chưa xác nhận đủ quyền tạo đề xuất tại checkpoint. Kiểm tra quyền rồi xem lại trước khi ký.");
      const account = wallet.account!;
      const signal = loadedSummary!.signal!;
      const payload = buildProposal(title, body, recipient as Address, amount, requestId, deployment!.treasury);
      const expectedId = proposalIdForActions(payload.targets, payload.values, payload.calldatas, keccak256(toHex(payload.description)));
      await transaction.run(
        async () => {
          assertWritable(account, wallet.chainId, context, signal);
          const session = walletSession(account, signal);
          await assertCanPropose(account);
          signal.throwIfAborted();
          return sendGovernor(session, "propose", [payload.targets, payload.values, payload.calldatas, payload.description]);
        },
        () => updateRequest(current => ({ ...current, refreshVersion: current.refreshVersion + 1 })),
        receipt => {
          const id = receipt.to?.toLowerCase() === deployment!.governor.toLowerCase()
            ? proposalIdFromReceipt(receipt.logs, deployment!.governor, expectedId) : null;
          if (id === null) throw new Error("Receipt không xác nhận ProposalCreated đúng Governor và payload đã gửi.");
          updateRequest(current => ({ ...current, submittedId: id }));
        },
      );
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Không thể tạo đề xuất.");
    } finally {
      submitLock.current = false;
    }
  };

  let eligibilityTitle: string;
  let eligibilityHint: string;
  if (loading) {
    eligibilityTitle = "Đang tải snapshot";
    eligibilityHint = "Có thể chuẩn bị nội dung; chưa thể kết luận quyền hoặc gửi giao dịch.";
  } else if (!snapshotValid) {
    eligibilityTitle = "Snapshot không còn hợp lệ";
    eligibilityHint = "API unavailable, snapshot bị thu hồi hoặc chưa sẵn sàng. Tải dữ liệu canonical mới để kiểm tra lại.";
  } else if (context?.dataKind !== "chain") {
    eligibilityTitle = "Dữ liệu mô phỏng";
    eligibilityHint = "Ngưỡng từ Summary fixture; không giả định quyền biểu quyết của ví và không cho gửi giao dịch.";
  } else if (!deployment) {
    eligibilityTitle = "Thiếu deployment";
    eligibilityHint = "Cần cấu hình RPC và contract thật để đọc quyền từ Governor.";
  } else if (!deploymentMatches) {
    eligibilityTitle = "Deployment không khớp";
    eligibilityHint = "Summary và deployment không cùng phạm vi. Không thể kiểm tra quyền hoặc gửi giao dịch.";
  } else if (!wallet.account) {
    eligibilityTitle = "Bạn chưa kết nối ví";
    eligibilityHint = "Bạn vẫn có thể chuẩn bị nội dung và xem trước đề xuất.";
  } else if (wallet.chainId !== deployment.chainId) {
    eligibilityTitle = "Sai mạng";
    eligibilityHint = "Chuyển sang mạng đã cấu hình để kiểm tra quyền.";
  } else if (currentEligibility?.error) {
    eligibilityTitle = "Không đọc được RPC";
    eligibilityHint = currentEligibility.error;
  } else if (!result) {
    eligibilityTitle = "Đang kiểm tra quyền";
    eligibilityHint = "Đọc Governor clock(), proposalThreshold() và getVotes(account, clock − 1).";
  } else {
    eligibilityTitle = result.eligible ? "Đủ quyền" : "Không đủ quyền";
    eligibilityHint = `Governor RPC: votes ${result.votes} wei GOV ${result.eligible ? "≥" : "<"} threshold ${result.threshold} wei GOV tại checkpoint ${result.timepoint}. Kiểm tra lại trước khi ký.`;
  }
  const clock = summary ? governanceClock(summary.governance.clockMode) : "unsupported";
  const durations = summary ? [summary.governance.votingDelay, summary.governance.votingPeriod].map(value =>
    clock === "timestamp" ? formatGovernanceDuration(value) : clock === "blocknumber" ? `${value} block` : `${value} đơn vị clock (chưa hỗ trợ)`) : ["—", "—"];

  return <div className="editorial-page-view explorer-create-proposal">
    <Link to="/proposals" className="back-link">← Danh sách đề xuất</Link>
    <div className="create-heading"><div><h1>Tạo đề xuất</h1><p>Đề xuất một khoản giải ngân từ ngân quỹ DAO.</p></div><button type="button" className="button-secondary" onClick={refreshSummary}>Tải dữ liệu mới nhất</button></div>
    {summary ? <SnapshotInfo variant="wide" context={summary.context} /> : <p role="status">Chưa có Summary snapshot đã xác thực.</p>}
    {loading && <p role="status">Đang tải Summary mới nhất; nội dung bản nháp được giữ nguyên.</p>}
    {loadError && <p className="wallet-error" role="alert">{loadError}</p>}
    {summary && !snapshotValid && !loading && <p className="wallet-error" role="alert">Snapshot không còn hợp lệ để ký. Số liệu giữ lại thuộc snapshot đang hiển thị.</p>}

    <section className="create-card" aria-label="Điều kiện tạo đề xuất">
      <div className="create-cardhead"><h2><CreateIcon kind="shield" />Điều kiện tạo đề xuất</h2><span className="create-muted">{result ? "Governor RPC · kiểm tra trước" : "Summary · thông số tại snapshot"}</span></div>
      <div className="create-metrics">
        <div className="create-metric"><span className="create-iconbox"><CreateIcon kind="coin" /></span><span>Ngưỡng tạo đề xuất</span><strong>{result ? <TokenAmount rawAmount={result.threshold} symbol="GOV" /> : summary ? <TokenAmount rawAmount={summary.governance.proposalThreshold} symbol="GOV" /> : "—"}</strong><small>{result ? "Ngưỡng Governor RPC dùng cùng phép so sánh quyền" : "Ngưỡng Summary tại snapshot; không dùng để kết luận quyền RPC"}</small></div>
        <div className="create-metric"><span className="create-iconbox create-iconbox--blue"><CreateIcon kind="shield" /></span><span>Quyền biểu quyết tại checkpoint</span><strong>{result ? <TokenAmount rawAmount={result.votes} symbol="GOV" /> : "—"}</strong><small>{result ? `Governor getVotes · checkpoint ${result.timepoint} = clock ${result.clock} − 1` : "Chưa có kết quả checkpoint xác thực của ví"}</small></div>
      </div>
      <div className={`create-eligibility${result?.eligible ? " is-eligible" : ""}`} role="status"><CreateIcon kind="shield" /><div><strong>{eligibilityTitle}</strong><p>{eligibilityHint}</p></div>
        {!wallet.account ? <button type="button" className="button-secondary" disabled={wallet.busy || wallet.disconnecting} onClick={() => void (wallet.wallets.length ? wallet.connect() : wallet.discover())}>Kết nối ví</button> : deployment && wallet.chainId !== deployment.chainId ? <button type="button" className="button-secondary" disabled={wallet.busy || wallet.disconnecting} onClick={() => void wallet.switchNetwork()}>Chuyển mạng</button> : <Link className="button-secondary" to="/governance#wallet-panel">Quản lý ví</Link>}
      </div>
    </section>

    <form className="create-form" noValidate onSubmit={event => void submit(event)} onKeyDown={event => { if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault(); }}>
      <section className="create-card" aria-label="Thông tin đề xuất">
        <div className="create-cardhead"><h2><CreateIcon kind="file" />Thông tin đề xuất</h2><span className="create-muted">Tất cả các trường đều bắt buộc</span></div>
        <fieldset className="create-fields" disabled={locked || submittedId !== null}>
          <div className="create-field"><div className="create-between"><label htmlFor="proposal-title">Tiêu đề đề xuất</label><span className="create-count">{Array.from(title).length} / 120</span></div>
            <input id="proposal-title" value={title} onChange={event => changeField("title", event.target.value)} onBlur={() => setTouched(previous => new Set(previous).add("title"))} aria-invalid={touched.has("title") && Boolean(fieldErrors.title)} aria-describedby="proposal-title-help proposal-title-error" placeholder="Nhập tên khoản chi" required />
            <small id="proposal-title-help">5–120 ký tự. Đặt tên ngắn gọn, dễ nhận diện.</small><span id="proposal-title-error" className="create-error">{touched.has("title") ? fieldErrors.title : null}</span>
          </div>
          <div className="create-field"><div className="create-between"><label htmlFor="proposal-body">Mô tả</label><span className="create-count">{Array.from(body).length} / 2.000</span></div>
            <textarea id="proposal-body" value={body} onChange={event => changeField("body", event.target.value)} onBlur={() => setTouched(previous => new Set(previous).add("body"))} aria-invalid={touched.has("body") && Boolean(fieldErrors.body)} aria-describedby="proposal-body-help proposal-body-error" placeholder="Mục đích sử dụng ngân sách, nội dung và lý do đề xuất..." required rows={5} />
            <small id="proposal-body-help">20–2.000 ký tự. Nêu rõ mục đích và nội dung khoản chi.</small><span id="proposal-body-error" className="create-error">{touched.has("body") ? fieldErrors.body : null}</span>
          </div>
          <div className="create-formrow">
            <div className="create-field"><label htmlFor="proposal-recipient">Địa chỉ người nhận</label><div className="create-inputrow">
              <input id="proposal-recipient" value={recipient} onChange={event => { changeField("recipient", event.target.value); setPasteStatus(""); pasteRequest.current++; }} onBlur={() => setTouched(previous => new Set(previous).add("recipient"))} aria-invalid={touched.has("recipient") && Boolean(fieldErrors.recipient)} aria-describedby="proposal-recipient-help proposal-recipient-error" placeholder="0x..." autoComplete="off" spellCheck={false} required />
              <button type="button" aria-label="Dán địa chỉ người nhận" onClick={() => void pasteRecipient()}><CreateIcon kind="paste" /></button></div>
              <small id="proposal-recipient-help">Địa chỉ ví Ethereum nhận BUD; không phải zero address hoặc Treasury.</small><span id="proposal-recipient-error" className="create-error">{touched.has("recipient") ? fieldErrors.recipient : null}</span><span className="create-feedback" role="status">{pasteStatus}</span>
            </div>
            <div className="create-field"><label htmlFor="proposal-amount">Số tiền đề nghị</label><div className="create-inputrow">
              <input id="proposal-amount" type="text" inputMode="decimal" value={amount} onChange={event => changeField("amount", event.target.value)} onBlur={() => setTouched(previous => new Set(previous).add("amount"))} aria-invalid={touched.has("amount") && Boolean(fieldErrors.amount)} aria-describedby="proposal-amount-help proposal-amount-error" placeholder="1000.5" required /><span className="create-suffix">BUD</span></div>
              <small id="proposal-amount-help">Dùng dấu chấm, tối đa 18 chữ số thập phân.</small><span id="proposal-amount-error" className="create-error">{touched.has("amount") ? fieldErrors.amount : null}</span>
            </div>
          </div>
        </fieldset>
        <p className="create-budget">Số dư ngân quỹ tại snapshot: <strong>{summary ? <TokenAmount rawAmount={summary.treasury.balance} /> : "Chưa xác định"}</strong></p>
        {aboveBudget && <p className="notice" role="alert">Số tiền vượt số dư ngân quỹ tại snapshot. Đề xuất vẫn có thể được tạo nếu đủ điều kiện; Treasury cần đủ BUD khi thực thi.</p>}
      </section>

      <section className="create-card" aria-label="Xem trước đề xuất">
        <div className="create-cardhead"><h2><CreateIcon kind="file" />Xem trước đề xuất</h2><span className="create-muted">Thông số tại snapshot · chỉ tham khảo</span></div>
        <dl className="create-previewgrid">
          <div><dt>Hành động</dt><dd>Giải ngân BUD</dd></div>
          <div><dt>Người nhận</dt><dd>{fieldErrors.recipient === null ? <GovernanceAddress address={recipient} label="địa chỉ người nhận" /> : "—"}</dd></div>
          <div><dt>Số tiền</dt><dd>{rawAmount !== null ? `${amount} BUD` : "—"}</dd></div>
          <div><dt>Thời gian chờ bỏ phiếu</dt><dd>{durations[0]}</dd></div>
          <div><dt>Thời gian bỏ phiếu</dt><dd>{durations[1]}</dd></div>
          <div><dt>Timelock</dt><dd>{summary ? formatGovernanceDuration(summary.governance.timelockDelay) : "—"}</dd></div>
        </dl>
        {reviewing && <div className="proposal-review create-review" role="region" aria-label="Xem lại đề xuất"><h3>Kiểm tra trước khi ký</h3><p><b>Tiêu đề:</b> {title}</p><p><b>Mô tả:</b> {body}</p><p><b>Người nhận:</b> <code>{recipient}</code></p><p><b>Số BUD chính xác:</b> {amount} BUD</p><div><b>Request ID:</b><GovernanceAddress address={requestId} label="Request ID" /></div><p><b>Native value:</b> 0 ETH</p></div>}
        <p className="create-callout">Đây là đề xuất, không phải giao dịch giải ngân ngay. Phí gas sẽ được ví hiển thị trước khi xác nhận.</p>
        <p className="create-muted">Thông số quản trị tại snapshot không bảo đảm cấu hình vẫn như vậy khi giao dịch được thực hiện.</p>
        <div className="create-actions"><span className="create-muted">{reviewing ? "Kiểm tra đầy đủ nội dung trước khi ký." : "Bạn có thể xem lại dù chưa đủ quyền gửi giao dịch."}</span>
          {!reviewing ? <button type="button" className="button-primary" disabled={Boolean(validation) || locked} onClick={() => { if (!validateProposalForm(title, body, recipient, amount, deployment?.treasury ?? summary?.treasury.address)) { updateDraft(current => ({ ...current, identified: true })); setReview({ key: reviewKey, signal: loadedSummary?.signal, walletScope }); setFormError(null); } }}>Tiếp tục: xem lại</button> : <><button type="button" className="button-secondary" disabled={locked} onClick={() => setReview(null)}>Chỉnh sửa</button><button id="create-proposal-submit" type="submit" className="button-primary" disabled={!ready || Boolean(validation) || locked || submittedId !== null}>Ký và tạo đề xuất</button></>}
          <button type="button" className="button-secondary" disabled={locked} onClick={startNewDraft}>Tạo đề xuất mới</button>
        </div>
        {formError && <p className="wallet-error" role="alert">{formError}</p>}
        {submittedId && <div className="create-submitted" role="status"><strong>Đã tạo đề xuất sau khi xác thực receipt.</strong><GovernanceAddress address={submittedId} label="Proposal ID" /><Link to={`/proposals/${submittedId}`}>Xem chi tiết đề xuất</Link><p>API có thể cần thời gian để index giao dịch.</p></div>}
        <TransactionStatus {...transaction} />
        <p className="create-muted">Bản nháp và Request ID được giữ trong phiên theo ví, mạng và deployment, không giữ quyền ký. Sau khi đã xem lại, sửa nội dung sẽ tạo Request ID mới. Chỉ tạo đề xuất mới khi yêu cầu trước không còn chờ xác minh.</p>
      </section>
    </form>
  </div>;
}

export default CreateProposalPage;
