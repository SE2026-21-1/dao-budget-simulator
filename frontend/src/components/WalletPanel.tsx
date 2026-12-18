import { useId, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { useWallet, sendTokenTransaction, walletSession } from "../chain/wallet";
import TokenAmount from "./TokenAmount";
import { deployment } from "../chain/config";
import type { TransactionController } from "../chain/useTransaction";
import { verifyTokenOutcome } from "../chain/transactions";
import TransactionStatus from "./TransactionStatus";
import GovernanceAddress from "./GovernanceAddress";

export default function WalletPanel({ transaction }: { transaction: TransactionController }) {
  const wallet = useWallet();
  const routeLease = useRef<AbortController | null>(null);
  const providerId = useId();
  const correctNetwork = Boolean(wallet.account && deployment && wallet.chainId === deployment.chainId);
  const provider = wallet.wallets.find(({ id }) => id === wallet.selectedWalletId);
  const selfDelegated = Boolean(correctNetwork && wallet.delegatee && wallet.account && wallet.delegatee.toLowerCase() === wallet.account.toLowerCase());
  const noDelegation = wallet.delegatee?.toLowerCase() === "0x0000000000000000000000000000000000000000";
  const accountDataAvailable = wallet.balance !== null && wallet.votingPower !== null && wallet.delegatee !== null;
  const canDelegate = correctNetwork && accountDataAvailable && !selfDelegated && !wallet.busy && !wallet.disconnecting && !transaction.busy;
  const walletIcon = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h17v14H3z M3 6l13-3v3 M20 11h-6v5h6" /></svg>;
  useLayoutEffect(() => {
    const lease = new AbortController();
    routeLease.current = lease;
    return () => {
      lease.abort(new Error("Trang quản trị đã đóng; mở lại trước khi khởi tạo giao dịch."));
      if (routeLease.current === lease) routeLease.current = null;
    };
  }, []);
  return <div className="wallet-panel">
    {wallet.wallets.length > 1 && <div className="governance-wallet-picker"><label className="field-label" htmlFor={providerId}>Chọn ví</label><select id={providerId} className="field-control" value={wallet.selectedWalletId ?? ""} onChange={(event) => wallet.selectWallet(event.target.value)} disabled={wallet.busy || wallet.disconnecting}>{wallet.wallets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></div>}
    {!wallet.account ? <div className="governance-empty">
      <span className="governance-iconbox">{walletIcon}</span>
      <h3>Bạn chưa kết nối ví</h3>
      <p className="governance-description">Kết nối ví để xem số dư GOV, quyền biểu quyết và quản lý ủy quyền.</p>
      {provider && <p className="governance-muted">Ví: {provider.name}</p>}
      <button type="button" className="governance-button governance-button-primary" onClick={() => wallet.wallets.length ? void wallet.connect() : wallet.discover()} disabled={wallet.busy || wallet.disconnecting}>
        {walletIcon}{wallet.disconnecting ? "Đang kiểm tra quyền ví…" : wallet.busy ? "Đang chờ ví…" : "Kết nối ví"}
      </button>
      {wallet.wallets.length === 0 && <div className="governance-wallet-help"><details><summary>Chưa phát hiện ví · Hướng dẫn kết nối</summary><p>Mở web trong Chrome, Edge hoặc trình duyệt đã cài và bật tiện ích ví EVM.</p><p>Nếu đang xem bằng trình duyệt tích hợp, hãy mở cùng địa chỉ web trong trình duyệt có ví.</p></details><button type="button" className="governance-button" onClick={wallet.discover} disabled={wallet.busy || wallet.disconnecting}>Tìm lại ví</button></div>}
    </div> : <>
      <div className="governance-cardhead">
        <div className="governance-identity">
          <span className="governance-iconbox">{walletIcon}</span>
          <div><h3>{provider?.name ?? "Ví đã kết nối"}</h3><GovernanceAddress address={wallet.account} label="địa chỉ ví" /></div>
        </div>
        <div className="governance-accountstatus">
          <p className={correctNetwork ? "governance-connected" : "governance-muted"}>{correctNetwork ? "Đã kết nối · Đúng mạng" : "Đã kết nối · Chưa sẵn sàng"}</p>
          <p className="governance-muted">{correctNetwork && deployment ? `${deployment.chain.name} · ` : ""}Chain ID: {wallet.chainId ?? "Chưa đọc được"}</p>
        </div>
      </div>
      {!correctNetwork && deployment && <div className="governance-wallet-help"><p className="governance-muted">Chuyển ví sang mạng được cấu hình để đọc GOV và quản lý ủy quyền.</p><button type="button" className="governance-button" onClick={() => void wallet.switchNetwork()} disabled={wallet.busy || wallet.disconnecting}>{wallet.busy ? "Đang chờ ví…" : `Chuyển sang ${deployment.chain.name}`}</button></div>}
      <dl className="governance-metrics">
        <div className="governance-metric">
          <dt className="governance-label"><span className="governance-iconbox"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7c0-5 16-5 16 0s-16 5-16 0v5c0 5 16 5 16 0V7 M4 12v5c0 5 16 5 16 0v-5" /></svg></span>Số dư GOV</dt>
          <dd className="governance-value">{correctNetwork && wallet.balance !== null ? <TokenAmount rawAmount={wallet.balance} symbol="GOV" /> : <span aria-label="Số dư GOV chưa khả dụng">—</span>}</dd>
          <dd className="governance-muted">Token quản trị đang sở hữu</dd>
        </div>
        <div className="governance-metric">
          <dt className="governance-label"><span className="governance-iconbox governance-iconbox-blue"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16l2 9H2z M8 11l-2-5 8-3 3 8 M7 16h10" /></svg></span>Quyền biểu quyết</dt>
          <dd className="governance-value">{correctNetwork && wallet.votingPower !== null ? <TokenAmount rawAmount={wallet.votingPower} symbol="GOV" /> : <span aria-label="Quyền biểu quyết chưa khả dụng">—</span>}</dd>
          <dd className="governance-muted">Quyền biểu quyết hiện tại</dd>
        </div>
      </dl>
      <p className="governance-muted">Quyền hiện tại không thay thế quyền tại checkpoint lịch sử. Điều kiện tạo đề xuất và bỏ phiếu được kiểm tra tại checkpoint tương ứng; kích hoạt hôm nay không thay đổi quyền trong quá khứ.</p>
      <div className="governance-delegate">
        <div>
          <h3>Ủy quyền biểu quyết</h3>
          <p className="governance-muted">{!correctNetwork ? "Cần đúng mạng và cấu hình deployment để kiểm tra ủy quyền." : wallet.busy ? "Đang cập nhật dữ liệu ủy quyền…" : wallet.delegatee === null ? "Dữ liệu ủy quyền chưa khả dụng. Hãy thử tải lại dữ liệu." : selfDelegated ? "Đã tự ủy quyền cho chính tài khoản này." : noDelegation ? "Chưa ủy quyền. Tự ủy quyền GOV để kích hoạt quyền biểu quyết." : "Đang ủy quyền cho địa chỉ khác. Kích hoạt để chuyển về tự ủy quyền."}</p>
          {correctNetwork && wallet.delegatee && !selfDelegated && !noDelegation && <GovernanceAddress address={wallet.delegatee} label="địa chỉ nhận ủy quyền" />}
          {correctNetwork && wallet.balance === 0n && <p className="governance-muted">Bạn chưa có GOV. Tự ủy quyền không tạo thêm token hoặc quyền biểu quyết từ số dư bằng 0; quyền được người khác ủy quyền vẫn được tính.</p>}
          {correctNetwork && !accountDataAvailable && !wallet.busy && <button type="button" className="governance-button" onClick={() => void wallet.refresh()} disabled={wallet.disconnecting || transaction.busy}>Tải lại dữ liệu</button>}
        </div>
        <button type="button" className={`governance-button${canDelegate ? " governance-button-primary" : ""}`} disabled={!canDelegate}
          onClick={() => {
            if (!canDelegate || !wallet.account || !deployment) return;
            const lease = routeLease.current;
            if (!lease || lease.signal.aborted) return;
            const account = wallet.account;
            const intent = { kind: "delegate" as const, token: deployment.govToken, account, delegatee: account };
            void transaction.run(() => sendTokenTransaction(walletSession(account, lease.signal), "delegate", [account]), wallet.refresh, (receipt) => verifyTokenOutcome(receipt, intent));
          }}>
          {selfDelegated ? "Đã kích hoạt" : transaction.phase === "unresolved" ? "Chưa rõ kết quả" : transaction.busy ? transaction.phase === "signing" ? "Đang chờ ký…" : "Đang chờ xác nhận…" : wallet.busy ? "Đang tải dữ liệu…" : "Kích hoạt quyền biểu quyết"}
        </button>
      </div>
    </>}
    {!deployment && <p className="governance-muted" role="status">Chưa cấu hình deployment thật (mạng, RPC, địa chỉ hợp đồng). Liên hệ quản trị viên để đọc GOV và bật giao dịch; ví vẫn có thể kết nối để xem địa chỉ.</p>}
    {!wallet.account && transaction.phase === "signing" && <p className="governance-muted" role="status">Phiên ứng dụng đã ngắt. Yêu cầu đã gửi tới ví vẫn có thể đang chờ ký; hãy kiểm tra trong tiện ích ví. Ứng dụng tiếp tục theo dõi nếu ví trả về mã giao dịch.</p>}
    <TransactionStatus {...transaction} />
    {wallet.account && <div className="governance-bottomaction"><Link className="governance-button" to="/proposals">Xem đề xuất để bỏ phiếu →</Link></div>}
  </div>;
}
